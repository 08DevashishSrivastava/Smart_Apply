<div align="center">

# SmartApply AI

**Review-First Job Application Assistant — Full-Stack Web App + Chrome Manifest V3 Extension**

[![FastAPI](https://img.shields.io/badge/FastAPI-0.110-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Motor-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/)
[![Clerk Auth](https://img.shields.io/badge/Auth-Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white)](https://clerk.com/)

*Extract structured candidate profiles, analyze job-to-resume fit, semantically map complex application forms (including Google Forms & Shadow DOM), and autofill only what you review and approve — never auto-submitting.*

</div>

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Tech Stack](#tech-stack)
- [API Endpoints](#api-endpoints)
- [Getting Started](#getting-started)
- [Chrome Extension Setup](#chrome-extension-setup)
- [Testing & Verification](#testing--verification)
- [Additional Documentation](#additional-documentation)

---

## Overview

**SmartApply AI** eliminates repetitive job application copy-pasting while keeping the candidate 100% in control. Unlike blind auto-apply bots, SmartApply follows a **review-first** workflow:

1. **Parse & Preserve**: Upload a PDF/DOCX resume to extract structured education, internships, work experience, projects, skills, and links — while preserving any manual edits you make (`user_edited_fields`).
2. **Analyze Fit**: Paste a job description to compute skill match scores, missing keywords, and tailored preparation insights.
3. **Detect & Map**: Scan any web form (standard HTML, Google Forms, ARIA widgets, `contenteditable`, or Open Shadow DOM) and run a multi-stage semantic mapping engine to pair each field with your profile data.
4. **Review & Fill**: Inspect confidence badges, edit suggested values inline, select specific fields, and click **Fill Selected** or **Fill All Ready**. SmartApply **never** clicks Submit or Next automatically.

---

## Key Features

### Intelligent Profile & Resume Engine
- Deterministic section-based resume parser (`pypdf` / `python-docx`) with optional LLM enrichment.
- Separates **internships** from **full-time employment** and prevents academic projects from inflating years of experience.
- **Edit-Safe Reparsing**: Fields edited in the web dashboard are tracked in `user_edited_fields` and protected from being overwritten on subsequent resume uploads or reparses.

### Multi-Level Semantic Form Mapper
- **5-Stage Deterministic Pipeline**: Exact label match → Alias dictionary → Token overlap → `RapidFuzz` fuzzy matching → Contextual disambiguation (field type, section title, and options).
- **Anti-Confusion Guards**: Distinguishes `College Name` / `Company Name` from `Full Name`, `Email Address` from `Residential Address`, `Current Salary` from `Expected Salary`, and `Graduation Year` from `Years of Experience`.
- **Semantic Option Equivalence**: Automatically matches abbreviations and ranges (e.g., `B.Tech` ↔ `Bachelor of Technology`, `CSE` ↔ `Computer Science and Engineering`) and refuses ambiguous overlaps.
- **Prompt-Injection-Resistant AI Fallback**: Optional batched LLM classification (`map_fields_async`) for unrecognized custom questions.

### Chrome Manifest V3 Extension
- **Dedicated Google Forms Adapter**: Parses `.Qr7Oae[role="listitem"]` headings, required flags, descriptions, short/paragraph inputs, `role="radio"`, `role="checkbox"`, and `role="listbox"` dropdowns while ignoring banners and submit buttons.
- **Deep DOM & Dynamic Portal Support**: Traverses Open Shadow DOM (`queryAllDeep`), custom ARIA `combobox`/`radiogroup`/`group` controls, and `contenteditable` fields, with a debounced `MutationObserver` for conditional questions.
- **Verified Event-Dispatched Autofill**: Uses native property setters + `input`/`change`/`blur` events and verifies values landed in the DOM.
- **Non-Submission Safety Guard**: Explicitly blocks interaction with submit, next, or unsafe controls (`isUnsafeControl`).

### Grounded Application Answers
- Generates concise, evidence-backed answers to open-ended questions (*"Why this role?"*, *"Describe a relevant project"*) strictly grounded in your verified profile, projects, and achievements.

### Security & Privacy
- **Dual Auth**: Clerk JWT authentication for the React dashboard + hashed `sa_...` bearer tokens for the Chrome extension.
- **Hardened API**: `SecurityHeadersMiddleware`, `BodySizeLimitMiddleware`, strict CORS (`chrome-extension://` regex + configured origins), and sanitized error responses.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client ["Client Layer"]
        WEB["React + Vite Dashboard<br/>(Clerk Auth)"]
        EXT["Chrome Extension (MV3)<br/>(content.js + views/)"]
    end

    subgraph API ["FastAPI Backend (backend/)"]
        AUTH["Auth & Security<br/>(clerk_auth.py, core/auth.py)"]
        ROUTES["REST Routes<br/>(profile, job, assistant, extension)"]
        MAPPER["Semantic Form Mapper<br/>(services/form_mapper.py)"]
        PARSER["Resume & Job Services<br/>(profile_service, job_service)"]
        ANSWERS["Grounded Answer Service<br/>(answer_service.py, llm.py)"]
    end

    subgraph Data ["Data & AI"]
        MONGO[("MongoDB<br/>(Motor Async)")]
        LLM["Optional LLM Provider<br/>(OpenAI / Gemini / Anthropic)"]
    end

    WEB <-->|Clerk JWT| AUTH
    EXT <-->|Hashed sa_ Token| AUTH
    AUTH --> ROUTES
    ROUTES --> MAPPER
    ROUTES --> PARSER
    ROUTES --> ANSWERS
    PARSER <--> MONGO
    ROUTES <--> MONGO
    MAPPER -.->|Optional Fallback| LLM
    ANSWERS -.->|Optional Generation| LLM
    EXT <-->|DOM Scan & Verified Fill| PAGES["Job Portals / Google Forms"]
```

---

## Project Structure

```text
Emergent-Project/
├── .gitignore                        # Git ignore rules (env, caches, builds, venv)
├── README.md                         # Project documentation
├── RUN.md                            # Detailed setup & operational runbook
├── WORKFLOW.md                       # End-to-end architecture & data flow guide
├── TEST_REPORT.md                    # Verified test suite & browser CDP results
├── test_result.md                    # Additional test execution logs
├── design_guidelines.md              # UI/UX & component design standards
├── start.ps1                         # Windows one-command launcher (backend + frontend)
├── yarn.lock                         # Workspace lockfile
│
├── backend/                          # FastAPI + Motor (MongoDB) API Server
│   ├── server.py                     # App entrypoint, lifespan, middleware & CORS
│   ├── clerk_auth.py                 # Clerk session & JWT verification router
│   ├── requirements.txt              # Python dependencies
│   ├── pytest.ini                    # Pytest configuration
│   ├── .env.example                  # Backend environment template
│   ├── core/
│   │   ├── auth.py                   # Bearer token hashing & auth dependencies
│   │   ├── config.py                 # Pydantic settings & LLM/DB configuration
│   │   ├── db.py                     # Motor MongoDB client & index initialization
│   │   └── security.py               # Security headers & request body size limits
│   ├── routes/
│   │   ├── profile.py                # Profile CRUD, resume upload & reparse endpoints
│   │   ├── job.py                    # Job description analysis & history endpoints
│   │   ├── assistant.py              # Form mapping, relevant data & AI answer routes
│   │   └── extension.py              # Extension token lifecycle & verification routes
│   ├── services/
│   │   ├── schemas.py                # Pydantic models (Profile, Education, Job, Form)
│   │   ├── profile_service.py        # Section-based resume extraction & merging
│   │   ├── resume_parser.py          # PDF/DOCX text extraction utilities
│   │   ├── job_service.py            # Job requirement extraction & match scoring
│   │   ├── matcher.py                # Skill & keyword matching algorithms
│   │   ├── skills.py                 # Normalized skill taxonomy & aliases
│   │   ├── form_mapper.py            # Multi-stage semantic form mapping engine
│   │   ├── answer_service.py         # Grounded application answer generator
│   │   └── llm.py                    # Unified async LLM client wrapper
│   └── tests/                        # Backend unit & API test suite (pytest)
│       ├── conftest.py               # Test fixtures, FakeLLM & test DB setup
│       ├── test_auth_tokens.py       # Extension token & auth security tests
│       ├── test_profile_api.py       # Profile, upload & user-edit preservation tests
│       ├── test_job_api.py           # Job analysis & match scoring tests
│       ├── test_form_mapping.py      # Label normalization & semantic mapping tests
│       ├── test_semantic_upgrade.py  # Google Forms & Shadow DOM mapping tests
│       ├── test_answers.py           # Grounded answer generation tests
│       └── test_llm_config.py        # LLM provider configuration tests
│
├── frontend/                         # React 18 + Vite 7 Web Dashboard
│   ├── index.html                    # Vite HTML entry
│   ├── package.json                  # Frontend dependencies & scripts
│   ├── vite.config.js                # Vite dev/build configuration
│   ├── tailwind.config.js            # Tailwind CSS theme configuration
│   ├── postcss.config.js             # PostCSS pipeline
│   ├── .env.example                  # Frontend environment template
│   ├── public/
│   │   ├── index.html
│   │   └── practice/                 # Local form test harnesses
│   │       ├── application.html      # Standard HTML job application form
│   │       ├── google_form.html      # Google Forms DOM compatibility harness
│   │       └── portal_dynamic.html   # Shadow DOM, ARIA & contenteditable harness
│   ├── plugins/
│   │   └── health-check/             # Dev server health-check plugin
│   └── src/
│       ├── App.js                    # Root router & protected routes
│       ├── index.js                  # React DOM mount
│       ├── App.css / index.css       # Global & Tailwind styles
│       ├── lib/
│       │   ├── api.js                # Axios client & API helpers
│       │   └── utils.js              # Classname & formatting utilities
│       ├── hooks/
│       │   └── use-toast.js          # Toast notification hook
│       ├── constants/testIds/        # Shared UI test IDs
│       ├── components/
│       │   ├── common.jsx            # Shared UI primitives
│       │   ├── auth/ClerkAuthProvider.jsx
│       │   ├── layout/AppShell.jsx   # Sidebar & topbar application shell
│       │   └── ui/                   # Radix / shadcn-style UI component library
│       └── pages/
│           ├── AuthLayout.jsx        # Sign-in / Sign-up views
│           ├── Overview.jsx          # Dashboard metrics & recent activity
│           ├── Profile.jsx           # Resume upload & structured profile editor
│           ├── JobAnalysis.jsx       # JD analyzer & skill gap breakdown
│           ├── Assistant.jsx         # Web-based form/question assistant
│           └── Settings.jsx          # Extension pairing & sa_ token management
│
├── extension/                        # Chrome Manifest V3 Extension
│   ├── manifest.json                 # MV3 manifest (activeTab, scripting, storage)
│   ├── background.js                 # Service worker & message routing
│   ├── config.js                     # Backend URL & extension constants
│   ├── api.js                        # Authenticated backend API client
│   ├── content.js                    # Form scanner, Google Forms/Shadow DOM & autofill
│   ├── tab.js                        # Active tab script injection & frame handling
│   ├── ui.js                         # Null-safe DOM helpers (safeText, setChildren)
│   ├── panel.js                      # Persistent side-panel / popup controller
│   ├── popup.html / popup.css / popup.js
│   ├── icons/                        # Extension icons (16, 32, 48, 128px)
│   ├── views/
│   │   ├── overview.js               # Extension home & quick status
│   │   ├── profile.js                # Compact profile preview
│   │   ├── job.js                    # Quick job match check
│   │   ├── assist.js                 # Review-first field mapper & selective autofill UI
│   │   └── settings.js               # Token pairing & connection diagnostics
│   └── tests/
│       ├── test_extension_unit.mjs   # Node.js syntax & unit tests
│       ├── test_browser_autofill_cdp.py  # Unpacked extension CDP E2E autofill tests
│       ├── test_persistent_panel_cdp.py  # Persistent panel CDP tests
│       └── test_extension_e2e.py     # Playwright extension E2E suite
│
├── scripts/
│   └── clerk_sessions.py             # Clerk session debugging utility
└── tests/
    └── _init_.py
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.13, FastAPI, Uvicorn, Motor (Async MongoDB), Pydantic v2, RapidFuzz, `pypdf`, `python-docx`, `PyJWT` |
| **Frontend** | React 18, Vite 7, Tailwind CSS, Radix UI, TanStack React Query, React Router v7, Axios, `@clerk/react` |
| **Extension** | Chrome Manifest V3, Vanilla ES Modules, Chrome Scripting & Storage APIs, MutationObserver, Shadow DOM API |
| **AI (Optional)** | OpenAI, Google Gemini, Anthropic (via `litellm` / provider SDKs) — deterministic engine works 100% offline |
| **Testing** | `pytest`, `pytest-asyncio`, Node.js test runner, Chrome DevTools Protocol (CDP) via `websockets` |

---

## API Endpoints

| Group | Method & Path | Description |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Database connectivity, AI config status, and app version |
| **Profile** | `GET /api/overview` | Dashboard summary stats |
| **Profile** | `GET /api/profile` · `PUT /api/profile` | Fetch or update candidate profile (tracks `user_edited_fields`) |
| **Profile** | `POST /api/resume/upload` · `POST /api/profile/reparse` · `DELETE /api/resume` | Upload/reparse PDF/DOCX while preserving user edits |
| **Jobs** | `POST /api/job/analyze` | Analyze job description against candidate profile |
| **Jobs** | `GET /api/job/analyses` · `GET/DELETE /api/job/analyses/{id}` | Manage saved job analyses |
| **Assistant** | `POST /api/form/map` · `POST /api/form/relevant-data` | Semantic form field mapping & evidence extraction |
| **Assistant** | `POST /api/ai/application-answer` · `GET/DELETE /api/ai/answers` | Generate and manage grounded open-ended answers |
| **Extension** | `POST/GET/DELETE /api/extension/tokens` | Generate, list, and revoke `sa_` extension bearer tokens |
| **Extension** | `GET /api/auth/verify` · `POST /api/extension/logout` | Verify extension token or end session |

---

## Getting Started

### Prerequisites
- **Python 3.11+** (tested on 3.13)
- **Node.js 20.19+ or 22.12+** & `npm`
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas URI
- **Clerk Account** (for web dashboard authentication keys)

### 1. Clone & Configure Environment

```bash
git clone https://github.com/08DevashishSrivastava/Smart_Apply.git
cd Smart_Apply
```

Create `backend/.env` from `backend/.env.example`:
```env
MONGO_URL=mongodb://127.0.0.1:27017
DB_NAME=smartapply
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
# Optional: Add an LLM key for AI fallback & answer generation
# OPENAI_API_KEY=sk-...
# GEMINI_API_KEY=...
```

Create `frontend/.env` from `frontend/.env.example`:
```env
REACT_APP_BACKEND_URL=http://127.0.0.1:8000
```

### 2. Install Dependencies

**Backend:**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

**Frontend:**
```powershell
cd frontend
npm install
```

### 3. Run the Application

**One-command launcher (Windows):**
```powershell
.\start.ps1
```

**Or run manually in separate terminals:**
```powershell
# Terminal 1 — Backend (http://127.0.0.1:8000)
cd backend
..\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 — Frontend (http://127.0.0.1:5173)
cd frontend
npm run dev
```

---

## Chrome Extension Setup

1. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` directory from this repository.
3. Open the web dashboard at `http://127.0.0.1:5173/settings` (or click **Get token in web app** in the extension's Settings tab).
4. Sign in, generate a new extension token (`sa_...`), paste it into the extension **Settings** tab, and click **Save and test**.
5. Open any job application or one of the built-in practice forms (`http://127.0.0.1:5173/practice/google_form.html` or `portal_dynamic.html`) and click the SmartApply AI extension icon.

---

## Testing & Verification

Run all verification suites from the repository root:

```powershell
# 1. Backend unit & API tests (pytest)
cd backend
..\.venv\Scripts\python.exe -m pytest -v

# 2. Extension JavaScript syntax & unit checks
node extension\tests\test_extension_unit.mjs

# 3. Extension Browser E2E CDP tests (requires backend on :8000 & frontend on :5173)
.\.venv\Scripts\python.exe -m pytest extension\tests -v

# 4. Frontend production build
cd frontend
npm run build
```

---

## Additional Documentation

- [WORKFLOW.md](WORKFLOW.md) — Deep dive into resume parsing, semantic mapping stages, and extension architecture
- [RUN.md](RUN.md) — Detailed local development, troubleshooting, and operational guide
- [TEST_REPORT.md](TEST_REPORT.md) — Full verification breakdown across backend, extension, and browser CDP runs
- [design_guidelines.md](design_guidelines.md) — Visual design system and UI component conventions
