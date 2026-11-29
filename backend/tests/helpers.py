"""Shared test helpers. Kept out of conftest so test modules can import them by name."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.main import app
from app.models import User
from app.security import hash_password

PASSWORD = "Password123!"


def new_client() -> TestClient:
    return TestClient(app)


def register_customer(client: TestClient, email: str, full_name: str = "Khách Demo", **extra):
    payload = {
        "full_name": full_name,
        "email": email,
        "password": PASSWORD,
        "role": "customer",
        "consent_privacy": True,
        **extra,
    }
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def register_epc(client: TestClient, email: str, company_name: str = "EPC Demo"):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Đại diện EPC",
            "email": email,
            "password": PASSWORD,
            "role": "epc",
            "company_name": company_name,
            "consent_privacy": True,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def login(client: TestClient, email: str, password: str = PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def make_admin(email: str = "admin@demo.solartogether.vn") -> int:
    db = SessionLocal()
    user = User(
        full_name="Quản trị viên",
        email=email,
        password_hash=hash_password(PASSWORD),
        role="admin",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    user_id = user.id
    db.close()
    return user_id


def create_assessment(client: TestClient, monthly_bill: int = 3_000_000, **extra):
    payload = {
        "customer_type": "household",
        "province": "Hà Nội",
        "district": "Cầu Giấy",
        "monthly_bill": monthly_bill,
        "monthly_consumption_kwh": 900,
        "daytime_ratio": 0.4,
        "roof_area_m2": 40,
        "roof_authorization": "owned",
        "timeframe": "3_6m",
        **extra,
    }
    response = client.post("/api/assessments", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def create_group(client: TestClient, name: str = "Nhóm Cầu Giấy xanh", **extra):
    payload = {
        "name": name,
        "province": "Hà Nội",
        "district": "Cầu Giấy",
        "customer_segment": "household",
        "description": "Nhóm hộ gia đình trong cùng khu phố muốn lắp điện mặt trời mái nhà.",
        "target_members": 6,
        "deadline": (datetime.now(timezone.utc).date() + timedelta(days=30)).isoformat(),
        **extra,
    }
    response = client.post("/api/groups", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def create_rfq(client: TestClient, group_id: int):
    response = client.post(
        f"/api/groups/{group_id}/rfq",
        json={
            "requirements": (
                "Hệ thống điện mặt trời áp mái cho hộ gia đình, ưu tiên thiết bị có bảo hành "
                "tại Việt Nam, bao gồm khảo sát và nghiệm thu."
            ),
            "required_documents": ["Bảng khối lượng", "Chứng nhận thiết bị"],
            "submission_deadline": (datetime.now(timezone.utc) + timedelta(days=10)).isoformat(),
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def group_ready_for_quotes(creator: TestClient, joiner: TestClient, rfq_client: TestClient):
    """Creator + one joiner, then an RFQ created by `rfq_client` (the creator)."""
    group = create_group(creator)
    response = joiner.post(
        f"/api/groups/{group['id']}/join",
        json={"share_contact_with_epc": False},
    )
    assert response.status_code == 201, response.text
    rfq = create_rfq(rfq_client, group["id"])
    return group, rfq


def quote_payload(**extra):
    payload = {
        "total_price": 95_000_000,
        "system_capacity_kwp": 6.0,
        "panel_brand": "Thương hiệu minh họa A",
        "panel_model": "Model-A 550W",
        "inverter_brand": "Thương hiệu minh họa B",
        "inverter_model": "Model-B 5kW",
        "equipment_warranty_months": 144,
        "installation_warranty_months": 24,
        "installation_scope": "Khảo sát, thi công, đấu nối và nghiệm thu tại công trình.",
        "validity_date": (datetime.now(timezone.utc).date() + timedelta(days=20)).isoformat(),
        "equipment_specs": "Tấm pin mono 550W, inverter hybrid 5kW.",
        "maintenance_terms": "Bảo trì định kỳ 12 tháng/lần trong thời gian bảo hành.",
        "estimated_schedule_days": 14,
        "exclusions": "Không bao gồm gia cố mái và thay thế tủ điện hiện hữu.",
        "supporting_documents": ["Bảng khối lượng minh họa"],
        **extra,
    }
    return payload
