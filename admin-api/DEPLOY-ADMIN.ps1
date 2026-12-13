param(
    [switch]$Deploy
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# ------------------------------------------------------------
# 1. VALIDASI BRANCH DAN KONDISI REPOSITORY
# ------------------------------------------------------------

$branch = (& git branch --show-current).Trim()

if ($LASTEXITCODE -ne 0) {
    throw "Tidak dapat membaca branch Git."
}

if ($branch -ne "feature/assistant-cloud-archive-admin") {
    throw "Branch salah. Branch aktif: $branch"
}

$gitChanges = @(& git status --porcelain)

if ($LASTEXITCODE -ne 0) {
    throw "Tidak dapat membaca status Git."
}

if ($gitChanges.Count -gt 0) {
    throw "Repository tidak bersih. Periksa git status sebelum melanjutkan."
}

Write-Host "Branch dan status Git OK." -ForegroundColor Green

# ------------------------------------------------------------
# 2. VALIDASI FILE
# ------------------------------------------------------------

$requiredFiles = @(
    "aset/assistant.js",
    "aset/assistant.css",
    "aset/assistant-cloud.js",
    "aset/firebase-config.js",
    "admin-dashboard/firebase-config.js",
    "halaman/33-fukoria-assistant.html",
    "Fukoria-Android/www/aset/assistant.js",
    "Fukoria-Android/www/aset/assistant.css",
    "Fukoria-Android/www/aset/assistant-cloud.js",
    "Fukoria-Android/www/halaman/33-fukoria-assistant.html",
    "admin-dashboard/index.html",
    "admin-dashboard/admin.js",
    "admin-dashboard/admin.css",
    "admin-api/src/index.js",
    "admin-api/wrangler.toml",
    "firestore.rules"
)

foreach ($rel in $requiredFiles) {
    if (!(Test-Path (Join-Path $root $rel) -PathType Leaf)) {
        throw "File wajib tidak ditemukan: $rel"
    }
}

Write-Host "Semua file wajib tersedia." -ForegroundColor Green

# ------------------------------------------------------------
# 3. BACKUP
# ------------------------------------------------------------

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $root "_backup-assistant-admin-$stamp"

New-Item -ItemType Directory -Path $backup -Force | Out-Null

foreach ($rel in $requiredFiles) {
    $src = Join-Path $root $rel
    $dst = Join-Path $backup $rel

    New-Item -ItemType Directory -Path (Split-Path -Parent $dst) -Force |
        Out-Null

    Copy-Item $src $dst -Force
}

Write-Host "Backup dibuat: $backup" -ForegroundColor Green

# ------------------------------------------------------------
# 4. PEMERIKSAAN SINTAKS POWERSHELL
# ------------------------------------------------------------

$tokens = $null
$parseErrors = $null

[System.Management.Automation.Language.Parser]::ParseFile(
    $PSCommandPath,
    [ref]$tokens,
    [ref]$parseErrors
) | Out-Null

if ($parseErrors.Count -gt 0) {
    $parseErrors | ForEach-Object {
        Write-Host $_.Message -ForegroundColor Red
    }

    throw "Sintaks installer PowerShell tidak valid."
}

Write-Host "PowerShell syntax OK." -ForegroundColor Green

# ------------------------------------------------------------
# 5. PEMERIKSAAN JAVASCRIPT
# ------------------------------------------------------------

$nodeFiles = @(
    "aset/assistant.js",
    "aset/assistant-cloud.js",
    "Fukoria-Android/www/aset/assistant.js",
    "Fukoria-Android/www/aset/assistant-cloud.js",
    "admin-dashboard/admin.js"
)

foreach ($rel in $nodeFiles) {
    & node --check (Join-Path $root $rel)

    if ($LASTEXITCODE -ne 0) {
        throw "Pemeriksaan JavaScript gagal: $rel"
    }

    Write-Host "Node syntax OK: $rel" -ForegroundColor Green
}

$workerSource = Join-Path $root "admin-api/src/index.js"
$tempModule = Join-Path $env:TEMP (
    "fk-admin-worker-" + [guid]::NewGuid().ToString("N") + ".mjs"
)

try {
    Copy-Item $workerSource $tempModule -Force

    & node --check $tempModule

    if ($LASTEXITCODE -ne 0) {
        throw "Pemeriksaan sintaks Worker gagal."
    }

    Write-Host "Worker ES module syntax OK." -ForegroundColor Green
}
finally {
    Remove-Item $tempModule -Force -ErrorAction SilentlyContinue
}

# ------------------------------------------------------------
# 6. PEMERIKSAAN SHA256 WEB DAN ANDROID
# ------------------------------------------------------------

$parityFiles = @(
    "assistant.js",
    "assistant.css",
    "assistant-cloud.js"
)

foreach ($name in $parityFiles) {
    $web = Join-Path $root "aset/$name"
    $android = Join-Path $root "Fukoria-Android/www/aset/$name"

    $h1 = (Get-FileHash $web -Algorithm SHA256).Hash
    $h2 = (Get-FileHash $android -Algorithm SHA256).Hash

    if ($h1 -ne $h2) {
        throw "SHA256 Web/Android tidak cocok: $name"
    }

    Write-Host "SHA256 cocok: $name" -ForegroundColor Green
}

$htmlWeb = Join-Path $root "halaman/33-fukoria-assistant.html"
$htmlAndroid = Join-Path $root "Fukoria-Android/www/halaman/33-fukoria-assistant.html"

if (
    (Get-FileHash $htmlWeb -Algorithm SHA256).Hash -ne
    (Get-FileHash $htmlAndroid -Algorithm SHA256).Hash
) {
    throw "SHA256 HTML Assistant Web/Android tidak cocok."
}

Write-Host "SHA256 HTML cocok." -ForegroundColor Green

# ------------------------------------------------------------
# 7. MODE PEMERIKSAAN SAJA
# ------------------------------------------------------------

if (!$Deploy) {
    Write-Host ""
    Write-Host "PEMERIKSAAN SELESAI." -ForegroundColor Green
    Write-Host "Belum ada secrets yang dipasang."
    Write-Host "Belum ada Worker atau Pages yang dideploy."
    Write-Host "Firestore rules belum diterapkan."
    Write-Host "Untuk deployment, jalankan ulang dengan -Deploy."
    exit 0
}

# ------------------------------------------------------------
# 8. KONFIRMASI DEPLOYMENT
# ------------------------------------------------------------

Write-Host ""
Write-Host "PERINGATAN: MODE DEPLOYMENT AKTIF." -ForegroundColor Yellow
Write-Host "Worker dan Admin Dashboard akan diterbitkan ke Cloudflare."
Write-Host "Firestore rules TIDAK akan dideploy oleh script ini."

$confirmation = Read-Host "Ketik DEPLOY untuk menyetujui deployment"

if ($confirmation -cne "DEPLOY") {
    throw "Deployment dibatalkan."
}

# ------------------------------------------------------------
# 9. VALIDASI KREDENSIAL
# ------------------------------------------------------------

$configPath = Join-Path $root "aset/firebase-config.js"
$config = Get-Content $configPath -Raw

if ($config -notmatch 'apiKey\s*:\s*["'']([^"'']+)["'']') {
    throw "Firebase apiKey tidak ditemukan."
}

$firebaseApiKey = $Matches[1]

$saPath = Read-Host "Path file JSON Service Account Google Cloud"

if (!(Test-Path $saPath -PathType Leaf)) {
    throw "File Service Account tidak ditemukan."
}

$sa = Get-Content $saPath -Raw | ConvertFrom-Json

if (
    !$sa.client_email -or
    !$sa.private_key -or
    $sa.project_id -ne "fukoria"
) {
    throw "Service Account harus berasal dari project fukoria dan memiliki client_email serta private_key."
}

$adminUid = Read-Host "Firebase UID administrator"

if ($adminUid -notmatch '^[A-Za-z0-9:_-]{10,128}$') {
    throw "Format Firebase UID tidak valid."
}

# ------------------------------------------------------------
# 10. CLOUDFLARE LOGIN
# ------------------------------------------------------------

& npx.cmd wrangler whoami

if ($LASTEXITCODE -ne 0) {
    throw "Cloudflare belum login. Jalankan npx.cmd wrangler login."
}

# ------------------------------------------------------------
# 11. PEMASANGAN WORKER SECRETS
# ------------------------------------------------------------

function Set-WorkerSecret {
    param(
        [string]$Name,
        [string]$Value
    )

    $temp = Join-Path $env:TEMP (
        "fk-secret-" + [guid]::NewGuid().ToString("N") + ".txt"
    )

    try {
        [IO.File]::WriteAllText(
            $temp,
            $Value,
            [System.Text.UTF8Encoding]::new($false)
        )

        $configFile = Join-Path $root "admin-api/wrangler.toml"

        $command = 'npx.cmd wrangler secret put ' +
            $Name +
            ' --config "' +
            $configFile +
            '" < "' +
            $temp +
            '"'

        & cmd.exe /d /c $command

        if ($LASTEXITCODE -ne 0) {
            throw "Gagal memasang Worker secret: $Name"
        }

        Write-Host "Secret berhasil dipasang: $Name" -ForegroundColor Green
    }
    finally {
        Remove-Item $temp -Force -ErrorAction SilentlyContinue
    }
}

Set-WorkerSecret "SERVICE_ACCOUNT_EMAIL" ([string]$sa.client_email)
Set-WorkerSecret "SERVICE_ACCOUNT_PRIVATE_KEY" ([string]$sa.private_key)
Set-WorkerSecret "FIREBASE_WEB_API_KEY" $firebaseApiKey
Set-WorkerSecret "ADMIN_UIDS" $adminUid

# ------------------------------------------------------------
# 12. DEPLOY WORKER
# ------------------------------------------------------------

$workerConfig = Join-Path $root "admin-api/wrangler.toml"

& npx.cmd wrangler deploy --config $workerConfig

if ($LASTEXITCODE -ne 0) {
    throw "Deployment Admin API Worker gagal."
}

# ------------------------------------------------------------
# 13. DEPLOY CLOUDFLARE PAGES
# ------------------------------------------------------------

& npx.cmd wrangler pages project create fukoria-admin --production-branch main

if ($LASTEXITCODE -ne 0) {
    throw "Pembuatan/verifikasi project Pages gagal. Periksa project Cloudflare sebelum mengulang."
}

$dashboard = Join-Path $root "admin-dashboard"

& npx.cmd wrangler pages deploy $dashboard `
    --project-name fukoria-admin `
    --branch main

if ($LASTEXITCODE -ne 0) {
    throw "Deployment Admin Dashboard gagal."
}

Write-Host ""
Write-Host "Deployment selesai." -ForegroundColor Green
Write-Host "Dashboard: https://fukoria-admin.pages.dev"
Write-Host "Worker: https://fukoria-admin-api.nightfriendr.workers.dev"
Write-Host "Tambahkan domain Dashboard ke Firebase Authentication > Authorized domains."
Write-Host "Service Account disarankan menggunakan Cloud Datastore Viewer."
Write-Host "Firestore rules belum dideploy."
