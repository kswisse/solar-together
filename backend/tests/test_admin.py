from helpers import PASSWORD, login, make_admin, new_client, register_customer, register_epc


def _admin_client():
    make_admin()
    admin = new_client()
    assert login(admin, "admin@demo.solartogether.vn", PASSWORD).status_code == 200
    return admin


def test_admin_approves_epc_verification_and_it_is_audited(client):
    epc = new_client()
    epc_data = register_epc(epc, "epc1@example.com", company_name="EPC Minh Họa")
    submit = epc.post(
        "/api/epc/me/verification",
        json={"documents": ["Giấy phép kinh doanh (bản minh họa)", "Hồ sơ năng lực (bản minh họa)"]},
    )
    assert submit.status_code == 200
    assert submit.json()["verification_status"] == "pending"

    admin = _admin_client()
    listing = admin.get("/api/admin/epcs").json()
    assert listing["items"][0]["profile"]["verification_status"] == "pending"

    review = admin.post(
        f"/api/admin/epcs/{epc_data['id']}/review",
        json={"decision": "approved", "note": "Đã đối chiếu hồ sơ minh họa."},
    )
    assert review.status_code == 200
    assert review.json()["verification_status"] == "verified"
    assert review.json()["is_verified"] is True

    audit = admin.get("/api/admin/audit-log").json()["items"]
    assert any(entry["action"] == "epc_verification.reviewed" for entry in audit)

    me = epc.get("/api/auth/me").json()
    assert me["epc"]["verification_status"] == "verified"


def test_admin_can_reject_verification(client):
    epc = new_client()
    epc_data = register_epc(epc, "epc1@example.com")
    epc.post("/api/epc/me/verification", json={"documents": ["Hồ sơ không đầy đủ"]})

    admin = _admin_client()
    review = admin.post(
        f"/api/admin/epcs/{epc_data['id']}/review",
        json={"decision": "rejected", "note": "Thiếu giấy phép kinh doanh."},
    )
    assert review.status_code == 200
    assert review.json()["verification_status"] == "rejected"
    assert review.json()["verification_note"] == "Thiếu giấy phép kinh doanh."


def test_review_requires_a_pending_submission(client):
    epc = new_client()
    epc_data = register_epc(epc, "epc1@example.com")
    admin = _admin_client()
    response = admin.post(
        f"/api/admin/epcs/{epc_data['id']}/review",
        json={"decision": "approved", "note": "Hồ sơ chưa được gửi nên không thể duyệt."},
    )
    assert response.status_code == 409


def test_review_requires_a_written_reason(client):
    epc = new_client()
    epc_data = register_epc(epc, "epc1@example.com")
    epc.post("/api/epc/me/verification", json={"documents": ["Hồ sơ"]})

    admin = _admin_client()
    response = admin.post(f"/api/admin/epcs/{epc_data['id']}/review", json={"decision": "approved"})
    assert response.status_code == 422


def test_verified_provider_can_be_revoked_and_it_is_audited(client):
    epc = new_client()
    epc_data = register_epc(epc, "epc1@example.com")
    epc.post("/api/epc/me/verification", json={"documents": ["Hồ sơ"]})

    admin = _admin_client()
    approved = admin.post(
        f"/api/admin/epcs/{epc_data['id']}/review",
        json={"decision": "approved", "note": "Đã đối chiếu hồ sơ gốc."},
    )
    assert approved.status_code == 200
    assert approved.json()["reviewed_by"]["email"] == "admin@demo.solartogether.vn"

    revoked = admin.post(
        f"/api/admin/epcs/{epc_data['id']}/review",
        json={"decision": "rejected", "note": "Phát hiện giấy phép đã hết hiệu lực."},
    )
    assert revoked.status_code == 200
    assert revoked.json()["verification_status"] == "rejected"
    assert revoked.json()["is_verified"] is False
    assert revoked.json()["verification_note"].startswith("Phát hiện")

    audit = admin.get("/api/admin/audit-log").json()["items"]
    revocations = [
        entry
        for entry in audit
        if entry["action"] == "epc_verification.reviewed" and entry["detail"].get("from") == "verified"
    ]
    assert revocations, "revocation must leave an audit entry with the previous status"


def test_customer_cannot_review_epc(client):
    epc = new_client()
    epc_data = register_epc(epc, "epc1@example.com")
    epc.post("/api/epc/me/verification", json={"documents": ["Hồ sơ"]})

    register_customer(client, "an@example.com")
    response = client.post(
        f"/api/admin/epcs/{epc_data['id']}/review",
        json={"decision": "approved", "note": "Khách hàng không được duyệt hồ sơ."},
    )
    assert response.status_code == 403


def test_admin_cannot_suspend_self(client):
    admin = _admin_client()
    me = admin.get("/api/auth/me").json()
    response = admin.patch(f"/api/admin/users/{me['id']}/status", json={"status": "suspended"})
    assert response.status_code == 409


def test_admin_can_suspend_and_reactivate_a_customer(client):
    user = register_customer(client, "an@example.com")
    admin = _admin_client()

    assert admin.patch(f"/api/admin/users/{user['id']}/status", json={"status": "suspended"}).status_code == 200
    assert login(new_client(), "an@example.com").status_code == 403

    assert admin.patch(f"/api/admin/users/{user['id']}/status", json={"status": "active"}).status_code == 200
    assert login(new_client(), "an@example.com").status_code == 200


def test_complaint_flow(client):
    register_customer(client, "an@example.com")
    created = client.post(
        "/api/complaints",
        json={"subject": "Báo giá thiếu thông tin", "body": "Tôi muốn báo cáo một báo giá thiếu bảo hành thiết bị."},
    )
    assert created.status_code == 201

    admin = _admin_client()
    listing = admin.get("/api/admin/complaints").json()
    assert listing["total"] == 1

    resolved = admin.patch(
        f"/api/admin/complaints/{created.json()['id']}",
        json={"admin_note": "Đã liên hệ nhà cung cấp và yêu cầu bổ sung."},
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"

    mine = client.get("/api/account/complaints").json()["items"]
    assert mine[0]["status"] == "resolved"
    assert mine[0]["admin_note"].startswith("Đã liên hệ")


def test_admin_overview_reports_real_counts(client):
    register_customer(client, "an@example.com")
    epc = new_client()
    register_epc(epc, "epc1@example.com")
    epc.post("/api/epc/me/verification", json={"documents": ["Hồ sơ"]})

    admin = _admin_client()
    overview = admin.get("/api/admin/overview").json()
    assert overview["users"]["customers"] == 1
    assert overview["users"]["epcs"] == 1
    assert overview["pending_verifications"] == 1
    assert overview["quotes"]["total"] == 0


def test_deletion_request_blocks_further_login(client):
    register_customer(client, "an@example.com")
    response = client.post("/api/account/deletion-request")
    assert response.status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert login(new_client(), "an@example.com").status_code == 403


def test_admin_cannot_reactivate_a_pending_deletion_account(client):
    user = register_customer(client, "an@example.com")
    client.post("/api/account/deletion-request")

    admin = _admin_client()
    response = admin.patch(f"/api/admin/users/{user['id']}/status", json={"status": "active"})
    assert response.status_code == 409


def test_overview_and_list_totals_report_real_counts(client):
    register_customer(client, "an@example.com")
    register_customer(client, "binh@example.com")

    admin = _admin_client()
    overview = admin.get("/api/admin/overview").json()
    assert overview["users"]["total"] == 3
    assert overview["users"]["admins"] == 1
    assert overview["groups"]["by_status"]["gathering"] == 0
    assert overview["quotes"]["missing_information"] == 0

    users = admin.get("/api/admin/users").json()
    assert users["total"] == 3
    assert users["limited"] is False


def test_privacy_consent_is_recorded_for_every_role(client):
    register_customer(client, "an@example.com")
    epc = new_client()
    register_epc(epc, "epc1@example.com")

    admin = _admin_client()
    entries = [
        entry
        for entry in admin.get("/api/admin/audit-log").json()["items"]
        if entry["action"] == "privacy.consent_recorded"
    ]
    roles = {entry["detail"]["role"] for entry in entries}
    assert {"customer", "epc"} <= roles
    assert all(entry["detail"]["policy_version"] for entry in entries)
