"""Regression tests for Google Forms field recognition, canonical taxonomy mapping,
and profile-to-field matching across all 10 required verification scenarios.
"""
import pytest
from app.db.models.user import User
from app.db.models.link import Link
from app.db.models.education import Education
from app.db.models.experience import Experience
from app.db.models.project import Project
from app.db.models.skill import Skill
from app.schemas.job import FieldMetadata
from app.services.field_mapper import map_field
from app.services.profile_resolver import resolve_field_value, CANONICAL_TAXONOMY_MAP
from tests.conftest import TestingSessionLocal


def _seed_candidate_profile(db):
    """Seed candidate with full resume data including email, education, experience, projects."""
    user = User(
        name="Alex Mercer",
        email="alex.mercer@gmail.com",
        phone="+1-555-019-2831",
        location="San Francisco, CA",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Education (Degree & College)
    edu = Education(
        user_id=user.id,
        institution="Stanford University",
        degree="B.Tech Computer Science",
        field="Computer Science",
        dates="2018 - 2022",
    )
    db.add(edu)

    # Experience
    exp = Experience(
        user_id=user.id,
        company="TechCorp Inc",
        role="Software Engineer",
        description="Developed scalable backend APIs and microservices",
        duration="2022 - Present",
    )
    db.add(exp)

    # Projects
    proj = Project(
        user_id=user.id,
        name="Smart Form Autofill",
        description="Chrome extension for automated job application filling",
    )
    db.add(proj)

    # Links (LinkedIn, GitHub)
    db.add(Link(user_id=user.id, url_type="linkedin", url="https://linkedin.com/in/alexmercer"))
    db.add(Link(user_id=user.id, url_type="github", url="https://github.com/alexmercer"))

    # Skills
    db.add(Skill(user_id=user.id, skill_name="Python"))
    db.add(Skill(user_id=user.id, skill_name="JavaScript"))

    db.commit()
    return user


def test_scenario_1_resume_email_plus_form_label_email_id(client):
    """Scenario 1: Resume email + Google Form label 'Email ID' maps to email."""
    db = TestingSessionLocal()
    user = _seed_candidate_profile(db)

    field_meta = FieldMetadata(
        field_id="smartapply-gf-field-1",
        element_id="smartapply-gf-field-1",
        label="Email ID",
        tag="input",
        type="text",
        input_type="text",
    )
    field_type, conf = map_field(field_meta)
    assert field_type == "email"
    assert conf >= 0.90
    assert CANONICAL_TAXONOMY_MAP[field_type] == "email"

    mapped = resolve_field_value(
        field_id=field_meta.field_id,
        field_type=field_type,
        confidence=conf,
        user=user,
        db=db,
        raw_label=field_meta.label,
        input_type=field_meta.input_type,
    )
    db.close()

    assert mapped.canonical_key == "email"
    assert mapped.value == "alex.mercer@gmail.com"
    assert mapped.proposed_value == "alex.mercer@gmail.com"
    assert mapped.status == "safe_autofill"
    assert mapped.fillable is True


def test_scenario_2_resume_email_plus_form_label_email_address(client):
    """Scenario 2: Resume email + Google Form label 'Email Address' maps to email."""
    db = TestingSessionLocal()
    user = _seed_candidate_profile(db)

    field_meta = FieldMetadata(
        field_id="smartapply-gf-field-2",
        element_id="smartapply-gf-field-2",
        label="Email Address",
        tag="input",
        type="text",
        input_type="text",
    )
    field_type, conf = map_field(field_meta)
    assert field_type == "email"
    assert conf >= 0.90

    mapped = resolve_field_value(
        field_id=field_meta.field_id,
        field_type=field_type,
        confidence=conf,
        user=user,
        db=db,
        raw_label=field_meta.label,
        input_type=field_meta.input_type,
    )
    db.close()

    assert mapped.canonical_key == "email"
    assert mapped.value == "alex.mercer@gmail.com"
    assert mapped.status == "safe_autofill"
    assert mapped.fillable is True


def test_scenario_3_google_forms_visible_questions_suite(client):
    """Scenario 3: Full Google Forms question set: Name, Course, Projects, Experience, College name."""
    db = TestingSessionLocal()
    user = _seed_candidate_profile(db)

    google_form_fields = [
        FieldMetadata(field_id="gf-0", label="Full Name", tag="input", input_type="text"),
        FieldMetadata(field_id="gf-1", label="Email ID", tag="input", input_type="text"),
        FieldMetadata(field_id="gf-2", label="Course", tag="input", input_type="text"),
        FieldMetadata(field_id="gf-3", label="College name", tag="input", input_type="text"),
        FieldMetadata(field_id="gf-4", label="Projects", tag="textarea", input_type="paragraph"),
        FieldMetadata(field_id="gf-5", label="Experience", tag="textarea", input_type="paragraph"),
    ]

    results = {}
    for f in google_form_fields:
        f_type, conf = map_field(f)
        mapped = resolve_field_value(
            field_id=f.field_id,
            field_type=f_type,
            confidence=conf,
            user=user,
            db=db,
            raw_label=f.label,
            input_type=f.input_type,
        )
        results[f.label] = mapped
    db.close()

    # Name -> full_name
    assert results["Full Name"].canonical_key == "full_name"
    assert results["Full Name"].value == "Alex Mercer"

    # Email ID -> email
    assert results["Email ID"].canonical_key == "email"
    assert results["Email ID"].value == "alex.mercer@gmail.com"

    # Course -> degree
    assert results["Course"].canonical_key == "degree"
    assert results["Course"].value == "B.Tech Computer Science"

    # College name -> university
    assert results["College name"].canonical_key == "university"
    assert results["College name"].value == "Stanford University"

    # Projects -> projects
    assert results["Projects"].canonical_key == "projects"
    assert "Smart Form Autofill" in results["Projects"].value

    # Experience -> work_experience
    assert results["Experience"].canonical_key == "work_experience"
    assert "Software Engineer at TechCorp Inc" in results["Experience"].value


def test_scenario_4_paragraph_and_short_answer_inputs(client):
    """Scenario 4: Verify short-answer text and paragraph textarea preserve input_type."""
    db = TestingSessionLocal()
    user = _seed_candidate_profile(db)

    short_answer = FieldMetadata(
        field_id="gf-sa",
        label="Your Name",
        tag="input",
        type="text",
        input_type="text",
    )
    paragraph = FieldMetadata(
        field_id="gf-para",
        label="Project Description",
        tag="textarea",
        input_type="paragraph",
    )

    f_type_sa, conf_sa = map_field(short_answer)
    f_type_para, conf_para = map_field(paragraph)

    assert f_type_sa == "full_name"
    assert f_type_para == "projects"

    m_sa = resolve_field_value(
        field_id=short_answer.field_id,
        field_type=f_type_sa,
        confidence=conf_sa,
        user=user,
        db=db,
        raw_label=short_answer.label,
        input_type=short_answer.input_type,
    )
    m_para = resolve_field_value(
        field_id=paragraph.field_id,
        field_type=f_type_para,
        confidence=conf_para,
        user=user,
        db=db,
        raw_label=paragraph.label,
        input_type=paragraph.input_type,
    )
    db.close()

    assert m_sa.input_type == "text"
    assert m_para.input_type == "paragraph"
    assert m_sa.fillable is True
    assert m_para.fillable is True


def test_scenario_5_checkbox_group_question():
    """Scenario 5: Checkbox question with multiple options represents ONE logical field."""
    field_meta = FieldMetadata(
        field_id="smartapply-gf-field-checkbox",
        label="Technical Skills",
        tag="input",
        input_type="checkbox_group",
        options=["Python", "Java", "C++", "Go"],
    )
    f_type, conf = map_field(field_meta)
    assert f_type == "skills"
    assert CANONICAL_TAXONOMY_MAP[f_type] == "skills"


def test_scenario_6_missing_profile_value(client):
    """Scenario 6: A recognized field with no profile value remains unresolved without guessing."""
    db = TestingSessionLocal()
    user_no_phone = User(
        name="Empty Profile",
        email="empty@example.com",
    )
    db.add(user_no_phone)
    db.commit()
    db.refresh(user_no_phone)

    field_meta = FieldMetadata(
        field_id="gf-phone",
        label="Mobile Number",
        tag="input",
        input_type="phone",
    )
    f_type, conf = map_field(field_meta)
    assert f_type == "phone"

    mapped = resolve_field_value(
        field_id=field_meta.field_id,
        field_type=f_type,
        confidence=conf,
        user=user_no_phone,
        db=db,
        raw_label=field_meta.label,
        input_type=field_meta.input_type,
    )
    db.close()

    assert mapped.canonical_key == "phone"
    assert mapped.value is None
    assert mapped.proposed_value is None
    assert mapped.fillable is False
    assert mapped.status == "manual_required"
    assert mapped.reason == "candidate_data_not_available"


def test_scenario_7_question_label_cannot_be_determined(client):
    """Scenario 7: Question with no determinable label is classified as unknown."""
    field_meta = FieldMetadata(
        field_id="smartapply-field-99",
        label=None,
        placeholder="Your answer",  # Generic placeholder must be rejected
        name="entry.1849204812",     # Generic Google Forms internal name
        tag="input",
        type="text",
    )
    f_type, conf = map_field(field_meta)
    assert f_type == "unknown"
    assert conf == 0.0

    db = TestingSessionLocal()
    mapped = resolve_field_value(
        field_id=field_meta.field_id,
        field_type=f_type,
        confidence=conf,
        user=None,
        db=db,
        raw_label=None,
        input_type=None,
    )
    db.close()

    assert mapped.canonical_key == "unknown"
    assert mapped.fillable is False
    assert mapped.value is None


def test_scenario_8_approval_gate_and_confidence(client):
    """Scenario 8: Ambiguous or manual-only fields require verification and never bypass approval."""
    salary_field = FieldMetadata(
        field_id="gf-sal",
        label="Expected Salary",
        tag="input",
        input_type="text",
    )
    f_type, conf = map_field(salary_field)
    assert f_type == "expected_salary"

    db = TestingSessionLocal()
    mapped = resolve_field_value(
        field_id=salary_field.field_id,
        field_type=f_type,
        confidence=conf,
        user=None,
        db=db,
        raw_label=salary_field.label,
        input_type=salary_field.input_type,
    )
    db.close()

    # Manual required fields must not be marked fillable or autofilled
    assert mapped.fillable is False
    assert mapped.status == "manual_required"


def test_scenario_9_dynamically_rendered_form_endpoint(client):
    """Scenario 9: POST /form/relevant-data correctly handles dynamically scanned fields with stable IDs."""
    db = TestingSessionLocal()
    _seed_candidate_profile(db)
    db.close()

    payload = {
        "fields": [
            {
                "field_id": "smartapply-gf-field-0",
                "element_id": "smartapply-gf-field-0",
                "label": "Email ID",
                "tag": "input",
                "type": "text",
                "input_type": "text",
            },
            {
                "field_id": "smartapply-gf-field-1",
                "element_id": "smartapply-gf-field-1",
                "label": "Course",
                "tag": "input",
                "type": "text",
                "input_type": "text",
            },
            {
                "field_id": "smartapply-gf-field-2",
                "element_id": "smartapply-gf-field-2",
                "label": "College name",
                "tag": "input",
                "type": "text",
                "input_type": "text",
            },
        ]
    }

    res = client.post("/form/relevant-data", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert "fields" in data
    assert len(data["fields"]) == 3

    mapped_dict = {f["field_id"]: f for f in data["fields"]}

    assert mapped_dict["smartapply-gf-field-0"]["canonical_key"] == "email"
    assert mapped_dict["smartapply-gf-field-0"]["proposed_value"] == "alex.mercer@gmail.com"
    assert mapped_dict["smartapply-gf-field-0"]["fillable"] is True

    assert mapped_dict["smartapply-gf-field-1"]["canonical_key"] == "degree"
    assert mapped_dict["smartapply-gf-field-1"]["proposed_value"] == "B.Tech Computer Science"

    assert mapped_dict["smartapply-gf-field-2"]["canonical_key"] == "university"
    assert mapped_dict["smartapply-gf-field-2"]["proposed_value"] == "Stanford University"


def test_scenario_10_no_automatic_submission_contract(client):
    """Scenario 10: Verify autofill payload never contains submit triggers or auto-advance instructions."""
    field_meta = FieldMetadata(
        field_id="gf-submit-check",
        label="Full Name",
        tag="input",
        type="text",
    )
    f_type, conf = map_field(field_meta)
    db = TestingSessionLocal()
    mapped = resolve_field_value(
        field_id=field_meta.field_id,
        field_type=f_type,
        confidence=conf,
        user=None,
        db=db,
        raw_label=field_meta.label,
        input_type=field_meta.type,
    )
    db.close()

    data = mapped.model_dump()
    assert "auto_submit" not in data
    assert "submit" not in data
    assert "click_next" not in data
