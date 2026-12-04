import hmac
import secrets
import time
from base64 import urlsafe_b64encode
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid5

from fastapi import APIRouter, HTTPException, Request
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.db.models import ContactVerification, EmergencyContact, LocationSharingSession, LocationUpdate, Notification, SOSAlert, SOSRecipient, User, now
from app.security.auth import Administrator, Citizen, Db, digest, rate_limit
from app.services.delivery import DevelopmentNotificationProvider

router = APIRouter()


class Position(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy: float = Field(ge=0, le=100000)
    capturedAt: AwareDatetime


class Activate(BaseModel):
    requestId: UUID
    recipients: list[str] = Field(default_factory=list, max_length=25)
    position: Position | None = None
    gesture: bool = False


class ShareInput(BaseModel):
    recipient: str = Field(max_length=36)
    minutes: Literal[15, 30, 60]
    consent: Literal[True]


class ShareToken(BaseModel):
    token: str = Field(min_length=32, max_length=100)


def location_update(db, body, *, sos_id=None, share_id=None):
    captured = body.capturedAt.astimezone(timezone.utc)
    if abs(time.time() - captured.timestamp()) > 300:
        raise HTTPException(422, "Location timestamp is stale or invalid.")
    db.add(LocationUpdate(sos_id=sos_id, share_id=share_id, latitude=body.latitude, longitude=body.longitude, accuracy=body.accuracy, captured_at=captured.isoformat(timespec="milliseconds")))


def active_sos_query(user):
    return select(SOSAlert).where(SOSAlert.owner == user.id, SOSAlert.ended_at.is_(None))


def get_sos(db, user, identifier):
    row = db.scalar(select(SOSAlert).where(SOSAlert.id == identifier, SOSAlert.owner == user.id).with_for_update())
    if not row:
        raise HTTPException(404, "SOS session not found.")
    return row


def institution_id(sos_id, contact_id):
    return str(uuid5(UUID(sos_id), "approved-emergency:" + contact_id))


def is_institution_recipient(recipient):
    # Institutional recipients have deterministic IDs and no citizen contact FK.
    return recipient.contact_id is None and UUID(recipient.id).version == 5


def recipient_destination(db, settings, recipient, owner):
    if is_institution_recipient(recipient):
        return next((contact.phone for contact in settings.approved_emergency_contacts
                     if institution_id(recipient.sos_id, contact.id) == recipient.id), None)
    contact = db.get(EmergencyContact, recipient.contact_id) if recipient.contact_id else None
    if contact and contact.user_id == owner and db.get(ContactVerification, contact.id):
        return contact.phone
    return None


def recipient_token(settings, recipient, destination):
    signature = hmac.new(
        settings.jwt_secret.encode(),
        f"gesture-sos-location:{recipient.sos_id}:{recipient.id}:{destination}".encode(),
        "sha256",
    ).digest()
    signature = urlsafe_b64encode(signature).decode().rstrip("=")
    return f"{recipient.id}.{signature}"


def sos_view(db, alert, private=True):
    recipients = db.scalars(select(SOSRecipient).where(SOSRecipient.sos_id == alert.id)).all()
    status = "ended" if alert.ended_at else "acknowledged" if alert.acknowledged_at else "active"
    result = {"id": alert.id, "status": status, "startedAt": alert.started_at, "deliveryStatus": "simulated" if recipients else "no recipients", "recipients": [item.display_name for item in recipients] if private else [], **({"endedAt": alert.ended_at} if alert.ended_at else {})}
    if private and any(is_institution_recipient(item) for item in recipients):
        result["gesture"] = True
    position = None
    if private:
        position = db.scalar(select(LocationUpdate).where(LocationUpdate.sos_id == alert.id).order_by(LocationUpdate.captured_at.desc()).limit(1))
    result["location"] = "No location available"
    if position:
        age = time.time() - datetime.fromisoformat(position.captured_at).timestamp()
        stale = " (stale)" if age > 60 else ""
        result["location"] = f"{position.latitude:.5f}, {position.longitude:.5f} ±{position.accuracy:.0f} m · {position.captured_at}{stale}"
    return result


@router.post("/sos/activate", status_code=201)
def activate(body: Activate, request: Request, user: Citizen, db: Db):
    rate_limit(request, "activate-sos", user.id, 15)
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    previous = select(SOSAlert).where(SOSAlert.owner == user.id, SOSAlert.request_id == str(body.requestId))
    current = db.scalar(previous) or db.scalar(active_sos_query(user))
    if current:
        return sos_view(db, current)
    expected = set(body.recipients)
    contacts = db.scalars(select(EmergencyContact).join(ContactVerification).where(EmergencyContact.user_id == user.id, EmergencyContact.id.in_(expected))).all()
    if {contact.id for contact in contacts} != expected:
        raise HTTPException(422, "Select only your verified contacts.")
    approved = request.app.state.settings.approved_emergency_contacts if body.gesture else []
    if body.gesture:
        if not approved or not contacts:
            raise HTTPException(422, "GestureSOS requires a verified trusted contact and an approved college or hostel contact.")
        approved_numbers = {contact.phone.lstrip("+") for contact in approved}
        contacts = [contact for contact in contacts if contact.phone.lstrip("+") not in approved_numbers]
        if not contacts:
            raise HTTPException(422, "Select a trusted contact with a different number from the approved contacts.")
    row = SOSAlert(owner=user.id, request_id=str(body.requestId))
    db.add(row)
    provider = DevelopmentNotificationProvider()
    try:
        db.flush()
        seen_numbers = set()
        for contact in contacts:
            number = contact.phone.lstrip("+")
            if body.gesture and number in seen_numbers:
                continue
            seen_numbers.add(number)
            db.add(SOSRecipient(sos_id=row.id, contact_id=contact.id, display_name=contact.name, delivery=provider.request_delivery()))
        for contact in approved:
            db.add(SOSRecipient(id=institution_id(row.id, contact.id), sos_id=row.id, display_name=contact.name, delivery=provider.request_delivery()))
        if body.position:
            location_update(db, body.position, sos_id=row.id)
        detail = "Delivery simulated." if contacts else "No recipients selected."
        db.add(Notification(owner=user.id, title="SOS session started", category="SOS", detail=detail))
        db.commit()
    except IntegrityError:
        db.rollback()
        current = db.scalar(previous) or db.scalar(active_sos_query(user))
        if not current:
            raise
        return sos_view(db, current)
    return sos_view(db, row)


@router.get("/sos/approved-contacts")
def approved_contacts(request: Request, _user: Citizen):
    return [{"id": contact.id, "name": contact.name, "kind": contact.kind} for contact in request.app.state.settings.approved_emergency_contacts]


@router.get("/sos/active")
def active(user: Citizen, db: Db):
    row = db.scalar(active_sos_query(user)) or db.scalar(select(SOSAlert).where(SOSAlert.owner == user.id).order_by(SOSAlert.started_at.desc()).limit(1))
    return sos_view(db, row) if row else None


@router.get("/sos/{identifier}")
def sos_detail(identifier: str, user: Citizen, db: Db):
    return sos_view(db, get_sos(db, user, identifier))


@router.get("/sos/{identifier}/recipient-links")
def sos_recipient_links(identifier: str, request: Request, user: Citizen, db: Db):
    row = get_sos(db, user, identifier)
    recipients = db.scalars(select(SOSRecipient).where(SOSRecipient.sos_id == row.id)).all()
    if row.ended_at or not any(is_institution_recipient(item) for item in recipients):
        raise HTTPException(404, "Recipient links are unavailable.")
    settings = request.app.state.settings
    links = []
    for item in recipients:
        destination = recipient_destination(db, settings, item, row.owner)
        if destination:
            links.append({"id": item.id, "name": item.display_name, "token": recipient_token(settings, item, destination)})
    return links


@router.post("/sos/{identifier}/location", status_code=204)
def sos_location(identifier: str, body: Position, request: Request, user: Citizen, db: Db):
    rate_limit(request, "sos-location", user.id, 20)
    row = get_sos(db, user, identifier)
    # Acquire a write lock even on SQLite, where SELECT FOR UPDATE is ignored.
    writable = db.execute(
        update(SOSAlert).where(SOSAlert.id == row.id, SOSAlert.ended_at.is_(None))
        .values(ended_at=SOSAlert.ended_at)
    )
    if not writable.rowcount:
        raise HTTPException(409, "The SOS session has ended.")
    location_update(db, body, sos_id=row.id)
    db.commit()


@router.post("/sos/{identifier}/end")
def end_sos(identifier: str, user: Citizen, db: Db):
    row = get_sos(db, user, identifier)
    if not row.ended_at:
        row.ended_at = now()
        db.add(Notification(owner=user.id, title="SOS session ended", category="SOS", detail="The session was ended in NammaSafe."))
        db.commit()
    return sos_view(db, row)


@router.post("/sos/{identifier}/acknowledge")
def acknowledge(identifier: str, user: Administrator, db: Db):
    row = db.scalar(select(SOSAlert).where(SOSAlert.id == identifier).with_for_update())
    if not row:
        raise HTTPException(404, "SOS session not found.")
    if row.ended_at:
        raise HTTPException(409, "The SOS session has ended.")
    if not row.acknowledged_at:
        from app.api.v1.routes.reports import audit
        row.acknowledged_at = now()
        audit(db, user, "sos.acknowledge", row.id)
        db.add(Notification(owner=row.owner, title="SOS session acknowledged", category="SOS", detail="An administrator acknowledged the demonstration session."))
        db.commit()
    return sos_view(db, row, private=False)


@router.get("/admin/sos")
def monitor_sos(user: Administrator, db: Db):
    return [sos_view(db, item, private=False) for item in db.scalars(select(SOSAlert).order_by(SOSAlert.started_at.desc()).limit(100))]


def own_share(db, user, identifier):
    row = db.scalar(select(LocationSharingSession).where(LocationSharingSession.id == identifier, LocationSharingSession.owner == user.id).with_for_update())
    if not row:
        raise HTTPException(404, "Sharing session not found.")
    return row


def check_share(row):
    if not row or row.revoked or row.expires_at <= time.time():
        raise HTTPException(404, "The sharing link is unavailable or expired.")


@router.post("/location-shares", status_code=201)
def start_sharing(body: ShareInput, request: Request, user: Citizen, db: Db):
    rate_limit(request, "location-share", user.id, 6)
    contact = db.scalar(select(EmergencyContact).where(EmergencyContact.user_id == user.id, EmergencyContact.id == body.recipient))
    if not contact:
        raise HTTPException(404, "Contact not found.")
    token = secrets.token_urlsafe(32)
    row = LocationSharingSession(owner=user.id, recipient=contact.id, digest=digest(token), expires_at=int(time.time()) + body.minutes * 60)
    db.add(row)
    db.commit()
    return {"id": row.id, "token": token, "expiresAt": datetime.fromtimestamp(row.expires_at, timezone.utc).isoformat()}


@router.get("/location-shares")
def list_shares(user: Citizen, db: Db):
    query = select(LocationSharingSession).where(LocationSharingSession.owner == user.id, LocationSharingSession.revoked.is_(False), LocationSharingSession.expires_at > int(time.time()))
    return [{"id": row.id, "expiresAt": datetime.fromtimestamp(row.expires_at, timezone.utc).isoformat()} for row in db.scalars(query)]


@router.post("/location-shares/{identifier}/location", status_code=204)
def share_location(identifier: str, body: Position, request: Request, user: Citizen, db: Db):
    rate_limit(request, "share-location", user.id, 20)
    row = own_share(db, user, identifier)
    check_share(row)
    location_update(db, body, share_id=row.id)
    db.commit()


@router.post("/location-shares/{identifier}/end", status_code=204)
def revoke(identifier: str, user: Citizen, db: Db):
    row = own_share(db, user, identifier)
    row.revoked = True
    db.commit()


@router.post("/location-shares/public")
def public_location(body: ShareToken, request: Request, db: Db):
    rate_limit(request, "shared-location", body.token, 20)
    if "." in body.token:
        identifier, _, signature = body.token.partition(".")
        if len(identifier) != 36 or len(signature) != 43 or not body.token.isascii():
            raise HTTPException(404, "The sharing link is unavailable or expired.")
        recipient = db.get(SOSRecipient, identifier)
        alert = db.get(SOSAlert, recipient.sos_id) if recipient else None
        settings = request.app.state.settings
        destination = recipient_destination(db, settings, recipient, alert.owner) if alert and not alert.ended_at else None
        if not destination or not hmac.compare_digest(body.token, recipient_token(settings, recipient, destination)):
            raise HTTPException(404, "The sharing link is unavailable or expired.")
        position = db.scalar(select(LocationUpdate).where(LocationUpdate.sos_id == alert.id).order_by(LocationUpdate.captured_at.desc()).limit(1))
        return {"location": location_view(position)}
    row = db.scalar(select(LocationSharingSession).where(LocationSharingSession.digest == digest(body.token)))
    check_share(row)
    position = db.scalar(select(LocationUpdate).where(LocationUpdate.share_id == row.id).order_by(LocationUpdate.captured_at.desc()).limit(1))
    return {"location": location_view(position)}


def location_view(position):
    return {"latitude": position.latitude, "longitude": position.longitude, "accuracy": position.accuracy, "capturedAt": position.captured_at} if position else None

