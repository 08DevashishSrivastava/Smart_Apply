"""End-to-end test of the real unpacked extension in Chrome against the running backend.

Requires: pip install playwright pytest; a Chrome/Chromium binary (CHROME_PATH); SA_API_BASE (server URL);
SA_CLERK_JWT (a Clerk session JWT for a test user whose profile has a resume uploaded).
Run: pytest extension/tests -q
"""
import json
import os
import shutil
import tempfile
import time
import urllib.request
from pathlib import Path

import pytest

pw = pytest.importorskip("playwright.sync_api")

EXT_DIR = Path(__file__).resolve().parents[1]
API = os.environ.get("SA_API_BASE", "").rstrip("/")
JWT = os.environ.get("SA_CLERK_JWT", "")
CHROME = os.environ.get("CHROME_PATH", "/usr/bin/google-chrome")
pytestmark = pytest.mark.skipif(not (API and JWT and Path(CHROME).exists()), reason="SA_API_BASE, SA_CLERK_JWT and Chrome are required")


def create_token():
    req = urllib.request.Request(f"{API}/api/extension/tokens", data=json.dumps({"name": "e2e", "expires_in_days": 1}).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {JWT}", "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))["token"]


@pytest.fixture(scope="module")
def env():
    tmp = Path(tempfile.mkdtemp())
    ext = tmp / "ext"
    shutil.copytree(EXT_DIR, ext, ignore=shutil.ignore_patterns("tests"))
    manifest = json.loads((ext / "manifest.json").read_text())
    manifest["host_permissions"] = [f"{API}/*"]  # test-only: stands in for the user's activeTab click
    (ext / "manifest.json").write_text(json.dumps(manifest))
    with pw.sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(str(tmp / "profile"), executable_path=CHROME, headless=False,
                                                   args=["--headless=new", f"--disable-extensions-except={ext}", f"--load-extension={ext}", "--no-sandbox"])
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker", timeout=15000)
        ext_id = sw.url.split("/")[2]
        token = create_token()
        sw.evaluate("([a, t]) => chrome.storage.local.set({ apiBase: a, token: t, lastView: 'overview' })", [API, token])
        site = ctx.new_page()
        site.goto(f"{API}/practice/application.html")
        tab_id = sw.evaluate("async (u) => (await chrome.tabs.query({ url: u + '/practice/*' }))[0].id", API)
        popup = ctx.new_page()
        popup.set_viewport_size({"width": 400, "height": 590})
        errors = []
        popup.on("pageerror", lambda e: errors.append(str(e)))
        popup.goto(f"chrome-extension://{ext_id}/popup.html?tabId={tab_id}")
        yield {"ctx": ctx, "sw": sw, "site": site, "popup": popup, "ext_id": ext_id, "tab_id": tab_id, "errors": errors}
        ctx.close()
    shutil.rmtree(tmp, ignore_errors=True)


def test_popup_loads_overview(env):
    p = env["popup"]
    p.wait_for_selector("[data-testid=ext-stat-completion]", timeout=20000)
    assert p.locator("[data-testid=ext-connection-status]").inner_text().strip() == "Connected"
    assert "%" in p.locator("[data-testid=ext-stat-completion]").inner_text()
    no_overflow = p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    assert no_overflow


def test_navigation_and_profile(env):
    p = env["popup"]
    p.click("[data-testid=ext-nav-profile]")
    p.wait_for_selector("[data-testid=ext-profile-name]", timeout=15000)
    assert p.locator("[data-testid=ext-profile-name]").inner_text() != ""


def test_job_extraction_and_analysis(env):
    p = env["popup"]
    p.click("[data-testid=ext-nav-job]")
    p.click("[data-testid=ext-job-extract]")
    p.wait_for_function("document.querySelector('[data-testid=ext-job-text]').value.length > 200", timeout=15000)
    assert "PostgreSQL" in p.locator("[data-testid=ext-job-text]").input_value()
    p.click("[data-testid=ext-job-analyze]")
    p.wait_for_selector("[data-testid=ext-job-result]", timeout=120000)
    assert p.locator("[data-testid=ext-job-title]").inner_text()


def test_scan_review_and_fill_without_submit(env):
    p, site = env["popup"], env["site"]
    p.click("[data-testid=ext-nav-assist]")
    p.click("[data-testid=ext-assist-scan]")
    p.wait_for_selector("[data-testid=ext-assist-fillable]", timeout=30000)
    assert p.locator("[data-testid=ext-assist-fill]").is_enabled()
    p.click("[data-testid=ext-assist-fill]")
    site.wait_for_function("document.querySelector('#email').value.includes('@')", timeout=15000)
    assert site.input_value("#first_name") == "Jane"
    assert site.input_value("#last_name") == "Doe"
    assert site.input_value("#job_id") == "NW-2291"  # read-only untouched
    assert site.input_value("#city") == "Remote"  # prefilled not overwritten by default
    assert site.input_value("#salary") == ""  # sensitive never filled
    assert site.input_value("#ref") == ""  # unrelated name field
    assert not site.is_checked("#terms")  # consent untouched
    assert not any(site.is_checked(s) for s in ("#g1", "#g2", "#g3"))
    assert site.inner_text("#result") == ""  # never submitted


def test_dynamic_fields_detected(env):
    p, site = env["popup"], env["site"]
    site.click("#add-edu")
    p.wait_for_selector("[data-testid=ext-assist-changed]", timeout=10000)


def test_backend_unavailable(env):
    p, sw = env["popup"], env["sw"]
    sw.evaluate("() => chrome.storage.local.set({ apiBase: 'https://127.0.0.1:9' })")
    p.click("[data-testid=ext-nav-overview]")
    p.wait_for_selector("[data-testid=ext-overview-error]", timeout=40000)
    sw.evaluate("(a) => chrome.storage.local.set({ apiBase: a })", API)


def test_no_runtime_errors(env):
    time.sleep(0.5)
    assert env["errors"] == []
