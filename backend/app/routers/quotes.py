from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import audit
from ..db import get_db
from ..deps import require_epc
from ..models import EPCProfile, Quote, RFQ, User
from ..schemas import QuoteIn, QuoteUpdateIn
from ..serializers import quote_public

router = APIRouter(tags=["quotes"])


def _deadline_passed(rfq: RFQ) -> bool:
    deadline = rfq.submission_deadline
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    return deadline < datetime.now(timezone.utc)


def _open_rfq_or_409(db: Session, rfq_id: int) -> RFQ:
    rfq = db.get(RFQ, rfq_id)
    if rfq is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy yêu cầu báo giá.")
    if rfq.status != "open" or _deadline_passed(rfq):
        raise HTTPException(status.HTTP_409_CONFLICT, "Yêu cầu báo giá đã đóng.")
    return rfq


@router.post("/rfqs/{rfq_id}/quotes", status_code=status.HTTP_201_CREATED)
def submit_quote(
    rfq_id: int,
    payload: QuoteIn,
    user: User = Depends(require_epc),
    db: Session = Depends(get_db),
):
    rfq = _open_rfq_or_409(db, rfq_id)
    existing = db.scalar(
        select(Quote).where(Quote.rfq_id == rfq.id, Quote.epc_id == user.id)
    )
    if existing:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Bạn đã gửi báo giá cho yêu cầu này. Hãy chỉnh sửa báo giá hiện có.",
        )
    quote = Quote(rfq_id=rfq.id, epc_id=user.id, **payload.model_dump())
    db.add(quote)
    db.flush()
    audit.record(
        db,
        actor_id=user.id,
        action="quote.submitted",
        entity_type="quote",
        entity_id=quote.id,
        detail={"rfq_id": rfq.id, "total_price": float(quote.total_price)},
    )
    db.commit()
    db.refresh(quote)
    epc = db.scalar(select(EPCProfile).where(EPCProfile.user_id == user.id))
    return quote_public(quote, epc)


@router.patch("/quotes/{quote_id}")
def update_quote(
    quote_id: int,
    payload: QuoteUpdateIn,
    user: User = Depends(require_epc),
    db: Session = Depends(get_db),
):
    quote = db.get(Quote, quote_id)
    if quote is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy báo giá.")
    if quote.epc_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bạn chỉ được sửa báo giá của chính mình.")
    if quote.status != "submitted":
        raise HTTPException(status.HTTP_409_CONFLICT, "Báo giá này không còn ở trạng thái có thể sửa.")
    rfq = _open_rfq_or_409(db, quote.rfq_id)

    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Không có nội dung nào để cập nhật.")
    for field, value in changes.items():
        setattr(quote, field, value)

    audit.record(
        db,
        actor_id=user.id,
        action="quote.updated",
        entity_type="quote",
        entity_id=quote.id,
        detail={"rfq_id": rfq.id, "fields": sorted(changes)},
    )
    db.commit()
    db.refresh(quote)
    epc = db.scalar(select(EPCProfile).where(EPCProfile.user_id == user.id))
    return quote_public(quote, epc)
