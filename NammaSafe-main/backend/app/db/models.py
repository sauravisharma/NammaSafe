from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import ForeignKey, Index, String, Text, UniqueConstraint, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def uuid():
    return str(uuid4())


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


class Base(DeclarativeBase):
    pass


class Role(Base):
    __tablename__ = "roles"
    name: Mapped[str] = mapped_column(String(20), primary_key=True)


class Department(Base):
    __tablename__ = "departments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    name: Mapped[str] = mapped_column(String(100), unique=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(24), default="")
    role: Mapped[str] = mapped_column(ForeignKey("roles.name"), default="citizen")
    department_id: Mapped[str | None] = mapped_column(ForeignKey("departments.id"))
    verified: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[str] = mapped_column(String(32), default=now)


class UserPreferences(Base):
    __tablename__ = "preferences"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    theme: Mapped[str] = mapped_column(String(8), default="light")
    language: Mapped[str] = mapped_column(String(2), default="en")
    private_previews: Mapped[bool] = mapped_column(default=True)


class AccountCode(Base):
    __tablename__ = "account_codes"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    purpose: Mapped[str] = mapped_column(String(12), primary_key=True)
    digest: Mapped[str] = mapped_column(String(64))
    expires: Mapped[int]
    attempts: Mapped[int] = mapped_column(default=0)


class RefreshSession(Base):
    __tablename__ = "refresh_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    digest: Mapped[str] = mapped_column(String(64), unique=True)
    expires: Mapped[int]
    revoked: Mapped[bool] = mapped_column(default=False)


class EmergencyContact(Base):
    __tablename__ = "contacts"
    __table_args__ = (Index("uq_primary_contact", "user_id", unique=True, sqlite_where=text('"primary" = 1'), postgresql_where=text('"primary"')),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(24))
    relationship: Mapped[str] = mapped_column(String(60))
    primary: Mapped[bool] = mapped_column(default=False)


class ContactVerification(Base):
    __tablename__ = "contact_verifications"
    contact_id: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"), primary_key=True)
    provider: Mapped[str] = mapped_column(String(20))
    verified_at: Mapped[str] = mapped_column(String(32), default=now)


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    reference: Mapped[str] = mapped_column(String(32), unique=True)
    owner: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(8), index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(100))
    location: Mapped[str] = mapped_column(String(200))
    landmark: Mapped[str] = mapped_column(String(200), default="")
    occurred_at: Mapped[str] = mapped_column(String(40), default="")
    priority: Mapped[str] = mapped_column(String(12))
    status: Mapped[str] = mapped_column(String(28), default="Submitted", index=True)
    confidential: Mapped[bool] = mapped_column(default=False)
    consent_at: Mapped[str] = mapped_column(String(32), default=now)
    submitted_at: Mapped[str] = mapped_column(String(32), default=now)
    suggested_department: Mapped[str] = mapped_column(String(100), default="")
    department_id: Mapped[str | None] = mapped_column(ForeignKey("departments.id"), index=True)
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)


class ReportTimeline(Base):
    __tablename__ = "report_timeline"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    report_id: Mapped[str] = mapped_column(ForeignKey("reports.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(28))
    note: Mapped[str] = mapped_column(Text)
    author: Mapped[str] = mapped_column(String(32))
    at: Mapped[str] = mapped_column(String(32), default=now)


class ReportAssignment(Base):
    __tablename__ = "report_assignments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    report_id: Mapped[str] = mapped_column(ForeignKey("reports.id", ondelete="CASCADE"), index=True)
    actor: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    department_id: Mapped[str | None] = mapped_column(ForeignKey("departments.id"))
    assignee: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    at: Mapped[str] = mapped_column(String(32), default=now)


class ReviewerNote(Base):
    __tablename__ = "reviewer_notes"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    report_id: Mapped[str] = mapped_column(ForeignKey("reports.id", ondelete="CASCADE"), index=True)
    actor: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    note: Mapped[str] = mapped_column(Text)
    at: Mapped[str] = mapped_column(String(32), default=now)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    actor: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    action: Mapped[str] = mapped_column(String(50))
    target: Mapped[str] = mapped_column(String(36))
    at: Mapped[str] = mapped_column(String(32), default=now, index=True)


class Evidence(Base):
    __tablename__ = "evidence"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    owner: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    report_id: Mapped[str | None] = mapped_column(ForeignKey("reports.id", ondelete="SET NULL"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    media_type: Mapped[str] = mapped_column(String(50))
    size: Mapped[int]
    sha256: Mapped[str] = mapped_column(String(64))
    added_at: Mapped[str] = mapped_column(String(32), default=now)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    owner: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(24))
    title: Mapped[str] = mapped_column(String(100))
    detail: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[str] = mapped_column(String(32), default=now)
    read: Mapped[bool] = mapped_column(default=False)
    sensitive: Mapped[bool] = mapped_column(default=True)


class SOSAlert(Base):
    __tablename__ = "sos_alerts"
    __table_args__ = (UniqueConstraint("owner", "request_id"), Index("uq_active_sos", "owner", unique=True, sqlite_where=text("ended_at IS NULL"), postgresql_where=text("ended_at IS NULL")))
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    owner: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    request_id: Mapped[str] = mapped_column(String(36))
    started_at: Mapped[str] = mapped_column(String(32), default=now)
    ended_at: Mapped[str | None] = mapped_column(String(32))
    acknowledged_at: Mapped[str | None] = mapped_column(String(32))


class SOSRecipient(Base):
    __tablename__ = "sos_recipients"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    sos_id: Mapped[str] = mapped_column(ForeignKey("sos_alerts.id", ondelete="CASCADE"), index=True)
    contact_id: Mapped[str | None] = mapped_column(ForeignKey("contacts.id", ondelete="SET NULL"))
    display_name: Mapped[str] = mapped_column(String(100))
    delivery: Mapped[str] = mapped_column(String(12), default="simulated")


class LocationSharingSession(Base):
    __tablename__ = "location_shares"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    owner: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    recipient: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"))
    digest: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[int]
    revoked: Mapped[bool] = mapped_column(default=False)
    consent_at: Mapped[str] = mapped_column(String(32), default=now)


class LocationUpdate(Base):
    __tablename__ = "location_updates"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    sos_id: Mapped[str | None] = mapped_column(ForeignKey("sos_alerts.id", ondelete="CASCADE"), index=True)
    share_id: Mapped[str | None] = mapped_column(ForeignKey("location_shares.id", ondelete="CASCADE"), index=True)
    latitude: Mapped[float]
    longitude: Mapped[float]
    accuracy: Mapped[float]
    captured_at: Mapped[str] = mapped_column(String(32))
    received_at: Mapped[str] = mapped_column(String(32), default=now)


class BlobDeletion(Base):
    __tablename__ = "blob_deletions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)


class AIJob(Base):
    __tablename__ = "ai_jobs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uuid)
    owner: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(12))
    status: Mapped[str] = mapped_column(String(12), default="queued")
    encrypted_result: Mapped[str | None] = mapped_column(Text)
    error: Mapped[str | None] = mapped_column(String(160))
    created_at: Mapped[str] = mapped_column(String(32), default=now)
