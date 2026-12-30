import asyncio
import logging
import sys
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
sys.path.insert(0, str(ROOT_DIR))
load_dotenv(ROOT_DIR / ".env")

from fastapi import FastAPI, HTTPException, Request  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from clerk_auth import clerk_router  # noqa: E402
from core.config import settings  # noqa: E402
from core.db import client, db, ensure_indexes  # noqa: E402
from core.security import BodySizeLimitMiddleware, SecurityHeadersMiddleware  # noqa: E402
from routes import assistant, extension, job, profile  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("smartapply")

@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(ensure_indexes())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task
    client.close()


app = FastAPI(lifespan=lifespan, title="SmartApply AI", version="2.0.0", docs_url=None if settings.is_production else "/api/docs",
              redoc_url=None, openapi_url=None if settings.is_production else "/api/openapi.json")

STATUS_CODES = {400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found", 409: "conflict",
                413: "payload_too_large", 415: "unsupported_media_type", 422: "validation_error", 429: "rate_limited",
                502: "upstream_error", 503: "unavailable"}


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail, "code": STATUS_CODES.get(exc.status_code, "error")},
                        headers=getattr(exc, "headers", None))


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    errors = [{"field": ".".join(str(p) for p in e.get("loc", [])[1:]), "message": e.get("msg", "")} for e in exc.errors()[:10]]
    msg = errors[0]["message"].replace("Value error, ", "") if errors else "Invalid request"
    return JSONResponse(status_code=422, content={"detail": msg, "code": "validation_error", "errors": errors})


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Please retry.", "code": "server_error"})


@app.get("/api/health")
async def health():
    try:
        await asyncio.wait_for(db.command("ping"), timeout=3)
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "database": db_ok, "ai_configured": bool(settings.llm_key),
            "environment": settings.environment, "version": app.version}


app.include_router(clerk_router)
for r in (profile.router, job.router, assistant.router, extension.router):
    app.include_router(r)

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(BodySizeLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)


