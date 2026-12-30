import logging
import re

from services import llm
from services.skills import canonical, detect_skills_in_text, norm

log = logging.getLogger("smartapply.answer")

CATEGORIES = [
    ("about_me", r"tell (us|me) about yourself|introduce yourself|about you\b|who are you|describe yourself"),
    ("motivation", r"why (do you want|are you interested|this (company|role|position))|why (us|here)|interest(ed)? in (this|our)|motivat"),
    ("why_hire", r"why should we hire|what makes you (a good|the right|suitable)|why are you (a good )?fit|what can you bring"),
    ("project", r"project|something you built|portfolio piece"),
    ("challenge", r"challeng|difficult|conflict|failure|mistake|obstacle|problem you (solved|faced)"),
    ("strengths", r"strength|weakness|best qualit|what are you good at"),
    ("technical", r"technical|experience with|tech stack|programming|architecture|explain your|skills? in|how (have|do) you use"),
    ("career", r"where do you see|career goal|five years|long[- ]term"),
]

GUIDANCE = {
    "about_me": "Brief professional introduction: current focus, key skills and most relevant experience or education.",
    "motivation": "Connect the candidate's real skills and interests to the job/company context provided. If no company context exists, keep motivation general and honest.",
    "why_hire": "Map the candidate's verified skills and experience to the job requirements.",
    "project": "Describe the most relevant project from the profile: goal, technologies, the candidate's role and outcome only if stated.",
    "challenge": "Use a real situation only if the profile evidence describes one; otherwise describe how the candidate approached a problem in a listed project or role without inventing specifics.",
    "strengths": "Strengths supported by profile evidence.",
    "technical": "Explain technical experience using only listed skills, roles and projects.",
    "career": "Career direction consistent with the profile; avoid specific claims.",
    "general": "Answer directly using only profile evidence.",
}

SYSTEM = (
    "You write job application answers for a candidate. HARD RULES: Use ONLY facts in CANDIDATE EVIDENCE and JOB CONTEXT. "
    "Never invent employers, job titles, skills, tools, certifications, degrees, grades, awards, dates, durations, numbers, "
    "percentages or metrics. Do not state years of experience unless given. If evidence is missing for part of the question, "
    "write around it honestly or insert a bracketed placeholder like [add a specific example] for the candidate to fill in. "
    "Write in first person, plain professional tone, no headings, no markdown."
)

PROMPT = """QUESTION: {question}
QUESTION TYPE: {category} - {guidance}
TARGET LENGTH: about {words} words.

JOB CONTEXT:
{job}

CANDIDATE EVIDENCE:
{evidence}
{strict}
Write the answer only."""


def classify(question: str) -> str:
    q = question.lower()
    for cat, pat in CATEGORIES:
        if re.search(pat, q):
            return cat
    return "general"


def build_evidence(p: dict, years: float) -> tuple[str, list]:
    lines, items = [], []
    if p.get("full_name"):
        lines.append(f"Name: {p['full_name']}")
    if p.get("headline"):
        lines.append(f"Headline: {p['headline']}")
    if p.get("summary"):
        lines.append(f"Summary: {p['summary']}")
        items.append({"type": "summary", "text": p["summary"][:160]})
    if p.get("location"):
        lines.append(f"Location: {p['location']}")
    if p.get("skills"):
        lines.append("Skills: " + ", ".join(p["skills"]))
        items.append({"type": "skills", "text": ", ".join(p["skills"][:12])})
    if years:
        lines.append(f"Total professional experience (computed from dates): {years} years")
    for e in p.get("experience") or []:
        lines.append(f"Experience: {e.get('title', '')} at {e.get('company', '')} ({e.get('start', '')} - {e.get('end', '')}). {e.get('description', '')}")
        items.append({"type": "experience", "text": f"{e.get('title', '')} at {e.get('company', '')}"})
    for pr in p.get("projects") or []:
        lines.append(f"Project: {pr.get('name', '')} [{', '.join(pr.get('technologies') or [])}]. {pr.get('description', '')}")
        items.append({"type": "project", "text": pr.get("name", "")})
    for ed in p.get("education") or []:
        deg = ed.get("course") or f"{ed.get('degree', '')} {ed.get('field', '')}".strip()
        inst = ed.get("institution") or ed.get("college") or ed.get("university") or ""
        lines.append(f"Education: {deg} at {inst} ({ed.get('start', '')} - {ed.get('end', '')}) {ed.get('grade', '')}")
        items.append({"type": "education", "text": f"{deg} {inst}".strip()})
    for c in p.get("certifications") or []:
        lines.append(f"Certification: {c.get('name', '')} {c.get('issuer', '')} {c.get('year', '')}")
        items.append({"type": "certification", "text": c.get("name", "")})
    if p.get("achievements"):
        lines.append("Achievements: " + "; ".join(p["achievements"]))
        items.append({"type": "achievements", "text": "; ".join(p["achievements"][:3])})
    return "\n".join(lines), items


def evidence_strength(p: dict) -> str:
    n = len(p.get("experience") or []) + len(p.get("projects") or [])
    if not p.get("skills") and n == 0:
        return "none"
    if n == 0 or len(p.get("skills") or []) < 3:
        return "weak"
    return "ok"


def find_unsupported(answer: str, evidence_text: str, job_text: str, question: str) -> list:
    """Flag skills, numbers/metrics, certifications and durations not present in evidence."""
    allowed = (evidence_text + "\n" + job_text + "\n" + question).lower()
    allowed_skills = {canonical(s) or norm(s) for s in detect_skills_in_text(evidence_text, strict=False)}
    issues = []
    for s in detect_skills_in_text(answer):
        c = canonical(s) or norm(s)
        if c not in allowed_skills and s.lower() not in allowed:
            issues.append({"type": "skill", "claim": s, "reason": "Skill not found in your profile."})
    for m in re.finditer(r"\b\d+(?:[.,]\d+)?\s*(?:%|percent|x\b|\+|k\b|million|users|customers|clients|requests|ms\b)", answer, re.I):
        token = m.group(0).strip()
        num = re.match(r"\d+(?:[.,]\d+)?", token).group(0)
        if num not in allowed:
            issues.append({"type": "metric", "claim": token, "reason": "Metric not present in your profile."})
    for m in re.finditer(r"\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\+?\s+(?:years?|months?)\b", answer, re.I):
        if m.group(0).lower() not in allowed and m.group(1) not in allowed:
            issues.append({"type": "duration", "claim": m.group(0), "reason": "Duration not supported by your profile dates."})
    for m in re.finditer(r"\b(?:certified|certification in|certificate in)\s+([A-Z][\w+#.\- ]{2,40})", answer):
        if m.group(1).strip().lower()[:12] not in allowed:
            issues.append({"type": "certification", "claim": m.group(0)[:60], "reason": "Certification not in your profile."})
    seen, out = set(), []
    for i in issues:
        k = (i["type"], i["claim"].lower())
        if k not in seen:
            seen.add(k)
            out.append(i)
    return out


def _job_block(job: dict | None, extra: str) -> str:
    parts = []
    if job:
        parts.append(f"Title: {job.get('title', '')}\nCompany: {job.get('company', '')}\nSummary: {job.get('summary', '')}")
        if job.get("required_skills"):
            parts.append("Required skills: " + ", ".join(job["required_skills"]))
    if extra:
        parts.append(extra[:3000])
    return "\n".join(parts) or "(none provided)"


async def generate(question: str, profile: dict, years: float, job: dict | None, job_context: str, words: int) -> dict:
    category = classify(question)
    evidence_text, evidence_items = build_evidence(profile, years)
    strength = evidence_strength(profile)
    warnings = []
    if strength == "none":
        return {"answer": "", "category": category, "grounded": False, "regenerated": False, "unsupported_claims": [],
                "evidence": [], "warnings": ["Your profile has no skills, experience or projects yet. Upload a resume or complete your profile first."],
                "evidence_strength": strength}
    if strength == "weak":
        warnings.append("Limited profile evidence. The answer may contain placeholders for you to complete.")
    job_text = _job_block(job, job_context)
    base_args = dict(question=question, category=category, guidance=GUIDANCE[category], words=words, job=job_text, evidence=evidence_text)
    answer = await llm.complete(SYSTEM, PROMPT.format(**base_args, strict=""))
    unsupported = find_unsupported(answer, evidence_text, job_text, question)
    regenerated = False
    if unsupported:
        regenerated = True
        claims = "; ".join(u["claim"] for u in unsupported)
        strict = (f"\nSTRICT MODE: A previous draft contained unsupported claims ({claims}). Remove them entirely. "
                  "Mention only items listed verbatim in CANDIDATE EVIDENCE. Use placeholders instead of guessing.\n")
        answer = await llm.complete(SYSTEM, PROMPT.format(**base_args, strict=strict))
        unsupported = find_unsupported(answer, evidence_text, job_text, question)
    if unsupported:
        warnings.append("Some statements could not be verified against your profile. Review the highlighted claims before using this answer.")
    if "[" in answer and "]" in answer:
        warnings.append("Fill in the bracketed placeholders with your own real details.")
    low = answer.lower()
    used = [e for e in evidence_items if e["text"] and any(w in low for w in re.findall(r"[a-z0-9+#.]{4,}", e["text"].lower())[:3])]
    return {"answer": answer.strip(), "category": category, "grounded": not unsupported, "regenerated": regenerated,
            "unsupported_claims": unsupported, "evidence": used[:10], "warnings": warnings, "evidence_strength": strength}
