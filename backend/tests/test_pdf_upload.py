"""Test 1 — Valid PDF resume upload."""
import io


def test_valid_pdf_upload(client, valid_pdf_bytes):
    response = client.post(
        "/resume/upload",
        files={"file": ("jane_doe_resume.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")},
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["message"] == "Resume processed successfully"
    assert data["resume_id"] >= 1
    assert data["user_id"] >= 1
    profile = data["profile"]
    assert "personal_information" in profile
    assert "skills" in profile
    assert "experience" in profile
    assert "education" in profile
    assert "projects" in profile
    assert "certifications" in profile
    assert "links" in profile


def test_pdf_upload_extracts_skills(client, valid_pdf_bytes):
    response = client.post(
        "/resume/upload",
        files={"file": ("resume.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")},
    )
    assert response.status_code == 200
    skills = response.json()["profile"]["skills"]
    skill_names = [s["skill_name"].lower() for s in skills]
    # At least some known skills from the fixture should appear
    assert any(name in skill_names for name in ["python", "fastapi", "sql", "docker", "git"])


def test_pdf_upload_extracts_email(client, valid_pdf_bytes):
    response = client.post(
        "/resume/upload",
        files={"file": ("resume.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")},
    )
    assert response.status_code == 200
    pi = response.json()["profile"]["personal_information"]
    assert pi["email"] is not None
    assert "@" in pi["email"]
