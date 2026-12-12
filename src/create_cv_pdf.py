import html
import json
import os
import sys

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


if len(sys.argv) < 3:
    raise SystemExit("Usage: create_cv_pdf.py OUTPUT_PATH CV_DATA_JSON")

output = sys.argv[1]
cv = json.loads(sys.argv[2])
os.makedirs(os.path.dirname(output), exist_ok=True)

navy = colors.HexColor("#17324D")
teal = colors.HexColor("#168C8C")
ink = colors.HexColor("#263442")
muted = colors.HexColor("#627180")
line = colors.HexColor("#D7E0E7")
panel = colors.HexColor("#F2F7F8")
note_bg = colors.HexColor("#FFF6E8")
note_ink = colors.HexColor("#805719")

styles = getSampleStyleSheet()
name_style = ParagraphStyle("CandidateName", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=25, leading=28, textColor=navy, alignment=TA_LEFT, spaceAfter=2)
headline_style = ParagraphStyle("Headline", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=10, leading=13, textColor=teal, spaceAfter=4)
contact_style = ParagraphStyle("Contact", parent=styles["Normal"], fontName="Helvetica", fontSize=7.7, leading=10, textColor=muted, alignment=TA_RIGHT)
section_style = ParagraphStyle("SectionTitle", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=10, leading=12, textColor=teal, spaceBefore=8, spaceAfter=4, keepWithNext=True)
body_style = ParagraphStyle("Body", parent=styles["BodyText"], fontName="Helvetica", fontSize=8.7, leading=11.5, textColor=ink, spaceAfter=3)
small_style = ParagraphStyle("Small", parent=body_style, fontSize=7.7, leading=9.5, textColor=muted, spaceAfter=2)
job_style = ParagraphStyle("JobTitle", parent=body_style, fontName="Helvetica-Bold", fontSize=9, leading=11, textColor=navy, spaceAfter=0, keepWithNext=True)
category_style = ParagraphStyle("Category", parent=body_style, fontName="Helvetica-Bold", fontSize=8.2, leading=10, textColor=navy, spaceAfter=1)
note_style = ParagraphStyle("Note", parent=body_style, fontSize=7.7, leading=9.5, textColor=note_ink, spaceAfter=0)


def safe(value):
    return html.escape(str(value or "")).replace("\n", "<br/>")


def section(title):
    return Paragraph(safe(title.upper()), section_style)


doc = SimpleDocTemplate(
    output,
    pagesize=A4,
    rightMargin=15 * mm,
    leftMargin=15 * mm,
    topMargin=13 * mm,
    bottomMargin=15 * mm,
    title=f"Sample CV - {cv['name']}",
    author="RelayDesk",
)

contact = cv.get("contact") or {}
contact_lines = [contact.get(key, "") for key in ("location", "email", "phone", "link")]
contact_text = "<br/>".join(safe(item) for item in contact_lines if item)
header = Table(
    [[Paragraph(safe(cv["name"]).upper(), name_style), Paragraph(contact_text, contact_style)],
     [Paragraph(safe(cv.get("headline", "")), headline_style), ""]],
    colWidths=[118 * mm, 62 * mm],
)
header.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("ALIGN", (1, 0), (1, -1), "RIGHT"),
    ("LINEBELOW", (0, 1), (-1, 1), 1.2, teal),
    ("BOTTOMPADDING", (0, 1), (-1, 1), 6),
    ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
]))

story = [header, Spacer(1, 3 * mm)]
if cv.get("sampleNote"):
    note = Table([[Paragraph(safe(cv["sampleNote"]), note_style)]], colWidths=[180 * mm])
    note.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), note_bg),
        ("BOX", (0, 0), (-1, -1), 0.4, colors.HexColor("#EAD7B8")),
        ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.extend([note, Spacer(1, 2 * mm)])

if cv.get("summary"):
    story.extend([section("Professional Summary"), Paragraph(safe(cv["summary"]), body_style)])

skills = cv.get("skills") or []
if skills:
    story.append(section("Technical Skills"))
    skill_cells = []
    for index in range(0, len(skills), 2):
        row = []
        for skill in skills[index:index + 2]:
            items = skill.get("items") or []
            row.append(Paragraph(f"<b>{safe(skill.get('category'))}</b><br/>{safe(', '.join(str(item) for item in items))}", body_style))
        if len(row) == 1:
            row.append("")
        skill_cells.append(row)
    skill_table = Table(skill_cells, colWidths=[90 * mm, 90 * mm], hAlign="LEFT")
    skill_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (-1, -1), panel),
        ("BOX", (0, 0), (-1, -1), 0.4, line),
        ("INNERGRID", (0, 0), (-1, -1), 0.35, line),
        ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.extend([skill_table, Spacer(1, 1 * mm)])

experience = cv.get("experience") or []
if experience:
    story.append(section("Work Experience"))
    for entry in experience:
        title = " | ".join(part for part in [entry.get("role", ""), entry.get("company", "")] if part)
        if entry.get("location"):
            title += f" - {entry['location']}"
        block = [Paragraph(safe(title), job_style)]
        if entry.get("dates"):
            block.append(Paragraph(safe(entry["dates"]), small_style))
        for item in entry.get("bullets", []):
            block.append(Paragraph(safe(item), body_style, bulletText="-"))
        story.extend([KeepTogether(block), Spacer(1, 1 * mm)])

projects = cv.get("projects") or []
if projects:
    story.append(section("Selected Projects"))
    for project in projects:
        title = safe(project.get("name", "Project"))
        story.append(Paragraph(f"<b>{title}</b> - {safe(project.get('description', ''))}", body_style))

education = cv.get("education") or []
if education:
    story.append(section("Education"))
    for entry in education:
        label = safe(entry.get("degree", ""))
        institution = safe(entry.get("institution", ""))
        dates = safe(entry.get("dates", ""))
        story.append(Paragraph(f"<b>{label}</b> | {institution}" + (f"<br/>{dates}" if dates else ""), body_style))

for title, values in (("Certifications", cv.get("certifications") or []), ("Languages", cv.get("languages") or [])):
    if values:
        story.append(section(title))
        story.append(Paragraph(" | ".join(safe(item) for item in values), body_style))


def draw_footer(canvas, document):
    canvas.saveState()
    canvas.setStrokeColor(line)
    canvas.setLineWidth(0.5)
    canvas.line(15 * mm, 11 * mm, A4[0] - 15 * mm, 11 * mm)
    canvas.setFont("Helvetica", 7)
    canvas.setFillColor(muted)
    canvas.drawString(15 * mm, 7 * mm, f"{cv['name']} | Sample CV - verify all details before use")
    canvas.drawRightString(A4[0] - 15 * mm, 7 * mm, f"Page {document.page}")
    canvas.restoreState()


doc.build(story, onFirstPage=draw_footer, onLaterPages=draw_footer)
print(output)
