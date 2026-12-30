import io
import os
import sys
from pathlib import Path

os.environ["ENVIRONMENT"] = "test"
os.environ["DB_NAME"] = "smartapply_test"
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from fastapi import HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import core.auth as auth  # noqa: E402
from core.security import limiter  # noqa: E402
from services import llm  # noqa: E402

RESUME_TEXT = """Jane Doe
jane.doe@example.com | +1 415 555 0134 | San Francisco, CA
linkedin.com/in/janedoe | github.com/janedoe

SUMMARY
Backend engineer focused on Python APIs and data-heavy services.

SKILLS
Python, FastAPI, Django, PostgreSQL, Docker, REST APIs, Git, Communication

EXPERIENCE
Software Engineer, Acme Corp, Jan 2021 - Present
Built REST APIs with FastAPI and PostgreSQL. Containerized services with Docker.

Junior Developer, Beta LLC, Jun 2019 - Dec 2020
Maintained Django applications.

EDUCATION
B.S. Computer Science, State University, 2015 - 2019

PROJECTS
TaskFlow - A task tracker built with React and FastAPI.
"""

AI_PROFILE = {
    "full_name": "Jane Doe", "email": "jane.doe@example.com", "phone": "+1 415 555 0134", "location": "San Francisco, CA",
    "headline": "Backend engineer", "summary": "Backend engineer focused on Python APIs and data-heavy services.",
    "links": {"linkedin": "https://linkedin.com/in/janedoe", "github": "https://github.com/janedoe"},
    "skills": ["Python", "FastAPI", "Django", "PostgreSQL", "Docker", "REST APIs", "Git", "Communication", "Quantum Computing"],
    "education": [{"institution": "State University", "degree": "B.S.", "field": "Computer Science", "start": "2015", "end": "2019"}],
    "experience": [
        {"title": "Software Engineer", "company": "Acme Corp", "start": "Jan 2021", "end": "Present", "description": "Built REST APIs with FastAPI and PostgreSQL."},
        {"title": "Junior Developer", "company": "Beta LLC", "start": "Jun 2019", "end": "Dec 2020", "description": "Maintained Django applications."},
    ],
    "projects": [{"name": "TaskFlow", "description": "A task tracker.", "technologies": ["React", "FastAPI"]}],
    "certifications": [],
}


class FakeLLM:
    """Deterministic stand-in for the AI provider. Never calls the network."""

    def __init__(self):
        self.fail = False
        self.answers = []
        self.calls = 0

    async def complete(self, system, prompt):
        self.calls += 1
        if self.fail:
            raise llm.LLMError("AI provider request failed")
        if "extract structured candidate data" in system:
            import json
            return json.dumps(AI_PROFILE)
        if "analyze job descriptions" in system:
            import json
            return json.dumps({"title": "Backend Engineer", "company": "Northwind", "required_skills": ["Python", "FastAPI", "MySQL", "Kubernetes", "Terraform"],
                               "preferred_skills": ["AWS"], "min_years_experience": 3, "summary": "Build APIs."})
        if self.answers:
            return self.answers.pop(0)
        return "I am a backend engineer at Acme Corp working with Python, FastAPI and PostgreSQL."


def make_pdf(text: str) -> bytes:
    lines = text.splitlines()
    ops = ["BT", "/F1 10 Tf", "12 TL", "40 800 Td"]
    for ln in lines:
        safe = ln.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        ops.append(f"({safe}) Tj T*")
    ops.append("ET")
    stream = "\n".join(ops).encode("latin-1", "replace")
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(out.tell())
        out.write(f"{i} 0 obj\n".encode() + o + b"\nendobj\n")
    xref = out.tell()
    out.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode())
    out.write(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode())
    return out.getvalue()


def make_docx(text: str) -> bytes:
    import docx

    d = docx.Document()
    for ln in text.splitlines():
        d.add_paragraph(ln)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _fake_clerk(request):
    h = request.headers.get("authorization", "")
    if h.startswith("Bearer test-"):
        return {"user_id": h[len("Bearer test-"):]}
    if not h:
        raise HTTPException(status_code=401, detail="Not signed in")
    raise HTTPException(status_code=401, detail="Invalid or expired session")


@pytest.fixture(scope="session")
def client():
    import server

    with TestClient(server.app) as c:
        yield c


@pytest.fixture(autouse=True)
def fakes(monkeypatch):
    fake = FakeLLM()
    monkeypatch.setattr(llm, "complete", fake.complete)
    monkeypatch.setattr(auth, "verify_clerk", _fake_clerk)
    limiter.reset()
    yield fake


@pytest.fixture
def user(request):
    import uuid

    return f"user_{uuid.uuid4().hex[:10]}"


def hdr(uid):
    return {"Authorization": f"Bearer test-{uid}"}


@pytest.fixture
def seeded(client, user):
    r = client.post("/api/resume/upload", headers=hdr(user), files={"file": ("resume.pdf", make_pdf(RESUME_TEXT), "application/pdf")})
    assert r.status_code == 200, r.text
    return user
