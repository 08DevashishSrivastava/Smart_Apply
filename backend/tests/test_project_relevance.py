"""Tests for project_relevance_service — semantic project ranking."""
from __future__ import annotations

import pytest
from unittest.mock import MagicMock

from app.services.project_relevance_service import rank_relevant_projects
from app.schemas.match import RelevantProjectItem


def _make_project(name: str, description: str, technologies: str):
    proj = MagicMock()
    proj.name = name
    proj.description = description
    proj.technologies = technologies
    return proj


class TestRankRelevantProjects:
    def test_empty_projects_returns_empty_list(self):
        result = rank_relevant_projects(
            projects=[],
            job_title="Software Engineer",
            job_description="Python backend development",
            job_skills=["Python", "FastAPI"],
        )
        assert result == []

    def test_returns_list_of_relevant_project_items(self):
        projects = [
            _make_project("SmartAPI", "Backend service with Python", "Python, FastAPI"),
            _make_project("UIKit", "React frontend", "JavaScript, React"),
        ]
        result = rank_relevant_projects(
            projects=projects,
            job_title="Backend Engineer",
            job_description="Build scalable Python microservices",
            job_skills=["Python", "FastAPI", "PostgreSQL"],
        )
        assert isinstance(result, list)
        for item in result:
            assert isinstance(item, RelevantProjectItem)

    def test_sorted_descending_by_relevance(self):
        projects = [
            _make_project("Python API", "FastAPI service", "Python, FastAPI, PostgreSQL"),
            _make_project("Mobile App", "Flutter app", "Flutter, Dart"),
        ]
        result = rank_relevant_projects(
            projects=projects,
            job_title="Backend Engineer",
            job_description="Build Python APIs",
            job_skills=["Python", "FastAPI"],
        )
        if len(result) > 1:
            for i in range(len(result) - 1):
                assert result[i].relevance_score >= result[i + 1].relevance_score

    def test_relevance_score_between_0_and_1(self):
        projects = [_make_project("Test Project", "Test description", "Python")]
        result = rank_relevant_projects(
            projects=projects,
            job_title="Engineer",
            job_description="Python development",
            job_skills=["Python"],
        )
        for item in result:
            assert 0.0 <= item.relevance_score <= 1.0

    def test_matching_tech_contains_overlapping_skills(self):
        projects = [_make_project("API Service", "REST API", "Python, FastAPI, Docker")]
        result = rank_relevant_projects(
            projects=projects,
            job_title="Backend Engineer",
            job_description="Build FastAPI services",
            job_skills=["FastAPI", "Python"],
        )
        assert result[0].matching_technologies is not None

    def test_project_name_preserved(self):
        name = "My Awesome Project"
        projects = [_make_project(name, "A great project", "Python")]
        result = rank_relevant_projects(
            projects=projects,
            job_title="Developer",
            job_description="Python work",
            job_skills=["Python"],
        )
        assert result[0].name == name

    def test_no_technologies_does_not_crash(self):
        projects = [_make_project("Unnamed", "Some project", "")]
        result = rank_relevant_projects(
            projects=projects,
            job_title="Dev",
            job_description="Work",
            job_skills=["Python"],
        )
        assert len(result) == 1
