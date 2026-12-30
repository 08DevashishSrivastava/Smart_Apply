"""OpenAI chat-completion provider.

Wraps the openai Python SDK.  API key and model are read from application
settings so they are never hardcoded.  All upstream errors are translated
into structured AppExceptions so the API layer never leaks tracebacks.
"""
from __future__ import annotations

import asyncio
import logging

from app.ai.providers.base import LLMProvider
from app.core.config import settings
from app.core.exceptions import LLMConfigurationError, LLMProviderError, LLMTimeoutError

logger = logging.getLogger(__name__)


class OpenAIProvider(LLMProvider):
    """LLM provider backed by OpenAI's chat-completion API."""

    def __init__(self) -> None:
        # Defer heavy import so the provider is only loaded when needed.
        # This also makes unit-testing easier — tests that mock the provider
        # never actually import `openai`.
        self._client = None

    def _get_client(self):
        """Lazily create the AsyncOpenAI client, validating the API key first."""
        if self._client is not None:
            return self._client

        api_key = settings.OPENAI_API_KEY
        if not api_key or api_key.strip() == "":
            raise LLMConfigurationError(
                message=(
                    "OPENAI_API_KEY is not set. "
                    "Add OPENAI_API_KEY=sk-... to your .env file and restart the server."
                )
            )

        try:
            from openai import AsyncOpenAI  # noqa: PLC0415
        except ImportError as exc:
            raise LLMConfigurationError(
                message=(
                    "The 'openai' package is not installed. "
                    "Run: pip install openai>=1.30.0"
                )
            ) from exc

        self._client = AsyncOpenAI(api_key=api_key)
        return self._client

    async def generate(
        self,
        prompt: str,
        system_prompt: str = "",
        max_tokens: int = 500,
        temperature: float = 0.4,
    ) -> str:
        """Call the OpenAI chat-completion API and return the response text.

        Raises:
            LLMConfigurationError: API key missing or openai package not installed.
            LLMTimeoutError: Request exceeded LLM_TIMEOUT_SECONDS.
            LLMProviderError: Any other upstream API failure.
        """
        client = self._get_client()
        model = settings.OPENAI_MODEL or "gpt-4o-mini"
        timeout = float(settings.LLM_TIMEOUT_SECONDS)

        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        try:
            response = await asyncio.wait_for(
                client.chat.completions.create(
                    model=model,
                    messages=messages,
                    max_tokens=max_tokens,
                    temperature=temperature,
                ),
                timeout=timeout,
            )
            text = response.choices[0].message.content or ""
            return text.strip()

        except asyncio.TimeoutError as exc:
            logger.warning("OpenAI request timed out after %ss", timeout)
            raise LLMTimeoutError() from exc

        except Exception as exc:
            # Avoid logging any candidate data — log error type only.
            error_type = type(exc).__name__
            logger.error("OpenAI provider error: %s", error_type)

            # Re-raise structured errors already set by us.
            from app.core.exceptions import AppException  # noqa: PLC0415
            if isinstance(exc, AppException):
                raise

            raise LLMProviderError(
                message="The AI provider returned an error. Please try again shortly."
            ) from exc
