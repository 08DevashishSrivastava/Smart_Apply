"""Deterministic Form Field Mapper.

Maps raw DOM field metadata into a standardized field taxonomy with confidence scoring.
"""
from __future__ import annotations

import re
from typing import Tuple, List, Dict
from app.schemas.job import FieldMetadata

# ---------------------------------------------------------------------------
# Standard Taxonomy
# ---------------------------------------------------------------------------

TAXONOMY_PERSONAL = {
    "first_name",
    "last_name",
    "full_name",
    "email",
    "phone",
    "address",
    "city",
    "state",
    "country",
    "postal_code",
}

TAXONOMY_EDUCATION = {
    "college",
    "university",
    "degree",
    "field_of_study",
    "graduation_year",
}

TAXONOMY_PROFESSIONAL = {
    "current_company",
    "previous_company",
    "job_title",
    "years_of_experience",
    "work_experience",
}

TAXONOMY_ONLINE = {
    "github",
    "github_url",
    "linkedin",
    "linkedin_url",
    "portfolio",
    "website",
}

TAXONOMY_SKILLS = {
    "skills",
    "programming_languages",
    "technologies",
}

TAXONOMY_PROJECTS = {
    "projects",
    "project_name",
    "project_description",
    "project_technologies",
}

TAXONOMY_MANUAL = {
    "expected_salary",
    "notice_period",
    "work_authorization",
    "visa_sponsorship",
    "relocation",
    "security_clearance",
    "diversity_eeoc",
    "custom_question",
}

ALL_TAXONOMY_FIELDS = (
    TAXONOMY_PERSONAL
    | TAXONOMY_EDUCATION
    | TAXONOMY_PROFESSIONAL
    | TAXONOMY_ONLINE
    | TAXONOMY_SKILLS
    | TAXONOMY_PROJECTS
    | TAXONOMY_MANUAL
)


# ---------------------------------------------------------------------------
# HTML Autocomplete Standard Mappings
# ---------------------------------------------------------------------------

AUTOCOMPLETE_MAP: Dict[str, str] = {
    "given-name": "first_name",
    "family-name": "last_name",
    "name": "full_name",
    "email": "email",
    "tel": "phone",
    "tel-national": "phone",
    "tel-local": "phone",
    "street-address": "address",
    "address-line1": "address",
    "address-level2": "city",
    "address-level1": "state",
    "country": "country",
    "country-name": "country",
    "postal-code": "postal_code",
    "organization": "current_company",
    "organization-title": "job_title",
    "url": "website",
}

# ---------------------------------------------------------------------------
# Regular Expression Rule Patterns for Field Types
# ---------------------------------------------------------------------------

FIELD_RULES: List[Tuple[str, List[re.Pattern], List[re.Pattern]]] = [
    # (field_type, high_confidence_patterns, secondary_patterns)
    (
        "first_name",
        [
            re.compile(r"\b(first[\s_\-]?name|given[\s_\-]?name|fname|forename)\b", re.I),
            re.compile(r"^first[_\-\s]?name$", re.I),
        ],
        [
            re.compile(r"\b(first)\b", re.I),
        ],
    ),
    (
        "last_name",
        [
            re.compile(r"\b(last[\s_\-]?name|family[\s_\-]?name|surname|lname)\b", re.I),
            re.compile(r"^last[_\-\s]?name$", re.I),
        ],
        [
            re.compile(r"\b(surname|family)\b", re.I),
        ],
    ),
    (
        "full_name",
        [
            re.compile(r"\b(full[\s_\-]?name|candidate[\s_\-]?name|applicant[\s_\-]?name|your[\s_\-]?name)\b", re.I),
            re.compile(r"^name$", re.I),
        ],
        [
            re.compile(r"\b(name)\b", re.I),
        ],
    ),
    (
        "email",
        [
            re.compile(r"\b(email|e[\s\-]?mail|mail[\s_\-]?address|email[\s_\-]?address|email[\s_\-]?id)\b", re.I),
            re.compile(r"^email$", re.I),
        ],
        [
            re.compile(r"\b(e[\-\s]?mail)\b", re.I),
        ],
    ),
    (
        "phone",
        [
            re.compile(r"\b(phone|telephone|mobile|cell|contact[\s_\-]?number|phone[\s_\-]?number|mobile[\s_\-]?number)\b", re.I),
            re.compile(r"^(phone|tel|mobile)$", re.I),
        ],
        [
            re.compile(r"\b(contact|tel|ph[\s_]?no)\b", re.I),
        ],
    ),
    (
        "github",
        [
            re.compile(r"\b(github[\s_\-]?profile[\s_\-]?url|github[\s_\-]?profile|github[\s_\-]?url)\b", re.I),
            re.compile(r"^github[_\-\s]?(url|profile)$", re.I),
            re.compile(r"\b(github|git[\s_\-]?hub)\b", re.I),
        ],
        [
            re.compile(r"\b(github)\b", re.I),
        ],
    ),
    (
        "linkedin",
        [
            re.compile(r"\b(linkedin[\s_\-]?profile[\s_\-]?url|linkedin[\s_\-]?profile|linkedin[\s_\-]?url)\b", re.I),
            re.compile(r"^linkedin[_\-\s]?(url|profile)$", re.I),
            re.compile(r"\b(linkedin|linked[\s_\-]?in)\b", re.I),
        ],
        [
            re.compile(r"\b(linkedin)\b", re.I),
        ],
    ),
    (
        "portfolio",
        [
            re.compile(r"\b(portfolio|personal[\s_\-]?site|personal[\s_\-]?website)\b", re.I),
        ],
        [],
    ),
    (
        "website",
        [
            re.compile(r"\b(website|web[\s_\-]?site|homepage|blog[\s_\-]?url|personal[\s_\-]?url)\b", re.I),
        ],
        [
            re.compile(r"\b(url|site)\b", re.I),
        ],
    ),
    (
        "postal_code",
        [
            re.compile(r"\b(postal[\s_\-]?code|zip[\s_\-]?code|zipcode|pincode|postcode)\b", re.I),
            re.compile(r"^(zip|postal)$", re.I),
        ],
        [
            re.compile(r"\b(zip|pin)\b", re.I),
        ],
    ),
    (
        "city",
        [
            re.compile(r"\b(city|town|municipality)\b", re.I),
            re.compile(r"^city$", re.I),
        ],
        [],
    ),
    (
        "state",
        [
            re.compile(r"\b(state|province|region|canton)\b", re.I),
            re.compile(r"^state$", re.I),
        ],
        [],
    ),
    (
        "country",
        [
            re.compile(r"\b(country|nation|citizenship)\b", re.I),
            re.compile(r"^country$", re.I),
        ],
        [],
    ),
    (
        "address",
        [
            re.compile(r"\b(street[\s_\-]?address|home[\s_\-]?address|residential[\s_\-]?address|mailing[\s_\-]?address|address[\s_\-]?line)\b", re.I),
            re.compile(r"^address$", re.I),
        ],
        [
            re.compile(r"\b(address|street)\b", re.I),
        ],
    ),
    (
        "graduation_year",
        [
            re.compile(r"\b(graduation[\s_\-]?year|grad[\s_\-]?year|year[\s_\-]?of[\s_\-]?graduation|completion[\s_\-]?year|degree[\s_\-]?year|passout[\s_\-]?year)\b", re.I),
        ],
        [],
    ),
    (
        "degree",
        [
            re.compile(r"\b(course|degree|program|programme|highest[\s_\-]?education|qualification|highest[\s_\-]?degree|education[\s_\-]?level|highest[\s_\-]?qualification)\b", re.I),
            re.compile(r"^(course|degree|program|programme)$", re.I),
        ],
        [
            re.compile(r"\b(degree|education|course|major)\b", re.I),
        ],
    ),
    (
        "field_of_study",
        [
            re.compile(r"\b(field[\s_\-]?of[\s_\-]?study|major|specialization|discipline|area[\s_\-]?of[\s_\-]?study|branch)\b", re.I),
        ],
        [],
    ),
    (
        "college",
        [
            re.compile(r"\b(college[\s_\-]?name|college|school|institution|academic[\s_\-]?institution)\b", re.I),
            re.compile(r"^college([_\-\s]?name)?$", re.I),
        ],
        [],
    ),
    (
        "university",
        [
            re.compile(r"\b(college[\s_\-]?name|university[\s_\-]?name|college|university|alma[\s_\-]?mater|institution|institution[\s_\-]?name|institute[\s_\-]?name|school[\s_\-]?name)\b", re.I),
            re.compile(r"^(college|university|institution|school|college[\s_\-]?name|university[\s_\-]?name)$", re.I),
        ],
        [
            re.compile(r"\b(college|university|school|institution)\b", re.I),
        ],
    ),
    (
        "work_experience",
        [
            re.compile(r"\b(work[\s_\-]?experience|past[\s_\-]?experience|professional[\s_\-]?experience|employment[\s_\-]?history|experience[\s_\-]?details)\b", re.I),
            re.compile(r"^(work[\s_\-]?experience|experience)$", re.I),
        ],
        [
            re.compile(r"\b(experience)\b", re.I),
        ],
    ),
    (
        "years_of_experience",
        [
            re.compile(r"\b(years[\s_\-]?of[\s_\-]?experience|total[\s_\-]?experience|yoe|experience[\s_\-]?in[\s_\-]?years|work[\s_\-]?experience[\s_\-]?years)\b", re.I),
        ],
        [
            re.compile(r"\b(years)\b", re.I),
        ],
    ),
    (
        "current_company",
        [
            re.compile(r"\b(current[\s_\-]?company|current[\s_\-]?employer|present[\s_\-]?company|present[\s_\-]?employer|company[\s_\-]?name)\b", re.I),
            re.compile(r"^company$", re.I),
        ],
        [
            re.compile(r"\b(company|employer)\b", re.I),
        ],
    ),
    (
        "previous_company",
        [
            re.compile(r"\b(previous[\s_\-]?company|previous[\s_\-]?employer|past[\s_\-]?company|prior[\s_\-]?company)\b", re.I),
        ],
        [],
    ),
    (
        "job_title",
        [
            re.compile(r"\b(job[\s_\-]?title|current[\s_\-]?title|designation|current[\s_\-]?role|current[\s_\-]?position)\b", re.I),
            re.compile(r"^(job_?title|role|position)$", re.I),
        ],
        [
            re.compile(r"\b(role|title|position)\b", re.I),
        ],
    ),
    (
        "programming_languages",
        [
            re.compile(r"\b(programming[\s_\-]?languages|coding[\s_\-]?languages|languages[\s_\-]?known)\b", re.I),
        ],
        [],
    ),
    (
        "technologies",
        [
            re.compile(r"\b(technologies|tech[\s_\-]?stack|frameworks|tools)\b", re.I),
        ],
        [],
    ),
    (
        "skills",
        [
            re.compile(r"\b(skills|technical[\s_\-]?skills|key[\s_\-]?skills|core[\s_\-]?competencies|skill[\s_\-]?set|tech[\s_\-]?skills)\b", re.I),
            re.compile(r"^skills?$", re.I),
        ],
        [
            re.compile(r"\b(skills?)\b", re.I),
        ],
    ),
    (
        "projects",
        [
            re.compile(r"\b(projects|project[\s_\-]?description|project[\s_\-]?details|key[\s_\-]?projects|personal[\s_\-]?projects|academic[\s_\-]?projects)\b", re.I),
            re.compile(r"^projects?$", re.I),
        ],
        [
            re.compile(r"\b(projects?)\b", re.I),
        ],
    ),
    (
        "project_technologies",
        [
            re.compile(r"\b(project[\s_\-]?tech|project[\s_\-]?technologies|tools[\s_\-]?used)\b", re.I),
        ],
        [],
    ),
    (
        "project_description",
        [
            re.compile(r"\b(project[\s_\-]?description|project[\s_\-]?details|about[\s_\-]?project)\b", re.I),
        ],
        [],
    ),
    (
        "project_name",
        [
            re.compile(r"\b(project[\s_\-]?name|project[\s_\-]?title)\b", re.I),
        ],
        [],
    ),
    # Manual Input Required Fields
    (
        "expected_salary",
        [
            re.compile(
                r"\b(expected[\s_\-]?salary|desired[\s_\-]?salary|salary[\s_\-]?expectation|target[\s_\-]?salary|compensation[\s_\-]?expectation|desired[\s_\-]?compensation|current[\s_\-]?salary|base[\s_\-]?pay|hourly[\s_\-]?rate|desired[\s_\-]?pay)\b",
                re.I,
            ),
            re.compile(r"^salary$", re.I),
            re.compile(r"^compensation$", re.I),
        ],
        [
            re.compile(r"\b(salary|compensation|hourly[\s_\-]?rate|pay[\s_\-]?rate)\b", re.I),
        ],
    ),
    (
        "notice_period",
        [
            re.compile(
                r"\b(notice[\s_\-]?period|available[\s_\-]?start[\s_\-]?date|earliest[\s_\-]?start[\s_\-]?date|start[\s_\-]?date|availability|when[\s_\-]?can[\s_\-]?you[\s_\-]?start)\b",
                re.I,
            ),
            re.compile(r"^notice[_\-\s]?period$", re.I),
        ],
        [
            re.compile(r"\b(notice|start[\s_\-]?date|availability)\b", re.I),
        ],
    ),
    (
        "work_authorization",
        [
            re.compile(
                r"\b(work[\s_\-]?authorization|authorized[\s_\-]?to[\s_\-]?work|legally[\s_\-]?authorized|right[\s_\-]?to[\s_\-]?work|work[\s_\-]?permit|employment[\s_\-]?eligibility)\b",
                re.I,
            ),
        ],
        [
            re.compile(r"\b(authorization|authorized|permit)\b", re.I),
        ],
    ),
    (
        "visa_sponsorship",
        [
            re.compile(
                r"\b(visa[\s_\-]?sponsorship|require[\s_\-]?sponsorship|need[\s_\-]?sponsorship|future[\s_\-]?sponsorship|h1b|immigration[\s_\-]?sponsorship)\b",
                re.I,
            ),
        ],
        [
            re.compile(r"\b(sponsorship|sponsor)\b", re.I),
        ],
    ),
    (
        "relocation",
        [
            re.compile(
                r"\b(willing[\s_\-]?to[\s_\-]?relocate|willingness[\s_\-]?to[\s_\-]?relocate|open[\s_\-]?to[\s_\-]?relocate|relocation)\b",
                re.I,
            ),
            re.compile(r"^relocate$", re.I),
        ],
        [
            re.compile(r"\b(relocate|relocation)\b", re.I),
        ],
    ),
    (
        "security_clearance",
        [
            re.compile(
                r"\b(security[\s_\-]?clearance|active[\s_\-]?clearance|clearance[\s_\-]?level|polygraph)\b",
                re.I,
            ),
            re.compile(r"^clearance$", re.I),
        ],
        [
            re.compile(r"\b(clearance)\b", re.I),
        ],
    ),
    (
        "diversity_eeoc",
        [
            re.compile(
                r"\b(gender[\s_\-]?identity|veteran[\s_\-]?status|disability[\s_\-]?status|race|ethnicity|hispanic|latino|eeo|eeoc|voluntary[\s_\-]?self[\s_\-]?identification)\b",
                re.I,
            ),
        ],
        [
            re.compile(r"\b(diversity|veteran|disability|eeo)\b", re.I),
        ],
    ),
]


def _normalize_string(val: str | None) -> str:
    """
    Normalize a string for classification matching.
    - Converts to lowercase
    - Replaces CamelCase word boundaries with spaces
    - Replaces punctuation/separators (-, _, ., /) with spaces
    - Collapses whitespace
    """
    if not val:
        return ""
    # Expand camelCase: "firstName" → "first Name"
    cleaned = re.sub(r"([a-z])([A-Z])", r"\1 \2", val)
    # Replace punctuation with spaces
    cleaned = re.sub(r"[_\-\.\\/]+", " ", cleaned)
    # Collapse multiple spaces and lowercase
    cleaned = re.sub(r"\s+", " ", cleaned).strip().lower()
    return cleaned


def map_field(metadata: FieldMetadata) -> Tuple[str, float]:
    """
    Map raw FieldMetadata into (standard_field_type, confidence).

    Signal priority (highest first):
      1. autocomplete attribute (HTML standard) → 0.97
      2. input type=email → 0.95, type=tel → 0.95
      3. Primary text signals: label, name, id (high patterns) → 0.90–0.95
      4. Secondary text signals: placeholder, aria_label (high patterns) → 0.85
      5. field_id signal (often encodes field purpose) → 0.80
      6. Nearby heading context → 0.75
      7. Secondary regex patterns on primary/secondary texts → 0.70–0.75
    """
    # 1. Autocomplete match (highest accuracy)
    if metadata.autocomplete:
        auto = metadata.autocomplete.strip().lower()
        if auto in AUTOCOMPLETE_MAP:
            return AUTOCOMPLETE_MAP[auto], 0.97

    # 2. Input type cues
    type_cue = (metadata.type or "").strip().lower()
    if type_cue == "email":
        return "email", 0.95
    elif type_cue == "tel":
        return "phone", 0.95

    # 2b. Email pattern in raw placeholder, label, or name (e.g. placeholder="name@example.com")
    for raw_sig in (metadata.placeholder, metadata.label, metadata.name):
        if raw_sig and re.search(r"@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", raw_sig):
            return "email", 0.92

    # 3+4. Match against primary and secondary text signals
    # Primary = label, name, id (normalized)
    # Secondary = placeholder, aria_label, nearby_heading (normalized)
    primary_texts = [
        _normalize_string(metadata.label),
        _normalize_string(metadata.name),
        _normalize_string(metadata.id),
    ]
    secondary_texts = [
        _normalize_string(metadata.placeholder),
        _normalize_string(metadata.aria_label),
        _normalize_string(getattr(metadata, "nearby_heading", None)),
    ]

    # Also derive field_id signal — strip the "smartapply-field-N" prefix
    # and "name:" prefix for use as an additional signal
    raw_field_id = metadata.field_id or ""
    if raw_field_id.startswith("name:"):
        field_id_signal = _normalize_string(raw_field_id[5:])
    elif raw_field_id.startswith("smartapply-field-"):
        field_id_signal = ""
    else:
        field_id_signal = _normalize_string(raw_field_id)

    # field_id_signal is a medium-confidence primary signal
    if field_id_signal:
        primary_texts.append(field_id_signal)

    best_type = "unknown"
    best_score = 0.0

    for field_type, high_patterns, sec_patterns in FIELD_RULES:
        score = 0.0

        # Check high-confidence patterns against primary signals
        primary_hits = 0
        for pattern in high_patterns:
            for text in primary_texts:
                if text and pattern.search(text):
                    primary_hits += 1
                    break  # one hit per pattern is enough

        if primary_hits >= 2:
            score = 0.95
        elif primary_hits == 1:
            score = 0.90

        # If not primary hit, check against secondary signals
        if score == 0.0:
            for pattern in high_patterns:
                for text in secondary_texts:
                    if text and pattern.search(text):
                        score = 0.85
                        break
                if score > 0:
                    break

        # Check secondary patterns on primary signals
        if score == 0.0 and sec_patterns:
            for pattern in sec_patterns:
                for text in primary_texts:
                    if text and pattern.search(text):
                        score = 0.75
                        break
                if score > 0:
                    break

            # Secondary patterns on secondary signals
            if score == 0.0:
                for pattern in sec_patterns:
                    for text in secondary_texts:
                        if text and pattern.search(text):
                            score = 0.70
                            break
                    if score > 0:
                        break

        # Disambiguation: prioritize more specific fields over generic
        if score > best_score:
            best_score = score
            best_type = field_type
        elif score == best_score and score > 0.0:
            # More specific field wins over generic
            if best_type == "full_name" and field_type in ("first_name", "last_name"):
                best_type = field_type
            elif best_type in ("website", "portfolio") and field_type in ("github", "github_url", "linkedin", "linkedin_url"):
                best_type = field_type
            elif best_type == "college" and field_type == "university":
                best_type = "university"
            elif best_type == "university" and field_type == "college":
                best_type = "university"
            elif best_type == "work_experience" and field_type == "years_of_experience":
                best_type = field_type

    # Safety: If best_type is full_name, ensure it's not a college/school/company/project/degree name
    if best_type == "full_name":
        for txt in primary_texts + secondary_texts:
            if txt and re.search(r"\b(college|university|school|institution)\b", txt, re.I):
                return "university", 0.92
            elif txt and re.search(r"\b(company|employer)\b", txt, re.I):
                return "current_company", 0.92
            elif txt and re.search(r"\b(project)\b", txt, re.I):
                return "projects", 0.92
            elif txt and re.search(r"\b(course|degree|program)\b", txt, re.I):
                return "degree", 0.92

    return best_type, best_score
