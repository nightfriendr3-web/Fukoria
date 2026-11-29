// Fukoria — navigasi prototipe, timer sesi, akun (simulasi), F11 layar penuh, kunci seleksi teks, dan logo.
// File ini dipakai oleh semua halaman di folder halaman/.
(function () {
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
  function go(n) { if (FILES[n]) location.href = FILES[n] + ".html"; }
  function toast(msg) {
    var t = document.getElementById("fg-toast");
    if (!t) { t = document.createElement("div"); t.id = "fg-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.className = "show";
    clearTimeout(t._h); t._h = setTimeout(function () { t.className = ""; }, 2600);
  }
  var SOON = "Fitur ini akan berfungsi setelah aplikasi dibangun dengan backend.";

  // ---------- Penyimpanan lokal ----------
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem("fk_" + k)); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem("fk_" + k, JSON.stringify(v)); } catch (e) {} }
  function today() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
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
  function ring(frac) { // frac 0..1 = sisa waktu
    var c = $('[data-fk="ring"]'); if (!c) return;
    var len = parseFloat(c.getAttribute("stroke-dasharray")) || 0;
    c.setAttribute("stroke-dashoffset", String(len * (1 - Math.max(0, Math.min(1, frac)))));
  }

  // ---------- Sesi fokus ----------
  function run() { return load("run", null); }
  function startRun(min) {
    var d = day();
    save("run", { total: min * 60, end: Date.now() + min * 60000, paused: false, left: null, n: d.sessions + 1 });
  }
  function leftOf(r) { return r.paused ? r.left : (r.end - Date.now()) / 1000; }
  function stopRun(credit) { // hentikan sesi; credit = hitung waktu fokusnya
    var r = run(); if (!r) return;
    var used = Math.min(r.total, Math.max(0, r.total - leftOf(r)));
    if (credit && used >= 1) { var d = day(); d.sessions += 1; d.focusSec += used; save("day", d); }
    save("run", null);
  }

  // [halaman (null = semua), pola teks tombol, tujuan (angka) atau fungsi]
  var RULES = [
    [null, /fukoria home/, 1],
    [null, /^home\s*home$/, 1],
    [null, /^bar_chart\s*insights$/, 6],
    [null, /^menu_book\s*istirahat$/, 7],
    [null, /^settings\s*pengaturan$/, 8],
    [null, /profil andi pratama/, 11],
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
    [[1], /mulai sesi fokus/, 2],
    [[2], /mulai sesi fokus/, function () { startRun(dur()); go(3); }],
    [[2], /tutup check-in/, 1],
    [[3], /keluar flow/, function () { stopRun(false); go(1); }],
    [[3], /lewati/, function () { stopRun(true); go(4); }],
    [[3], /akhiri/, function () { stopRun(true); go(5); }],
    [[3], /jeda|lanjut/, function (el) { togglePause(el); }],
    [[4], /kembali fokus/, function () { startRun(dur()); go(3); }],
    [[4], /tunda/, function () {
      var d = day();
      if (d.snooze <= 0) { toast("Batas tunda habis. Saatnya istirahat sebentar."); return; }
      d.snooze -= 1; save("day", d); startRun(5); go(3);
    }],
    [[5], /lanjut sesi berikutnya/, 2],
    [[5], /akhiri hari kerja/, 6],
    [[5], /^tutup\s*close$/, 1],
    [[7], /mulai panduan/, function (el) {
      var all = $$("button").filter(function (b) { return /mulai panduan/i.test(b.textContent); });
      go(22 + Math.max(0, all.indexOf(el)));
    }],
    [[11], /ganti avatar/, 21],
    [[12], /^mulai sesi$/, 2],
    [[19], /^masuk$/, function () { login(); }],
    [[19], /masuk dengan google/, 30],
    [[19], /^daftar$/, 28],
    [[19], /coba tanpa daftar/, function () { save("user", { name: "Tamu", email: "", guest: true }); go(load("onboarded", false) ? 1 : 20); }],
    [[20], /lewati/, function () { save("onboarded", true); go(1); }],
    [[20], /lanjut/, 31],
    [[21], /tutup|batal|simpan perubahan/, 11],
    [[22, 23, 24, 25, 26, 27], /kembali ke perpustakaan|selesai/, 7]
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
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  // ---------- Akun (simulasi, tanpa server) ----------
  function login() {
    var em = $('input[type="email"]'), pw = $('input[type="password"], input[name="pw"]');
    var email = em ? em.value.trim() : "";
    if (!EMAIL.test(email)) { toast("Masukkan email yang valid."); em && em.focus(); return; }
    if (!pw || !pw.value) { toast("Masukkan password."); pw && pw.focus(); return; }
    var u = load("user", null);
    save("user", { name: (u && u.email === email && u.name) || email.split("@")[0], email: email });
    go(load("onboarded", false) ? 1 : 20);
  }
  function newOtp(email) {
    var code = String(Math.floor(100000 + Math.random() * 900000));
    var o = { code: code, exp: Date.now() + 5 * 60000, sent: Date.now(), email: email };
    save("otp", o); return o;
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("a, button, [role=button]");
    if (!el || el.closest("#fg-menu")) return;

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
    if (el.hasAttribute("data-go")) { e.preventDefault(); go(+el.getAttribute("data-go")); return; }
    if (el.hasAttribute("data-multi")) { e.preventDefault(); setChip(el, el.getAttribute("aria-pressed") !== "true"); return; }
    if (el.hasAttribute("data-fk-dur")) { e.preventDefault(); save("dur", +el.getAttribute("data-fk-dur")); renderHome(); return; }
    if (el.hasAttribute("data-fk-step")) { e.preventDefault(); save("dur", Math.max(5, Math.min(120, dur() + +el.getAttribute("data-fk-step")))); renderHome(); return; }
    var act = el.getAttribute("data-fk-act");
    if (act === "resend") { e.preventDefault(); resend(); return; }
    if (act === "gpick") { e.preventDefault(); save("user", load("gacc", null) || { name: "Akun Anda", email: "akun.anda@gmail.com" }); go(load("onboarded", false) ? 1 : 20); return; }
    if (act === "onboard-done") {
      e.preventDefault();
      save("goals", $$("[data-multi][aria-pressed=true]").map(function (b) { return b.dataset.key; }));
      save("onboarded", true); go(1); return;
    }
    if (act === "register" || act === "verify" || act === "gother") return; // ditangani saat form dikirim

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
    if (el.type === "submit") e.preventDefault();
    var p = el.parentElement, group = p ? p.querySelectorAll(":scope > button") : [];
    if (el.tagName === "BUTTON" && group.length >= 2) {
      group.forEach(function (b) { b.classList.remove("fg-picked"); });
      el.classList.add("fg-picked");
    } else {
      toast(SOON);
    }
  }, true);

  // ---------- Form: daftar, verifikasi, akun Google lain ----------
  document.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, kind = f.getAttribute("data-fk");
    if (kind === "register") {
      var v = function (n) { return (f.elements[n] && f.elements[n].value || "").trim(); };
      if (v("nama").length < 2) return err(f, "Isi nama lengkap kamu.");
      if (!EMAIL.test(v("email"))) return err(f, "Format email belum benar.");
      if (v("pw").length < 8) return err(f, "Password minimal 8 karakter.");
      if (v("pw") !== v("pw2")) return err(f, "Kedua password belum sama.");
      if (!f.elements.setuju.checked) return err(f, "Centang pernyataan di atas untuk melanjutkan.");
      save("pending", { name: v("nama"), email: v("email") });
      newOtp(v("email")); go(29); return;
    }
    if (kind === "verify") {
      var code = $$('[data-fk="otp"]').map(function (i) { return i.value; }).join(""), o = load("otp", null);
      if (code.length < 6) return err(f, "Masukkan 6 digit kode.");
      if (!o || Date.now() > o.exp) return err(f, "Kode sudah kedaluwarsa. Kode baru sudah dibuat, coba lagi.");
      if (code !== o.code) return err(f, "Kode salah. Periksa lagi email kamu.");
      var pnd = load("pending", {}); save("user", { name: pnd.name, email: pnd.email, verified: true });
      save("otp", null); save("onboarded", false); go(20); return;
    }
    if (kind === "gother") {
      var em = (f.elements.email.value || "").trim();
      if (!EMAIL.test(em)) return err(f, "Masukkan email yang valid.");
      save("user", { name: em.split("@")[0], email: em }); go(load("onboarded", false) ? 1 : 20); return;
    }
    if (page === 19) { login(); return; }
    toast(SOON);
  }, true);
  document.addEventListener("dragstart", function (e) { if (e.target.tagName === "IMG" || e.target.tagName === "A") e.preventDefault(); });

  // ---------- F11: layar penuh ----------
  document.addEventListener("keydown", function (e) {
    if (e.key !== "F11" || window.fukoriaDesktop) return; // di aplikasi Windows, F11 ditangani Electron
    e.preventDefault();
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch (x) {}
  });

  // ---------- Tampilan per halaman ----------
  function renderHome() {
    var d = day(), m = dur();
    setText('[data-fk="timer"]', mmss(m * 60));
    setText('[data-fk="timerlabel"]', "Siap — sesi fokus #" + (d.sessions + 1));
    setText('[data-fk="sessions"]', "Sesi Hari Ini: " + d.sessions);
    setText('[data-fk="screen"]', hm(d.focusSec) + " layar");
    ring(1);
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
    if (!r.paused && left <= 0) { stopRun(true); go(4); }
  }
  function resend() {
    var o = load("otp", null), pnd = load("pending", {});
    if (o && Date.now() - o.sent < 30000) { toast("Tunggu " + Math.ceil((30000 - (Date.now() - o.sent)) / 1000) + " detik sebelum kirim ulang."); return; }
    newOtp(pnd.email || ""); toast("Kode baru sudah dikirim."); tickOtp();
  }
  function tickOtp() {
    var o = load("otp", null), pnd = load("pending", {});
    if (!o || Date.now() > o.exp) { o = newOtp(pnd.email || ""); toast("Kode lama kedaluwarsa. Kode baru sudah dikirim."); }
    setText('[data-fk="otpleft"]', mmss((o.exp - Date.now()) / 1000));
    setText('[data-fk="democode"]', o.code);
    var wait = Math.ceil((30000 - (Date.now() - o.sent)) / 1000);
    setText('[data-fk="resend"]', wait > 0 ? "Kirim ulang kode (" + wait + " dtk)" : "Kirim ulang kode");
  }

  function ready() {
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

    var u = load("user", null);
    if (page === 1) renderHome();
    if (page === 2) setText('[data-fk="reco"]', "Rekomendasi: " + dur() + " mnt fokus / 5 mnt jeda");
    if (page === 3) {
      if (!run()) startRun(dur());
      setText('[data-fk="timerlabel"]', "Sesi Fokus #" + run().n);
      paintPause(pauseBtn()); tickFlow(); setInterval(tickFlow, 250);
    }
    if (page === 4) {
      setText('[data-fk="snooze"]', "+5 Menit Tunda (Sisa: " + day().snooze + "x)");
      var t0 = Date.now(), bar = $('[data-fk="breakbar"]');
      var iv = setInterval(function () {
        var left = 20 - (Date.now() - t0) / 1000;
        setText('[data-fk="breaktimer"]', mmss(Math.ceil(left)));
        if (bar) bar.style.width = Math.min(100, (20 - left) / 20 * 100) + "%";
        if (left <= 0) { clearInterval(iv); setText('[data-fk="breaktimer"]', "Selesai"); toast("Mantap! Mata sudah istirahat 20 detik."); }
      }, 200);
    }
    if (page === 5) setText('[data-fk="donetitle"]', "Sesi #" + Math.max(1, day().sessions) + " Selesai!");
    if (page === 19 && u && u.email) { var em = $('input[type="email"]'); if (em && !em.value) em.value = u.email; }
    if (page === 29) {
      setText('[data-fk="email"]', (load("pending", {}).email) || "email kamu");
      var boxes = $$('[data-fk="otp"]');
      boxes.forEach(function (b, i) {
        b.addEventListener("input", function () { b.value = b.value.replace(/\D/g, "").slice(-1); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); err(); });
        b.addEventListener("keydown", function (ev) { if (ev.key === "Backspace" && !b.value && boxes[i - 1]) boxes[i - 1].focus(); });
        b.addEventListener("paste", function (ev) {
          var t = (ev.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "").slice(0, 6);
          if (!t) return; ev.preventDefault();
          t.split("").forEach(function (c, j) { if (boxes[j]) boxes[j].value = c; });
          (boxes[t.length] || boxes[5]).focus();
        });
      });
      boxes[0] && boxes[0].focus();
      tickOtp(); setInterval(tickOtp, 1000);
    }
    if (page === 30) {
      var g = { name: "Akun Anda", email: "akun.anda@gmail.com" };
      if (u && u.email && /@gmail\.com$/i.test(u.email)) g = { name: u.name || u.email.split("@")[0], email: u.email };
      save("gacc", g);
      setText('[data-fk="gname"]', g.name); setText('[data-fk="gmail"]', g.email); setText('[data-fk="ginitial"]', g.name.charAt(0).toUpperCase());
    }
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
    // Sapaan di Home memakai nama pengguna
    if (page === 1 && u && u.name) {
      var h = $$("h1, h2").filter(function (x) { return /siap untuk fokus/i.test(x.textContent); })[0];
      if (h) h.textContent = "Siap untuk fokus, " + u.name.split(" ")[0] + "?";
    }

    var m = document.createElement("a");
    m.id = "fg-menu"; m.href = "../daftar-layar.html"; m.setAttribute("aria-label", "Daftar semua halaman");
    m.innerHTML = '<span aria-hidden="true">&#9776;</span> Halaman';
    document.body.appendChild(m);
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", ready) : ready();
})();
