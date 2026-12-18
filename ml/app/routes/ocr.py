from __future__ import annotations

import json
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.schemas.ocr import OcrVerificationResponse, ProfileCheckContext
from app.services.ocr_service import analyze_document

router = APIRouter(prefix="/ml", tags=["ocr"])

MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB


@router.post("/ocr/verify", response_model=OcrVerificationResponse)
async def verify_document(
    file: UploadFile = File(...),
    document_type: str = Form("other"),
    profile_context: Optional[str] = Form(None),
) -> OcrVerificationResponse:
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 10 MB limit.")

    parsed_profile = ProfileCheckContext()
    if profile_context:
        try:
            parsed_profile = ProfileCheckContext.model_validate(json.loads(profile_context))
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid profile_context JSON: {exc}")

    return analyze_document(
        file_bytes=content,
        filename=file.filename or "document",
        content_type=file.content_type or "application/octet-stream",
        document_type=document_type,
        profile=parsed_profile,
    )
