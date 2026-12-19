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

## Encrypted daily off-site backup (Windows PowerShell 5.1)

The daily task also creates an authenticated encrypted `.sdbak` copy using AES-256-CBC, PBKDF2-derived keys and HMAC-SHA256 authentication. It verifies that the encrypted file decrypts byte-for-byte to the original PostgreSQL dump, then copies the encrypted file and its SHA-256 sidecar to:

`%OneDrive%\SmartDine-Encrypted-Backups`

The password is read from the current Windows user's DPAPI-protected file at `%LOCALAPPDATA%\SmartDineBackup\7z-password.dpapi`. It is not passed as a command-line argument. The scheduled task runs only for this Windows user while logged in; Docker Desktop and OneDrive must be running. A local copy appearing in the OneDrive folder does not prove cloud upload has completed—confirm OneDrive says **Up to date**.

### Recover an encrypted backup

1. On the recovery Windows user profile, create the DPAPI password file again using the same archive password in a hidden prompt. Never send the password to anyone or put it in a script or command line:

```powershell
$dir = Join-Path $env:LOCALAPPDATA 'SmartDineBackup'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$secure = Read-Host 'Enter the backup encryption password' -AsSecureString
if ($secure.Length -lt 12) { throw 'Password is too short.' }
$protected = ConvertFrom-SecureString -SecureString $secure
Set-Content -LiteralPath (Join-Path $dir '7z-password.dpapi') -Value $protected -Encoding ASCII
$check = ConvertTo-SecureString -String ((Get-Content (Join-Path $dir '7z-password.dpapi') -Raw).Trim())
if ($check.Length -ne $secure.Length) { throw 'DPAPI verification failed.' }
Write-Host 'DPAPI password file verified.'
```

2. Verify the encrypted archive SHA-256 sidecar, then decrypt it (replace the paths with the exact archive you are recovering):

```powershell
$archive = '.\backups\encrypted\smartdine-YYYYMMDD-HHMMSS.sdbak'
$dump = '.\backups\recovered-smartdine.dump'
$expected = ((Get-Content ($archive + '.sha256') -Raw).Trim() -split '\s+')[0]
$actual = (Get-FileHash -Algorithm SHA256 $archive).Hash
if ($actual -ne $expected) { throw 'Encrypted archive checksum mismatch.' }
.\scripts\protect-backup.ps1 -Mode Decrypt -InputFile $archive -OutputFile $dump
```

3. Restore only into a NEW database using the existing guarded restore script. Choose a fresh target name:

```powershell
.\scripts\restore-postgres-to-new-db.ps1 -BackupFile .\backups\recovered-smartdine.dump -TargetDatabase smartdine_restore_recoverycheck
```

The original `smartdine` database is never a restore target. The `.sdbak` format is specific to `scripts/protect-backup.ps1`; keep that script with the encrypted backup. DPAPI files are tied to a Windows user profile, so a new recovery profile must create its own DPAPI file using the same password.

## Production database

- Use the managed database provider's native backup/snapshot feature and retention controls.
- Verify backup completion and retention in the provider dashboard without printing or sharing database credentials.
- Test restore only into a separate staging database/instance, never over the production database.
- Before applying Flyway migrations or changing production data, confirm a recent backup and a tested recovery path.

## Verification status

- The PostgreSQL backup and guarded restore scripts have been executed locally against Docker PostgreSQL 16. The user verified all 8 restored table counts matched the original database (53 records total); the original `smartdine` database was not modified. The new AES encryption/OneDrive automation still requires its first local end-to-end run after syncing `main`.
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
