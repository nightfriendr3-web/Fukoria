$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$branch = (& git branch --show-current).Trim()
if ($branch -ne "feature/assistant-cloud-archive-admin") {
  throw "Checkout branch feature/assistant-cloud-archive-admin terlebih dahulu. Branch aktif: $branch"
}
& git fetch origin
if($LASTEXITCODE -ne 0){ throw "Gagal mengambil status remote GitHub." }
$mainOnlyFiles=@(& git diff --name-only HEAD..origin/main)
if($LASTEXITCODE -ne 0){ throw "Gagal membandingkan file branch dengan origin/main." }
$relevantMainFiles=@($mainOnlyFiles | Where-Object { $_ -and $_ -notmatch '^(__temporary_placeholder__|admin-dashboard/unused-marker-(web|android)\.txt)
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $root "_backup-assistant-admin-$stamp"
New-Item -ItemType Directory -Path $backup -Force | Out-Null
$targets = @(
  "aset/assistant.js","aset/assistant.css","aset/assistant-cloud.js",
  "halaman/33-fukoria-assistant.html","firestore.rules",
  "Fukoria-Android/www/aset/assistant.js","Fukoria-Android/www/aset/assistant.css",
  "Fukoria-Android/www/aset/assistant-cloud.js","Fukoria-Android/www/halaman/33-fukoria-assistant.html"
)
foreach($rel in $targets){
  $src=Join-Path $root $rel
  if(Test-Path $src){
    $dst=Join-Path $backup $rel
    New-Item -ItemType Directory -Path (Split-Path -Parent $dst) -Force | Out-Null
    Copy-Item $src $dst -Force
  }
}
Write-Host "Backup dibuat: $backup" -ForegroundColor Green

$nodeFiles = @("aset/assistant.js","aset/assistant-cloud.js","Fukoria-Android/www/aset/assistant.js","Fukoria-Android/www/aset/assistant-cloud.js","admin-dashboard/admin.js")
foreach($rel in $nodeFiles){
  & node --check (Join-Path $root $rel)
  if($LASTEXITCODE -ne 0){ throw "Pemeriksaan sintaks gagal: $rel" }
  Write-Host "Node syntax OK: $rel" -ForegroundColor Green
}
$workerSource=Join-Path $root "admin-api/src/index.js"
$tempModule=Join-Path $env:TEMP ("fk-admin-worker-"+[guid]::NewGuid().ToString("N")+".mjs")
try {
  Copy-Item $workerSource $tempModule -Force
  & node --check $tempModule
  if($LASTEXITCODE -ne 0){ throw "Pemeriksaan sintaks Worker gagal." }
  Write-Host "Node ES module syntax OK: admin-api/src/index.js" -ForegroundColor Green
} finally { Remove-Item $tempModule -Force -ErrorAction SilentlyContinue }
$parity = @("assistant.js","assistant.css","assistant-cloud.js")
foreach($name in $parity){
  $web=Join-Path $root "aset/$name"
  $android=Join-Path $root "Fukoria-Android/www/aset/$name"
  if(!(Test-Path $web) -or !(Test-Path $android)){ throw "File Web/Android hilang: $name" }
  $h1=(Get-FileHash $web -Algorithm SHA256).Hash
  $h2=(Get-FileHash $android -Algorithm SHA256).Hash
  if($h1 -ne $h2){ throw "SHA256 Web/Android tidak cocok: $name" }
  Write-Host "SHA256 cocok: $name $h1" -ForegroundColor Green
}
$htmlWeb=Join-Path $root "halaman/33-fukoria-assistant.html"
$htmlAndroid=Join-Path $root "Fukoria-Android/www/halaman/33-fukoria-assistant.html"
if((Get-FileHash $htmlWeb -Algorithm SHA256).Hash -ne (Get-FileHash $htmlAndroid -Algorithm SHA256).Hash){ throw "SHA256 HTML Assistant Web/Android tidak cocok." }
Write-Host "SHA256 cocok: halaman/33-fukoria-assistant.html" -ForegroundColor Green

$config = Get-Content (Join-Path $root "aset/firebase-config.js") -Raw
if($config -notmatch 'apiKey:\s*"([^"]+)"'){ throw "Firebase apiKey tidak ditemukan." }
$firebaseApiKey=$Matches[1]
$saPath=Read-Host "Path file JSON Service Account Google Cloud (file privat)"
if(!(Test-Path $saPath)){ throw "File Service Account tidak ditemukan." }
$sa=Get-Content $saPath -Raw | ConvertFrom-Json
if(!$sa.client_email -or !$sa.private_key -or $sa.project_id -ne "fukoria"){ throw "JSON harus Service Account project fukoria dan memiliki client_email/private_key." }
$adminUid=Read-Host "Firebase UID administrator (bukan email)"
if($adminUid -notmatch '^[A-Za-z0-9:_-]{10,128}$'){ throw "Format UID tidak valid." }

& npx.cmd wrangler whoami
if($LASTEXITCODE -ne 0){ throw "Cloudflare belum login. Jalankan npx.cmd wrangler login, lalu ulangi." }

function Set-WorkerSecret([string]$name,[string]$value){
  $temp=Join-Path $env:TEMP ("fk-secret-"+[guid]::NewGuid().ToString("N")+".txt")
  try{
    [IO.File]::WriteAllText($temp,$value,([System.Text.UTF8Encoding]::new($false)))
    $configPath=Join-Path $root "admin-api/wrangler.toml"
    $cmd='npx.cmd wrangler secret put '+$name+' --config "'+$configPath+'" < "'+$temp+'"'
    cmd.exe /d /c $cmd
    if($LASTEXITCODE -ne 0){ throw "Gagal memasang secret $name." }
  } finally { Remove-Item $temp -Force -ErrorAction SilentlyContinue }
}
Set-WorkerSecret "SERVICE_ACCOUNT_EMAIL" ([string]$sa.client_email)
Set-WorkerSecret "SERVICE_ACCOUNT_PRIVATE_KEY" ([string]$sa.private_key)
Set-WorkerSecret "FIREBASE_WEB_API_KEY" $firebaseApiKey
Set-WorkerSecret "ADMIN_UIDS" $adminUid

& npx.cmd wrangler deploy --config (Join-Path $root "admin-api/wrangler.toml")
if($LASTEXITCODE -ne 0){ throw "Deploy Admin API Worker gagal." }

& npx.cmd wrangler pages project create fukoria-admin --production-branch main 2>$null
# Jika project sudah ada, perintah create boleh gagal; deploy tetap memeriksa project yang tersedia.
& npx.cmd wrangler pages deploy (Join-Path $root "admin-dashboard") --project-name fukoria-admin --branch main
if($LASTEXITCODE -ne 0){ throw "Deploy Admin Dashboard gagal." }

Write-Host ""
Write-Host "Deploy selesai. URL Dashboard: https://fukoria-admin.pages.dev" -ForegroundColor Green
Write-Host "Admin API: https://fukoria-admin-api.nightfriendr.workers.dev" -ForegroundColor Green
Write-Host "PENTING: Tambahkan fukoria-admin.pages.dev ke Firebase Authentication > Settings > Authorized domains." -ForegroundColor Yellow
Write-Host "PENTING: Pastikan Service Account memiliki peran Cloud Datastore User pada project fukoria." -ForegroundColor Yellow
Write-Host "Aturan Firestore belum dideploy. Tinjau firestore.rules lalu deploy terpisah setelah disetujui." -ForegroundColor Yellow
 })
if($relevantMainFiles.Count -gt 0){
  throw "Ada perubahan sumber di origin/main yang belum masuk branch fitur: $($relevantMainFiles -join ', '). Rekonsiliasi dahulu sebelum deployment."
}
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $root "_backup-assistant-admin-$stamp"
New-Item -ItemType Directory -Path $backup -Force | Out-Null
$targets = @(
  "aset/assistant.js","aset/assistant.css","aset/assistant-cloud.js",
  "halaman/33-fukoria-assistant.html","firestore.rules",
  "Fukoria-Android/www/aset/assistant.js","Fukoria-Android/www/aset/assistant.css",
  "Fukoria-Android/www/aset/assistant-cloud.js","Fukoria-Android/www/halaman/33-fukoria-assistant.html"
)
foreach($rel in $targets){
  $src=Join-Path $root $rel
  if(Test-Path $src){
    $dst=Join-Path $backup $rel
    New-Item -ItemType Directory -Path (Split-Path -Parent $dst) -Force | Out-Null
    Copy-Item $src $dst -Force
  }
}
Write-Host "Backup dibuat: $backup" -ForegroundColor Green

$nodeFiles = @("aset/assistant.js","aset/assistant-cloud.js","Fukoria-Android/www/aset/assistant.js","Fukoria-Android/www/aset/assistant-cloud.js","admin-dashboard/admin.js")
foreach($rel in $nodeFiles){
  & node --check (Join-Path $root $rel)
  if($LASTEXITCODE -ne 0){ throw "Pemeriksaan sintaks gagal: $rel" }
  Write-Host "Node syntax OK: $rel" -ForegroundColor Green
}
$workerSource=Join-Path $root "admin-api/src/index.js"
$tempModule=Join-Path $env:TEMP ("fk-admin-worker-"+[guid]::NewGuid().ToString("N")+".mjs")
try {
  Copy-Item $workerSource $tempModule -Force
  & node --check $tempModule
  if($LASTEXITCODE -ne 0){ throw "Pemeriksaan sintaks Worker gagal." }
  Write-Host "Node ES module syntax OK: admin-api/src/index.js" -ForegroundColor Green
} finally { Remove-Item $tempModule -Force -ErrorAction SilentlyContinue }
$parity = @("assistant.js","assistant.css","assistant-cloud.js")
foreach($name in $parity){
  $web=Join-Path $root "aset/$name"
  $android=Join-Path $root "Fukoria-Android/www/aset/$name"
  if(!(Test-Path $web) -or !(Test-Path $android)){ throw "File Web/Android hilang: $name" }
  $h1=(Get-FileHash $web -Algorithm SHA256).Hash
  $h2=(Get-FileHash $android -Algorithm SHA256).Hash
  if($h1 -ne $h2){ throw "SHA256 Web/Android tidak cocok: $name" }
  Write-Host "SHA256 cocok: $name $h1" -ForegroundColor Green
}
$htmlWeb=Join-Path $root "halaman/33-fukoria-assistant.html"
$htmlAndroid=Join-Path $root "Fukoria-Android/www/halaman/33-fukoria-assistant.html"
if((Get-FileHash $htmlWeb -Algorithm SHA256).Hash -ne (Get-FileHash $htmlAndroid -Algorithm SHA256).Hash){ throw "SHA256 HTML Assistant Web/Android tidak cocok." }
Write-Host "SHA256 cocok: halaman/33-fukoria-assistant.html" -ForegroundColor Green

$config = Get-Content (Join-Path $root "aset/firebase-config.js") -Raw
if($config -notmatch 'apiKey:\s*"([^"]+)"'){ throw "Firebase apiKey tidak ditemukan." }
$firebaseApiKey=$Matches[1]
$saPath=Read-Host "Path file JSON Service Account Google Cloud (file privat)"
if(!(Test-Path $saPath)){ throw "File Service Account tidak ditemukan." }
$sa=Get-Content $saPath -Raw | ConvertFrom-Json
if(!$sa.client_email -or !$sa.private_key -or $sa.project_id -ne "fukoria"){ throw "JSON harus Service Account project fukoria dan memiliki client_email/private_key." }
$adminUid=Read-Host "Firebase UID administrator (bukan email)"
if($adminUid -notmatch '^[A-Za-z0-9:_-]{10,128}$'){ throw "Format UID tidak valid." }

& npx.cmd wrangler whoami
if($LASTEXITCODE -ne 0){ throw "Cloudflare belum login. Jalankan npx.cmd wrangler login, lalu ulangi." }

function Set-WorkerSecret([string]$name,[string]$value){
  $temp=Join-Path $env:TEMP ("fk-secret-"+[guid]::NewGuid().ToString("N")+".txt")
  try{
    [IO.File]::WriteAllText($temp,$value,([System.Text.UTF8Encoding]::new($false)))
    $configPath=Join-Path $root "admin-api/wrangler.toml"
    $cmd='npx.cmd wrangler secret put '+$name+' --config "'+$configPath+'" < "'+$temp+'"'
    cmd.exe /d /c $cmd
    if($LASTEXITCODE -ne 0){ throw "Gagal memasang secret $name." }
  } finally { Remove-Item $temp -Force -ErrorAction SilentlyContinue }
}
Set-WorkerSecret "SERVICE_ACCOUNT_EMAIL" ([string]$sa.client_email)
Set-WorkerSecret "SERVICE_ACCOUNT_PRIVATE_KEY" ([string]$sa.private_key)
Set-WorkerSecret "FIREBASE_WEB_API_KEY" $firebaseApiKey
Set-WorkerSecret "ADMIN_UIDS" $adminUid

& npx.cmd wrangler deploy --config (Join-Path $root "admin-api/wrangler.toml")
if($LASTEXITCODE -ne 0){ throw "Deploy Admin API Worker gagal." }

& npx.cmd wrangler pages project create fukoria-admin --production-branch main 2>$null
# Jika project sudah ada, perintah create boleh gagal; deploy tetap memeriksa project yang tersedia.
& npx.cmd wrangler pages deploy (Join-Path $root "admin-dashboard") --project-name fukoria-admin --branch main
if($LASTEXITCODE -ne 0){ throw "Deploy Admin Dashboard gagal." }

Write-Host ""
Write-Host "Deploy selesai. URL Dashboard: https://fukoria-admin.pages.dev" -ForegroundColor Green
Write-Host "Admin API: https://fukoria-admin-api.nightfriendr.workers.dev" -ForegroundColor Green
Write-Host "PENTING: Tambahkan fukoria-admin.pages.dev ke Firebase Authentication > Settings > Authorized domains." -ForegroundColor Yellow
Write-Host "PENTING: Pastikan Service Account memiliki peran Cloud Datastore User pada project fukoria." -ForegroundColor Yellow
Write-Host "Aturan Firestore belum dideploy. Tinjau firestore.rules lalu deploy terpisah setelah disetujui." -ForegroundColor Yellow
