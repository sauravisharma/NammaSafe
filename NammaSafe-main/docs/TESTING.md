# Testing

Run from the repository root after dependency setup.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js .
node node_modules/vitest/vitest.mjs run
node node_modules/vite/bin/vite.js build
node node_modules/@playwright/test/cli.js test --reporter=line
```

The browser test runs with an installed Playwright Chromium shell or the browser channel selected by `NAMMASAFE_BROWSER_CHANNEL`. Its two test servers use ports 4317 and 8013 and operate on a freshly migrated temporary SQLite database. The test verifies registration, sign-in, reports, evidence authorization, reviewer assignment and updates, SOS activation and cancellation, responsive layouts, dark mode, logout and persistence after re-login. It uses synthetic data, simulated SOS delivery and a deterministic microphone permission denial. Manual report entry remains available when AI is disabled.

Run the SQLite API tests and inspect the local schema from `backend/`.

```powershell
Push-Location backend
../.venv/Scripts/python.exe -m pytest -q --tb=long
../.venv/Scripts/python.exe -m alembic current
../.venv/Scripts/python.exe -m alembic check
Pop-Location
```

Pytest applies the Alembic migrations to isolated databases and includes a restart test. Ensure `NAMMASAFE_TEST_DATABASE_URL` is unset for the SQLite suite. See [development status](DEVELOPMENT_STATUS.md) for observed results.
