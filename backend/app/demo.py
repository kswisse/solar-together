"""Public-demonstration guard rails.

``DEMO_MODE`` is a *server-side* switch. When it is on the API refuses to create new
accounts, never returns a real-looking phone number to an EPC account, and reports the
demonstration notice through ``GET /api/meta``. The frontend reads the same flag at build
time (``NEXT_PUBLIC_DEMO_MODE``) to render the banner, but every restriction that matters
is enforced here.
"""

from . import config

# Re-read from the module attribute so tests can monkeypatch ``demo.DEMO_MODE``.
DEMO_MODE = config.DEMO_MODE

DEMO_BANNER = (
    "ĐÂY LÀ PHIÊN BẢN TRÌNH DIỄN. Chỉ sử dụng dữ liệu giả lập. "
    "Không nhập số điện thoại, hóa đơn điện hoặc thông tin cá nhân thật."
)

DEMO_FORM_NOTE = (
    "Bản trình diễn công khai dùng dữ liệu giả lập. Không nhập số điện thoại, số hóa đơn "
    "điện hoặc thông tin cá nhân thật."
)


def registration_enabled() -> bool:
    """Public self-registration is off in demo mode; the seeded accounts still log in."""
    return not DEMO_MODE


def mask_phone(phone: str | None) -> str | None:
    """Hide the digits of a phone number before it reaches an EPC account.

    The demo has no real customers, but masking keeps the promise mechanical: even a phone
    number typed into the demo by a visitor is never handed to another account.
    """
    if not DEMO_MODE or not phone:
        return phone
    digits = "".join(character for character in phone if character.isdigit())
    if len(digits) < 4:
        return "•••• (ẩn trong bản demo)"
    return f"{digits[:3]}•••{digits[-2:]} (ẩn trong bản demo)"


def meta() -> dict:
    return {
        "demo_mode": DEMO_MODE,
        "registration_enabled": registration_enabled(),
        "banner": DEMO_BANNER if DEMO_MODE else None,
        "form_note": DEMO_FORM_NOTE if DEMO_MODE else None,
    }
