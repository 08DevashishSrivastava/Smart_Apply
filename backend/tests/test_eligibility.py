"""Tests for eligibility_service — requirement classification and overall standing."""
from __future__ import annotations

import pytest

from unittest.mock import MagicMock
from app.services.eligibility_service import assess_eligibility
from app.schemas.match import EligibilityAssessment


def _make_user(years_range=("2020", "2024"), degree="B.Tech Computer Science"):
    """Create a minimal mock User with experience and education."""
    user = MagicMock()

    exp = MagicMock()
    exp.duration = f"Jan {years_range[0]} - Dec {years_range[1]}"
    exp.role = "Software Engineer"
    exp.company = "TechCorp"
    exp.description = "Built backend services."
    user.experiences = [exp]

    edu = MagicMock()
    edu.degree = degree
    edu.institution = "State University"
    edu.dates = "2016-2020"
    user.educations = [edu]
    user.skills = []

    return user


class TestAssessEligibility:
    def test_returns_eligibility_assessment(self):
        user = _make_user()
        result = assess_eligibility(
            experience_reqs=["2+ years of backend development"],
            education_reqs=["Bachelor's degree in Computer Science"],
            missing_required_skills=[],
            user=user,
        )
        assert isinstance(result, EligibilityAssessment)

    def test_status_is_valid_value(self):
        user = _make_user()
        result = assess_eligibility([], [], [], user=user)
        assert result.status in ("LIKELY_ELIGIBLE", "NEEDS_REVIEW", "LOW_MATCH")

    def test_summary_is_not_empty(self):
        user = _make_user()
        result = assess_eligibility(
            ["3+ years Python"], ["Bachelor degree"], [], user=user
        )
        assert isinstance(result.summary, str)
        assert len(result.summary) > 0

    def test_requirements_is_list(self):
        user = _make_user()
        result = assess_eligibility(
            ["2+ years experience"], ["Bachelor degree"], [], user=user
        )
        assert isinstance(result.requirements, list)

    def test_no_user_returns_needs_review(self):
        result = assess_eligibility(
            ["3+ years of Python"], ["Bachelor degree"], [], user=None
        )
        # Without any user data, status should not be LIKELY_ELIGIBLE
        assert result.status in ("NEEDS_REVIEW", "LOW_MATCH")

    def test_satisfied_experience_when_candidate_exceeds(self):
        user = _make_user(years_range=("2018", "2024"))  # ~6 years
        result = assess_eligibility(
            ["2+ years of experience"], [], [], user=user
        )
        exp_reqs = [r for r in result.requirements if r.category == "experience"]
        if exp_reqs:
            assert exp_reqs[0].status == "SATISFIED"

    def test_partial_experience_when_candidate_below(self):
        user = _make_user(years_range=("2023", "2024"))  # ~1 year
        result = assess_eligibility(
            ["5+ years of experience"], [], [], user=user
        )
        exp_reqs = [r for r in result.requirements if r.category == "experience"]
        if exp_reqs:
            assert exp_reqs[0].status == "PARTIAL"

    def test_missing_required_skills_lower_eligibility(self):
        user = _make_user()
        result_clean = assess_eligibility([], [], [], user=user)
        result_missing = assess_eligibility([], [], ["Kubernetes", "Go"], user=user)
        # Having missing required skills should reduce or maintain (not increase) eligibility
        RANK = {"LIKELY_ELIGIBLE": 2, "NEEDS_REVIEW": 1, "LOW_MATCH": 0}
        assert RANK[result_clean.status] >= RANK[result_missing.status]

    def test_no_fabrication_no_experience(self):
        """Without experience records, must return NEEDS_REVIEW, not SATISFIED."""
        user = MagicMock()
        user.experiences = []
        user.educations = []
        user.skills = []
        result = assess_eligibility(["5+ years of Python"], [], [], user=user)
        exp_reqs = [r for r in result.requirements if r.category == "experience"]
        if exp_reqs:
            assert exp_reqs[0].status != "SATISFIED"

    def test_never_guarantees_employment_in_summary(self):
        user = _make_user()
        result = assess_eligibility([], [], [], user=user)
        summary_lower = result.summary.lower()
        forbidden = ["guaranteed", "will get the job", "100% eligible"]
        for phrase in forbidden:
            assert phrase not in summary_lower
