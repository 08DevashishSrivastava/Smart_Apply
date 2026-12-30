"""Rule-based resume section detector.

Maps diverse section heading variations to canonical section names.
"""
from __future__ import annotations

import re
from typing import Dict, List, Tuple

from app.core.logging import get_logger

logger = get_logger(__name__)

# ---------------------------------------------------------------------------
# Canonical section map — list of regex patterns → canonical section name
# Order matters: more specific patterns first.
# ---------------------------------------------------------------------------

SECTION_PATTERNS: List[Tuple[re.Pattern, str]] = [
    # Personal / Contact Information
    (re.compile(r"^(contact|personal)\s*(info(rmation)?|details?)?$", re.I), "personal_info"),

    # Professional Summary / Objective
    (re.compile(r"^(professional\s+)?(summary|profile|about\s+me|overview|objective|career\s+objective|professional\s+objective)$", re.I), "summary"),

    # Education
    (re.compile(r"^(academic\s+)?(education(al)?\s*(background|history|qualification)?|qualifications?|academic\s+history|degrees?)$", re.I), "education"),

    # Skills
    (re.compile(r"^(technical\s+)?(skills?(\s*&?\s*technologies?|\s*and\s+tools?|\s*and\s+expertise)?|competencies|core\s+competencies|technical\s+proficiencies?|expertise)$", re.I), "skills"),

    # Work Experience
    (re.compile(r"^(work|professional|relevant|career|employment)?\s*(experience|history|background)$", re.I), "experience"),
    (re.compile(r"^(positions?\s+(held|of\s+responsibility)|employment\s+record)$", re.I), "experience"),

    # Projects
    (re.compile(r"^(personal\s+|academic\s+|side\s+)?(projects?|work\s+samples?|portfolio)$", re.I), "projects"),

    # Certifications / Licenses
    (re.compile(r"^(certifications?|certificates?|professional\s+certifications?|licen[sc]es?|credentials?)$", re.I), "certifications"),

    # Achievements / Awards
    (re.compile(r"^(achievements?|awards?|honors?|accomplishments?|recognitions?)$", re.I), "achievements"),

    # Links / Online Presence
    (re.compile(r"^(online\s+presence|links?|profiles?|social\s+(media\s+)?profiles?|websites?)$", re.I), "links"),

    # Languages
    (re.compile(r"^(languages?|language\s+proficiency)$", re.I), "languages"),

    # Interests / Hobbies
    (re.compile(r"^(interests?|hobbies|extracurricular|volunteer(ing)?)$", re.I), "interests"),

    # References
    (re.compile(r"^references?(\s+available\s+on\s+request)?$", re.I), "references"),
]

# Heading line detector: a line is a candidate heading if it's short (≤60 chars),
# not a sentence (no mid-line period followed by space), and ends with optional colon/dash.
_HEADING_LINE_RE = re.compile(
    r"^(?P<heading>[A-Z][A-Za-z\s&,/\-()]{2,58}?)\s*[:\-]?\s*$"
)


def detect_sections(text: str) -> Dict[str, str]:
    """
    Parse resume text into a dictionary of canonical section → section content.

    Args:
        text: Cleaned resume text.

    Returns:
        Dict mapping section names (e.g. 'skills', 'experience') to their
        respective text blocks. An 'unknown' key accumulates any text before
        the first detected heading.
    """
    lines = text.split("\n")
    sections: Dict[str, List[str]] = {}
    current_section = "unknown"
    sections[current_section] = []

    for line in lines:
        matched_section = _match_section_heading(line)
        if matched_section:
            current_section = matched_section
            if current_section not in sections:
                sections[current_section] = []
            logger.debug("Section detected: '%s' from line '%s'", matched_section, line.strip())
        else:
            sections[current_section].append(line)

    # Join each section's lines back into a text block, stripping leading/trailing blank lines
    return {
        section: "\n".join(lines_).strip()
        for section, lines_ in sections.items()
        if "\n".join(lines_).strip()
    }


def _match_section_heading(line: str) -> str | None:
    """Return the canonical section name if line matches a known heading, else None."""
    stripped = line.strip()
    if not stripped or len(stripped) > 70:
        return None

    # Remove trailing colon / dash for matching
    candidate = re.sub(r"[:\-]+$", "", stripped).strip()

    for pattern, canonical in SECTION_PATTERNS:
        if pattern.match(candidate):
            return canonical

    return None
