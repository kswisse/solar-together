"""Response shaping. Serializers are the privacy boundary: they decide exactly which
fields leave the API, so no endpoint can leak a customer record by accident.
"""

from .models import CustomerProfile, EPCProfile, Group, GroupMember, Quote, RFQ, User

QUOTE_FIELDS: list[tuple[str, str]] = [
    ("total_price", "Tổng chi phí đầu tư"),
    ("system_capacity_kwp", "Công suất hệ thống"),
    ("panel_brand", "Hãng tấm pin"),
    ("panel_model", "Model tấm pin"),
    ("inverter_brand", "Hãng inverter"),
    ("inverter_model", "Model inverter"),
    ("equipment_specs", "Thông số thiết bị"),
    ("installation_scope", "Phạm vi lắp đặt"),
    ("equipment_warranty_months", "Bảo hành thiết bị"),
    ("installation_warranty_months", "Bảo hành lắp đặt"),
    ("maintenance_terms", "Điều kiện bảo trì"),
    ("estimated_schedule_days", "Thời gian thi công dự kiến"),
    ("exclusions", "Loại trừ và phí phát sinh"),
    ("validity_date", "Hiệu lực báo giá"),
]


def _iso(value):
    return value.isoformat() if value is not None else None


def user_self(user: User, profile: CustomerProfile | EPCProfile | None = None) -> dict:
    data = {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "status": user.status,
        "created_at": _iso(user.created_at),
    }
    if isinstance(profile, EPCProfile):
        data["epc"] = epc_profile(profile, include_private=True)
    elif isinstance(profile, CustomerProfile):
        data["customer"] = {
            "customer_type": profile.customer_type,
            "province": profile.province,
            "district": profile.district,
            "consent_share_contact": profile.consent_share_contact,
            "consent_privacy_at": _iso(profile.consent_privacy_at),
        }
    return data


def user_admin(user: User, profile=None) -> dict:
    data = user_self(user, profile)
    data["is_demo"] = user.email.endswith("@demo.solartogether.vn")
    return data


def epc_profile(
    profile: EPCProfile, include_private: bool = False, reviewer: dict | None = None
) -> dict:
    data = {
        "company_name": profile.company_name,
        "description": profile.description,
        "services": profile.services or [],
        "operating_provinces": profile.operating_provinces or [],
        "verification_status": profile.verification_status,
        "is_verified": profile.verification_status == "verified",
        "submitted_at": _iso(profile.submitted_at),
        "reviewed_at": _iso(profile.reviewed_at),
    }
    if include_private:
        data["tax_code"] = profile.tax_code
        data["verification_documents"] = profile.verification_documents or []
        data["verification_note"] = profile.verification_note
        data["reviewed_by"] = reviewer
    return data


def group_public(
    group: Group,
    *,
    member_count: int,
    quote_count: int = 0,
    has_rfq: bool = False,
    my_membership: GroupMember | None = None,
    is_creator: bool = False,
) -> dict:
    return {
        "id": group.id,
        "name": group.name,
        "province": group.province,
        "district": group.district,
        "customer_segment": group.customer_segment,
        "description": group.description,
        "target_members": group.target_members,
        "member_count": member_count,
        "status": group.status,
        "deadline": _iso(group.deadline),
        "created_at": _iso(group.created_at),
        "has_rfq": has_rfq,
        "quote_count": quote_count,
        "is_creator": is_creator,
        "my_membership": membership_public(my_membership) if my_membership else None,
        "is_demo": group.is_demo,
    }


def membership_public(member: GroupMember) -> dict:
    return {
        "id": member.id,
        "participation_status": member.participation_status,
        "assessment_id": member.assessment_id,
        "share_contact_with_epc": member.share_contact_with_epc,
        "contact_consent_at": _iso(member.contact_consent_at),
        "joined_at": _iso(member.joined_at),
    }


def rfq_public(rfq: RFQ, *, include_contacts: list[dict] | None = None) -> dict:
    data = {
        "id": rfq.id,
        "group_id": rfq.group_id,
        "requirements": rfq.requirements,
        "required_documents": rfq.required_documents or [],
        "submission_deadline": _iso(rfq.submission_deadline),
        "status": rfq.status,
        "created_at": _iso(rfq.created_at),
    }
    if include_contacts is not None:
        data["contacts"] = include_contacts
    return data


def quote_public(quote: Quote, epc: EPCProfile | None) -> dict:
    missing = [label for key, label in QUOTE_FIELDS if getattr(quote, key) in (None, "")]
    if not quote.supporting_documents:
        missing.append("Tài liệu kèm theo")
    total = len(QUOTE_FIELDS) + 1
    return {
        "id": quote.id,
        "rfq_id": quote.rfq_id,
        "epc_id": quote.epc_id,
        "epc_name": epc.company_name if epc else "Nhà cung cấp chưa cập nhật hồ sơ",
        "epc_verification_status": epc.verification_status if epc else "unverified",
        "epc_is_verified": bool(epc and epc.verification_status == "verified"),
        "total_price": float(quote.total_price) if quote.total_price is not None else None,
        "system_capacity_kwp": float(quote.system_capacity_kwp) if quote.system_capacity_kwp is not None else None,
        "panel_brand": quote.panel_brand,
        "panel_model": quote.panel_model,
        "inverter_brand": quote.inverter_brand,
        "inverter_model": quote.inverter_model,
        "equipment_specs": quote.equipment_specs,
        "installation_scope": quote.installation_scope,
        "equipment_warranty_months": quote.equipment_warranty_months,
        "installation_warranty_months": quote.installation_warranty_months,
        "maintenance_terms": quote.maintenance_terms,
        "estimated_schedule_days": quote.estimated_schedule_days,
        "exclusions": quote.exclusions,
        "validity_date": _iso(quote.validity_date),
        "supporting_documents": quote.supporting_documents or [],
        "status": quote.status,
        "created_at": _iso(quote.created_at),
        "updated_at": _iso(quote.updated_at),
        "missing_fields": missing,
        "completeness": round((total - len(missing)) / total * 100),
        "price_per_kwp": (
            round(float(quote.total_price) / float(quote.system_capacity_kwp))
            if quote.total_price and quote.system_capacity_kwp
            else None
        ),
    }
