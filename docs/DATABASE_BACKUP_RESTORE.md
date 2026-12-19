# PostgreSQL Backup and Restore Runbook

This runbook is intentionally non-destructive. It does not drop, truncate, overwrite or recreate the existing `smartdine` database. A restore test must use a separate database name.

## Local Docker Compose backup (Windows PowerShell 5.1)

Run from the project root where `docker-compose.yml` is present.

```powershell
$ErrorActionPreference = 'Stop'
$container = (docker compose ps -q db).Trim()
if (-not $container) { throw 'PostgreSQL container is not running. No backup was created.' }

$backupDir = Join-Path (Get-Location) 'backups'
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$backupFile = Join-Path $backupDir ("smartdine-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + ".dump")

docker exec $container pg_dump -U smartdine -d smartdine -Fc -f /tmp/smartdine-backup.dump
if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed. Existing database was not changed.' }

docker cp ($container + ':/tmp/smartdine-backup.dump') $backupFile
if ($LASTEXITCODE -ne 0) { throw 'Could not copy backup archive to the host.' }

docker exec $container pg_restore --list /tmp/smartdine-backup.dump | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Backup archive verification failed.' }

docker exec $container rm -f /tmp/smartdine-backup.dump | Out-Null
Get-Item $backupFile | Select-Object FullName, Length, LastWriteTime
```

Keep the backup outside Git. The repository ignores `backups/`.

## Restore test into a separate local database

This creates a new database named `smartdine_restore_test`. It refuses to continue if that database already exists. It never targets the original `smartdine` database.

```powershell
$ErrorActionPreference = 'Stop'
$backupFile = (Resolve-Path '.\backups\YOUR_BACKUP_FILE.dump').Path
$container = (docker compose ps -q db).Trim()
if (-not $container) { throw 'PostgreSQL container is not running.' }

$exists = docker exec $container psql -U smartdine -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'smartdine_restore_test'"
if ($exists.Trim() -eq '1') { throw 'smartdine_restore_test already exists. Choose a new test database name; do not drop it.' }

docker exec $container createdb -U smartdine smartdine_restore_test
if ($LASTEXITCODE -ne 0) { throw 'Could not create the separate restore-test database.' }

docker cp $backupFile ($container + ':/tmp/smartdine-restore-test.dump')
if ($LASTEXITCODE -ne 0) { throw 'Could not copy backup archive into PostgreSQL container.' }

docker exec $container pg_restore -U smartdine -d smartdine_restore_test --no-owner /tmp/smartdine-restore-test.dump
if ($LASTEXITCODE -ne 0) { throw 'Restore into the separate test database failed. Original smartdine database was not targeted.' }

docker exec $container psql -U smartdine -d smartdine_restore_test -c "\dt"
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect restored tables.' }

docker exec $container rm -f /tmp/smartdine-restore-test.dump | Out-Null
Write-Host 'Restore test completed in smartdine_restore_test. The original smartdine database was not modified.'
```

Do not delete the test database automatically. Inspect it and decide separately when it is safe to remove.

## Production database

- Use the managed database provider's native backup/snapshot feature and retention controls.
- Verify backup completion and retention in the provider dashboard without printing or sharing database credentials.
- Test restore only into a separate staging database/instance, never over the production database.
- Before applying Flyway migrations or changing production data, confirm a recent backup and a tested recovery path.
- This document is a runbook, not evidence that a backup or restore has already been performed.
