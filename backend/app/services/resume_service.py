"""Resume processing orchestrator — ties together extraction, cleaning, detection, and DB persistence."""
from __future__ import annotations

import os
from typing import Tuple

from sqlalchemy.orm import Session

from app.core.exceptions import InvalidFileTypeError, FileSizeExceededError, ResumeProcessingError
from app.core.config import settings
from app.core.logging import get_logger
from app.db.models.user import User
from app.db.models.resume import Resume
from app.db.models.skill import Skill
from app.db.models.project import Project
from app.db.models.experience import Experience
from app.db.models.education import Education
from app.db.models.certification import Certification
from app.db.models.link import Link
from app.schemas.profile import CandidateProfile
from app.services.extractors.pdf_extractor import extract_text_from_pdf
from app.services.extractors.docx_extractor import extract_text_from_docx
from app.services.text_cleaner import clean_text
from app.services.section_detector import detect_sections
from app.services.profile_extractor import extract_profile

logger = get_logger(__name__)


# ---------------------------------------------------------------------------
# File validation
# ---------------------------------------------------------------------------


def validate_upload(file_name: str, content_type: str, file_size: int) -> None:
    """
    Validate that the uploaded file is an acceptable PDF or DOCX within size limits.

    Raises:
        InvalidFileTypeError: when the file extension or MIME type is not allowed.
        FileSizeExceededError: when the file exceeds the configured size limit.
    """
    ext = os.path.splitext(file_name)[-1].lower()
    if ext not in settings.ALLOWED_EXTENSIONS:
        raise InvalidFileTypeError(
            f"File extension '{ext}' is not supported. "
            f"Accepted formats: {', '.join(settings.ALLOWED_EXTENSIONS)}"
        )

    # Accept octet-stream as a fallback because browsers sometimes report that
    normalised_mime = content_type.split(";")[0].strip().lower()
    if normalised_mime not in settings.ALLOWED_MIME_TYPES:
        logger.warning("Unexpected MIME type '%s' for file '%s'", content_type, file_name)
        # We still allow if extension is OK — MIME can be spoofed / mis-reported
        if ext not in (".pdf", ".docx"):
            raise InvalidFileTypeError(
                f"MIME type '{content_type}' is not supported."
            )

    if file_size > settings.max_file_size_bytes:
        raise FileSizeExceededError(max_size_mb=settings.MAX_FILE_SIZE_MB)


# ---------------------------------------------------------------------------
# Text extraction dispatcher
# ---------------------------------------------------------------------------


def extract_text(file_bytes: bytes, file_name: str, content_type: str) -> str:
    """
    Dispatch to the appropriate extractor based on file extension.

    Raises:
        ResumeProcessingError: when extraction fails for any reason.
    """
    ext = os.path.splitext(file_name)[-1].lower()
    try:
        if ext == ".pdf":
            return extract_text_from_pdf(file_bytes, file_name)
        elif ext == ".docx":
            return extract_text_from_docx(file_bytes, file_name)
        else:
            raise ResumeProcessingError(
                message=f"Unsupported file type: {ext}",
                error_code="UNSUPPORTED_FILE_TYPE",
            )
    except ResumeProcessingError:
        raise
    except ValueError as exc:
        raise ResumeProcessingError(message=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected extraction error for file '%s'", file_name)
        raise ResumeProcessingError(
            message="An unexpected error occurred while processing the resume."
        ) from exc


# ---------------------------------------------------------------------------
# Default user helper (Phase 1 — no auth)
# ---------------------------------------------------------------------------


def get_or_create_default_user(db: Session) -> User:
    """
    Return the single default user for Phase 1/MVP candidate profile.

    Always retrieves the first user if one exists, ensuring stable identity
    even when the user's email is updated to match the extracted resume.
    """
    user = db.query(User).order_by(User.id.asc()).first()
    if not user:
        user = User(
            name="Default User",
            email="default@smartapply.local",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        logger.info("Created default development user (id=%d)", user.id)
    return user


# ---------------------------------------------------------------------------
# Database persistence helpers
# ---------------------------------------------------------------------------


def _clear_user_profile_data(db: Session, user_id: int) -> None:
    """Remove existing profile entries for the user before inserting new ones (part of transaction)."""
    db.query(Skill).filter(Skill.user_id == user_id).delete()
    db.query(Project).filter(Project.user_id == user_id).delete()
    db.query(Experience).filter(Experience.user_id == user_id).delete()
    db.query(Education).filter(Education.user_id == user_id).delete()
    db.query(Certification).filter(Certification.user_id == user_id).delete()
    db.query(Link).filter(Link.user_id == user_id).delete()


def _persist_profile(db: Session, user: User, profile: CandidateProfile) -> None:
    """Persist all extracted profile data to the database within active transaction."""
    user_id = user.id

    # Update personal info on the user record
    if profile.personal_information.name:
        user.name = profile.personal_information.name
    if profile.personal_information.email:
        user.email = profile.personal_information.email
    if profile.personal_information.phone:
        user.phone = profile.personal_information.phone
    if profile.personal_information.location:
        user.location = profile.personal_information.location
    db.add(user)

    # Skills
    for skill in profile.skills:
        db.add(Skill(
            user_id=user_id,
            skill_name=skill.skill_name,
            proficiency=skill.proficiency,
            source=skill.source,
        ))

    # Projects
    for proj in profile.projects:
        db.add(Project(
            user_id=user_id,
            name=proj.name or "Untitled Project",
            description=proj.description,
            technologies=proj.technologies,
        ))

    # Experience
    for exp in profile.experience:
        db.add(Experience(
            user_id=user_id,
            company=exp.company or "Unknown Company",
            role=exp.role or "Unknown Role",
            description=exp.description,
            duration=exp.duration,
        ))

    # Education
    for edu in profile.education:
        db.add(Education(
            user_id=user_id,
            degree=edu.degree,
            institution=edu.institution or "Unknown Institution",
            field=edu.field,
            dates=edu.dates,
        ))

    # Certifications
    for cert in profile.certifications:
        db.add(Certification(
            user_id=user_id,
            name=cert.name or "Unknown Certification",
            issuer=cert.issuer,
            date=cert.date,
        ))

    # Links
    for link in profile.links:
        db.add(Link(
            user_id=user_id,
            url_type=link.url_type,
            url=link.url,
        ))


# ---------------------------------------------------------------------------
# Main orchestration entrypoint
# ---------------------------------------------------------------------------


def process_resume(
    db: Session,
    file_bytes: bytes,
    file_name: str,
    content_type: str,
) -> Tuple[int, int, CandidateProfile]:
    """
    Full resume processing pipeline.

    1. Validate file.
    2. Extract raw text.
    3. Clean and normalise text.
    4. Detect sections.
    5. Extract structured candidate profile.
    6. Persist to database atomically.

    Args:
        db: SQLAlchemy database session.
        file_bytes: Raw file content.
        file_name: Original file name.
        content_type: MIME type reported by the client.

    Returns:
        Tuple of (resume_id, user_id, CandidateProfile).

    Raises:
        InvalidFileTypeError, FileSizeExceededError, ResumeProcessingError.
    """
    file_size = len(file_bytes)

    # Step 1 — Validate
    validate_upload(file_name, content_type, file_size)

    # Step 2 — Extract raw text
    logger.info("Extracting text from '%s' (%d bytes)", file_name, file_size)
    raw_text = extract_text(file_bytes, file_name, content_type)

    # Step 3 — Clean
    cleaned_text = clean_text(raw_text)

    # Step 4 — Section detection
    sections = detect_sections(cleaned_text)
    logger.info("Detected sections: %s", list(sections.keys()))

    # Step 5 — Profile extraction
    profile = extract_profile(sections, cleaned_text)

    # Step 6 — Atomic database persistence
    user = get_or_create_default_user(db)

    try:
        _clear_user_profile_data(db, user.id)

        resume = Resume(
            user_id=user.id,
            file_name=file_name,
            file_type=os.path.splitext(file_name)[-1].lower(),
            file_size_bytes=file_size,
            raw_text=raw_text,
            parsed_text=cleaned_text,
        )
        db.add(resume)
        db.flush()

        _persist_profile(db, user, profile)
        db.commit()
        db.refresh(resume)
        db.refresh(user)
    except Exception as exc:
        db.rollback()
        logger.exception("Failed to persist resume and profile: %s", exc)
        raise ResumeProcessingError(
            message=f"Database error while saving resume profile: {str(exc)}"
        ) from exc

    logger.info(
        "Resume processed: resume_id=%d user_id=%d skills=%d experience=%d",
        resume.id, user.id, len(profile.skills), len(profile.experience),
    )

    return resume.id, user.id, profile
