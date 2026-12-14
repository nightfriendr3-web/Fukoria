$ErrorActionPreference = 'Stop'

# ============================================================
# FUKORIA - Integrasi Assistant ke Firestore (Web + Android)
# Branch target: feature/assistant-cloud-archive-admin
# Membuat backup, mengubah assistant.js, menguji sintaks, SHA256.
# Tidak deploy Firestore rules / Admin API dan tidak commit/push.
# ============================================================

$root = 'D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git'
Set-Location -LiteralPath $root

$web = Join-Path $root 'aset\assistant.js'
$android = Join-Path $root 'Fukoria-Android\www\aset\assistant.js'
$webHtml = Join-Path $root 'halaman\33-fukoria-assistant.html'
$androidHtml = Join-Path $root 'Fukoria-Android\www\halaman\33-fukoria-assistant.html'
$webCloud = Join-Path $root 'aset\assistant-cloud.js'
$androidCloud = Join-Path $root 'Fukoria-Android\www\aset\assistant-cloud.js'

foreach ($f in @($web,$android,$webHtml,$androidHtml,$webCloud,$androidCloud)) {
    if (!(Test-Path -LiteralPath $f -PathType Leaf)) { throw "File wajib tidak ditemukan: $f" }
}

$expectedOriginal = '4E9C81B2481FDE4C82AF99D9E60D5EAA40A63DCDE9C114C3067ED19C01CC059F'
$expectedPatched = '89F00C8AADEE9D46336E43A3CFE895BBC68A32B46F7A3BE1152B294089C1790F'
$hWeb = (Get-FileHash $web -Algorithm SHA256).Hash
$hAndroid = (Get-FileHash $android -Algorithm SHA256).Hash
if ($hWeb -ne $hAndroid) { throw 'assistant.js Web dan Android berbeda. Tidak ada file yang diubah.' }
if ($hWeb -ne $expectedOriginal -and $hWeb -ne $expectedPatched) {
    throw "Versi assistant.js tidak cocok dengan arsip audit. Hash saat ini: $hWeb. Instalasi dibatalkan demi keamanan."
}

foreach ($html in @($webHtml,$androidHtml)) {
    $s = [IO.File]::ReadAllText($html)
    $cloudAt = $s.IndexOf('assistant-cloud.js')
    $assistantAt = $s.IndexOf('assistant.js')
    if ($cloudAt -lt 0 -or $assistantAt -lt 0 -or $cloudAt -gt $assistantAt) {
        throw "Urutan script salah: assistant-cloud.js harus dimuat sebelum assistant.js ($html)"
    }
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $root "_backup-assistant-cloud-final-$stamp"
New-Item -ItemType Directory -Path $backup -Force | Out-Null
foreach ($f in @($web,$android,$webHtml,$androidHtml,$webCloud,$androidCloud)) {
    $rel = $f.Substring($root.Length).TrimStart('\')
    $dest = Join-Path $backup $rel
    New-Item -ItemType Directory -Path (Split-Path $dest -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $f -Destination $dest -Force
}

if ($hWeb -eq $expectedOriginal) {
    $s = [IO.File]::ReadAllText($web).Replace("`r`n", "`n")

    $old = @'
  var root, ms, ta, sd, st, hist = [], busy = false, KEY, chats = [], cur = null, ui = { open: true, w: 260 };
  function save() { if (cur) cur.m = hist.slice(-40); try { localStorage.setItem(KEY, JSON.stringify({ chats: chats.slice(0, 40), cur: cur && cur.id })); localStorage.setItem('fk_chat2_ui', JSON.stringify(ui)); } catch (e) {} }
'@
    $new = @'
  var root, ms, ta, sd, st, hist = [], busy = false, KEY, chats = [], cur = null, ui = { open: true, w: 260 }, cloud = window.FukoriaChatStore, cloudSaving = Promise.resolve();
  function save() {
    if (cur) {
      var targetId = cur.id, snapshot = hist.slice(-80);
      cur.m = snapshot;
      var firstUser = snapshot.filter(function (m) { return m.role === 'user' && m.text; })[0];
      if (firstUser && (!cur.t || cur.t === 'Percakapan baru')) cur.t = String(firstUser.text).replace(/\s+/g, ' ').slice(0, 40);
      cloudSaving = cloudSaving.then(function () { return cloud.save(snapshot, targetId); }).catch(function (e) {
        st.textContent = 'Riwayat belum tersimpan ke cloud: ' + (e.message || 'kesalahan');
      });
      renderList();
    }
    try { localStorage.setItem('fk_chat2_ui', JSON.stringify(ui)); } catch (e) {}
  }
'@
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $pos = $s.IndexOf($old)
    if ($pos -lt 0 -or $s.IndexOf($old, $pos + $old.Length) -ge 0) { throw 'Blok save() tidak cocok. Tidak melanjutkan.' }
    $s = $s.Replace($old,$new)

    $old = @'
  function openChat(c) { cur = c; hist = c ? c.m : []; renderHist(); renderList(); save(); }
  function newChat() { cur = null; hist = []; renderHist(); renderList(); ta.focus(); if (innerWidth <= 700) setOpen(false); }
'@
    $new = @'
  async function openChat(c) {
    try {
      var row = await cloud.open(c.id);
      cur = { id: row.id, t: row.title || 'Percakapan baru', at: Date.now(), m: Array.isArray(row.messages) ? row.messages : [] };
      hist = cur.m.slice(); renderHist(); renderList();
      if (innerWidth <= 700) setOpen(false);
    } catch (e) { st.textContent = 'Gagal membuka chat: ' + (e.message || 'kesalahan'); }
  }
  async function newChat() {
    try {
      var row = await cloud.create();
      cur = { id: row.id, t: row.title || 'Percakapan baru', at: Date.now(), m: [] };
      chats.unshift(cur); chats = chats.slice(0, 50); hist = [];
      renderHist(); renderList(); ta.focus();
      if (innerWidth <= 700) setOpen(false);
    } catch (e) { st.textContent = 'Gagal membuat chat cloud: ' + (e.message || 'kesalahan'); }
  }
'@
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $pos = $s.IndexOf($old)
    if ($pos -lt 0 -or $s.IndexOf($old, $pos + $old.Length) -ge 0) { throw 'Blok openChat/newChat tidak cocok. Tidak melanjutkan.' }
    $s = $s.Replace($old,$new)

    $old = @'
    if (!cur) { cur = { id: 'c' + Date.now().toString(36), t: text.replace(/\s+/g, ' ').slice(0, 40), at: Date.now(), m: [] }; chats.unshift(cur); hist = cur.m; renderList(); }
    hist.push({ role: 'user', text: text, img: img ? 'x' : undefined });
'@
    $new = @'
    if (!cur) {
      st.textContent = 'Menyiapkan percakapan cloud…';
      return newChat().then(function () { if (cur) ask(text, img); });
    }
    hist.push({ role: 'user', text: text, img: img ? 'x' : undefined });
    save();
'@
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $pos = $s.IndexOf($old)
    if ($pos -lt 0 -or $s.IndexOf($old, $pos + $old.Length) -ge 0) { throw 'Blok pembuatan chat di ask() tidak cocok. Tidak melanjutkan.' }
    $s = $s.Replace($old,$new)

    $old = @'
    root.querySelector('.ls').addEventListener('click', function (e) {
      var d = e.target.closest('[data-del]');
      if (d) { var id = d.getAttribute('data-del'); chats = chats.filter(function (c) { return c.id !== id; }); if (cur && cur.id === id) { cur = null; hist = []; renderHist(); } renderList(); save(); return; }
      var it = e.target.closest('[data-id]'); if (it) { var c = chats.filter(function (x) { return x.id === it.getAttribute('data-id'); })[0]; if (c) { openChat(c); if (innerWidth <= 700) setOpen(false); } }
    });
'@
    $new = @'
    root.querySelector('.ls').addEventListener('click', async function (e) {
      var d = e.target.closest('[data-del]');
      if (d) {
        var id = d.getAttribute('data-del');
        try {
          await cloud.open(id);
          var fresh = await cloud.softDelete();
          chats = chats.filter(function (c) { return c.id !== id; });
          cur = { id: fresh.id, t: fresh.title || 'Percakapan baru', at: Date.now(), m: [] };
          chats.unshift(cur); hist = []; renderHist(); renderList();
          st.textContent = 'Percakapan diarsipkan.';
        } catch (err) { st.textContent = 'Gagal mengarsipkan chat: ' + (err.message || 'kesalahan'); }
        return;
      }
      var it = e.target.closest('[data-id]');
      if (it) {
        var c = chats.filter(function (x) { return x.id === it.getAttribute('data-id'); })[0];
        if (c) await openChat(c);
      }
    });
'@
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $pos = $s.IndexOf($old)
    if ($pos -lt 0 -or $s.IndexOf($old, $pos + $old.Length) -ge 0) { throw 'Blok klik riwayat tidak cocok. Tidak melanjutkan.' }
    $s = $s.Replace($old,$new)

    $old = @'
    KEY = uidKey();
    try { var u0 = JSON.parse(localStorage.getItem('fk_chat2_ui') || '{}'); if (typeof u0.open === 'boolean') ui.open = u0.open; if (u0.w >= 180 && u0.w <= 460) ui.w = u0.w; } catch (e) {}
    root.style.setProperty('--w', ui.w + 'px'); if (innerWidth <= 700) ui.open = false; root.classList.toggle('cl', !ui.open);
    try {
      var d0 = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (Array.isArray(d0)) d0 = { chats: d0.length ? [{ id: 'old', t: 'Percakapan lama', at: 0, m: d0 }] : [], cur: null }; // migrasi format lama
      chats = (d0 && d0.chats || []).filter(function (c) { return c && c.id && Array.isArray(c.m); });
    } catch (e) { chats = []; }
    cur = null; hist = []; renderHist(); renderList();
'@
    $new = @'
    KEY = uidKey();
    try { var u0 = JSON.parse(localStorage.getItem('fk_chat2_ui') || '{}'); if (typeof u0.open === 'boolean') ui.open = u0.open; if (u0.w >= 180 && u0.w <= 460) ui.w = u0.w; } catch (e) {}
    root.style.setProperty('--w', ui.w + 'px'); if (innerWidth <= 700) ui.open = false; root.classList.toggle('cl', !ui.open);
    cur = null; hist = []; renderHist(); renderList();
    if (!cloud) { st.textContent = 'Modul penyimpanan cloud tidak dimuat. Muat ulang halaman.'; }
    else {
      cloud.ready().then(function () { return cloud.list(); }).then(function (rows) {
        chats = rows.map(function (r) {
          return { id: r.id, t: r.title || 'Percakapan baru', at: r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : Date.now(), m: Array.isArray(r.messages) ? r.messages : [] };
        });
        renderList();
        if (chats.length) return openChat(chats[0]);
        return newChat();
      }).catch(function (e) {
        st.textContent = 'Riwayat cloud tidak tersedia: ' + (e.message || 'periksa login dan koneksi');
      });
    }
'@
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $pos = $s.IndexOf($old)
    if ($pos -lt 0 -or $s.IndexOf($old, $pos + $old.Length) -ge 0) { throw 'Blok pemuatan riwayat lokal tidak cocok. Tidak melanjutkan.' }
    $s = $s.Replace($old,$new)

    $s = $s.Replace('/* Fukoria Assistant v2: UI muat satu layar, riwayat lokal, Worker AI, panduan visual tombol, terima grafik dari Insight. */','/* Fukoria Assistant: Firestore cloud history, Worker AI, panduan visual tombol, terima grafik dari Insight. */')
    $tmp = Join-Path $backup 'assistant.js.patched.tmp'
    [IO.File]::WriteAllText($tmp,$s,[Text.UTF8Encoding]::new($false))
    Copy-Item -LiteralPath $tmp -Destination $web -Force
}

# Pasang byte yang sama untuk Android.
Copy-Item -LiteralPath $web -Destination $android -Force

# Uji sintaks jika Node.js tersedia.
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
    & node --check $web
    if ($LASTEXITCODE -ne 0) { throw 'node --check Web gagal.' }
    & node --check $android
    if ($LASTEXITCODE -ne 0) { throw 'node --check Android gagal.' }
} else {
    Write-Warning 'Node.js tidak ditemukan; uji sintaks dilewati.'
}

$finalWeb = (Get-FileHash $web -Algorithm SHA256).Hash
$finalAndroid = (Get-FileHash $android -Algorithm SHA256).Hash
if ($finalWeb -ne $finalAndroid) { throw 'SHA256 Web dan Android tidak sama.' }
if ($finalWeb -ne $expectedPatched) { throw "Hash hasil tidak sesuai build yang diaudit: $finalWeb" }

$report = Join-Path $root "ASSISTANT-CLOUD-FINAL-$stamp.txt"
@(
    'FUKORIA ASSISTANT CLOUD INTEGRATION'
    "Tanggal: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    "Backup: $backup"
    "Web SHA256: $finalWeb"
    "Android SHA256: $finalAndroid"
    "Parity: MATCH"
    "Node syntax check: $(if ($node) { 'PASS' } else { 'SKIPPED - Node.js tidak tersedia' })"
    'Firestore runtime test: BELUM DIJALANKAN'
    'Admin API/Dashboard deployment: TIDAK DIUBAH'
    'Catatan: riwayat lokal lama tidak dihapus, tetapi belum dimigrasikan otomatis ke Firestore.'
) | Out-File -LiteralPath $report -Encoding utf8

Write-Host "`nINTEGRASI ASSISTANT CLOUD SELESAI" -ForegroundColor Green
Write-Host "Backup : $backup"
Write-Host "Laporan: $report"
Write-Host "SHA256 : $finalWeb"
Write-Host 'Parity Web/Android: MATCH'
