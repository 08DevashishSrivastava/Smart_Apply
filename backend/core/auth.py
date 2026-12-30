import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request

from clerk_auth import require_user
from core.db import db
from core.security import client_ip, enforce_rate

TOKEN_PREFIX = "sa_"


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def new_token() -> str:
    return TOKEN_PREFIX + secrets.token_urlsafe(32)


def verify_clerk(request: Request) -> dict:
    return require_user(request)


def _bearer(request: Request) -> str:
    auth = request.headers.get("authorization", "")
    return auth[7:].strip() if auth.lower().startswith("bearer ") else ""


async def _extension_user(request: Request, raw: str) -> dict:
    doc = await db.extension_tokens.find_one({"token_hash": hash_token(raw)}, {"_id": 0})
    now = datetime.now(timezone.utc)
    if not doc or doc.get("revoked_at") or datetime.fromisoformat(doc["expires_at"]) <= now:
        enforce_rate("auth_fail", client_ip(request))
        raise HTTPException(status_code=401, detail="Extension token is invalid, expired or revoked. Pair the extension again.")
    last = doc.get("last_used_at")
    if not last or now - datetime.fromisoformat(last) > timedelta(minutes=5):
        await db.extension_tokens.update_one({"id": doc["id"]}, {"$set": {"last_used_at": now.isoformat()}})
    return {"user_id": doc["user_id"], "via": "extension", "token_id": doc["id"]}


async def current_user(request: Request) -> dict:
    """Accepts a Clerk session (web app) or a SmartApply extension token."""
    raw = _bearer(request)
    if raw.startswith(TOKEN_PREFIX):
        return await _extension_user(request, raw)
    user = verify_clerk(request)
    return {"user_id": user["user_id"], "via": "web"}


async def web_user(request: Request) -> dict:
    """Clerk session only: extension tokens cannot mint or revoke tokens."""
    if _bearer(request).startswith(TOKEN_PREFIX):
        raise HTTPException(status_code=403, detail="This action requires signing in on the SmartApply web app.")
    user = verify_clerk(request)
    return {"user_id": user["user_id"], "via": "web"}
