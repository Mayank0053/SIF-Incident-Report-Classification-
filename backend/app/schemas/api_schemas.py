"""Pydantic v2 request and response schemas for the FastAPI REST API."""
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ContributingPhrase(BaseModel):
    term: str
    weight: float
    direction: str  # "positive" (increases SIF risk) or "negative" (decreases SIF risk)


class PredictRequest(BaseModel):
    narrative: str = Field(..., min_length=15, max_length=10000, description="Workplace incident narrative text")
    model_key: Optional[str] = Field(None, description="Optional model key override; defaults to active model")
    threshold: Optional[float] = Field(None, ge=0.05, le=0.95, description="Decision threshold override")
    save_to_db: bool = Field(True, description="Whether to persist this assessment in the database")
    is_synthetic_demo: bool = Field(False, description="Mark true for synthetic demonstration examples")
    incident_code: Optional[str] = Field(None, max_length=64, description="Optional external incident ID")


class PredictResponse(BaseModel):
    id: Optional[int] = None
    incident_code: str
    narrative: str
    classification: int
    classification_label: str
    confidence_score: float
    threshold_used: float
    review_priority: str
    precursor_category: str
    model_key: str
    model_name: str
    model_version: str
    contributing_phrases: List[ContributingPhrase]
    negative_phrases: List[ContributingPhrase]
    explanation_summary: str
    recommended_action: str
    human_review_disclaimer: str
    is_synthetic_demo: bool
    created_at: datetime


class BatchPredictItem(BaseModel):
    row_index: int
    incident_code: str
    status: str  # "success" | "failed" | "duplicate_skipped"
    classification: Optional[int] = None
    classification_label: Optional[str] = None
    confidence_score: Optional[float] = None
    review_priority: Optional[str] = None
    precursor_category: Optional[str] = None
    error: Optional[str] = None


class BatchPredictResponse(BaseModel):
    total_rows: int
    successful: int
    failed: int
    duplicates_detected: int
    model_key: str
    threshold_used: float
    results: List[BatchPredictItem]


class ModelActivateRequest(BaseModel):
    model_key: str = Field(..., min_length=2, max_length=64)
    threshold: Optional[float] = Field(None, ge=0.05, le=0.95)


class ReviewStatusUpdate(BaseModel):
    human_review_status: str = Field(..., pattern="^(Pending Safety Review|Confirmed SIF Precursor|Confirmed Non-SIF|Escalated)$")


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: Dict[str, Any]

