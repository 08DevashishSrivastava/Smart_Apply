import asyncio
import json
import logging
import re
import uuid

from fastapi import HTTPException

from core.config import settings

log = logging.getLogger("smartapply.llm")


class LLMError(Exception):
    pass


async def _complete_emergent(system: str, prompt: str) -> str:
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone
    except ImportError as exc:
        raise LLMError("emergentintegrations package is not installed; use OPENAI_API_KEY or GEMINI_API_KEY instead") from exc

    chat = LlmChat(api_key=settings.llm_key, session_id=f"sa-{uuid.uuid4()}", system_message=system).with_model(
        "openai", settings.llm_model
    )
    parts = []
    async for ev in chat.stream_message(UserMessage(text=prompt)):
        if isinstance(ev, TextDelta):
            parts.append(ev.content)
        elif isinstance(ev, StreamDone):
            break
    return "".join(parts).strip()


async def _complete_openai(system: str, prompt: str) -> str:
    from openai import AsyncOpenAI

    kwargs = {"api_key": settings.llm_key, "timeout": settings.llm_timeout_s}
    if settings.llm_base_url:
        kwargs["base_url"] = settings.llm_base_url
    client = AsyncOpenAI(**kwargs)
    try:
        resp = await client.chat.completions.create(
            model=settings.llm_model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
        )
        return (resp.choices[0].message.content or "").strip()
    finally:
        await client.close()


async def _complete_litellm(system: str, prompt: str) -> str:
    import litellm

    kwargs = {
        "model": settings.llm_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        "api_key": settings.llm_key,
        "timeout": settings.llm_timeout_s,
    }
    if settings.llm_base_url:
        kwargs["api_base"] = settings.llm_base_url
    resp = await litellm.acompletion(**kwargs)
    return (resp.choices[0].message.content or "").strip()


async def complete(system: str, prompt: str) -> str:
    """Single-turn completion via configured LLM provider."""
    if not settings.llm_key:
        raise LLMError("AI provider is not configured")

    async def _run() -> str:
        if settings.llm_provider == "emergent":
            return await _complete_emergent(system, prompt)
        if settings.llm_provider == "openai" and "/" not in settings.llm_model:
            return await _complete_openai(system, prompt)
        return await _complete_litellm(system, prompt)

    try:
        text = await asyncio.wait_for(_run(), timeout=settings.llm_timeout_s)
    except asyncio.TimeoutError:
        raise LLMError("AI provider timed out")
    except LLMError:
        raise
    except Exception as exc:
        log.warning("LLM call failed: %s", type(exc).__name__)
        raise LLMError("AI provider request failed")
    if not text:
        raise LLMError("AI provider returned an empty response")
    return text


def parse_json(text: str) -> dict:
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise LLMError("AI response was not valid JSON")
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        raise LLMError("AI response was not valid JSON")


async def complete_json(system: str, prompt: str) -> dict:
    return parse_json(await complete(system, prompt))


def as_http(exc: LLMError) -> HTTPException:
    msg = str(exc)
    if "not configured" in msg.lower() or "not installed" in msg.lower():
        return HTTPException(
            status_code=503,
            detail=f"{msg}. Add OPENAI_API_KEY or GEMINI_API_KEY in backend/.env to enable AI answers.",
        )
    return HTTPException(status_code=502, detail=f"{msg}. Please retry in a moment.")
