from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


class StudentProfileInput(BaseModel):
    full_name: Optional[str] = None
    state: Optional[str] = None
    degree: Optional[str] = None
    department: Optional[str] = None
    current_year: Optional[int] = None
    cgpa: Optional[float] = None
    percentage: Optional[float] = None
    annual_family_income: Optional[float] = None
    financial_category: Optional[str] = None
    sports_achievements: Optional[str] = None
    extracurricular_activities: Optional[str] = None
    awards: Optional[str] = None
    certifications: Optional[str] = None
    special_achievements: Optional[str] = None


class ScholarshipInput(BaseModel):
    id: str
    name: str
    provider: str
    description: str = ""
    category: str
    award_amount: float = 0
    min_cgpa: Optional[float] = None
    min_percentage: Optional[float] = None
    max_family_income: Optional[float] = None
    eligible_courses: list[str] = Field(default_factory=list)
    eligible_states: list[str] = Field(default_factory=list)
    eligible_academic_years: list[int] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=list)
    eligibility_criteria: dict = Field(default_factory=dict)
    deadline: str


class RecommendationRequest(BaseModel):
    student: StudentProfileInput
    scholarships: list[ScholarshipInput]
    eligibility_statuses: dict[str, Literal["eligible", "not_eligible", "incomplete"]] = Field(
        default_factory=dict
    )
    missing_requirements: dict[str, list[str]] = Field(default_factory=dict)


class RecommendationItem(BaseModel):
    scholarship_id: str
    scholarship_name: str
    match_score: float
    eligibility_status: str
    reasons: list[str]
    missing_requirements: list[str]
    deadline: str
    score_breakdown: dict[str, float]


class RecommendationResponse(BaseModel):
    algorithm: str
    model_note: str
    recommendations: list[RecommendationItem]
