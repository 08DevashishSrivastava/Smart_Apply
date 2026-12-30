from pydantic import BaseModel
from app.schemas.profile import CandidateProfile


class ResumeUploadResponse(BaseModel):
    """Response schema for a successful resume upload and processing."""

    message: str
    resume_id: int
    user_id: int
    profile: CandidateProfile
