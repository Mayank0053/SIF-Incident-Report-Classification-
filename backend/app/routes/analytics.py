"""Dashboard Summary, Trends, Categories, Reports Export & Demo Examples Routes."""
from collections import defaultdict
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.model_manager import model_manager
from app.models.db_models import IncidentRecord
from app.services.demo_examples import SYNTHETIC_DEMO_EXAMPLES
from app.services.report_export import generate_csv_export, generate_pdf_report

router = APIRouter(prefix="/api", tags=["Analytics & Reports"])


@router.get("/dashboard/summary")
def get_dashboard_summary(db: Session = Depends(get_db)):
    total = db.query(func.count(IncidentRecord.id)).scalar() or 0
    sif_count = db.query(func.count(IncidentRecord.id)).filter(IncidentRecord.classification == 1).scalar() or 0
    manual_review_count = (
        db.query(func.count(IncidentRecord.id))
        .filter(IncidentRecord.human_review_status == "Pending Safety Review")
        .scalar()
        or 0
    )
    high_priority_count = (
        db.query(func.count(IncidentRecord.id))
        .filter(IncidentRecord.review_priority == "High")
        .scalar()
        or 0
    )

    # Risk level distribution
    priority_rows = (
        db.query(IncidentRecord.review_priority, func.count(IncidentRecord.id))
        .group_by(IncidentRecord.review_priority)
        .all()
    )
    risk_distribution = [{"level": lvl, "count": cnt} for lvl, cnt in priority_rows]

    # Recent & high priority records
    recent_records = (
        db.query(IncidentRecord)
        .order_by(desc(IncidentRecord.created_at))
        .limit(8)
        .all()
    )
    high_priority_records = (
        db.query(IncidentRecord)
        .filter(IncidentRecord.review_priority == "High")
        .order_by(desc(IncidentRecord.created_at))
        .limit(5)
        .all()
    )

    active_perf = next(
        (m for m in model_manager.evaluation_report.get("leaderboard", []) if m["key"] == model_manager.active_model_key),
        {},
    )

    def serialize_item(r: IncidentRecord):
        return {
            "id": r.id,
            "incident_code": r.incident_code,
            "narrative": r.narrative,
            "classification": r.classification,
            "classification_label": r.classification_label,
            "confidence_score": r.confidence_score,
            "review_priority": r.review_priority,
            "precursor_category": r.precursor_category,
            "human_review_status": r.human_review_status,
            "is_synthetic_demo": r.is_synthetic_demo,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }

    return {
        "kpis": {
            "total_analyzed": total,
            "sif_precursors": sif_count,
            "non_sif_incidents": total - sif_count,
            "manual_review_required": manual_review_count,
            "high_priority_count": high_priority_count,
            "current_model_recall": active_perf.get("recall"),
            "current_model_precision": active_perf.get("precision"),
            "current_model_f1": active_perf.get("f1_score"),
            "prediction_available": model_manager.is_loaded,
        },
        "active_model": {
            "key": model_manager.active_model_key,
            "name": model_manager.get_model_info(model_manager.active_model_key)["name"],
            "threshold": model_manager.active_threshold,
            "status": "Online" if model_manager.is_loaded else "Unavailable",
        },
        "classification_distribution": [
            {"name": "Potential SIF Precursor", "value": sif_count},
            {"name": "No Identified SIF Precursor", "value": total - sif_count},
        ],
        "risk_distribution": risk_distribution,
        "recent_assessments": [serialize_item(r) for r in recent_records],
        "high_priority_reports": [serialize_item(r) for r in high_priority_records],
    }


@router.get("/analytics/trends")
def get_analytics_trends(db: Session = Depends(get_db)):
    records = db.query(IncidentRecord).order_by(IncidentRecord.created_at).all()
    monthly = defaultdict(lambda: {"total": 0, "sif_precursors": 0, "non_sif": 0})
    for r in records:
        month_key = r.created_at.strftime("%Y-%m") if r.created_at else "Unknown"
        monthly[month_key]["total"] += 1
        if r.classification == 1:
            monthly[month_key]["sif_precursors"] += 1
        else:
            monthly[month_key]["non_sif"] += 1

    trend_list = [
        {"period": k, **v}
        for k, v in sorted(monthly.items())
    ]
    return {"trends": trend_list}


@router.get("/analytics/categories")
def get_analytics_categories(db: Session = Depends(get_db)):
    rows = (
        db.query(IncidentRecord.precursor_category, func.count(IncidentRecord.id))
        .group_by(IncidentRecord.precursor_category)
        .all()
    )
    categories = sorted(
        [{"category": cat, "count": cnt} for cat, cnt in rows],
        key=lambda x: x["count"],
        reverse=True,
    )
    return {"categories": categories}


@router.get("/reports/export")
def export_reports(
    format: str = Query("csv", pattern="^(csv|pdf)$"),
    db: Session = Depends(get_db),
):
    records = db.query(IncidentRecord).order_by(desc(IncidentRecord.created_at)).all()
    if format == "csv":
        csv_data = generate_csv_export(records)
        return Response(
            content=csv_data,
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=sif_incident_report.csv"},
        )
    else:
        active_name = model_manager.get_model_info(model_manager.active_model_key)["name"]
        pdf_bytes = generate_pdf_report(records, active_name, model_manager.evaluation_report)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=sif_safety_intelligence_report.pdf"},
        )


@router.get("/demo/examples")
def get_demo_examples():
    """Return the 10 synthetic demonstration examples and evaluate them live through the active model."""
    evaluated = []
    agreements = 0
    for ex in SYNTHETIC_DEMO_EXAMPLES:
        pred = model_manager.predict(
            narrative=ex["narrative"],
            model_key=model_manager.active_model_key,
            threshold=model_manager.active_threshold,
            use_shap=True,
        )
        matches = pred["classification"] == ex["expected_classification"]
        if matches:
            agreements += 1
        evaluated.append({
            "incident_code": ex["incident_code"],
            "is_synthetic_demo": True,
            "narrative": ex["narrative"],
            "expected_classification": ex["expected_classification"],
            "expected_label": ex["expected_label"],
            "expected_category": ex["expected_category"],
            "actual_classification": pred["classification"],
            "actual_label": pred["classification_label"],
            "confidence_score": pred["confidence_score"],
            "threshold_used": pred["threshold_used"],
            "review_priority": pred["review_priority"],
            "predicted_category": pred["precursor_category"],
            "explanation_summary": pred["explanation_summary"],
            "contributing_phrases": pred["contributing_phrases"],
            "matches_expected": matches,
            "model_key": pred["model_key"],
            "model_version": pred["model_version"],
        })

    return {
        "note": "All 10 examples are SYNTHETIC demonstration records evaluated live by the active trained ML model.",
        "total": len(evaluated),
        "agreements": agreements,
        "disagreements": len(evaluated) - agreements,
        "examples": evaluated,
    }


@router.post("/demo/seed")
def seed_demo_examples_to_db(db: Session = Depends(get_db)):
    """Run all 10 synthetic demo examples through the backend and persist any not yet in DB."""
    inserted = 0
    for ex in SYNTHETIC_DEMO_EXAMPLES:
        exists = db.query(IncidentRecord).filter(IncidentRecord.incident_code == ex["incident_code"]).first()
        if exists:
            continue
        pred = model_manager.predict(
            narrative=ex["narrative"],
            model_key=model_manager.active_model_key,
            threshold=model_manager.active_threshold,
            use_shap=True,
        )
        db.add(IncidentRecord(
            incident_code=ex["incident_code"],
            narrative=pred["sanitized_narrative"],
            clean_narrative=pred["clean_narrative"],
            classification=pred["classification"],
            classification_label=pred["classification_label"],
            confidence_score=pred["confidence_score"],
            threshold_used=pred["threshold_used"],
            review_priority=pred["review_priority"],
            precursor_category=pred["precursor_category"],
            model_key=pred["model_key"],
            model_version=pred["model_version"],
            contributing_phrases=pred["contributing_phrases"],
            negative_phrases=pred["negative_phrases"],
            explanation_summary=pred["explanation_summary"],
            recommended_action=pred["recommended_action"],
            human_review_status="Pending Safety Review" if pred["classification"] == 1 else "Routine Logged",
            is_synthetic_demo=True,
            source="demo",
        ))
        inserted += 1
    db.commit()
    return {"seeded": inserted}

