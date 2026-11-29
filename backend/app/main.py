from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import demo
from .config import ENVIRONMENT, FRONTEND_ORIGIN, check_secret_key
from .routers import account, admin, assessments, auth, epc, groups, quotes

APP_VERSION = "0.2.0-demo"

check_secret_key()

app = FastAPI(
    title="Solar Together API",
    description="Nền tảng mua chung và so sánh báo giá điện mặt trời mái nhà.",
    version=APP_VERSION,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

for module in (auth, assessments, groups, quotes, epc, admin, account):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health", tags=["meta"])
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/meta", tags=["meta"])
def meta() -> dict:
    """Public build/environment facts the frontend needs, including the demo notice."""
    return {
        "service": "solar-together",
        "version": APP_VERSION,
        "environment": ENVIRONMENT,
        **demo.meta(),
    }
