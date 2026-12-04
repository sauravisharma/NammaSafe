import hashlib
import time
from collections import OrderedDict, deque
from threading import Lock
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db.models import RefreshSession, User
from app.db.session import session

Db = Annotated[Session, Depends(session)]
authorization = HTTPBearer(auto_error=False)
passwords = PasswordHasher()
dummy_hash = passwords.hash("unused account verification")


def digest(value: str):
    return hashlib.sha256(value.encode()).hexdigest()


def valid_password(stored: str, given: str):
    try:
        return passwords.verify(stored, given)
    except (InvalidHashError, VerificationError):
        return False


def encode_access(request: Request, user: User, sid: str):
    settings = request.app.state.settings
    issued = int(time.time())
    return jwt.encode(
        {"sub": user.id, "sid": sid, "iat": issued, "exp": issued + settings.access_token_expire_minutes * 60, "iss": "nammasafe", "aud": "nammasafe-api"},
        settings.jwt_secret, algorithm="HS256",
    )


def authenticated(request: Request, db: Db, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(authorization)]):
    invalid = HTTPException(401, "Sign in to continue.", headers={"WWW-Authenticate": "Bearer"})
    if not credentials:
        raise invalid
    try:
        claims = jwt.decode(credentials.credentials, request.app.state.settings.jwt_secret, algorithms=["HS256"], issuer="nammasafe", audience="nammasafe-api", options={"require": ["sub", "sid", "exp", "iat"]})
    except jwt.InvalidTokenError:
        raise invalid from None
    login = db.get(RefreshSession, claims["sid"])
    if not login or login.revoked or login.expires <= time.time() or login.user_id != claims["sub"]:
        raise invalid
    user = db.get(User, login.user_id)
    if not user or not user.verified:
        raise invalid
    return user


CurrentUser = Annotated[User, Depends(authenticated)]


def citizen(user: CurrentUser):
    if user.role != "citizen":
        raise HTTPException(403, "A citizen account is required.")
    return user


Citizen = Annotated[User, Depends(citizen)]


def reviewer(user: CurrentUser):
    if user.role not in {"reviewer", "officer", "administrator"}:
        raise HTTPException(403, "Reviewer access is required.")
    return user


Reviewer = Annotated[User, Depends(reviewer)]


def administrator(user: CurrentUser):
    if user.role != "administrator":
        raise HTTPException(403, "Administrator access is required.")
    return user


Administrator = Annotated[User, Depends(administrator)]


class RateLimiter:
    def __init__(self):
        self.lock = Lock()
        self.attempts = OrderedDict()

    def check(self, key, limit: int, period: int = 60):
        with self.lock:
            now = time.monotonic()
            queue = self.attempts.setdefault(key, deque())
            self.attempts.move_to_end(key)
            while len(self.attempts) > 4096:
                self.attempts.popitem(last=False)
            while queue and queue[0] <= now - period:
                queue.popleft()
            if len(queue) >= limit:
                raise HTTPException(429, "Too many attempts. Try again shortly.", headers={"Retry-After": str(period)})
            queue.append(now)


def rate_limit(request: Request, action: str, subject: str = "", limit: int = 6):
    limiter = request.app.state.limiter
    ip = request.client.host if request.client else "local"
    limiter.check((action, ip), limit * 5)
    if subject:
        limiter.check((action, digest(subject)), limit)

