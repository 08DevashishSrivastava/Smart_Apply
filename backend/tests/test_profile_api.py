from conftest import RESUME_TEXT, hdr, make_docx, make_pdf


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["database"] is True
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"


def test_unauthorized_requests_rejected(client):
    for method, path in [("get", "/api/profile"), ("get", "/api/overview"), ("post", "/api/job/analyze"), ("get", "/api/extension/tokens")]:
        r = getattr(client, method)(path)
        assert r.status_code == 401, path
        assert r.json()["code"] == "unauthorized"


def test_invalid_session_rejected(client):
    r = client.get("/api/profile", headers={"Authorization": "Bearer garbage"})
    assert r.status_code == 401


def test_empty_profile(client, user):
    r = client.get("/api/profile", headers=hdr(user))
    assert r.status_code == 200
    p = r.json()
    assert p["skills"] == [] and p["resume"] is None and p["completion"] == 0


def test_valid_pdf_resume_upload_and_persistence(client, seeded):
    p = client.get("/api/profile", headers=hdr(seeded)).json()
    assert p["full_name"] == "Jane Doe"
    assert p["first_name"] == "Jane" and p["last_name"] == "Doe"
    assert p["email"] == "jane.doe@example.com"
    assert "Python" in p["skills"] and "FastAPI" in p["skills"]
    assert "Quantum Computing" not in p["skills"], "AI skills not present in resume text must be dropped"
    assert p["resume"]["filename"] == "resume.pdf"
    assert p["total_experience_years"] >= 5
    assert p["completion"] > 50


def test_docx_resume_upload(client, user):
    r = client.post("/api/resume/upload", headers=hdr(user), files={"file": ("cv.docx", make_docx(RESUME_TEXT), "application/octet-stream")})
    assert r.status_code == 200, r.text
    assert r.json()["profile"]["email"] == "jane.doe@example.com"


def test_resume_upload_heuristic_fallback_when_ai_fails(client, user, fakes):
    fakes.fail = True
    r = client.post("/api/resume/upload", headers=hdr(user), files={"file": ("r.txt", RESUME_TEXT.encode(), "text/plain")})
    assert r.status_code == 200
    body = r.json()
    assert body["parse"]["method"] == "heuristic"
    assert body["profile"]["email"] == "jane.doe@example.com"
    assert "Python" in body["profile"]["skills"]


def test_invalid_resume_types(client, user):
    cases = [
        ("evil.exe", b"MZ\x90\x00binary", 415),
        ("fake.pdf", b"not a pdf at all, just text pretending" * 5, 415),
        ("fake.docx", b"PK\x03\x04garbage", 415),
        ("empty.pdf", b"", 400),
        ("tiny.txt", b"hello", 422),
        ("bin.txt", b"\x00\x01\x02" * 100, 415),
    ]
    for name, data, code in cases:
        r = client.post("/api/resume/upload", headers=hdr(user), files={"file": (name, data, "application/octet-stream")})
        assert r.status_code == code, (name, r.status_code, r.text)


def test_path_traversal_filename_sanitized(client, user):
    r = client.post("/api/resume/upload", headers=hdr(user), files={"file": ("../../etc/passwd.txt", RESUME_TEXT.encode(), "text/plain")})
    assert r.status_code == 200
    assert r.json()["profile"]["resume"]["filename"] == "passwd.txt"


def test_oversized_upload_rejected(client, user):
    big = b"%PDF-" + b"0" * (6 * 1024 * 1024)
    r = client.post("/api/resume/upload", headers=hdr(user), files={"file": ("big.pdf", big, "application/pdf")})
    assert r.status_code == 413


def test_profile_edit_persists_and_validates(client, seeded):
    p = client.get("/api/profile", headers=hdr(seeded)).json()
    body = {k: p[k] for k in ["full_name", "first_name", "last_name", "email", "phone", "location", "headline", "summary", "links", "skills", "education", "experience", "projects", "certifications"]}
    body["skills"] = body["skills"] + ["Kubernetes"]
    body["headline"] = "<script>alert(1)</script>Senior Engineer"
    r = client.put("/api/profile", headers=hdr(seeded), json=body)
    assert r.status_code == 200
    again = client.get("/api/profile", headers=hdr(seeded)).json()
    assert "Kubernetes" in again["skills"]
    assert again["headline"] == "<script>alert(1)</script>Senior Engineer"  # stored verbatim, rendered as text only
    bad = dict(body, email="not-an-email")
    r = client.put("/api/profile", headers=hdr(seeded), json=bad)
    assert r.status_code == 422 and "email" in r.json()["detail"].lower()
    r = client.put("/api/profile", headers=hdr(seeded), json=dict(body, links={"linkedin": "javascript:alert(1)"}))
    assert r.status_code == 200 and r.json()["links"]["linkedin"] == ""


def test_malformed_json(client, user):
    r = client.put("/api/profile", headers={**hdr(user), "Content-Type": "application/json"}, content=b"{not json")
    assert r.status_code == 422


def test_profile_isolation_between_users(client, seeded, user):
    other = user + "_b"
    p = client.get("/api/profile", headers=hdr(other)).json()
    assert p["full_name"] == "" and p["resume"] is None


def test_resume_delete(client, seeded):
    r = client.delete("/api/resume", headers=hdr(seeded))
    assert r.status_code == 200
    p = client.get("/api/profile", headers=hdr(seeded)).json()
    assert p["resume"] is None and p["full_name"] == "Jane Doe"
    assert client.delete("/api/resume", headers=hdr(seeded)).status_code == 404
    assert client.post("/api/profile/reparse", headers=hdr(seeded)).status_code == 404


def test_overview(client, seeded):
    o = client.get("/api/overview", headers=hdr(seeded)).json()
    assert o["has_profile"] and o["skills_count"] >= 5 and o["latest_analysis"] is None
