"""Conservative, rule-based candidate profile extraction from detected sections."""
from __future__ import annotations

import re
from typing import Dict, List, Optional, Tuple

from app.core.logging import get_logger
from app.schemas.profile import (
    CandidateProfile,
    CertificationItem,
    EducationItem,
    ExperienceItem,
    LinkItem,
    PersonalInformation,
    ProjectItem,
    SkillItem,
)

logger = get_logger(__name__)

# ---------------------------------------------------------------------------
# Compiled regex patterns
# ---------------------------------------------------------------------------

_EMAIL_RE = re.compile(
    r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}"
)
_PHONE_RE = re.compile(
    r"(?<!\d)(\+?[\d][\d\s\-().]{6,}\d)(?!\d)"
)
_GITHUB_RE = re.compile(
    r"(?:https?://)?(?:www\.)?github\.com/[A-Za-z0-9_.\-]+"
)
_LINKEDIN_RE = re.compile(
    r"(?:https?://)?(?:www\.)?linkedin\.com/in/[A-Za-z0-9_.\-]+"
)
_PORTFOLIO_RE = re.compile(
    r"(?:https?://)?(?:www\.)?[A-Za-z0-9\-]+\.(?:io|dev|me|com|net|org)/[^\s]*"
)
_URL_RE = re.compile(r"https?://[^\s]+|www\.[^\s]+")

_DEGREE_KEYWORDS = [
    "b.tech", "b.e.", "b.sc", "b.com", "b.a", "bca", "bba",
    "m.tech", "m.e.", "m.sc", "mca", "mba", "m.a", "m.com",
    "ph.d", "phd", "doctorate", "bachelor", "master", "diploma",
    "associate", "be", "btech", "mtech", "bs", "ms", "hsc", "ssc",
    "12th", "10th", "secondary", "higher secondary",
]

_DURATION_RE = re.compile(
    r"(?:"
    r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.,]+\d{4}"
    r"|present|current|now|\d{4}"
    r")"
    r"(?:\s*[-–—to]+\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.,]+\d{4}|present|current|now|\d{4}))?",
    re.I,
)

_TECH_SPLIT_RE = re.compile(r"[,|•·/]+")


# ---------------------------------------------------------------------------
# Personal Information
# ---------------------------------------------------------------------------


def _extract_personal_info(sections: Dict[str, str], full_text: str) -> PersonalInformation:
    """Extract email, phone, and best-guess name from the personal info section or top of resume."""
    search_text = sections.get("personal_info", "") or full_text[:1000]

    email: Optional[str] = None
    phone: Optional[str] = None

    email_match = _EMAIL_RE.search(full_text)
    if email_match:
        email = email_match.group(0)

    phone_match = _PHONE_RE.search(search_text)
    if not phone_match:
        phone_match = _PHONE_RE.search(full_text[:1000])
    if phone_match:
        phone_candidate = phone_match.group(1).strip()
        if len(re.sub(r"\D", "", phone_candidate)) >= 7:
            phone = phone_candidate

    # Best-effort name: first non-blank, non-email, non-URL, non-phone line at top
    name: Optional[str] = None
    for line in full_text.split("\n")[:15]:
        line = line.strip()
        if not line:
            continue
        if _EMAIL_RE.search(line) or _URL_RE.search(line):
            continue
        if _PHONE_RE.search(line) and len(line) < 20:
            continue
        if len(line) < 3 or len(line) > 60:
            continue
        # Skip obvious section headings
        if re.match(r"^(resume|curriculum vitae|cv|profile)$", line, re.I):
            continue
        name = line
        break

    return PersonalInformation(name=name, email=email, phone=phone)


# ---------------------------------------------------------------------------
# Education
# ---------------------------------------------------------------------------


def _extract_education(sections: Dict[str, str]) -> List[EducationItem]:
    text = sections.get("education", "")
    if not text:
        return _extract_education_from_summary(sections)

    items: List[EducationItem] = []
    blocks = _split_into_blocks(text)

    for block in blocks:
        if not block.strip():
            continue
        degree = _find_degree(block)
        duration = _find_duration(block)
        institution = _find_institution(block, degree)
        if institution or degree:
            items.append(
                EducationItem(
                    degree=degree,
                    institution=institution,
                    dates=duration,
                )
            )

    return items


_INSTITUTION_KEYWORDS = (
    "university", "college", "institute", "school", "academy",
    "polytechnic", "iit", "nit", "bits", "iisc",
)
_DEGREE_WORD_RES = [
    re.compile(r"\b" + re.escape(kw) + r"\b", re.I) for kw in _DEGREE_KEYWORDS
]
_SUMMARY_EDU_RE = re.compile(
    r"(?P<degree>[^.\n]*?\b(?:"
    + "|".join(re.escape(kw) for kw in _DEGREE_KEYWORDS)
    + r")\b[^.\n]*?)\s+(?:student\s+)?(?:at|from)\s+(?P<inst>[^.\n]+)",
    re.I,
)


def _extract_education_from_summary(sections: Dict[str, str]) -> List[EducationItem]:
    """Fallback: extract degree and institution when mentioned in summary/header."""
    for key in ("summary", "header"):
        text = sections.get(key, "")
        if not text:
            continue
        normalized = " ".join(line.strip() for line in text.splitlines() if line.strip())
        for sentence in re.split(r"(?<=[.!?])\s+", normalized):
            has_deg = any(rx.search(sentence) for rx in _DEGREE_WORD_RES)
            has_inst = any(kw in sentence.lower() for kw in _INSTITUTION_KEYWORDS)
            if not (has_deg and has_inst):
                continue
            m = _SUMMARY_EDU_RE.search(sentence)
            if m:
                degree = m.group("degree").strip(" ,;-")
                inst_raw = m.group("inst").strip(" .;,")
                # Trim trailing prose after 'with ...' or '(CGPA ...)'
                inst = re.split(r"\s+with\s+|\s*\(", inst_raw, maxsplit=1, flags=re.I)[0].strip(" ,;-")
                return [
                    EducationItem(
                        degree=degree or None,
                        institution=inst or None,
                        dates=_find_duration(sentence),
                    )
                ]
    return []


def _find_degree(text: str) -> Optional[str]:
    lower = text.lower()
    for kw in _DEGREE_KEYWORDS:
        if kw in lower:
            for line in text.split("\n"):
                if kw in line.lower():
                    return line.strip()
    return None


def _find_institution(text: str, exclude: Optional[str]) -> Optional[str]:
    keywords = [
        "university", "college", "institute", "school", "academy",
        "polytechnic", "iit", "nit", "bits", "iisc",
    ]
    for line in text.split("\n"):
        lower = line.lower()
        if any(kw in lower for kw in keywords):
            candidate = line.strip()
            if exclude and candidate == exclude:
                continue
            return candidate
    return None


def _find_duration(text: str) -> Optional[str]:
    match = _DURATION_RE.search(text)
    return match.group(0).strip() if match else None


# ---------------------------------------------------------------------------
# Skills
# ---------------------------------------------------------------------------


def _extract_skills(sections: Dict[str, str]) -> List[SkillItem]:
    text = sections.get("skills", "")
    if not text:
        return []

    skill_names: list[str] = []
    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue
        # Remove bullet characters
        line = re.sub(r"^[•·\-*►▪▸]+\s*", "", line)
        # Split by common delimiters
        parts = _TECH_SPLIT_RE.split(line)
        for part in parts:
            part = part.strip()
            if 1 < len(part) <= 60 and not _EMAIL_RE.search(part) and not _URL_RE.search(part):
                skill_names.append(part)

    # Deduplicate preserving order
    seen: set[str] = set()
    unique: list[str] = []
    for s in skill_names:
        key = s.lower()
        if key not in seen:
            seen.add(key)
            unique.append(s)

    return [SkillItem(skill_name=s, source="resume_parser") for s in unique if s]


# ---------------------------------------------------------------------------
# Experience
# ---------------------------------------------------------------------------


def _extract_experience(sections: Dict[str, str]) -> List[ExperienceItem]:
    text = sections.get("experience", "")
    if not text:
        return []

    items: List[ExperienceItem] = []
    blocks = _split_into_blocks(text)

    for block in blocks:
        if not block.strip():
            continue
        lines = [l.strip() for l in block.split("\n") if l.strip()]
        if not lines:
            continue

        company: Optional[str] = None
        role: Optional[str] = None
        duration = _find_duration(block)
        description_lines: list[str] = []

        # Heuristic: first non-empty line → role or company
        # second non-empty line → the other one
        if lines:
            role = lines[0]
        if len(lines) > 1:
            company = lines[1]
        if len(lines) > 2:
            description_lines = lines[2:]

        items.append(
            ExperienceItem(
                company=company,
                role=role,
                description=" ".join(description_lines) if description_lines else None,
                duration=duration,
            )
        )

    return items


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------


def _extract_projects(sections: Dict[str, str]) -> List[ProjectItem]:
    text = sections.get("projects", "")
    if not text:
        return []

    items: List[ProjectItem] = []
    blocks = _split_into_blocks(text)

    for block in blocks:
        if not block.strip():
            continue
        lines = [l.strip() for l in block.split("\n") if l.strip()]
        if not lines:
            continue

        name = lines[0]
        description_lines = lines[1:] if len(lines) > 1 else []
        description = " ".join(description_lines) if description_lines else None

        # Look for technology mentions
        tech: Optional[str] = None
        for line in description_lines:
            lower = line.lower()
            if any(kw in lower for kw in ["tech:", "technologies:", "built with", "stack:", "using"]):
                tech = line.strip()
                break

        items.append(ProjectItem(name=name, description=description, technologies=tech))

    return items


# ---------------------------------------------------------------------------
# Certifications
# ---------------------------------------------------------------------------


def _extract_certifications(sections: Dict[str, str]) -> List[CertificationItem]:
    text = sections.get("certifications", "")
    if not text:
        return []

    items: List[CertificationItem] = []
    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue
        line = re.sub(r"^[•·\-*►▪▸]+\s*", "", line).strip()
        if len(line) < 4:
            continue
        duration = _find_duration(line)
        name_part = _DURATION_RE.sub("", line).strip(" ,–-")
        items.append(CertificationItem(name=name_part or line, date=duration))

    return items


# ---------------------------------------------------------------------------
# Links
# ---------------------------------------------------------------------------


def _extract_links(sections: Dict[str, str], full_text: str) -> List[LinkItem]:
    search_text = sections.get("links", "") or full_text

    seen_urls: set[str] = set()
    items: List[LinkItem] = []

    def _add(url: str, url_type: str) -> None:
        if url not in seen_urls:
            seen_urls.add(url)
            items.append(LinkItem(url=url, url_type=url_type))

    for m in _GITHUB_RE.finditer(search_text):
        _add(m.group(0), "github")
    for m in _LINKEDIN_RE.finditer(search_text):
        _add(m.group(0), "linkedin")

    # Generic URLs not already captured
    for m in _URL_RE.finditer(full_text):
        url = m.group(0)
        if url in seen_urls:
            continue
        if "github.com" in url:
            _add(url, "github")
        elif "linkedin.com" in url:
            _add(url, "linkedin")
        else:
            _add(url, "other")

    return items


# ---------------------------------------------------------------------------
# Block splitter
# ---------------------------------------------------------------------------


def _split_into_blocks(text: str) -> List[str]:
    """Split section text into entry blocks separated by blank lines."""
    blocks: List[str] = []
    current: List[str] = []
    for line in text.split("\n"):
        if line.strip() == "":
            if current:
                blocks.append("\n".join(current))
                current = []
        else:
            current.append(line)
    if current:
        blocks.append("\n".join(current))
    return blocks


# ---------------------------------------------------------------------------
# Public entrypoint
# ---------------------------------------------------------------------------


def extract_profile(sections: Dict[str, str], full_text: str) -> CandidateProfile:
    """
    Build a structured CandidateProfile from detected section text blocks.

    All extraction is conservative — if information cannot be confidently
    identified, the field is left as None or an empty list rather than guessing.

    Args:
        sections: Dict from section_detector.detect_sections().
        full_text: Full cleaned resume text (used as fallback for contact info / links).

    Returns:
        CandidateProfile Pydantic model.
    """
    logger.debug("Extracting candidate profile from %d sections", len(sections))

    personal_info = _extract_personal_info(sections, full_text)
    education = _extract_education(sections)
    skills = _extract_skills(sections)
    experience = _extract_experience(sections)
    projects = _extract_projects(sections)
    certifications = _extract_certifications(sections)
    links = _extract_links(sections, full_text)

    return CandidateProfile(
        personal_information=personal_info,
        education=education,
        skills=skills,
        experience=experience,
        projects=projects,
        certifications=certifications,
        links=links,
    )
