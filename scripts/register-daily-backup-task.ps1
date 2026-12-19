$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$script = Join-Path $PSScriptRoot "daily-backup.ps1"
if (-not (Test-Path -LiteralPath $script)) { throw "Daily backup script not found." }

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Daily -At 2:00AM
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1)
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName "SmartDine-Daily-PostgreSQL-Backup" -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "Creates and verifies a PostgreSQL backup without deleting old backups." -Force | Out-Null
Write-Host "Daily backup task registered for 2:00 AM while this Windows user is logged in."
Write-Host "Run now: Start-ScheduledTask -TaskName 'SmartDine-Daily-PostgreSQL-Backup'"
