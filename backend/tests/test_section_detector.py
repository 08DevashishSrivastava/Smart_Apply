"""Unit tests for section_detector service."""
from app.services.section_detector import detect_sections, _match_section_heading


# ---------------------------------------------------------------------------
# Heading matching
# ---------------------------------------------------------------------------

def test_skills_variants_detected():
    variants = [
        "Skills",
        "Technical Skills",
        "Skills & Technologies",
        "Technical Skills and Tools:",
        "Core Competencies",
        "Expertise",
    ]
    for variant in variants:
        result = _match_section_heading(variant)
        assert result == "skills", f"Expected 'skills' for '{variant}', got '{result}'"


def test_experience_variants_detected():
    variants = [
        "Experience",
        "Work Experience",
        "Professional Experience",
        "Employment History",
        "Career History",
    ]
    for variant in variants:
        result = _match_section_heading(variant)
        assert result == "experience", f"Expected 'experience' for '{variant}', got '{result}'"


def test_education_variants_detected():
    variants = [
        "Education",
        "Educational Background",
        "Academic History",
        "Qualifications",
    ]
    for variant in variants:
        result = _match_section_heading(variant)
        assert result == "education", f"Expected 'education' for '{variant}', got '{result}'"


def test_certification_variants_detected():
    variants = ["Certifications", "Certificates", "Professional Certifications", "Licenses"]
    for v in variants:
        result = _match_section_heading(v)
        assert result == "certifications", f"Expected 'certifications' for '{v}', got '{result}'"


def test_projects_detected():
    assert _match_section_heading("Projects") == "projects"
    assert _match_section_heading("Personal Projects") == "projects"
    assert _match_section_heading("Academic Projects:") == "projects"


def test_random_line_not_detected_as_heading():
    non_headings = [
        "I have worked at Acme Corp since 2020.",
        "Built a REST API using FastAPI and PostgreSQL.",
        "",
    ]
    for line in non_headings:
        assert _match_section_heading(line) is None


# ---------------------------------------------------------------------------
# Full section detection
# ---------------------------------------------------------------------------

def test_detect_sections_returns_skills_block():
    text = (
        "Jane Doe\njane@email.com\n\n"
        "Skills\nPython, FastAPI, Docker\n\n"
        "Education\nB.Tech CS\nState University\n"
    )
    sections = detect_sections(text)
    assert "skills" in sections
    assert "Python" in sections["skills"]


def test_detect_sections_handles_missing_sections():
    text = "Alex Park\nalex@email.com\n\nSkills\nJava, Spring\n"
    sections = detect_sections(text)
    assert "skills" in sections
    assert "experience" not in sections or sections.get("experience", "") == ""
