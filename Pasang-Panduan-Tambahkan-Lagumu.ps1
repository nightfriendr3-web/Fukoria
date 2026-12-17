$ErrorActionPreference = "Stop"

$repo = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
Set-Location $repo

$file = Join-Path $repo "aset\assistant.js"
if (!(Test-Path $file)) {
    throw "File aset\assistant.js tidak ditemukan."
}

$original = [System.IO.File]::ReadAllText($file)
$nl = "`n"
if ($original.Contains("`r`n")) { $nl = "`r`n" }

if ($original.Contains("FK_ADD_SONG_GUIDE_REPAIR_V1") -or
    $original.Contains("FK_ADD_SONG_TWO_PANEL_GUIDE_V1")) {
    throw "Marker perbaikan sudah ada. Installer dihentikan agar tidak memasang patch dua kali."
}

$gate = '    if (!/(dimana|di mana|letak|lokasi|mana|cara|bagaimana|gimana|tombol|menu|buka|akses|ke mana|kemana)/i.test(q)) return null;'
$fallback = "    [/preset|soundscape|suara|musik/, 'h', /^Preset$/, 'Preset', 'memilih racikan suara'],"
$addAnchor = "  function addGuide(bub, g) {" + $nl + "    if (!g.page) return;"

foreach ($anchor in @($gate, $fallback, $addAnchor)) {
    if (!$original.Contains($anchor)) {
        throw "Anchor tidak ditemukan. Tidak ada perubahan yang ditulis: $anchor"
    }
}

$guideRule = @'
// FK_ADD_SONG_GUIDE_REPAIR_V1
  if (/((tambahkan|menambahkan|tambah(?:kan)?|unggah|mengunggah|upload|memasukkan|masukkan)[\s\S]{0,50}(lagu|musik|mp3)|(lagu|musik|mp3)[\s\S]{0,50}(sendiri|pribadi|dari perangkat))/i.test(q)) {
    return {
      page: '14-pengaturan-soundscape.html',
      visual: 'add-song',
      name: 'Tambahkan Lagumu',
      text: 'Untuk menambahkan lagu sendiri: klik tombol **Preset** di halaman **Home**. Setelah menu terbuka, klik **Tambahkan Lagumu**. Fukoria akan membuka halaman Soundscape dan menampilkan area untuk menambahkan file MP3.'
    };
  }

'@

$visualGuide = @'
    // FK_ADD_SONG_TWO_PANEL_GUIDE_V1
    if (g.visual === 'add-song') {
      var card = document.createElement('div');
      card.className = 'gd';
      card.style.cssText = 'margin-top:12px;padding:12px;border:1px solid var(--line,#ddd);border-radius:14px;';

      var heading = document.createElement('div');
      heading.textContent = 'Panduan visual menambahkan lagu';
      heading.style.cssText = 'font-weight:700;margin-bottom:10px;';
      card.appendChild(heading);

      var grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;';
      card.appendChild(grid);

      function makeSongPanel(title, description, page, selector, action) {
        var panel = document.createElement('div');
        panel.style.cssText = 'min-width:0;border:1px solid var(--line,#ddd);border-radius:10px;overflow:hidden;background:var(--card,transparent);';

        var caption = document.createElement('div');
        caption.textContent = title;
        caption.style.cssText = 'font-weight:700;padding:9px 10px 3px;';
        panel.appendChild(caption);

        var note = document.createElement('div');
        note.textContent = description;
        note.style.cssText = 'font-size:12px;padding:0 10px 8px;opacity:.8;';
        panel.appendChild(note);

        var viewport = document.createElement('div');
        viewport.style.cssText = 'position:relative;width:100%;height:230px;overflow:hidden;background:#f2f2f2;';
        panel.appendChild(viewport);

        var frame = document.createElement('iframe');
        frame.title = title;
        frame.src = pageUrl(page);
        frame.style.cssText = 'width:1280px;height:800px;border:0;transform:scale(' + (viewport.clientWidth / 1280) + ');transform-origin:top left;pointer-events:none;';
        viewport.appendChild(frame);

        function resizeFrame() {
          if (!viewport.clientWidth) return;
          var scale = viewport.clientWidth / 1280;
          frame.style.transform = 'scale(' + scale + ')';
          viewport.style.height = Math.max(180, 800 * scale) + 'px';
        }

        function markTarget() {
          try {
            var doc = frame.contentDocument;
            if (!doc) return false;

            if (action === 'open-preset') {
              var preset = doc.querySelector('button[data-fk-preset="1"]');
              if (!preset) return false;
              if (!doc.querySelector('button[data-add]')) {
                preset.click();
                return false;
              }
            }

            var target = doc.querySelector(selector);
            if (!target) return false;

            if (action === 'wait-visible') {
              var style = frame.contentWindow.getComputedStyle(target);
              if (style.display === 'none' || style.visibility === 'hidden') return false;
              if (target.getBoundingClientRect().height < 1) return false;
            }

            target.style.setProperty('outline', '4px solid #e53935', 'important');
            target.style.setProperty('outline-offset', '5px', 'important');
            target.style.setProperty('border-radius', '999px', 'important');
            target.style.setProperty('position', 'relative', 'important');
            target.scrollIntoView({ block: 'center', inline: 'center' });
            return true;
          } catch (err) {
            return false;
          }
        }

        frame.addEventListener('load', function () {
          var attempts = 0;
          var timer = setInterval(function () {
            attempts++;
            resizeFrame();
            if (markTarget() || attempts >= 45) clearInterval(timer);
          }, 300);
        });

        grid.appendChild(panel);
        return panel;
      }

      makeSongPanel(
        '1. Buka Preset di Home',
        'Klik Preset, lalu cari Tambahkan Lagumu.',
        P.h[0] + '.html',
        'button[data-add]',
        'open-preset'
      );

      makeSongPanel(
        '2. Area unggah lagu',
        'Halaman Soundscape akan membuka area untuk memilih MP3.',
        '14-pengaturan-soundscape.html#tambah',
        '#fk-up',
        'wait-visible'
      );

      var link = document.createElement('a');
      link.href = pageUrl('14-pengaturan-soundscape.html#tambah');
      link.textContent = 'Buka Pengaturan Soundscape';
      link.style.cssText = 'display:inline-block;margin-top:12px;font-weight:700;text-decoration:underline;';
      card.appendChild(link);

      bub.appendChild(card);
      return;
    }
'@

if (($original.Split($gate).Length - 1) -ne 1) {
    throw "Baris pemeriksaan navigasi tidak unik. File tidak diubah."
}
if (($original.Split($fallback).Length - 1) -ne 1) {
    throw "Baris fallback Preset tidak unik. File tidak diubah."
}
if (($original.Split($addAnchor).Length - 1) -ne 1) {
    throw "Lokasi addGuide tidak unik. File tidak diubah."
}

$updated = $original.Replace($gate, $guideRule + $gate)
$updated = $updated.Replace($fallback, "    [/preset/, 'h', /^Preset$/, 'Preset', 'memilih racikan suara'],")
$updated = $updated.Replace(
    $addAnchor,
    "  function addGuide(bub, g) {" + $nl + $visualGuide + $nl + "    if (!g.page) return;"
)

if (!$updated.Contains("FK_ADD_SONG_GUIDE_REPAIR_V1") -or
    !$updated.Contains("FK_ADD_SONG_TWO_PANEL_GUIDE_V1") -or
    !$updated.Contains("button[data-fk-preset") -or
    !$updated.Contains("#fk-up")) {
    throw "Validasi isi patch gagal. File asli tetap dipertahankan."
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = "$file.backup-add-song-guide-$stamp"
Copy-Item $file $backup

try {
    [System.IO.File]::WriteAllText(
        $file,
        $updated,
        [System.Text.UTF8Encoding]::new($false)
    )

    node --check $file
    if ($LASTEXITCODE -ne 0) {
        throw "Node.js menemukan kesalahan sintaks."
    }

    $written = [System.IO.File]::ReadAllText($file)
    if (!$written.Contains("FK_ADD_SONG_GUIDE_REPAIR_V1") -or
        !$written.Contains("FK_ADD_SONG_TWO_PANEL_GUIDE_V1")) {
        throw "Pemeriksaan hasil penulisan gagal."
    }

    Write-Host "`n[OK] Patch berhasil ditulis dan tervalidasi." -ForegroundColor Green
    Write-Host "[OK] Sintaks JavaScript valid." -ForegroundColor Green
    Write-Host "[OK] Backup: $backup" -ForegroundColor Green
    Write-Host "`n===== SHA256 =====" -ForegroundColor Cyan
    Get-FileHash $file -Algorithm SHA256
}
catch {
    Copy-Item $backup $file -Force
    Write-Host "[PEMULIHAN] File asli dikembalikan dari backup." -ForegroundColor Yellow
    throw
}
