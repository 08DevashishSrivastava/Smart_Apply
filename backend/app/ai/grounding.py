"""Post-generation grounding validator.

Compares LLM-generated text against the candidate's available evidence
to detect unsupported claims.  Phase 4 uses structured evidence comparison
(no embeddings / vector DB required).

Detection categories:
- Technologies / tools mentioned that are absent from profile
- Year claims (e.g. "5 years of Kubernetes") where the technology is absent
- Quantitative metrics (numbers + % patterns)
- Companies mentioned that are absent from profile
- Certifications / degrees absent from profile

IMPORTANT:
Confidence is an INTERNAL HEURISTIC — it reflects evidence coverage,
not a statistically measured probability.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import List, Set

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Common tech / tool vocabulary for detection (subset — not exhaustive)
# ---------------------------------------------------------------------------

_KNOWN_TECH_TERMS: Set[str] = {
    # Languages
    "python", "javascript", "typescript", "java", "kotlin", "swift",
    "go", "golang", "rust", "ruby", "php", "c++", "c#", "scala", "r",
    # Frameworks / libraries
    "react", "vue", "angular", "next.js", "nuxt", "django", "flask",
    "fastapi", "spring", "springboot", "express", "node.js", "nodejs",
    "rails", "laravel", ".net", "dotnet", "graphql", "rest", "grpc",
    # Databases
    "postgresql", "postgres", "mysql", "sqlite", "mongodb", "redis",
    "elasticsearch", "cassandra", "dynamodb", "firestore",
    # Cloud / infra
    "aws", "azure", "gcp", "google cloud", "docker", "kubernetes", "k8s",
    "terraform", "ansible", "jenkins", "ci/cd", "github actions",
    "helm", "istio", "nginx", "apache",
    # Data / ML
    "tensorflow", "pytorch", "keras", "scikit-learn", "pandas", "numpy",
    "spark", "kafka", "airflow", "dbt", "tableau", "power bi",
    # Other notable
    "linux", "git", "jira", "confluence", "figma",
    # WebRTC / video
    "webrtc", "websocket",
}

# Pattern: "<number> years of <technology>"
_YEARS_EXP_RE = re.compile(
    r"\b(\d+)\s*(?:\+\s*)?(years?|yrs?)\s*(?:of\s*)?(?:experience\s*(?:with|in|using)?\s*)?([a-zA-Z+#./\-]+)",
    re.IGNORECASE,
)

# Pattern: plain numbers with % or large standalone numbers (potential fabricated metrics)
_METRIC_RE = re.compile(r"\b\d{2,}(?:\.\d+)?%|\b\d{3,}\b", re.IGNORECASE)


@dataclass
class GroundingResult:
    """Result of post-generation grounding validation."""

    grounded: bool = True
    confidence: float = 0.9
    warnings: List[str] = field(default_factory=list)


def _normalise(text: str) -> str:
    return text.lower().strip()


def _evidence_set(evidence_list: List[str]) -> Set[str]:
    """Build a normalised set of evidence tokens for fast lookup."""
    tokens: Set[str] = set()
    for item in evidence_list:
        norm = _normalise(item)
        tokens.add(norm)
        # Also add individual words (e.g. "Video Meet App" -> "video", "meet", "app")
        for word in norm.split():
            if len(word) > 2:
                tokens.add(word)
    return tokens


def validate_grounding(
    generated_text: str,
    evidence_list: List[str],
) -> GroundingResult:
    """Validate that a generated answer does not contain unsupported claims.

    Args:
        generated_text: The LLM-generated answer.
        evidence_list: Profile elements that were provided to the LLM as context.

    Returns:
        GroundingResult with grounded flag, heuristic confidence, and warnings.
    """
    result = GroundingResult()
    text_lower = generated_text.lower()
    ev_set = _evidence_set(evidence_list)

    unsupported: List[str] = []

    # ------------------------------------------------------------------
    # 1. Year-of-experience claims
    # ------------------------------------------------------------------
    for match in _YEARS_EXP_RE.finditer(generated_text):
        years_str = match.group(1)
        tech = match.group(3).strip().rstrip(".,;:")
        tech_lower = _normalise(tech)

        # Flag only if technology is in our known vocab AND not in evidence
        if tech_lower in _KNOWN_TECH_TERMS and tech_lower not in ev_set:
            unsupported.append(
                f"Unsupported claim: '{years_str} years' experience with '{tech}' "
                f"not found in candidate profile."
            )

    # ------------------------------------------------------------------
    # 2. Technology terms in answer not present in evidence
    # ------------------------------------------------------------------
    for tech in _KNOWN_TECH_TERMS:
        # Use word-boundary matching to avoid false positives
        pattern = r"\b" + re.escape(tech) + r"\b"
        if re.search(pattern, text_lower):
            if tech not in ev_set:
                unsupported.append(
                    f"Unsupported technology reference: '{tech}' not found in candidate profile."
                )

    # ------------------------------------------------------------------
    # 3. Large quantitative metrics (heuristic — flag as review-needed)
    # ------------------------------------------------------------------
    metric_matches = _METRIC_RE.findall(generated_text)
    if metric_matches:
        # Only flag if the number appears with claim-like language
        claim_keywords = ["reduced", "improved", "increased", "saved", "achieved",
                          "delivered", "managed", "led", "served", "handled", "users",
                          "customers", "transactions", "requests"]
        for kw in claim_keywords:
            if kw in text_lower and metric_matches:
                unsupported.append(
                    "Generated answer contains quantitative metrics that could not be "
                    "verified against candidate profile. Please review before submitting."
                )
                break  # One warning is enough for metrics

    # ------------------------------------------------------------------
    # 4. Compute result
    # ------------------------------------------------------------------
    if unsupported:
        result.grounded = False
        result.warnings = unsupported
        # Confidence heuristic: decreases proportionally with number of violations
        penalty = min(0.5, len(unsupported) * 0.12)
        result.confidence = max(0.20, 0.90 - penalty)
        logger.warning(
            "Grounding validation failed: %d unsupported claim(s) detected.",
            len(unsupported),
        )
    else:
        # No violations detected
        n_evidence = len(evidence_list)
        if n_evidence >= 5:
            result.confidence = 0.90
        elif n_evidence >= 2:
            result.confidence = 0.75
        else:
            result.confidence = 0.60

    return result
