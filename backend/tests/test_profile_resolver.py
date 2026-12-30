"""Unit tests for profile resolver service."""
import pytest
from app.db.models.user import User
from app.db.models.skill import Skill
from app.db.models.education import Education
from app.db.models.experience import Experience
from app.db.models.project import Project
from app.db.models.link import Link
from app.services.profile_resolver import resolve_field_value


@pytest.fixture
def sample_user(client):
    """Seed a test candidate profile into the SQLite test DB."""
    from tests.conftest import TestingSessionLocal

    db = TestingSessionLocal()
    user = User(
        name="Alex Morgan",
        email="alex.morgan@example.com",
        phone="+1-555-987-6543",
        location="Seattle, WA, USA, 98101",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Skills
    db.add(Skill(user_id=user.id, skill_name="Python"))
    db.add(Skill(user_id=user.id, skill_name="FastAPI"))
    db.add(Skill(user_id=user.id, skill_name="PostgreSQL"))

    # Education
    db.add(Education(
        user_id=user.id,
        institution="University of Washington",
        degree="B.S.",
        field="Computer Science",
        dates="2018 - 2022",
    ))

    # Experience
    db.add(Experience(
        user_id=user.id,
        company="Tech Innovations Inc",
        role="Backend Engineer",
        duration="2022 - Present",
        description="Developed cloud APIs",
    ))

    # Project
    db.add(Project(
        user_id=user.id,
        name="CloudScaler",
        description="Auto-scaling container utility",
        technologies="Python, Docker",
    ))

    # Links
    db.add(Link(user_id=user.id, url_type="github", url="https://github.com/alexmorgan"))
    db.add(Link(user_id=user.id, url_type="linkedin", url="https://linkedin.com/in/alexmorgan"))

    db.commit()
    db.refresh(user)
    yield user
    db.close()


def test_resolve_personal_info(sample_user):
    """Personal name, email, phone, location fields resolve correctly."""
    from tests.conftest import TestingSessionLocal
    db = TestingSessionLocal()

    # First name
    res = resolve_field_value("f1", "first_name", 0.95, sample_user, db)
    assert res.fillable is True
    assert res.value == "Alex"
    assert res.reason is None

    # Last name
    res = resolve_field_value("f2", "last_name", 0.90, sample_user, db)
    assert res.fillable is True
    assert res.value == "Morgan"

    # Full name
    res = resolve_field_value("f3", "full_name", 0.90, sample_user, db)
    assert res.fillable is True
    assert res.value == "Alex Morgan"

    # Email
    res = resolve_field_value("f4", "email", 0.95, sample_user, db)
    assert res.fillable is True
    assert res.value == "alex.morgan@example.com"

    # Phone
    res = resolve_field_value("f5", "phone", 0.95, sample_user, db)
    assert res.fillable is True
    assert res.value == "+1-555-987-6543"

    # City & Postal Code
    res_city = resolve_field_value("f6", "city", 0.90, sample_user, db)
    assert res_city.fillable is True
    assert res_city.value == "Seattle"

    res_zip = resolve_field_value("f7", "postal_code", 0.90, sample_user, db)
    assert res_zip.fillable is True
    assert res_zip.value == "98101"

    db.close()


def test_resolve_skills_and_links(sample_user):
    """Skills and online profiles resolve accurately."""
    from tests.conftest import TestingSessionLocal
    db = TestingSessionLocal()

    # Skills
    res_skills = resolve_field_value("f_skills", "skills", 0.90, sample_user, db)
    assert res_skills.fillable is True
    assert "Python" in res_skills.value
    assert "FastAPI" in res_skills.value

    # GitHub link
    res_gh = resolve_field_value("f_gh", "github", 0.90, sample_user, db)
    assert res_gh.fillable is True
    assert res_gh.value == "https://github.com/alexmorgan"

    # LinkedIn link
    res_li = resolve_field_value("f_li", "linkedin", 0.90, sample_user, db)
    assert res_li.fillable is True
    assert res_li.value == "https://linkedin.com/in/alexmorgan"

    db.close()


def test_resolve_education_and_experience(sample_user):
    """Education and experience entries resolve properly."""
    from tests.conftest import TestingSessionLocal
    db = TestingSessionLocal()

    # University
    res_uni = resolve_field_value("f_uni", "university", 0.90, sample_user, db)
    assert res_uni.fillable is True
    assert res_uni.value == "University of Washington"

    # Graduation Year
    res_grad = resolve_field_value("f_grad", "graduation_year", 0.90, sample_user, db)
    assert res_grad.fillable is True
    assert res_grad.value == "2022"

    # Company
    res_comp = resolve_field_value("f_comp", "current_company", 0.90, sample_user, db)
    assert res_comp.fillable is True
    assert res_comp.value == "Tech Innovations Inc"

    # Job title
    res_role = resolve_field_value("f_role", "job_title", 0.90, sample_user, db)
    assert res_role.fillable is True
    assert res_role.value == "Backend Engineer"

    db.close()


def test_confidence_threshold_rules(sample_user):
    """Confidence gating behaves according to specifications."""
    from tests.conftest import TestingSessionLocal
    db = TestingSessionLocal()

    # Low confidence (< 0.70) -> not fillable, value None
    res_low = resolve_field_value("f_low", "first_name", 0.65, sample_user, db)
    assert res_low.fillable is False
    assert res_low.value is None
    assert res_low.reason == "low_confidence"

    # Medium confidence (0.70 - 0.89) -> fillable, flagged with caution reason
    res_med = resolve_field_value("f_med", "first_name", 0.75, sample_user, db)
    assert res_med.fillable is True
    assert res_med.value == "Alex"
    assert res_med.reason == "medium_confidence_verify_manually"

    # High confidence (>= 0.90) -> fillable, no warning reason
    res_high = resolve_field_value("f_high", "first_name", 0.92, sample_user, db)
    assert res_high.fillable is True
    assert res_high.value == "Alex"
    assert res_high.reason is None

    db.close()


def test_missing_data_not_fabricated(sample_user):
    """Unavailable data returns None and candidate_data_not_available."""
    from tests.conftest import TestingSessionLocal
    db = TestingSessionLocal()

    # User does not have a portfolio link
    res = resolve_field_value("f_port", "portfolio", 0.90, sample_user, db)
    assert res.fillable is False
    assert res.value is None
    assert res.reason == "candidate_data_not_available"

    # No user profile present at all
    res_no_user = resolve_field_value("f_no_u", "first_name", 0.95, None, db)
    assert res_no_user.fillable is False
    assert res_no_user.value is None
    assert res_no_user.reason == "candidate_data_not_available"
    assert res_no_user.status == "manual_required"

    db.close()


def test_unknown_and_manual_fields_flagged_for_manual_input(sample_user):
    """Manual taxonomy and unknown fields are explicitly flagged as manual_required."""
    from tests.conftest import TestingSessionLocal
    db = TestingSessionLocal()

    # Expected salary
    res_salary = resolve_field_value("f_sal", "expected_salary", 0.90, sample_user, db)
    assert res_salary.fillable is False
    assert res_salary.value is None
    assert res_salary.status == "manual_required"
    assert res_salary.reason == "manual_input_required"
    assert "Expected Salary" in res_salary.display_label
    assert res_salary.manual_reason is not None

    # Work authorization
    res_auth = resolve_field_value("f_auth", "work_authorization", 0.90, sample_user, db)
    assert res_auth.fillable is False
    assert res_auth.status == "manual_required"

    # Completely unknown field
    res_unk = resolve_field_value("f_unk", "unknown", 0.0, sample_user, db)
    assert res_unk.fillable is False
    assert res_unk.status == "manual_required"
    assert res_unk.reason == "unrecognized_field"

    # Valid profile field
    res_ok = resolve_field_value("f_ok", "first_name", 0.95, sample_user, db)
    assert res_ok.fillable is True
    assert res_ok.status == "safe_autofill"
    assert res_ok.value == "Alex"
    assert res_ok.display_label == "First Name"

    db.close()

