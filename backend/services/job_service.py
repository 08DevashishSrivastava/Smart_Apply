import logging
import re

from services import llm
from services.skills import dedupe_skills, detect_skills_in_text

log = logging.getLogger("smartapply.job")

PREFERRED_HDR = re.compile(r"(nice[- ]to[- ]have|preferred|bonus|plus|good to have|desired)", re.I)
YEARS_RE = re.compile(r"(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years|yrs)", re.I)

JOB_SYSTEM = (
    "You analyze job descriptions. Extract only what is explicitly stated. Do not invent requirements. "
    "Respond with one JSON object only."
)
JOB_PROMPT = """Extract from this job posting JSON with keys:
{{"title": "", "company": "", "location": "", "employment_type": "", "required_skills": [""], "preferred_skills": [""],
"min_years_experience": null, "education": "", "responsibilities": [""], "summary": ""}}
required_skills/preferred_skills: short skill names (e.g. "Python", "AWS", "Communication"), max 25 each.
min_years_experience: integer or null. summary: 2-3 sentence neutral summary.
Hints (may be empty) - title: {title} | company: {company}

JOB POSTING:
\"\"\"{text}\"\"\""""


def heuristic_job(text: str, title: str = "", company: str = "") -> dict:
    split = PREFERRED_HDR.search(text)
    req_text, pref_text = (text[: split.start()], text[split.start():]) if split else (text, "")
    required = detect_skills_in_text(req_text)
    preferred = [s for s in detect_skills_in_text(pref_text) if s not in required]
    years = [int(m.group(1)) for m in YEARS_RE.finditer(text) if 0 < int(m.group(1)) <= 20]
    first = next((l.strip() for l in text.splitlines() if 3 < len(l.strip()) < 90), "")
    sentences = re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", text).strip())
    return {
        "title": title or first,
        "company": company,
        "location": "",
        "employment_type": "",
        "required_skills": required,
        "preferred_skills": preferred,
        "min_years_experience": min(years) if years else None,
        "education": "",
        "responsibilities": [],
        "summary": " ".join(sentences[:2])[:400],
    }


def _clean_list(v, limit=25):
    return dedupe_skills([str(x)[:60] for x in (v or []) if isinstance(x, (str, int))])[:limit]


async def analyze_job_text(text: str, title: str = "", company: str = "") -> tuple[dict, str]:
    base = heuristic_job(text, title, company)
    try:
        data = await llm.complete_json(JOB_SYSTEM, JOB_PROMPT.format(text=text[:20000], title=title or "", company=company or ""))
    except llm.LLMError as exc:
        log.warning("Job AI extraction unavailable, using heuristics: %s", exc)
        return base, "heuristic"
    yrs = data.get("min_years_experience")
    try:
        yrs = int(yrs) if yrs not in (None, "") else None
        if yrs is not None and not 0 <= yrs <= 30:
            yrs = None
    except (TypeError, ValueError):
        yrs = None
    required = _clean_list(data.get("required_skills")) or base["required_skills"]
    preferred = [s for s in _clean_list(data.get("preferred_skills")) if s not in required]
    return {
        "title": str(data.get("title") or base["title"])[:200],
        "company": str(data.get("company") or company or "")[:200],
        "location": str(data.get("location") or "")[:200],
        "employment_type": str(data.get("employment_type") or "")[:60],
        "required_skills": required,
        "preferred_skills": preferred,
        "min_years_experience": yrs,
        "education": str(data.get("education") or "")[:300],
        "responsibilities": [str(r)[:300] for r in (data.get("responsibilities") or [])[:12]],
        "summary": str(data.get("summary") or base["summary"])[:800],
    }, "ai"
