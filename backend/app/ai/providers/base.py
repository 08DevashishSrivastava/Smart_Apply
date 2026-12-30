"""Abstract base for LLM providers.

All providers must implement the async ``generate`` method so that
the rest of the application remains decoupled from any specific vendor.
"""
from __future__ import annotations

from abc import ABC, abstractmethod


class LLMProvider(ABC):
    """Interface that every concrete LLM provider must implement."""

    @abstractmethod
    async def generate(
        self,
        prompt: str,
        system_prompt: str = "",
        max_tokens: int = 500,
        temperature: float = 0.4,
    ) -> str:
        """Generate a text response from the model.

        Args:
            prompt: The user / context prompt containing candidate info and question.
            system_prompt: The system-level instruction that shapes model behaviour.
            max_tokens: Maximum number of tokens in the response.
            temperature: Sampling temperature (lower = more deterministic).

        Returns:
            The model-generated text string.

        Raises:
            LLMConfigurationError: If the provider is not properly configured.
            LLMProviderError: If the upstream API returns an error.
            LLMTimeoutError: If the request exceeds the timeout threshold.
        """
