"""Test 5 — Profile retrieval via GET /profile."""
import io


def test_profile_not_found_before_upload(client):
    """GET /profile before any upload should return 404."""
    response = client.get("/profile")
    assert response.status_code == 404
    assert response.json()["error"] == "RESOURCE_NOT_FOUND"


def test_profile_returned_after_upload(client, valid_pdf_bytes):
    """Upload a resume then confirm GET /profile returns a valid profile."""
    # Upload first
    client.post(
        "/resume/upload",
        files={"file": ("resume.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")},
    )

    # Now fetch profile
    response = client.get("/profile")
    assert response.status_code == 200
    profile = response.json()
    assert "personal_information" in profile
    assert "skills" in profile
    assert "education" in profile
    assert "experience" in profile
    assert "projects" in profile
    assert "certifications" in profile
    assert "links" in profile


def test_profile_is_list_based(client, valid_pdf_bytes):
    """All collection fields in the profile should be lists."""
    client.post(
        "/resume/upload",
        files={"file": ("resume.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")},
    )
    response = client.get("/profile")
    assert response.status_code == 200
    profile = response.json()
    for field in ("skills", "education", "experience", "projects", "certifications", "links"):
        assert isinstance(profile[field], list), f"'{field}' should be a list"
