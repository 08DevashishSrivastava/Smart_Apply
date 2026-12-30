"""Pytest configuration — in-memory SQLite DB, synthetic fixture files."""
from __future__ import annotations

import io
import os
import sys

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Force SQLite for tests BEFORE importing app modules that read config
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_smartapply.db")
os.environ.setdefault("ENVIRONMENT", "test")

from app.main import app
from app.db.database import Base, get_db

# ---------------------------------------------------------------------------
# In-memory SQLite test engine
# ---------------------------------------------------------------------------

TEST_DATABASE_URL = "sqlite:///./test_smartapply.db"

test_engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    Base.metadata.create_all(bind=test_engine)
    db: Session = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="function")
def client():
    """FastAPI TestClient with a fresh SQLite DB per test function."""
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    with TestClient(app) as c:
        yield c


# ---------------------------------------------------------------------------
# Fixture file generators
# ---------------------------------------------------------------------------


@pytest.fixture
def valid_pdf_bytes() -> bytes:
    """Generate a minimal but valid PDF resume using reportlab."""
    try:
        from reportlab.pdfgen import canvas
        from reportlab.lib.pagesizes import A4

        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=A4)
        c.setFont("Helvetica-Bold", 16)
        c.drawString(72, 760, "Jane Doe")
        c.setFont("Helvetica", 11)
        c.drawString(72, 740, "jane.doe@email.com | +1-555-123-4567")
        c.drawString(72, 725, "github.com/janedoe | linkedin.com/in/janedoe")

        c.setFont("Helvetica-Bold", 13)
        c.drawString(72, 700, "Skills")
        c.setFont("Helvetica", 11)
        c.drawString(72, 683, "Python, FastAPI, SQL, Docker, Git")

        c.setFont("Helvetica-Bold", 13)
        c.drawString(72, 658, "Experience")
        c.setFont("Helvetica", 11)
        c.drawString(72, 641, "Software Engineer")
        c.drawString(72, 626, "Acme Corp  |  Jan 2022 - Present")
        c.drawString(72, 611, "Built microservices with FastAPI and PostgreSQL.")

        c.setFont("Helvetica-Bold", 13)
        c.drawString(72, 586, "Education")
        c.setFont("Helvetica", 11)
        c.drawString(72, 569, "B.Tech Computer Science")
        c.drawString(72, 554, "State University  |  2018 - 2022")

        c.setFont("Helvetica-Bold", 13)
        c.drawString(72, 529, "Projects")
        c.setFont("Helvetica", 11)
        c.drawString(72, 512, "SmartApply AI")
        c.drawString(72, 497, "An AI-powered Chrome Extension. Tech: Python, FastAPI, PostgreSQL.")

        c.save()
        return buf.getvalue()
    except ImportError:
        pytest.skip("reportlab not installed — skipping PDF fixture")


@pytest.fixture
def valid_docx_bytes() -> bytes:
    """Generate a minimal valid DOCX resume using python-docx."""
    try:
        import docx as _docx

        doc = _docx.Document()
        doc.add_paragraph("John Smith")
        doc.add_paragraph("john.smith@email.com | +44-7700-900123")
        doc.add_paragraph("github.com/johnsmith")
        doc.add_paragraph("")
        doc.add_heading("Skills", level=2)
        doc.add_paragraph("JavaScript, TypeScript, React, Node.js, MongoDB")
        doc.add_heading("Experience", level=2)
        doc.add_paragraph("Frontend Developer")
        doc.add_paragraph("Tech Startup Ltd  |  March 2021 - Present")
        doc.add_paragraph("Developed React SPAs and REST APIs.")
        doc.add_heading("Education", level=2)
        doc.add_paragraph("B.Sc Computer Science")
        doc.add_paragraph("London Metropolitan University  |  2017 - 2021")
        doc.add_heading("Projects", level=2)
        doc.add_paragraph("Portfolio Website")
        doc.add_paragraph("Personal portfolio. Tech: React, TailwindCSS.")

        buf = io.BytesIO()
        doc.save(buf)
        return buf.getvalue()
    except ImportError:
        pytest.skip("python-docx not installed — skipping DOCX fixture")


@pytest.fixture
def partial_resume_pdf_bytes() -> bytes:
    """PDF with only Skills and Education sections — no Projects or Certifications."""
    try:
        from reportlab.pdfgen import canvas
        from reportlab.lib.pagesizes import A4

        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=A4)
        c.setFont("Helvetica-Bold", 16)
        c.drawString(72, 760, "Alex Park")
        c.setFont("Helvetica", 11)
        c.drawString(72, 745, "alex.park@email.com")

        c.setFont("Helvetica-Bold", 13)
        c.drawString(72, 720, "Skills")
        c.setFont("Helvetica", 11)
        c.drawString(72, 703, "Java, Spring Boot, MySQL")

        c.setFont("Helvetica-Bold", 13)
        c.drawString(72, 678, "Education")
        c.setFont("Helvetica", 11)
        c.drawString(72, 661, "B.Tech Information Technology")
        c.drawString(72, 646, "State Engineering College  |  2019 - 2023")

        c.save()
        return buf.getvalue()
    except ImportError:
        pytest.skip("reportlab not installed")


@pytest.fixture
def empty_pdf_bytes() -> bytes:
    """PDF with no text content (scanned / image-only simulation)."""
    try:
        from reportlab.pdfgen import canvas
        from reportlab.lib.pagesizes import A4

        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=A4)
        # Page with no text — pypdf will extract empty string
        c.save()
        return buf.getvalue()
    except ImportError:
        pytest.skip("reportlab not installed")
