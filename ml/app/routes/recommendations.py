from fastapi import APIRouter
from app.schemas.recommendation import RecommendationRequest, RecommendationResponse
from app.services.recommender import rank_scholarships

router = APIRouter(prefix="/ml", tags=["recommendations"])


@router.post("/recommendations", response_model=RecommendationResponse)
def generate_recommendations(payload: RecommendationRequest) -> RecommendationResponse:
    return rank_scholarships(payload)
