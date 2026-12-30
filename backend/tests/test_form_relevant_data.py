"""Endpoint tests for POST /form/relevant-data."""
import pytest
from app.db.models.user import User
from app.db.models.skill import Skill
from app.db.models.link import Link


def test_form_relevant_data_no_profile(client):
    """When no user profile exists, mapped fields are not fillable."""
    fields_payload = [
        {
            "field_id": "f_fname",
            "tag": "input",
            "autocomplete": "given-name",
            "label": "First Name",
        },
        {
            "field_id": "f_email",
            "tag": "input",
            "type": "email",
            "label": "Email Address",
        },
    ]

    response = client.post("/form/relevant-data", json={"fields": fields_payload})
    assert response.status_code == 200, response.text
    data = response.json()

    assert "fields" in data
    assert len(data["fields"]) == 2
    for field in data["fields"]:
        assert field["fillable"] is False
        assert field["value"] is None
        assert field["reason"] == "candidate_data_not_available"


def test_form_relevant_data_with_profile(client):
    """When candidate profile exists, matching fields resolve with candidate values."""
    from tests.conftest import TestingSessionLocal

    db = TestingSessionLocal()
    user = User(
        name="Jordan Lee",
        email="jordan.lee@example.com",
        phone="+1-555-432-1098",
        location="Austin, TX",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    db.add(Link(user_id=user.id, url_type="linkedin", url="https://linkedin.com/in/jordanlee"))
    db.commit()
    db.close()

    fields_payload = [
        {
            "field_id": "input_fname",
            "tag": "input",
            "autocomplete": "given-name",
            "label": "First Name",
        },
        {
            "field_id": "input_lname",
            "tag": "input",
            "autocomplete": "family-name",
            "label": "Last Name",
        },
        {
            "field_id": "input_email",
            "tag": "input",
            "type": "email",
            "label": "Email",
        },
        {
            "field_id": "input_phone",
            "tag": "input",
            "type": "tel",
            "label": "Phone Number",
        },
        {
            "field_id": "input_li",
            "tag": "input",
            "label": "LinkedIn Profile",
        },
        {
            "field_id": "input_unrecognized",
            "tag": "input",
            "label": "Favorite color",
        },
    ]

    response = client.post("/form/relevant-data", json={"fields": fields_payload})
    assert response.status_code == 200, response.text
    data = response.json()

    mapped_map = {f["field_id"]: f for f in data["fields"]}

    # First name
    assert mapped_map["input_fname"]["field_type"] == "first_name"
    assert mapped_map["input_fname"]["value"] == "Jordan"
    assert mapped_map["input_fname"]["fillable"] is True
    assert mapped_map["input_fname"]["confidence"] >= 0.90

    # Last name
    assert mapped_map["input_lname"]["field_type"] == "last_name"
    assert mapped_map["input_lname"]["value"] == "Lee"
    assert mapped_map["input_lname"]["fillable"] is True

    # Email
    assert mapped_map["input_email"]["field_type"] == "email"
    assert mapped_map["input_email"]["value"] == "jordan.lee@example.com"
    assert mapped_map["input_email"]["fillable"] is True

    # Phone
    assert mapped_map["input_phone"]["field_type"] == "phone"
    assert mapped_map["input_phone"]["value"] == "+1-555-432-1098"
    assert mapped_map["input_phone"]["fillable"] is True

    # LinkedIn
    assert mapped_map["input_li"]["field_type"] == "linkedin"
    assert mapped_map["input_li"]["value"] == "https://linkedin.com/in/jordanlee"
    assert mapped_map["input_li"]["fillable"] is True

    # Unrecognized
    assert mapped_map["input_unrecognized"]["field_type"] == "unknown"
    assert mapped_map["input_unrecognized"]["fillable"] is False
    assert mapped_map["input_unrecognized"]["value"] is None
