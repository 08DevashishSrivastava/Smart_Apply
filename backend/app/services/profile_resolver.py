"""Candidate Profile Resolver.

Resolves standardized field types against candidate profile data in the database,
applying confidence gating and fallback rules.
"""
from __future__ import annotations

import re
from typing import Optional, List, Tuple
from sqlalchemy.orm import Session

from app.db.models.user import User
from app.db.models.skill import Skill
from app.db.models.project import Project
from app.db.models.experience import Experience
from app.db.models.education import Education
from app.db.models.link import Link
from app.schemas.job import MappedField
from app.services.field_mapper import TAXONOMY_MANUAL



# ---------------------------------------------------------------------------
# Location Parsing Utilities
# ---------------------------------------------------------------------------

def _parse_location(location_str: Optional[str]) -> dict[str, Optional[str]]:
    """Parse a multi-part location string into address, city, state, country, postal_code."""
    result: dict[str, Optional[str]] = {
        "address": location_str,
        "city": None,
        "state": None,
        "country": None,
        "postal_code": None,
    }
    if not location_str or not location_str.strip():
        return result

    loc = location_str.strip()
    # Check for postal code (e.g. 5-digit or alphanumeric 6-char)
    postal_match = re.search(r"\b(\d{5}(?:-\d{4})?|[A-Z]\d[A-Z]\s?\d[A-Z]\d|\d{6})\b", loc)
    if postal_match:
        result["postal_code"] = postal_match.group(0)

    # Split by commas
    parts = [p.strip() for p in loc.split(",") if p.strip()]
    if len(parts) == 1:
        result["city"] = parts[0]
    elif len(parts) == 2:
        result["city"] = parts[0]
        # Check if part 2 has state or country
        part2 = parts[1]
        # Remove postal code if present in part2
        clean_part2 = re.sub(r"\b\d{5,6}\b", "", part2).strip()
        if len(clean_part2) == 2 and clean_part2.isupper():
            result["state"] = clean_part2
        else:
            result["country"] = clean_part2 or parts[1]
    elif len(parts) >= 3:
        result["city"] = parts[0]
        state_candidate = re.sub(r"\b\d{5,6}\b", "", parts[1]).strip()
        result["state"] = state_candidate if state_candidate else None
        result["country"] = parts[2].strip()

    return result


def _parse_name(name_str: Optional[str]) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    """Parse name into (first_name, last_name, full_name)."""
    if not name_str or not name_str.strip():
        return None, None, None

    full_name = name_str.strip()
    parts = full_name.split()
    if len(parts) == 1:
        return parts[0], None, full_name
    first_name = parts[0]
    last_name = parts[-1]
    return first_name, last_name, full_name


def _extract_year(dates_str: Optional[str]) -> Optional[str]:
    """Extract a 4-digit graduation/completion year from a date string."""
    if not dates_str:
        return None
    years = re.findall(r"\b(19\d{2}|20\d{2})\b", dates_str)
    if years:
        return years[-1]  # The latest year
    return None


def _calculate_years_of_experience(experiences: List[Experience]) -> Optional[str]:
    """Estimate total years of experience from experience records."""
    if not experiences:
        return None
    total_years = 0
    for exp in experiences:
        if not exp.duration:
            total_years += 1
            continue
        years = re.findall(r"\b(19\d{2}|20\d{2})\b", exp.duration)
        if len(years) >= 2:
            try:
                diff = int(years[1]) - int(years[0])
                total_years += max(1, diff)
            except ValueError:
                total_years += 1
        elif len(years) == 1 and "present" in exp.duration.lower():
            try:
                diff = 2026 - int(years[0])
                total_years += max(1, diff)
            except ValueError:
                total_years += 1
        else:
            total_years += 1

    return f"{max(1, total_years)}"


# ---------------------------------------------------------------------------
# Core Resolver
# ---------------------------------------------------------------------------

def _get_display_label(field_type: str, field_id: str, raw_label: Optional[str] = None) -> str:
    """Derive a friendly display label for UI rendering."""
    if raw_label and raw_label.strip():
        return raw_label.strip()
    if field_type and field_type != "unknown":
        return field_type.replace("_", " ").title()
    clean = re.sub(r"^(name:|id:|smartapply-field-\d+)", "", field_id)
    clean = re.sub(r"[_\-\.]+", " ", clean).strip()
    return clean.title() if clean else "Unknown Field"


def _get_source_label(field_type: str) -> str:
    """Return user-friendly source category for a field type."""
    if field_type in ("first_name", "last_name", "full_name"):
        return "Resume: Personal Info"
    if field_type in ("email", "phone"):
        return "Resume: Contact"
    if field_type in ("address", "city", "state", "country", "postal_code"):
        return "Resume: Location"
    if field_type in ("college", "university", "degree", "field_of_study", "graduation_year"):
        return "Resume: Education"
    if field_type in ("skills", "technologies", "programming_languages"):
        return "Resume: Skills"
    if field_type in ("projects", "project_name", "project_description", "project_technologies"):
        return "Resume: Projects"
    if field_type in ("work_experience", "current_company", "previous_company", "job_title", "years_of_experience"):
        return "Resume: Experience"
    if field_type in ("github", "github_url", "linkedin", "linkedin_url", "portfolio", "website"):
        return "Resume: Links"
    return "Resume Profile"


CANONICAL_TAXONOMY_MAP = {
    "first_name": "first_name",
    "last_name": "last_name",
    "full_name": "full_name",
    "email": "email",
    "phone": "phone",
    "degree": "degree",
    "university": "university",
    "college": "university",
    "skills": "skills",
    "programming_languages": "skills",
    "technologies": "skills",
    "projects": "projects",
    "project_name": "projects",
    "project_description": "projects",
    "project_technologies": "projects",
    "work_experience": "work_experience",
    "years_of_experience": "work_experience",
    "current_company": "work_experience",
    "previous_company": "work_experience",
    "job_title": "work_experience",
    "linkedin": "linkedin_url",
    "linkedin_url": "linkedin_url",
    "github": "github_url",
    "github_url": "github_url",
    "portfolio": "portfolio",
    "website": "website",
    "address": "address",
    "city": "city",
    "state": "state",
    "country": "country",
    "postal_code": "postal_code",
    "graduation_year": "graduation_year",
    "field_of_study": "field_of_study",
}


def resolve_field_value(
    field_id: str,
    field_type: str,
    confidence: float,
    user: Optional[User],
    db: Session,
    raw_label: Optional[str] = None,
    input_type: Optional[str] = None,
) -> MappedField:
    """Resolve a standardized field_type against the candidate profile.

    Status Categories:
      - safe_autofill: Reliable candidate value exists (confidence >= 0.75).
      - ambiguous: Value matched with medium confidence (0.50 <= confidence < 0.75). Candidate must verify.
      - manual_required: Unknown field, question in TAXONOMY_MANUAL (e.g. salary, notice period),
        or profile data not available.
    """
    display_label = _get_display_label(field_type, field_id, raw_label)
    source_label = _get_source_label(field_type)
    canonical_key = CANONICAL_TAXONOMY_MAP.get(field_type, field_type)

    # 1. Explicit manual-input-required fields (salary, notice period, legal status, etc.)
    if field_type in TAXONOMY_MANUAL:
        return MappedField(
            field_id=field_id,
            element_id=field_id,
            field_type=field_type,
            canonical_key=canonical_key,
            value=None,
            proposed_value=None,
            confidence=confidence,
            fillable=False,
            reason="manual_input_required",
            status="manual_required",
            display_label=display_label,
            manual_reason=f"{display_label} requires direct input (not found in resume profile).",
            source=source_label,
            input_type=input_type,
        )

    # 2. Unknown or low confidence (< 0.70)
    if field_type == "unknown" or confidence < 0.70:
        custom_reason = (
            f'"{display_label}" could not be safely matched to your profile. Please fill manually.'
            if display_label and display_label != "Unknown Field"
            else "Could not safely match this field to your profile. Please fill manually."
        )
        return MappedField(
            field_id=field_id,
            element_id=field_id,
            field_type=field_type,
            canonical_key=canonical_key,
            value=None,
            proposed_value=None,
            confidence=confidence,
            fillable=False,
            reason="unrecognized_field" if field_type == "unknown" else "low_confidence",
            status="manual_required",
            display_label=display_label,
            manual_reason=custom_reason,
            source=None,
            input_type=input_type,
        )

    # 3. No candidate profile in database
    if not user:
        return MappedField(
            field_id=field_id,
            element_id=field_id,
            field_type=field_type,
            canonical_key=canonical_key,
            value=None,
            proposed_value=None,
            confidence=confidence,
            fillable=False,
            reason="candidate_data_not_available",
            status="manual_required",
            display_label=display_label,
            manual_reason="No candidate profile found. Upload a resume first.",
            source=source_label,
            input_type=input_type,
        )

    first_name, last_name, full_name = _parse_name(user.name)
    loc_parts = _parse_location(user.location)

    resolved_value: Optional[str] = None

    # --- Personal ---
    if field_type == "first_name":
        resolved_value = first_name
    elif field_type == "last_name":
        resolved_value = last_name
    elif field_type == "full_name":
        resolved_value = full_name
    elif field_type == "email":
        resolved_value = user.email if user.email and user.email != "default@smartapply.local" else None
    elif field_type == "phone":
        resolved_value = user.phone
    elif field_type == "address":
        resolved_value = loc_parts.get("address")
    elif field_type == "city":
        resolved_value = loc_parts.get("city")
    elif field_type == "state":
        resolved_value = loc_parts.get("state")
    elif field_type == "country":
        resolved_value = loc_parts.get("country")
    elif field_type == "postal_code":
        resolved_value = loc_parts.get("postal_code")

    # --- Online Profiles ---
    elif field_type in ("github", "github_url", "linkedin", "linkedin_url", "portfolio", "website"):
        links = db.query(Link).filter(Link.user_id == user.id).all()
        target_type = field_type
        matched_url: Optional[str] = None
        for lk in links:
            lk_type = (lk.url_type or "").lower()
            lk_url = (lk.url or "").lower()
            if target_type in ("github", "github_url") and ("github" in lk_type or "github.com" in lk_url):
                matched_url = lk.url
                break
            elif target_type in ("linkedin", "linkedin_url") and ("linkedin" in lk_type or "linkedin.com" in lk_url):
                matched_url = lk.url
                break
            elif target_type == "portfolio":
                if "portfolio" in lk_type or "portfolio" in lk_url:
                    matched_url = lk.url
                    break
                if matched_url is None and "github.com" not in lk_url and "linkedin.com" not in lk_url:
                    matched_url = lk.url
            elif target_type == "website" and ("website" in lk_type or "http" in lk_url):
                matched_url = lk.url
                break
        resolved_value = matched_url

    # --- Skills ---
    elif field_type in ("skills", "programming_languages", "technologies"):
        skills = db.query(Skill).filter(Skill.user_id == user.id).all()
        if skills:
            resolved_value = ", ".join(s.skill_name for s in skills if s.skill_name)

    # --- Education ---
    elif field_type in ("college", "university", "degree", "field_of_study", "graduation_year"):
        educations = db.query(Education).filter(Education.user_id == user.id).order_by(Education.id.desc()).all()
        if educations:
            latest_edu = educations[0]
            if field_type in ("college", "university"):
                resolved_value = latest_edu.institution
            elif field_type == "degree":
                resolved_value = latest_edu.degree or latest_edu.field
            elif field_type == "field_of_study":
                resolved_value = latest_edu.field
            elif field_type == "graduation_year":
                resolved_value = _extract_year(latest_edu.dates)

    # --- Professional ---
    elif field_type in ("work_experience", "current_company", "previous_company", "job_title", "years_of_experience"):
        experiences = db.query(Experience).filter(Experience.user_id == user.id).order_by(Experience.id.asc()).all()
        if experiences:
            latest_exp = experiences[-1]
            if field_type == "work_experience":
                parts = [f"{e.role} at {e.company}" + (f" ({e.duration})" if e.duration else "") + (f": {e.description}" if e.description else "") for e in experiences if e.company or e.role]
                resolved_value = "\n".join(parts[:3]) if parts else (latest_exp.description or f"{latest_exp.role} at {latest_exp.company}")
            elif field_type == "current_company":
                resolved_value = latest_exp.company
            elif field_type == "previous_company":
                if len(experiences) >= 2:
                    resolved_value = experiences[-2].company
            elif field_type == "job_title":
                resolved_value = latest_exp.role
            elif field_type == "years_of_experience":
                resolved_value = _calculate_years_of_experience(experiences)

    # --- Projects ---
    elif field_type in ("projects", "project_name", "project_description", "project_technologies"):
        projects = db.query(Project).filter(Project.user_id == user.id).order_by(Project.id.desc()).all()
        if projects:
            latest_proj = projects[0]
            if field_type == "projects":
                parts = [f"{p.name}: {p.description}" if p.description else p.name for p in projects if p.name]
                resolved_value = "\n".join(parts[:3]) if parts else (latest_proj.description or latest_proj.name)
            elif field_type == "project_name":
                resolved_value = latest_proj.name
            elif field_type == "project_description":
                resolved_value = latest_proj.description
            elif field_type == "project_technologies":
                resolved_value = latest_proj.technologies

    # --- Validate resolved value ---
    if not resolved_value or not str(resolved_value).strip():
        return MappedField(
            field_id=field_id,
            element_id=field_id,
            field_type=field_type,
            canonical_key=canonical_key,
            value=None,
            proposed_value=None,
            confidence=confidence,
            fillable=False,
            reason="candidate_data_not_available",
            status="manual_required",
            display_label=display_label,
            manual_reason=f"{display_label} was detected, but no corresponding data was found in your resume.",
            source=source_label,
            input_type=input_type,
        )

    # Field is fillable with candidate value
    is_safe = confidence >= 0.90
    val_str = str(resolved_value).strip()
    return MappedField(
        field_id=field_id,
        element_id=field_id,
        field_type=field_type,
        canonical_key=canonical_key,
        value=val_str,
        proposed_value=val_str,
        confidence=confidence,
        fillable=True,
        reason=None if is_safe else "medium_confidence_verify_manually",
        status="safe_autofill" if is_safe else "ambiguous",
        display_label=display_label,
        manual_reason=None if is_safe else "Ambiguous label match. Please verify this value before approving.",
        source=source_label,
        input_type=input_type,
    )


