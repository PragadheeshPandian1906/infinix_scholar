# ScholarAI ML Service

FastAPI microservice providing:
- Explainable weighted + TF-IDF content-based scholarship recommendations (`POST /ml/recommendations`)
- OCR extraction and profile-consistency decision support (`POST /ml/ocr/verify`)

## Recommendation Design

Weights (100-point scale):
- Academic performance (`25`): CGPA / percentage headroom above minimum requirements
- Financial fit (`20`): Family income relative to maximum income cap
- Course & department (`20`): Exact course match + TF-IDF cosine similarity over descriptions
- Location (`10`): State / All-India match
- Achievements & sports (`10`): Sports requirement check + TF-IDF similarity
- Deadline urgency (`10`): Highlights upcoming deadlines
- Eligibility bonus (`5`): Prioritizes `eligible` over `incomplete` and `not_eligible`

No supervised ML model is claimed as trained without verified real-world training labels.

## Running Locally

```powershell
cd d:\infinix_hack\ml
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
