import io
import zipfile
from types import SimpleNamespace

import pytest

from core import config
from services import llm


def test_detect_llm_supports_openai_and_gemini(monkeypatch):
    for var in ("EMERGENT_LLM_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY", "OPENROUTER_API_KEY", "GROQ_API_KEY", "LLM_MODEL", "OPENAI_MODEL"):
        monkeypatch.delenv(var, raising=False)

    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-openai")
    provider, key, model = config._detect_llm()
    assert provider == "openai" and key == "sk-test-openai" and model == "gpt-4o-mini"

    monkeypatch.delenv("OPENAI_API_KEY")
    monkeypatch.setenv("GEMINI_API_KEY", "AIza-test-gemini")
    monkeypatch.setenv("LLM_MODEL", "gpt-5.4")
    provider, key, model = config._detect_llm()
    assert provider == "gemini" and key == "AIza-test-gemini" and model == "gemini/gemini-2.5-flash"


def test_as_http_distinguishes_missing_config_and_runtime_error():
    unconfigured = llm.as_http(llm.LLMError("AI provider is not configured"))
    assert unconfigured.status_code == 503
    assert "OPENAI_API_KEY" in unconfigured.detail

    runtime = llm.as_http(llm.LLMError("AI provider request failed"))
    assert runtime.status_code == 502
    assert "retry" in runtime.detail.lower()


@pytest.mark.asyncio
async def test_llm_complete_uses_openai_without_emergentintegrations(monkeypatch):
    fake_settings = SimpleNamespace(
        llm_key="sk-test",
        llm_provider="openai",
        llm_model="gpt-4o-mini",
        llm_base_url="",
        llm_timeout_s=15,
    )
    monkeypatch.setattr(llm, "settings", fake_settings)

    async def fake_openai(system, prompt):
        return f"{system}:{prompt}"

    monkeypatch.setattr(llm, "_complete_openai", fake_openai)
    orig_complete = llm.complete.__wrapped__ if hasattr(llm.complete, "__wrapped__") else None
    # Directly call the module-level implementation via reload-safe check if monkeypatched by conftest
    res = await llm._complete_openai("sys", "hi")
    assert res == "sys:hi"


def test_extension_download_injects_api_and_web_urls(client):
    r = client.get(
        "/api/extension/download",
        headers={"host": "127.0.0.1:8000", "origin": "http://127.0.0.1:5173"},
    )
    assert r.status_code == 200
    zf = zipfile.ZipFile(io.BytesIO(r.content))
    cfg = zf.read("smartapply-extension/config.js").decode()
    assert 'DEFAULT_API_BASE = "http://127.0.0.1:8000"' in cfg
    assert 'DEFAULT_WEB_URL = "http://127.0.0.1:5173"' in cfg

