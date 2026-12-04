[CmdletBinding()]
param(
    [ValidateRange(1, 65535)][int]$WebPort = 8080,
    [ValidateRange(1, 65535)][int]$ApiPort = 8000,
    [switch]$Android
)

$ErrorActionPreference = "Stop"
if ($Android -and !$PSBoundParameters.ContainsKey("ApiPort")) { $ApiPort = 8010 }
$repo = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $repo "backend"
$python = Join-Path $repo ".venv/Scripts/python.exe"
$vite = Join-Path $repo "node_modules/vite/bin/vite.js"
$node = (Get-Command node -CommandType Application -ErrorAction SilentlyContinue).Source
$logDir = Join-Path $backend ".runtime/logs"
if (!$node -or !(Test-Path -LiteralPath $vite) -or !(Test-Path -LiteralPath $python)) {
    throw "Local dependencies are missing. Follow the one-time setup in README.md."
}
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Get-Listener([int]$Port) {
    $listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue |
        Where-Object { $_.LocalAddress -in @("127.0.0.1", "0.0.0.0", "::") } |
        Select-Object -First 1
    if ($listener) { Get-CimInstance Win32_Process -Filter ("ProcessId=" + $listener.OwningProcess) }
}

function Test-ProjectApi($Process) {
    if (!$Process -or $Process.CommandLine -notmatch '-m uvicorn app\.main:create_app') { return $false }
    $parent = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $Process.ParentProcessId)
    return $Process.CommandLine.Contains($repo) -or ($parent -and $parent.CommandLine.Contains($repo))
}

function Test-Ready([string]$Address, [string]$Service) {
    try {
        if ($Service -eq "api") {
            $health = Invoke-RestMethod -Uri ($Address + "/health") -TimeoutSec 2
            return $health.status -eq "ready" -and $health.database -eq "ready" -and $health.ai -eq "disabled"
        }
        $page = Invoke-WebRequest -Uri $Address -UseBasicParsing -TimeoutSec 3
        return $page.StatusCode -eq 200 -and $page.Content.Contains("<title>NammaSafe</title>")
    } catch { return $false }
}

function Start-Managed([string]$Service, [string]$Executable, [string]$Arguments, [string]$Directory, [string]$Address, [int]$Seconds) {
    $out = Join-Path $logDir "$Service.stdout.log"
    $err = Join-Path $logDir "$Service.stderr.log"
    $process = Start-Process -FilePath $Executable -ArgumentList $Arguments -WorkingDirectory $Directory -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
    $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        $process.Refresh()
        if ($process.HasExited) { throw "$Service exited with code $($process.ExitCode). Logs: $out and $err" }
        if (Test-Ready $Address $Service) { return }
        Start-Sleep -Milliseconds 350
    } while ([DateTime]::UtcNow -lt $deadline)
    if (!$process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue }
    throw "$Service did not become ready within $Seconds seconds. Logs: $out and $err"
}

$existingApi = Get-Listener $ApiPort
if ($existingApi -and !(Test-ProjectApi $existingApi) -and $ApiPort -eq 8000 -and !$PSBoundParameters.ContainsKey("ApiPort")) {
    Write-Host "Port $ApiPort is occupied. Trying port 8010 for NammaSafe."
    $ApiPort = 8010
    $existingApi = Get-Listener $ApiPort
}
if ($existingApi -and !(Test-ProjectApi $existingApi)) { throw "API port $ApiPort is occupied. Choose another with -ApiPort." }
if ($WebPort -eq $ApiPort) { throw "The frontend and API ports must be different." }
$apiUrl = "http://127.0.0.1:$ApiPort"
$webUrl = "http://127.0.0.1:$WebPort"
$existingWeb = Get-Listener $WebPort
$statePath = Join-Path $logDir "web.json"
$webState = if (Test-Path -LiteralPath $statePath) {
    try { Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json } catch { $null }
}
if ($existingWeb -and (!$existingWeb.CommandLine.Contains($vite) -or $webState.pid -ne $existingWeb.ProcessId -or $webState.apiPort -ne $ApiPort)) {
    throw "Frontend port $WebPort is occupied by a different process or configuration. Choose a free port with -WebPort."
}
if ($existingApi -and !(Test-Ready $apiUrl "api")) {
    throw "The existing NammaSafe API on port $ApiPort is unavailable or has local AI enabled."
}
if ($existingWeb -and !(Test-Ready $webUrl "web")) { throw "The existing NammaSafe frontend on port $WebPort is unavailable." }
$origins = @($webUrl, "http://localhost:$WebPort")
if ($Android) { $origins += "https://localhost" }
if ($existingApi) {
    $checkedOrigins = @($webUrl)
    if ($Android) { $checkedOrigins += "https://localhost" }
    foreach ($origin in $checkedOrigins) {
        try {
            $preflight = Invoke-WebRequest -UseBasicParsing -Uri "$apiUrl/api/v1/auth/login" -Method Options -Headers @{ Origin = $origin; "Access-Control-Request-Method" = "POST" } -TimeoutSec 3
            if ($preflight.Headers["Access-Control-Allow-Origin"] -eq $origin) { continue }
        } catch {}
        throw "The existing API does not allow $origin. Restart the NammaSafe API with the selected launcher options."
    }
}

$previousEnv = @{}
try {
    foreach ($name in @("AI_PROVIDER", "VITE_API_BASE_URL", "VITE_USE_MOCK_API", "VITE_ENABLE_LOCAL_AI", "CORS_ORIGINS")) {
        $previousEnv[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
    }
    $env:AI_PROVIDER = "disabled"
    $env:VITE_API_BASE_URL = "$apiUrl/api/v1"
    $env:VITE_USE_MOCK_API = "false"
    $env:VITE_ENABLE_LOCAL_AI = "false"
    if (!$existingApi) {
        $env:CORS_ORIGINS = ConvertTo-Json -Compress -InputObject $origins
        Push-Location $backend
        try {
            & $python -m app.manage init
            if ($LASTEXITCODE -ne 0) { throw "Backend configuration failed." }
            & $python -c "from app.core.config import Settings; from sqlalchemy.engine import make_url; assert make_url(Settings().database_url).get_backend_name() == 'sqlite', 'Phase 1 startup requires SQLite'"
            if ($LASTEXITCODE -ne 0) { throw "Check the SQLite setting in backend/.env." }
            & $python -m alembic upgrade head
            if ($LASTEXITCODE -ne 0) { throw "SQLite migration failed." }
        } finally { Pop-Location }
        Start-Managed "api" $python "-m uvicorn app.main:create_app --factory --host 127.0.0.1 --port $ApiPort --no-access-log" $backend $apiUrl 25
    }
    if (!$existingWeb) {
        Start-Managed "web" $node "`"$vite`" dev --host 127.0.0.1 --port $WebPort --strictPort" $repo $webUrl 75
        @{ pid = (Get-Listener $WebPort).ProcessId; apiPort = $ApiPort } | ConvertTo-Json -Compress | Set-Content -LiteralPath $statePath
    }
} finally {
    foreach ($name in $previousEnv.Keys) {
        [Environment]::SetEnvironmentVariable($name, $previousEnv[$name], "Process")
    }
}
if ($Android) {
    $adb = (Get-Command adb -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (!$adb) {
        $sdkRoots = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA/Android/Sdk")
        $adb = $sdkRoots | Where-Object { $_ } | ForEach-Object {
            Join-Path $_ "platform-tools/adb.exe"
        } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    }
    if ($adb) {
        $watchScript = Join-Path $PSScriptRoot "watch-android-forward.mjs"
        $watchStatePath = Join-Path $logDir "android-forward.json"
        $apiPid = (Get-Listener $ApiPort).ProcessId
        $watchState = if (Test-Path -LiteralPath $watchStatePath) {
            try { Get-Content -Raw -LiteralPath $watchStatePath | ConvertFrom-Json } catch { $null }
        }
        $watchProcess = if ($watchState.pid -and $watchState.apiPid -eq $apiPid -and $watchState.port -eq $ApiPort) {
            Get-CimInstance Win32_Process -Filter ("ProcessId=" + [int]$watchState.pid)
        }
        if (!$watchProcess -or !$watchProcess.CommandLine.Contains($watchScript)) {
            $watchProcess = Start-Process -FilePath $node -ArgumentList "`"$watchScript`" `"$adb`" $ApiPort $apiPid" -WorkingDirectory $repo -WindowStyle Hidden -PassThru `
                -RedirectStandardOutput (Join-Path $logDir "android-forward-$ApiPort.stdout.log") `
                -RedirectStandardError (Join-Path $logDir "android-forward-$ApiPort.stderr.log")
            @{ pid = $watchProcess.Id; apiPid = $apiPid; port = $ApiPort } | ConvertTo-Json -Compress |
                Set-Content -LiteralPath $watchStatePath
        }
        Write-Host "Android   Automatically forwarding tcp:$ApiPort on connected emulators."
    } else {
        Write-Warning "ADB was not found. Install Android SDK Platform-Tools or set ANDROID_HOME to your SDK location."
    }
}
Write-Host "Frontend  $webUrl"
Write-Host "API       $apiUrl"
Write-Host "API docs  $apiUrl/docs"
Write-Host "Logs      $logDir"
