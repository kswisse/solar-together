from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import audit
from ..config import COOKIE_NAME
from ..db import get_db
from ..deps import get_current_user
from ..models import Complaint, Group, User
from ..schemas import ComplaintIn

router = APIRouter(tags=["account"])


@router.post("/account/deletion-request")
def request_deletion(
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.status == "pending_deletion":
        raise HTTPException(status.HTTP_409_CONFLICT, "Yêu cầu xóa dữ liệu đã được ghi nhận trước đó.")
    if user.role == "admin":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Tài khoản quản trị không thể tự gửi yêu cầu xóa qua giao diện.",
        )
    user.status = "pending_deletion"
    audit.record(
        db,
        actor_id=user.id,
        action="account.deletion_requested",
        entity_type="user",
        entity_id=user.id,
    )
    db.commit()
    response.delete_cookie(COOKIE_NAME, path="/")
    return {
        "ok": True,
        "message": (
            "Yêu cầu xóa dữ liệu đã được ghi nhận. Tài khoản bị khóa ngay lập tức; "
            "dữ liệu sẽ được xử lý theo thời hạn lưu trữ pháp lý áp dụng. "
            "Đây là bản MVP nên quy trình xóa thủ công cần được vận hành bởi quản trị viên."
        ),
    }


@router.post("/complaints", status_code=status.HTTP_201_CREATED)
def create_complaint(
    payload: ComplaintIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Quản trị viên xử lý khiếu nại, không tạo khiếu nại.")
    if payload.related_group_id is not None:
        group = db.get(Group, payload.related_group_id)
        if group is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy nhóm được đề cập.")
    complaint = Complaint(
        user_id=user.id,
        subject=payload.subject.strip(),
        body=payload.body.strip(),
        related_group_id=payload.related_group_id,
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    return {"id": complaint.id, "status": complaint.status}


@router.get("/account/complaints")
def my_complaints(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Complaint).where(Complaint.user_id == user.id).order_by(Complaint.created_at.desc())
    ).all()
    return {
        "items": [
            {
                "id": row.id,
                "subject": row.subject,
                "body": row.body,
                "status": row.status,
                "admin_note": row.admin_note,
                "created_at": row.created_at.isoformat(),
                "resolved_at": row.resolved_at.isoformat() if row.resolved_at else None,
            }
            for row in rows
        ]
    }
