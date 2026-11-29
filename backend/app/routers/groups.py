from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import audit
from ..db import get_db
from ..deps import get_current_user, get_optional_user, require_customer
from ..models import (
    CustomerProfile,
    EPCProfile,
    Group,
    GroupMember,
    Quote,
    RFQ,
    SolarAssessment,
    User,
)
from ..schemas import GroupIn, GroupStatusIn, JoinIn, MembershipUpdateIn, RFQIn
from ..serializers import group_public, membership_public, quote_public, rfq_public

router = APIRouter(prefix="/groups", tags=["groups"])

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "gathering": {"normalizing", "cancelled"},
    "normalizing": {"receiving_quotes", "cancelled"},
    "receiving_quotes": {"comparing", "closed", "cancelled"},
    "comparing": {"closed", "cancelled"},
    "closed": set(),
    "cancelled": set(),
}

JOINABLE_STATUSES = {"gathering", "normalizing"}


def _get_group(db: Session, group_id: int) -> Group:
    group = db.get(Group, group_id)
    if group is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy nhóm mua chung.")
    return group


def _is_manager(group: Group, user: User | None) -> bool:
    return bool(user and (user.role == "admin" or group.created_by == user.id))


def _member_count(db: Session, group_id: int) -> int:
    return (
        db.scalar(
            select(func.count(GroupMember.id)).where(
                GroupMember.group_id == group_id,
                GroupMember.participation_status == "interested",
            )
        )
        or 0
    )


def _rfq_for(db: Session, group_id: int) -> RFQ | None:
    return db.scalar(select(RFQ).where(RFQ.group_id == group_id))


def _quote_count(db: Session, group_id: int) -> int:
    return (
        db.scalar(
            select(func.count(Quote.id))
            .join(RFQ, Quote.rfq_id == RFQ.id)
            .where(RFQ.group_id == group_id, Quote.status == "submitted")
        )
        or 0
    )


def _set_consent(member: GroupMember, share: bool) -> None:
    """Keep the boolean and the evidence timestamp in step, so a granted consent always
    carries a time it was granted and a withdrawal clears it."""
    member.share_contact_with_epc = share
    member.contact_consent_at = datetime.now(timezone.utc) if share else None


def _my_membership(db: Session, group_id: int, user: User | None) -> GroupMember | None:
    if user is None or user.role != "customer":
        return None
    return db.scalar(
        select(GroupMember).where(
            GroupMember.group_id == group_id, GroupMember.customer_id == user.id
        )
    )


def _aggregate(db: Session, group_id: int, member_count: int) -> dict | None:
    """Group-level numbers only, and only once the group is big enough that no single
    member's figures can be inferred from the total."""
    if member_count < 3:
        return None
    rows = db.execute(
        select(SolarAssessment.calculated_results, SolarAssessment.monthly_bill)
        .join(GroupMember, GroupMember.assessment_id == SolarAssessment.id)
        .where(
            GroupMember.group_id == group_id,
            GroupMember.participation_status == "interested",
        )
    ).all()
    capacities = [
        float(result["results"]["capacity_kwp"])
        for result, _ in rows
        if result and result.get("results")
    ]
    bills = [float(bill) for _, bill in rows if bill is not None]
    return {
        "members_with_assessment": len(rows),
        "total_estimated_capacity_kwp": round(sum(capacities), 1),
        "average_monthly_bill": int(sum(bills) / len(bills)) if bills else None,
        "note": "Số liệu tổng hợp từ bản ước tính của thành viên; không phải khảo sát kỹ thuật.",
    }


@router.get("")
def list_groups(
    province: str | None = None,
    customer_segment: str | None = None,
    group_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=9, ge=1, le=50),
    mine: bool = False,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    filters = []
    if province:
        filters.append(Group.province == province)
    if customer_segment:
        filters.append(Group.customer_segment == customer_segment)
    if group_status:
        filters.append(Group.status == group_status)
    if mine and user is not None:
        filters.append(
            Group.id.in_(
                select(GroupMember.group_id).where(
                    GroupMember.customer_id == user.id,
                    GroupMember.participation_status == "interested",
                )
            )
        )

    total = db.scalar(select(func.count(Group.id)).where(*filters)) or 0
    rows = db.scalars(
        select(Group)
        .where(*filters)
        .order_by(Group.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    items = []
    for group in rows:
        count = _member_count(db, group.id)
        items.append(
            group_public(
                group,
                member_count=count,
                quote_count=_quote_count(db, group.id),
                has_rfq=_rfq_for(db, group.id) is not None,
                my_membership=_my_membership(db, group.id, user),
                is_creator=bool(user and group.created_by == user.id),
            )
        )
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": max(1, (total + page_size - 1) // page_size),
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_group(
    payload: GroupIn,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    group = Group(
        name=payload.name.strip(),
        province=payload.province.strip(),
        district=(payload.district or "").strip() or None,
        customer_segment=payload.customer_segment,
        description=payload.description.strip(),
        target_members=payload.target_members,
        deadline=payload.deadline,
        created_by=user.id,
        status="gathering",
    )
    db.add(group)
    db.flush()
    db.add(GroupMember(group_id=group.id, customer_id=user.id, participation_status="interested"))
    audit.record(
        db,
        actor_id=user.id,
        action="group.created",
        entity_type="group",
        entity_id=group.id,
        detail={"name": group.name, "province": group.province},
    )
    db.commit()
    db.refresh(group)
    return group_public(
        group,
        member_count=1,
        my_membership=_my_membership(db, group.id, user),
        is_creator=True,
    )


@router.get("/{group_id}")
def get_group(
    group_id: int,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    group = _get_group(db, group_id)
    count = _member_count(db, group_id)
    rfq = _rfq_for(db, group_id)
    data = group_public(
        group,
        member_count=count,
        quote_count=_quote_count(db, group_id),
        has_rfq=rfq is not None,
        my_membership=_my_membership(db, group_id, user),
        is_creator=bool(user and group.created_by == user.id),
    )
    data["aggregate"] = _aggregate(db, group_id, count)
    data["can_manage"] = _is_manager(group, user)
    data["next_actions"] = _next_actions(group, user, rfq)
    return data


def _next_actions(group: Group, user: User | None, rfq: RFQ | None) -> list[str]:
    actions: list[str] = []
    if group.status in JOINABLE_STATUSES:
        actions.append("Tham gia nhóm để nhận thông tin khi nhóm gửi yêu cầu báo giá.")
    if _is_manager(group, user):
        if group.status == "gathering":
            actions.append("Chuyển nhóm sang bước chuẩn hóa yêu cầu khi đã đủ thành viên.")
        if group.status == "normalizing" and rfq is None:
            actions.append("Tạo yêu cầu báo giá để gửi tới các nhà cung cấp EPC.")
        if group.status == "receiving_quotes":
            actions.append("Chuyển sang bước so sánh khi đã nhận đủ báo giá hoặc hết hạn.")
        if group.status == "comparing":
            actions.append("Xem bảng so sánh và tự lựa chọn nhà cung cấp cho công trình của bạn.")
    if group.status == "comparing":
        actions.append("Mở trang so sánh báo giá. Việc lựa chọn nhà cung cấp là quyết định riêng của bạn.")
    if group.status in {"closed", "cancelled"}:
        actions.append("Nhóm đã kết thúc. Bạn vẫn có thể xem lại thông tin và báo giá đã nhận.")
    return actions


@router.post("/{group_id}/join", status_code=status.HTTP_201_CREATED)
def join_group(
    group_id: int,
    payload: JoinIn,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    group = _get_group(db, group_id)
    if group.status not in JOINABLE_STATUSES:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Nhóm đã qua bước tập hợp nhu cầu nên không thể tham gia mới.",
        )

    assessment = None
    if payload.assessment_id is not None:
        assessment = db.get(SolarAssessment, payload.assessment_id)
        if assessment is None or assessment.customer_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy bản ước tính của bạn.")

    member = _my_membership(db, group_id, user)
    if member is None:
        member = GroupMember(
            group_id=group_id,
            customer_id=user.id,
            participation_status="interested",
            assessment_id=assessment.id if assessment else None,
        )
        _set_consent(member, payload.share_contact_with_epc)
        db.add(member)
    else:
        if member.participation_status == "interested":
            raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã là thành viên của nhóm này.")
        member.participation_status = "interested"
        member.assessment_id = assessment.id if assessment else member.assessment_id
        _set_consent(member, payload.share_contact_with_epc)

    profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
    if profile and payload.share_contact_with_epc:
        profile.consent_share_contact = True

    db.commit()
    db.refresh(member)
    return membership_public(member)


@router.delete("/{group_id}/join", status_code=status.HTTP_200_OK)
def leave_group(
    group_id: int,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    group = _get_group(db, group_id)
    if group.created_by == user.id:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Người tạo nhóm không thể rời nhóm. Bạn có thể hủy nhóm nếu chưa phát sinh báo giá.",
        )
    member = _my_membership(db, group_id, user)
    if member is None or member.participation_status != "interested":
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn chưa tham gia nhóm này.")
    member.participation_status = "withdrawn"
    db.commit()
    return {"ok": True, "participation_status": "withdrawn"}


@router.patch("/{group_id}/membership")
def update_membership(
    group_id: int,
    payload: MembershipUpdateIn,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    group = _get_group(db, group_id)
    member = _my_membership(db, group_id, user)
    if member is None or member.participation_status != "interested":
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn chưa tham gia nhóm này.")
    if group.status in {"closed", "cancelled"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "Nhóm đã kết thúc, không thể cập nhật.")

    if payload.assessment_id is not None:
        assessment = db.get(SolarAssessment, payload.assessment_id)
        if assessment is None or assessment.customer_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy bản ước tính của bạn.")
        member.assessment_id = assessment.id
    if payload.share_contact_with_epc is not None:
        _set_consent(member, payload.share_contact_with_epc)
        if payload.share_contact_with_epc:
            profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
            if profile:
                profile.consent_share_contact = True

    db.commit()
    db.refresh(member)
    return membership_public(member)


@router.patch("/{group_id}/status")
def change_status(
    group_id: int,
    payload: GroupStatusIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = _get_group(db, group_id)
    if not _is_manager(group, user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Chỉ người tạo nhóm hoặc quản trị viên được đổi trạng thái.")
    if payload.status == group.status:
        return {"status": group.status}
    if payload.status not in ALLOWED_TRANSITIONS[group.status]:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Không thể chuyển từ trạng thái {group.status} sang {payload.status}.",
        )
    previous = group.status
    group.status = payload.status
    audit.record(
        db,
        actor_id=user.id,
        action="group.status_changed",
        entity_type="group",
        entity_id=group.id,
        detail={"from": previous, "to": payload.status},
    )
    db.commit()
    return {"status": group.status}


@router.post("/{group_id}/rfq", status_code=status.HTTP_201_CREATED)
def create_rfq(
    group_id: int,
    payload: RFQIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = _get_group(db, group_id)
    if not _is_manager(group, user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Chỉ người tạo nhóm hoặc quản trị viên được tạo RFQ.")
    if group.status not in {"gathering", "normalizing"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "Nhóm không ở giai đoạn có thể gửi yêu cầu báo giá.")
    if _rfq_for(db, group_id) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Nhóm này đã có yêu cầu báo giá.")
    if _member_count(db, group_id) < 2:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Cần ít nhất 2 thành viên quan tâm trước khi gửi yêu cầu báo giá.",
        )

    rfq = RFQ(
        group_id=group_id,
        requirements=payload.requirements.strip(),
        required_documents=[doc.strip() for doc in payload.required_documents if doc.strip()],
        submission_deadline=payload.submission_deadline,
        created_by=user.id,
        status="open",
    )
    db.add(rfq)
    db.flush()
    group.status = "receiving_quotes"
    audit.record(
        db,
        actor_id=user.id,
        action="rfq.created",
        entity_type="rfq",
        entity_id=rfq.id,
        detail={"group_id": group_id},
    )
    db.commit()
    db.refresh(rfq)
    return rfq_public(rfq)


@router.get("/{group_id}/rfq")
def get_rfq(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = _get_group(db, group_id)
    rfq = _rfq_for(db, group_id)
    if rfq is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Nhóm chưa có yêu cầu báo giá.")
    if not _is_manager(group, user) and _my_membership(db, group_id, user) is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Chỉ thành viên nhóm mới xem được yêu cầu báo giá.")
    return rfq_public(rfq)


@router.get("/{group_id}/quotes")
def get_group_quotes(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = _get_group(db, group_id)
    membership = _my_membership(db, group_id, user)
    if not _is_manager(group, user) and (membership is None or membership.participation_status != "interested"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Chỉ thành viên nhóm mới xem được báo giá.")
    rfq = _rfq_for(db, group_id)
    if rfq is None:
        return {"rfq": None, "items": []}

    rows = db.execute(
        select(Quote, EPCProfile)
        .join(EPCProfile, EPCProfile.user_id == Quote.epc_id)
        .where(Quote.rfq_id == rfq.id, Quote.status == "submitted")
        .order_by(Quote.total_price.asc().nulls_last(), Quote.created_at.asc())
    ).all()
    return {
        "rfq": rfq_public(rfq),
        "items": [quote_public(quote, epc) for quote, epc in rows],
        "label": "Giá minh họa – không phải báo giá thực tế" if group.is_demo else None,
    }
