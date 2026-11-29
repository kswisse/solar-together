"""Server-enforced public demo mode.

The frontend hides the registration form, but these tests prove the API refuses the
request on its own and that no phone number reaches an EPC account in demo mode.
"""

import pytest

from app import demo
from app.db import SessionLocal
from app.models import User
from app.security import hash_password

from helpers import (
    create_group,
    create_rfq,
    login,
    new_client,
    register_customer,
    register_epc,
)


@pytest.fixture
def demo_on(monkeypatch):
    monkeypatch.setattr(demo, "DEMO_MODE", True)
    yield
    monkeypatch.setattr(demo, "DEMO_MODE", False)


@pytest.fixture
def demo_off(monkeypatch):
    monkeypatch.setattr(demo, "DEMO_MODE", False)
    yield


def test_meta_reports_demo_mode(client, demo_on):
    body = client.get("/api/meta").json()
    assert body["demo_mode"] is True
    assert body["registration_enabled"] is False
    assert "TRÌNH DIỄN" in body["banner"]


def test_meta_reports_normal_mode(client, demo_off):
    body = client.get("/api/meta").json()
    assert body["demo_mode"] is False
    assert body["registration_enabled"] is True
    assert body["banner"] is None


def test_registration_is_refused_in_demo_mode(client, demo_on):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Khách Thật",
            "email": "real.person@example.com",
            "password": "Password123!",
            "role": "customer",
            "phone": "0912345678",
            "consent_privacy": True,
        },
    )
    assert response.status_code == 403
    assert "không mở đăng ký" in response.json()["detail"]

    db = SessionLocal()
    try:
        assert db.query(User).count() == 0
    finally:
        db.close()


def test_seeded_account_can_still_log_in_in_demo_mode(client, demo_on):
    db = SessionLocal()
    db.add(
        User(
            full_name="Khách Demo",
            email="customer1@demo.solartogether.vn",
            password_hash=hash_password("Demo@123456"),
            role="customer",
        )
    )
    db.commit()
    db.close()

    response = login(client, "customer1@demo.solartogether.vn", "Demo@123456")
    assert response.status_code == 200
    assert response.json()["role"] == "customer"


def test_phone_is_masked_before_it_reaches_an_epc(client, demo_off, monkeypatch):
    creator = new_client()
    joiner = new_client()
    epc = new_client()

    register_customer(creator, "creator@example.com")
    register_customer(joiner, "joiner@example.com", phone="0912345678")
    register_epc(epc, "epc@example.com")

    group = create_group(creator)
    joined = joiner.post(
        f"/api/groups/{group['id']}/join", json={"share_contact_with_epc": True}
    )
    assert joined.status_code == 201, joined.text
    rfq = create_rfq(creator, group["id"])

    # Before demo mode the consented contact is returned as stored.
    plain = epc.get(f"/api/epc/rfqs/{rfq['id']}")
    assert plain.status_code == 200, plain.text
    phones = [contact["phone"] for contact in plain.json()["rfq"]["contacts"]]
    assert phones == ["0912345678"]

    # In demo mode the same read is masked.
    monkeypatch.setattr(demo, "DEMO_MODE", True)
    masked = epc.get(f"/api/epc/rfqs/{rfq['id']}")
    assert masked.status_code == 200, masked.text
    phones = [contact["phone"] for contact in masked.json()["rfq"]["contacts"]]
    assert phones == ["091•••78 (ẩn trong bản demo)"]


def test_mask_phone_handles_short_and_missing_values(monkeypatch):
    monkeypatch.setattr(demo, "DEMO_MODE", True)
    assert demo.mask_phone(None) is None
    assert demo.mask_phone("12") == "•••• (ẩn trong bản demo)"
    monkeypatch.setattr(demo, "DEMO_MODE", False)
    assert demo.mask_phone("0912345678") == "0912345678"
