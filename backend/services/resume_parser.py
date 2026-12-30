import io
import re
import unicodedata
import zipfile

from fastapi import HTTPException

ALLOWED = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
}


def safe_filename(name: str) -> str:
    base = (name or "resume").replace("\\", "/").split("/")[-1]
    base = unicodedata.normalize("NFKD", base)
    base = re.sub(r"[^A-Za-z0-9._ -]", "_", base).strip(" .")
    return (base or "resume")[:120]


def detect_kind(filename: str, data: bytes) -> str:
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""
    if ext not in ALLOWED:
        raise HTTPException(status_code=415, detail="Unsupported file type. Upload a PDF, DOCX or TXT resume.")
    if ext == ".pdf" and not data.startswith(b"%PDF-"):
        raise HTTPException(status_code=415, detail="File content is not a valid PDF.")
    if ext == ".docx":
        if not data.startswith(b"PK"):
            raise HTTPException(status_code=415, detail="File content is not a valid DOCX document.")
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = zf.namelist()
                if "word/document.xml" not in names:
                    raise HTTPException(status_code=415, detail="File content is not a valid DOCX document.")
                if sum(i.file_size for i in zf.infolist()) > 60 * 1024 * 1024:
                    raise HTTPException(status_code=415, detail="DOCX expands to an unsafe size.")
        except zipfile.BadZipFile:
            raise HTTPException(status_code=415, detail="File content is not a valid DOCX document.")
    if ext == ".txt":
        if b"\x00" in data[:4096]:
            raise HTTPException(status_code=415, detail="Text file contains binary content.")
    return ext


def _pdf_text(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise HTTPException(status_code=422, detail="Encrypted PDFs cannot be parsed. Remove the password and retry.")
    pages = reader.pages[:15]
    return "\n".join((p.extract_text() or "") for p in pages)


def _docx_text(data: bytes) -> str:
    import docx

    d = docx.Document(io.BytesIO(data))
    lines = [p.text for p in d.paragraphs]
    for table in d.tables:
        for row in table.rows:
            lines.append(" | ".join(c.text for c in row.cells))
    return "\n".join(lines)


def normalize_text(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "")
    text = text.replace("\u2022", "\n- ").replace("\uf0b7", "\n- ").replace("\u25cf", "\n- ")
    text = re.sub(r"[ \t\u00a0]+", " ", text)
    text = re.sub(r"\n\s*\n\s*\n+", "\n\n", text)
    return "\n".join(line.strip() for line in text.splitlines()).strip()


def extract_text(filename: str, data: bytes) -> str:
    kind = detect_kind(filename, data)
    try:
        if kind == ".pdf":
            raw = _pdf_text(data)
        elif kind == ".docx":
            raw = _docx_text(data)
        else:
            raw = data.decode("utf-8", errors="replace")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=422, detail="Could not read this resume. The file may be corrupted.")
    text = normalize_text(raw)
    if len(text) < 80:
        raise HTTPException(status_code=422, detail="No readable text found in this resume. Scanned/image PDFs are not supported.")
    return text[:60000]
