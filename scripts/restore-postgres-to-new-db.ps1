param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,
    [Parameter(Mandatory = $true)]
    [string]$TargetDatabase,
    [string]$DbUser = "smartdine"
)

$ErrorActionPreference = "Stop"
if ($TargetDatabase -notmatch '^smartdine_restore_[A-Za-z0-9_]+$') {
    throw "Safety stop: TargetDatabase must start with smartdine_restore_."
}
if ($DbUser -notmatch '^[A-Za-z0-9_]+$') {
    throw "DbUser may contain only letters, numbers and underscores."
}
if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) {
    throw "Backup file not found: $BackupFile"
}

$containerOutput = & docker compose ps -q db
if ($LASTEXITCODE -ne 0) {
    throw "Could not locate PostgreSQL compose container."
}
$container = (@($containerOutput) -join '').Trim()
if ([string]::IsNullOrWhiteSpace($container)) {
    throw "PostgreSQL compose container is not running. Start the existing db service first."
}

$existsQuery = "SELECT 1 FROM pg_database WHERE datname = '$TargetDatabase';"
$existingOutput = & docker compose exec -T db psql -U $DbUser -d postgres -Atc $existsQuery
if ($LASTEXITCODE -ne 0) { throw "Could not verify target database state." }
$existing = (@($existingOutput) -join '').Trim()
if ($existing -eq "1") {
    throw "Safety stop: target database already exists. Choose a new restore database name; nothing was changed."
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$insidePath = "/tmp/smartdine-restore-$stamp.dump"
& docker cp (Resolve-Path -LiteralPath $BackupFile).Path ($container + ":" + $insidePath)
if ($LASTEXITCODE -ne 0) { throw "Could not copy backup into the container." }

try {
    Write-Host "Creating separate restore database: $TargetDatabase"
    & docker compose exec -T db createdb -U $DbUser $TargetDatabase
    if ($LASTEXITCODE -ne 0) { throw "Could not create the separate restore database." }

    & docker compose exec -T db pg_restore --exit-on-error -U $DbUser -d $TargetDatabase --no-owner --no-acl $insidePath
    if ($LASTEXITCODE -ne 0) { throw "Restore failed. The original smartdine database was not targeted; inspect the separate restore database." }

    $tableCountOutput = & docker compose exec -T db psql -U $DbUser -d $TargetDatabase -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"
    if ($LASTEXITCODE -ne 0) {
        throw "Restore completed but table-count query failed. Original database remains untouched."
    }
    $tableCount = (@($tableCountOutput) -join '').Trim()
    if ([string]::IsNullOrWhiteSpace($tableCount) -or [int]$tableCount -le 0) {
        throw "Restore completed but table verification failed. Original database remains untouched."
    }
    Write-Host "Restore verified. Database: $TargetDatabase; public tables: $tableCount"
    Write-Host "Original database was not modified."
}
finally {
    & docker compose exec -T db rm -f $insidePath | Out-Null
}
