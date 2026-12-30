"""Category and Overall Match Score Service.

Implements the weighted multi-category scoring formula:
Skills (40%) + Experience (20%) + Education (15%) + Projects (15%) + Keywords (10%).
Generates human-readable explanations for score reductions.
"""
from __future__ import annotations

import re
from typing import List, Tuple
from app.core.config import settings
from app.db.models.user import User
from app.schemas.match import CategoryScores, RelevantProjectItem, MissingSkillItem
from app.services.skill_normalizer import clean_skill_token


def _calculate_keyword_overlap(user: User, job_description: str) -> float:
    """Compute exact normalized keyword overlap between candidate profile and JD."""
    if not user or not job_description:
        return 0.0

    # Build candidate tokens
    cand_tokens = set()
    for s in getattr(user, "skills", []) or []:
        cand_tokens.add(clean_skill_token(s.skill_name))
    for p in getattr(user, "projects", []) or []:
        for t in re.split(r"[\s,/]+", f"{p.name} {p.technologies or ''}"):
            cleaned = clean_skill_token(t)
            if len(cleaned) > 2:
                cand_tokens.add(cleaned)
    for e in getattr(user, "experiences", []) or []:
        for t in re.split(r"[\s,/]+", f"{e.company} {e.role}"):
            cleaned = clean_skill_token(t)
            if len(cleaned) > 2:
                cand_tokens.add(cleaned)

    # Build JD tokens
    jd_tokens = set()
    for t in re.split(r"[\s,/\.\(\)]+", job_description.lower()):
        cleaned = clean_skill_token(t)
        if len(cleaned) > 2:
            jd_tokens.add(cleaned)

    if not cand_tokens or not jd_tokens:
        return 50.0

    overlap = cand_tokens.intersection(jd_tokens)
    ratio = len(overlap) / min(len(cand_tokens), 25)
    return round(min(100.0, max(20.0, ratio * 100.0)), 1)


def compute_all_scores(
    skill_score: float,
    experience_reqs: List[str],
    education_reqs: List[str],
    relevant_projects: List[RelevantProjectItem],
    missing_skills: List[MissingSkillItem],
    user: User,
    job_description: str,
) -> Tuple[float, CategoryScores, List[str]]:
    """
    Calculate 5 category scores (0-100) and weighted overall match score.
    Returns (overall_score, CategoryScores, explanations).
    """
    explanations: List[str] = []

    # 1. Skills Score (0 - 100)
    s_score = round(float(skill_score), 1)
    if s_score < 80.0 and missing_skills:
        missing_names = [m.skill for m in missing_skills[:3]]
        explanations.append(
            f"Skill score reduced because {', '.join(missing_names)} were not found in candidate profile."
        )

    # 2. Experience Score (0 - 100)
    experiences = getattr(user, "experiences", []) if user else []
    if not experiences:
        exp_score = 30.0
        explanations.append("Experience score is low because candidate profile has no recorded experience entries.")
    else:
        # Check years requirement if present
        req_years = None
        for req in experience_reqs:
            m = re.search(r"(\d+(?:\.\d+)?)\+?\s*years?", req, re.I)
            if m:
                req_years = float(m.group(1))
                break

        if req_years:
            # Estimate candidate years
            cand_years = max(1.0, float(len(experiences) * 1.5))
            if cand_years >= req_years:
                exp_score = 100.0
            else:
                ratio = cand_years / req_years
                exp_score = round(min(90.0, max(50.0, ratio * 100.0)), 1)
                explanations.append(
                    f"Experience score adjusted because candidate has ~{cand_years:.1f} yrs vs required {req_years:.1f} yrs."
                )
        else:
            exp_score = 85.0 if len(experiences) >= 1 else 60.0

    # 3. Education Score (0 - 100)
    educations = getattr(user, "educations", []) if user else []
    if not educations:
        edu_score = 35.0
        explanations.append("Education score reduced because no academic background is recorded in profile.")
    else:
        # If specific degree required
        req_is_master = any("master" in r.lower() or "phd" in r.lower() for r in education_reqs)
        cand_has_master = any("master" in (e.degree or "").lower() for e in educations)
        if req_is_master and not cand_has_master:
            edu_score = 65.0
            explanations.append("Job indicates Master's/advanced degree preference, candidate holds Bachelor's.")
        else:
            edu_score = 100.0

    # 4. Projects Score (0 - 100)
    if not relevant_projects:
        proj_score = 25.0
        explanations.append("Project score reduced because candidate has no portfolio projects recorded.")
    else:
        top_relevance = relevant_projects[0].relevance_score
        proj_score = round(min(100.0, max(40.0, top_relevance * 100.0)), 1)

    # 5. Keywords Score (0 - 100)
    kw_score = _calculate_keyword_overlap(user, job_description)

    # Weighted Overall Score
    weights = [
        settings.SKILL_WEIGHT,
        settings.EXPERIENCE_WEIGHT,
        settings.EDUCATION_WEIGHT,
        settings.PROJECT_WEIGHT,
        settings.KEYWORD_WEIGHT,
    ]
    raw_overall = (
        (s_score * weights[0])
        + (exp_score * weights[1])
        + (edu_score * weights[2])
        + (proj_score * weights[3])
        + (kw_score * weights[4])
    )
    overall_score = round(min(100.0, max(0.0, raw_overall)), 1)

    category_scores = CategoryScores(
        skills=s_score,
        experience=exp_score,
        education=edu_score,
        projects=proj_score,
        keywords=kw_score,
    )

    return overall_score, category_scores, explanations
