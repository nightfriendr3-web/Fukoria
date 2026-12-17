/* Fukoria Settings Controller & Runtime Policy Engine — Web PC */
(function () {
  'use strict';

  var m = (location.pathname.split('/').pop() || '').match(/^(\d\d)-/);
  var page = m ? parseInt(m[1], 10) : 0;
  var RUNTIME_PAGES = [1, 2, 3];
  var SETTINGS_PAGES = [8, 9, 10, 15, 16, 17];
  if (RUNTIME_PAGES.indexOf(page) < 0 && SETTINGS_PAGES.indexOf(page) < 0) return;

  var CONTEXT_PRESETS = {
    'Mode Ujian': { focus: 45, break: 5, dailyLimit: 9, desc: 'Sesi panjang dengan jeda singkat untuk pendalaman materi ujian.' },
    'Mode Deadline': { focus: 30, break: 7, dailyLimit: 8, desc: 'Peringatan kelelahan lebih ketat agar tidak tumbang mendekati tenggat.' },
    'Mode Santai': { focus: 20, break: 10, dailyLimit: 6, desc: 'Sesi pendek dengan banyak jeda untuk tugas ringan atau membaca santai.' },
    'Mode Recovery': { focus: 15, break: 10, dailyLimit: 4, desc: 'Beban dikurangi otomatis setelah burnout agar ritme pulih perlahan.' }
  };

  var DEFAULTS = {
    guardrails: {
      dailyLimit: 8,
      stopMode: 'soft',
      sunsetEnabled: true,
      sunsetTime: '21:30',
      consecutive: '3 sesi beruntun',
      eyeEnabled: true,
      eyeInterval: 'Setiap 20 menit',
      waterEnabled: true,
      waterInterval: 'Setiap 45 menit',
      stretchEnabled: true,
      stretchInterval: 'Setiap 60 menit'
    },
    adaptive: { enabled: true, focus: 25, break: 5, sensitivity: 'Normal' },
    context: 'Mode Deadline',
    contextSchedule: { enabled: false, mode: 'Mode Ujian', startDate: '', endDate: '' },
    customContexts: [],
    profile: { role: 'Mahasiswa', intent: 'Cegah Burnout' },
    appearance: { theme: 'Dark', blueLight: true, font: 'Normal (16px)', highContrast: false, reduceMotion: false, flowMode: true },
    notifications: { push: true, banner: true, sound: 'Lonceng lembut', tone: 'Halus', quiet: true, quietStart: '22:00', quietEnd: '07:00', daily: true, dailyTime: '08:30' },
    soundscape: { rain: 60, lofi: 40, whiteNoise: 25, autoplay: true, fade: true, stop: 'Stop: Ikuti sesi', selected: 'Nulis Skripsi', presets: [] },
    posture: { enabled: false, sensitivity: 'Sedang', interval: '1 menit', alertType: 'Keduanya', calibratedAt: null, baseline: null },
    motivation: { targetDays: 5, frequency: '5 hari / minggu', ritual: true, ritualTime: '21:00', closeTabs: true, gratitude: true, tidyDesk: false },
    overrideLog: []
  };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function merge(base, extra) {
    Object.keys(extra || {}).forEach(function (k) {
      if (k === 'demo') return; // Drop obsolete Mode Demo key only
      if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
        base[k] = merge(base[k], extra[k]);
      } else {
        base[k] = extra[k];
      }
    });
    return base;
  }

  function storageLoad(key, fallback) {
    try {
      if (window.FukoriaData && window.FukoriaData.load) return window.FukoriaData.load(key, fallback);
      var raw = localStorage.getItem('fk_' + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function storageSave(key, value) {
    if (window.FukoriaData && window.FukoriaData.save) {
      window.FukoriaData.save(key, value);
    } else {
      localStorage.setItem('fk_' + key, JSON.stringify(value));
    }
  }

  function clearLegacyPickKeys() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (/^fg_pick_(8|9|10|15|16|17)_/.test(k)) localStorage.removeItem(k);
      });
    } catch (_) {}
  }

  function todayYMD() {
    var d = new Date();
    var mo = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (mo < 10 ? '0' : '') + mo + '-' + (day < 10 ? '0' : '') + day;
  }

  function dateKeyOf(d) {
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function normalizeDateKey(raw) {
    var p = String(raw || '').split('-');
    if (p.length !== 3) return '';
    return Number(p[0]) + '-' + Number(p[1]) + '-' + Number(p[2]);
  }

  function read() {
    var saved = storageLoad('settings', null);
    var s = saved && typeof saved === 'object' ? merge(clone(DEFAULTS), saved) : clone(DEFAULTS);
    delete s.demo;
    if (!saved || !saved.guardrails || typeof saved.guardrails.dailyLimit !== 'number') {
      var coreLimit = Number(storageLoad('limit', 0));
      if (coreLimit >= 4 && coreLimit <= 12) s.guardrails.dailyLimit = coreLimit;
    }
    if (!saved || !saved.adaptive || typeof saved.adaptive.focus !== 'number') {
      var coreDur = Number(storageLoad('dur', 0));
      if (coreDur >= 15 && coreDur <= 90) s.adaptive.focus = coreDur;
    }
    if (!s.motivation || typeof s.motivation !== 'object') s.motivation = clone(DEFAULTS.motivation);
    if (typeof s.motivation.targetDays !== 'number' || s.motivation.targetDays < 1 || s.motivation.targetDays > 7) {
      var parsedDays = parseInt(String(s.motivation.frequency || '5'), 10);
      s.motivation.targetDays = (parsedDays >= 1 && parsedDays <= 7) ? parsedDays : 5;
    }
    s.motivation.frequency = s.motivation.targetDays + ' hari / minggu';
    if (!Array.isArray(s.customContexts)) s.customContexts = [];
    if (!s.contextSchedule || typeof s.contextSchedule !== 'object') s.contextSchedule = clone(DEFAULTS.contextSchedule);
    if (!Array.isArray(s.overrideLog)) s.overrideLog = [];
    return s;
  }

  var state = read();

  function persist(syncOptions) {
    try {
      delete state.demo;
      storageSave('settings', state);
      if (syncOptions && syncOptions.syncLimit) {
        storageSave('limit', Math.max(4, Math.min(12, Number(state.guardrails.dailyLimit) || 8)));
      }
      if (syncOptions && syncOptions.syncDur) {
        storageSave('dur', Math.max(15, Math.min(90, Number(state.adaptive.focus) || 25)));
      }
      window.dispatchEvent(new CustomEvent('fukoria:settings-changed', { detail: clone(state) }));
    } catch (e) {
      toast('Pengaturan belum dapat disimpan: ' + e.message);
    }
  }

  function toast(message) {
    var t = document.getElementById('fk-settings-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'fk-settings-toast';
      t.setAttribute('role', 'status');
      t.style.cssText = 'position:fixed;z-index:99999;bottom:22px;left:50%;transform:translateX(-50%);max-width:90vw;padding:11px 16px;border-radius:12px;background:#172033;color:#fff;border:1px solid #64748b;box-shadow:0 8px 28px #0005;font:14px/1.4 system-ui;display:none;text-align:center';
      document.body.appendChild(t);
    }
    t.textContent = message;
    t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.style.display = 'none'; }, 3600);
  }

  function getPath(path) {
    return path.split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, state);
  }

  function setPath(path, value) {
    var parts = path.split('.');
    var o = state;
    parts.slice(0, -1).forEach(function (k) {
      if (!o[k] || typeof o[k] !== 'object') o[k] = {};
      o = o[k];
    });
    o[parts[parts.length - 1]] = value;
  }

  function panel(id) { return document.getElementById('panel-' + id); }

  function bind(root, selector, keys) {
    if (!root) return;
    Array.prototype.slice.call(root.querySelectorAll(selector)).forEach(function (el, i) {
      if (keys[i]) el.setAttribute('data-fk-setting', keys[i]);
    });
  }

  function bindPage08() {
    bind(panel('guardrails'), 'input[type="range"]', ['guardrails.dailyLimit']);
    bind(panel('guardrails'), 'input[name="stop-mode"]', ['guardrails.stopMode', 'guardrails.stopMode']);
    bind(panel('guardrails'), 'input[type="checkbox"]', ['guardrails.sunsetEnabled', 'guardrails.eyeEnabled', 'guardrails.waterEnabled', 'guardrails.stretchEnabled']);
    bind(panel('guardrails'), 'select', ['guardrails.sunsetTime', 'guardrails.consecutive', 'guardrails.eyeInterval', 'guardrails.waterInterval', 'guardrails.stretchInterval']);
    bind(panel('adaptif'), 'input[type="checkbox"]', ['adaptive.enabled']);
    bind(panel('adaptif'), 'input[type="range"]', ['adaptive.focus', 'adaptive.break']);
    bind(panel('tampilan'), 'input[type="checkbox"]', ['appearance.blueLight', 'appearance.highContrast', 'appearance.reduceMotion', 'appearance.flowMode']);
    bind(panel('tampilan'), 'select', ['appearance.font']);
    bind(panel('notifikasi'), 'input[type="checkbox"]', ['notifications.push', 'notifications.banner', 'notifications.quiet', 'notifications.daily']);
    bind(panel('notifikasi'), 'input[type="time"]', ['notifications.quietStart', 'notifications.quietEnd', 'notifications.dailyTime']);
    bind(panel('notifikasi'), 'select', ['notifications.sound']);
    bind(panel('soundscape'), 'input[type="range"]', ['soundscape.rain', 'soundscape.lofi', 'soundscape.whiteNoise']);
    bind(panel('soundscape'), 'input[type="checkbox"]', ['soundscape.autoplay', 'soundscape.fade']);
    bind(panel('soundscape'), 'select', ['soundscape.stop']);
    bind(panel('motivasi'), 'select', ['motivation.frequency']);
    bind(panel('motivasi'), 'input[type="checkbox"]', ['motivation.ritual', 'motivation.closeTabs', 'motivation.gratitude']);
  }

  function showModal(id) { var el = document.getElementById(id); if (el) el.classList.remove('hidden'); }
  function hideModal(id) { var el = document.getElementById(id); if (el) el.classList.add('hidden'); }

  // ---------- Context Definitions & Auto Schedule ----------
  function allContextDefinitions() {
    var list = [
      { id: 'Mode Ujian', name: 'Mode Ujian', focus: 45, break: 5, dailyLimit: 9, desc: CONTEXT_PRESETS['Mode Ujian'].desc, icon: 'school', iconBox: 'bg-focus-container text-accent-focus', custom: false },
      { id: 'Mode Deadline', name: 'Mode Deadline', focus: 30, break: 7, dailyLimit: 8, desc: CONTEXT_PRESETS['Mode Deadline'].desc, icon: 'bolt', iconBox: 'bg-warning-container text-accent-warning', custom: false },
      { id: 'Mode Santai', name: 'Mode Santai', focus: 20, break: 10, dailyLimit: 6, desc: CONTEXT_PRESETS['Mode Santai'].desc, icon: 'spa', iconBox: 'bg-break-container text-accent-break', custom: false },
      { id: 'Mode Recovery', name: 'Mode Recovery', focus: 15, break: 10, dailyLimit: 4, desc: CONTEXT_PRESETS['Mode Recovery'].desc, icon: 'healing', iconBox: 'bg-break-container text-accent-teal', custom: false }
    ];
    (state.customContexts || []).forEach(function (c) {
      if (!c || !c.name) return;
      list.push({
        id: c.id || c.name,
        name: c.name,
        focus: Number(c.focus) || 25,
        break: Number(c.break) || 5,
        dailyLimit: Number(c.dailyLimit) || 8,
        desc: c.desc || 'Mode konteks kustom buatan Anda.',
        icon: 'tune',
        iconBox: 'bg-focus-container text-accent-purple',
        custom: true
      });
    });
    return list;
  }

  function applyContextMode(name, showFeedback) {
    var def = allContextDefinitions().find(function (d) { return d.name === name; });
    if (!def) return;
    state.context = def.name;
    state.adaptive.focus = def.focus;
    state.adaptive.break = def.break;
    state.guardrails.dailyLimit = def.dailyLimit;
    persist({ syncDur: true, syncLimit: true });
    renderContextCards();
    if (showFeedback) toast(def.name + ' diterapkan (' + def.focus + ' mnt fokus / ' + def.break + ' mnt jeda).');
  }

  function evaluateContextSchedule() {
    var sch = state.contextSchedule || {};
    if (!sch.enabled || !sch.mode || !sch.startDate || !sch.endDate) return false;
    var today = todayYMD();
    if (today >= sch.startDate && today <= sch.endDate) {
      if (state.context !== sch.mode) {
        applyContextMode(sch.mode, false);
      }
      return true;
    }
    return false;
  }

  // ---------- Runtime Policy Evaluation (Pages 01, 02, 03) ----------
  function parseMinutesFromLabel(label, fallback) {
    var match = String(label || '').match(/(\d+)/);
    return match ? Math.max(1, parseInt(match[1], 10)) : fallback;
  }

  function todayOverrideCount() {
    var todayStr = new Date().toDateString();
    return (state.overrideLog || []).filter(function (item) {
      if (!item || !item.at) return false;
      var d = new Date(item.at);
      return !isNaN(d.getTime()) && d.toDateString() === todayStr;
    }).length;
  }

  function getTodayStats() {
    var d = storageLoad('day', null);
    var tk = dateKeyOf(new Date());
    if (!d || normalizeDateKey(d.date) !== tk) return { date: tk, sessions: 0, focusSec: 0 };
    return { date: tk, sessions: Number(d.sessions) || 0, focusSec: Number(d.focusSec) || 0 };
  }

  function getRuntimePolicy() {
    var g = state.guardrails || DEFAULTS.guardrails;
    var a = state.adaptive || DEFAULTS.adaptive;
    var dayStat = getTodayStats();
    var dailyLimitHours = Math.max(2, Math.min(12, Number(g.dailyLimit) || 8));
    var dailyLimitSec = dailyLimitHours * 3600;
    var activeRun = page === 3 ? storageLoad('run', null) : null;
    var extraElapsed = 0;
    if (activeRun && typeof activeRun.total === 'number') {
      var left = activeRun.paused ? (Number(activeRun.left) || 0) : Math.max(0, ((Number(activeRun.end) || Date.now()) - Date.now()) / 1000);
      var used = Math.max(0, activeRun.total - left);
      extraElapsed = Math.max(0, used - (Number(activeRun.creditedSec) || 0));
    }
    var effectiveFocusSec = dayStat.focusSec + extraElapsed;
    var limitReached = effectiveFocusSec >= dailyLimitSec;
    var now = new Date();
    var nowHHMM = (now.getHours() < 10 ? '0' : '') + now.getHours() + ':' + (now.getMinutes() < 10 ? '0' : '') + now.getMinutes();
    var sunsetReached = !!g.sunsetEnabled && !!g.sunsetTime && nowHHMM >= String(g.sunsetTime);
    var consecutiveLimit = parseMinutesFromLabel(g.consecutive, 3);
    var consecutiveReached = dayStat.sessions > 0 && (dayStat.sessions % consecutiveLimit === 0);
    var overrideCountToday = todayOverrideCount();

    return {
      context: state.context || 'Mode Deadline',
      adaptiveEnabled: a.enabled !== false,
      adaptiveFocus: Math.max(15, Math.min(90, Number(a.focus) || 25)),
      adaptiveBreak: Math.max(3, Math.min(30, Number(a.break) || 5)),
      sensitivity: a.sensitivity || 'Normal',
      dailyLimitHours: dailyLimitHours,
      dailyLimitSec: dailyLimitSec,
      effectiveFocusSec: effectiveFocusSec,
      limitReached: limitReached,
      stopMode: g.stopMode === 'hard' ? 'hard' : 'soft',
      overrideToday: overrideCountToday > 0,
      overrideCountToday: overrideCountToday,
      hardLocked: g.stopMode === 'hard' && limitReached && overrideCountToday === 0,
      sunsetEnabled: !!g.sunsetEnabled,
      sunsetTime: g.sunsetTime || '21:30',
      sunsetReached: sunsetReached,
      consecutiveLimit: consecutiveLimit,
      consecutiveReached: consecutiveReached,
      sessionsToday: dayStat.sessions,
      eyeEnabled: !!g.eyeEnabled,
      eyeIntervalMin: parseMinutesFromLabel(g.eyeInterval, 20),
      waterEnabled: !!g.waterEnabled,
      waterIntervalMin: parseMinutesFromLabel(g.waterInterval, 45),
      stretchEnabled: !!g.stretchEnabled,
      stretchIntervalMin: parseMinutesFromLabel(g.stretchInterval, 60)
    };
  }

  function computeAdaptiveRecommendation() {
    var pol = getRuntimePolicy();
    var focusMin = pol.adaptiveFocus;
    var breakMin = pol.adaptiveBreak;
    if (!pol.adaptiveEnabled) {
      return {
        focusMin: focusMin,
        breakMin: breakMin,
        modeLabel: 'Adaptif OFF (Tetap)',
        context: pol.context,
        usedCheckin: false
      };
    }

    var eBtn = document.querySelector('[data-fk-choice="energy"][aria-pressed="true"]');
    var dBtn = document.querySelector('[data-fk-choice="difficulty"][aria-pressed="true"]');
    var energy = eBtn ? Number(eBtn.getAttribute('data-fk-value')) : null;
    var difficulty = dBtn ? Number(dBtn.getAttribute('data-fk-value')) : null;

    if (!energy && !difficulty) {
      return {
        focusMin: focusMin,
        breakMin: breakMin,
        modeLabel: 'Adaptif ON (' + pol.sensitivity + ')',
        context: pol.context,
        usedCheckin: false
      };
    }

    var sensMap = {
      'Santai': [45, 30, 20],
      'Normal': [40, 25, 15],
      'Ketat': [35, 20, 15]
    };
    var bands = sensMap[pol.sensitivity] || sensMap.Normal;
    var e = energy || 3;
    var d = difficulty || 2;
    var computed = bands[1];
    if (e <= 2) {
      computed = bands[2];
    } else if (e >= 4) {
      computed = bands[0];
    } else {
      computed = bands[1];
    }

    if (d === 3 && e <= 3) computed = Math.max(15, computed - 5);
    if (d === 1 && e >= 4 && pol.sensitivity !== 'Ketat') computed = Math.min(60, computed + 5);
    if (pol.context === 'Mode Recovery') computed = Math.min(computed, 20);
    if (pol.context === 'Mode Ujian' && e >= 4 && pol.adaptiveFocus >= 45) computed = Math.max(computed, 45);
    if (pol.limitReached && pol.stopMode === 'soft') computed = Math.min(computed, 15);

    var recBreak = breakMin;
    if (e <= 2) recBreak = Math.min(15, breakMin + 2);

    return {
      focusMin: computed,
      breakMin: recBreak,
      modeLabel: 'Adaptif ON (' + pol.sensitivity + ')',
      context: pol.context,
      usedCheckin: true
    };
  }

  function updateCheckinRecommendation() {
    if (page !== 2) return;
    var rec = computeAdaptiveRecommendation();
    var el = document.querySelector('[data-fk="reco"]');
    if (el) {
      el.textContent = 'Rekomendasi: ' + rec.focusMin + ' mnt fokus / ' + rec.breakMin + ' mnt jeda (' + rec.context + ' · ' + rec.modeLabel + ')';
    }
    var sub = document.querySelector('[data-fk="reco-sub"]');
    if (sub) {
      sub.textContent = rec.usedCheckin
        ? 'Durasi disesuaikan dari energi & beban tugas saat ini.'
        : 'Pilih level energi atau beban tugas untuk kalibrasi otomatis.';
    }
    return rec;
  }

  function getSessionFocusMinutes() {
    if (page === 2) {
      var rec = computeAdaptiveRecommendation();
      storageSave('dur', rec.focusMin);
      return rec.focusMin;
    }
    return getRuntimePolicy().adaptiveFocus;
  }

  function recordRuntimeOverride(reason) {
    state.overrideLog = Array.isArray(state.overrideLog) ? state.overrideLog : [];
    state.overrideLog.push({ reason: reason, at: new Date().toISOString() });
    state.guardrails.lastOverrideAt = new Date().toISOString();
    persist();
    try {
      var old = JSON.parse(localStorage.getItem('fk_override_log') || '[]');
      old.push({ reason: reason, at: new Date().toISOString() });
      localStorage.setItem('fk_override_log', JSON.stringify(old.slice(-100)));
    } catch (_) {}
  }

  function openRuntimeOverrideModal(onSuccess) {
    var modal = document.getElementById('fk-runtime-override-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'fk-runtime-override-modal';
      modal.className = 'fixed inset-0 z-50 bg-bg-primary/80 backdrop-blur-lg flex items-center justify-center p-gutter-md';
      modal.innerHTML =
        '<div class="w-full max-w-md bg-bg-surface border border-accent-warning/50 rounded-xl p-gutter-lg flex flex-col gap-gutter-md shadow-2xl">' +
          '<div class="flex items-center justify-between">' +
            '<h3 class="font-headline text-headline-md text-text-primary">Hard Stop Guardrail Aktif</h3>' +
            '<button id="fk-rt-ov-close" type="button" aria-label="Tutup" class="text-text-secondary hover:text-text-primary"><span class="material-symbols-outlined">close</span></button>' +
          '</div>' +
          '<p id="fk-rt-ov-desc" class="text-label-lg text-text-secondary"></p>' +
          '<textarea id="fk-rt-ov-reason" rows="3" placeholder="Tuliskan alasan darurat (minimal 5 karakter)..." class="w-full rounded-md bg-bg-primary border border-border-subtle text-text-primary text-body-md p-gutter-sm"></textarea>' +
          '<div class="flex flex-wrap justify-end gap-gutter-sm">' +
            '<button id="fk-rt-ov-cancel" type="button" class="min-h-[44px] px-gutter-md rounded-md bg-bg-elevated text-text-primary text-label-lg">Berhenti Hari Ini</button>' +
            '<button id="fk-rt-ov-confirm" type="button" class="min-h-[44px] px-gutter-md rounded-md bg-warning-container border border-accent-warning/50 text-on-warning-container text-label-lg">Catat &amp; Buka Kunci</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
    }
    var pol = getRuntimePolicy();
    var desc = document.getElementById('fk-rt-ov-desc');
    var input = document.getElementById('fk-rt-ov-reason');
    if (desc) {
      desc.textContent = 'Batas harian ' + pol.dailyLimitHours + ' jam telah tercapai dalam mode Hard Stop. Catat alasan Override Darurat untuk membuka kunci sesi hari ini.';
    }
    if (input) input.value = '';
    modal.classList.remove('hidden');

    var closeFn = function () { modal.classList.add('hidden'); };
    document.getElementById('fk-rt-ov-close').onclick = closeFn;
    document.getElementById('fk-rt-ov-cancel').onclick = closeFn;
    document.getElementById('fk-rt-ov-confirm').onclick = function () {
      var reason = input ? input.value.trim() : '';
      if (reason.length < 5) {
        toast('Tuliskan alasan override minimal 5 karakter.');
        if (input) input.focus();
        return;
      }
      recordRuntimeOverride(reason);
      modal.classList.add('hidden');
      renderHomePolicyBanner();
      toast('Override Darurat dicatat. Sesi dibuka untuk hari ini.');
      if (typeof onSuccess === 'function') onSuccess();
    };
    if (input) input.focus();
  }

  function canStartSession(sourcePage) {
    var pol = getRuntimePolicy();
    if (pol.hardLocked) {
      openRuntimeOverrideModal(function () {
        var btn = sourcePage === 2
          ? document.querySelector('footer button')
          : Array.prototype.slice.call(document.querySelectorAll('button')).find(function (b) { return /mulai sesi fokus/i.test(b.textContent || ''); });
        if (btn) btn.click();
      });
      return false;
    }
    if (pol.limitReached && pol.stopMode === 'soft') {
      toast('Soft Stop: Batas harian ' + pol.dailyLimitHours + ' jam tercapai. Pertimbangkan beristirahat.');
    } else if (pol.sunsetReached) {
      toast('Digital Sunset (' + pol.sunsetTime + '): sudah melewati jam malam digital Anda.');
    } else if (pol.consecutiveReached) {
      toast('Pengingat Sesi Beruntun: ' + pol.sessionsToday + ' sesi selesai — disarankan jeda panjang 15 menit.');
    }
    return true;
  }

  function renderHomePolicyBanner() {
    if (page !== 1) return;
    var pol = getRuntimePolicy();
    var targetBtn = Array.prototype.slice.call(document.querySelectorAll('button')).find(function (b) {
      return /mulai sesi fokus/i.test(b.textContent || '');
    });
    if (!targetBtn || !targetBtn.parentElement) return;
    var banner = document.getElementById('fk-runtime-policy-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'fk-runtime-policy-banner';
      banner.className = 'w-full max-w-xl mx-auto px-4 py-2.5 rounded-lg border text-label-sm flex flex-wrap items-center justify-center gap-2';
      targetBtn.parentElement.insertBefore(banner, targetBtn);
    }

    var notes = [pol.context, 'Batas ' + pol.dailyLimitHours + ' jam (' + (pol.stopMode === 'hard' ? 'Hard Stop' : 'Soft Stop') + ')', pol.adaptiveEnabled ? ('Adaptif ' + pol.sensitivity) : 'Timer Tetap'];
    if (pol.hardLocked) {
      banner.className = 'w-full max-w-xl mx-auto px-4 py-2.5 rounded-lg border border-accent-danger/50 bg-danger-container/40 text-on-danger-container text-label-sm flex flex-wrap items-center justify-center gap-2';
      banner.textContent = 'Hard Stop aktif: batas ' + pol.dailyLimitHours + ' jam tercapai. Klik Mulai Sesi Fokus untuk Override Darurat.';
    } else if (pol.limitReached && pol.stopMode === 'soft') {
      banner.className = 'w-full max-w-xl mx-auto px-4 py-2.5 rounded-lg border border-accent-warning/50 bg-warning-container/40 text-on-warning-container text-label-sm flex flex-wrap items-center justify-center gap-2';
      banner.textContent = 'Soft Stop: batas ' + pol.dailyLimitHours + ' jam tercapai (' + notes.join(' · ') + ').';
    } else if (pol.sunsetReached) {
      banner.className = 'w-full max-w-xl mx-auto px-4 py-2.5 rounded-lg border border-accent-warning/40 bg-warning-container/30 text-on-warning-container text-label-sm flex flex-wrap items-center justify-center gap-2';
      banner.textContent = 'Digital Sunset (' + pol.sunsetTime + ') aktif · ' + notes.join(' · ');
    } else if (pol.overrideToday) {
      banner.className = 'w-full max-w-xl mx-auto px-4 py-2.5 rounded-lg border border-accent-teal/40 bg-break-container/30 text-on-break-container text-label-sm flex flex-wrap items-center justify-center gap-2';
      banner.textContent = 'Override aktif hari ini · ' + notes.join(' · ');
    } else {
      banner.className = 'w-full max-w-xl mx-auto px-4 py-2.5 rounded-lg border border-text-primary/10 bg-bg-surface/60 text-text-secondary text-label-sm flex flex-wrap items-center justify-center gap-2';
      banner.textContent = notes.join(' · ');
    }
  }

  function startFocusGuardrailMonitor() {
    if (page !== 3) return;
    if (window.parent === window && /^https?:$/.test(location.protocol) && !/daftar-layar\.html/.test(document.referrer || '')) {
      return; // Tunggu iframe app.html agar toast dan sessionStorage tidak terpakai sebelum redirect
    }
    var header = document.querySelector('header');
    if (header && !document.getElementById('fk-focus-guardrail-pill')) {
      var pill = document.createElement('span');
      pill.id = 'fk-focus-guardrail-pill';
      pill.className = 'hidden md:inline-flex items-center px-3 py-1 rounded-full bg-bg-surface/70 border border-text-primary/10 text-caption-xs text-text-secondary';
      header.insertBefore(pill, header.children[1] || null);
    }

    var check = function () {
      var pol = getRuntimePolicy();
      var r = storageLoad('run', null);
      if (!r || typeof r.total !== 'number') return;
      var left = r.paused ? (Number(r.left) || 0) : Math.max(0, ((Number(r.end) || Date.now()) - Date.now()) / 1000);
      var elapsedSec = Math.max(0, Math.round(r.total - left));
      var sessionKeyPrefix = 'fk_rt_rem_' + (r.startedAt || 'cur') + '_';

      var pill = document.getElementById('fk-focus-guardrail-pill');
      if (pill) {
        pill.textContent = pol.context + ' · Batas ' + pol.dailyLimitHours + 'j · Jeda ' + pol.adaptiveBreak + 'm';
      }

      var notifyOnce = function (tag, msg) {
        try {
          if (sessionStorage.getItem(sessionKeyPrefix + tag) === '1') return;
          sessionStorage.setItem(sessionKeyPrefix + tag, '1');
        } catch (_) {}
        toast(msg);
      };

      if (pol.sunsetEnabled && pol.sunsetReached) {
        notifyOnce('sunset', 'Digital Sunset (' + pol.sunsetTime + '): pertimbangkan menyelesaikan pekerjaan hari ini.');
      }
      if (pol.consecutiveReached) {
        notifyOnce('consec', 'Sudah ' + pol.sessionsToday + ' sesi hari ini — siapkan jeda panjang 15 menit setelah sesi ini.');
      }
      if (pol.limitReached) {
        notifyOnce('limit', (pol.stopMode === 'hard' ? 'Hard Stop: ' : 'Soft Stop: ') + 'Batas kerja harian ' + pol.dailyLimitHours + ' jam tercapai.');
      }
      if (pol.eyeEnabled && elapsedSec >= pol.eyeIntervalMin * 60) {
        var eyeStep = Math.floor(elapsedSec / (pol.eyeIntervalMin * 60));
        notifyOnce('eye_' + eyeStep, 'Pengingat Mata 20-20-20 (' + pol.eyeIntervalMin + ' mnt): lihat objek jauh 20 detik.');
      }
      if (pol.waterEnabled && elapsedSec >= pol.waterIntervalMin * 60) {
        var waterStep = Math.floor(elapsedSec / (pol.waterIntervalMin * 60));
        notifyOnce('water_' + waterStep, 'Pengingat Hidrasi (' + pol.waterIntervalMin + ' mnt): luangkan waktu minum air.');
      }
      if (pol.stretchEnabled && elapsedSec >= pol.stretchIntervalMin * 60) {
        var stretchStep = Math.floor(elapsedSec / (pol.stretchIntervalMin * 60));
        notifyOnce('stretch_' + stretchStep, 'Pengingat Peregangan (' + pol.stretchIntervalMin + ' mnt): lemaskan bahu dan leher.');
      }
    };

    check();
    setInterval(check, 5000);
  }

  // ---------- Date / Real History Helpers (shared by 08, 10, 16) ----------
  function computeRealMetrics() {
    var hist = storageLoad('history', []);
    if (!Array.isArray(hist)) hist = [];
    var dayStat = storageLoad('day', null);
    var wellness = storageLoad('wellness', null);
    if (!wellness || typeof wellness !== 'object') wellness = { checkins: [], breaks: [] };
    var breaks = Array.isArray(wellness.breaks) ? wellness.breaks : [];

    var byDate = {};
    hist.forEach(function (r) {
      if (!r || !r.date) return;
      var k = normalizeDateKey(r.date);
      if (!k) return;
      if (!byDate[k]) byDate[k] = { sec: 0, sessions: 0 };
      byDate[k].sec += Number(r.focusSec) || 0;
      byDate[k].sessions += Number(r.sessions) || 0;
    });
    var todayK = dateKeyOf(new Date());
    if (dayStat && normalizeDateKey(dayStat.date) === todayK && (Number(dayStat.sessions) || Number(dayStat.focusSec))) {
      if (!byDate[todayK]) byDate[todayK] = { sec: 0, sessions: 0 };
      byDate[todayK].sec = Math.max(byDate[todayK].sec, Number(dayStat.focusSec) || 0);
      byDate[todayK].sessions = Math.max(byDate[todayK].sessions, Number(dayStat.sessions) || 0);
    }

    var now = new Date();
    var mondayOffset = (now.getDay() + 6) % 7;
    var monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
    var weekFocusSec = 0;
    var weekUnderLimitDays = 0;
    var weekDaysActive = [false, false, false, false, false, false, false];
    var dailyLimitSec = Math.max(1, Number(state.guardrails.dailyLimit) || 8) * 3600;
    var weekDateKeys = {};

    for (var i = 0; i < 7; i++) {
      var d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      var k = dateKeyOf(d);
      weekDateKeys[k] = true;
      var entry = byDate[k];
      if (entry && (entry.sec > 0 || entry.sessions > 0)) {
        weekDaysActive[i] = true;
        weekFocusSec += entry.sec;
        if (entry.sec <= dailyLimitSec) weekUnderLimitDays++;
      }
    }

    var streak = 0;
    for (var back = 0; back < 60; back++) {
      var checkDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
      var ck = dateKeyOf(checkDate);
      var item = byDate[ck];
      if (item && (item.sec > 0 || item.sessions > 0)) {
        streak++;
      } else if (back === 0) {
        continue;
      } else {
        break;
      }
    }

    var weekBreaksTotal = 0;
    var weekBreaksDone = 0;
    var totalBreaksDone = 0;
    breaks.forEach(function (b) {
      if (!b) return;
      if (b.completed) totalBreaksDone++;
      var bk = normalizeDateKey(b.date);
      if (bk && weekDateKeys[bk]) {
        weekBreaksTotal++;
        if (b.completed) weekBreaksDone++;
      }
    });

    var compliancePct = weekBreaksTotal ? Math.round((weekBreaksDone / weekBreaksTotal) * 100) : null;
    return {
      streak: streak,
      weekDaysActive: weekDaysActive,
      weekFocusSec: weekFocusSec,
      weekFocusHours: Math.round((weekFocusSec / 3600) * 10) / 10,
      weekUnderLimitDays: weekUnderLimitDays,
      totalBreaksDone: totalBreaksDone,
      weekBreaksDone: weekBreaksDone,
      weekBreaksTotal: weekBreaksTotal,
      compliancePct: compliancePct
    };
  }

  // ---------- Styling & UI Sync Helpers (Pages 08, 09, 10, 16, 17) ----------
  function updateStopModeUI() {
    var root = page === 8 ? panel('guardrails') : null;
    if (!root) return;
    var radios = root.querySelectorAll('input[name="stop-mode"]');
    radios.forEach(function (r) {
      var label = r.closest('label');
      var isHard = /Hard Stop/i.test(label ? label.textContent : '');
      var active = (state.guardrails.stopMode === 'hard' && isHard) || (state.guardrails.stopMode !== 'hard' && !isHard);
      r.checked = active;
      if (!label) return;
      label.classList.remove('bg-focus-container/60', 'border-accent-focus/40', 'bg-warning-container/40', 'border-accent-warning/50', 'bg-bg-elevated/40', 'border-text-primary/10');
      if (active) {
        if (isHard) label.classList.add('bg-warning-container/40', 'border-accent-warning/50');
        else label.classList.add('bg-focus-container/60', 'border-accent-focus/40');
      } else {
        label.classList.add('bg-bg-elevated/40', 'border-text-primary/10');
      }
    });
  }

  function updateGuardrailSubcontrols() {
    var root = page === 8 ? panel('guardrails') : null;
    if (!root) return;
    var pairs = [
      ['guardrails.sunsetEnabled', 'guardrails.sunsetTime'],
      ['guardrails.eyeEnabled', 'guardrails.eyeInterval'],
      ['guardrails.waterEnabled', 'guardrails.waterInterval'],
      ['guardrails.stretchEnabled', 'guardrails.stretchInterval']
    ];
    pairs.forEach(function (pair) {
      var sel = root.querySelector('[data-fk-setting="' + pair[1] + '"]');
      if (!sel) return;
      var enabled = !!getPath(pair[0]);
      sel.disabled = !enabled;
      sel.style.opacity = enabled ? '1' : '0.45';
    });
    var logStatus = document.getElementById('fk-override-status');
    if (logStatus) {
      var count = Array.isArray(state.overrideLog) ? state.overrideLog.length : 0;
      logStatus.textContent = count > 0 ? ('Riwayat override tercatat: ' + count + ' kali') : 'Belum ada riwayat override tercatat.';
    }
  }

  function setButtonChoiceClasses(btn, active) {
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.classList.remove(
      'bg-focus-container', 'border-accent-focus', 'text-on-focus-container',
      'bg-bg-elevated/50', 'border-text-primary/10', 'text-text-secondary'
    );
    if (active) {
      btn.classList.add('bg-focus-container', 'border-accent-focus', 'text-on-focus-container');
    } else {
      btn.classList.add('bg-bg-elevated/50', 'border-text-primary/10', 'text-text-secondary');
    }
  }

  function updateAdaptivePreviewAndSim() {
    var sens = state.adaptive.sensitivity || 'Normal';
    var enabled = !!state.adaptive.enabled;
    var brk = Number(state.adaptive.break) || 5;
    var focus = Number(state.adaptive.focus) || 25;

    var rowsBySens = {
      'Santai': [45, 30, 20],
      'Normal': [40, 25, 15],
      'Ketat': [35, 20, 15]
    };
    var rowVals = rowsBySens[sens] || rowsBySens.Normal;

    if (page === 9) {
      var statusEl = document.getElementById('fk-adaptif-status');
      var pillEl = document.getElementById('fk-adaptif-pill');
      if (statusEl) statusEl.textContent = enabled ? 'ON' : 'OFF';
      if (pillEl) {
        pillEl.classList.remove('bg-focus-container', 'border-accent-focus/40', 'bg-bg-elevated/70', 'border-text-primary/15');
        pillEl.classList.add(enabled ? 'bg-focus-container' : 'bg-bg-elevated/70', enabled ? 'border-accent-focus/40' : 'border-text-primary/15');
      }
      var previewBody = document.getElementById('fk-adaptif-preview-body');
      if (previewBody) {
        var trs = previewBody.querySelectorAll('tr');
        if (trs.length === 3) {
          var labels = enabled
            ? [
                [rowVals[0] + ' mnt', 'Jeda ' + brk + ' mnt peregangan tubuh'],
                [rowVals[1] + ' mnt', 'Jeda ' + brk + ' mnt'],
                [rowVals[2] + ' mnt', 'Jeda ' + Math.min(15, brk + 2) + ' mnt istirahat mata 20-20-20']
              ]
            : [
                [focus + ' mnt (tetap)', 'Jeda ' + brk + ' mnt (Adaptif nonaktif)'],
                [focus + ' mnt (tetap)', 'Jeda ' + brk + ' mnt (Adaptif nonaktif)'],
                [focus + ' mnt (tetap)', 'Jeda ' + brk + ' mnt (Adaptif nonaktif)']
              ];
          labels.forEach(function (cols, idx) {
            var tds = trs[idx].querySelectorAll('td');
            if (tds[1]) tds[1].textContent = cols[0];
            if (tds[2]) tds[2].textContent = cols[1];
          });
        }
      }
      calcSim09();
    }

    if (page === 8) {
      var p8ToggleText = document.getElementById('fk-p8-adaptif-status');
      if (p8ToggleText) p8ToggleText.textContent = enabled ? 'Adaptif ON' : 'Adaptif OFF';
    }
  }

  function calcSim09() {
    var inE = document.getElementById('in-e');
    var inF = document.getElementById('in-f');
    var inM = document.getElementById('in-m');
    var resEl = document.getElementById('sim-result');
    if (!inE || !inF || !inM || !resEl) return;
    var e = parseInt(inE.value, 10);
    var f = parseInt(inF.value, 10);
    var mVal = parseInt(inM.value, 10);
    var se = document.getElementById('sim-e');
    var sf = document.getElementById('sim-f');
    var sm = document.getElementById('sim-m');
    if (se) se.textContent = e;
    if (sf) sf.textContent = f;
    if (sm) sm.textContent = mVal;

    if (!state.adaptive.enabled) {
      resEl.textContent = (Number(state.adaptive.focus) || 25) + ' menit (Timer tetap / Adaptif OFF)';
      return;
    }

    var sens = state.adaptive.sensitivity || 'Normal';
    var map = { 'Santai': [45, 30, 20], 'Normal': [40, 25, 15], 'Ketat': [35, 20, 15] }[sens] || [40, 25, 15];
    var mins = map[1];
    if (e <= 2 || mVal >= 4) mins = map[2];
    else if (e >= 4 && mVal <= 2 && f >= 3) mins = map[0];
    resEl.textContent = mins + ' menit (' + sens + ')';
  }
  if (page === 9) {
    window.calcSim = calcSim09;
    window.resetSim = function () {
      var inE = document.getElementById('in-e');
      var inF = document.getElementById('in-f');
      var inM = document.getElementById('in-m');
      if (inE) inE.value = 4;
      if (inF) inF.value = 4;
      if (inM) inM.value = 2;
      calcSim09();
      toast('Simulasi check-in direset ke 4 / 4 / 2.');
    };
  }

  function renderContextCards() {
    if (page === 10) {
      var grid = document.getElementById('fk-context-grid');
      if (grid) {
        grid.innerHTML = '';
        allContextDefinitions().forEach(function (def) {
          var active = state.context === def.name;
          var card = document.createElement('div');
          card.className = 'relative';

          var btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('data-fk-choice', 'context-mode');
          btn.setAttribute('data-fk-context-name', def.name);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
          btn.className = active
            ? 'w-full h-full text-left bg-focus-container/70 backdrop-blur-xl border border-accent-focus rounded-lg p-gutter-lg flex flex-col gap-gutter-sm shadow-lg shadow-accent-focus/15 transition-colors duration-state-change'
            : 'w-full h-full text-left bg-bg-surface/60 backdrop-blur-xl border border-text-primary/10 hover:border-accent-focus/50 rounded-lg p-gutter-lg flex flex-col gap-gutter-sm shadow-lg transition-colors duration-state-change';

          var top = document.createElement('div');
          top.className = 'flex items-center justify-between w-full gap-2';
          var iconWrap = document.createElement('span');
          iconWrap.className = 'w-11 h-11 rounded-md ' + def.iconBox + ' flex items-center justify-center shrink-0';
          var iconEl = document.createElement('span');
          iconEl.className = 'material-symbols-outlined';
          iconEl.textContent = def.icon;
          iconWrap.appendChild(iconEl);
          top.appendChild(iconWrap);

          if (active) {
            var badge = document.createElement('span');
            badge.className = 'px-gutter-sm py-0.5 rounded-full bg-accent-focus text-on-accent-focus text-label-sm';
            badge.textContent = 'Aktif';
            top.appendChild(badge);
          }
          btn.appendChild(top);

          var title = document.createElement('h2');
          title.className = 'font-headline text-headline-md text-text-primary';
          title.textContent = def.name;
          btn.appendChild(title);

          var desc = document.createElement('p');
          desc.className = 'text-label-lg text-text-secondary';
          desc.textContent = def.desc;
          btn.appendChild(desc);

          var meta = document.createElement('div');
          meta.className = 'pt-gutter-sm border-t border-text-primary/10 flex flex-wrap gap-gutter-sm text-caption-xs ' + (active ? 'text-on-focus-container' : 'text-text-secondary');
          meta.innerHTML = '<span>Durasi: ' + def.focus + ' mnt</span><span>•</span><span>Jeda: ' + def.break + ' mnt</span><span>•</span><span>Batas: ' + def.dailyLimit + ' jam</span>';
          btn.appendChild(meta);

          btn.addEventListener('click', function () {
            applyContextMode(def.name, true);
          });
          card.appendChild(btn);

          if (def.custom) {
            var del = document.createElement('button');
            del.type = 'button';
            del.setAttribute('aria-label', 'Hapus mode ' + def.name);
            del.className = 'absolute top-3 right-3 px-2 py-1 rounded bg-danger-container/80 border border-accent-danger/40 text-on-danger-container text-caption-xs hover:opacity-90';
            del.textContent = 'Hapus';
            del.addEventListener('click', function (ev) {
              ev.stopPropagation();
              state.customContexts = (state.customContexts || []).filter(function (c) { return c.name !== def.name; });
              if (state.context === def.name) {
                applyContextMode('Mode Deadline', false);
              } else {
                persist();
                renderContextCards();
              }
              syncScheduleSelectOptions();
              toast('Mode "' + def.name + '" dihapus.');
            });
            card.appendChild(del);
          }

          grid.appendChild(card);
        });
      }
      syncScheduleSelectOptions();
      updateScheduleStatusUI();
    }

    if (page === 8) {
      var p8 = panel('konteks');
      if (p8) {
        p8.querySelectorAll('button[data-fk-choice-value]').forEach(function (btn) {
          var name = btn.getAttribute('data-fk-choice-value');
          var active = state.context === name;
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
          btn.classList.remove('bg-focus-container/70', 'border-accent-focus', 'shadow-lg', 'shadow-accent-focus/15', 'bg-bg-elevated/50', 'border-text-primary/10');
          if (active) btn.classList.add('bg-focus-container/70', 'border-accent-focus', 'shadow-lg', 'shadow-accent-focus/15');
          else btn.classList.add('bg-bg-elevated/50', 'border-text-primary/10');

          var topRow = btn.querySelector('div');
          if (topRow) {
            var oldBadge = topRow.querySelector('[data-fk-active-badge="1"]');
            if (active && !oldBadge) {
              var span = document.createElement('span');
              span.setAttribute('data-fk-active-badge', '1');
              span.className = 'px-2 py-0.5 rounded-full bg-accent-focus text-on-accent-focus text-label-sm';
              span.textContent = 'Aktif';
              var second = topRow.children[1];
              if (second && !second.hasAttribute('data-fk-active-badge')) second.classList.add('hidden');
              topRow.appendChild(span);
            } else if (!active) {
              if (oldBadge) oldBadge.remove();
              var right = topRow.children[1];
              if (right) right.classList.remove('hidden');
            }
          }
        });
      }
    }
  }

  function syncScheduleSelectOptions() {
    var sel = document.getElementById('fk-sched-mode');
    if (!sel) return;
    var currentVal = state.contextSchedule.mode || 'Mode Ujian';
    sel.innerHTML = '';
    allContextDefinitions().forEach(function (d) {
      var opt = document.createElement('option');
      opt.value = d.name;
      opt.textContent = d.name;
      if (d.name === currentVal) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function updateScheduleStatusUI() {
    var badge = document.getElementById('fk-sched-status');
    var startEl = document.getElementById('fk-sched-start');
    var endEl = document.getElementById('fk-sched-end');
    var modeEl = document.getElementById('fk-sched-mode');
    var chkEl = document.getElementById('fk-sched-enabled');
    var sch = state.contextSchedule || {};
    if (chkEl) chkEl.checked = !!sch.enabled;
    if (modeEl && sch.mode) modeEl.value = sch.mode;
    if (startEl) startEl.value = sch.startDate || '';
    if (endEl) endEl.value = sch.endDate || '';
    if (modeEl) modeEl.disabled = !sch.enabled;
    if (startEl) startEl.disabled = !sch.enabled;
    if (endEl) endEl.disabled = !sch.enabled;
    if (!badge) return;
    if (!sch.enabled) { badge.textContent = 'Jadwal otomatis nonaktif.'; return; }
    if (!sch.startDate || !sch.endDate) { badge.textContent = 'Pilih tanggal mulai dan selesai agar jadwal dapat berjalan otomatis.'; return; }
    if (sch.endDate < sch.startDate) { badge.textContent = 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.'; return; }
    var today = todayYMD();
    if (today >= sch.startDate && today <= sch.endDate) {
      badge.textContent = 'Aktif hari ini (' + today + '): ' + sch.mode + ' otomatis diterapkan.';
    } else if (today < sch.startDate) {
      badge.textContent = 'Terjadwal mulai ' + sch.startDate + ' s/d ' + sch.endDate + ' (' + sch.mode + ').';
    } else {
      badge.textContent = 'Rentang jadwal (' + sch.startDate + ' s/d ' + sch.endDate + ') telah berakhir.';
    }
  }

  function renderMotivationUI() {
    if (page !== 16 && page !== 8) return;
    var metrics = computeRealMetrics();
    var target = state.motivation.targetDays || 5;

    if (page === 16) {
      var streakEl = document.getElementById('fk-motiv-streak');
      if (streakEl) streakEl.textContent = metrics.streak + ' Hari Berturut-turut';

      for (var idx = 0; idx < 7; idx++) {
        var el = document.getElementById('fk-day-' + idx);
        if (!el) continue;
        var active = !!metrics.weekDaysActive[idx];
        el.className = active
          ? 'w-8 h-8 rounded-md bg-break-container border border-accent-break/40 text-on-break-container flex items-center justify-center text-label-sm'
          : 'w-8 h-8 rounded-md bg-bg-elevated/60 border border-text-primary/10 text-text-secondary flex items-center justify-center text-label-sm';
      }

      var bEye = document.getElementById('fk-badge-eye');
      var bBreak = document.getElementById('fk-badge-break');
      var bTarget = document.getElementById('fk-badge-target');
      if (bEye) bEye.textContent = metrics.totalBreaksDone >= 10 ? 'Terbuka (' + metrics.totalBreaksDone + '/10 jeda)' : 'Progres (' + metrics.totalBreaksDone + '/10 jeda)';
      if (bBreak) bBreak.textContent = metrics.streak >= 3 ? 'Terbuka (' + metrics.streak + ' hari)' : 'Progres (' + metrics.streak + '/3 hari)';
      if (bTarget) bTarget.textContent = metrics.weekUnderLimitDays >= target ? 'Tercapai minggu ini' : 'Progres (' + metrics.weekUnderLimitDays + '/' + target + ' hari)';

      var valEl = document.getElementById('fk-target-val');
      var descEl = document.getElementById('fk-target-desc');
      var progTextEl = document.getElementById('fk-target-progress-text');
      var progBarEl = document.getElementById('fk-target-progress-bar');
      if (valEl) valEl.textContent = target + ' hari';
      if (descEl) descEl.textContent = target + ' hari tanpa melewati batas jam kerja harian (' + state.guardrails.dailyLimit + ' jam).';
      if (progTextEl) progTextEl.textContent = 'Progres minggu ini: ' + metrics.weekUnderLimitDays + ' / ' + target + ' hari tercapai';
      if (progBarEl) {
        var pct = Math.min(100, Math.round((metrics.weekUnderLimitDays / Math.max(1, target)) * 100));
        progBarEl.style.width = pct + '%';
      }

      var sumEl = document.getElementById('fk-motiv-summary');
      if (sumEl) {
        var compStr = metrics.compliancePct === null ? 'Belum ada data jeda' : (metrics.compliancePct + '% Kepatuhan Jeda');
        sumEl.textContent = metrics.weekFocusHours + ' Jam Fokus Minggu Ini • ' + compStr;
      }
    }

    if (page === 8) {
      var p8Badge = document.getElementById('fk-p8-motiv-streak');
      var p8Sum = document.getElementById('fk-p8-motiv-summary');
      if (p8Badge) p8Badge.textContent = metrics.streak + ' Hari Sehat';
      if (p8Sum) {
        var compStr8 = metrics.compliancePct === null ? 'Belum ada data jeda' : ('Kepatuhan Jeda: ' + metrics.compliancePct + '%');
        p8Sum.textContent = 'Fokus Minggu Ini: ' + metrics.weekFocusHours + ' jam • ' + compStr8;
      }
    }
  }

  function buildSummaryCanvas(cb) {
    var metrics = computeRealMetrics();
    var canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, '#101b31');
    grad.addColorStop(1, '#263b5d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = '#9ec5ff';
    ctx.font = 'bold 44px Arial';
    ctx.fillText('FUKORIA — RINGKASAN MINGGUAN', 72, 98);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Arial';
    ctx.fillText(metrics.weekFocusHours + ' Jam Fokus Sehat', 72, 205);

    ctx.font = '32px Arial';
    ctx.fillStyle = '#d6e2f4';
    var compLabel = metrics.compliancePct === null ? 'Belum ada jeda tercatat' : (metrics.compliancePct + '% (' + metrics.weekBreaksDone + '/' + metrics.weekBreaksTotal + ' jeda)');
    ctx.fillText('Kepatuhan Jeda: ' + compLabel, 72, 290);
    ctx.fillText('Streak Fokus: ' + metrics.streak + ' hari  |  Target Mingguan: ' + metrics.weekUnderLimitDays + '/' + (state.motivation.targetDays || 5) + ' hari', 72, 355);
    ctx.fillText('Batas Harian: ' + state.guardrails.dailyLimit + ' jam  |  Mode Aktif: ' + state.context, 72, 420);

    ctx.font = '24px Arial';
    ctx.fillStyle = '#a9bdd9';
    ctx.fillText('Dibuat dari catatan nyata Fukoria • ' + todayYMD(), 72, 555);

    canvas.toBlob(function (blob) { cb(blob, metrics); }, 'image/png');
  }

  function downloadSummaryImage() {
    buildSummaryCanvas(function (blob) {
      if (!blob) { toast('Gambar ringkasan gagal dibuat.'); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'ringkasan-fukoria-' + todayYMD() + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('Gambar ringkasan berhasil diunduh.');
    });
  }

  function shareSummary() {
    buildSummaryCanvas(function (blob, metrics) {
      if (!blob) { toast('Gambar ringkasan gagal dibuat.'); return; }
      var textSummary = 'Ringkasan Fukoria (' + todayYMD() + '): ' + metrics.weekFocusHours + ' jam fokus minggu ini, streak ' + metrics.streak + ' hari, target ' + metrics.weekUnderLimitDays + '/' + (state.motivation.targetDays || 5) + ' hari.';
      var file = new File([blob], 'ringkasan-fukoria.png', { type: 'image/png' });
      if (navigator.share) {
        var payload = (!navigator.canShare || navigator.canShare({ files: [file] }))
          ? { title: 'Ringkasan Fukoria', text: textSummary, files: [file] }
          : { title: 'Ringkasan Fukoria', text: textSummary };
        navigator.share(payload).then(function () {
          toast('Ringkasan berhasil dibagikan.');
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          fallbackShare(blob, textSummary);
        });
        return;
      }
      fallbackShare(blob, textSummary);
    });
  }

  function fallbackShare(blob, textSummary) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textSummary).then(function () {
        toast('Web Share tidak didukung browser ini; teks ringkasan disalin ke clipboard.');
      }, function () {
        downloadSummaryImage();
      });
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'ringkasan-fukoria.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast('Web Share tidak tersedia di desktop ini; ringkasan diunduh sebagai gambar.');
  }

  function updateStorageMeter() {
    if (page !== 17) return;
    var bytes = 0;
    try {
      Object.keys(localStorage).forEach(function (k) {
        var v = localStorage.getItem(k) || '';
        bytes += (k.length + v.length) * 2;
      });
    } catch (_) {}
    var kb = Math.round((bytes / 1024) * 10) / 10;
    var maxBytes = 5 * 1024 * 1024;
    var pct = Math.max(1, Math.min(100, Math.round((bytes / maxBytes) * 100)));
    var txtEl = document.getElementById('fk-storage-used');
    var barEl = document.getElementById('fk-storage-bar');
    if (txtEl) txtEl.textContent = kb + ' KB / 5 MB';
    if (barEl) barEl.style.width = pct + '%';
  }

  function exportData() {
    var data = { format: 'fukoria-export', version: 1, exportedAt: new Date().toISOString(), appData: {} };
    Object.keys(localStorage).forEach(function (k) {
      if (/^fk_(day|dur|run|goals|limit|vol|active|tasks|wellness|history|settings|profile|brain_analysis|reminders|override_log|prof_)/.test(k)) {
        try { data.appData[k] = JSON.parse(localStorage.getItem(k)); } catch (_) {}
      }
    });
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'fukoria-data-' + todayYMD() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast('Ekspor data (.json) berhasil dibuat.');
  }

  function importData(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data || data.format !== 'fukoria-export' || !data.appData || typeof data.appData !== 'object') {
          throw new Error('Format file bukan ekspor Fukoria yang valid.');
        }
        var allowed = /^(fk_(day|dur|run|goals|limit|vol|active|tasks|wellness|history|settings|profile|brain_analysis|reminders|override_log|prof_[a-zA-Z0-9_-]+))$/;
        Object.keys(data.appData).forEach(function (k) {
          if (allowed.test(k)) {
            localStorage.setItem(k, JSON.stringify(data.appData[k]));
            if (window.FukoriaData && window.FukoriaData.save) {
              window.FukoriaData.save(k.replace(/^fk_/, ''), data.appData[k]);
            }
          }
        });
        state = read();
        applyControls();
        updateStorageMeter();
        toast('Impor data berhasil diterapkan.');
      } catch (e) {
        toast('Impor gagal: ' + e.message);
      }
    };
    reader.onerror = function () { toast('File tidak dapat dibaca.'); };
    reader.readAsText(file);
  }

  function resetOnboarding() {
    try {
      localStorage.removeItem('fk_onboarded');
      localStorage.removeItem('fk_onboarding_done');
      localStorage.removeItem('fk_onboarding_draft');
      localStorage.removeItem('fk_onb_guest');
      localStorage.removeItem('fk_onb_x');
      if (window.FukoriaAuth && typeof window.FukoriaAuth.setOnboarded === 'function') {
        window.FukoriaAuth.setOnboarded(false);
      }
      var prof = storageLoad('profile', null);
      if (prof && typeof prof === 'object') {
        prof.completed = false;
        prof.completedAt = 0;
        storageSave('profile', prof);
      }
    } catch (_) {}
    toast('Status onboarding direset. Membuka onboarding…');
    setTimeout(function () { location.href = '20-quick-onboarding-3-langkah.html'; }, 350);
  }

  function deleteCollectionInBatches(db, collectionRef) {
    return collectionRef.get().then(function (snap) {
      if (!snap || snap.empty) return 0;
      var docs = snap.docs || [];
      var chunks = [];
      for (var i = 0; i < docs.length; i += 400) {
        chunks.push(docs.slice(i, i + 400));
      }
      return chunks.reduce(function (chain, chunk) {
        return chain.then(function () {
          var batch = db.batch();
          chunk.forEach(function (doc) { batch.delete(doc.ref); });
          return batch.commit();
        });
      }, Promise.resolve()).then(function () { return docs.length; });
    });
  }

  function deleteAllData(onDone) {
    var readyWait = window.FukoriaData && window.FukoriaData.ready
      ? window.FukoriaData.ready.catch(function () { return false; })
      : Promise.resolve(false);

    return readyWait.then(function () {
      var keep = /^(firebase:|firebaseLocalStorage|fk_authv|fk_guest$|fk_guest_session$|fk_data_owner_uid$|fk_onb_)/i;
      var keys = Object.keys(localStorage).filter(function (k) { return (/^fk_/.test(k) && !keep.test(k)) || /^fg_pick_/.test(k); });
      keys.forEach(function (k) { localStorage.removeItem(k); });

      var auth = window.firebase && firebase.auth ? firebase.auth().currentUser : null;
      var isVerifiedCloudUser = !!(auth && auth.uid && auth.emailVerified === true);
      if (!isVerifiedCloudUser) {
        state = read();
        applyControls();
        updateStorageMeter();
        if (typeof onDone === 'function') onDone(true, { localRemoved: keys.length, cloudDeleted: false });
        toast('Data aplikasi lokal berhasil dihapus.');
        return { localRemoved: keys.length, cloudDeleted: false };
      }

      if (!window.firebase || !firebase.firestore) {
        var msg = 'Data lokal terhapus, tetapi SDK Firestore belum tersedia untuk menghapus data cloud.';
        state = read();
        applyControls();
        updateStorageMeter();
        if (typeof onDone === 'function') onDone(false, { localRemoved: keys.length, cloudDeleted: false });
        toast(msg);
        return { localRemoved: keys.length, cloudDeleted: false, error: msg };
      }

      var db = firebase.firestore();
      var ref = db.collection('users').doc(auth.uid);
      var appDeleted = 0;
      var sessDeleted = 0;
      return deleteCollectionInBatches(db, ref.collection('appData')).then(function (n) {
        appDeleted = n;
        return deleteCollectionInBatches(db, ref.collection('focusSessions'));
      }).then(function (n) {
        sessDeleted = n;
        state = read();
        applyControls();
        updateStorageMeter();
        var summary = { localRemoved: keys.length, cloudDeleted: true, appDataDeleted: appDeleted, focusSessionsDeleted: sessDeleted, authPreserved: !!(firebase.auth().currentUser && firebase.auth().currentUser.uid === auth.uid) };
        if (typeof onDone === 'function') onDone(true, summary);
        toast('Data aplikasi lokal dan cloud (' + (appDeleted + sessDeleted) + ' dokumen) berhasil dihapus. Akun login tetap aktif.');
        return summary;
      }).catch(function (e) {
        state = read();
        applyControls();
        updateStorageMeter();
        if (typeof onDone === 'function') onDone(false, { localRemoved: keys.length, cloudDeleted: false, error: e.message });
        toast('Data lokal terhapus, tetapi penghapusan cloud gagal: ' + e.message);
        return { localRemoved: keys.length, cloudDeleted: false, error: e.message };
      });
    });
  }

  function override() {
    var modal = document.getElementById('modal-override');
    var input = modal && modal.querySelector('textarea');
    var reason = input ? input.value.trim() : '';
    if (reason.length < 5) {
      toast('Tuliskan alasan minimal 5 karakter.');
      if (input) input.focus();
      return;
    }
    recordRuntimeOverride(reason);
    hideModal('modal-override');
    if (input) input.value = '';
    updateGuardrailSubcontrols();
    toast('Alasan override berhasil dicatat.');
  }

  function savePreset() {
    var modal = document.getElementById('modal-preset');
    var input = modal && modal.querySelector('input[type=text]');
    var name = input ? input.value.trim() : '';
    if (!name) {
      toast('Masukkan nama preset terlebih dahulu.');
      if (input) input.focus();
      return;
    }
    var p = { name: name.slice(0, 40), rain: Number(state.soundscape.rain), lofi: Number(state.soundscape.lofi), whiteNoise: Number(state.soundscape.whiteNoise) };
    state.soundscape.presets = state.soundscape.presets || [];
    state.soundscape.presets = state.soundscape.presets.filter(function (x) { return x.name.toLowerCase() !== p.name.toLowerCase(); });
    state.soundscape.presets.push(p);
    state.soundscape.selected = p.name;
    persist();
    renderCustomPresets();
    hideModal('modal-preset');
    if (input) input.value = '';
    toast('Preset "' + p.name + '" tersimpan.');
  }

  function updateRangeLabels() {
    var limitEl = document.getElementById('work-limit-label');
    var limitInput = document.querySelector('[data-fk-setting="guardrails.dailyLimit"]');
    if (limitEl && limitInput) limitEl.textContent = limitInput.value + ' jam';

    var focusInput = document.querySelector('[data-fk-setting="adaptive.focus"]');
    var breakInput = document.querySelector('[data-fk-setting="adaptive.break"]');
    var sesiVal = document.getElementById('sesi-val');
    var jedaVal = document.getElementById('jeda-val');
    var defFocus = document.getElementById('default-focus-label');
    var defBreak = document.getElementById('default-break-label');
    if (sesiVal && focusInput) sesiVal.textContent = focusInput.value + ' mnt';
    if (jedaVal && breakInput) jedaVal.textContent = breakInput.value + ' mnt';
    if (defFocus && focusInput) defFocus.textContent = focusInput.value + ' menit';
    if (defBreak && breakInput) defBreak.textContent = breakInput.value + ' menit';

    var s = panel('soundscape');
    if (s) {
      s.querySelectorAll('input[type=range]').forEach(function (r) {
        var label = r.parentElement && r.parentElement.querySelector('span.w-10');
        if (label) label.textContent = r.value + '%';
      });
    }
  }

  function applyTheme() {
    if (page !== 8) return;
    var theme = state.appearance.theme || 'Dark';
    var body = document.body;
    var root = document.documentElement;
    root.setAttribute('data-fk-theme', theme.toLowerCase());
    body.setAttribute('data-fk-theme', theme.toLowerCase());
    body.style.backgroundColor = '';
    body.style.color = '';
    if (theme === 'Terang') { body.style.backgroundColor = '#f4f6fa'; body.style.color = '#182235'; }
    if (theme === 'Sepia') { body.style.backgroundColor = '#f1e7d2'; body.style.color = '#493a2b'; }
    if (theme === 'Forest') { body.style.backgroundColor = '#10251e'; body.style.color = '#e0eee5'; }
    if (theme === 'Otomatis' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      body.style.backgroundColor = '#f4f6fa';
      body.style.color = '#182235';
    }
    var old = document.getElementById('fk-settings-accessibility');
    if (old) old.remove();
    var css = '';
    if (state.appearance.highContrast) css += 'body [class*="text-text-secondary"]{color:inherit!important;opacity:1!important} body [class*="border-text-primary"]{border-color:currentColor!important}';
    if (state.appearance.reduceMotion) css += '*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}';
    if (css) {
      var st = document.createElement('style');
      st.id = 'fk-settings-accessibility';
      st.textContent = css;
      document.head.appendChild(st);
    }
    var size = state.appearance.font || 'Normal (16px)';
    root.style.fontSize = /14/.test(size) ? '14px' : /18/.test(size) ? '18px' : '16px';
  }

  function applyButtonSelections() {
    if (page === 9) {
      var sensBtns = document.querySelectorAll('[data-fk-choice="adaptive-sensitivity"]');
      var targetSens = state.adaptive.sensitivity || 'Normal';
      sensBtns.forEach(function (b) {
        var val = b.getAttribute('data-fk-choice-value') || b.textContent.trim();
        setButtonChoiceClasses(b, val === targetSens);
      });
    }
    if (page === 8) {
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
        var root = panel(g[0]);
        if (!root) return;
        var buttons = Array.prototype.slice.call(root.querySelectorAll('button')).filter(function (b) {
          var t = choiceText(b, g[3]);
          return g[2].indexOf(t) >= 0;
        });
        buttons.forEach(function (b) {
          var t = choiceText(b, g[3]);
          b.setAttribute('data-fk-choice-value', t);
          b.setAttribute('data-fk-choice-group', g[3]);
          b.setAttribute('data-fk-choice', g[3]);
          if (g[3] === 'adaptif') {
            setButtonChoiceClasses(b, getPath(g[1]) === t);
          } else {
            b.setAttribute('aria-pressed', getPath(g[1]) === t ? 'true' : 'false');
          }
        });
      });
    }
  }

  function choiceText(button, group) {
    if (group === 'konteks') { var h = button.querySelector('h3'); if (h) return h.textContent.trim(); }
    if (group === 'profil-intent') { var p = button.querySelector('p'); if (p) return p.textContent.trim(); }
    if (group === 'soundscape') { var sp = button.querySelector('span'); if (sp) return sp.textContent.trim(); }
    if (group === 'tampilan') { var spans = button.querySelectorAll('span'); if (spans.length) return spans[spans.length - 1].textContent.trim(); }
    return (button.innerText || button.textContent).trim();
  }

  function renderCustomPresets() {
    var root = panel('soundscape');
    if (!root) return;
    var title = root.querySelector('h2');
    var header = title && title.parentElement && title.parentElement.parentElement;
    var grid = header && header.nextElementSibling;
    if (!grid || !grid.classList.contains('grid')) return;
    grid.querySelectorAll('[data-fk-custom-preset="1"]').forEach(function (n) { n.remove(); });
    (state.soundscape.presets || []).forEach(function (p) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'p-gutter-md rounded-md bg-bg-elevated/50 border border-text-primary/10 text-left flex flex-col gap-1';
      btn.setAttribute('data-fk-custom-preset', '1');
      btn.setAttribute('data-fk-choice-value', p.name);
      btn.setAttribute('data-fk-choice-group', 'soundscape');
      btn.setAttribute('data-fk-choice', 'soundscape');
      var name = document.createElement('span');
      name.className = 'font-semibold text-body-md text-text-primary';
      name.textContent = p.name;
      var detail = document.createElement('span');
      detail.className = 'text-caption-xs text-text-secondary';
      detail.textContent = 'Hujan ' + p.rain + '% + Lo-fi ' + p.lofi + '% + White Noise ' + p.whiteNoise + '%';
      btn.appendChild(name);
      btn.appendChild(detail);
      grid.appendChild(btn);
      btn.setAttribute('aria-pressed', state.soundscape.selected === p.name ? 'true' : 'false');
    });
  }

  function selectPreset(name, values) {
    state.soundscape.selected = name;
    if (values) { state.soundscape.rain = values.rain; state.soundscape.lofi = values.lofi; state.soundscape.whiteNoise = values.whiteNoise; }
    var p = panel('soundscape');
    if (p) {
      ['rain', 'lofi', 'whiteNoise'].forEach(function (k, i) {
        var r = p.querySelectorAll('input[type=range]')[i];
        if (r) r.value = state.soundscape[k];
      });
    }
    applyControls();
    persist();
    toast('Preset "' + name + '" dipilih.');
  }

  function applyControls() {
    document.querySelectorAll('[data-fk-setting]').forEach(function (el) {
      var v = getPath(el.getAttribute('data-fk-setting'));
      if (el.type === 'checkbox') {
        el.checked = !!v;
      } else if (el.type === 'radio') {
        el.checked = el.value.toLowerCase().indexOf(String(v).toLowerCase()) >= 0
          || (v === 'soft' && /soft/i.test(el.parentElement.textContent))
          || (v === 'hard' && /hard/i.test(el.parentElement.textContent));
      } else if (v !== undefined && v !== null) {
        el.value = String(v);
      }
    });
    updateStopModeUI();
    updateGuardrailSubcontrols();
    updateRangeLabels();
    applyTheme();
    applyButtonSelections();
    updateAdaptivePreviewAndSim();
    renderContextCards();
    renderMotivationUI();
    updateStorageMeter();
    renderCustomPresets();
    renderHomePolicyBanner();
    if (page === 2) updateCheckinRecommendation();
  }

  function initCustomContextModal() {
    if (page !== 10) return;
    var addBtn = document.getElementById('fk-add-custom-mode');
    var modal = document.getElementById('modal-custom-context');
    var saveBtn = document.getElementById('fk-save-custom-mode');
    var cancelBtn = document.getElementById('fk-cancel-custom-mode');
    var closeBtn = document.getElementById('fk-close-custom-mode');
    var nameIn = document.getElementById('fk-cm-name');
    var focusIn = document.getElementById('fk-cm-focus');
    var breakIn = document.getElementById('fk-cm-break');
    var limitIn = document.getElementById('fk-cm-limit');
    if (!addBtn || !modal) return;

    addBtn.addEventListener('click', function () {
      if (nameIn) nameIn.value = '';
      if (focusIn) focusIn.value = 30;
      if (breakIn) breakIn.value = 5;
      if (limitIn) limitIn.value = 8;
      showModal('modal-custom-context');
      if (nameIn) nameIn.focus();
    });
    if (cancelBtn) cancelBtn.addEventListener('click', function () { hideModal('modal-custom-context'); });
    if (closeBtn) closeBtn.addEventListener('click', function () { hideModal('modal-custom-context'); });
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var name = nameIn ? nameIn.value.trim() : '';
        if (name.length < 2) {
          toast('Nama mode minimal 2 karakter.');
          if (nameIn) nameIn.focus();
          return;
        }
        var focus = Math.max(10, Math.min(90, parseInt(focusIn && focusIn.value, 10) || 25));
        var brk = Math.max(3, Math.min(30, parseInt(breakIn && breakIn.value, 10) || 5));
        var limit = Math.max(2, Math.min(12, parseInt(limitIn && limitIn.value, 10) || 8));
        var exists = allContextDefinitions().some(function (d) { return d.name.toLowerCase() === name.toLowerCase(); });
        if (exists) {
          toast('Nama mode sudah ada. Gunakan nama lain.');
          if (nameIn) nameIn.focus();
          return;
        }
        state.customContexts = state.customContexts || [];
        state.customContexts.push({ id: 'cm_' + Date.now().toString(36), name: name.slice(0, 32), focus: focus, break: brk, dailyLimit: limit });
        applyContextMode(name.slice(0, 32), false);
        hideModal('modal-custom-context');
        toast('Mode "' + name.slice(0, 32) + '" disimpan & diaktifkan.');
      });
    }
  }

  function triggerImportPicker() {
    var f = document.getElementById('fk-import-file');
    if (!f) {
      f = document.createElement('input');
      f.type = 'file';
      f.accept = 'application/json,.json';
      f.id = 'fk-import-file';
      f.hidden = true;
      document.body.appendChild(f);
      f.addEventListener('change', function () {
        importData(f.files && f.files[0]);
        f.value = '';
      });
    }
    f.click();
  }

  function initButtons() {
    if (page === 8) {
      var p;
      p = panel('adaptif');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          var t = (b.innerText || b.textContent).trim();
          if (['Santai', 'Normal', 'Ketat'].indexOf(t) >= 0) {
            b.addEventListener('click', function () {
              state.adaptive.sensitivity = t;
              applyButtonSelections();
              persist();
            });
          }
          if (/Reset ke Default/i.test(t)) {
            b.addEventListener('click', function () {
              state.adaptive = clone(DEFAULTS.adaptive);
              state.guardrails = clone(DEFAULTS.guardrails);
              applyControls();
              persist({ syncLimit: true, syncDur: true });
              toast('Pengaturan sesi dan guardrails dikembalikan ke default.');
            });
          }
        });
      }
      p = panel('konteks');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          var t = (b.querySelector('h3') || b).textContent.trim();
          if (/^Mode /.test(t)) {
            b.addEventListener('click', function () {
              applyContextMode(t, true);
            });
          }
        });
      }
      p = panel('profil');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          var t = choiceText(b, 'profil-intent');
          var roleText = (b.innerText || b.textContent).trim();
          if (['Pelajar', 'Mahasiswa', 'Pekerja Remote', 'Freelancer'].indexOf(roleText) >= 0) {
            b.addEventListener('click', function () { state.profile.role = roleText; applyButtonSelections(); persist(); });
          }
          if (['Fokus Belajar', 'Kurangi Lelah Mata', 'Cegah Burnout'].indexOf(t) >= 0) {
            b.addEventListener('click', function () { state.profile.intent = t; applyButtonSelections(); persist(); });
          }
        });
      }
      p = panel('tampilan');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          var t = choiceText(b, 'tampilan');
          if (['Dark', 'Sepia', 'Forest', 'Terang', 'Otomatis'].indexOf(t) >= 0) {
            b.addEventListener('click', function () { state.appearance.theme = t; applyButtonSelections(); applyTheme(); persist(); });
          }
        });
      }
      p = panel('notifikasi');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          var t = (b.innerText || b.textContent).trim();
          if (['Halus', 'Tegas'].indexOf(t) >= 0) { state.notifications.tone = t; applyButtonSelections(); persist(); }
        });
      }
      p = panel('soundscape');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          var t = choiceText(b, 'soundscape');
          if (['Nulis Skripsi', 'Coding Malam'].indexOf(t) >= 0) {
            b.addEventListener('click', function () {
              var vals = t === 'Nulis Skripsi' ? { rain: 60, lofi: 0, whiteNoise: 25 } : { rain: 0, lofi: 55, whiteNoise: 0 };
              selectPreset(t, vals);
            });
          }
        });
      }
      p = panel('motivasi');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          if (/Bagikan Gambar/i.test(b.textContent)) b.addEventListener('click', shareSummary);
        });
      }
      p = panel('data');
      if (p) {
        p.querySelectorAll('button').forEach(function (b) {
          var t = (b.innerText || b.textContent).trim();
          if (/Ekspor Data/i.test(t)) b.addEventListener('click', exportData);
          if (/Impor Data/i.test(t)) b.addEventListener('click', triggerImportPicker);
          if (/Reset Onboarding/i.test(t)) b.addEventListener('click', resetOnboarding);
        });
      }
      var saveOv = Array.prototype.slice.call(document.querySelectorAll('#modal-override button')).find(function (b) { return /Catat\s*&\s*Buka Kunci/i.test(b.textContent); });
      if (saveOv) saveOv.addEventListener('click', override);

      var delBtn = Array.prototype.slice.call(document.querySelectorAll('#modal-delete button')).find(function (b) { return /Ya, Hapus Permanen/i.test(b.textContent); });
      if (delBtn) {
        delBtn.addEventListener('click', function () {
          deleteAllData(function () {
            hideModal('modal-delete');
            setTimeout(function () { location.reload(); }, 600);
          });
        });
      }

      var presetBtn = Array.prototype.slice.call(document.querySelectorAll('#modal-preset button')).find(function (b) { return /Simpan Preset/i.test(b.textContent); });
      if (presetBtn) presetBtn.addEventListener('click', savePreset);
    }

    if (page === 9) {
      document.querySelectorAll('[data-fk-choice="adaptive-sensitivity"]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.adaptive.sensitivity = b.getAttribute('data-fk-choice-value') || b.textContent.trim();
          applyButtonSelections();
          updateAdaptivePreviewAndSim();
          persist();
          toast('Sensitivitas adaptif: ' + state.adaptive.sensitivity);
        });
      });
      ['in-e', 'in-f', 'in-m'].forEach(function (id) {
        var inp = document.getElementById(id);
        if (inp) inp.addEventListener('input', calcSim09);
      });
      var resetSimBtn = document.getElementById('fk-reset-sim');
      if (resetSimBtn) resetSimBtn.addEventListener('click', window.resetSim);
    }

    if (page === 10) {
      initCustomContextModal();
    }

    if (page === 16) {
      var minus = document.getElementById('fk-target-minus');
      var plus = document.getElementById('fk-target-plus');
      if (minus) {
        minus.addEventListener('click', function () {
          var next = Math.max(1, (state.motivation.targetDays || 5) - 1);
          state.motivation.targetDays = next;
          state.motivation.frequency = next + ' hari / minggu';
          persist();
          renderMotivationUI();
        });
      }
      if (plus) {
        plus.addEventListener('click', function () {
          var next = Math.min(7, (state.motivation.targetDays || 5) + 1);
          state.motivation.targetDays = next;
          state.motivation.frequency = next + ' hari / minggu';
          persist();
          renderMotivationUI();
        });
      }
      var dlBtn = document.getElementById('fk-motiv-download');
      var shBtn = document.getElementById('fk-motiv-share');
      if (dlBtn) dlBtn.addEventListener('click', downloadSummaryImage);
      if (shBtn) shBtn.addEventListener('click', shareSummary);
    }

    if (page === 17) {
      var expBtn = document.getElementById('fk-btn-export');
      var impBtn = document.getElementById('fk-btn-import');
      var rstBtn = document.getElementById('fk-btn-reset-onb');
      var openDelBtn = document.getElementById('fk-btn-open-delete');
      var delCard = document.getElementById('fk-delete-modal');
      var delInput = document.getElementById('fk-delete-confirm-input');
      var delCancel = document.getElementById('fk-btn-delete-cancel');
      var delConfirm = document.getElementById('fk-btn-delete-confirm');

      if (expBtn) expBtn.addEventListener('click', exportData);
      if (impBtn) impBtn.addEventListener('click', triggerImportPicker);
      if (rstBtn) rstBtn.addEventListener('click', resetOnboarding);

      if (openDelBtn && delCard) {
        openDelBtn.addEventListener('click', function () {
          delCard.classList.remove('hidden');
          if (delInput) { delInput.value = ''; delInput.focus(); }
          delCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
      if (delCancel && delCard) {
        delCancel.addEventListener('click', function () {
          if (delInput) delInput.value = '';
          delCard.classList.add('hidden');
        });
      }
      if (delConfirm && delCard) {
        delConfirm.addEventListener('click', function () {
          var typed = delInput ? delInput.value.trim() : '';
          if (typed !== 'HAPUS') {
            toast('Ketik tepat "HAPUS" untuk mengonfirmasi penghapusan.');
            if (delInput) delInput.focus();
            return;
          }
          delConfirm.disabled = true;
          deleteAllData(function () {
            delConfirm.disabled = false;
            if (delInput) delInput.value = '';
            delCard.classList.add('hidden');
          });
        });
      }
    }
  }

  function initEvents() {
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (!el || !el.matches('[data-fk-setting]')) return;
      var path = el.getAttribute('data-fk-setting');
      if (el.type === 'range' || el.type === 'number') setPath(path, Number(el.value));
      else if (el.type !== 'checkbox' && el.type !== 'radio') setPath(path, el.value);
      updateRangeLabels();
      updateAdaptivePreviewAndSim();
      persist({
        syncLimit: path === 'guardrails.dailyLimit',
        syncDur: path === 'adaptive.focus'
      });
    });

    document.addEventListener('change', function (e) {
      var el = e.target;
      if (!el || !el.matches('[data-fk-setting]')) return;
      var path = el.getAttribute('data-fk-setting');
      if (el.type === 'checkbox') {
        setPath(path, el.checked);
      } else if (el.type === 'radio') {
        var txt = el.parentElement ? el.parentElement.textContent : '';
        setPath(path, /Hard Stop/i.test(txt) ? 'hard' : 'soft');
      } else if (el.type !== 'range') {
        setPath(path, el.value);
      }

      if (path === 'motivation.frequency') {
        var parsed = parseInt(String(el.value), 10);
        if (parsed >= 1 && parsed <= 7) state.motivation.targetDays = parsed;
      }
      if (path.indexOf('contextSchedule.') === 0) {
        evaluateContextSchedule();
        updateScheduleStatusUI();
      }
      updateStopModeUI();
      updateGuardrailSubcontrols();
      updateAdaptivePreviewAndSim();
      renderMotivationUI();
      persist({
        syncLimit: path === 'guardrails.dailyLimit',
        syncDur: path === 'adaptive.focus'
      });
      if (path === 'appearance.theme') applyTheme();
      if (path === 'notifications.push' && el.checked && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().then(function (v) {
          toast(v === 'granted' ? 'Izin notifikasi diberikan.' : 'Izin notifikasi belum diberikan.');
        });
      }
    });

    document.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-fk-choice-value]');
      if (!b) return;
      var v = b.getAttribute('data-fk-choice-value');
      if (b.hasAttribute('data-fk-custom-preset')) {
        var p = (state.soundscape.presets || []).find(function (x) { return x.name === v; });
        if (p) selectPreset(v, p);
      }
    });

    window.addEventListener('fukoria:dur-changed', function (e) {
      var nextDur = e && e.detail ? Number(e.detail.focus) : 0;
      if (nextDur >= 15 && nextDur <= 90 && state.adaptive.focus !== nextDur) {
        state.adaptive.focus = nextDur;
        persist();
        renderHomePolicyBanner();
      }
    });
  }

  window.FukoriaSettings = {
    getPolicy: getRuntimePolicy,
    canStartSession: canStartSession,
    getSessionFocusMinutes: getSessionFocusMinutes,
    updateCheckinRecommendation: updateCheckinRecommendation,
    computeAdaptiveRecommendation: computeAdaptiveRecommendation,
    deleteAllData: deleteAllData,
    refresh: function () {
      state = read();
      evaluateContextSchedule();
      applyControls();
    }
  };

  function init() {
    clearLegacyPickKeys();
    bindPage08();
    evaluateContextSchedule();
    applyControls();
    initEvents();
    initButtons();
    startFocusGuardrailMonitor();

    var refreshFromReady = function () {
      clearLegacyPickKeys();
      state = read();
      evaluateContextSchedule();
      applyControls();
    };
    if (window.FukoriaData && window.FukoriaData.ready) {
      window.FukoriaData.ready.then(refreshFromReady, function () {});
    }
    if (window.FukoriaAuth && window.FukoriaAuth.ready) {
      window.FukoriaAuth.ready.then(function () {
        setTimeout(function () { applyControls(); }, 0);
      }, function () {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
