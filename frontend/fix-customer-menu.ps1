$ErrorActionPreference = "Stop"

$target = Join-Path (Get-Location) "src\modules\customer-menu\CustomerMenu.jsx"
$folder = Split-Path $target -Parent

if (-not (Test-Path $folder)) {
    throw "Customer menu folder not found: $folder"
}

$base64 = @"
aW1wb3J0IHsgdXNlRWZmZWN0LCB1c2VNZW1vLCB1c2VTdGF0ZSB9IGZyb20gJ3JlYWN0JzsKCmV4cG9ydCBkZWZhdWx0IGZ1bmN0aW9uIEN1c3RvbWVyTWVudSgpIHsKICBjb25zdCBbbWVudSwgc2V0TWVudV0gPSB1c2VTdGF0ZShudWxsKTsKICBjb25zdCBbZXJyb3IsIHNldEVycm9yXSA9IHVzZVN0YXRlKCcnKTsKICBjb25zdCBbbG9hZGluZywgc2V0TG9hZGluZ10gPSB1c2VTdGF0ZSh0cnVlKTsKCiAgY29uc3QgW2NhcnQsIHNldENhcnRdID0gdXNlU3RhdGUoe30pOwogIGNvbnN0IFtjdXN0b21lck5vdGUsIHNldEN1c3RvbWVyTm90ZV0gPSB1c2VTdGF0ZSgnJyk7CiAgY29uc3QgW3BsYWNpbmdPcmRlciwgc2V0UGxhY2luZ09yZGVyXSA9IHVzZVN0YXRlKGZhbHNlKTsKICBjb25zdCBbb3JkZXJNZXNzYWdlLCBzZXRPcmRlck1lc3NhZ2VdID0gdXNlU3RhdGUoJycpOwogIGNvbnN0IFtvcmRlckVycm9yLCBzZXRPcmRlckVycm9yXSA9IHVzZVN0YXRlKCcnKTsKCiAgY29uc3QgdGFibGVUb2tlbiA9IG5ldyBVUkxTZWFyY2hQYXJhbXMoCiAgICB3aW5kb3cubG9jYXRpb24uc2VhcmNoCiAgKS5nZXQoJ3RhYmxlJyk7CgogIHVzZUVmZmVjdCgoKSA9PiB7CiAgICBpZiAoIXRhYmxlVG9rZW4pIHsKICAgICAgc2V0RXJyb3IoJ0ludmFsaWQgUVIgY29kZS4gVGFibGUgdG9rZW4gbWlzc2luZy4nKTsKICAgICAgc2V0TG9hZGluZyhmYWxzZSk7CiAgICAgIHJldHVybjsKICAgIH0KCiAgICBmZXRjaChgL2FwaS92MS9wdWJs
"@

$bytes = [Convert]::FromBase64String(($base64 -replace "\s", ""))
$content = [System.Text.Encoding]::UTF8.GetString($bytes)
[System.IO.File]::WriteAllText($target, $content, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "CustomerMenu.jsx updated successfully." -ForegroundColor Green
Write-Host "Lines: $((Get-Content $target).Count)"
Write-Host "`nRunning production build..." -ForegroundColor Cyan
npm run build

if ($LASTEXITCODE -ne 0) {
    throw "Build failed. Share the complete error output."
}

Write-Host "`nSUCCESS: CustomerMenu.jsx saved and frontend build passed." -ForegroundColor Green
