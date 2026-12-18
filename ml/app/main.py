from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes import health, ocr, recommendations

app = FastAPI(
    title="ScholarAI ML & OCR Service",
    version="1.0.0",
    description="Explainable scholarship recommendation and OCR document analysis decision-support service.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(recommendations.router)
app.include_router(ocr.router)
