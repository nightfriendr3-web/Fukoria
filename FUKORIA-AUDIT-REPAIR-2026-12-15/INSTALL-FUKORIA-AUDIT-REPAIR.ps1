[CmdletBinding()]
param(
  [string]$ProjectRoot = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
)
$ErrorActionPreference = "Stop"
$payload = Join-Path $PSScriptRoot "payload"
if (-not (Test-Path -LiteralPath $payload -PathType Container)) { throw "Folder payload tidak ditemukan: $payload" }
if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) { throw "Folder proyek tidak ditemukan: $ProjectRoot" }
$ProjectRoot = (Resolve-Path -LiteralPath $ProjectRoot).Path
$files = @(Get-ChildItem -LiteralPath $payload -File -Recurse)
if ($files.Count -eq 0) { throw "Payload kosong; tidak ada file yang dipasang." }
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $ProjectRoot ("_backup-audit-repair-" + $stamp)
$created = New-Object System.Collections.Generic.List[string]
$copied = New-Object System.Collections.Generic.List[string]
New-Item -ItemType Directory -Path $backup -Force | Out-Null
function Get-Rel([string]$Base, [string]$Full) {
  return $Full.Substring($Base.TrimEnd('\').Length).TrimStart('\')
}
function Assert-Same([string]$A, [string]$B, [string]$Label) {
  if (-not (Test-Path -LiteralPath $A -PathType Leaf)) { throw "File tidak ditemukan: $A" }
  if (-not (Test-Path -LiteralPath $B -PathType Leaf)) { throw "File tidak ditemukan: $B" }
  $ha = (Get-FileHash -LiteralPath $A -Algorithm SHA256).Hash
  $hb = (Get-FileHash -LiteralPath $B -Algorithm SHA256).Hash
  if ($ha -ne $hb) { throw "SHA256 tidak sama: $Label`nWeb: $ha`nAndroid: $hb" }
  Write-Host ("LULUS SHA256 {0}: {1}" -f $Label, $ha) -ForegroundColor Green
}
try {
  # Backup seluruh target sebelum file pertama diganti.
  foreach ($f in $files) {
    $rel = Get-Rel $payload $f.FullName
    $target = Join-Path $ProjectRoot $rel
    if (Test-Path -LiteralPath $target -PathType Leaf) {
      $backupFile = Join-Path $backup $rel
      $backupDir = Split-Path -Parent $backupFile
      New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
      Copy-Item -LiteralPath $target -Destination $backupFile -Force
    } else {
      $created.Add($target)
    }
  }
  # Salin payload dengan struktur folder tetap.
  foreach ($f in $files) {
    $rel = Get-Rel $payload $f.FullName
    $target = Join-Path $ProjectRoot $rel
    $targetDir = Split-Path -Parent $target
    New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    Copy-Item -LiteralPath $f.FullName -Destination $target -Force
    $copied.Add($rel)
  }
  # Verifikasi integritas Web/Android.
  Assert-Same (Join-Path $ProjectRoot "aset\assistant.js") (Join-Path $ProjectRoot "Fukoria-Android\www\aset\assistant.js") "assistant.js"
  Assert-Same (Join-Path $ProjectRoot "aset\assistant-cloud.js") (Join-Path $ProjectRoot "Fukoria-Android\www\aset\assistant-cloud.js") "assistant-cloud.js"
  Assert-Same (Join-Path $ProjectRoot "halaman\33-fukoria-assistant.html") (Join-Path $ProjectRoot "Fukoria-Android\www\halaman\33-fukoria-assistant.html") "Assistant HTML"
  Assert-Same (Join-Path $ProjectRoot "firestore.rules") (Join-Path $ProjectRoot "Fukoria-Android\firestore.rules") "Firestore Rules"
  Assert-Same (Join-Path $ProjectRoot "firebase.json") (Join-Path $ProjectRoot "Fukoria-Android\firebase.json") "firebase.json"
  Assert-Same (Join-Path $ProjectRoot "firestore.indexes.json") (Join-Path $ProjectRoot "Fukoria-Android\firestore.indexes.json") "Firestore indexes"
  $webPages = @(Get-ChildItem (Join-Path $ProjectRoot "halaman") -Filter "*.html" -File)
  $androidPages = @(Get-ChildItem (Join-Path $ProjectRoot "Fukoria-Android\www\halaman") -Filter "*.html" -File)
  if ($webPages.Count -ne 33 -or $androidPages.Count -ne 33) { throw "Jumlah halaman tidak sesuai: Web=$($webPages.Count), Android=$($androidPages.Count), target=33." }
  foreach ($page in $webPages) {
    Assert-Same $page.FullName (Join-Path $ProjectRoot ("Fukoria-Android\www\halaman\" + $page.Name)) ("HTML " + $page.Name)
  }
  $hashLinks = @(Get-ChildItem (Join-Path $ProjectRoot "halaman") -Filter "*.html" -File | Select-String -Pattern 'href\s*=\s*["'']#["'']')
  if ($hashLinks.Count -gt 0) { throw "Masih ditemukan tautan href=# yang inert: $($hashLinks.Count)" }
  $legacy = @(Get-ChildItem (Join-Path $ProjectRoot "halaman") -Filter "*.html" -File | Select-String -Pattern '\.\./(workspace-idle|settings-|insights-dashboard|break-library)/')
  if ($legacy.Count -gt 0) { throw "Masih ditemukan rute template lama: $($legacy.Count)" }
  if (Get-Command node -ErrorAction SilentlyContinue) {
    node --check (Join-Path $ProjectRoot "aset\assistant.js")
    if ($LASTEXITCODE -ne 0) { throw "node --check assistant.js gagal." }
    node --check (Join-Path $ProjectRoot "aset\assistant-cloud.js")
    if ($LASTEXITCODE -ne 0) { throw "node --check assistant-cloud.js gagal." }
    node --check (Join-Path $ProjectRoot "Fukoria-Android\www\aset\assistant.js")
    if ($LASTEXITCODE -ne 0) { throw "node --check Android assistant.js gagal." }
    node --check (Join-Path $ProjectRoot "Fukoria-Android\www\aset\assistant-cloud.js")
    if ($LASTEXITCODE -ne 0) { throw "node --check Android assistant-cloud.js gagal." }
    Write-Host "LULUS: pemeriksaan sintaks JavaScript Assistant Web/Android." -ForegroundColor Green
  } else {
    Write-Warning "Node.js tidak ditemukan; pemeriksaan sintaks lokal dilewati. SHA256 tetap diperiksa."
  }
  Write-Host "`nPERBAIKAN TERPASANG DAN PEMERIKSAAN LOKAL LULUS." -ForegroundColor Green
  Write-Host "Backup: $backup"
  Write-Host "File dipasang: $($copied.Count)"
  Write-Host "Tidak ada commit, push, deploy, atau perubahan Firebase produksi yang dilakukan."
  Write-Host "`nSHA256 file utama:" -ForegroundColor Cyan
  Get-FileHash (Join-Path $ProjectRoot "aset\assistant.js"), (Join-Path $ProjectRoot "aset\assistant-cloud.js"), (Join-Path $ProjectRoot "halaman\33-fukoria-assistant.html") -Algorithm SHA256 | Format-Table Path,Hash -AutoSize
} catch {
  Write-Host "GAGAL: memulihkan file sebelum instalasi." -ForegroundColor Red
  foreach ($target in $created) { if (Test-Path -LiteralPath $target -PathType Leaf) { Remove-Item -LiteralPath $target -Force } }
  if (Test-Path -LiteralPath $backup) {
    Get-ChildItem -LiteralPath $backup -File -Recurse | ForEach-Object {
      $rel = Get-Rel $backup $_.FullName
      $target = Join-Path $ProjectRoot $rel
      New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
      Copy-Item -LiteralPath $_.FullName -Destination $target -Force
    }
  }
  throw
}
