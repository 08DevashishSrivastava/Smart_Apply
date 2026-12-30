"""Resume upload endpoint."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.db.database import get_db
from app.schemas.resume import ResumeUploadResponse
from app.services.resume_service import process_resume

logger = get_logger(__name__)

router = APIRouter()


@router.post(
    "/resume/upload",
    response_model=ResumeUploadResponse,
    summary="Upload and Process Resume",
    description=(
        "Upload a PDF or DOCX resume. The backend will extract text, detect sections, "
        "build a structured candidate profile, persist everything to the database, "
        "and return the profile in the response."
    ),
    tags=["Resume"],
    status_code=200,
)
def upload_resume(
    file: UploadFile = File(..., description="PDF or DOCX resume file (max 10 MB)"),
    db: Session = Depends(get_db),
) -> ResumeUploadResponse:
    """
    Resume upload and processing pipeline entrypoint.

    - Validates file type and size.
    - Extracts and cleans text.
    - Detects resume sections.
    - Extracts structured candidate profile.
    - Persists to database in a thread worker.
    """
    logger.info("Resume upload received: filename='%s' content_type='%s'",
                file.filename, file.content_type)

    file_bytes = file.file.read()

    resume_id, user_id, profile = process_resume(
        db=db,
        file_bytes=file_bytes,
        file_name=file.filename or "upload",
        content_type=file.content_type or "application/octet-stream",
    )

    return ResumeUploadResponse(
        message="Resume processed successfully",
        resume_id=resume_id,
        user_id=user_id,
        profile=profile,
    )
