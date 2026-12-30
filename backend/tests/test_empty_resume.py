"""Test 4 — Empty resume files should be handled cleanly."""
import io


def test_empty_pdf_handled_gracefully(client, empty_pdf_bytes):
    """An empty (no-text) PDF should return a clear error, not crash."""
    response = client.post(
        "/resume/upload",
        files={"file": ("empty.pdf", io.BytesIO(empty_pdf_bytes), "application/pdf")},
    )
    assert response.status_code == 400
    data = response.json()
    assert data["error"] == "RESUME_PROCESSING_FAILED"
    assert "message" in data


def test_zero_byte_pdf_rejected(client):
    """A zero-byte file should return a processing error."""
    response = client.post(
        "/resume/upload",
        files={"file": ("zero.pdf", io.BytesIO(b""), "application/pdf")},
    )
    assert response.status_code == 400
    data = response.json()
    assert data["error"] == "RESUME_PROCESSING_FAILED"


def test_corrupt_pdf_rejected(client):
    """Corrupt PDF bytes should return a processing error."""
    response = client.post(
        "/resume/upload",
        files={"file": ("corrupt.pdf", io.BytesIO(b"this is not a pdf"), "application/pdf")},
    )
    assert response.status_code == 400
    assert response.json()["error"] == "RESUME_PROCESSING_FAILED"
