# PostgreSQL Backup and Restore Runbook

This runbook is intentionally non-destructive. It does not drop, truncate, overwrite or recreate the existing `smartdine` database. A restore test must use a separate database name. GitHub Actions also verifies PostgreSQL 16 custom-format backup and restore in an isolated CI database; that does not replace verification of the managed production database's backup retention and recovery access.

## Recommended PowerShell scripts

The repository includes guarded PowerShell 5.1 scripts. Run them from the project root:

```powershell
# Create and SHA-256 verify a custom-format backup under .\backups
.\scripts\backup-postgres.ps1

# Restore into a NEW database whose name starts with smartdine_restore_
.\scripts\restore-postgres-to-new-db.ps1 -BackupFile .\backups\smartdine-YYYYMMDD-HHMMSS.dump -TargetDatabase smartdine_restore_restorecheck
```

The restore script refuses an existing target database and will not target the original `smartdine` database. Replace the example backup filename with the exact file created by the backup script. GitHub Actions parses both scripts with Windows PowerShell 5.1; run them locally only after confirming the local Docker Compose PostgreSQL service is the intended database.

## Local Docker Compose backup (Windows PowerShell 5.1)

Run from the project root where `docker-compose.yml` is present:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\backup-postgres.ps1
```

The script:
- checks that the existing Docker Compose `db` service is running;
- creates a PostgreSQL custom-format backup inside the container;
- copies the archive into the ignored local `backups\` folder;
- writes a `.sha256` sidecar and verifies the copied archive checksum;
- never deletes older backups or modifies database records.

## Restore test into a separate local database

Use the exact backup path produced by the previous step and a new target database name:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\restore-postgres-to-new-db.ps1 -BackupFile .\backups\smartdine-YYYYMMDD-HHMMSS.dump -TargetDatabase smartdine_restore_test1
```

The restore script:
- only accepts target names beginning with `smartdine_restore_`;
- checks that the target database does not already exist and refuses to overwrite it;
- creates a separate database and restores the archive there;
- verifies that public tables exist;
- never targets the original `smartdine` database.

Do not delete the test database automatically. Inspect it and decide separately when it is safe to remove.

## Production database

- Use the managed database provider's native backup/snapshot feature and retention controls.
- Verify backup completion and retention in the provider dashboard without printing or sharing database credentials.
- Test restore only into a separate staging database/instance, never over the production database.
- Before applying Flyway migrations or changing production data, confirm a recent backup and a tested recovery path.

## Verification status

- The PowerShell scripts are committed and their syntax is checked on a Windows PowerShell 5.1 GitHub Actions runner. They have **not yet been executed** against the user's local Docker database or a separate staging database.
- GitHub Actions tests Flyway schema upgrade from V7 to V9 against disposable PostgreSQL 16 and verifies an existing user survives. It then runs `pg_dump` / `pg_restore` into a separate disposable database and checks that order rows survive. This verifies PostgreSQL's archive/restore workflow in CI, but does not execute the Windows PowerShell scripts against the user's local database.
- This document is a runbook, not evidence that a backup or restore has already been performed.


## Daily local backup automation (Windows)

After syncing the latest `main` branch, run once from PowerShell 5.1 in the project root:

```powershell
.\scripts\register-daily-backup-task.ps1
```

This registers `SmartDine-Daily-PostgreSQL-Backup` at 2:00 AM for the current Windows user. The task runs only while that user is logged in and the PC/Docker Desktop are available. It writes daily logs under `backups\logs`, verifies the newest dump against its SHA-256 sidecar, and does not remove older backups.

To run it immediately:

```powershell
Start-ScheduledTask -TaskName 'SmartDine-Daily-PostgreSQL-Backup'
```

To check the task:

```powershell
Get-ScheduledTaskInfo -TaskName 'SmartDine-Daily-PostgreSQL-Backup'
```

Local backups are not off-site backups. Keep a second encrypted copy in a separate trusted location and configure the managed database provider's native automated backups before production. Do not upload database dumps to a public repository or share them in chat.
