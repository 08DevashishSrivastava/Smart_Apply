"""Comprehensive browser CDP E2E tests for TASK 1: Persistent SmartApply Extension Panel.

Exercises all 13 persistence, tab-switching, minimize/restore, close, multi-tab isolation,
refresh-and-rescan, tab-close cleanup, Shadow DOM style/security isolation, theme toggle,
and autofill verification scenarios against the real backend and frontend servers.
"""
import asyncio
import hashlib
import json
import os
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import websockets
from dotenv import load_dotenv
from pymongo import MongoClient

ROOT = Path(__file__).resolve().parents[2]
EXT_SRC = ROOT / "extension"


def _find_browser():
    for p in (
        os.environ.get("CHROME_PATH", ""),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
    ):
        if p and Path(p).exists():
            return p
    return ""


def _servers_up():
    for url in ("http://127.0.0.1:8000/api/health", "http://127.0.0.1:5173/practice/google_form.html"):
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status != 200:
                    return False
        except Exception:
            return False
    return True


BROWSER = _find_browser()
pytestmark = pytest.mark.skipif(
    not (BROWSER and _servers_up()),
    reason="Local backend (127.0.0.1:8000), Vite frontend (127.0.0.1:5173), and Chrome/Edge are required.",
)


async def _cdp(ws, seq, method, params=None):
    seq[0] += 1
    cid = seq[0]
    await ws.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
    while True:
        msg = json.loads(await ws.recv())
        if msg.get("id") == cid:
            if "error" in msg:
                raise RuntimeError(f"CDP {method} error: {msg['error']}")
            return msg.get("result", {})


async def _eval(ws, seq, expr):
    res = await _cdp(ws, seq, "Runtime.evaluate", {"expression": expr, "awaitPromise": True, "returnByValue": True})
    if "exceptionDetails" in res:
        raise RuntimeError(f"JS error: {res['exceptionDetails']}")
    return res.get("result", {}).get("value")


async def _wait(ws, seq, expr, timeout=20.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        val = await _eval(ws, seq, expr)
        if val:
            return val
        await asyncio.sleep(0.2)
    raise TimeoutError(f"Timeout waiting for {expr}")


def _targets(port):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=5) as r:
        return json.loads(r.read().decode())


def _sr(expr):
    """Access element inside SmartApply Shadow DOM root."""
    return f"document.querySelector('#smartapply-panel-root')?.shadowRoot?.{expr}"


async def _run_persistent_suite():
    load_dotenv(ROOT / "backend" / ".env")

    mc = MongoClient(os.environ["MONGO_URL"])
    db = mc[os.environ["DB_NAME"]]
    uid = f"persist_e2e_{uuid.uuid4().hex[:8]}"
    # Matches backend/core/auth.py (TOKEN_PREFIX, new_token, hash_token) without importing FastAPI/Clerk.
    tok = "sa_" + secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)

    db.profiles.insert_one({
        "user_id": uid,
        "full_name": "Aarav Sharma",
        "first_name": "Aarav",
        "last_name": "Sharma",
        "email": "aarav.sharma@example.com",
        "phone": "+91 98765 43210",
        "location": "Bengaluru, India",
        "summary": "Backend engineer specializing in Python and FastAPI.",
        "links": {"linkedin": "https://linkedin.com/in/aaravsharma", "github": "https://github.com/aaravsharma"},
        "skills": ["Python", "TypeScript", "SQL", "FastAPI", "React", "PostgreSQL", "Docker", "Communication"],
        "education": [
            {"institution": "ABC Institute of Technology", "degree": "B.Tech", "course": "B.Tech in Computer Science and Engineering",
             "field": "Computer Science and Engineering", "start": "2021", "end": "2025", "grade": "8.9"},
            {"institution": "Metro Technical College", "degree": "Diploma", "course": "Diploma in Software Systems",
             "field": "Software Systems", "start": "2019", "end": "2021", "grade": "91%"},
        ],
        "experience": [
            {"title": "Software Engineer", "company": "Acme Corp", "start": "Jan 2023", "end": "Jan 2025", "type": "employment", "description": "Built APIs."},
            {"title": "Backend Intern", "company": "Northwind Labs", "start": "May 2022", "end": "Jul 2022", "type": "internship", "description": "Built REST APIs."},
        ],
        "projects": [{"name": "SmartApply Assistant", "description": "Job assistant with FastAPI and React.", "technologies": ["Python", "FastAPI", "React"]}],
        "created_at": now.isoformat(),
        "updated_at": now.isoformat(),
    })
    db.extension_tokens.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": uid,
        "name": "persist-e2e",
        "token_hash": hashlib.sha256(tok.encode()).hexdigest(),
        "prefix": tok[:9],
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(days=1)).isoformat(),
        "last_used_at": None,
        "revoked_at": None,
    })

    tmp = Path(tempfile.mkdtemp(prefix="sa_persist_"))
    ext_copy = tmp / "ext"
    shutil.copytree(EXT_SRC, ext_copy, ignore=shutil.ignore_patterns("tests"))
    manifest = json.loads((ext_copy / "manifest.json").read_text(encoding="utf-8"))
    manifest["host_permissions"] = ["http://127.0.0.1:5173/*", "http://127.0.0.1:8000/*"]
    (ext_copy / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()

    proc = subprocess.Popen([
        BROWSER, "--headless=new", f"--remote-debugging-port={port}", f"--user-data-dir={tmp / 'prof'}",
        f"--disable-extensions-except={ext_copy}", f"--load-extension={ext_copy}",
        "--no-sandbox", "--no-first-run", "--no-default-browser-check",
        "http://127.0.0.1:5173/practice/google_form.html",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    try:
        for _ in range(40):
            try:
                if _targets(port):
                    break
            except Exception:
                pass
            time.sleep(0.2)

        sw = None
        for _ in range(40):
            for t in _targets(port):
                if t.get("type") == "service_worker" and t.get("url", "").endswith("/background.js"):
                    try:
                        async with websockets.connect(t["webSocketDebuggerUrl"], max_size=5_000_000) as sws:
                            if await _eval(sws, [0], "typeof chrome !== 'undefined' && chrome.runtime?.getManifest?.().name") == "SmartApply AI":
                                sw = t
                                break
                    except Exception:
                        pass
            if sw:
                break
            time.sleep(0.2)
        assert sw, "SmartApply service worker did not start"

        async def sw_eval(expr):
            async with websockets.connect(sw["webSocketDebuggerUrl"], max_size=10_000_000) as sws:
                sseq = [0]
                await _cdp(sws, sseq, "Runtime.enable")
                return await _eval(sws, sseq, expr)

        # Pair extension and create Tab 2 (info tab) and Tab 3 (portal_dynamic.html)
        await sw_eval(f"chrome.storage.local.set({{ apiBase: 'http://127.0.0.1:8000', token: {json.dumps(tok)} }})")
        tab1_id = await sw_eval("(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:5173/practice/google_form.html*' }))[0]?.id)()")
        tab2_id = await sw_eval("(async () => (await chrome.tabs.create({ url: 'http://127.0.0.1:5173/practice/application.html', active: false })).id)()")
        tab3_id = await sw_eval("(async () => (await chrome.tabs.create({ url: 'http://127.0.0.1:5173/practice/portal_dynamic.html', active: false })).id)()")
        assert tab1_id and tab2_id and tab3_id

        # ------------------------------------------------------------------
        # SCENARIO 1 & 2: Open SmartApply on Tab 1 (Google Form), scan & fill
        # ------------------------------------------------------------------
        await sw_eval(f"""(async () => {{
            const tab = await chrome.tabs.get({tab1_id});
            chrome.action.onClicked.dispatch(tab);
        }})()""")

        t1 = next(t for t in _targets(port) if "google_form.html" in t.get("url", ""))
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            await _wait(ws1, seq1, f"!!{_sr('querySelector(\"[data-testid=ext-assist-scan]\")')}")

            # Verify no duplicate panel roots, Shadow DOM isolated, no token in webpage localStorage
            counts = await _eval(ws1, seq1, """({
                roots: document.querySelectorAll('#smartapply-panel-root').length,
                hostVisible: getComputedStyle(document.querySelector('#smartapply-panel-root')).display !== 'none',
                lsHasToken: Object.values(localStorage).some(v => v.includes('sa_')),
                ssHasToken: Object.values(sessionStorage).some(v => v.includes('sa_'))
            })""")
            assert counts == {"roots": 1, "hostVisible": True, "lsHasToken": False, "ssHasToken": False}

            # Verify connected status
            conn_txt = await _wait(ws1, seq1, f"({_sr('querySelector(\"#conn-text\")?.textContent')}) === 'Connected'")
            assert conn_txt is True

            # Toggle theme Dark -> Light -> Dark
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-theme-toggle]\").click()')}")
            assert await _eval(ws1, seq1, "document.querySelector('#smartapply-panel-root').dataset.theme") == "light"
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-theme-toggle]\").click()')}")
            assert await _eval(ws1, seq1, "document.querySelector('#smartapply-panel-root').dataset.theme") == "dark"

            # Scan form
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-assist-scan]\").click()')}")
            await _wait(ws1, seq1, f"!!{_sr('querySelector(\"[data-testid=ext-assist-fillable]\")')}")

            # Edit first field value manually and enter a custom freeform question
            await _eval(ws1, seq1, f"""(() => {{
                const sr = document.querySelector('#smartapply-panel-root').shadowRoot;
                const inp = sr.querySelector('[data-testid=\"ext-field-value-0|gf1\"]');
                inp.value = 'Aarav K. Sharma';
                inp.dispatchEvent(new Event('input', {{ bubbles: true }}));
                const q = sr.querySelector('[data-testid=\"ext-question-input\"]');
                q.value = 'Why do you want to join Northwind?';
                q.dispatchEvent(new Event('input', {{ bubbles: true }}));
            }})()""")

            # Scroll panel down and click Fill All Ready
            await _eval(ws1, seq1, f"""(() => {{
                const sr = document.querySelector('#smartapply-panel-root').shadowRoot;
                sr.querySelector('#view').scrollTop = 180;
                sr.querySelector('#view').dispatchEvent(new Event('scroll'));
                sr.querySelector('[data-testid=\"ext-assist-fill-ready\"]').click();
            }})()""")
            await _wait(ws1, seq1, f"!!{_sr('querySelector(\"[data-testid=ext-summary-filled]\")')}")
            assert await _eval(ws1, seq1, "document.querySelector('#q1 input').value") == "Aarav K. Sharma"

        # Seed an answer in tabState to simulate generated AI answer persistence alongside manual question
        await sw_eval(f"""(async () => {{
            const k = 'tabState:{tab1_id}';
            const st = (await chrome.storage.session.get(k))[k];
            st.freeAnswer = {{ answer: 'I build backend APIs with Python and FastAPI.', grounded: true, warnings: [], unsupported_claims: [] }};
            await chrome.storage.session.set({{ [k]: st }});
        }})()""")

        # ------------------------------------------------------------------
        # SCENARIO 3, 4, 5, 6, 7: Switch to Tab 2 and return to Tab 1
        # ------------------------------------------------------------------
        await sw_eval(f"chrome.tabs.update({tab2_id}, {{ active: true }})")
        await asyncio.sleep(0.5)
        # Tab 2 should NOT have SmartApply mounted since user did not open it there
        t2 = next(t for t in _targets(port) if "application.html" in t.get("url", ""))
        async with websockets.connect(t2["webSocketDebuggerUrl"], max_size=10_000_000) as ws2:
            seq2 = [0]
            await _cdp(ws2, seq2, "Runtime.enable")
            assert await _eval(ws2, seq2, "document.querySelectorAll('#smartapply-panel-root').length") == 0

        # Return to Tab 1 -> panel must ALREADY be visible with all previous state!
        await sw_eval(f"chrome.tabs.update({tab1_id}, {{ active: true }})")
        await asyncio.sleep(0.5)
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            state_t1 = await _eval(ws1, seq1, """(() => {
                const root = document.querySelector('#smartapply-panel-root');
                const sr = root?.shadowRoot;
                return {
                    roots: document.querySelectorAll('#smartapply-panel-root').length,
                    visible: root && getComputedStyle(root).display !== 'none',
                    shellVisible: sr && !sr.querySelector('[data-testid=ext-panel-shell]').classList.contains('hidden'),
                    nameEdit: sr?.querySelector('[data-testid=\"ext-field-value-0|gf1\"]')?.value,
                    filledSummary: sr?.querySelector('[data-testid=ext-summary-filled]')?.textContent,
                    freeQ: sr?.querySelector('[data-testid=ext-question-input]')?.value,
                    checkedCount: sr?.querySelectorAll('[data-testid^=ext-field-check-]:checked').length,
                    fillStatusBadge: sr?.querySelector('[data-testid=\"ext-fill-status-0|gf1\"]')?.textContent,
                    formSubmitted: document.querySelector('#gf-result').textContent
                };
            })()""")
            print("Tab 1 after switching away and back:", state_t1)
            assert state_t1["roots"] == 1
            assert state_t1["visible"] is True and state_t1["shellVisible"] is True
            assert state_t1["nameEdit"] == "Aarav K. Sharma"
            assert "filled" in state_t1["filledSummary"]
            assert state_t1["freeQ"] == "Why do you want to join Northwind?"
            assert state_t1["checkedCount"] >= 8
            assert state_t1["fillStatusBadge"] == "filled & verified"
            assert state_t1["formSubmitted"] == ""

            # --------------------------------------------------------------
            # SCENARIO 8: Minimize and Restore across tab switches
            # --------------------------------------------------------------
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-panel-minimize]\").click()')}")
            assert await _eval(ws1, seq1, f"!{_sr('querySelector(\"[data-testid=ext-panel-minimized-bar]\").classList.contains(\"hidden\")')}")
            assert await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-panel-shell]\").classList.contains(\"hidden\")')}")

        await sw_eval(f"chrome.tabs.update({tab2_id}, {{ active: true }})")
        await asyncio.sleep(0.3)
        await sw_eval(f"chrome.tabs.update({tab1_id}, {{ active: true }})")
        await asyncio.sleep(0.4)
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            # Still minimized after returning; now click Restore
            assert await _eval(ws1, seq1, f"!{_sr('querySelector(\"[data-testid=ext-panel-minimized-bar]\").classList.contains(\"hidden\")')}")
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-panel-restore]\").click()')}")
            assert await _eval(ws1, seq1, f"!{_sr('querySelector(\"[data-testid=ext-panel-shell]\").classList.contains(\"hidden\")')}")

            # --------------------------------------------------------------
            # SCENARIO 11: Refresh webpage while open -> restores & rescans!
            # --------------------------------------------------------------
            await _eval(ws1, seq1, "location.reload()")
        await asyncio.sleep(1.5)
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            await _wait(ws1, seq1, f"!!{_sr('querySelector(\"[data-testid=ext-assist-rescanned]\")')}", timeout=20)
            after_reload = await _eval(ws1, seq1, """(() => {
                const sr = document.querySelector('#smartapply-panel-root').shadowRoot;
                return {
                    visible: getComputedStyle(document.querySelector('#smartapply-panel-root')).display !== 'none',
                    nameRestored: sr.querySelector('[data-testid=\"ext-field-value-0|gf1\"]')?.value,
                    answerRestored: sr.querySelector('[data-testid=ext-answer-text]')?.value,
                    staleFillCleared: !sr.querySelector('[data-testid=ext-summary-filled]'),
                };
            })()""")
            print("Tab 1 after page refresh:", after_reload)
            assert after_reload["visible"] is True
            assert after_reload["nameRestored"] == "Aarav K. Sharma"
            assert "FastAPI" in after_reload["answerRestored"]
            assert after_reload["staleFillCleared"] is True

            # Verify filling works on fresh DOM after refresh
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-assist-fill-ready]\").click()')}")
            await _wait(ws1, seq1, f"!!{_sr('querySelector(\"[data-testid=ext-summary-filled]\")')}")
            assert await _eval(ws1, seq1, "document.querySelector('#q1 input').value") == "Aarav K. Sharma"

        # ------------------------------------------------------------------
        # SCENARIO 10: Independent state across Tab 1 (Google Form) and Tab 3 (Portal)
        # ------------------------------------------------------------------
        await sw_eval(f"chrome.tabs.update({tab3_id}, {{ active: true }})")
        await asyncio.sleep(0.3)
        await sw_eval(f"""(async () => {{
            const tab = await chrome.tabs.get({tab3_id});
            chrome.action.onClicked.dispatch(tab);
        }})()""")
        t3 = next(t for t in _targets(port) if "portal_dynamic.html" in t.get("url", ""))
        async with websockets.connect(t3["webSocketDebuggerUrl"], max_size=10_000_000) as ws3:
            seq3 = [0]
            await _cdp(ws3, seq3, "Runtime.enable")
            await _wait(ws3, seq3, f"!!{_sr('querySelector(\"[data-testid=ext-assist-scan]\")')}")
            await _eval(ws3, seq3, f"{_sr('querySelector(\"[data-testid=ext-assist-scan]\").click()')}")
            await _wait(ws3, seq3, f"!!{_sr('querySelector(\"[data-testid=ext-assist-fillable]\")')}")
            # Switch Tab 3 view to Job
            await _eval(ws3, seq3, f"{_sr('querySelector(\"[data-testid=ext-nav-job]\").click()')}")
            await _wait(ws3, seq3, f"!!{_sr('querySelector(\"[data-testid=ext-job-text]\")')}")

        # Switch back to Tab 1 -> Tab 1 is still on Assistant with Google Form fields (NOT portal fields or Job tab!)
        await sw_eval(f"chrome.tabs.update({tab1_id}, {{ active: true }})")
        await asyncio.sleep(0.4)
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            t1_check = await _eval(ws1, seq1, f"({{ view: {_sr('querySelector(\"#tabs button.active\")?.dataset?.view')}, gfField: !!{_sr('querySelector(\"[data-testid=\\\"ext-field-0|gf1\\\"]\")')} }})")
            assert t1_check == {"view": "assist", "gfField": True}

            # --------------------------------------------------------------
            # SCENARIO 9: Explicit Close -> stays closed across tab switch & reload!
            # --------------------------------------------------------------
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-panel-close]\").click()')}")
            await asyncio.sleep(0.2)
            assert await _eval(ws1, seq1, "getComputedStyle(document.querySelector('#smartapply-panel-root')).display") == "none"

        await sw_eval(f"chrome.tabs.update({tab3_id}, {{ active: true }})")
        await asyncio.sleep(0.3)
        await sw_eval(f"chrome.tabs.update({tab1_id}, {{ active: true }})")
        await asyncio.sleep(0.4)
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            assert await _eval(ws1, seq1, "getComputedStyle(document.querySelector('#smartapply-panel-root')).display") == "none"
            await _eval(ws1, seq1, "location.reload()")
        await asyncio.sleep(1.2)
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            assert await _eval(ws1, seq1, "document.querySelector('#smartapply-panel-root') === null || getComputedStyle(document.querySelector('#smartapply-panel-root')).display === 'none'")

        # ------------------------------------------------------------------
        # SCENARIO 12: Tab close cleans up tabState:<tabId> in session storage
        # ------------------------------------------------------------------
        assert await sw_eval(f"(async () => !!(await chrome.storage.session.get('tabState:{tab3_id}'))['tabState:{tab3_id}'])()") is True
        await sw_eval(f"chrome.tabs.remove({tab3_id})")
        await asyncio.sleep(0.5)
        assert await sw_eval(f"(async () => (await chrome.storage.session.get('tabState:{tab3_id}'))['tabState:{tab3_id}'] ?? null)()") is None

        # ------------------------------------------------------------------
        # SCENARIO 13: Reopen closed panel & verify Settings/Overview/Profile views
        # ------------------------------------------------------------------
        await sw_eval(f"""(async () => {{
            const tab = await chrome.tabs.get({tab1_id});
            chrome.action.onClicked.dispatch(tab);
        }})()""")
        async with websockets.connect(t1["webSocketDebuggerUrl"], max_size=10_000_000) as ws1:
            seq1 = [0]
            await _cdp(ws1, seq1, "Runtime.enable")
            await _wait(ws1, seq1, "!!document.querySelector('#smartapply-panel-root') && getComputedStyle(document.querySelector('#smartapply-panel-root')).display !== 'none'")
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-nav-overview]\").click()')}")
            await _wait(ws1, seq1, f"!!{_sr('querySelector(\"[data-testid=ext-stat-completion]\")')}")
            await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-nav-profile]\").click()')}")
            await _wait(ws1, seq1, f"!!{_sr('querySelector(\"[data-testid=ext-profile-name]\")')}")
            assert await _eval(ws1, seq1, f"{_sr('querySelector(\"[data-testid=ext-profile-name]\").textContent')}") == "Aarav Sharma"

        # Navigating to a different origin cleans up tab state
        await sw_eval(f"chrome.tabs.update({tab1_id}, {{ url: 'http://localhost:5173/practice/application.html' }})")
        await asyncio.sleep(0.8)
        assert await sw_eval(f"(async () => (await chrome.storage.session.get('tabState:{tab1_id}'))['tabState:{tab1_id}'] ?? null)()") is None

        print("ALL 13 PERSISTENT PANEL SCENARIOS PASSED!")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        db.profiles.delete_many({"user_id": uid})
        db.extension_tokens.delete_many({"user_id": uid})
        mc.close()
        shutil.rmtree(tmp, ignore_errors=True)


def test_persistent_panel_all_13_scenarios():
    asyncio.run(_run_persistent_suite())
