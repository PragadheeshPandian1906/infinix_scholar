from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field


class ProfileCheckContext(BaseModel):
    full_name: Optional[str] = None
    institution: Optional[str] = None
    cgpa: Optional[float] = None
    percentage: Optional[float] = None
    annual_family_income: Optional[float] = None


class OcrVerificationResponse(BaseModel):
    document_type: str
    extracted_data: dict
    raw_text_preview: str
    verification_result: str  # match | mismatch | incomplete | error
    confidence_score: float
    detected_inconsistencies: list[str] = Field(default_factory=list)
    flag_reason: Optional[str] = None
    is_expired: bool = False
    decision_support_notice: str = (
        "AI/OCR verification is decision support only and never proof of authenticity. "
        "Final verification requires human admin review."
    )
