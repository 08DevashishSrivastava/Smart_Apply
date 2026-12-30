"""Pydantic schemas for Phase 3 Job Matching, Eligibility, and Scoring."""
from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class SkillMatchItem(BaseModel):
    """Details of a candidate match for a specific job skill."""

    job_skill: str = Field(..., description="Skill name from job description")
    candidate_skill: Optional[str] = Field(default=None, description="Matched skill name from candidate profile")
    match_type: str = Field(..., description="Type of match: exact or semantic")
    similarity: float = Field(..., ge=0.0, le=1.0, description="Similarity score (0.0 to 1.0)")
    matched: bool = Field(..., description="Whether this skill is considered matched")


class MissingSkillItem(BaseModel):
    """Details of an unfulfilled job skill requirement."""

    skill: str = Field(..., description="Missing skill name")
    type: str = Field(..., description="Requirement type: required or preferred")
    status: str = Field(default="missing", description="Status: missing or partial")
    message: str = Field(..., description="Human-readable explanation of why skill is missing")


class RelevantProjectItem(BaseModel):
    """Candidate project ranked by semantic and technical relevance to the job."""

    name: str = Field(..., description="Project title")
    relevance_score: float = Field(..., ge=0.0, le=1.0, description="Relevance score (0.0 to 1.0)")
    matching_technologies: List[str] = Field(default_factory=list, description="Overlapping technologies")
    description: Optional[str] = Field(default=None, description="Project summary description")


class RequirementAssessment(BaseModel):
    """Evaluation of an individual job requirement."""

    requirement: str = Field(..., description="Requirement text from job posting")
    category: str = Field(..., description="Category: experience, education, skill, or general")
    status: str = Field(..., description="Status: SATISFIED, PARTIAL, MISSING, or NEEDS_REVIEW")
    evidence: Optional[str] = Field(default=None, description="Evidence found in candidate profile")
    explanation: str = Field(..., description="Reasoning behind this status")


class EligibilityAssessment(BaseModel):
    """Overall candidate eligibility assessment."""

    status: str = Field(..., description="Overall status: LIKELY_ELIGIBLE, NEEDS_REVIEW, or LOW_MATCH")
    summary: str = Field(..., description="Executive summary of candidate qualification standing")
    requirements: List[RequirementAssessment] = Field(default_factory=list, description="Requirement-by-requirement evaluation")


class CategoryScores(BaseModel):
    """Scores normalized to 0-100 across the 5 evaluation categories."""

    skills: float = Field(..., ge=0.0, le=100.0, description="Skills score (40% weight)")
    experience: float = Field(..., ge=0.0, le=100.0, description="Experience score (20% weight)")
    education: float = Field(..., ge=0.0, le=100.0, description="Education score (15% weight)")
    projects: float = Field(..., ge=0.0, le=100.0, description="Projects score (15% weight)")
    keywords: float = Field(..., ge=0.0, le=100.0, description="Keywords score (10% weight)")


class JobMatchRequest(BaseModel):
    """Request payload to initiate matching analysis."""

    job_id: int = Field(..., description="Database ID of the job posting")
    user_id: Optional[int] = Field(default=None, description="Candidate user ID (defaults to active candidate)")


class JobMatchResponse(BaseModel):
    """Full explainable match intelligence response."""

    job_id: int = Field(..., description="Job posting ID")
    overall_score: float = Field(..., ge=0.0, le=100.0, description="Overall weighted match score (0-100)")
    category_scores: CategoryScores = Field(..., description="Breakdown across all 5 evaluation categories")
    matched_skills: List[SkillMatchItem] = Field(default_factory=list, description="Skills matched via exact or semantic search")
    missing_skills: List[MissingSkillItem] = Field(default_factory=list, description="Skills not found in candidate profile")
    relevant_projects: List[RelevantProjectItem] = Field(default_factory=list, description="Candidate projects ranked by relevance")
    eligibility: EligibilityAssessment = Field(..., description="Structured qualification and eligibility assessment")
    explanations: List[str] = Field(default_factory=list, description="Explanations for score deductions or gaps")

    model_config = ConfigDict(from_attributes=True)
