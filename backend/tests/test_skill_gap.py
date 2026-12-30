"""Tests for skill_gap_service — hybrid exact + semantic skill matching."""
from __future__ import annotations

import pytest

from app.services.skill_gap_service import analyze_skill_gap, match_single_skill
from app.schemas.match import SkillMatchItem, MissingSkillItem


class TestMatchSingleSkill:
    def test_exact_match_returns_matched(self):
        matched, match_type, cand, sim, evidence = match_single_skill(
            "Python", ["Python", "FastAPI", "SQL"]
        )
        assert matched is True
        assert match_type == "exact"
        assert sim == 1.0

    def test_alias_match_is_exact(self):
        """JS and JavaScript should be exact via normalization."""
        matched, match_type, cand, sim, evidence = match_single_skill(
            "JavaScript", ["JS", "React", "Node.js"]
        )
        assert matched is True

    def test_unmatched_skill_returns_false(self):
        matched, match_type, cand, sim, evidence = match_single_skill(
            "Kubernetes", ["Python", "FastAPI"]
        )
        assert matched is False

    def test_empty_candidate_list(self):
        matched, match_type, cand, sim, evidence = match_single_skill(
            "Python", []
        )
        assert matched is False


class TestAnalyzeSkillGap:
    def test_returns_required_keys(self):
        result = analyze_skill_gap(["Python", "SQL"], [], ["Python", "SQL"])
        assert "score" in result
        assert "matched_skills" in result
        assert "missing_skills" in result

    def test_perfect_match_score_high(self):
        result = analyze_skill_gap(
            required_skills=["Python", "FastAPI"],
            preferred_skills=[],
            candidate_skills=["Python", "FastAPI"],
        )
        assert result["score"] >= 90.0

    def test_zero_match_score_low(self):
        result = analyze_skill_gap(
            required_skills=["Kubernetes", "Go", "Rust"],
            preferred_skills=[],
            candidate_skills=["Python", "FastAPI"],
        )
        assert result["score"] < 50.0

    def test_matched_skills_are_SkillMatchItem(self):
        result = analyze_skill_gap(["Python"], [], ["Python"])
        for item in result["matched_skills"]:
            assert isinstance(item, SkillMatchItem)

    def test_missing_skills_are_MissingSkillItem(self):
        result = analyze_skill_gap(["Kubernetes"], [], ["Python"])
        for item in result["missing_skills"]:
            assert isinstance(item, MissingSkillItem)

    def test_preferred_skills_weighted_lower(self):
        """All required + none preferred should score higher than half of each."""
        all_req = analyze_skill_gap(["Python"], [], ["Python"])
        all_miss_pref = analyze_skill_gap(["Python"], ["Redis"], ["Python"])
        assert all_req["score"] >= all_miss_pref["score"]

    def test_no_skills_in_jd_returns_default(self):
        result = analyze_skill_gap([], [], ["Python"])
        assert 0.0 <= result["score"] <= 100.0

    def test_score_within_range(self):
        result = analyze_skill_gap(["Python", "Java"], ["Docker"], ["Python"])
        assert 0.0 <= result["score"] <= 100.0

    def test_required_missing_labeled_required(self):
        result = analyze_skill_gap(["Rust"], [], ["Python"])
        assert result["missing_skills"][0].type == "required"

    def test_preferred_missing_labeled_preferred(self):
        result = analyze_skill_gap([], ["Rust"], ["Python"])
        assert result["missing_skills"][0].type == "preferred"
