from __future__ import annotations

import logging
from functools import lru_cache
from datetime import date
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.schemas.recommendation import ScholarshipInput, StudentProfileInput

FEATURE_NAMES = (
    "academic_fit",
    "income_fit",
    "course_fit",
    "location_fit",
    "academic_year_fit",
    "achievement_fit",
    "deadline_fit",
    "award_value",
)
MODEL_PATH = Path(__file__).resolve().parents[2] / "models" / "recommender.joblib"


def _normalized(value: str | None) -> str:
    return (value or "").strip().casefold()


def _text_match(student_text: str, eligible_values: list[str]) -> bool:
    normalized_student = _normalized(student_text)
    return any(
        _normalized(value) in normalized_student or normalized_student in _normalized(value)
        for value in eligible_values
        if _normalized(value)
    )


def build_feature_vector(
    student: StudentProfileInput,
    scholarship: ScholarshipInput,
) -> list[float]:
    if scholarship.min_cgpa is not None:
        academic_value = student.cgpa
        if academic_value is None and student.percentage is not None:
            academic_value = student.percentage / 10
        academic_fit = (
            0.2
            if academic_value is None
            else max(0.0, min(1.0, 0.65 + 0.35 * (academic_value - scholarship.min_cgpa)))
        )
    elif scholarship.min_percentage is not None:
        academic_fit = (
            0.2
            if student.percentage is None
            else max(0.0, min(1.0, 0.65 + 0.01 * (student.percentage - scholarship.min_percentage)))
        )
    else:
        academic_fit = 0.7

    income_fit = (
        0.65
        if scholarship.max_family_income is None
        else 0.2
        if student.annual_family_income is None
        else max(0.0, min(1.0, 1 - student.annual_family_income / max(scholarship.max_family_income, 1)))
    )

    courses = scholarship.eligible_courses
    if not courses or any(_normalized(course) == "all courses" for course in courses):
        course_fit = 0.7
    elif not student.degree and not student.department:
        course_fit = 0.2
    else:
        course_fit = float(_text_match(f"{student.degree or ''} {student.department or ''}", courses))

    states = scholarship.eligible_states
    if not states or any(_normalized(state) == "all india" for state in states):
        location_fit = 0.75
    elif not student.state:
        location_fit = 0.2
    else:
        location_fit = float(_text_match(student.state, states))

    if not scholarship.eligible_academic_years:
        year_fit = 0.7
    elif student.current_year is None:
        year_fit = 0.2
    else:
        year_fit = float(student.current_year in scholarship.eligible_academic_years)

    has_achievements = any(
        value and value.strip()
        for value in (
            student.sports_achievements,
            student.extracurricular_activities,
            student.awards,
            student.certifications,
            student.special_achievements,
        )
    )
    sports_required = bool(scholarship.eligibility_criteria.get("sports_required"))
    achievement_fit = (
        float(bool(student.sports_achievements and student.sports_achievements.strip()))
        if sports_required
        else 0.8
        if has_achievements
        else 0.3
    )

    try:
        days_left = (date.fromisoformat(scholarship.deadline[:10]) - date.today()).days
        deadline_fit = 0.0 if days_left < 0 else 1.0 if days_left <= 14 else 0.8 if days_left <= 45 else 0.6
    except ValueError:
        deadline_fit = 0.5

    award_value = min(1.0, max(0.0, np.log1p(max(0.0, scholarship.award_amount)) / np.log1p(1_000_000)))
    return [
        float(academic_fit),
        float(income_fit),
        float(course_fit),
        float(location_fit),
        float(year_fit),
        float(achievement_fit),
        float(deadline_fit),
        float(award_value),
    ]


@lru_cache(maxsize=1)
def load_trained_model() -> dict[str, Any] | None:
    if not MODEL_PATH.is_file():
        return None
    try:
        model = joblib.load(MODEL_PATH)
    except Exception as exc:
        logging.warning("Could not load recommendation model at %s: %s", MODEL_PATH, exc)
        return None
    if not isinstance(model, dict) or not hasattr(model.get("model"), "predict"):
        logging.warning("Recommendation model at %s has an unsupported format", MODEL_PATH)
        return None
    return model


def predict_relevance(model_bundle: dict[str, Any], features: list[float]) -> float:
    prediction = float(model_bundle["model"].predict(np.asarray([features], dtype=float))[0])
    return max(0.0, min(1.0, prediction))
