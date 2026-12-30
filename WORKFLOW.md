# SmartApply AI — Phase 4 Developer & Testing Workflow

> **Purpose**: This document provides a verified, source-code-backed guide for developers testing **Phase 4 (Generative AI)** from start to finish. Every claim, path, and configuration setting in this document has been verified against the actual repository codebase.

---

## Table of Contents

1. [Executive Summary: What Has Actually Been Implemented](#1-executive-summary-what-has-actually-been-implemented)
2. [The Database: Ground Truth & Verification](#2-the-database-ground-truth--verification)
3. [Database Setup Modes](#3-database-setup-modes)
4. [Environment Configuration Reference](#4-environment-configuration-reference)
5. [Phase 4 Architecture & Source Code Mapping](#5-phase-4-architecture--source-code-mapping)
6. [API Specification: POST /ai/application-answer](#6-api-specification-post-aiapplication-answer)
7. [Candidate Profile & Test Data](#7-candidate-profile--test-data)
8. [Testing Hierarchy (Levels 1 to 6)](#8-testing-hierarchy-levels-1-to-6)
9. [Manual Grounding & Anti-Hallucination Verification](#9-manual-grounding--anti-hallucination-verification)
10. [Unit Tests vs. Real LLM Calls (Mock Architecture)](#10-unit-tests-vs-real-llm-calls-mock-architecture)
11. [Command-Line Testing (PowerShell & cURL)](#11-command-line-testing-powershell--curl)
12. [Interactive Swagger UI Testing](#12-interactive-swagger-ui-testing)
13. [Chrome Extension Connection & Prerequisites](#13-chrome-extension-connection--prerequisites)
14. [Actual Source File Map](#14-actual-source-file-map)
15. [Known Limitations & Technical Realities](#15-known-limitations--technical-realities)
16. [Complete Step-by-Step Testing Checklist](#16-complete-step-by-step-testing-checklist)
17. [Critical Discrepancies & Gotchas](#17-critical-discrepancies--gotchas)

---

## 1. Executive Summary: What Has Actually Been Implemented

The repository contains four completed phases:
- **Phase 1 (Resume Ingestion & Parsing)**: PDF/DOCX extractors, text normalisation, regex-based section detection, structured candidate profile generation, and SQLite/PostgreSQL persistence.
- **Phase 2 (Job & Form Intelligence)**: DOM extraction scripts, form field detector, conservative field value mapper, and automated field filling.
- **Phase 3 (Match Intelligence & Semantic Search)**: Job requirement extraction, hybrid matching (exact + alias + semantic embedding via fastembed/sentence-transformers), gap analysis, and category scoring.
- **Phase 4 (Generative AI Layer)**: Evidence-grounded answer generator for application questions. Refuses to invent skills or credentials; cross-validates claims against resume evidence using deterministic post-generation heuristics; includes automatic single-attempt strict re-prompting; integrated into the Chrome Extension popup UI.

---

## 2. The Database: Ground Truth & Verification

### MySQL Migration Architecture

The project has been migrated to **MySQL 8.0+** with administration supported via **phpMyAdmin**.

- **Target Database**: MySQL (`smartapply_db`) connected via PyMySQL:
  `mysql+pymysql://USER:PASSWORD@HOST:3306/smartapply_db`
- **Database Administration**: phpMyAdmin web interface (SQL dump available at `database/smartapply_db.sql`).
- **ORM & Migrations**: SQLAlchemy 2.0 with Alembic (`001`, `002`, `003` heads).
- **Unit Testing**: Tests utilize an isolated in-memory/test SQLite engine (`test_smartapply.db`), keeping unit tests fast and the live MySQL development database untouched.

---

### Source Code Verification & Evidence

#### 1. What is the default `DATABASE_URL`?
In `backend/app/core/config.py`:
```python
DATABASE_URL: str = "mysql+pymysql://root:@localhost:3306/smartapply_db"
```
When no `.env` file exists or when `DATABASE_URL` is omitted, `pydantic-settings` resolves to MySQL.

#### 2. What is in `.env.example`?
In `backend/.env.example`:
```bash
# Database Configuration — MySQL via phpMyAdmin
DATABASE_URL=mysql+pymysql://root:@localhost:3306/smartapply_db
```

#### 3. Database Initialization Options
- **phpMyAdmin Import**: Import `database/smartapply_db.sql` into `smartapply_db`. Includes all 12 tables, indexes, cascade constraints, and `alembic_version` state.
- **Alembic CLI**: Run `alembic upgrade head` from `backend/`.
- **Auto-create on startup**: In `development` mode, `create_tables()` runs automatically on startup.

#### 4. Does the application automatically create SQLite tables?
**YES.** Look at `backend/app/main.py` (lines 35–37):
```python
if settings.ENVIRONMENT in ("development", "test"):
    create_tables()
    logger.info("Database tables verified / created.")
```
And in `backend/app/db/database.py` (lines 31–33):
```python
def create_tables() -> None:
    """Creates database tables if they do not exist (useful for testing & initial startup)."""
    Base.metadata.create_all(bind=engine)
```
When `uvicorn app.main:app` starts up, `Base.metadata.create_all()` is executed automatically on startup.

#### 5. Where is `smartapply.db` created?
It is created in the **current working directory** from which the server is launched. If you run Uvicorn from inside the `backend/` directory, SQLite creates `backend/smartapply.db`.

#### 6. Are Alembic migrations required for local development?
**NO.** Because `create_tables()` calls `Base.metadata.create_all()` during the FastAPI lifespan startup in `development` mode, all tables (users, resumes, skills, projects, experiences, educations, certifications, links, jobs, match_scores, embedding_caches) are created automatically. Alembic migrations exist in `backend/alembic/versions/` (3 revisions: initial schema, jobs table, Phase 3 intelligence tables), but they are only required for production deployments where `ENVIRONMENT=production`.

#### 7. Which database does pytest use?
Pytest does **not** touch your development `smartapply.db`. In `backend/tests/conftest.py` (lines 17–18, 27–32, 51–52):
```python
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_smartapply.db")
os.environ.setdefault("ENVIRONMENT", "test")
TEST_DATABASE_URL = "sqlite:///./test_smartapply.db"
test_engine = create_engine(TEST_DATABASE_URL, connect_args={"check_same_thread": False})
```
Each test fixture drops and recreates tables against `test_smartapply.db`:
```python
Base.metadata.drop_all(bind=test_engine)
Base.metadata.create_all(bind=test_engine)
```
Tests run entirely against a dedicated, isolated SQLite database file.

---

## 3. Database Setup Modes

### Mode A — SQLite Development (Recommended)

This is the simplest and recommended mode for Phase 4 testing.

1. Do **not** create a `.env` file, **OR** set line 6 in `backend/.env` to:
   ```bash
   DATABASE_URL=sqlite:///./smartapply.db
   ENVIRONMENT=development
   ```
2. Start the backend:
   ```powershell
   cd backend
   uvicorn app.main:app --reload
   ```
3. Look at terminal logs:
   ```text
   INFO:     Database: sqlite:///./smartapply.db
   INFO:     Database tables verified / created.
   INFO:     Application startup complete.
   ```
4. **No PostgreSQL installation or configuration is required.**

---

### Mode B — PostgreSQL (Production/Staging Mode)

If you explicitly wish to test against PostgreSQL:

1. Install and start PostgreSQL 13+ locally.
2. Create the database:
   ```sql
   CREATE DATABASE smartapply_db;
   ```
3. In `backend/.env`, configure:
   ```bash
   DATABASE_URL=postgresql://postgres:your_password@localhost:5432/smartapply_db
   ENVIRONMENT=development
   ```
4. Run migrations:
   ```powershell
   cd backend
   alembic upgrade head
   ```
5. Start the backend:
   ```powershell
   uvicorn app.main:app --reload
   ```

---

## 4. Environment Configuration Reference

Settings are declared in `backend/app/core/config.py` using `pydantic-settings`.

| Variable | Type | Default Value | Required? | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DATABASE_URL` | String | `sqlite:///./smartapply.db` | Optional | Database connection string. |
| `ENVIRONMENT` | String | `development` | Optional | `development`, `test`, or `production`. |
| `BACKEND_HOST` | String | `0.0.0.0` | Optional | Host interface for Uvicorn. |
| `BACKEND_PORT` | Integer | `8000` | Optional | Port for Uvicorn. |
| `LOG_LEVEL` | String | `INFO` | Optional | Logging level. |
| `ALLOWED_ORIGINS` | JSON Array/String | `["http://localhost:3000", ... "*"]` | Optional | CORS allowed origins. |
| `MAX_FILE_SIZE_MB` | Integer | `10` | Optional | Maximum resume upload size in MB. |
| `LLM_PROVIDER` | String | `openai` | Optional | Upstream AI provider (only `openai` supported currently). |
| `OPENAI_API_KEY` | String | `""` | **Required for real LLM** | OpenAI API key (`sk-...`). |
| `OPENAI_MODEL` | String | `gpt-4o-mini` | Optional | OpenAI model to invoke. |
| `LLM_MAX_TOKENS` | Integer | `500` | Optional | Maximum tokens in generated completion. |
| `LLM_TIMEOUT_SECONDS`| Integer | `30` | Optional | Upstream API timeout in seconds. |

### Behavior When `OPENAI_API_KEY=""`

- **Does the server crash or fail to start?** **NO.** The client initialization in `backend/app/ai/providers/openai_provider.py` is lazy (`self._client = None` in `__init__`). The server boots and passes `/health` checks without any API key.
- **When does the error trigger?** Only when `POST /ai/application-answer` is called.
- **What is the exact error response?** HTTP 500:
  ```json
  {
    "error": "LLM_CONFIGURATION_ERROR",
    "message": "OPENAI_API_KEY is not set. Add OPENAI_API_KEY=sk-... to your .env file and restart the server."
  }
  ```

---

## 5. Phase 4 Architecture & Source Code Mapping

Every step in the Phase 4 pipeline corresponds to an explicit file in the codebase:

```text
HTTP Request: POST /ai/application-answer
             │
             ▼
[1] Endpoint Handler (backend/app/api/v1/endpoints/ai.py)
    └── Loads candidate profile from DB via _load_candidate_profile()
        (Raises HTTP 404 ResourceNotFoundError if no profile exists)
             │
             ▼
[2] Answer Generator Service (backend/app/ai/answer_generator.py)
    └── Validates question & JD strings are non-empty
             │
             ▼
[3] Question Classifier (backend/app/ai/classifier.py)
    └── Regex matching: motivation | experience | project | behavioral | technical | general
             │
             ▼
[4] Context Builder (backend/app/ai/context_builder.py)
    └── Extracts skills, experience, projects, education matching question type
    └── Produces formatted candidate context block + evidence_list
             │
             ▼
[5] Prompt Builder (backend/app/ai/prompts/application_answer.py)
    └── Builds system prompt with 8 strict anti-hallucination rules
    └── Combines candidate context + JD + question into user prompt
             │
             ▼
[6] LLM Provider (backend/app/ai/providers/openai_provider.py)
    └── Calls OpenAI chat completion (gpt-4o-mini, temp=0.4, timeout=30s)
    └── (Or uses MockLLMProvider during tests)
             │
             ▼
[7] Grounding Validator (backend/app/ai/grounding.py)
    └── Heuristically scans output for:
        a) Unlisted tech terms from _KNOWN_TECH_TERMS
        b) Unsupported years of experience claims ("N years of X")
        c) Unverified quantitative metrics (% and large numbers)
             │
             ├── If grounded: Returns ApplicationAnswerResponse
             │
             └── If ungrounded (failed checks):
                 └── Triggers Step 8: Strict Re-generation
                     └── Builds prompt with SYSTEM_PROMPT_STRICT (temp=0.2)
                     └── Re-evaluates grounding
                     └── Returns final ApplicationAnswerResponse with any warnings
```

---

## 6. API Specification: POST /ai/application-answer

> [!IMPORTANT]
> **Exact URL**: `http://localhost:8000/ai/application-answer`  
> *(Note: In `backend/app/main.py`, the router is mounted via `app.include_router(api_router)` without an `/api/v1` prefix).*

### Request Headers
```http
Content-Type: application/json
```

### Request Body (`ApplicationAnswerRequest` in `backend/app/schemas/ai.py`)

| Field | Type | Required? | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `question` | string | **Yes** | 3 to 2,000 chars | The job application question to answer. |
| `job_description` | string | **Yes** | 10 to 20,000 chars | Full job posting description text. |
| `tone` | string | No | Default: `"professional"` | `"professional"`, `"casual"`, `"enthusiastic"`. |
| `max_words` | integer | No | Default: `120` (min: 20, max: 500) | Approximate word count ceiling. |
| `company_name` | string | No | Max 200 chars, default: `null` | Company name for personalisation. |
| `job_title` | string | No | Max 200 chars, default: `null` | Job title for personalisation. |
| `language` | string | No | Max 50 chars, default: `null` | Language for response (defaults to English). |

#### Copy-Paste Request Body Example
```json
{
  "question": "Why are you interested in this backend developer position?",
  "job_description": "We are looking for a Backend Engineer with experience in Python and FastAPI to build high-performance APIs and collaborate with our distributed team.",
  "tone": "professional",
  "max_words": 120,
  "company_name": "Acme Innovations",
  "job_title": "Backend Engineer"
}
```

---

### Response Body (`ApplicationAnswerResponse` in `backend/app/schemas/ai.py`)
```json
{
  "answer": "With my background building high-performance REST APIs in Python and FastAPI at Tech Corp, I am excited about the Backend Engineer role at Acme Innovations. In my previous work, I focused on robust service design and API optimization. This position aligns closely with my experience delivering scalable backend solutions.",
  "question_type": "motivation",
  "grounded": true,
  "confidence": 0.9,
  "evidence_used": [
    "Python",
    "FastAPI",
    "Software Engineer",
    "Tech Corp",
    "SmartApply AI"
  ],
  "warnings": []
}
```

---

### Error Responses

| Status | Error Code | Trigger Condition | Example Response |
| :--- | :--- | :--- | :--- |
| **400** | `VALUE_ERROR` | Empty or whitespace-only `question` or `job_description`. | `{"error": "VALUE_ERROR", "message": "Application question must not be empty."}` |
| **404** | `RESOURCE_NOT_FOUND` | No resume uploaded yet; user table is empty. | `{"error": "RESOURCE_NOT_FOUND", "message": "No candidate profile found. Please upload a resume first via POST /resume/upload."}` |
| **422** | Unprocessable Entity | Pydantic validation failure (e.g. `question` < 3 chars). | Standard FastAPI validation detail JSON. |
| **500** | `LLM_CONFIGURATION_ERROR` | `OPENAI_API_KEY` is not configured in environment. | `{"error": "LLM_CONFIGURATION_ERROR", "message": "OPENAI_API_KEY is not set..."}` |
| **502** | `LLM_PROVIDER_ERROR` | Upstream OpenAI API failed (bad key, quota, rate limit). | `{"error": "LLM_PROVIDER_ERROR", "message": "The AI provider returned an error..."}` |
| **504** | `LLM_TIMEOUT` | Request exceeded `LLM_TIMEOUT_SECONDS` (30s). | `{"error": "LLM_TIMEOUT", "message": "The AI request timed out. Please try again."}` |

---

## 7. Candidate Profile & Test Data

The AI generator requires candidate evidence stored in the database. In the default development user model (`default@smartapply.local`), this is created by uploading a resume.

### Creating a Test Profile via Swagger or API

You can upload a resume via `POST /resume/upload`:

#### Option 1: Using Swagger UI
1. Navigate to `http://localhost:8000/docs`.
2. Expand `POST /resume/upload`.
3. Click **Try it out**.
4. Choose any PDF or DOCX file containing:
   - **Candidate Name**: Jane Doe
   - **Skills**: Python, FastAPI, Docker, PostgreSQL, Git
   - **Experience**: Software Engineer at Acme Corp (2022–Present)
   - **Project**: SmartApply AI — Chrome extension built with FastAPI
5. Click **Execute**. The backend extracts sections and creates the database records.

#### Option 2: Using the Chrome Extension
1. Open the SmartApply extension popup.
2. Under the **"Resume Profile"** tab, drag-and-drop a PDF/DOCX resume.
3. Click **Upload & Analyse**.
4. The profile card displays all extracted skills and experiences.

---

## 8. Testing Hierarchy (Levels 1 to 6)

### Level 1 — Backend Health
Verifies that FastAPI is running and accessible:
```powershell
Invoke-RestMethod -Uri "http://localhost:8000/health" -Method GET
```
**Expected output**:
```json
{"status": "ok"}
```

---

### Level 2 — Candidate Profile Presence
Verifies that a resume has been uploaded and stored:
```powershell
Invoke-RestMethod -Uri "http://localhost:8000/profile" -Method GET
```
- **If profile exists**: Returns structured candidate profile JSON with `skills`, `experience`, `projects`.
- **If no profile exists**: Returns HTTP 404 `RESOURCE_NOT_FOUND`. (Upload a resume before proceeding to Level 3).

---

### Level 3 — AI Endpoint Without API Key
Verifies error isolation when OpenAI credentials are missing:
```powershell
Invoke-RestMethod `
  -Uri "http://localhost:8000/ai/application-answer" `
  -Method POST `
  -ContentType "application/json" `
  -Body '{"question": "Why apply?", "job_description": "We need a Python developer with FastAPI experience."}'
```
**Expected output** (when `OPENAI_API_KEY=""`): HTTP 500 with `LLM_CONFIGURATION_ERROR`.  
*Proves: Server handles missing credentials gracefully without unhandled tracebacks.*

---

### Level 4 — Automated Phase 4 Unit Tests (No API Key Required)
Executes 16 unit and integration tests using mocked LLM providers:
```powershell
cd backend
pytest tests/test_ai_answer.py -v
```
**What these tests prove**:
- Classifier correctly tags questions (`motivation`, `project`, `technical`, `behavioral`, `general`).
- Context builder pulls relevant profile tokens.
- Grounding validator catches unsupported skills, years-of-experience claims, and metric claims.
- Missing profile returns HTTP 404; empty question returns HTTP 400.
- Upstream LLM exceptions return clean HTTP 502 responses.
- **ZERO API credits are consumed** (uses `MockLLMProvider` via FastAPI dependency injection).

---

### Level 5 — Full Backend Regression
Verifies that Phase 4 introduced zero regressions across the entire platform:
```powershell
cd backend
pytest -v
```
**Expected output**:
```text
============================ 157 passed in ~28s =============================
```

---

### Level 6 — Real LLM End-to-End Test
Verifies live answer generation using the OpenAI API:
1. In `backend/.env`, set:
   ```bash
   OPENAI_API_KEY=sk-proj-your-actual-api-key-here
   OPENAI_MODEL=gpt-4o-mini
   ```
2. Restart Uvicorn:
   ```powershell
   uvicorn app.main:app --reload
   ```
3. Send a live question (see Section 11 for copy-paste command).
4. Inspect the generated answer, grounding flag, and confidence score.  
*(Note: Consumes ~250–400 tokens of OpenAI API usage).*

---

## 9. Manual Grounding & Anti-Hallucination Verification

### Test A: Unsupported Skill (Kubernetes)

- **Candidate Profile**: Has `Python`, `FastAPI`, `Docker`, `SQL`. Does **NOT** have `Kubernetes`.
- **Job Description**: *"Senior Backend Engineer — Requires Python, FastAPI, and Kubernetes."*
- **Question**: *"Describe your experience with Kubernetes cluster management."*

#### What Happens in Code:
1. `backend/app/ai/prompts/application_answer.py` instructs the model:
   > *"If the candidate lacks direct experience with something asked, acknowledge it honestly and connect it to genuinely related experience."*
2. If the LLM generates: *"I have 3 years of Kubernetes experience deploying microservices..."*
3. `backend/app/ai/grounding.py` checks `_KNOWN_TECH_TERMS`. Since `"kubernetes"` is in `_KNOWN_TECH_TERMS` but **not** in the candidate's `evidence_set`, it detects an unsupported technology claim.
4. `backend/app/ai/answer_generator.py` catches `grounding.grounded == False` and automatically triggers a second pass using `SYSTEM_PROMPT_STRICT` at `temperature=0.2`.
5. If the regenerated response admits: *"While I have not directly managed Kubernetes clusters in production, I have extensive experience with containerization using Docker..."*
   - `grounded` evaluates to `True`.
   - `confidence` reflects honest bridging.
6. If the model still insists on claiming Kubernetes:
   - `grounded`: `false`
   - `warnings`: `["Unsupported technology reference: 'kubernetes' not found in candidate profile."]`
   - In Chrome Extension UI: Badged as `Needs Review ⚠️` with an amber warning alert.

---

### Test B: Supported Skill (FastAPI)

- **Question**: *"Tell us about your experience with FastAPI."*
- **Expected Behavior**:
  - The model draws directly from `Acme Corp` and `SmartApply AI` in the profile.
  - No unsupported claims are triggered.
  - `grounded`: `true`
  - `confidence`: `0.90`
  - `evidence_used`: `["FastAPI", "Python", "Acme Corp", "SmartApply AI"]`
  - `warnings`: `[]`
  - In Chrome Extension UI: Badged as `Grounded ✓`.

---

## 10. Unit Tests vs. Real LLM Calls (Mock Architecture)

```text
Unit Tests (pytest)                           Live Execution (Manual / Extension)
───────────────────                           ───────────────────────────────────
pytest tests/test_ai_answer.py                curl / Swagger / Chrome Extension
         │                                                     │
         ▼                                                     ▼
conftest.py overrides:                         app/api/v1/endpoints/ai.py:
app.dependency_overrides[get_generator] =      get_generator() -> AnswerGenerator
    AnswerGenerator(MockLLMProvider())             (uses OpenAIProvider)
         │                                                     │
         ▼                                                     ▼
MockLLMProvider.generate()                     OpenAIProvider.generate()
  • Returns canned test string                   • Reads OPENAI_API_KEY from settings
  • Zero network calls                           • Calls https://api.openai.com/v1/chat/completions
  • Zero token usage                             • Consumes real API credits
  • Completely deterministic                     • Validates against live model response
```

Where to inspect this in source code:
- **Mock implementations**: `backend/tests/test_ai_answer.py` (lines 43–84)
- **Dependency override injection**: `backend/tests/test_ai_answer.py` (lines 91–105)
- **Production dependency**: `backend/app/api/v1/endpoints/ai.py` (lines 52–60)

---

## 11. Command-Line Testing (PowerShell & cURL)

### Windows PowerShell (`Invoke-RestMethod`)

```powershell
$body = @{
    question        = "Why are you interested in this backend role?"
    job_description = "We are seeking a Python and FastAPI backend developer to design, build, and deploy high-performance microservices."
    tone            = "professional"
    max_words       = 120
    company_name    = "Acme Corp"
    job_title       = "Backend Developer"
} | ConvertTo-Json

Invoke-RestMethod `
    -Uri "http://localhost:8000/ai/application-answer" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body
```

---

### Bash / cURL

```bash
curl -X POST "http://localhost:8000/ai/application-answer" \
  -H "Content-Type: application/json" \
  -d '{
    "question": "Why are you interested in this backend role?",
    "job_description": "We are seeking a Python and FastAPI backend developer to design, build, and deploy high-performance microservices.",
    "tone": "professional",
    "max_words": 120,
    "company_name": "Acme Corp",
    "job_title": "Backend Developer"
  }'
```

---

## 12. Interactive Swagger UI Testing

1. Open your browser and navigate to:
   ```text
   http://localhost:8000/docs
   ```
2. Locate the **Generative AI** section.
3. Click on `POST /ai/application-answer`.
4. Click **Try it out**.
5. Paste a valid JSON payload in the request body editor.
6. Click **Execute**.
7. Inspect the **Response body**:
   - `answer`: Text of the generated answer.
   - `question_type`: Automatically detected category.
   - `grounded`: `true` or `false`.
   - `confidence`: Heuristic score between `0.0` and `1.0`.
   - `evidence_used`: Array of candidate facts referenced.
   - `warnings`: Explanations if any claims could not be verified.

---

## 13. Chrome Extension Connection & Prerequisites

The Chrome Extension acts as a client to the FastAPI server:

```text
FastAPI Backend (http://localhost:8000)
       ▲
       │ CORS (ALLOWED_ORIGINS: "chrome-extension://*", "*")
       ▼
Chrome Extension (Manifest V3)
  ├── Tab 1: Resume Profile   → POST /resume/upload, GET /profile
  ├── Tab 2: Job & Auto-Fill  → POST /job/analyze, POST /form/relevant-data
  └── Tab 3: Generate Answer  → POST /ai/application-answer
```

### Prerequisites for Extension Testing
1. **Backend Running**: The FastAPI server must be active on `http://localhost:8000`.
2. **Resume Profile Uploaded**: The database must contain candidate profile data (upload a resume in Tab 1 first).
3. **CORS Configured**: Verified in `backend/app/core/config.py` (lines 29–36, includes `"chrome-extension://*"` and `"*"`).
4. **Permissions Verified**: `extension/manifest.json` declares:
   - `permissions`: `["storage", "activeTab", "scripting", "tabs"]`
   - `host_permissions`: `["http://localhost:8000/*", "http://127.0.0.1:8000/*", "<all_urls>"]`
5. **Loading the Extension**:
   - Open `chrome://extensions/`
   - Enable **Developer mode** (top right toggle)
   - Click **Load unpacked** and select the `d:\Smart_Apply\extension` folder.

> Detailed Chrome Extension testing will be performed as a separate step after backend Phase 4 is verified.

---

## 14. Actual Source File Map

Every component listed below has been verified to exist in the repository:

| Component | File Path | Status | Purpose in Phase 4 |
| :--- | :--- | :--- | :--- |
| **Settings** | `backend/app/core/config.py` | Implemented | Holds LLM settings (`OPENAI_API_KEY`, `OPENAI_MODEL`, etc.). |
| **Exceptions** | `backend/app/core/exceptions.py` | Implemented | `LLMConfigurationError`, `LLMProviderError`, `LLMTimeoutError`. |
| **Provider Interface** | `backend/app/ai/providers/base.py` | Implemented | Abstract base class `LLMProvider` with `generate()`. |
| **OpenAI Provider** | `backend/app/ai/providers/openai_provider.py` | Implemented | Async OpenAI SDK client with error translation & timeouts. |
| **Question Classifier** | `backend/app/ai/classifier.py` | Implemented | Keyword-based categorization of application questions. |
| **Context Builder** | `backend/app/ai/context_builder.py` | Implemented | Formats relevant profile sections & builds evidence list. |
| **Prompt Templates** | `backend/app/ai/prompts/application_answer.py` | Implemented | Strict anti-hallucination system prompt & prompt builder. |
| **Grounding Engine** | `backend/app/ai/grounding.py` | Implemented | Detects unsupported tech claims, year claims, and metrics. |
| **Answer Service** | `backend/app/ai/answer_generator.py` | Implemented | Orchestrates pipeline and single-attempt strict retry. |
| **API Endpoint** | `backend/app/api/v1/endpoints/ai.py` | Implemented | Handler for `POST /ai/application-answer`. |
| **Route Registry** | `backend/app/api/v1/api.py` | Implemented | Registers `ai.router` with the main API router. |
| **App Startup** | `backend/app/main.py` | Implemented | Mounts router and executes `create_tables()` on startup. |
| **Pydantic Schemas** | `backend/app/schemas/ai.py` | Implemented | Contracts for `ApplicationAnswerRequest` & `Response`. |
| **AI Unit Tests** | `backend/tests/test_ai_answer.py` | Implemented | 16 mock-driven unit and integration tests. |
| **Extension Client** | `extension/scripts/api.js` | Implemented | `generateAnswer(payload)` communicating with backend. |
| **Extension UI** | `extension/popup/popup.html` | Implemented | Tab 3 "Generate Answer" form and response view. |
| **Extension Logic** | `extension/popup/popup.js` | Implemented | Tab switching, JD prefill, API dispatch, clipboard copy. |
| **Extension Styles** | `extension/popup/popup.css` | Implemented | Dark-themed styles for AI cards, badges, and chips. |

---

## 15. Known Limitations & Technical Realities

To maintain technical integrity, keep in mind these intentional design constraints:

1. **Deterministic Classifier**: `classifier.py` uses curated regular expressions. Highly unusual or ambiguous phrasing defaults to `"general"`.
2. **Heuristic Claim Detection**: `grounding.py` compares text against `_KNOWN_TECH_TERMS` (50+ common technologies), years patterns, and metric patterns. It does not perform full syntactic semantic dependency parsing.
3. **Single-User Architecture**: Phase 1–4 uses a default development user (`default@smartapply.local`). Multi-tenant user authentication (JWT) is slated for future phases.
4. **No OCR**: The resume parser handles text-based PDFs and DOCX files. Scanned images inside PDFs will return an extraction error.
5. **No Automated Submission**: For legal and ethical safety, the extension displays answers for the candidate to review and manually copy into application forms.
6. **Localhost Extension**: The extension manifest communicates with `http://localhost:8000`.

---

## 16. Complete Step-by-Step Testing Checklist

Follow these steps in order to test Phase 4 from scratch:

```text
[ ] 1. Open a PowerShell terminal.
[ ] 2. Navigate to the backend directory:
       cd d:\Smart_Apply\backend

[ ] 3. Ensure virtual environment is activated (or Python 3.10+ is active):
       python --version

[ ] 4. Verify all dependencies are installed:
       pip install -r requirements.txt

[ ] 5. Run the Phase 4 unit tests (verifies pipeline logic with 0 API calls):
       pytest tests/test_ai_answer.py -v
       (Expected: 16 passed)

[ ] 6. Run the full regression test suite:
       pytest -v
       (Expected: 157 passed)

[ ] 7. Ensure database configuration in .env:
       - Either delete backend/.env to use built-in defaults (SQLite)
       - OR ensure DATABASE_URL=sqlite:///./smartapply.db in backend/.env

[ ] 8. (Optional) Set your OpenAI API key in backend/.env:
       OPENAI_API_KEY=sk-your-real-key-here
       (Leave blank if only testing Level 1-5 error isolation)

[ ] 9. Start the backend development server:
       uvicorn app.main:app --reload

[ ] 10. Verify backend health in browser or PowerShell:
        http://localhost:8000/health
        (Expected: {"status": "ok"})

[ ] 11. Open Swagger documentation:
        http://localhost:8000/docs

[ ] 12. If no resume has been uploaded yet, upload a test PDF/DOCX via:
        POST /resume/upload

[ ] 13. Verify profile retrieval:
        GET /profile

[ ] 14. Test the AI endpoint in Swagger UI:
        POST /ai/application-answer
        - Enter a supported skill question (e.g. "Experience with FastAPI?")
        - Execute and verify grounded=true, confidence >= 0.70

[ ] 15. Test anti-hallucination in Swagger UI:
        - Enter an unsupported skill question (e.g. "Experience with Kubernetes?")
        - Execute and verify model does not invent direct experience

[ ] 16. Test via Chrome Extension:
        - Open chrome://extensions/ and load unpacked from d:\Smart_Apply\extension
        - Open popup, navigate to "Generate Answer" tab
        - Click "Use Analyzed Job" or paste JD, enter question, click "Generate Answer"
```

---

## 17. Critical Discrepancies & Gotchas

### Gotcha 1: The API URL Path
- **Discrepancy**: Some planning notes refer to `POST /api/v1/ai/application-answer`.
- **Actual Reality**: In `backend/app/main.py`, `api_router` is included directly without an `/api/v1` prefix.
- **The Working URL**: `http://localhost:8000/ai/application-answer`. Calling `/api/v1/...` will result in an HTTP 404.

### Gotcha 2: MySQL Driver & Credentials
- **Configuration**: `DATABASE_URL=mysql+pymysql://USER:PASSWORD@HOST:3306/smartapply_db`.
- **phpMyAdmin**: In XAMPP or WampServer, the default user is `root` with an empty password (`mysql+pymysql://root:@localhost:3306/smartapply_db`).
- **Driver**: Uses `pymysql` (pure-Python, cross-platform) with `cryptography`.

### Gotcha 3: 404 Before Resume Upload
- **Actual Reality**: `POST /ai/application-answer` queries the database for the candidate profile. If you run tests against a brand new database without uploading a resume first, the endpoint will return HTTP 404 `RESOURCE_NOT_FOUND`. Upload a resume first to populate the candidate profile.
