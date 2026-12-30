"""Tests for score_service — category scoring and weighted overall score computation."""
from __future__ import annotations

import pytest
from unittest.mock import MagicMock

from app.services.score_service import compute_all_scores
from app.schemas.match import CategoryScores, RelevantProjectItem, MissingSkillItem


def _make_user_with_exp_edu(n_exp=1, n_edu=1):
    user = MagicMock()
    exps = []
    for i in range(n_exp):
        exp = MagicMock()
        exp.role = "Software Engineer"
        exp.company = f"Company{i}"
        exp.description = "Built backend services with Python."
        exp.duration = "2020 - 2024"
        exps.append(exp)
    user.experiences = exps

    edus = []
    for i in range(n_edu):
        edu = MagicMock()
        edu.degree = "B.Tech Computer Science"
        edu.institution = "State University"
        edu.dates = "2016-2020"
        edus.append(edu)
    user.educations = edus

    skill1 = MagicMock()
    skill1.skill_name = "Python"
    skill2 = MagicMock()
    skill2.skill_name = "FastAPI"
    user.skills = [skill1, skill2]

    proj = MagicMock()
    proj.name = "API Service"
    proj.technologies = "Python, FastAPI"
    user.projects = [proj]

    return user


def _make_project_item(relevance: float = 0.85) -> RelevantProjectItem:
    return RelevantProjectItem(
        name="Test Project",
        relevance_score=relevance,
        matching_technologies=["Python"],
        description="A test project.",
    )


class TestComputeAllScores:
    def test_returns_three_tuple(self):
        user = _make_user_with_exp_edu()
        result = compute_all_scores(
            skill_score=80.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[_make_project_item()],
            missing_skills=[],
            user=user,
            job_description="Python backend development",
        )
        assert len(result) == 3

    def test_overall_score_within_range(self):
        user = _make_user_with_exp_edu()
        overall, _, _ = compute_all_scores(
            skill_score=80.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[_make_project_item()],
            missing_skills=[],
            user=user,
            job_description="Python development",
        )
        assert 0.0 <= overall <= 100.0

    def test_category_scores_is_CategoryScores_instance(self):
        user = _make_user_with_exp_edu()
        _, cats, _ = compute_all_scores(
            skill_score=70.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[_make_project_item()],
            missing_skills=[],
            user=user,
            job_description="Backend dev",
        )
        assert isinstance(cats, CategoryScores)

    def test_explanations_is_list(self):
        user = _make_user_with_exp_edu()
        _, _, explanations = compute_all_scores(
            skill_score=50.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[],
            missing_skills=[MissingSkillItem(skill="Go", type="required", status="missing", message="Not found")],
            user=user,
            job_description="Go development",
        )
        assert isinstance(explanations, list)

    def test_no_experience_lowers_exp_score(self):
        user = _make_user_with_exp_edu(n_exp=0, n_edu=1)
        _, cats, explanations = compute_all_scores(
            skill_score=90.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[_make_project_item()],
            missing_skills=[],
            user=user,
            job_description="Python dev",
        )
        assert cats.experience < 85.0

    def test_no_projects_lowers_project_score(self):
        user = _make_user_with_exp_edu()
        _, cats, _ = compute_all_scores(
            skill_score=90.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[],
            missing_skills=[],
            user=user,
            job_description="Python dev",
        )
        assert cats.projects < 50.0

    def test_high_skill_score_reflected_in_overall(self):
        user = _make_user_with_exp_edu()
        overall_high, _, _ = compute_all_scores(
            skill_score=100.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[_make_project_item(0.9)],
            missing_skills=[],
            user=user,
            job_description="Python backend",
        )
        overall_low, _, _ = compute_all_scores(
            skill_score=10.0,
            experience_reqs=[],
            education_reqs=[],
            relevant_projects=[_make_project_item(0.9)],
            missing_skills=[],
            user=user,
            job_description="Python backend",
        )
        assert overall_high > overall_low

    def test_weights_sum_effect_correct(self):
        """Skill weight is 40%, so changing skill_score by 50 should shift overall by ~20."""
        user = _make_user_with_exp_edu()
        jd = "Python backend"
        o1, _, _ = compute_all_scores(100.0, [], [], [_make_project_item()], [], user, jd)
        o2, _, _ = compute_all_scores(50.0, [], [], [_make_project_item()], [], user, jd)
        delta = o1 - o2
        # 50 * 0.40 = 20, allow tolerance
        assert 15.0 <= delta <= 25.0
