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

    # Encrypt with AES-256-CBC + HMAC-SHA256 using a DPAPI-protected password.
    # The password is never placed in a process command line or task arguments.
    $encryptedDir = Join-Path $root "backups\encrypted"
    New-Item -ItemType Directory -Force -Path $encryptedDir | Out-Null
    $encryptedName = [IO.Path]::GetFileNameWithoutExtension($latest.Name) + ".sdbak"
    $encryptedLocal = Join-Path $encryptedDir $encryptedName
    & (Join-Path $PSScriptRoot "protect-backup.ps1") -Mode Encrypt -InputFile $latest.FullName -OutputFile $encryptedLocal
    if ($LASTEXITCODE -ne 0) { throw "Encrypted backup creation failed." }

    # Prove the encrypted archive can be authenticated and restored before copying it off-site.
    $verificationFile = Join-Path $encryptedDir ($encryptedName + ".verify.dump")
    try {
        & (Join-Path $PSScriptRoot "protect-backup.ps1") -Mode Decrypt -InputFile $encryptedLocal -OutputFile $verificationFile
        if ($LASTEXITCODE -ne 0) { throw "Encrypted backup recovery verification failed." }
        $verificationHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $verificationFile).Hash
        if ($verificationHash -ne $actual) { throw "Encrypted backup recovery checksum does not match the original dump." }
    }
    finally {
        if (Test-Path -LiteralPath $verificationFile) { Remove-Item -LiteralPath $verificationFile -Force }
    }

    $encryptedHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $encryptedLocal).Hash
    Set-Content -LiteralPath ($encryptedLocal + ".sha256") -Value ($encryptedHash + "  " + $encryptedName) -Encoding ASCII

    if ([string]::IsNullOrWhiteSpace($env:OneDrive)) {
        throw "OneDrive environment path is unavailable for this Windows user."
    }
    $cloudDir = Join-Path $env:OneDrive "SmartDine-Encrypted-Backups"
    New-Item -ItemType Directory -Force -Path $cloudDir | Out-Null
    $cloudArchive = Join-Path $cloudDir $encryptedName
    if (Test-Path -LiteralPath $cloudArchive) {
        throw "Cloud backup already exists; refusing to overwrite: $cloudArchive"
    }
    Copy-Item -LiteralPath $encryptedLocal -Destination $cloudArchive
    Copy-Item -LiteralPath ($encryptedLocal + ".sha256") -Destination ($cloudArchive + ".sha256")

    $cloudHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $cloudArchive).Hash
    if ($cloudHash -ne $encryptedHash) { throw "OneDrive copy checksum mismatch." }

    "[$(Get-Date -Format o)] SUCCESS: $($latest.FullName) SHA256=$actual" | Add-Content -LiteralPath $log
    "[$(Get-Date -Format o)] ENCRYPTED: $encryptedLocal SHA256=$encryptedHash" | Add-Content -LiteralPath $log
    "[$(Get-Date -Format o)] OFFSITE COPY VERIFIED LOCALLY: $cloudArchive" | Add-Content -LiteralPath $log
} catch {
    "[$(Get-Date -Format o)] FAILED: $($_.Exception.Message)" | Add-Content -LiteralPath $log
    throw
}