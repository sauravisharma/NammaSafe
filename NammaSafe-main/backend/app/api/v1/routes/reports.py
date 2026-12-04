from datetime import datetime
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.db.models import AuditLog, Department, Evidence, Report, ReportAssignment, ReviewerNote, SOSAlert, User
from app.repositories.reports import evidence_view, find_report, notify, report_scope, report_view, timeline
from app.security.auth import Administrator, Citizen, Db, Reviewer, rate_limit
from app.services.storage import validate_uploads

router = APIRouter()
Priority = Literal["Low", "Medium", "High", "Critical"]
Status = Literal["Submitted", "Under Review", "Assigned", "In Progress", "Awaiting Information", "Resolved", "Closed"]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=5000)]
Categories = {
    "safety": {"Harassment", "Stalking", "Domestic violence", "Physical assault", "Cyber harassment", "Threatening behaviour", "Unsafe public environment", "Other"},
    "civic": {"Broken streetlights", "Unsafe roads", "Potholes", "Garbage accumulation", "Damaged footpaths", "Unsafe public infrastructure", "Obstructing vehicles", "Public sanitation", "Other civic concern"},
}
TRANSITIONS = {
    "Submitted": {"Under Review", "Assigned", "Awaiting Information"},
    "Under Review": {"Assigned", "In Progress", "Awaiting Information", "Resolved", "Closed"},
    "Assigned": {"In Progress", "Under Review", "Awaiting Information", "Resolved", "Closed"},
    "In Progress": {"Under Review", "Awaiting Information", "Resolved", "Closed"},
    "Awaiting Information": {"Under Review", "In Progress", "Closed"},
    "Resolved": {"Closed"},
    "Closed": set(),
}


class ReportInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["safety", "civic"]
    title: Title
    category: str = Field(max_length=100)
    description: Description
    priority: Priority
    location: ShortText
    landmark: str = Field(default="", max_length=200)
    occurredAt: str = Field(default="", max_length=40)
    confidential: bool = False
    department: str = Field(default="", max_length=100)
    consent: Literal[True]


class ReportPatch(BaseModel):
    title: Title | None = None
    description: Description | None = None
    location: ShortText | None = None
    priority: Priority | None = None


class NoteInput(BaseModel):
    note: Note


class StatusInput(BaseModel):
    status: Status
    reason: Note
    priority: Priority | None = None


class AssignmentInput(BaseModel):
    departmentId: str | None = Field(default=None, max_length=36)
    assigneeId: str | None = Field(default=None, max_length=36)
    reason: Note


class DepartmentInput(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


def commit_with_evidence(db, storage, owner, validated, report_id=None):
    added = []
    try:
        for name, media, payload, sha in validated:
            item = Evidence(id=str(uuid4()), owner=owner, report_id=report_id, name=name, media_type=media, size=len(payload), sha256=sha)
            storage.put(item.id, payload)
            added.append(item)
            db.add(item)
        db.commit()
    except Exception:
        db.rollback()
        for item in added:
            storage.delete(item.id)
        raise
    return added


def citizen_reports(kind: str):
    group = APIRouter()

    @group.post("", status_code=201)
    def create(request: Request, user: Citizen, db: Db, report: Annotated[str, Form(max_length=12000)], files: Annotated[list[UploadFile] | None, File()] = None):
        rate_limit(request, "report", user.id, 10)
        try:
            body = ReportInput.model_validate_json(report)
            if body.occurredAt:
                datetime.fromisoformat(body.occurredAt)
        except (ValidationError, ValueError):
            raise HTTPException(422, "Check the report fields and consent.") from None
        if body.kind != kind or body.category not in Categories[kind]:
            raise HTTPException(422, "Choose an appropriate report category.")
        validated = validate_uploads(files or [], images_only=kind == "civic")
        prefix = "NS-SF" if kind == "safety" else "NS-CV"
        row = Report(reference=f"{prefix}-{uuid4().hex[:12].upper()}", owner=user.id, kind=kind, title=body.title, description=body.description, category=body.category, location=body.location, landmark=body.landmark, occurred_at=body.occurredAt, priority=body.priority, confidential=body.confidential, suggested_department=body.department)
        db.add(row)
        db.flush()
        timeline(db, row, "Report recorded in NammaSafe.")
        notify(db, row, "Report submitted")
        commit_with_evidence(db, request.app.state.storage, user.id, validated, row.id)
        return report_view(db, row)

    @group.get("")
    def listing(user: Citizen, db: Db):
        rows = db.scalars(select(Report).where(Report.owner == user.id, Report.kind == kind).order_by(Report.submitted_at.desc())).all()
        return [report_view(db, row) for row in rows]

    @group.get("/{identifier}")
    def detail(identifier: str, user: Citizen, db: Db):
        return report_view(db, find_report(db, user, identifier, kind=kind))

    @group.patch("/{identifier}")
    def edit(identifier: str, body: ReportPatch, user: Citizen, db: Db):
        row = find_report(db, user, identifier, kind=kind, lock=True)
        if row.status != "Submitted":
            raise HTTPException(409, "Use additional information after review begins.")
        for label, value in body.model_dump(exclude_none=True).items():
            setattr(row, label, value)
        timeline(db, row, "The citizen updated the submitted report.", "Citizen")
        db.commit()
        return report_view(db, row)

    @group.post("/{identifier}/additional-information")
    def additional(identifier: str, body: NoteInput, user: Citizen, db: Db):
        row = find_report(db, user, identifier, kind=kind, lock=True)
        if row.status in {"Closed", "Resolved"}:
            raise HTTPException(409, "Reopen the report before adding information.")
        timeline(db, row, body.note, "Citizen")
        db.commit()
        return report_view(db, row)

    @group.post("/{identifier}/reopen")
    def reopen(identifier: str, body: NoteInput, user: Citizen, db: Db):
        row = find_report(db, user, identifier, kind=kind, lock=True)
        if row.status not in {"Closed", "Resolved"}:
            raise HTTPException(409, "Only a resolved or closed report can be reopened.")
        row.status = "Under Review"
        timeline(db, row, body.note, "Citizen")
        db.commit()
        return report_view(db, row)

    return group


router.include_router(citizen_reports("safety"), prefix="/incidents")
router.include_router(citizen_reports("civic"), prefix="/civic-complaints")


def audit(db, user, action, target):
    db.add(AuditLog(actor=user.id, action=action, target=target))


@router.get("/admin/reports")
def review_queue(user: Reviewer, db: Db):
    rows = db.scalars(select(Report).where(report_scope(user)).order_by(Report.submitted_at.desc())).all()
    return [report_view(db, row) for row in rows]


@router.get("/admin/reports/{identifier}")
def review_detail(identifier: str, user: Reviewer, db: Db):
    row = find_report(db, user, identifier, admin=True)
    notes = db.scalars(select(ReviewerNote).where(ReviewerNote.report_id == row.id).order_by(ReviewerNote.at)).all()
    return {**report_view(db, row), "notes": [{"id": item.id, "note": item.note, "at": item.at} for item in notes]}


@router.post("/admin/reports/{identifier}/status")
def review_status(identifier: str, body: StatusInput, user: Reviewer, db: Db):
    row = find_report(db, user, identifier, admin=True, lock=True)
    if body.status != row.status and body.status not in TRANSITIONS[row.status]:
        raise HTTPException(409, "That status change is not available from the current status.")
    row.status = body.status
    if body.priority:
        row.priority = body.priority
    timeline(db, row, body.reason, "Reviewer")
    notify(db, row, "A report was updated")
    audit(db, user, "report.status", row.id)
    db.commit()
    return report_view(db, row)


@router.post("/admin/reports/{identifier}/assign")
def assign(identifier: str, body: AssignmentInput, user: Reviewer, db: Db):
    row = find_report(db, user, identifier, admin=True, lock=True)
    if not body.departmentId and not body.assigneeId:
        raise HTTPException(422, "Choose a department or a reviewer.")
    department = db.get(Department, body.departmentId) if body.departmentId else None
    assignee = db.get(User, body.assigneeId) if body.assigneeId else None
    if body.departmentId and not department:
        raise HTTPException(422, "Department not found.")
    if body.assigneeId and (not assignee or assignee.role not in {"reviewer", "officer", "administrator"}):
        raise HTTPException(422, "Reviewer not found.")
    if assignee and assignee.role == "officer" and (row.confidential or row.kind != "civic" or assignee.department_id != (body.departmentId or row.department_id)):
        raise HTTPException(422, "That officer cannot review this report.")
    if user.role == "officer" and ((department and department.id != user.department_id) or (assignee and assignee.id != user.id)):
        raise HTTPException(403, "Assignment is outside your department scope.")
    if row.confidential and user.role != "administrator" and assignee and assignee.id != user.id:
        raise HTTPException(403, "Confidential reassignment requires an administrator.")
    if row.status not in {"Submitted", "Assigned", "Under Review"}:
        raise HTTPException(409, "Move the report to Under Review before reassigning it.")
    if department:
        row.department_id = department.id
    if assignee:
        row.assigned_to = assignee.id
    row.status = "Assigned"
    db.add(ReportAssignment(report_id=row.id, actor=user.id, department_id=row.department_id, assignee=row.assigned_to))
    timeline(db, row, body.reason, "Reviewer")
    notify(db, row, "A report was assigned")
    audit(db, user, "report.assign", row.id)
    db.commit()
    return {"status": row.status}


@router.post("/admin/reports/{identifier}/notes", status_code=204)
def add_note(identifier: str, body: NoteInput, user: Reviewer, db: Db):
    row = find_report(db, user, identifier, admin=True)
    db.add(ReviewerNote(report_id=row.id, actor=user.id, note=body.note))
    audit(db, user, "report.note", row.id)
    db.commit()


@router.get("/admin/departments")
def departments(user: Reviewer, db: Db):
    query = select(Department).order_by(Department.name)
    if user.role == "officer":
        query = query.where(Department.id == user.department_id)
    return [{"id": row.id, "name": row.name} for row in db.scalars(query)]


@router.post("/admin/departments", status_code=201)
def create_department(body: DepartmentInput, user: Administrator, db: Db):
    row = Department(name=body.name)
    db.add(row)
    try:
        db.flush()
        audit(db, user, "department.create", row.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Department already exists.") from None
    return {"id": row.id, "name": row.name}


@router.get("/admin/reviewers")
def reviewers(user: Reviewer, db: Db):
    query = select(User).where(User.role.in_(["reviewer", "administrator", "officer"]), User.verified.is_(True)).order_by(User.name)
    if user.role == "officer":
        query = query.where(User.id == user.id)
    return [{"id": row.id, "name": row.name} for row in db.scalars(query)]


@router.get("/admin/audit-logs")
def audit_logs(user: Administrator, db: Db):
    return [{"id": row.id, "action": row.action, "target": row.target, "actor": row.actor, "at": row.at} for row in db.scalars(select(AuditLog).order_by(AuditLog.at.desc()).limit(200))]


@router.get("/admin/analytics")
def analytics(user: Reviewer, db: Db, status: Status | None = None, category: str | None = None, department: str | None = None, since: str | None = None):
    query = select(Report).where(report_scope(user))
    for column, value in ((Report.status, status), (Report.category, category), (Report.department_id, department)):
        if value:
            query = query.where(column == value)
    if since:
        query = query.where(Report.submitted_at >= since)
    rows = db.scalars(query).all()
    by_department = {}
    response_times = []
    for row in rows:
        entry = db.get(Department, row.department_id) if row.department_id else None
        label = entry.name if entry else "Unassigned"
        by_department[label] = by_department.get(label, 0) + 1
        from app.db.models import ReportTimeline
        first = db.scalar(select(ReportTimeline.at).where(ReportTimeline.report_id == row.id, ReportTimeline.author == "Reviewer").order_by(ReportTimeline.at).limit(1))
        if first:
            response_times.append((datetime.fromisoformat(first) - datetime.fromisoformat(row.submitted_at)).total_seconds() / 60)
    active = len(db.scalars(select(SOSAlert.id).where(SOSAlert.ended_at.is_(None))).all()) if user.role == "administrator" else None
    return {
        "total": len(rows), "pending": sum(row.status not in {"Closed", "Resolved"} for row in rows),
        "activeSos": active, "safety": sum(row.kind == "safety" for row in rows), "civic": sum(row.kind == "civic" for row in rows),
        "resolved": sum(row.status == "Resolved" for row in rows), "averageMinutes": round(sum(response_times) / len(response_times), 1) if response_times else None,
        "departments": [{"name": name, "count": count} for name, count in sorted(by_department.items())],
    }

