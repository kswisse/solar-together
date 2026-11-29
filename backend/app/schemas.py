"""Input validation. Every request body is validated here before reaching a handler."""

from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

CustomerType = Literal["household", "shop", "small_business", "sme"]
RoofAuthorization = Literal["owned", "authorized", "not_authorized", "unknown"]
Timeframe = Literal["lt_3m", "3_6m", "6_12m", "gt_12m", "researching"]
GroupStatus = Literal[
    "gathering", "normalizing", "receiving_quotes", "comparing", "closed", "cancelled"
]


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    role: Literal["customer", "epc"] = "customer"
    company_name: str | None = Field(default=None, max_length=160)
    phone: str | None = Field(default=None, max_length=32)
    consent_privacy: bool

    @field_validator("consent_privacy")
    @classmethod
    def must_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Bạn cần đồng ý với chính sách quyền riêng tư để tạo tài khoản.")
        return value

    @field_validator("company_name")
    @classmethod
    def company_required_for_epc(cls, value: str | None, info):
        if info.data.get("role") == "epc" and not value:
            raise ValueError("Nhà cung cấp EPC cần nhập tên công ty.")
        return value


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class AssessmentIn(BaseModel):
    customer_type: CustomerType
    province: str = Field(min_length=1, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    monthly_bill: float | None = Field(default=None, ge=0, le=10_000_000_000)
    monthly_consumption_kwh: float | None = Field(default=None, ge=0, le=1_000_000)
    daytime_ratio: float | None = Field(default=None, ge=0, le=1)
    roof_area_m2: float | None = Field(default=None, ge=0, le=100_000)
    roof_authorization: RoofAuthorization = "unknown"
    timeframe: Timeframe = "researching"


class GroupIn(BaseModel):
    name: str = Field(min_length=5, max_length=160)
    province: str = Field(min_length=1, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    customer_segment: CustomerType
    description: str = Field(min_length=20, max_length=2000)
    target_members: int = Field(default=5, ge=2, le=200)
    deadline: date | None = None

    @field_validator("deadline")
    @classmethod
    def deadline_in_future(cls, value: date | None) -> date | None:
        if value is not None and value < date.today():
            raise ValueError("Hạn chót không được ở quá khứ.")
        return value


class JoinIn(BaseModel):
    assessment_id: int | None = None
    share_contact_with_epc: bool = False


class MembershipUpdateIn(BaseModel):
    assessment_id: int | None = None
    share_contact_with_epc: bool | None = None


class GroupStatusIn(BaseModel):
    status: GroupStatus


class RFQIn(BaseModel):
    requirements: str = Field(min_length=20, max_length=4000)
    required_documents: list[str] = Field(default_factory=list, max_length=20)
    submission_deadline: datetime

    @field_validator("submission_deadline")
    @classmethod
    def deadline_in_future(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        if value <= datetime.now(timezone.utc):
            raise ValueError("Hạn nộp báo giá phải ở tương lai.")
        return value


class QuoteIn(BaseModel):
    total_price: float = Field(gt=0, le=10_000_000_000_000)
    system_capacity_kwp: float = Field(gt=0, le=100_000)
    panel_brand: str = Field(min_length=1, max_length=80)
    panel_model: str = Field(min_length=1, max_length=80)
    inverter_brand: str = Field(min_length=1, max_length=80)
    inverter_model: str = Field(min_length=1, max_length=80)
    equipment_warranty_months: int = Field(ge=0, le=600)
    installation_warranty_months: int = Field(ge=0, le=600)
    installation_scope: str = Field(min_length=10, max_length=4000)
    validity_date: date
    equipment_specs: str | None = Field(default=None, max_length=4000)
    maintenance_terms: str | None = Field(default=None, max_length=2000)
    estimated_schedule_days: int | None = Field(default=None, ge=1, le=3650)
    exclusions: str | None = Field(default=None, max_length=2000)
    supporting_documents: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("validity_date")
    @classmethod
    def validity_not_expired(cls, value: date) -> date:
        if value < date.today():
            raise ValueError("Ngày hiệu lực báo giá không được ở quá khứ.")
        return value


class QuoteUpdateIn(BaseModel):
    total_price: float | None = Field(default=None, gt=0, le=10_000_000_000_000)
    system_capacity_kwp: float | None = Field(default=None, gt=0, le=100_000)
    panel_brand: str | None = Field(default=None, min_length=1, max_length=80)
    panel_model: str | None = Field(default=None, min_length=1, max_length=80)
    inverter_brand: str | None = Field(default=None, min_length=1, max_length=80)
    inverter_model: str | None = Field(default=None, min_length=1, max_length=80)
    equipment_warranty_months: int | None = Field(default=None, ge=0, le=600)
    installation_warranty_months: int | None = Field(default=None, ge=0, le=600)
    installation_scope: str | None = Field(default=None, min_length=10, max_length=4000)
    validity_date: date | None = None
    equipment_specs: str | None = Field(default=None, max_length=4000)
    maintenance_terms: str | None = Field(default=None, max_length=2000)
    estimated_schedule_days: int | None = Field(default=None, ge=1, le=3650)
    exclusions: str | None = Field(default=None, max_length=2000)
    supporting_documents: list[str] | None = Field(default=None, max_length=20)


class EPCProfileIn(BaseModel):
    company_name: str = Field(min_length=2, max_length=160)
    tax_code: str | None = Field(default=None, max_length=40)
    description: str | None = Field(default=None, max_length=2000)
    services: list[str] = Field(default_factory=list, max_length=20)
    operating_provinces: list[str] = Field(default_factory=list, max_length=63)


class VerificationSubmitIn(BaseModel):
    documents: list[str] = Field(min_length=1, max_length=10)


class VerificationReviewIn(BaseModel):
    decision: Literal["approved", "rejected"]
    # Required so every decision carries a written reason in the audit trail.
    note: str = Field(min_length=5, max_length=1000)


class UserStatusIn(BaseModel):
    status: Literal["active", "suspended"]


class ComplaintIn(BaseModel):
    subject: str = Field(min_length=5, max_length=160)
    body: str = Field(min_length=10, max_length=4000)
    related_group_id: int | None = None


class ComplaintResolveIn(BaseModel):
    admin_note: str = Field(min_length=5, max_length=2000)
