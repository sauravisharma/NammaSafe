import hashlib
from pathlib import Path
from typing import Protocol
from uuid import UUID

from cryptography.fernet import Fernet
from fastapi import HTTPException, UploadFile

FILE_LIMIT = 12 * 1024 * 1024
BATCH_LIMIT = 24 * 1024 * 1024


class StorageProvider(Protocol):
    def put(self, identifier: str, payload: bytes): ...
    def get(self, identifier: str) -> bytes: ...
    def delete(self, identifier: str): ...


class EncryptedStorage:
    def __init__(self, path: Path, key: str):
        self.root = path.resolve()
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.fernet = Fernet(key.encode())

    def path(self, identifier: str):
        return self.root / (UUID(identifier).hex + ".enc")

    def put(self, identifier: str, payload: bytes):
        path = self.path(identifier)
        try:
            with path.open("xb") as item:
                item.write(self.fernet.encrypt(payload))
        except FileExistsError:
            raise
        except OSError:
            path.unlink(missing_ok=True)
            raise

    def get(self, identifier: str):
        return self.fernet.decrypt(self.path(identifier).read_bytes())

    def delete(self, identifier: str):
        self.path(identifier).unlink(missing_ok=True)


def file_signature(payload: bytes, media: str):
    starts = payload.startswith
    if media == "image/png":
        return starts(b"\x89PNG\r\n\x1a\n")
    if media == "image/jpeg":
        return starts(b"\xff\xd8\xff")
    if media == "image/gif":
        return starts((b"GIF89a", b"GIF87a"))
    if media == "image/webp":
        return starts(b"RIFF") and payload[8:12] == b"WEBP"
    if media == "application/pdf":
        return starts(b"%PDF-")
    if media in {"audio/webm", "video/webm"}:
        return starts(b"\x1a\x45\xdf\xa3")
    if media in {"audio/mp4", "video/mp4", "audio/x-m4a"}:
        return payload[4:8] == b"ftyp"
    if media in {"audio/wav", "audio/x-wav"}:
        return starts(b"RIFF") and payload[8:12] == b"WAVE"
    if media == "audio/ogg":
        return starts(b"OggS")
    if media == "audio/mpeg":
        return starts(b"ID3") or len(payload) > 2 and payload[0] == 0xFF and payload[1] & 0xE0 == 0xE0
    if media == "text/plain":
        try:
            return all(char.isprintable() or char in "\r\n\t" for char in payload.decode("utf-8"))
        except UnicodeDecodeError:
            return False
    return False


def read_upload(item: UploadFile, limit=FILE_LIMIT):
    media = (item.content_type or "").split(";", 1)[0].lower()
    payload = item.file.read(limit + 1)
    if len(payload) > limit:
        raise HTTPException(413, "The attachment exceeds the maximum file size.")
    if not payload or not file_signature(payload, media):
        raise HTTPException(415, "The attachment type is unsupported or does not match its file contents.")
    return payload, media


def validate_uploads(files, images_only=False):
    if len(files) > 5:
        raise HTTPException(413, "Upload at most five files at a time.")
    total = 0
    validated = []
    for item in files:
        payload, media = read_upload(item)
        total += len(payload)
        if total > BATCH_LIMIT:
            raise HTTPException(413, "The combined attachments are too large.")
        if images_only and not media.startswith("image/"):
            raise HTTPException(415, "Civic reports accept photos only.")
        name = (item.filename or "attachment").replace("\\", "/").rsplit("/", 1)[-1]
        name = "".join(char for char in name if char.isprintable()).strip()[:200] or "attachment"
        validated.append((name, media, payload, hashlib.sha256(payload).hexdigest()))
    return validated

