param([ValidateSet("api", "web", "mock")][string]$Mode = "web", [int]$ApiPort = 8000)
$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

if ($Mode -eq "api") {
  $python = Join-Path $repo ".venv/Scripts/python.exe"
  if (!(Test-Path -LiteralPath $python)) {
    $localPython = Join-Path $env:LOCALAPPDATA "Programs/Python/Python312/python.exe"
    if (Test-Path -LiteralPath $localPython) { & $localPython -m venv .venv }
    else { python -m venv .venv }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
  & $python -m pip install -r backend/requirements.txt
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  Set-Location backend
  & $python -m app.manage init
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & $python -m alembic upgrade head
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & $python -m uvicorn app.main:create_app --factory --host localhost --port $ApiPort --no-access-log
  exit $LASTEXITCODE
}

$bun = Get-Command bun -ErrorAction SilentlyContinue
$localBun = Join-Path $env:LOCALAPPDATA "NammaSafeTools/bun.exe"
if ($bun) { $bunPath = $bun.Source }
elseif (Test-Path -LiteralPath $localBun) { $bunPath = $localBun }
else { throw "Install Bun and add it to PATH." }
& $bunPath install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if (!$env:VITE_API_BASE_URL) { $env:VITE_API_BASE_URL = "http://localhost:$ApiPort/api/v1" }
$env:VITE_USE_MOCK_API = ($Mode -eq "mock").ToString().ToLowerInvariant()
& $bunPath run dev --host localhost --port 5173 --strictPort
exit $LASTEXITCODE

