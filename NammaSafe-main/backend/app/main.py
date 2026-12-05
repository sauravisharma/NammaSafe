from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api.v1.routes import auth, reports, citizen, emergency, ai
from app.core.config import Settings
from app.db.session import database
from app.security.auth import RateLimiter
from app.services.storage import EncryptedStorage


def create_app(settings: Settings | None = None):
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app):
        yield
        app.state.engine.dispose()

    app = FastAPI(title="NammaSafe", version="1.0.0", lifespan=lifespan,telemetry={"logs":False})
    app.state.settings = settings
    app.state.engine = database(settings.database_url)
    app.state.limiter = RateLimiter()
    app.state.storage = EncryptedStorage(settings.evidence_storage_path, settings.evidence_encryption_key)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True, allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type", "X-NammaSafe-Native", "X-NammaSafe-Refresh"])

    @app.middleware("http")
    async def private_responses(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request, _exc):
        return JSONResponse({"detail": "Check the information you entered and try again."}, status_code=422)

    @app.get("/health")
    def health():
        try:
            with app.state.engine.connect() as connection:
                connection.execute(text("SELECT 1 FROM roles LIMIT 1"))
            return {"status": "ready", "database": "ready", "delivery": "simulated", "ai": "configured" if settings.ai_provider == "local" else "disabled"}
        except SQLAlchemyError:
            return JSONResponse({"status": "unavailable", "database": "unavailable"}, status_code=503)

    for group in (auth, reports, citizen, emergency, ai):
        app.include_router(group.router, prefix="/api/v1")
    return app

