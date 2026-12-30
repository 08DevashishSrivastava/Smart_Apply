from conftest import hdr

JD = """Backend Engineer at Northwind
We are looking for an engineer with 3+ years of experience.
Requirements: Python, FastAPI, MySQL, Kubernetes, REST APIs.
Nice to have: AWS.
""" * 2


def test_job_analysis_scoring(client, seeded):
    r = client.post("/api/job/analyze", headers=hdr(seeded), json={"text": JD})
    assert r.status_code == 200, r.text
    a = r.json()
    m = a["match"]
    assert a["title"] == "Backend Engineer" and a["method"] == "ai"
    statuses = {i["skill"]: i["status"] for i in m["required"]}
    assert statuses["Python"] == "matched" and statuses["FastAPI"] == "matched"
    assert statuses["MySQL"] == "partial"  # related via PostgreSQL
    assert statuses["Kubernetes"] == "partial"  # related via Docker
    assert statuses["Terraform"] == "missing"
    assert "AWS" in m["missing_skills"]
    assert 40 <= m["score"] <= 90
    assert any(g["skill"] == "Terraform" and g["priority"] == "high" for g in m["gaps"])
    assert m["experience"]["required_years"] == 3


def test_job_analysis_history_and_ownership(client, seeded):
    a = client.post("/api/job/analyze", headers=hdr(seeded), json={"text": JD}).json()
    lst = client.get("/api/job/analyses", headers=hdr(seeded)).json()
    assert lst["total"] >= 1 and lst["items"][0]["id"] == a["id"]
    assert client.get(f"/api/job/analyses/{a['id']}", headers=hdr("intruder")).status_code == 404
    assert client.delete(f"/api/job/analyses/{a['id']}", headers=hdr("intruder")).status_code == 404
    ov = client.get("/api/overview", headers=hdr(seeded)).json()
    assert ov["latest_analysis"]["id"] == a["id"]
    assert client.delete(f"/api/job/analyses/{a['id']}", headers=hdr(seeded)).status_code == 200


def test_job_analysis_heuristic_fallback(client, seeded, fakes):
    fakes.fail = True
    a = client.post("/api/job/analyze", headers=hdr(seeded), json={"text": JD}).json()
    assert a["method"] == "heuristic"
    assert "Python" in a["required_skills"]
    assert "AWS" in a["preferred_skills"]
    assert a["min_years_experience"] == 3


def test_job_validation_and_long_input(client, seeded):
    assert client.post("/api/job/analyze", headers=hdr(seeded), json={"text": "too short"}).status_code == 422
    assert client.post("/api/job/analyze", headers=hdr(seeded), json={"text": "x" * 50001}).status_code == 422
    long_jd = (JD + "Additional responsibilities and context. " * 200)[:49000]
    r = client.post("/api/job/analyze", headers=hdr(seeded), json={"text": long_jd})
    assert r.status_code == 200


def test_empty_profile_scores_zero(client, user):
    a = client.post("/api/job/analyze", headers=hdr(user), json={"text": JD}).json()
    assert a["match"]["score"] == 0 and a["match"]["has_profile"] is False


def test_rate_limit(client, seeded):
    codes = [client.post("/api/job/analyze", headers=hdr(seeded), json={"text": JD, "save": False}).status_code for _ in range(32)]
    assert 429 in codes
    assert codes[0] == 200
