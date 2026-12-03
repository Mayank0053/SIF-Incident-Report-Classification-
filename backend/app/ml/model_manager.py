"""
Model Serving & Explainable AI Engine for SIF Incident-Report Classification.

Loads pre-trained supervised ML pipelines from disk artifacts (never retrains at runtime).
Supports:
  - Dynamic model switching & threshold application
  - Binary SIF precursor prediction + Secondary precursor category prediction
  - Explainable AI (exact linear/NB feature contributions + SHAP TreeExplainer for tree models)
"""
import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np

from app.config import settings
from app.utils.text_preprocessing import clean_narrative, sanitize_input_text

logger = logging.getLogger(__name__)

HUMAN_REVIEW_DISCLAIMER = (
    "DECISION SUPPORT ONLY: This score reflects supervised ML model confidence based on historical "
    "OSHA narrative patterns, NOT a scientifically established probability of injury or proof of causation. "
    "Mandatory human safety-team review is required."
)


class ModelManager:
    def __init__(self, artifacts_dir: Path):
        self.artifacts_dir = artifacts_dir
        self.models_dir = artifacts_dir / "models"
        self.pipelines: Dict[str, Any] = {}
        self.shap_explainers: Dict[str, Any] = {}
        self.category_pipeline: Optional[Any] = None
        self.evaluation_report: Dict[str, Any] = {}
        self.dataset_metadata: Dict[str, Any] = {}
        self.training_summary: Dict[str, Any] = {}
        self.active_model_key: str = "logistic_regression"
        self.active_threshold: float = 0.50
        self.is_loaded: bool = False

    def load_artifacts(self) -> None:
        """Load trained model pipelines and evaluation metadata from disk."""
        eval_path = self.artifacts_dir / "model_evaluation.json"
        meta_path = self.artifacts_dir / "dataset_metadata.json"
        train_path = self.artifacts_dir / "training_summary.json"
        reg_path = self.artifacts_dir / "model_registry.json"

        if eval_path.exists():
            self.evaluation_report = json.loads(eval_path.read_text(encoding="utf-8"))
        if meta_path.exists():
            self.dataset_metadata = json.loads(meta_path.read_text(encoding="utf-8"))
        if train_path.exists():
            self.training_summary = json.loads(train_path.read_text(encoding="utf-8"))
        if reg_path.exists():
            reg = json.loads(reg_path.read_text(encoding="utf-8"))
            self.active_model_key = reg.get("active_model_key", "logistic_regression")
            self.active_threshold = float(reg.get("active_threshold", 0.50))

        self.pipelines.clear()
        self.shap_explainers.clear()
        if self.models_dir.exists():
            for model_file in self.models_dir.glob("*.joblib"):
                key = model_file.stem
                if key == "category_classifier":
                    self.category_pipeline = joblib.load(model_file)
                else:
                    self.pipelines[key] = joblib.load(model_file)

        if self.active_model_key not in self.pipelines and self.pipelines:
            self.active_model_key = next(iter(self.pipelines.keys()))

        self.is_loaded = len(self.pipelines) > 0
        logger.info(
            "Loaded %d supervised models (active=%s, threshold=%.2f)",
            len(self.pipelines),
            self.active_model_key,
            self.active_threshold,
        )

    def get_model_info(self, model_key: str) -> Dict[str, str]:
        for m in self.evaluation_report.get("leaderboard", []):
            if m["key"] == model_key:
                return {"name": m["name"], "version": m.get("version", "1.0.0")}
        return {"name": model_key, "version": "1.0.0"}

    def get_recommended_threshold(self, model_key: str) -> float:
        for m in self.evaluation_report.get("leaderboard", []):
            if m["key"] == model_key:
                return float(m.get("recommended_threshold", 0.50))
        return self.active_threshold

    def _explain_prediction(
        self, model_key: str, pipeline: Any, cleaned_text: str, use_shap: bool = True
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """
        Compute phrase/term-level contributions for the given narrative.
        - Logistic Regression / Linear SVM / Naive Bayes: exact linear/log-odds contributions.
        - XGBoost / Random Forest: SHAP TreeExplainer (when use_shap=True) or TF-IDF importance fallback.
        """
        tfidf = pipeline.named_steps["tfidf"]
        clf = pipeline.named_steps["clf"]
        vec = tfidf.transform([cleaned_text])
        nonzero_indices = vec.nonzero()[1]
        if len(nonzero_indices) == 0:
            return [], []

        feature_names = tfidf.get_feature_names_out()
        weights = np.zeros(len(nonzero_indices), dtype=float)

        if hasattr(clf, "coef_"):
            coefs = clf.coef_[0]
            for i, idx in enumerate(nonzero_indices):
                weights[i] = float(vec[0, idx] * coefs[idx])
        elif hasattr(clf, "calibrated_classifiers_"):
            # CalibratedClassifierCV wrapping LinearSVC
            avg_coefs = np.mean([c.estimator.coef_[0] for c in clf.calibrated_classifiers_], axis=0)
            for i, idx in enumerate(nonzero_indices):
                weights[i] = float(vec[0, idx] * avg_coefs[idx])
        elif hasattr(clf, "feature_log_prob_"):
            # MultinomialNB: log P(w|1) - log P(w|0)
            log_ratio = clf.feature_log_prob_[1] - clf.feature_log_prob_[0]
            for i, idx in enumerate(nonzero_indices):
                weights[i] = float(vec[0, idx] * log_ratio[idx])
        elif use_shap and model_key == "xgboost":
            try:
                import shap
                if model_key not in self.shap_explainers:
                    self.shap_explainers[model_key] = shap.TreeExplainer(clf)
                explainer = self.shap_explainers[model_key]
                shap_vals = explainer.shap_values(vec)
                if isinstance(shap_vals, list):
                    sv = shap_vals[1][0]
                elif shap_vals.ndim == 3:
                    sv = shap_vals[0, :, 1]
                else:
                    sv = shap_vals[0]
                for i, idx in enumerate(nonzero_indices):
                    weights[i] = float(sv[idx])
            except Exception as exc:
                logger.warning("SHAP fallback for %s: %s", model_key, exc)
                importances = getattr(clf, "feature_importances_", None)
                if importances is not None:
                    for i, idx in enumerate(nonzero_indices):
                        weights[i] = float(vec[0, idx] * importances[idx])
        elif use_shap and model_key == "random_forest":
            # Fast batched leave-one-token-out sensitivity (<50ms vs ~24s deep-forest TreeExplainer)
            from scipy.sparse import vstack
            base_prob = float(clf.predict_proba(vec)[0][1])
            masked_rows = []
            for idx in nonzero_indices:
                row_copy = vec.copy().tolil()
                row_copy[0, idx] = 0.0
                masked_rows.append(row_copy.tocsr())
            batch = vstack(masked_rows)
            masked_probs = clf.predict_proba(batch)[:, 1]
            for i, mp in enumerate(masked_probs):
                weights[i] = float(base_prob - mp)
        elif hasattr(clf, "feature_importances_"):
            importances = clf.feature_importances_
            for i, idx in enumerate(nonzero_indices):
                weights[i] = float(vec[0, idx] * importances[idx])

        terms = [
            {"term": str(feature_names[idx]), "weight": round(float(w), 4)}
            for idx, w in zip(nonzero_indices, weights)
        ]

        pos_terms = sorted([t for t in terms if t["weight"] > 0], key=lambda x: x["weight"], reverse=True)[:6]
        neg_terms = sorted([t for t in terms if t["weight"] < 0], key=lambda x: x["weight"])[:4]

        pos_formatted = [{**t, "direction": "positive"} for t in pos_terms]
        neg_formatted = [{**t, "direction": "negative"} for t in neg_terms]
        return pos_formatted, neg_formatted

    def predict(
        self,
        narrative: str,
        model_key: Optional[str] = None,
        threshold: Optional[float] = None,
        use_shap: bool = True,
    ) -> Dict[str, Any]:
        if not self.is_loaded:
            raise RuntimeError("No trained models are loaded. Run training pipeline first.")

        chosen_key = model_key or self.active_model_key
        if chosen_key not in self.pipelines:
            raise ValueError(f"Unknown or unavailable model_key: '{chosen_key}'")

        chosen_threshold = (
            float(threshold)
            if threshold is not None
            else (
                self.active_threshold
                if chosen_key == self.active_model_key
                else self.get_recommended_threshold(chosen_key)
            )
        )

        sanitized = sanitize_input_text(narrative)
        cleaned = clean_narrative(sanitized)
        if len(cleaned) < 5:
            raise ValueError("Incident narrative contains insufficient recognizable text after preprocessing.")

        pipeline = self.pipelines[chosen_key]
        prob = float(pipeline.predict_proba([cleaned])[0][1])
        classification = 1 if prob >= chosen_threshold else 0

        if classification == 1:
            classification_label = "Potential SIF Precursor"
            review_priority = "High" if prob >= max(chosen_threshold + 0.15, 0.72) else "Medium"
            recommended_action = (
                "Immediate manual safety investigation and hazard-control verification required."
                if review_priority == "High"
                else "Schedule manual safety-team review to verify precursor controls."
            )
            if self.category_pipeline is not None:
                precursor_category = str(self.category_pipeline.predict([cleaned])[0])
            else:
                precursor_category = "Other SIF precursor"
        else:
            classification_label = "No Identified SIF Precursor"
            review_priority = "Low"
            precursor_category = "Non-SIF / General Incident"
            recommended_action = "Standard incident logging; confirm during routine safety review."

        pos_phrases, neg_phrases = self._explain_prediction(chosen_key, pipeline, cleaned, use_shap=use_shap)
        top_pos_words = ", ".join(f"'{p['term']}'" for p in pos_phrases[:3])

        if classification == 1:
            explanation_summary = (
                f"Flagged as Potential SIF Precursor (model confidence {prob:.1%} >= threshold {chosen_threshold:.0%}). "
                + (f"Key risk-elevating phrases: {top_pos_words}. " if top_pos_words else "")
                + f"Predicted category: {precursor_category}."
            )
        else:
            explanation_summary = (
                f"Classified as No Identified SIF Precursor (model confidence {prob:.1%} < threshold {chosen_threshold:.0%}). "
                "Routine safety review still recommended."
            )

        info = self.get_model_info(chosen_key)
        return {
            "sanitized_narrative": sanitized,
            "clean_narrative": cleaned,
            "classification": classification,
            "classification_label": classification_label,
            "confidence_score": round(prob, 4),
            "threshold_used": round(chosen_threshold, 4),
            "review_priority": review_priority,
            "precursor_category": precursor_category,
            "model_key": chosen_key,
            "model_name": info["name"],
            "model_version": info["version"],
            "contributing_phrases": pos_phrases,
            "negative_phrases": neg_phrases,
            "explanation_summary": explanation_summary,
            "recommended_action": recommended_action,
            "human_review_disclaimer": HUMAN_REVIEW_DISCLAIMER,
        }


model_manager = ModelManager(settings.ARTIFACTS_DIR)

