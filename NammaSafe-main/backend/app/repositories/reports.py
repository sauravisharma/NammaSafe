from fastapi import HTTPException
from sqlalchemy import and_, or_, select

from app.db.models import Department, Evidence, Notification, Report, ReportTimeline, User


def report_scope(user: User):
    if user.role == "administrator":
        return True
    if user.role == "reviewer":
        return or_(Report.assigned_to == user.id, and_(Report.assigned_to.is_(None), Report.confidential.is_(False)))
    if user.role == "officer" and user.department_id:
        return and_(Report.kind == "civic", Report.department_id == user.department_id, Report.confidential.is_(False))
    return False


def find_report(db, user, identifier, *, admin=False, kind=None, lock=False):
    condition = report_scope(user) if admin else Report.owner == user.id
    query = select(Report).where(Report.reference == identifier, condition)
    if kind:
        query = query.where(Report.kind == kind)
    if lock:
        query = query.with_for_update()
    report = db.scalar(query)
    if not report:
        raise HTTPException(404, "Report not found.")
    return report


def evidence_view(item, reference=None):
    return {
        "id": item.id, "name": item.name, "type": item.media_type,
        "size": item.size, "addedAt": item.added_at,
        **({"associatedReportId": reference} if reference else {}),
    }


def report_view(db, report):
    department = db.get(Department, report.department_id) if report.department_id else None
    assignee = db.get(User, report.assigned_to) if report.assigned_to else None
    return {
        "id": report.reference, "kind": report.kind, "title": report.title, "description": report.description,
        "category": report.category, "status": report.status, "priority": report.priority,
        "submittedAt": report.submitted_at, "location": report.location, "landmark": report.landmark,
        "occurredAt": report.occurred_at, "confidential": report.confidential,
        "department": department.name if department else report.suggested_department,
        **({"assignedTo": assignee.name} if assignee else {}),
        "attachments": [evidence_view(item, report.reference) for item in db.scalars(select(Evidence).where(Evidence.report_id == report.id).order_by(Evidence.added_at))],
        "timeline": [{"status": row.status, "at": row.at, "note": row.note, "author": row.author} for row in db.scalars(select(ReportTimeline).where(ReportTimeline.report_id == report.id).order_by(ReportTimeline.at, ReportTimeline.id))],
    }


def timeline(db, report, note, author="NammaSafe"):
    db.add(ReportTimeline(report_id=report.id, status=report.status, note=note, author=author))


def notify(db, report, title):
    db.add(Notification(owner=report.owner, category="Safety report" if report.kind == "safety" else "Civic report", title=title, detail=f"{report.reference} · {report.status}", sensitive=report.kind == "safety"))

