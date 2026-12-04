import hmac
import secrets
import time
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError

from app.db.models import AccountCode, RefreshSession, User, UserPreferences
from app.security.auth import CurrentUser, Db, digest, dummy_hash, encode_access, passwords, rate_limit, valid_password

router = APIRouter()
COOKIE = "nammasafe_refresh"
COOKIE_PATH = "/api/v1/auth"
ShortName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Password = Annotated[str, Field(min_length=10, max_length=128)]


class EmailInput(BaseModel):
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

    @field_validator("email", mode="before")
    @classmethod
    def normalize(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class Login(EmailInput):
    password: str = Field(min_length=1, max_length=128)


class Registration(EmailInput):
    model_config = ConfigDict(extra="forbid")
    name: ShortName
    password: Password


class Verify(EmailInput):
    code: str = Field(pattern=r"^\d{6}$")


class Reset(Verify):
    password: Password


class ProfilePatch(BaseModel):
    name: ShortName
    phone: str = Field(max_length=24, pattern=r"^[+0-9 ()-]*$")


class PreferencesPatch(BaseModel):
    theme: Literal["light", "dark"] | None = None
    language: Literal["en", "kn", "hi"] | None = None
    privatePreviews: bool | None = None


def profile(db, user):
    preferences = db.get(UserPreferences, user.id)
    return {"id": user.id, "email": user.email, "name": user.name, "phone": user.phone, "role": user.role, "language": preferences.language if preferences else "en"}


def preferences_view(preferences):
    return {"theme": preferences.theme, "language": preferences.language, "privatePreviews": preferences.private_previews}


def safe_origin(request: Request):
    origin = request.headers.get("origin")
    if origin and origin not in request.app.state.settings.cors_origins:
        raise HTTPException(403, "Origin not allowed.")


def is_native(request):
    if request.headers.get("X-NammaSafe-Native") != "android":
        return False
    if request.headers.get("origin") != "https://localhost":
        raise HTTPException(403, "Native API requests need the Android app origin.")
    return True


def refresh_value(request):
    return request.headers.get("X-NammaSafe-Refresh") if is_native(request) else request.cookies.get(COOKIE)


def session_response(request, response, token, expires, data):
    if is_native(request):
        return {**data, "refreshToken": token}
    set_cookie(request, response, token, expires)
    return data


def set_cookie(request, response, token, expires):
    response.set_cookie(COOKIE, token, max_age=max(0, expires - int(time.time())), httponly=True, secure=request.url.scheme == "https", samesite="strict", path=COOKIE_PATH)


def find_user(db, email):
    return db.scalar(select(User).where(User.email == email))


def code_digest(request, user_id, purpose, code):
    secret = request.app.state.settings.jwt_secret
    return hmac.new(secret.encode(), f"{user_id}:{purpose}:{code}".encode(), "sha256").hexdigest()


def issue_code(request, db, user, purpose):
    code = f"{secrets.randbelow(1_000_000):06d}"
    record = db.get(AccountCode, (user.id, purpose))
    if not record:
        record = AccountCode(user_id=user.id, purpose=purpose, digest="", expires=0)
        db.add(record)
    record.digest = code_digest(request, user.id, purpose, code)
    record.expires = int(time.time()) + 600
    return code


def consume_code(request, db, user, code, purpose):
    if not user:
        raise HTTPException(400, "The code is invalid or expired.")
    result = db.execute(delete(AccountCode).where(AccountCode.user_id == user.id, AccountCode.purpose == purpose, AccountCode.expires > int(time.time()), AccountCode.digest == code_digest(request, user.id, purpose, code)))
    if not result.rowcount:
        raise HTTPException(400, "The code is invalid or expired.")


@router.post("/auth/register", status_code=201)
def register(body: Registration, request: Request, db: Db):
    safe_origin(request)
    rate_limit(request, "register", body.email)
    if find_user(db, body.email):
        raise HTTPException(409, "An account already exists for this email.")
    user = User(email=body.email, name=body.name, password_hash=passwords.hash(body.password), role="citizen", verified=True)
    db.add(user)
    try:
        db.flush()
        db.add(UserPreferences(user_id=user.id, theme="dark"))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account already exists for this email.") from None
    return {"message": "Account created. You can sign in."}


@router.post("/auth/login")
def login(body: Login, request: Request, response: Response, db: Db):
    safe_origin(request)
    rate_limit(request, "login", body.email)
    user = find_user(db, body.email)
    verified = valid_password(user.password_hash if user else dummy_hash, body.password)
    if not user or not verified:
        raise HTTPException(401, "Email or password is incorrect.")
    if not user.verified:
        # Older local citizen accounts may still be waiting for a signup code.
        pending_signup = db.get(AccountCode, (user.id, "verification")) if user.role == "citizen" else None
        if not pending_signup:
            raise HTTPException(403, "This account is inactive.")
        user.verified = True
        db.delete(pending_signup)
    prior = refresh_value(request)
    if prior:
        db.execute(update(RefreshSession).where(RefreshSession.digest == digest(prior)).values(revoked=True))
    token = secrets.token_urlsafe(48)
    expires = int(time.time()) + request.app.state.settings.refresh_token_expire_days * 86400
    login_session = RefreshSession(user_id=user.id, digest=digest(token), expires=expires)
    db.add(login_session)
    db.commit()
    return session_response(request, response, token, expires, {"accessToken": encode_access(request, user, login_session.id), "user": profile(db, user)})


@router.post("/auth/refresh")
def refresh(request: Request, response: Response, db: Db):
    safe_origin(request)
    rate_limit(request, "refresh", limit=30)
    prior = refresh_value(request)
    if not prior:
        raise HTTPException(401, "Sign in to continue.")
    token = secrets.token_urlsafe(48)
    row = db.execute(update(RefreshSession).where(RefreshSession.digest == digest(prior), RefreshSession.revoked.is_(False), RefreshSession.expires > int(time.time())).values(digest=digest(token)).returning(RefreshSession.id, RefreshSession.user_id, RefreshSession.expires)).one_or_none()
    if not row:
        raise HTTPException(401, "Sign in to continue.")
    user = db.get(User, row.user_id)
    if not user or not user.verified:
        raise HTTPException(401, "Sign in to continue.")
    db.commit()
    return session_response(request, response, token, row.expires, {"accessToken": encode_access(request, user, row.id)})


@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, db: Db):
    safe_origin(request)
    token = refresh_value(request)
    if token:
        db.execute(update(RefreshSession).where(RefreshSession.digest == digest(token)).values(revoked=True))
        db.commit()
    response.delete_cookie(COOKIE, path=COOKIE_PATH)


@router.post("/auth/forgot-password")
def forgot(body: EmailInput, request: Request, db: Db):
    safe_origin(request)
    rate_limit(request, "reset-request", body.email)
    user = find_user(db, body.email)
    message = {"message": "If a verified account exists, a reset request was prepared."}
    if user and user.verified:
        message["developmentCode"] = issue_code(request, db, user, "reset")
        db.commit()
    return message


@router.post("/auth/reset-password")
def reset(body: Reset, request: Request, db: Db):
    safe_origin(request)
    rate_limit(request, "reset", body.email)
    user = find_user(db, body.email)
    consume_code(request, db, user, body.code, "reset")
    user.password_hash = passwords.hash(body.password)
    db.execute(update(RefreshSession).where(RefreshSession.user_id == user.id).values(revoked=True))
    db.commit()
    return {"message": "Password reset. Sign in with your new password."}


@router.get("/users/me")
def me(user: CurrentUser, db: Db):
    return profile(db, user)


@router.patch("/users/me")
def update_me(body: ProfilePatch, user: CurrentUser, db: Db):
    user.name, user.phone = body.name, body.phone
    db.commit()
    return profile(db, user)


@router.get("/users/preferences")
def get_preferences(user: CurrentUser, db: Db):
    return preferences_view(db.get(UserPreferences, user.id))


@router.patch("/users/preferences")
def update_preferences(body: PreferencesPatch, user: CurrentUser, db: Db):
    row = db.get(UserPreferences, user.id)
    for name, value in body.model_dump(exclude_none=True).items():
        setattr(row, "private_previews" if name == "privatePreviews" else name, value)
    db.commit()
    return preferences_view(row)

