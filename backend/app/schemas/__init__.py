"""Pydantic schemas for API contracts."""
from app.schemas.profile import (
    PersonalInformation,
    EducationItem,
    SkillItem,
    ExperienceItem,
    ProjectItem,
    CertificationItem,
    LinkItem,
    CandidateProfile,
)
from app.schemas.resume import ResumeUploadResponse
from app.schemas.common import HealthResponse, ErrorResponse
from app.schemas.job import (
    JobAnalyzeRequest,
    JobSummary,
    JobRequirements,
    JobAnalyzeResponse,
    FieldMetadata,
    FormRelevantDataRequest,
    MappedField,
    FormRelevantDataResponse,
)
from app.schemas.match import (
    SkillMatchItem,
    MissingSkillItem,
    RelevantProjectItem,
    RequirementAssessment,
    EligibilityAssessment,
    CategoryScores,
    JobMatchRequest,
    JobMatchResponse,
)
from app.schemas.ai import (
    ApplicationAnswerRequest,
    ApplicationAnswerResponse,
)

__all__ = [
    "PersonalInformation",
    "EducationItem",
    "SkillItem",
    "ExperienceItem",
    "ProjectItem",
    "CertificationItem",
    "LinkItem",
    "CandidateProfile",
    "ResumeUploadResponse",
    "HealthResponse",
    "ErrorResponse",
    "JobAnalyzeRequest",
    "JobSummary",
    "JobRequirements",
    "JobAnalyzeResponse",
    "FieldMetadata",
    "FormRelevantDataRequest",
    "MappedField",
    "FormRelevantDataResponse",
    "SkillMatchItem",
    "MissingSkillItem",
    "RelevantProjectItem",
    "RequirementAssessment",
    "EligibilityAssessment",
    "CategoryScores",
    "JobMatchRequest",
    "JobMatchResponse",
    "ApplicationAnswerRequest",
    "ApplicationAnswerResponse",
]
