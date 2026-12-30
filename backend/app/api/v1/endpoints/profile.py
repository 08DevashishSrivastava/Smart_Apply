"""Candidate profile retrieval endpoint."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.exceptions import ResourceNotFoundError
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.models.user import User
from app.db.models.resume import Resume
from app.db.models.skill import Skill
from app.db.models.project import Project
from app.db.models.experience import Experience
from app.db.models.education import Education
from app.db.models.certification import Certification
from app.db.models.link import Link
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

router = APIRouter()


@router.get(
    "/profile",
    response_model=CandidateProfile,
    summary="Get Candidate Profile",
    description=(
        "Returns the structured candidate profile extracted from the most recently "
        "processed resume.\n\n"
        "**Phase 1 Limitation**: A single default development user is used. "
        "Multi-user authentication and per-user profile isolation will be implemented in Phase 2."
    ),
    tags=["Profile"],
)
def get_profile(db: Session = Depends(get_db)) -> CandidateProfile:
    """
    Retrieve the structured candidate profile for the default Phase 1 user.

    In Phase 2 this will accept a JWT / session token and return the
    authenticated user's profile.
    """
    # Phase 1: look up the single default user.
    # We use id=1 because get_or_create_default_user always creates the first user
    # and _persist_profile may overwrite user.email with the extracted resume email.
    user = db.query(User).order_by(User.id).first()
    has_resume = db.query(Resume).filter(Resume.user_id == user.id).first() if user else None
    has_skills = db.query(Skill).filter(Skill.user_id == user.id).first() if user else None

    if not user or (not has_resume and not has_skills):
        raise ResourceNotFoundError(
            message=(
                "No candidate profile found. "
                "Please upload a resume first via POST /resume/upload."
            )
        )

    skills = db.query(Skill).filter(Skill.user_id == user.id).all()
    projects = db.query(Project).filter(Project.user_id == user.id).all()
    experiences = db.query(Experience).filter(Experience.user_id == user.id).all()
    educations = db.query(Education).filter(Education.user_id == user.id).all()
    certifications = db.query(Certification).filter(Certification.user_id == user.id).all()
    links = db.query(Link).filter(Link.user_id == user.id).all()

    return CandidateProfile(
        personal_information=PersonalInformation(
            name=user.name,
            email=user.email if user.email != "default@smartapply.local" else None,
            phone=user.phone,
            location=user.location,
        ),
        skills=[
            SkillItem(
                skill_name=s.skill_name,
                proficiency=s.proficiency,
                source=s.source,
            )
            for s in skills
        ],
        projects=[
            ProjectItem(
                name=p.name,
                description=p.description,
                technologies=p.technologies,
            )
            for p in projects
        ],
        experience=[
            ExperienceItem(
                company=e.company,
                role=e.role,
                description=e.description,
                duration=e.duration,
            )
            for e in experiences
        ],
        education=[
            EducationItem(
                degree=e.degree,
                institution=e.institution,
                field=e.field,
                dates=e.dates,
            )
            for e in educations
        ],
        certifications=[
            CertificationItem(
                name=c.name,
                issuer=c.issuer,
                date=c.date,
            )
            for c in certifications
        ],
        links=[
            LinkItem(url_type=lk.url_type, url=lk.url)
            for lk in links
        ],
    )
