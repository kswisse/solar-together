from helpers import (
    create_assessment,
    create_group,
    create_rfq,
    new_client,
    register_customer,
    register_epc,
)


def test_create_group_makes_creator_a_member(client):
    register_customer(client, "an@example.com")
    group = create_group(client)
    assert group["member_count"] == 1
    assert group["is_creator"] is True
    assert group["status"] == "gathering"
    assert group["my_membership"]["participation_status"] == "interested"


def test_second_customer_joins_and_duplicate_join_is_blocked(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    joiner = new_client()
    register_customer(joiner, "binh@example.com")
    response = joiner.post(f"/api/groups/{group['id']}/join", json={"share_contact_with_epc": False})
    assert response.status_code == 201

    detail = joiner.get(f"/api/groups/{group['id']}").json()
    assert detail["member_count"] == 2

    duplicate = joiner.post(f"/api/groups/{group['id']}/join", json={"share_contact_with_epc": False})
    assert duplicate.status_code == 409


def test_member_can_leave_and_rejoin(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    joiner = new_client()
    register_customer(joiner, "binh@example.com")
    joiner.post(f"/api/groups/{group['id']}/join", json={"share_contact_with_epc": False})

    assert joiner.delete(f"/api/groups/{group['id']}/join").status_code == 200
    assert joiner.get(f"/api/groups/{group['id']}").json()["member_count"] == 1

    assert joiner.post(f"/api/groups/{group['id']}/join", json={}).status_code == 201
    assert joiner.get(f"/api/groups/{group['id']}").json()["member_count"] == 2


def test_creator_cannot_leave_own_group(client):
    register_customer(client, "an@example.com")
    group = create_group(client)
    assert client.delete(f"/api/groups/{group['id']}/join").status_code == 409


def test_group_status_transitions_are_enforced(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    skip = client.patch(f"/api/groups/{group['id']}/status", json={"status": "comparing"})
    assert skip.status_code == 409

    normalizing = client.patch(f"/api/groups/{group['id']}/status", json={"status": "normalizing"})
    assert normalizing.status_code == 200
    assert normalizing.json()["status"] == "normalizing"


def test_non_creator_cannot_change_status(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    other = new_client()
    register_customer(other, "binh@example.com")
    response = other.patch(f"/api/groups/{group['id']}/status", json={"status": "normalizing"})
    assert response.status_code == 403


def test_public_group_payload_exposes_no_member_pii(client):
    register_customer(client, "an@example.com", phone="0901234567")
    group = create_group(client)

    anonymous = new_client()
    detail = anonymous.get(f"/api/groups/{group['id']}")
    assert detail.status_code == 200
    body = detail.json()

    assert "members" not in body
    assert "email" not in str(body)
    assert "0901234567" not in str(body)
    assert body["member_count"] == 1


def test_rfq_requires_two_interested_members(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    response = client.post(
        f"/api/groups/{group['id']}/rfq",
        json={
            "requirements": "Yêu cầu minh họa đủ dài để vượt qua kiểm tra tối thiểu hai mươi ký tự.",
            "required_documents": [],
            "submission_deadline": "2030-01-01T00:00:00Z",
        },
    )
    assert response.status_code == 409


def test_rfq_creation_moves_group_to_receiving_quotes_and_blocks_new_members(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    joiner = new_client()
    register_customer(joiner, "binh@example.com")
    joiner.post(f"/api/groups/{group['id']}/join", json={})

    rfq = create_rfq(client, group["id"])
    assert rfq["status"] == "open"
    assert client.get(f"/api/groups/{group['id']}").json()["status"] == "receiving_quotes"

    late = new_client()
    register_customer(late, "chi@example.com")
    assert late.post(f"/api/groups/{group['id']}/join", json={}).status_code == 409


def test_assessment_in_use_cannot_be_deleted(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    joiner = new_client()
    register_customer(joiner, "binh@example.com")
    assessment = create_assessment(joiner)
    response = joiner.post(
        f"/api/groups/{group['id']}/join",
        json={"assessment_id": assessment["id"], "share_contact_with_epc": False},
    )
    assert response.status_code == 201

    member_row = joiner.get(f"/api/groups/{group['id']}").json()["my_membership"]
    assert member_row["assessment_id"] == assessment["id"]
    assert joiner.delete(f"/api/assessments/{assessment['id']}").status_code == 409


def test_epc_cannot_create_group(client):
    register_epc(client, "epc@example.com")
    response = client.post(
        "/api/groups",
        json={
            "name": "Nhóm của EPC",
            "province": "Hà Nội",
            "customer_segment": "household",
            "description": "Nhà cung cấp không được tạo nhóm mua chung trên nền tảng.",
            "target_members": 5,
        },
    )
    assert response.status_code == 403


def test_group_list_filters_and_pagination(client):
    register_customer(client, "an@example.com")
    create_group(client, name="Nhóm Hà Nội 1")
    create_group(client, name="Nhóm Hà Nội 2", province="Đà Nẵng")

    listing = client.get("/api/groups", params={"province": "Hà Nội"})
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] == 1
    assert body["pages"] == 1
    assert body["items"][0]["province"] == "Hà Nội"


def test_contact_consent_records_and_clears_a_timestamp(client):
    register_customer(client, "an@example.com")
    group = create_group(client)

    joiner = new_client()
    register_customer(joiner, "binh@example.com")

    granted = joiner.post(
        f"/api/groups/{group['id']}/join", json={"share_contact_with_epc": True}
    ).json()
    assert granted["share_contact_with_epc"] is True
    assert granted["contact_consent_at"] is not None

    withdrawn = joiner.patch(
        f"/api/groups/{group['id']}/membership", json={"share_contact_with_epc": False}
    ).json()
    assert withdrawn["share_contact_with_epc"] is False
    assert withdrawn["contact_consent_at"] is None
