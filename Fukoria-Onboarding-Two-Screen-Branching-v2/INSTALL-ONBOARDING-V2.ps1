$ErrorActionPreference = 'Stop'
$PatchRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Split-Path -Parent $PatchRoot

$directorySource = Join-Path $PatchRoot 'daftar-layar.html'
$directoryTarget = Join-Path $Root 'daftar-layar.html'
$webSource = Join-Path $PatchRoot 'halaman\20-quick-onboarding-3-langkah.html'
$androidSource = Join-Path $PatchRoot 'Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html'
$webTarget = Join-Path $Root 'halaman\20-quick-onboarding-3-langkah.html'
$androidTarget = Join-Path $Root 'Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html'

foreach ($file in @($directorySource, $directoryTarget, $webSource, $androidSource, $webTarget, $androidTarget)) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "File tidak ditemukan: $file" }
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $Root "_backup-onboarding-v2-$stamp"
New-Item -ItemType Directory -Path (Join-Path $backup 'halaman') -Force | Out-Null
Copy-Item -LiteralPath $directoryTarget -Destination (Join-Path $backup 'daftar-layar.html')
New-Item -ItemType Directory -Path (Join-Path $backup 'Fukoria-Android\www\halaman') -Force | Out-Null
Copy-Item -LiteralPath $webTarget -Destination (Join-Path $backup 'halaman\20-quick-onboarding-3-langkah.html')
Copy-Item -LiteralPath $androidTarget -Destination (Join-Path $backup 'Fukoria-Android\www\halaman\20-quick-onboarding-3-langkah.html')

Copy-Item -LiteralPath $directorySource -Destination $directoryTarget -Force
Copy-Item -LiteralPath $webSource -Destination $webTarget -Force
Copy-Item -LiteralPath $androidSource -Destination $androidTarget -Force

# Bump only the known v9 service-worker cache to v10 in both targets.
$swIndex = 0
foreach ($sw in @((Join-Path $Root 'sw.js'), (Join-Path $Root 'Fukoria-Android\www\sw.js'))) {
    if (Test-Path -LiteralPath $sw -PathType Leaf) {
        $swIndex++
        Copy-Item -LiteralPath $sw -Destination (Join-Path $backup ("sw-$swIndex.js"))
        $content = Get-Content -LiteralPath $sw -Raw
        if ($content -match "var CACHE = 'fukoria-v9';") {
            $content = $content -replace "var CACHE = 'fukoria-v9';", "var CACHE = 'fukoria-v10';"
            Set-Content -LiteralPath $sw -Value $content -NoNewline -Encoding UTF8
        } elseif ($content -match "var CACHE = 'fukoria-v10';") {
            Write-Host "Cache sudah v10: $sw" -ForegroundColor DarkGray
        } else {
            Write-Warning "Versi cache tidak dikenali; tidak diubah: $sw"
        }
    }
}

$webHash = (Get-FileHash -LiteralPath $webTarget -Algorithm SHA256).Hash
$androidHash = (Get-FileHash -LiteralPath $androidTarget -Algorithm SHA256).Hash
Write-Host "WEB HTML SHA256     : $webHash" -ForegroundColor Cyan
Write-Host "ANDROID HTML SHA256 : $androidHash" -ForegroundColor Cyan
if ($webHash -ne $androidHash) { throw 'Hash Web dan Android berbeda.' }
Write-Host "Patch onboarding v2 terpasang." -ForegroundColor Green
Write-Host "Backup: $backup" -ForegroundColor Yellow
Write-Host 'Tidak ada commit, push, atau deploy yang dilakukan.' -ForegroundColor Yellow
