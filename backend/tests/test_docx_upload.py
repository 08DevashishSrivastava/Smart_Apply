"""Test 2 — Valid DOCX resume upload."""
import io

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def test_valid_docx_upload(client, valid_docx_bytes):
    response = client.post(
        "/resume/upload",
        files={"file": ("john_smith_resume.docx", io.BytesIO(valid_docx_bytes), DOCX_MIME)},
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["message"] == "Resume processed successfully"
    assert data["resume_id"] >= 1
    profile = data["profile"]
    assert "skills" in profile
    assert "education" in profile


def test_docx_upload_extracts_skills(client, valid_docx_bytes):
    response = client.post(
        "/resume/upload",
        files={"file": ("resume.docx", io.BytesIO(valid_docx_bytes), DOCX_MIME)},
    )
    assert response.status_code == 200
    skills = response.json()["profile"]["skills"]
    assert len(skills) >= 1


def test_docx_upload_extracts_email(client, valid_docx_bytes):
    response = client.post(
        "/resume/upload",
        files={"file": ("resume.docx", io.BytesIO(valid_docx_bytes), DOCX_MIME)},
    )
    assert response.status_code == 200
    pi = response.json()["profile"]["personal_information"]
    assert pi["email"] is not None
    assert "@" in pi["email"]
