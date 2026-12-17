#requires -Version 5.1
<#
FUKORIA ADMIN WEB - SAFE INSTALLER / PREFLIGHT
- Scope: admin-api and admin-dashboard only.
- Creates a timestamped backup and report.
- Validates required files, JavaScript syntax, configuration, and Git whitespace.
- Optional Wrangler dry-run only when Wrangler is already installed.
- DOES NOT deploy, create Pages projects, upload secrets, change Firebase rules,
  modify source files, switch branches, or alter Git state.
#>

$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"

$Repo = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupRoot = Join-Path $Repo "_backup-fukoria-admin-$Stamp"
$ReportPath = Join-Path $Repo "_Fukoria-Admin-Install-Report-$Stamp.txt"

$script:Pass = 0
$script:Fail = 0
$script:Warn = 0
$script:Report = New-Object System.Collections.Generic.List[string]

function Write-Result {
    param(
        [ValidateSet("PASS","FAIL","WARNING","INFO")]
        [string]$Level,
        [string]$Message
    )
    $line = "[$Level] $Message"
    $script:Report.Add($line)
    switch ($Level) {
        "PASS"    { $script:Pass++; Write-Host $line -ForegroundColor Green }
        "FAIL"    { $script:Fail++; Write-Host $line -ForegroundColor Red }
        "WARNING" { $script:Warn++; Write-Host $line -ForegroundColor Yellow }
        default   { Write-Host $line -ForegroundColor Cyan }
    }
}

function Stop-Safe {
    param([string]$Message)
    Write-Result "FAIL" $Message
    Write-Result "INFO" "Proses dihentikan dengan aman. Tidak ada deployment."
    Save-Report
    return
}

function Save-Report {
    $script:Report.Add("")
    $script:Report.Add("SUMMARY PASS=$script:Pass FAIL=$script:Fail WARNING=$script:Warn")
    $script:Report.Add("Generated: $(Get-Date -Format o)")
    try {
        $script:Report | Set-Content -LiteralPath $ReportPath -Encoding UTF8
        Write-Host "`nLaporan: $ReportPath" -ForegroundColor Cyan
    } catch {
        Write-Host "Gagal menyimpan laporan: $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host "`n========== FUKORIA ADMIN WEB SAFE INSTALLER ==========" -ForegroundColor Cyan
Write-Host "Repository : $Repo"
Write-Host "Mode       : BACKUP + VALIDASI LOKAL (TANPA DEPLOYMENT)"
Write-Host "Cakupan    : admin-api dan admin-dashboard saja`n"

if (-not (Test-Path -LiteralPath $Repo -PathType Container)) {
    Write-Result "FAIL" "Folder repository tidak ditemukan: $Repo"
    Save-Report
    return
}

Set-Location -LiteralPath $Repo

# Confirm the expected project structure before creating any backup.
$required = @(
    "admin-api\wrangler.toml",
    "admin-api\src\index.js",
    "admin-api\src\auth.js",
    "admin-api\src\firestore.js",
    "admin-dashboard\index.html",
    "admin-dashboard\admin.js",
    "admin-dashboard\admin.css",
    "admin-dashboard\firebase-config.js",
    "admin-dashboard\_headers"
)

$missing = @()
foreach ($rel in $required) {
    if (Test-Path -LiteralPath (Join-Path $Repo $rel) -PathType Leaf) {
        Write-Result "PASS" "File tersedia: $rel"
    } else {
        Write-Result "FAIL" "File wajib tidak ditemukan: $rel"
        $missing += $rel
    }
}

if ($missing.Count -gt 0) {
    Write-Result "INFO" "Backup dan validasi lanjutan dilewati karena file wajib belum lengkap."
    Save-Report
    return
}

# Backup only the Admin Web scope. Preserve relative paths.
try {
    New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
    foreach ($rel in $required) {
        $src = Join-Path $Repo $rel
        $dst = Join-Path $BackupRoot $rel
        $dstDir = Split-Path -Parent $dst
        New-Item -ItemType Directory -Path $dstDir -Force | Out-Null
        Copy-Item -LiteralPath $src -Destination $dst -Force
    }
    Write-Result "PASS" "Backup Admin Web dibuat: $BackupRoot"
} catch {
    Write-Result "FAIL" "Pembuatan backup gagal: $($_.Exception.Message)"
    Save-Report
    return
}

# Node.js presence and syntax checks.
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Result "WARNING" "Node.js tidak ditemukan; pemeriksaan sintaks dilewati."
} else {
    $jsFiles = @(
        "admin-api\src\index.js",
        "admin-api\src\auth.js",
        "admin-api\src\firestore.js",
        "admin-dashboard\admin.js",
        "admin-dashboard\firebase-config.js"
    )
    foreach ($rel in $jsFiles) {
        & node --check (Join-Path $Repo $rel) 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Result "PASS" "Node syntax: $rel"
        } else {
            Write-Result "FAIL" "Node syntax gagal: $rel"
        }
    }
}

# Check Worker configuration without printing any secret values.
$wranglerPath = Join-Path $Repo "admin-api\wrangler.toml"
$wranglerText = Get-Content -LiteralPath $wranglerPath -Raw

$configChecks = @(
    @{ Pattern = '(?m)^\s*name\s*=\s*"fukoria-admin-api"\s*$'; Label = "Worker name fukoria-admin-api" },
    @{ Pattern = '(?m)^\s*main\s*=\s*"src/index\.js"\s*$'; Label = "Worker entry point src/index.js" },
    @{ Pattern = '(?m)^\s*FIREBASE_PROJECT_ID\s*=\s*"fukoria"\s*$'; Label = "Firebase project ID fukoria" },
    @{ Pattern = '(?m)^\s*ADMIN_ORIGIN\s*='; Label = "ADMIN_ORIGIN terdefinisi" }
)
foreach ($check in $configChecks) {
    if ($wranglerText -match $check.Pattern) {
        Write-Result "PASS" $check.Label
    } else {
        Write-Result "FAIL" "Konfigurasi tidak sesuai: $($check.Label)"
    }
}

# Confirm required environment variable names are referenced by source code.
$apiSources = Get-Content -LiteralPath (Join-Path $Repo "admin-api\src\index.js") -Raw
$firestoreSources = Get-Content -LiteralPath (Join-Path $Repo "admin-api\src\firestore.js") -Raw

$envChecks = @(
    @{ Text = $apiSources; Pattern = 'ADMIN_UIDS'; Label = "ADMIN_UIDS digunakan oleh Worker" },
    @{ Text = $apiSources; Pattern = 'FIREBASE_WEB_API_KEY'; Label = "FIREBASE_WEB_API_KEY digunakan oleh Worker" },
    @{ Text = $firestoreSources; Pattern = 'SERVICE_ACCOUNT_EMAIL'; Label = "SERVICE_ACCOUNT_EMAIL digunakan oleh Worker" },
    @{ Text = $firestoreSources; Pattern = 'SERVICE_ACCOUNT_PRIVATE_KEY'; Label = "SERVICE_ACCOUNT_PRIVATE_KEY digunakan oleh Worker" }
)
foreach ($check in $envChecks) {
    if ($check.Text -match $check.Pattern) {
        Write-Result "PASS" $check.Label
    } else {
        Write-Result "FAIL" "Referensi konfigurasi tidak ditemukan: $($check.Label)"
    }
}

# Dashboard must point to the expected API endpoint path and use Firebase ID token.
$dashboardJs = Get-Content -LiteralPath (Join-Path $Repo "admin-dashboard\admin.js") -Raw
if ($dashboardJs -match 'getIdToken') {
    Write-Result "PASS" "Dashboard mengambil Firebase ID token"
} else {
    Write-Result "FAIL" "Dashboard tidak ditemukan menggunakan getIdToken"
}
if ($dashboardJs -match '/api/admin/session' -and $dashboardJs -match '/api/admin/users') {
    Write-Result "PASS" "Route session dan users ditemukan pada Dashboard"
} else {
    Write-Result "FAIL" "Route API utama tidak lengkap pada Dashboard"
}

# Check Firebase Web config project ID, without printing API key.
$firebaseConfig = Get-Content -LiteralPath (Join-Path $Repo "admin-dashboard\firebase-config.js") -Raw
if ($firebaseConfig -match 'projectId\s*:\s*["'']fukoria["'']') {
    Write-Result "PASS" "Firebase Dashboard mengarah ke project fukoria"
} else {
    Write-Result "FAIL" "Firebase projectId Dashboard bukan fukoria atau tidak ditemukan"
}

# Targeted Git whitespace check. Does not modify files.
$git = Get-Command git -ErrorAction SilentlyContinue
if ($git) {
    $diffOutput = @(& git diff --check -- admin-api admin-dashboard 2>&1)
    $gitExit = $LASTEXITCODE
    if ($gitExit -eq 0 -and $diffOutput.Count -eq 0) {
        Write-Result "PASS" "git diff --check untuk Admin bersih"
    } elseif ($gitExit -eq 0) {
        Write-Result "WARNING" "git diff --check menemukan peringatan pada cakupan Admin"
        foreach ($line in $diffOutput | Select-Object -First 10) {
            Write-Result "INFO" ([string]$line)
        }
    } else {
        Write-Result "WARNING" "git diff --check tidak dapat diselesaikan"
    }
} else {
    Write-Result "WARNING" "Git tidak ditemukan; pemeriksaan diff dilewati."
}

# Wrangler dry-run is optional and strictly non-publishing.
$wrangler = Get-Command wrangler -ErrorAction SilentlyContinue
if ($wrangler) {
    Write-Host "`nMenjalankan Wrangler dry-run (tidak menerbitkan Worker)..." -ForegroundColor Cyan
    Push-Location (Join-Path $Repo "admin-api")
    try {
        & wrangler deploy --dry-run --config ".\wrangler.toml" 2>&1 |
            ForEach-Object {
                $line = [string]$_
                if ($line -match '(?i)secret|private.?key|token|password') {
                    Write-Result "INFO" "[baris disembunyikan karena berpotensi memuat informasi sensitif]"
                } else {
                    Write-Host $line
                }
            }
        if ($LASTEXITCODE -eq 0) {
            Write-Result "PASS" "Wrangler dry-run berhasil; tidak ada deployment."
        } else {
            Write-Result "WARNING" "Wrangler dry-run gagal atau memerlukan konfigurasi tambahan."
        }
    } catch {
        Write-Result "WARNING" "Wrangler dry-run tidak dapat dijalankan: $($_.Exception.Message)"
    } finally {
        Pop-Location
    }
} else {
    Write-Result "WARNING" "Wrangler CLI tidak ditemukan; dry-run dilewati."
}

Write-Result "INFO" "Tidak ada secret yang dipasang atau dibaca."
Write-Result "INFO" "Tidak ada Firebase Rules yang diubah."
Write-Result "INFO" "Tidak ada Worker/Pages yang dideploy atau dibuat."
Write-Result "INFO" "Tidak ada file sumber Admin yang ditimpa; proses ini adalah backup dan validasi lokal."

Write-Host "`n========== HASIL AKHIR ==========" -ForegroundColor Cyan
Write-Host "PASS    : $script:Pass" -ForegroundColor Green
Write-Host "FAIL    : $script:Fail" -ForegroundColor Red
Write-Host "WARNING : $script:Warn" -ForegroundColor Yellow
Write-Host "BACKUP  : $BackupRoot"
Save-Report

if ($script:Fail -gt 0) {
    Write-Host "`nSTATUS: BELUM AMAN - perbaiki FAIL sebelum tahap berikutnya." -ForegroundColor Red
} else {
    Write-Host "`nSTATUS: VALIDASI LOKAL SELESAI - ini BUKAN bukti deployment atau kesiapan produksi." -ForegroundColor Green
}

Write-Host "`nPowerShell tetap terbuka. Tidak ada perintah exit yang dijalankan."
