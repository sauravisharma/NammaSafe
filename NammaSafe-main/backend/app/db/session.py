from fastapi import Request
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session


def database(url: str):
    engine = create_engine(url, pool_pre_ping=True)
    if engine.dialect.name == "sqlite":
        @event.listens_for(engine, "connect")
        def configure_sqlite(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
            connection.execute("PRAGMA busy_timeout=5000")
    return engine


def session(request: Request):
    with Session(request.app.state.engine, expire_on_commit=False) as db:
        yield db

