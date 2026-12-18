// Fukoria — navigasi prototipe, timer sesi, akun (Firebase Auth lewat auth.js), F11 layar penuh, kunci seleksi teks, dan logo.
// File ini dipakai oleh semua halaman di folder halaman/.
(function () {
  function start() {
  // Service worker: supaya bisa dipasang sebagai aplikasi & jalan offline (tidak dipakai di file:// atau Electron)
  try {
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register(new URL("../sw.js", document.currentScript ? document.currentScript.src : location.href).href).catch(function () {});
    }
  } catch (e) {}

  var FILES = {"1": "01-workspace-utama-idle-state", "2": "02-pre-session-cognitive-check-in", "3": "03-active-focus-session-flow-mode", "4": "04-micro-break-overlay-20-20-20", "5": "05-post-session-check-in", "6": "06-insights-dan-burnout-radar", "7": "07-perpustakaan-istirahat-break-library", "8": "08-pengaturan-dan-wellness-guardrails", "9": "09-pengaturan-sesi-adaptif", "10": "10-pengaturan-mode-konteks", "11": "11-pengaturan-profil-dan-persona", "12": "12-pengaturan-tampilan", "13": "13-pengaturan-notifikasi", "14": "14-pengaturan-soundscape", "15": "15-pengaturan-posture-check", "16": "16-pengaturan-motivasi", "17": "17-pengaturan-data-dan-privasi", "18": "18-pengaturan-bantuan", "19": "19-landing-login-fukoria", "20": "20-quick-onboarding-3-langkah", "21": "21-edit-profil-modal", "22": "22-panduan-relaksasi-mata-20-20-20", "23": "23-panduan-peregangan-leher-dan-bahu", "24": "24-panduan-box-breathing-4-4-4-4", "25": "25-panduan-peregangan-pergelangan-tangan", "26": "26-panduan-peregangan-punggung-dan-bahu", "27": "27-panduan-palming-mata", "28": "28-daftar-akun", "29": "29-verifikasi-email", "30": "30-pilih-akun-google", "31": "31-onboarding-langkah-2", "32": "32-onboarding-langkah-3"}; // nomor halaman -> nama file
  var page = parseInt((location.pathname.split("/").pop() || "").slice(0, 2), 10) || 0;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function go(n) { if (Number(n) === 7) n = 1; if (FILES[n]) location.href = FILES[n] + ".html"; }
// FK_GUIDE_SEQUENCE_FIX_20261217
// FK_GUIDE_CHOICE_MENU_FIX_20261217
// Alur siklus panduan: 23 selesai -> pilihan 24, 25, 26, 27 -> setelah 4 panduan selesai -> ulang siklus dari 23.

var FK_GUIDE_SEQUENCE = [23, 24, 25, 26, 27];
var FK_GUIDE_CHOICES = [24, 25, 26, 27];
var FK_GUIDE_COMPLETED_KEY = "fk_guide_completed_choices";
var FK_GUIDE_PENDING_KEY = "fk_guide_choice_pending";
var fkGuideNavBusy = false;
var fkLastContinueAt = 0;

var FK_GUIDE_LABELS = {
  24: "Box Breathing (4-4-4-4)",
  25: "Peregangan Pergelangan Tangan",
  26: "Peregangan Punggung & Bahu",
  27: "Palming Mata"
};

var FK_GUIDE_META = {
  24: { duration: "4 menit", category: "Pernapasan", icon: "air" },
  25: { duration: "2 menit", category: "Tangan & Pergelangan", icon: "pan_tool" },
  26: { duration: "5 menit", category: "Punggung & Bahu", icon: "accessibility_new" },
  27: { duration: "2 menit", category: "Relaksasi Mata", icon: "visibility_off" }
};

function fkGetCompletedGuides() {
  try {
    var value = JSON.parse(
      sessionStorage.getItem(FK_GUIDE_COMPLETED_KEY) || "[]"
    );
    if (!Array.isArray(value)) return [];
    var seen = {};
    var out = [];
    value.forEach(function (item) {
      var n = Number(item);
      if (FK_GUIDE_SEQUENCE.indexOf(n) >= 0 && !seen[n]) {
        seen[n] = true;
        out.push(n);
      }
    });
    return out;
  } catch (e) {
    return [];
  }
}

function fkSaveCompletedGuides(list) {
  try {
    sessionStorage.setItem(FK_GUIDE_COMPLETED_KEY, JSON.stringify(list));
  } catch (e) {}
}

function fkResetGuideCycle() {
  try {
    sessionStorage.removeItem(FK_GUIDE_COMPLETED_KEY);
    sessionStorage.removeItem(FK_GUIDE_PENDING_KEY);
  } catch (e) {}
}

function fkRememberGuideCompleted(guidePage) {
  try {
    var target = Number(guidePage || page);
    if (FK_GUIDE_SEQUENCE.indexOf(target) < 0) return;

    var completed = fkGetCompletedGuides();
    if (completed.indexOf(target) < 0) {
      completed.push(target);
      fkSaveCompletedGuides(completed);
    }
    sessionStorage.removeItem(FK_GUIDE_PENDING_KEY);
  } catch (e) {}
}

window.FkMarkGuideCompleted = fkRememberGuideCompleted;
// FK_FIX_FINAL_GUIDE_TO_WORKSPACE_20261218
// Panduan terakhir (halaman 27): begitu tahap selesai tampil,
// langsung paksa kembali ke Workspace tanpa menunggu tombol diklik.
if (page === 27 && !window.__fkFinalGuideWorkspaceBound) {
  window.__fkFinalGuideWorkspaceBound = true;

  var fkFinalGuideRedirected = false;

  function fkForceFinalGuideWorkspace() {
    if (fkFinalGuideRedirected) return;

    var done = document.getElementById("fk-guide-done");
    if (!done || done.classList.contains("hidden")) return;

    fkFinalGuideRedirected = true;

    try {
      fkRememberGuideCompleted(27);
      fkResetGuideCycle();
    } catch (_) {}

    fkGuideNavBusy = true;

    if (fkFinalGuideObserver) {
      try { fkFinalGuideObserver.disconnect(); } catch (_) {}
    }

    go(1);
  }

  var fkFinalGuideObserver = new MutationObserver(function () {
    fkForceFinalGuideWorkspace();
  });

  fkFinalGuideObserver.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"]
  });

  // Menangani kondisi tahap selesai sudah tampil ketika script dijalankan.
  fkForceFinalGuideWorkspace();
}
// END FK_FIX_FINAL_GUIDE_TO_WORKSPACE_20261218

function fkGetGuideNextState() {
  var completed = fkGetCompletedGuides();
  if (completed.indexOf(23) < 0) {
    return { mode: "initial23", completed: completed, remaining: FK_GUIDE_CHOICES.slice() };
  }
  var remaining = FK_GUIDE_CHOICES.filter(function (n) {
    return completed.indexOf(n) < 0;
  });
  if (remaining.length === 0) {
    return { mode: "restart23", completed: completed, remaining: [] };
  }
  return { mode: "choices", completed: completed, remaining: remaining };
}

function fkSyncBreak04NextLabels() {
  if (page !== 4) return;
  var state = fkGetGuideNextState();
  var cardLabel = $('[data-fk="break-next-label"]');
  var btnSub = $('[data-fk="stretch-sub"]');
  if (state.mode === "choices") {
    var countText = state.remaining.length === 4
      ? "4 panduan tersedia (24–27)"
      : state.remaining.length + " panduan tersisa";
    if (cardLabel) cardLabel.textContent = "Pilih Panduan (" + state.remaining.length + " pilihan)";
    if (btnSub) btnSub.textContent = "Pilih Panduan Berikutnya · " + countText;
  } else {
    if (cardLabel) cardLabel.textContent = "Peregangan Leher (3 mnt)";
    if (btnSub) btnSub.textContent = "Peregangan Leher & Bahu";
  }
}

function fkShowGuideChoices() {
  var state = fkGetGuideNextState();
  if (state.mode !== "choices") {
    if (state.mode === "restart23") {
      fkResetGuideCycle();
      fkGuideNavBusy = true;
      go(1);
      return;
    }
    fkGuideNavBusy = true;
    go(23);
    return;
  }

  var remaining = state.remaining;
  var oldMenu = document.getElementById("fk-guide-choice-menu");
  if (oldMenu) oldMenu.remove();

  var overlay = document.createElement("div");
  overlay.id = "fk-guide-choice-menu";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Pilih Panduan Berikutnya");

  overlay.style.cssText =
    "position:fixed;inset:0;z-index:2147483000;" +
    "display:flex;align-items:center;justify-content:center;" +
    "padding:20px;box-sizing:border-box;" +
    "background:rgba(8,13,24,.84);backdrop-filter:blur(8px);overflow-y:auto;";

  var panel = document.createElement("div");
  panel.style.cssText =
    "width:100%;max-width:520px;max-height:90vh;overflow-y:auto;" +
    "box-sizing:border-box;padding:24px;border-radius:18px;" +
    "background:#141C2E;color:#E8E6E3;border:1px solid #29354D;" +
    "font-family:Inter,system-ui,sans-serif;" +
    "box-shadow:0 24px 64px rgba(0,0,0,.55);";

  var headRow = document.createElement("div");
  headRow.style.cssText = "display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:8px;";

  var heading = document.createElement("h2");
  heading.textContent = "Pilih Panduan Berikutnya";
  heading.style.cssText = "font-size:21px;line-height:1.3;margin:0;font-weight:700;color:#E8E6E3;";

  var closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "Tutup";
  closeBtn.setAttribute("aria-label", "Tutup pilihan panduan");
  closeBtn.style.cssText =
    "flex:none;padding:6px 12px;border-radius:8px;border:1px solid #29354D;" +
    "background:#1C263B;color:#9CA3AF;font-size:12px;font-weight:600;cursor:pointer;";

  headRow.appendChild(heading);
  headRow.appendChild(closeBtn);

  var description = document.createElement("p");
  description.textContent =
    "Peregangan Leher & Bahu sudah selesai. Pilih satu panduan lanjutan yang belum diselesaikan pada siklus ini.";
  description.style.cssText =
    "font-size:14px;line-height:1.55;margin:0 0 16px;color:#9CA3AF;";

  panel.appendChild(headRow);
  panel.appendChild(description);

  remaining.forEach(function (number) {
    var meta = FK_GUIDE_META[number] || { duration: "", category: "", icon: "self_improvement" };
    var button = document.createElement("button");
    button.type = "button";
    button.setAttribute("data-fk-guide-choice", String(number));
    button.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;gap:12px;" +
      "width:100%;padding:14px 16px;margin:10px 0;" +
      "border:1px solid #29354D;border-radius:12px;" +
      "background:#1C263B;color:#E8E6E3;text-align:left;" +
      "font-size:15px;font-weight:600;cursor:pointer;transition:border-color .15s,background .15s;";

    var leftCol = document.createElement("span");
    leftCol.style.cssText = "display:flex;flex-direction:column;gap:3px;";
    var titleSpan = document.createElement("span");
    titleSpan.textContent = number + ". " + FK_GUIDE_LABELS[number];
    var subSpan = document.createElement("span");
    subSpan.textContent = meta.category + " · " + meta.duration;
    subSpan.style.cssText = "font-size:12px;font-weight:500;color:#9CA3AF;";
    leftCol.appendChild(titleSpan);
    leftCol.appendChild(subSpan);

    var arrowSpan = document.createElement("span");
    arrowSpan.textContent = "Mulai →";
    arrowSpan.style.cssText = "font-size:13px;font-weight:600;color:#5EEAD4;white-space:nowrap;";

    button.appendChild(leftCol);
    button.appendChild(arrowSpan);
    button.addEventListener("mouseenter", function () {
      button.style.borderColor = "#6C8EEF";
      button.style.background = "#22304A";
    });
    button.addEventListener("mouseleave", function () {
      button.style.borderColor = "#29354D";
      button.style.background = "#1C263B";
    });
    panel.appendChild(button);
  });

  var footer = document.createElement("p");
  footer.textContent = remaining.length + " panduan tersisa dalam siklus ini.";
  footer.style.cssText = "font-size:12px;color:#9CA3AF;margin:14px 0 0;";

  panel.appendChild(footer);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  function closeModal() {
    document.removeEventListener("keydown", onEsc);
    if (overlay.parentNode) overlay.remove();
  }
  function onEsc(ev) {
    if (ev.key === "Escape") closeModal();
  }
  document.addEventListener("keydown", onEsc);

  closeBtn.addEventListener("click", function (ev) {
    ev.stopPropagation();
    closeModal();
  });

  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) {
      closeModal();
      return;
    }
    var button = event.target.closest("[data-fk-guide-choice]");
    if (!button || !overlay.contains(button)) return;
    event.preventDefault();
    event.stopPropagation();
    if (fkGuideNavBusy) return;

    var target = Number(button.getAttribute("data-fk-guide-choice"));
    if (remaining.indexOf(target) < 0) return;

    fkGuideNavBusy = true;
    closeModal();
    go(target);
  });
}

function fkContinueNextGuide() {
  if (fkGuideNavBusy) return;
  var now = Date.now();
  if (now - fkLastContinueAt < 350) return;
  fkLastContinueAt = now;

  var state = fkGetGuideNextState();
  if (state.mode === "choices") {
    fkShowGuideChoices();
    return;
  }

  if (state.mode === "restart23") {
    fkResetGuideCycle();
    fkGuideNavBusy = true;
    go(1);
    return;
  }
  fkGuideNavBusy = true;
  go(23);
}

// Catat panduan selesai bila pengguna menekan tombol Selesai di layar selesai (cadangan aman).
if (!window.__fkGuideFinishListenerBound) {
  window.__fkGuideFinishListenerBound = true;
  document.addEventListener("click", function (e) {
    var el = e.target;
    if (el && el.nodeType === 3) el = el.parentElement;
    if (!el || !el.closest) return;
    var finishLink = el.closest("[data-fk-back]");
    if (!finishLink) return;
    var label = (finishLink.textContent || "").replace(/\s+/g, " ").trim();
    if (!/selesai/i.test(label)) return;
    fkRememberGuideCompleted(page);
  }, true);
}

// END FK_GUIDE_CHOICE_MENU_FIX_20261217
  var NAV_KEY = "fk_nav_history";
  var SKIP_BACK_PAGES = [7, 19, 28, 29, 30];
  function currentFileName() {
    return decodeURIComponent((location.pathname.split("/").pop() || ""));
  }
  function isValidBackFile(fname) {
    if (!fname || !/^\d\d-[\w.-]+\.html$/i.test(fname)) return false;
    var num = parseInt(fname.slice(0, 2), 10) || 0;
    return SKIP_BACK_PAGES.indexOf(num) < 0 && fname !== currentFileName();
  }
  function readNavStack() {
    try {
      var raw = sessionStorage.getItem(NAV_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(function (f) {
        var n = parseInt(String(f || "").slice(0, 2), 10) || 0;
        return /^\d\d-[\w.-]+\.html$/i.test(String(f || "")) && SKIP_BACK_PAGES.indexOf(n) < 0;
      }) : [];
    } catch (e) { return []; }
  }
  function recordNavVisit() {
    try {
      var cur = currentFileName();
      if (!cur || !/^\d\d-[\w.-]+\.html$/i.test(cur)) return;
      var num = parseInt(cur.slice(0, 2), 10) || 0;
      if (SKIP_BACK_PAGES.indexOf(num) >= 0) return;
      var backTarget = sessionStorage.getItem("fk_nav_pop_to");
      if (backTarget) {
        sessionStorage.removeItem("fk_nav_pop_to");
        if (backTarget === cur) return;
      }
      var stack = readNavStack();
      if (stack[stack.length - 1] !== cur) stack.push(cur);
      if (stack.length > 25) stack = stack.slice(-25);
      sessionStorage.setItem(NAV_KEY, JSON.stringify(stack));
    } catch (e) {}
  }
  function navigateBack() {
    try {
      var cur = currentFileName();
      var stack = readNavStack();
      if (stack[stack.length - 1] === cur) stack.pop();
      var prev = "";
      while (stack.length) {
        var candidate = stack.pop();
        if (isValidBackFile(candidate)) { prev = candidate; break; }
      }
      if (prev) {
        stack.push(prev);
        sessionStorage.setItem(NAV_KEY, JSON.stringify(stack));
        sessionStorage.setItem("fk_nav_pop_to", prev);
        location.href = prev;
        return;
      }
      var ref = document.referrer || "";
      if (ref && ref.indexOf(location.origin) === 0 && /\/halaman\/([^\/?#]+\.html)/.test(ref)) {
        var refFile = decodeURIComponent(RegExp.$1);
        if (isValidBackFile(refFile)) {
          location.href = refFile;
          return;
        }
      }
      var br = load("break_run", null);
      if (br && typeof br.total === "number" && br.total > 0) {
        location.href = FILES[4] + ".html";
        return;
      }
    } catch (e) {}
    location.href = FILES[1] + ".html";
  }
  window.FukoriaNavigateBack = navigateBack;
  if (page === 7) {
    location.replace(FILES[1] + ".html");
    return;
  }
  recordNavVisit();
  var cloudReloadTimer = null;
  window.addEventListener("fukoria:cloudchange", function () {
    // Perubahan cloud tidak boleh memuat ulang seluruh halaman.
    // Data terbaru tetap disimpan oleh firestore-sync.js.
    if (page === 3) return;

    var active = document.activeElement;

    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) {
      toast("Data dari perangkat lain sudah diterima. Perubahan tersimpan; muat ulang halaman saat aman untuk melihatnya.");
      return;
    }

    clearTimeout(cloudReloadTimer);

    cloudReloadTimer = setTimeout(function () {
      if (document.visibilityState !== "hidden") {
        toast("Data dari perangkat lain sudah diterima. Muat ulang halaman jika ingin memperbarui tampilan.");
      }
    }, 450);
  });
  function toast(msg) {
    var t = document.getElementById("fg-toast");
    if (!t) { t = document.createElement("div"); t.id = "fg-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.className = "show";
    clearTimeout(t._h); t._h = setTimeout(function () { t.className = ""; }, 2600);
  }
  var SOON = "Fitur ini akan berfungsi setelah aplikasi dibangun dengan backend.";

  // ---------- Penyimpanan lokal ----------
  function load(k, d) { if (window.FukoriaData) return window.FukoriaData.load(k, d); try { var v = JSON.parse(localStorage.getItem("fk_" + k)); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v) { if (window.FukoriaData) { window.FukoriaData.save(k, v); return; } try { localStorage.setItem("fk_" + k, JSON.stringify(v)); } catch (e) {} }
  function today() { return dateKey(new Date()); }
  function day() { // statistik harian, otomatis kembali 0 saat ganti hari
    var s = load("day", null);
    if (!s || s.date !== today()) { s = { date: today(), sessions: 0, focusSec: 0, snooze: 2 }; save("day", s); }
    return s;
  }
  function dur() { return load("dur", 25); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function mmss(sec) { sec = Math.max(0, Math.round(sec)); return pad(Math.floor(sec / 60)) + ":" + pad(sec % 60); }
  function hm(sec) { var m = Math.floor(sec / 60), h = Math.floor(m / 60); return h ? h + "j " + (m % 60) + "m" : m + "m"; }
  function setText(sel, t) { var el = $(sel); if (el) el.textContent = t; }
  // ---------- Data Insight: riwayat fokus, check-in, dan jeda ----------
  function wellnessData() {
    var w = load("wellness", null);
    if (!w || typeof w !== "object") w = { checkins: [], breaks: [] };
    if (!Array.isArray(w.checkins)) w.checkins = [];
    if (!Array.isArray(w.breaks)) w.breaks = [];
    return w;
  }
  function saveWellness(w) {
    w.checkins = (w.checkins || []).slice(-500);
    w.breaks = (w.breaks || []).slice(-500);
    save("wellness", w);
  }
  function selectedChoice(name) {
    var el = $('[data-fk-choice="' + name + '"][aria-pressed="true"]');
    return el ? { value: Number(el.getAttribute("data-fk-value")), label: (el.textContent || "").replace(/\s+/g, " ").trim() } : null;
  }
  function captureCheckin(phase) {
    var energy = selectedChoice("energy");
    var clarity = selectedChoice("clarity");
    var difficulty = selectedChoice("difficulty");
    if (!energy && !clarity && !difficulty) return;
    var symptoms = $$('[data-fk-symptom][aria-pressed="true"]').map(function (b) { return b.getAttribute("data-fk-symptom"); });
    var w = wellnessData();
    w.checkins.push({ id: "ci_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7), phase: phase, at: Date.now(), date: today(), energy: energy ? energy.value : null, clarity: clarity ? clarity.value : null, difficulty: difficulty ? difficulty.value : null, symptoms: symptoms });
    saveWellness(w);
  }
  function beginBreakLog() {
    var w = wellnessData(), id = "br_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    w.breaks.push({ id: id, startedAt: Date.now(), date: today(), completed: false });
    saveWellness(w);
    return id;
  }
  function finishBreakLog(id) {
    if (!id) return;
    var w = wellnessData();
    w.breaks.forEach(function (b) { if (b.id === id) { b.completed = true; b.completedAt = Date.now(); } });
    saveWellness(w);
  }
  function recordFocusHistory(seconds, countSession) {
    var rows = load("history", []);
    if (!Array.isArray(rows)) rows = [];
    var key = today(), row = null;
    rows.forEach(function (item) {
      if (!item) return;
      item.date = normalizeDateKey(item.date);
      if (item.date === key && !row) row = item;
    });
    if (!row) { row = { date: key, sessions: 0, focusSec: 0 }; rows.push(row); }
    if (countSession !== false) row.sessions = (Number(row.sessions) || 0) + 1;
    row.focusSec = (Number(row.focusSec) || 0) + Math.max(0, Math.round(seconds));
    rows = rows.filter(function (item) { return item && item.date; });
    rows.sort(function (a, b) { return a.date.localeCompare(b.date); });
    save("history", rows.slice(-90));
  }
  function ring(frac) { // frac 0..1 = sisa waktu
    var c = $('[data-fk="ring"]'); if (!c) return;
    var len = parseFloat(c.getAttribute("stroke-dasharray")) || 0;
    c.setAttribute("stroke-dashoffset", String(len * (1 - Math.max(0, Math.min(1, frac)))));
  }

  // ---------- Sesi fokus ----------
  function run() { return load("run", null); }
  function startRun(min, priorityTasks) { var d = day(); save("break_run", null); save("run", { total: min * 60, end: Date.now() + min * 60000, startedAt: Date.now(), paused: false, left: null, n: d.sessions + 1, priorityTasks: Array.isArray(priorityTasks) ? priorityTasks.slice(0, 3) : [], creditedSec: 0, sessionCounted: false }); }
  function leftOf(r) { return r.paused ? r.left : (r.end - Date.now()) / 1000; }
  function creditRunDelta(r, rawLeft) {
    var used = Math.min(r.total, Math.max(0, r.total - rawLeft));
    var delta = Math.max(0, used - (r.creditedSec || 0));
    if (delta >= 1) {
      var d = day();
      if (!r.sessionCounted) d.sessions += 1;
      d.focusSec += delta;
      save("day", d);
      recordFocusHistory(delta, !r.sessionCounted);
      if (window.FukoriaData && window.FukoriaData.recordFocusSession) {
        window.FukoriaData.recordFocusSession({
          startedAt: r.startedAt || (Date.now() - delta * 1000),
          endedAt: Date.now(),
          plannedSeconds: r.total,
          focusedSeconds: Math.round(delta),
          completed: rawLeft <= 1
        });
      }
    }
    return { used: used, delta: delta };
  }
  function stopRun(credit) { // hentikan sesi; credit = hitung waktu fokusnya
    var r = run(); if (!r) return;
    if (credit) creditRunDelta(r, leftOf(r));
    save("run", null);
    if (!credit) save("break_run", null);
  }
  function enterMicroBreakFromRun() {
    var r = run();
    if (r) {
      var rawLeft = leftOf(r);
      var left = Math.max(0, rawLeft);
      var res = creditRunDelta(r, rawLeft);
      save("break_run", {
        total: r.total,
        elapsed: Math.round(res.used),
        left: Math.round(left),
        startedAt: r.startedAt || Date.now(),
        n: r.n || (day().sessions || 1),
        priorityTasks: Array.isArray(r.priorityTasks) ? r.priorityTasks : [],
        creditedSec: Math.round((r.creditedSec || 0) + res.delta),
        sessionCounted: !!(r.sessionCounted || res.delta >= 1)
      });
      save("run", null);
    }
    go(4);
  }
  function resumeFromBreak(extraMinutes) {
    var br = load("break_run", null);
    var extraSec = Math.max(0, Number(extraMinutes) || 0) * 60;
    if (br && typeof br.total === "number" && br.total > 0) {
      if (extraSec > 0) {
        var newTotal = br.total + extraSec;
        var newLeft = Math.max(0, Number(br.left) || 0) + extraSec;
        save("run", {
          total: newTotal,
          end: Date.now() + newLeft * 1000,
          startedAt: br.startedAt || Date.now(),
          paused: false,
          left: null,
          n: br.n || (day().sessions + 1),
          priorityTasks: Array.isArray(br.priorityTasks) ? br.priorityTasks.slice(0, 3) : getPriorityTasks(),
          creditedSec: br.creditedSec || 0,
          sessionCounted: !!br.sessionCounted
        });
        save("break_run", null);
        go(3);
        return;
      }
      if ((Number(br.left) || 0) > 1) {
        save("run", {
          total: br.total,
          end: Date.now() + br.left * 1000,
          startedAt: br.startedAt || Date.now(),
          paused: false,
          left: null,
          n: br.n || (day().sessions + 1),
          priorityTasks: Array.isArray(br.priorityTasks) ? br.priorityTasks.slice(0, 3) : getPriorityTasks(),
          creditedSec: br.creditedSec || 0,
          sessionCounted: !!br.sessionCounted
        });
        save("break_run", null);
        go(3);
        return;
      }
      startRun(dur(), Array.isArray(br.priorityTasks) && br.priorityTasks.length ? br.priorityTasks : getPriorityTasks());
      go(3);
      return;
    }
    startRun(dur() + (Number(extraMinutes) || 0), getPriorityTasks());
    go(3);
  }
  function endBreakToCheckin() {
    save("run", null);
    save("break_run", null);
    if (window.parent !== window) {
      location.href = "02-pre-session-cognitive-check-in.html";
    } else {
      location.href = "../app.html#halaman/02-pre-session-cognitive-check-in.html";
    }
  }

  // [halaman (null = semua), pola teks tombol, tujuan (angka) atau fungsi]
  var RULES = [
    [null, /fukoria home/, 1],
    [null, /^home\s*home$/, 1],
    [null, /^bar_chart\s*insights$/, 6],
    [null, /^settings\s*pengaturan$/, 8],
    [null, /ganti tema/, 12],
    [null, /^notifikasi\s*notifications$/, 13],
    [null, /^music_note\s*preset/, 14],
    [null, /^shield\s*guardrails/, 8],
    [null, /^tune\s*sesi adaptif$/, 9],
    [null, /^auto_awesome\s*mode konteks/, 10],
    [null, /^person\s*profil & persona$/, 11],
    [null, /^palette\s*tampilan$/, 12],
    [null, /^notifications\s*notifikasi$/, 13],
    [null, /^graphic_eq\s*soundscape$/, 14],
    [null, /^accessibility_new\s*posture check$/, 15],
    [null, /^emoji_events\s*motivasi$/, 16],
    [null, /^database\s*data & privasi$/, 17],
    [null, /^help\s*bantuan$/, 18],
    [[1], /mulai sesi fokus/, function () { if (window.FukoriaSettings && window.FukoriaSettings.canStartSession && !window.FukoriaSettings.canStartSession(1)) return; go(2); }],
    [[2], /mulai sesi fokus/, function () { if (window.FukoriaSettings && window.FukoriaSettings.canStartSession && !window.FukoriaSettings.canStartSession(2)) return; captureCheckin("pre"); startRun(dur(), getPriorityTasks()); go(3); }],
    [[2], /tutup check-in/, 1],
    [[3], /keluar flow/, function () { stopRun(false); go(1); }],
    [[3], /lewati/, function () { enterMicroBreakFromRun(); }],
    [[3], /akhiri/, function () { stopRun(true); go(5); }],
    [[3], /jeda|lanjut/, function (el) { togglePause(el); }],
    [[4], /kembali fokus/, function () { resumeFromBreak(0); }],
    [[4], /\+5 menit fokus|tunda/, function () { resumeFromBreak(5); }],
    [[4], /akhiri/, function () { endBreakToCheckin(); }],
    [[4], /lanjutkan/, function () { fkContinueNextGuide(); }],
    [[5], /lanjut sesi berikutnya/, function () { captureCheckin("post"); go(2); }],
    [[5], /akhiri hari kerja/, function () { captureCheckin("post"); go(6); }],
    [[5], /^tutup\s*close$/, 1],
    [[11], /ganti avatar/, function () { loggedIn() ? go(21) : guestNote(); }],
    [[12], /^mulai sesi$/, 2],
    [[19], /^masuk$/, function () { login(); }],
    [[19], /masuk dengan google/, function () { googleLogin(); }],
    [[19], /^daftar$/, 28],
    [[19], /coba tanpa daftar/, function () { startGuest(); }],
    [[20], /lewati/, function () { setOnboarded(true); go(1); }],
    
    [[21], /tutup|batal/, 11],
    [[22, 23, 24, 25, 26, 27], /^(?:arrow_back\s*)?kembali$/, function () { navigateBack(); }]
  ];

  // ---------- Pilihan tunggal: gaya "terpilih" berpindah ke tombol yang diklik ----------
  function pickGroupOf(el) {
    var p = el.parentElement;
    if (el.tagName !== "BUTTON" || !p || el.hasAttribute("data-multi")) return null;
    var kids = [].filter.call(p.children, function (c) { return c.tagName === "BUTTON"; });
    if (kids.length < 2 || kids.indexOf(el) < 0) return null;
    var sel = kids.filter(function (c) { return c.getAttribute("aria-pressed") === "true"; });
    return sel.length === 1 ? { p: p, kids: kids, sel: sel[0] } : null;
  }
  function swapLook(a, b) {
    var x = [a].concat($$("*", a)), y = [b].concat($$("*", b));
    var n = x.length === y.length ? x.length : 1;
    for (var i = 0; i < n; i++) {
      var c1 = x[i].getAttribute("class") || "", c2 = y[i].getAttribute("class") || "";
      var s1 = x[i].getAttribute("style"), s2 = y[i].getAttribute("style");
      x[i].setAttribute("class", c2); y[i].setAttribute("class", c1);
      s2 === null ? x[i].removeAttribute("style") : x[i].setAttribute("style", s2);
      s1 === null ? y[i].removeAttribute("style") : y[i].setAttribute("style", s1);
    }
    a.removeAttribute("aria-pressed"); b.setAttribute("aria-pressed", "true");
  }
  function pickKey(p) { return "fg_pick_" + page + "_" + [].indexOf.call(document.getElementsByTagName("*"), p); }
  function pickSwap(g, el, keep) {
    swapLook(g.sel, el);
    if (keep) { try { localStorage.setItem(pickKey(g.p), String(g.kids.indexOf(el))); } catch (e) {} }
  }
  function restorePicks() {
    var seen = [];
    $$('button[aria-pressed="true"]').forEach(function (b) {
      var g = pickGroupOf(b); if (!g || seen.indexOf(g.p) >= 0) return; seen.push(g.p);
      var v = null; try { v = localStorage.getItem(pickKey(g.p)); } catch (e) {}
      var i = parseInt(v, 10);
      if (!isNaN(i) && g.kids[i] && g.kids[i] !== g.sel) pickSwap(g, g.kids[i], false);
    });
  }
  // Pilihan ganda (chip): klik untuk menyalakan / mematikan
  function setChip(b, on) {
    var add = (on ? b.dataset.on : b.dataset.off).split(" "), rem = (on ? b.dataset.off : b.dataset.on).split(" ");
    rem.forEach(function (c) { c && b.classList.remove(c); }); add.forEach(function (c) { c && b.classList.add(c); });
    b.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function labelOf(el) {
    return ((el.getAttribute("aria-label") || "") + " " + el.textContent).replace(/\s+/g, " ").trim().toLowerCase();
  }
  function err(form, msg) { var e = $('[data-fk="err"]', form || document); if (e) e.textContent = msg || ""; }
  // ---------- Penyaring kata terlarang (kasar / SARA / ancaman), banyak bahasa ----------
  // WORD = harus cocok sebagai satu kata utuh (aman untuk nama seperti "Shital", "Hancock").
  // STRICT = dicari juga di dalam teks yang dirapatkan ("f.u.c.k", "f u c k").
  // Huruf boleh dipanjangkan ("fuuuck"); angka/simbol pengganti huruf ("f4ck", "b4b1") ikut dikenali.
  var BAD_WORD = [
    // Indonesia / Melayu / daerah
    "anjing","anjir","anjrit","asu","babi","bego","bodoh","bacot","bajingan","bangsat","banci","bencong","bejat","brengsek","keparat","kampret","kampungan","kunyuk","monyet","sialan","setan","iblis","tolol","goblok","idiot","dungu","jancok","jancuk","jancok","cuk","dancok","pantek","pukimak","kimak","lonte","pelacur","jablay","perek","sundal","bispak","kontol","memek","pepek","ngentot","entot","ngewe","coli","colmek","pantat","titit","mampus","gembel","kafir","kapir","laknat","cebong","kadrun","sinting","gila","edan","koplak","kurap",
    // Inggris
    "fuck","fucker","fucking","fck","fuk","motherfucker","shit","shitty","bullshit","shithead","bitch","bitches","bastard","asshole","ass","arse","dick","dickhead","cock","cunt","pussy","slut","whore","hoe","wanker","twat","prick","douche","douchebag","retard","retarded","moron","stupid","idiot","dumbass","jackass","crap","damn","piss","bollocks","bugger","fag","faggot","dyke","tranny","nigger","nigga","niggas","negro","chink","gook","kike","spic","wetback","beaner","coolie","towelhead","raghead","paki","cracker","honky","sandnigger","kys","jerkoff","blowjob","handjob","cum","cumshot","porn","rape","rapist","pedo","pedophile","molest",
    // Spanyol / Portugis / Italia / Prancis / Jerman / Belanda
    "puta","puto","putas","mierda","cabron","pendejo","pendeja","joder","coño","verga","chinga","chingada","maricon","marica","culero","gilipollas","hijueputa","caralho","porra","merda","foda","viado","buceta","filho da puta","cazzo","vaffanculo","stronzo","puttana","troia","merde","putain","connard","connasse","salope","enculé","encule","pute","nique","scheisse","scheiße","arschloch","fotze","hurensohn","wichser","schlampe","kut","kanker","klootzak","hoer","tering",
    // Turki / Arab (latin) / Hindi / Urdu / Rusia / Cina / Jepang / Korea (latin)
    "orospu","siktir","amk","piç","pic","sharmouta","sharmuta","kuss","kos","ibn al kalb","madarchod","behenchod","bhenchod","chutiya","chutiye","bhosdi","bhosdike","gandu","randi","harami","haramzada","lauda","lund","bakchod","blyat","blyad","suka","pizdec","pizda","khuy","huy","ebat","mudak","cao","caonima","shabi","tamade","gou","kuso","chikusho","kisama","shibal","sibal","ssibal","gaesaekki","byungshin","jotna"
  ];
  var BAD_STRICT = ["fuck","motherfucker","bitch","nigger","nigga","faggot","kontol","memek","ngentot","bangsat","jancok","jancuk","pukimak","bajingan","goblok","tolol","madarchod","behenchod","chutiya","shabi","sharmouta"];
  // Aksara non-Latin: dicari sebagai potongan teks
  var BAD_SCRIPT = ["操你","草泥马","艹","妈的","他妈的","傻逼","傻屄","狗娘","去死","滚蛋","王八蛋","畜生","くそ","クソ","死ね","きしょい","馬鹿野郎","씨발","시발","개새끼","병신","좆","지랄","씹","ㅅㅂ","ㅂㅅ","хуй","хуя","блять","блядь","сука","пизд","ебать","ебан","мудак","говно","гондон","كس","شرموطة","ابن الكلب","ابن الحرام","قحبة","عاهرة","كلب","حمار","मादरचोद","बहनचोद","चूतिया","भोसड़ी","गांडू","रंडी","हरामी","คำหยาบ","ไอ้สัตว์","ไอ้เหี้ย","เหี้ย","ควย","หี","สัส","อีดอก","อีตัว"];
  var BAD_PHRASE = ["kill yourself","kill you","kill them","bunuh kamu","bunuh lo","bunuh lu","bunuh kau","mati kau","mati aja","mati saja","mampus lu","go die","go to hell","son of a bitch","your mother","ibu kau","ibu lo","cao ni ma","heil hitler","sieg heil","white power","gas the","exterminate","musnahkan","usir mereka","go back to your country","pulang ke negaramu","ni ma","ta ma de","ibn al kalb","yo mama"];
  var GROUPS = ["islam","muslim","moslem","muslimin","kristen","katolik","protestan","christian","christians","hindu","buddha","budha","buddhist","yahudi","jewish","jews","jew","arab","arabs","papua","batak","jawa","sunda","madura","minang","bugis","dayak","cina","chinese","tionghoa","negro","asian","african","mexican","gay","lesbian","homo","trans"];
  var INSULT = ["babi","anjing","sesat","teroris","terrorist","terrorists","sampah","kotor","bunuh","usir","musnahkan","kill","die","exterminate","hate","benci","bodoh","stupid","dirty","trash","vermin","scum","inferior","rendahan","hina","laknat","penyakit","jijik","disgusting","kafir","pembunuh","murderer","rapist","pemerkosa","bangsat","jahat","evil","cursed","kutukan","dungu","goblok","tolol","idiot","monyet","monkey","pig","dog"];

  function stretch(w) { // "ass" -> a+s{2,} ; "fuck" -> f+u+c+k+
    return (w.match(/(.)\1*/g) || []).map(function (r) { return r.charAt(0).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (r.length > 1 ? "{" + r.length + ",}" : "+"); }).join("");
  }
  var RX_WORD = BAD_WORD.filter(function (w) { return w.indexOf(" ") < 0; }).map(function (w) { return new RegExp("^" + stretch(w) + "$"); });
  var RX_STRICT = BAD_STRICT.map(function (w) { return new RegExp(stretch(w)); });
  var LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "i", "+": "t", "€": "e", "£": "l", "¡": "i" };
  var NONLATIN = "\\u0400-\\u04ff\\u0600-\\u06ff\\u0900-\\u097f\\u0e00-\\u0e7f\\u3040-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af";
  function norm(s) {
    s = String(s || "").toLowerCase();
    try { s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
    return s.replace(/[01345 78@$!|+€£¡]/g, function (c) { return LEET[c] || c; });
  }
  function blocked(text) {
    var raw = String(text || "").toLowerCase();
    if (!raw.trim()) return false;
    var s = norm(raw), i, j;
    for (i = 0; i < BAD_SCRIPT.length; i++) if (raw.indexOf(BAD_SCRIPT[i]) >= 0) return true;
    var clean = s.replace(new RegExp("[^a-z" + NONLATIN + "]+", "g"), " ").trim();
    var toks = clean.split(" ").filter(Boolean);
    for (i = 0; i < toks.length; i++) for (j = 0; j < RX_WORD.length; j++) if (RX_WORD[j].test(toks[i])) return true;
    var joined = " " + toks.join(" ") + " ";
    for (i = 0; i < BAD_PHRASE.length; i++) if (joined.indexOf(" " + BAD_PHRASE[i] + " ") >= 0 || joined.indexOf(" " + norm(BAD_PHRASE[i]) + " ") >= 0) return true;
    var squash = toks.join("");
    for (i = 0; i < RX_STRICT.length; i++) if (RX_STRICT[i].test(squash)) return true;
    var hasGroup = toks.some(function (t) { return GROUPS.indexOf(t) >= 0; });
    if (hasGroup && toks.some(function (t) { return INSULT.indexOf(t) >= 0; })) return true;
    return false;
  }

  // ---------- Validasi email ----------
  var TYPO_DOMAINS = ["gmial.com", "gmai.com", "gamil.com", "gmail.co", "gmail.con", "gmail.cm", "gmal.com", "gnail.com", "gmaill.com", "gmail.comm", "gmeil.com", "gmil.com", "gmail.id", "gmail.co.id", "gmaiil.com", "gemail.com", "yaho.com", "yahooo.com", "outlok.com", "hotmial.com"];
  function checkEmail(v) {
    v = String(v || "").trim().toLowerCase();
    var m = /^([a-z0-9._%+\-]+)@((?:[a-z0-9\-]+\.)+[a-z]{2,})$/.exec(v);
    if (!m || v.length > 254) return { ok: false };
    var local = m[1], dom = m[2];
    if (local.length > 64 || /^\.|\.$|\.\./.test(local) || /(^|\.)-|-(\.|$)/.test(dom)) return { ok: false };
    if (TYPO_DOMAINS.indexOf(dom) >= 0) return { ok: false };
    if (dom === "gmail.com" || dom === "googlemail.com") { // aturan nama pengguna Gmail asli
      var base = local.split("+")[0];
      if (!/^[a-z0-9]+(\.[a-z0-9]+)*$/.test(base) || base.replace(/\./g, "").length < 6 || base.length > 30) return { ok: false };
    }
    return { ok: true, email: v };
  }
  var EMAIL_ERR = "Email belum benar.";
  var FILTER_ERR = "Kata atau kalimat itu tidak diperbolehkan.";


  // ---------- Sesi & identitas (berasal dari Firebase; tamu = BUKAN akun) ----------
  var A = window.FukoriaAuth;
  var SESSION = { kind: "none", user: null };
  var ROLES = ["Pelajar", "Mahasiswa", "Pekerja Jarak Jauh", "Freelancer"];
  var busy = false;
  function loggedIn() { return SESSION.kind === "user" && !!SESSION.user; }
  function isGuest() { return SESSION.kind === "guest"; }
  function profKey() { return "prof_" + (loggedIn() ? SESSION.user.uid : "guest"); }
  function prof() { return load(profKey(), {}); }
  function saveProf(p) { save(profKey(), p); }
  function me() {
    var p = prof(), u = loggedIn() ? SESSION.user : null;
    return { name: (u && u.displayName) || "", email: (u && u.email) || "", role: p.role || "", bio: p.bio || "", nick: p.nick || "" };
  }
  function initials() {
    if (!loggedIn()) return "G";
    var m = me(), n = m.name.trim() || m.email.split("@")[0], p = n.split(/[\s._\-]+/).filter(Boolean);
    return ((p[0] || "?").charAt(0) + (p[1] ? p[1].charAt(0) : "")).toUpperCase();
  }
  function greetName() { var m = me(); return m.nick || m.name.split(" ")[0] || ""; }
  function guestNote() { toast("Login dulu untuk mengedit profil."); }
  function onboarded() { return A ? A.isOnboarded() : false; }
  function setOnboarded(v) { if (A) A.setOnboarded(v); }
  function goNext() { go(onboarded() ? 1 : 20); }
  function flashMsg(type, text) { try { sessionStorage.setItem("fk_vmsg", JSON.stringify({ type: type, text: text })); } catch (e) {} }
  window.Fukoria = { blocked: blocked, checkEmail: checkEmail };

  function snap(b) { return [b].concat($$("*", b)).map(function (n) { return { c: n.getAttribute("class"), s: n.getAttribute("style") }; }); }
  function applySnap(b, sn) {
    var nodes = [b].concat($$("*", b)), n = nodes.length === sn.length ? nodes.length : 1;
    for (var i = 0; i < n; i++) {
      sn[i].c === null ? nodes[i].removeAttribute("class") : nodes[i].setAttribute("class", sn[i].c);
      sn[i].s === null ? nodes[i].removeAttribute("style") : nodes[i].setAttribute("style", sn[i].s);
    }
  }

  // ---------- Aksi akun (semua lewat Firebase; gagal = ditolak) ----------
  function login() {
    if (busy) return;
    var form = $("#auth-login-form");
    var em = form ? form.querySelector('[name="login-email"]') : null;
    var pw = form ? form.querySelector('[name="login-password"]') : null;
    var email = em ? em.value.trim() : "", pass = pw ? pw.value : "";
    var bad = function (m, el) { err(null, m); if (el) el.focus(); };
    if (!email) return bad("Email wajib diisi.", em);
    if (!checkEmail(email).ok) return bad(EMAIL_ERR + " Masukkan alamat email yang valid.", em);
    if (!pass) return bad("Password wajib diisi.", pw);
    if (!A) return bad("Layanan autentikasi tidak tersedia. Muat ulang halaman.");
    busy = true; err(null, "Memeriksa akun…");
    A.signIn(email, pass).then(function (u) {
      busy = false;
      if (!u.emailVerified) { flashMsg("info", "Email kamu belum diverifikasi. Buka email dari Firebase dan klik tautan verifikasi."); go(29); return; }
      goNext();
    }, function (e) { busy = false; err(null, A.msg(e)); });
  }
  function googleLogin() {
    if (busy) return;
    if (!A) return err(null, "Layanan autentikasi tidak tersedia. Muat ulang halaman.");
    busy = true; err(null, "Membuka Google…");
    A.google().then(function () { busy = false; goNext(); }, function (e) { busy = false; err(null, A.msg(e)); });
  }
  function startGuest() { if (A) A.startGuest().then(goNext); else err(null, "Layanan tidak tersedia."); }
  function logout() { if (A) A.signOut(); else go(19); }

  function vmsg(type, text) {
    var el = $('[data-fk="vstatus"]'); if (!el) return;
    el.textContent = text || ""; el.style.color = type === "err" ? "#E07A6E" : type === "ok" ? "#5EEAD4" : "#9CA3AF";
  }
  function tickResend() {
    if (!A) return;
    var left = A.resendLeft(), b = $('[data-fk-act="resend"]');
    setText('[data-fk="resend"]', left > 0 ? "Kirim ulang email (" + left + " dtk)" : "Kirim ulang email verifikasi");
    if (b) { b.disabled = left > 0; b.style.opacity = left > 0 ? ".6" : ""; }
  }
  function verifyCheck(silent) {
    if (!A || busy) return;
    busy = true; if (!silent) vmsg("info", "Memeriksa status verifikasi…");
    A.refresh().then(function (ok) {
      busy = false;
      if (ok) { vmsg("ok", "Email terverifikasi. Mengalihkan…"); setTimeout(goNext, 700); }
      else if (!silent) vmsg("err", "Email belum terverifikasi. Klik tautan di email dari Firebase (cek juga folder Spam), lalu tekan tombol ini lagi.");
    }, function (e) { busy = false; if (!silent) vmsg("err", A.msg(e)); });
  }
  function verifyResend() {
    if (!A || busy) return;
    busy = true; vmsg("info", "Mengirim email verifikasi…");
    A.resend().then(function () { busy = false; vmsg("ok", "Email verifikasi telah dikirim ulang. Cek inbox dan folder Spam."); tickResend(); },
      function (e) { busy = false; vmsg("err", e && e.code === "cooldown" ? "Tunggu " + e.left + " detik sebelum mengirim ulang." : "Email verifikasi gagal dikirim: " + A.msg(e)); });
  }
  function initVerify() {
    setText('[data-fk="email"]', (SESSION.user && SESSION.user.email) || "email kamu");
    try { var m = JSON.parse(sessionStorage.getItem("fk_vmsg")); sessionStorage.removeItem("fk_vmsg"); if (m) vmsg(m.type, m.text); } catch (e) {}
    tickResend(); setInterval(tickResend, 1000);
    window.addEventListener("focus", function () { verifyCheck(true); });
  }
  function initLoginMsg() { // pesan dari halaman lain (mis. layanan gagal dimuat)
    try { var m = JSON.parse(sessionStorage.getItem("fk_vmsg")); sessionStorage.removeItem("fk_vmsg"); if (m) err(null, m.text); } catch (e) {}
  }

  // ---------- Profil ----------
  function applyIdentity() {
    var ini = initials(), g = !loggedIn();
    $$('[aria-label^="Profil "]').forEach(function (a) {
      if (a.textContent.trim() !== "AP") return;
      a.setAttribute("data-profile", "1");
      a.setAttribute("aria-label", g ? "Profil tamu: login untuk mengedit" : "Profil " + (me().name || me().email));
      var s = $("span", a); if (s) s.textContent = ini;
      if (g) { a.setAttribute("aria-disabled", "true"); a.title = "Login untuk mengedit profil"; a.style.opacity = ".65"; a.style.cursor = "not-allowed"; }
    });
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), hits = [], n;
    while ((n = w.nextNode())) if (n.nodeValue.trim() === "AP") hits.push(n);
    hits.forEach(function (t) { t.nodeValue = t.nodeValue.replace("AP", ini); });
  }
  function accountBox(host) {
    if (!host) return;
    var d = document.createElement("div");
    d.style.cssText = "display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:14px;padding-top:14px;border-top:1px solid rgba(255,255,255,.08)";
    var t = document.createElement("span"); t.style.cssText = "font-size:13px;color:#9CA3AF;flex:1;min-width:180px";
    var b = document.createElement("button"); b.type = "button";
    b.style.cssText = "min-height:40px;padding:0 16px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#E8E6E3;font-size:14px;font-weight:600";
    if (loggedIn()) { t.textContent = "Masuk sebagai " + SESSION.user.email; b.textContent = "Keluar"; b.setAttribute("data-fk-act", "logout"); }
    else { t.textContent = "Mode tamu: tidak ada akun dan data akun. Login untuk mengedit profil."; b.textContent = "Masuk / Daftar"; b.setAttribute("data-go", "19"); }
    d.appendChild(t); d.appendChild(b); host.appendChild(d);
  }
  function initNick(inp) {
    if (!inp) return;
    var committed = prof().nick || "", t;
    inp.value = committed; inp.placeholder = "Nama panggilan"; inp.maxLength = 30;
    var warn = document.createElement("p"); warn.setAttribute("role", "alert");
    warn.style.cssText = "color:#E07A6E;font-size:12px;min-height:1.1em;margin:4px 0 0";
    inp.parentElement.appendChild(warn);
    var prev = $("#nick-preview");
    function paint(v) { if (prev) prev.textContent = v || greetName() || "Teman"; }
    function commit(v) { var p = prof(); p.nick = v; saveProf(p); committed = v; }
    inp.addEventListener("input", function () {
      var v = inp.value.trim(); clearTimeout(t);
      if (blocked(v)) { warn.textContent = FILTER_ERR + " Nama panggilan tetap \"" + (committed || greetName() || "Teman") + "\"."; paint(committed); return; }
      warn.textContent = ""; paint(v); t = setTimeout(function () { commit(v); }, 600);
    });
    inp.addEventListener("blur", function () {
      clearTimeout(t);
      if (blocked(inp.value)) { inp.value = committed; warn.textContent = ""; paint(committed); } else commit(inp.value.trim());
    });
    paint(committed);
  }
  var roleShow = null;
  function initRoleChips() {
    var chips = $$("button").filter(function (b) { return /^(Pelajar|Mahasiswa|Pekerja Remote|Freelancer)$/.test(b.textContent.trim()); });
    if (chips.length < 4) return;
    var on = chips.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0] || chips[1];
    var off = chips.filter(function (b) { return b !== on; })[0], snOn = snap(on), snOff = snap(off);
    roleShow = function (idx) {
      chips.forEach(function (b, i) { applySnap(b, i === idx ? snOn : snOff); if (i === idx) b.setAttribute("aria-pressed", "true"); else b.removeAttribute("aria-pressed"); });
    };
    chips.forEach(function (b, i) { b.setAttribute("data-role", String(i)); });
    roleShow(ROLES.indexOf(me().role)); // belum memilih = tidak ada yang terpilih
  }
  function selectRole(i) { if (!roleShow) return; roleShow(i); var p = prof(); p.role = ROLES[i]; saveProf(p); }
  function initEdit() {
    var g = !loggedIn(), m = me();
    var q = function (k) { return $('[data-fk="' + k + '"]'); };
    var name = q("p-name"), email = q("p-email"), role = q("p-role"), bio = q("p-bio");
    if (name) name.value = m.name; if (email) email.value = m.email; if (bio) bio.value = m.bio;
    if (role) role.value = ROLES.indexOf(m.role) >= 0 ? m.role : "";
    if (g) {
      var note = q("guestnote"); if (note) note.hidden = false;
      $$("input, select").forEach(function (x) { x.disabled = true; });
      var sb = $('[data-fk-act="saveprofile"]'); if (sb) { sb.disabled = true; sb.style.opacity = ".5"; }
    }
  }
  function saveProfile() {
    if (!loggedIn()) return guestNote();
    if (busy) return;
    var q = function (k) { return $('[data-fk="' + k + '"]'); };
    var m = me(), name = q("p-name"), role = q("p-role"), bio = q("p-bio"), pw0 = q("p-pw0"), pw1 = q("p-pw1"), pw2 = q("p-pw2");
    var nv = name.value.trim(), bv = bio.value.trim(), reverted = [];
    if (nv.length < 2) return err(null, "Isi nama lengkap kamu (minimal 2 huruf).");
    if (blocked(nv)) { name.value = m.name; nv = m.name; reverted.push("Nama"); }
    if (blocked(bv)) { bio.value = m.bio; bv = m.bio; reverted.push("Bio"); }
    var wantPw = !!(pw0.value || pw1.value || pw2.value);
    if (wantPw) {
      if (!pw0.value || !pw1.value || !pw2.value) return err(null, "Isi password lama, password baru, dan konfirmasi.");
      if (pw1.value.length < 8) return err(null, "Password baru minimal 8 karakter.");
      if (pw1.value !== pw2.value) return err(null, "Konfirmasi password baru tidak cocok.");
    }
    busy = true; err(null, "Menyimpan…");
    var chain = Promise.resolve();
    if (wantPw) chain = chain.then(function () { return A.changePassword(pw0.value, pw1.value); });
    if (nv && nv !== m.name) chain = chain.then(function () { return A.updateName(nv); });
    chain.then(function () {
      var p = prof(); p.role = role.value; p.bio = bv; saveProf(p);
      pw0.value = pw1.value = pw2.value = ""; busy = false;
      if (reverted.length) { err(null, reverted.join(" dan ") + " mengandung kata yang tidak diperbolehkan, jadi dikembalikan ke isi sebelumnya. Perubahan lain sudah disimpan."); return; }
      toast("Perubahan profil disimpan."); go(11);
    }, function (e) { busy = false; err(null, wantPw && /wrong-password|invalid-credential/.test((e && e.code) || "") ? "Password lama salah." : A.msg(e)); });
  }


  if (!window.__fkCoreClickBound) {
  window.__fkCoreClickBound = true;
  document.addEventListener("click", function (e) {
    var el = e.target.closest("a, button, [role=button]");
    if (!el || el.closest("#fk-assistant") || el.closest("#fk-guide-choice-menu")) return;
    if (el.hasAttribute("data-fk-back")) {
      e.preventDefault();
      // FK_FIX_PALMING_FINISH_TO_WORKSPACE_20261217
      var backLabel = (el.textContent || "").replace(/\s+/g, " ").trim();

      // Setelah Palming Mata selesai, langsung kembali ke Workspace.
      if (page === 27 && /^selesai$/i.test(backLabel)) {
        go(1);
        return;
      }

      // Navigasi kembali halaman lain tetap menggunakan aturan sebelumnya.
      navigateBack();
      return;
    }
    if (el.hasAttribute("data-fk-guide-control")) return;
    // Halaman onboarding mengelola seluruh kliknya sendiri.
    if (page === 20) return;

    // Ikon mata password: tampilkan / sembunyikan
    var eyeIcon = el.tagName === "BUTTON" && el.querySelector(".material-symbols-outlined");
    if (eyeIcon && /^visibility(_off)?$/.test(eyeIcon.textContent.trim())) {
      var inp = el.parentElement && el.parentElement.querySelector("input");
      if (inp) {
        e.preventDefault();
        var show = inp.type === "password";
        inp.type = show ? "text" : "password";
        eyeIcon.textContent = show ? "visibility_off" : "visibility";
        el.setAttribute("aria-label", show ? "Sembunyikan password" : "Tampilkan password");
        return;
      }
    }
    if (el.hasAttribute("data-fk-task-add")) { e.preventDefault(); addTask(); return; }
    if (el.hasAttribute("data-fk-task-delete")) { e.preventDefault(); deleteTask(el.getAttribute("data-fk-task-delete")); return; }
    if (el.hasAttribute("data-insight-range")) { e.preventDefault(); return; }
    if (el.hasAttribute("data-fk-choice")) {
      e.preventDefault();
      var choiceName = el.getAttribute("data-fk-choice");
      $$('[data-fk-choice="' + choiceName + '"]').forEach(function (b) { b.setAttribute("aria-pressed", b === el ? "true" : "false"); b.classList.toggle("fg-insight-choice-selected", b === el); });
      if (page === 2 && window.FukoriaSettings && window.FukoriaSettings.updateCheckinRecommendation) window.FukoriaSettings.updateCheckinRecommendation();
      return;
    }
    if (el.hasAttribute("data-profile")) { // avatar profil: tamu tidak bisa membuka
      if (!loggedIn()) { e.preventDefault(); e.stopPropagation(); guestNote(); return; }
      if (page === 8) return;
      e.preventDefault(); go(11); return;
    }
    if (el.hasAttribute("data-role")) { e.preventDefault(); selectRole(+el.getAttribute("data-role")); return; }
    if (el.hasAttribute("data-fk-time")) {
      e.preventDefault();
      var timeValue = el.getAttribute("data-fk-time");
      $$('[data-fk-time]').forEach(function (b) {
        var active = b === el; b.setAttribute("aria-pressed", active ? "true" : "false");
        (b.getAttribute(active ? "data-off" : "data-on") || "").split(/\s+/).filter(Boolean).forEach(function (c) { b.classList.remove(c); });
        (b.getAttribute(active ? "data-on" : "data-off") || "").split(/\s+/).filter(Boolean).forEach(function (c) { b.classList.add(c); });
      });
      var oldProfile = load("profile", {}) || {}; oldProfile.routine = oldProfile.routine || {}; oldProfile.routine.productiveTime = timeValue; save("profile", oldProfile);
      return;
    }
    if (el.hasAttribute("data-go")) { e.preventDefault(); go(+el.getAttribute("data-go")); return; }
    if (el.hasAttribute("data-multi")) { e.preventDefault(); setChip(el, el.getAttribute("aria-pressed") !== "true"); return; }
    if (el.hasAttribute("data-fk-dur")) { e.preventDefault(); save("dur", +el.getAttribute("data-fk-dur")); window.dispatchEvent(new CustomEvent("fukoria:dur-changed", { detail: { focus: dur() } })); renderHome(); return; }
    if (el.hasAttribute("data-fk-step")) { e.preventDefault(); save("dur", Math.max(5, Math.min(120, dur() + +el.getAttribute("data-fk-step")))); window.dispatchEvent(new CustomEvent("fukoria:dur-changed", { detail: { focus: dur() } })); renderHome(); return; }
    var act = el.getAttribute("data-fk-act");
    if (act === "break-resume") { e.preventDefault(); resumeFromBreak(0); return; }
    if (act === "break-add5") { e.preventDefault(); resumeFromBreak(5); return; }
    if (act === "break-end") { e.preventDefault(); endBreakToCheckin(); return; }
    if (act === "break-stretch") {
      e.preventDefault();
      e.stopPropagation();

      // FK_FIX_GUIDE_SEQUENCE_RESTORE_20261217
      // Gunakan satu pengendali urutan panduan untuk halaman Micro-Break.
      fkContinueNextGuide();
      return;
    }
    if (act === "resend") { e.preventDefault(); verifyResend(); return; }
    if (act === "vcheck") { e.preventDefault(); verifyCheck(false); return; }
    if (act === "vback" || act === "logout") { e.preventDefault(); logout(); return; }
    if (act === "google") { e.preventDefault(); googleLogin(); return; }
    if (act === "saveprofile") { e.preventDefault(); saveProfile(); return; }
    if (act === "onboard-done") {
      e.preventDefault();
      var goalMap = {"Fokus belajar":"focus", "Kurangi lelah mata":"eye_rest", "Cegah burnout":"burnout_prevention", "Tidur lebih teratur":"regular_sleep"};
      save("goals", $$("[data-multi][aria-pressed=true]").map(function (b) { return goalMap[b.dataset.key] || b.dataset.key; }));
      var finalProfile = load("profile", {}) || {}; finalProfile.routine = finalProfile.routine || {};
      var chosenTime = $("[data-fk-time][aria-pressed=true]"); if (chosenTime) finalProfile.routine.productiveTime = chosenTime.getAttribute("data-fk-time");
      save("profile", finalProfile);
      setOnboarded(true); go(1); return;
    }
    if (act === "register") return; // ditangani saat form dikirim

    var label = labelOf(el);
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i];
      if (r[0] && r[0].indexOf(page) < 0) continue;
      if (!r[1].test(label)) continue;
      e.preventDefault();
      typeof r[2] === "function" ? r[2](el) : go(r[2]);
      return;
    }
    var grp = pickGroupOf(el);
    if (grp) { e.preventDefault(); if (el !== grp.sel) pickSwap(grp, el, true); return; }
    if (el.tagName === "A" && (el.getAttribute("href") || "#") === "#") e.preventDefault();
    if (el.type === "submit") return;
    var p = el.parentElement, group = p ? p.querySelectorAll(":scope > button") : [];
    if (el.tagName === "BUTTON" && group.length >= 2) {
      group.forEach(function (b) { b.classList.remove("fg-picked"); });
      el.classList.add("fg-picked");
    } else {
      /* Notifikasi placeholder dinonaktifkan. */
    }
  }, true);
  }

  // ---------- Form: login & daftar (Firebase) ----------
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (f.closest && f.closest("#fk-assistant")) return;
    e.preventDefault();
    var kind = f.getAttribute("data-fk");
    if (kind === "register") {
      if (busy) return;
      var v = function (n) { return (f.elements[n] && f.elements[n].value || "").trim(); };
      var raw = function (n) { return f.elements[n] ? f.elements[n].value : ""; };
      if (v("nama").length < 2) return err(f, "Isi nama lengkap kamu.");
      if (blocked(v("nama"))) return err(f, "Nama mengandung kata yang tidak diperbolehkan.");
      if (!v("email")) return err(f, "Email wajib diisi.");
      if (!checkEmail(v("email")).ok) return err(f, EMAIL_ERR + " Masukkan alamat email yang valid.");
      if (!raw("pw")) return err(f, "Password wajib diisi.");
      if (raw("pw").length < 8) return err(f, "Password minimal 8 karakter.");
      if (raw("pw") !== raw("pw2")) return err(f, "Konfirmasi password tidak cocok.");
      if (!f.elements.setuju.checked) return err(f, "Centang pernyataan di atas untuk melanjutkan.");
      if (!A) return err(f, "Layanan autentikasi tidak tersedia. Muat ulang halaman.");
      var email = checkEmail(v("email")).email;
      busy = true; err(f, "Membuat akun…");
      A.signUp(v("nama"), email, raw("pw")).then(function (r) {
        busy = false;
        if (r.sent) flashMsg("ok", "Email verifikasi telah dikirim ke " + email + ". Buka email dan klik tautannya.");
        else flashMsg("err", "Akun dibuat, tetapi email verifikasi gagal dikirim: " + A.msg(r.error) + " Tekan Kirim ulang untuk mencoba lagi.");
        go(29);
      }, function (e2) { busy = false; err(f, A.msg(e2)); });
      return;
    }
    if (page === 19) { login(); return; }
    /* Notifikasi placeholder dinonaktifkan. */
  }, true);
  document.addEventListener("dragstart", function (e) { if (e.target.tagName === "IMG" || e.target.tagName === "A") e.preventDefault(); });

  // ---------- F11: layar penuh aplikasi (dokumen utama app.html) ----------
  document.addEventListener("keydown", function (e) {
    if (e.key !== "F11" || window.fukoriaDesktop) return;
    e.preventDefault();

    try {
      var hostDoc = document;

      // Gunakan dokumen utama agar fullscreen tidak hilang
      // ketika halaman di dalam iframe berganti.
      if (window.parent && window.parent !== window) {
        try {
          if (window.parent.document) hostDoc = window.parent.document;
        } catch (parentError) {}
      }

      if (hostDoc.fullscreenElement) {
        hostDoc.exitFullscreen();
      } else {
        hostDoc.documentElement.requestFullscreen();
      }
    } catch (x) {}
  });


  // ---------- Tugas Hari Ini ----------
  function tasks() {
    var value = load("tasks", []);
    return Array.isArray(value) ? value : [];
  }
  function saveTasks(items) { save("tasks", items); }

  // ---------- Tugas prioritas Pre-Session ----------
  function getPriorityTasks() {
    return tasks()
      .filter(function (item) {
        return item && !item.completed &&
          typeof item.text === "string" && item.text.trim();
      })
      .slice(0, 3)
      .map(function (item) {
        return { id: item.id, text: item.text.trim() };
      });
  }

  function renderFocusTaskSnapshot() {
    var container = $("#fk-active-focus-tasks");
    if (!container) return;
    while (container.firstChild) container.removeChild(container.firstChild);
    var current = tasks().filter(function (item) { return item && !item.completed && typeof item.text === "string" && item.text.trim(); });
    var activeRun = run(), selected = activeRun && Array.isArray(activeRun.priorityTasks) ? activeRun.priorityTasks : [];
    if (selected.length) {
      var ids = selected.map(function (item) { return item.id; });
      current = current.filter(function (item) { return ids.indexOf(item.id) >= 0; });
    }
    current.slice(0, 3).forEach(function (item) {
      var li = document.createElement("li"), dot = document.createElement("span"), label = document.createElement("span");
      li.className = "flex items-center gap-gutter-sm text-body-md text-text-primary";
      dot.className = "w-2.5 h-2.5 rounded-full bg-accent-focus shrink-0";
      label.className = "min-w-0 break-words"; label.textContent = item.text;
      li.appendChild(dot); li.appendChild(label); container.appendChild(li);
    });
    if (!container.children.length) { var empty = document.createElement("li"); empty.className = "text-sm text-text-secondary"; empty.textContent = "Belum ada tugas aktif. Tambahkan tugas dari Dashboard."; container.appendChild(empty); }
  }

  function renderPriorityTasks() {
    var container = $("#fk-priority-task-list");
    if (!container) return;

    while (container.firstChild) container.removeChild(container.firstChild);

    var items = getPriorityTasks();

    if (!items.length) {
      var empty = document.createElement("p");
      empty.className = "text-sm text-text-secondary py-2";
      empty.textContent = "Belum ada tugas aktif. Tambahkan tugas melalui Workspace terlebih dahulu.";
      container.appendChild(empty);
      return;
    }

    items.forEach(function (item, index) {
      var row = document.createElement("div");
      row.className = "flex items-center gap-gutter-sm min-h-[40px]";

      var number = document.createElement("span");
      number.className = "text-label-lg text-text-secondary tabular-nums";
      number.textContent = (index + 1) + ".";

      var label = document.createElement("span");
      label.className = "w-full min-w-0 py-1 text-body-md text-text-primary break-words";
      label.textContent = item.text;

      row.appendChild(number);
      row.appendChild(label);
      container.appendChild(row);
    });
  }
  function renderTasks() {
    var list = $("#fk-task-list"), count = $("#fk-task-count");
    if (!list || !count) return;
    var items = tasks();
    count.textContent = items.length + " tugas";
    while (list.firstChild) list.removeChild(list.firstChild);
    if (!items.length) {
      var empty = document.createElement("li");
      empty.className = "text-sm text-text-secondary px-gutter-sm py-2";
      empty.textContent = "Belum ada tugas. Tambahkan tugas yang ingin kamu selesaikan hari ini.";
      list.appendChild(empty);
      return;
    }
    items.forEach(function (item) {
      if (!item || typeof item.text !== "string") return;
      var row = document.createElement("li");
      row.className = "flex items-center gap-gutter-md min-h-[44px] px-gutter-sm rounded-md hover:bg-bg-elevated/50 transition-colors duration-state-change";
      var check = document.createElement("input");
      check.type = "checkbox";
      check.checked = !!item.completed;
      check.className = "w-5 h-5 rounded-sm bg-bg-primary/60 border-border-subtle text-accent-focus focus:ring-accent-focus";
      check.setAttribute("data-fk-task-toggle", item.id);
      check.setAttribute("aria-label", "Tandai selesai: " + item.text);
      var label = document.createElement("span");
      label.className = "text-body-md text-text-primary flex-1 min-w-0 break-words";
      label.textContent = item.text;
      if (item.completed) {
        label.style.textDecoration = "line-through";
        label.style.opacity = "0.55";
      }
      var remove = document.createElement("button");
      remove.type = "button";
      remove.setAttribute("data-fk-task-delete", item.id);
      remove.setAttribute("aria-label", "Hapus tugas: " + item.text);
      remove.title = "Hapus tugas";
      remove.className = "inline-flex items-center justify-center rounded-md p-2 text-text-secondary hover:text-red-400 hover:bg-bg-primary/50 focus:outline-none focus:ring-2 focus:ring-accent-focus";
      var icon = document.createElement("span");
      icon.className = "material-symbols-outlined";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "delete";
      remove.appendChild(icon);
      row.appendChild(check);
      row.appendChild(label);
      row.appendChild(remove);
      list.appendChild(row);
    });
  }
  function addTask() {
    var input = $("#fk-task-input");
    if (!input) return;
    var textValue = input.value.trim();
    if (!textValue) { input.focus(); toast("Tulis tugas terlebih dahulu."); return; }
    var items = tasks();
    items.unshift({ id: "task_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8), text: textValue, completed: false, createdAt: Date.now() });
    saveTasks(items);
    input.value = "";
    renderTasks();
    input.focus();
    toast("Tugas berhasil ditambahkan.");
  }
  function deleteTask(id) {
    if (!id) return;
    var items = tasks();
    var next = items.filter(function (item) { return item && item.id !== id; });
    if (next.length === items.length) return;
    saveTasks(next);
    renderTasks();
    toast("Tugas dihapus.");
  }
  function toggleTask(id, checked) {
    if (!id) return;
    var items = tasks();
    var found = false;
    items.forEach(function (item) {
      if (item && item.id === id) { item.completed = !!checked; found = true; }
    });
    if (!found) return;
    saveTasks(items);
    renderTasks();
  }
  function initTasks() {
    var input = $("#fk-task-input"), list = $("#fk-task-list");
    if (!input || !list || input.getAttribute("data-fk-task-ready") === "1") return;
    input.setAttribute("data-fk-task-ready", "1");
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); addTask(); }
    });
    list.addEventListener("change", function (e) {
      var target = e.target;
      if (target && target.hasAttribute("data-fk-task-toggle")) {
        toggleTask(target.getAttribute("data-fk-task-toggle"), target.checked);
      }
    });
    renderTasks();
  }

  // ---------- Insight & Burnout Radar ----------
  var insightRange = 7;
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function normalizeDateKey(value) {
    var match = String(value || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    return match ? match[1] + "-" + pad(Number(match[2])) + "-" + pad(Number(match[3])) : "";
  }
  function lastDays(n) {
    var out = [], now = new Date();
    for (var i = n - 1; i >= 0; i--) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); out.push(dateKey(d)); }
    return out;
  }
  function safePct(n) { return Math.max(0, Math.min(100, Math.round(n || 0))); }
  function drawInsightLineChart(container, labels, values, options) {
    if (!container) return;
    options = options || {};
    container.textContent = "";
    var valid = values.filter(function (v) { return v !== null && isFinite(v); });
    if (!valid.length) {
      var empty = document.createElement("p");
      empty.className = "text-sm text-slate-400 py-12 text-center";
      empty.textContent = options.emptyText || "Belum ada catatan pada periode ini.";
      container.appendChild(empty);
      return;
    }
    var ns = "http://www.w3.org/2000/svg", width = 720, height = 270;
    var left = 58, right = 18, top = 18, bottom = 48;
    var plotW = width - left - right, plotH = height - top - bottom;
    var max = options.maxValue || Math.max(1, Math.ceil(Math.max.apply(null, valid) * 1.18));
    var min = options.minValue || 0;
    function x(i) { return left + (labels.length <= 1 ? plotW / 2 : i * plotW / (labels.length - 1)); }
    function y(v) { return top + plotH - ((v - min) / Math.max(1, max - min)) * plotH; }
    function el(tag, attrs, text) {
      var node = document.createElementNS(ns, tag);
      Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
      if (text !== undefined) node.textContent = text;
      return node;
    }
    var svg = el("svg", { viewBox: "0 0 " + width + " " + height, role: "img", "aria-label": options.ariaLabel || "Grafik garis Insight Fukoria", width: "100%", height: height, preserveAspectRatio: "xMidYMid meet" });
    for (var g = 0; g <= 4; g++) {
      var gy = top + plotH * g / 4, gv = max - (max - min) * g / 4;
      svg.appendChild(el("line", { x1: left, y1: gy, x2: width - right, y2: gy, stroke: "rgba(148,163,184,.18)", "stroke-width": 1 }));
      var tick = options.tickFormat ? options.tickFormat(gv) : String(Math.round(gv));
      svg.appendChild(el("text", { x: left - 10, y: gy + 4, fill: "#94a3b8", "font-size": 11, "text-anchor": "end" }, tick));
    }
    var path = "", started = false;
    values.forEach(function (v, i) {
      if (v === null || !isFinite(v)) { started = false; return; }
      path += (started ? " L " : " M ") + x(i).toFixed(1) + " " + y(v).toFixed(1);
      started = true;
    });
    svg.appendChild(el("path", { d: path, fill: "none", stroke: options.lineColor || "#38bdf8", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    values.forEach(function (v, i) {
      if (v === null || !isFinite(v)) return;
      var circle = el("circle", { cx: x(i), cy: y(v), r: 5, fill: options.lineColor || "#38bdf8", stroke: "#0f172a", "stroke-width": 2 });
      var title = el("title", {}, labels[i] + ": " + (options.valueFormat ? options.valueFormat(v) : v));
      circle.appendChild(title); svg.appendChild(circle);
      if (labels.length <= 10 || i % Math.ceil(labels.length / 7) === 0 || i === labels.length - 1) {
        svg.appendChild(el("text", { x: x(i), y: height - 17, fill: "#94a3b8", "font-size": 11, "text-anchor": "middle" }, labels[i]));
      }
    });
    container.appendChild(svg);
    var legend = document.createElement("p"); legend.className = "text-xs text-slate-400 mt-2";
    legend.textContent = options.legend || "Setiap titik mewakili catatan aktual pada tanggal/waktu tersebut.";
    container.appendChild(legend);
  }
  function renderInsights() {
    var days = lastDays(insightRange), daySet = {};
    days.forEach(function (d) { daySet[d] = true; });
    var history = load("history", []); if (!Array.isArray(history)) history = [];
    var historyByDate = {};
    history.forEach(function (r) {
      var key = r && normalizeDateKey(r.date);
      if (!key) return;
      if (!historyByDate[key]) historyByDate[key] = { date: key, sessions: 0, focusSec: 0 };
      historyByDate[key].sessions += Number(r.sessions) || 0;
      historyByDate[key].focusSec += Number(r.focusSec) || 0;
    });
    var todayStats = day(), todayKey = today();
    if ((Number(todayStats.sessions) || 0) > 0 || (Number(todayStats.focusSec) || 0) > 0 || !historyByDate[todayKey]) {
      historyByDate[todayKey] = {
        date: todayKey,
        sessions: Number(todayStats.sessions) || 0,
        focusSec: Number(todayStats.focusSec) || 0
      };
    }
    var hist = Object.keys(historyByDate).filter(function (key) { return !!daySet[key]; }).map(function (key) { return historyByDate[key]; });
    var w = wellnessData();
    var checkins = w.checkins.filter(function (c) { return c && daySet[normalizeDateKey(c.date)]; });
    var breaks = w.breaks.filter(function (b) { return b && daySet[normalizeDateKey(b.date)]; });
    var totalFocus = hist.reduce(function (a, r) { return a + (Number(r.focusSec) || 0); }, 0);
    var totalSessions = hist.reduce(function (a, r) { return a + (Number(r.sessions) || 0); }, 0);
    var completedBreaks = breaks.filter(function (b) { return b.completed; }).length;
    var energyRows = checkins.filter(function (c) { return Number(c.energy) >= 1 && Number(c.energy) <= 5; });
    var avgEnergy = energyRows.length ? energyRows.reduce(function (a, c) { return a + Number(c.energy); }, 0) / energyRows.length : null;
    var avgClarityRows = checkins.filter(function (c) { return Number(c.clarity) >= 1 && Number(c.clarity) <= 3; });
    var avgClarity = avgClarityRows.length ? avgClarityRows.reduce(function (a, c) { return a + Number(c.clarity); }, 0) / avgClarityRows.length : null;
    var difficultyRows = checkins.filter(function (c) { return Number(c.difficulty) >= 1 && Number(c.difficulty) <= 3; });
    var avgDifficulty = difficultyRows.length ? difficultyRows.reduce(function (a, c) { return a + Number(c.difficulty); }, 0) / difficultyRows.length : null;
    var symptomLabels = { eye: "Mata kering", neck: "Tegang leher", headache: "Sakit kepala" };
    var symptomCounts = {};
    checkins.forEach(function (c) {
      (Array.isArray(c.symptoms) ? c.symptoms : []).forEach(function (symptom) {
        if (symptomLabels[symptom]) symptomCounts[symptom] = (symptomCounts[symptom] || 0) + 1;
      });
    });
    var symptomSummary = Object.keys(symptomCounts).sort(function (a, b) {
      return symptomCounts[b] - symptomCounts[a];
    }).slice(0, 3).map(function (key) {
      return symptomLabels[key] + " (" + symptomCounts[key] + ")";
    }).join(", ") || "Belum ada keluhan tercatat.";
    var focusLimit = Number(load("limit", 8)) * 3600 * Math.max(1, days.length);
    var loadPct = safePct(totalFocus / Math.max(1, focusLimit) * 100);
    var missedPct = breaks.length ? safePct((breaks.length - completedBreaks) / breaks.length * 100) : null;
    // Burnout Radar adaptif berdasarkan indikator yang sudah tersedia.
    var fatigueParts = [];
    var fatigueWeight = 0;
    var fatigueSignals = 0;

    if (energyRows.length > 0 && avgEnergy !== null) {
      fatigueParts.push(((5 - avgEnergy) / 4 * 100) * 45);
      fatigueWeight += 45;
      fatigueSignals++;
    }

    if (hist.length > 0 && (totalSessions > 0 || totalFocus > 0)) {
      fatigueParts.push(loadPct * 35);
      fatigueWeight += 35;
      fatigueSignals++;
    }

    if (breaks.length > 0 && missedPct !== null) {
      fatigueParts.push(missedPct * 20);
      fatigueWeight += 20;
      fatigueSignals++;
    }

    var enough = fatigueWeight > 0;
    var fatigue = enough
      ? safePct(fatigueParts.reduce(function (a, b) { return a + b; }, 0) / fatigueWeight)
      : null;
    var scoreEl = $('[data-insight="fatigue-score"]');
    if (scoreEl) scoreEl.textContent = fatigue === null ? "—" : fatigue + " / 100";
    var fill = $('[data-insight="fatigue-fill"]'); if (fill) fill.style.width = (fatigue === null ? 0 : fatigue) + "%";
    var status = $('[data-insight="fatigue-status"]');
    if (status) status.textContent = fatigue === null ? "MENUNGGU DATA" : fatigueSignals < 2 ? "DATA AWAL" : fatigue >= 70 ? "BEBAN TINGGI" : fatigue >= 45 ? "PERLU DIPERHATIKAN" : "RELATIF TERKENDALI";
    setText('[data-insight="fatigue-explain"]', fatigue === null ? "Belum ada indikator yang tercatat pada periode ini. Mulai gunakan timer fokus, check-in energi, atau fitur jeda." : fatigueSignals < 2 ? "Skor awal berdasarkan satu jenis indikator. Tambahkan catatan energi, fokus, atau jeda agar penilaian menjadi lebih lengkap." : fatigue >= 70 ? "Catatan menunjukkan kombinasi energi lebih rendah, beban fokus, atau jeda yang belum selesai. Pertimbangkan sesi lebih pendek dan istirahat." : fatigue >= 45 ? "Ada beberapa tanda beban. Periksa kembali energi setelah sesi dan jangan melewatkan jeda." : "Belum terlihat pola beban tinggi dari catatan yang tersedia. Tetap sesuaikan durasi dengan kondisi tubuh.");
    setText('[data-insight="focus-total"]', hm(totalFocus));
    setText('[data-insight="focus-sessions"]', String(totalSessions));
    setText('[data-insight="focus-average"]', totalSessions ? hm(totalFocus / totalSessions) : "—");
    setText('[data-insight="break-count"]', completedBreaks + " / " + breaks.length);
    setText('[data-insight="break-percent"]', breaks.length ? safePct(completedBreaks / breaks.length * 100) + "%" : "—");
    var breakBar = $('[data-insight="break-fill"]'); if (breakBar) breakBar.style.width = (breaks.length ? safePct(completedBreaks / breaks.length * 100) : 0) + "%";
    setText('[data-insight="break-explain"]', breaks.length ? "Dari " + breaks.length + " kali layar jeda 20 detik dibuka, " + completedBreaks + " selesai sampai timer habis." : "Belum ada jeda 20 detik yang tercatat pada periode ini.");
    setText('[data-insight="energy-average"]', avgEnergy === null ? "—" : avgEnergy.toFixed(1) + " / 5");
    setText('[data-insight="clarity-average"]', avgClarity === null ? "—" : avgClarity.toFixed(1) + " / 3");
    setText('[data-insight="difficulty-average"]', avgDifficulty === null ? "—" : avgDifficulty.toFixed(1) + " / 3");
    setText('[data-insight="symptoms-summary"]', symptomSummary);
    setText('[data-insight="checkin-count"]', String(checkins.length));
    var chart = $('[data-insight="daily-chart"]');
    var focusValues = days.map(function (date) {
      var row = hist.filter(function (r) { return r.date === date; })[0];
      return row ? (Number(row.focusSec) || 0) / 60 : 0;
    });
    var focusLabels = days.map(function (date) { return date.slice(-2) + "/" + date.split("-")[1]; });
    drawInsightLineChart(chart, focusLabels, focusValues, {
      lineColor: "#38bdf8", ariaLabel: "Grafik garis durasi fokus harian",
      tickFormat: function (v) { return Math.round(v) + "m"; },
      valueFormat: function (v) { return hm(v * 60); },
      legend: "Garis menunjukkan durasi fokus tercatat per hari; titik yang lebih tinggi berarti durasi lebih lama."
    });
    var energyChart = $('[data-insight="energy-chart"]');
    var buckets = [{label:"06-09",from:6,to:9},{label:"09-12",from:9,to:12},{label:"12-15",from:12,to:15},{label:"15-18",from:15,to:18},{label:"18-22",from:18,to:22},{label:"22-06",from:22,to:6,overnight:true}];
    var energyValues = buckets.map(function (bucket) {
      var values = energyRows.filter(function (c) {
        var h = new Date(Number(c.at)).getHours(); return bucket.overnight ? (h >= bucket.from || h < bucket.to) : (h >= bucket.from && h < bucket.to);
      }).map(function (c) { return Number(c.energy); });
      return values.length ? values.reduce(function (a,b) { return a+b; },0)/values.length : null;
    });
    drawInsightLineChart(energyChart, buckets.map(function (b) { return b.label; }), energyValues, {
      maxValue: 5, minValue: 0, lineColor: "#34d399", ariaLabel: "Grafik garis rata-rata energi berdasarkan waktu",
      tickFormat: function (v) { return Number(v).toFixed(1); },
      valueFormat: function (v) { return v.toFixed(1) + " / 5"; },
      emptyText: "Belum ada check-in energi pada periode ini.",
      legend: "Rata-rata energi dari check-in aktual (skala 1–5); bagian kosong berarti belum ada catatan."
    });
    var note = $('[data-insight="data-note"]');
    if (note) note.textContent = "Sumber: timer fokus Fukoria, check-in sebelum/sesudah sesi, dan timer jeda mata 20 detik. Ini bukan total waktu layar perangkat. Data lama sebelum pencatatan Insight aktif tidak dapat direkonstruksi.";
  }
  function initInsights() {
    $$('[data-insight-range]').forEach(function (b) {
      b.setAttribute("aria-pressed", Number(b.getAttribute("data-insight-range")) === insightRange ? "true" : "false");
      b.addEventListener("click", function () {
        insightRange = Number(b.getAttribute("data-insight-range")) || 7;
        $$('[data-insight-range]').forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); x.classList.toggle("bg-indigo-500/20", x === b); x.classList.toggle("text-indigo-200", x === b); });
        renderInsights();
      });
    });
    renderInsights();
  }

  // ---------- Tampilan per halaman ----------
  function renderHome() {
    var d = day(), m = dur();
    setText('[data-fk="timer"]', mmss(m * 60));
    setText('[data-fk="timerlabel"]', "Siap — sesi fokus #" + (d.sessions + 1));
    setText('[data-fk="sessions"]', "Sesi Hari Ini: " + d.sessions);
    setText('[data-fk="screen"]', hm(d.focusSec) + " layar");
    ring(1);
    renderTasks();
    $$("[data-fk-dur]").forEach(function (b) {
      var on = +b.getAttribute("data-fk-dur") === m;
      b.style.borderColor = on ? "#6C8EEF" : ""; b.style.background = on ? "rgba(108,142,239,.22)" : "";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function togglePause(btn) {
    var r = run(); if (!r) return;
    if (r.paused) { r.end = Date.now() + r.left * 1000; r.paused = false; r.left = null; }
    else { r.left = leftOf(r); r.paused = true; }
    save("run", r); paintPause(btn || pauseBtn());
  }
  function pauseBtn() { return $$("button").filter(function (b) { return /^(pause|play_arrow)\s*(jeda|lanjut)$/.test(labelOf(b)); })[0]; }
  function paintPause(b) {
    var r = run(); if (!b || !r) return;
    var ic = b.querySelector(".material-symbols-outlined"), sp = $$("span", b).filter(function (s) { return s !== ic; })[0];
    if (ic) ic.textContent = r.paused ? "play_arrow" : "pause";
    if (sp) sp.textContent = r.paused ? "Lanjut" : "Jeda";
  }
  function tickFlow() {
    var r = run(); if (!r) return;
    var left = leftOf(r);
    setText('[data-fk="timer"]', mmss(left)); ring(left / r.total);
    if (!r.paused && left <= 0) { enterMicroBreakFromRun(); }
  }
  function ready(sess) {
    if (sess) SESSION = sess;
    // Logo Fukoria menggantikan ikon perisai bawaan Stitch
    $$(".material-symbols-outlined").forEach(function (s) {
      if (s.textContent.trim() !== "shield") return;
      var p = s.parentElement, img = document.createElement("img");
      img.src = "../aset/logo-256.png"; img.alt = "Fukoria"; img.className = "fg-logo";
      if (p.matches('a[aria-label*="Fukoria"]')) {
        img.style.width = img.style.height = "36px";
        p.replaceChild(img, s);
        p.style.background = "transparent"; p.style.border = "0"; p.style.boxShadow = "none";
      } else if (p.nextElementSibling && /fukoria/i.test(p.nextElementSibling.textContent)) {
        img.style.width = img.style.height = "112px";
        p.parentElement.replaceChild(img, p);
      }
    });
    restorePicks();

    applyIdentity();
    if (page === 11 || page === 8) initNick($('[data-fk="nick"]'));
    if (page === 11) {
      initRoleChips();
      var idt = $$("h2, h3").filter(function (h) { return /identitas lokal/i.test(h.textContent); })[0];
      accountBox(idt && idt.closest("section, article, div"));
      if (!loggedIn()) {
        var ga = $$("button").filter(function (b) { return /ganti avatar/i.test(b.textContent); })[0];
        if (ga) { ga.setAttribute("aria-disabled", "true"); ga.style.opacity = ".5"; ga.title = "Login untuk mengedit profil"; }
      }
    }
    if (page === 8) { var pp = $("#panel-profil, [data-panel=profil]"); accountBox(pp); }
    if (page === 21) initEdit();
    if (page === 1) { initTasks(); renderHome(); }
    if (page === 2) { renderPriorityTasks(); if (window.FukoriaSettings && window.FukoriaSettings.updateCheckinRecommendation) { window.FukoriaSettings.updateCheckinRecommendation(); } else { setText('[data-fk="reco"]', "Rekomendasi: " + dur() + " mnt fokus / 5 mnt jeda"); } }
    if (page === 3) {
      if (!run()) startRun(dur(), getPriorityTasks());
      renderFocusTaskSnapshot();
      setText('[data-fk="timerlabel"]', "Sesi Fokus #" + run().n);
      paintPause(pauseBtn()); tickFlow(); setInterval(tickFlow, 250);
    }
    if (page === 4) {
      fkSyncBreak04NextLabels();
      var br = load("break_run", null);
      var baseMinutes = br && br.total ? Math.round(br.total / 60) : dur();
      var nextTotalMinutes = baseMinutes + 5;
      setText('[data-fk="add5-sub"]', "Sesi menjadi " + nextTotalMinutes + " menit");
      var actionsEl = $('[data-fk="break-actions"]');
      if (actionsEl) actionsEl.classList.add("hidden");
      var t0 = Date.now(), bar = $('[data-fk="breakbar"]'), ringEl = $('[data-fk="breakring"]'), breakId = beginBreakLog();
      var ringLen = ringEl ? parseFloat(ringEl.getAttribute("stroke-dasharray")) || 490 : 0;
      var finishMicroBreak = function () {
        finishBreakLog(breakId);
        setText('[data-fk="breaktimer"]', "00:00");
        if (bar) bar.style.width = "100%";
        if (ringEl && ringLen) ringEl.setAttribute("stroke-dashoffset", "0");
        setText('[data-fk="break-badge"]', "Micro-Break · Selesai");
        setText('[data-fk="break-title"]', "Waktunya selesai!");
        var sub = $('[data-fk="break-subtitle"]');
        if (sub) { sub.textContent = "Apa yang ingin Anda lakukan?"; sub.classList.remove("hidden"); }
        var doneIcon = $('[data-fk="break-done-icon"]');
        if (doneIcon) doneIcon.classList.remove("hidden");
        if (actionsEl) actionsEl.classList.remove("hidden");
        toast("Mantap! Jeda mata 20 detik tercatat.");
      };
      var iv = setInterval(function () {
        var elapsed = (Date.now() - t0) / 1000;
        var left = Math.max(0, 20 - elapsed);
        setText('[data-fk="breaktimer"]', mmss(Math.ceil(left)));
        if (bar) bar.style.width = Math.min(100, elapsed / 20 * 100) + "%";
        if (ringEl && ringLen) ringEl.setAttribute("stroke-dashoffset", String(ringLen * Math.max(0, left / 20)));
        if (left <= 0) { clearInterval(iv); finishMicroBreak(); }
      }, 200);
    }
    if (page === 6) initInsights();
    if (page === 5) setText('[data-fk="donetitle"]', "Sesi #" + Math.max(1, day().sessions) + " Selesai!");
    if (page === 19) initLoginMsg();
    if (page === 29) initVerify();
    if (page === 31) {
      var rg = $('[data-fk="limit"]');
      if (rg) {
        rg.value = load("limit", 8);
        var paint = function () { setText('[data-fk="limitval"]', rg.value + " jam"); save("limit", +rg.value); };
        rg.addEventListener("input", paint); paint();
      }
    }
    if (page === 32) {
      var goals = load("goals", null);
      if (goals) $$("[data-multi]").forEach(function (b) { setChip(b, goals.indexOf(b.dataset.key) >= 0); });
    }
    // Sapaan di Home memakai nama pengguna (tamu tanpa nama: sapaan netral)
    if (page === 1) {
      var h = $$("h1, h2").filter(function (x) { return /siap untuk fokus/i.test(x.textContent); })[0], gn = greetName();
      if (h) h.textContent = gn ? "Siap untuk fokus, " + gn + "?" : "Siap untuk fokus?";
    }
  }
  function boot() {
    if (!A) { // auth.js tidak termuat: halaman aplikasi tidak boleh terbuka
      if (/\/halaman\//.test(location.pathname) && [19, 28, 29, 30].indexOf(page) < 0) { location.replace("19-landing-login-fukoria.html"); return; }
      ready({ kind: "none", user: null }); return;
    }
    A.ready.then(ready, function () { ready({ kind: "none", user: null }); });
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
  }
  if (window.FukoriaData && window.FukoriaData.ready) { window.FukoriaData.ready.then(start, start); }
  else { start(); }
})();;

// FUKORIA-LANJUT-V1: muat sound.js di halaman lain bila suara sedang diputar
;(function () {
  try {
    var n = parseInt((location.pathname.split("/").pop() || "").slice(0, 2), 10) || 0;
    if ([19, 28, 29, 30].indexOf(n) >= 0) return;
    var ids = JSON.parse(sessionStorage.getItem("fk_audio_live")) || [];
    if (!ids.length || document.querySelector('script[src*="sound.js"]')) return;
    var s = document.createElement("script");
    s.src = new URL("sound.js?v=lanjut1", document.currentScript.src).href;
    document.head.appendChild(s);
  } catch (e) {}
})();

// FUKORIA-LANJUT-V2: buka halaman di dalam app.html agar suara tidak terputus
;(function () {
  try {
    if (window.parent !== window || !/^https?:$/.test(location.protocol)) return;
    if (/daftar-layar\.html/.test(document.referrer || "")) return;
    var m = location.pathname.match(/\/halaman\/((\d\d)-[^\/]+\.html)$/);
    if (!m || ["19", "28", "29", "30"].indexOf(m[2]) >= 0) return;
    location.replace("../app.html#halaman/" + m[1] + location.search + location.hash);
  } catch (e) {}
})();
/* FUKORIA-AVATAR-LOADER begin */
(function(){try{var s=document.querySelector('script[src*="fukoria.js"]');var b=s?s.src.replace(/fukoria\.js.*$/,''):'../aset/';var x=document.createElement('script');x.src=b+'avatar-crop.js?v=1';x.defer=true;document.head.appendChild(x);}catch(e){}})();
/* FUKORIA-AVATAR-LOADER end */
/* FUKORIA-TAMPILAN-LOADER begin */
(function(){try{var s=document.querySelector('script[src*="fukoria.js"]');var b=s?s.src.replace(/fukoria\.js.*$/,''):'../aset/';var x=document.createElement('script');x.src=b+'tampilan.js?v=1';x.defer=true;document.head.appendChild(x);}catch(e){}})();
/* FUKORIA-TAMPILAN-LOADER end */


/* FUKORIA-GLOBAL-UI-MOTION-V7-LOADER */
;(function () {
  "use strict";

  try {
    if (window.__fkGlobalMotionLoaderV7) return;
    window.__fkGlobalMotionLoaderV7 = true;

    var current = document.querySelector('script[src*="fukoria.js"]');
    var base = current
      ? current.src.replace(/fukoria\.js(?:\?.*)?$/, '')
      : '../aset/';

    var href = base + 'animasi-global-v7.css?v=1';

    if (!document.querySelector('link[data-fk-motion-v7]')) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.setAttribute('data-fk-motion-v7', '1');
      document.head.appendChild(link);
    }
  } catch (error) {
    console.warn('[Fukoria Motion V7] Loader:', error);
  }
})();