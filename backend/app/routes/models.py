"""Model Registry, Performance Evaluation, Activation & Dataset Status Routes."""
import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.ml.model_manager import model_manager
from app.models.db_models import ActiveModelConfig
from app.schemas.api_schemas import ModelActivateRequest

router = APIRouter(prefix="/api", tags=["Models & Datasets"])


@router.get("/models")
def list_models():
    leaderboard = model_manager.evaluation_report.get("leaderboard", [])
    return {
        "active_model_key": model_manager.active_model_key,
        "active_threshold": model_manager.active_threshold,
        "models": [
            {
                "key": m["key"],
                "name": m["name"],
                "version": m.get("version", "1.0.0"),
                "status": m.get("status", "trained"),
                "recommended_threshold": m["recommended_threshold"],
                "is_recommended": m.get("is_recommended", False),
                "is_active": m["key"] == model_manager.active_model_key,
                "recall": m["recall"],
                "precision": m["precision"],
                "f1_score": m["f1_score"],
            }
            for m in leaderboard
        ],
        "optional_bert": model_manager.evaluation_report.get("optional_bert"),
    }


@router.get("/models/performance")
def get_models_performance():
    if not model_manager.evaluation_report:
        raise HTTPException(status_code=404, detail="Model evaluation metrics not found. Run evaluation script.")
    return {
        **model_manager.evaluation_report,
        "active_model_key": model_manager.active_model_key,
        "active_threshold": model_manager.active_threshold,
        "training_summary": model_manager.training_summary,
    }


@router.get("/models/active")
def get_active_model():
    info = model_manager.get_model_info(model_manager.active_model_key)
    perf = next(
        (m for m in model_manager.evaluation_report.get("leaderboard", []) if m["key"] == model_manager.active_model_key),
        {},
    )
    return {
        "active_model_key": model_manager.active_model_key,
        "active_model_name": info["name"],
        "version": info["version"],
        "active_threshold": model_manager.active_threshold,
        "recall": perf.get("recall"),
        "precision": perf.get("precision"),
        "f1_score": perf.get("f1_score"),
        "roc_auc": perf.get("roc_auc"),
        "pr_auc": perf.get("pr_auc"),
        "is_loaded": model_manager.is_loaded,
    }


@router.post("/models/activate")
def activate_model(payload: ModelActivateRequest, db: Session = Depends(get_db)):
    if payload.model_key not in model_manager.pipelines:
        raise HTTPException(status_code=404, detail=f"Model '{payload.model_key}' is not trained or available.")

    new_threshold = (
        float(payload.threshold)
        if payload.threshold is not None
        else model_manager.get_recommended_threshold(payload.model_key)
    )

    model_manager.active_model_key = payload.model_key
    model_manager.active_threshold = new_threshold

    # Persist to DB
    cfg = db.query(ActiveModelConfig).first()
    if cfg:
        cfg.active_model_key = payload.model_key
        cfg.active_threshold = new_threshold
    else:
        cfg = ActiveModelConfig(active_model_key=payload.model_key, active_threshold=new_threshold)
        db.add(cfg)
    db.commit()

    # Also update model_registry.json for restart persistence
    reg_path = settings.ARTIFACTS_DIR / "model_registry.json"
    reg_path.write_text(
        json.dumps(
            {
                "active_model_key": payload.model_key,
                "active_threshold": new_threshold,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    return {
        "status": "activated",
        "active_model_key": model_manager.active_model_key,
        "active_threshold": model_manager.active_threshold,
    }


@router.get("/datasets/status")
def get_dataset_status():
    if not model_manager.dataset_metadata:
        raise HTTPException(status_code=404, detail="Dataset metadata not found.")
    return model_manager.dataset_metadata

