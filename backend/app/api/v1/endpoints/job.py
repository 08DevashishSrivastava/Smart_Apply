"""Job description analysis, matching intelligence, and eligibility endpoints."""
from __future__ import annotations

import json
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.db.database import get_db
from app.db.models.user import User
from app.db.models.job import Job
from app.schemas.job import JobAnalyzeRequest, JobAnalyzeResponse, JobSummary, JobRequirements
from app.schemas.match import JobMatchRequest, JobMatchResponse, EligibilityAssessment
from app.services.text_cleaner import clean_text
from app.services.requirement_extractor import extract_job_requirements
from app.services.matching_service import match_candidate_to_job

logger = get_logger(__name__)

router = APIRouter(prefix="/job", tags=["Job Analysis & Intelligence"])


@router.post(
    "/analyze",
    response_model=JobAnalyzeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Analyze and Record Job Description",
    description=(
        "Receives job posting details extracted from the browser, normalizes "
        "and cleans the description text, extracts structured requirements, "
        "and persists the record to the database."
    ),
)
def analyze_job(
    payload: JobAnalyzeRequest,
    db: Session = Depends(get_db),
) -> JobAnalyzeResponse:
    """Clean, extract requirements, and persist a job description."""
    logger.info(
        "Job analysis request: title=%r, company=%r, url=%r (raw desc len=%d)",
        payload.title,
        payload.company,
        payload.url,
        len(payload.description),
    )

    cleaned_desc = clean_text(payload.description)

    # Extract structured requirements (skills, experience, education, responsibilities)
    requirements = extract_job_requirements(cleaned_desc)
    reqs_json = json.dumps(requirements.model_dump())

    # In single-user mode, associate with active candidate if present
    user = db.query(User).order_by(User.id).first()

    job = Job(
        user_id=user.id if user else None,
        title=payload.title,
        company=payload.company,
        url=payload.url,
        description=cleaned_desc,
        requirements_json=reqs_json,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    logger.info(
        "Job successfully persisted with id=%d, %d req skills, %d pref skills",
        job.id,
        len(requirements.required_skills),
        len(requirements.preferred_skills),
    )

    summary_model = JobSummary(
        id=job.id,
        title=job.title,
        company=job.company,
        url=job.url,
        requirements=requirements,
        created_at=job.created_at,
    )

    return JobAnalyzeResponse(
        job=summary_model,
        description=cleaned_desc,
        requirements=requirements,
        status="analyzed",
    )


@router.post(
    "/match",
    response_model=JobMatchResponse,
    summary="Match Candidate Profile against Job Requirements",
    description=(
        "Executes hybrid keyword and semantic similarity matching between the candidate's "
        "profile and the job description, computing category scores (Skills 40%, Experience 20%, "
        "Education 15%, Projects 15%, Keywords 10%), eligibility assessment, and skill gaps."
    ),
)
def match_job(
    payload: JobMatchRequest,
    db: Session = Depends(get_db),
) -> JobMatchResponse:
    """Run full matching intelligence pipeline for job and candidate."""
    return match_candidate_to_job(
        job_id=payload.job_id,
        user_id=payload.user_id,
        db=db,
    )


@router.post(
    "/eligibility",
    response_model=EligibilityAssessment,
    summary="Evaluate Candidate Eligibility for Job",
    description=(
        "Returns requirement-by-requirement qualification status (Satisfied, Partial, Missing, "
        "Needs Review) and overall eligibility assessment (Likely Eligible, Needs Review, Low Match)."
    ),
)
def get_eligibility(
    payload: JobMatchRequest,
    db: Session = Depends(get_db),
) -> EligibilityAssessment:
    """Evaluate candidate eligibility breakdown."""
    match_result = match_candidate_to_job(
        job_id=payload.job_id,
        user_id=payload.user_id,
        db=db,
    )
    return match_result.eligibility
