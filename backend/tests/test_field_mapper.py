"""Unit tests for deterministic form field mapper."""
import pytest
from app.schemas.job import FieldMetadata
from app.services.field_mapper import map_field


def test_map_field_autocomplete():
    """Autocomplete attribute yields high confidence (0.95) standard mapping."""
    meta = FieldMetadata(
        field_id="f1",
        tag="input",
        autocomplete="given-name",
    )
    field_type, confidence = map_field(meta)
    assert field_type == "first_name"
    assert confidence >= 0.95

    meta_email = FieldMetadata(
        field_id="f2",
        tag="input",
        autocomplete="email",
    )
    field_type, confidence = map_field(meta_email)
    assert field_type == "email"
    assert confidence >= 0.95

    meta_tel = FieldMetadata(
        field_id="f3",
        tag="input",
        autocomplete="tel",
    )
    field_type, confidence = map_field(meta_tel)
    assert field_type == "phone"
    assert confidence >= 0.95

    meta_zip = FieldMetadata(
        field_id="f4",
        tag="input",
        autocomplete="postal-code",
    )
    field_type, confidence = map_field(meta_zip)
    assert field_type == "postal_code"
    assert confidence >= 0.95


def test_map_field_type_cues():
    """Input types (email, tel) provide primary cues."""
    meta = FieldMetadata(
        field_id="f1",
        tag="input",
        type="email",
    )
    field_type, confidence = map_field(meta)
    assert field_type == "email"
    assert confidence >= 0.90

    meta_tel = FieldMetadata(
        field_id="f2",
        tag="input",
        type="tel",
    )
    field_type, confidence = map_field(meta_tel)
    assert field_type == "phone"
    assert confidence >= 0.90


def test_map_field_labels_and_names():
    """Label and name attributes map to personal, professional, and profile taxonomy."""
    # First name vs Last name vs Full name disambiguation
    f_name = FieldMetadata(field_id="1", tag="input", label="First Name", name="firstName")
    assert map_field(f_name)[0] == "first_name"
    assert map_field(f_name)[1] >= 0.90

    l_name = FieldMetadata(field_id="2", tag="input", label="Last Name", name="surname")
    assert map_field(l_name)[0] == "last_name"
    assert map_field(l_name)[1] >= 0.90

    full_name = FieldMetadata(field_id="3", tag="input", label="Your Full Name", name="fullName")
    assert map_field(full_name)[0] == "full_name"
    assert map_field(full_name)[1] >= 0.90

    # Links
    gh = FieldMetadata(field_id="4", tag="input", label="GitHub Profile URL", name="github")
    assert map_field(gh)[0] == "github"
    assert map_field(gh)[1] >= 0.90

    li = FieldMetadata(field_id="5", tag="input", label="LinkedIn URL", name="linkedin_url")
    assert map_field(li)[0] == "linkedin"
    assert map_field(li)[1] >= 0.90

    # Professional
    comp = FieldMetadata(field_id="6", tag="input", label="Current Company", name="company")
    assert map_field(comp)[0] == "current_company"
    assert map_field(comp)[1] >= 0.90

    yoe = FieldMetadata(field_id="7", tag="input", label="Total Years of Experience", name="experience")
    assert map_field(yoe)[0] == "years_of_experience"
    assert map_field(yoe)[1] >= 0.90

    # Education
    college = FieldMetadata(field_id="8", tag="input", label="College / University Name")
    assert map_field(college)[0] in ("college", "university")
    assert map_field(college)[1] >= 0.90

    grad_year = FieldMetadata(field_id="9", tag="input", label="Year of Graduation")
    assert map_field(grad_year)[0] == "graduation_year"
    assert map_field(grad_year)[1] >= 0.90


def test_map_field_unknown():
    """Unrecognized fields return unknown with 0.0 confidence."""
    meta = FieldMetadata(
        field_id="f_custom",
        tag="input",
        label="Preferred dietary restrictions",
        name="dietary",
    )
    field_type, confidence = map_field(meta)
    assert field_type == "unknown"
    assert confidence == 0.0


def test_map_field_manual_input_required():
    """Manual-only questions (salary, notice period, work auth, relocation) are recognized."""
    # Expected Salary
    salary_meta = FieldMetadata(field_id="s1", tag="input", label="Desired Salary Expectation ($)")
    assert map_field(salary_meta)[0] == "expected_salary"
    assert map_field(salary_meta)[1] >= 0.90

    # Notice Period
    notice_meta = FieldMetadata(field_id="s2", tag="input", label="Notice Period / Earliest Start Date")
    assert map_field(notice_meta)[0] == "notice_period"
    assert map_field(notice_meta)[1] >= 0.90

    # Work Authorization
    auth_meta = FieldMetadata(field_id="s3", tag="input", label="Are you legally authorized to work in the US?")
    assert map_field(auth_meta)[0] == "work_authorization"
    assert map_field(auth_meta)[1] >= 0.90

    # Visa Sponsorship
    visa_meta = FieldMetadata(field_id="s4", tag="input", label="Will you now or in the future require visa sponsorship?")
    assert map_field(visa_meta)[0] == "visa_sponsorship"
    assert map_field(visa_meta)[1] >= 0.90

    # Relocation
    relo_meta = FieldMetadata(field_id="s5", tag="input", label="Willingness to relocate for this position")
    assert map_field(relo_meta)[0] == "relocation"
    assert map_field(relo_meta)[1] >= 0.90


def test_map_field_common_variations():
    """Verify common real-world job application label variations."""
    # Email variations
    assert map_field(FieldMetadata(field_id="1", tag="input", label="Email ID"))[0] == "email"
    assert map_field(FieldMetadata(field_id="2", tag="input", label="Email Address"))[0] == "email"
    assert map_field(FieldMetadata(field_id="3", tag="input", label="Your email"))[0] == "email"

    # Phone variations
    assert map_field(FieldMetadata(field_id="4", tag="input", label="Mobile Number"))[0] == "phone"
    assert map_field(FieldMetadata(field_id="5", tag="input", label="Contact Number"))[0] == "phone"
    assert map_field(FieldMetadata(field_id="6", tag="input", label="Phone Number"))[0] == "phone"

    # Social and Links
    assert map_field(FieldMetadata(field_id="7", tag="input", label="LinkedIn Profile URL"))[0] == "linkedin"
    assert map_field(FieldMetadata(field_id="8", tag="input", label="GitHub URL"))[0] == "github"
    assert map_field(FieldMetadata(field_id="9", tag="input", label="Portfolio Website"))[0] in ("portfolio", "website")

    # Education & Skills
    assert map_field(FieldMetadata(field_id="10", tag="input", label="Highest Degree"))[0] == "degree"
    assert map_field(FieldMetadata(field_id="11", tag="input", label="Field of Study / Major"))[0] == "field_of_study"
    assert map_field(FieldMetadata(field_id="12", tag="input", label="Core Skills / Competencies"))[0] == "skills"


def test_map_field_placeholder_and_id_cues():
    """Fields with placeholder-only or camelCase IDs are correctly classified."""
    # Placeholder only
    email_ph = FieldMetadata(field_id="f_ph1", tag="input", placeholder="name@example.com")
    assert map_field(email_ph)[0] == "email"

    phone_ph = FieldMetadata(field_id="f_ph2", tag="input", placeholder="Enter your mobile phone number")
    assert map_field(phone_ph)[0] == "phone"

    # camelCase ID cues
    fname_id = FieldMetadata(field_id="firstNameInput", tag="input")
    assert map_field(fname_id)[0] == "first_name"

    lname_id = FieldMetadata(field_id="applicantLastName", tag="input")
    assert map_field(lname_id)[0] == "last_name"

    # name: prefix in field_id
    email_fid = FieldMetadata(field_id="name:candidateEmail", tag="input")
    assert map_field(email_fid)[0] == "email"

