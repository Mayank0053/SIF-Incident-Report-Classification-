"""
Model Evaluation & Leaderboard Generation on Held-Out Test Dataset.

Uses validation-tuned thresholds from threshold_tuning.json (never tunes on test.csv).
Computes full metrics: Accuracy, Precision, Recall, F1, ROC-AUC, PR-AUC,
Confusion Matrix, FPR, FNR, Training Time, Inference Time, and Precision-Recall Curves.
"""
import json
import sys
import time
from pathlib import Path
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
)

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
ARTIFACTS_DIR = BACKEND_DIR / "artifacts"


def evaluate_all_models() -> dict:
    test_df = pd.read_csv(PROCESSED_DIR / "test.csv")
    X_test = test_df["clean_text"].fillna("").astype(str).tolist()
    y_test = test_df["sif_label"].astype(int).values

    with open(ARTIFACTS_DIR / "training_summary.json", "r", encoding="utf-8") as f:
        training_summary = json.load(f)

    with open(ARTIFACTS_DIR / "threshold_tuning.json", "r", encoding="utf-8") as f:
        threshold_tuning = json.load(f)

    leaderboard = []

    for model_key, info in training_summary["models"].items():
        model_path = BACKEND_DIR / info["artifact_path"]
        pipeline = joblib.load(model_path)
        opt_threshold = threshold_tuning[model_key]["recommended_threshold"]

        # Measure inference time on test set
        t0 = time.perf_counter()
        probs = pipeline.predict_proba(X_test)[:, 1]
        total_inf_sec = time.perf_counter() - t0
        inf_ms_per_sample = round((total_inf_sec / len(X_test)) * 1000, 4)

        preds = (probs >= opt_threshold).astype(int)
        tn, fp, fn, tp = confusion_matrix(y_test, preds).ravel()

        acc = float(accuracy_score(y_test, preds))
        prec = float(precision_score(y_test, preds, zero_division=0))
        rec = float(recall_score(y_test, preds, zero_division=0))
        f1 = float(f1_score(y_test, preds, zero_division=0))
        roc_auc = float(roc_auc_score(y_test, probs))
        pr_auc = float(average_precision_score(y_test, probs))
        fpr = float(fp / max(fp + tn, 1))
        fnr = float(fn / max(fn + tp, 1))

        # Downsample PR curve to ~25 points for clean frontend plotting
        pr_prec, pr_rec, _ = precision_recall_curve(y_test, probs)
        step = max(1, len(pr_prec) // 25)
        pr_curve = [
            {"recall": round(float(r), 4), "precision": round(float(p), 4)}
            for p, r in zip(pr_prec[::step], pr_rec[::step])
        ]

        entry = {
            "key": model_key,
            "name": info["name"],
            "version": info["version"],
            "status": "trained",
            "recommended_threshold": opt_threshold,
            "accuracy": round(acc, 4),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1_score": round(f1, 4),
            "roc_auc": round(roc_auc, 4),
            "pr_auc": round(pr_auc, 4),
            "fpr": round(fpr, 4),
            "fnr": round(fnr, 4),
            "confusion_matrix": {
                "tn": int(tn),
                "fp": int(fp),
                "fn": int(fn),
                "tp": int(tp),
            },
            "training_time_sec": info["training_time_sec"],
            "inference_time_ms_per_sample": inf_ms_per_sample,
            "validation_metrics": {
                "precision": threshold_tuning[model_key]["validation_precision"],
                "recall": threshold_tuning[model_key]["validation_recall"],
                "f1_score": threshold_tuning[model_key]["validation_f1"],
            },
            "threshold_sweep": threshold_tuning[model_key]["sweep"],
            "pr_curve": pr_curve,
        }
        leaderboard.append(entry)

    # Select recommended model strictly using validation metrics (prioritizing high recall + F1)
    best_val_key = max(
        threshold_tuning.keys(),
        key=lambda k: (
            threshold_tuning[k]["validation_recall"] >= 0.88,
            threshold_tuning[k]["validation_f1"],
            threshold_tuning[k]["validation_recall"],
        ),
    )

    for entry in leaderboard:
        entry["is_recommended"] = (entry["key"] == best_val_key)

    # Sort leaderboard by validation F1 descending
    leaderboard.sort(key=lambda x: x["validation_metrics"]["f1_score"], reverse=True)

    evaluation_report = {
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "test_samples": len(X_test),
        "recommended_model_key": best_val_key,
        "selection_criterion": "Validation-set F1 score subject to Recall >= 0.88 (high-recall safety priority)",
        "leaderboard": leaderboard,
        "optional_bert": training_summary.get("optional_bert"),
    }

    with open(ARTIFACTS_DIR / "model_evaluation.json", "w", encoding="utf-8") as f:
        json.dump(evaluation_report, f, indent=2)

    registry = {
        "active_model_key": best_val_key,
        "active_threshold": threshold_tuning[best_val_key]["recommended_threshold"],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    with open(ARTIFACTS_DIR / "model_registry.json", "w", encoding="utf-8") as f:
        json.dump(registry, f, indent=2)

    print("\n=== TEST SET EVALUATION LEADERBOARD ===")
    for m in leaderboard:
        star = " [RECOMMENDED]" if m["is_recommended"] else ""
        print(
            f"{m['name']:36s} | Th={m['recommended_threshold']:.2f} | "
            f"Rec={m['recall']:.4f} | Prec={m['precision']:.4f} | "
            f"F1={m['f1_score']:.4f} | ROC-AUC={m['roc_auc']:.4f} | PR-AUC={m['pr_auc']:.4f}{star}"
        )

    return evaluation_report


if __name__ == "__main__":
    evaluate_all_models()

