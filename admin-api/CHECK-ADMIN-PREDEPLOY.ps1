
$ErrorActionPreference = "Stop"

# FUKORIA ADMIN - PRE-DEPLOYMENT CHECK
# WEB PC ONLY | READ ONLY | NO DEPLOYMENT

$Repo = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
$SecretDir = "D:\Fukoria-Secrets"

$ServiceAccountPath = Join-Path $SecretDir "service-account-fukoria.json"
$AdminUidPath = Join-Path $SecretDir "admin-uid.txt"
$FirebaseConfigPath = Join-Path $Repo "aset\firebase-config.js"

$WorkerDir = Join-Path $Repo "admin-api"
$DashboardDir = Join-Path $Repo "admin-dashboard"

$WorkerConfig = Join-Path $WorkerDir "wrangler.toml"
$WorkerFiles = @(
    (Join-Path $WorkerDir "src\index.js"),
    (Join-Path $WorkerDir "src\firestore.js"),
    (Join-Path $WorkerDir "src\auth.js")
)

$DashboardJS = Join-Path $DashboardDir "admin.js"
$DashboardConfig = Join-Path $DashboardDir "firebase-config.js"

$ExpectedEmail = "nightfriendr@gmail.com"
$ExpectedWorkerUrl = "https://fukoria-admin-api.nightfriendr.workers.dev"

$Passed = 0
$Failed = 0
$Warnings = 0

function Pass {
    param([string]$Message)
    $script:Passed++
    Write-Host "[PASS] $Message" -ForegroundColor Green
}

function Fail {
    param([string]$Message)
    $script:Failed++
    Write-Host "[FAIL] $Message" -ForegroundColor Red
}

function Warn {
    param([string]$Message)
    $script:Warnings++
    Write-Host "[WARN] $Message" -ForegroundColor Yellow
}

function Require-File {
    param([string]$Path)

    if (!(Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw "File tidak ditemukan: $Path"
    }
}

function Get-FirebaseApiKey {
    Require-File $FirebaseConfigPath

    $source = Get-Content -LiteralPath $FirebaseConfigPath -Raw
    $pattern = '\bapiKey\s*:\s*["'']([^"'']+)["'']'
    $match = [regex]::Match($source, $pattern)

    if (!$match.Success) {
        throw "Firebase API key tidak ditemukan."
    }

    return $match.Groups[1].Value
}

function Test-NodeFile {
    param([string]$Path)

    & node.exe --check $Path

    if ($LASTEXITCODE -eq 0) {
        Pass "Sintaks JavaScript: $(Split-Path $Path -Leaf)"
    }
    else {
        Fail "Sintaks JavaScript gagal: $(Split-Path $Path -Leaf)"
    }
}

function Get-HttpStatus {
    param($ErrorRecord)

    try {
        return [int]$ErrorRecord.Exception.Response.StatusCode
    }
    catch {
        return 0
    }
}

try {
    Write-Host "`n=== FUKORIA ADMIN PRE-DEPLOYMENT CHECK ===" -ForegroundColor Cyan

    Set-Location $Repo

    # 1. KREDENSIAL LOKAL

    Write-Host "`n=== 1. KREDENSIAL LOKAL ===" -ForegroundColor Cyan

    Require-File $ServiceAccountPath
    Require-File $AdminUidPath

    $sa = Get-Content -LiteralPath $ServiceAccountPath -Raw |
        ConvertFrom-Json

    if ($sa.type -ne "service_account" -or
        $sa.project_id -ne "fukoria" -or
        !$sa.client_email -or
        !$sa.private_key -or
        $sa.private_key -notmatch 'BEGIN PRIVATE KEY') {
        throw "Service Account tidak valid untuk project fukoria."
    }

    Pass "Service Account JSON valid untuk project fukoria."

    $uid = (Get-Content -LiteralPath $AdminUidPath -Raw).Trim()

    if ($uid -notmatch '^[A-Za-z0-9:_-]{10,128}$') {
        throw "Format UID administrator tidak valid."
    }

    Pass "Format UID administrator valid."
    Write-Host "[INFO] UID tidak ditampilkan."

    # 2. VERIFIKASI IDENTITAS FIREBASE AUTH

    Write-Host "`n=== 2. VERIFIKASI FIREBASE AUTH ===" -ForegroundColor Cyan

    $apiKey = Get-FirebaseApiKey

    if ($apiKey.Length -lt 20) {
        throw "Firebase API key tidak valid."
    }

    Pass "Firebase API key ditemukan."

    Write-Host ""
    Write-Host "Masukkan password akun administrator Firebase." -ForegroundColor Yellow
    Write-Host "Password tidak akan ditampilkan." -ForegroundColor Gray

    $securePassword = Read-Host "Password Firebase" -AsSecureString

    if (!$securePassword -or $securePassword.Length -eq 0) {
        throw "Password tidak boleh kosong."
    }

    $bstr = [IntPtr]::Zero
    $plainPassword = $null
    $idToken = $null

    try {
        $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR(
            $securePassword
        )

        $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR(
            $bstr
        )

        $signInUrl = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$apiKey"

        $signInBody = @{
            email             = $ExpectedEmail
            password          = $plainPassword
            returnSecureToken = $true
        } | ConvertTo-Json -Compress

        try {
            $signIn = Invoke-RestMethod `
                -Uri $signInUrl `
                -Method Post `
                -ContentType "application/json" `
                -Body $signInBody `
                -TimeoutSec 30
        }
        catch {
            $status = Get-HttpStatus $_
            throw "Login Firebase gagal. Periksa password, koneksi, dan API key. HTTP: $status"
        }

        if (!$signIn.idToken -or !$signIn.localId) {
            throw "Firebase tidak mengembalikan identitas login yang lengkap."
        }

        if ($signIn.localId -ne $uid) {
            throw "UID hasil login tidak cocok dengan UID administrator tersimpan."
        }

        if ($signIn.email -ine $ExpectedEmail) {
            throw "Email hasil login tidak cocok dengan email administrator."
        }

        $idToken = $signIn.idToken

        Pass "Login Firebase berhasil."
        Pass "UID hasil login cocok dengan UID administrator."

        # Lookup wajib memakai idToken, bukan localId.

        $lookupUrl = "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=$apiKey"

        $lookupBody = @{
            idToken = $idToken
        } | ConvertTo-Json -Compress

        try {
            $lookup = Invoke-RestMethod `
                -Uri $lookupUrl `
                -Method Post `
                -ContentType "application/json" `
                -Body $lookupBody `
                -TimeoutSec 30
        }
        catch {
            $status = Get-HttpStatus $_
            throw "Firebase Auth lookup dengan idToken gagal. HTTP: $status"
        }

        if (!$lookup.users -or $lookup.users.Count -lt 1) {
            throw "Akun administrator tidak ditemukan pada Firebase Auth."
        }

        $firebaseUser = $lookup.users[0]

        if ($firebaseUser.localId -ne $uid) {
            throw "UID Firebase tidak cocok."
        }

        if ($firebaseUser.email -ine $ExpectedEmail) {
            throw "Email Firebase tidak cocok dengan email administrator."
        }

        if ($firebaseUser.emailVerified -ne $true) {
            throw "Email administrator belum terverifikasi."
        }

        if ($firebaseUser.disabled -eq $true) {
            throw "Akun administrator dinonaktifkan."
        }

        Pass "Email administrator terverifikasi."
        Pass "Akun administrator aktif."
    }
    finally {
        $idToken = $null
        $plainPassword = $null

        if ($bstr -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        }

        if ($securePassword) {
            $securePassword.Dispose()
        }

        $signInBody = $null
        $lookupBody = $null
        $signIn = $null
        $lookup = $null
    }

    # 3. KONFIGURASI WORKER

    Write-Host "`n=== 3. KONFIGURASI WORKER ===" -ForegroundColor Cyan

    Require-File $WorkerConfig

    foreach ($file in $WorkerFiles) {
        Require-File $file
        Pass "File Worker ditemukan: $(Split-Path $file -Leaf)"
    }

    $config = Get-Content -LiteralPath $WorkerConfig -Raw

    if ($config -notmatch '(?m)^\s*name\s*=\s*"fukoria-admin-api"\s*$') {
        throw "Nama Worker tidak sesuai."
    }

    if ($config -notmatch '(?m)^\s*main\s*=\s*"src/index.js"\s*$') {
        throw "Entry point Worker tidak sesuai."
    }

    if ($config -notmatch '(?m)^\s*FIREBASE_PROJECT_ID\s*=\s*"fukoria"\s*$') {
        throw "Firebase project ID Worker tidak sesuai."
    }

    if ($config -notmatch 'https://fukoria-admin\.pages\.dev') {
        throw "ADMIN_ORIGIN belum memuat domain dashboard."
    }

    Pass "Konfigurasi Worker sesuai."

    # 4. KONFIGURASI DASHBOARD

    Write-Host "`n=== 4. KONFIGURASI DASHBOARD ===" -ForegroundColor Cyan

    Require-File $DashboardJS
    Require-File $DashboardConfig
    Require-File (Join-Path $DashboardDir "index.html")
    Require-File (Join-Path $DashboardDir "admin.css")
    Require-File (Join-Path $DashboardDir "_headers")

    $dashboard = Get-Content -LiteralPath $DashboardJS -Raw
    $firebaseConfig = Get-Content -LiteralPath $DashboardConfig -Raw

    if ($dashboard -notmatch [regex]::Escape($ExpectedWorkerUrl)) {
        throw "Endpoint Worker pada dashboard tidak sesuai."
    }

    if ($firebaseConfig -notmatch 'projectId\s*:\s*["'']fukoria["'']') {
        throw "Firebase projectId dashboard tidak sesuai."
    }

    Pass "Konfigurasi Dashboard sesuai."
    Pass "File publik Dashboard tersedia."

    # 5. SINTAKS JAVASCRIPT

    Write-Host "`n=== 5. SINTAKS JAVASCRIPT ===" -ForegroundColor Cyan

    if (!(Get-Command node.exe -ErrorAction SilentlyContinue)) {
        Warn "Node.js tidak ditemukan."
    }
    else {
        foreach ($file in $WorkerFiles) {
            Test-NodeFile $file
        }

        Test-NodeFile $DashboardJS
    }

    # 6. STATUS CLOUDFLARE

    Write-Host "`n=== 6. STATUS CLOUDFLARE ===" -ForegroundColor Cyan

    if (Get-Command npx.cmd -ErrorAction SilentlyContinue) {
        Push-Location $WorkerDir

        try {
            & npx.cmd --yes wrangler@latest whoami

            if ($LASTEXITCODE -eq 0) {
                Pass "Akun Cloudflare dapat diakses."
            }
            else {
                Warn "Status akun Cloudflare belum terverifikasi."
            }
        }
        finally {
            Pop-Location
        }
    }
    else {
        Warn "npx.cmd tidak ditemukan."
    }

    # 7. LAPORAN

    Write-Host "`n==================================" -ForegroundColor Cyan
    Write-Host "HASIL PEMERIKSAAN" -ForegroundColor Cyan
    Write-Host "==================================" -ForegroundColor Cyan

    Write-Host "PASS    : $Passed" -ForegroundColor Green
    Write-Host "FAIL    : $Failed" -ForegroundColor Red
    Write-Host "WARNING : $Warnings" -ForegroundColor Yellow

    Write-Host "`nBelum diuji:"
    Write-Host "- Izin Service Account ke Firestore."
    Write-Host "- Worker runtime setelah deployment."
    Write-Host "- Login Dashboard sungguhan."
    Write-Host "- Pengambilan arsip Firestore."

    Write-Host "`nTidak ada file sumber yang diubah oleh pemeriksaan."
    Write-Host "Tidak ada secret dikirim ke Cloudflare."
    Write-Host "Tidak ada deployment atau Git commit/push."

    if ($Failed -gt 0) {
        Write-Host "`n[HASIL] PEMERIKSAAN GAGAL." -ForegroundColor Red
        return
    }

    Write-Host "`n[HASIL] PEMERIKSAAN SELESAI." -ForegroundColor Green
}
catch {
    Write-Host "`n[BERHENTI] $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Sesi PowerShell tetap terbuka."
    return
}
