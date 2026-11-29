"""Database model. Enum-like columns use CHECK constraints so the same schema runs on
PostgreSQL (production/migrations) and SQLite (test suite)."""

from datetime import date, datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base

GROUP_STATUSES = (
    "gathering",
    "normalizing",
    "receiving_quotes",
    "comparing",
    "closed",
    "cancelled",
)
CUSTOMER_TYPES = ("household", "shop", "small_business", "sme")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('customer','epc','admin')", name="ck_users_role"),
        CheckConstraint(
            "status IN ('active','suspended','pending_deletion')", name="ck_users_status"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default="active")
    phone: Mapped[str | None] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class CustomerProfile(Base):
    __tablename__ = "customer_profiles"
    __table_args__ = (UniqueConstraint("user_id", name="uq_customer_profiles_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    customer_type: Mapped[str | None] = mapped_column(String(30))
    province: Mapped[str | None] = mapped_column(String(80))
    district: Mapped[str | None] = mapped_column(String(80))
    contact_preference: Mapped[str] = mapped_column(String(30), default="platform_only")
    consent_share_contact: Mapped[bool] = mapped_column(default=False)
    consent_privacy_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class EPCProfile(Base):
    __tablename__ = "epc_profiles"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_epc_profiles_user"),
        CheckConstraint(
            "verification_status IN ('unverified','pending','verified','rejected')",
            name="ck_epc_verification_status",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    company_name: Mapped[str] = mapped_column(String(160))
    tax_code: Mapped[str | None] = mapped_column(String(40))
    description: Mapped[str | None] = mapped_column(Text)
    services: Mapped[list] = mapped_column(JSON, default=list)
    operating_provinces: Mapped[list] = mapped_column(JSON, default=list)
    verification_status: Mapped[str] = mapped_column(String(20), default="unverified")
    verification_documents: Mapped[list] = mapped_column(JSON, default=list)
    verification_note: Mapped[str | None] = mapped_column(Text)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class SolarAssessment(Base):
    __tablename__ = "solar_assessments"
    __table_args__ = (
        CheckConstraint("estimate_status IN ('ok','insufficient_data')", name="ck_assessment_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    customer_type: Mapped[str] = mapped_column(String(30))
    province: Mapped[str] = mapped_column(String(80))
    district: Mapped[str | None] = mapped_column(String(80))
    monthly_bill: Mapped[float | None] = mapped_column(Numeric(14, 0))
    monthly_consumption_kwh: Mapped[float | None] = mapped_column(Numeric(12, 1))
    daytime_ratio: Mapped[float | None] = mapped_column(Numeric(4, 3))
    roof_area_m2: Mapped[float | None] = mapped_column(Numeric(10, 1))
    roof_authorization: Mapped[str] = mapped_column(String(30), default="unknown")
    timeframe: Mapped[str] = mapped_column(String(30), default="researching")
    input_assumptions: Mapped[dict] = mapped_column(JSON, default=dict)
    calculated_results: Mapped[dict] = mapped_column(JSON, default=dict)
    estimate_status: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Group(Base):
    __tablename__ = "groups"
    __table_args__ = (
        CheckConstraint(
            "status IN ('gathering','normalizing','receiving_quotes','comparing','closed','cancelled')",
            name="ck_groups_status",
        ),
        Index("ix_groups_status", "status"),
        Index("ix_groups_province", "province"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    province: Mapped[str] = mapped_column(String(80))
    district: Mapped[str | None] = mapped_column(String(80))
    customer_segment: Mapped[str] = mapped_column(String(30))
    description: Mapped[str] = mapped_column(Text)
    target_members: Mapped[int] = mapped_column(Integer, default=5)
    status: Mapped[str] = mapped_column(String(30), default="gathering")
    deadline: Mapped[date | None] = mapped_column(Date)
    is_demo: Mapped[bool] = mapped_column(default=False)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class GroupMember(Base):
    __tablename__ = "group_members"
    __table_args__ = (
        UniqueConstraint("group_id", "customer_id", name="uq_group_members_pair"),
        Index("ix_group_members_customer", "customer_id"),
        CheckConstraint(
            "participation_status IN ('interested','withdrawn')", name="ck_group_members_status"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"))
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    participation_status: Mapped[str] = mapped_column(String(20), default="interested")
    assessment_id: Mapped[int | None] = mapped_column(ForeignKey("solar_assessments.id"))
    share_contact_with_epc: Mapped[bool] = mapped_column(default=False)
    contact_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class RFQ(Base):
    __tablename__ = "rfqs"
    __table_args__ = (
        UniqueConstraint("group_id", name="uq_rfqs_group"),
        CheckConstraint("status IN ('open','closed')", name="ck_rfqs_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"))
    requirements: Mapped[str] = mapped_column(Text)
    required_documents: Mapped[list] = mapped_column(JSON, default=list)
    submission_deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default="open")
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Quote(Base):
    __tablename__ = "quotes"
    __table_args__ = (
        UniqueConstraint("rfq_id", "epc_id", name="uq_quotes_rfq_epc"),
        Index("ix_quotes_rfq", "rfq_id"),
        Index("ix_quotes_epc", "epc_id"),
        CheckConstraint("status IN ('submitted','withdrawn')", name="ck_quotes_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    rfq_id: Mapped[int] = mapped_column(ForeignKey("rfqs.id", ondelete="CASCADE"))
    epc_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    total_price: Mapped[float | None] = mapped_column(Numeric(16, 0))
    system_capacity_kwp: Mapped[float | None] = mapped_column(Numeric(10, 2))
    panel_brand: Mapped[str | None] = mapped_column(String(80))
    panel_model: Mapped[str | None] = mapped_column(String(80))
    inverter_brand: Mapped[str | None] = mapped_column(String(80))
    inverter_model: Mapped[str | None] = mapped_column(String(80))
    equipment_specs: Mapped[str | None] = mapped_column(Text)
    installation_scope: Mapped[str | None] = mapped_column(Text)
    equipment_warranty_months: Mapped[int | None] = mapped_column(Integer)
    installation_warranty_months: Mapped[int | None] = mapped_column(Integer)
    maintenance_terms: Mapped[str | None] = mapped_column(Text)
    estimated_schedule_days: Mapped[int | None] = mapped_column(Integer)
    exclusions: Mapped[str | None] = mapped_column(Text)
    validity_date: Mapped[date | None] = mapped_column(Date)
    supporting_documents: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(20), default="submitted")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Complaint(Base):
    __tablename__ = "complaints"
    __table_args__ = (CheckConstraint("status IN ('open','resolved')", name="ck_complaints_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    subject: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text)
    related_group_id: Mapped[int | None] = mapped_column(ForeignKey("groups.id"))
    status: Mapped[str] = mapped_column(String(20), default="open")
    admin_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_logs_created", "created_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(60))
    entity_type: Mapped[str] = mapped_column(String(40))
    entity_id: Mapped[int | None] = mapped_column(Integer)
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
