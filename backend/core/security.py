import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from core.config import settings


class SlidingWindowLimiter:
    """In-process sliding-window limiter (per worker)."""

    def __init__(self):
        self._hits = defaultdict(deque)

    def hit(self, key: str, limit: int, window_s: int) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window_s:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True

    def reset(self):
        self._hits.clear()


limiter = SlidingWindowLimiter()

LIMITS = {
    "ai": (20, 60),
    "upload": (10, 60),
    "analyze": (30, 60),
    "map": (60, 60),
    "token": (10, 60),
    "write": (60, 60),
    "auth_fail": (20, 60),
}


def enforce_rate(bucket: str, key: str) -> None:
    limit, window = LIMITS[bucket]
    if not limiter.hit(f"{bucket}:{key}", limit, window):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute and try again.")


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/") and not request.url.path.startswith("/api/__clerk"):
            response.headers.setdefault("X-Content-Type-Options", "nosniff")
            response.headers.setdefault("Referrer-Policy", "no-referrer")
            response.headers.setdefault("X-Frame-Options", "DENY")
            response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
            response.headers.setdefault("Cache-Control", "no-store")
            if request.headers.get("x-forwarded-proto") == "https" or request.url.scheme == "https":
                response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response


class BodySizeLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        length = request.headers.get("content-length")
        limit = settings.max_file_bytes + 512 * 1024
        if length and length.isdigit() and int(length) > limit:
            return JSONResponse(status_code=413, content={"detail": "Request body too large", "code": "payload_too_large"})
        return await call_next(request)
