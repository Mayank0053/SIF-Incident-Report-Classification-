"""Automated test suite for preprocessing, ML artifacts, database, and FastAPI endpoints."""
import io
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.ml.model_manager import model_manager
from app.utils.text_preprocessing import clean_narrative, sanitize_input_text


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_text_preprocessing_preserves_safety_terms():
    raw = "<script>alert(1)</script> Worker fell 12 ft without LOTO on 480v panel."
    sanitized = sanitize_input_text(raw)
    assert "<script>" not in sanitized
    cleaned = clean_narrative(raw)
    assert "12 feet" in cleaned
    assert "480 volts" in cleaned
    assert "loto" in cleaned


def test_artifacts_loaded(client):
    assert model_manager.is_loaded
    assert "logistic_regression" in model_manager.pipelines
    assert "xgboost" in model_manager.pipelines
    assert model_manager.category_pipeline is not None


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert data["models_loaded"] >= 5


def test_single_prediction_and_db_persistence(client):
    payload = {
        "narrative": (
            "An employee was performing maintenance on an elevated conveyor system when the "
            "equipment unexpectedly started moving near an unprotected edge."
        ),
        "save_to_db": True,
    }
    res = client.post("/api/predict", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["id"] is not None
    assert data["classification"] in (0, 1)
    assert 0.0 <= data["confidence_score"] <= 1.0
    assert len(data["contributing_phrases"]) > 0
    assert "human safety-team review" in data["human_review_disclaimer"].lower()

    # Verify persisted in history
    hist = client.get(f"/api/incidents/{data['id']}")
    assert hist.status_code == 200
    assert hist.json()["incident_code"] == data["incident_code"]

    # Clean up test record
    del_res = client.delete(f"/api/incidents/{data['id']}")
    assert del_res.status_code == 200


def test_batch_csv_prediction(client):
    csv_content = (
        "id,narrative\n"
        "TST-1,Worker fell 15 feet from unguarded scaffolding onto concrete slab.\n"
        "TST-2,Office worker tripped on carpet mat and twisted ankle on level floor.\n"
        "TST-3,Worker fell 15 feet from unguarded scaffolding onto concrete slab.\n"
        "TST-4,short\n"
    )
    files = {"file": ("test_batch.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}
    data = {"narrative_column": "narrative", "id_column": "id", "save_to_db": "false"}
    res = client.post("/api/predict/batch", files=files, data=data)
    assert res.status_code == 200
    body = res.json()
    assert body["total_rows"] == 4
    assert body["successful"] == 2
    assert body["duplicates_detected"] == 1
    assert body["failed"] == 1


def test_batch_csv_reupload_idempotent_db(client):
    csv_content = (
        "incident_id,narrative\n"
        "REUP-1,Worker fell 15 feet from unguarded scaffolding onto concrete slab.\n"
        "REUP-2,Office worker tripped on carpet mat and twisted ankle on level floor.\n"
    )
    for _ in range(2):
        files = {"file": ("reup.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}
        data = {"narrative_column": "narrative", "id_column": "incident_id", "save_to_db": "true"}
        res = client.post("/api/predict/batch", files=files, data=data)
        assert res.status_code == 200
        assert res.json()["successful"] == 2

    # Cleanup
    hist = client.get("/api/incidents?search=REUP-").json()
    for item in hist["items"]:
        client.delete(f"/api/incidents/{item['id']}")


def test_models_and_performance_endpoints(client):
    res = client.get("/api/models/performance")
    assert res.status_code == 200
    perf = res.json()
    assert len(perf["leaderboard"]) == 5
    for m in perf["leaderboard"]:
        assert 0.0 < m["recall"] <= 1.0
        assert 0.0 < m["pr_auc"] <= 1.0


def test_ten_synthetic_demo_examples_live(client):
    res = client.get("/api/demo/examples")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 10
    assert body["agreements"] >= 7  # Genuine live model evaluation
    for ex in body["examples"]:
        assert ex["is_synthetic_demo"] is True
        assert ex["actual_classification"] in (0, 1)


def test_reports_export_csv_and_pdf(client):
    csv_res = client.get("/api/reports/export?format=csv")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]

    pdf_res = client.get("/api/reports/export?format=pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:4] == b"%PDF"
