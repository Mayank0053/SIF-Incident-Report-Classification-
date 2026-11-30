"""
Dataset Preparation Pipeline for SIF Incident-Report Classification.

Source: Official OSHA Severe Injury Reports (January 2015 – November 2025).
Methodology:
  - Uses ONLY structured OIICS Event/Nature/Outcome fields (never the narrative text)
    to derive transparent, documented proxy SIF-precursor labels (avoiding target leakage).
  - Clearly records dataset statistics: missing values, duplicates, class imbalance,
    and train/validation/test split sizes.
  - Produces stratified train (70%), validation (15%), and test (15%) splits.
"""
import json
import sys
from pathlib import Path
from datetime import datetime, timezone

import pandas as pd
from sklearn.model_selection import train_test_split

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.utils.text_preprocessing import clean_narrative

RAW_CSV = BACKEND_DIR / "data" / "raw" / "osha_severe_injury.csv"
PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
ARTIFACTS_DIR = BACKEND_DIR / "artifacts"

# Transparent OIICS EventTitle / Event code mapping for proxy SIF precursor labeling.
NON_SIF_EVENT_PREFIXES = (
    "42",  # Fall on same level
    "41",  # Slip or trip without fall
    "7",   # Overexertion and bodily reaction
    "11",  # Violence by persons
    "13",  # Animal and insect related incidents
    "531", # Exposure to environmental heat
    "532", # Exposure to environmental cold
)

SIF_CATEGORY_RULES = [
    ("Fall from height", ["fall to lower level", "fall from", "jump to lower level", "roof", "scaffold", "ladder"]),
    ("Electrical hazards", ["electrocution", "electric", "arc flash", "shock", "power line", "energized"]),
    ("Caught-in/between incidents", ["caught in", "compressed", "pinched", "crushed", "entangled", "collapse", "trench", "cave-in"]),
    ("Heavy equipment incidents", ["forklift", "crane", "vehicle", "struck by vehicle", "pedestrian", "loader", "excavator", "tractor", "truck"]),
    ("Struck-by incidents", ["struck by", "falling object", "flying object", "struck against moving"]),
    ("Hazardous energy exposure", ["explosion", "fire", "burn", "chemical", "toxic", "asphyxiation", "confined", "steam", "pressure"]),
]


def assign_proxy_sif_label(row: pd.Series) -> tuple[int, str]:
    """
    Assign transparent proxy SIF precursor label (0 or 1) and precursor category
    using ONLY structured OIICS codes/titles and outcome flags (Amputation, Loss of Eye).
    Does NOT inspect Final Narrative to prevent label-feature leakage.
    """
    event_code = str(row.get("Event", "")).strip()
    event_title = str(row.get("EventTitle", "")).lower()
    source_title = str(row.get("SourceTitle", "")).lower()
    amputation = float(row.get("Amputation", 0) or 0)
    loss_of_eye = float(row.get("Loss of Eye", 0) or 0)

    is_severe_outcome = (amputation >= 1) or (loss_of_eye >= 1)
    is_low_energy_event = any(event_code.startswith(prefix) for prefix in NON_SIF_EVENT_PREFIXES)

    is_high_energy_event = (
        event_code.startswith(("2", "3", "43", "44", "45", "51", "52", "54", "55", "61", "62", "63", "64", "65"))
        or "fall to lower level" in event_title
        or "caught in" in event_title
        or "struck by" in event_title
        or "electric" in event_title
        or "explosion" in event_title
    )

    if is_severe_outcome or (is_high_energy_event and not is_low_energy_event):
        sif_label = 1
    else:
        sif_label = 0

    if sif_label == 0:
        return 0, "Non-SIF / General Incident"

    combined_meta = f"{event_title} {source_title}"
    for category, keywords in SIF_CATEGORY_RULES:
        if any(kw in combined_meta for kw in keywords):
            return 1, category
    return 1, "Other SIF precursor"


def prepare_dataset(max_rows: int = 35000, random_state: int = 42) -> dict:
    """Load raw OSHA CSV, clean, deduplicate, label, split, and save metadata."""
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Loading raw dataset from {RAW_CSV}...")
    df = pd.read_csv(RAW_CSV, low_memory=False)
    raw_count = len(df)
    columns = list(df.columns)
    missing_summary = {col: int(df[col].isnull().sum()) for col in columns}

    df = df.dropna(subset=["Final Narrative", "EventTitle"]).copy()
    df["clean_text"] = df["Final Narrative"].astype(str).apply(clean_narrative)
    df = df[df["clean_text"].str.len() >= 20].copy()

    before_dedup = len(df)
    df = df.drop_duplicates(subset=["clean_text"]).copy()
    duplicates_removed = before_dedup - len(df)

    labels = df.apply(assign_proxy_sif_label, axis=1)
    df["sif_label"] = [lbl[0] for lbl in labels]
    df["precursor_category"] = [lbl[1] for lbl in labels]
    df["label_source"] = "OSHA_OIICS_PROXY_RUBRIC_V1"

    if max_rows and len(df) > max_rows:
        df, _ = train_test_split(
            df,
            train_size=max_rows,
            stratify=df["sif_label"],
            random_state=random_state,
        )

    keep_cols = [
        "ID", "EventDate", "Employer", "State", "Primary NAICS",
        "Hospitalized", "Amputation", "Loss of Eye",
        "Event", "EventTitle", "Final Narrative", "clean_text",
        "sif_label", "precursor_category", "label_source"
    ]
    df = df[[c for c in keep_cols if c in df.columns]].reset_index(drop=True)

    train_df, temp_df = train_test_split(
        df, test_size=0.30, stratify=df["sif_label"], random_state=random_state
    )
    val_df, test_df = train_test_split(
        temp_df, test_size=0.50, stratify=temp_df["sif_label"], random_state=random_state
    )

    train_df.to_csv(PROCESSED_DIR / "train.csv", index=False)
    val_df.to_csv(PROCESSED_DIR / "val.csv", index=False)
    test_df.to_csv(PROCESSED_DIR / "test.csv", index=False)

    class_counts = df["sif_label"].value_counts().to_dict()
    cat_counts = df["precursor_category"].value_counts().to_dict()

    metadata = {
        "dataset_name": "OSHA Severe Injury Reports (Jan 2015 - Nov 2025)",
        "source": "U.S. Department of Labor / OSHA Severe Injury Reporting Program (osha.gov)",
        "label_methodology": (
            "Transparent proxy labeling derived strictly from structured OIICS Event codes, "
            "EventTitle, SourceTitle, and Amputation/Loss-of-Eye outcome flags. "
            "Narrative text was NOT used to assign labels to prevent target leakage. "
            "Proxy labels are distinct from human-adjudicated ground truth and synthetic demo examples."
        ),
        "prepared_at": datetime.now(timezone.utc).isoformat(),
        "raw_records": int(raw_count),
        "duplicates_removed": int(duplicates_removed),
        "cleaned_records_used": int(len(df)),
        "columns": columns,
        "missing_values_raw": missing_summary,
        "splits": {
            "train": int(len(train_df)),
            "validation": int(len(val_df)),
            "test": int(len(test_df)),
        },
        "class_distribution": {
            "class_0_non_sif": int(class_counts.get(0, 0)),
            "class_1_sif_precursor": int(class_counts.get(1, 0)),
            "positive_rate": round(float(class_counts.get(1, 0)) / len(df), 4),
        },
        "category_distribution": {str(k): int(v) for k, v in cat_counts.items()},
    }

    with open(ARTIFACTS_DIR / "dataset_metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print("Dataset preparation complete!")
    print(f"  Train: {len(train_df)}, Val: {len(val_df)}, Test: {len(test_df)}")
    print(f"  Class 1 (SIF Precursor): {class_counts.get(1, 0)} ({metadata['class_distribution']['positive_rate']*100:.1f}%)")
    print(f"  Class 0 (Non-SIF):       {class_counts.get(0, 0)}")
    return metadata


if __name__ == "__main__":
    prepare_dataset()

