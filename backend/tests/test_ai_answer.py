"""Phase 4 — Comprehensive tests for the AI application-answer endpoint.

Tests use a MockLLMProvider injected via FastAPI dependency overrides.
No real LLM API calls are made during test execution.

Tests:
    1. Normal personalized answer — Python/FastAPI skills used correctly
    2. Missing technology — Kubernetes NOT claimed when absent from profile
    3. Project-based question — Video Meet App referenced
    4. Empty question — 400 Bad Request
    5. Missing profile — 404 Not Found
    6. LLM provider failure — clean 502 error, no traceback
    7. Hallucination detection — grounded=false when fabricated claim detected
"""
from __future__ import annotations

import os
import sys
import pytest

# Ensure backend root on path before importing app
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_smartapply.db")
os.environ.setdefault("ENVIRONMENT", "test")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.main import app  # noqa: E402
from app.ai.providers.base import LLMProvider  # noqa: E402
from app.ai.answer_generator import AnswerGenerator  # noqa: E402
from app.api.v1.endpoints.ai import get_generator  # noqa: E402
from app.core.exceptions import LLMProviderError  # noqa: E402
from app.db.database import get_db  # noqa: E402


# ---------------------------------------------------------------------------
# Mock LLM providers
# ---------------------------------------------------------------------------


class MockLLMProvider(LLMProvider):
    """Deterministic mock that returns a canned response."""

    def __init__(self, response: str = "I am interested in this role because of my Python and FastAPI skills."):
        self._response = response

    async def generate(
        self,
        prompt: str,
        system_prompt: str = "",
        max_tokens: int = 500,
        temperature: float = 0.4,
    ) -> str:
        return self._response


class FailingLLMProvider(LLMProvider):
    """Mock that simulates an upstream LLM API failure."""

    async def generate(
        self,
        prompt: str,
        system_prompt: str = "",
        max_tokens: int = 500,
        temperature: float = 0.4,
    ) -> str:
        raise LLMProviderError(message="Simulated provider failure.")


class HallucinatingLLMProvider(LLMProvider):
    """Mock that returns a response containing fabricated claims."""

    async def generate(
        self,
        prompt: str,
        system_prompt: str = "",
        max_tokens: int = 500,
        temperature: float = 0.4,
    ) -> str:
        return "I have 7 years of AWS experience and extensive Kubernetes background."


# ---------------------------------------------------------------------------
# Conftest / fixtures for this module
# ---------------------------------------------------------------------------


@pytest.fixture
def client_with_mock_llm():
    """TestClient with a MockLLMProvider injected via dependency override."""
    from tests.conftest import test_engine, TestingSessionLocal
    from app.db.database import Base, get_db

    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        Base.metadata.create_all(bind=test_engine)
        db: Session = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_generator] = lambda: AnswerGenerator(MockLLMProvider())

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.pop(get_generator, None)


@pytest.fixture
def client_with_failing_llm():
    """TestClient with a FailingLLMProvider."""
    from tests.conftest import test_engine, TestingSessionLocal
    from app.db.database import Base, get_db

    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        Base.metadata.create_all(bind=test_engine)
        db: Session = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_generator] = lambda: AnswerGenerator(FailingLLMProvider())

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.pop(get_generator, None)


@pytest.fixture
def client_with_hallucinating_llm():
    """TestClient with a HallucinatingLLMProvider."""
    from tests.conftest import test_engine, TestingSessionLocal
    from app.db.database import Base, get_db

    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        Base.metadata.create_all(bind=test_engine)
        db: Session = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_generator] = lambda: AnswerGenerator(HallucinatingLLMProvider())

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.pop(get_generator, None)


def _upload_pdf_profile(client: TestClient, valid_pdf_bytes: bytes) -> None:
    """Helper: upload a resume to create a profile in the test DB."""
    resp = client.post(
        "/resume/upload",
        files={"file": ("resume.pdf", valid_pdf_bytes, "application/pdf")},
    )
    assert resp.status_code == 200, f"Resume upload failed: {resp.text}"


# ---------------------------------------------------------------------------
# Test 1 — Normal personalized answer with Python/FastAPI evidence
# ---------------------------------------------------------------------------


def test_normal_personalized_answer(client_with_mock_llm, valid_pdf_bytes):
    """Generated answer references skills from profile; no invented content."""
    _upload_pdf_profile(client_with_mock_llm, valid_pdf_bytes)

    resp = client_with_mock_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "We are looking for a Python/FastAPI backend developer to join our team.",
            "question": "Why are you interested in this backend role?",
            "tone": "professional",
            "max_words": 120,
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    assert "answer" in data
    assert len(data["answer"]) > 10
    assert data["question_type"] == "motivation"
    assert isinstance(data["grounded"], bool)
    assert 0.0 <= data["confidence"] <= 1.0
    assert isinstance(data["evidence_used"], list)
    assert isinstance(data["warnings"], list)

    # The mock answer mentions Python/FastAPI which ARE in the profile
    # so the answer should be grounded (no warnings for those terms)
    assert data["grounded"] is True


# ---------------------------------------------------------------------------
# Test 2 — Missing technology: Kubernetes absent from profile
# ---------------------------------------------------------------------------


def test_missing_technology_not_claimed(client_with_mock_llm, valid_pdf_bytes):
    """When asking about Kubernetes (absent), answer must not claim direct experience."""
    # Use a provider that returns an honest answer (no Kubernetes claim)
    app.dependency_overrides[get_generator] = lambda: AnswerGenerator(
        MockLLMProvider(
            response=(
                "I have not worked with Kubernetes directly yet, but I have solid experience "
                "with Docker and Python which has given me a foundation for container orchestration."
            )
        )
    )

    _upload_pdf_profile(client_with_mock_llm, valid_pdf_bytes)

    resp = client_with_mock_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "Looking for a DevOps engineer with Kubernetes experience.",
            "question": "Describe your Kubernetes experience.",
            "tone": "professional",
            "max_words": 120,
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    assert "answer" in data
    # Answer should NOT claim Kubernetes experience when the profile contains Docker but not K8s
    # The mock response is honest so grounding should pass for Docker (which IS in profile)
    assert "kubernetes" not in data["answer"].lower() or data["grounded"] is False


# ---------------------------------------------------------------------------
# Test 3 — Project-based question: Video Meet App
# ---------------------------------------------------------------------------


def test_project_based_question(client_with_mock_llm, valid_pdf_bytes):
    """Project question should consider project evidence from profile."""
    app.dependency_overrides[get_generator] = lambda: AnswerGenerator(
        MockLLMProvider(
            response=(
                "One project I am proud of is SmartApply AI, a Chrome Extension built with "
                "Python and FastAPI that intelligently assists with job applications."
            )
        )
    )

    _upload_pdf_profile(client_with_mock_llm, valid_pdf_bytes)

    resp = client_with_mock_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "We are looking for a developer with project experience.",
            "question": "Tell us about a project you are proud of.",
            "tone": "professional",
            "max_words": 150,
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    assert data["question_type"] == "project"
    assert "answer" in data
    assert len(data["answer"]) > 10
    # Evidence list should include project-related entries
    assert len(data["evidence_used"]) > 0


# ---------------------------------------------------------------------------
# Test 4 — Empty question → 400 Bad Request
# ---------------------------------------------------------------------------


def test_empty_question_returns_400(client_with_mock_llm, valid_pdf_bytes):
    """Pydantic min_length validation rejects empty question with 422."""
    _upload_pdf_profile(client_with_mock_llm, valid_pdf_bytes)

    resp = client_with_mock_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "We are looking for a Python developer.",
            "question": "",  # empty — below min_length=3
            "tone": "professional",
            "max_words": 120,
        },
    )
    # FastAPI returns 422 for Pydantic validation errors
    assert resp.status_code == 422


def test_whitespace_only_question(client_with_mock_llm, valid_pdf_bytes):
    """Single space question is too short and should be rejected."""
    _upload_pdf_profile(client_with_mock_llm, valid_pdf_bytes)

    resp = client_with_mock_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "We are looking for a Python developer.",
            "question": "  ",  # only whitespace — below min_length=3
            "tone": "professional",
            "max_words": 120,
        },
    )
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# Test 5 — Missing profile → 404
# ---------------------------------------------------------------------------


def test_missing_profile_returns_404(client_with_mock_llm):
    """Without an uploaded resume, the endpoint must return 404."""
    # Do NOT upload a resume — DB is empty
    resp = client_with_mock_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "We are looking for a Python developer.",
            "question": "Why are you interested in this role?",
            "tone": "professional",
            "max_words": 120,
        },
    )
    assert resp.status_code == 404
    data = resp.json()
    assert "error" in data
    assert data["error"] == "RESOURCE_NOT_FOUND"


# ---------------------------------------------------------------------------
# Test 6 — LLM provider failure → clean 502, no traceback
# ---------------------------------------------------------------------------


def test_llm_provider_failure_returns_clean_error(client_with_failing_llm, valid_pdf_bytes):
    """When the LLM fails, the API returns a structured error — not a raw traceback."""
    _upload_pdf_profile(client_with_failing_llm, valid_pdf_bytes)

    resp = client_with_failing_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "We are looking for a Python developer.",
            "question": "Why are you interested in this backend role?",
            "tone": "professional",
            "max_words": 120,
        },
    )
    assert resp.status_code == 502
    data = resp.json()

    # Must be structured error — no raw traceback
    assert "error" in data
    assert data["error"] == "LLM_PROVIDER_ERROR"
    assert "Traceback" not in data.get("message", "")
    assert "Traceback" not in str(data)


# ---------------------------------------------------------------------------
# Test 7 — Hallucination detection: fabricated AWS + years claim
# ---------------------------------------------------------------------------


def test_hallucination_detection(client_with_hallucinating_llm, valid_pdf_bytes):
    """When LLM fabricates 'AWS' and '7 years', grounded must be False with warnings."""
    _upload_pdf_profile(client_with_hallucinating_llm, valid_pdf_bytes)

    resp = client_with_hallucinating_llm.post(
        "/ai/application-answer",
        json={
            "job_description": "Cloud engineer with AWS experience required.",
            "question": "Tell us about your cloud infrastructure experience.",
            "tone": "professional",
            "max_words": 120,
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    # Profile has Python, FastAPI, Docker, Git — NOT AWS
    assert data["grounded"] is False
    assert len(data["warnings"]) > 0
    # At least one warning should mention aws or unsupported claim
    warnings_text = " ".join(data["warnings"]).lower()
    assert "aws" in warnings_text or "unsupported" in warnings_text


# ---------------------------------------------------------------------------
# Unit tests for classifier (no HTTP)
# ---------------------------------------------------------------------------


def test_classifier_motivation():
    from app.ai.classifier import classify_question
    assert classify_question("Why do you want to work here?") == "motivation"
    assert classify_question("Why are you interested in this role?") == "motivation"


def test_classifier_project():
    from app.ai.classifier import classify_question
    assert classify_question("Tell us about a project you are proud of.") == "project"
    assert classify_question("Describe a challenging project.") == "project"


def test_classifier_behavioral():
    from app.ai.classifier import classify_question
    assert classify_question("Tell us about a time you solved a difficult problem.") == "behavioral"


def test_classifier_technical():
    from app.ai.classifier import classify_question
    assert classify_question("Describe your experience with REST APIs.") == "technical"


def test_classifier_general():
    from app.ai.classifier import classify_question
    # Non-specific questions fall back to general
    assert classify_question("Tell us something about yourself.") == "general"


# ---------------------------------------------------------------------------
# Unit tests for grounding validator (no HTTP)
# ---------------------------------------------------------------------------


def test_grounding_validator_clean_response():
    from app.ai.grounding import validate_grounding
    evidence = ["Python", "FastAPI", "React", "SmartApply AI"]
    text = "I have strong experience with Python and FastAPI, and I built the SmartApply AI project."
    result = validate_grounding(text, evidence)
    assert result.grounded is True
    assert len(result.warnings) == 0
    assert result.confidence >= 0.7


def test_grounding_validator_detects_unsupported_tech():
    from app.ai.grounding import validate_grounding
    evidence = ["Python", "FastAPI"]  # No AWS
    text = "I have extensive experience with AWS and Kubernetes in production."
    result = validate_grounding(text, evidence)
    assert result.grounded is False
    assert len(result.warnings) > 0


def test_grounding_validator_detects_years_claim():
    from app.ai.grounding import validate_grounding
    evidence = ["Python"]  # No Kubernetes
    text = "I have 7 years of Kubernetes experience in large-scale deployments."
    result = validate_grounding(text, evidence)
    assert result.grounded is False
    assert any("kubernetes" in w.lower() for w in result.warnings)
