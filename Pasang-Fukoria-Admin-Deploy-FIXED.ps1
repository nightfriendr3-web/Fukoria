[CmdletBinding()]
param(
    [switch]$Deploy,
    [switch]$SkipEndpointCheck
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# Fukoria Admin Web deployment installer.
# Default: validate, back up Admin files, authenticate, and run Worker dry-run only.
# Deployment requires -Deploy AND the exact interactive confirmation phrase.

$Repo = 'D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git'
$ApiDir = Join-Path $Repo 'admin-api'
$DashboardDir = Join-Path $Repo 'admin-dashboard'
$WranglerConfig = Join-Path $ApiDir 'wrangler.toml'
$ServiceAccountPath = 'D:\Fukoria-Secrets\service-account-fukoria.json'
$AdminUidPath = 'D:\Fukoria-Secrets\admin-uid.txt'
$WorkerName = 'fukoria-admin-api'
$PagesProject = 'fukoria-admin'
$ExpectedProject = 'fukoria'
$ExpectedWorkerUrl = "https://$WorkerName.nightfriendr.workers.dev"
$ExpectedPagesUrl = "https://$PagesProject.pages.dev"
$Timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupDir = Join-Path $Repo "_backup-fukoria-admin-deploy-$Timestamp"
$ReportPath = Join-Path $Repo "_Fukoria-Admin-Deploy-Report-$Timestamp.txt"
$script:Report = [System.Collections.Generic.List[string]]::new()

function Write-Report([string]$Message) {
    $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Message"
    $script:Report.Add($line)
    Write-Host $Message
}
function Assert-File([string]$Path, [string]$Label) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw "File wajib tidak ditemukan: $Label ($Path)" }
    Write-Report "PASS: $Label ditemukan."
}
function Invoke-Wrangler([string[]]$Arguments) {
    & npx --yes wrangler@latest @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Wrangler gagal: wrangler $($Arguments -join ' ')" }
}
function Set-WorkerSecret([string]$Name, [string]$Value) {
    if ([string]::IsNullOrWhiteSpace($Value)) { throw "Secret $Name kosong; dibatalkan." }
    Write-Report "Mengatur secret Worker: $Name (nilai tidak ditampilkan)."
    # Wrangler reads the secret value from stdin. Never echo it to the console/report.
    $Value | & npx --yes wrangler@latest secret put $Name --config $WranglerConfig
    if ($LASTEXITCODE -ne 0) { throw "Gagal mengatur secret $Name." }
}
function Get-FirebaseApiKey([string]$Path) {
    $content = Get-Content -LiteralPath $Path -Raw
    $match = [regex]::Match($content, '(?i)apiKey\s*:\s*["'']([^"'']+)["'']')
    if (-not $match.Success) { throw 'Tidak dapat membaca apiKey dari firebase-config.js. Periksa format konfigurasi; tidak ada secret yang diunggah.' }
    return $match.Groups[1].Value.Trim()
}

try {
    Write-Host ''
    Write-Host '========== FUKORIA ADMIN WEB DEPLOYMENT INSTALLER ==========' -ForegroundColor Cyan
    Write-Report "Mode: $(if ($Deploy) { 'DEPLOY DIMINTA' } else { 'PREFLIGHT SAJA' })"
    Write-Report 'Target: Admin Web saja; tidak mengubah aplikasi utama atau Android.'

    if (-not (Test-Path -LiteralPath $Repo -PathType Container)) { throw "Folder repository tidak ditemukan: $Repo" }
    Set-Location $Repo

    $requiredFiles = @(
        (Join-Path $ApiDir 'src/index.js'),
        (Join-Path $ApiDir 'src/auth.js'),
        (Join-Path $ApiDir 'src/firestore.js'),
        $WranglerConfig,
        (Join-Path $DashboardDir 'index.html'),
        (Join-Path $DashboardDir 'admin.js'),
        (Join-Path $DashboardDir 'admin.css'),
        (Join-Path $DashboardDir 'firebase-config.js'),
        (Join-Path $DashboardDir '_headers')
    )
    foreach ($file in $requiredFiles) { Assert-File $file (Split-Path $file -Leaf) }
    Assert-File $ServiceAccountPath 'Firebase Service Account JSON'
    Assert-File $AdminUidPath 'Daftar UID Admin'

    $config = Get-Content -LiteralPath $WranglerConfig -Raw
    if ($config -notmatch '(?m)^name\s*=\s*"fukoria-admin-api"\s*$') { throw 'Nama Worker di wrangler.toml tidak sesuai.' }
    if ($config -notmatch '(?m)^FIREBASE_PROJECT_ID\s*=\s*"fukoria"\s*$') { throw 'FIREBASE_PROJECT_ID di wrangler.toml bukan fukoria.' }
    if ($config -notmatch [regex]::Escape($ExpectedPagesUrl)) { Write-Report 'WARNING: ADMIN_ORIGIN belum jelas memuat URL Pages produksi yang diharapkan; periksa CORS sebelum deployment.' }
    else { Write-Report 'PASS: URL Pages produksi tercantum di konfigurasi Worker.' }

    $sa = Get-Content -LiteralPath $ServiceAccountPath -Raw | ConvertFrom-Json
    if ($sa.project_id -ne $ExpectedProject) { throw 'Service Account bukan milik project Firebase fukoria.' }
    if ([string]::IsNullOrWhiteSpace($sa.client_email)) { throw 'client_email Service Account kosong.' }
    if ([string]::IsNullOrWhiteSpace($sa.private_key) -or $sa.private_key -notmatch 'BEGIN PRIVATE KEY') { throw 'private_key Service Account tidak valid.' }
    $adminUids = (Get-Content -LiteralPath $AdminUidPath -Raw).Trim()
    if ([string]::IsNullOrWhiteSpace($adminUids)) { throw 'Daftar UID Admin kosong.' }
    if ($adminUids -match '[\r\n]') { $adminUids = (($adminUids -split '\r?\n' | ForEach-Object { $_.Trim() } | Where-Object { $_ }) -join ',') }
    if ($adminUids -match '[^A-Za-z0-9_, -]') { throw 'Format admin-uid.txt tidak aman/tidak dikenali. Isi satu UID per baris atau pisahkan dengan koma.' }
    $apiKey = Get-FirebaseApiKey (Join-Path $DashboardDir 'firebase-config.js')
    if ($apiKey.Length -lt 20) { throw 'Firebase Web API key tampak tidak valid.' }
    Write-Report 'PASS: Struktur Service Account, project ID, UID admin, dan Firebase Web API key tervalidasi tanpa menampilkan nilainya.'

    $node = Get-Command node -ErrorAction SilentlyContinue
    if ($node) {
        $jsFiles = @(
            (Join-Path $ApiDir 'src/index.js'),
            (Join-Path $ApiDir 'src/auth.js'),
            (Join-Path $ApiDir 'src/firestore.js'),
            (Join-Path $DashboardDir 'admin.js'),
            (Join-Path $DashboardDir 'firebase-config.js')
        )
        foreach ($js in $jsFiles) {
            & node --check $js
            if ($LASTEXITCODE -ne 0) { throw "Node syntax check gagal: $js" }
        }
        Write-Report 'PASS: Node --check seluruh JavaScript Admin.'
    } else { Write-Report 'WARNING: Node tidak ditemukan; pemeriksaan sintaks Node dilewati.' }

    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
    foreach ($source in @((Join-Path $Repo 'admin-api'), (Join-Path $Repo 'admin-dashboard'))) {
        $dest = Join-Path $BackupDir (Split-Path $source -Leaf)
        Copy-Item -LiteralPath $source -Destination $dest -Recurse -Force
    }
    Write-Report "PASS: Backup Admin dibuat: $BackupDir"

    Invoke-Wrangler @('--version')
    Invoke-Wrangler @('whoami')
    Push-Location $ApiDir
    try { Invoke-Wrangler @('deploy', '--dry-run', '--config', $WranglerConfig) }
    finally { Pop-Location }
    Write-Report 'PASS: Worker dry-run berhasil. Belum ada deployment.'

    if (-not $Deploy) {
        Write-Report 'SELESAI: PREFLIGHT SAJA. Tidak ada secret yang diunggah dan tidak ada deployment.'
        return
    }

    Write-Host ''
    Write-Host 'PERINGATAN: MODE DEPLOY AKAN MENGUNGGAH SECRET DAN MENERBITKAN WORKER/PAGES.' -ForegroundColor Yellow
    Write-Host "Worker: $ExpectedWorkerUrl"
    Write-Host "Pages : $ExpectedPagesUrl"
    $confirmation = Read-Host 'Ketik tepat DEPLOY-FUKORIA-ADMIN untuk melanjutkan'
    if ($confirmation -cne 'DEPLOY-FUKORIA-ADMIN') { throw 'Konfirmasi tidak cocok. Deployment dibatalkan.' }

    # Verify Firebase project and worker code references before writing secrets.
    $allWorkerSource = (Get-Content (Join-Path $ApiDir 'src/index.js') -Raw) + "`n" + (Get-Content (Join-Path $ApiDir 'src/auth.js') -Raw) + "`n" + (Get-Content (Join-Path $ApiDir 'src/firestore.js') -Raw)
    foreach ($requiredEnv in @('ADMIN_UIDS','SERVICE_ACCOUNT_EMAIL','SERVICE_ACCOUNT_PRIVATE_KEY','FIREBASE_WEB_API_KEY')) {
        if ($allWorkerSource -notmatch [regex]::Escape($requiredEnv)) { throw "Source Worker tidak merujuk env secret $requiredEnv. Tidak ada secret yang diunggah." }
    }

    Set-WorkerSecret 'ADMIN_UIDS' $adminUids
    Set-WorkerSecret 'SERVICE_ACCOUNT_EMAIL' ([string]$sa.client_email)
    Set-WorkerSecret 'SERVICE_ACCOUNT_PRIVATE_KEY' ([string]$sa.private_key)
    Set-WorkerSecret 'FIREBASE_WEB_API_KEY' $apiKey

    Push-Location $ApiDir
    try { Invoke-Wrangler @('deploy', '--config', $WranglerConfig) }
    finally { Pop-Location }
    Write-Report 'PASS: Perintah deployment Worker selesai.'

    # Check Pages project list. If absent, create it; otherwise reuse it.
    $pagesList = & npx --yes wrangler@latest pages project list 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw 'Tidak dapat membaca daftar Pages project. Worker sudah di-deploy; Pages belum disentuh.' }
    if ($pagesList -notmatch [regex]::Escape($PagesProject)) {
        Write-Report "Pages project $PagesProject belum terlihat; membuat project baru."
        & npx --yes wrangler@latest pages project create $PagesProject --production-branch main
        if ($LASTEXITCODE -ne 0) { throw 'Gagal membuat Pages project. Worker sudah di-deploy; dashboard belum dipublikasikan.' }
    } else { Write-Report "Pages project $PagesProject sudah ada; digunakan kembali." }

    & npx --yes wrangler@latest pages deploy $DashboardDir --project-name $PagesProject --branch main
    if ($LASTEXITCODE -ne 0) { throw 'Deployment Pages gagal. Worker sudah di-deploy; periksa dashboard secara terpisah.' }
    Write-Report 'PASS: Perintah deployment Pages selesai.'

    if (-not $SkipEndpointCheck) {
        Start-Sleep -Seconds 3
        foreach ($url in @("$ExpectedWorkerUrl/api/admin/session", $ExpectedPagesUrl)) {
            try {
                $response = Invoke-WebRequest -Uri $url -Method Get -MaximumRedirection 5 -TimeoutSec 25 -UseBasicParsing
                Write-Report "Endpoint merespons HTTP $([int]$response.StatusCode): $url"
            } catch {
                $status = $null
                if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = [int]$_.Exception.Response.StatusCode }
                if ($status) { Write-Report "Endpoint merespons HTTP ${status}: $url" }
                else { Write-Report "WARNING: Pemeriksaan endpoint gagal: $url — $($_.Exception.Message)" }
            }
        }
    }

    Write-Report 'DEPLOYMENT COMMANDS SELESAI. Login admin, CORS, Firestore read, akses non-admin, dan kebocoran secret tetap wajib diuji manual/terpisah.'
}
catch {
    Write-Report "GAGAL/BERHENTI: $($_.Exception.Message)"
    Write-Report 'Tidak menghapus data, tidak mengubah Firebase Rules, dan tidak melakukan Git commit/push.'
    throw
}
finally {
    try { $script:Report | Set-Content -LiteralPath $ReportPath -Encoding UTF8 } catch {}
    Write-Host "`nLaporan: $ReportPath" -ForegroundColor Cyan
    if (Test-Path -LiteralPath $BackupDir) { Write-Host "Backup : $BackupDir" -ForegroundColor Cyan }
}
