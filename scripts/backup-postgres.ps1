param(
    [string]$Database = "smartdine",
    [string]$DbUser = "smartdine",
    [string]$OutputDirectory = ".\backups"
)

$ErrorActionPreference = "Stop"
if ($Database -notmatch '^[A-Za-z0-9_]+$' -or $DbUser -notmatch '^[A-Za-z0-9_]+$') {
    throw "Database and DbUser may contain only letters, numbers and underscores."
}

$container = (& docker compose ps -q db).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($container)) {
    throw "PostgreSQL compose container is not running. Start the existing db service first."
}

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$fileName = "smartdine-$stamp.dump"
$insidePath = "/tmp/$fileName"
$localPath = Join-Path (Resolve-Path $OutputDirectory).Path $fileName

Write-Host "Creating PostgreSQL custom-format backup inside the existing db container..."
& docker compose exec -T db pg_dump -U $DbUser -d $Database -Fc -f $insidePath
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed. No local backup was reported as complete." }

& docker compose exec -T db pg_restore --list $insidePath | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Backup archive verification failed." }

& docker cp ($container + ":" + $insidePath) $localPath
if ($LASTEXITCODE -ne 0) { throw "Could not copy the backup from the container." }

& docker compose exec -T db rm -f $insidePath
$hash = Get-FileHash -Algorithm SHA256 -Path $localPath
Write-Host "Backup created: $localPath"
Write-Host "SHA256: $($hash.Hash)"
Write-Host "This script does not modify or delete database data."
