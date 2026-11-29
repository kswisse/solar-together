FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY alembic.ini .
COPY alembic ./alembic
COPY app ./app

EXPOSE 8000

# Migrations run once before the server accepts traffic: if `alembic upgrade head` fails
# the container exits and the deploy is reported as failed instead of serving a stale
# schema. `$PORT` is what Render (and most PaaS) inject; 8000 is the local default.
# --proxy-headers/--forwarded-allow-ips keeps per-client rate limiting accurate behind
# the platform's TLS terminator.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
