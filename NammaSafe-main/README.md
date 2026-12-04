# NammaSafe

**Your Safety. Your Voice. Your City.**

NammaSafe is a Bengaluru safety and civic reporting demonstration. Citizens can file and track reports, manage evidence and trusted contacts, and run a simulated SOS session. The reviewer portal supports scoped report access, assignment, citizen-visible updates and internal notes. Use synthetic information in the demo. Contact verification and SOS delivery are simulated.

## Start on Windows

Run this from the repository root in PowerShell. The launcher uses the existing dependencies, applies local SQLite migrations when starting the API, and starts both services in the background. It reports startup failures and writes logs under `backend/.runtime/logs/`.

```powershell
./scripts/start-local.ps1
```

Open the URLs printed by the launcher. The frontend defaults to [127.0.0.1:8080](http://127.0.0.1:8080/). The API prefers port 8000 and uses port 8010 if 8000 is occupied by another service. On this workstation use [API health](http://127.0.0.1:8010/health) and [API documentation](http://127.0.0.1:8010/docs). Keep the frontend and API on the same hostname so the browser can use its session cookie. The launcher configures the frontend for the selected API and disables optional AI services.

### One-time dependency setup for a new checkout

Use Node.js 24, Bun, and Python 3.12. Skip this step when `node_modules` and `.venv` already exist.

```powershell
bun install --frozen-lockfile
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
./scripts/start-local.ps1
```

On Linux or macOS, run `sh scripts/develop.sh api` and `sh scripts/develop.sh web` in separate terminals. The web service uses port 5173 on that path.

## Sign in and try the workflows

- **Citizen.** Choose **Create account** from onboarding. Use a synthetic email and password, then sign in with those credentials.
- **Administrator or reviewer.** Run the seed command below from the repo root. Enter a passphrase when prompted, then use it with `administrator@example.test` or `reviewer@example.test` at [the reviewer sign-in page](http://127.0.0.1:8080/admin/login). The seed also creates `citizen@example.test` and `officer@example.test`. Rerunning the seed preserves existing account passwords.
- Submit a safety or civic report with a synthetic attachment. Use a separate browser profile for the reviewer, assign the report, and post an update. The citizen tracking screen picks up reviewer changes. Starting an SOS session records simulated delivery and can be monitored by an administrator.

```powershell
Push-Location backend
../.venv/Scripts/python.exe -m app.manage seed
Pop-Location
```

Voice recording and manual text reporting work in the web demo subject to browser permissions. Automated transcription and AI analysis are disabled in Phase 1.

## Project layout and checks

The web app uses TanStack Start and Router, React, Tailwind, shadcn/ui, Leaflet and Recharts. FastAPI, SQLAlchemy, Alembic and SQLite provide the local API and persistent storage.

| Path | Purpose |
| --- | --- |
| `src/routes/` and `src/features/` | Citizen and reviewer screens |
| `src/context/` and `src/services/` | State, sessions and API calls |
| `backend/app/` and `backend/alembic/` | API, services and SQLite migrations |
| `src/test/`, `backend/tests/` and `e2e/` | Unit, API and browser verification |

See the [Phase 1 verification record](docs/DEVELOPMENT_STATUS.md), [test commands](docs/TESTING.md), [API contract](docs/API.md), [architecture](docs/ARCHITECTURE.md) and [security notes](docs/SECURITY.md). For official emergency and women’s helpline information, see the [National Portal of India](https://www.india.gov.in/directory/helpline) and the [Ministry of Women and Child Development](https://www.wcd.gov.in/offerings/women--helpline--scheme).
