import uuid
from typing import List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from core.auth import current_user
from core.db import db
from core.security import enforce_rate
from routes.profile import load_profile, now_iso
from services import llm
from services.answer_service import generate
from services.form_mapper import map_fields_async
from services.profile_service import total_experience_years

router = APIRouter(prefix="/api")


class Option(BaseModel):
    model_config = ConfigDict(extra="ignore")
    value: Optional[str] = Field(default="", max_length=300)
    label: Optional[str] = Field(default="", max_length=300)


class FieldIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    key: str = Field(..., min_length=1, max_length=64)
    tag: str = Field(default="input", max_length=30)
    type: Optional[str] = Field(default="", max_length=30)
    label: Optional[str] = Field(default="", max_length=500)
    name: Optional[str] = Field(default="", max_length=200)
    id: Optional[str] = Field(default="", max_length=200)
    placeholder: Optional[str] = Field(default="", max_length=300)
    aria_label: Optional[str] = Field(default="", max_length=300)
    nearby: Optional[str] = Field(default="", max_length=300)
    description: Optional[str] = Field(default="", max_length=500)
    section_title: Optional[str] = Field(default="", max_length=300)
    autocomplete: Optional[str] = Field(default="", max_length=100)
    platform: Optional[str] = Field(default="", max_length=50)
    options: List[Option] = Field(default_factory=list, max_length=300)
    required: bool = False
    readonly: bool = False
    disabled: bool = False
    multiple: bool = False
    current_value: Optional[Union[str, List[str]]] = ""
    maxlength: Optional[int] = None


class MapIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    fields: List[FieldIn] = Field(..., max_length=300)
    page_url: Optional[str] = Field(default="", max_length=1000)
    platform: Optional[str] = Field(default="", max_length=50)
    allow_ai: bool = True


@router.post("/form/map")
async def map_form(body: MapIn, user=Depends(current_user)):
    enforce_rate("map", user["user_id"])
    profile = await load_profile(user["user_id"])
    years = total_experience_years(profile.get("experience"))
    fields = [f.model_dump() for f in body.fields]
    for f in fields:
        f["options"] = [o for o in f["options"]]
        if isinstance(f.get("current_value"), list):
            f["current_value"] = ",".join(f["current_value"])
        # Use HTML autocomplete hint as weak nearby context when no explicit label is present
        if f.get("autocomplete") and f["autocomplete"] not in ("on", "off") and not f.get("label"):
            f["nearby"] = f"{f.get('nearby', '')} {f['autocomplete']}".strip()
    results = await map_fields_async(fields, profile, years, allow_ai=body.allow_ai)
    summary = {k: sum(1 for r in results if r["level"] == k and r["status"] in ("proposed", "prefilled")) for k in ("high", "medium", "low")}
    summary["unmatched"] = sum(1 for r in results if r["status"] not in ("proposed", "prefilled"))
    summary["total"] = len(results)
    summary["mapped"] = sum(1 for r in results if r.get("target") not in (None, "question", "file", "consent"))
    summary["ready"] = sum(1 for r in results if r["status"] == "proposed")
    summary["review"] = sum(1 for r in results if r["status"] in ("proposed", "prefilled") and r["level"] != "high")
    summary["missing_data"] = sum(1 for r in results if r["status"] == "missing_data")
    summary["unsupported"] = sum(1 for r in results if r["status"] in ("unsupported", "skipped", "sensitive", "consent"))
    has_profile = bool(profile.get("full_name") or profile.get("email") or profile.get("skills"))
    return {"fields": results, "summary": summary, "has_profile": has_profile}


@router.post("/form/relevant-data")
async def relevant_data(body: MapIn, user=Depends(current_user)):
    """Backward-compatible alias of /form/map."""
    return await map_form(body, user)


class AnswerIn(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    question: str = Field(..., min_length=5, max_length=1000)
    job_analysis_id: Optional[str] = Field(default=None, max_length=64)
    job_context: Optional[str] = Field(default="", max_length=6000)
    max_words: int = Field(default=150, ge=40, le=400)


@router.post("/ai/application-answer")
async def application_answer(body: AnswerIn, user=Depends(current_user)):
    enforce_rate("ai", user["user_id"])
    profile = await load_profile(user["user_id"])
    years = total_experience_years(profile.get("experience"))
    job = None
    if body.job_analysis_id:
        job = await db.job_analyses.find_one({"id": body.job_analysis_id, "user_id": user["user_id"]}, {"_id": 0, "text": 0})
        if not job:
            raise HTTPException(status_code=404, detail="Job analysis not found.")
    try:
        result = await generate(body.question, profile, years, job, body.job_context or "", body.max_words)
    except llm.LLMError as exc:
        raise llm.as_http(exc)
    if result["answer"]:
        rec = {"id": str(uuid.uuid4()), "user_id": user["user_id"], "question": body.question, "answer": result["answer"],
               "category": result["category"], "grounded": result["grounded"], "job_analysis_id": body.job_analysis_id,
               "created_at": now_iso()}
        await db.answers.insert_one(rec)
        result["id"] = rec["id"]
    return result


@router.get("/ai/answers")
async def list_answers(limit: int = Query(20, ge=1, le=100), skip: int = Query(0, ge=0, le=10000), user=Depends(current_user)):
    q = {"user_id": user["user_id"]}
    items = await db.answers.find(q, {"_id": 0, "user_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    return {"items": items, "total": await db.answers.count_documents(q)}


@router.delete("/ai/answers/{answer_id}")
async def delete_answer(answer_id: str, user=Depends(current_user)):
    res = await db.answers.delete_one({"id": answer_id, "user_id": user["user_id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Answer not found.")
    return {"deleted": True}
