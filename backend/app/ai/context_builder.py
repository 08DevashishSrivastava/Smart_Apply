"""Context builder for evidence-grounded application answers.

Combines the candidate's structured profile with the job description and
application question to produce a focused, prioritised context string.

The builder selects profile sections based on question type so the LLM
receives only the most relevant evidence — reducing noise and hallucination risk.
"""
from __future__ import annotations

from typing import List, Tuple

from app.schemas.profile import CandidateProfile
from app.ai.classifier import classify_question


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _skills_text(profile: CandidateProfile) -> Tuple[str, List[str]]:
    """Return formatted skills block and list of skill names."""
    names = [s.skill_name for s in profile.skills if s.skill_name]
    if not names:
        return "", []
    return "Skills: " + ", ".join(names), names


def _experience_text(profile: CandidateProfile) -> Tuple[str, List[str]]:
    """Return formatted experience block and list of evidence tokens."""
    if not profile.experience:
        return "", []
    lines = []
    evidence: List[str] = []
    for exp in profile.experience:
        parts = []
        if exp.role:
            parts.append(exp.role)
            evidence.append(exp.role)
        if exp.company:
            parts.append(f"at {exp.company}")
            evidence.append(exp.company)
        if exp.duration:
            parts.append(f"({exp.duration})")
        if exp.description:
            parts.append(f"— {exp.description}")
        lines.append(", ".join(parts[:3]) + (f" — {exp.description}" if exp.description else ""))
    return "Experience:\n" + "\n".join(f"  • {ln}" for ln in lines), evidence


def _projects_text(profile: CandidateProfile) -> Tuple[str, List[str]]:
    """Return formatted projects block and list of evidence tokens."""
    if not profile.projects:
        return "", []
    lines = []
    evidence: List[str] = []
    for proj in profile.projects:
        if proj.name:
            evidence.append(proj.name)
        parts = [proj.name or "Untitled Project"]
        if proj.technologies:
            parts.append(f"(Tech: {proj.technologies})")
        if proj.description:
            parts.append(f"— {proj.description}")
        lines.append(" ".join(parts))
    return "Projects:\n" + "\n".join(f"  • {ln}" for ln in lines), evidence


def _education_text(profile: CandidateProfile) -> Tuple[str, List[str]]:
    """Return formatted education block and evidence tokens."""
    if not profile.education:
        return "", []
    lines = []
    evidence: List[str] = []
    for edu in profile.education:
        parts = []
        if edu.degree:
            parts.append(edu.degree)
            evidence.append(edu.degree)
        if edu.field:
            parts.append(f"in {edu.field}")
        if edu.institution:
            parts.append(f"from {edu.institution}")
            evidence.append(edu.institution)
        if edu.dates:
            parts.append(f"({edu.dates})")
        lines.append(" ".join(parts))
    return "Education:\n" + "\n".join(f"  • {ln}" for ln in lines), evidence


def _certifications_text(profile: CandidateProfile) -> Tuple[str, List[str]]:
    """Return formatted certifications block and evidence tokens."""
    if not profile.certifications:
        return "", []
    names = [c.name for c in profile.certifications if c.name]
    if not names:
        return "", []
    return "Certifications: " + ", ".join(names), names


# ---------------------------------------------------------------------------
# Priority tables per question type
# ---------------------------------------------------------------------------

# Maps question_type -> ordered list of section-builder functions to include.
_SECTION_PRIORITY = {
    "motivation": [
        _skills_text,
        _experience_text,
        _projects_text,
        _education_text,
        _certifications_text,
    ],
    "experience": [
        _experience_text,
        _skills_text,
        _projects_text,
        _education_text,
    ],
    "project": [
        _projects_text,
        _skills_text,
        _experience_text,
    ],
    "behavioral": [
        _experience_text,
        _projects_text,
        _skills_text,
    ],
    "technical": [
        _skills_text,
        _experience_text,
        _projects_text,
        _certifications_text,
    ],
    "general": [
        _skills_text,
        _experience_text,
        _projects_text,
        _education_text,
        _certifications_text,
    ],
}


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def build_context(
    profile: CandidateProfile,
    question: str,
    job_description: str,
    question_type: str = "",
) -> Tuple[str, List[str]]:
    """Build a focused, prioritised context string for the LLM prompt.

    Args:
        profile: Structured candidate profile from the database.
        question: The application question to answer.
        job_description: The full job description text.
        question_type: Pre-classified question type (optional; auto-detected if empty).

    Returns:
        Tuple of:
          - context_str: Formatted text block to inject into the prompt.
          - evidence_list: Flat list of profile elements included (for grounding).
    """
    if not question_type:
        question_type = classify_question(question)

    sections_fns = _SECTION_PRIORITY.get(question_type, _SECTION_PRIORITY["general"])

    section_blocks: List[str] = []
    all_evidence: List[str] = []

    for fn in sections_fns:
        text, evidence = fn(profile)
        if text:
            section_blocks.append(text)
            all_evidence.extend(evidence)

    # Personal name for personalisation (not part of evidence grounding)
    candidate_name = ""
    if profile.personal_information and profile.personal_information.name:
        candidate_name = profile.personal_information.name

    # Assemble context
    profile_section = "\n\n".join(section_blocks) if section_blocks else "No profile data available."

    # Truncate job description to avoid overly long prompts
    max_jd_chars = 3_000
    jd_truncated = job_description[:max_jd_chars]
    if len(job_description) > max_jd_chars:
        jd_truncated += "\n[...truncated for brevity...]"

    context = (
        f"CANDIDATE NAME: {candidate_name or 'Not provided'}\n\n"
        f"CANDIDATE PROFILE:\n{profile_section}\n\n"
        f"JOB DESCRIPTION (excerpt):\n{jd_truncated}"
    )

    # Deduplicate evidence while preserving order
    seen: set[str] = set()
    deduped: List[str] = []
    for item in all_evidence:
        key = item.lower().strip()
        if key and key not in seen:
            seen.add(key)
            deduped.append(item)

    return context, deduped
