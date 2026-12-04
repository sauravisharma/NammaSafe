#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
api_port="${NAMMASAFE_API_PORT:-8000}"
export VITE_API_BASE_URL="${VITE_API_BASE_URL:-http://localhost:$api_port/api/v1}"
case "${1:-web}" in
  api)
    test -x .venv/bin/python || python3 -m venv .venv
    .venv/bin/python -m pip install -r backend/requirements.txt
    cd backend
    ../.venv/bin/python -m app.manage init
    ../.venv/bin/python -m alembic upgrade head
    exec ../.venv/bin/python -m uvicorn app.main:create_app --factory --host localhost --port "$api_port" --no-access-log ;;
  web|mock)
    bun install --frozen-lockfile
    VITE_USE_MOCK_API=false
    if [ "${1:-web}" = mock ]; then VITE_USE_MOCK_API=true; fi
    export VITE_USE_MOCK_API
    exec bun run dev --host localhost --port 5173 --strictPort ;;
  *) printf 'Usage: %s api|web|mock\n' "$0" >&2; exit 2 ;;
esac

