#requires -Version 5.1
<#
FUKORIA ADMIN - DEPLOYMENT INSTALLER
Scope: admin-api + admin-dashboard only.
Default mode: backup + validation + Wrangler dry-run; NO deployment.
Actual deployment requires explicit -Deploy.
Does not modify Fukoria main app, Firebase Rules, or Git state.
#>

[CmdletBinding()]
param(
    [switch]$Deploy
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$Repo = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
$ApiDir = Join-Path $Repo "admin-api"
$DashboardDir = Join-Path $Repo "admin-dashboard"
$ServiceAccountPath = "D:\Fukoria-Secrets\service-account-fukoria.json"
$AdminUidPath = "D:\Fukoria-Secrets\admin-uid.txt"
$WorkerName = "fukoria-admin-api"
$PagesName = "fukoria-admin"
$PagesProductionBranch = "main"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupRoot = Join-Path $Repo "_backup-fukoria-admin-deploy-$Stamp"
$ReportPath = Join-Path $Repo "_Fukoria-Admin-Deploy-Report-$Stamp.txt"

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

function Invoke-Wrangler {
    param([string[]]$Arguments)
    Push-Location $ApiDir
    try {
        & npx --yes wrangler@latest @Arguments
        if ($LASTEXITCODE -ne 0) {
            throw "Wrangler gagal (exit code $LASTEXITCODE): $($Arguments -join ' ')"
        }
    } finally {
        Pop-Location
    }
}

function Set-WorkerSecret {
    param(
        [Parameter(Mandatory=$true)][string]$Name,
        [Parameter(Mandatory=$true)][string]$Value
    )
    if ([string]::IsNullOrWhiteSpace($Value)) {
        throw "Nilai secret $Name kosong; proses dihentikan."
    }

    # Nilai secret hanya dikirim melalui stdin; tidak ditampilkan atau dicatat.
    $Value | npx --yes wrangler@latest secret put $Name --config (Join-Path $ApiDir "wrangler.toml")
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal memasang secret $Name."
    }
    Write-Result "PASS" "Secret $Name berhasil dikirim ke Cloudflare."
}

Write-Host "`n========== FUKORIA ADMIN DEPLOYMENT INSTALLER ==========" -ForegroundColor Cyan
Write-Host "Repository : $Repo"
Write-Host "Worker     : $WorkerName"
Write-Host "Pages      : $PagesName"
if ($Deploy) {
    Write-Host "Mode       : DEPLOY (memerlukan konfirmasi akhir)" -ForegroundColor Yellow
} else {
    Write-Host "Mode       : PREFLIGHT + DRY-RUN (tanpa deployment)" -ForegroundColor Green
}

try {
    # 1. Repository and file validation
    if (-not (Test-Path -LiteralPath $Repo -PathType Container)) {
        throw "Folder repository tidak ditemukan."
    }
    Set-Location -LiteralPath $Repo

    $Required = @(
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

    foreach ($rel in $Required) {
        if (-not (Test-Path -LiteralPath (Join-Path $Repo $rel) -PathType Leaf)) {
            throw "File wajib tidak ditemukan: $rel"
        }
        Write-Result "PASS" "File tersedia: $rel"
    }

    # 2. Credentials are checked locally; values are never printed.
    if (-not (Test-Path -LiteralPath $ServiceAccountPath -PathType Leaf)) {
        throw "Service Account JSON tidak ditemukan pada lokasi yang diharapkan."
    }
    if (-not (Test-Path -LiteralPath $AdminUidPath -PathType Leaf)) {
        throw "File admin-uid.txt tidak ditemukan."
    }

    $ServiceAccount = Get-Content -LiteralPath $ServiceAccountPath -Raw | ConvertFrom-Json
    if ($ServiceAccount.project_id -ne "fukoria" -or
        [string]::IsNullOrWhiteSpace($ServiceAccount.client_email) -or
        [string]::IsNullOrWhiteSpace($ServiceAccount.private_key)) {
        throw "Service Account tidak lengkap atau bukan milik project fukoria."
    }
    Write-Result "PASS" "Service Account lokal valid untuk project fukoria."

    $AdminUids = @(
        Get-Content -LiteralPath $AdminUidPath |
        ForEach-Object { $_.Trim() } |
        Where-Object { $_ -and -not $_.StartsWith("#") }
    ) | Select-Object -Unique

    if ($AdminUids.Count -lt 1) {
        throw "admin-uid.txt tidak berisi UID administrator."
    }
    foreach ($uid in $AdminUids) {
        if ($uid -notmatch '^[A-Za-z0-9_-]{10,128}$') {
            throw "Format UID administrator tidak valid. Periksa admin-uid.txt."
        }
    }
    $AdminUidSecret = $AdminUids -join ","
    Write-Result "PASS" "Daftar UID administrator valid ($($AdminUids.Count) UID); nilainya tidak ditampilkan."

    # 3. Validate Worker configuration and expected bindings/secrets.
    $WranglerToml = Get-Content -LiteralPath (Join-Path $ApiDir "wrangler.toml") -Raw
    $WorkerSource = Get-Content -LiteralPath (Join-Path $ApiDir "src\index.js") -Raw
    $FirestoreSource = Get-Content -LiteralPath (Join-Path $ApiDir "src\firestore.js") -Raw
    $DashboardSource = Get-Content -LiteralPath (Join-Path $DashboardDir "admin.js") -Raw
    $FirebaseConfig = Get-Content -LiteralPath (Join-Path $DashboardDir "firebase-config.js") -Raw

    $checks = @(
        @{ Ok = ($WranglerToml -match '(?m)^\s*name\s*=\s*"fukoria-admin-api"\s*$'); Label = "Nama Worker" },
        @{ Ok = ($WranglerToml -match '(?m)^\s*main\s*=\s*"src/index\.js"\s*$'); Label = "Entry point Worker" },
        @{ Ok = ($WranglerToml -match '(?m)^\s*FIREBASE_PROJECT_ID\s*=\s*"fukoria"\s*$'); Label = "Firebase project ID" },
        @{ Ok = ($WranglerToml -match '(?m)^\s*ADMIN_ORIGIN\s*='); Label = "ADMIN_ORIGIN" },
        @{ Ok = ($WorkerSource -match 'ADMIN_UIDS'); Label = "Worker memakai ADMIN_UIDS" },
        @{ Ok = ($WorkerSource -match 'FIREBASE_WEB_API_KEY'); Label = "Worker memakai FIREBASE_WEB_API_KEY" },
        @{ Ok = ($FirestoreSource -match 'SERVICE_ACCOUNT_EMAIL'); Label = "Firestore memakai SERVICE_ACCOUNT_EMAIL" },
        @{ Ok = ($FirestoreSource -match 'SERVICE_ACCOUNT_PRIVATE_KEY'); Label = "Firestore memakai SERVICE_ACCOUNT_PRIVATE_KEY" },
        @{ Ok = ($DashboardSource -match 'getIdToken'); Label = "Dashboard mengambil Firebase ID token" },
        @{ Ok = ($DashboardSource -match '/api/admin/session' -and $DashboardSource -match '/api/admin/users'); Label = "Route session dan users ada di Dashboard" },
        @{ Ok = ($FirebaseConfig -match 'projectId\s*:\s*["'']fukoria["'']'); Label = "Firebase Dashboard menunjuk project fukoria" }
    )
    foreach ($c in $checks) {
        if ($c.Ok) { Write-Result "PASS" $c.Label }
        else { throw "Validasi gagal: $($c.Label)." }
    }

    # Firebase Web API key is a public client config value, not a private key.
    $ApiKeyMatch = [regex]::Match($FirebaseConfig, 'apiKey\s*:\s*["'']([^"'']+)["'']')
    if (-not $ApiKeyMatch.Success) {
        throw "Tidak dapat membaca apiKey dari admin-dashboard/firebase-config.js."
    }
    $FirebaseWebApiKey = $ApiKeyMatch.Groups[1].Value
    Write-Result "PASS" "Firebase Web API key ditemukan; nilainya tidak ditampilkan."

    # 4. Node syntax validation
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw "Node.js tidak ditemukan; instal Node.js sebelum deployment."
    }
    $JsFiles = @(
        "admin-api\src\index.js",
        "admin-api\src\auth.js",
        "admin-api\src\firestore.js",
        "admin-dashboard\admin.js",
        "admin-dashboard\firebase-config.js"
    )
    foreach ($rel in $JsFiles) {
        & node --check (Join-Path $Repo $rel)
        if ($LASTEXITCODE -ne 0) { throw "Node --check gagal: $rel" }
        Write-Result "PASS" "Node syntax: $rel"
    }

    # 5. Backup exact Admin deployment scope before any remote action.
    New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
    foreach ($rel in $Required) {
        $src = Join-Path $Repo $rel
        $dst = Join-Path $BackupRoot $rel
        New-Item -ItemType Directory -Path (Split-Path -Parent $dst) -Force | Out-Null
        Copy-Item -LiteralPath $src -Destination $dst -Force
    }
    Write-Result "PASS" "Backup Admin dibuat: $BackupRoot"

    # 6. Wrangler identity check and non-publishing dry-run.
    Push-Location $ApiDir
    try {
        & npx --yes wrangler@latest whoami
        if ($LASTEXITCODE -ne 0) { throw "Autentikasi Cloudflare Wrangler gagal." }
        Write-Result "PASS" "Autentikasi Cloudflare berhasil."

        & npx --yes wrangler@latest deploy --dry-run --config ".\wrangler.toml"
        if ($LASTEXITCODE -ne 0) { throw "Wrangler Worker dry-run gagal." }
        Write-Result "PASS" "Worker dry-run berhasil; belum ada Worker yang diterbitkan."
    } finally {
        Pop-Location
    }

    # 7. Stop here by default. No secrets or deployments in preflight mode.
    if (-not $Deploy) {
        Write-Result "INFO" "Mode preflight selesai. Tidak ada secret yang dikirim dan tidak ada deployment."
        Write-Host "`nSTATUS: PREFLIGHT LULUS. Untuk deployment nyata, jalankan ulang dengan parameter -Deploy." -ForegroundColor Green
        return
    }

    # 8. Explicit confirmation before sending secrets or publishing.
    Write-Host "`nPERHATIAN: Tahap berikut akan memasang secrets dan menerbitkan Worker serta Pages." -ForegroundColor Yellow
    Write-Host "Worker: https://$WorkerName.nightfriendr.workers.dev"
    Write-Host "Pages : https://$PagesName.pages.dev"
    $Confirm = Read-Host "Ketik DEPLOY-FUKORIA-ADMIN untuk melanjutkan"
    if ($Confirm -cne "DEPLOY-FUKORIA-ADMIN") {
        Write-Result "WARNING" "Konfirmasi tidak cocok. Deployment dibatalkan; tidak ada secret yang dikirim."
        return
    }

    # 9. Upload Worker secrets. Never echo secret values.
    Set-WorkerSecret -Name "ADMIN_UIDS" -Value $AdminUidSecret
    Set-WorkerSecret -Name "SERVICE_ACCOUNT_EMAIL" -Value ([string]$ServiceAccount.client_email)
    Set-WorkerSecret -Name "SERVICE_ACCOUNT_PRIVATE_KEY" -Value ([string]$ServiceAccount.private_key)
    Set-WorkerSecret -Name "FIREBASE_WEB_API_KEY" -Value $FirebaseWebApiKey

    # 10. Publish Worker.
    Push-Location $ApiDir
    try {
        & npx --yes wrangler@latest deploy --config ".\wrangler.toml"
        if ($LASTEXITCODE -ne 0) { throw "Deployment Worker gagal." }
    } finally {
        Pop-Location
    }
    Write-Result "PASS" "Perintah deployment Worker berhasil dijalankan."

    # 11. Create Pages project if not present, then publish dashboard.
    $PagesList = & npx --yes wrangler@latest pages project list 2>&1
    $PagesListText = ($PagesList | Out-String)
    if ($LASTEXITCODE -ne 0) {
        throw "Tidak dapat memeriksa daftar Pages project."
    }

    if ($PagesListText -notmatch [regex]::Escape($PagesName)) {
        & npx --yes wrangler@latest pages project create $PagesName --production-branch $PagesProductionBranch
        if ($LASTEXITCODE -ne 0) { throw "Pembuatan Pages project gagal." }
        Write-Result "PASS" "Pages project dibuat."
    } else {
        Write-Result "INFO" "Pages project sudah ada; tidak dibuat ulang."
    }

    Push-Location $Repo
    try {
        & npx --yes wrangler@latest pages deploy $DashboardDir --project-name $PagesName --branch $PagesProductionBranch
        if ($LASTEXITCODE -ne 0) { throw "Deployment Pages gagal." }
    } finally {
        Pop-Location
    }
    Write-Result "PASS" "Perintah deployment Pages berhasil dijalankan."

    # 12. Verify endpoints after publishing.
    Start-Sleep -Seconds 3
    $WorkerUrl = "https://$WorkerName.nightfriendr.workers.dev/api/admin/session"
    $PagesUrl = "https://$PagesName.pages.dev/"

    try {
        $WorkerResponse = Invoke-WebRequest -Uri $WorkerUrl -Method Get -UseBasicParsing -TimeoutSec 30
        Write-Result "INFO" "Worker endpoint merespons HTTP $([int]$WorkerResponse.StatusCode)."
    } catch {
        $status = $null
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $status = [int]$_.Exception.Response.StatusCode
        }
        if ($status -eq 401 -or $status -eq 403) {
            Write-Result "PASS" "Worker endpoint aktif dan menolak request tanpa autentikasi (HTTP $status)."
        } elseif ($status) {
            Write-Result "WARNING" "Worker merespons HTTP $status; perlu pemeriksaan route."
        } else {
            Write-Result "WARNING" "Verifikasi Worker belum dapat dipastikan: $($_.Exception.Message)"
        }
    }

    try {
        $PagesResponse = Invoke-WebRequest -Uri $PagesUrl -Method Get -UseBasicParsing -TimeoutSec 30
        if ([int]$PagesResponse.StatusCode -eq 200) {
            Write-Result "PASS" "Dashboard Pages merespons HTTP 200."
        } else {
            Write-Result "WARNING" "Dashboard merespons HTTP $([int]$PagesResponse.StatusCode)."
        }
    } catch {
        Write-Result "WARNING" "Verifikasi Pages belum dapat dipastikan: $($_.Exception.Message)"
    }

    Write-Result "INFO" "Deployment command selesai; login admin dan fungsi dashboard tetap wajib diuji melalui browser."
}
catch {
    Write-Result "FAIL" $_.Exception.Message
    Write-Result "INFO" "Proses dihentikan. Periksa laporan; jangan mengulang deployment sebelum penyebabnya dipahami."
}
finally {
    Write-Host "`n========== RINGKASAN ==========" -ForegroundColor Cyan
    Write-Host "PASS    : $script:Pass" -ForegroundColor Green
    Write-Host "FAIL    : $script:Fail" -ForegroundColor Red
    Write-Host "WARNING : $script:Warn" -ForegroundColor Yellow
    if (Test-Path -LiteralPath $Repo -PathType Container) { Save-Report }
    Write-Host "`nPowerShell tetap terbuka."
}
