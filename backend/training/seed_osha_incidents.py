"""
Seed 120 genuine held-out OSHA Severe Injury Reports from test.csv into the database.
Runs every narrative live through the trained supervised ML model (no hardcoded predictions).
"""
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, SessionLocal, engine
from app.ml.model_manager import model_manager
from app.models.db_models import IncidentRecord


def seed_osha_incidents(target_total: int = 120) -> int:
    Base.metadata.create_all(bind=engine)
    model_manager.load_artifacts()

    test_csv = BACKEND_DIR / "data" / "processed" / "test.csv"
    df = pd.read_csv(test_csv)

    # Sample proportionally across all precursor categories for rich visual & analytics variety
    categories = df["precursor_category"].dropna().unique().tolist()
    per_cat = max(1, target_total // len(categories))
    sampled_parts = []
    for cat in categories:
        sub = df[df["precursor_category"] == cat]
        n = min(len(sub), per_cat)
        sampled_parts.append(sub.sample(n=n, random_state=42))

    sampled_df = pd.concat(sampled_parts, ignore_index=True)
    if len(sampled_df) < target_total:
        remaining = df[~df["ID"].isin(sampled_df["ID"])].sample(
            n=min(target_total - len(sampled_df), len(df)), random_state=42
        )
        sampled_df = pd.concat([sampled_df, remaining], ignore_index=True)

    sampled_df = sampled_df.head(target_total)

    db = SessionLocal()
    inserted = 0
    now = datetime.now(timezone.utc)
    try:
        for idx, row in sampled_df.iterrows():
            inc_code = f"OSHA-{row['ID']}"
            exists = db.query(IncidentRecord).filter(IncidentRecord.incident_code == inc_code).first()
            if exists:
                continue

            narrative = str(row["Final Narrative"]).strip()
            try:
                pred = model_manager.predict(
                    narrative=narrative,
                    model_key=model_manager.active_model_key,
                    threshold=model_manager.active_threshold,
                    use_shap=False,
                )
            except Exception:
                continue

            # Spread timestamps over recent 150 days for realistic monthly analytics
            created_ts = now - timedelta(days=int(idx % 150), hours=int(idx % 24))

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
                human_review_status=(
                    "Pending Safety Review" if pred["classification"] == 1 else "Routine Logged"
                ),
                is_synthetic_demo=False,
                source="osha_corpus",
                created_at=created_ts,
            ))
            inserted += 1

        db.commit()
        total = db.query(IncidentRecord).count()
        print(f"Inserted {inserted} new OSHA incidents. Total DB incidents: {total}")
        return inserted
    finally:
        db.close()


if __name__ == "__main__":
    seed_osha_incidents(120)
