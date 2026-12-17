$ErrorActionPreference = "Stop"

$repo = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
Set-Location $repo

$file = Join-Path $repo "aset\assistant.js"
if (!(Test-Path -LiteralPath $file)) {
    throw "File aset\assistant.js tidak ditemukan. Tidak ada perubahan."
}

$original = [System.IO.File]::ReadAllText($file)
$nl = "`n"
if ($original.Contains("`r`n")) { $nl = "`r`n" }

if ($original.Contains("FK_ADD_SONG_GUIDE_REPAIR_V1") -or
    $original.Contains("FK_ADD_SONG_TWO_PANEL_GUIDE_V1")) {
    throw "Marker patch sudah ada. Installer dihentikan agar tidak memasang patch dua kali."
}

# Cari baris gate dengan regex agar tidak bergantung pada spasi/indentasi persis.
$gatePattern = '(?m)^(?<line>[ \t]*if[^\r\n]*test\(q\)\)\s*return null;)[ \t]*$'
$gateMatch = [regex]::Match($original, $gatePattern)
if (!$gateMatch.Success -or
    $gateMatch.Groups["line"].Value -notmatch 'dimana' -or
    $gateMatch.Groups["line"].Value -notmatch 'kemana') {
    throw "Baris gate navigasi tidak ditemukan atau strukturnya berbeda. assistant.js tidak diubah."
}

# Cari fallback Preset secara fleksibel terhadap spasi.
$fallbackPattern = "(?m)^\s*\[/preset\|soundscape\|suara\|musik/.*memilih racikan suara.*$"
$fallbackMatches = [regex]::Matches($original, $fallbackPattern)
if ($fallbackMatches.Count -ne 1) {
    throw "Baris fallback Preset ditemukan $($fallbackMatches.Count) kali; seharusnya tepat satu. assistant.js tidak diubah."
}

# Cari awal addGuide dengan toleransi CRLF/LF.
$addPattern = '(?m)^(?<indent>[ \t]*)function addGuide\(bub, g\) \{\r?\n[ \t]*if \(!g\.page\) return;'
$addMatch = [regex]::Match($original, $addPattern)
if (!$addMatch.Success) {
    throw "Awal fungsi addGuide tidak ditemukan. assistant.js tidak diubah."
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
        frame.style.cssText = 'width:1280px;height:800px;border:0;transform-origin:top left;pointer-events:none;';
        viewport.appendChild(frame);

        var presetOpened = false;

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

              var addButton = doc.querySelector('button[data-add]');
              if (!addButton) {
                if (!presetOpened) {
                  presetOpened = true;
                  preset.click();
                }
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
            target.style.setProperty('border-radius', '12px', 'important');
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

# Terapkan tiga perubahan di memori terlebih dahulu.
$gateIndex = $gateMatch.Index
$gateLength = $gateMatch.Length
$updated = $original.Substring(0, $gateIndex) +
    $guideRule +
    $gateMatch.Groups["line"].Value +
    $original.Substring($gateIndex + $gateLength)

$fallbackMatch = [regex]::Match($updated, $fallbackPattern)
if (!$fallbackMatch.Success) {
    throw "Fallback Preset hilang setelah penyisipan awal. assistant.js tidak diubah."
}
$fallbackReplacement = "    [/preset/, 'h', /^Preset$/, 'Preset', 'memilih racikan suara'],"
$updated = $updated.Substring(0, $fallbackMatch.Index) +
    $fallbackReplacement +
    $updated.Substring($fallbackMatch.Index + $fallbackMatch.Length)

$addMatchUpdated = [regex]::Match($updated, $addPattern)
if (!$addMatchUpdated.Success) {
    throw "Lokasi addGuide hilang setelah penyisipan awal. assistant.js tidak diubah."
}
$indent = $addMatchUpdated.Groups["indent"].Value
$addReplacement = $indent + "function addGuide(bub, g) {" + $nl +
    $visualGuide + $nl +
    $indent + "  if (!g.page) return;"
$updated = $updated.Substring(0, $addMatchUpdated.Index) +
    $addReplacement +
    $updated.Substring($addMatchUpdated.Index + $addMatchUpdated.Length)

# Validasi patch sebelum membuat backup/menulis file.
foreach ($marker in @(
    "FK_ADD_SONG_GUIDE_REPAIR_V1",
    "FK_ADD_SONG_TWO_PANEL_GUIDE_V1",
    "button[data-fk-preset",
    "button[data-add]",
    "#fk-up",
    "14-pengaturan-soundscape.html#tambah"
)) {
    if (!$updated.Contains($marker)) {
        throw "Validasi konten gagal: $marker. assistant.js tidak diubah."
    }
}
if (!$updated.Contains("[/preset/, 'h', /^Preset$/, 'Preset', 'memilih racikan suara']")) {
    throw "Fallback Preset tidak berhasil diperbarui. assistant.js tidak diubah."
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = "$file.backup-add-song-guide-$stamp"
Copy-Item -LiteralPath $file -Destination $backup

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

    Write-Host "`n[OK] Patch berhasil ditulis." -ForegroundColor Green
    Write-Host "[OK] Marker patch ditemukan pada file hasil." -ForegroundColor Green
    Write-Host "[OK] node --check lulus." -ForegroundColor Green
    Write-Host "[OK] Backup: $backup" -ForegroundColor Green
    Write-Host "`n===== SHA256 assistant.js =====" -ForegroundColor Cyan
    Get-FileHash -LiteralPath $file -Algorithm SHA256
}
catch {
    Copy-Item -LiteralPath $backup -Destination $file -Force
    Write-Host "[PEMULIHAN] assistant.js dikembalikan dari backup." -ForegroundColor Yellow
    throw
}
