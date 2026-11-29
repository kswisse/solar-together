"""In-process rate limiting for sensitive auth endpoints.

Enough to blunt credential stuffing in a single-instance MVP; replace with Redis when
the API runs more than one process.
"""

import time
from collections import defaultdict

from fastapi import HTTPException, status

_WINDOW_SECONDS = 60
_MAX_ATTEMPTS = 5
_hits: dict[str, list[float]] = defaultdict(list)


def check(key: str, limit: int = _MAX_ATTEMPTS, window: int = _WINDOW_SECONDS) -> None:
    now = time.time()
    recent = [stamp for stamp in _hits[key] if now - stamp < window]
    if len(recent) >= limit:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Quá nhiều lần thử. Vui lòng đợi một phút rồi thử lại.",
        )
    recent.append(now)
    _hits[key] = recent


def reset() -> None:
    _hits.clear()
