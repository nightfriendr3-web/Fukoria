$ErrorActionPreference = 'Stop'
$Root = 'D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git'
$Web = Join-Path $Root 'halaman\20-quick-onboarding-3-langkah.html'
$Android = Join-Path $Root 'Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html'
$PatchRoot = $PSScriptRoot
$PatchWeb = Join-Path $PatchRoot 'halaman\20-quick-onboarding-3-langkah.html'
$PatchAndroid = Join-Path $PatchRoot 'Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html'
foreach ($p in @($Web,$Android,$PatchWeb,$PatchAndroid)) { if (!(Test-Path -LiteralPath $p)) { throw "File tidak ditemukan: $p" } }
$hWeb = (Get-FileHash -Algorithm SHA256 -LiteralPath $Web).Hash
$hAndroid = (Get-FileHash -Algorithm SHA256 -LiteralPath $Android).Hash
if ($hWeb -ne $hAndroid) { throw "File Web dan Android saat ini berbeda. Installer berhenti agar perubahan lokal tidak tertimpa.`nWeb: $hWeb`nAndroid: $hAndroid" }
$patchHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $PatchWeb).Hash
$patchAndroidHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $PatchAndroid).Hash
if ($patchHash -ne $patchAndroidHash) { throw 'File patch Web dan Android tidak identik.' }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Backup = Join-Path $Root "_backup-onboarding-onebox-$stamp"
New-Item -ItemType Directory -Path $Backup | Out-Null
Copy-Item -LiteralPath $Web -Destination (Join-Path $Backup '20-quick-onboarding-3-langkah-web-before.html')
Copy-Item -LiteralPath $Android -Destination (Join-Path $Backup '20-quick-onboarding-3-langkah-android-before.html')
try {
  Copy-Item -LiteralPath $PatchWeb -Destination $Web -Force
  Copy-Item -LiteralPath $PatchAndroid -Destination $Android -Force
  $finalWeb = (Get-FileHash -Algorithm SHA256 -LiteralPath $Web).Hash
  $finalAndroid = (Get-FileHash -Algorithm SHA256 -LiteralPath $Android).Hash
  if ($finalWeb -ne $patchHash -or $finalAndroid -ne $patchHash) { throw 'Verifikasi hash sesudah pemasangan gagal.' }
  Write-Host "BERHASIL: patch One-Box terpasang." -ForegroundColor Green
  Write-Host "Backup: $Backup"
  Write-Host "SHA256 Web/Android: $finalWeb"
  Write-Host 'Tidak ada perubahan pada Git, Firebase, atau deployment.'
} catch {
  Copy-Item -LiteralPath (Join-Path $Backup '20-quick-onboarding-3-langkah-web-before.html') -Destination $Web -Force
  Copy-Item -LiteralPath (Join-Path $Backup '20-quick-onboarding-3-langkah-android-before.html') -Destination $Android -Force
  throw "Pemasangan gagal; kedua file sudah dipulihkan dari backup. Detail: $($_.Exception.Message)"
}
