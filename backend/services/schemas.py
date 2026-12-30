import re
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

URL_RE = re.compile(r"^https?://[^\s<>\"']{3,300}$", re.I)


def _clean(v, max_len):
    if v is None:
        return ""
    v = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(v)).strip()
    return v[:max_len]


class Strict(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class Education(Strict):
    institution: str = ""
    college: str = ""
    university: str = ""
    degree: str = ""
    course: str = ""
    field: str = ""
    specialization: str = ""
    start: str = ""
    end: str = ""
    current_year: str = ""
    semester: str = ""
    grade: str = ""

    @field_validator("*", mode="before")
    @classmethod
    def _c(cls, v):
        return _clean(v, 200)


class Experience(Strict):
    title: str = ""
    company: str = ""
    location: str = ""
    start: str = ""
    end: str = ""
    description: str = ""
    type: str = ""  # "employment" | "internship" | ""

    @field_validator("title", "company", "location", "start", "end", mode="before")
    @classmethod
    def _c(cls, v):
        return _clean(v, 200)

    @field_validator("description", mode="before")
    @classmethod
    def _d(cls, v):
        return _clean(v, 4000)

    @field_validator("type", mode="before")
    @classmethod
    def _ty(cls, v):
        s = _clean(v, 30).lower()
        return s if s in {"", "employment", "internship"} else ""


class Project(Strict):
    name: str = ""
    description: str = ""
    technologies: List[str] = Field(default_factory=list)
    url: str = ""
    role: str = ""

    @field_validator("name", "role", mode="before")
    @classmethod
    def _n(cls, v):
        return _clean(v, 200)

    @field_validator("description", mode="before")
    @classmethod
    def _d(cls, v):
        return _clean(v, 3000)

    @field_validator("technologies", mode="before")
    @classmethod
    def _t(cls, v):
        if isinstance(v, str):
            v = [x for x in re.split(r"[,;]", v)]
        return [_clean(x, 60) for x in (v or [])[:30] if _clean(x, 60)]

    @field_validator("url", mode="before")
    @classmethod
    def _u(cls, v):
        v = _clean(v, 300)
        return v if not v or URL_RE.match(v) else ""


class Certification(Strict):
    name: str = ""
    issuer: str = ""
    year: str = ""

    @field_validator("*", mode="before")
    @classmethod
    def _c(cls, v):
        return _clean(v, 200)


class Links(Strict):
    linkedin: str = ""
    github: str = ""
    portfolio: str = ""
    website: str = ""
    resume: str = ""

    @field_validator("*", mode="before")
    @classmethod
    def _u(cls, v):
        v = _clean(v, 300)
        if re.match(r"^[a-z][a-z0-9+.\-]*:", v, re.I) and not re.match(r"^https?://", v, re.I):
            return ""
        if v and not v.lower().startswith("http"):
            v = "https://" + v
        return v if not v or URL_RE.match(v) else ""


class ProfileData(Strict):
    full_name: str = ""
    first_name: str = ""
    middle_name: str = ""
    last_name: str = ""
    email: str = ""
    phone: str = ""
    alternate_phone: str = ""
    location: str = ""
    city: str = ""
    state: str = ""
    country: str = ""
    address: str = ""
    pin_code: str = ""
    headline: str = ""
    summary: str = ""
    preferred_location: str = ""
    languages_known: List[str] = Field(default_factory=list)
    willing_to_relocate: str = ""
    availability: str = ""
    links: Links = Field(default_factory=Links)
    skills: List[str] = Field(default_factory=list)
    education: List[Education] = Field(default_factory=list)
    experience: List[Experience] = Field(default_factory=list)
    projects: List[Project] = Field(default_factory=list)
    certifications: List[Certification] = Field(default_factory=list)
    achievements: List[str] = Field(default_factory=list)

    @field_validator(
        "full_name", "first_name", "middle_name", "last_name", "location", "city", "state", "country",
        "pin_code", "headline", "preferred_location", "willing_to_relocate", "availability", mode="before",
    )
    @classmethod
    def _s(cls, v):
        return _clean(v, 200)

    @field_validator("address", mode="before")
    @classmethod
    def _addr(cls, v):
        return _clean(v, 500)

    @field_validator("summary", mode="before")
    @classmethod
    def _sum(cls, v):
        return _clean(v, 3000)

    @field_validator("email", mode="before")
    @classmethod
    def _e(cls, v):
        v = _clean(v, 200).lower()
        if v and not re.match(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", v):
            raise ValueError("Invalid email address")
        return v

    @field_validator("phone", "alternate_phone", mode="before")
    @classmethod
    def _p(cls, v):
        v = _clean(v, 40)
        if v and not re.match(r"^[+()\d][\d\s().-]{5,}$", v):
            raise ValueError("Invalid phone number")
        return v

    @field_validator("skills", "languages_known", mode="before")
    @classmethod
    def _sk(cls, v):
        if isinstance(v, str):
            v = re.split(r"[,;\n]", v)
        return [_clean(x, 60) for x in (v or [])[:150] if _clean(x, 60)]

    @field_validator("achievements", mode="before")
    @classmethod
    def _ach(cls, v):
        if isinstance(v, str):
            v = [x for x in v.splitlines()]
        return [_clean(x, 300) for x in (v or [])[:40] if _clean(x, 300)]

    @field_validator("education", "experience", "projects", "certifications", mode="before")
    @classmethod
    def _lists(cls, v):
        return (v or [])[:40]


class ProfileOut(ProfileData):
    user_id: str
    resume: Optional[dict] = None
    completion: int = 0
    total_experience_years: float = 0
    updated_at: Optional[str] = None
    created_at: Optional[str] = None
    user_edited_fields: List[str] = Field(default_factory=list)
