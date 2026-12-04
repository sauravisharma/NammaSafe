import hashlib
import re
from typing import Annotated
from urllib.parse import quote

from cryptography.fernet import InvalidToken
from fastapi import APIRouter, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.api.v1.routes.reports import audit, commit_with_evidence
from app.db.models import ContactVerification, EmergencyContact, Evidence, Notification, Report, User
from app.repositories.reports import evidence_view, find_report, report_scope
from app.security.auth import Citizen, CurrentUser, Db, Reviewer, rate_limit
from app.services.storage import validate_uploads

router = APIRouter()
ContactName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Relationship = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


def phone_number(value):
    if value is None:
        return None
    phone = re.sub(r"[\s()-]", "", value)
    if not re.fullmatch(r"\+?[0-9]{8,15}", phone):
        raise ValueError("Invalid phone number")
    return phone


class ContactInput(BaseModel):
    name: ContactName
    phone: str = Field(max_length=24)
    relationship: Relationship

    _phone = field_validator("phone")(phone_number)


class ContactPatch(BaseModel):
    name: ContactName | None = None
    phone: str | None = Field(None, max_length=24)
    relationship: Relationship | None = None
    primary: bool | None = None

    _phone = field_validator("phone")(phone_number)


class AssociationInput(BaseModel):
    reportId: str | None = Field(default=None, max_length=40)


def contact_view(db, contact):
    return {"id": contact.id, "name": contact.name, "phone": contact.phone, "relationship": contact.relationship, "primary": contact.primary, "verified": db.get(ContactVerification, contact.id) is not None}


def own_contact(db, user, identifier):
    contact = db.scalar(select(EmergencyContact).where(EmergencyContact.id == identifier, EmergencyContact.user_id == user.id))
    if not contact:
        raise HTTPException(404, "Contact not found.")
    return contact


@router.get("/contacts")
def contacts(user: Citizen, db: Db):
    rows = db.scalars(select(EmergencyContact).where(EmergencyContact.user_id == user.id).order_by(EmergencyContact.primary.desc(), EmergencyContact.name)).all()
    return [contact_view(db, row) for row in rows]


@router.post("/contacts", status_code=201)
def add_contact(body: ContactInput, request: Request, user: Citizen, db: Db):
    rate_limit(request, "new-contact", user.id, 15)
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    existing = db.scalars(select(EmergencyContact.id).where(EmergencyContact.user_id == user.id).limit(25)).all()
    if len(existing) >= 25:
        raise HTTPException(409, "The trusted contact list is full.")
    contact = EmergencyContact(user_id=user.id, primary=not existing, **body.model_dump())
    db.add(contact)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Another contact was just added. Try again.") from None
    return contact_view(db, contact)


@router.patch("/contacts/{identifier}")
def edit_contact(identifier: str, body: ContactPatch, user: Citizen, db: Db):
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    row = own_contact(db, user, identifier)
    if body.primary:
        db.execute(update(EmergencyContact).where(EmergencyContact.user_id == user.id, EmergencyContact.primary.is_(True)).values(primary=False))
        db.flush()
    if body.phone and body.phone != row.phone:
        prior = db.get(ContactVerification, row.id)
        if prior:
            db.delete(prior)
    for name, value in body.model_dump(exclude_none=True).items():
        setattr(row, name, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "The primary contact changed concurrently. Try again.") from None
    return contact_view(db, row)


@router.delete("/contacts/{identifier}", status_code=204)
def delete_contact(identifier: str, user: Citizen, db: Db):
    db.delete(own_contact(db, user, identifier))
    db.commit()


@router.post("/contacts/{identifier}/verify")
def verify_contact(identifier: str, user: Citizen, db: Db):
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    contact = own_contact(db, user, identifier)
    if not db.get(ContactVerification, contact.id):
        db.add(ContactVerification(contact_id=contact.id, provider="development"))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if not db.get(ContactVerification, contact.id):
                raise
    return contact_view(db, contact)


@router.get("/notifications")
def notifications(user: Citizen, db: Db):
    rows = db.scalars(select(Notification).where(Notification.owner == user.id).order_by(Notification.created_at.desc()).limit(200)).all()
    return [{"id": item.id, "category": item.category, "title": item.title, "detail": item.detail, "createdAt": item.created_at, "read": item.read, "sensitive": item.sensitive} for item in rows]


@router.patch("/notifications/{identifier}/read", status_code=204)
def read_notification(identifier: str, user: Citizen, db: Db):
    row = db.scalar(select(Notification).where(Notification.id == identifier, Notification.owner == user.id))
    if not row:
        raise HTTPException(404, "Notification not found.")
    row.read = True
    db.commit()


@router.post("/notifications/read-all", status_code=204)
def read_all_notifications(user: Citizen, db: Db):
    db.execute(update(Notification).where(Notification.owner == user.id).values(read=True))
    db.commit()


def evidence_entry(db, user, identifier):
    item = db.get(Evidence, identifier)
    if not item:
        raise HTTPException(404, "Attachment not found.")
    report = db.get(Report, item.report_id) if item.report_id else None
    if item.owner != user.id:
        visible = report and db.scalar(select(Report.id).where(Report.id == report.id, report_scope(user)))
        if not visible:
            raise HTTPException(404, "Attachment not found.")
    return item, report


@router.post("/evidence", status_code=201)
def upload(request: Request, user: Citizen, db: Db, files: Annotated[list[UploadFile], File()], reportId: Annotated[str | None, Form(max_length=40)] = None):  # noqa: N803
    rate_limit(request, "evidence", user.id, 8)
    report = find_report(db, user, reportId) if reportId else None
    validated = validate_uploads(files)
    items = commit_with_evidence(db, request.app.state.storage, user.id, validated, report.id if report else None)
    return [evidence_view(item, reportId) for item in items]


@router.get("/evidence")
def evidence_list(user: Citizen, db: Db):
    query = select(Evidence, Report.reference).outerjoin(Report, Evidence.report_id == Report.id).where(Evidence.owner == user.id).order_by(Evidence.added_at.desc())
    return [evidence_view(item, reference) for item, reference in db.execute(query)]


@router.get("/admin/evidence")
def evidence_review(user: Reviewer, db: Db):
    query = select(Evidence, Report.reference).join(Report, Evidence.report_id == Report.id).where(report_scope(user)).order_by(Evidence.added_at.desc())
    return [evidence_view(item, reference) for item, reference in db.execute(query)]


@router.get("/evidence/{identifier}")
def evidence_detail(identifier: str, user: CurrentUser, db: Db):
    item, report = evidence_entry(db, user, identifier)
    return evidence_view(item, report.reference if report else None)


@router.get("/evidence/{identifier}/download")
def download(identifier: str, request: Request, user: CurrentUser, db: Db):
    item, _ = evidence_entry(db, user, identifier)
    try:
        payload = request.app.state.storage.get(item.id)
    except (OSError, InvalidToken):
        raise HTTPException(410, "Attachment is unavailable.") from None
    if hashlib.sha256(payload).hexdigest() != item.sha256:
        raise HTTPException(410, "Attachment did not pass integrity verification.")
    audit(db, user, "evidence.download", item.id)
    db.commit()
    return Response(payload, media_type=item.media_type, headers={"Content-Disposition": "attachment; filename*=UTF-8''" + quote(item.name, safe=""), "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'"})


@router.post("/evidence/{identifier}/associate", status_code=204)
def associate(identifier: str, body: AssociationInput, user: Citizen, db: Db):
    item, _ = evidence_entry(db, user, identifier)
    report = find_report(db, user, body.reportId) if body.reportId else None
    item.report_id = report.id if report else None
    audit(db, user, "evidence.associate", item.id)
    db.commit()


@router.delete("/evidence/{identifier}", status_code=204)
def delete_evidence(identifier: str, request: Request, user: Citizen, db: Db):
    item, _ = evidence_entry(db, user, identifier)
    queue_blob_delete(db, item.id)
    audit(db, user, "evidence.delete", item.id)
    db.delete(item)
    db.commit()
    drain_deletions(db, request.app.state.storage, [item.id])


def queue_blob_delete(db, identifier):
    from app.db.models import BlobDeletion
    db.add(BlobDeletion(id=identifier))


def drain_deletions(db, storage, identifiers):
    from app.db.models import BlobDeletion
    for identifier in identifiers:
        try:
            storage.delete(identifier)
        except OSError:
            continue
        item = db.get(BlobDeletion, identifier)
        if item:
            db.delete(item)
    db.commit()


class DeletionInput(BaseModel):
    confirmation: str
    password: str = Field(min_length=1, max_length=128)


@router.delete("/users/me", status_code=204)
def delete_account(body: DeletionInput, request: Request, response: Response, user: Citizen, db: Db):
    from app.api.v1.routes.auth import COOKIE, COOKIE_PATH
    from app.db.models import AIJob
    from app.security.auth import valid_password
    rate_limit(request, "delete-account", user.id)
    if body.confirmation != "DELETE" or not valid_password(user.password_hash, body.password):
        raise HTTPException(400, "Enter DELETE and your current password to confirm.")
    identifiers = db.scalars(select(Evidence.id).where(Evidence.owner == user.id)).all()
    audio_ids = db.scalars(select(AIJob.id).where(AIJob.owner == user.id, AIJob.kind == "transcribe")).all()
    identifiers = [*identifiers, *audio_ids]
    for identifier in identifiers:
        queue_blob_delete(db, identifier)
    db.delete(user)
    db.commit()
    drain_deletions(db, request.app.state.storage, identifiers)
    response.delete_cookie(COOKIE, path=COOKIE_PATH)

