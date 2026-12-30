"""Application question type classifier.

Uses keyword-pattern matching to classify questions into standard categories.
No LLM call is needed for classification — this keeps it fast and deterministic.
"""
from __future__ import annotations

import re

# ---------------------------------------------------------------------------
# Keyword patterns per category (order matters — first match wins)
# ---------------------------------------------------------------------------

_MOTIVATION_PATTERNS = [
    r"\bwhy (do|did|are|would) you\b",
    r"\bwhy (join|apply|want|choose|interested)\b",
    r"\bwhat (attracts|drew|draws|motivated|motivates) you\b",
    r"\binterested in this (role|position|job|company|opportunity)\b",
    r"\bwhat (excites|excited) you about\b",
    r"\bwhat made you apply\b",
    r"\bpassion(ate)?\b.*\b(about|for)\b",
]

_EXPERIENCE_PATTERNS = [
    r"\b(tell|describe|explain).*experience\b",
    r"\byour (background|work history|career)\b",
    r"\brelevant experience\b",
    r"\bhow (many|long|much) (years|time)\b",
    r"\bprevious (role|job|position|work|employment)\b",
    r"\bprofessional experience\b",
]

_PROJECT_PATTERNS = [
    r"\b(project|projects|portfolio|side project|personal project)\b",
    r"\bsomething you (built|created|developed|made)\b",
    r"\bproud of\b",
    r"\bchalleng(ing|ed) project\b",
    r"\btell.*about.*project\b",
    r"\bdescribe.*project\b",
]

_BEHAVIORAL_PATTERNS = [
    r"\b(tell|describe|give).*time (when|you)\b",
    r"\bhow (did|do|would) you handle\b",
    r"\bchallenge (you|faced|encountered)\b",
    r"\bconflict\b",
    r"\bteam(work|mate|s)?\b",
    r"\bleadership\b",
    r"\bproblem.solv(ing|ed)\b",
    r"\bunder pressure\b",
    r"\bfailure\b.*learn",
    r"\blearn.*failure\b",
]

_TECHNICAL_PATTERNS = [
    r"\bexperience with\b",
    r"\bhow (have you|do you|did you) use\b",
    r"\byour (knowledge|expertise|proficiency|skills?) (with|in|on)\b",
    r"\bfamiliar (with|in)\b",
    r"\bworked? with\b",
    r"\b(describe|explain) your (use|usage|implementation) of\b",
    r"\btechnical (skills?|background|expertise)\b",
]


def classify_question(question: str) -> str:
    """Classify an application question into a standard category.

    Categories:
        motivation  — why do you want this role/company
        experience  — describe your work history/background
        project     — describe a project you built
        behavioral  — situational / STAR-format questions
        technical   — specific technology or skill questions
        general     — everything else

    Args:
        question: The raw question text from the user.

    Returns:
        One of: ``motivation``, ``experience``, ``project``,
        ``behavioral``, ``technical``, ``general``.
    """
    q = question.lower()

    def _matches(patterns: list[str]) -> bool:
        return any(re.search(p, q) for p in patterns)

    if _matches(_MOTIVATION_PATTERNS):
        return "motivation"
    if _matches(_PROJECT_PATTERNS):
        return "project"
    if _matches(_BEHAVIORAL_PATTERNS):
        return "behavioral"
    if _matches(_TECHNICAL_PATTERNS):
        return "technical"
    if _matches(_EXPERIENCE_PATTERNS):
        return "experience"
    return "general"
