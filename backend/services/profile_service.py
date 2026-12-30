import logging
import re
from datetime import datetime, timezone

from services import llm
from services.schemas import ProfileData
from services.skills import dedupe_skills, detect_skills_in_text

log = logging.getLogger("smartapply.profile")

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{3,5}")
LINKEDIN_RE = re.compile(r"(?:https?://)?(?:[a-z]{2,3}\.)?linkedin\.com/in/[A-Za-z0-9_\-%]+/?", re.I)
GITHUB_RE = re.compile(r"(?:https?://)?(?:www\.)?github\.com/[A-Za-z0-9_\-]+(?:/[A-Za-z0-9_.\-]+)?/?", re.I)
URL_RE = re.compile(r"https?://[^\s,;|)\]>]+", re.I)

MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}

SECTION_PATTERNS = [
    ("summary", re.compile(r"^(?:professional\s+)?(?:summary|profile|objective|about\s+me|career\s+objective)$", re.I)),
    ("skills", re.compile(r"^(?:technical\s+|core\s+|key\s+)?(?:skills|competencies|technologies|tech\s+stack|tools(?:\s+&\s+technologies)?|programming\s+languages)$", re.I)),
    ("internships", re.compile(r"^(?:internship(?:\s+experience)?|internships)$", re.I)),
    ("experience", re.compile(r"^(?:work\s+|professional\s+|employment\s+|relevant\s+)?(?:experience|employment\s+history|work\s+history)$", re.I)),
    ("education", re.compile(r"^(?:education(?:al)?(?:\s+background|\s+qualifications?)?|academic(?:\s+background|\s+qualifications?|\s+details)?)$", re.I)),
    ("projects", re.compile(r"^(?:academic\s+|personal\s+|key\s+|major\s+|relevant\s+)?projects?$", re.I)),
    ("certifications", re.compile(r"^(?:certifications?|licenses?(?:\s+&\s+certifications?)?|certificates?)$", re.I)),
    ("achievements", re.compile(r"^(?:achievements?|honors?(?:\s+&\s+awards?)?|awards?|accomplishments?)$", re.I)),
    ("languages", re.compile(r"^(?:languages?(?:\s+known)?|spoken\s+languages?)$", re.I)),
]

DATE_SPAN_RE = re.compile(
    r"((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*(?:19|20)\d{2}|(?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}|(?:19|20)\d{2})"
    r"\s*(?:-|–|—|to)\s*"
    r"(present|current|now|ongoing|till\s*date|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*(?:19|20)\d{2}|(?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}|(?:19|20)\d{2})",
    re.I,
)

DEGREE_RE = re.compile(
    r"\b(B\.?Tech|B\.?E\.?|B\.?S\.?|B\.?Sc\.?|B\.?A\.?|B\.?C\.?A\.?|M\.?Tech|M\.?E\.?|M\.?S\.?|M\.?Sc\.?|M\.?B\.?A\.?|M\.?C\.?A\.?|Ph\.?D\.?|"
    r"Bachelor(?:'s)?(?:\s+of\s+[A-Za-z &]+)?|Master(?:'s)?(?:\s+of\s+[A-Za-z &]+)?|Diploma(?:\s+in\s+[A-Za-z &]+)?)\b",
    re.I,
)
GRADE_RE = re.compile(r"(?:CGPA|GPA|Percentage|Grade|Score|Marks)\s*[:\-]?\s*(\d{1,3}(?:\.\d{1,2})?(?:\s*/\s*\d{1,3}(?:\.\d+)?)?\s*%?)", re.I)
INST_HINTS = re.compile(r"\b(university|college|institute|school|academy|polytechnic|iit|nit|iiit|bits|vit)\b", re.I)
INTERN_HINTS = re.compile(r"\b(intern|internship|trainee|apprentice)\b", re.I)
NOISE_NAMES = {"resume", "curriculum vitae", "cv", "profile", "portfolio", "summary", "biodata"}
PIN_RE = re.compile(r"\b\d{5,6}\b")

EXTRACT_SYSTEM = (
    "You extract structured candidate data from resume text. Copy facts exactly as written. "
    "Never invent, infer or embellish. Leave a field empty when it is not explicitly present. "
    "Respond with a single JSON object only."
)

EXTRACT_PROMPT = """Extract this resume into JSON with exactly these keys:
{{"full_name": "", "email": "", "phone": "", "location": "", "headline": "", "summary": "",
"links": {{"linkedin": "", "github": "", "portfolio": "", "website": ""}},
"skills": [""],
"education": [{{"institution": "", "degree": "", "field": "", "start": "", "end": "", "grade": ""}}],
"experience": [{{"title": "", "company": "", "location": "", "start": "", "end": "", "type": "", "description": ""}}],
"projects": [{{"name": "", "description": "", "technologies": [""], "url": ""}}],
"certifications": [{{"name": "", "issuer": "", "year": ""}}],
"achievements": [""]}}
Rules: dates as written (e.g. "Jan 2022", "2021", "Present"). Skills = explicit technical/professional skills only.
Experience = paid jobs/internships only (set type="internship" for internships, "employment" for jobs). Never put academic projects into experience.
Keep descriptions concise but factual.

RESUME TEXT:
\"\"\"{text}\"\"\""""


def _segment_sections(lines: list[str]) -> tuple[list[str], dict[str, list[str]]]:
    header: list[str] = []
    sections: dict[str, list[str]] = {}
    current = None
    for raw in lines:
        s = raw.strip()
        if not s:
            if current and sections[current] and sections[current][-1] != "":
                sections[current].append("")
            continue
        cleaned = re.sub(r"[:\-–—_=]+$", "", s).strip()
        matched = None
        if len(cleaned) <= 45 and not EMAIL_RE.search(cleaned):
            for sec, pat in SECTION_PATTERNS:
                if pat.match(cleaned):
                    matched = sec
                    break
        if matched:
            current = matched
            sections.setdefault(current, [])
        elif current is None:
            header.append(s)
        else:
            sections[current].append(s)
    return header, sections


def _extract_location(header: list[str]) -> tuple[str, str, str, str, str]:
    loc = ""
    city = state = country = pin = ""
    for line in header[:8]:
        parts = [p.strip() for p in re.split(r"[|•·]", line) if p.strip()]
        for part in parts:
            if EMAIL_RE.search(part) or URL_RE.search(part) or LINKEDIN_RE.search(part) or GITHUB_RE.search(part):
                continue
            digits = re.sub(r"\D", "", part)
            if 8 <= len(digits) <= 14 and not PIN_RE.fullmatch(part):
                continue
            if "," in part and len(part) <= 80:
                m_pin = PIN_RE.search(part)
                if m_pin:
                    pin = m_pin.group(0)
                loc = re.sub(r"\s*[-–]?\s*\b\d{5,6}\b", "", part).strip(" ,-")
                segs = [x.strip() for x in loc.split(",") if x.strip()]
                if len(segs) >= 1:
                    city = segs[0]
                if len(segs) == 2:
                    if len(segs[1]) <= 3 or segs[1].lower() not in {"india", "usa", "uk", "canada", "germany", "australia", "singapore"}:
                        state = segs[1]
                    else:
                        country = segs[1]
                elif len(segs) >= 3:
                    state, country = segs[1], segs[2]
                return loc, city, state, country, pin
    return loc, city, state, country, pin


def _parse_education(lines: list[str]) -> list[dict]:
    blocks: list[list[str]] = []
    cur: list[str] = []
    for ln in lines:
        if not ln:
            if cur:
                blocks.append(cur)
                cur = []
        else:
            # Start a new block if a line clearly introduces a new degree/institution when cur already has a date or degree
            if cur and (DEGREE_RE.search(ln) or DATE_SPAN_RE.search(ln)) and any(DEGREE_RE.search(x) or DATE_SPAN_RE.search(x) for x in cur):
                blocks.append(cur)
                cur = [ln]
            else:
                cur.append(ln)
    if cur:
        blocks.append(cur)

    items = []
    for blk in blocks:
        joined = " | ".join(blk)
        start = end = ""
        dm = DATE_SPAN_RE.search(joined)
        if dm:
            start, end = dm.group(1).strip(), dm.group(2).strip()
            joined_wo_dates = (joined[:dm.start()] + " " + joined[dm.end():]).strip(" ,|-")
        else:
            ym = re.findall(r"\b((?:19|20)\d{2})\b", joined)
            if ym:
                end = ym[-1]
            joined_wo_dates = joined

        grade = ""
        gm = GRADE_RE.search(joined_wo_dates)
        if gm:
            grade = gm.group(1).strip()
            joined_wo_dates = (joined_wo_dates[:gm.start()] + " " + joined_wo_dates[gm.end():]).strip(" ,|-")

        degree = field = institution = course = ""
        deg_m = DEGREE_RE.search(joined_wo_dates)
        if deg_m:
            degree = deg_m.group(0).strip()
            after_deg = joined_wo_dates[deg_m.end():].strip(" ,|-:")
            # Check "in Computer Science, State University" or "Computer Science, State University"
            segs = [s.strip() for s in re.split(r"[,|]", after_deg) if s.strip()]
            if segs:
                first_seg = re.sub(r"^(?:in|of)\s+", "", segs[0], flags=re.I).strip()
                if INST_HINTS.search(first_seg) and not field:
                    institution = first_seg
                else:
                    field = first_seg[:120]
                    for seg in segs[1:]:
                        if INST_HINTS.search(seg) or not institution:
                            institution = seg[:160]
                            break
            if not institution:
                before_deg = joined_wo_dates[:deg_m.start()].strip(" ,|-:")
                if INST_HINTS.search(before_deg):
                    institution = before_deg[:160]
        else:
            segs = [s.strip() for s in re.split(r"[,|]", joined_wo_dates) if s.strip()]
            for seg in segs:
                if INST_HINTS.search(seg) and not institution:
                    institution = seg[:160]
                elif not field:
                    field = seg[:120]

        if degree and field:
            course = f"{degree} {field}" if degree.endswith(".") else f"{degree} in {field}"
        elif degree or field:
            course = degree or field

        if degree or field or institution:
            items.append({
                "institution": institution,
                "college": institution if re.search(r"\b(college|institute|iit|nit|iiit|bits|vit)\b", institution, re.I) else "",
                "university": institution if re.search(r"\buniversity\b", institution, re.I) else "",
                "degree": degree,
                "course": course,
                "field": field,
                "specialization": field,
                "start": start,
                "end": end,
                "grade": grade,
            })
    return items


def _parse_experience(lines: list[str], forced_type: str = "") -> list[dict]:
    blocks: list[list[str]] = []
    cur: list[str] = []
    for ln in lines:
        if not ln:
            if cur:
                blocks.append(cur)
                cur = []
        elif DATE_SPAN_RE.search(ln) and cur:
            blocks.append(cur)
            cur = [ln]
        else:
            cur.append(ln)
    if cur:
        blocks.append(cur)

    items = []
    for blk in blocks:
        head = blk[0]
        rest = [re.sub(r"^[-•*]\s*", "", x).strip() for x in blk[1:] if x.strip()]
        start = end = ""
        dm = DATE_SPAN_RE.search(head)
        if not dm and len(blk) > 1:
            dm = DATE_SPAN_RE.search(blk[1])
            if dm:
                head = head + ", " + blk[1]
                rest = [re.sub(r"^[-•*]\s*", "", x).strip() for x in blk[2:] if x.strip()]
        if dm:
            start, end = dm.group(1).strip(), dm.group(2).strip()
            head_clean = (head[:dm.start()] + " " + head[dm.end():]).strip(" ,|-@")
        else:
            head_clean = head.strip(" ,|-@")

        title = company = ""
        if " at " in head_clean.lower():
            parts = re.split(r"\s+at\s+", head_clean, maxsplit=1, flags=re.I)
            title, company = parts[0].strip(" ,|-"), parts[1].strip(" ,|-")
        elif "|" in head_clean:
            parts = [p.strip() for p in head_clean.split("|") if p.strip()]
            title = parts[0] if parts else ""
            company = parts[1] if len(parts) > 1 else ""
        elif "," in head_clean:
            parts = [p.strip() for p in head_clean.split(",") if p.strip()]
            title = parts[0] if parts else ""
            company = parts[1] if len(parts) > 1 else ""
        elif " - " in head_clean:
            parts = [p.strip() for p in head_clean.split(" - ", 1) if p.strip()]
            title = parts[0] if parts else ""
            company = parts[1] if len(parts) > 1 else ""
        else:
            title = head_clean

        if not title and not company:
            continue
        etype = forced_type or ("internship" if INTERN_HINTS.search(f"{title} {company}") else "employment")
        items.append({
            "title": title[:160],
            "company": company[:160],
            "location": "",
            "start": start,
            "end": end,
            "type": etype,
            "description": " ".join(rest)[:1500],
        })
    return items


def _parse_projects(lines: list[str]) -> list[dict]:
    blocks: list[list[str]] = []
    cur: list[str] = []
    for ln in lines:
        if not ln:
            if cur:
                blocks.append(cur)
                cur = []
        else:
            is_bullet = ln.startswith(("-", "•", "*"))
            is_url_only = bool(URL_RE.fullmatch(ln.strip()))
            if cur and not is_bullet and not is_url_only and (" - " in ln or " | " in ln or ":" in ln):
                blocks.append(cur)
                cur = [ln]
            else:
                cur.append(ln)
    if cur:
        blocks.append(cur)

    items = []
    for blk in blocks:
        first = re.sub(r"^[-•*]\s*", "", blk[0]).strip()
        rest_lines = [re.sub(r"^[-•*]\s*", "", x).strip() for x in blk[1:] if x.strip()]
        name = first
        desc_parts = []
        if " - " in first:
            name, d = first.split(" - ", 1)
            desc_parts.append(d.strip())
        elif " | " in first:
            name, d = first.split(" | ", 1)
            desc_parts.append(d.strip())
        elif ":" in first and len(first.split(":", 1)[0]) <= 60:
            name, d = first.split(":", 1)
            if d.strip():
                desc_parts.append(d.strip())
        name = re.sub(r"\s*\([^)]*\)\s*$", "", name).strip()[:150]
        full_block = "\n".join(blk)
        url_m = URL_RE.search(full_block)
        url = url_m.group(0) if url_m else ""
        desc_parts.extend([r for r in rest_lines if r != url])
        desc = " ".join(desc_parts).strip()[:1500]
        techs = detect_skills_in_text(full_block)
        if name:
            items.append({"name": name, "description": desc, "technologies": techs, "url": url})
    return items


def _parse_certifications(lines: list[str]) -> list[dict]:
    items = []
    for ln in lines:
        s = re.sub(r"^[-•*]\s*", "", ln).strip()
        if not s:
            continue
        ym = re.search(r"\b((?:19|20)\d{2})\b", s)
        year = ym.group(1) if ym else ""
        clean_s = re.sub(r",?\s*\b(?:19|20)\d{2}\b", "", s).strip(" ,|-")
        parts = [p.strip() for p in re.split(r"[,|]| - ", clean_s, maxsplit=1) if p.strip()]
        if parts:
            items.append({"name": parts[0][:160], "issuer": parts[1][:120] if len(parts) > 1 else "", "year": year})
    return items


def heuristic_extract(text: str) -> dict:
    raw_lines = text.splitlines()
    lines = [l.strip() for l in raw_lines if l.strip()]
    email = (EMAIL_RE.search(text) or [None])[0] if EMAIL_RE.search(text) else ""
    phones = []
    for m in PHONE_RE.finditer(text):
        digits = re.sub(r"\D", "", m.group(0))
        if 10 <= len(digits) <= 13 and not re.match(r"^(19|20)\d{2}(19|20)\d{2}$", digits):
            cand = m.group(0).strip()
            if cand not in phones:
                phones.append(cand)
            if len(phones) >= 2:
                break
    phone = phones[0] if phones else ""
    alt_phone = phones[1] if len(phones) > 1 else ""

    name = ""
    for l in lines[:6]:
        if EMAIL_RE.search(l) or URL_RE.search(l) or any(ch.isdigit() for ch in l):
            continue
        if l.lower().strip(": ") in NOISE_NAMES:
            continue
        words = l.split()
        if 2 <= len(words) <= 4 and all(w[:1].isupper() for w in words if w.isalpha()):
            name = l.title() if l.isupper() else l
            break

    li = LINKEDIN_RE.search(text)
    gh_matches = [m.group(0) for m in GITHUB_RE.finditer(text)]
    gh_profile = next((g for g in gh_matches if g.rstrip("/").count("/") <= 1 or "github.com/" in g.lower() and g.rstrip("/").split("/")[-2].lower().endswith("github.com")), "")
    portfolio = ""
    for m in URL_RE.finditer(text):
        u = m.group(0)
        low_u = u.lower()
        if "linkedin.com" in low_u or "github.com" in low_u:
            continue
        portfolio = u
        break

    header, sections = _segment_sections(raw_lines)
    loc, city, state, country, pin = _extract_location(header)
    summary_lines = [x for x in sections.get("summary", []) if x]
    summary = " ".join(summary_lines)[:1500]
    headline = ""
    if summary_lines:
        headline = re.split(r"[.\n]", summary_lines[0])[0].strip()[:120]

    edu = _parse_education(sections.get("education", []))
    exp = _parse_experience(sections.get("experience", [])) + _parse_experience(sections.get("internships", []), forced_type="internship")
    projects = _parse_projects(sections.get("projects", []))
    certs = _parse_certifications(sections.get("certifications", []))
    achievements = [re.sub(r"^[-•*]\s*", "", x).strip()[:250] for x in sections.get("achievements", []) if x.strip()]
    languages = []
    for ln in sections.get("languages", []):
        for tok in re.split(r"[,;|/]", re.sub(r"^[-•*]\s*", "", ln)):
            tok = tok.strip()
            if tok and len(tok) <= 40:
                languages.append(tok)

    return {
        "full_name": name,
        "email": email,
        "phone": phone,
        "alternate_phone": alt_phone,
        "location": loc,
        "city": city,
        "state": state,
        "country": country,
        "pin_code": pin,
        "headline": headline,
        "summary": summary,
        "links": {
            "linkedin": li.group(0) if li else "",
            "github": gh_profile,
            "portfolio": portfolio,
        },
        "skills": detect_skills_in_text(text),
        "education": edu,
        "experience": exp,
        "projects": projects,
        "certifications": certs,
        "achievements": achievements,
        "languages_known": languages,
    }


def _split_name(full: str):
    parts = (full or "").split()
    if not parts:
        return "", "", ""
    if len(parts) == 1:
        return parts[0], "", ""
    if len(parts) == 2:
        return parts[0], "", parts[1]
    return parts[0], " ".join(parts[1:-1]), parts[-1]


async def extract_profile(text: str) -> tuple[ProfileData, str]:
    """Returns (profile, method). LLM extraction merged with deterministic signals."""
    base = heuristic_extract(text)
    method = "heuristic"
    data = {}
    try:
        data = await llm.complete_json(EXTRACT_SYSTEM, EXTRACT_PROMPT.format(text=text[:24000]))
        method = "ai"
    except llm.LLMError as exc:
        log.warning("Resume AI extraction unavailable, using heuristics: %s", exc)
    merged = {**base, **{k: v for k, v in data.items() if v}}
    merged["links"] = {**base.get("links", {}), **{k: v for k, v in (data.get("links") or {}).items() if v}}
    for k in ("email", "phone"):
        if base.get(k):
            merged[k] = base[k]
    # keep AI skills but drop ones not present in resume text (grounding), add taxonomy hits
    low = text.lower()
    ai_skills = [s for s in (data.get("skills") or []) if isinstance(s, str) and s.lower() in low]
    merged["skills"] = dedupe_skills(ai_skills + base["skills"])
    first, middle, last = _split_name(merged.get("full_name", ""))
    merged.setdefault("first_name", first)
    if not merged["first_name"]:
        merged["first_name"] = first
    if not merged.get("middle_name"):
        merged["middle_name"] = middle
    if not merged.get("last_name"):
        merged["last_name"] = last
    try:
        profile = ProfileData.model_validate(merged)
    except Exception:
        merged["email"] = base.get("email", "")
        merged["phone"] = base.get("phone", "") if re.match(r"^[+()\d][\d\s().-]{5,}$", base.get("phone", "") or "") else ""
        merged["alternate_phone"] = ""
        try:
            profile = ProfileData.model_validate(merged)
        except Exception:
            profile = ProfileData.model_validate({**base, "links": base["links"], "phone": merged["phone"], "alternate_phone": ""})
            method = "heuristic"
    return profile, method


def _parse_date(s: str, is_end: bool):
    s = (s or "").strip().lower()
    if not s:
        return None
    if s in {"present", "current", "now", "till date", "ongoing"}:
        now = datetime.now(timezone.utc)
        return now.year * 12 + now.month
    y = re.search(r"(19|20)\d{2}", s)
    if not y:
        return None
    month = 12 if is_end else 1
    for name, num in MONTHS.items():
        if name in s:
            month = num
            break
    else:
        mm = re.search(r"\b(0?[1-9]|1[0-2])[/-](19|20)\d{2}", s)
        if mm:
            month = int(mm.group(1))
    return int(y.group(0)) * 12 + month


def total_experience_years(experience: list, include_internships: bool = True) -> float:
    spans = []
    for e in experience or []:
        if not include_internships and (e.get("type") == "internship" or INTERN_HINTS.search(str(e.get("title") or ""))):
            continue
        s = _parse_date(e.get("start", ""), False)
        en = _parse_date(e.get("end", "") or "present", True) if e.get("start") else None
        if s and en and en >= s:
            spans.append((s, en))
    spans.sort()
    merged = []
    for s, e in spans:
        if merged and s <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))
    months = sum(e - s + 1 for s, e in merged)
    return round(months / 12, 1)


def completion(p: dict) -> int:
    checks = [
        bool(p.get("full_name")), bool(p.get("email")), bool(p.get("phone")), bool(p.get("location") or p.get("city")),
        bool(p.get("summary") or p.get("headline")), len(p.get("skills") or []) >= 3,
        bool(p.get("education")), bool(p.get("experience")), bool(p.get("projects")),
        bool((p.get("links") or {}).get("linkedin") or (p.get("links") or {}).get("github")),
        bool(p.get("resume")),
    ]
    return round(100 * sum(checks) / len(checks))
