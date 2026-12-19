$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$logDir = Join-Path $root "backups\logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir ("daily-backup-" + (Get-Date -Format "yyyyMMdd") + ".log")

try {
    "[$(Get-Date -Format o)] Starting daily PostgreSQL backup." | Add-Content -LiteralPath $log
    & (Join-Path $PSScriptRoot "backup-postgres.ps1") -Database "smartdine" -DbUser "smartdine" -OutputDirectory (Join-Path $root "backups")
    if ($LASTEXITCODE -ne 0) { throw "Backup script returned a failure exit code." }

    $latest = Get-ChildItem (Join-Path $root "backups") -Filter "smartdine-*.dump" -File |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $latest) { throw "No backup archive was produced." }
    $sidecar = $latest.FullName + ".sha256"
    if (-not (Test-Path -LiteralPath $sidecar)) { throw "Backup checksum sidecar is missing." }
    $expected = ((Get-Content -LiteralPath $sidecar -Raw).Trim() -split '\s+')[0]
    $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $latest.FullName).Hash
    if ($expected -ne $actual) { throw "Latest backup checksum mismatch." }

    "[$(Get-Date -Format o)] SUCCESS: $($latest.FullName) SHA256=$actual" | Add-Content -LiteralPath $log
} catch {
    "[$(Get-Date -Format o)] FAILED: $($_.Exception.Message)" | Add-Content -LiteralPath $log
    throw
}
