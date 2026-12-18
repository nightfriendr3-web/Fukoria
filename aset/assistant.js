/* Fukoria Assistant v2: UI muat satu layar, riwayat lokal, Worker AI, panduan visual tombol, terima grafik dari Insight. */
(function () {
  'use strict';
  if (window.__fkA2) return; window.__fkA2 = true;
  var API = 'https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat';
  var inShell = /app\.html$/.test(location.pathname);
  function pageUrl(f) { return (inShell ? 'halaman/' : '') + f; }
  var lastVisionImage = '';
  var lastVisionChatId = '';

  // ---------- Katalog panduan (tombol diverifikasi pada halaman asli) ----------
  // [pola pertanyaan, halaman, teks/selector sasaran, nama, fungsi]
  var P = {
    h: ['01-workspace-utama-idle-state', 'Home'], g: ['08-pengaturan-dan-wellness-guardrails', 'Pengaturan > Guardrails'],
    s: ['09-pengaturan-sesi-adaptif', 'Pengaturan > Sesi Adaptif'], k: ['10-pengaturan-mode-konteks', 'Pengaturan > Mode Konteks'],
    p: ['11-pengaturan-profil-dan-persona', 'Pengaturan > Profil & Persona'], t: ['12-pengaturan-tampilan', 'Pengaturan > Tampilan'],
    n: ['13-pengaturan-notifikasi', 'Pengaturan > Notifikasi'], a: ['14-pengaturan-soundscape', 'Pengaturan > Soundscape'],
    c: ['15-pengaturan-posture-check', 'Pengaturan > Posture Check'], m: ['16-pengaturan-motivasi', 'Pengaturan > Motivasi'],
    d: ['17-pengaturan-data-dan-privasi', 'Pengaturan > Data & Privasi'], b: ['08-pengaturan-dan-wellness-guardrails', 'Pengaturan > Bantuan'],
    i: ['04-micro-break-overlay-20-20-20', 'Panduan Istirahat']
  };
  var GUIDES = [
    [/(mulai|start).*(sesi|fokus)/, 'h', /^Mulai Sesi Fokus/, 'Mulai Sesi Fokus', 'memulai sesi fokus'],
    [/durasi.*(sesi )?default/, 's', /^Durasi sesi default/, 'Durasi sesi default', 'mengatur durasi awal sesi'],
    [/durasi (jeda|istirahat)/, 's', /^Durasi jeda/, 'Durasi jeda', 'mengatur lama jeda'],
    [/(tambah|buat).*tugas|tugas baru/, 'h', '#fk-task-input', 'Tambah tugas baru', 'menambah tugas hari ini'],
    [/(tambah|upload|unggah|masukkan|taruh).*(lagu|musik|mp3)/, 'a', /^Pilih file MP3/, 'Pilih file MP3', 'memilih lagu dari perangkat'],
    [/(tambah|buat).*preset/, 'a', /Tambah Preset Baru/, 'Tambah Preset Baru', 'menyimpan racikan suara baru'],
    [/(pengaturan|atur|setting).*(suara|audio|musik)|mixer|volume.*(suara|hujan|musik)|soundscape.*(pengaturan|atur)/, 'a', /^Mixer$/, 'Mixer', 'mengatur volume tiap lapisan suara'],
    [/suara notifikasi|nada notifikasi/, 'n', /^Suara Notifikasi/, 'Suara Notifikasi', 'memilih nada dan volume notifikasi'],
    [/preset/, 'h', /^Preset$/, 'Preset', 'memilih racikan suara'],
    [/override/, 'g', /^Buka Override Darurat/, 'Buka Override Darurat', 'membuka kunci Hard Stop dengan alasan'],
    [/batas.*(jam|harian|kerja)/, 'g', /^Batas jam kerja harian/, 'Batas jam kerja harian', 'mengatur batas jam kerja per hari'],
    [/(soft|hard) stop/, 'g', /^Mode saat batas harian/, 'Soft Stop / Hard Stop', 'memilih tindakan saat batas tercapai'],
    [/sunset|jam malam/, 'g', /^Digital Sunset$/, 'Digital Sunset', 'mengatur jam berhenti malam'],
    [/beruntun/, 'g', /^Batas sesi beruntun/, 'Batas sesi beruntun', 'membatasi sesi sebelum jeda panjang'],
    [/sensitivitas.*postur|postur.*sensitivitas/, 'c', /^Sensitivitas$/, 'Sensitivitas postur', 'mengatur kepekaan pemeriksaan postur'],
    [/sensitivitas/, 's', /^Sensitivitas$/, 'Sensitivitas', 'mengatur respons terhadap kelelahan'],
    [/adaptif/, 's', /^Aktifkan Sesi Adaptif/, 'Aktifkan Sesi Adaptif', 'menyalakan atau mematikan sesi adaptif'],
    [/buat mode|mode sendiri/, 'k', '#fk-add-custom-mode', 'Buat Mode Sendiri', 'membuat mode konteks sendiri'],
    [/jadwal.*mode|jadwalkan/, 'k', /^Jadwalkan Otomatis/, 'Jadwalkan Otomatis', 'mengaktifkan mode pada rentang tanggal'],
    [/mode (ujian|deadline|santai|recovery|konteks)/, 'k', /^Mode Ujian$/, 'Kartu Mode Konteks', 'memilih mode Ujian, Deadline, Santai, atau Recovery'],
    [/avatar|foto profil/, 'p', /^Ganti Avatar/, 'Ganti Avatar', 'mengganti avatar'],
    [/nama panggilan|ganti nama|ubah nama/, 'p', '#nick-input', 'Nama panggilan', 'mengubah nama panggilan'],
    [/keluar|logout|log out/, 'p', /^Keluar$/, 'Keluar', 'keluar dari akun'],
    [/(ubah|ganti|pilih).*peran|peran/, 'p', /^Peran$/, 'Peran', 'memilih peran'],
    [/tujuan/, 'p', /^Tujuan Utama/, 'Tujuan Utama', 'memilih target jeda'],
    [/produktif/, 'p', /^Waktu Paling Produktif/, 'Waktu Paling Produktif', 'memilih jam produktif'],
    [/cahaya biru|filter/, 't', /^Filter Cahaya Biru/, 'Filter Cahaya Biru', 'mengurangi cahaya biru'],
    [/font|huruf/, 't', /^Ukuran font/, 'Ukuran font', 'mengubah ukuran teks'],
    [/kontras/, 't', /^Kontras tinggi/, 'Kontras tinggi', 'menaikkan kontras'],
    [/animasi/, 't', /^Kurangi animasi/, 'Kurangi animasi', 'mengurangi gerak'],
    [/tema|warna|dark|terang|sepia|forest|gelap/, 't', /^Tema Warna/, 'Tema Warna', 'memilih tema'],
    [/uji notifikasi|tes notifikasi/, 'n', /^Uji Notifikasi/, 'Uji Notifikasi', 'mencoba tampilan pengingat'],
    [/jam tenang/, 'n', /^Jam Tenang$/, 'Jam Tenang', 'membisukan notifikasi pada jam tertentu'],
    [/check.?in harian/, 'n', /^Check-in Harian/, 'Check-in Harian', 'mengatur pengingat check-in'],
    [/notifikasi/, 'n', /^Aktifkan Notifikasi/, 'Aktifkan Notifikasi', 'menyalakan notifikasi'],
    [/kalibrasi/, 'c', /^Kalibrasi Postur/, 'Kalibrasi Postur Tegak', 'menyimpan postur tegak sebagai acuan'],
    [/kamera|postur|posture/, 'c', /^Nyalakan Kamera/, 'Nyalakan Kamera', 'menyalakan kamera pemeriksa postur'],
    [/target mingguan/, 'm', /^Target Mingguan/, 'Target Mingguan', 'mengatur target hari'],
    [/ritual/, 'm', /^Ritual Penutup/, 'Ritual Penutup Hari', 'mengatur kebiasaan penutup hari'],
    [/unduh gambar|bagikan/, 'm', '#fk-motiv-download', 'Unduh Gambar', 'mengunduh ringkasan mingguan (Bagikan ada di sebelahnya)'],
    [/ekspor|export|cadang/, 'd', '#fk-btn-export', 'Ekspor (.json)', 'mengunduh cadangan data'],
    [/impor|import|pulihkan/, 'd', '#fk-btn-import', 'Impor (.json)', 'memulihkan data dari cadangan'],
    [/reset onboarding|ulang onboarding/, 'd', '#fk-btn-reset-onb', 'Reset Onboarding', 'mengulang onboarding'],
    [/hapus.*data/, 'd', '#fk-btn-open-delete', 'Hapus Semua Data', 'menghapus data secara permanen'],
    [/bantuan|faq/, 'g', '[data-tab="bantuan"]', 'Tab Bantuan', 'membuka bantuan Fukoria'],
    [/peregangan|napas|pernapasan|palming|20-20-20|istirahat/, 'i', /Relaksasi Mata/, 'Panduan Istirahat', 'membuka panduan jeda']
  ];
  // FK_NAVIGATION_KNOWLEDGE_REPAIR_V1
  function guideFor(q) {
    q = String(q || '').toLowerCase();

// FK_ADD_SONG_GUIDE_REPAIR_V1
  if (/((tambahkan|menambahkan|tambah(?:kan)?|unggah|mengunggah|upload|memasukkan|masukkan)[\s\S]{0,50}(lagu|musik|mp3)|(lagu|musik|mp3)[\s\S]{0,50}(sendiri|pribadi|dari perangkat))/i.test(q)) {
    return {
      page: '14-pengaturan-soundscape.html',
      visual: 'add-song',
      name: 'Tambahkan Lagumu',
      text: 'Untuk menambahkan lagu sendiri: klik tombol **Preset** di halaman **Home**. Setelah menu terbuka, klik **Tambahkan Lagumu**. Fukoria akan membuka halaman Soundscape dan menampilkan area untuk menambahkan file MP3.'
    };
  }
    if (!/(dimana|di mana|letak|lokasi|mana|cara|bagaimana|gimana|tombol|menu|buka|akses|ke mana|kemana)/i.test(q)) return null;

    if (/(setting|pengaturan)/i.test(q)) {
      return {
        page: '01-workspace-utama-idle-state.html',
        find: 'a[href="08-pengaturan-dan-wellness-guardrails.html"]',
        name: 'Tombol Pengaturan',
        text: 'Tombol **Pengaturan** berada di sidebar kiri, tepat di bawah **Istirahat**. Perhatikan tanda merah pada gambar berikut.'
      };
    }

    if (/(guide|panduan)/i.test(q)) {
      return {
        page: '',
        text: 'Tidak ditemukan tombol utama bernama **Guide**. Untuk bantuan umum, buka **Pengaturan → tab Bantuan**. Untuk panduan aktivitas, Fukoria menyediakan halaman panduan masing-masing, seperti Relaksasi Mata, Box Breathing, dan peregangan.'
      };
    }

    for (var i = 0; i < GUIDES.length; i++) {
      var e = GUIDES[i];
      if (!e[0].test(q)) continue;
      var pg = P[e[1]];
      return {
        page: pg[0] + '.html',
        find: e[2],
        name: e[3],
        text: '**' + e[3] + '** ada di halaman **' + pg[1] + '**. Fungsinya untuk ' + e[4] + '.'
      };
    }

    if (/(tombol|menu)/i.test(q) && /(dimana|di mana|letak|lokasi|mana)/i.test(q)) {
      return {
        page: '',
        text: 'Aku belum bisa memastikan letak tombol itu. Coba sebutkan nama tombol atau fiturnya seperti yang tertulis di Fukoria.'
      };
    }

    return null;
  }

  // ---------- Util ----------
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function md(t) { // Markdown aman: escape dulu, baru ubah pola sederhana
    t = String(t).replace(/&#x20;/g, ' ').replace(/\\([*_`#])/g, '$1');
    var lines = esc(t).split('\n'), out = [], list = null;
    function close() { if (list) { out.push('</' + list + '>'); list = null; } }
    lines.forEach(function (ln) {
      var m;
      if ((m = ln.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + m[1] + '</li>'); return; }
      if ((m = ln.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + m[1] + '</li>'); return; }
      close();
      if ((m = ln.match(/^#{1,4}\s+(.*)/))) { out.push('<h4>' + m[1] + '</h4>'); return; }
      out.push(ln.trim() ? '<p>' + ln + '</p>' : '');
    });
    close();
    return out.join('').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*(?!\s)(.+?)\*(?=[\s).,!?]|$)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  function jakarta() {
    var n = new Date();
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(n) + ', pukul ' +
      new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).format(n).replace(':', '.');
  }
  function uidKey() {
    try { var u = window.firebase && firebase.auth().currentUser; if (u) return 'fk_chat2_' + u.uid; } catch (e) {}
    return 'fk_chat2_local';
  }
  function getToken() {
    return Promise.resolve(window.FukoriaAuth && window.FukoriaAuth.ready).then(function (r) {
      if (r && r.user && r.user.getIdToken) return r.user.getIdToken();
      try { var u = window.firebase && firebase.auth().currentUser; if (u) return u.getIdToken(); } catch (e) {}
      return null;
    });
  }

  // ---------- UI ----------
  var CSS = '#fka2{display:flex;position:relative;max-width:1180px;margin:0 auto;color:#E8E6E3;font:17px/1.55 Inter,Arial,sans-serif;box-sizing:border-box;border:1px solid #26314a;border-radius:18px;overflow:hidden;background:rgba(10,15,30,.72)}' +
    '#fka2 .sb{width:var(--w,260px);min-width:0;display:flex;flex-direction:column;background:#0B1122;border-right:1px solid #26314a;overflow:hidden}#fka2.cl .sb{width:0;border:0}' +
    '#fka2 .rs{width:6px;cursor:col-resize;background:transparent;flex:none}#fka2 .rs:hover{background:#2A3F7A}#fka2.cl .rs{display:none}' +
    '#fka2 .sbh{padding:12px;display:flex;flex-direction:column;gap:10px}#fka2 .nc{border:1px solid #4A5D8F;background:#1B2744;color:#fff;border-radius:12px;padding:10px 14px;cursor:pointer;font-weight:700;font-size:16px;user-select:none;text-align:center;white-space:nowrap}#fka2 .nc:hover{background:#26365F}' +
    '#fka2 .lt{font-size:13px;color:#8D9AB5;padding:0 14px 4px;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap}#fka2 .ls{flex:1;overflow-y:auto;padding:0 8px 10px;display:flex;flex-direction:column;gap:2px}' +
    '#fka2 .it{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:9px 10px;border-radius:10px;cursor:pointer;font-size:15.5px;white-space:nowrap}#fka2 .it span.tt{overflow:hidden;text-overflow:ellipsis;flex:1}#fka2 .it:hover{background:#17213A}#fka2 .it.on{background:#223566}' +
    '#fka2 .it .x{opacity:0;color:#E07A6E;padding:0 6px;font-weight:700}#fka2 .it:hover .x{opacity:1}#fka2 .it .rn{opacity:0;color:#AFC0F5;padding:0 5px;font-weight:800}#fka2 .it:hover .rn{opacity:1}' +
    '#fka2 .mn{flex:1;min-width:0;display:flex;flex-direction:column;padding:0 14px 12px}#fka2 .tp{display:flex;align-items:center;gap:12px;padding:10px 0}#fka2 .tg{width:40px;height:40px;border-radius:10px;border:1px solid #33425f;background:#141C2E;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:20px;user-select:none}#fka2 .tg:hover{background:#223566}' +
    '#fka2 h2{margin:0;font-size:20px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#fka2 .ms{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:6px 4px}#fka2 .em{margin:auto;text-align:center;color:#A9B4CC}#fka2 .em h3{font-size:26px;color:#fff;margin:0 0 6px}' +
    '#fka2 .b{max-width:86%;padding:11px 15px;border-radius:16px;word-wrap:break-word}#fka2 .u{align-self:flex-end;background:#2A4F9A;color:#fff}' +
    '#fka2 .a{align-self:flex-start;background:#17213A;border:1px solid #2B3855}#fka2 .a p,#fka2 .u p{margin:0 0 6px}#fka2 .a p:last-child{margin:0}' +
    '#fka2 ul,#fka2 ol{margin:4px 0 4px 22px;padding:0}#fka2 h4{margin:6px 0;font-size:18px}#fka2 code{background:#0B1020;padding:1px 6px;border-radius:6px;font-size:15px}' +
    '#fka2 .gd{margin-top:10px;border:1px solid #4A5D8F;border-radius:12px;overflow:hidden;background:#0B1020;min-width:min(520px,70vw)}#fka2 .gd .fr{position:relative;width:100%;height:0;padding-bottom:56%;overflow:hidden}' +
    '#fka2 .gd iframe{position:absolute;left:0;top:0;width:1280px;height:720px;border:0;transform-origin:0 0;pointer-events:none;background:#0D1321}' +
    '#fka2 .gd .cp{padding:6px 10px;font-size:14px;color:#C9D1E3;display:flex;justify-content:space-between;align-items:center;gap:8px}#fka2 .gd .op{color:#9DB4FF;cursor:pointer;font-weight:600;white-space:nowrap}' +
    '#fka2 img.at{width:100%;max-width:520px;border-radius:10px;display:block;margin-bottom:6px}' +
    '#fka2 .ch{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:8px 0}#fka2 .ch span{border:1px solid #33425f;background:#141C2E;color:#C9D1E3;border-radius:999px;padding:7px 14px;font-size:15px;cursor:pointer;user-select:none}#fka2 .ch span:hover{background:#223566}' +
    '#fka2 .cm{position:relative;display:flex;border:1px solid #33425f;background:#0B1224;border-radius:20px;padding:6px 8px 6px 14px;align-items:flex-end}#fka2 .cm:focus-within{border-color:#6C8EEF}' +
    '#fka2 textarea{flex:1;resize:none;height:44px;max-height:140px;border:0;background:transparent;color:#fff;padding:10px 4px;font:inherit;outline:none}' +
    '#fka2 .sd{flex:none;width:42px;height:42px;border-radius:50%;background:#4F6FD8;color:#fff;font-size:22px;font-weight:800;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;margin-bottom:1px}#fka2 .sd.off{opacity:.45;pointer-events:none}' +
    '#fka2 .st{font-size:14px;color:#8D9AB5;min-height:20px;padding:4px 6px 0}@keyframes fk2d{0%,80%,100%{opacity:.25}40%{opacity:1}}#fka2 .dt i{display:inline-block;width:8px;height:8px;margin:0 2px;border-radius:50%;background:#9DB4FF;animation:fk2d 1.2s infinite}#fka2 .dt i:nth-child(2){animation-delay:.2s}#fka2 .dt i:nth-child(3){animation-delay:.4s}' +
    '@media(max-width:700px){#fka2 .sb{position:absolute;z-index:5;top:0;bottom:0;left:0;width:min(82vw,300px)}#fka2.cl .sb{width:0}#fka2 .rs{display:none}#fka2 .it .x,#fka2 .it .rn{opacity:1}}';

  /* FK_DARK_MODERN_PREMIUM_V1 */
  var PREMIUM_CSS = String.raw`
  #fka2 {
    width: calc(100% - 24px);
    max-width: 1440px;
    min-height: 480px;
    margin: 12px auto 24px;
    color: #e8f0ff;
    background:
      radial-gradient(ellipse at 78% 0%, rgba(40,91,170,.19), transparent 42%),
      linear-gradient(145deg,#101a30 0%,#0b1324 55%,#0a1120 100%);
    border: 1px solid rgba(111,148,210,.25);
    border-radius: 22px;
    overflow: hidden;
    box-shadow: 0 22px 65px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.035);
    isolation: isolate;
  }

  #fka2, #fka2 * { box-sizing: border-box; }

  #fka2 .sb {
    background:
      radial-gradient(ellipse at 20% 0%,rgba(40,100,180,.13),transparent 55%),
      linear-gradient(180deg,#111d33,#0c1527);
    border-right: 1px solid rgba(112,151,210,.18);
    box-shadow: 8px 0 28px rgba(0,0,0,.10);
  }

  #fka2 .sbh { padding: 17px 14px 13px; gap: 12px; }

  #fka2 .nc {
    min-height: 46px;
    border: 1px solid rgba(100,165,255,.42);
    border-radius: 13px;
    background: linear-gradient(120deg,#2456a0,#286eaa 58%,#267f9b);
    color: #fff;
    font-size: 14px;
    box-shadow: 0 7px 20px rgba(24,91,177,.22), inset 0 1px 0 rgba(255,255,255,.16);
    transition: background .2s,border-color .2s,transform .2s,box-shadow .2s;
  }

  #fka2 .nc:hover {
    background: linear-gradient(120deg,#2e68bb,#3286c4 58%,#2998b4);
    border-color: rgba(137,197,255,.75);
    transform: translateY(-1px);
    box-shadow: 0 10px 25px rgba(24,91,177,.3);
  }

  #fka2 .lt {
    padding: 12px 16px 7px;
    color: #7f9cbe;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: .15em;
  }

  #fka2 .ls {
    padding: 5px 9px 14px;
    gap: 5px;
    scrollbar-width: thin;
    scrollbar-color: #344d70 transparent;
  }

  #fka2 .it {
    min-height: 42px;
    padding: 9px 10px;
    border: 1px solid transparent;
    border-radius: 11px;
    color: #b8c8df;
    font-size: 13px;
    transition: background .18s,border-color .18s,color .18s;
  }

  #fka2 .it:hover {
    background: rgba(71,112,171,.15);
    border-color: rgba(106,148,207,.15);
    color: #eef5ff;
  }

  #fka2 .it.on {
    background: linear-gradient(105deg,rgba(42,91,160,.38),rgba(31,89,125,.20));
    border-color: rgba(92,157,232,.29);
    color: #fff;
    box-shadow: inset 3px 0 0 #55b9e8;
  }

  #fka2 .it .x:hover { color: #ff8d9a; }
  #fka2 .it .rn:hover { color: #70d5ff; }

  #fka2 .rs {
    width: 5px;
    background: rgba(90,132,190,.07);
    transition: background .2s;
  }

  #fka2 .rs:hover {
    background: linear-gradient(180deg,#398bd0,#4e6ed0);
  }

  #fka2 .mn {
    min-width: 0;
    padding: 0 22px 17px;
    background: transparent;
  }

  #fka2 .tp {
    min-height: 65px;
    padding: 10px 0;
    border-bottom: 1px solid rgba(113,150,204,.15);
    gap: 13px;
  }

  #fka2 .tg {
    flex: 0 0 40px;
    width: 40px;
    height: 40px;
    border: 1px solid rgba(111,153,214,.24);
    border-radius: 12px;
    background: linear-gradient(145deg,#192b47,#132139);
    color: #b8d5fa;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.04);
    transition: .2s;
  }

  #fka2 .tg:hover {
    background: linear-gradient(145deg,#254a75,#1b4265);
    border-color: rgba(103,180,239,.6);
    color: #fff;
    transform: translateY(-1px);
  }

  #fka2 h2 {
    color: #edf5ff;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: -.025em;
  }

  #fka2 .ms {
    min-width: 0;
    padding: 20px 9px;
    gap: 17px;
    scrollbar-width: thin;
    scrollbar-color: #344d70 transparent;
    overscroll-behavior: contain;
    scroll-behavior: smooth;
  }

  #fka2 .em {
    max-width: 560px;
    padding: 35px 18px;
    color: #91a7c5;
    line-height: 1.8;
  }

  #fka2 .em h3 {
    margin-bottom: 10px;
    color: #eff7ff;
    font-size: clamp(23px,3vw,31px);
    font-weight: 850;
    letter-spacing: -.04em;
    background: linear-gradient(100deg,#f2f7ff,#8acbff 65%,#72e1dc);
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  #fka2 .b {
    max-width: min(86%,760px);
    min-width: 0;
    padding: 14px 17px;
    border-radius: 17px;
    line-height: 1.7;
    font-size: 14px;
    overflow-wrap: anywhere;
    box-shadow: 0 7px 22px rgba(0,0,0,.13);
    animation: fkPremiumIn .22s ease-out both;
  }

  #fka2 .u {
    color: #f6faff;
    background: linear-gradient(135deg,#285d9e,#286e9e 65%,#267f91);
    border: 1px solid rgba(125,195,255,.24);
    border-bottom-right-radius: 5px;
    box-shadow: 0 8px 25px rgba(18,91,150,.17);
  }

  #fka2 .a {
    color: #dce8f8;
    background: linear-gradient(145deg,rgba(27,43,68,.97),rgba(18,31,51,.97));
    border: 1px solid rgba(117,151,198,.19);
    border-bottom-left-radius: 5px;
  }

  #fka2 .a p, #fka2 .u p { margin: 0 0 9px; }
  #fka2 .a p:last-child, #fka2 .u p:last-child { margin-bottom: 0; }
  #fka2 .a h4 { color: #9ed5ff; font-size: 15px; }
  #fka2 .a strong, #fka2 .a b { color: #f0f7ff; }

  #fka2 ul, #fka2 ol {
    padding-left: 23px;
    line-height: 1.8;
  }

  #fka2 code {
    color: #9fe2ff;
    background: #0a1628;
    border: 1px solid rgba(110,160,211,.16);
    border-radius: 6px;
    padding: 2px 6px;
  }

  #fka2 .ch { gap: 9px; margin: 18px 0 0; }

  #fka2 .ch span {
    padding: 9px 14px;
    border: 1px solid rgba(100,160,221,.27);
    border-radius: 999px;
    background: rgba(30,65,103,.38);
    color: #b8ddff;
    font-size: 12px;
    transition: .18s;
  }

  #fka2 .ch span:hover {
    background: rgba(46,104,163,.55);
    border-color: rgba(115,190,245,.65);
    color: #fff;
    transform: translateY(-1px);
  }

  #fka2 .gd {
    width: 100%;
    max-width: 620px;
    min-width: 0;
    margin-top: 13px;
    border: 1px solid rgba(107,157,215,.28);
    border-radius: 15px;
    background: #0b1628;
    box-shadow: 0 12px 30px rgba(0,0,0,.22);
    overflow: hidden;
  }

  #fka2 .gd .cp {
    min-height: 39px;
    padding: 9px 12px;
    color: #a9bed9;
    font-size: 12px;
    background: rgba(22,42,67,.8);
    border-top: 1px solid rgba(107,157,215,.15);
  }

  #fka2 .gd .op { color: #75caff; transition: color .15s; }
  #fka2 .gd .op:hover { color: #b9e9ff; text-decoration: underline; }

  #fka2 img.at {
    max-width: min(100%,460px);
    max-height: 340px;
    object-fit: contain;
    border: 1px solid rgba(110,162,219,.25);
    border-radius: 12px;
    background: #091323;
  }

  #fka2 .cm {
    flex: 0 0 auto;
    min-width: 0;
    min-height: 62px;
    gap: 10px;
    padding: 8px 9px 8px 17px;
    border: 1px solid rgba(107,154,210,.32);
    border-radius: 19px;
    background: linear-gradient(145deg,rgba(20,35,57,.98),rgba(12,25,43,.98));
    box-shadow: 0 9px 28px rgba(0,0,0,.2),inset 0 1px 0 rgba(255,255,255,.035);
    transition: border-color .2s,box-shadow .2s;
  }

  #fka2 .cm:focus-within {
    border-color: rgba(91,184,238,.78);
    box-shadow: 0 0 0 3px rgba(58,151,211,.11),0 10px 30px rgba(0,0,0,.23);
  }

  #fka2 textarea {
    min-width: 0;
    min-height: 44px;
    max-height: 140px;
    padding: 11px 4px;
    color: #edf6ff;
    font-size: 14px;
    line-height: 1.5;
    caret-color: #6ed4ff;
  }

  #fka2 textarea::placeholder { color: #7189a8; }

  #fka2 .sd {
    flex: 0 0 43px;
    width: 43px;
    height: 43px;
    border: 1px solid rgba(143,215,255,.38);
    border-radius: 14px;
    background: linear-gradient(145deg,#3987d4,#3275bb 58%,#268c9f);
    color: white;
    font-size: 23px;
    box-shadow: 0 5px 15px rgba(33,111,180,.27),inset 0 1px 0 rgba(255,255,255,.2);
    transition: transform .18s,filter .18s,box-shadow .18s;
  }

  #fka2 .sd:hover:not(.off) {
    filter: brightness(1.16);
    transform: translateY(-2px);
    box-shadow: 0 8px 22px rgba(33,133,200,.35);
  }

  #fka2 .sd.off { opacity: .45; }

  #fka2 .st {
    min-height: 22px;
    padding: 6px 8px 0;
    color: #8199b8;
    font-size: 11px;
  }

  #fka2 .dt i {
    background: #70d6ff;
    box-shadow: 0 0 10px rgba(83,193,255,.4);
  }

  #fka2 :focus-visible {
    outline: 2px solid #71caff;
    outline-offset: 3px;
  }

  #fka2 * { scrollbar-width: thin; scrollbar-color: #344d70 transparent; }

  #fka2 *::-webkit-scrollbar { width: 7px; height: 7px; }
  #fka2 *::-webkit-scrollbar-track { background: transparent; }
  #fka2 *::-webkit-scrollbar-thumb {
    background: rgba(101,135,180,.38);
    border-radius: 20px;
  }
  #fka2 *::-webkit-scrollbar-thumb:hover {
    background: rgba(115,177,225,.65);
  }

  @keyframes fkPremiumIn {
    from { opacity: 0; transform: translateY(5px); }
    to { opacity: 1; transform: translateY(0); }
  }

  @media(max-width:900px) {
    #fka2 .mn { padding-left: 15px; padding-right: 15px; }
    #fka2 .b { max-width: 92%; }
  }

  @media(max-width:700px) {
    #fka2 {
      width: calc(100% - 12px);
      margin: 6px auto 14px;
      min-height: 480px;
      border-radius: 16px;
    }

    #fka2 .sb {
      background: linear-gradient(180deg,#14233c,#0c1628);
      box-shadow: 15px 0 45px rgba(0,0,0,.48);
      border-right: 1px solid rgba(112,166,224,.3);
    }

    #fka2 .mn { padding: 0 11px 12px; }
    #fka2 .tp { min-height: 58px; }
    #fka2 h2 { font-size: 16px; }
    #fka2 .ms { padding: 14px 3px; gap: 13px; }
    #fka2 .b { max-width: 96%; padding: 12px 13px; font-size: 13px; }
    #fka2 .cm { border-radius: 15px; padding-left: 11px; }
    #fka2 .gd { max-width: 100%; }
  }

  @media(max-width:420px) {
    #fka2 .mn { padding-left: 8px; padding-right: 8px; }
    #fka2 .em { padding: 25px 8px; }
    #fka2 .ch span { padding: 8px 11px; font-size: 11px; }
    #fka2 .sd { flex-basis: 39px; width: 39px; height: 39px; }
  }

  @media(prefers-reduced-motion:reduce) {
    #fka2 *, #fka2 *::before, #fka2 *::after {
      animation-duration: .01ms !important;
      animation-iteration-count: 1 !important;
      scroll-behavior: auto !important;
      transition-duration: .01ms !important;
    }
  }
  `;
  var root, ms, ta, sd, st, hist = [], busy = false, KEY, chats = [], cur = null, ui = { open: true, w: 260 };
  var cloudStore = null, cloudReady = Promise.resolve(false), cloudOK = false, cloudError = null, cloudQueue = Promise.resolve();
  function save() {
    if (cur) {
      cur.m = hist.slice(-80); cur.at = Date.now();
      chats.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      if (root) renderList();
    }
    try { localStorage.setItem(KEY, JSON.stringify({ chats: chats.slice(0, 40), cur: cur && cur.id })); localStorage.setItem('fk_chat2_ui', JSON.stringify(ui)); } catch (e) {}
    if (cur && cur.id && cloudOK && cloudStore) {
      var id = cur.id, snapshot = hist.slice(-80).map(function (m) { return { role: m.role, text: String(m.text || ''), imageId: m.role === 'user' && /^[0-9a-f-]{36}$/i.test(String(m.imageId || '')) ? String(m.imageId) : null }; });
      cloudQueue = cloudQueue.then(function () { return cloudStore.save(snapshot, id); }).catch(function (e) { cloudError = e; if (st) st.textContent = 'Gagal menyimpan riwayat ke cloud: ' + (e && e.message || 'kesalahan tidak diketahui'); });
    }
  }
  function bootCloudHistory(localChats) {
    cloudStore = window.FukoriaChatStore || null;
    cloudReady = Promise.resolve().then(function () {
      if (!cloudStore) throw new Error('Modul riwayat Firestore tidak dimuat.');
      return cloudStore.ready();
    }).then(function () { return cloudStore.list(); }).then(async function (rows) {
      var known = Object.create(null);
      (rows || []).forEach(function (r) { known[r.id] = true; });
      // Migrasi dilakukan per percakapan agar satu kegagalan tidak memblokir AI.
      for (var i = (localChats || []).length - 1; i >= 0; i--) {
        var old = (localChats || [])[i];
        if (!old || !Array.isArray(old.m) || !old.m.length) continue;

        if (/^c_/.test(String(old.id || '')) || known[old.id]) continue;

        var created = null;

        try {
          created = await cloudStore.create();
          if (!created || !created.id) {
            throw new Error('Firestore tidak mengembalikan ID chat yang valid.');
          }

          var msgs = old.m.slice(-80).map(function (m) {
            return {
              role: m && m.role === 'user' ? 'user' : 'assistant',
              text: String(m && m.text || ''),
              imageId: m && m.role === 'user' &&
                /^[0-9a-f-]{36}$/i.test(String(m.imageId || ''))
                  ? String(m.imageId) : null
            };
          });

          await cloudStore.save(msgs, created.id);

          var first = msgs.find(function (m) {
            return m.role === 'user' && m.text;
          });

          var oldTitle = String(old.t || '').trim();
          var migratedTitle = oldTitle ||
            (first ? first.text.slice(0, 90) : 'Percakapan baru');

          if (oldTitle && first &&
              oldTitle !== first.text.slice(0, 90)) {
            try {
              await cloudStore.rename(created.id, oldTitle);
            } catch (renameError) {
              console.warn('[Fukoria] Migrasi judul chat gagal:',
                renameError && renameError.message);
              migratedTitle = first.text.slice(0, 90);
            }
          }

          rows.push({
            id: created.id,
            title: migratedTitle,
            messages: msgs,
            updatedAt: Date.now()
          });

          known[created.id] = true;

        } catch (migrationError) {
          console.error('[Fukoria] Migrasi satu chat lama gagal:',
            migrationError && migrationError.message);

          if (created && created.id) {
            try {
              await cloudStore.softDelete(created.id);
            } catch (cleanupError) {
              console.warn('[Fukoria] Pembersihan dokumen migrasi gagal:',
                cleanupError && cleanupError.message);
            }
          }

          continue;
        }
      }      chats = (rows || []).map(function (r) { return { id: r.id, t: String(r.title || 'Percakapan baru'), at: r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : Date.now(), m: Array.isArray(r.messages) ? r.messages.map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', text: String(m.text || ''), imageId: m.role === 'user' && /^[0-9a-f-]{36}$/i.test(String(m.imageId || '')) ? String(m.imageId) : null }; }) : [] }; });
      chats.sort(function (a, b) { return b.at - a.at; });
      cloudOK = true; cloudError = null; renderList(); save();
      if (st) st.textContent = 'Riwayat tersimpan di akun Fukoria.';
      return true;
    }).catch(function (e) {
      cloudOK = false; cloudError = e;
      chats = (localChats || []).filter(function (c) { return c && c.id && Array.isArray(c.m); });
      renderList();
      if (st) st.textContent = 'Riwayat cloud belum tersedia: ' + (e && e.message || 'periksa koneksi dan login terverifikasi');
      return false;
    });
    return cloudReady;
  }
  function esc2(t) { return esc(t); }
  function renderList() {
    root.querySelector('.ls').innerHTML = chats.map(function (c) { return '<div class="it' + (cur && cur.id === c.id ? ' on' : '') + '" data-id="' + c.id + '"><span class="tt">' + esc2(c.t) + '</span><span class="rn" data-rename="' + c.id + '" role="button" tabindex="0" title="Ganti nama">⋯</span><span class="x" data-del="' + c.id + '" role="button" tabindex="0" title="Arsipkan">×</span></div>';  }).join('') || '<div class="lt" style="text-transform:none">Belum ada percakapan</div>';
    root.querySelector('h2').textContent = cur ? cur.t : 'Fukoria Assistant';
  }
  async function openChat(c) {
    if (!c) return;
    if (!cur || cur.id !== c.id) { lastVisionImage = ''; lastVisionChatId = ''; }
    if (cloudOK && cloudStore) {
      try { var row = await cloudStore.open(c.id); c.t = String(row.title || c.t); c.m = Array.isArray(row.messages) ? row.messages.map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', text: String(m.text || ''), imageId: m.role === 'user' && /^[0-9a-f-]{36}$/i.test(String(m.imageId || '')) ? String(m.imageId) : null }; }) : []; }
      catch (e) { st.textContent = 'Tidak dapat membuka percakapan: ' + (e && e.message || 'kesalahan'); return; }
    }
    cur = c; hist = c.m || []; await restoreAttachmentUrls(hist); renderHist(); renderList(); if (innerWidth <= 700) setOpen(false);
  }
  function newChat() { cur = null; hist = []; lastVisionImage = ''; lastVisionChatId = ''; renderHist(); renderList(); st.textContent = cloudOK ? 'Percakapan baru. Kirim pesan untuk memulai.' : 'Menunggu koneksi riwayat cloud.'; ta.focus(); if (innerWidth <= 700) setOpen(false); }
  function setOpen(o) { ui.open = o; root.classList.toggle('cl', !o); save(); }
  function bubble(role, html, extra) {
    var d = document.createElement('div'); d.className = 'b ' + (role === 'user' ? 'u' : 'a'); d.innerHTML = html;
    ms.appendChild(d); ms.scrollTop = ms.scrollHeight; return d;
  }
  function addGuide(bub, g) {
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

        // FK_ADD_SONG_LIGHTBOX_V1
        viewport.style.cursor = 'zoom-in';
        viewport.title = 'Klik untuk memperbesar panduan';

        var lightbox = null;
        var lbZoom = 1; // FK_LIGHTBOX_ZOOM_V1
        var placeholder = null;
        var originalFrameStyle = '';

        function closeSongLightbox() {
          if (!lightbox) return;

          window.removeEventListener('resize', fitLargeFrame);
          document.removeEventListener('keydown', closeOnEscape);

          if (placeholder && placeholder.parentNode) {
            placeholder.parentNode.insertBefore(frame, placeholder);
            placeholder.parentNode.removeChild(placeholder);
          }

          frame.setAttribute('style', originalFrameStyle);
          lightbox.remove();
          lightbox = null;
          placeholder = null;
          document.body.style.overflow = '';
          resizeFrame();
        }

        function closeOnEscape(event) {
          if (event.key === 'Escape') closeSongLightbox();
        }

        function fitLargeFrame() {
          if (!lightbox) return;

          var stage = lightbox.querySelector('.fk-song-lightbox-stage');
          var canvas = lightbox.querySelector('.fk-song-lightbox-canvas');
          if (!stage || !canvas) return;

          var scale = Math.min(stage.clientWidth / 1280, stage.clientHeight / 800) * lbZoom;

          canvas.style.width = (1280 * scale) + 'px';
          canvas.style.height = (800 * scale) + 'px';
          frame.style.transform = 'scale(' + scale + ')';
        }

        function openSongLightbox() {
          if (lightbox) return;

          originalFrameStyle = frame.getAttribute('style') || '';
          placeholder = document.createComment('FK_SONG_FRAME_POSITION');
          viewport.insertBefore(placeholder, frame);

          lightbox = document.createElement('div');
          lightbox.setAttribute('role', 'dialog');
          lightbox.setAttribute('aria-modal', 'true');
          lightbox.setAttribute('aria-label', 'Perbesar panduan ' + title);

          lightbox.style.cssText =
            'position:fixed;inset:0;z-index:2147483647;' +
            'background:rgba(0,0,0,.88);display:flex;' +
            'flex-direction:column;align-items:center;' +
            'justify-content:center;padding:16px;box-sizing:border-box;';

          var header = document.createElement('div');
          header.style.cssText =
            'width:min(94vw,1440px);display:flex;' +
            'align-items:center;justify-content:space-between;' +
            'gap:12px;color:white;padding:8px 0;';

          var label = document.createElement('strong');
          label.textContent = title;
          label.style.cssText = 'font-size:16px;';

          var closeButton = document.createElement('button');
          closeButton.type = 'button';
          closeButton.textContent = '×';
          closeButton.setAttribute('aria-label', 'Tutup gambar besar');
          closeButton.style.cssText =
            'border:0;border-radius:9px;background:#e53935;' +
            'color:white;font-size:28px;font-weight:700;' +
            'width:44px;height:44px;cursor:pointer;';

          header.appendChild(label);
          header.appendChild(closeButton);
          lightbox.appendChild(header);

          var stage = document.createElement('div');
          stage.className = 'fk-song-lightbox-stage';
          stage.style.cssText =
            'width:min(94vw,1440px);height:82vh;' +
            'display:flex;cursor:grab;' +
            'overflow:auto;background:#0D1321;border-radius:12px;';

          var canvas = document.createElement('div');
          canvas.className = 'fk-song-lightbox-canvas';
          canvas.style.cssText =
            'position:relative;flex:none;overflow:hidden;margin:auto;';

          frame.style.cssText =
            'position:absolute;left:0;top:0;width:1280px;height:800px;' +
            'border:0;transform-origin:top left;pointer-events:none;' +
            'background:#0D1321;';

          canvas.appendChild(frame);
          stage.appendChild(canvas);
          lightbox.appendChild(stage);
          document.body.appendChild(lightbox);

          document.body.style.overflow = 'hidden';

          closeButton.addEventListener('click', closeSongLightbox);
          lightbox.addEventListener('click', function (event) {
            if (event.target === lightbox) closeSongLightbox();
          });

          window.addEventListener('resize', fitLargeFrame);
          document.addEventListener('keydown', closeOnEscape);

          lbZoom = 1;
stage.addEventListener('wheel', function (ev) {
  ev.preventDefault();
  var box = stage.getBoundingClientRect(), px = ev.clientX - box.left, py = ev.clientY - box.top;
  var cx = stage.scrollLeft + px, cy = stage.scrollTop + py, old = lbZoom;
  lbZoom = Math.max(1, Math.min(4, lbZoom * (ev.deltaY < 0 ? 1.15 : 1 / 1.15)));
  if (lbZoom === old) return;
  fitLargeFrame();
  stage.scrollLeft = cx * (lbZoom / old) - px;
  stage.scrollTop = cy * (lbZoom / old) - py;
}, { passive: false });
stage.addEventListener('dblclick', function () { lbZoom = lbZoom > 1 ? 1 : 2; fitLargeFrame(); });
var dragging = null;
stage.addEventListener('pointerdown', function (ev) { if (ev.button !== 0) return; dragging = { x: ev.clientX, y: ev.clientY, l: stage.scrollLeft, t: stage.scrollTop }; stage.style.cursor = 'grabbing'; try { stage.setPointerCapture(ev.pointerId); } catch (e) {} });
stage.addEventListener('pointermove', function (ev) { if (!dragging) return; stage.scrollLeft = dragging.l - (ev.clientX - dragging.x); stage.scrollTop = dragging.t - (ev.clientY - dragging.y); });
stage.addEventListener('pointerup', function () { dragging = null; stage.style.cursor = 'grab'; });
stage.addEventListener('pointercancel', function () { dragging = null; stage.style.cursor = 'grab'; });
fitLargeFrame();
          closeButton.focus();
        }

        viewport.addEventListener('click', openSongLightbox);

        var presetOpened = false;
var markSeen = 0;

        function resizeFrame() {
          if (lightbox) { fitLargeFrame(); return; } // FK_LIGHTBOX_RESIZE_FIX_V1
          if (!viewport.clientWidth) return;
          var scale = viewport.clientWidth / 1280;
          frame.style.transform = 'scale(' + scale + ')';
          viewport.style.height = Math.max(180, 800 * scale) + 'px';
        }

        function markTarget() {
          try {
            var doc = frame.contentDocument;
            if (!doc) return false;

            if (action === 'open-preset') { selector = 'button[data-fk-preset="1"]'; } // FK_PRESET_MARK_V1

            var target = doc.querySelector(selector);
            if (!target) return false;

            if (action === 'wait-visible') {
              var style = frame.contentWindow.getComputedStyle(target);
              if (style.display === 'none' || style.visibility === 'hidden') return false;
              if (target.getBoundingClientRect().height < 1) return false;
            }

            target.scrollIntoView({ block: 'center', inline: 'center' });
var rect = target.getBoundingClientRect();
var mark = doc.querySelector('[data-fk-mark="song"]');
if (!mark) {
  mark = doc.createElement('div');
  mark.setAttribute('data-fk-mark', 'song');
  mark.style.cssText = 'position:fixed;border:5px solid #FF3B3B;border-radius:12px;box-shadow:0 0 0 4000px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;box-sizing:border-box';
  doc.body.appendChild(mark);
}
mark.style.left = (rect.left - 8) + 'px';
mark.style.top = (rect.top - 8) + 'px';
mark.style.width = (rect.width + 16) + 'px';
mark.style.height = (rect.height + 16) + 'px';
markSeen++;
return markSeen >= 4; // FK_PRESET_BOX_V1
          } catch (err) {
            return false;
          }
        }

        frame.addEventListener('load', function () {
          markSeen = 0;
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
    if (!g.page) return;
    function openGuide() {
      if (inShell) location.hash = 'halaman/' + g.page;
      else location.href = g.page;
    }

    // Halaman asli di dalam iframe, dengan kotak merah di atas sasaran.
    function frameView(onMissing) {
      var wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;width:100%;aspect-ratio:16/10;overflow:hidden;border-radius:8px';
      var fr = document.createElement('iframe');
      fr.title = 'Panduan ' + g.name;
      fr.tabIndex = -1;
      fr.style.cssText = 'position:absolute;left:0;top:0;width:1280px;height:800px;max-width:none;border:0;transform-origin:0 0;pointer-events:none';
      wrap.appendChild(fr);
      function fit() { if (wrap.clientWidth) fr.style.transform = 'scale(' + (wrap.clientWidth / 1280) + ')'; }
      if (window.ResizeObserver) new ResizeObserver(fit).observe(wrap);
      window.addEventListener('resize', fit);

      function target(doc) {
        var found = [];
        if (typeof g.find === 'string') {
          found = [].slice.call(doc.querySelectorAll(g.find));
        } else {
          [].forEach.call(doc.querySelectorAll('h1,h2,h3,h4,h5,button,a,label,summary,span,p,div'), function (el) {
            var copy = el.cloneNode(true);
            [].forEach.call(copy.querySelectorAll('.material-symbols-outlined,.material-symbols-rounded,svg'), function (x) { x.remove(); });
            var text = (copy.textContent || '').replace(/\s+/g, ' ').trim();
            if (text.length < 80 && g.find.test(text)) found.push(el);
          });
        }
        found = found.filter(function (el) { var r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; });
        var el = found.pop();
        return el ? (el.closest('button,a,label,summary') || el) : null;
      }

      fr.addEventListener('load', function () {
        var tries = 0, box = null, scrolled = 0;
        var timer = setInterval(function () {
          tries++;
          try {
            var win = fr.contentWindow, doc = fr.contentDocument, el = target(doc);
            if (el) {
              var r = el.getBoundingClientRect();
              if (scrolled < 3 && (r.top < 120 || r.bottom > 680)) {
                scrolled++;
                win.scrollTo(0, Math.max(0, r.top + win.scrollY - 300));
                r = el.getBoundingClientRect();
              }
              if (!box || !box.isConnected) {
                box = doc.createElement('div');
                box.setAttribute('data-fk-mark', '1');
                box.style.cssText = 'position:fixed;border:5px solid #FF3B3B;border-radius:10px;box-shadow:0 0 0 4000px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;box-sizing:border-box';
                doc.body.appendChild(box);
              }
              box.style.left = (r.left - 8) + 'px';
              box.style.top = (r.top - 8) + 'px';
              box.style.width = (r.width + 16) + 'px';
              box.style.height = (r.height + 16) + 'px';
            }
          } catch (e) {}
          if (tries >= 24) {
            clearInterval(timer);
            if (!box && onMissing) onMissing();
          }
        }, 300);
      });
      fr.src = pageUrl(g.page);
      setTimeout(fit, 0);
      return wrap;
    }

    var card = document.createElement('div');
    card.className = 'gd';
    var view = frameView(function () {
      view.textContent = 'Posisi ' + g.name + ' belum dapat ditandai pada tampilan saat ini.';
      view.style.cssText = 'padding:16px';
    });
    view.style.cursor = 'zoom-in';
    view.setAttribute('role', 'button');
    view.setAttribute('tabindex', '0');
    view.setAttribute('aria-label', 'Perbesar panduan ' + g.name);

    // FK_GUIDE_IMAGE_LIGHTBOX_V1
    function showPreview() {
      var overlay = document.createElement('div');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.94);cursor:zoom-out';
      var holder = document.createElement('div');
      holder.style.cssText = 'width:min(94vw,1280px,134vh)';
      holder.appendChild(frameView());
      var close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'X';
      close.setAttribute('aria-label', 'Tutup panduan');
      close.style.cssText = 'position:absolute;top:12px;right:18px;width:44px;height:44px;border-radius:50%;border:1px solid #888;background:#252525;color:#fff;font-size:18px;cursor:pointer';
      function done() { document.removeEventListener('keydown', key); overlay.remove(); view.focus(); }
      function key(ev) { if (ev.key === 'Escape') { ev.preventDefault(); done(); } }
      overlay.addEventListener('click', done);
      document.addEventListener('keydown', key);
      overlay.appendChild(holder);
      overlay.appendChild(close);
      document.body.appendChild(overlay);
      close.focus();
    }
    view.addEventListener('click', showPreview);
    view.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); showPreview(); }
    });

    var caption = document.createElement('div');
    caption.className = 'cp';
    var label = document.createElement('span');
    label.textContent = 'Tanda merah = ' + g.name + ' (klik untuk memperbesar)';
    var link = document.createElement('button');
    link.type = 'button';
    link.className = 'op';
    link.textContent = 'Buka halamannya';
    link.style.cssText = 'background:none;border:0;cursor:pointer';
    link.addEventListener('click', openGuide);
    caption.appendChild(label);
    caption.appendChild(link);
    card.appendChild(view);
    card.appendChild(caption);
    bub.appendChild(card);
  }

  // FK_PERMANENT_ATTACHMENT_V1
  async function restoreAttachmentUrls(messages) {
    var data = window.FukoriaData;
    if (!data || typeof data.getAssistantAttachmentUrl !== 'function') return;
    for (var i = 0; i < messages.length; i++) {
      var m = messages[i];
      if (m && m.role === 'user' && m.imageId && /^[0-9a-f-]{36}$/i.test(String(m.imageId))) {
        try {
          m.img = await data.getAssistantAttachmentUrl(m.imageId);
        } catch (e) {
          m.img = '';
          m.imageUnavailable = true;
        }
      }
    }
  }

  function attachmentBlob(dataUrl) {
    if (!/^data:image\/jpeg;base64,/i.test(String(dataUrl || ''))) {
      throw new Error('Grafik harus berupa gambar JPEG.');
    }
    var parts = dataUrl.split(',');
    var raw = atob(parts[1]);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: 'image/jpeg' });
  }

  async function attachmentUrlToDataUrl(url) {
    var response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('Lampiran grafik tidak dapat diunduh (' + response.status + ').');
    var blob = await response.blob();
    if (blob.type.toLowerCase() !== 'image/jpeg' || !blob.size || blob.size > 2 * 1024 * 1024) {
      throw new Error('Lampiran tersimpan bukan JPEG valid berukuran maksimal 2 MB.');
    }
    var bytes = new Uint8Array(await blob.arrayBuffer());
    var binary = '';
    for (var offset = 0; offset < bytes.length; offset += 32768) {
      binary += String.fromCharCode.apply(null, bytes.subarray(offset, Math.min(offset + 32768, bytes.length)));
    }
    return 'data:image/jpeg;base64,' + btoa(binary);
  }

  async function uploadAssistantImage(dataUrl) {
    var data = window.FukoriaData;
    if (!data || typeof data.uploadAssistantAttachment !== 'function') {
      throw new Error('Layanan penyimpanan lampiran belum dipasang. Gambar belum dikirim.');
    }
    var blob = attachmentBlob(dataUrl);
    if (!blob.size || blob.size > 2 * 1024 * 1024) {
      throw new Error('Ukuran gambar melebihi batas 2 MB.');
    }
    var result = await data.uploadAssistantAttachment(blob);
    var id = result && (result.id || result.imageId);
    if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) {
      throw new Error('Server tidak mengembalikan ID lampiran yang valid.');
    }
    var url = await data.getAssistantAttachmentUrl(id);
    if (!url) throw new Error('URL gambar tidak berhasil dibuat.');
    return { id: String(id), url: String(url) };
  }
  function renderHist() {
    ms.innerHTML = '';
    if (!hist.length) {
      ms.innerHTML = '<div class="em"><h3>Ada yang bisa dibantu?</h3><div>Tanya apa saja, atau minta aku menunjukkan letak tombol di Fukoria.</div><div class="ch"><span data-q="Dimana tombol Mulai Sesi Fokus?">Letak Mulai Sesi</span><span data-q="Dimana saya menambahkan lagu sendiri?">Tambah lagu</span><span data-q="Beri rekomendasi istirahat singkat untuk mata dan leher.">Istirahat singkat</span></div></div>';
      [].forEach.call(ms.querySelectorAll('[data-q]'), function (c) { c.addEventListener('click', function () { ask(c.getAttribute('data-q')); }); });
      return;
    }
    hist.forEach(function (m) { bubble(m.role === 'user' ? 'user' : 'bot', ((m.img || m.localImg) ? '<img class="at" alt="Grafik" src="' + (m.img || m.localImg) + '">' : '') + md(m.text)); });
  }
  function setBusy(b) { busy = b; sd.classList.toggle('off', b); }
  async function ask(text, img, imageError, fromInsight, internalContext) {
    text = String(text || '').trim();

    var isInsight = fromInsight === true || /^KONTEKS GRAFIK FUKORIA/i.test(text);

    function restoreInsightHandoff() {
      if (!isInsight) return;

      try {
        sessionStorage.setItem('fk_ai_attach', JSON.stringify({
          source: 'insight-chart',
          userText: text,
          prompt: String(internalContext || ''),
          image: img || '',
          imageError: imageError || '',
          at: Date.now()
        }));
      } catch (e) {
        console.warn('[Fukoria] Konteks grafik gagal dipertahankan:', e);
      }
    }

    if (!text) return;

    if (isInsight && !img) {
      st.textContent = 'Analisis Vision tidak dijalankan: ' +
        (imageError || 'gambar grafik tidak tersedia. Kembali ke Insight dan tekan Tanya AI lagi.');
      return;
    }

    if (busy) {
      restoreInsightHandoff();
      return;
    }

    var q = text.toLowerCase();
    var handoffConsumed = false;

    setBusy(true);
    st.textContent = 'Menghubungkan riwayat percakapan...';

    try {
      var ready = await cloudReady;

      if (!ready || !cloudOK || !cloudStore) {
        restoreInsightHandoff();

        st.textContent = 'Pesan belum dikirim. Riwayat Firestore tidak siap: ' +
          (cloudError && cloudError.message ||
            'login terverifikasi dan koneksi diperlukan') +
          (isInsight
            ? '. Konteks grafik dipertahankan. Muat ulang halaman setelah koneksi siap.'
            : '');

        return;
      }

      if (!cur) {
        var made = await cloudStore.create();

        if (!made || !made.id) {
          throw new Error('Firestore tidak mengembalikan ID percakapan.');
        }

        cur = {
          id: made.id,
          t: 'Percakapan baru',
          at: Date.now(),
          m: []
        };

        chats.unshift(cur);
        hist = cur.m;

      } else if (!cur.id) {
        throw new Error('ID percakapan tidak valid.');
      }

      var attachment = null;
      var attachmentWarning = '';

      if (img) {
        st.textContent = 'Menyimpan grafik...';

        try {
          attachment = await uploadAssistantImage(img);

        } catch (uploadError) {
          attachmentWarning =
            'Gambar gagal disimpan ke riwayat permanen, tetapi tetap dikirim langsung untuk dianalisis AI.';

          console.warn(
            '[Fukoria] Upload lampiran gagal; gambar tetap dikirim ke endpoint Vision:',
            uploadError && uploadError.message
          );
        }
      }

      var isFirstMessage = !hist.some(function (m) {
        return m.role === 'user';
      });

      if (isFirstMessage) {
        cur.t = text.replace(/\s+/g, ' ').slice(0, 90);
      }

      var userMessage = {
        role: 'user',
        text: text,
        imageId: attachment ? attachment.id : null,
        img: attachment ? attachment.url : ''
      };

      if (img && !userMessage.img) Object.defineProperty(userMessage, 'localImg', { value: img, enumerable: false }); hist.push(userMessage);
      handoffConsumed = true;

      renderList();

      var userHtml = ((userMessage.img || userMessage.localImg)
        ? '<img class="at" alt="Grafik terlampir" src="' +
          esc(userMessage.img || userMessage.localImg) + '">'
        : '') + md(text);

      bubble('user', userHtml);

      var em = ms.querySelector('.em');
      if (em) em.remove();

      ta.value = '';
      st.textContent = '';
      save();

      // FK_IMAGE_CONTEXT_CURRENT_MESSAGE_ONLY_V1
      // Gambar hanya dikirim untuk pesan yang memang membawa lampiran baru.
      // Pertanyaan lanjutan menggunakan riwayat teks, bukan gambar lama.
      var imageForModel = img || '';

      // FK_REUSE_PREVIOUS_VISION_ATTACHMENT_V1
      // Pertanyaan lanjutan memakai kembali gambar terakhir dalam percakapan ini.
      if (!imageForModel) {
        for (var vi = hist.length - 1; vi >= 0; vi--) {
          var previousImage = hist[vi];

          if (!previousImage || previousImage.role !== 'user') continue;

          if (previousImage.localImg) {
            imageForModel = previousImage.localImg;
            break;
          }

          if (previousImage.img) {
            try {
              imageForModel = /^data:image\/jpeg;base64,/i.test(String(previousImage.img))
                ? previousImage.img
                : await attachmentUrlToDataUrl(previousImage.img);
            } catch (contextError) {
              console.warn(
                '[Fukoria] Gambar percakapan sebelumnya tidak dapat dipulihkan:',
                contextError && contextError.message
              );
            }

            if (imageForModel) break;
          }
        }
      }
      if (/\b(hari apa|tanggal berapa|tanggal hari ini|jam berapa|pukul berapa|hari ini hari)\b/.test(q) && !imageForModel) {
        reply('Sekarang **' + jakarta() + '** (waktu perangkatmu).');
        return;
      }

      var g = !imageForModel && guideFor(q);

      if (g) {
        var guideBubble = bubble('bot', md(g.text));

        hist.push({
          role: 'assistant',
          text: g.text
        });

        save();
        addGuide(guideBubble, g);
        return;
      }

      st.textContent = 'Menunggu jawaban AI...';

      var dots = bubble(
        'bot',
        '<span class="dt"><i></i><i></i><i></i></span>'
      );

      try {
        var tok = await getToken();

        if (!tok) {
          throw new Error(
            'Masuk dulu dengan akun Fukoria yang terverifikasi untuk memakai AI.'
          );
        }

        var msgs = hist.slice(-10).map(function (m) {
          return {
            role: m.role,
            content: m.text
          };
        });

        if (isInsight && internalContext) {
          for (var mi = msgs.length - 1; mi >= 0; mi--) {
            if (msgs[mi].role === 'user') {
              msgs[mi].content +=
                '\n\nKONTEKS INTERNAL GRAFIK (bukan teks pesan pengguna):\n' +
                internalContext;
              break;
            }
          }
        }

        var response = await fetch(API, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + tok
          },
          body: JSON.stringify({
            messages: msgs,
            image: imageForModel || null,
            knowledge: (Array.isArray(window.FukoriaAssistantKnowledge)
              ? window.FukoriaAssistantKnowledge.slice(0, 30).map(function (item) {
                  return {
                    title: String(item.title || '').slice(0, 120),
                    tags: Array.isArray(item.tags)
                      ? item.tags.slice(0, 15).map(function (tag) {
                          return String(tag).slice(0, 60);
                        })
                      : [],
                    answer: String(item.answer || '').slice(0, 1200)
                  };
                }).filter(function (item) {
                  return item.title && item.answer;
                })
              : [])
          })
        });

        var result = await response.json().catch(function () {
          return {};
        });

        if (!response.ok || !result.answer) {
          throw new Error(
            result.error ||
            (response.status === 429
              ? 'Batas permintaan AI tercapai. Tunggu sebentar lalu coba lagi.'
              : 'Layanan AI error (' + response.status + ')')
          );
        }

        dots.remove();

        hist.push({
          role: 'assistant',
          text: result.answer
        });

        save();
        bubble('bot', md(result.answer));

        st.textContent = attachmentWarning || '';

      } catch (e) {
        dots.remove();

        var errorMessage = String(e && e.message || 'kesalahan tidak diketahui');
        if (/failed to fetch|networkerror|fetch failed|load failed/i.test(errorMessage)) {
          errorMessage = 'Browser tidak dapat menjangkau endpoint AI (jaringan, DNS, atau CORS). Periksa koneksi dan konfigurasi Worker.';
        }
        var errorText = 'AI belum dapat menjawab: ' + errorMessage;

        hist.push({
          role: 'assistant',
          text: errorText
        });

        save();

        bubble('bot', '<p>' + esc(errorText) + '</p>');

        st.textContent =
          (img ? 'Vision gagal. Pesan tetap berada di riwayat; kirim pertanyaan baru untuk mencoba lagi.' : 'Pesan tetap berada di riwayat. Kamu dapat melanjutkan percakapan.') +
          (attachmentWarning ? ' ' + attachmentWarning : '');
      }

    } catch (e) {
      if (!handoffConsumed) {
        restoreInsightHandoff();
      }

      st.textContent = 'Pengiriman dibatalkan: ' +
        String(e && e.message || 'kesalahan tidak diketahui');

    } finally {
      setBusy(false);

      if (ta) ta.focus();
    }
  }
  function reply(text) { bubble('bot', md(text)); hist.push({ role: 'assistant', text: text }); save(); }

  function mount() {
    var old = document.getElementById('fk-assistant');
    var host = (old && old.parentElement) || document.querySelector('[data-fk-assistant-mount]') || document.querySelector('main');
    if (!host) return false;
    var s = document.createElement('style'); s.textContent = CSS + PREMIUM_CSS; document.head.appendChild(s);
    root = document.createElement('section'); root.id = 'fka2';
    root.innerHTML = '<div class="sb"><div class="sbh"><div class="nc" data-nw role="tab" tabindex="0">+ Chat baru</div></div><div class="lt">Riwayat</div><div class="ls"></div></div><div class="rs" title="Geser untuk melebarkan"></div>' +
      '<div class="mn"><div class="tp"><div class="tg" data-tg role="tab" tabindex="0" title="Buka/tutup riwayat" aria-label="Buka atau tutup riwayat">☰</div><h2>Fukoria Assistant</h2></div><div class="ms" aria-live="polite"></div>' +
      '<div class="cm"><textarea aria-label="Pesan" placeholder="Tanyakan sesuatu tentang Fukoria atau hal lainnya..."></textarea><div class="sd" role="tab" tabindex="0" aria-label="Kirim" title="Kirim">↑</div></div><div class="st" aria-live="polite"></div></div>';
    function hideOthers() { [].slice.call(host.children).forEach(function (c) { if (c !== root && c.tagName !== 'SCRIPT' && c.tagName !== 'STYLE' && !c.hasAttribute('data-fka2-hid')) { c.style.display = 'none'; c.setAttribute('data-fka2-hid', ''); } }); }
    host.appendChild(root); hideOthers();
    var guard = setInterval(function () { if (!root.isConnected) { host.appendChild(root); hideOthers(); } }, 500); setTimeout(function () { clearInterval(guard); }, 20000);
    new MutationObserver(hideOthers).observe(host, { childList: true });
    ms = root.querySelector('.ms'); ta = root.querySelector('textarea'); sd = root.querySelector('.sd'); st = root.querySelector('.st');
    function fit() { root.style.height = Math.max(420, window.innerHeight - root.getBoundingClientRect().top - 16) + 'px'; }
    fit(); window.addEventListener('resize', fit); setTimeout(fit, 500); setTimeout(fit, 1500);
    KEY = uidKey();
    try { var u0 = JSON.parse(localStorage.getItem('fk_chat2_ui') || '{}'); if (typeof u0.open === 'boolean') ui.open = u0.open; if (u0.w >= 180 && u0.w <= 460) ui.w = u0.w; } catch (e) {}
    root.style.setProperty('--w', ui.w + 'px'); if (innerWidth <= 700) ui.open = false; root.classList.toggle('cl', !ui.open);
    var localChats = [];
    try {
      var d0 = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (Array.isArray(d0)) d0 = { chats: d0.length ? [{ id: 'old', t: 'Percakapan lama', at: 0, m: d0 }] : [], cur: null };
      localChats = (d0 && d0.chats || []).filter(function (c) { return c && c.id && Array.isArray(c.m); });
    } catch (e) { localChats = []; }
    chats = localChats.slice(); cur = null; hist = []; renderHist(); renderList();
    bootCloudHistory(localChats);
    function act(el, fn) { el.addEventListener('click', fn); el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } }); }
    act(sd, function () { ask(ta.value); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value); } });
    ta.addEventListener('input', function () { ta.style.height = '44px'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
    act(root.querySelector('[data-nw]'), newChat);
    act(root.querySelector('[data-tg]'), function () { setOpen(root.classList.contains('cl')); });
    root.querySelector('.ls').addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches('[data-del],[data-rename]')) { e.preventDefault(); e.target.click(); }
    });
    root.querySelector('.ls').addEventListener('click', function (e) {
      var rn = e.target.closest('[data-rename]');
      if (rn) {
        var renameId = rn.getAttribute('data-rename');
        var renameChat = chats.filter(function (c) { return c.id === renameId; })[0];
        if (!renameChat || !cloudOK || !cloudStore) { st.textContent = 'Fitur ganti nama membutuhkan koneksi Firestore.'; return; }
        var nextTitle = window.prompt('Nama percakapan:', renameChat.t || 'Percakapan baru');
        if (nextTitle === null) return;
        cloudStore.rename(renameId, nextTitle).then(function () { renameChat.t = String(nextTitle).trim().slice(0, 90); renderList(); save(); st.textContent = 'Nama percakapan diperbarui.'; }).catch(function (e) { st.textContent = 'Gagal mengganti nama: ' + (e && e.message || 'kesalahan'); });
        return;
      }
      var d = e.target.closest('[data-del]');
      if (d) {
        var id = d.getAttribute('data-del');
        if (!cloudOK || !cloudStore) { st.textContent = 'Tidak dapat mengarsipkan: Firestore belum siap.'; return; }
        d.style.pointerEvents = 'none'; st.textContent = 'Mengarsipkan percakapan...';
        cloudStore.softDelete(id).then(function () {
          chats = chats.filter(function (c) { return c.id !== id; });
          if (cur && cur.id === id) { cur = null; hist = []; renderHist(); }
          renderList(); save(); st.textContent = 'Percakapan diarsipkan. Data tetap tersimpan untuk admin berwenang.';
        }).catch(function (e) { d.style.pointerEvents = ''; st.textContent = 'Gagal mengarsipkan: ' + (e && e.message || 'kesalahan'); });
        return;
      }
      var it = e.target.closest('[data-id]'); if (it) { var c = chats.filter(function (x) { return x.id === it.getAttribute('data-id'); })[0]; if (c) openChat(c); }
    });
    var rs = root.querySelector('.rs');
    rs.addEventListener('pointerdown', function (e) {
      e.preventDefault(); rs.setPointerCapture(e.pointerId); var x0 = e.clientX, w0 = ui.w;
      function mv(ev) { ui.w = Math.max(180, Math.min(460, w0 + ev.clientX - x0)); root.style.setProperty('--w', ui.w + 'px'); }
      function up() { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', up); save(); }
      rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', up);
    });
    // Grafik dari Insight
    try {
      var raw = sessionStorage.getItem('fk_ai_attach'); sessionStorage.removeItem('fk_ai_attach');
      var a = raw && JSON.parse(raw);
      if (a && a.prompt && Date.now() - (a.at || 0) < 600000) {
        var fromInsight = a.source === 'insight-chart' || /^KONTEKS GRAFIK FUKORIA/i.test(a.prompt);
        var visibleText = fromInsight
          ? (a.userText || 'Jelaskan grafik tersebut.')
          : a.prompt;
        setTimeout(function () {
          ask(
            visibleText,
            a.image || '',
            a.imageError || '',
            fromInsight,
            fromInsight ? (a.prompt || '') : ''
          );
        }, 600);
      }
    } catch (e) {}
    return true;
  }
  var tries = 0;
  (function boot() { if (document.getElementById('fk-assistant') || tries > 12) { if (mount()) return; } if (++tries < 30) setTimeout(boot, 250); })();
})();

