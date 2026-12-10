$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$webHtml = Join-Path $root 'halaman\08-pengaturan-dan-wellness-guardrails.html'
$webSync = Join-Path $root 'aset\firestore-sync.js'
$androidHtml = Join-Path $root 'Fukoria-Android\www\halaman\08-pengaturan-dan-wellness-guardrails.html'
$androidSync = Join-Path $root 'Fukoria-Android\www\aset\firestore-sync.js'
$sourceJs = Join-Path $PSScriptRoot 'aset\settings.js'

$required = @($webHtml, $webSync, $androidHtml, $androidSync, $sourceJs)
foreach ($file in $required) {
    if (-not (Test-Path -LiteralPath $file)) { throw "File wajib tidak ditemukan: $file`nPastikan ZIP diekstrak di root repository Fukoria." }
}

function Backup-Once([string]$Path) {
    $backup = "$Path.backup-before-settings-fix"
    if (-not (Test-Path -LiteralPath $backup)) { Copy-Item -LiteralPath $Path -Destination $backup }
}
function Patch-Html([string]$Path) {
    $content = Get-Content -LiteralPath $Path -Raw
    if ($content -match 'aset/settings\.js') { return }
    $pattern = '(?m)(<script\s+defer\s+src="\.\./aset/fukoria\.js(?:\?v=[^"]*)?"\s*>\s*</script>)'
    if ($content -notmatch $pattern) { throw "Tag script fukoria.js tidak ditemukan pada $Path" }
    Backup-Once $Path
    $content = [regex]::Replace($content, $pattern, '$1' + "`r`n  <script defer src=`"../aset/settings.js?v=1`"></script>", 1)
    Set-Content -LiteralPath $Path -Value $content -Encoding UTF8 -NoNewline
}
function Patch-Sync([string]$Path) {
    $content = Get-Content -LiteralPath $Path -Raw
    if ($content -match '"fk_settings"') { return }
    $pattern = '(var\s+LOCAL_KEYS\s*=\s*\[)([^\]]*)(\]\s*;)'
    if ($content -notmatch $pattern) { throw "Deklarasi LOCAL_KEYS tidak ditemukan pada $Path" }
    Backup-Once $Path
    $content = [regex]::Replace($content, $pattern, {
        param($m)
        $inside = $m.Groups[2].Value.Trim()
        if ($inside -and -not $inside.EndsWith(',')) { $inside += ',' }
        return $m.Groups[1].Value + $inside + ' "fk_settings"' + $m.Groups[3].Value
    }, 1)
    Set-Content -LiteralPath $Path -Value $content -Encoding UTF8 -NoNewline
}

# settings.js sudah berada di aset; tidak perlu menyalin file ke dirinya sendiri.
Copy-Item -LiteralPath $sourceJs -Destination (Join-Path $root 'Fukoria-Android\www\aset\settings.js') -Force
Patch-Html $webHtml
Patch-Html $androidHtml
Patch-Sync $webSync
Patch-Sync $androidSync

Write-Host "`n===== VERIFIKASI PATCH SETTINGS =====" -ForegroundColor Cyan
node --check (Join-Path $root 'aset\settings.js')
if ($LASTEXITCODE -ne 0) { throw 'Pemeriksaan sintaks settings.js gagal.' }
$webHash = (Get-FileHash (Join-Path $root 'aset\settings.js') -Algorithm SHA256).Hash
$androidHash = (Get-FileHash (Join-Path $root 'Fukoria-Android\www\aset\settings.js') -Algorithm SHA256).Hash
if ($webHash -ne $androidHash) { throw 'Hash settings.js Web dan Android tidak sama.' }
Write-Host "Sintaks JavaScript: OK" -ForegroundColor Green
Write-Host "Hash Web dan Android: SAMA" -ForegroundColor Green
Write-Host "Script Settings terpasang pada dua halaman: OK" -ForegroundColor Green
Write-Host "fk_settings ditambahkan ke migrasi Firestore: OK" -ForegroundColor Green
Write-Host "Backup dibuat dengan akhiran .backup-before-settings-fix" -ForegroundColor Yellow
Write-Host "Belum ada perubahan pada fukoria.js, auth.js, Firebase config, atau Git." -ForegroundColor Cyan

