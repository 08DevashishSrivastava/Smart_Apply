from rapidfuzz import fuzz

from services.skills import canonical, category, family_of, norm


def _profile_index(profile: dict, resume_text: str):
    skills = profile.get("skills") or []
    canon = {}
    for s in skills:
        canon[canonical(s) or norm(s)] = s
    for p in profile.get("projects") or []:
        for t in p.get("technologies") or []:
            canon.setdefault(canonical(t) or norm(t), t)
    return canon, (resume_text or "").lower()


def match_skill(req: str, canon_idx: dict, resume_low: str) -> dict:
    """Exact/alias -> fuzzy -> related-family -> resume evidence."""
    rc = canonical(req)
    key = rc or norm(req)
    if key in canon_idx:
        return {"skill": req, "status": "matched", "method": "exact" if norm(canon_idx[key]) == norm(req) else "alias",
                "evidence": canon_idx[key], "credit": 1.0}
    best, best_score = None, 0
    for k, original in canon_idx.items():
        score = fuzz.token_sort_ratio(norm(req), norm(original))
        if score > best_score:
            best, best_score = original, score
    if best_score >= 90:
        return {"skill": req, "status": "matched", "method": "fuzzy", "evidence": best, "credit": 0.9}
    if rc:
        related = [canon_idx[c] for c in family_of(rc) if c in canon_idx and c != rc]
        if related:
            return {"skill": req, "status": "partial", "method": "related", "evidence": related[0], "credit": 0.5}
    probe = (rc or req).lower()
    if len(probe) > 3 and probe in resume_low:
        return {"skill": req, "status": "partial", "method": "resume_mention", "evidence": "Mentioned in resume text", "credit": 0.6}
    return {"skill": req, "status": "missing", "method": "none", "evidence": "", "credit": 0.0}


def score_match(job: dict, profile: dict, resume_text: str, years: float) -> dict:
    canon_idx, resume_low = _profile_index(profile, resume_text)
    req = [match_skill(s, canon_idx, resume_low) for s in job.get("required_skills") or []]
    pref = [match_skill(s, canon_idx, resume_low) for s in job.get("preferred_skills") or []]

    def ratio(items):
        return sum(i["credit"] for i in items) / len(items) if items else None

    req_r, pref_r = ratio(req), ratio(pref)
    need = job.get("min_years_experience")
    exp_r = None
    if need:
        exp_r = min(1.0, years / need) if need > 0 else 1.0
    parts = [(req_r, 0.65), (pref_r, 0.2), (exp_r, 0.15)]
    active = [(r, w) for r, w in parts if r is not None]
    score = round(100 * sum(r * w for r, w in active) / sum(w for _, w in active)) if active else 0

    cats = {}
    for i in req + pref:
        c = category(i["skill"])
        cats.setdefault(c, []).append(i["credit"])
    category_scores = [{"category": c, "score": round(100 * sum(v) / len(v)), "count": len(v)} for c, v in sorted(cats.items())]

    gaps = []
    for i in req:
        if i["status"] == "missing":
            gaps.append({"skill": i["skill"], "priority": "high", "note": "Required by the job and not found in your profile."})
        elif i["status"] == "partial":
            gaps.append({"skill": i["skill"], "priority": "medium", "note": f"Related evidence only ({i['evidence']}). Strengthen or clarify."})
    for i in pref:
        if i["status"] == "missing":
            gaps.append({"skill": i["skill"], "priority": "low", "note": "Preferred skill not found in your profile."})
    if need and years < need:
        gaps.append({"skill": f"{need}+ years experience", "priority": "high" if years < need * 0.6 else "medium",
                     "note": f"Profile shows about {years} years of experience."})
    has_profile = bool(profile.get("skills") or profile.get("experience"))
    return {
        "score": score if has_profile else 0,
        "has_profile": has_profile,
        "required": req,
        "preferred": pref,
        "matched_skills": [i["skill"] for i in req + pref if i["status"] == "matched"],
        "partial_skills": [i["skill"] for i in req + pref if i["status"] == "partial"],
        "missing_skills": [i["skill"] for i in req + pref if i["status"] == "missing"],
        "category_scores": category_scores,
        "experience": {"required_years": need, "candidate_years": years},
        "gaps": gaps,
        "breakdown": {"required": None if req_r is None else round(req_r * 100),
                      "preferred": None if pref_r is None else round(pref_r * 100),
                      "experience": None if exp_r is None else round(exp_r * 100)},
    }
