import argparse
import getpass
import os
from pathlib import Path
import secrets

from cryptography.fernet import Fernet


def initialize():
    target = Path(".env")
    (Path(".runtime")).mkdir(exist_ok=True, mode=0o700)
    if target.exists():
        return
    example = Path(".env.example").read_text(encoding="utf-8")
    config = example.replace("JWT_SECRET=\n", f"JWT_SECRET={secrets.token_urlsafe(48)}\n").replace("EVIDENCE_ENCRYPTION_KEY=\n", f"EVIDENCE_ENCRYPTION_KEY={Fernet.generate_key().decode()}\n")
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write(config)
    print("Created local .env with generated secrets.")


def seed():
    from sqlalchemy import select
    from sqlalchemy.orm import Session
    from app.core.config import Settings
    from app.db.models import Department, Report, User, UserPreferences
    from app.db.session import database
    from app.repositories.reports import timeline
    from app.security.auth import passwords

    settings = Settings()
    if settings.app_env != "development":
        raise SystemExit("Seed data is available only in development.")
    password = os.environ.get("NAMMASAFE_SEED_PASSWORD") or getpass.getpass("Choose a password for the synthetic development accounts: ")
    if len(password) < 10 or len(password) > 128:
        raise SystemExit("Use a password between 10 and 128 characters.")
    with Session(database(settings.database_url)) as db:
        departments = {}
        for label in ("Road maintenance", "Street lighting", "Sanitation", "Safety review team"):
            row = db.scalar(select(Department).where(Department.name == label))
            if not row:
                row = Department(name=label)
                db.add(row)
            departments[label] = row
        db.flush()
        users = {}
        for role, label in (("administrator", "Demo Administrator"), ("reviewer", "Demo Reviewer"), ("officer", "Demo Department Officer"), ("citizen", "Asha Rao")):
            address = f"{role}@example.test"
            row = db.scalar(select(User).where(User.email == address))
            if not row:
                row = User(name=label, email=address, role=role, verified=True, password_hash=passwords.hash(password), department_id=departments["Street lighting"].id if role == "officer" else None)
                db.add(row)
                db.flush()
                db.add(UserPreferences(user_id=row.id))
            elif getattr(row, "role") != role:
                raise SystemExit("A seed account address is already in use by a different role.")
            users[role] = row
        examples = [
            ("NS-SF-DEMO01", "safety", "Unwanted messages", "Cyber harassment", "Synthetic repeated messages received over several days.", "Indiranagar, Bengaluru", True),
            ("NS-CV-DEMO01", "civic", "Streetlight out near bus stop", "Broken streetlights", "Synthetic report of a streetlight that has been off for several nights.", "12th Main Road, Bengaluru", False),
        ]
        for reference, kind, title, category, description, location, confidential in examples:
            if db.scalar(select(Report.id).where(Report.reference == reference)):
                continue
            row = Report(reference=reference, owner=users["citizen"].id, kind=kind, title=title, category=category, description=description, priority="Medium", location=location, confidential=confidential, assigned_to=users["reviewer"].id if confidential else None)
            db.add(row)
            db.flush()
            timeline(db, row, "Synthetic demonstration report received.")
        db.commit()
    print("Synthetic Bengaluru data is available. Existing passwords were preserved.")


def cleanup():
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import delete, select
    from sqlalchemy.orm import Session
    from app.api.v1.routes.citizen import drain_deletions, queue_blob_delete
    from app.core.config import Settings
    from app.db.models import AIJob, BlobDeletion, Evidence, LocationUpdate
    from app.db.session import database
    from app.services.storage import EncryptedStorage

    settings = Settings()
    storage = EncryptedStorage(settings.evidence_storage_path, settings.evidence_encryption_key)
    with Session(database(settings.database_url)) as db:
        now = datetime.now(timezone.utc)
        evidence_ids = db.scalars(select(Evidence.id).where(Evidence.added_at < (now - timedelta(days=90)).isoformat(timespec="milliseconds"))).all()
        jobs = db.scalars(select(AIJob.id).where(AIJob.created_at < (now - timedelta(days=1)).isoformat(timespec="milliseconds"))).all()
        for identifier in [*evidence_ids, *jobs]:
            queue_blob_delete(db, identifier)
        db.execute(delete(Evidence).where(Evidence.id.in_(evidence_ids)))
        db.execute(delete(AIJob).where(AIJob.id.in_(jobs)))
        db.execute(delete(LocationUpdate).where(LocationUpdate.received_at < (now - timedelta(days=1)).isoformat(timespec="milliseconds")))
        db.commit()
        drain_deletions(db, storage, db.scalars(select(BlobDeletion.id)).all())
    print("Retention cleanup ran.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Manage the local NammaSafe demonstration")
    parser.add_argument("command", choices=["init", "seed", "cleanup"])
    {"init": initialize, "seed": seed, "cleanup": cleanup}[parser.parse_args().command]()

