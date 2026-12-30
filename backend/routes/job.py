import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from core.auth import current_user
from core.db import db
from core.security import enforce_rate
from routes.profile import load_profile, now_iso, resume_text
from services.job_service import analyze_job_text
from services.matcher import score_match
from services.profile_service import total_experience_years

router = APIRouter(prefix="/api")


class JobIn(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    text: str = Field(..., min_length=50, max_length=50000)
    url: Optional[str] = Field(default="", max_length=1000)
    title: Optional[str] = Field(default="", max_length=200)
    company: Optional[str] = Field(default="", max_length=200)
    save: bool = True


@router.post("/job/analyze")
async def analyze(body: JobIn, user=Depends(current_user)):
    enforce_rate("analyze", user["user_id"])
    job, method = await analyze_job_text(body.text, body.title or "", body.company or "")
    profile = await load_profile(user["user_id"])
    years = total_experience_years(profile.get("experience"))
    match = score_match(job, profile, await resume_text(user["user_id"]), years)
    url = body.url if (body.url or "").startswith(("http://", "https://")) else ""
    doc = {"id": str(uuid.uuid4()), "user_id": user["user_id"], **job, "url": url, "method": method,
           "match": match, "text_chars": len(body.text), "created_at": now_iso()}
    if body.save:
        await db.job_analyses.insert_one({**doc, "text": body.text[:20000]})
    doc.pop("user_id")
    doc.pop("_id", None)
    return doc


@router.get("/job/analyses")
async def list_analyses(limit: int = Query(20, ge=1, le=100), skip: int = Query(0, ge=0, le=10000), user=Depends(current_user)):
    q = {"user_id": user["user_id"]}
    items = await db.job_analyses.find(q, {"_id": 0, "user_id": 0, "text": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    return {"items": items, "total": await db.job_analyses.count_documents(q), "limit": limit, "skip": skip}


@router.get("/job/analyses/{analysis_id}")
async def get_analysis(analysis_id: str, user=Depends(current_user)):
    doc = await db.job_analyses.find_one({"id": analysis_id, "user_id": user["user_id"]}, {"_id": 0, "user_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return doc


@router.delete("/job/analyses/{analysis_id}")
async def delete_analysis(analysis_id: str, user=Depends(current_user)):
    res = await db.job_analyses.delete_one({"id": analysis_id, "user_id": user["user_id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return {"deleted": True}
