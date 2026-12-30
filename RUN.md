# SmartApply AI — Installation, Setup & User Guide

SmartApply AI is a review-first job application assistant consisting of a FastAPI + MongoDB backend, a React + Vite web dashboard, and a Manifest V3 browser extension for Google Chrome and Microsoft Edge. SmartApply extracts your profile from your resume, matches job descriptions, detects and maps form fields, and fills only the values you review and approve—it never submits applications automatically.

---

## 1. System Requirements

Install the following software before setting up SmartApply.

| Software | Supported Version | Requirement | Official Download | Verification Command |
|---|---|---|---|---|
| **Python** | **3.13.x** (verified on 3.13.17; Python 3.10 is too old for pinned packages) | Mandatory | [python.org/downloads](https://www.python.org/downloads/) | `python --version` (or `py -3.13 --version` on Windows) |
| **Node.js & npm** | **Node.js 20.19.0+ or 22.12.0+** (verified on Node 22.18.0 / npm 10.9.3) | Mandatory | [nodejs.org](https://nodejs.org/) | `node -v` and `npm -v` |
| **MongoDB Community Server** | **8.x or 9.x** (verified on 9.0.8) | Mandatory (unless using MongoDB Atlas) | [mongodb.com/try/download/community](https://www.mongodb.com/try/download/community) | Windows: `Get-Service MongoDB` |
| **Google Chrome or Microsoft Edge** | **Version 116 or newer** | Mandatory (for extension) | [google.com/chrome](https://www.google.com/chrome/) / [microsoft.com/edge](https://www.microsoft.com/edge) | Open `chrome://version` or `edge://version` |
| **Git** | Any recent version | Optional (only if cloning via Git) | [git-scm.com/downloads](https://git-scm.com/downloads) | `git --version` |

### Quick Installation Notes

- **Python (Windows)**: Run the official Windows installer from [python.org/downloads](https://www.python.org/downloads/) and check **"Add python.exe to PATH"**.
- **Node.js (Windows/macOS/Linux)**: Install the LTS release from [nodejs.org](https://nodejs.org/). `npm` is included automatically.
- **MongoDB Community Server (Windows)**: Download the `.msi` installer from [mongodb.com/try/download/community](https://www.mongodb.com/try/download/community) and follow the [Windows Installation Guide](https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-windows/). Keep **"Install MongoDB as a Service"** checked (service name: `MongoDB`). Optionally download `mongosh` or MongoDB Compass if you want a database UI.

---

## 2. Download the Project

### Option A: Using Git

If you have the repository Git URL, open a terminal and run:

```powershell
git clone <your-repository-url>
cd Emergent-Project
```

### Option B: Download and Extract ZIP

1. Download the project ZIP archive and extract it to a working folder.
2. Open the extracted root folder in **VS Code** (`File -> Open Folder...`) or open a terminal in that directory.

### Identify the Root Project Directory

Verify you are in the project root directory by checking that these folders and files are present:

- `backend/` — FastAPI server, Python dependencies, and tests
- `frontend/` — React + Vite web application
- `extension/` — Chrome / Edge Manifest V3 browser extension
- `start.ps1` — Windows PowerShell quick-launch script
- `RUN.md` — This guide

All terminal commands below use **relative paths** starting from this project root unless explicitly noted otherwise.

---

## 3. Required API Keys and External Accounts

### Service Overview

| Service | Purpose in SmartApply | Mandatory / Optional | Free Tier Available | Card / Billing Required |
|---|---|---|---|---|
| **Clerk** | User sign-up, sign-in, and session verification for the web app | **Mandatory** (for web login & generating extension tokens) | Yes (Hobby plan, up to 50,000 monthly retained users) | No |
| **MongoDB (Local)** | Stores profiles, resumes, job analyses, answers, and hashed tokens | **Mandatory** | Completely free locally | No |
| **OpenAI or Google Gemini** | AI answer generation, optional AI resume/job refinement, optional unseen-field classification | **Optional** (deterministic parsing, matching, and form autofill work without an AI key) | Gemini: Yes (Google AI Studio free tier); OpenAI: Pay-as-you-go | Gemini free tier: No; OpenAI / Gemini paid tier: Yes |

---

### A. Clerk Authentication (Mandatory)

SmartApply uses [Clerk](https://clerk.com/) for web application authentication.

- **Official Website**: [clerk.com](https://clerk.com/)
- **Official Dashboard**: [dashboard.clerk.com](https://dashboard.clerk.com/)
- **Official Environment Variables Docs**: [clerk.com/docs/deployments/clerk-environment-variables](https://clerk.com/docs/deployments/clerk-environment-variables)
- **Free Tier & Billing**: Clerk's free Hobby tier supports up to 50,000 monthly retained users with no credit card required ([clerk.com/pricing](https://clerk.com/pricing)).

#### Step-by-Step Clerk Setup

1. Open [dashboard.clerk.com](https://dashboard.clerk.com/) and create a free Clerk account (or sign in).
2. Click **Create application**, give it a name (e.g., `SmartApply Local`), and choose your sign-in options:
   - Enable **Email** (with password or email verification code) and/or **Google** OAuth.
   - Click **Create application**.
3. Keep the environment selector on **Development** (the default for local testing).
4. In the Clerk sidebar, open **Configure -> API Keys** (or **API Keys** directly).
5. Copy the two keys shown for your Development instance:
   - **Publishable Key** (starts with `pk_test_...`)
   - **Secret Key** (starts with `sk_test_...`)
6. Add both keys to `backend/.env`:
   ```env
   CLERK_PUBLISHABLE_KEY=your_publishable_key
   CLERK_SECRET_KEY=your_secret_key
   ```
7. **Local Development Settings**:
   - The frontend automatically fetches the Publishable Key from the backend endpoint `/api/clerk/config`; you do not need to put Clerk keys in `frontend/.env`.
   - Ensure `ALLOWED_ORIGINS` in `backend/.env` includes `http://localhost:5173,http://127.0.0.1:5173`.
8. **Verify Integration**:
   - After starting the backend and frontend, visit `http://127.0.0.1:8000/api/clerk/config` — it should return `"enabled": true`.
   - Open `http://127.0.0.1:5173/` — you should see the Clerk sign-in screen instead of an "Authentication is not configured" message.

---

### B. AI Provider Configuration (Optional)

SmartApply's **core features work without any AI key**, including:
- Heuristic resume parsing (PDF, DOCX, TXT)
- Job description rule-based skill extraction and match scoring
- Multi-level form field detection, normalization, fuzzy/contextual mapping, and autofill

Configuring an AI key adds:
- Grounded application answer generation in **Application Assistant** and the extension
- Optional AI refinement during resume parsing and job analysis
- Optional AI semantic fallback for ambiguous or unseen form field labels

#### Supported AI Providers in the Current Codebase

SmartApply (`backend/core/config.py` and `backend/services/llm.py`) uses the installed `openai` and `litellm` packages and supports any of the following:

1. **Google Gemini via Google AI Studio (Recommended Free Tier for Local Testing)**
   - **Website & Key Dashboard**: [aistudio.google.com](https://aistudio.google.com/)
   - **Official Docs**: [ai.google.dev/gemini-api/docs/api-key](https://ai.google.dev/gemini-api/docs/api-key)
   - **Steps**:
     1. Visit [aistudio.google.com](https://aistudio.google.com/) and sign in with your Google account.
     2. Click **Get API key -> Create API key**.
     3. Add the key to `backend/.env`:
        ```env
        GEMINI_API_KEY=your_gemini_api_key
        ```
   - **Default Model**: `gemini/gemini-2.5-flash` (or set `LLM_MODEL` explicitly).
   - **Free Tier**: Available with no credit card required (subject to rate limits; note that Google's free-tier terms allow Google to use prompts/responses to improve its products, whereas paid Cloud billing does not).

2. **OpenAI**
   - **Website**: [platform.openai.com](https://platform.openai.com/)
   - **API Key Dashboard**: [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
   - **Official Docs**: [platform.openai.com/docs](https://platform.openai.com/docs)
   - **Steps**:
     1. Sign up or log in at [platform.openai.com](https://platform.openai.com/).
     2. Add billing / prepaid credits under **Settings -> Billing** (OpenAI API requires pay-as-you-go billing).
     3. Open **API keys** -> **Create new secret key** and copy the key.
     4. Add the key to `backend/.env`:
        ```env
        OPENAI_API_KEY=your_openai_api_key
        LLM_MODEL=gpt-4o-mini
        ```

3. **Other LiteLLM-Supported Keys (Optional)**
   - `ANTHROPIC_API_KEY` (default: `anthropic/claude-3-5-sonnet-latest`)
   - `OPENROUTER_API_KEY` (default: `openrouter/openai/gpt-4o-mini`)
   - `GROQ_API_KEY` (default: `groq/llama-3.3-70b-versatile`)
   - Optional custom OpenAI-compatible endpoint: set `OPENAI_BASE_URL` or `LLM_BASE_URL`.

4. **Note on `EMERGENT_LLM_KEY`**
   - `backend/requirements.txt` lists `emergentintegrations==0.2.2`, which is a private package not published on public PyPI.
   - Standard local installations skip `emergentintegrations` and use `OPENAI_API_KEY` or `GEMINI_API_KEY` directly via `openai` and `litellm`. Do **not** set `EMERGENT_LLM_KEY` unless you have installed `emergentintegrations` from a private source, because `EMERGENT_LLM_KEY` takes precedence if set.

#### Verify AI Configuration

1. Restart the backend after editing `backend/.env`.
2. Open `http://127.0.0.1:8000/api/health` and confirm `"ai_configured": true`.
3. Sign in to `http://127.0.0.1:5173/assistant`, upload a resume in **My Profile** first, type a question (e.g., `"Tell us about yourself."`), and click **Generate**.

---

### C. MongoDB Configuration (Mandatory)

- **Local MongoDB (Default)**: Runs locally on `mongodb://127.0.0.1:27017` using database `smartapply`. **No cloud account or API key is required.**
- **MongoDB Atlas (Optional Cloud Database)**: If you prefer a hosted database instead of installing MongoDB locally:
  1. Create a free M0 cluster at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
  2. Configure database user credentials and network access (IP allowlist).
  3. Paste your `mongodb+srv://...` connection string into `MONGO_URL` in `backend/.env`.

---

## 4. Backend Installation

Run these commands from the **project root directory**.

### Windows (PowerShell — Primary)

1. Create a Python 3.13 virtual environment at the project root:
   ```powershell
   py -3.13 -m venv .venv
   ```
   *(If `py` is unavailable and `python --version` shows 3.13.x, run `python -m venv .venv`.)*

2. Upgrade packaging tools inside `.venv`:
   ```powershell
   .\.venv\Scripts\python.exe -m pip install --upgrade pip setuptools wheel
   ```

3. Install backend dependencies:
   - If you do **not** have private registry access for `emergentintegrations==0.2.2`, install all public pinned packages from `backend/requirements.txt` excluding that line:
     ```powershell
     Get-Content backend\requirements.txt | Where-Object { $_ -notmatch '^emergentintegrations==' } | Set-Content backend\requirements-local.txt
     .\.venv\Scripts\python.exe -m pip install -r backend\requirements-local.txt
     ```
     *(If you already have access to the private `emergentintegrations` package index, run `.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt` directly.)*

4. Create `backend/.env` from the template (do not overwrite if you already created one):
   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

5. Open `backend/.env` in your editor and configure at least `MONGO_URL`, `DB_NAME`, `CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY` (plus an optional AI key such as `GEMINI_API_KEY` or `OPENAI_API_KEY`).

### Linux / macOS Alternative (Bash)

```bash
python3.13 -m venv .venv
./.venv/bin/python -m pip install --upgrade pip setuptools wheel
grep -v '^emergentintegrations==' backend/requirements.txt > backend/requirements-local.txt
./.venv/bin/python -m pip install -r backend/requirements-local.txt
cp backend/.env.example backend/.env
```

---

## 5. Frontend Installation

Run these commands from the **project root directory**:

1. Enter the `frontend` folder and install npm dependencies:
   ```powershell
   cd frontend
   npm install
   ```
   *(If PowerShell execution policy blocks `npm`, run `npm.cmd install`.)*

2. Create `frontend/.env` from the template:
   ```powershell
   Copy-Item .env.example .env
   ```
   *(On Linux/macOS: `cp .env.example .env`)*

3. Verify `frontend/.env` contains the backend server origin (without `/api`):
   ```env
   REACT_APP_BACKEND_URL=http://127.0.0.1:8000
   ```

4. Return to the project root:
   ```powershell
   cd ..
   ```

---

## 6. Environment Variables

### `backend/.env` (Secret-Free Example)

```env
ENVIRONMENT=development
MONGO_URL=mongodb://127.0.0.1:27017
DB_NAME=smartapply
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173
MAX_FILE_SIZE_MB=5
LLM_TIMEOUT_S=60
LLM_MODEL=gpt-4o-mini
OPENAI_API_KEY=
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
OPENAI_BASE_URL=
EMERGENT_LLM_KEY=
OPENAI_MODEL=
CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
```

### `frontend/.env` (Secret-Free Example)

```env
REACT_APP_BACKEND_URL=http://127.0.0.1:8000
```

### Variable Reference

| Variable | File | Required / Optional | Example Value | Where to Obtain | Functionality Dependent on It |
|---|---|---|---|---|---|
| `MONGO_URL` | `backend/.env` | **Required** | `mongodb://127.0.0.1:27017` | Local MongoDB install or MongoDB Atlas | All database storage (profiles, resumes, analyses, tokens) |
| `DB_NAME` | `backend/.env` | **Required** | `smartapply` | Any valid database name | MongoDB database used by SmartApply |
| `CLERK_PUBLISHABLE_KEY` | `backend/.env` | **Required for sign-in** | `pk_test_...` | Clerk Dashboard -> API Keys | Frontend Clerk UI initialization |
| `CLERK_SECRET_KEY` | `backend/.env` | **Required for sign-in** | `sk_test_...` | Clerk Dashboard -> API Keys | Backend JWT verification & user authentication |
| `ALLOWED_ORIGINS` | `backend/.env` | Optional (dev) / **Required (prod)** | `http://127.0.0.1:5173` | Your frontend URL(s) | Browser CORS access to the backend API |
| `ENVIRONMENT` | `backend/.env` | Optional | `development` | `development`, `test`, or `production` | Enables `/api/docs` outside production |
| `MAX_FILE_SIZE_MB` | `backend/.env` | Optional | `5` | `1` to `20` | Maximum resume upload size (MB) |
| `LLM_TIMEOUT_S` | `backend/.env` | Optional | `60` | `5` to `180` | Timeout in seconds for AI calls |
| `OPENAI_API_KEY` | `backend/.env` | Optional | `sk-...` | OpenAI Platform -> API Keys | AI answers, AI resume/job refinement, AI field fallback |
| `GEMINI_API_KEY` | `backend/.env` | Optional | `AIza...` | Google AI Studio -> Get API key | Same AI features using Gemini |
| `ANTHROPIC_API_KEY` / `OPENROUTER_API_KEY` / `GROQ_API_KEY` | `backend/.env` | Optional | Provider key | Respective provider console | Alternative AI providers via LiteLLM |
| `LLM_MODEL` | `backend/.env` | Optional | `gpt-4o-mini` | Model name for chosen provider | Overrides the default model for the active AI provider |
| `OPENAI_BASE_URL` / `LLM_BASE_URL` | `backend/.env` | Optional | `https://...` | Compatible API endpoint | Custom OpenAI-compatible gateway URL |
| `EMERGENT_LLM_KEY` | `backend/.env` | Optional (private pkg) | *(leave blank locally)* | Emergent private platform | Only if `emergentintegrations==0.2.2` is installed |
| `REACT_APP_BACKEND_URL` | `frontend/.env` | **Required** | `http://127.0.0.1:8000` | Backend server origin (no `/api`) | Tells React frontend and Vite proxy where FastAPI runs |

### Credentials vs. Extension Pairing Tokens

- **External API keys / Auth secrets** (`CLERK_*`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `MONGO_URL`): Stored **only** in `backend/.env`. Never paste them into the browser extension or share them.
- **SmartApply Extension Pairing Token** (`sa_...`): Generated **inside the SmartApply web app** (`Settings & Extension -> Create an access token`) after you sign in. The backend hashes it before saving to MongoDB, and you paste this token into the browser extension's Settings tab to connect the extension to your SmartApply account.

---

## 7. How to Run the Complete Project

SmartApply requires three services running at the same time: **MongoDB**, **Backend (FastAPI)**, and **Frontend (Vite)**. Open three separate terminals from the project root.

### Terminal 1 — MongoDB

Check that the MongoDB service is running (Windows PowerShell):

```powershell
Get-Service MongoDB
```

If `Status` is `Stopped`, start it (in an Administrator PowerShell if required):

```powershell
Start-Service MongoDB
```

*(On macOS with Homebrew: `brew services start mongodb-community`; on Linux with systemd: `sudo systemctl start mongod`.)*

### Terminal 2 — Backend (FastAPI)

From the project root:

```powershell
cd backend
..\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload
```

*(On Linux/macOS: `cd backend && ../.venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload`)*

**Expected successful output**:
```text
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
INFO:     Application startup complete.
```

### Terminal 3 — Frontend (React + Vite)

From a new terminal at the project root:

```powershell
cd frontend
npm.cmd run dev
```

*(On Linux/macOS: `cd frontend && npm run dev`)*

**Expected successful output**:
```text
  VITE v7.3.8  ready in ... ms
  ➜  Local:   http://127.0.0.1:5173/
```

> **Windows Shortcut**: Once setup is complete, you can also run `.\start.ps1` from the project root to verify MongoDB and launch both the backend and frontend automatically.

### Project URLs

| Service / Page | URL | Notes |
|---|---|---|
| **Web Application (Frontend)** | `http://127.0.0.1:5173/` | Main React workspace |
| **Settings & Extension Page** | `http://127.0.0.1:5173/settings` | Download extension ZIP & create `sa_...` tokens |
| **Backend Server Origin** | `http://127.0.0.1:8000` | Root returns `404` by design; use `/api/...` endpoints |
| **Backend API Base** | `http://127.0.0.1:8000/api` | Base URL for API calls |
| **Health Check** | `http://127.0.0.1:8000/api/health` | Should return `{"status":"ok","database":true,...}` |
| **Swagger API Docs** | `http://127.0.0.1:8000/api/docs` | Available in `development` / `test` environments |
| **Practice Forms (Local Testing)** | `http://127.0.0.1:5173/practice/application.html`<br>`http://127.0.0.1:5173/practice/google_form.html` | Safe local forms for testing autofill |

---

## 8. Create a SmartApply Account

1. Open `http://127.0.0.1:5173/` in Chrome or Edge.
2. Click **Sign up** (or continue with your configured Clerk login method such as Email or Google).
3. Complete email verification if your Clerk instance requires it.
4. Sign in to reach the **Overview** dashboard.
5. Click **My Profile** in the left sidebar (`http://127.0.0.1:5173/profile`).
6. Upload your resume (`.pdf`, `.docx`, or `.txt`, max 5 MB; scanned image-only PDFs are not supported).
7. Review all extracted sections carefully and fix anything incomplete or misparsed.
8. Complete missing personal and academic details for reliable autofill:
   - **Personal details**: Full Name, First/Last Name, Email, Phone, Location/City, State, Country, PIN/Postal Code, LinkedIn URL, GitHub URL, Portfolio URL, Summary
   - **Skills**: Technical skills and programming languages
   - **Education**: Institution/College, Degree, Course/Programme, Field/Specialization, Passing/End Year, CGPA/GPA
   - **Experience**: Title, Company, Type (`employment` or `internship`), Start/End dates, Description
   - **Projects & Certifications**: Project names, technologies, URLs, descriptions, certifications, achievements
9. Click **Save profile** at the bottom bar when you have unsaved changes. User-edited fields are preserved even if you re-extract your resume later.

---

## 9. Install the Browser Extension

### Method 1: Load Directly from the Project `extension/` Folder (Recommended for Local Development)

#### Google Chrome
1. Open `chrome://extensions/` in the address bar.
2. Turn **Developer mode** **ON** (top-right toggle).
3. Click **Load unpacked**.
4. Browse to your project root and select the `extension` folder.
5. Click the **Puzzle (Extensions)** icon in Chrome's toolbar and click the **Pin** icon next to **SmartApply AI** so it stays visible.

#### Microsoft Edge
1. Open `edge://extensions/` in the address bar.
2. Turn **Developer mode** **ON** (left sidebar or top toggle).
3. Click **Load unpacked**.
4. Browse to your project root and select the `extension` folder.
5. Click the **Extensions** icon in Edge's toolbar and select **Show in toolbar** (eye/pin icon) for **SmartApply AI**.

### Method 2: Download ZIP from SmartApply Settings

1. Sign in to the web app and open **Settings & Extension** (`http://127.0.0.1:5173/settings`).
2. Click **Download extension (.zip)** (this pre-fills your server URL in `config.js`).
3. Unzip the downloaded file (`smartapply-extension.zip`) to a permanent folder.
4. Open `chrome://extensions/` (Chrome) or `edge://extensions/` (Edge), enable **Developer mode**, click **Load unpacked**, and select the extracted `smartapply-extension` folder.
5. Pin **SmartApply AI** to the browser toolbar.

### Verify Extension Installation

- Confirm **SmartApply AI `v2.0.0`** appears in `chrome://extensions/` or `edge://extensions/` with no manifest errors.
- Open any normal `http://` or `https://` page (such as `http://127.0.0.1:5173/practice/google_form.html`) and click the pinned SmartApply icon — the floating **SmartApply** panel opens on the right side of the page.

---

## 10. Generate and Configure the Extension Token

> **Important**: The extension token (`sa_...`) is generated **by SmartApply itself** inside the SmartApply web app. It does **not** come from Clerk, OpenAI, Gemini, or any external site.

1. Sign in to the SmartApply web app (`http://127.0.0.1:5173/`).
2. Go to **Settings & Extension** (`http://127.0.0.1:5173/settings`).
3. Locate the **2. Create an access token** panel.
4. Enter a recognizable **Token name** (e.g., `Work Chrome`).
5. Choose an expiration window (**7**, **30**, or **90 days**).
6. Click **Generate**.
7. Click **Copy token** immediately in the dialog (**tokens are stored hashed and displayed only once**). Keep it private like a password.
8. Open any webpage and click the pinned **SmartApply** extension icon to open the extension panel (on a new/blank tab it opens as a popup).
9. Open the **Settings** tab (gear icon). Confirm **Server URL** is `http://127.0.0.1:8000` (pre-filled automatically for local setups).
10. Paste your `sa_...` token into **Extension token**.
11. Click **Save and test**.
12. Confirm the header status indicator changes to green **Connected** and the status alert displays **Paired and connected**.

### Revoking Compromised or Expired Tokens

- In the SmartApply web app under **Settings & Extension -> Access tokens**, click **Revoke** next to any lost, compromised, or expired token, then generate a new token and paste it into the extension.
- Inside the extension's **Settings** tab, clicking **Sign out** revokes the extension's current token on the server.

---

## 11. How to Use SmartApply

### End-to-End Application Workflow

1. **Maintain Your Profile**: Upload your resume and verify your profile fields in the SmartApply web app (`http://127.0.0.1:5173/profile`) or in the extension's **Profile** tab.
2. **Open a Job Form**: Navigate to a Google Form, company career portal, or local test form (`http://127.0.0.1:5173/practice/google_form.html`).
3. **Open SmartApply**: Click the pinned **SmartApply AI** toolbar icon to open the floating panel on that tab.
4. **Analyze the Job (Optional)**: Switch to the **Job** tab in SmartApply, click **Extract from this page** (or paste the job description), and click **Analyze match** to see matched/missing skills and save job context for grounded answers.
5. **Scan the Form**: Switch to the **Assistant** tab and click **Scan Form**.
6. **Review Detected Fields**: SmartApply displays summary counts (`detected`, `ready`, `review`, `missing`) and lists every detected question with its original label, semantic category, evidence source, confidence badge, and proposed value.
7. **Edit Suggestions**: Adjust any proposed input/dropdown/checkbox value directly inside the SmartApply panel, or manually enter values for missing/unmatched fields.
8. **Select Fields to Fill**: Check/uncheck individual fields, or use **Select All Ready**, **Select High**, or **Clear Selection**. Use **Show on page** to highlight and scroll to any field.
9. **Fill Approved Fields**: Click **Fill Selected** or **Fill All Ready**. SmartApply fills the page controls and verifies the resulting values (`filled & verified`).
10. **Generate Answers for Open-Ended Questions (If AI Key Configured)**: Click **Generate grounded answer** below any detected question (or use **Generate answer** at the bottom of the Assistant tab), review warnings/placeholders, edit if needed, and click **Insert into field** or **Copy**.
11. **Final Manual Review & Submit**: Review every filled value directly on the webpage, manually complete sensitive/eligibility/consent/file fields, and click the website's **Submit** button yourself. SmartApply never clicks Submit, Apply, or Next.

### Using the Persistent Panel

- **Switching Browser Tabs**: When you open SmartApply on Tab 1 and switch to Tab 2 (e.g., to look up portfolio links or job notes), Tab 1 stays mounted and preserves all scanned fields, manual edits, checkboxes, generated answers, active tab view, scroll position, and fill verification statuses.
- **Returning to the Original Tab**: Switching back to Tab 1 automatically displays the SmartApply panel in the exact state you left it—no need to re-click the toolbar icon.
- **Independent Per-Tab State**: Opening SmartApply on Tab 1 and Tab 3 keeps two completely separate workspaces; fields and answers never mix between tabs.
- **Minimizing & Restoring**: Click **`-`** (Minimize) in the panel header to collapse SmartApply into a compact floating pill so it doesn't obstruct form elements; click the **Expand** icon to restore the full panel. You can also drag the panel header to reposition it.
- **Closing the Panel**: Click **`×`** (Close) to hide SmartApply on that tab. Once explicitly closed, it stays closed across tab switches and page refreshes until you click the SmartApply toolbar icon again.
- **Refreshing a Page**: If a webpage is refreshed while the panel is open, SmartApply invalidates stale field references and rescans the live page automatically (once reloaded; enable **"Stay open after page reloads on this site"** in the extension's **Settings** tab if you want zero-click auto-reopen after full browser refreshes on a specific site).

---

## 12. Common Errors and Solutions

| Error / Symptom | Likely Cause | How to Verify | Exact Solution |
|---|---|---|---|
| `ERR_CONNECTION_REFUSED` on `127.0.0.1:5173` or `127.0.0.1:8000` | Frontend or backend server is not running | Check terminals or run `Invoke-WebRequest http://127.0.0.1:8000/api/health` | Start the backend in Terminal 2 and frontend in Terminal 3 (or run `.\start.ps1`). |
| Opening `http://127.0.0.1:8000/` returns `{"detail":"Not Found"}` | Expected behavior — FastAPI mounts routes under `/api` | Visit `http://127.0.0.1:8000/api/health` | Open the web UI at `http://127.0.0.1:5173/` and check API health at `http://127.0.0.1:8000/api/health`. |
| MongoDB connection failure / `ServerSelectionTimeoutError` / `"database": false` in `/api/health` | `MongoDB` service stopped or wrong `MONGO_URL` | Run `Get-Service MongoDB` | Run `Start-Service MongoDB` (Admin PowerShell) and confirm `MONGO_URL=mongodb://127.0.0.1:27017` in `backend/.env`. |
| Missing Python dependencies / `No matching distribution found for emergentintegrations==0.2.2` | Ran `pip install -r backend/requirements.txt` without filtering the private package | Inspect `backend/requirements.txt` | Install `backend/requirements-local.txt` (excluding `emergentintegrations==0.2.2`) as shown in Section 4. |
| Missing npm dependencies / Vite command not found | `npm install` was not run inside `frontend/` | Check if `frontend/node_modules` exists | Run `cd frontend; npm.cmd install`. |
| `ConfigError: MONGO_URL and DB_NAME are required` or CORS errors | Missing `backend/.env` or wrong `ALLOWED_ORIGINS` | Check `backend/.env` exists and has all keys | Copy `backend/.env.example` to `backend/.env` and include `http://127.0.0.1:5173` in `ALLOWED_ORIGINS`. |
| `"Authentication is not configured"` or Clerk sign-in fails | Missing/invalid Clerk keys in `backend/.env` | Visit `http://127.0.0.1:8000/api/clerk/config` | Add valid `CLERK_PUBLISHABLE_KEY` (`pk_test_...`) and `CLERK_SECRET_KEY` (`sk_test_...`) in `backend/.env`, then restart backend. |
| `"AI provider is not configured"` (HTTP 503) | No AI API key set in `backend/.env` | Visit `http://127.0.0.1:8000/api/health` (`"ai_configured": false`) | Add `GEMINI_API_KEY` or `OPENAI_API_KEY` to `backend/.env` and restart backend. |
| AI provider errors (HTTP 502) | Expired/unfunded AI key, wrong `LLM_MODEL`, or `EMERGENT_LLM_KEY` set without private package | Check backend terminal logs | Verify quota/billing on your AI key, ensure `EMERGENT_LLM_KEY` is blank locally, and verify `LLM_MODEL` matches your provider. |
| Extension shows **Not paired** | No `sa_...` token saved in extension Settings | Open extension Settings tab | Generate a token in `http://127.0.0.1:5173/settings`, paste it into Extension token, and click **Save and test**. |
| Extension shows **Token expired** or `401` errors | Token expired or was revoked in web app | Check **Access tokens** table in web app Settings | Generate a new token in web app Settings and save it in the extension Settings tab. |
| Extension shows **Offline** / **Cannot reach the SmartApply server** | Backend stopped or wrong Server URL (e.g., `/api` appended or `https://` used for localhost) | Test `http://127.0.0.1:8000/api/health` in browser | Start backend on port `8000` and set Server URL to `http://127.0.0.1:8000`. |
| Extension load error / missing manifest in `chrome://extensions` | Selected root folder or `smartapply-extension.zip` instead of extracted `extension/` folder | Check folder contains `manifest.json` | Unzip if downloaded, then select the folder directly containing `manifest.json`. |
| Form fields not detected on a page | Page uses cross-origin iframe, restricted `chrome://` page, or form hasn't opened yet | Click **Allow embedded forms on this page** in extension Settings | Open the application form modal/page first; grant embedded frame permission in extension Settings if the form is inside an iframe. |
| Extension changes not visible after code edits | Browser cached previous unpacked extension version | Check extension timestamp/behavior | Go to `chrome://extensions` or `edge://extensions` and click the **Reload** icon on **SmartApply AI**, then refresh the target webpage. |
| Persistent panel does not appear on click or after refresh | Page is a restricted URL (`chrome://`, `file://`, Web Store), or `activeTab` needs re-activation after hard refresh | Look at tab URL and extension badge/popup | Use standard `http://` or `https://` pages; click the SmartApply icon once after a hard reload (or enable **"Stay open after page reloads on this site"** in extension Settings). |

---

## 13. Quick Start Commands

For users who have already completed installation and `.env` configuration:

### Start All Services (Windows PowerShell)

```powershell
# 1. Start MongoDB (if not already running)
Start-Service MongoDB

# 2. Terminal A — Start Backend
cd backend
..\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload

# 3. Terminal B — Start Frontend
cd frontend
npm.cmd run dev
```

*(Or run `.\start.ps1` from the project root to start MongoDB, backend, and frontend together.)*

### Open SmartApply & Test

- Web App: `http://127.0.0.1:5173/`
- Practice Google Form: `http://127.0.0.1:5173/practice/google_form.html`
- Backend Health: `http://127.0.0.1:8000/api/health`

### Reload Browser Extension After Updates

1. Open `chrome://extensions/` (or `edge://extensions/`).
2. Click the **Reload** icon on **SmartApply AI**.
3. Refresh your open form tab and click the pinned **SmartApply AI** icon.

### Stop Running Services Safely

- **Backend & Frontend terminals**: Press `Ctrl + C` in each terminal.
- **MongoDB (optional; usually safe to leave running as a background service)**:
  ```powershell
  Stop-Service MongoDB
  ```

