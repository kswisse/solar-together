from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..assumptions import estimate
from ..db import get_db
from ..deps import get_current_user, require_customer
from ..models import GroupMember, SolarAssessment, User
from ..schemas import AssessmentIn
from ..serializers import _iso

router = APIRouter(prefix="/assessments", tags=["assessments"])


def assessment_public(row: SolarAssessment) -> dict:
    return {
        "id": row.id,
        "customer_id": row.customer_id,
        "customer_type": row.customer_type,
        "province": row.province,
        "district": row.district,
        "monthly_bill": float(row.monthly_bill) if row.monthly_bill is not None else None,
        "monthly_consumption_kwh": float(row.monthly_consumption_kwh)
        if row.monthly_consumption_kwh is not None
        else None,
        "daytime_ratio": float(row.daytime_ratio) if row.daytime_ratio is not None else None,
        "roof_area_m2": float(row.roof_area_m2) if row.roof_area_m2 is not None else None,
        "roof_authorization": row.roof_authorization,
        "timeframe": row.timeframe,
        "input_assumptions": row.input_assumptions,
        "calculated_results": row.calculated_results,
        "estimate_status": row.estimate_status,
        "created_at": _iso(row.created_at),
    }


@router.post("/estimate")
def estimate_preview(payload: AssessmentIn):
    return estimate(
        monthly_bill=payload.monthly_bill,
        monthly_consumption_kwh=payload.monthly_consumption_kwh,
        daytime_ratio=payload.daytime_ratio,
        roof_area_m2=payload.roof_area_m2,
    )


@router.get("")
def list_assessments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(SolarAssessment)
        .where(SolarAssessment.customer_id == user.id)
        .order_by(SolarAssessment.created_at.desc())
    ).all()
    return [assessment_public(row) for row in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_assessment(
    payload: AssessmentIn,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    result = estimate(
        monthly_bill=payload.monthly_bill,
        monthly_consumption_kwh=payload.monthly_consumption_kwh,
        daytime_ratio=payload.daytime_ratio,
        roof_area_m2=payload.roof_area_m2,
    )
    row = SolarAssessment(
        customer_id=user.id,
        customer_type=payload.customer_type,
        province=payload.province.strip(),
        district=(payload.district or "").strip() or None,
        monthly_bill=payload.monthly_bill,
        monthly_consumption_kwh=payload.monthly_consumption_kwh,
        daytime_ratio=payload.daytime_ratio,
        roof_area_m2=payload.roof_area_m2,
        roof_authorization=payload.roof_authorization,
        timeframe=payload.timeframe,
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
    db.commit()
    db.refresh(row)
    return assessment_public(row)


@router.get("/{assessment_id}")
def get_assessment(
    assessment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.get(SolarAssessment, assessment_id)
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy bản ước tính.")
    if row.customer_id != user.id and user.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bạn không có quyền xem bản ước tính này.")
    return assessment_public(row)


@router.delete("/{assessment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_assessment(
    assessment_id: int,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    row = db.get(SolarAssessment, assessment_id)
    if row is None or row.customer_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy bản ước tính.")
    in_use = db.scalar(select(GroupMember.id).where(GroupMember.assessment_id == row.id))
    if in_use:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Bản ước tính đang được dùng trong một nhóm mua chung. Hãy rời nhóm trước khi xóa.",
        )
    db.delete(row)
    db.commit()
