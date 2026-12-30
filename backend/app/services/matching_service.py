"""Matching Pipeline Orchestrator.

Coordinates requirement extraction, hybrid skill matching, project ranking,
eligibility assessment, and scoring for a given Job and Candidate.
"""
from __future__ import annotations

import json
import logging
from typing import Optional
from sqlalchemy.orm import Session

from app.core.exceptions import ResourceNotFoundError
from app.db.models.job import Job
from app.db.models.user import User
from app.db.models.match_score import MatchScore
from app.schemas.job import JobRequirements
from app.schemas.match import JobMatchResponse
from app.services.requirement_extractor import extract_job_requirements
from app.services.skill_gap_service import analyze_skill_gap
from app.services.project_relevance_service import rank_relevant_projects
from app.services.eligibility_service import assess_eligibility
from app.services.score_service import compute_all_scores

logger = logging.getLogger(__name__)


def match_candidate_to_job(
    job_id: int,
    user_id: Optional[int],
    db: Session,
) -> JobMatchResponse:
    """Execute the end-to-end intelligence matching pipeline."""
    # 1. Retrieve Job
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise ResourceNotFoundError(f"Job posting with id={job_id} not found.")

    # 2. Retrieve Candidate User
    if user_id:
        user = db.query(User).filter(User.id == user_id).first()
    else:
        user = db.query(User).order_by(User.id).first()

    if not user:
        raise ResourceNotFoundError("No candidate profile found. Please upload a resume first.")

    # 3. Load or extract structured job requirements
    if job.requirements_json:
        try:
            req_data = json.loads(job.requirements_json)
            job_reqs = JobRequirements(**req_data)
        except Exception:
            job_reqs = extract_job_requirements(job.description)
            job.requirements_json = json.dumps(job_reqs.model_dump())
            db.commit()
    else:
        job_reqs = extract_job_requirements(job.description)
        job.requirements_json = json.dumps(job_reqs.model_dump())
        db.commit()

    # 4. Hybrid Skill Gap Analysis
    candidate_skills = [s.skill_name for s in getattr(user, "skills", []) or [] if s.skill_name]
    skill_gap = analyze_skill_gap(
        required_skills=job_reqs.required_skills,
        preferred_skills=job_reqs.preferred_skills,
        candidate_skills=candidate_skills,
        user=user,
    )

    # 5. Project Relevance Ranking
    all_job_skills = job_reqs.required_skills + job_reqs.preferred_skills
    relevant_projects = rank_relevant_projects(
        projects=getattr(user, "projects", []) or [],
        job_title=job.title or "",
        job_description=job.description,
        job_skills=all_job_skills,
    )

    # 6. Eligibility Assessment
    missing_required_names = [m.skill for m in skill_gap["missing_skills"] if m.type == "required"]
    eligibility = assess_eligibility(
        experience_reqs=job_reqs.experience_requirements,
        education_reqs=job_reqs.education_requirements,
        missing_required_skills=missing_required_names,
        user=user,
    )

    # 7. Category & Overall Scoring
    overall_score, category_scores, explanations = compute_all_scores(
        skill_score=skill_gap["score"],
        experience_reqs=job_reqs.experience_requirements,
        education_reqs=job_reqs.education_requirements,
        relevant_projects=relevant_projects,
        missing_skills=skill_gap["missing_skills"],
        user=user,
        job_description=job.description,
    )

    # 8. Persist MatchScore Record
    details_payload = {
        "matched_skills": [m.model_dump() for m in skill_gap["matched_skills"]],
        "missing_skills": [m.model_dump() for m in skill_gap["missing_skills"]],
        "relevant_projects": [p.model_dump() for p in relevant_projects],
        "eligibility": eligibility.model_dump(),
        "explanations": explanations,
    }

    match_record = MatchScore(
        job_id=job.id,
        user_id=user.id,
        skill_score=category_scores.skills,
        experience_score=category_scores.experience,
        education_score=category_scores.education,
        project_score=category_scores.projects,
        keyword_score=category_scores.keywords,
        overall_score=overall_score,
        eligibility_status=eligibility.status,
        details_json=json.dumps(details_payload),
    )
    db.add(match_record)
    db.commit()
    db.refresh(match_record)

    logger.info(
        "Match complete: Job=%d, Candidate=%d, Score=%.1f, Status=%s",
        job.id,
        user.id,
        overall_score,
        eligibility.status,
    )

    return JobMatchResponse(
        job_id=job.id,
        overall_score=overall_score,
        category_scores=category_scores,
        matched_skills=skill_gap["matched_skills"],
        missing_skills=skill_gap["missing_skills"],
        relevant_projects=relevant_projects,
        eligibility=eligibility,
        explanations=explanations,
    )
