"""
Supervised ML Model Training Pipeline for SIF Incident-Report Classification.

Trains 5 supervised binary classification models (NO unsupervised learning):
  1. TF-IDF + Logistic Regression (Baseline, class-weighted)
  2. TF-IDF + Linear SVM (Calibrated probability estimation, class-weighted)
  3. TF-IDF + Multinomial Naive Bayes
  4. TF-IDF + Random Forest (class-weighted, feature importances)
  5. TF-IDF + XGBoost (scale_pos_weight for class imbalance)
Plus:
  - Secondary supervised precursor category classifier (TF-IDF + Logistic Regression)
    trained on labelled Class 1 (SIF Precursor) records.
  - Optional Model 6 (Fine-tuned BERT) check: only runs if transformers + torch + GPU/flag enabled.
"""
import json
import time
import sys
from pathlib import Path
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC
from xgboost import XGBClassifier

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
ARTIFACTS_DIR = BACKEND_DIR / "artifacts"
MODELS_DIR = ARTIFACTS_DIR / "models"


def build_tfidf(max_features: int = 25000) -> TfidfVectorizer:
    return TfidfVectorizer(
        ngram_range=(1, 2),
        max_features=max_features,
        min_df=3,
        max_df=0.95,
        sublinear_tf=True,
        strip_accents="unicode",
    )


def train_all_models(random_state: int = 42) -> dict:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    train_df = pd.read_csv(PROCESSED_DIR / "train.csv")

    X_train = train_df["clean_text"].fillna("").astype(str).tolist()
    y_train = train_df["sif_label"].astype(int).values

    pos_count = int((y_train == 1).sum())
    neg_count = int((y_train == 0).sum())
    scale_pos_weight = float(neg_count / max(pos_count, 1))

    model_specs = [
        (
            "logistic_regression",
            "TF-IDF + Logistic Regression",
            "1.0.0",
            Pipeline([
                ("tfidf", build_tfidf(25000)),
                ("clf", LogisticRegression(
                    class_weight="balanced",
                    C=1.5,
                    max_iter=1000,
                    solver="lbfgs",
                    random_state=random_state,
                )),
            ]),
        ),
        (
            "linear_svm",
            "TF-IDF + Linear SVM (Calibrated)",
            "1.0.0",
            Pipeline([
                ("tfidf", build_tfidf(25000)),
                ("clf", CalibratedClassifierCV(
                    estimator=LinearSVC(
                        class_weight="balanced",
                        C=1.0,
                        max_iter=3000,
                        random_state=random_state,
                    ),
                    cv=3,
                    method="sigmoid",
                )),
            ]),
        ),
        (
            "naive_bayes",
            "TF-IDF + Multinomial Naive Bayes",
            "1.0.0",
            Pipeline([
                ("tfidf", build_tfidf(25000)),
                ("clf", MultinomialNB(alpha=0.5)),
            ]),
        ),
        (
            "random_forest",
            "TF-IDF + Random Forest",
            "1.0.0",
            Pipeline([
                ("tfidf", build_tfidf(10000)),
                ("clf", RandomForestClassifier(
                    n_estimators=150,
                    max_depth=35,
                    min_samples_leaf=2,
                    class_weight="balanced",
                    n_jobs=-1,
                    random_state=random_state,
                )),
            ]),
        ),
        (
            "xgboost",
            "TF-IDF + XGBoost",
            "1.0.0",
            Pipeline([
                ("tfidf", build_tfidf(15000)),
                ("clf", XGBClassifier(
                    n_estimators=200,
                    max_depth=6,
                    learning_rate=0.12,
                    subsample=0.85,
                    colsample_bytree=0.85,
                    scale_pos_weight=scale_pos_weight,
                    eval_metric="logloss",
                    n_jobs=-1,
                    random_state=random_state,
                )),
            ]),
        ),
    ]

    training_summary = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "train_samples": len(X_train),
        "positive_samples": pos_count,
        "negative_samples": neg_count,
        "models": {},
    }

    for model_key, display_name, version, pipeline in model_specs:
        print(f"Training {display_name}...")
        t0 = time.perf_counter()
        pipeline.fit(X_train, y_train)
        elapsed = round(time.perf_counter() - t0, 3)

        model_path = MODELS_DIR / f"{model_key}.joblib"
        joblib.dump(pipeline, model_path)
        print(f"  -> Saved {model_path.name} in {elapsed}s")

        training_summary["models"][model_key] = {
            "key": model_key,
            "name": display_name,
            "version": version,
            "artifact_path": str(model_path.relative_to(BACKEND_DIR)),
            "training_time_sec": elapsed,
            "status": "trained",
        }

    # Train secondary supervised precursor category classifier on Class 1 samples
    cat_df = train_df[train_df["sif_label"] == 1].copy()
    print(f"Training Secondary Precursor Category Classifier on {len(cat_df)} SIF-precursor records...")
    t0 = time.perf_counter()
    cat_pipeline = Pipeline([
        ("tfidf", build_tfidf(20000)),
        ("clf", LogisticRegression(
            class_weight="balanced",
            C=2.0,
            max_iter=1000,
            random_state=random_state,
        )),
    ])
    cat_pipeline.fit(
        cat_df["clean_text"].fillna("").astype(str).tolist(),
        cat_df["precursor_category"].astype(str).values,
    )
    cat_elapsed = round(time.perf_counter() - t0, 3)
    joblib.dump(cat_pipeline, MODELS_DIR / "category_classifier.joblib")
    print(f"  -> Saved category_classifier.joblib in {cat_elapsed}s")
    training_summary["category_classifier"] = {
        "training_time_sec": cat_elapsed,
        "classes": list(cat_pipeline.named_steps["clf"].classes_),
    }

    # Check optional Model 6: Fine-tuned BERT availability
    try:
        import torch  # noqa: F401
        import transformers  # noqa: F401
        bert_available = torch.cuda.is_available()
        bert_note = (
            "PyTorch/Transformers installed; GPU available for fine-tuning."
            if bert_available
            else "PyTorch/Transformers installed on CPU-only environment; fine-tuning skipped to avoid multi-hour CPU bottleneck."
        )
    except ImportError:
        bert_note = "Optional transformers/torch packages not installed in runtime environment; BERT fine-tuning not executed."

    training_summary["optional_bert"] = {
        "key": "bert_transformer",
        "name": "Fine-tuned BERT (Optional)",
        "status": "not_trained",
        "reason": bert_note,
    }

    with open(ARTIFACTS_DIR / "training_summary.json", "w", encoding="utf-8") as f:
        json.dump(training_summary, f, indent=2)

    print("All supervised models trained successfully.")
    return training_summary


if __name__ == "__main__":
    train_all_models()

