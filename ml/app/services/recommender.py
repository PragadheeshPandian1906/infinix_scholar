from __future__ import annotations

from datetime import date, datetime
from typing import Iterable
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas.recommendation import (
    RecommendationItem,
    RecommendationRequest,
    RecommendationResponse,
    ScholarshipInput,
    StudentProfileInput,
)
from app.services.trainable_ranker import (
    build_feature_vector,
    load_trained_model,
    predict_relevance,
)

# Transparent weight allocation (sums to 100 points before eligibility adjustment)
WEIGHTS = {
    "academic": 25.0,
    "financial": 20.0,
    "course_department": 20.0,
    "location": 10.0,
    "achievements_sports": 10.0,
    "deadline_urgency": 10.0,
    "eligibility_bonus": 5.0,
}


def _normalize(value: str | None) -> str:
    return (value or "").strip().lower()


def _parse_deadline(deadline_str: str) -> date | None:
    try:
        return datetime.fromisoformat(deadline_str[:10]).date()
    except ValueError:
        return None


def _compute_text_similarity(student_text: str, scholarship_text: str) -> float:
    if not student_text.strip() or not scholarship_text.strip():
        return 0.0
    try:
        vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        matrix = vectorizer.fit_transform([student_text, scholarship_text])
        score = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
        return max(0.0, min(1.0, score))
    except ValueError:
        return 0.0


def _score_academic(student: StudentProfileInput, sch: ScholarshipInput) -> tuple[float, list[str]]:
    reasons: list[str] = []
    if sch.min_cgpa is None and sch.min_percentage is None:
        return WEIGHTS["academic"] * 0.7, ["No strict minimum academic cutoff"]

    if sch.min_cgpa is not None and student.cgpa is not None:
        if student.cgpa >= sch.min_cgpa:
            margin = min(2.0, student.cgpa - sch.min_cgpa) / 2.0
            pts = WEIGHTS["academic"] * (0.75 + 0.25 * margin)
            reasons.append(f"CGPA {student.cgpa} meets minimum {sch.min_cgpa}")
            return pts, reasons
        ratio = max(0.0, student.cgpa / max(sch.min_cgpa, 0.1))
        return WEIGHTS["academic"] * 0.35 * ratio, []

    if sch.min_percentage is not None and student.percentage is not None:
        if student.percentage >= sch.min_percentage:
            margin = min(20.0, student.percentage - sch.min_percentage) / 20.0
            pts = WEIGHTS["academic"] * (0.75 + 0.25 * margin)
            reasons.append(f"Percentage {student.percentage}% meets minimum {sch.min_percentage}%")
            return pts, reasons
        ratio = max(0.0, student.percentage / max(sch.min_percentage, 1.0))
        return WEIGHTS["academic"] * 0.35 * ratio, []

    return WEIGHTS["academic"] * 0.25, []


def _score_financial(student: StudentProfileInput, sch: ScholarshipInput) -> tuple[float, list[str]]:
    if sch.max_family_income is None:
        return WEIGHTS["financial"] * 0.65, []
    if student.annual_family_income is None:
        return WEIGHTS["financial"] * 0.2, []
    if student.annual_family_income <= sch.max_family_income:
        headroom = 1.0 - (student.annual_family_income / max(sch.max_family_income, 1.0))
        pts = WEIGHTS["financial"] * (0.7 + 0.3 * max(0.0, headroom))
        return pts, [
            f"Family income ₹{int(student.annual_family_income):,} is within ₹{int(sch.max_family_income):,} limit"
        ]
    return 0.0, []


def _score_course(student: StudentProfileInput, sch: ScholarshipInput) -> tuple[float, list[str]]:
    courses = [_normalize(c) for c in sch.eligible_courses]
    student_course_tokens = " ".join(
        filter(None, [student.degree, student.department])
    ).lower()

    if not courses or "all courses" in courses:
        base = WEIGHTS["course_department"] * 0.7
        sim = _compute_text_similarity(
            f"{student.degree or ''} {student.department or ''}",
            f"{sch.name} {sch.category} {sch.description}",
        )
        return base + WEIGHTS["course_department"] * 0.3 * sim, ["Open to your course/stream"]

    if not student_course_tokens:
        return WEIGHTS["course_department"] * 0.2, []

    matched = any(c in student_course_tokens or student_course_tokens in c for c in courses)
    if matched:
        return WEIGHTS["course_department"], [
            f"Course/department ({student.degree or student.department}) matches eligible streams"
        ]

    sim = _compute_text_similarity(student_course_tokens, " ".join(courses) + " " + sch.description)
    return WEIGHTS["course_department"] * 0.45 * sim, []


def _score_location(student: StudentProfileInput, sch: ScholarshipInput) -> tuple[float, list[str]]:
    states = [_normalize(s) for s in sch.eligible_states]
    if not states or "all india" in states:
        return WEIGHTS["location"] * 0.75, ["Available nationwide"]
    if not student.state:
        return WEIGHTS["location"] * 0.2, []
    if _normalize(student.state) in states:
        return WEIGHTS["location"], [f"Matches your state ({student.state})"]
    return 0.0, []


def _score_achievements(student: StudentProfileInput, sch: ScholarshipInput) -> tuple[float, list[str]]:
    sports_required = bool(sch.eligibility_criteria.get("sports_required"))
    student_ach = " ".join(
        filter(
            None,
            [
                student.sports_achievements,
                student.extracurricular_activities,
                student.awards,
                student.certifications,
                student.special_achievements,
            ],
        )
    )
    if sports_required:
        if student.sports_achievements and student.sports_achievements.strip():
            return WEIGHTS["achievements_sports"], ["Includes documented sports achievements"]
        return 0.0, []

    if not student_ach.strip():
        return WEIGHTS["achievements_sports"] * 0.3, []

    sim = _compute_text_similarity(student_ach, f"{sch.name} {sch.category} {sch.description}")
    pts = WEIGHTS["achievements_sports"] * (0.5 + 0.5 * sim)
    reasons = ["Profile achievements align with scholarship category"] if sim > 0.08 else []
    return pts, reasons


def _score_deadline(sch: ScholarshipInput) -> tuple[float, list[str]]:
    dl = _parse_deadline(sch.deadline)
    if dl is None:
        return WEIGHTS["deadline_urgency"] * 0.5, []
    days_left = (dl - date.today()).days
    if days_left < 0:
        return 0.0, []
    if days_left <= 14:
        return WEIGHTS["deadline_urgency"], [f"Closing soon ({days_left} days left)"]
    if days_left <= 45:
        return WEIGHTS["deadline_urgency"] * 0.8, [f"Upcoming deadline ({days_left} days left)"]
    return WEIGHTS["deadline_urgency"] * 0.6, []


def rank_scholarships(payload: RecommendationRequest) -> RecommendationResponse:
    items: list[RecommendationItem] = []
    model_bundle = load_trained_model()

    for sch in payload.scholarships:
        elig_status = payload.eligibility_statuses.get(sch.id, "incomplete")
        missing = payload.missing_requirements.get(sch.id, [])

        acad_pts, acad_r = _score_academic(payload.student, sch)
        fin_pts, fin_r = _score_financial(payload.student, sch)
        course_pts, course_r = _score_course(payload.student, sch)
        loc_pts, loc_r = _score_location(payload.student, sch)
        ach_pts, ach_r = _score_achievements(payload.student, sch)
        dl_pts, dl_r = _score_deadline(sch)

        elig_bonus = (
            WEIGHTS["eligibility_bonus"]
            if elig_status == "eligible"
            else (WEIGHTS["eligibility_bonus"] * 0.4 if elig_status == "incomplete" else 0.0)
        )

        raw_score = acad_pts + fin_pts + course_pts + loc_pts + ach_pts + dl_pts + elig_bonus

        # Penalize clearly ineligible scholarships so eligible/incomplete surface first
        if elig_status == "not_eligible":
            raw_score = min(raw_score * 0.55, 49.0)

        ml_relevance = None
        if model_bundle is not None and elig_status == "eligible":
            ml_relevance = predict_relevance(
                model_bundle,
                build_feature_vector(payload.student, sch),
            )
        final_score = round(
            ml_relevance * 100 if ml_relevance is not None else max(0.0, min(100.0, raw_score)),
            1,
        )

        reasons: list[str] = []
        for group in (acad_r, fin_r, course_r, loc_r, ach_r, dl_r):
            for r in group:
                if r not in reasons:
                    reasons.append(r)

        if elig_status == "eligible":
            reasons.insert(0, "All checked eligibility criteria satisfied")
        elif elig_status == "incomplete" and not reasons:
            reasons.append("Potentially relevant; complete missing profile fields to verify eligibility")

        score_breakdown = {
            "academic": round(acad_pts, 1),
            "financial": round(fin_pts, 1),
            "course_department": round(course_pts, 1),
            "location": round(loc_pts, 1),
            "achievements_sports": round(ach_pts, 1),
            "deadline_urgency": round(dl_pts, 1),
            "eligibility_bonus": round(elig_bonus, 1),
        }
        if ml_relevance is not None:
            score_breakdown["synthetic_ml_relevance"] = round(ml_relevance * 100, 1)

        items.append(
            RecommendationItem(
                scholarship_id=sch.id,
                scholarship_name=sch.name,
                match_score=final_score,
                eligibility_status=elig_status,
                reasons=reasons[:5],
                missing_requirements=missing,
                deadline=sch.deadline,
                score_breakdown=score_breakdown,
            )
        )

    # Sort by eligibility tier (eligible > incomplete > not_eligible), then match_score desc
    tier_order = {"eligible": 0, "incomplete": 1, "not_eligible": 2}
    items.sort(key=lambda x: (tier_order.get(x.eligibility_status, 3), -x.match_score))

    return RecommendationResponse(
        algorithm=(
            "synthetic_random_forest_eligible_ranker_v1"
            if model_bundle is not None
            else "weighted_content_based_tfidf_v1"
        ),
        model_note=(
            "A Random Forest ranks only scholarships that passed deterministic eligibility checks. "
            "It was trained and evaluated on synthetic relevance labels only; it does not predict awards. "
            "Ineligible and incomplete scholarships keep the transparent weighted fallback ranking."
            if model_bundle is not None
            else "Explainable weighted content-based ranking is active; a trained model is unavailable."
        ),
        recommendations=items,
    )
