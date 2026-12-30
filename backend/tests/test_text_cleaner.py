"""Unit tests for text_cleaner service."""
from app.services.text_cleaner import clean_text


def test_clean_text_removes_extra_whitespace():
    raw = "Hello    World\n\n\n\n\nEnd"
    result = clean_text(raw)
    assert "    " not in result
    # At most one blank line between paragraphs
    assert "\n\n\n" not in result


def test_clean_text_preserves_email():
    raw = "Contact: john@example.com for more info"
    result = clean_text(raw)
    assert "john@example.com" in result


def test_clean_text_preserves_url():
    raw = "Portfolio: https://myportfolio.dev/projects"
    result = clean_text(raw)
    assert "https://myportfolio.dev/projects" in result


def test_clean_text_preserves_phone():
    raw = "Phone: +1-555-000-1234"
    result = clean_text(raw)
    assert "+1-555-000-1234" in result


def test_clean_text_empty_returns_empty():
    assert clean_text("") == ""
    assert clean_text("   \n\n  ") == ""


def test_clean_text_normalises_line_endings():
    raw = "Line 1\r\nLine 2\rLine 3"
    result = clean_text(raw)
    assert "\r" not in result
    assert "Line 1" in result
    assert "Line 2" in result
    assert "Line 3" in result
