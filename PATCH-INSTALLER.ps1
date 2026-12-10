$ErrorActionPreference = 'Stop'
$root = 'D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git'
$patchRoot = $PSScriptRoot
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $root "_backup-onboarding-repair-$timestamp"
$relativeFiles = @(
    'aset\firestore-sync.js',
    'aset\fukoria.js',
    'aset\web-brain.js',
    'halaman\01-workspace-utama-idle-state.html',
    'halaman\20-quick-onboarding-3-langkah.html',
    'halaman\31-onboarding-langkah-2.html',
    'halaman\32-onboarding-langkah-3.html',
    'Fukoria-Android\www\aset\firestore-sync.js',
    'Fukoria-Android\www\aset\fukoria.js',
    'Fukoria-Android\www\aset\web-brain.js',
    'Fukoria-Android\www\halaman\01-workspace-utama-idle-state.html',
    'Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html',
    'Fukoria-Android\www\halaman\31-onboarding-langkah-2.html',
    'Fukoria-Android\www\halaman\32-onboarding-langkah-3.html'
)

if (-not (Test-Path $root -PathType Container)) { throw "Folder proyek tidak ditemukan: $root" }
foreach ($relative in $relativeFiles) {
    $source = Join-Path $patchRoot $relative
    $target = Join-Path $root $relative
    if (-not (Test-Path $source -PathType Leaf)) { throw "File patch tidak lengkap: $relative" }
    if (-not (Test-Path $target -PathType Leaf)) { throw "File target tidak ditemukan: $relative. Tidak ada file yang diubah." }
}

New-Item -ItemType Directory -Path $backup -Force | Out-Null
foreach ($relative in $relativeFiles) {
    $source = Join-Path $patchRoot $relative
    $target = Join-Path $root $relative
    $backupFile = Join-Path $backup $relative
    New-Item -ItemType Directory -Path (Split-Path $backupFile -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $target -Destination $backupFile
}

foreach ($relative in $relativeFiles) {
    $source = Join-Path $patchRoot $relative
    $target = Join-Path $root $relative
    Copy-Item -LiteralPath $source -Destination $target -Force
    Write-Host "DIPERBARUI: $relative" -ForegroundColor Green
}

$checkPairs = @(
    'aset\firestore-sync.js','aset\fukoria.js','aset\web-brain.js',
    'halaman\01-workspace-utama-idle-state.html','halaman\20-quick-onboarding-3-langkah.html',
    'halaman\31-onboarding-langkah-2.html','halaman\32-onboarding-langkah-3.html'
)
foreach ($relative in $checkPairs) {
    $web = (Get-FileHash (Join-Path $root $relative) -Algorithm SHA256).Hash
    $androidRelative = Join-Path 'Fukoria-Android\www' $relative
    $android = (Get-FileHash (Join-Path $root $androidRelative) -Algorithm SHA256).Hash
    if ($web -ne $android) { throw "Hash Web/Android tidak sama: $relative" }
}
Write-Host "`nPATCH SELESAI. Backup: $backup" -ForegroundColor Cyan
Write-Host 'Hash file Web dan Android yang diperbarui sudah cocok.' -ForegroundColor Green
