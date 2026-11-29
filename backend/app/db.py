from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import (
    DATABASE_URL,
    DB_MAX_OVERFLOW,
    DB_POOL_RECYCLE,
    DB_POOL_SIZE,
)

_is_sqlite = DATABASE_URL.startswith("sqlite")

if _is_sqlite:
    _engine_options: dict = {"connect_args": {"check_same_thread": False}, "pool_pre_ping": False}
else:
    # Bounded pool: managed Postgres free tiers cap concurrent connections, and a single
    # free web instance needs only a handful. pool_recycle avoids handing out connections
    # the provider has already closed.
    _engine_options = {
        "pool_pre_ping": True,
        "pool_size": DB_POOL_SIZE,
        "max_overflow": DB_MAX_OVERFLOW,
        "pool_recycle": DB_POOL_RECYCLE,
    }

engine = create_engine(DATABASE_URL, **_engine_options)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
