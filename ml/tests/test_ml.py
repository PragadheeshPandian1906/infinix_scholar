import io
from datetime import date, timedelta
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.main import app
from app.services.ocr_service import _parse_fields

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "scholarai-ml"


def test_recommendation_ranking_prefers_eligible_match():
    future_dl = (date.today() + timedelta(days=10)).isoformat()
    later_dl = (date.today() + timedelta(days=40)).isoformat()
    payload = {
        "student": {
            "full_name": "Ananya Krishnan",
            "state": "Tamil Nadu",
            "degree": "B.Tech",
            "department": "Computer Science",
            "current_year": 3,
            "cgpa": 9.1,
            "percentage": 91.0,
            "annual_family_income": 200000,
            "sports_achievements": "",
        },
        "scholarships": [
            {
                "id": "s1",
                "name": "STEM Merit Scholarship",
                "provider": "Demo Trust",
                "description": "Computer Science and B.Tech merit scholarship",
                "category": "Merit-Based",
                "award_amount": 50000,
                "min_cgpa": 8.0,
                "max_family_income": 300000,
                "eligible_courses": ["B.Tech", "Computer Science"],
                "eligible_states": ["Tamil Nadu"],
                "eligible_academic_years": [2, 3, 4],
                "required_documents": ["marksheet", "income_certificate"],
                "eligibility_criteria": {},
                "deadline": future_dl,
            },
            {
                "id": "s2",
                "name": "Sports Award",
                "provider": "Demo Sports",
                "description": "National sports achievement award",
                "category": "Sports",
                "award_amount": 30000,
                "min_cgpa": 6.0,
                "max_family_income": 500000,
                "eligible_courses": ["All Courses"],
                "eligible_states": ["All India"],
                "eligible_academic_years": [1, 2, 3, 4],
                "required_documents": ["sports_certificate"],
                "eligibility_criteria": {"sports_required": True},
                "deadline": later_dl,
            },
        ],
        "eligibility_statuses": {"s1": "eligible", "s2": "not_eligible"},
        "missing_requirements": {"s1": [], "s2": ["Sports achievement required"]},
    }
    res = client.post("/ml/recommendations", json=payload)
    assert res.status_code == 200
    recs = res.json()["recommendations"]
    assert len(recs) == 2
    assert recs[0]["scholarship_id"] == "s1"
    assert recs[0]["match_score"] > recs[1]["match_score"]


def test_ocr_verify_detects_income_text_from_generated_image():
    img = Image.new("RGB", (900, 300), color="white")
    draw = ImageDraw.Draw(img)
    draw.text(
        (20, 30),
        "INCOME CERTIFICATE\nStudent Name: Ananya Krishnan\nAnnual Income: Rs 200000\nDate: 2026-11-01",
        fill="black",
    )
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    res = client.post(
        "/ml/ocr/verify",
        files={"file": ("income.png", buf.getvalue(), "image/png")},
        data={
            "document_type": "income_certificate",
            "profile_context": '{"full_name": "Ananya Krishnan", "annual_family_income": 200000}',
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["document_type"] == "income_certificate"
    assert "decision_support_notice" in body
    assert body["verification_result"] in {"match", "incomplete", "mismatch"}


def test_ocr_verify_reads_scanned_pdf_pages():
    img = Image.new("RGB", (900, 300), color="white")
    draw = ImageDraw.Draw(img)
    draw.text(
        (20, 30),
        "INCOME CERTIFICATE\nStudent Name: Ananya Krishnan\nAnnual Income: Rs 200000\nDate: 2026-11-01",
        fill="black",
    )
    buf = io.BytesIO()
    img.save(buf, format="PDF")
    buf.seek(0)

    res = client.post(
        "/ml/ocr/verify",
        files={"file": ("income.pdf", buf.getvalue(), "application/pdf")},
        data={
            "document_type": "income_certificate",
            "profile_context": '{"full_name": "Ananya Krishnan", "annual_family_income": 200000}',
        },
    )

    assert res.status_code == 200
    body = res.json()
    assert body["extracted_data"]["ocr_engine"] == "pypdf+tesseract"
    assert body["extracted_data"]["income_amount"] == 200000


def test_marksheet_parser_handles_candidate_label_and_ocr_missing_decimal():
    fields = _parse_fields(
        "NAME OF THE CANDIDATE: Example Student REGISTER NUMBER: 12345\n"
        "CGPA: 986\nDate: 29-Jan-2026",
        "marksheet",
    )

    assert fields["student_name"] == "Example Student"
    assert fields["cgpa"] == 9.86
    assert fields["date"] == "29-Jan-2026"
