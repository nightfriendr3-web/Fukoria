/* Fukoria Settings Controller — Web + Capacitor Android */
(function () {
  'use strict';
  if (!/08-pengaturan-dan-wellness-guardrails\.html$/i.test(location.pathname)) return;

  var DEFAULTS = {
    guardrails: { dailyLimit: 8, stopMode: 'soft', sunsetEnabled: true, sunsetTime: '21:30', consecutive: '3 sesi beruntun', eyeEnabled: true, eyeInterval: 'Setiap 20 menit', waterEnabled: true, waterInterval: 'Setiap 45 menit', stretchEnabled: true, stretchInterval: 'Setiap 60 menit' },
    adaptive: { enabled: true, focus: 35, break: 5, sensitivity: 'Normal' },
    context: 'Mode Deadline',
    profile: { role: 'Mahasiswa', intent: 'Cegah Burnout' },
    appearance: { theme: 'Dark', blueLight: true, font: 'Normal (16px)', highContrast: false, reduceMotion: false, flowMode: true },
    notifications: { push: true, banner: true, sound: 'Lonceng lembut', tone: 'Halus', quiet: true, quietStart: '22:00', quietEnd: '07:00', daily: true, dailyTime: '08:30' },
    soundscape: { rain: 60, lofi: 40, whiteNoise: 25, autoplay: true, fade: true, stop: 'Stop: Ikuti sesi', selected: 'Nulis Skripsi', presets: [] },
    posture: { enabled: false, reminder: 'Setiap 45 menit', sensitivity: 'Normal', calibratedAt: null },
    motivation: { frequency: '5 hari / minggu', ritual: true, closeTabs: true, gratitude: true },
    demo: false,
    overrideLog: []
  };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function read() {
    try {
      var v = window.FukoriaData ? window.FukoriaData.load('settings', null) : JSON.parse(localStorage.getItem('fk_settings') || 'null');
      return v && typeof v === 'object' ? merge(clone(DEFAULTS), v) : clone(DEFAULTS);
    } catch (_) { return clone(DEFAULTS); }
  }
  function merge(base, extra) {
    Object.keys(extra || {}).forEach(function (k) {
      if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) base[k] = merge(base[k], extra[k]);
      else base[k] = extra[k];
    });
    return base;
  }
  var state = read();
  function persist() {
    try {
      if (window.FukoriaData) window.FukoriaData.save('settings', state);
      else localStorage.setItem('fk_settings', JSON.stringify(state));
      window.dispatchEvent(new CustomEvent('fukoria:settings-changed', { detail: clone(state) }));
    } catch (e) { toast('Pengaturan belum dapat disimpan: ' + e.message); }
  }
  function toast(message) {
    var t = document.getElementById('fk-settings-toast');
    if (!t) { t = document.createElement('div'); t.id = 'fk-settings-toast'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;z-index:99999;bottom:22px;left:50%;transform:translateX(-50%);max-width:90vw;padding:11px 16px;border-radius:12px;background:#172033;color:#fff;border:1px solid #64748b;box-shadow:0 8px 28px #0005;font:14px/1.4 system-ui;display:none;text-align:center'; document.body.appendChild(t); }
    t.textContent = message; t.style.display = 'block'; clearTimeout(t._timer); t._timer = setTimeout(function () { t.style.display = 'none'; }, 3200);
  }
  function panel(id) { return document.getElementById('panel-' + id); }
  function bind(panelId, selector, keys) {
    var root = panel(panelId); if (!root) return;
    var nodes = Array.prototype.slice.call(root.querySelectorAll(selector));
    nodes.forEach(function (el, i) { if (keys[i]) el.setAttribute('data-fk-setting', keys[i]); });
  }
  function bindControls() {
    bind('guardrails', 'input[type="range"]', ['guardrails.dailyLimit']);
    bind('guardrails', 'input[name="stop-mode"]', ['guardrails.stopMode', 'guardrails.stopMode']);
    bind('guardrails', 'input[type="checkbox"]', ['guardrails.sunsetEnabled', 'guardrails.eyeEnabled', 'guardrails.waterEnabled', 'guardrails.stretchEnabled']);
    bind('guardrails', 'select', ['guardrails.sunsetTime', 'guardrails.consecutive', 'guardrails.eyeInterval', 'guardrails.waterInterval', 'guardrails.stretchInterval']);
    bind('adaptif', 'input[type="checkbox"]', ['adaptive.enabled']);
    bind('adaptif', 'input[type="range"]', ['adaptive.focus', 'adaptive.break']);
    bind('tampilan', 'input[type="checkbox"]', ['appearance.blueLight', 'appearance.highContrast', 'appearance.reduceMotion', 'appearance.flowMode']);
    bind('tampilan', 'select', ['appearance.font']);
    bind('notifikasi', 'input[type="checkbox"]', ['notifications.push', 'notifications.banner', 'notifications.quiet', 'notifications.daily']);
    bind('notifikasi', 'input[type="time"]', ['notifications.quietStart', 'notifications.quietEnd', 'notifications.dailyTime']);
    bind('notifikasi', 'select', ['notifications.sound']);
    bind('soundscape', 'input[type="range"]', ['soundscape.rain', 'soundscape.lofi', 'soundscape.whiteNoise']);
    bind('soundscape', 'input[type="checkbox"]', ['soundscape.autoplay', 'soundscape.fade']);
    bind('soundscape', 'select', ['soundscape.stop']);
    bind('posture', 'input[type="checkbox"]', ['posture.enabled']);
    bind('posture', 'select', ['posture.reminder', 'posture.sensitivity']);
    bind('motivasi', 'select', ['motivation.frequency']);
    bind('motivasi', 'input[type="checkbox"]', ['motivation.ritual', 'motivation.closeTabs', 'motivation.gratitude']);
  }
  function getPath(path) { return path.split('.').reduce(function (o, k) { return o && o[k]; }, state); }
  function setPath(path, value) { var parts = path.split('.'), o = state; parts.slice(0, -1).forEach(function (k) { if (!o[k]) o[k] = {}; o = o[k]; }); o[parts[parts.length - 1]] = value; }
  function applyControls() {
    document.querySelectorAll('[data-fk-setting]').forEach(function (el) {
      var v = getPath(el.getAttribute('data-fk-setting'));
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.type === 'radio') el.checked = el.value.toLowerCase().indexOf(String(v).toLowerCase()) >= 0 || (v === 'soft' && /soft/i.test(el.parentElement.textContent)) || (v === 'hard' && /hard/i.test(el.parentElement.textContent));
      else if (v !== undefined && v !== null) el.value = String(v);
    });
    updateRangeLabels(); applyTheme(); applyButtonSelections(); renderCustomPresets();
  }
  function updateRangeLabels() {
    var g = panel('guardrails'), a = panel('adaptif'), s = panel('soundscape');
    var x = g && g.querySelector('input[type=range]'), f = a && a.querySelectorAll('input[type=range]')[0], b = a && a.querySelectorAll('input[type=range]')[1];
    if (x) { var l = document.getElementById('work-limit-label'); if (l) l.textContent = x.value + ' jam'; }
    if (f) { var l1 = document.getElementById('default-focus-label'); if (l1) l1.textContent = f.value + ' menit'; }
    if (b) { var l2 = document.getElementById('default-break-label'); if (l2) l2.textContent = b.value + ' menit'; }
    if (s) s.querySelectorAll('input[type=range]').forEach(function (r) { var label = r.parentElement.querySelector('span.w-10'); if (label) label.textContent = r.value + '%'; });
  }
  function setPressed(buttons, selected) { buttons.forEach(function (b) { var yes = b.getAttribute('data-fk-choice-value') === selected; b.setAttribute('aria-pressed', yes ? 'true' : 'false'); }); }
  function buttonsIn(id) { var p = panel(id); return p ? Array.prototype.slice.call(p.querySelectorAll('button')) : []; }
  function choiceText(button, group) {
    if (group === 'konteks') { var h = button.querySelector('h3'); if (h) return h.textContent.trim(); }
    if (group === 'profil-intent') { var p = button.querySelector('p'); if (p) return p.textContent.trim(); }
    if (group === 'soundscape') { var sp = button.querySelector('span'); if (sp) return sp.textContent.trim(); }
    if (group === 'tampilan') { var spans = button.querySelectorAll('span'); if (spans.length) return spans[spans.length - 1].textContent.trim(); }
    return (button.innerText || button.textContent).trim();
  }
  function applyButtonSelections() {
    var groups = [
      ['adaptif', 'adaptive.sensitivity', ['Santai', 'Normal', 'Ketat'], 'adaptif'],
      ['konteks', 'context', ['Mode Ujian', 'Mode Deadline', 'Mode Santai', 'Mode Recovery'], 'konteks'],
      ['profil', 'profile.role', ['Pelajar', 'Mahasiswa', 'Pekerja Remote', 'Freelancer'], 'profil-role'],
      ['profil', 'profile.intent', ['Fokus Belajar', 'Kurangi Lelah Mata', 'Cegah Burnout'], 'profil-intent'],
      ['tampilan', 'appearance.theme', ['Dark', 'Sepia', 'Forest', 'Terang', 'Otomatis'], 'tampilan'],
      ['notifikasi', 'notifications.tone', ['Halus', 'Tegas'], 'notifikasi'],
      ['soundscape', 'soundscape.selected', ['Nulis Skripsi', 'Coding Malam'], 'soundscape']
    ];
    groups.forEach(function (g) {
      var root = panel(g[0]); if (!root) return;
      var buttons = buttonsIn(g[0]).filter(function (b) { var t = choiceText(b, g[3]); return g[2].indexOf(t) >= 0; });
      buttons.forEach(function (b) { var t = choiceText(b, g[3]); b.setAttribute('data-fk-choice-value', t); b.setAttribute('data-fk-choice-group', g[3]); });
      setPressed(buttons, getPath(g[1]));
    });
  }
  function applyTheme() {
    var theme = state.appearance.theme || 'Dark', body = document.body, root = document.documentElement;
    root.setAttribute('data-fk-theme', theme.toLowerCase()); body.setAttribute('data-fk-theme', theme.toLowerCase());
    body.style.backgroundColor = ''; body.style.color = '';
    if (theme === 'Terang') { body.style.backgroundColor = '#f4f6fa'; body.style.color = '#182235'; }
    if (theme === 'Sepia') { body.style.backgroundColor = '#f1e7d2'; body.style.color = '#493a2b'; }
    if (theme === 'Forest') { body.style.backgroundColor = '#10251e'; body.style.color = '#e0eee5'; }
    if (theme === 'Otomatis' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) { body.style.backgroundColor = '#f4f6fa'; body.style.color = '#182235'; }
    var old = document.getElementById('fk-settings-accessibility'); if (old) old.remove();
    var css = '';
    if (state.appearance.highContrast) css += 'body [class*="text-text-secondary"]{color:inherit!important;opacity:1!important} body [class*="border-text-primary"]{border-color:currentColor!important}';
    if (state.appearance.reduceMotion) css += '*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}';
    if (css) { var st = document.createElement('style'); st.id = 'fk-settings-accessibility'; st.textContent = css; document.head.appendChild(st); }
    var size = state.appearance.font || 'Normal (16px)', px = /14/.test(size) ? '14px' : /18/.test(size) ? '18px' : '16px'; root.style.fontSize = px;
    var filter = document.getElementById('fk-blue-light-overlay');
    var hour = new Date().getHours(); var inNightHours = hour >= 20 || hour < 6; if (state.appearance.blueLight && inNightHours) { if (!filter) { filter = document.createElement('div'); filter.id = 'fk-blue-light-overlay'; filter.style.cssText = 'position:fixed;inset:0;z-index:9990;pointer-events:none;background:rgba(255,150,45,.07)'; document.body.appendChild(filter); } }
    else if (filter) filter.remove();
  }
  function updateGroup(id, path, value) {
    setPath(path, value); var root = panel(id); if (!root) return;
    var group = ({'adaptive.sensitivity':'adaptif','context':'konteks','profile.role':'profil-role','profile.intent':'profil-intent','appearance.theme':'tampilan','notifications.tone':'notifikasi'})[path];
    var buttons = buttonsIn(id).filter(function (b) { return group ? b.getAttribute('data-fk-choice-group') === group : b.getAttribute('data-fk-choice-value') !== null; }); setPressed(buttons, value); persist();
  }
  function byText(root, text) { return Array.prototype.slice.call(root.querySelectorAll('button')).find(function (b) { return (b.innerText || b.textContent).trim() === text; }); }
  function renderCustomPresets() {
    var root = panel('soundscape'); if (!root) return;
    var title = root.querySelector('h2'); var header = title && title.parentElement && title.parentElement.parentElement; var grid = header && header.nextElementSibling; if (!grid || !grid.classList.contains('grid')) return;
    grid.querySelectorAll('[data-fk-custom-preset="1"]').forEach(function (n) { n.remove(); });
    (state.soundscape.presets || []).forEach(function (p) {
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'p-gutter-md rounded-md bg-bg-elevated/50 border border-text-primary/10 text-left flex flex-col gap-1'; btn.setAttribute('data-fk-custom-preset', '1'); btn.setAttribute('data-fk-choice-value', p.name); btn.setAttribute('data-fk-choice-group', 'soundscape');
      var name = document.createElement('span'); name.className = 'font-semibold text-body-md text-text-primary'; name.textContent = p.name;
      var detail = document.createElement('span'); detail.className = 'text-caption-xs text-text-secondary'; detail.textContent = 'Hujan ' + p.rain + '% + Lo-fi ' + p.lofi + '% + White Noise ' + p.whiteNoise + '%'; btn.appendChild(name); btn.appendChild(detail); grid.appendChild(btn); btn.setAttribute('aria-pressed', state.soundscape.selected === p.name ? 'true' : 'false');
    });
  }
  function selectPreset(name, values) {
    state.soundscape.selected = name;
    if (values) { state.soundscape.rain = values.rain; state.soundscape.lofi = values.lofi; state.soundscape.whiteNoise = values.whiteNoise; }
    var p = panel('soundscape'); if (p) ['rain','lofi','whiteNoise'].forEach(function (k, i) { var r = p.querySelectorAll('input[type=range]')[i]; if (r) r.value = state.soundscape[k]; });
    applyControls(); persist(); toast('Preset "' + name + '" dipilih.');
  }
  function showModal(id) { var el = document.getElementById(id); if (el) el.classList.remove('hidden'); }
  function hideModal(id) { var el = document.getElementById(id); if (el) el.classList.add('hidden'); }
  function exportData() {
    var data = { format: 'fukoria-export', version: 1, exportedAt: new Date().toISOString(), appData: {} };
    Object.keys(localStorage).forEach(function (k) { if (/^fk_(day|dur|run|goals|limit|vol|active|tasks|wellness|history|settings|prof_)/.test(k)) { try { data.appData[k] = JSON.parse(localStorage.getItem(k)); } catch (_) {} } });
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'fukoria-data-' + new Date().toISOString().slice(0,10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); toast('Ekspor data berhasil dibuat.');
  }
  function importData(file) {
    if (!file) return; var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result); if (!data || data.format !== 'fukoria-export' || !data.appData || typeof data.appData !== 'object') throw new Error('Format file bukan ekspor Fukoria yang valid.');
        var allowed = /^(fk_(day|dur|run|goals|limit|vol|active|tasks|wellness|history|settings|prof_[a-zA-Z0-9_-]+))$/;
        Object.keys(data.appData).forEach(function (k) { if (allowed.test(k)) { localStorage.setItem(k, JSON.stringify(data.appData[k])); if (window.FukoriaData) window.FukoriaData.save(k.replace(/^fk_/, ''), data.appData[k]); } });
        state = read(); applyControls(); toast('Impor berhasil. Muat ulang halaman untuk menyegarkan seluruh data.');
      } catch (e) { toast('Impor gagal: ' + e.message); }
    }; reader.onerror = function () { toast('File tidak dapat dibaca.'); }; reader.readAsText(file);
  }
  function resetOnboarding() {
    try { localStorage.removeItem('fk_onboarded'); localStorage.removeItem('fk_onboarding_done'); } catch (_) {}
    toast('Status onboarding lokal direset. Membuka onboarding…'); setTimeout(function () { location.href = '20-quick-onboarding-3-langkah.html'; }, 500);
  }
  function deleteAllData() {
    var keep = /^(firebase:|firebaseLocalStorage|fk_guest$|fk_guest_session$)/i;
    var keys = Object.keys(localStorage).filter(function (k) { return /^fk_/.test(k) && !keep.test(k); });
    keys.forEach(function (k) { localStorage.removeItem(k); });
    var auth = window.firebase && firebase.auth ? firebase.auth().currentUser : null;
    var remote = Promise.resolve();
    if (auth && window.firebase && firebase.firestore) {
      var db = firebase.firestore(), ref = db.collection('users').doc(auth.uid);
      remote = ref.collection('appData').get().then(function (snap) {
        var batch = db.batch(); snap.forEach(function (doc) { batch.delete(doc.ref); }); return snap.empty ? Promise.resolve() : batch.commit();
      }).then(function () { return ref.collection('focusSessions').get(); }).then(function (snap) {
        var batch = db.batch(); snap.forEach(function (doc) { batch.delete(doc.ref); }); return snap.empty ? Promise.resolve() : batch.commit();
      });
    }
    remote.then(function () { hideModal('modal-delete'); toast('Data aplikasi lokal' + (auth ? ' dan data cloud' : '') + ' berhasil dihapus. Akun login tetap aktif.'); setTimeout(function () { location.reload(); }, 900); }).catch(function (e) { toast('Data lokal terhapus, tetapi penghapusan cloud gagal: ' + e.message); });
  }
  function override() {
    var modal = document.getElementById('modal-override'), input = modal && modal.querySelector('textarea'), reason = input ? input.value.trim() : '';
    if (reason.length < 5) { toast('Tuliskan alasan minimal 5 karakter.'); if (input) input.focus(); return; }
    state.overrideLog = Array.isArray(state.overrideLog) ? state.overrideLog : []; state.overrideLog.push({ reason: reason, at: new Date().toISOString() });
    state.guardrails.lastOverrideAt = new Date().toISOString(); persist();
    try { var old = JSON.parse(localStorage.getItem('fk_override_log') || '[]'); old.push({ reason: reason, at: new Date().toISOString() }); localStorage.setItem('fk_override_log', JSON.stringify(old.slice(-100))); } catch (_) {}
    hideModal('modal-override'); input.value = ''; toast('Alasan override berhasil dicatat.');
  }
  function savePreset() {
    var modal = document.getElementById('modal-preset'), input = modal && modal.querySelector('input[type=text]'), name = input ? input.value.trim() : '';
    if (!name) { toast('Masukkan nama preset terlebih dahulu.'); if (input) input.focus(); return; }
    var p = { name: name.slice(0,40), rain: Number(state.soundscape.rain), lofi: Number(state.soundscape.lofi), whiteNoise: Number(state.soundscape.whiteNoise) };
    state.soundscape.presets = state.soundscape.presets || []; state.soundscape.presets = state.soundscape.presets.filter(function (x) { return x.name.toLowerCase() !== p.name.toLowerCase(); }); state.soundscape.presets.push(p); state.soundscape.selected = p.name;
    persist(); renderCustomPresets(); hideModal('modal-preset'); input.value = ''; toast('Preset "' + p.name + '" tersimpan.');
  }
  function requestCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Akses kamera tidak tersedia. Gunakan HTTPS atau localhost.'); return; }
    navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then(function (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); }); var status = panel('posture').querySelector('.text-accent-warning, .text-accent-teal'); if (status) { status.textContent = 'Izin kamera diberikan'; status.className = 'text-caption-xs text-accent-teal'; } toast('Izin kamera diberikan. Video tidak direkam atau diunggah.');
    }).catch(function (e) { toast(e.name === 'NotAllowedError' ? 'Izin kamera ditolak di browser.' : 'Kamera tidak dapat diakses: ' + e.message); });
  }
  function calibrate() { state.posture.calibratedAt = new Date().toISOString(); persist(); toast('Kalibrasi awal dicatat. Ini belum menjalankan deteksi postur otomatis.'); }
  function shareSummary() {
    var canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 630;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 1200, 630); grad.addColorStop(0, '#101b31'); grad.addColorStop(1, '#263b5d');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = '#9ec5ff'; ctx.font = 'bold 46px Arial'; ctx.fillText('FUKORIA', 76, 100);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 58px Arial'; ctx.fillText('Fokus sehat, bertumbuh', 76, 220);
    ctx.font = '32px Arial'; ctx.fillStyle = '#d6e2f4';
    ctx.fillText('Batas harian: ' + state.guardrails.dailyLimit + ' jam', 76, 330);
    ctx.fillText('Sesi fokus: ' + state.adaptive.focus + ' menit  |  Jeda: ' + state.adaptive.break + ' menit', 76, 395);
    ctx.fillText('Mode konteks: ' + state.context, 76, 460);
    ctx.font = '24px Arial'; ctx.fillStyle = '#a9bdd9'; ctx.fillText('Dibuat dengan Fukoria • Smart Lifestyle & Digital Wellbeing', 76, 560);
    canvas.toBlob(function (blob) {
      if (!blob) { toast('Gambar ringkasan gagal dibuat.'); return; }
      var file = new File([blob], 'ringkasan-fukoria.png', { type: 'image/png' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) navigator.share({ title: 'Ringkasan Fukoria', files: [file] }).catch(function () {});
      else { var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'ringkasan-fukoria.png'; a.click(); URL.revokeObjectURL(url); toast('Gambar ringkasan berhasil dibuat.'); }
    }, 'image/png');
  }
  function initButtons() {
    var p;
    p = panel('adaptif'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = (b.innerText || b.textContent).trim(); if (['Santai','Normal','Ketat'].indexOf(t) >= 0) b.addEventListener('click', function () { updateGroup('adaptif','adaptive.sensitivity',t); }); if (/Reset ke Default/i.test(t)) b.addEventListener('click', function () { state.adaptive = clone(DEFAULTS.adaptive); state.guardrails = clone(DEFAULTS.guardrails); applyControls(); persist(); toast('Pengaturan sesi dan guardrails dikembalikan ke default.'); }); });
    p = panel('konteks'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = (b.querySelector('h3') || b).textContent.trim(); if (/^Mode /.test(t)) b.addEventListener('click', function () { updateGroup('konteks','context',t); var presets = {'Mode Ujian':[45,5],'Mode Deadline':[35,5],'Mode Santai':[20,10],'Mode Recovery':[20,10]}; var v = presets[t]; if (v) { state.adaptive.focus = v[0]; state.adaptive.break = v[1]; if (t === 'Mode Recovery') state.guardrails.dailyLimit = Math.min(state.guardrails.dailyLimit,6); applyControls(); persist(); } toast(t + ' diterapkan.'); }); });
    p = panel('profil'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = choiceText(b, 'profil-intent'); var roleText = (b.innerText || b.textContent).trim(); if (['Pelajar','Mahasiswa','Pekerja Remote','Freelancer'].indexOf(roleText) >= 0) b.addEventListener('click', function () { updateGroup('profil','profile.role',roleText); }); if (['Fokus Belajar','Kurangi Lelah Mata','Cegah Burnout'].indexOf(t) >= 0) b.addEventListener('click', function () { updateGroup('profil','profile.intent',t); }); });
    p = panel('tampilan'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = (b.innerText || b.textContent).trim(); t = choiceText(b, 'tampilan'); if (['Dark','Sepia','Forest','Terang','Otomatis'].indexOf(t) >= 0) b.addEventListener('click', function () { updateGroup('tampilan','appearance.theme',t); applyTheme(); }); });
    p = panel('notifikasi'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = (b.innerText || b.textContent).trim(); if (['Halus','Tegas'].indexOf(t) >= 0) b.addEventListener('click', function () { updateGroup('notifikasi','notifications.tone',t); }); });
    p = panel('soundscape'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = choiceText(b, 'soundscape'); if (['Nulis Skripsi','Coding Malam'].indexOf(t) >= 0) b.addEventListener('click', function () { var vals = t === 'Nulis Skripsi' ? {rain:60,lofi:0,whiteNoise:25} : {rain:0,lofi:55,whiteNoise:0}; selectPreset(t, vals); }); });
    p = panel('posture'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = (b.innerText || b.textContent).trim(); if (/Minta Izin/i.test(t)) b.addEventListener('click', requestCamera); if (/Kalibrasi/i.test(t)) b.addEventListener('click', calibrate); });
    p = panel('motivasi'); if (p) p.querySelectorAll('button').forEach(function (b) { if (/Bagikan Gambar/i.test(b.textContent)) b.addEventListener('click', shareSummary); });
    p = panel('data'); if (p) p.querySelectorAll('button').forEach(function (b) { var t = (b.innerText || b.textContent).trim(); if (/Aktifkan Mode Demo/i.test(t)) b.addEventListener('click', function () { state.demo = !state.demo; persist(); b.textContent = state.demo ? 'Mode Demo Aktif' : 'Aktifkan Mode Demo'; toast(state.demo ? 'Mode demo ditandai aktif. Data contoh belum dibuat atau dicampur dengan data asli.' : 'Mode demo dinonaktifkan.'); }); if (/Ekspor Data/i.test(t)) b.addEventListener('click', exportData); if (/Impor Data/i.test(t)) b.addEventListener('click', function () { var f = document.getElementById('fk-import-file'); if (!f) { f = document.createElement('input'); f.type = 'file'; f.accept = 'application/json,.json'; f.id = 'fk-import-file'; f.hidden = true; document.body.appendChild(f); f.addEventListener('change', function () { importData(f.files && f.files[0]); f.value = ''; }); } f.click(); }); if (/Reset Onboarding/i.test(t)) b.addEventListener('click', resetOnboarding); });
    var ov = document.querySelector('#modal-override button'); if (ov) { var save = Array.prototype.slice.call(document.querySelectorAll('#modal-override button')).find(function (b) { return /Catat\s*&\s*Buka Kunci/i.test(b.textContent); }); if (save) save.addEventListener('click', override); }
    var del = Array.prototype.slice.call(document.querySelectorAll('#modal-delete button')).find(function (b) { return /Ya, Hapus Permanen/i.test(b.textContent); }); if (del) del.addEventListener('click', deleteAllData);
    var preset = Array.prototype.slice.call(document.querySelectorAll('#modal-preset button')).find(function (b) { return /Simpan Preset/i.test(b.textContent); }); if (preset) preset.addEventListener('click', savePreset);
  }
  function initEvents() {
    document.addEventListener('input', function (e) { var el = e.target; if (!el.matches('[data-fk-setting]')) return; var path = el.getAttribute('data-fk-setting'); if (el.type === 'range' || el.type === 'number') setPath(path, Number(el.value)); else if (el.type !== 'checkbox' && el.type !== 'radio') setPath(path, el.value); updateRangeLabels(); persist(); });
    document.addEventListener('change', function (e) { var el = e.target; if (!el.matches('[data-fk-setting]')) return; var path = el.getAttribute('data-fk-setting'); if (el.type === 'checkbox') setPath(path, el.checked); else if (el.type === 'radio') { var txt = el.parentElement ? el.parentElement.textContent : ''; setPath(path, /Hard Stop/i.test(txt) ? 'hard' : 'soft'); } else if (el.type !== 'range') setPath(path, el.value); persist(); if (path === 'appearance.theme') applyTheme(); if (path === 'notifications.push' && el.checked && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(function (v) { toast(v === 'granted' ? 'Izin notifikasi diberikan.' : 'Izin notifikasi belum diberikan.'); }); });
    document.addEventListener('click', function (e) { var b = e.target.closest('button[data-fk-choice-value]'); if (!b) return; var v = b.getAttribute('data-fk-choice-value'); if (b.hasAttribute('data-fk-custom-preset')) { var p = (state.soundscape.presets || []).find(function (x) { return x.name === v; }); if (p) selectPreset(v,p); } });
  }
  function init() { bindControls(); applyControls(); initEvents(); initButtons(); if (window.FukoriaData && window.FukoriaData.ready) window.FukoriaData.ready.then(function () { state = read(); applyControls(); }, function () {}); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
