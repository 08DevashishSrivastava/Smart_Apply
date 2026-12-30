"""Test 7 — Resume with only Skills + Education (no Projects or Certifications)."""
import io


def test_partial_resume_does_not_crash(client, partial_resume_pdf_bytes):
    """A resume missing Projects and Certifications sections should still succeed."""
    response = client.post(
        "/resume/upload",
        files={"file": ("partial.pdf", io.BytesIO(partial_resume_pdf_bytes), "application/pdf")},
    )
    assert response.status_code == 200, response.text
    profile = response.json()["profile"]
    # Missing sections should return empty lists, not cause errors
    assert isinstance(profile["projects"], list)
    assert isinstance(profile["certifications"], list)
    assert isinstance(profile["experience"], list)
    assert isinstance(profile["links"], list)


def test_partial_resume_has_skills(client, partial_resume_pdf_bytes):
    """Skills from the partial resume should still be extracted."""
    response = client.post(
        "/resume/upload",
        files={"file": ("partial.pdf", io.BytesIO(partial_resume_pdf_bytes), "application/pdf")},
    )
    assert response.status_code == 200
    skills = response.json()["profile"]["skills"]
    assert len(skills) >= 1


def test_partial_resume_has_education(client, partial_resume_pdf_bytes):
    """Education from partial resume should be extracted."""
    response = client.post(
        "/resume/upload",
        files={"file": ("partial.pdf", io.BytesIO(partial_resume_pdf_bytes), "application/pdf")},
    )
    assert response.status_code == 200
    education = response.json()["profile"]["education"]
    assert len(education) >= 1
