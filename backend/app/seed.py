"""Seed demonstration data.

Every record created here is fictional and labelled as such in the UI: the accounts use
the reserved @demo.solartogether.vn domain, groups carry is_demo=True, and quote prices
are explicitly described as illustrative. No real company, person or price is used.

Usage:
    python -m app.seed            # insert if missing
    python -m app.seed --reset    # wipe all rows, then re-insert
"""

import argparse
import os
import secrets
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select

from . import audit, demo
from .assumptions import estimate
from .db import Base, SessionLocal, engine
from .models import (
    AuditLog,
    Complaint,
    CustomerProfile,
    EPCProfile,
    Group,
    GroupMember,
    Quote,
    RFQ,
    SolarAssessment,
    User,
)
from .security import hash_password

PASSWORD = "Demo@123456"
DEMO_DOMAIN = "@demo.solartogether.vn"


def _admin_password() -> str:
    """The public demo must never ship an administrator on the shared password.

    Locally the seeded admin keeps the shared demo password so the admin screens can be
    exercised. In demo mode the password comes from DEMO_ADMIN_PASSWORD or is generated
    randomly and never printed, so the admin account stays private.
    """
    if not demo.DEMO_MODE:
        return PASSWORD
    configured = os.getenv("DEMO_ADMIN_PASSWORD", "").strip()
    return configured or secrets.token_urlsafe(24)


def _user(db, *, email, full_name, role, phone=None, password=PASSWORD) -> User:
    user = User(
        full_name=full_name,
        email=email + DEMO_DOMAIN,
        password_hash=hash_password(password),
        role=role,
        phone=phone,
    )
    db.add(user)
    db.flush()
    return user


def _assessment(db, user: User, *, bill, consumption, ratio, roof, customer_type="household", province="Hà Nội", district="Cầu Giấy"):
    result = estimate(
        monthly_bill=bill,
        monthly_consumption_kwh=consumption,
        daytime_ratio=ratio,
        roof_area_m2=roof,
    )
    row = SolarAssessment(
        customer_id=user.id,
        customer_type=customer_type,
        province=province,
        district=district,
        monthly_bill=bill,
        monthly_consumption_kwh=consumption,
        daytime_ratio=ratio,
        roof_area_m2=roof,
        roof_authorization="owned",
        timeframe="3_6m",
        input_assumptions={"assumptions": result["assumptions"], "label": result["label"]},
        calculated_results={
            "status": result["status"],
            "results": result["results"],
            "steps": result["steps"],
            "warnings": result["warnings"],
            "limitations": result["limitations"],
        },
        estimate_status=result["status"],
    )
    db.add(row)
    db.flush()
    return row


def _quote(db, *, rfq, epc, total_price, capacity, panel, inverter, schedule, complete=True):
    quote = Quote(
        rfq_id=rfq.id,
        epc_id=epc.id,
        total_price=total_price,
        system_capacity_kwp=capacity,
        panel_brand=panel[0],
        panel_model=panel[1],
        inverter_brand=inverter[0],
        inverter_model=inverter[1],
        equipment_specs="Thông số thiết bị minh họa dùng cho bản demo so sánh báo giá.",
        installation_scope=(
            "Khảo sát, thiết kế, cung cấp thiết bị, thi công, đấu nối và nghiệm thu "
            "tại công trình của từng khách hàng."
        ),
        equipment_warranty_months=144 if complete else 120,
        installation_warranty_months=24,
        maintenance_terms=(
            "Bảo trì định kỳ 12 tháng/lần, vệ sinh tấm pin và kiểm tra inverter trong thời gian bảo hành."
            if complete
            else None
        ),
        estimated_schedule_days=schedule,
        exclusions="Không bao gồm gia cố kết cấu mái và thay thế tủ điện hiện hữu." if complete else None,
        validity_date=date.today() + timedelta(days=21),
        supporting_documents=["Bảng khối lượng minh họa", "Datasheet thiết bị minh họa"] if complete else [],
    )
    db.add(quote)
    return quote


def seed(db) -> None:
    admin = _user(
        db,
        email="admin",
        full_name="Quản trị viên Solar Together",
        role="admin",
        password=_admin_password(),
    )

    epc1_user = _user(db, email="epc1", full_name="Nguyễn Văn Hòa", role="epc", phone="0900000001")
    epc1 = EPCProfile(
        user_id=epc1_user.id,
        company_name="Công ty TNHH Năng lượng Mặt trời Minh Họa Một",
        tax_code="0000000001",
        description="Đơn vị EPC minh họa cho bản demo, tập trung vào hệ áp mái hộ gia đình và cửa hàng.",
        services=["Khảo sát", "Thiết kế", "Thi công", "Bảo trì"],
        operating_provinces=["Hà Nội", "Đà Nẵng"],
        verification_status="verified",
        verification_documents=["Giấy phép kinh doanh (bản minh họa)", "Hồ sơ năng lực (bản minh họa)"],
        verification_note=(
            "Hồ sơ minh họa: trạng thái xác minh chỉ để trình diễn quy trình duyệt, "
            "không phải xác nhận năng lực hay pháp lý của một nhà cung cấp thật."
        ),
        submitted_at=datetime.now(timezone.utc) - timedelta(days=20),
        reviewed_at=datetime.now(timezone.utc) - timedelta(days=18),
        reviewed_by=admin.id,
    )
    db.add(epc1)

    epc2_user = _user(db, email="epc2", full_name="Trần Thị Lan", role="epc", phone="0900000002")
    epc2 = EPCProfile(
        user_id=epc2_user.id,
        company_name="Công ty CP Điện mặt trời Minh Họa Hai",
        tax_code="0000000002",
        description="Đơn vị EPC minh họa cho bản demo, nhận thi công hệ 5–30 kWp.",
        services=["Khảo sát", "Thi công", "Bảo trì"],
        operating_provinces=["Hà Nội", "Quảng Nam"],
        verification_status="pending",
        verification_documents=["Giấy phép kinh doanh (bản minh họa)"],
        submitted_at=datetime.now(timezone.utc) - timedelta(days=2),
    )
    db.add(epc2)
    db.flush()

    customers = [
        _user(db, email="customer1", full_name="Phạm Minh Anh", role="customer", phone="0911000001"),
        _user(db, email="customer2", full_name="Lê Quốc Bảo", role="customer", phone="0911000002"),
        _user(db, email="customer3", full_name="Đỗ Thu Hà", role="customer", phone="0911000003"),
        _user(db, email="customer4", full_name="Vũ Đức Long", role="customer", phone="0911000004"),
        _user(db, email="customer5", full_name="Ngô Thanh Mai", role="customer", phone="0911000005"),
        _user(db, email="customer6", full_name="Hoàng Gia Khiêm", role="customer", phone="0911000006"),
    ]
    for index, user in enumerate(customers):
        db.add(
            CustomerProfile(
                user_id=user.id,
                customer_type="sme" if index in (3, 4) else "household",
                province="Đà Nẵng" if index == 1 else "Hà Nội",
                district="Hải Châu" if index == 1 else "Cầu Giấy",
                consent_privacy_at=datetime.now(timezone.utc),
                contact_preference="platform_only",
            )
        )
    db.flush()

    assessments = {
        customers[0].id: _assessment(db, customers[0], bill=2_800_000, consumption=850, ratio=0.45, roof=38),
        customers[1].id: _assessment(
            db, customers[1], bill=3_400_000, consumption=1_050, ratio=0.5, roof=46,
            province="Đà Nẵng", district="Hải Châu",
        ),
        customers[2].id: _assessment(db, customers[2], bill=2_200_000, consumption=680, ratio=0.35, roof=30),
        customers[3].id: _assessment(
            db, customers[3], bill=18_000_000, consumption=5_600, ratio=0.6, roof=220,
            customer_type="sme", district="Long Biên",
        ),
        customers[4].id: _assessment(
            db, customers[4], bill=12_500_000, consumption=3_900, ratio=0.55, roof=180,
            customer_type="sme", district="Long Biên",
        ),
        customers[5].id: _assessment(
            db, customers[5], bill=7_800_000, consumption=2_400, ratio=0.5, roof=95,
            customer_type="small_business", district="Long Biên",
        ),
    }

    g1 = Group(
        name="Cầu Giấy – Một khu phố xanh",
        province="Hà Nội",
        district="Cầu Giấy",
        customer_segment="household",
        description=(
            "Nhóm hộ gia đình trong cùng khu phố đang tìm hiểu điện mặt trời áp mái. "
            "Tham gia là bày tỏ quan tâm, không phải cam kết mua."
        ),
        target_members=8,
        status="gathering",
        deadline=date.today() + timedelta(days=25),
        is_demo=True,
        created_by=customers[0].id,
    )
    g2 = Group(
        name="Doanh nghiệp nhỏ Long Biên",
        province="Hà Nội",
        district="Long Biên",
        customer_segment="sme",
        description=(
            "Nhóm doanh nghiệp nhỏ có nhu cầu điện ban ngày cao, cần báo giá cho hệ 15–30 kWp. "
            "Dữ liệu minh họa dùng để thử nghiệm quy trình gửi và so sánh báo giá."
        ),
        target_members=6,
        status="receiving_quotes",
        deadline=date.today() + timedelta(days=18),
        is_demo=True,
        created_by=customers[3].id,
    )
    g3 = Group(
        name="Hải Châu – Mái nhà cửa hàng",
        province="Đà Nẵng",
        district="Hải Châu",
        customer_segment="shop",
        description=(
            "Nhóm cửa hàng tại Hải Châu đã nhận báo giá minh họa và đang trong bước so sánh. "
            "Mỗi khách hàng tự quyết định và tự ký hợp đồng riêng."
        ),
        target_members=5,
        status="comparing",
        deadline=date.today() + timedelta(days=10),
        is_demo=True,
        created_by=customers[1].id,
    )
    db.add_all([g1, g2, g3])
    db.flush()

    memberships = [
        (g1, customers[0], True),
        (g1, customers[1], False),
        (g1, customers[2], False),
        (g2, customers[3], True),
        (g2, customers[4], False),
        (g2, customers[5], True),
        (g3, customers[1], True),
        (g3, customers[2], False),
        (g3, customers[4], True),
    ]
    for group, user, share_contact in memberships:
        db.add(
            GroupMember(
                group_id=group.id,
                customer_id=user.id,
                participation_status="interested",
                assessment_id=assessments[user.id].id,
                share_contact_with_epc=share_contact,
            )
        )

    rfq2 = RFQ(
        group_id=g2.id,
        requirements=(
            "Cần báo giá hệ điện mặt trời áp mái 15–30 kWp cho doanh nghiệp nhỏ, ưu tiên thiết bị "
            "có bảo hành tại Việt Nam. Bao gồm khảo sát, thiết kế, thi công, đấu nối và nghiệm thu. "
            "Vui lòng nêu rõ loại trừ và chi phí phát sinh."
        ),
        required_documents=["Bảng khối lượng", "Datasheet thiết bị", "Điều kiện bảo hành"],
        submission_deadline=datetime.now(timezone.utc) + timedelta(days=12),
        status="open",
        created_by=customers[3].id,
    )
    rfq3 = RFQ(
        group_id=g3.id,
        requirements=(
            "Báo giá hệ áp mái cho cửa hàng 5–7 kWp, mái tôn, ưu tiên thi công trong 3 tuần. "
            "Cần nêu rõ bảo hành thiết bị, bảo hành lắp đặt và điều kiện bảo trì."
        ),
        required_documents=["Bảng khối lượng", "Datasheet thiết bị"],
        submission_deadline=datetime.now(timezone.utc) + timedelta(days=6),
        status="open",
        created_by=customers[1].id,
    )
    db.add_all([rfq2, rfq3])
    db.flush()

    _quote(
        db,
        rfq=rfq2,
        epc=epc1_user,
        total_price=395_000_000,
        capacity=24.0,
        panel=("Thương hiệu minh họa A", "Model-A 550W"),
        inverter=("Thương hiệu minh họa B", "Model-B 20kW"),
        schedule=21,
    )
    _quote(
        db,
        rfq=rfq3,
        epc=epc1_user,
        total_price=96_000_000,
        capacity=5.5,
        panel=("Thương hiệu minh họa A", "Model-A 550W"),
        inverter=("Thương hiệu minh họa B", "Model-B 5kW"),
        schedule=16,
    )
    _quote(
        db,
        rfq=rfq3,
        epc=epc2_user,
        total_price=89_500_000,
        capacity=6.0,
        panel=("Thương hiệu minh họa C", "Model-C 565W"),
        inverter=("Thương hiệu minh họa D", "Model-D 6kW"),
        schedule=25,
        complete=False,
    )

    complaint = Complaint(
        user_id=customers[2].id,
        subject="Báo giá chưa nêu rõ điều kiện bảo hành",
        body=(
            "Trong bảng so sánh, một báo giá minh họa không có điều kiện bảo trì và loại trừ. "
            "Đề nghị bổ sung để so sánh được công bằng."
        ),
        related_group_id=g3.id,
    )
    db.add(complaint)

    audit.record(
        db,
        actor_id=admin.id,
        action="epc_verification.reviewed",
        entity_type="epc_profile",
        entity_id=epc1.id,
        detail={"decision": "approved", "note": "Hồ sơ minh họa đã được đối chiếu."},
    )
    audit.record(
        db,
        actor_id=customers[0].id,
        action="group.created",
        entity_type="group",
        entity_id=g1.id,
        detail={"name": g1.name},
    )

    db.commit()


def reset(db) -> None:
    for model in (
        AuditLog,
        Complaint,
        Quote,
        RFQ,
        GroupMember,
        SolarAssessment,
        Group,
        EPCProfile,
        CustomerProfile,
        User,
    ):
        db.query(model).delete()
    db.commit()


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Solar Together demonstration data.")
    parser.add_argument("--reset", action="store_true", help="Delete existing rows first.")
    args = parser.parse_args()

    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        if args.reset:
            reset(db)
        existing = db.scalar(select(User).where(User.email == "admin" + DEMO_DOMAIN))
        if existing:
            print("Demo data already present. Use --reset to rebuild it.")
            return
        seed(db)
        if demo.DEMO_MODE:
            print(
                "Seeded public demo data. Shared demo accounts (customer1-6, epc1, epc2) "
                "use the password from DEMO_SEED_NOTICE; the admin password was set from "
                "DEMO_ADMIN_PASSWORD or generated randomly and is not displayed."
            )
        else:
            print("Seeded demo data. Password for every demo account: " + PASSWORD)
    finally:
        db.close()


if __name__ == "__main__":
    main()
