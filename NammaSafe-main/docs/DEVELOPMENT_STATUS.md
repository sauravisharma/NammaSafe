# NammaSafe development status

## Phase 1 — Local web stabilisation

Completed on 4 December 2026. The TanStack Start frontend uses the FastAPI API with persistent SQLite. The Windows launcher starts or reuses one listener per service.

| Service | Verified local URL |
| --- | --- |
| Citizen app | `http://127.0.0.1:8080/` |
| Reviewer sign-in | `http://127.0.0.1:8080/admin/login` |
| FastAPI | `http://127.0.0.1:8010` |
| Health | `http://127.0.0.1:8010/health` |
| API documentation | `http://127.0.0.1:8010/docs` |

Port 8000 was occupied by an unrelated service. The launcher selected 8010 for the API. Re-running the launcher preserved both service process IDs. The test runner used separate, temporary listeners and an isolated SQLite database. The local health endpoint reported a ready database, simulated delivery and disabled AI.

## Verification

| Check | Observed result |
| --- | --- |
| Pytest | **7 passed**, SQLite. Includes deployed-role boundaries, profile and contact edits, evidence checks, SOS and sharing, notifications, account reset and deletion, and persisted data after creating a fresh API instance against the same database. |
| SQLite migrations | **Passed**. Alembic revision `423c98150e03` was at head. `alembic check` reported no schema drift. Tests migrated isolated databases from scratch. |
| TypeScript | **Passed** with `tsc --noEmit`. |
| ESLint | **Passed**, 0 errors and 9 Fast Refresh warnings. |
| Vitest | **39 passed** in 2 files. Covers 35 route matches and 4 citizen component flows. |
| Production web build | **Passed** with real API mode and local AI disabled. |
| Playwright | **1 passed** on the existing Chromium shell. Verified onboarding and citizen registration, login, contact creation and demonstration verification, manual reporting after microphone permission denial, safety and civic submissions, evidence access, reviewer assignment and updates, SOS activation and cancellation, SOS monitoring and termination, sign-out and re-login persistence, dark mode and offline feedback. Exercised 360, 390 and 430 px citizen layouts and a 1440 px reviewer layout. |
| Browser smoke on the managed stack | **Passed** for public Safety Map resources, location permission denial, and the reviewer sign-in guard. The smoke test used synthetic permission outcomes and did not depend on remote map tiles. |
| Windows launcher | **Passed**. Checked the API health and documentation, started the frontend, and verified that a second launch reused both listeners. |

## Fixes and files

- Named the three dynamic route components so their TanStack route hooks run inside React components. Normalized Windows formatting with Prettier and fixed the phone input regex lint error.
- Kept browser location requests on the Web Geolocation path. Loading the native location plugin during web hydration had stalled the SOS screen in browser verification.
- Made voice transcription and analysis availability explicit and kept recording and manual incident forms usable with optional AI disabled.
- Waited for the OTP route to finish navigation before filling account fields in the browser test. The department selector test now targets the assignment combobox.
- Added strict registration and login status assertions and a SQLite restart test for profile, preferences and contacts.
- Added a background PowerShell startup script with loopback listeners, readiness checks, log files and reuse of healthy project services.

Primary files modified during this phase are `scripts/start-local.ps1`, `vite.config.ts`, `eslint.config.js`, `.env.example`, the three dynamic route modules in `src/routes/`, `src/features/citizen/resources.tsx`, `src/features/citizen/voice.tsx`, `src/services/location-platform.ts`, `backend/tests/test_workflows.py`, `playwright.config.ts`, `e2e/citizen-reviewer.spec.ts`, `README.md`, `roadmap.md` and the verification docs. Prettier also formatted existing shared UI and service files.

## Limitations and deferred work

- SOS delivery and contact verification are demonstration states. No external messages were sent.
- Whisper and Ollama inference remain deferred. Browser coverage used synthetic permission denial and manual entry. Real microphone capture was not exercised during this phase.
- External map tile delivery and live GPS accuracy were outside the smoke check.
- Android packaging, PostgreSQL and Docker work were outside the phase scope.
- The application is configured for a local demonstration with synthetic data. Citizens can sign in with their email and password as soon as they register. Development password reset codes and seed accounts are part of the local setup.
