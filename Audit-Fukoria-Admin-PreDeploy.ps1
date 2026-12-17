[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$Repo = 'D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git'
$AdminApi = Join-Path $Repo 'admin-api'
$Dashboard = Join-Path $Repo 'admin-dashboard'
$ReportPath = Join-Path $Repo ("_Fukoria-Admin-PreDeploy-Audit-{0}.txt" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
$script:Results = New-Object System.Collections.Generic.List[string]

function Add-Result([string]$Status, [string]$Message) {
    $line = ('[{0}] {1}' -f $Status, $Message)
    $script:Results.Add($line)
    if ($Status -eq 'PASS') { Write-Host $line -ForegroundColor Green }
    elseif ($Status -eq 'WARN') { Write-Host $line -ForegroundColor Yellow }
    else { Write-Host $line -ForegroundColor Red }
}

function Read-Text([string]$Path) {
    if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { return $null }
    return [System.IO.File]::ReadAllText($Path)
}

Write-Host "========== FUKORIA ADMIN READ-ONLY PREDEPLOY AUDIT ==========" -ForegroundColor Cyan
Write-Host 'Mode: READ-ONLY. Tidak deploy, tidak mengubah file, tidak mengunggah secret.'

try {
    if (!(Test-Path -LiteralPath $Repo -PathType Container)) { throw "Repository tidak ditemukan: $Repo" }
    Set-Location $Repo

    # 1. Required project files
    $required = @(
        'admin-api\src\index.js', 'admin-api\src\auth.js', 'admin-api\src\firestore.js',
        'admin-api\wrangler.toml', 'admin-dashboard\index.html', 'admin-dashboard\admin.js',
        'admin-dashboard\admin.css', 'admin-dashboard\firebase-config.js', 'admin-dashboard\_headers'
    )
    foreach ($rel in $required) {
        if (Test-Path -LiteralPath (Join-Path $Repo $rel) -PathType Leaf) { Add-Result PASS "File ditemukan: $rel" }
        else { Add-Result FAIL "File tidak ditemukan: $rel" }
    }

    # 2. Firebase config and project consistency
    $wrangler = Read-Text (Join-Path $AdminApi 'wrangler.toml')
    $firebaseConfig = Read-Text (Join-Path $Dashboard 'firebase-config.js')
    $authJs = Read-Text (Join-Path $AdminApi 'src\auth.js')
    $firestoreJs = Read-Text (Join-Path $AdminApi 'src\firestore.js')
    $workerJs = Read-Text (Join-Path $AdminApi 'src\index.js')
    $adminJs = Read-Text (Join-Path $Dashboard 'admin.js')
    $html = Read-Text (Join-Path $Dashboard 'index.html')

    if ($wrangler -match '(?m)^name\s*=\s*"fukoria-admin-api"' -and $wrangler -match 'FIREBASE_PROJECT_ID\s*=\s*"fukoria"') {
        Add-Result PASS 'Nama Worker dan Firebase project ID sesuai konfigurasi yang diharapkan.'
    } else { Add-Result FAIL 'Nama Worker atau Firebase project ID tidak sesuai/ tidak ditemukan.' }

    if ($wrangler -match 'https://fukoria-admin\.pages\.dev') { Add-Result PASS 'Origin Pages produksi tercantum di wrangler.toml.' }
    else { Add-Result FAIL 'Origin Pages produksi tidak ditemukan di wrangler.toml.' }

    if ($firebaseConfig -match 'apiKey\s*[:=]' -and $firebaseConfig -match 'projectId\s*[:=]\s*["'']fukoria["'']') {
        Add-Result PASS 'Konfigurasi Firebase Web menunjukkan project fukoria.'
    } else { Add-Result FAIL 'Konfigurasi Firebase Web tidak menunjukkan project fukoria atau apiKey.' }

    # 3. Static security review (source inspection, not runtime proof)
    if ($authJs -match 'ADMIN_UIDS' -and $authJs -match 'email_verified|emailVerified' -and $authJs -match 'Bearer|bearer') {
        Add-Result PASS 'Auth Worker memuat pemeriksaan ADMIN_UIDS, status verifikasi email, dan token Bearer (perlu uji runtime).'
    } else { Add-Result FAIL 'Pemeriksaan ADMIN_UIDS/email terverifikasi/token Bearer tidak terdeteksi pada auth.js.' }

    if ($adminJs -match 'getIdToken\s*\(' -and $adminJs -match 'Authorization' -and $adminJs -match 'Bearer') {
        Add-Result PASS 'Dashboard tampak mengambil Firebase ID token dan mengirim Authorization Bearer (perlu uji runtime).'
    } else { Add-Result FAIL 'Pengiriman Firebase ID token Bearer tidak terdeteksi pada admin.js.' }

    if ($workerJs -match 'Access-Control-Allow-Origin' -and $workerJs -match 'OPTIONS') {
        Add-Result PASS 'Penanganan CORS dan OPTIONS terdeteksi pada Worker (perlu uji HTTP setelah deploy).'
    } else { Add-Result FAIL 'Penanganan CORS/OPTIONS tidak terdeteksi pada Worker.' }

    if ($firestoreJs -match 'firestore|documents|collection') { Add-Result PASS 'Kode akses Firestore terdeteksi.' }
    else { Add-Result FAIL 'Kode akses Firestore tidak terdeteksi.' }

    if ($html -match 'admin\.js') { Add-Result PASS 'Dashboard memuat admin.js.' }
    else { Add-Result FAIL 'Dashboard tidak tampak memuat admin.js.' }

    # 4. Local credentials presence only; never print their contents
    $saPath = 'D:\Fukoria-Secrets\service-account-fukoria.json'
    $uidPath = 'D:\Fukoria-Secrets\admin-uid.txt'
    if (Test-Path -LiteralPath $saPath -PathType Leaf) {
        try {
            $sa = Get-Content -LiteralPath $saPath -Raw | ConvertFrom-Json
            if ($sa.project_id -eq 'fukoria' -and $sa.client_email -and $sa.private_key) {
                Add-Result PASS 'Service Account JSON memiliki project_id, client_email, dan private_key yang sesuai (nilainya tidak ditampilkan).'
            } else { Add-Result FAIL 'Service Account JSON tidak lengkap atau project_id bukan fukoria.' }
        } catch { Add-Result FAIL 'Service Account JSON tidak dapat dibaca sebagai JSON valid.' }
    } else { Add-Result FAIL 'File Service Account tidak ditemukan pada lokasi yang diharapkan.' }

    if (Test-Path -LiteralPath $uidPath -PathType Leaf) {
        $uidLines = @(Get-Content -LiteralPath $uidPath | ForEach-Object { $_.Trim() } | Where-Object { $_ -match '^[-A-Za-z0-9_]{20,}$' })
        if ($uidLines.Count -gt 0) { Add-Result PASS 'File UID Admin berisi setidaknya satu UID dengan format masuk akal (tidak ditampilkan).' }
        else { Add-Result FAIL 'File UID Admin kosong atau format UID tidak valid.' }
    } else { Add-Result FAIL 'File UID Admin tidak ditemukan pada lokasi yang diharapkan.' }

    # 5. Wrangler account and Pages project presence
    Push-Location $AdminApi
    try {
        $who = & npx --yes wrangler@latest whoami 2>&1
        $whoExit = $LASTEXITCODE
        if ($whoExit -eq 0 -and (($who | Out-String) -match 'logged in|logged in with an OAuth Token')) {
            Add-Result PASS 'Wrangler berhasil mengakses akun Cloudflare.'
        } else { Add-Result FAIL 'Wrangler whoami gagal atau akun belum terautentikasi.' }

        $pages = & npx --yes wrangler@latest pages project list 2>&1
        $pagesExit = $LASTEXITCODE
        $pagesText = ($pages | Out-String)
        if ($pagesExit -eq 0 -and $pagesText -match '(?i)fukoria-admin') {
            Add-Result PASS 'Pages project fukoria-admin ditemukan di daftar Cloudflare.'
        } elseif ($pagesExit -eq 0) {
            Add-Result WARN 'Perintah Pages project list berhasil, tetapi nama fukoria-admin tidak terlihat. Status proyek perlu diperiksa di Cloudflare Dashboard.'
        } else { Add-Result FAIL 'Wrangler gagal membaca daftar Pages project.' }

        $dry = & npx --yes wrangler@latest deploy --dry-run --config '.\wrangler.toml' 2>&1
        $dryExit = $LASTEXITCODE
        $dryText = ($dry | Out-String)
        if ($dryExit -eq 0 -and $dryText -match '--dry-run: exiting now') {
            Add-Result PASS 'Worker dry-run berhasil; tidak ada deployment.'
        } else { Add-Result FAIL 'Worker dry-run gagal.' }
    } finally { Pop-Location }

    # 6. Firebase authorized domain cannot be authoritatively confirmed by local files alone
    Add-Result WARN 'Firebase Authorized Domains belum diverifikasi lewat Firebase Management API/Console.'
    Add-Result WARN 'Izin IAM Service Account untuk Firestore belum dibuktikan dengan panggilan API read-only.'
    Add-Result WARN 'CORS, login admin, akses non-admin, daftar pengguna, dan riwayat harus diuji melalui HTTP setelah deployment.'

} catch {
    Add-Result FAIL ("Audit berhenti: " + $_.Exception.Message)
} finally {
    $script:Results | Set-Content -LiteralPath $ReportPath -Encoding UTF8
    Write-Host "`nLaporan audit: $ReportPath" -ForegroundColor Cyan
    $failCount = @($script:Results | Where-Object { $_ -like '[FAIL]*' }).Count
    $warnCount = @($script:Results | Where-Object { $_ -like '[WARN]*' }).Count
    $passCount = @($script:Results | Where-Object { $_ -like '[PASS]*' }).Count
    Write-Host ("Ringkasan: PASS={0}; WARN={1}; FAIL={2}" -f $passCount, $warnCount, $failCount) -ForegroundColor Cyan
    if ($failCount -gt 0) { Write-Host 'KEPUTUSAN: BELUM SIAP DEPLOY.' -ForegroundColor Red }
    else { Write-Host 'KEPUTUSAN: AUDIT LOKAL SELESAI; peringatan yang tersisa wajib dituntaskan sebelum klaim siap produksi.' -ForegroundColor Yellow }
}
