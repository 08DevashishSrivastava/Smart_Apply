import io
import re
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from core.auth import current_user, hash_token, new_token, web_user
from core.db import db
from core.security import enforce_rate

router = APIRouter(prefix="/api")

EXTENSION_DIR = Path(__file__).resolve().parents[2] / "extension"
MAX_ACTIVE = 10


class TokenIn(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    name: str = Field(default="Chrome extension", min_length=1, max_length=60)
    expires_in_days: int = Field(default=30, ge=1, le=90)


def _public(doc: dict) -> dict:
    return {k: doc.get(k) for k in ("id", "name", "prefix", "created_at", "expires_at", "last_used_at", "revoked_at")}


@router.post("/extension/tokens", status_code=201)
async def create_token(body: TokenIn, user=Depends(web_user)):
    enforce_rate("token", user["user_id"])
    now = datetime.now(timezone.utc)
    active = await db.extension_tokens.count_documents({"user_id": user["user_id"], "revoked_at": None, "expires_at": {"$gt": now.isoformat()}})
    if active >= MAX_ACTIVE:
        raise HTTPException(status_code=409, detail=f"You already have {MAX_ACTIVE} active tokens. Revoke one first.")
    raw = new_token()
    doc = {"id": str(uuid.uuid4()), "user_id": user["user_id"], "name": body.name, "token_hash": hash_token(raw),
           "prefix": raw[:9], "created_at": now.isoformat(), "expires_at": (now + timedelta(days=body.expires_in_days)).isoformat(),
           "last_used_at": None, "revoked_at": None}
    await db.extension_tokens.insert_one(doc)
    return {**_public(doc), "token": raw}


@router.get("/extension/tokens")
async def list_tokens(user=Depends(web_user)):
    docs = await db.extension_tokens.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return {"items": [_public(d) for d in docs]}


@router.delete("/extension/tokens/{token_id}")
async def revoke_token(token_id: str, user=Depends(web_user)):
    res = await db.extension_tokens.update_one({"id": token_id, "user_id": user["user_id"], "revoked_at": None},
                                               {"$set": {"revoked_at": datetime.now(timezone.utc).isoformat()}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Active token not found.")
    return {"revoked": True}


@router.post("/extension/logout")
async def extension_logout(user=Depends(current_user)):
    """Lets the extension revoke its own token on sign-out."""
    if user.get("via") != "extension":
        raise HTTPException(status_code=400, detail="Only extension sessions can use this endpoint.")
    await db.extension_tokens.update_one({"id": user["token_id"]}, {"$set": {"revoked_at": datetime.now(timezone.utc).isoformat()}})
    return {"revoked": True}


@router.get("/auth/verify")
async def verify(user=Depends(current_user)):
    return {"user_id": user["user_id"], "via": user["via"]}


@router.get("/extension/download")
async def download_extension(request: Request):
    if not (EXTENSION_DIR / "manifest.json").exists():
        raise HTTPException(status_code=404, detail="Extension package not found on server.")
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme).split(",")[0].strip()
    api_base = f"{proto}://{host}" if host else ""
    origin = (request.headers.get("origin") or request.headers.get("referer") or "").strip()
    web_url = api_base
    if origin.startswith(("http://", "https://")):
        u = urlparse(origin)
        if u.scheme and u.netloc:
            web_url = f"{u.scheme}://{u.netloc}"
    elif api_base and ":8000" in api_base:
        web_url = api_base.replace(":8000", ":5173")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(EXTENSION_DIR.rglob("*")):
            if path.is_dir() or path.name.startswith(".") or "tests" in path.parts:
                continue
            rel = path.relative_to(EXTENSION_DIR)
            if rel.as_posix() == "config.js":
                text = path.read_text(encoding="utf-8")
                text = re.sub(r'DEFAULT_API_BASE\s*=\s*"[^"]*"', f'DEFAULT_API_BASE = "{api_base}"', text)
                if web_url:
                    text = re.sub(r'DEFAULT_WEB_URL\s*=\s*"[^"]*"', f'DEFAULT_WEB_URL = "{web_url}"', text)
                zf.writestr(f"smartapply-extension/{rel.as_posix()}", text)
            else:
                zf.write(path, f"smartapply-extension/{rel.as_posix()}")
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/zip",
                             headers={"Content-Disposition": 'attachment; filename="smartapply-extension.zip"'})
