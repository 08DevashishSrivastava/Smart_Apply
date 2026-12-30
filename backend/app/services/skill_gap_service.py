"""Skill Gap and Hybrid Skill Matching Service.

Combines exact normalized matching with semantic embeddings, evaluates required vs
preferred skills, locates evidence in candidate profile, and computes skill score.
"""
from __future__ import annotations

from typing import List, Dict, Tuple, Optional
from app.core.config import settings
from app.schemas.match import SkillMatchItem, MissingSkillItem
from app.services.skill_normalizer import normalize_skill, are_skills_equivalent
from app.services.embedding_service import embedding_service


def _find_evidence_in_profile(skill: str, user) -> Optional[str]:
    """Search for textual evidence of a skill across experiences and projects."""
    if not user:
        return None

    norm_target = normalize_skill(skill).lower()

    # 1. Projects
    for proj in getattr(user, "projects", []) or []:
        tech = (proj.technologies or "").lower()
        desc = (proj.description or "").lower()
        if norm_target in tech or norm_target in desc:
            return f"Project '{proj.name}': {proj.technologies or proj.description[:80]}"

    # 2. Experiences
    for exp in getattr(user, "experiences", []) or []:
        desc = (exp.description or "").lower()
        role = (exp.role or "").lower()
        if norm_target in desc or norm_target in role:
            snippet = exp.description[:80] if exp.description else exp.role
            return f"Experience at {exp.company}: {snippet}"

    return None


def match_single_skill(
    job_skill: str,
    candidate_skills: List[str],
    user=None,
) -> Tuple[bool, str, Optional[str], float, Optional[str]]:
    """
    Match a single job skill against candidate skills and profile.
    Returns (matched, match_type, matched_candidate_skill, similarity, evidence).
    """
    norm_job_skill = normalize_skill(job_skill)

    # 1. Exact or normalized matching
    for cand_skill in candidate_skills:
        if are_skills_equivalent(job_skill, cand_skill):
            evidence = f"Listed in skills: {cand_skill}"
            return True, "exact", cand_skill, 1.0, evidence

    # 2. Check candidate resume evidence (projects / experience descriptions)
    profile_evidence = _find_evidence_in_profile(job_skill, user)
    if profile_evidence:
        return True, "exact", norm_job_skill, 0.95, profile_evidence

    # 3. Semantic matching against candidate skills
    best_cand_skill: Optional[str] = None
    best_similarity: float = 0.0

    for cand_skill in candidate_skills:
        sim = embedding_service.semantic_similarity(norm_job_skill, cand_skill)
        if sim > best_similarity:
            best_similarity = sim
            best_cand_skill = cand_skill

    if best_similarity >= settings.SEMANTIC_MATCH_THRESHOLD:
        evidence = f"Semantic match with '{best_cand_skill}' (similarity {best_similarity:.2f})"
        return True, "semantic", best_cand_skill, best_similarity, evidence

    return False, "none", best_cand_skill if best_similarity >= settings.PARTIAL_MATCH_THRESHOLD else None, best_similarity, None


def analyze_skill_gap(
    required_skills: List[str],
    preferred_skills: List[str],
    candidate_skills: List[str],
    user=None,
) -> Dict:
    """
    Perform hybrid skill matching and gap analysis.
    Returns matched skills, missing skills with explanations, and a skill score (0-100).
    """
    matched_skills: List[SkillMatchItem] = []
    missing_skills: List[MissingSkillItem] = []

    total_weight = 0.0
    earned_weight = 0.0

    # Required skills (weight = 2.0 each)
    for skill in required_skills:
        total_weight += 2.0
        is_matched, match_type, cand_skill, sim, evidence = match_single_skill(
            skill, candidate_skills, user
        )
        if is_matched:
            earned_weight += 2.0 * min(1.0, max(0.7, sim))
            matched_skills.append(
                SkillMatchItem(
                    job_skill=skill,
                    candidate_skill=cand_skill,
                    match_type=match_type,
                    similarity=round(sim, 2),
                    matched=True,
                )
            )
        else:
            missing_skills.append(
                MissingSkillItem(
                    skill=skill,
                    type="required",
                    status="missing",
                    message=f"Required skill '{skill}' was not found in candidate skills or project evidence.",
                )
            )

    # Preferred skills (weight = 1.0 each)
    for skill in preferred_skills:
        total_weight += 1.0
        is_matched, match_type, cand_skill, sim, evidence = match_single_skill(
            skill, candidate_skills, user
        )
        if is_matched:
            earned_weight += 1.0 * min(1.0, max(0.7, sim))
            matched_skills.append(
                SkillMatchItem(
                    job_skill=skill,
                    candidate_skill=cand_skill,
                    match_type=match_type,
                    similarity=round(sim, 2),
                    matched=True,
                )
            )
        else:
            missing_skills.append(
                MissingSkillItem(
                    skill=skill,
                    type="preferred",
                    status="missing",
                    message=f"Preferred skill '{skill}' was not found in candidate profile.",
                )
            )

    # Calculate skill score (0 - 100)
    if total_weight > 0.0:
        skill_score = round((earned_weight / total_weight) * 100.0, 1)
    else:
        # If no skills specified in JD, default neutral score
        skill_score = 75.0 if candidate_skills else 50.0

    return {
        "score": min(100.0, max(0.0, skill_score)),
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
    }
