"""Endpoint tests for POST /job/analyze."""
import pytest
from app.db.models.job import Job


def test_job_analyze_success(client):
    """Test successful job analysis and persistence."""
    payload = {
        "url": "https://careers.example.com/jobs/123",
        "title": "Senior Python Developer",
        "company": "NextGen AI",
        "description": "We are seeking a Senior Python Developer.\n\n\n\nMust have FastAPI experience.\r\nRemote friendly.",
    }

    response = client.post("/job/analyze", json=payload)
    assert response.status_code == 201, response.text
    data = response.json()

    assert data["status"] == "analyzed"
    assert "Senior Python Developer" in data["description"]
    # Check that excessive newlines were cleaned by clean_text
    assert "\n\n\n" not in data["description"]

    job_info = data["job"]
    assert job_info["id"] >= 1
    assert job_info["title"] == "Senior Python Developer"
    assert job_info["company"] == "NextGen AI"
    assert job_info["url"] == "https://careers.example.com/jobs/123"


def test_job_analyze_validation_error(client):
    """Missing or empty description returns 422 Unprocessable Entity."""
    response = client.post("/job/analyze", json={"title": "Developer"})
    assert response.status_code == 422

    response_empty = client.post(
        "/job/analyze",
        json={"title": "Developer", "description": ""},
    )
    assert response_empty.status_code == 422
