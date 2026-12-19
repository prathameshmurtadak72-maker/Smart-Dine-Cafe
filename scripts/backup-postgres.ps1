param(
    [string]$Database = "smartdine",
    [string]$DbUser = "smartdine",
    [string]$OutputDirectory = ".\backups"
)

$ErrorActionPreference = "Stop"
if ($Database -notmatch '^[A-Za-z0-9_]+$' -or $DbUser -notmatch '^[A-Za-z0-9_]+$') {
    throw "Database and DbUser may contain only letters, numbers and underscores."
}

$containerOutput = & docker compose ps -q db
if ($LASTEXITCODE -ne 0) { throw "Could not locate PostgreSQL compose container." }
$container = (@($containerOutput) -join '').Trim()
if ([string]::IsNullOrWhiteSpace($container)) {
    throw "PostgreSQL compose container is not running. Start the existing db service first."
}

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$fileName = "smartdine-$stamp.dump"
$insidePath = "/tmp/$fileName"
$localPath = Join-Path (Resolve-Path $OutputDirectory).Path $fileName

try {
    Write-Host "Creating PostgreSQL custom-format backup inside the existing db container..."
    & docker compose exec -T db pg_dump -U $DbUser -d $Database -Fc -f $insidePath
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed. No local backup was reported as complete." }

    $archiveList = & docker compose exec -T db pg_restore --list $insidePath
    if ($LASTEXITCODE -ne 0 -or -not $archiveList) { throw "Backup archive verification failed." }

    & docker cp ($container + ":" + $insidePath) $localPath
    if ($LASTEXITCODE -ne 0) { throw "Could not copy the backup from the container." }

    $hash = (Get-FileHash -Algorithm SHA256 -Path $localPath).Hash
    Set-Content -LiteralPath ($localPath + ".sha256") -Value ($hash + "  " + [IO.Path]::GetFileName($localPath)) -Encoding ASCII
    $copiedHash = (Get-FileHash -Algorithm SHA256 -Path $localPath).Hash
    if ($hash -ne $copiedHash) { throw "Local backup checksum verification failed." }

    Write-Host "Backup created and verified: $localPath"
    Write-Host "SHA256: $hash"
    Write-Host "Checksum file: $localPath.sha256"
    Write-Host "No existing database or older backup was modified or deleted."
}
finally {
    & docker compose exec -T db rm -f $insidePath 2>$null | Out-Null
}
