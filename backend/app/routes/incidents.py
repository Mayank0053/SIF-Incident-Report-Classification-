"""Incident History & Human Review Routes."""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.db_models import IncidentRecord
from app.schemas.api_schemas import ReviewStatusUpdate

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


@router.get("")
def list_incidents(
    search: Optional[str] = Query(None),
    classification: Optional[int] = Query(None, ge=0, le=1),
    priority: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(IncidentRecord)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                IncidentRecord.incident_code.ilike(pattern),
                IncidentRecord.narrative.ilike(pattern),
                IncidentRecord.precursor_category.ilike(pattern),
            )
        )
    if classification is not None:
        query = query.filter(IncidentRecord.classification == classification)
    if priority:
        query = query.filter(IncidentRecord.review_priority == priority)
    if date_from:
        query = query.filter(IncidentRecord.created_at >= date_from)
    if date_to:
        query = query.filter(IncidentRecord.created_at <= f"{date_to}T23:59:59")

    total = query.count()
    items = (
        query.order_by(desc(IncidentRecord.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": r.id,
                "incident_code": r.incident_code,
                "narrative": r.narrative,
                "classification": r.classification,
                "classification_label": r.classification_label,
                "confidence_score": r.confidence_score,
                "threshold_used": r.threshold_used,
                "review_priority": r.review_priority,
                "precursor_category": r.precursor_category,
                "model_key": r.model_key,
                "model_version": r.model_version,
                "human_review_status": r.human_review_status,
                "is_synthetic_demo": r.is_synthetic_demo,
                "source": r.source,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in items
        ],
    }


@router.get("/{incident_id}")
def get_incident_detail(incident_id: int, db: Session = Depends(get_db)):
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident record not found.")
    return {
        "id": record.id,
        "incident_code": record.incident_code,
        "narrative": record.narrative,
        "classification": record.classification,
        "classification_label": record.classification_label,
        "confidence_score": record.confidence_score,
        "threshold_used": record.threshold_used,
        "review_priority": record.review_priority,
        "precursor_category": record.precursor_category,
        "model_key": record.model_key,
        "model_version": record.model_version,
        "contributing_phrases": record.contributing_phrases,
        "negative_phrases": record.negative_phrases,
        "explanation_summary": record.explanation_summary,
        "recommended_action": record.recommended_action,
        "human_review_status": record.human_review_status,
        "is_synthetic_demo": record.is_synthetic_demo,
        "source": record.source,
        "created_at": record.created_at.isoformat() if record.created_at else None,
    }


@router.patch("/{incident_id}/review")
def update_human_review_status(
    incident_id: int,
    payload: ReviewStatusUpdate,
    db: Session = Depends(get_db),
):
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident record not found.")
    record.human_review_status = payload.human_review_status
    db.commit()
    db.refresh(record)
    return {"id": record.id, "human_review_status": record.human_review_status}


@router.delete("/{incident_id}")
def delete_incident(incident_id: int, db: Session = Depends(get_db)):
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident record not found.")
    db.delete(record)
    db.commit()
    return {"deleted": True, "id": incident_id}

