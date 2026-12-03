"""Single and Batch Incident Prediction Routes."""
import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.ml.model_manager import model_manager
from app.models.db_models import IncidentRecord
from app.schemas.api_schemas import BatchPredictItem, BatchPredictResponse, PredictRequest, PredictResponse
from app.utils.text_preprocessing import clean_narrative, sanitize_input_text

router = APIRouter(prefix="/api", tags=["Prediction"])


@router.post("/predict", response_model=PredictResponse)
def predict_single_incident(
    payload: PredictRequest,
    db: Session = Depends(get_db),
):
    """Analyze a single incident narrative using the selected supervised ML model."""
    try:
        result = model_manager.predict(
            narrative=payload.narrative,
            model_key=payload.model_key,
            threshold=payload.threshold,
            use_shap=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    incident_code = payload.incident_code or f"INC-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.now(timezone.utc)
    record_id = None

    if payload.save_to_db:
        db_record = IncidentRecord(
            incident_code=incident_code,
            narrative=result["sanitized_narrative"],
            clean_narrative=result["clean_narrative"],
            classification=result["classification"],
            classification_label=result["classification_label"],
            confidence_score=result["confidence_score"],
            threshold_used=result["threshold_used"],
            review_priority=result["review_priority"],
            precursor_category=result["precursor_category"],
            model_key=result["model_key"],
            model_version=result["model_version"],
            contributing_phrases=result["contributing_phrases"],
            negative_phrases=result["negative_phrases"],
            explanation_summary=result["explanation_summary"],
            recommended_action=result["recommended_action"],
            human_review_status="Pending Safety Review" if result["classification"] == 1 else "Routine Logged",
            is_synthetic_demo=payload.is_synthetic_demo,
            source="demo" if payload.is_synthetic_demo else "single",
            created_at=now,
        )
        db.add(db_record)
        db.commit()
        db.refresh(db_record)
        record_id = db_record.id
        now = db_record.created_at

    return PredictResponse(
        id=record_id,
        incident_code=incident_code,
        narrative=result["sanitized_narrative"],
        classification=result["classification"],
        classification_label=result["classification_label"],
        confidence_score=result["confidence_score"],
        threshold_used=result["threshold_used"],
        review_priority=result["review_priority"],
        precursor_category=result["precursor_category"],
        model_key=result["model_key"],
        model_name=result["model_name"],
        model_version=result["model_version"],
        contributing_phrases=result["contributing_phrases"],
        negative_phrases=result["negative_phrases"],
        explanation_summary=result["explanation_summary"],
        recommended_action=result["recommended_action"],
        human_review_disclaimer=result["human_review_disclaimer"],
        is_synthetic_demo=payload.is_synthetic_demo,
        created_at=now,
    )


@router.post("/predict/batch", response_model=BatchPredictResponse)
async def predict_batch_csv(
    file: UploadFile = File(...),
    narrative_column: str = Form("narrative"),
    id_column: Optional[str] = Form(None),
    model_key: Optional[str] = Form(None),
    threshold: Optional[float] = Form(None),
    save_to_db: bool = Form(True),
    db: Session = Depends(get_db),
):
    """Process a CSV file of incident narratives on the backend with validation & deduplication."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are supported.")

    raw_bytes = await file.read()
    max_bytes = settings.MAX_CSV_SIZE_MB * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise HTTPException(status_code=413, detail=f"CSV exceeds maximum allowed size of {settings.MAX_CSV_SIZE_MB} MB.")

    try:
        decoded = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = raw_bytes.decode("latin-1")

    reader = csv.DictReader(io.StringIO(decoded))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV file is empty or missing headers.")

    clean_fieldnames = [f.strip().lstrip("\ufeff") for f in reader.fieldnames]
    reader.fieldnames = clean_fieldnames

    # Case-insensitive fallback if user typed slightly different casing
    target_narr_col = narrative_column.strip()
    if target_narr_col not in clean_fieldnames:
        lower_map = {f.lower(): f for f in clean_fieldnames}
        if target_narr_col.lower() in lower_map:
            target_narr_col = lower_map[target_narr_col.lower()]
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Column '{narrative_column}' not found in CSV. Available columns: {clean_fieldnames}",
            )

    target_id_col = id_column.strip() if id_column else None
    if target_id_col and target_id_col not in clean_fieldnames:
        lower_map = {f.lower(): f for f in clean_fieldnames}
        target_id_col = lower_map.get(target_id_col.lower())

    rows = list(reader)
    if len(rows) > settings.MAX_BATCH_ROWS:
        raise HTTPException(
            status_code=400,
            detail=f"CSV contains {len(rows)} rows; maximum batch size is {settings.MAX_BATCH_ROWS}.",
        )

    chosen_key = model_key or model_manager.active_model_key
    chosen_threshold = (
        float(threshold)
        if threshold is not None
        else (
            model_manager.active_threshold
            if chosen_key == model_manager.active_model_key
            else model_manager.get_recommended_threshold(chosen_key)
        )
    )

    seen_clean_texts = set()
    seen_codes = set()
    results = []
    successful = 0
    failed = 0
    duplicates = 0

    for idx, row in enumerate(rows, start=1):
        raw_text = row.get(target_narr_col, "") or ""
        inc_code = (
            sanitize_input_text(row.get(target_id_col, ""))[:64]
            if target_id_col and row.get(target_id_col)
            else f"BATCH-{uuid.uuid4().hex[:8].upper()}"
        )
        if inc_code in seen_codes:
            inc_code = f"{inc_code[:56]}-{idx}"
        seen_codes.add(inc_code)

        cleaned = clean_narrative(raw_text)
        if len(cleaned) < 15:
            failed += 1
            results.append(BatchPredictItem(
                row_index=idx,
                incident_code=inc_code,
                status="failed",
                error="Narrative missing or too short (< 15 chars after cleaning).",
            ))
            continue

        if cleaned in seen_clean_texts:
            duplicates += 1
            results.append(BatchPredictItem(
                row_index=idx,
                incident_code=inc_code,
                status="duplicate_skipped",
                error="Duplicate narrative within uploaded CSV.",
            ))
            continue
        seen_clean_texts.add(cleaned)

        try:
            pred = model_manager.predict(
                narrative=raw_text,
                model_key=chosen_key,
                threshold=chosen_threshold,
                use_shap=False,  # Fast exact/importance explanations for batch throughput
            )
            if save_to_db:
                existing = db.query(IncidentRecord).filter(IncidentRecord.incident_code == inc_code).first()
                review_status = "Pending Safety Review" if pred["classification"] == 1 else "Routine Logged"
                if existing:
                    existing.narrative = pred["sanitized_narrative"]
                    existing.clean_narrative = pred["clean_narrative"]
                    existing.classification = pred["classification"]
                    existing.classification_label = pred["classification_label"]
                    existing.confidence_score = pred["confidence_score"]
                    existing.threshold_used = pred["threshold_used"]
                    existing.review_priority = pred["review_priority"]
                    existing.precursor_category = pred["precursor_category"]
                    existing.model_key = pred["model_key"]
                    existing.model_version = pred["model_version"]
                    existing.contributing_phrases = pred["contributing_phrases"]
                    existing.negative_phrases = pred["negative_phrases"]
                    existing.explanation_summary = pred["explanation_summary"]
                    existing.recommended_action = pred["recommended_action"]
                    existing.human_review_status = review_status
                    existing.source = "batch"
                    existing.created_at = datetime.now(timezone.utc)
                else:
                    db.add(IncidentRecord(
                        incident_code=inc_code,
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
                        human_review_status=review_status,
                        is_synthetic_demo=False,
                        source="batch",
                    ))
            successful += 1
            results.append(BatchPredictItem(
                row_index=idx,
                incident_code=inc_code,
                status="success",
                classification=pred["classification"],
                classification_label=pred["classification_label"],
                confidence_score=pred["confidence_score"],
                review_priority=pred["review_priority"],
                precursor_category=pred["precursor_category"],
            ))
        except Exception as exc:
            failed += 1
            results.append(BatchPredictItem(
                row_index=idx,
                incident_code=inc_code,
                status="failed",
                error=str(exc),
            ))

    if save_to_db and successful > 0:
        db.commit()

    return BatchPredictResponse(
        total_rows=len(rows),
        successful=successful,
        failed=failed,
        duplicates_detected=duplicates,
        model_key=chosen_key,
        threshold_used=chosen_threshold,
        results=results,
    )

