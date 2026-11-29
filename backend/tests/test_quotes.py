from datetime import datetime, timedelta, timezone

from helpers import (
    PASSWORD,
    group_ready_for_quotes,
    login,
    make_admin,
    new_client,
    quote_payload,
    register_customer,
    register_epc,
)

from app.db import SessionLocal
from app.models import RFQ


def _setup_rfq():
    creator = new_client()
    register_customer(creator, "an@example.com", phone="0901234567")
    joiner = new_client()
    register_customer(joiner, "binh@example.com", phone="0912345678")
    group, rfq = group_ready_for_quotes(creator, joiner, creator)
    return creator, joiner, group, rfq


def test_epc_can_submit_a_complete_quote(client):
    _, _, _, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com", company_name="EPC Minh Họa Một")

    response = epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload())
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["epc_name"] == "EPC Minh Họa Một"
    assert body["missing_fields"] == []
    assert body["completeness"] == 100
    assert body["epc_is_verified"] is False
    assert body["price_per_kwp"] == round(95_000_000 / 6.0)


def test_incomplete_quote_is_flagged_with_missing_fields(client):
    _, _, _, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com")

    payload = quote_payload()
    payload.pop("maintenance_terms")
    payload.pop("exclusions")
    payload["supporting_documents"] = []
    response = epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=payload)
    assert response.status_code == 201
    missing = response.json()["missing_fields"]
    assert "Điều kiện bảo trì" in missing
    assert "Loại trừ và phí phát sinh" in missing
    assert "Tài liệu kèm theo" in missing
    assert response.json()["completeness"] < 100


def test_quote_submission_requires_core_fields(client):
    _, _, _, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com")

    payload = quote_payload()
    payload.pop("total_price")
    assert epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=payload).status_code == 422

    assert epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload(total_price=0)).status_code == 422


def test_duplicate_quote_for_same_rfq_is_blocked(client):
    _, _, _, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com")

    assert epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload()).status_code == 201
    assert epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload()).status_code == 409


def test_epc_can_edit_own_quote_but_not_another_epc_quote(client):
    _, _, _, rfq = _setup_rfq()
    epc1 = new_client()
    register_epc(epc1, "epc1@example.com")
    epc2 = new_client()
    register_epc(epc2, "epc2@example.com")

    quote = epc1.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload()).json()
    own = epc1.patch(f"/api/quotes/{quote['id']}", json={"total_price": 90_000_000})
    assert own.status_code == 200
    assert own.json()["total_price"] == 90_000_000

    foreign = epc2.patch(f"/api/quotes/{quote['id']}", json={"total_price": 1})
    assert foreign.status_code == 403


def test_customer_cannot_submit_quote(client):
    _, _, _, rfq = _setup_rfq()
    creator = new_client()
    login(creator, "an@example.com", PASSWORD)
    assert creator.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload()).status_code == 403


def test_non_member_cannot_read_group_quotes(client):
    _, _, group, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com")
    epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload())

    outsider = new_client()
    register_customer(outsider, "chi@example.com")
    assert outsider.get(f"/api/groups/{group['id']}/quotes").status_code == 403

    member = new_client()
    login(member, "an@example.com", PASSWORD)
    response = member.get(f"/api/groups/{group['id']}/quotes")
    assert response.status_code == 200
    assert len(response.json()["items"]) == 1


def test_edit_is_blocked_after_deadline(client):
    _, _, _, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com")
    quote = epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload()).json()

    db = SessionLocal()
    row = db.get(RFQ, rfq["id"])
    row.submission_deadline = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()
    db.close()

    response = epc.patch(f"/api/quotes/{quote['id']}", json={"total_price": 80_000_000})
    assert response.status_code == 409


def test_epc_only_sees_contacts_of_consenting_members(client):
    creator = new_client()
    register_customer(creator, "an@example.com", phone="0901234567")
    consenting = new_client()
    register_customer(consenting, "binh@example.com", phone="0912345678")

    group = creator.post(
        "/api/groups",
        json={
            "name": "Nhóm kiểm tra quyền riêng tư",
            "province": "Hà Nội",
            "customer_segment": "household",
            "description": "Nhóm dùng để kiểm tra việc chia sẻ thông tin liên hệ với nhà cung cấp.",
            "target_members": 5,
        },
    ).json()
    consenting.post(
        f"/api/groups/{group['id']}/join",
        json={"share_contact_with_epc": True},
    )

    from helpers import create_rfq

    rfq = create_rfq(creator, group["id"])

    epc = new_client()
    register_epc(epc, "epc1@example.com")
    detail = epc.get(f"/api/epc/rfqs/{rfq['id']}").json()

    contacts = detail["rfq"]["contacts"]
    assert [contact["phone"] for contact in contacts] == ["0912345678"]
    assert "0901234567" not in str(detail)


def test_epc_can_list_available_rfqs_and_own_quotes(client):
    _, _, _, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com")

    listing = epc.get("/api/epc/rfqs")
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["my_quote_id"] is None

    epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload())
    listing = epc.get("/api/epc/rfqs").json()
    assert listing["items"][0]["my_quote_id"] is not None

    mine = epc.get("/api/epc/quotes").json()
    assert len(mine["items"]) == 1
    assert mine["items"][0]["group"]["id"] == listing["items"][0]["group"]["id"]


def test_admin_sees_all_quotes(client):
    _, _, _, rfq = _setup_rfq()
    epc = new_client()
    register_epc(epc, "epc1@example.com")
    epc.post(f"/api/rfqs/{rfq['id']}/quotes", json=quote_payload())

    admin = new_client()
    make_admin()
    login(admin, "admin@demo.solartogether.vn", PASSWORD)
    response = admin.get("/api/admin/quotes")
    assert response.status_code == 200
    assert len(response.json()["items"]) == 1


def _group_with_consenting_member():
    creator = new_client()
    register_customer(creator, "an@example.com", phone="0901234567")
    consenting = new_client()
    register_customer(consenting, "binh@example.com", phone="0912345678")

    from helpers import create_group, create_rfq

    group = create_group(creator)
    consenting.post(f"/api/groups/{group['id']}/join", json={"share_contact_with_epc": True})
    rfq = create_rfq(creator, group["id"])
    return creator, group, rfq


def test_contacts_carry_the_consent_timestamp(client):
    _, _, rfq = _group_with_consenting_member()
    epc = new_client()
    register_epc(epc, "epc1@example.com")

    contacts = epc.get(f"/api/epc/rfqs/{rfq['id']}").json()["rfq"]["contacts"]
    assert len(contacts) == 1
    assert contacts[0]["consent_at"] is not None


def test_contacts_are_withheld_after_the_group_leaves_receiving_quotes(client):
    creator, group, rfq = _group_with_consenting_member()
    epc = new_client()
    register_epc(epc, "epc1@example.com")
    assert epc.get(f"/api/epc/rfqs/{rfq['id']}").json()["rfq"]["contacts"]

    creator.patch(f"/api/groups/{group['id']}/status", json={"status": "comparing"})

    detail = epc.get(f"/api/epc/rfqs/{rfq['id']}").json()
    assert detail["rfq"]["contacts"] == []
    assert detail["rfq"]["contacts_withheld_reason"]
    assert detail["deadline_passed"] is True


def test_contacts_are_withheld_after_the_deadline(client):
    _, _, rfq = _group_with_consenting_member()

    db = SessionLocal()
    row = db.get(RFQ, rfq["id"])
    row.submission_deadline = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()
    db.close()

    epc = new_client()
    register_epc(epc, "epc1@example.com")

    detail = epc.get(f"/api/epc/rfqs/{rfq['id']}").json()
    assert detail["rfq"]["contacts"] == []
    assert detail["deadline_passed"] is True
    assert epc.get("/api/epc/rfqs").json()["total"] == 0
