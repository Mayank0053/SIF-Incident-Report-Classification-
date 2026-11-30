"""
Shared text preprocessing utilities for SIF Incident-Report Classification.
Used identically in both model training and FastAPI inference to prevent training-serving skew.
"""
import re
import html

# Safety-domain technical acronyms and terms to preserve explicitly
SAFETY_DOMAIN_TERMS = {
    "loto", "ppe", "osha", "sif", "arc", "flash", "kv", "psi", "rpm",
    "forklift", "scaffold", "scaffolding", "trench", "excavation", "conveyor",
    "lockout", "tagout", "harness", "lanyard", "guardrail", "energized",
    "de-energized", "amputation", "electrocution", "crane", "hoist", "rigging",
    "confined", "hydraulic", "pneumatic", "auger", "press", "lathe", "saw",
}


def sanitize_input_text(text: str) -> str:
    """Sanitize raw user input by removing HTML/control characters and normalizing whitespace."""
    if not isinstance(text, str):
        return ""
    cleaned = html.unescape(text)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def clean_narrative(text: str) -> str:
    """
    Clean and normalize workplace incident narrative text while preserving
    technical safety terminology, numeric measurements (e.g., '12 feet', '480 volts'),
    and meaningful negations.
    """
    text = sanitize_input_text(text)
    if not text:
        return ""

    text = text.lower()
    # Normalize common measurement units & safety abbreviations
    text = re.sub(r"\b(\d+)\s*(ft|foot|feet)\b", r"\1 feet", text)
    text = re.sub(r"\b(\d+)\s*(in|inch|inches)\b", r"\1 inches", text)
    text = re.sub(r"\b(\d+)\s*(v|volt|volts)\b", r"\1 volts", text)
    text = re.sub(r"\block\s*out\s*[/\-]?\s*tag\s*out\b", "lockout tagout loto", text)

    # Remove URLs and email addresses if any
    text = re.sub(r"https?://\S+|www\.\S+", " ", text)
    text = re.sub(r"\S+@\S+", " ", text)

    # Keep alphanumeric, spaces, and hyphens inside compound safety words (e.g. struck-by, caught-in)
    text = re.sub(r"[^a-z0-9\s\-]", " ", text)
    text = re.sub(r"(?<!\w)-|-(?!\w)", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text

