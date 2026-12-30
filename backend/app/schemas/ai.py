"""Pydantic schemas for Phase 4 — Generative AI application answer."""
from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, Field


class ApplicationAnswerRequest(BaseModel):
    """Request payload for generating an evidence-grounded application answer.

    The candidate profile is loaded from the database server-side — callers
    do not need to re-send the resume.
    """

    job_description: str = Field(
        ...,
        min_length=10,
        max_length=20_000,
        description="Full text of the job description",
    )
    question: str = Field(
        ...,
        min_length=3,
        max_length=2_000,
        description="The application question to answer",
    )
    tone: str = Field(
        default="professional",
        description="Desired tone: professional | casual | enthusiastic",
    )
    max_words: int = Field(
        default=120,
        ge=20,
        le=500,
        description="Approximate maximum word count for the generated answer",
    )

    # Optional context enrichment fields
    company_name: Optional[str] = Field(
        default=None,
        max_length=200,
        description="Company name for personalisation (optional)",
    )
    job_title: Optional[str] = Field(
        default=None,
        max_length=200,
        description="Job title for personalisation (optional)",
    )
    language: Optional[str] = Field(
        default=None,
        max_length=50,
        description="Response language if not English (optional)",
    )


class ApplicationAnswerResponse(BaseModel):
    """Structured response containing the generated answer and grounding metadata.

    ``confidence`` is an internal heuristic based on evidence coverage:
      - 0.90+ : strong evidence — most claims are directly supported
      - 0.70  : moderate evidence — some gaps filled with honest bridging
      - 0.50  : limited evidence — honest acknowledgement of gaps required
    It is NOT a statistically measured probability.
    """

    answer: str = Field(..., description="The generated application answer")
    question_type: str = Field(
        ...,
        description=(
            "Detected question category: motivation | experience | project | "
            "behavioral | technical | general"
        ),
    )
    grounded: bool = Field(
        ...,
        description=(
            "True when the answer uses only information present in the candidate profile. "
            "False when unsupported claims were detected."
        ),
    )
    confidence: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Internal evidence-coverage heuristic (not a statistical probability).",
    )
    evidence_used: List[str] = Field(
        default_factory=list,
        description="Profile elements referenced in the answer (skills, projects, companies, etc.)",
    )
    warnings: List[str] = Field(
        default_factory=list,
        description="Grounding warnings — present when answer may contain unsupported claims",
    )
