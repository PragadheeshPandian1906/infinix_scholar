from __future__ import annotations

import io
import re
from datetime import datetime
from typing import Optional

from PIL import Image, ImageOps
from pypdf import PdfReader
import pypdfium2 as pdfium
import pytesseract

from app.config import get_settings
from app.schemas.ocr import OcrVerificationResponse, ProfileCheckContext

DOCUMENT_KEYWORDS: dict[str, list[str]] = {
    "income_certificate": ["income", "annual", "family income", "tahsildar", "revenue", "rupees", "rs"],
    "marksheet": ["marksheet", "marks", "grade", "cgpa", "gpa", "semester", "university", "percentage", "result"],
    "identity_proof": ["aadhaar", "aadhar", "uidai", "identity", "passport", "pan", "dob", "date of birth"],
    "bank_passbook": ["bank", "account", "ifsc", "branch", "passbook", "savings"],
    "bonafide_certificate": ["bonafide", "bona fide", "studying", "student", "institution", "college", "principal"],
    "sports_certificate": ["sports", "athletic", "tournament", "championship", "medal", "merit", "team"],
    "achievement_certificate": ["certificate", "award", "achievement", "merit", "winner", "participation", "honor"],
    "other": ["certificate", "document"],
}


def extract_text_from_bytes(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    document_type: str = "other",
) -> tuple[str, str]:
    """
    Returns (extracted_text, extraction_engine).
    Handles PDFs via pypdf and images via pytesseract with safe fallback.
    """
    settings = get_settings()
    if settings.tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd

    is_pdf = content_type == "application/pdf" or filename.lower().endswith(".pdf")
    if is_pdf:
        try:
            reader = PdfReader(io.BytesIO(file_bytes))
            pages = [page.extract_text() or "" for page in reader.pages]
        except Exception as exc:
            return f"", f"pypdf_error:{exc}"

        pages_to_ocr = [index for index, page_text in enumerate(pages) if not page_text.strip()]
        if not pages_to_ocr:
            return "\n".join(pages).strip(), "pypdf"

        try:
            pdf_document = pdfium.PdfDocument(file_bytes)
            try:
                for index in pages_to_ocr:
                    page = pdf_document[index]
                    try:
                        bitmap = page.render(scale=2)
                        try:
                            image = bitmap.to_pil()
                            try:
                                pages[index] = _image_to_text(image, document_type)
                            finally:
                                image.close()
                        finally:
                            bitmap.close()
                    finally:
                        page.close()
            finally:
                pdf_document.close()
            return "\n".join(pages).strip(), "pypdf+tesseract"
        except Exception as exc:
            return "\n".join(pages).strip(), f"pdf_ocr_error:{exc}"

    try:
        with Image.open(io.BytesIO(file_bytes)) as image:
            text = _image_to_text(image, document_type)
        return text, "tesseract"
    except Exception as exc:
        return "", f"ocr_unavailable:{exc}"


def _image_to_text(image: Image.Image, document_type: str) -> str:
    oriented = ImageOps.exif_transpose(image).convert("RGB")
    try:
        text = pytesseract.image_to_string(oriented).strip()
        if document_type != "marksheet":
            return text

        gray = ImageOps.grayscale(oriented)
        try:
            top = int(gray.height * 0.80)
            bottom = int(gray.height * 0.91)
            score_table = gray.crop((0, top, gray.width, bottom))
            scale = min(4, max(1, 3200 // max(1, score_table.width)))
            if scale > 1:
                score_table = score_table.resize(
                    (score_table.width * scale, score_table.height * scale),
                    Image.Resampling.LANCZOS,
                )
            score_table = ImageOps.autocontrast(score_table)
            table_text = pytesseract.image_to_string(score_table, config="--psm 6").strip()
        finally:
            gray.close()

        return "\n".join(part for part in (table_text, text) if part)
    finally:
        oriented.close()


def _parse_fields(text: str, document_type: str) -> dict:
    extracted: dict[str, Optional[str | float]] = {
        "student_name": None,
        "parent_name": None,
        "certificate_type": document_type,
        "institution": None,
        "date": None,
        "certificate_date": None,
        "validity_date": None,
        "academic_year": None,
        "marks_or_percentage": None,
        "cgpa": None,
        "income_amount": None,
        "annual_family_income": None,
    }

    if not text:
        return extracted

    name_match = re.search(
        r"(?:name\s*(?:of\s*(?:the\s*)?(?:student|candidate))?|(?:student|candidate)\s*name|certified\s*that\s*(?:mr\.|ms\.|mrs\.)?)\s*[:\-]?\s*([A-Za-z][A-Za-z\s\.]{2,50}?)(?=\s+(?:register\s+number|semester|department|degree|mode|campus|month|year)\b|[\r\n]|$)",
        text,
        re.IGNORECASE,
    )
    if name_match:
        extracted["student_name"] = name_match.group(1).strip().splitlines()[0].strip()

    if document_type == "income_certificate":
        parent_match = re.search(
            r"(?:father|mother|guardian|parent)(?:['’]s)?\s*name\s*[:\-]?\s*([A-Za-z][A-Za-z\s\.]{2,50}?)(?=[\r\n]|$)",
            text,
            re.IGNORECASE,
        )
        if parent_match:
            extracted["parent_name"] = parent_match.group(1).strip()

    inst_match = re.search(
        r"(?:institution|college|university|school)\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9\s,\.&\-]{3,70})",
        text,
        re.IGNORECASE,
    )
    if inst_match:
        extracted["institution"] = inst_match.group(1).strip().splitlines()[0].strip()

    date_match = re.search(
        r"(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[-\s][A-Za-z]{3,9}[-\s]\d{2,4})",
        text,
        re.IGNORECASE,
    )
    if date_match:
        extracted["date"] = date_match.group(1)
        extracted["certificate_date"] = date_match.group(1)

    validity_match = re.search(
        r"(?:valid(?:ity)?\s*(?:up\s*to|until|through|till|date)?|validity\s*period)\s*[:\-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[-\s][A-Za-z]{3,9}[-\s]\d{2,4})",
        text,
        re.IGNORECASE,
    )
    if validity_match:
        extracted["validity_date"] = validity_match.group(1)

    if document_type == "marksheet":
        academic_year_match = re.search(
            r"(?:academic\s*(?:year|session)|session|year)\s*[:\-]?\s*(20\d{2}\s*[-/]\s*(?:20)?\d{2})",
            text,
            re.IGNORECASE,
        )
        if academic_year_match:
            extracted["academic_year"] = re.sub(r"\s+", "", academic_year_match.group(1))

    cgpa_match = re.search(
        r"(?:cgpa[t]?|gpa)\s*[:\-]?\s*(\d{1,3}\s*(?:[.,]\s*\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    if cgpa_match:
        val = _parse_bounded_number(cgpa_match.group(1), 10)
        if val is not None:
            extracted["cgpa"] = val

    pct_match = re.search(
        r"(?:percentage|marks|score)\s*[:\-]?\s*(\d{1,3}\s*(?:[.,]\s*\d{1,2})?)\s*%?",
        text,
        re.IGNORECASE,
    )
    if pct_match:
        val = _parse_bounded_number(pct_match.group(1), 100)
        if val is not None:
            extracted["marks_or_percentage"] = val

    income_match = re.search(
        r"(?:annual\s*(?:family\s*)?income|income)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    if income_match:
        raw_num = income_match.group(1).replace(",", "")
        try:
            amount = float(raw_num)
            extracted["income_amount"] = amount
            extracted["annual_family_income"] = amount
        except ValueError:
            pass

    return extracted


def _parse_bounded_number(raw_value: str, maximum: float) -> Optional[float]:
    normalized = "".join(raw_value.split()).replace(",", ".")
    try:
        value = float(normalized)
    except ValueError:
        return None

    if 0 <= value <= maximum:
        return value
    if "." in normalized or not normalized.isdigit() or len(normalized) not in (2, 3):
        return None

    positions = range(1, len(normalized))
    if maximum > 10:
        positions = reversed(range(1, len(normalized)))
    for position in positions:
        candidate = float(f"{normalized[:position]}.{normalized[position:]}")
        if 0 <= candidate <= maximum:
            return candidate
    return None


def _parse_document_date(date_str: Optional[str]) -> Optional[datetime]:
    if not date_str:
        return None
    for fmt in (
        "%Y-%m-%d",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y/%m/%d",
        "%d-%m-%y",
        "%d/%m/%y",
        "%d-%b-%Y",
        "%d %b %Y",
        "%d-%B-%Y",
        "%d %B %Y",
    ):
        try:
            return datetime.strptime(date_str.strip(), fmt)
        except ValueError:
            continue
    return None


def _check_expiry(
    date_str: Optional[str],
    document_type: str,
    validity_date: Optional[str] = None,
) -> bool:
    if document_type != "income_certificate":
        return False

    parsed_validity = _parse_document_date(validity_date)
    if parsed_validity:
        return parsed_validity.date() < datetime.today().date()

    parsed_issue_date = _parse_document_date(date_str)
    if parsed_issue_date is None:
        return False
    age_days = (datetime.today().date() - parsed_issue_date.date()).days
    return age_days > 365


def analyze_document(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    document_type: str,
    profile: ProfileCheckContext,
) -> OcrVerificationResponse:
    text, engine = extract_text_from_bytes(file_bytes, filename, content_type, document_type)
    extracted = _parse_fields(text, document_type)
    extracted["ocr_engine"] = engine

    inconsistencies: list[str] = []
    if not text:
        return OcrVerificationResponse(
            document_type=document_type,
            extracted_data=extracted,
            raw_text_preview="",
            verification_result="incomplete",
            confidence_score=0.1,
            detected_inconsistencies=["No readable text extracted from document (scanned image or unsupported encoding)."],
            flag_reason="Manual admin review required: document text could not be automatically extracted.",
            is_expired=False,
        )

    lowered = text.lower()
    keywords = DOCUMENT_KEYWORDS.get(document_type, DOCUMENT_KEYWORDS["other"])
    keyword_hits = sum(1 for kw in keywords if kw in lowered)
    type_matches = keyword_hits > 0 or document_type == "other"

    if not type_matches:
        inconsistencies.append(
            f"Document text does not contain expected keywords for '{document_type.replace('_', ' ')}'."
        )

    # Profile consistency checks
    if profile.full_name and extracted.get("student_name"):
        p_tokens = set(profile.full_name.lower().split())
        e_tokens = set(str(extracted["student_name"]).lower().split())
        if p_tokens and e_tokens and not (p_tokens & e_tokens):
            inconsistencies.append(
                f"Extracted name '{extracted['student_name']}' differs from profile name '{profile.full_name}'."
            )

    if document_type == "income_certificate":
        if extracted.get("income_amount") is None:
            inconsistencies.append("Income amount could not be detected on the income certificate.")
        elif profile.annual_family_income is not None:
            diff = abs(float(extracted["income_amount"]) - profile.annual_family_income)
            if diff > max(25000.0, profile.annual_family_income * 0.2):
                inconsistencies.append(
                    f"Extracted income (₹{int(float(extracted['income_amount'])):,}) differs from profile income (₹{int(profile.annual_family_income):,})."
                )

    if document_type == "marksheet":
        if extracted.get("cgpa") is None and extracted.get("marks_or_percentage") is None:
            inconsistencies.append("CGPA or percentage could not be detected on the marksheet.")
        if extracted.get("cgpa") is not None and profile.cgpa is not None:
            if abs(float(extracted["cgpa"]) - profile.cgpa) > 0.5:
                inconsistencies.append(
                    f"Extracted CGPA ({extracted['cgpa']}) differs from profile CGPA ({profile.cgpa})."
                )

    is_expired = _check_expiry(
        str(extracted["date"]) if extracted.get("date") else None,
        document_type,
        str(extracted["validity_date"]) if extracted.get("validity_date") else None,
    )
    if is_expired:
        inconsistencies.append("Document date appears older than 12 months (possible expiry for income certificate).")

    # Confidence heuristic based on keyword matches & extracted fields
    populated_fields = sum(
        1
        for k in (
            "student_name",
            "parent_name",
            "institution",
            "date",
            "validity_date",
            "academic_year",
            "marks_or_percentage",
            "cgpa",
            "income_amount",
        )
        if extracted.get(k) is not None
    )
    kw_ratio = min(1.0, keyword_hits / max(2, len(keywords) * 0.4))
    confidence = round(min(0.96, 0.35 + 0.35 * kw_ratio + 0.08 * populated_fields), 2)

    if inconsistencies:
        result = "mismatch" if any("differs" in item or "expected keywords" in item for item in inconsistencies) else "incomplete"
        flag_reason = "; ".join(inconsistencies)
    else:
        result = "match"
        flag_reason = None

    return OcrVerificationResponse(
        document_type=document_type,
        extracted_data=extracted,
        raw_text_preview=text[:500],
        verification_result=result,
        confidence_score=confidence,
        detected_inconsistencies=inconsistencies,
        flag_reason=flag_reason,
        is_expired=is_expired,
    )
