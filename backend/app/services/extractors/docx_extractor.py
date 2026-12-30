"""DOCX text extraction using python-docx."""
from __future__ import annotations

import io

import docx

from app.core.logging import get_logger

logger = get_logger(__name__)


def _extract_table_text(table) -> str:
    """Extract text from a docx table, joining cells with tabs and rows with newlines."""
    rows: list[str] = []
    for row in table.rows:
        cells = [cell.text.strip() for cell in row.cells]
        row_text = "\t".join(cells)
        if row_text.strip():
            rows.append(row_text)
    return "\n".join(rows)


def extract_text_from_docx(file_bytes: bytes, file_name: str = "resume.docx") -> str:
    """
    Extract plain text from a DOCX file.

    Uses the standard python-docx paragraph API to iterate over all paragraphs
    (including headings, which are styled paragraphs) and tables, preserving
    the logical reading order.

    Args:
        file_bytes: Raw bytes of the DOCX file.
        file_name: Original file name for logging purposes.

    Returns:
        Extracted text as a string.

    Raises:
        ValueError: When the file is empty, cannot be opened as a DOCX,
                    or contains no readable content.
    """
    if not file_bytes:
        raise ValueError("DOCX file is empty.")

    try:
        document = docx.Document(io.BytesIO(file_bytes))
    except Exception as exc:
        logger.warning("Failed to open DOCX file: %s — %s", file_name, exc)
        raise ValueError(
            f"The file does not appear to be a valid DOCX document: {exc}"
        ) from exc

    parts: list[str] = []

    # Collect paragraphs in document order via the standard API.
    # document.paragraphs includes both regular paragraphs and heading-styled paragraphs.
    for para in document.paragraphs:
        text = para.text.strip()
        if text:
            parts.append(text)

    # Append table content after the main body paragraphs.
    for table in document.tables:
        table_text = _extract_table_text(table)
        if table_text.strip():
            parts.append(table_text)

    combined = "\n".join(parts).strip()

    if not combined:
        raise ValueError(
            "No readable text could be extracted from this DOCX file. "
            "The document may be empty or contain only images/shapes."
        )

    return combined
