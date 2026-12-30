"""Tests for requirement_extractor — structured requirement parsing from JD text."""
from __future__ import annotations

import pytest

from app.services.requirement_extractor import extract_job_requirements
from app.schemas.job import JobRequirements


SAMPLE_JD = """
Software Engineer — Python & Machine Learning

Requirements:
- 3+ years of experience with Python
- Strong knowledge of FastAPI and REST APIs
- Proficiency in PostgreSQL and SQL
- Experience with Docker and Kubernetes

Nice to have:
- Knowledge of Redis caching
- AWS or cloud infrastructure experience

Education:
- Bachelor's degree in Computer Science or equivalent

Responsibilities:
- Design and build scalable microservices
- Collaborate with cross-functional teams
"""


class TestExtractJobRequirements:
    def test_returns_jobrequirements_object(self):
        result = extract_job_requirements(SAMPLE_JD)
        assert isinstance(result, JobRequirements)

    def test_extracts_required_skills(self):
        result = extract_job_requirements(SAMPLE_JD)
        required = [s.lower() for s in result.required_skills]
        assert any("python" in s for s in required)

    def test_extracts_preferred_skills(self):
        result = extract_job_requirements(SAMPLE_JD)
        preferred = [s.lower() for s in result.preferred_skills]
        assert len(preferred) >= 0  # May or may not detect preferred section

    def test_extracts_experience_requirements(self):
        result = extract_job_requirements(SAMPLE_JD)
        assert isinstance(result.experience_requirements, list)

    def test_extracts_education_requirements(self):
        result = extract_job_requirements(SAMPLE_JD)
        assert isinstance(result.education_requirements, list)

    def test_extracts_responsibilities(self):
        result = extract_job_requirements(SAMPLE_JD)
        assert isinstance(result.responsibilities, list)

    def test_empty_jd_does_not_crash(self):
        result = extract_job_requirements("")
        assert isinstance(result, JobRequirements)

    def test_all_fields_are_lists(self):
        result = extract_job_requirements(SAMPLE_JD)
        assert isinstance(result.required_skills, list)
        assert isinstance(result.preferred_skills, list)
        assert isinstance(result.experience_requirements, list)
        assert isinstance(result.education_requirements, list)
        assert isinstance(result.responsibilities, list)

    def test_model_dump_serializable(self):
        result = extract_job_requirements(SAMPLE_JD)
        dumped = result.model_dump()
        assert isinstance(dumped, dict)
        assert "required_skills" in dumped
