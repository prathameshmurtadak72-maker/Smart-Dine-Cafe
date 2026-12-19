# Smart Dine Cafe local launcher — Windows PowerShell 5.1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

function Require-Command([string]$Name) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "$Name is not installed or is not available in PATH. Follow docs/LOCAL_SETUP_WINDOWS.md."
    }
}

Require-Command 'docker'
Require-Command 'mvn'
Require-Command 'node'
Require-Command 'npm'

if (-not (Test-Path -LiteralPath (Join-Path $root '.env'))) {
    throw '.env missing. Copy .env.example to .env, set the existing local DB_PASSWORD and JWT_SECRET, then rerun.'
}

# Read .env into this PowerShell process so child backend process inherits the settings.
Get-Content -LiteralPath (Join-Path $root '.env') | ForEach-Object {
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

# Explicit local settings: do not accidentally connect to a hosted DB from this launcher.
$env:DB_URL = 'jdbc:postgresql://localhost:5432/smartdine?options=-c%20TimeZone%3DAsia%2FKolkata'
$env:DB_USERNAME = 'smartdine'
# QR codes must use the PC's LAN address so phones on the same Wi-Fi can open them.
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

# Refuse to spawn duplicate application instances.
foreach ($port in @(8080, 5177)) {
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($listener) {
        throw "Port $port is already in use (PID $($listener[0].OwningProcess)). Check the existing app window before starting another copy."
    }
}

Write-Host 'Starting the existing PostgreSQL Compose service (data volume is preserved)...'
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
if (-not $ready) { throw 'PostgreSQL did not become ready. Check Docker Desktop and container logs; do not reset the volume.' }

$frontendDir = Join-Path $root 'frontend'
if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
    Write-Host 'Installing locked frontend dependencies (npm ci)...'
    Push-Location $frontendDir
    try {
        & npm ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    } finally { Pop-Location }
}

$backendCommand = "Set-Location -LiteralPath '$($root.Replace("'","''"))\backend'; mvn spring-boot:run"
$frontendCommand = "Set-Location -LiteralPath '$($root.Replace("'","''"))\frontend'; npm run dev"

Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit','-Command',$backendCommand) -WorkingDirectory $root
Start-Sleep -Seconds 3
Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit','-Command',$frontendCommand) -WorkingDirectory $root

Write-Host ''
Write-Host 'Backend and frontend terminal windows launched.'
Write-Host 'Frontend: http://localhost:5177'
Write-Host 'Backend:  http://localhost:8080'
Write-Host 'Wait until backend logs say Started before using the frontend.'
