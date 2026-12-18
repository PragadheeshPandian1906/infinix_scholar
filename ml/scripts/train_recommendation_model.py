from __future__ import annotations

import csv
import json
import random
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import GroupShuffleSplit

from app.schemas.recommendation import ScholarshipInput, StudentProfileInput
from app.services.trainable_ranker import FEATURE_NAMES, build_feature_vector

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "data" / "synthetic_matching_pairs.csv"
MODEL_PATH = ROOT / "models" / "recommender.joblib"
METRICS_PATH = ROOT / "reports" / "recommendation_metrics.json"

RELEVANCE_WEIGHTS = (0.24, 0.20, 0.20, 0.10, 0.10, 0.08, 0.04, 0.04)


def _course_matches(student: StudentProfileInput, scholarship: ScholarshipInput) -> bool:
    courses = [course.casefold() for course in scholarship.eligible_courses]
    if not courses or "all courses" in courses:
        return True
    student_course = f"{student.degree or ''} {student.department or ''}".casefold()
    return any(course in student_course or student_course in course for course in courses)


def _is_synthetically_eligible(student: StudentProfileInput, scholarship: ScholarshipInput) -> bool:
    if scholarship.min_cgpa is not None:
        academic_score = student.cgpa if student.cgpa is not None else (
            student.percentage / 10 if student.percentage is not None else None
        )
        if academic_score is None or academic_score < scholarship.min_cgpa:
            return False
    if scholarship.min_percentage is not None and (
        student.percentage is None or student.percentage < scholarship.min_percentage
    ):
        return False
    if scholarship.max_family_income is not None and (
        student.annual_family_income is None
        or student.annual_family_income > scholarship.max_family_income
    ):
        return False
    if not _course_matches(student, scholarship):
        return False
    if scholarship.eligible_states and "all india" not in [
        state.casefold() for state in scholarship.eligible_states
    ]:
        if student.state is None or student.state.casefold() not in [
            state.casefold() for state in scholarship.eligible_states
        ]:
            return False
    if scholarship.eligible_academic_years and student.current_year not in scholarship.eligible_academic_years:
        return False
    if scholarship.eligibility_criteria.get("sports_required") and not student.sports_achievements:
        return False
    return True


def generate_synthetic_rows(seed: int = 2026, student_count: int = 360, scholarships_per_student: int = 12):
    rng = random.Random(seed)
    states = ["Tamil Nadu", "Kerala", "Karnataka", "Maharashtra"]
    degrees = ["B.Tech", "BSc", "BA", "BCom"]
    departments = ["Computer Science", "Physics", "Economics", "Commerce"]
    rows: list[dict[str, object]] = []

    for student_index in range(student_count):
        student = StudentProfileInput(
            state=rng.choice(states),
            degree=rng.choice(degrees),
            department=rng.choice(departments),
            current_year=rng.randint(1, 4),
            cgpa=round(rng.uniform(5.0, 10.0), 2),
            percentage=round(rng.uniform(50.0, 100.0), 2),
            annual_family_income=rng.randint(50_000, 900_000),
            sports_achievements="District athletics" if rng.random() < 0.25 else "",
            extracurricular_activities="Community volunteering" if rng.random() < 0.45 else "",
            awards="Academic award" if rng.random() < 0.3 else "",
        )

        for scholarship_index in range(scholarships_per_student):
            eligible_courses = rng.choice(
                [[], ["All Courses"], [student.degree or "BSc"], [rng.choice(degrees)]]
            )
            eligible_states = rng.choice(
                [[], ["All India"], [student.state or "Tamil Nadu"], [rng.choice(states)]]
            )
            eligible_years = rng.choice(
                [[], [student.current_year or 1], [rng.randint(1, 4)]]
            )
            scholarship = ScholarshipInput(
                id=f"synthetic-{student_index}-{scholarship_index}",
                name="Synthetic scholarship",
                provider="Synthetic provider",
                description="Synthetic matching example",
                category="Merit",
                award_amount=rng.randint(10_000, 500_000),
                min_cgpa=rng.choice([None, 5.5, 6.5, 7.5, 8.5]),
                max_family_income=rng.choice([None, 150_000, 300_000, 600_000, 900_000]),
                eligible_courses=eligible_courses,
                eligible_states=eligible_states,
                eligible_academic_years=eligible_years,
                eligibility_criteria={"sports_required": rng.random() < 0.15},
                deadline=f"2027-{rng.randint(1, 12):02d}-{rng.randint(1, 28):02d}",
            )
            features = build_feature_vector(student, scholarship)
            eligible = _is_synthetically_eligible(student, scholarship)
            relevance = float(np.dot(features, RELEVANCE_WEIGHTS)) if eligible else 0.0
            if eligible:
                relevance = max(0.0, min(1.0, relevance + rng.gauss(0, 0.025)))
            rows.append(
                {
                    "student_group": f"synthetic-student-{student_index}",
                    "scholarship_id": scholarship.id,
                    "eligible": int(eligible),
                    **dict(zip(FEATURE_NAMES, features)),
                    "relevance": relevance,
                }
            )

    return rows


def _ranking_metrics(rows: list[dict[str, object]], predictions: np.ndarray, k: int = 5):
    grouped: dict[str, list[tuple[float, float]]] = {}
    for row, prediction in zip(rows, predictions):
        grouped.setdefault(str(row["student_group"]), []).append(
            (float(prediction), float(row["relevance"]))
        )

    precisions: list[float] = []
    recalls: list[float] = []
    ndcgs: list[float] = []
    for candidates in grouped.values():
        candidates.sort(key=lambda pair: pair[0], reverse=True)
        top = candidates[:k]
        relevant = [item for item in candidates if item[1] >= 0.65]
        hits = sum(item[1] >= 0.65 for item in top)
        precisions.append(hits / max(1, len(top)))
        recalls.append(hits / max(1, len(relevant)))

        def dcg(items: list[tuple[float, float]]) -> float:
            return sum((2**relevance - 1) / np.log2(index + 2) for index, (_, relevance) in enumerate(items))

        ideal = sorted(candidates, key=lambda pair: pair[1], reverse=True)[:k]
        ideal_dcg = dcg(ideal)
        ndcgs.append(dcg(top) / ideal_dcg if ideal_dcg else 0.0)

    return {
        "precision_at_5": float(np.mean(precisions)),
        "recall_at_5": float(np.mean(recalls)),
        "ndcg_at_5": float(np.mean(ndcgs)),
    }


def train() -> dict[str, float]:
    rows = generate_synthetic_rows()
    eligible_rows = [row for row in rows if row["eligible"] == 1]
    features = np.asarray([[float(row[name]) for name in FEATURE_NAMES] for row in eligible_rows])
    labels = np.asarray([float(row["relevance"]) for row in eligible_rows])
    groups = np.asarray([str(row["student_group"]) for row in eligible_rows])

    splitter = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_indices, test_indices = next(splitter.split(features, labels, groups))
    model = RandomForestRegressor(
        n_estimators=160,
        min_samples_leaf=3,
        max_features=0.9,
        random_state=42,
        n_jobs=-1,
    )
    model.fit(features[train_indices], labels[train_indices])
    predictions = model.predict(features[test_indices])
    test_rows = [eligible_rows[index] for index in test_indices]

    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    with DATA_PATH.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "model": model,
            "feature_names": FEATURE_NAMES,
            "training_note": (
                "Synthetic relevance ranking only. This model does not predict scholarship awards "
                "or actual student outcomes."
            ),
        },
        MODEL_PATH,
    )

    metrics = _ranking_metrics(test_rows, predictions)
    report = {
        **metrics,
        "synthetic_pair_count": len(rows),
        "eligible_pair_count": len(eligible_rows),
        "train_group_count": len(set(groups[train_indices])),
        "test_group_count": len(set(groups[test_indices])),
        "relevance_threshold_for_precision_recall": 0.65,
        "note": "Evaluation measures synthetic relevance labels only, not scholarship award outcomes.",
    }
    METRICS_PATH.parent.mkdir(parents=True, exist_ok=True)
    METRICS_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return metrics


if __name__ == "__main__":
    print(json.dumps(train(), indent=2))
