"""Phase 4 — Generative AI endpoint.

POST /ai/application-answer

Loads the candidate profile from the database, builds evidence-grounded
context, calls the configured LLM provider, validates the response, and
returns a structured ApplicationAnswerResponse.

No authentication in Phase 4 — uses the same default-user pattern as
Phase 1/2/3.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.exceptions import ResourceNotFoundError
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.models.certification import Certification
from app.db.models.education import Education
from app.db.models.experience import Experience
from app.db.models.link import Link
from app.db.models.project import Project
from app.db.models.skill import Skill
from app.db.models.user import User
from app.schemas.ai import ApplicationAnswerRequest, ApplicationAnswerResponse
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
from app.ai.answer_generator import AnswerGenerator, get_answer_generator

logger = get_logger(__name__)

router = APIRouter(prefix="/ai", tags=["Generative AI"])


# ---------------------------------------------------------------------------
# Dependency: injectable AnswerGenerator (overridable in tests)
# ---------------------------------------------------------------------------


def get_generator() -> AnswerGenerator:
    """Provide the production AnswerGenerator with default LLM provider.

    Override this dependency in tests to inject a MockLLMProvider:

        app.dependency_overrides[get_generator] = lambda: AnswerGenerator(MockLLMProvider())
    """
    return get_answer_generator()


# ---------------------------------------------------------------------------
# Profile loader helper (reuses same DB query pattern as profile.py endpoint)
# ---------------------------------------------------------------------------


def _load_candidate_profile(db: Session) -> CandidateProfile:
    """Load the default user's candidate profile from the database.

    Raises:
        ResourceNotFoundError: if no user / profile exists yet.
    """
    user: User | None = db.query(User).order_by(User.id).first()
    if not user:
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
            SkillItem(skill_name=s.skill_name, proficiency=s.proficiency, source=s.source)
            for s in skills
        ],
        projects=[
            ProjectItem(name=p.name, description=p.description, technologies=p.technologies)
            for p in projects
        ],
        experience=[
            ExperienceItem(
                company=e.company, role=e.role, description=e.description, duration=e.duration
            )
            for e in experiences
        ],
        education=[
            EducationItem(
                degree=e.degree, institution=e.institution, field=e.field, dates=e.dates
            )
            for e in educations
        ],
        certifications=[
            CertificationItem(name=c.name, issuer=c.issuer, date=c.date)
            for c in certifications
        ],
        links=[LinkItem(url_type=lk.url_type, url=lk.url) for lk in links],
    )


# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------


@router.post(
    "/application-answer",
    response_model=ApplicationAnswerResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate Evidence-Grounded Application Answer",
    description=(
        "Generates a personalised, evidence-grounded answer to a job application question "
        "using only information present in the candidate's uploaded resume/profile.\n\n"
        "**Grounding guarantee**: The system will never invent employment history, technologies, "
        "projects, certifications, or achievements not present in the profile.\n\n"
        "> **Disclaimer**: Generated answers are suggestions based on available candidate evidence. "
        "Users are responsible for reviewing answers before submitting job applications."
    ),
)
async def generate_application_answer(
    payload: ApplicationAnswerRequest,
    db: Session = Depends(get_db),
    generator: AnswerGenerator = Depends(get_generator),
) -> ApplicationAnswerResponse:
    """Generate a grounded application answer for the default user's profile.

    Returns a structured response including the answer text, question type,
    grounding status, heuristic confidence, evidence used, and any warnings.
    """
    logger.info(
        "AI answer request: question_type=auto, tone=%r, max_words=%d",
        payload.tone,
        payload.max_words,
    )

    # Load profile from DB (raises 404 if not found)
    profile = _load_candidate_profile(db)

    # Generate the answer
    response = await generator.generate(
        profile=profile,
        job_description=payload.job_description,
        question=payload.question,
        tone=payload.tone,
        max_words=payload.max_words,
        company_name=payload.company_name or "",
        job_title=payload.job_title or "",
        language=payload.language or "",
    )

    logger.info(
        "AI answer generated: question_type=%s, grounded=%s, confidence=%.2f, evidence_count=%d",
        response.question_type,
        response.grounded,
        response.confidence,
        len(response.evidence_used),
    )

    return response
