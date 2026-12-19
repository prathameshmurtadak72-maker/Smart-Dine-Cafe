param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("Encrypt", "Decrypt")]
    [string]$Mode,
    [Parameter(Mandatory = $true)]
    [string]$InputFile,
    [Parameter(Mandatory = $true)]
    [string]$OutputFile
)

$ErrorActionPreference = "Stop"
$iterations = 500000
$magic = [Text.Encoding]::ASCII.GetBytes("SDBAK001")
$keyFile = Join-Path $env:LOCALAPPDATA "SmartDineBackup\7z-password.dpapi"

if (-not (Test-Path -LiteralPath $InputFile -PathType Leaf)) { throw "Input file not found." }
if (-not (Test-Path -LiteralPath $keyFile -PathType Leaf)) { throw "DPAPI protected password file not found." }
if (Test-Path -LiteralPath $OutputFile) { throw "Output already exists; refusing to overwrite it." }

$protected = (Get-Content -LiteralPath $keyFile -Raw).Trim()
$securePassword = ConvertTo-SecureString -String $protected
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
$password = $null
$passwordBytes = $null
$derived = $null
$aes = $null
$kdf = $null
$hmac = $null

try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    $passwordBytes = [Text.Encoding]::UTF8.GetBytes($password)

    if ($Mode -eq "Encrypt") {
        $salt = New-Object byte[] 16
        $iv = New-Object byte[] 16
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($salt); $rng.GetBytes($iv) } finally { $rng.Dispose() }

        $kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes -ArgumentList @($password, $salt, $iterations)
        $derived = $kdf.GetBytes(64)
        $aes = [Security.Cryptography.Aes]::Create()
        $aes.KeySize = 256
        $aes.BlockSize = 128
        $aes.Mode = [Security.Cryptography.CipherMode]::CBC
        $aes.Padding = [Security.Cryptography.PaddingMode]::PKCS7
        $aes.Key = [byte[]]($derived[0..31])
        $aes.IV = $iv

        $plain = [IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $InputFile).Path)
        $encryptor = $aes.CreateEncryptor()
        try { $cipher = $encryptor.TransformFinalBlock($plain, 0, $plain.Length) } finally { $encryptor.Dispose() }

        $headerStream = New-Object IO.MemoryStream
        $writer = New-Object IO.BinaryWriter($headerStream)
        try {
            $writer.Write($magic)
            $writer.Write([int]$iterations)
            $writer.Write($salt)
            $writer.Write($iv)
            $header = $headerStream.ToArray()
        } finally { $writer.Dispose(); $headerStream.Dispose() }

        $macKey = [byte[]]($derived[32..63])
        $authenticated = New-Object byte[] ($header.Length + $cipher.Length)
        [Buffer]::BlockCopy($header, 0, $authenticated, 0, $header.Length)
        [Buffer]::BlockCopy($cipher, 0, $authenticated, $header.Length, $cipher.Length)
        $hmac = New-Object Security.Cryptography.HMACSHA256 -ArgumentList (,$macKey)
        $tag = $hmac.ComputeHash($authenticated)

        $output = New-Object byte[] ($authenticated.Length + $tag.Length)
        [Buffer]::BlockCopy($authenticated, 0, $output, 0, $authenticated.Length)
        [Buffer]::BlockCopy($tag, 0, $output, $authenticated.Length, $tag.Length)
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($OutputFile))) | Out-Null
        [IO.File]::WriteAllBytes([IO.Path]::GetFullPath($OutputFile), $output)
        Write-Host "Encrypted backup created and authenticated: $OutputFile"
    }
    else {
        $inputBytes = [IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $InputFile).Path)
        if ($inputBytes.Length -lt 76) { throw "Encrypted backup is too short or damaged." }
        $headerLength = 44
        $tagLength = 32
        $header = New-Object byte[] $headerLength
        [Buffer]::BlockCopy($inputBytes, 0, $header, 0, $headerLength)
        for ($i = 0; $i -lt $magic.Length; $i++) {
            if ($header[$i] -ne $magic[$i]) { throw "Unknown encrypted backup format." }
        }

        $storedIterations = [BitConverter]::ToInt32($header, 8)
        if ($storedIterations -lt 100000 -or $storedIterations -gt 2000000) { throw "Invalid KDF work factor." }
        $salt = New-Object byte[] 16
        $iv = New-Object byte[] 16
        [Buffer]::BlockCopy($header, 12, $salt, 0, 16)
        [Buffer]::BlockCopy($header, 28, $iv, 0, 16)

        $cipherLength = $inputBytes.Length - $headerLength - $tagLength
        if ($cipherLength -le 0 -or ($cipherLength % 16) -ne 0) { throw "Encrypted backup payload is invalid." }
        $authenticated = New-Object byte[] ($headerLength + $cipherLength)
        [Buffer]::BlockCopy($inputBytes, 0, $authenticated, 0, $authenticated.Length)
        $storedTag = New-Object byte[] $tagLength
        [Buffer]::BlockCopy($inputBytes, $authenticated.Length, $storedTag, 0, $tagLength)

        $kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes -ArgumentList @($password, $salt, $storedIterations)
        $derived = $kdf.GetBytes(64)
        $macKey = [byte[]]($derived[32..63])
        $hmac = New-Object Security.Cryptography.HMACSHA256 -ArgumentList (,$macKey)
        $actualTag = $hmac.ComputeHash($authenticated)
        if (-not [Security.Cryptography.CryptographicOperations]::FixedTimeEquals($storedTag, $actualTag)) {
            # Constant-time fallback for older .NET Framework
            $difference = 0
            for ($i = 0; $i -lt $tagLength; $i++) { $difference = $difference -bor ($storedTag[$i] -bxor $actualTag[$i]) }
            if ($difference -ne 0) { throw "Authentication failed: wrong password or damaged backup." }
        }

        $cipher = New-Object byte[] $cipherLength
        [Buffer]::BlockCopy($inputBytes, $headerLength, $cipher, 0, $cipherLength)
        $aes = [Security.Cryptography.Aes]::Create()
        $aes.KeySize = 256
        $aes.BlockSize = 128
        $aes.Mode = [Security.Cryptography.CipherMode]::CBC
        $aes.Padding = [Security.Cryptography.PaddingMode]::PKCS7
        $aes.Key = [byte[]]($derived[0..31])
        $aes.IV = $iv
        $decryptor = $aes.CreateDecryptor()
        try { $plain = $decryptor.TransformFinalBlock($cipher, 0, $cipher.Length) } finally { $decryptor.Dispose() }

        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($OutputFile))) | Out-Null
        [IO.File]::WriteAllBytes([IO.Path]::GetFullPath($OutputFile), $plain)
        Write-Host "Encrypted backup authenticated and decrypted: $OutputFile"
    }
}
finally {
    if ($bstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    if ($passwordBytes) { [Array]::Clear($passwordBytes, 0, $passwordBytes.Length) }
    if ($derived) { [Array]::Clear($derived, 0, $derived.Length) }
    if ($aes) { $aes.Dispose() }
    if ($kdf) { $kdf.Dispose() }
    if ($hmac) { $hmac.Dispose() }
    $password = $null
}