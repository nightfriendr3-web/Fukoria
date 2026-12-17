/* Fukoria Assistant v2: UI muat satu layar, riwayat lokal, Worker AI, panduan visual tombol, terima grafik dari Insight. */
(function () {
  'use strict';
  if (window.__fkA2) return; window.__fkA2 = true;
  var API = 'https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat';
  var inShell = /app\.html$/.test(location.pathname);
  function pageUrl(f) { return (inShell ? 'halaman/' : '') + f; }
  var lastVisionImage = '';
  var lastVisionChatId = '';

  // ---------- Katalog panduan (hanya elemen yang sudah diverifikasi dari source) ----------
  var GUIDES = [
    { k: /(mulai|start).*(sesi|fokus)|tombol.*(sesi|fokus)/, page: '01-workspace-utama-idle-state.html', find: /Mulai Sesi Fokus/i, sel: 'button', name: 'Mulai Sesi Fokus', text: 'Tombol **Mulai Sesi Fokus** ada di halaman **Home**, di kartu timer. Klik untuk memulai timer.' },
    { k: /(tambah|upload|unggah|masukkan|taruh).*(lagu|musik|mp3|mp4)|tambahkan lagu/, page: '14-pengaturan-soundscape.html', find: /Tambah Preset Baru/i, sel: 'button,section,div', name: 'Tambah Preset Baru', text: 'Buka **Pengaturan > Soundscape**, lalu **Tambah Preset Baru** untuk mengunggah MP3/MP4. Dari Home, bisa juga lewat **Preset > Tambahkan Lagumu**.' },
    { k: /preset|soundscape|suara|musik/, page: '01-workspace-utama-idle-state.html', find: /^\s*music_note\s*Preset/i, sel: 'button', name: 'Preset', text: 'Tombol **Preset** ada di kartu **Soundscape** pada halaman **Home**. Klik untuk melihat daftar suara.' },
    { k: /tema|warna|dark|terang|sepia|forest|gelap/, page: '12-pengaturan-tampilan.html', find: /Tema Warna/i, sel: 'h1,h2,h3', name: 'Tema Warna', text: 'Pilih tema di **Pengaturan > Tampilan > Tema Warna** (Dark, Terang, Sepia, Forest, Otomatis).' },
    { k: /cahaya biru|filter/, page: '12-pengaturan-tampilan.html', find: /Filter Cahaya Biru/i, sel: 'h1,h2,h3', name: 'Filter Cahaya Biru', text: 'Ada di **Pengaturan > Tampilan > Filter Cahaya Biru**. Atur intensitas dan jamnya di situ.' },
    { k: /panduan|peregangan|napas|pernapasan|palming|20-20-20|istirahat/, page: '04-micro-break-overlay-20-20-20.html', find: /Relaksasi Mata/i, sel: 'h2', name: 'Panduan Istirahat', text: 'Panduan istirahat kini diakses langsung melalui alur **Micro-Break** setelah sesi fokus (seperti Relaksasi Mata 20-20-20 dan Peregangan Leher & Bahu).' }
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
  if (g.page === '01-workspace-utama-idle-state.html') {
    var box = document.createElement('div');
    box.className = 'gd';
    var img = document.createElement('img');
    img.className = 'guide-static-shot';
    img.alt = 'Screenshot Workspace Fukoria dengan penanda panduan';
    img.src = (inShell ? 'aset/' : '../aset/') + 'guide-workspace.png';
    img.style.display = 'block';
    img.style.width = '100%';
    img.style.height = 'auto';
    img.style.border = '3px solid #FF3B3B';
    img.style.borderRadius = '10px';
    img.style.boxSizing = 'border-box';
    img.onerror = function () {
      this.alt = 'Screenshot panduan tidak berhasil dimuat.';
    };
    box.appendChild(img);

    var caption = document.createElement('div');
    caption.className = 'cp';
    caption.innerHTML = '<span>Screenshot Workspace Fukoria</span><span class="op">Buka halamannya ›</span>';
    box.appendChild(caption);
    bub.appendChild(box);

    caption.querySelector('.op').addEventListener('click', function () {
      if (inShell) location.hash = 'halaman/' + g.page;
      else location.href = g.page;
    });
    return;
  }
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
          body: JSON.stringify({ messages: msgs, image: imageForModel || null })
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
