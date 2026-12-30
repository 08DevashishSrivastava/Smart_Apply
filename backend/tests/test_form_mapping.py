from conftest import hdr

from services.form_mapper import map_fields

PROFILE = {
    "full_name": "Jane Doe", "first_name": "Jane", "last_name": "Doe", "email": "jane@example.com", "phone": "+1 415 555 0134",
    "location": "San Francisco, CA", "headline": "Backend engineer", "summary": "Backend engineer.",
    "links": {"linkedin": "https://linkedin.com/in/janedoe", "github": "https://github.com/janedoe", "portfolio": "", "website": ""},
    "skills": ["Python", "FastAPI", "Docker"],
    "education": [{"institution": "State University", "degree": "B.S.", "field": "Computer Science", "start": "2015", "end": "2019", "grade": ""},
                  {"institution": "City College", "degree": "Diploma", "field": "IT", "start": "2013", "end": "2015", "grade": ""}],
    "experience": [{"title": "Software Engineer", "company": "Acme Corp", "location": "", "start": "Jan 2021", "end": "Present", "description": "APIs"}],
    "projects": [], "certifications": [],
}


def f(key, label="", **kw):
    return {"key": key, "tag": kw.pop("tag", "input"), "type": kw.pop("type", "text"), "label": label, "name": kw.pop("name", ""),
            "id": kw.pop("id", ""), "placeholder": kw.pop("placeholder", ""), "aria_label": kw.pop("aria_label", ""),
            "nearby": kw.pop("nearby", ""), "options": kw.pop("options", []), "required": False, "readonly": kw.pop("readonly", False),
            "disabled": False, "current_value": kw.pop("current_value", ""), "maxlength": kw.pop("maxlength", None)}


def by_key(res):
    return {r["key"]: r for r in res}


def test_basic_mapping_examples():
    fields = [f("a", "First Name"), f("b", "Last Name"), f("c", "Email ID", type="email"), f("d", "Contact Number", type="tel"),
              f("e", "LinkedIn Profile", type="url"), f("g", "GitHub URL"), f("h", "College Name"), f("i", "Graduation Year"),
              f("j", "Technical Skills", tag="textarea", type="textarea"), f("k", "Full Name")]
    r = by_key(map_fields(fields, PROFILE, 5.9))
    assert r["a"]["value"] == "Jane" and r["a"]["level"] == "high"
    assert r["b"]["value"] == "Doe"
    assert r["c"]["value"] == "jane@example.com" and r["c"]["level"] == "high"
    assert r["d"]["value"] == "+1 415 555 0134"
    assert r["e"]["value"].startswith("https://linkedin.com")
    assert r["g"]["value"].startswith("https://github.com")
    assert r["h"]["value"] == "State University"
    assert r["i"]["value"] == "2019"
    assert "Python" in r["j"]["value"]
    assert r["k"]["value"] == "Jane Doe"


def test_attribute_only_signals():
    fields = [f("a", name="applicant[firstName]"), f("b", id="emailAddress", type="text"), f("c", placeholder="Your phone number")]
    r = by_key(map_fields(fields, PROFILE, 5))
    assert r["a"]["value"] == "Jane"
    assert r["b"]["value"] == "jane@example.com"
    assert r["c"]["value"] == "+1 415 555 0134"


def test_never_inserts_unrelated_data():
    fields = [f("a", "Reference Name"), f("b", "Company Name of your reference"), f("c", "Emergency contact phone", type="text"),
              f("d", "Favourite color"), f("e", "Username")]
    r = by_key(map_fields(fields, PROFILE, 5))
    assert r["a"]["value"] == "" and r["a"]["status"] != "proposed"
    assert r["c"]["value"] == ""
    assert r["d"]["status"] == "unmatched"
    assert r["e"]["value"] == ""


def test_sensitive_consent_file_readonly():
    fields = [f("a", "Gender", type="radio", options=[{"value": "m", "label": "Male"}]), f("b", "Expected Salary"),
              f("c", "I agree to the privacy policy", type="checkbox"), f("d", "Resume", type="file"), f("e", "Job ID", readonly=True),
              f("f", "Are you authorized to work in the US?")]
    r = by_key(map_fields(fields, PROFILE, 5))
    assert r["a"]["status"] == "sensitive" and r["b"]["status"] == "sensitive"
    assert r["c"]["status"] == "consent"
    assert r["d"]["status"] == "unsupported"
    assert r["e"]["status"] == "skipped"
    assert r["f"]["status"] == "sensitive"
    assert not any(x["recommended"] for x in r.values())


def test_duplicate_and_repeated_fields():
    fields = [f("a", "College Name"), f("b", "College Name"), f("c", "Email", type="email"), f("d", "Confirm Email", type="email")]
    r = by_key(map_fields(fields, PROFILE, 5))
    assert r["a"]["value"] == "State University" and r["b"]["value"] == "City College"
    assert r["c"]["value"] == r["d"]["value"] == "jane@example.com"


def test_missing_candidate_info():
    r = by_key(map_fields([f("a", "Portfolio URL", type="url"), f("b", "Certifications")], PROFILE, 5))
    assert r["a"]["status"] == "missing_data" and r["a"]["value"] == ""
    assert r["b"]["status"] == "missing_data"


def test_already_populated_not_recommended():
    r = by_key(map_fields([f("a", "Current Location", current_value="Remote")], PROFILE, 5))
    assert r["a"]["status"] == "prefilled" and r["a"]["recommended"] is False


def test_select_option_matching():
    yoe = [{"value": "", "label": "Please select"}, {"value": "0-1", "label": "0-1 years"}, {"value": "3-5", "label": "3-5 years"}, {"value": "5+", "label": "5+ years"}]
    deg = [{"value": "", "label": "Select"}, {"value": "hs", "label": "High School"}, {"value": "bs", "label": "B.S."}]
    r = by_key(map_fields([f("a", "Years of Experience", tag="select", type="select", options=yoe),
                           f("b", "Degree", tag="select", type="select", options=deg),
                           f("c", "Country", tag="select", type="select", options=[{"value": "fr", "label": "France"}])], PROFILE, 5.9))
    assert r["a"]["value"] == "5+"
    assert r["b"]["value"] == "bs"
    assert r["c"]["status"] in ("missing_data", "unmatched")


def test_question_detection_and_maxlength():
    r = by_key(map_fields([f("a", "Why do you want to work at Northwind Labs?", tag="textarea", type="textarea"),
                           f("b", "First name", maxlength=2)], PROFILE, 5))
    assert r["a"]["status"] == "question"
    assert r["b"]["value"] == "Ja" and r["b"]["level"] != "high"


def test_unsupported_input_types_ignored_gracefully(client, seeded):
    body = {"fields": [{"key": "0|f1", "tag": "input", "type": "color", "label": "Pick a colour"},
                       {"key": "0|f2", "tag": "input", "type": "date", "label": "Start date"},
                       {"key": "0|f3", "tag": "input", "type": "email", "label": "Email"}]}
    r = client.post("/api/form/map", headers=hdr(seeded), json=body)
    assert r.status_code == 200
    res = by_key(r.json()["fields"])
    assert res["0|f1"]["status"] == "unmatched"
    assert res["0|f2"]["status"] != "proposed" or res["0|f2"]["level"] == "low"
    assert res["0|f3"]["value"] == "jane.doe@example.com"


def test_form_map_endpoint_empty_profile(client, user):
    r = client.post("/api/form/map", headers=hdr(user), json={"fields": [{"key": "0|f1", "label": "Email", "type": "email"}]})
    assert r.status_code == 200
    body = r.json()
    assert body["has_profile"] is False and body["fields"][0]["status"] == "missing_data"


def test_form_map_validation(client, user):
    assert client.post("/api/form/map", headers=hdr(user), json={"fields": [{"label": "no key"}]}).status_code == 422
    assert client.post("/api/form/map", headers=hdr(user), json={"fields": [{"key": "k", "label": "x"}] * 301}).status_code == 422
    assert client.post("/api/form/relevant-data", headers=hdr(user), json={"fields": []}).status_code == 200
