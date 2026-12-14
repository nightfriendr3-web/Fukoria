/* Fukoria Assistant: Firestore cloud history, Worker AI, panduan visual tombol, terima grafik dari Insight. */
(function () {
  'use strict';
  if (window.__fkA2) return; window.__fkA2 = true;
  var API = 'https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat';
  var inShell = /app\.html$/.test(location.pathname);
  function pageUrl(f) { return (inShell ? 'halaman/' : '') + f; }

  // ---------- Katalog panduan (hanya elemen yang sudah diverifikasi dari source) ----------
  var GUIDES = [
    { k: /(mulai|start).*(sesi|fokus)|tombol.*(sesi|fokus)/, page: '01-workspace-utama-idle-state.html', find: /Mulai Sesi Fokus/i, sel: 'button', name: 'Mulai Sesi Fokus', text: 'Tombol **Mulai Sesi Fokus** ada di halaman **Home**, di kartu timer. Klik untuk memulai timer.' },
    { k: /(tambah|upload|unggah|masukkan|taruh).*(lagu|musik|mp3|mp4)|tambahkan lagu/, page: '14-pengaturan-soundscape.html', find: /Tambah Preset Baru/i, sel: 'button,section,div', name: 'Tambah Preset Baru', text: 'Buka **Pengaturan > Soundscape**, lalu **Tambah Preset Baru** untuk mengunggah MP3/MP4. Dari Home, bisa juga lewat **Preset > Tambahkan Lagumu**.' },
    { k: /preset|soundscape|suara|musik/, page: '01-workspace-utama-idle-state.html', find: /^\s*music_note\s*Preset/i, sel: 'button', name: 'Preset', text: 'Tombol **Preset** ada di kartu **Soundscape** pada halaman **Home**. Klik untuk melihat daftar suara.' },
    { k: /tema|warna|dark|terang|sepia|forest|gelap/, page: '12-pengaturan-tampilan.html', find: /Tema Warna/i, sel: 'h1,h2,h3', name: 'Tema Warna', text: 'Pilih tema di **Pengaturan > Tampilan > Tema Warna** (Dark, Terang, Sepia, Forest, Otomatis).' },
    { k: /cahaya biru|filter/, page: '12-pengaturan-tampilan.html', find: /Filter Cahaya Biru/i, sel: 'h1,h2,h3', name: 'Filter Cahaya Biru', text: 'Ada di **Pengaturan > Tampilan > Filter Cahaya Biru**. Atur intensitas dan jamnya di situ.' },
    { k: /panduan|peregangan|napas|pernapasan|palming|20-20-20|istirahat/, page: '07-perpustakaan-istirahat-break-library.html', find: /Mulai Panduan/i, sel: 'button,a', name: 'Mulai Panduan', text: 'Buka **Istirahat** di sidebar kiri, pilih aktivitas, lalu klik **Mulai Panduan**.' }
  ];
  function guideFor(q) {
    if (!/(dimana|di mana|letak|lokasi|mana|cara|bagaimana|gimana|tombol|ke mana|kemana)/.test(q)) return null;
    for (var i = 0; i < GUIDES.length; i++) if (GUIDES[i].k.test(q)) return GUIDES[i];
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
    '#fka2 .it .x{opacity:0;color:#E07A6E;padding:0 6px;font-weight:700}#fka2 .it:hover .x{opacity:1}' +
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
    '@media(max-width:700px){#fka2 .sb{position:absolute;z-index:5;top:0;bottom:0;left:0;width:min(82vw,300px)}#fka2.cl .sb{width:0}#fka2 .rs{display:none}}';

  CSS += '#fka2 .msg-row{display:flex;flex-direction:column;gap:4px;max-width:86%;min-width:0}#fka2 .msg-row-user{align-self:flex-end;align-items:flex-end}#fka2 .msg-row-bot{align-self:flex-start;align-items:flex-start}#fka2 .msg-content{max-width:100%;cursor:text;-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}#fka2 .msg-content *{-webkit-user-select:text!important;user-select:text!important}#fka2 .msg-content ::selection{background:rgba(108,142,239,.48);color:#fff}#fka2 .msg-actions{display:flex;align-items:center;gap:4px;opacity:0;visibility:hidden;transform:translateY(-2px);transition:opacity .15s ease,transform .15s ease,visibility .15s}#fka2 .msg-row:hover .msg-actions,#fka2 .msg-row:focus-within .msg-actions{opacity:1;visibility:visible;transform:translateY(0)}#fka2 .msg-copy{display:inline-flex;align-items:center;justify-content:center;width:30px;height:28px;padding:5px;border:0;border-radius:7px;background:transparent;color:#a9bdd9;cursor:pointer}#fka2 .msg-copy:hover{background:#29466f;color:#fff}#fka2 .msg-copy svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}#fka2 .msg-copy:focus-visible{outline:2px solid #8ba9ff;outline-offset:2px}@media(hover:none){#fka2 .msg-actions{opacity:1;visibility:visible;transform:none}}';
  CSS += '#fka2 .ask-fukoria{position:fixed;z-index:100000;display:none;padding:7px 12px;border:1px solid #5579c9;border-radius:9px;background:#182b4a;color:#fff;font-size:12px;font-weight:600;box-shadow:0 5px 20px #0005;cursor:pointer}#fka2 .ask-fukoria.show{display:block}#fka2 .ask-panel{position:fixed;z-index:100001;display:none;width:min(340px,calc(100vw - 24px));padding:12px;border:1px solid #52698d;border-radius:12px;background:#17243a;color:#fff;box-shadow:0 10px 35px #0008}#fka2 .ask-panel.show{display:block}#fka2 .ask-panel-title{font-size:13px;font-weight:700;margin-bottom:8px}#fka2 .ask-selected-preview{font-size:11px;line-height:1.5;color:#bdcbe0;max-height:65px;overflow:auto;padding:7px;background:#0c1729;border-radius:7px;margin-bottom:9px}#fka2 .ask-question{box-sizing:border-box;width:100%;min-height:66px;resize:vertical;padding:9px;border:1px solid #536987;border-radius:8px;background:#0c1729;color:#fff;font:inherit;font-size:13px;outline:none}#fka2 .ask-panel-actions{display:flex;justify-content:flex-end;gap:7px;margin-top:9px}#fka2 .ask-panel-actions button{border:0;border-radius:7px;padding:7px 11px;font-size:12px;cursor:pointer}#fka2 .ask-cancel{background:#33445d;color:#fff}#fka2 .ask-submit{background:#4778d5;color:#fff;font-weight:700}';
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
  function esc2(t) { return esc(t); }
  function renderList() {
    root.querySelector('.ls').innerHTML = chats.map(function (c) { return '<div class="it' + (cur && cur.id === c.id ? ' on' : '') + '" data-id="' + c.id + '"><span class="tt">' + esc2(c.t) + '</span><span class="x" data-del="' + c.id + '" title="Hapus">×</span></div>'; }).join('') || '<div class="lt" style="text-transform:none">Belum ada percakapan</div>';
    root.querySelector('h2').textContent = cur ? cur.t : 'Fukoria Assistant';
  }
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
  function setOpen(o) { ui.open = o; root.classList.toggle('cl', !o); save(); }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      field.style.pointerEvents = 'none';
      document.body.appendChild(field);
      field.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      field.remove();
      if (ok) resolve();
      else reject(new Error('Tidak dapat menyalin pesan.'));
    });
  }

  function copyMessageText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        return legacyCopy(text);
      });
    }
    return legacyCopy(text);
  }

  function bubble(role, html, extra) {
    var row = document.createElement('div');
    row.className = 'msg-row ' + (role === 'user' ? 'msg-row-user' : 'msg-row-bot');

    var content = document.createElement('div');
    content.className = 'b ' + (role === 'user' ? 'u' : 'a') + ' msg-content';
    content.innerHTML = html;

    var actions = document.createElement('div');
    actions.className = 'msg-actions';

    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'msg-copy';
    copy.setAttribute('aria-label', 'Salin pesan');
    copy.setAttribute('title', 'Salin pesan');
    copy.setAttribute('data-tooltip', 'Salin');
    copy.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3"></path></svg>';

    copy.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();

      var text = content.innerText || content.textContent || '';
      copyMessageText(text).then(function () {
        copy.setAttribute('data-tooltip', 'Tersalin');
        copy.setAttribute('title', 'Tersalin');
        setTimeout(function () {
          copy.setAttribute('data-tooltip', 'Salin');
          copy.setAttribute('title', 'Salin pesan');
        }, 1400);
      }).catch(function () {
        copy.setAttribute('data-tooltip', 'Gagal menyalin');
      });
    });

    actions.appendChild(copy);
    row.appendChild(content);
    row.appendChild(actions);
    ms.appendChild(row);
    ms.scrollTop = ms.scrollHeight;

    return content;
  }
  function addGuide(bub, g) {
    var box = document.createElement('div'); box.className = 'gd';
    box.innerHTML = '<div class="fr"><iframe title="Panduan ' + esc(g.name) + '" loading="lazy"></iframe></div><div class="cp"><span>Tanda merah = <b>' + esc(g.name) + '</b></span><span class="op">Buka halamannya ›</span></div>';
    bub.appendChild(box);
    var fr = box.querySelector('iframe'), wrap = box.querySelector('.fr');
    function fit() { fr.style.transform = 'scale(' + (wrap.clientWidth / 1280) + ')'; }
    fit(); window.addEventListener('resize', fit);
    box.querySelector('.op').addEventListener('click', function () { if (inShell) location.hash = 'halaman/' + g.page; else location.href = g.page; });
    fr.addEventListener('load', function () {
      var tries = 0;
      (function mark() {
        try {
          var doc = fr.contentDocument, els = [].slice.call(doc.querySelectorAll(g.sel)).filter(function (e) { return g.find.test((e.textContent || '').replace(/\s+/g, ' ')) && e.offsetWidth; });
          els.sort(function (a, b) { return (a.textContent || '').length - (b.textContent || '').length; });
          var el = els[0];
          if (el) {
            el.style.outline = '4px solid #FF3B3B'; el.style.outlineOffset = '4px'; el.style.boxShadow = '0 0 0 9999px rgba(0,0,0,.35)'; el.style.position = el.style.position || 'relative'; el.style.zIndex = '9999';
            var r = el.getBoundingClientRect(); fr.contentWindow.scrollTo(0, Math.max(0, r.top + fr.contentWindow.scrollY - 220));
          } else if (++tries < 16) setTimeout(mark, 400);
        } catch (e) {}
      })();
    });
    fr.src = pageUrl(g.page);
  }
  function renderHist() {
    ms.innerHTML = '';
    if (!hist.length) {
      ms.innerHTML = '<div class="em"><h3>Ada yang bisa dibantu?</h3><div>Tanya apa saja, atau minta aku menunjukkan letak tombol di Fukoria.</div><div class="ch"><span data-q="Dimana tombol Mulai Sesi Fokus?">Letak Mulai Sesi</span><span data-q="Dimana saya menambahkan lagu sendiri?">Tambah lagu</span><span data-q="Beri rekomendasi istirahat singkat untuk mata dan leher.">Istirahat singkat</span></div></div>';
      [].forEach.call(ms.querySelectorAll('[data-q]'), function (c) { c.addEventListener('click', function () { ask(c.getAttribute('data-q')); }); });
      return;
    }
    hist.forEach(function (m) { bubble(m.role === 'user' ? 'user' : 'bot', (m.img ? '<img class="at" alt="Grafik" src="' + m.img + '">' : '') + md(m.text)); });
  }
  function setBusy(b) { busy = b; sd.classList.toggle('off', b); }
  function ask(text, img) {
    text = String(text || '').trim(); if (!text || busy) return;
    var q = text.toLowerCase();
    if (!cur) {
      st.textContent = 'Menyiapkan percakapan cloudâ€¦';
      return newChat().then(function () { if (cur) ask(text, img); });
    }
    hist.push({ role: 'user', text: text, img: img ? 'x' : undefined });
    save();
    bubble('user', (img ? '<img class="at" alt="Grafik" src="' + img + '">' : '') + md(text));
    hist[hist.length - 1].img = undefined; // gambar tidak disimpan (hemat penyimpanan)
    var em = ms.querySelector('.em'); if (em) em.remove();
    ta.value = ''; st.textContent = '';
    // 1. Jawaban lokal yang pasti benar
    if (/\b(hari apa|tanggal berapa|tanggal hari ini|jam berapa|pukul berapa|hari ini hari)\b/.test(q) && !img) return reply('Sekarang **' + jakarta() + '** (waktu perangkatmu).');
    var g = !img && guideFor(q);
    if (g) { var b = bubble('bot', md(g.text)); hist.push({ role: 'assistant', text: g.text }); save(); addGuide(b, g); return; }
    // 2. Tanya AI lewat Worker
    setBusy(true);
    var dots = bubble('bot', '<span class="dt"><i></i><i></i><i></i></span>');
    getToken().then(function (tok) {
      if (!tok) throw new Error('Masuk dulu dengan akun Fukoria yang terverifikasi untuk memakai AI.');
      var msgs = hist.slice(-10).map(function (m) { return { role: m.role, content: m.text }; });
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ messages: msgs }) });
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.answer) throw new Error(j.error || ('Layanan AI error (' + r.status + ')')); return j.answer; }); })
      .then(function (ans) { dots.remove(); hist.push({ role: 'assistant', text: ans }); save(); bubble('bot', md(ans)); })
      .catch(function (e) { dots.remove(); hist.pop(); save(); bubble('bot', '<p>' + esc(e && e.message || 'AI belum bisa menjawab.') + '</p>'); st.textContent = 'Coba kirim lagi.'; })
      .then(function () { setBusy(false); ta.focus(); });
  }
  function askSelectedText(selectedText, question) {
    selectedText = String(selectedText || '').trim();
    question = String(question || '').trim();

    if (!selectedText || !question || busy) return;

    var prompt = 'Teks yang dipilih pengguna:\n"' +
      selectedText.slice(0, 5000) +
      '"\n\nPertanyaan pengguna tentang teks tersebut:\n' +
      question +
      '\n\nJawab pertanyaan dengan berfokus pada teks yang dipilih. Jangan menganggap isi percakapan lain sebagai konteks. Jika informasi dalam teks tidak cukup, jelaskan batasannya.';

    if (!cur) {
      st.textContent = 'Menyiapkan percakapan cloud…';
      return newChat().then(function () {
        if (cur) askSelectedText(selectedText, question);
      });
    }

    var visibleQuestion = 'Terkait teks: "' +
      selectedText.slice(0, 500) +
      (selectedText.length > 500 ? '…' : '') +
      '"\n\n' + question;

    hist.push({ role: 'user', text: visibleQuestion });
    save();
    bubble('user', md(visibleQuestion));

    setBusy(true);
    var dots = bubble('bot', '<span class="dt"><i></i><i></i><i></i></span>');

    getToken().then(function (tok) {
      if (!tok) throw new Error('Masuk dulu dengan akun Fukoria yang terverifikasi untuk memakai AI.');

      // PENTING: hanya satu pesan user dikirim.
      // Histori chat utama tidak dimasukkan ke payload.
      return fetch(API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + tok
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: prompt }]
        })
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || !j.answer) {
          throw new Error(j.error || ('Layanan AI error (' + r.status + ')'));
        }
        return j.answer;
      });
    }).then(function (answer) {
      dots.remove();
      hist.push({ role: 'assistant', text: answer });
      save();
      bubble('bot', md(answer));
    }).catch(function (e) {
      dots.remove();
      hist.pop();
      save();
      bubble('bot', '<p>' + esc(e && e.message || 'Ask Fukoria belum bisa menjawab.') + '</p>');
      st.textContent = 'Coba kirim lagi.';
    }).then(function () {
      setBusy(false);
      ta.focus();
    });
  }
  function reply(text) { bubble('bot', md(text)); hist.push({ role: 'assistant', text: text }); save(); }

  function mount() {
    var old = document.getElementById('fk-assistant');
    var host = (old && old.parentElement) || document.querySelector('[data-fk-assistant-mount]') || document.querySelector('main');
    if (!host) return false;
    var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    root = document.createElement('section'); root.id = 'fka2';
    root.innerHTML = '<div class="sb"><div class="sbh"><div class="nc" data-nw role="tab" tabindex="0">+ Chat baru</div></div><div class="lt">Riwayat</div><div class="ls"></div></div><div class="rs" title="Geser untuk melebarkan"></div>' +
      '<div class="mn"><div class="tp"><div class="tg" data-tg role="tab" tabindex="0" title="Buka/tutup riwayat" aria-label="Buka atau tutup riwayat">☰</div><h2>Fukoria Assistant</h2></div><div class="ms" aria-live="polite"></div>' +
      '<div class="cm"><textarea aria-label="Pesan" placeholder="Tanyakan sesuatu tentang Fukoria atau hal lainnya..."></textarea><div class="sd" role="tab" tabindex="0" aria-label="Kirim" title="Kirim">↑</div></div><div class="st" aria-live="polite"></div></div>';
    function hideOthers() { [].slice.call(host.children).forEach(function (c) { if (c !== root && c.tagName !== 'SCRIPT' && c.tagName !== 'STYLE' && !c.hasAttribute('data-fka2-hid')) { c.style.display = 'none'; c.setAttribute('data-fka2-hid', ''); } }); }
    host.appendChild(root); hideOthers();
    var guard = setInterval(function () { if (!root.isConnected) { host.appendChild(root); hideOthers(); } }, 500); setTimeout(function () { clearInterval(guard); }, 20000);
    new MutationObserver(hideOthers).observe(host, { childList: true });
    ms = root.querySelector('.ms'); ta = root.querySelector('textarea'); sd = root.querySelector('.sd'); st = root.querySelector('.st');
    var askButton = document.createElement('button');
    askButton.type = 'button';
    askButton.className = 'ask-fukoria';
    askButton.textContent = 'Ask Fukoria';

    var askPanel = document.createElement('div');
    askPanel.className = 'ask-panel';
    askPanel.innerHTML = '<div class="ask-panel-title">Tanyakan teks yang kamu pilih</div><div class="ask-selected-preview"></div><textarea class="ask-question" placeholder="Apa yang ingin kamu tanyakan tentang teks ini?"></textarea><div class="ask-panel-actions"><button type="button" class="ask-cancel">Batal</button><button type="button" class="ask-submit">Kirim</button></div>';

    root.appendChild(askButton);
    root.appendChild(askPanel);

    var selectedForAsk = '';
    var selectionTimer = null;

    function hideAskSelection() {
      askButton.classList.remove('show');
    }

    function showAskSelection() {
      var selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        hideAskSelection();
        return;
      }

      var text = selection.toString().trim();
      if (!text || text.length < 2) {
        hideAskSelection();
        return;
      }

      var node = selection.anchorNode;
      var element = node && (node.nodeType === 1 ? node : node.parentElement);
      var message = element && element.closest('#fka2 .msg-content');

      if (!message || !root.contains(message)) {
        hideAskSelection();
        return;
      }

      var range = selection.getRangeAt(0);
      var rect = range.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) {
        hideAskSelection();
        return;
      }

      selectedForAsk = text.slice(0, 5000);
      askButton.style.left = Math.max(8, Math.min(window.innerWidth - 125, rect.left + rect.width / 2 - 55)) + 'px';
      askButton.style.top = Math.max(8, Math.min(window.innerHeight - 45, rect.bottom + 8)) + 'px';
      askButton.classList.add('show');
    }

    document.addEventListener('selectionchange', function () {
      clearTimeout(selectionTimer);
      selectionTimer = setTimeout(showAskSelection, 100);
    });

    root.addEventListener('mouseup', function () {
      setTimeout(showAskSelection, 30);
    });

    root.addEventListener('keyup', function () {
      setTimeout(showAskSelection, 30);
    });

    askButton.addEventListener('mousedown', function (e) {
      e.preventDefault();
    });

    askButton.addEventListener('click', function () {
      if (!selectedForAsk) return;
      askPanel.querySelector('.ask-selected-preview').textContent = selectedForAsk;
      askPanel.style.left = Math.max(8, Math.min(window.innerWidth - 350, parseFloat(askButton.style.left))) + 'px';
      askPanel.style.top = Math.max(8, Math.min(window.innerHeight - 230, parseFloat(askButton.style.top) + 38)) + 'px';
      askPanel.classList.add('show');
      askButton.classList.remove('show');
      askPanel.querySelector('.ask-question').focus();
    });

    askPanel.querySelector('.ask-cancel').addEventListener('click', function () {
      askPanel.classList.remove('show');
    });

    function submitAskFukoria() {
      var question = askPanel.querySelector('.ask-question').value.trim();
      if (!selectedForAsk || !question || busy) return;
      var selected = selectedForAsk;
      askPanel.classList.remove('show');
      askPanel.querySelector('.ask-question').value = '';
      askSelectedText(selected, question);
    }

    askPanel.querySelector('.ask-submit').addEventListener('click', submitAskFukoria);
    askPanel.querySelector('.ask-question').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitAskFukoria();
      }
      if (e.key === 'Escape') askPanel.classList.remove('show');
    });

    function fit() { root.style.height = Math.max(420, window.innerHeight - root.getBoundingClientRect().top - 16) + 'px'; }
    fit(); window.addEventListener('resize', fit); setTimeout(fit, 500); setTimeout(fit, 1500);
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
    function act(el, fn) { el.addEventListener('click', fn); el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } }); }
    act(sd, function () { ask(ta.value); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value); } });
    ta.addEventListener('input', function () { ta.style.height = '44px'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
    act(root.querySelector('[data-nw]'), newChat);
    act(root.querySelector('[data-tg]'), function () { setOpen(root.classList.contains('cl')); });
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
      if (a && a.prompt && Date.now() - (a.at || 0) < 600000) { setTimeout(function () { ask(a.prompt, a.image || ''); }, 600); }
    } catch (e) {}
    return true;
  }
  var tries = 0;
  (function boot() { if (document.getElementById('fk-assistant') || tries > 12) { if (mount()) return; } if (++tries < 30) setTimeout(boot, 250); })();
})();
