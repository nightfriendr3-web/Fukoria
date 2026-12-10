$ErrorActionPreference = "Stop"
$root = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
$source = Join-Path $PSScriptRoot "halaman\20-quick-onboarding-3-langkah.html"
$web = Join-Path $root "halaman\20-quick-onboarding-3-langkah.html"
$android = Join-Path $root "Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html"
$swWeb = Join-Path $root "sw.js"
$swAndroid = Join-Path $root "Fukoria-Android\www\sw.js"

if (!(Test-Path $root)) { throw "Folder repo tidak ditemukan: $root" }
if (!(Test-Path $source)) { throw "File patch tidak ditemukan: $source" }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $root "_backup-onboarding-$stamp"
New-Item -ItemType Directory -Path (Join-Path $backup "web") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $backup "android") -Force | Out-Null
Copy-Item $web (Join-Path $backup "web\20-quick-onboarding-3-langkah.html")
Copy-Item $android (Join-Path $backup "android\20-quick-onboarding-3-langkah.html")
Copy-Item $swWeb (Join-Path $backup "web\sw.js")
Copy-Item $swAndroid (Join-Path $backup "android\sw.js")

Copy-Item $source $web -Force
Copy-Item $source $android -Force

foreach ($sw in @($swWeb, $swAndroid)) {
    $content = Get-Content $sw -Raw
    if ($content -match "fukoria-v8") {
        $content = $content.Replace("fukoria-v8", "fukoria-v9")
        $content = $content.Replace("service worker v8", "service worker v9")
        Set-Content -Path $sw -Value $content -Encoding UTF8
    } elseif ($content -notmatch "fukoria-v9") {
        throw "Versi cache Service Worker tidak dikenali pada $sw. Tidak diubah."
    }
}

$h1 = (Get-FileHash $web -Algorithm SHA256).Hash
$h2 = (Get-FileHash $android -Algorithm SHA256).Hash
Write-Host "`nWEB HTML SHA256     : $h1" -ForegroundColor Cyan
Write-Host "ANDROID HTML SHA256 : $h2" -ForegroundColor Cyan
if ($h1 -ne $h2) { throw "Hash HTML Web dan Android tidak sama." }

Write-Host "`nVersi cache Service Worker:" -ForegroundColor Cyan
Select-String -Path $swWeb,$swAndroid -Pattern "fukoria-v[0-9]+" | ForEach-Object { Write-Host $_.Path ": " $_.Line }

Write-Host "`nPatch onboarding terpasang. Backup: $backup" -ForegroundColor Green
Write-Host "Belum ada commit, push, atau deploy yang dilakukan." -ForegroundColor Yellow
