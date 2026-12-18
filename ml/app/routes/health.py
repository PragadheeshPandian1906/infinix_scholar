from fastapi import APIRouter
from app.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check():
    settings = get_settings()
    return {
        "status": "ok",
        "service": "scholarai-ml",
        "tesseract_configured": bool(settings.tesseract_cmd),
    }
