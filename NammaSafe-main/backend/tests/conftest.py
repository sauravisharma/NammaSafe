import os
import secrets
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core.config import Settings
from app.main import create_app

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def app_environment(tmp_path):
    postgres = os.getenv("NAMMASAFE_TEST_DATABASE_URL")
    admin_engine = None
    schema = None
    if postgres:
        url = make_url(postgres)
        schema = "ns_test_" + secrets.token_hex(8)
        admin_engine = create_engine(url)
        with admin_engine.begin() as connection:
            connection.execute(text(f"CREATE SCHEMA {schema}"))
        url = url.update_query_dict({"options": "-csearch_path=" + schema})
        database = url.render_as_string(hide_password=False)
    else:
        database = "sqlite:///" + (tmp_path / "test.sqlite3").as_posix()
    settings = Settings(
        _env_file=None,
        app_env="test",
        database_url=database,
        jwt_secret=secrets.token_urlsafe(48),
        evidence_storage_path=tmp_path / "files",
        evidence_encryption_key=Fernet.generate_key().decode(),
    )
    migration = Config(str(ROOT / "alembic.ini"))
    migration.set_main_option("script_location", str(ROOT / "alembic"))
    migration.attributes["settings"] = settings
    try:
        command.upgrade(migration, "head")
        yield settings
    finally:
        if admin_engine:
            with admin_engine.begin() as connection:
                connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))
            admin_engine.dispose()


@pytest.fixture
def service(app_environment):
    app = create_app(app_environment)
    with TestClient(app) as client:
        yield app, client

