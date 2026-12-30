"""Tests for skill_normalizer — canonical alias resolution and equivalence checks."""
from __future__ import annotations

import pytest

from app.services.skill_normalizer import normalize_skill, are_skills_equivalent


class TestNormalizeSkill:
    def test_returns_string(self):
        result = normalize_skill("Python")
        assert isinstance(result, str)

    def test_strips_whitespace(self):
        assert normalize_skill("  Python  ") == normalize_skill("Python")

    def test_js_alias(self):
        assert normalize_skill("JS") == normalize_skill("JavaScript")

    def test_ts_alias(self):
        assert normalize_skill("TS") == normalize_skill("TypeScript")

    def test_ml_alias(self):
        assert normalize_skill("ML") == normalize_skill("Machine Learning")

    def test_postgres_alias(self):
        norm = normalize_skill("Postgres")
        assert norm == normalize_skill("PostgreSQL")

    def test_react_alias(self):
        assert normalize_skill("React.js") == normalize_skill("React")

    def test_k8s_alias(self):
        assert normalize_skill("K8s") == normalize_skill("Kubernetes")

    def test_unknown_skill_unchanged_type(self):
        result = normalize_skill("SomeBrandNewTechnology2099")
        assert isinstance(result, str) and len(result) > 0

    def test_empty_string(self):
        result = normalize_skill("")
        assert isinstance(result, str)


class TestAreSkillsEquivalent:
    def test_identical_returns_true(self):
        assert are_skills_equivalent("Python", "Python") is True

    def test_js_javascript_equivalent(self):
        assert are_skills_equivalent("JS", "JavaScript") is True

    def test_ts_typescript_equivalent(self):
        assert are_skills_equivalent("TS", "TypeScript") is True

    def test_ml_machine_learning_equivalent(self):
        assert are_skills_equivalent("ML", "Machine Learning") is True

    def test_react_reactjs_equivalent(self):
        assert are_skills_equivalent("React", "React.js") is True

    def test_k8s_kubernetes_equivalent(self):
        assert are_skills_equivalent("K8s", "Kubernetes") is True

    def test_different_skills_not_equivalent(self):
        assert are_skills_equivalent("Python", "Java") is False

    def test_case_insensitive(self):
        assert are_skills_equivalent("python", "PYTHON") is True
