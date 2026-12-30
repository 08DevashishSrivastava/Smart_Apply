"""Pydantic schemas for Job Description extraction and Form Field Mapping."""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class JobAnalyzeRequest(BaseModel):
    """Payload sent by Chrome extension containing extracted job posting details."""

    url: Optional[str] = Field(default=None, description="URL of the job posting page")
    title: Optional[str] = Field(default=None, description="Job title if extracted")
    company: Optional[str] = Field(default=None, description="Company name if extracted")
    description: str = Field(..., min_length=1, description="Raw or parsed job description text")


class JobRequirements(BaseModel):
    """Structured requirements extracted from job description."""

    required_skills: List[str] = Field(default_factory=list, description="Mandatory skills")
    preferred_skills: List[str] = Field(default_factory=list, description="Optional or bonus skills")
    experience_requirements: List[str] = Field(default_factory=list, description="Extracted experience requirements")
    education_requirements: List[str] = Field(default_factory=list, description="Extracted education requirements")
    responsibilities: List[str] = Field(default_factory=list, description="Core role responsibilities")


class JobSummary(BaseModel):
    """Summary of the persisted job record."""

    id: int = Field(..., description="Unique job ID")
    title: Optional[str] = Field(default=None, description="Job title")
    company: Optional[str] = Field(default=None, description="Company name")
    url: Optional[str] = Field(default=None, description="Job posting URL")
    requirements: Optional[JobRequirements] = Field(default=None, description="Structured requirements if extracted")
    created_at: datetime = Field(..., description="Timestamp when job was analyzed")

    model_config = ConfigDict(from_attributes=True)


class JobAnalyzeResponse(BaseModel):
    """Response returned upon successful job analysis and persistence."""

    job: JobSummary = Field(..., description="Persisted job details")
    description: str = Field(..., description="Cleaned job description text")
    requirements: Optional[JobRequirements] = Field(default=None, description="Structured extracted job profile")
    status: str = Field(default="analyzed", description="Status of job analysis")


class FieldMetadata(BaseModel):
    """DOM metadata for an interactive form field on an application page."""

    field_id: str = Field(..., description="DOM-unique identifier or selector for this field")
    tag: str = Field(..., description="HTML tag: input, textarea, or select")
    type: Optional[str] = Field(default=None, description="Input type e.g. text, email, tel")
    name: Optional[str] = Field(default=None, description="HTML name attribute")
    id: Optional[str] = Field(default=None, description="HTML id attribute")
    placeholder: Optional[str] = Field(default=None, description="Placeholder text")
    label: Optional[str] = Field(default=None, description="Associated human-readable label text")
    label_source: Optional[str] = Field(default=None, description="Source of the label: label_for, aria_label, placeholder, name_attr, etc.")
    aria_label: Optional[str] = Field(default=None, description="aria-label attribute")
    autocomplete: Optional[str] = Field(default=None, description="HTML autocomplete attribute")
    required: bool = Field(default=False, description="Whether the field is required")
    is_required: bool = Field(default=False, description="Alias for required — explicit field for UI")
    options: Optional[List[str]] = Field(default=None, description="Available options for select tags")
    nearby_heading: Optional[str] = Field(default=None, description="Nearest section heading above the field")
    input_type: Optional[str] = Field(default=None, description="Logical input type e.g. text, paragraph, dropdown, checkbox, radio")


class FormRelevantDataRequest(BaseModel):
    """Request containing all detected form fields on the current page."""

    fields: List[FieldMetadata] = Field(..., description="List of detected form fields")


class MappedField(BaseModel):
    """Standardized mapped field with resolved candidate value and confidence."""

    field_id: str = Field(..., description="Matching DOM-unique identifier")
    element_id: Optional[str] = Field(default=None, description="Alias for field_id / elementId")
    field_type: str = Field(..., description="Standardized taxonomy type e.g. email, first_name")
    canonical_key: Optional[str] = Field(default=None, description="Canonical field key matching taxonomy")
    value: Optional[str] = Field(default=None, description="Resolved candidate profile value")
    proposed_value: Optional[str] = Field(default=None, description="Alias for value / proposedValue")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Mapping confidence score (0.0 to 1.0)")
    fillable: bool = Field(..., description="Whether this field meets confidence and data availability thresholds to fill")
    reason: Optional[str] = Field(default=None, description="Machine-readable reason code")
    status: str = Field(
        default="manual_required",
        description="Categorisation: safe_autofill | manual_required | ambiguous",
    )
    display_label: Optional[str] = Field(
        default=None,
        description="Human-readable display label for the field in UI",
    )
    manual_reason: Optional[str] = Field(
        default=None,
        description="User-facing explanation when manual input is required",
    )
    source: Optional[str] = Field(
        default=None,
        description="Source of candidate value (e.g. Resume: Contact, Resume: Education)",
    )
    input_type: Optional[str] = Field(
        default=None,
        description="Logical input type e.g. text, paragraph, dropdown, checkbox, radio",
    )



class FormRelevantDataResponse(BaseModel):
    """Response containing mapped and resolved form field values."""

    fields: List[MappedField] = Field(..., description="List of mapped fields ready for auto-fill preview")
