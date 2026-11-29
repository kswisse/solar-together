"""Runtime configuration. Every value comes from the environment; defaults are dev-only."""

import os
import warnings
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

DEFAULT_SECRET = "dev-only-insecure-secret-change-before-deploy"


def _normalize_database_url(url: str) -> str:
    """Accept the URL a hosting provider hands out and pin the driver the app uses.

    Neon and most managed providers print ``postgresql://`` (or the older
    ``postgres://``) with ``?sslmode=require``. SQLAlchemy needs an explicit driver
    prefix, so ``psycopg2`` is added when no driver is present.
    """
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg2://" + url[len(prefix) :]
    return url


def _with_sslmode(url: str, sslmode: str) -> str:
    """Append ``sslmode`` when it was asked for and the URL does not set one.

    Kept opt-in (DATABASE_SSLMODE) so the local Docker database, which does not speak
    TLS, keeps working without special-casing host names.
    """
    if not sslmode or "sslmode=" in url or url.startswith("sqlite"):
        return url
    separator = "&" if "?" in url else "?"
    return f"{url}{separator}sslmode={sslmode}"


DATABASE_URL = _with_sslmode(
    _normalize_database_url(
        os.getenv(
            "DATABASE_URL", "postgresql+psycopg2://solar:solar@localhost:5432/solar_together"
        )
    ),
    os.getenv("DATABASE_SSLMODE", "").strip(),
)

SECRET_KEY = os.getenv("SECRET_KEY", DEFAULT_SECRET)
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
TOKEN_TTL_HOURS = int(os.getenv("TOKEN_TTL_HOURS", "8"))
COOKIE_NAME = "st_token"

# Recorded with every privacy-consent audit entry so a later policy change is traceable.
PRIVACY_POLICY_VERSION = "2026-11-mvp-draft"

# "development" locally, "demo" on the public competition deployment.
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")

# Server-enforced public demonstration mode (see app/demo.py for what it turns off).
DEMO_MODE = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}

# Connection pool sizing. Managed Postgres free tiers cap concurrent connections, so
# the defaults stay small; raise them only together with the provider's connection limit.
DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "5"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "5"))
DB_POOL_RECYCLE = int(os.getenv("DB_POOL_RECYCLE", "300"))


def check_secret_key(secret: str = SECRET_KEY, secure: bool | None = None) -> None:
    """Refuse to start a deployment-shaped process with the shipped placeholder key.

    A real deployment sets COOKIE_SECURE=true, and any public demo is deployment-shaped
    even if that flag were missed; keeping the default key there would make every session
    token forgeable by anyone who has read this repository.
    """
    if secret != DEFAULT_SECRET:
        return
    if secure is None:
        secure = COOKIE_SECURE
    if secure or DEMO_MODE:
        raise RuntimeError(
            "SECRET_KEY is still the placeholder value while running a deployment-shaped "
            "configuration. Set SECRET_KEY to a random value before deploying."
        )
    warnings.warn(
        "SECRET_KEY is the development placeholder. Set SECRET_KEY before any real use.",
        RuntimeWarning,
        stacklevel=2,
    )
