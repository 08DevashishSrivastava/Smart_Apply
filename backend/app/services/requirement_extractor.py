"""Job Requirement Extractor.

Extracts structured required skills, preferred skills, experience requirements,
education requirements, and responsibilities from raw or cleaned job descriptions.
"""
from __future__ import annotations

import re
from typing import List, Dict, Tuple
from app.services.skill_normalizer import normalize_skill, SKILL_ALIASES
from app.schemas.job import JobRequirements


# ---------------------------------------------------------------------------
# Section Regex Patterns
# ---------------------------------------------------------------------------

_REQ_HEADERS = re.compile(
    r"(?:^|\n)\s*(?:[#*•-]*\s*)?(?:minimum\s+qualifications|basic\s+qualifications|requirements|required\s+skills|what\s+you(?:'ll|\s+will)\s+need|must\s+have|who\s+you\s+are|what\s+we(?:'re|\s+are)\s+looking\s+for)[:\s]*\n?",
    re.I,
)

_PREF_HEADERS = re.compile(
    r"(?:^|\n)\s*(?:[#*•-]*\s*)?(?:preferred\s+qualifications|nice\s+to\s+have|bonus\s+points|bonus|plus|good\s+to\s+have|preferred\s+skills)[:\s]*\n?",
    re.I,
)

_RESP_HEADERS = re.compile(
    r"(?:^|\n)\s*(?:[#*•-]*\s*)?(?:responsibilities|what\s+you(?:'ll|\s+will)\s+do|about\s+the\s+role|duties|your\s+impact)[:\s]*\n?",
    re.I,
)

_YEARS_EXP_PATTERN = re.compile(
    r"\b(\d+\+?\s*(?:to\s*\d+|-?\s*\d+)?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:relevant|practical|hands-on|professional|work)?\s*experience[^\.\n;]*)",
    re.I,
)

_DEGREE_PATTERN = re.compile(
    r"\b((?:bachelor(?:'s)?|master(?:'s)?|phd|b\.?tech|m\.?tech|b\.?s\.?|m\.?s\.?|degree)\s+(?:in|of)\s+[^,\.\n;]+|\b(?:bachelor(?:'s)?|master(?:'s)?|phd|b\.?tech|m\.?tech|b\.?s\.?|m\.?s\.?)\s+degree\b)",
    re.I,
)


def _split_into_sections(text: str) -> Dict[str, str]:
    """Segment job description text into functional sections."""
    sections: Dict[str, str] = {
        "required": "",
        "preferred": "",
        "responsibilities": "",
        "other": "",
    }

    lines = text.split("\n")
    current_sec = "other"
    sec_buffers: Dict[str, List[str]] = {k: [] for k in sections}

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue

        if _REQ_HEADERS.match(line):
            current_sec = "required"
            continue
        elif _PREF_HEADERS.match(line):
            current_sec = "preferred"
            continue
        elif _RESP_HEADERS.match(line):
            current_sec = "responsibilities"
            continue

        sec_buffers[current_sec].append(stripped)

    for k, v in sec_buffers.items():
        sections[k] = "\n".join(v)

    return sections


def _extract_skills_from_text(text: str) -> List[str]:
    """Scan text against known skill concepts and alias dictionaries."""
    if not text:
        return []

    found_skills = set()
    cleaned_lower = text.lower()

    # Search for known skill phrases with boundary checking
    for alias, canonical in SKILL_ALIASES.items():
        # Match word boundaries or punctuation-surrounded tokens
        pattern = r"(?<![a-zA-Z0-9])" + re.escape(alias) + r"(?![a-zA-Z0-9])"
        if re.search(pattern, cleaned_lower):
            found_skills.add(canonical)

    return sorted(list(found_skills))


def _extract_bullets_or_sentences(text: str, max_items: int = 8) -> List[str]:
    """Extract clean bullet points or key sentences from a text section."""
    if not text:
        return []

    items = []
    for line in text.split("\n"):
        cleaned = re.sub(r"^[•*#\-\d\.]+\s*", "", line).strip()
        if len(cleaned) > 15 and len(cleaned) < 250:
            items.append(cleaned)
        if len(items) >= max_items:
            break

    return items


def extract_job_requirements(job_description: str) -> JobRequirements:
    """
    Extract structured job profile requirements from job description text.
    Returns JobRequirements containing required_skills, preferred_skills,
    experience_requirements, education_requirements, and responsibilities.
    """
    if not job_description or not job_description.strip():
        return JobRequirements()

    sections = _split_into_sections(job_description)

    # 1. Skills Extraction
    req_skills = _extract_skills_from_text(sections["required"])
    pref_skills = _extract_skills_from_text(sections["preferred"])

    # If no explicit sections were parsed, extract from entire text into required
    if not req_skills and not pref_skills:
        all_skills = _extract_skills_from_text(job_description)
        # First 75% as required, remaining as preferred
        split_point = max(1, int(len(all_skills) * 0.75))
        req_skills = all_skills[:split_point]
        pref_skills = all_skills[split_point:]

    # Remove duplicates between required and preferred
    pref_skills = [s for s in pref_skills if s not in req_skills]

    # 2. Experience Requirements
    exp_matches = _YEARS_EXP_PATTERN.findall(job_description)
    experience_requirements = list(dict.fromkeys([m.strip() for m in exp_matches if len(m.strip()) > 5]))
    if not experience_requirements and sections["required"]:
        # Look for bullet points mentioning experience
        for line in sections["required"].split("\n"):
            if re.search(r"\bexperience\b", line, re.I) and len(line.strip()) > 10:
                experience_requirements.append(line.strip())
                if len(experience_requirements) >= 3:
                    break

    # 3. Education Requirements
    edu_matches = _DEGREE_PATTERN.findall(job_description)
    education_requirements = list(dict.fromkeys([m.strip() for m in edu_matches if len(m.strip()) > 5]))
    if not education_requirements:
        # Fallback check
        for line in (sections["required"] + "\n" + job_description).split("\n"):
            if re.search(r"\b(bachelor|master|degree|b\.?tech|m\.?tech)\b", line, re.I) and len(line.strip()) > 8:
                education_requirements.append(line.strip())
                if len(education_requirements) >= 2:
                    break

    # 4. Responsibilities
    responsibilities = _extract_bullets_or_sentences(sections["responsibilities"], max_items=6)
    if not responsibilities and sections["other"]:
        responsibilities = _extract_bullets_or_sentences(sections["other"], max_items=4)

    return JobRequirements(
        required_skills=req_skills,
        preferred_skills=pref_skills,
        experience_requirements=experience_requirements,
        education_requirements=education_requirements,
        responsibilities=responsibilities,
    )
