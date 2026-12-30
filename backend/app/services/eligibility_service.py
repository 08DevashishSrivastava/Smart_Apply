"""Candidate Eligibility Assessment Service.

Evaluates individual mandatory requirements into SATISFIED, PARTIAL, MISSING, or NEEDS_REVIEW,
and computes an overall qualification standing without making guarantees or fabricating facts.
"""
from __future__ import annotations

import re
from typing import List, Optional
from app.db.models.user import User
from app.db.models.education import Education
from app.db.models.experience import Experience
from app.schemas.match import RequirementAssessment, EligibilityAssessment


def _extract_years_number(text: str) -> Optional[float]:
    """Extract required number of years from text like '2+ years', '3-5 years'."""
    m = re.search(r"(\d+(?:\.\d+)?)\+?\s*(?:to\s*(\d+)|-\s*(\d+))?\s*(?:years?|yrs?)", text, re.I)
    if m:
        try:
            return float(m.group(1))
        except ValueError:
            return None
    return None


def _calculate_candidate_years(experiences: List[Experience]) -> float:
    """Calculate approximate candidate years of experience."""
    if not experiences:
        return 0.0

    total = 0.0
    for exp in experiences:
        if not exp.duration:
            total += 1.0
            continue
        years = re.findall(r"\b(19\d{2}|20\d{2})\b", exp.duration)
        if len(years) >= 2:
            try:
                diff = int(years[1]) - int(years[0])
                total += max(1.0, float(diff))
            except ValueError:
                total += 1.0
        elif len(years) == 1 and "present" in exp.duration.lower():
            try:
                diff = 2026 - int(years[0])
                total += max(1.0, float(diff))
            except ValueError:
                total += 1.0
        else:
            total += 1.0

    return max(0.5, total)


def _degree_rank(degree_str: Optional[str]) -> int:
    """Rank academic degree levels: 0=none, 1=associate/diploma, 2=bachelor, 3=master, 4=phd."""
    if not degree_str:
        return 0
    d = degree_str.lower()
    if re.search(r"\b(phd|doctorate|doctor)\b", d):
        return 4
    if re.search(r"\b(master|m\.?tech|m\.?s|mba|mca)\b", d):
        return 3
    if re.search(r"\b(bachelor|b\.?tech|b\.?s|bca|b\.?e)\b", d):
        return 2
    if re.search(r"\b(diploma|associate)\b", d):
        return 1
    return 1


def assess_eligibility(
    experience_reqs: List[str],
    education_reqs: List[str],
    missing_required_skills: List[str],
    user: Optional[User],
) -> EligibilityAssessment:
    """
    Evaluate candidate standing against mandatory requirements individually.
    Never guarantees employment or eligibility.
    """
    assessments: List[RequirementAssessment] = []

    experiences: List[Experience] = getattr(user, "experiences", []) if user else []
    educations: List[Education] = getattr(user, "educations", []) if user else []
    cand_years = _calculate_candidate_years(experiences)

    # 1. Experience Requirements Evaluation
    if experience_reqs:
        for req in experience_reqs:
            req_years = _extract_years_number(req)
            if not user or not experiences:
                assessments.append(
                    RequirementAssessment(
                        requirement=req,
                        category="experience",
                        status="NEEDS_REVIEW",
                        evidence=None,
                        explanation="No professional experience records found in candidate profile to verify duration.",
                    )
                )
            elif req_years is not None:
                if cand_years >= req_years:
                    assessments.append(
                        RequirementAssessment(
                            requirement=req,
                            category="experience",
                            status="SATISFIED",
                            evidence=f"Candidate has ~{cand_years:.1f} years recorded experience across {len(experiences)} role(s).",
                            explanation=f"Recorded experience ({cand_years:.1f} yrs) meets or exceeds requirement ({req_years:.1f} yrs).",
                        )
                    )
                else:
                    assessments.append(
                        RequirementAssessment(
                            requirement=req,
                            category="experience",
                            status="PARTIAL",
                            evidence=f"Candidate has ~{cand_years:.1f} years recorded experience.",
                            explanation=f"Recorded experience ({cand_years:.1f} yrs) is less than the required {req_years:.1f} yrs.",
                        )
                    )
            else:
                # Qualitative requirement (e.g. 'backend development experience')
                has_roles = any(e.role or e.description for e in experiences)
                status = "SATISFIED" if has_roles else "NEEDS_REVIEW"
                assessments.append(
                    RequirementAssessment(
                        requirement=req,
                        category="experience",
                        status=status,
                        evidence=f"Candidate held role '{experiences[0].role}'" if experiences else None,
                        explanation="Relevant professional experience present." if has_roles else "Cannot verify domain role.",
                    )
                )

    # 2. Education Requirements Evaluation
    if education_reqs:
        for req in education_reqs:
            req_rank = _degree_rank(req)
            if not user or not educations:
                assessments.append(
                    RequirementAssessment(
                        requirement=req,
                        category="education",
                        status="NEEDS_REVIEW",
                        evidence=None,
                        explanation="Candidate profile contains no recorded education entries.",
                    )
                )
            else:
                latest_edu = educations[0]
                cand_rank = max(_degree_rank(e.degree) for e in educations)
                edu_evidence = f"{latest_edu.degree or 'Degree'} from {latest_edu.institution}"

                if cand_rank >= req_rank:
                    assessments.append(
                        RequirementAssessment(
                            requirement=req,
                            category="education",
                            status="SATISFIED",
                            evidence=edu_evidence,
                            explanation="Candidate holds an education credential that meets or exceeds the stated requirement level.",
                        )
                    )
                else:
                    assessments.append(
                        RequirementAssessment(
                            requirement=req,
                            category="education",
                            status="MISSING",
                            evidence=edu_evidence,
                            explanation="Candidate highest recorded degree level does not meet the specified minimum credential.",
                        )
                    )

    # 3. Critical Mandatory Skills Evaluation
    if missing_required_skills:
        for skill in missing_required_skills[:4]:
            assessments.append(
                RequirementAssessment(
                    requirement=f"Required skill: {skill}",
                    category="skill",
                    status="MISSING",
                    evidence=None,
                    explanation=f"Required technical skill '{skill}' was not found in candidate skills or projects.",
                )
            )

    # 4. Overall Standing Classification
    statuses = [a.status for a in assessments]
    missing_count = statuses.count("MISSING")
    partial_count = statuses.count("PARTIAL")
    review_count = statuses.count("NEEDS_REVIEW")

    if missing_count >= 2 or (missing_count >= 1 and len(assessments) <= 2):
        overall_status = "LOW_MATCH"
        summary = (
            "One or more mandatory job requirements appear to be missing from your candidate profile. "
            "Review missing items before applying."
        )
    elif missing_count == 1 or partial_count >= 1 or review_count >= 1:
        overall_status = "NEEDS_REVIEW"
        summary = (
            "You satisfy several requirements, but some credentials or experience durations "
            "are partial or require manual verification."
        )
    else:
        overall_status = "LIKELY_ELIGIBLE"
        summary = (
            "Your profile satisfies the core qualifications and mandatory requirements identified in this job posting."
        )

    return EligibilityAssessment(
        status=overall_status,
        summary=summary,
        requirements=assessments,
    )
