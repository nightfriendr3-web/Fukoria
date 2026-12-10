$ErrorActionPreference = "Stop"

$root = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
$web = Join-Path $root "halaman\20-quick-onboarding-3-langkah.html"
$android = Join-Path $root "Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html"

$files = @($web, $android)
foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath $file)) {
        throw "File tidak ditemukan: $file"
    }
}

# Pastikan Web dan Android berasal dari versi yang sama sebelum diedit.
$beforeWeb = (Get-FileHash -LiteralPath $web -Algorithm SHA256).Hash
$beforeAndroid = (Get-FileHash -LiteralPath $android -Algorithm SHA256).Hash
if ($beforeWeb -ne $beforeAndroid) {
    throw "File Web dan Android berbeda. Tidak ada file yang diubah agar tidak menimpa versi yang berbeda."
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# Hanya menghapus placeholder statis dari input yang sudah memiliki floating label.
$sq = [char]39
$dq = [char]34
$oldBranch = " placeholder=$dq$sq+esc(placeholder||$sq$sq)+$sq$dq"
$oldActivity = " placeholder=$dq$sq+(x.path==='work.otherActivity'?'Jelaskan aktivitasmu':x.path==='education.major'?'Contoh: Teknik Informatika':'Tulis jawabanmu')+$sq$dq"

$replacements = @(
    @{ Name = "branchInput"; Old = $oldBranch; New = "" },
    @{ Name = "activityAnswer"; Old = $oldActivity; New = "" },
    @{ Name = "activityOther"; Old = ' placeholder="Tuliskan penjelasanmu"'; New = "" }
)

$changed = @()
foreach ($file in $files) {
    $content = [System.IO.File]::ReadAllText($file)
    $original = $content

    foreach ($item in $replacements) {
        if ($content.Contains($item.Old)) {
            $content = $content.Replace($item.Old, $item.New)
            $changed += ($file + " :: " + $item.Name)
        }
    }

    # Verifikasi: placeholder untuk field berlabel animasi tidak boleh tersisa.
    if ($content.Contains("placeholder=" + '"' + "'+esc(placeholder||''") -or
        $content.Contains("placeholder=" + '"' + "'+(x.path===") -or
        $content.Contains('placeholder="Tuliskan penjelasanmu"')) {
        throw "Masih ada placeholder statis pada field berlabel animasi: $file"
    }

    if ($content -ne $original) {
        Copy-Item -LiteralPath $file -Destination ($file + ".backup-floating-label-" + $stamp) -Force
        [System.IO.File]::WriteAllText($file, $content, $utf8NoBom)
    }
}

$afterWeb = (Get-FileHash -LiteralPath $web -Algorithm SHA256).Hash
$afterAndroid = (Get-FileHash -LiteralPath $android -Algorithm SHA256).Hash

if ($afterWeb -ne $afterAndroid) {
    throw "Pemeriksaan akhir gagal: hash Web dan Android tidak sama."
}

Write-Host "`n=== PERBAIKAN FLOATING LABEL ===" -ForegroundColor Cyan
if ($changed.Count -gt 0) {
    $changed | ForEach-Object { Write-Host "Diperbaiki: $_" -ForegroundColor Green }
} else {
    Write-Host "Tidak ada perubahan tambahan; placeholder field berlabel sudah tidak ditemukan." -ForegroundColor Yellow
}
Write-Host "`nFloating label tetap dipertahankan." -ForegroundColor Green
Write-Host "Placeholder statis pada input berlabel animasi dihapus." -ForegroundColor Green
Write-Host "Hash Web    : $afterWeb"
Write-Host "Hash Android: $afterAndroid"
Write-Host "Web dan Android identik." -ForegroundColor Green
Write-Host "`nBackup dibuat di samping file yang berubah dengan akhiran .backup-floating-label-$stamp"
