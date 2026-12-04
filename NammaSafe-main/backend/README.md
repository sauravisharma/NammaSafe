# NammaSafe backend

Run commands in this directory with the virtual environment from the repository root. The root startup scripts install `requirements.txt`, initialize local configuration, migrate the database and run Uvicorn. Use `python -m app.manage seed` to create synthetic accounts and example records. Use `python -m app.manage cleanup` to apply demonstration retention.

## Database

SQLite is the default for an isolated developer. Its database file lives in `.runtime/`. Its write locking differs from PostgreSQL and the SQLite fallback is intended for a single local instance.

For PostgreSQL, export a random `POSTGRES_PASSWORD`, run `docker compose up --wait` in the repository root, and set `DATABASE_URL=postgresql+psycopg://nammasafe:<url-encoded-password>@127.0.0.1:5432/nammasafe` in `backend/.env`. The PostgreSQL container binds to loopback. For a native PostgreSQL installation, use a local database and a dedicated role with schema-migration privileges for that database. On Windows use the PostgreSQL installer or WSL package manager. On macOS use your package manager. On Linux install the distribution’s PostgreSQL package. Create the role and database in `psql` using `CREATE ROLE nammasafe LOGIN;`, `\password nammasafe`, and `CREATE DATABASE nammasafe OWNER nammasafe;`. Run `python -m alembic upgrade head` after switching engines. This creates a fresh database. Moving existing data between engines requires an explicit export and import.

## Configuration

| Variable | Purpose |
| --- | --- |
| `APP_ENV`, `DEMO_MODE` | Development or test mode with simulated delivery required |
| `DATABASE_URL`, `CORS_ORIGINS` | Database connection and JSON array of allowed frontend origins |
| `JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS` | Signed access tokens and rotating server-backed refresh sessions |
| `EVIDENCE_ENCRYPTION_KEY`, `EVIDENCE_STORAGE_PATH` | Generated Fernet key and private directory for encrypted files |
| `AI_PROVIDER`, `WHISPER_MODEL` | Disabled by default, or local CPU transcription with a multilingual model directory |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Loopback Ollama server and exact installed model tag |
| `NOTIFICATION_PROVIDER`, `SMS_PROVIDER` | Simulated development delivery and disabled SMS |

## Local AI

1. Install `python -m pip install -r requirements-ai.txt`. PyAV wheels include decoding libraries for the supported audio types. Systems building PyAV from source need the FFmpeg development libraries appropriate to their OS.
2. Download a multilingual model locally, for example `python -c "from faster_whisper.utils import download_model; download_model('base', output_dir='.runtime/whisper-base')"`. A multilingual base model keeps memory use manageable for CPU demos. It can mishear short clips, especially in noisy settings.
3. Start the local Ollama service and run `ollama list`. If needed, install an instruction model suitable for your hardware, such as `ollama pull qwen2.5:1.5b`. Set `OLLAMA_MODEL` to the exact installed tag shown by `ollama list`. [Ollama model catalog](https://ollama.com/library/qwen2.5).
4. Set `AI_PROVIDER=local` and `WHISPER_MODEL=.runtime/whisper-base` in `.env` and restart the API. Entered transcripts and recordings are processed only after consent. Whisper runs inside the standalone Python backend and Ollama targets loopback. The Lovable-managed gateway configuration is separate.

Whisper tasks run in the API worker and are limited to one concurrent model operation. A deployment with a durable job queue and more than one worker would need different job coordination. For health, `/health` reports database availability and whether AI is configured. Successful inference is confirmed by the job response.

