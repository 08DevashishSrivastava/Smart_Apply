"""Test 3 — Invalid file types should be rejected."""
import io


def test_exe_file_rejected(client):
    """Uploading an .exe file should return 400."""
    response = client.post(
        "/resume/upload",
        files={"file": ("malware.exe", io.BytesIO(b"MZ\x00\x00fake exe content"), "application/octet-stream")},
    )
    assert response.status_code == 400
    data = response.json()
    assert data["error"] == "INVALID_FILE_TYPE"


def test_txt_file_rejected(client):
    """Plain text files should be rejected."""
    response = client.post(
        "/resume/upload",
        files={"file": ("resume.txt", io.BytesIO(b"This is a text resume"), "text/plain")},
    )
    assert response.status_code == 400
    data = response.json()
    assert data["error"] == "INVALID_FILE_TYPE"


def test_image_file_rejected(client):
    """Image files should be rejected."""
    response = client.post(
        "/resume/upload",
        files={"file": ("photo.jpg", io.BytesIO(b"\xff\xd8\xff fake jpeg"), "image/jpeg")},
    )
    assert response.status_code == 400
    assert response.json()["error"] == "INVALID_FILE_TYPE"


def test_oversized_file_rejected(client):
    """Files exceeding MAX_FILE_SIZE_MB (10 MB) should be rejected."""
    big_content = b"A" * (11 * 1024 * 1024)  # 11 MB
    response = client.post(
        "/resume/upload",
        files={"file": ("big.pdf", io.BytesIO(big_content), "application/pdf")},
    )
    assert response.status_code == 400
    assert response.json()["error"] == "FILE_SIZE_EXCEEDED"
