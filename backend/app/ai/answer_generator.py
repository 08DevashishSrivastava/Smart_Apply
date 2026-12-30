"""Answer generator service — orchestrates the Phase 4 AI pipeline.

Pipeline:
  1. Validate inputs
  2. Classify question type
  3. Build evidence context
  4. Construct grounded prompt
  5. Call LLM provider
  6. Validate grounding
  7. Optionally regenerate once with stricter prompt
  8. Return ApplicationAnswerResponse

The LLMProvider is injected so tests can supply a MockLLMProvider without
making real API calls.
"""
from __future__ import annotations

import logging
from typing import Optional

from app.ai.classifier import classify_question
from app.ai.context_builder import build_context
from app.ai.grounding import validate_grounding
from app.ai.prompts.application_answer import (
    SYSTEM_PROMPT,
    SYSTEM_PROMPT_STRICT,
    build_answer_prompt,
)
from app.ai.providers.base import LLMProvider
from app.core.config import settings
from app.schemas.ai import ApplicationAnswerResponse
from app.schemas.profile import CandidateProfile

logger = logging.getLogger(__name__)

# Maximum number of regeneration attempts when grounding fails
_MAX_REGENERATIONS = 1


class AnswerGenerator:
    """Generates evidence-grounded job application answers via an LLM provider.

    Instantiate with a concrete LLMProvider implementation.  Use the singleton
    ``answer_generator`` below for production; inject a mock for testing.
    """

    def __init__(self, provider: LLMProvider) -> None:
        self._provider = provider

    async def generate(
        self,
        profile: CandidateProfile,
        job_description: str,
        question: str,
        tone: str = "professional",
        max_words: int = 120,
        company_name: str = "",
        job_title: str = "",
        language: str = "",
    ) -> ApplicationAnswerResponse:
        """Run the full generation pipeline.

        Args:
            profile: Structured candidate profile loaded from the database.
            job_description: Full job description text.
            question: The application question to answer.
            tone: Desired writing tone.
            max_words: Approximate word count ceiling for the answer.
            company_name: Optional company name for personalisation.
            job_title: Optional job title for personalisation.
            language: Optional target language.

        Returns:
            Structured ApplicationAnswerResponse with grounding metadata.
        """
        # Step 1 — Input validation (basic guards; Pydantic handles schema validation)
        question = (question or "").strip()
        job_description = (job_description or "").strip()
        if not question:
            raise ValueError("Application question must not be empty.")
        if not job_description:
            raise ValueError("Job description must not be empty.")

        # Step 2 — Classify question type
        question_type = classify_question(question)
        logger.info("Question classified as: %s", question_type)

        # Step 3 — Build candidate context + evidence list
        context, evidence_list = build_context(
            profile=profile,
            question=question,
            job_description=job_description,
            question_type=question_type,
        )

        # Step 4 — Build prompt (first attempt, not strict)
        user_prompt = build_answer_prompt(
            context=context,
            question=question,
            question_type=question_type,
            tone=tone,
            max_words=max_words,
            company_name=company_name,
            job_title=job_title,
            language=language,
            strict=False,
        )

        # Step 5 — Call LLM
        max_tokens = min(settings.LLM_MAX_TOKENS, max_words * 6)
        generated = await self._provider.generate(
            prompt=user_prompt,
            system_prompt=SYSTEM_PROMPT,
            max_tokens=max_tokens,
            temperature=0.4,
        )

        if not generated or not generated.strip():
            logger.warning("LLM returned empty response; using fallback message.")
            generated = (
                "I was unable to generate a response at this time. "
                "Please try again or rephrase your question."
            )

        # Step 6 — Validate grounding
        grounding = validate_grounding(
            generated_text=generated,
            evidence_list=evidence_list,
        )

        # Step 7 — Regenerate once with stricter prompt if grounding failed
        if not grounding.grounded and _MAX_REGENERATIONS > 0:
            logger.info("Grounding failed — regenerating with strict prompt.")
            strict_prompt = build_answer_prompt(
                context=context,
                question=question,
                question_type=question_type,
                tone=tone,
                max_words=max_words,
                company_name=company_name,
                job_title=job_title,
                language=language,
                strict=True,
            )
            regenerated = await self._provider.generate(
                prompt=strict_prompt,
                system_prompt=SYSTEM_PROMPT_STRICT,
                max_tokens=max_tokens,
                temperature=0.2,  # lower temperature for stricter adherence
            )
            if regenerated and regenerated.strip():
                strict_grounding = validate_grounding(
                    generated_text=regenerated,
                    evidence_list=evidence_list,
                )
                if strict_grounding.grounded:
                    # Regeneration succeeded
                    logger.info("Strict regeneration passed grounding check.")
                    return ApplicationAnswerResponse(
                        answer=regenerated,
                        question_type=question_type,
                        grounded=True,
                        confidence=strict_grounding.confidence,
                        evidence_used=evidence_list,
                        warnings=[],
                    )
                else:
                    # Use the regenerated version but keep the warnings
                    grounding = strict_grounding
                    generated = regenerated

        # Step 8 — Return structured output
        return ApplicationAnswerResponse(
            answer=generated,
            question_type=question_type,
            grounded=grounding.grounded,
            confidence=grounding.confidence,
            evidence_used=evidence_list,
            warnings=grounding.warnings,
        )


# ---------------------------------------------------------------------------
# Production singleton — uses OpenAI provider by default
# ---------------------------------------------------------------------------


def _build_default_provider() -> LLMProvider:
    """Build the production LLM provider based on the LLM_PROVIDER setting."""
    provider_name = (settings.LLM_PROVIDER or "openai").lower()
    if provider_name == "openai":
        from app.ai.providers.openai_provider import OpenAIProvider  # noqa: PLC0415
        return OpenAIProvider()
    raise ValueError(
        f"Unsupported LLM_PROVIDER: '{provider_name}'. "
        "Currently supported: 'openai'."
    )


def get_answer_generator(provider: Optional[LLMProvider] = None) -> AnswerGenerator:
    """Factory that returns an AnswerGenerator.

    In production, call without arguments to get the default OpenAI-backed generator.
    In tests, pass a MockLLMProvider to avoid real API calls.
    """
    if provider is None:
        provider = _build_default_provider()
    return AnswerGenerator(provider=provider)
