$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$failed = $false

function Write-Ok($message) { Write-Host "OK  $message" -ForegroundColor Green }
function Write-Fail($message) { Write-Host "GAGAL  $message" -ForegroundColor Red; $script:failed = $true }

Write-Host "`n===== 1. SINTAKS JAVASCRIPT =====" -ForegroundColor Cyan
$jsRoots = @((Join-Path $root 'aset'), (Join-Path $root 'worker'), (Join-Path $root 'Fukoria-Android\www\aset'))
$jsFiles = @()
foreach ($dir in $jsRoots) {
    if (-not (Test-Path $dir)) { Write-Fail "Folder JS tidak ditemukan: $dir"; continue }
    $jsFiles += Get-ChildItem -Path $dir -Filter '*.js' -File -Recurse
}
foreach ($file in $jsFiles) {
    & node --check $file.FullName
    if ($LASTEXITCODE -ne 0) { Write-Fail $file.FullName }
}
if (-not $failed) { Write-Ok "$($jsFiles.Count) file JavaScript lolos node --check" }

Write-Host "`n===== 2. REFERENSI SCRIPT HTML =====" -ForegroundColor Cyan
$scriptPattern = '<script\b[^>]*?(?<![\w:-])src\s*=\s*["'']([^"'']+)["'']'
foreach ($entry in @(@{Name='Web'; Path=$root}, @{Name='Android'; Path=(Join-Path $root 'Fukoria-Android\www')})) {
    $missing = @(); $count = 0
    if (-not (Test-Path $entry.Path)) { Write-Fail "Folder $($entry.Name) tidak ditemukan"; continue }
    Get-ChildItem -Path $entry.Path -Filter '*.html' -File -Recurse | ForEach-Object {
        $htmlFile = $_; $content = Get-Content $htmlFile.FullName -Raw
        foreach ($match in [regex]::Matches($content, $scriptPattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)) {
            $count++; $src = $match.Groups[1].Value
            if ($src -match '^(https?:|//|data:|/)' ) { continue }
            $relative = ($src -split '[?#]')[0]
            $target = Join-Path $htmlFile.DirectoryName $relative
            if (-not (Test-Path $target -PathType Leaf)) { $missing += "$($htmlFile.FullName) -> $src" }
        }
    }
    if ($missing.Count) { $missing | ForEach-Object { Write-Fail $_ } }
    else { Write-Ok "$($entry.Name): $count referensi script lokal ditemukan" }
}

Write-Host "`n===== 3. WEB DAN ANDROID www =====" -ForegroundColor Cyan
foreach ($sub in @('aset','halaman')) {
    $webDir = Join-Path $root $sub
    $androidDir = Join-Path $root "Fukoria-Android\www\$sub"
    if (-not (Test-Path $webDir) -or -not (Test-Path $androidDir)) { Write-Fail "Folder $sub Web/Android tidak lengkap"; continue }
    $webFiles = Get-ChildItem $webDir -File -Recurse
    $androidFiles = Get-ChildItem $androidDir -File -Recurse
    $webMap = @{}; $androidMap = @{}
    foreach ($f in $webFiles) { $webMap[$f.FullName.Substring($webDir.Length).TrimStart('\')] = $f }
    foreach ($f in $androidFiles) { $androidMap[$f.FullName.Substring($androidDir.Length).TrimStart('\')] = $f }
    $allNames = @($webMap.Keys) + @($androidMap.Keys) | Sort-Object -Unique
    $diff = @()
    foreach ($name in $allNames) {
        if (-not $webMap.ContainsKey($name) -or -not $androidMap.ContainsKey($name)) { $diff += $name; continue }
        $h1 = (Get-FileHash $webMap[$name].FullName -Algorithm SHA256).Hash
        $h2 = (Get-FileHash $androidMap[$name].FullName -Algorithm SHA256).Hash
        if ($h1 -ne $h2) { $diff += $name }
    }
    if ($diff.Count) { $diff | ForEach-Object { Write-Fail "$sub berbeda: $_" } }
    else { Write-Ok "$sub Web dan Android identik ($($webFiles.Count) file)" }
}

Write-Host "`n===== 4. KONFIGURASI DAN PENGAMAN =====" -ForegroundColor Cyan
foreach ($relative in @('firebase.json','Fukoria-Android\package.json','worker\wrangler.jsonc')) {
    $path = Join-Path $root $relative
    try { Get-Content $path -Raw | ConvertFrom-Json | Out-Null; Write-Ok "$relative valid JSON" }
    catch { Write-Fail "$relative tidak valid: $($_.Exception.Message)" }
}
$firebase = Get-Content (Join-Path $root 'firebase.json') -Raw | ConvertFrom-Json
if ($firebase.storage) { Write-Fail 'firebase.json menargetkan Firebase Storage; seharusnya Firestore saja' }
else { Write-Ok 'firebase.json tidak men-deploy Firebase Storage' }
$worker = Get-Content (Join-Path $root 'worker\worker.js') -Raw
foreach ($marker in @('MAX_STORAGE_BYTES = Math.floor(4.5 * 1024 * 1024 * 1024)','MAX_CLASS_A_MONTH = 8500','MAX_CLASS_B_MONTH = 85000','TIGRIS_BASELINE_BYTES','FUKORIA_QUOTA')) {
    if ($worker.Contains($marker)) { Write-Ok "Worker memiliki $marker" } else { Write-Fail "Worker tidak memiliki $marker" }
}

if ($failed) {
    Write-Host "`nPEMERIKSAAN GAGAL. Jangan push/deploy dulu." -ForegroundColor Red
    exit 1
}
Write-Host "`nSEMUA PEMERIKSAAN STATIS LULUS. Ini belum menggantikan uji nyata Firebase/Cloudflare/Tigris." -ForegroundColor Green
exit 0
