"""SQLAlchemy ORM models for persistent incident assessments and active model configuration."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, Integer, JSON, String, Text

from app.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class IncidentRecord(Base):
    __tablename__ = "incident_records"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    incident_code = Column(String(64), unique=True, index=True, nullable=False)
    narrative = Column(Text, nullable=False)
    clean_narrative = Column(Text, nullable=False)

    classification = Column(Integer, nullable=False, index=True)  # 0 or 1
    classification_label = Column(String(100), nullable=False)
    confidence_score = Column(Float, nullable=False)
    threshold_used = Column(Float, nullable=False)
    review_priority = Column(String(32), nullable=False, index=True)  # High, Medium, Low
    precursor_category = Column(String(100), nullable=False, index=True)

    model_key = Column(String(64), nullable=False)
    model_version = Column(String(32), nullable=False)

    contributing_phrases = Column(JSON, nullable=False, default=list)
    negative_phrases = Column(JSON, nullable=False, default=list)
    explanation_summary = Column(Text, nullable=False)
    recommended_action = Column(String(255), nullable=False)

    human_review_status = Column(String(64), nullable=False, default="Pending Safety Review")
    is_synthetic_demo = Column(Boolean, nullable=False, default=False)
    source = Column(String(32), nullable=False, default="single")  # single | batch | demo
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)


class ActiveModelConfig(Base):
    __tablename__ = "active_model_config"

    id = Column(Integer, primary_key=True, index=True)
    active_model_key = Column(String(64), nullable=False)
    active_threshold = Column(Float, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

