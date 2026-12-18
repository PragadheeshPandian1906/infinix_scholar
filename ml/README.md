# ScholarAI ML and OCR Service

FastAPI service for scholarship recommendations and document OCR.

- `POST /ml/recommendations` ranks only deterministically eligible scholarships with a trained Random Forest when the model artifact is available. Incomplete and ineligible scholarships retain the rule-based weighted fallback ranking.
- `POST /ml/ocr/verify` extracts document text and compares selected fields with the student's profile.
- Text PDFs use `pypdf`; scanned PDF pages are rendered with `pypdfium2` and read with Tesseract.
- JPEG, PNG, and WEBP images are read with Tesseract.

OCR results are decision support only and do not prove document authenticity.

The recommendation model is trained on generated synthetic relevance data under `ml/data/`. Its labels represent synthetic matching preferences, not real scholarship awards or student outcomes. Rebuild the model and evaluation report with:

```powershell
cd D:\infinix_hack\infinix_scholar\ml
.\.venv\Scripts\python.exe -m scripts.train_recommendation_model
```

The command writes `data/synthetic_matching_pairs.csv`, `models/recommender.joblib`, and `reports/recommendation_metrics.json` inside `ml/`. The report includes Precision@5, Recall@5, and NDCG@5 for held-out synthetic student profiles.

## Windows setup

Install Tesseract OCR. The default installation path is:

```text
C:\Program Files\Tesseract-OCR\tesseract.exe
```

In `ml/.env`, set `TESSERACT_CMD` to the executable path if Tesseract is not already on `PATH`.

Install Python dependencies and run the service:

```powershell
cd D:\infinix_hack\infinix_scholar\ml
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Health check: `http://127.0.0.1:8000/health`. It should report `"status": "ok"` and `"tesseract_configured": true`.

## Tests

```powershell
cd D:\infinix_hack\infinix_scholar\ml
.\.venv\Scripts\python.exe -m pytest -v
```
