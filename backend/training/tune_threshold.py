"""
Validation-Set Threshold Optimization for High-Recall SIF Precursor Detection.

IMPORTANT: Uses ONLY the validation dataset (val.csv) to select operating thresholds.
Never uses the test dataset for threshold tuning or model selection.
"""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import f1_score, precision_score, recall_score

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
ARTIFACTS_DIR = BACKEND_DIR / "artifacts"
MODELS_DIR = ARTIFACTS_DIR / "models"


def tune_thresholds(target_min_recall: float = 0.88) -> dict:
    """
    Sweep thresholds [0.20, 0.80] on the validation set for each trained model.
    Selects the threshold that achieves >= target_min_recall while maximizing F1,
    or the highest F1 if target_min_recall is not met.
    """
    val_df = pd.read_csv(PROCESSED_DIR / "val.csv")
    X_val = val_df["clean_text"].fillna("").astype(str).tolist()
    y_val = val_df["sif_label"].astype(int).values

    with open(ARTIFACTS_DIR / "training_summary.json", "r", encoding="utf-8") as f:
        training_summary = json.load(f)

    thresholds = [round(t, 2) for t in np.arange(0.20, 0.81, 0.05)]
    results = {}

    for model_key, info in training_summary["models"].items():
        model_path = BACKEND_DIR / info["artifact_path"]
        pipeline = joblib.load(model_path)
        probs = pipeline.predict_proba(X_val)[:, 1]

        sweep = []
        for th in thresholds:
            preds = (probs >= th).astype(int)
            rec = float(recall_score(y_val, preds, zero_division=0))
            prec = float(precision_score(y_val, preds, zero_division=0))
            f1 = float(f1_score(y_val, preds, zero_division=0))
            sweep.append({
                "threshold": th,
                "precision": round(prec, 4),
                "recall": round(rec, 4),
                "f1_score": round(f1, 4),
            })

        # Filter candidates meeting minimum recall target, then pick highest F1
        candidates = [s for s in sweep if s["recall"] >= target_min_recall]
        if candidates:
            best = max(candidates, key=lambda s: (s["f1_score"], s["recall"]))
        else:
            best = max(sweep, key=lambda s: (s["recall"], s["f1_score"]))

        results[model_key] = {
            "recommended_threshold": best["threshold"],
            "validation_precision": best["precision"],
            "validation_recall": best["recall"],
            "validation_f1": best["f1_score"],
            "sweep": sweep,
        }
        print(
            f"[{model_key}] Validation optimal threshold={best['threshold']:.2f} "
            f"(Recall={best['recall']:.4f}, Precision={best['precision']:.4f}, F1={best['f1_score']:.4f})"
        )

    with open(ARTIFACTS_DIR / "threshold_tuning.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)

    return results


if __name__ == "__main__":
    tune_thresholds()

