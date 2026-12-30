from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pymongo import ReturnDocument

from core.auth import current_user
from core.config import settings
from core.db import db
from core.security import enforce_rate
from services.profile_service import completion, extract_profile, total_experience_years
from services.resume_parser import extract_text, safe_filename
from services.schemas import ProfileData, ProfileOut

router = APIRouter(prefix="/api")

EMPTY = ProfileData().model_dump()
PROFILE_KEYS = tuple(EMPTY.keys())


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def load_profile(user_id: str) -> dict:
    doc = await db.profiles.find_one({"user_id": user_id}, {"_id": 0})
    merged = {**EMPTY, **(doc or {}), "user_id": user_id}
    merged["links"] = {**EMPTY["links"], **((doc or {}).get("links") or {})}
    return merged


def to_out(doc: dict) -> dict:
    years = total_experience_years(doc.get("experience"))
    out = ProfileOut.model_validate({**doc, "completion": completion(doc), "total_experience_years": years})
    return out.model_dump()


async def resume_text(user_id: str) -> str:
    r = await db.resumes.find_one({"user_id": user_id}, {"_id": 0, "text": 1})
    return (r or {}).get("text", "")


def _merge_preserving_user_edits(existing: dict | None, parsed_dict: dict) -> dict:
    if not existing:
        return parsed_dict
    edited = set(existing.get("user_edited_fields") or [])
    if not edited:
        return parsed_dict
    merged = dict(parsed_dict)
    for k in edited:
        if k not in PROFILE_KEYS:
            continue
        val = existing.get(k)
        # Keep user-confirmed value (including explicit non-empty values or edited lists)
        if val not in (None, "", []):
            merged[k] = val
    return merged


@router.get("/profile")
async def get_profile(user=Depends(current_user)):
    return to_out(await load_profile(user["user_id"]))


@router.put("/profile")
async def update_profile(body: ProfileData, user=Depends(current_user)):
    enforce_rate("write", user["user_id"])
    existing = await db.profiles.find_one({"user_id": user["user_id"]}, {"_id": 0})
    data = body.model_dump()
    fields_set = set(body.model_fields_set) or set(PROFILE_KEYS)
    patch = {k: data[k] for k in fields_set if k in data}
    if "full_name" in patch and not patch.get("first_name") and not patch.get("last_name") and patch["full_name"]:
        parts = patch["full_name"].split()
        patch["first_name"] = parts[0]
        if len(parts) == 2:
            patch["last_name"] = parts[1]
        elif len(parts) >= 3:
            patch.setdefault("middle_name", " ".join(parts[1:-1]))
            patch["last_name"] = parts[-1]

    edited = set((existing or {}).get("user_edited_fields") or [])
    for k, v in patch.items():
        if existing is None or existing.get(k) != v:
            edited.add(k)
    patch["user_edited_fields"] = sorted(edited)

    ts = now_iso()
    doc = await db.profiles.find_one_and_update(
        {"user_id": user["user_id"]},
        {"$set": {**patch, "updated_at": ts}, "$setOnInsert": {"user_id": user["user_id"], "created_at": ts, "resume": None}},
        upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER,
    )
    return to_out(doc)


@router.post("/resume/upload")
async def upload_resume(file: UploadFile = File(...), user=Depends(current_user)):
    enforce_rate("upload", user["user_id"])
    name = safe_filename(file.filename or "resume")
    data = await file.read(settings.max_file_bytes + 1)
    if len(data) > settings.max_file_bytes:
        raise HTTPException(status_code=413, detail=f"File is larger than {settings.max_file_size_mb} MB.")
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    text = extract_text(name, data)
    parsed, method = await extract_profile(text)
    existing = await db.profiles.find_one({"user_id": user["user_id"]}, {"_id": 0})
    merged = _merge_preserving_user_edits(existing, parsed.model_dump())
    ts = now_iso()
    meta = {"filename": name, "size": len(data), "uploaded_at": ts, "text_chars": len(text), "method": method}
    await db.resumes.update_one({"user_id": user["user_id"]}, {"$set": {"user_id": user["user_id"], "text": text, **meta}}, upsert=True)
    doc = await db.profiles.find_one_and_update(
        {"user_id": user["user_id"]},
        {"$set": {**merged, "resume": meta, "updated_at": ts}, "$setOnInsert": {"user_id": user["user_id"], "created_at": ts}},
        upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER,
    )
    return {"profile": to_out(doc), "parse": {"method": method, "text_chars": len(text), "skills_found": len(parsed.skills)}}


@router.post("/profile/reparse")
async def reparse(user=Depends(current_user)):
    enforce_rate("upload", user["user_id"])
    text = await resume_text(user["user_id"])
    if not text:
        raise HTTPException(status_code=404, detail="No resume on file. Upload a resume first.")
    parsed, method = await extract_profile(text)
    existing = await db.profiles.find_one({"user_id": user["user_id"]}, {"_id": 0})
    merged = _merge_preserving_user_edits(existing, parsed.model_dump())
    doc = await db.profiles.find_one_and_update(
        {"user_id": user["user_id"]},
        {"$set": {**merged, "resume.method": method, "updated_at": now_iso()}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER,
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return {"profile": to_out(doc), "parse": {"method": method}}


@router.delete("/resume")
async def delete_resume(keep_profile: bool = True, user=Depends(current_user)):
    res = await db.resumes.delete_one({"user_id": user["user_id"]})
    if keep_profile:
        await db.profiles.update_one({"user_id": user["user_id"]}, {"$set": {"resume": None, "updated_at": now_iso()}})
    else:
        await db.profiles.delete_one({"user_id": user["user_id"]})
    if res.deleted_count == 0 and keep_profile:
        raise HTTPException(status_code=404, detail="No resume on file.")
    return {"deleted": True, "profile_kept": keep_profile}


@router.get("/overview")
async def overview(user=Depends(current_user)):
    uid = user["user_id"]
    p = await load_profile(uid)
    latest = await db.job_analyses.find_one({"user_id": uid}, {"_id": 0, "id": 1, "title": 1, "company": 1, "match.score": 1, "created_at": 1},
                                            sort=[("created_at", -1)])
    active_tokens = await db.extension_tokens.count_documents({"user_id": uid, "revoked_at": None, "expires_at": {"$gt": now_iso()}})
    last_used = await db.extension_tokens.find_one({"user_id": uid, "last_used_at": {"$ne": None}}, {"_id": 0, "last_used_at": 1},
                                                   sort=[("last_used_at", -1)])
    return {
        "profile_completion": completion(p),
        "has_profile": bool(p.get("full_name") or p.get("skills")),
        "resume": p.get("resume"),
        "skills_count": len(p.get("skills") or []),
        "experience_years": total_experience_years(p.get("experience")),
        "latest_analysis": latest and {"id": latest["id"], "title": latest.get("title"), "company": latest.get("company"),
                                       "score": (latest.get("match") or {}).get("score"), "created_at": latest.get("created_at")},
        "analyses_count": await db.job_analyses.count_documents({"user_id": uid}),
        "answers_count": await db.answers.count_documents({"user_id": uid}),
        "assistant": {"ai_configured": bool(settings.llm_key), "extension_tokens": active_tokens,
                      "extension_last_used": (last_used or {}).get("last_used_at")},
    }
