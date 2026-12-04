import json
import secrets
import time
from datetime import datetime, timezone
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.v1.routes.ai import grounded_suggestions
from app.core.config import ApprovedEmergencyContact
from app.db.models import AuditLog, User, LocationSharingSession, SOSRecipient
from app.main import create_app
from app.security.auth import passwords

PASSWORD = secrets.token_urlsafe(18)


def account(client, email):
    response = client.post("/api/v1/auth/register", json={"email": email, "name": "Synthetic Citizen", "password": PASSWORD})
    assert response.status_code == 201, response.json()
    assert response.json() == {"message": "Account created. You can sign in."}
    client.cookies.clear()
    return login(client, email)


def login(client, email):
    response = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.json()
    return {"Authorization": "Bearer " + response.json()["accessToken"]}


def privileged(app, client, role):
    email = role + "@example.test"
    with Session(app.state.engine) as db:
        from app.db.models import UserPreferences
        user = User(email=email, name=role.title(), role=role, verified=True, password_hash=passwords.hash(PASSWORD))
        db.add(user)
        db.flush()
        db.add(UserPreferences(user_id=user.id))
        db.commit()
    client.cookies.clear()
    return login(client, email)


def submit(client, token, kind="safety", confidential=True, files=None):
    report = {"kind": kind, "title": "Synthetic report", "category": "Harassment" if kind == "safety" else "Potholes", "description": "Synthetic example for test", "location": "Bengaluru", "priority": "Medium", "confidential": confidential, "consent": True}
    path = "/api/v1/incidents" if kind == "safety" else "/api/v1/civic-complaints"
    result = client.post(path, headers=token, files=[("report", (None, json.dumps(report))), *(files or [])])
    assert result.status_code == 201, result.json()
    return result.json()


def test_authentication_rotation_expiration_and_roles(service):
    app, client = service
    email = "registration@example.test"
    data = {"email": email, "name": "Citizen", "password": PASSWORD, "role": "administrator"}
    assert client.post("/api/v1/auth/register", json=data).status_code == 422
    headers = account(client, email)
    cookie = client.cookies.get("nammasafe_refresh")
    assert client.post("/api/v1/auth/refresh", headers={"Origin": "https://unexpected.example"}).status_code == 403
    response = client.post("/api/v1/auth/refresh")
    assert response.status_code == 200
    assert client.cookies.get("nammasafe_refresh") != cookie
    with TestClient(app) as second:
        assert second.post("/api/v1/auth/refresh", headers={"Cookie": "nammasafe_refresh=" + cookie}).status_code == 401
    assert client.get("/api/v1/admin/reports", headers=headers).status_code == 403
    token = headers["Authorization"].split()[1]
    secret = app.state.settings.jwt_secret
    claims = jwt.decode(token, secret, algorithms=["HS256"], audience="nammasafe-api")
    claims["exp"] = int(time.time()) - 1
    expired = jwt.encode(claims, secret, algorithm="HS256")
    assert client.get("/api/v1/users/me", headers={"Authorization": "Bearer " + expired}).status_code == 401
    with Session(app.state.engine) as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user.password_hash.startswith("$argon2id$") and PASSWORD not in user.password_hash
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401


def test_confidential_report_evidence_and_reviewer_timeline(service):
    app, client = service
    citizen = account(client, "citizen-a@example.test")
    files = [("files", ("../synthetic.txt", b"Synthetic incident evidence", "text/plain"))]
    report = submit(client, citizen, files=files)
    reference = report["id"]
    attachment = report["attachments"][0]
    assert attachment["name"] == "synthetic.txt"
    evidence = "/api/v1/evidence/" + attachment["id"]
    blob = app.state.storage.path(attachment["id"]).read_bytes()
    assert b"Synthetic incident evidence" not in blob
    other = account(client, "citizen-b@example.test")
    assert client.get("/api/v1/incidents/" + reference, headers=other).status_code == 404
    assert client.get(evidence + "/download", headers=other).status_code == 404
    reviewer = privileged(app, client, "reviewer")
    admin = privileged(app, client, "administrator")
    assert client.get("/api/v1/admin/reports/" + reference, headers=reviewer).status_code == 404
    assert client.get(evidence + "/download", headers=reviewer).status_code == 404
    reviewers = client.get("/api/v1/admin/reviewers", headers=admin).json()
    reviewer_id = next(item["id"] for item in reviewers if item["name"] == "Reviewer")
    assigned = client.post("/api/v1/admin/reports/" + reference + "/assign", headers=admin, json={"assigneeId": reviewer_id, "reason": "Synthetic assignment"})
    assert assigned.status_code == 200, assigned.json()
    payload = client.get(evidence + "/download", headers=admin)
    assert payload.content == b"Synthetic incident evidence"
    assert payload.headers["cache-control"] == "no-store"
    assert client.post("/api/v1/admin/reports/" + reference + "/status", headers=admin, json={"status": "Submitted", "reason": "Invalid transition"}).status_code == 409
    assert client.post("/api/v1/admin/reports/" + reference + "/status", headers=admin, json={"status": "In Progress", "reason": "Citizen update"}).status_code == 200
    assert client.post("/api/v1/admin/reports/" + reference + "/notes", headers=admin, json={"note": "Internal only"}).status_code == 204
    # A fresh session avoids the same-device login revocation of the test client's cookie.
    with TestClient(app) as citizen_client:
        citizen = login(citizen_client, "citizen-a@example.test")
        detail = citizen_client.get("/api/v1/incidents/" + reference, headers=citizen).json()
        assert detail["status"] == "In Progress"
        assert detail["timeline"][-1]["note"] == "Citizen update"
        assert "Internal only" not in json.dumps(detail)
        notices = citizen_client.get("/api/v1/notifications", headers=citizen).json()
        assert notices[0]["sensitive"] and not notices[0]["read"]
        assert citizen_client.post("/api/v1/notifications/read-all", headers=citizen).status_code == 204
        assert all(row["read"] for row in citizen_client.get("/api/v1/notifications", headers=citizen).json())
    with Session(app.state.engine) as db:
        actions = set(db.scalars(select(AuditLog.action)))
        assert {"report.assign", "report.status", "report.note", "evidence.download"} <= actions


def test_civic_persistence_and_invalid_upload(service):
    app, client = service
    citizen = account(client, "civic-citizen@example.test")
    result = client.post("/api/v1/evidence", headers=citizen, files={"files": ("fake.png", b"Wrong signature", "image/png")})
    assert result.status_code == 415
    reference = submit(client, citizen, "civic", False)["id"]
    admin = privileged(app, client, "administrator")
    department = client.post("/api/v1/admin/departments", headers=admin, json={"name": "City Works"}).json()
    assert client.post("/api/v1/admin/reports/" + reference + "/assign", headers=admin, json={"departmentId": department["id"], "reason": "Assign to works team"}).status_code == 200
    assert client.get("/api/v1/admin/analytics", headers=admin).json()["civic"] == 1
    with TestClient(create_app(app.state.settings)) as restarted:
        token = login(restarted, "civic-citizen@example.test")
        row = restarted.get("/api/v1/civic-complaints/" + reference, headers=token).json()
        assert row["department"] == "City Works" and row["status"] == "Assigned"


def test_sos_duplicate_and_share_expiry(service):
    app, client = service
    token = account(client, "sos@example.test")
    contact = client.post("/api/v1/contacts", headers=token, json={"name": "Synthetic Contact", "phone": "+910000000000", "relationship": "Friend"}).json()
    contact_id = contact["id"]
    body = {"requestId": str(uuid4()), "recipients": [contact_id]}
    assert client.post("/api/v1/sos/activate", headers=token, json=body).status_code == 422
    assert client.post("/api/v1/contacts/" + contact_id + "/verify", headers=token).json()["verified"]
    created = client.post("/api/v1/sos/activate", headers=token, json=body).json()
    assert created["deliveryStatus"] == "simulated" and created["recipients"] == ["Synthetic Contact"]
    duplicate = client.post("/api/v1/sos/activate", headers=token, json={"requestId": str(uuid4()), "recipients": []}).json()
    assert duplicate["id"] == created["id"]
    with TestClient(app) as monitor:
        admin = privileged(app, monitor, "administrator")
        listed = monitor.get("/api/v1/admin/sos", headers=admin).json()
        assert listed[0]["id"] == created["id"] and not listed[0]["recipients"]
    assert client.post("/api/v1/sos/" + created["id"] + "/end", headers=token).json()["status"] == "ended"
    assert client.get("/api/v1/sos/active", headers=token).json()["status"] == "ended"
    share = client.post("/api/v1/location-shares", headers=token, json={"recipient": contact_id, "minutes": 15, "consent": True}).json()
    coordinates = {"latitude": 12.97, "longitude": 77.59, "accuracy": 25, "capturedAt": datetime.now(timezone.utc).isoformat()}
    path = "/api/v1/location-shares/" + share["id"]
    assert client.post(path + "/location", headers=token, json=coordinates).status_code == 204
    access = {"token": share["token"]}
    assert client.post("/api/v1/location-shares/public", json=access).json()["location"]["latitude"] == 12.97
    with Session(app.state.engine) as db:
        db.execute(update(LocationSharingSession).where(LocationSharingSession.id == share["id"]).values(expires_at=int(time.time()) - 1))
        db.commit()
    assert client.post("/api/v1/location-shares/public", json=access).status_code == 404
    another = client.post("/api/v1/location-shares", headers=token, json={"recipient": contact_id, "minutes": 15, "consent": True}).json()
    assert client.post("/api/v1/location-shares/" + another["id"] + "/end", headers=token).status_code == 204
    assert client.post("/api/v1/location-shares/public", json={"token": another["token"]}).status_code == 404


def test_gesture_sos_approval_deduplication_and_location_access(service):
    app, client = service
    owner = account(client, "gesture@example.test")
    stranger = account(client, "gesture-other@example.test")

    def contact(name, phone):
        response = client.post("/api/v1/contacts", headers=owner, json={"name": name, "phone": phone, "relationship": "Friend"})
        assert response.status_code == 201
        return response.json()["id"]

    trusted = contact("Trusted recipient", "+12025550105")
    duplicate = contact("Duplicate number", "12025550105")
    body = {"gesture": True, "requestId": str(uuid4()), "recipients": [trusted, duplicate]}
    activate = "/api/v1/sos/activate"
    assert client.post(activate, headers=owner, json=body).status_code == 422
    app.state.settings.approved_emergency_contacts = [
        ApprovedEmergencyContact(id="hostel", name="Approved hostel", kind="hostel", phone="+12025550136"),
    ]
    assert client.get("/api/v1/sos/approved-contacts", headers=owner).json() == [
        {"id": "hostel", "name": "Approved hostel", "kind": "hostel"},
    ]
    assert client.post(activate, headers=owner, json=body).status_code == 422
    for identifier in (trusted, duplicate):
        assert client.post(f"/api/v1/contacts/{identifier}/verify", headers=owner).json()["verified"]

    response = client.post(activate, headers=owner, json=body)
    assert response.status_code == 201
    alert = response.json()
    assert alert["gesture"] and alert["deliveryStatus"] == "simulated"
    assert len(alert["recipients"]) == 2 and "Approved hostel" in alert["recipients"]
    assert client.post(activate, headers=owner, json=body).json()["id"] == alert["id"]
    assert client.post(activate, headers=owner, json={**body, "requestId": str(uuid4())}).json()["id"] == alert["id"]
    with Session(app.state.engine) as db:
        assert len(db.scalars(select(SOSRecipient).where(SOSRecipient.sos_id == alert["id"])).all()) == 2

    path = "/api/v1/sos/" + alert["id"]
    links_path = path + "/recipient-links"
    public = "/api/v1/location-shares/public"
    assert client.get(links_path, headers=stranger).status_code == 404
    links = client.get(links_path, headers=owner).json()
    assert len({link["token"] for link in links}) == 2
    assert client.post(public, json={"token": links[0]["token"]}).json() == {"location": None}
    tampered = links[0]["token"][:-1] + ("A" if links[0]["token"][-1] != "A" else "B")
    assert client.post(public, json={"token": tampered}).status_code == 404
    position = {"latitude": 12.97, "longitude": 77.59, "accuracy": 20, "capturedAt": datetime.now(timezone.utc).isoformat()}
    assert client.post(path + "/location", headers=stranger, json=position).status_code == 404
    assert client.post(path + "/location", headers=owner, json=position).status_code == 204
    for link in links:
        assert client.post(public, json={"token": link["token"]}).json()["location"]["latitude"] == 12.97
    app.state.settings.approved_emergency_contacts = []
    institution = next(link for link in links if link["name"] == "Approved hostel")
    assert client.post(public, json={"token": institution["token"]}).status_code == 404
    assert client.post(path + "/end", headers=owner).json()["status"] == "ended"
    assert client.get(links_path, headers=owner).status_code == 404
    assert client.post(path + "/location", headers=owner, json=position).status_code == 409
    for link in links:
        assert client.post(public, json={"token": link["token"]}).status_code == 404


def test_ai_grounding_validation_and_disabled_provider(service):
    _, client = service
    token = account(client, "voice@example.test")
    original = "I saw an unsafe footpath in Bengaluru."
    suggestions = {"translated_text": None, "summary": "A footpath concern", "suggested_category": "Unsafe public environment", "suggested_incident_time": "9 AM", "suggested_location": "Bengaluru", "suggested_urgency": None, "missing_information": ["date"], "needs_human_review": True}
    result = grounded_suggestions(json.dumps(suggestions), original)
    assert not result.suggested_incident_time and result.suggested_location == "Bengaluru"
    with pytest.raises(ValueError):
        grounded_suggestions(json.dumps({**suggestions, "needs_human_review": False}), original)
    result = client.post("/api/v1/ai/analyze-report", headers=token, json={"transcript": original, "language": "en", "consent": True})
    assert result.status_code == 503
    result = client.post("/api/v1/voice/transcribe", headers=token, data={"language": "en", "consent": "false"}, files={"audio": ("sample.wav", b"RIFF0000WAVE", "audio/wav")})
    assert result.status_code == 422


def test_password_reset_revokes_and_deletion_removes_blobs(service):
    app, client = service
    email = "delete@example.test"
    token = account(client, email)
    uploaded = client.post("/api/v1/evidence", headers=token, files={"files": ("data.txt", b"Synthetic text", "text/plain")}).json()[0]
    file = app.state.storage.path(uploaded["id"])
    code = client.post("/api/v1/auth/forgot-password", json={"email": email}).json()["developmentCode"]
    next_password = secrets.token_urlsafe(18)
    assert client.post("/api/v1/auth/reset-password", json={"email": email, "password": next_password, "code": code}).status_code == 200
    assert client.get("/api/v1/users/me", headers=token).status_code == 401
    auth = client.post("/api/v1/auth/login", json={"email": email, "password": next_password}).json()
    token = {"Authorization": "Bearer " + auth["accessToken"]}
    assert client.request("DELETE", "/api/v1/users/me", headers=token, json={"confirmation": "DELETE", "password": next_password}).status_code == 204
    assert not file.exists()
    assert client.get("/api/v1/users/me", headers=token).status_code == 401



def test_profile_preferences_and_contacts_survive_restart(service):
    app, client = service
    email = "profile@example.test"
    token = account(client, email)
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {
        "status": "ready", "database": "ready", "delivery": "simulated", "ai": "disabled",
    }
    profile = client.patch("/api/v1/users/me", headers=token, json={"name": "Updated Citizen", "phone": "+910000000001"})
    assert profile.status_code == 200 and profile.json()["name"] == "Updated Citizen"
    preferences = client.patch("/api/v1/users/preferences", headers=token, json={"theme": "dark", "language": "kn", "privatePreviews": False})
    assert preferences.status_code == 200
    assert preferences.json() == {"theme": "dark", "language": "kn", "privatePreviews": False}
    contact = client.post("/api/v1/contacts", headers=token, json={"name": "Synthetic Contact", "phone": "+910000000002", "relationship": "Friend"})
    assert contact.status_code == 201 and contact.json()["primary"]
    identifier = contact.json()["id"]
    path = "/api/v1/contacts/" + identifier
    assert client.post(path + "/verify", headers=token).json()["verified"]
    changed = client.patch(path, headers=token, json={"phone": "+910000000003", "relationship": "Colleague"})
    assert changed.status_code == 200 and not changed.json()["verified"]

    with TestClient(create_app(app.state.settings)) as restarted:
        owner = login(restarted, email)
        assert restarted.get("/api/v1/users/me", headers=owner).json()["phone"] == "+910000000001"
        assert restarted.get("/api/v1/users/preferences", headers=owner).json() == preferences.json()
        assert restarted.get("/api/v1/contacts", headers=owner).json() == [changed.json()]
        outsider = account(restarted, "profile-outsider@example.test")
        assert restarted.patch(path, headers=outsider, json={"name": "Unauthorized"}).status_code == 404
        assert restarted.delete(path, headers=outsider).status_code == 404
        assert restarted.delete(path, headers=owner).status_code == 204
        assert restarted.get("/api/v1/contacts", headers=owner).json() == []


def test_pending_legacy_signup_can_sign_in_with_password(service):
    from app.db.models import AccountCode, UserPreferences

    app, client = service
    with Session(app.state.engine) as db:
        for role in ("citizen", "reviewer"):
            user = User(
                email=role + "-legacy@example.test", name="Legacy Account",
                role=role, verified=False, password_hash=passwords.hash(PASSWORD),
            )
            db.add(user)
            db.flush()
            db.add(UserPreferences(user_id=user.id))
            db.add(AccountCode(user_id=user.id, purpose="verification", digest="0" * 64, expires=0))
        db.commit()
    assert client.post("/api/v1/auth/login", json={"email": "citizen-legacy@example.test", "password": "incorrect"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "reviewer-legacy@example.test", "password": PASSWORD}).status_code == 403
    assert login(client, "citizen-legacy@example.test")
    with Session(app.state.engine) as db:
        citizen = db.scalar(select(User).where(User.email == "citizen-legacy@example.test"))
        assert citizen.verified
        assert db.get(AccountCode, (citizen.id, "verification")) is None
