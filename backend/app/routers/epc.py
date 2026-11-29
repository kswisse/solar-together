from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import audit, demo
from ..db import get_db
from ..deps import require_epc
from ..models import EPCProfile, Group, GroupMember, Quote, RFQ, User
from ..schemas import EPCProfileIn, VerificationSubmitIn
from ..serializers import epc_profile, group_public, quote_public, rfq_public
from .groups import _aggregate, _member_count
from .quotes import _deadline_passed

router = APIRouter(prefix="/epc", tags=["epc"])


def _my_profile(db: Session, user: User) -> EPCProfile:
    profile = db.scalar(select(EPCProfile).where(EPCProfile.user_id == user.id))
    if profile is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy hồ sơ nhà cung cấp.")
    return profile


def _consented_contacts(db: Session, group_id: int) -> list[dict]:
    """Contact details of members who explicitly opted in for this group. Members who
    did not opt in are never included, regardless of who asks."""
    rows = db.execute(
        select(User.full_name, User.phone, GroupMember.joined_at, GroupMember.contact_consent_at)
        .join(GroupMember, GroupMember.customer_id == User.id)
        .where(
            GroupMember.group_id == group_id,
            GroupMember.participation_status == "interested",
            GroupMember.share_contact_with_epc.is_(True),
            User.phone.is_not(None),
        )
    ).all()
    return [
        {
            "full_name": name,
            # Masked in demo mode so no phone number typed into the demo reaches an EPC.
            "phone": demo.mask_phone(phone),
            "joined_at": joined.isoformat() if joined else None,
            "consent_at": consent.isoformat() if consent else None,
        }
        for name, phone, joined, consent in rows
    ]


@router.get("/me")
def get_profile(user: User = Depends(require_epc), db: Session = Depends(get_db)):
    return epc_profile(_my_profile(db, user), include_private=True)


@router.patch("/me")
def update_profile(
    payload: EPCProfileIn,
    user: User = Depends(require_epc),
    db: Session = Depends(get_db),
):
    profile = _my_profile(db, user)
    profile.company_name = payload.company_name.strip()
    profile.tax_code = (payload.tax_code or "").strip() or None
    profile.description = payload.description
    profile.services = [item.strip() for item in payload.services if item.strip()]
    profile.operating_provinces = [item.strip() for item in payload.operating_provinces if item.strip()]
    audit.record(
        db,
        actor_id=user.id,
        action="epc_profile.updated",
        entity_type="epc_profile",
        entity_id=profile.id,
    )
    db.commit()
    return epc_profile(profile, include_private=True)


@router.post("/me/verification")
def submit_verification(
    payload: VerificationSubmitIn,
    user: User = Depends(require_epc),
    db: Session = Depends(get_db),
):
    profile = _my_profile(db, user)
    if profile.verification_status == "verified":
        raise HTTPException(status.HTTP_409_CONFLICT, "Hồ sơ của bạn đã được xác minh.")
    profile.verification_documents = [doc.strip() for doc in payload.documents if doc.strip()]
    profile.verification_status = "pending"
    profile.verification_note = None
    profile.submitted_at = datetime.now(timezone.utc)
    audit.record(
        db,
        actor_id=user.id,
        action="epc_verification.submitted",
        entity_type="epc_profile",
        entity_id=profile.id,
        detail={"documents": len(profile.verification_documents)},
    )
    db.commit()
    return epc_profile(profile, include_private=True)


@router.get("/rfqs")
def list_rfqs(user: User = Depends(require_epc), db: Session = Depends(get_db)):
    rows = db.execute(
        select(RFQ, Group)
        .join(Group, RFQ.group_id == Group.id)
        .where(
            RFQ.status == "open",
            Group.status == "receiving_quotes",
            RFQ.submission_deadline > datetime.now(timezone.utc),
        )
        .order_by(RFQ.submission_deadline.asc())
    ).all()
    my_quotes = {
        quote.rfq_id: quote
        for quote in db.scalars(select(Quote).where(Quote.epc_id == user.id)).all()
    }
    items = []
    for rfq, group in rows:
        count = _member_count(db, group.id)
        items.append(
            {
                "rfq": rfq_public(rfq),
                "group": group_public(group, member_count=count, has_rfq=True),
                "aggregate": _aggregate(db, group.id, count),
                "my_quote_id": my_quotes[rfq.id].id if rfq.id in my_quotes else None,
                "my_quote_status": my_quotes[rfq.id].status if rfq.id in my_quotes else None,
            }
        )
    return {"items": items, "total": len(items)}


@router.get("/rfqs/{rfq_id}")
def get_rfq(rfq_id: int, user: User = Depends(require_epc), db: Session = Depends(get_db)):
    rfq = db.get(RFQ, rfq_id)
    if rfq is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy yêu cầu báo giá.")
    group = db.get(Group, rfq.group_id)
    if group is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy nhóm mua chung.")
    count = _member_count(db, group.id)
    my_quote = db.scalar(select(Quote).where(Quote.rfq_id == rfq.id, Quote.epc_id == user.id))
    open_now = (
        rfq.status == "open"
        and group.status == "receiving_quotes"
        and not _deadline_passed(rfq)
    )
    data = rfq_public(
        rfq, include_contacts=_consented_contacts(db, group.id) if open_now else None
    )
    if not open_now:
        data["contacts"] = []
        data["contacts_withheld_reason"] = (
            "Yêu cầu báo giá đã đóng hoặc quá hạn nên thông tin liên hệ không còn được chia sẻ."
        )
    return {
        "rfq": data,
        "group": group_public(group, member_count=count, has_rfq=True),
        "aggregate": _aggregate(db, group.id, count),
        "my_quote": quote_public(my_quote, _my_profile(db, user)) if my_quote else None,
        "deadline_passed": not open_now,
    }


@router.get("/quotes")
def list_my_quotes(user: User = Depends(require_epc), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Quote, RFQ, Group)
        .join(RFQ, Quote.rfq_id == RFQ.id)
        .join(Group, RFQ.group_id == Group.id)
        .where(Quote.epc_id == user.id)
        .order_by(Quote.created_at.desc())
    ).all()
    profile = _my_profile(db, user)
    return {
        "items": [
            {
                "quote": quote_public(quote, profile),
                "rfq_id": rfq.id,
                "rfq_status": rfq.status,
                "submission_deadline": rfq.submission_deadline.isoformat(),
                "group": group_public(group, member_count=_member_count(db, group.id), has_rfq=True),
            }
            for quote, rfq, group in rows
        ]
    }
