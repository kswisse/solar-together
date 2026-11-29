from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import audit, demo, ratelimit
from ..config import COOKIE_NAME, COOKIE_SECURE, PRIVACY_POLICY_VERSION, TOKEN_TTL_HOURS
from ..db import get_db
from ..deps import get_current_user
from ..models import CustomerProfile, EPCProfile, User
from ..schemas import LoginIn, RegisterIn
from ..security import create_token, hash_password, verify_password
from ..serializers import user_self

router = APIRouter(prefix="/auth", tags=["auth"])


def _client_key(request: Request, suffix: str = "") -> str:
    host = request.client.host if request.client else "unknown"
    return f"{suffix}:{host}"


def _set_session_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        COOKIE_NAME,
        create_token(user.id, user.role),
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        max_age=TOKEN_TTL_HOURS * 3600,
        path="/",
    )


def _profile_for(db: Session, user: User) -> CustomerProfile | EPCProfile | None:
    if user.role == "customer":
        return db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
    if user.role == "epc":
        return db.scalar(select(EPCProfile).where(EPCProfile.user_id == user.id))
    return None


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if not demo.registration_enabled():
        # Enforced here, not in the UI: the public demo must not collect real contact
        # details from visitors who find the endpoint directly.
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Bản trình diễn công khai không mở đăng ký. Hãy dùng một trong các tài khoản demo.",
        )
    ratelimit.check(_client_key(request, "register"), limit=10)
    email = payload.email.lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email này đã được sử dụng.")

    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        phone=payload.phone,
    )
    db.add(user)
    db.flush()

    if user.role == "customer":
        db.add(
            CustomerProfile(
                user_id=user.id,
                consent_privacy_at=datetime.now(timezone.utc),
                contact_preference="platform_only",
            )
        )
    else:
        db.add(EPCProfile(user_id=user.id, company_name=(payload.company_name or "").strip()))

    audit.record(
        db,
        actor_id=user.id,
        action="privacy.consent_recorded",
        entity_type="user",
        entity_id=user.id,
        detail={"policy_version": PRIVACY_POLICY_VERSION, "role": user.role},
    )

    db.commit()
    db.refresh(user)
    _set_session_cookie(response, user)
    return user_self(user, _profile_for(db, user))


@router.post("/login")
def login(payload: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    ratelimit.check(_client_key(request, f"login:{email}"), limit=5)
    user = db.scalar(select(User).where(User.email == email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email hoặc mật khẩu không đúng.")
    if user.status != "active":
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Tài khoản đang bị tạm ngưng hoặc đang chờ xử lý yêu cầu xóa dữ liệu.",
        )
    _set_session_cookie(response, user)
    return user_self(user, _profile_for(db, user))


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return user_self(user, _profile_for(db, user))
