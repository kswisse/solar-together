from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import audit
from ..db import get_db
from ..deps import require_admin
from ..models import (
    GROUP_STATUSES,
    AuditLog,
    Complaint,
    CustomerProfile,
    EPCProfile,
    Group,
    GroupMember,
    Quote,
    RFQ,
    User,
)
from ..schemas import ComplaintResolveIn, UserStatusIn, VerificationReviewIn
from ..serializers import QUOTE_FIELDS, epc_profile, group_public, quote_public, user_admin
from .groups import _member_count

router = APIRouter(prefix="/admin", tags=["admin"])

LIMIT = 200


def _reviewer(db: Session, profile: EPCProfile) -> dict | None:
    if profile.reviewed_by is None:
        return None
    reviewer = db.get(User, profile.reviewed_by)
    if reviewer is None:
        return None
    return {"id": reviewer.id, "full_name": reviewer.full_name, "email": reviewer.email}


def _profile(db: Session, user: User):
    if user.role == "customer":
        return db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
    if user.role == "epc":
        return db.scalar(select(EPCProfile).where(EPCProfile.user_id == user.id))
    return None


@router.get("/overview")
def overview(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    def count(model, *filters):
        return db.scalar(select(func.count()).select_from(model).where(*filters)) or 0

    return {
        "users": {
            "total": count(User),
            "customers": count(User, User.role == "customer"),
            "epcs": count(User, User.role == "epc"),
            "admins": count(User, User.role == "admin"),
            "suspended": count(User, User.status == "suspended"),
        },
        "groups": {
            "total": count(Group),
            "gathering": count(Group, Group.status == "gathering"),
            "receiving_quotes": count(Group, Group.status == "receiving_quotes"),
            "comparing": count(Group, Group.status == "comparing"),
            "by_status": {status: count(Group, Group.status == status) for status in GROUP_STATUSES},
        },
        "quotes": {
            "total": count(Quote, Quote.status == "submitted"),
            "missing_information": count(
                Quote,
                Quote.status == "submitted",
                or_(*[getattr(Quote, key).is_(None) for key, _ in QUOTE_FIELDS]),
            ),
        },
        "pending_verifications": count(EPCProfile, EPCProfile.verification_status == "pending"),
        "open_complaints": count(Complaint, Complaint.status == "open"),
    }


@router.get("/users")
def list_users(
    role: str | None = None,
    user_status: str | None = Query(default=None, alias="status"),
    q: str | None = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    filters = []
    if role:
        filters.append(User.role == role)
    if user_status:
        filters.append(User.status == user_status)
    if q:
        like = f"%{q.strip().lower()}%"
        filters.append(or_(func.lower(User.full_name).like(like), func.lower(User.email).like(like)))
    rows = db.scalars(
        select(User).where(*filters).order_by(User.created_at.desc()).limit(LIMIT)
    ).all()
    total = db.scalar(select(func.count(User.id)).where(*filters)) or 0
    return {
        "items": [user_admin(user, _profile(db, user)) for user in rows],
        "total": total,
        "limited": total > len(rows),
    }


@router.patch("/users/{user_id}/status")
def set_user_status(
    user_id: int,
    payload: UserStatusIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy người dùng.")
    if target.id == admin.id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn không thể đổi trạng thái của chính mình.")
    if target.role == "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Không thể thay đổi trạng thái tài khoản quản trị khác.")
    if target.status == "pending_deletion":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Tài khoản đang chờ xóa dữ liệu. Không thể kích hoạt lại qua thao tác này.",
        )
    previous = target.status
    target.status = payload.status
    audit.record(
        db,
        actor_id=admin.id,
        action="user.status_changed",
        entity_type="user",
        entity_id=target.id,
        detail={"from": previous, "to": payload.status},
    )
    db.commit()
    return user_admin(target, _profile(db, target))


@router.get("/epcs")
def list_epcs(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.execute(
        select(User, EPCProfile)
        .join(EPCProfile, EPCProfile.user_id == User.id)
        .order_by(User.created_at.desc())
        .limit(LIMIT)
    ).all()
    total = db.scalar(select(func.count(EPCProfile.id))) or 0
    items = []
    for user, profile in rows:
        quote_count = (
            db.scalar(
                select(func.count(Quote.id)).where(
                    Quote.epc_id == user.id, Quote.status == "submitted"
                )
            )
            or 0
        )
        items.append(
            {
                "id": user.id,
                "user_id": user.id,
                "full_name": user.full_name,
                "email": user.email,
                "status": user.status,
                "created_at": user.created_at.isoformat(),
                "quote_count": quote_count,
                "profile": epc_profile(
                    profile, include_private=True, reviewer=_reviewer(db, profile)
                ),
            }
        )
    return {"items": items, "total": total, "limited": total > len(items)}


@router.post("/epcs/{user_id}/review")
def review_epc(
    user_id: int,
    payload: VerificationReviewIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    profile = db.scalar(select(EPCProfile).where(EPCProfile.user_id == user_id))
    if target is None or profile is None or target.role != "epc":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy hồ sơ nhà cung cấp.")
    if profile.verification_status == "unverified":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Hồ sơ chưa được gửi xác minh nên chưa thể xét duyệt.",
        )
    previous = profile.verification_status
    profile.verification_status = "verified" if payload.decision == "approved" else "rejected"
    profile.verification_note = payload.note
    profile.reviewed_at = datetime.now(timezone.utc)
    profile.reviewed_by = admin.id
    audit.record(
        db,
        actor_id=admin.id,
        action="epc_verification.reviewed",
        entity_type="epc_profile",
        entity_id=profile.id,
        detail={
            "decision": payload.decision,
            "note": payload.note,
            "from": previous,
            "documents": profile.verification_documents or [],
        },
    )
    db.commit()
    return epc_profile(profile, include_private=True, reviewer=_reviewer(db, profile))


@router.get("/groups")
def list_groups(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(Group).order_by(Group.created_at.desc()).limit(LIMIT)).all()
    total = db.scalar(select(func.count(Group.id))) or 0
    items = []
    for group in rows:
        data = group_public(group, member_count=_member_count(db, group.id))
        creator = db.get(User, group.created_by)
        data["creator"] = {"id": creator.id, "full_name": creator.full_name, "email": creator.email} if creator else None
        items.append(data)
    return {"items": items, "total": total, "limited": total > len(rows)}


@router.get("/quotes")
def list_quotes(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Quote, RFQ, Group, EPCProfile)
        .join(RFQ, Quote.rfq_id == RFQ.id)
        .join(Group, RFQ.group_id == Group.id)
        .join(EPCProfile, EPCProfile.user_id == Quote.epc_id)
        .order_by(Quote.created_at.desc())
        .limit(LIMIT)
    ).all()
    total = db.scalar(select(func.count(Quote.id))) or 0
    return {
        "items": [
            {
                "quote": quote_public(quote, epc),
                "rfq_id": rfq.id,
                "group": {"id": group.id, "name": group.name, "status": group.status},
            }
            for quote, rfq, group, epc in rows
        ],
        "total": total,
        "limited": total > len(rows),
    }


@router.get("/complaints")
def list_complaints(
    complaint_status: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    filters = []
    if complaint_status:
        filters.append(Complaint.status == complaint_status)
    rows = db.scalars(
        select(Complaint).where(*filters).order_by(Complaint.created_at.desc()).limit(LIMIT)
    ).all()
    total = db.scalar(select(func.count(Complaint.id)).where(*filters)) or 0
    items = []
    for row in rows:
        reporter = db.get(User, row.user_id)
        items.append(
            {
                "id": row.id,
                "subject": row.subject,
                "body": row.body,
                "status": row.status,
                "admin_note": row.admin_note,
                "related_group_id": row.related_group_id,
                "created_at": row.created_at.isoformat(),
                "resolved_at": row.resolved_at.isoformat() if row.resolved_at else None,
                "reporter": {"id": reporter.id, "full_name": reporter.full_name, "email": reporter.email}
                if reporter
                else None,
            }
        )
    return {"items": items, "total": total, "limited": total > len(items)}


@router.patch("/complaints/{complaint_id}")
def resolve_complaint(
    complaint_id: int,
    payload: ComplaintResolveIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    complaint = db.get(Complaint, complaint_id)
    if complaint is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy khiếu nại.")
    if complaint.status == "resolved":
        raise HTTPException(status.HTTP_409_CONFLICT, "Khiếu nại này đã được xử lý.")
    complaint.status = "resolved"
    complaint.admin_note = payload.admin_note
    complaint.resolved_at = datetime.now(timezone.utc)
    audit.record(
        db,
        actor_id=admin.id,
        action="complaint.resolved",
        entity_type="complaint",
        entity_id=complaint.id,
        detail={"note": payload.admin_note},
    )
    db.commit()
    return {"id": complaint.id, "status": complaint.status}


@router.get("/audit-log")
def audit_log(
    limit: int = Query(default=100, ge=1, le=500),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(AuditLog, User)
        .outerjoin(User, AuditLog.actor_id == User.id)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": log.id,
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "detail": log.detail,
                "created_at": log.created_at.isoformat(),
                "actor": {"id": actor.id, "full_name": actor.full_name, "role": actor.role}
                if actor
                else None,
            }
            for log, actor in rows
        ]
    }
