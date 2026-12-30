# SmartApply AI — Intelligent Job Application & Resume Assistant

> **AI-powered Chrome Extension** that intelligently fills job application forms using information extracted from your resume.

The complete application features: a modular FastAPI backend, persistent **MySQL database** managed via **phpMyAdmin**, Alembic migrations, a deterministic PDF/DOCX resume parsing pipeline, and a Manifest V3 Chrome Extension that communicates with the backend.

---

## Architecture

```
User
  │
  ▼
Chrome Extension (Manifest V3 Popup with Tab Persistence)
  │  POST /resume/upload
  │  GET  /profile
  ▼
FastAPI Backend  ←──  CORS
  │
  ├── API Layer       (app/api/v1/endpoints/)
  ├── Service Layer   (app/services/)
  │    ├── PDF Extractor
  │    ├── DOCX Extractor
  │    ├── Text Cleaner
  │    ├── Section Detector
  │    ├── Profile Extractor
  │    └── Resume Service (orchestrator)
  ├── Schema Layer    (app/schemas/)
  └── Database Layer  (app/db/ — SQLAlchemy 2.0 + Alembic + PyMySQL)
        │
        ▼
      MySQL 8.0+ (Managed via phpMyAdmin)
```

---

## Tech Stack

| Layer           | Technology                              |
|-----------------|-----------------------------------------|
| Backend         | Python 3.10+, FastAPI, Uvicorn          |
| Validation      | Pydantic v2, pydantic-settings          |
| Database ORM    | SQLAlchemy 2.0 (PyMySQL driver)         |
| Migrations      | Alembic                                 |
| Database        | MySQL 8.0+ / MariaDB (via phpMyAdmin)   |
| PDF Parsing     | pypdf                                   |
| DOCX Parsing    | python-docx                             |
| Generative AI   | OpenAI (gpt-4o-mini), Grounding Engine  |
| Semantic Search | FastEmbed / Sentence-Transformers       |
| Extension       | Chrome Manifest V3, Vanilla JS/CSS      |
| Testing         | pytest, httpx, reportlab                |


---

## Folder Structure

```
smartapply-ai/
├── backend/
│   ├── app/
│   │   ├── main.py                    # FastAPI app factory
│   │   ├── core/
│   │   │   ├── config.py              # Settings via pydantic-settings
│   │   │   ├── logging.py             # Structured logging setup
│   │   │   └── exceptions.py          # Custom exception classes
│   │   ├── db/
│   │   │   ├── database.py            # Engine, session, Base
│   │   │   └── models/                # SQLAlchemy ORM models
│   │   ├── schemas/                   # Pydantic API contracts
│   │   ├── ai/                        # Phase 4 Generative AI Layer
│   │   │   ├── providers/             # LLM provider abstraction (OpenAI)
│   │   │   ├── prompts/               # Grounded prompt templates
│   │   │   ├── classifier.py          # Question classification
│   │   │   ├── context_builder.py     # Relevant profile context assembly
│   │   │   ├── grounding.py           # Hallucination & claim validator
│   │   │   └── answer_generator.py    # Orchestration service
│   │   ├── services/
│   │   │   ├── extractors/            # PDF and DOCX extractors
│   │   │   ├── text_cleaner.py        # Normalisation pipeline
│   │   │   ├── section_detector.py    # Rule-based heading detection
│   │   │   ├── profile_extractor.py   # Conservative field extraction
│   │   │   ├── embedding_service.py   # Semantic embedding provider
│   │   │   ├── matching_service.py    # Hybrid match & scoring engine
│   │   │   └── resume_service.py      # Orchestration entrypoint
│   │   └── api/v1/endpoints/          # Route handlers (resume, profile, job, form, ai)
│   ├── tests/                         # Full pytest suite (157+ tests)
│   ├── alembic/                       # Migration scripts
│   ├── alembic.ini
│   ├── requirements.txt
│   └── .env.example
├── extension/
│   ├── manifest.json                  # Manifest V3
│   ├── popup/                         # HTML + CSS + JS popup UI
│   ├── scripts/api.js                 # HTTP helpers
│   └── assets/                        # Extension icons
├── README.md
└── .gitignore
```

---

## Backend Setup

### 1. Prerequisites

- Python 3.10+
- MySQL 8.0+ / MariaDB 10.5+ (e.g., via XAMPP, WampServer, Docker, or native service)
- phpMyAdmin for database administration

### 2. Create a virtual environment

```powershell
# Windows PowerShell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
```

### 3. Install dependencies

```powershell
pip install -r requirements.txt
```

### 4. Configure environment

```powershell
# Copy example and fill in your values
copy .env.example .env
```

Edit `.env`:

```env
# Standard XAMPP / WampServer (root with no password):
DATABASE_URL=mysql+pymysql://root:@localhost:3306/smartapply_db

# If your MySQL root has a password:
# DATABASE_URL=mysql+pymysql://root:YOUR_PASSWORD@localhost:3306/smartapply_db

BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
ENVIRONMENT=development
LOG_LEVEL=INFO
ALLOWED_ORIGINS=["http://localhost:3000","chrome-extension://*"]
MAX_FILE_SIZE_MB=10
```

---

## MySQL & phpMyAdmin Setup

You have two canonical methods to initialize the MySQL database schema:

### Method A — Import via phpMyAdmin (Recommended GUI Workflow)

1. Open **phpMyAdmin** in your browser (typically `http://localhost/phpmyadmin/`).
2. Click **New** in the sidebar to create a database.
3. Set the database name to `smartapply_db` and collation to `utf8mb4_unicode_ci`, then click **Create**.
4. Select `smartapply_db` in the left sidebar.
5. Click the **Import** tab in the top navigation bar.
6. Click **Choose File** and select `database/smartapply_db.sql` from this repository.
7. Click **Import** (or **Go**) at the bottom.
8. All 12 tables, indexes, constraints, and the `alembic_version` synchronization record will be created immediately.

### Method B — Alembic Migrations

If you prefer command-line migrations after creating `smartapply_db` in phpMyAdmin:

```powershell
# From the backend/ directory with venv active
alembic upgrade head
```

To create a new migration after changing models:

```powershell
alembic revision --autogenerate -m "describe_your_change"
alembic upgrade head
```

> **Note on Schema Synchronization**: Both `database/smartapply_db.sql` and `alembic upgrade head` produce the exact same schema. The SQL dump includes the `alembic_version` row (`003`) so that importing via phpMyAdmin keeps Alembic in sync with future migrations without drift.

---

## Running FastAPI

```powershell
# From the backend/ directory
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Swagger UI: [http://localhost:8000/docs](http://localhost:8000/docs)

ReDoc: [http://localhost:8000/redoc](http://localhost:8000/redoc)

---

## Available API Endpoints

| Method | Endpoint          | Description                         |
|--------|-------------------|-------------------------------------|
| GET    | `/health`         | Liveness check → `{"status":"ok"}`  |
| POST   | `/resume/upload`  | Upload PDF or DOCX resume           |
| GET    | `/profile`        | Retrieve structured candidate profile |

### POST `/resume/upload`

```bash
curl -X POST http://localhost:8000/resume/upload \
  -F "file=@/path/to/resume.pdf"
```

Response:
```json
{
  "message": "Resume processed successfully",
  "resume_id": 1,
  "user_id": 1,
  "profile": {
    "personal_information": { "name": "...", "email": "...", "phone": "..." },
    "skills": [{ "skill_name": "Python", "source": "resume_parser" }],
    "experience": [],
    "education": [],
    "projects": [],
    "certifications": [],
    "links": []
  }
}
```

### Error Response Format

```json
{
  "error": "INVALID_FILE_TYPE",
  "message": "File extension '.exe' is not supported.",
  "details": null
}
```

---

## Running Tests

```powershell
# From the backend/ directory with venv active
pytest -v
```

Tests use an in-memory SQLite database and auto-generate synthetic PDF/DOCX fixtures.

To run a specific test file:
```powershell
pytest tests/test_pdf_upload.py -v
pytest tests/test_section_detector.py -v
```

---

## Loading the Chrome Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select the `extension/` folder from this repository
5. The **SmartApply AI** extension will appear in your toolbar

> **Note**: The extension communicates with `http://localhost:8000`. Make sure FastAPI is running before using the extension.

---

## Environment Variables Reference

| Variable             | Default                                                    | Description                          |
|----------------------|------------------------------------------------------------|--------------------------------------|
| `DATABASE_URL`       | `mysql+pymysql://root:@localhost:3306/smartapply_db`       | Database connection string (MySQL)   |
| `BACKEND_HOST`       | `0.0.0.0`                        | Server bind address                  |
| `BACKEND_PORT`       | `8000`                           | Server port                          |
| `ENVIRONMENT`        | `development`                    | `development` / `test` / `production`|
| `LOG_LEVEL`          | `INFO`                           | Logging verbosity                    |
| `ALLOWED_ORIGINS`    | `["*"]`                          | CORS allowed origins (JSON array)    |
| `MAX_FILE_SIZE_MB`   | `10`                             | Maximum upload size in MB            |
| `LLM_PROVIDER`       | `openai`                         | Generative AI provider               |
| `OPENAI_API_KEY`     | `""`                             | OpenAI API key (from platform.openai)|
| `OPENAI_MODEL`       | `gpt-4o-mini`                    | Model for answer generation          |
| `LLM_MAX_TOKENS`     | `500`                            | Maximum token response length        |
| `LLM_TIMEOUT_SECONDS`| `30`                             | Upstream LLM request timeout (sec)   |

---

## Phase 4 — Generative AI Application Answers

Phase 4 introduces an evidence-grounded generative AI engine that helps candidates answer job application questions. Unlike generic LLM tools that fabricate qualifications, SmartApply AI enforces strict grounding in the candidate's verified profile.

### Key Capabilities

- **Strict Grounding & Hallucination Prevention**: The engine refuses to claim skills, job titles, companies, or certifications absent from the candidate profile.
- **Deterministic Claim Verification**: Post-generation heuristic validation extracts technology names, years of experience, and metric claims to cross-verify against profile evidence.
- **Automatic Stricter Re-prompting**: If unsupported claims are detected on the first generation pass, the system automatically triggers a second pass with heightened grounding constraints.
- **Question Classification**: Heuristically classifies queries into `motivation`, `experience`, `technical`, `project`, `behavioral`, or `general` to curate targeted context blocks.
- **Injectable LLM Providers**: Clean `LLMProvider` interface allowing seamless swapping between OpenAI, mock testing providers, or future LLM backends.
- **Extension UI Integration**: Dedicated "Generate Answer" tab in Chrome Extension with tone selection, word limit, one-click JD sync, and copy-to-clipboard.

### Endpoint: POST /api/v1/ai/application-answer

#### Request Body
```json
{
  "question": "Describe your experience building backend services with FastAPI.",
  "job_description": "We are seeking a Senior Backend Engineer proficient in Python and FastAPI...",
  "tone": "professional",
  "max_words": 120,
  "company_name": "Acme Corp",
  "job_title": "Senior Backend Engineer"
}
```

#### Response Body
```json
{
  "answer": "At Tech Corp, I developed high-throughput REST APIs using Python and FastAPI, improving request latency by 40%...",
  "question_type": "technical",
  "grounded": true,
  "confidence": 0.95,
  "evidence_used": ["FastAPI", "Python", "Tech Corp"],
  "warnings": []
}
```

### Running Generative AI Tests

Unit and integration tests for Phase 4 use a `MockLLMProvider` dependency injection to test all error modes and grounding paths without making live network calls or consuming tokens:

```powershell
# Run Phase 4 AI tests
pytest tests/test_ai_answer.py -v

# Run entire backend suite (157+ tests)
pytest -v
```


---

## Phase 1 Limitations

These are **intentional** Phase 1 constraints — not bugs:

1. **No Authentication** — A single default development user (`default@smartapply.local`) handles all requests. All uploaded resumes overwrite the same user's profile.
2. **Rule-based Extraction** — Section detection and field extraction use regex patterns. Complex resume layouts may yield partial results.
3. **No OCR** — Scanned PDFs (image-only) will return a clear error message. Upload text-based PDFs or DOCX files.
4. **No Autofill** — The extension displays the profile only. Form filling belongs to Phase 2.
5. **No Duplicate Detection** — Uploading a second resume replaces the first profile.
6. **Local Only** — The extension is hard-coded to `localhost:8000`. Production hosting is Phase 3.

---

## Phase 2 Roadmap

- [ ] JWT/OAuth authentication with per-user profiles
- [ ] LLM-based intelligent field extraction for complex resume formats
- [ ] Job description parsing and semantic matching
- [ ] Chrome Extension content scripts for DOM-based form autofill
- [ ] Eligibility scoring and tailored answer generation
- [ ] Resume version history

---

## Security Notes

- File type validation by both extension and MIME type
- File size capped at `MAX_FILE_SIZE_MB`
- Uploaded files are processed in-memory — never written to disk
- Secrets are environment-variable only — never hardcoded
- Internal Python tracebacks are never exposed in API responses
- Resume text content is not logged

---

## Development Commands Quick Reference

```powershell
# Activate venv (Windows)
.\venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Run migrations
alembic upgrade head

# Start server
uvicorn app.main:app --reload

# Run all tests
pytest -v

# Run specific test
pytest tests/test_pdf_upload.py -v -s
```
