"""Project Relevance Ranking Service.

Ranks candidate projects by semantic and technological relevance to the job requirements.
"""
from __future__ import annotations

import re
from typing import List
from app.db.models.project import Project
from app.schemas.match import RelevantProjectItem
from app.services.embedding_service import embedding_service
from app.services.skill_normalizer import normalize_skill


def _compute_tech_overlap(project_tech_str: str, job_skills: List[str]) -> float:
    """Calculate overlap ratio between project technologies and job skills."""
    if not project_tech_str or not job_skills:
        return 0.0

    proj_tokens = set(
        normalize_skill(t.strip()).lower()
        for t in re.split(r"[,/|;]+", project_tech_str)
        if t.strip()
    )
    job_tokens = set(normalize_skill(s).lower() for s in job_skills if s)

    if not proj_tokens or not job_tokens:
        return 0.0

    overlap = proj_tokens.intersection(job_tokens)
    return float(len(overlap) / min(len(proj_tokens), len(job_tokens)))


def rank_relevant_projects(
    projects: List[Project],
    job_title: str,
    job_description: str,
    job_skills: List[str],
) -> List[RelevantProjectItem]:
    """
    Rank candidate projects by semantic similarity and technology alignment.
    Never fabricates technologies or alters original descriptions.
    """
    if not projects:
        return []

    # Build concise job reference text for embedding comparison
    job_context = f"{job_title or ''}. Technologies: {', '.join(job_skills[:8])}. {job_description[:300]}"

    ranked: List[RelevantProjectItem] = []

    for proj in projects:
        proj_text = f"{proj.name}. {proj.description or ''}. Tech: {proj.technologies or ''}"
        semantic_sim = embedding_service.semantic_similarity(proj_text, job_context)
        tech_overlap = _compute_tech_overlap(proj.technologies or "", job_skills)

        # 70% semantic relevance + 30% direct tech stack overlap
        combined_score = (0.70 * semantic_sim) + (0.30 * min(1.0, tech_overlap))
        relevance = round(float(combined_score), 2)

        # Collect matching technologies
        matching_tech = []
        if proj.technologies:
            proj_tokens = [t.strip() for t in re.split(r"[,/|;]+", proj.technologies) if t.strip()]
            job_skill_set = set(normalize_skill(s).lower() for s in job_skills)
            for pt in proj_tokens:
                if normalize_skill(pt).lower() in job_skill_set:
                    matching_tech.append(pt)

        ranked.append(
            RelevantProjectItem(
                name=proj.name,
                relevance_score=relevance,
                matching_technologies=matching_tech,
                description=proj.description,
            )
        )

    # Sort descending by relevance score
    ranked.sort(key=lambda p: p.relevance_score, reverse=True)
    return ranked
