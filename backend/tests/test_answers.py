from conftest import hdr

from services.answer_service import classify, find_unsupported


def test_question_classification():
    assert classify("Tell us about yourself") == "about_me"
    assert classify("Why do you want to work here?") == "motivation"
    assert classify("Describe your project") == "project"
    assert classify("Describe a challenging situation") == "challenge"
    assert classify("What are your strengths?") == "strengths"
    assert classify("Why should we hire you?") == "why_hire"
    assert classify("Explain your technical experience") == "technical"


def test_unsupported_claim_detection():
    evidence = "Skills: Python, FastAPI\nExperience: Software Engineer at Acme Corp (Jan 2021 - Present)."
    ans = "I have 10 years of experience with Kubernetes and improved latency by 40% and I am AWS certified in Solutions Architecture."
    claims = {c["type"] for c in find_unsupported(ans, evidence, "", "q")}
    assert {"skill", "metric", "duration"} <= claims
    assert find_unsupported("I build APIs with Python and FastAPI at Acme Corp.", evidence, "", "q") == []


def test_grounded_answer(client, seeded):
    r = client.post("/api/ai/application-answer", headers=hdr(seeded), json={"question": "Tell us about yourself"})
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["grounded"] is True and b["regenerated"] is False and b["answer"]
    assert b["category"] == "about_me" and b["id"]
    hist = client.get("/api/ai/answers", headers=hdr(seeded)).json()
    assert hist["total"] >= 1


def test_unsupported_claims_trigger_strict_regeneration(client, seeded, fakes):
    fakes.answers = ["I led a Kubernetes migration that cut costs by 35% over 8 years.",
                     "I build Python and FastAPI services at Acme Corp."]
    b = client.post("/api/ai/application-answer", headers=hdr(seeded), json={"question": "Why should we hire you?"}).json()
    assert b["regenerated"] is True and b["grounded"] is True
    assert "Kubernetes" not in b["answer"]


def test_persisting_unsupported_claims_flagged(client, seeded, fakes):
    fakes.answers = ["I am an expert in Kubernetes.", "I am an expert in Kubernetes and Terraform."]
    b = client.post("/api/ai/application-answer", headers=hdr(seeded), json={"question": "What are your strengths?"}).json()
    assert b["grounded"] is False
    assert any(c["claim"] == "Kubernetes" for c in b["unsupported_claims"])
    assert any("could not be verified" in w for w in b["warnings"])


def test_empty_profile_refuses_to_invent(client, user, fakes):
    b = client.post("/api/ai/application-answer", headers=hdr(user), json={"question": "Tell us about yourself"}).json()
    assert b["answer"] == "" and b["warnings"] and fakes.calls == 0


def test_ai_provider_failure_returns_502(client, seeded, fakes):
    fakes.fail = True
    r = client.post("/api/ai/application-answer", headers=hdr(seeded), json={"question": "Tell us about yourself"})
    assert r.status_code == 502 and "retry" in r.json()["detail"].lower()


def test_answer_validation_and_job_ownership(client, seeded):
    assert client.post("/api/ai/application-answer", headers=hdr(seeded), json={"question": "hi"}).status_code == 422
    r = client.post("/api/ai/application-answer", headers=hdr(seeded), json={"question": "Why here?", "job_analysis_id": "nope"})
    assert r.status_code == 404
