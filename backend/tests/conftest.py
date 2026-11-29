import os

# setdefault lets a PostgreSQL run override these without editing the file, e.g.
#   DATABASE_URL=postgresql+psycopg2://solar:solar@localhost:5432/solar_test pytest
# The suite drops and recreates every table, so point it at a disposable database.
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///./.test_solar_together.db")
os.environ.setdefault("SECRET_KEY", "test-secret-key-not-used-in-production")
os.environ.setdefault("FRONTEND_ORIGIN", "http://localhost:3000")

import pytest  # noqa: E402

from app import ratelimit  # noqa: E402
from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    ratelimit.reset()
    yield


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    with TestClient(app) as test_client:
        yield test_client
