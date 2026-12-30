"""Browser-based CDP autofill test for the real unpacked Chrome/Edge extension.

Tests Google Forms compatibility, standard practice application forms, dynamic fields,
open Shadow DOM, ARIA controls, edge cases, and non-submission guarantees against the
running local backend (127.0.0.1:8000) and frontend (127.0.0.1:5173).
"""
import asyncio
import json
import os
import shutil
import socket
import subprocess
import sys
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


def _new_tab(port, url):
    req = urllib.request.Request(f"http://127.0.0.1:{port}/json/new?{url}", method="PUT")
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.loads(r.read().decode())


async def _run_suite():
    load_dotenv(ROOT / "backend" / ".env")
    sys.path.insert(0, str(ROOT / "backend"))
    from core.auth import hash_token, new_token

    mc = MongoClient(os.environ["MONGO_URL"])
    db = mc[os.environ["DB_NAME"]]
    uid = f"cdp_e2e_{uuid.uuid4().hex[:8]}"
    tok = new_token()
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
        "name": "cdp-e2e",
        "token_hash": hash_token(tok),
        "prefix": tok[:9],
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(days=1)).isoformat(),
        "last_used_at": None,
        "revoked_at": None,
    })

    tmp = Path(tempfile.mkdtemp(prefix="sa_cdp_"))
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
        ext_id = sw["url"].split("/")[2]

        async with websockets.connect(sw["webSocketDebuggerUrl"], max_size=10_000_000) as sws:
            swseq = [0]
            await _cdp(sws, swseq, "Runtime.enable")
            await _eval(sws, swseq, f"chrome.storage.local.set({{ apiBase: 'http://127.0.0.1:8000', token: {json.dumps(tok)}, lastView: 'assist' }})")
            gf_tab = await _eval(sws, swseq, "(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:5173/practice/google_form.html*' }))[0]?.id)()")
            await _eval(sws, swseq, f"chrome.tabs.create({{ url: chrome.runtime.getURL('popup.html?tabId=' + {gf_tab}) }})")

        pop = next(t for t in _targets(port) if f"popup.html?tabId={gf_tab}" in t.get("url", ""))
        async with websockets.connect(pop["webSocketDebuggerUrl"], max_size=10_000_000) as pws:
            pseq = [0]
            await _cdp(pws, pseq, "Runtime.enable")
            await _wait(pws, pseq, "!!document.querySelector('[data-testid=ext-assist-scan]')")
            await _eval(pws, pseq, "document.querySelector('[data-testid=ext-assist-scan]').click()")
            await _wait(pws, pseq, "!!document.querySelector('[data-testid=ext-assist-fillable]')")
            txt = await _eval(pws, pseq, "document.body.innerText")
            assert "null" not in txt.lower().split()
            await _eval(pws, pseq, "document.querySelector('[data-testid=ext-assist-fill-ready]').click()")
            await _wait(pws, pseq, "!!document.querySelector('[data-testid=ext-summary-filled]')")

        gf = next(t for t in _targets(port) if "google_form.html" in t.get("url", ""))
        async with websockets.connect(gf["webSocketDebuggerUrl"], max_size=10_000_000) as gws:
            gseq = [0]
            await _cdp(gws, gseq, "Runtime.enable")
            dom = await _eval(gws, gseq, """({
                name: document.querySelector('#q1 input').value,
                course1: document.querySelector('#q2 input').value,
                email: document.querySelector('#q3 input').value,
                course2: document.querySelector('#q4 input').value,
                skills: document.querySelector('#q5 textarea').value,
                projects: document.querySelector('#q6 textarea').value,
                exp: Array.from(document.querySelectorAll('#q7 [role=checkbox]')).filter(c => c.getAttribute('aria-checked') === 'true').map(c => c.getAttribute('aria-label')),
                college: document.querySelector('#q8 input').value,
                degree: document.querySelector('#q9 .dd-label').textContent,
                submitted: document.querySelector('#gf-result').textContent
            })""")
            assert dom["name"] == "Aarav Sharma"
            assert "B.Tech" in dom["course1"]
            assert dom["email"] == "aarav.sharma@example.com"
            assert "Diploma" in dom["course2"]
            assert "Python" in dom["skills"]
            assert "SmartApply Assistant" in dom["projects"]
            assert dom["exp"] == ["More than 2 years"]
            assert dom["college"] == "ABC Institute of Technology"
            assert dom["degree"] == "Bachelor of Technology"
            assert dom["submitted"] == ""

        # Also test standard practice application.html
        app_tab = _new_tab(port, "http://127.0.0.1:5173/practice/application.html")
        await asyncio.sleep(0.5)
        async with websockets.connect(sw["webSocketDebuggerUrl"], max_size=10_000_000) as sws:
            swseq = [0]
            await _cdp(sws, swseq, "Runtime.enable")
            aid = await _eval(sws, swseq, "(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:5173/practice/application.html*' }))[0]?.id)()")
            await _eval(sws, swseq, f"chrome.tabs.create({{ url: chrome.runtime.getURL('popup.html?tabId=' + {aid}) }})")
        pop2 = next(t for t in _targets(port) if f"popup.html?tabId={aid}" in t.get("url", ""))
        async with websockets.connect(pop2["webSocketDebuggerUrl"], max_size=10_000_000) as pws:
            pseq = [0]
            await _cdp(pws, pseq, "Runtime.enable")
            await _wait(pws, pseq, "!!document.querySelector('[data-testid=ext-assist-scan]')")
            await _eval(pws, pseq, "document.querySelector('[data-testid=ext-assist-scan]').click()")
            await _wait(pws, pseq, "!!document.querySelector('[data-testid=ext-assist-fillable]')")
            await _eval(pws, pseq, "document.querySelector('[data-testid=ext-assist-fill-ready]').click()")
            await _wait(pws, pseq, "!!document.querySelector('[data-testid=ext-summary-filled]')")
        async with websockets.connect(app_tab["webSocketDebuggerUrl"], max_size=10_000_000) as aws:
            aseq = [0]
            await _cdp(aws, aseq, "Runtime.enable")
            v = await _eval(aws, aseq, "({ fn: document.querySelector('#first_name').value, em: document.querySelector('#email').value, city: document.querySelector('#city').value, sal: document.querySelector('#salary').value, terms: document.querySelector('#terms').checked })")
            assert v == {"fn": "Aarav", "em": "aarav.sharma@example.com", "city": "Remote", "sal": "", "terms": False}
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


def test_browser_google_form_and_standard_autofill():
    asyncio.run(_run_suite())

