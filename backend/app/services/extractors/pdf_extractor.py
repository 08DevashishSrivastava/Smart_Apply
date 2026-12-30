"""PDF text extraction using pypdf."""
from __future__ import annotations

import io
from typing import Optional

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.core.logging import get_logger

logger = get_logger(__name__)


def extract_text_from_pdf(file_bytes: bytes, file_name: str = "resume.pdf") -> str:
    """
    Extract plain text from a PDF file.

    Args:
        file_bytes: Raw bytes of the PDF file.
        file_name: Original file name for logging purposes.

    Returns:
        Extracted text as a string.

    Raises:
        ValueError: When file is empty, corrupted, password-protected, or
                    no readable text could be extracted (e.g. scanned PDFs).
    """
    if not file_bytes:
        raise ValueError("PDF file is empty.")

    try:
        reader = PdfReader(io.BytesIO(file_bytes))
    except PdfReadError as exc:
        logger.warning("Corrupted or unreadable PDF: %s — %s", file_name, exc)
        raise ValueError(
            f"The PDF file appears to be corrupted or cannot be read: {exc}"
        ) from exc
    except Exception as exc:
        logger.warning("Unexpected error opening PDF: %s — %s", file_name, exc)
        raise ValueError(f"Failed to open PDF file: {exc}") from exc

    if reader.is_encrypted:
        logger.warning("Encrypted PDF submitted: %s", file_name)
        raise ValueError(
            "The PDF file is password-protected. Please upload an unencrypted resume."
        )

    pages = reader.pages
    if not pages:
        raise ValueError("The PDF file contains no pages.")

    extracted_parts: list[str] = []
    annotation_uris: list[str] = []
    for i, page in enumerate(pages):
        try:
            page_text: Optional[str] = page.extract_text()
            if page_text:
                extracted_parts.append(page_text)
        except Exception as exc:
            logger.debug("Could not extract text from page %d: %s", i + 1, exc)
            continue
        annotation_uris.extend(_extract_page_uris(page))

    combined = "\n".join(extracted_parts).strip()

    if not combined:
        raise ValueError(
            "No readable text could be extracted from this PDF. "
            "The file may contain only scanned images. "
            "Please upload a text-based PDF or a DOCX file."
        )

    # Append embedded PDF hyperlink annotations not already present in text
    missing_uris = [u for u in dict.fromkeys(annotation_uris) if u not in combined]
    if missing_uris:
        combined = combined + "\n" + "\n".join(missing_uris)

    return combined


def _extract_page_uris(page: object) -> list[str]:
    """Extract http(s) URI targets from PDF page link annotations."""
    uris: list[str] = []
    try:
        annots = page.get("/Annots")  # type: ignore[attr-defined]
        if not annots:
            return uris
        if hasattr(annots, "get_object"):
            annots = annots.get_object()
        for annot in annots:
            obj = annot.get_object() if hasattr(annot, "get_object") else annot
            action = obj.get("/A") if hasattr(obj, "get") else None
            if action is None:
                continue
            if hasattr(action, "get_object"):
                action = action.get_object()
            uri = action.get("/URI") if hasattr(action, "get") else None
            if isinstance(uri, str) and uri.startswith(("http://", "https://")):
                uris.append(uri.strip())
    except Exception:
        pass
    return uris
