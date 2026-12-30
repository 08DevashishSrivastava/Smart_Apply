"""Text cleaning and normalisation utilities."""
from __future__ import annotations

import re
import unicodedata


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

_PROTECTED_PATTERNS: list[re.Pattern] = [
    re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}"),   # emails
    re.compile(r"https?://[^\s]+"),                                        # http URLs
    re.compile(r"www\.[^\s]+"),                                            # www URLs
    re.compile(
        r"(?:\+?\d[\d\s\-().]{7,}\d)"                                     # phone numbers
    ),
]


def _protect_tokens(text: str) -> tuple[str, dict[str, str]]:
    """Replace protected tokens (emails, URLs, phones) with unique placeholders."""
    placeholders: dict[str, str] = {}
    counter = [0]

    def _make_replace():
        def _replace(m: re.Match) -> str:
            token = m.group(0)
            key = f"__PROTECTED_{counter[0]}__"
            placeholders[key] = token
            counter[0] += 1
            return key
        return _replace

    for pattern in _PROTECTED_PATTERNS:
        text = pattern.sub(_make_replace(), text)
    return text, placeholders


def _restore_tokens(text: str, placeholders: dict[str, str]) -> str:
    """Restore protected tokens from their placeholders."""
    for key, value in placeholders.items():
        text = text.replace(key, value)
    return text


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def clean_text(raw_text: str) -> str:
    """
    Clean and normalise resume text while preserving semantic content.

    Steps applied:
    1. Unicode normalisation (NFKC) — collapses ligatures, widens chars, etc.
    2. Protect emails, URLs, phone numbers from being mangled.
    3. Strip non-printable / control characters (keep newlines, tabs).
    4. Normalise Windows line endings → Unix.
    5. Collapse runs of blank lines to at most one blank line.
    6. Strip excessive leading/trailing whitespace per line.
    7. Collapse runs of spaces / tabs within a line to a single space.
    8. Restore protected tokens.
    9. Final strip.

    Args:
        raw_text: Raw extracted text from PDF or DOCX.

    Returns:
        Cleaned, normalised text.
    """
    if not raw_text or not raw_text.strip():
        return ""

    # 1. Unicode NFKC normalisation
    text = unicodedata.normalize("NFKC", raw_text)

    # 2. Protect special tokens
    text, placeholders = _protect_tokens(text)

    # 3. Remove non-printable control characters (keep \n, \r, \t)
    text = re.sub(r"[^\x09\x0A\x0D\x20-\x7E\u00A0-\uFFFF]", " ", text)

    # 4. Normalise line endings
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    # 5. Strip each line and collapse inline whitespace
    lines: list[str] = []
    for line in text.split("\n"):
        cleaned_line = re.sub(r"[ \t]+", " ", line).strip()
        lines.append(cleaned_line)

    # 6. Collapse runs of more than 2 consecutive blank lines into 1
    cleaned_lines: list[str] = []
    blank_count = 0
    for line in lines:
        if line == "":
            blank_count += 1
            if blank_count <= 1:
                cleaned_lines.append(line)
        else:
            blank_count = 0
            cleaned_lines.append(line)

    text = "\n".join(cleaned_lines)

    # 7. Restore protected tokens
    text = _restore_tokens(text, placeholders)

    return text.strip()


def normalize_section_heading(heading: str) -> str:
    """Lowercase and strip punctuation from a candidate section heading for comparison."""
    heading = heading.lower()
    heading = re.sub(r"[^\w\s]", "", heading)
    return heading.strip()
