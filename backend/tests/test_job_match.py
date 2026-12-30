"""Integration tests for POST /job/match and POST /job/eligibility endpoints."""
from __future__ import annotations

import io
import pytest


JD_PAYLOAD = {
    "url": "https://example.com/jobs/123",
    "title": "Backend Python Engineer",
    "company": "TechCorp",
    "description": (
        "We are hiring a Backend Python Engineer.\n\n"
        "Requirements:\n"
        "- 2+ years of experience with Python\n"
        "- Strong knowledge of FastAPI and REST APIs\n"
        "- Experience with PostgreSQL and SQL\n\n"
        "Nice to have:\n"
        "- Docker and Kubernetes experience\n\n"
        "Education:\n"
        "- Bachelor's degree in Computer Science\n\n"
        "Responsibilities:\n"
        "- Build scalable microservices using Python and FastAPI.\n"
        "- Design database schemas in PostgreSQL.\n"
    ),
}


@pytest.fixture
def client_with_profile(client, valid_pdf_bytes):
    """Client pre-loaded with a candidate profile via resume upload."""
    resume_file = ("resume.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")
    resp = client.post("/resume/upload", files={"file": resume_file})
    assert resp.status_code in (200, 201), f"Resume upload failed: {resp.text}"
    return client


@pytest.fixture
def analyzed_job_id(client_with_profile):
    """Submit a job for analysis and return the persisted job_id."""
    resp = client_with_profile.post("/job/analyze", json=JD_PAYLOAD)
    assert resp.status_code in (200, 201), f"Job analyze failed: {resp.text}"
    data = resp.json()
    return data["job"]["id"]



class TestJobMatchEndpoint:
    def test_job_match_returns_200(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": analyzed_job_id}
        )
        assert resp.status_code == 200, resp.text

    def test_response_has_overall_score(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "overall_score" in data
        assert 0.0 <= data["overall_score"] <= 100.0

    def test_response_has_category_scores(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": analyzed_job_id}
        )
        cats = resp.json().get("category_scores", {})
        for key in ("skills", "experience", "education", "projects", "keywords"):
            assert key in cats, f"Missing category: {key}"
            assert 0.0 <= cats[key] <= 100.0

    def test_response_has_eligibility(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "eligibility" in data
        assert data["eligibility"]["status"] in (
            "LIKELY_ELIGIBLE", "NEEDS_REVIEW", "LOW_MATCH"
        )

    def test_response_has_matched_and_missing_skills(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "matched_skills" in data
        assert "missing_skills" in data
        assert isinstance(data["matched_skills"], list)
        assert isinstance(data["missing_skills"], list)

    def test_response_has_relevant_projects(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "relevant_projects" in data
        assert isinstance(data["relevant_projects"], list)

    def test_response_has_explanations(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "explanations" in data
        assert isinstance(data["explanations"], list)

    def test_invalid_job_id_returns_404(self, client_with_profile):
        resp = client_with_profile.post(
            "/job/match", json={"job_id": 999999}
        )
        assert resp.status_code in (404, 422)

    def test_no_profile_returns_error(self, client):
        """Without any uploaded resume, match should return 404 or similar."""
        # First analyze a job (no profile yet)
        j_resp = client.post("/job/analyze", json=JD_PAYLOAD)
        # If job analyze succeeds, match should fail with no profile
        if j_resp.status_code == 201:
            job_id = j_resp.json()["job"]["id"]
            resp = client.post("/job/match", json={"job_id": job_id})
            assert resp.status_code in (404, 422, 500)


class TestJobEligibilityEndpoint:
    def test_eligibility_returns_200(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/eligibility", json={"job_id": analyzed_job_id}
        )
        assert resp.status_code == 200, resp.text

    def test_eligibility_has_status(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/eligibility", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "status" in data
        assert data["status"] in ("LIKELY_ELIGIBLE", "NEEDS_REVIEW", "LOW_MATCH")

    def test_eligibility_has_summary(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/eligibility", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "summary" in data
        assert isinstance(data["summary"], str)
        assert len(data["summary"]) > 0

    def test_eligibility_has_requirements_list(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/eligibility", json={"job_id": analyzed_job_id}
        )
        data = resp.json()
        assert "requirements" in data
        assert isinstance(data["requirements"], list)

    def test_eligibility_requirements_have_valid_statuses(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/eligibility", json={"job_id": analyzed_job_id}
        )
        requirements = resp.json().get("requirements", [])
        valid_statuses = {"SATISFIED", "PARTIAL", "MISSING", "NEEDS_REVIEW"}
        for req in requirements:
            assert req["status"] in valid_statuses, f"Invalid status: {req['status']}"

    def test_eligibility_never_guarantees_employment(self, client_with_profile, analyzed_job_id):
        resp = client_with_profile.post(
            "/job/eligibility", json={"job_id": analyzed_job_id}
        )
        summary = resp.json().get("summary", "").lower()
        forbidden = ["guaranteed", "will get the job", "100% eligible"]
        for phrase in forbidden:
            assert phrase not in summary, f"Summary must not contain: {phrase!r}"
