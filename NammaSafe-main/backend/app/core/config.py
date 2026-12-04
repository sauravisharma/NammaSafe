from pathlib import Path
from typing import Literal

from cryptography.fernet import Fernet
from pydantic import BaseModel, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class ApprovedEmergencyContact(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]{1,40}$")
    name: str = Field(min_length=1, max_length=100)
    kind: Literal["college", "hostel"]
    phone: str = Field(pattern=r"^\+[1-9][0-9]{7,14}$")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test"] = "development"
    demo_mode: bool = True
    database_url: str = "sqlite:///./.runtime/nammasafe.sqlite3"
    jwt_secret: str = Field(min_length=43)
    access_token_expire_minutes: int = Field(10, gt=0, le=30)
    refresh_token_expire_days: int = Field(7, gt=0, le=30)
    cors_origins: list[str] = ["http://localhost:8080", "http://localhost:5173", "http://127.0.0.1:8080", "http://127.0.0.1:5173"]
    evidence_storage_path: Path = Path(".runtime/evidence")
    evidence_encryption_key: str
    ai_provider: Literal["disabled", "local"] = "disabled"
    whisper_model: str = ""
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = ""
    notification_provider: Literal["development"] = "development"
    sms_provider: Literal["disabled"] = "disabled"
    approved_emergency_contacts: list[ApprovedEmergencyContact] = Field(default_factory=list, max_length=25)

    @model_validator(mode="after")
    def validate_local_settings(self):
        Fernet(self.evidence_encryption_key.encode())
        if not self.demo_mode:
            raise ValueError("This build supports demonstration delivery only.")
        if "*" in self.cors_origins:
            raise ValueError("Credentialed CORS requires explicit origins.")
        approved = self.approved_emergency_contacts
        if len({contact.id for contact in approved}) != len(approved) or len({contact.phone for contact in approved}) != len(approved):
            raise ValueError("Approved emergency contacts must have unique IDs and phone numbers.")
        return self

