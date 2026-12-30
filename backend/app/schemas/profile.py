from typing import List, Optional
from pydantic import BaseModel


class PersonalInformation(BaseModel):
    """Extracted personal contact information."""

    name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None


class EducationItem(BaseModel):
    """A single education entry."""

    degree: Optional[str] = None
    institution: Optional[str] = None
    field: Optional[str] = None
    dates: Optional[str] = None


class SkillItem(BaseModel):
    """A single extracted skill."""

    skill_name: str
    proficiency: Optional[str] = None
    source: Optional[str] = "resume_parser"


class ExperienceItem(BaseModel):
    """A single work experience entry."""

    company: Optional[str] = None
    role: Optional[str] = None
    description: Optional[str] = None
    duration: Optional[str] = None


class ProjectItem(BaseModel):
    """A single project entry."""

    name: Optional[str] = None
    description: Optional[str] = None
    technologies: Optional[str] = None


class CertificationItem(BaseModel):
    """A single certification or credential."""

    name: Optional[str] = None
    issuer: Optional[str] = None
    date: Optional[str] = None


class LinkItem(BaseModel):
    """An external URL associated with the candidate."""

    url_type: Optional[str] = None  # github, linkedin, portfolio, other
    url: str


class CandidateProfile(BaseModel):
    """Structured candidate profile extracted from a resume."""

    personal_information: PersonalInformation = PersonalInformation()
    education: List[EducationItem] = []
    skills: List[SkillItem] = []
    experience: List[ExperienceItem] = []
    projects: List[ProjectItem] = []
    certifications: List[CertificationItem] = []
    links: List[LinkItem] = []
