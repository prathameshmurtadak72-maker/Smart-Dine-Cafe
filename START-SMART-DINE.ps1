# Smart Dine Cafe — single-command launcher (Windows PowerShell 5.1)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$launcher = Join-Path $root 'scripts\run-local.ps1'

if (-not (Test-Path -LiteralPath $launcher)) {
    throw "Launcher not found: $launcher"
}

Set-Location -LiteralPath $root

Write-Host ''
Write-Host '=========================================' -ForegroundColor DarkGreen
Write-Host '        SMART DINE CAFE STARTUP' -ForegroundColor Green
Write-Host '=========================================' -ForegroundColor DarkGreen
Write-Host 'Starting PostgreSQL, backend and frontend...' -ForegroundColor Cyan
Write-Host 'Existing database volume and .env will be preserved.' -ForegroundColor Yellow
Write-Host ''

# The existing launcher performs dependency, secret, database and port checks.
& $launcher

# Confirm the frontend responds over HTTP before reporting ready.
$frontendReady = $false
for ($i = 0; $i -lt 20; $i++) {
    try {
        $response = Invoke-WebRequest -Uri 'http://localhost:5177' -UseBasicParsing -TimeoutSec 5
        if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
            $frontendReady = $true
            break
        }
    } catch {
        Start-Sleep -Seconds 2
    }
}

if (-not $frontendReady) {
    throw 'Frontend did not respond at http://localhost:5177. Check the Vite PowerShell window.'
}

# Confirm backend port is listening; detailed Spring startup log remains in TEMP.
$backendPort = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
if (-not $backendPort) {
    throw 'Backend port 8080 is not listening. Check the backend startup log in %TEMP%\smartdine-backend-startup.log.'
}

Write-Host ''
Write-Host '=========================================' -ForegroundColor Green
Write-Host '       SMART DINE CAFE IS READY' -ForegroundColor Green
Write-Host '=========================================' -ForegroundColor Green
Write-Host 'Frontend : http://localhost:5177' -ForegroundColor Cyan
Write-Host 'Backend  : http://localhost:8080' -ForegroundColor Cyan
Write-Host 'Kitchen  : http://localhost:5177/kitchen' -ForegroundColor Cyan
Write-Host 'Database : PostgreSQL smartdine (Docker)' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Opening Smart Dine in your default browser...' -ForegroundColor Yellow
Start-Process 'http://localhost:5177'
Write-Host 'Keep the backend and frontend windows open while using the app.' -ForegroundColor Yellow
