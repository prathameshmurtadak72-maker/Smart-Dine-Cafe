# Smart Dine Cafe local launcher — Windows PowerShell 5.1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

function Require-Command([string]$Name) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "$Name is not installed or is not available in PATH. Follow docs/LOCAL_SETUP_WINDOWS.md."
    }
}

function Test-ListeningPort([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1)
}

Require-Command 'docker'
Require-Command 'mvn'
Require-Command 'node'
Require-Command 'npm'

$envFile = Join-Path $root '.env'
if (-not (Test-Path -LiteralPath $envFile)) {
    throw '.env missing. Copy .env.example to .env, set the existing local DB_PASSWORD and JWT_SECRET, then rerun.'
}

# Load .env into this process; child PowerShell/Maven processes inherit these values.
Get-Content -LiteralPath $envFile | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith('#')) { return }
    $pair = $line -split '=', 2
    if ($pair.Count -ne 2) { return }
    $name = $pair[0].Trim()
    $value = $pair[1].Trim()
    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
        $value = $value.Substring(1, $value.Length - 2)
    }
    if ($name -match '^[A-Za-z_][A-Za-z0-9_]*$') {
        [Environment]::SetEnvironmentVariable($name, $value, 'Process')
    }
}

if ([string]::IsNullOrWhiteSpace($env:DB_PASSWORD) -or $env:DB_PASSWORD -match '^YOUR_') {
    throw '.env DB_PASSWORD is missing or still a placeholder. Preserve the password used by the existing local database.'
}
if ([string]::IsNullOrWhiteSpace($env:JWT_SECRET) -or $env:JWT_SECRET -match '^YOUR_' -or $env:JWT_SECRET.Length -lt 32) {
    throw '.env JWT_SECRET must be a non-placeholder random value of at least 32 characters.'
}

# Force the local PostgreSQL instance; never silently target a hosted database.
$env:DB_URL = 'jdbc:postgresql://localhost:5432/smartdine?options=-c%20TimeZone%3DAsia%2FKolkata'
$env:DB_USERNAME = 'smartdine'

# QR codes use this PC's LAN address for same-Wi-Fi testing.
$defaultRoute = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
    Sort-Object RouteMetric, InterfaceMetric |
    Select-Object -First 1
$lanAddress = $null
if ($defaultRoute) {
    $lanAddress = Get-NetIPAddress -InterfaceIndex $defaultRoute.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        Select-Object -First 1 -ExpandProperty IPAddress
}
if ([string]::IsNullOrWhiteSpace($lanAddress)) {
    throw 'Could not detect this PC LAN IPv4 address. Connect the PC to Wi-Fi/Ethernet and rerun.'
}
$env:FRONTEND_URL = ('http://' + $lanAddress + ':5177')
Write-Host ('Phone QR URL base: ' + $env:FRONTEND_URL) -ForegroundColor Green

Write-Host 'Starting/checking the existing PostgreSQL Compose service (data volume is preserved)...'
& docker compose up -d db
if ($LASTEXITCODE -ne 0) { throw 'docker compose up -d db failed.' }

$containerId = (& docker compose ps -q db | Out-String).Trim()
if (-not $containerId) { throw 'PostgreSQL container was not found after startup.' }

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    & docker exec $containerId pg_isready -U smartdine -d smartdine *> $null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 2
}
if (-not $ready) {
    & docker logs --tail 60 $containerId
    throw 'PostgreSQL did not become ready. Check the logs above. Do not reset or delete the database volume.'
}
Write-Host 'PostgreSQL is accepting connections.' -ForegroundColor Green

$frontendDir = Join-Path $root 'frontend'
if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
    Write-Host 'Installing locked frontend dependencies (npm ci)...'
    Push-Location $frontendDir
    try {
        & npm ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    } finally { Pop-Location }
}

$backendLog = Join-Path $env:TEMP 'smartdine-backend-startup.log'
$backendDir = Join-Path $root 'backend'
if (Test-ListeningPort 8080) {
    Write-Host 'Backend already listens on port 8080; reusing it.' -ForegroundColor Green
} else {
    $escapedBackend = $backendDir.Replace("'", "''")
    $escapedLog = $backendLog.Replace("'", "''")
    $backendCommand = "Set-Location -LiteralPath '$escapedBackend'; mvn spring-boot:run '-Dspring-boot.run.jvmArguments=-Duser.timezone=Asia/Kolkata' 2>&1 | Tee-Object -FilePath '$escapedLog'"
    Write-Host "Starting backend. Startup log: $backendLog" -ForegroundColor Cyan
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-Command', $backendCommand) -WorkingDirectory $root | Out-Null

    $backendReady = $false
    for ($i = 0; $i -lt 90; $i++) {
        if (Test-ListeningPort 8080) { $backendReady = $true; break }
        Start-Sleep -Seconds 2
    }
    if (-not $backendReady) {
        Write-Host "`nBackend did not open port 8080. Last startup log lines:" -ForegroundColor Red
        if (Test-Path -LiteralPath $backendLog) {
            Get-Content -LiteralPath $backendLog -Tail 80
        } else {
            Write-Host 'Maven log file was not created; inspect the backend PowerShell window.'
        }
        throw "Backend startup failed or timed out. Log preserved at $backendLog. No database reset was performed."
    }
    Write-Host 'Backend is listening on port 8080.' -ForegroundColor Green
}

if (Test-ListeningPort 5177) {
    Write-Host 'Frontend already listens on port 5177; reusing it.' -ForegroundColor Green
} else {
    $escapedFrontend = $frontendDir.Replace("'", "''")
    $frontendCommand = "Set-Location -LiteralPath '$escapedFrontend'; npm run dev"
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-Command', $frontendCommand) -WorkingDirectory $root | Out-Null
    $frontendReady = $false
    for ($i = 0; $i -lt 30; $i++) {
        if (Test-ListeningPort 5177) { $frontendReady = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $frontendReady) {
        throw 'Frontend did not open port 5177. Inspect its PowerShell window.'
    }
    Write-Host 'Frontend is listening on port 5177.' -ForegroundColor Green
}

Write-Host ''
Write-Host 'Smart Dine local services are ready:' -ForegroundColor Green
Write-Host 'Frontend: http://localhost:5177'
Write-Host 'Backend:  http://localhost:8080'
Write-Host "Backend startup log: $backendLog"
Write-Host 'Database volume was not reset or deleted.'
