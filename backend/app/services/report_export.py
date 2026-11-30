"""CSV and PDF Report Export Service using ReportLab."""
import csv
import io
from datetime import datetime, timezone
from typing import List

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models.db_models import IncidentRecord
from app.ml.model_manager import HUMAN_REVIEW_DISCLAIMER


def generate_csv_export(records: List[IncidentRecord]) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Incident ID", "Classification", "Confidence Score", "Threshold",
        "Review Priority", "Precursor Category", "Model", "Model Version",
        "Human Review Status", "Synthetic Demo", "Analyzed At (UTC)", "Narrative"
    ])
    for r in records:
        writer.writerow([
            r.incident_code,
            r.classification_label,
            f"{r.confidence_score:.4f}",
            f"{r.threshold_used:.2f}",
            r.review_priority,
            r.precursor_category,
            r.model_key,
            r.model_version,
            r.human_review_status,
            "Yes" if r.is_synthetic_demo else "No",
            r.created_at.isoformat() if r.created_at else "",
            r.narrative,
        ])
    return output.getvalue()


def generate_pdf_report(records: List[IncidentRecord], active_model: str, eval_summary: dict) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=0.6 * inch, bottomMargin=0.6 * inch)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("TitleCustom", parent=styles["Heading1"], fontSize=16, textColor=colors.HexColor("#0f172a"))
    subtitle_style = ParagraphStyle("SubCustom", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#475569"))
    body_style = ParagraphStyle("BodyCustom", parent=styles["Normal"], fontSize=9, leading=13)

    story = []
    story.append(Paragraph("SIF Incident-Report Classification — Safety Intelligence Report", title_style))
    story.append(Spacer(1, 4))
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    story.append(Paragraph(f"Generated: {generated_at} | Active Model: {active_model} | Total Records: {len(records)}", subtitle_style))
    story.append(Spacer(1, 10))

    # Disclaimer box
    story.append(Paragraph(f"<b>IMPORTANT DISCLAIMER:</b> {HUMAN_REVIEW_DISCLAIMER}", body_style))
    story.append(Spacer(1, 12))

    # Summary counts
    sif_count = sum(1 for r in records if r.classification == 1)
    high_count = sum(1 for r in records if r.review_priority == "High")
    summary_data = [
        ["Metric", "Value"],
        ["Total Analyzed Incidents", str(len(records))],
        ["Potential SIF Precursors Flagged", f"{sif_count} ({(sif_count / len(records) * 100):.1f}%)" if records else "0"],
        ["High-Priority Manual Reviews", str(high_count)],
        ["Non-SIF / General Incidents", str(len(records) - sif_count)],
    ]
    summary_table = Table(summary_data, colWidths=[3.0 * inch, 3.5 * inch])
    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(summary_table)
    story.append(Spacer(1, 14))

    # Top incidents table (up to 25 recent/high-priority)
    story.append(Paragraph("<b>Flagged & Recent Incident Assessments (Up to 25 Records)</b>", styles["Heading3"]))
    story.append(Spacer(1, 6))
    table_rows = [["ID", "Classification", "Score", "Priority", "Category", "Narrative Excerpt"]]
    for r in records[:25]:
        excerpt = (r.narrative[:95] + "...") if len(r.narrative) > 95 else r.narrative
        table_rows.append([
            r.incident_code,
            "SIF Precursor" if r.classification == 1 else "Non-SIF",
            f"{r.confidence_score:.1%}",
            r.review_priority,
            r.precursor_category[:22],
            Paragraph(excerpt, ParagraphStyle("cell", fontSize=7.5, leading=9.5)),
        ])

    inc_table = Table(table_rows, colWidths=[0.9 * inch, 0.9 * inch, 0.55 * inch, 0.65 * inch, 1.3 * inch, 2.5 * inch])
    inc_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 7.5),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
        ("PADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(inc_table)

    doc.build(story)
    return buffer.getvalue()

