/* Fukoria: kontrol halaman Notifikasi (nada, putar, volume, gaya, kanal Dalam Aplikasi & Suara). */
(function () {
  "use strict";
  if (window.__fkNotifCtl) return;
  var heading = document.querySelector("h1");
  if (!heading || !/Notifikasi/i.test(heading.textContent)) return;
  window.__fkNotifCtl = true;

  var KEY = "notifprefs";
  var TONES = ["Lonceng lembut", "Chime", "Tetesan air", "Tanpa suara"];
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function txt(el) { return (el && el.textContent || "").replace(/\s+/g, " ").trim(); }

  function dataApi() { return window.FukoriaData && window.FukoriaData.load ? window.FukoriaData : null; }
  function loadKey(k, d) {
    try { var a = dataApi(); if (a) return a.load(k, d); var v = JSON.parse(localStorage.getItem("fk_" + k)); return v === null ? d : v; } catch (e) { return d; }
  }
  function saveKey(k, v) {
    try { var a = dataApi(); if (a && a.save) { a.save(k, v); return; } localStorage.setItem("fk_" + k, JSON.stringify(v)); } catch (e) {}
  }

  // ---- elemen halaman ----
  var master = (function () { var a = $$("article")[0]; return a && a.querySelector('input[type="checkbox"]'); })();
  var testBtn = $$("button").filter(function (b) { return /Uji Notifikasi/i.test(b.textContent); })[0];
  var chIn = null, chSound = null;
  $$("label").forEach(function (l) {
    var t = txt(l), c = l.querySelector('input[type="checkbox"]');
    if (!c) return;
    if (/^Dalam Aplikasi$/i.test(t)) chIn = c;
    if (/^Suara$/i.test(t)) chSound = c;
  });
  var radios = $$('input[type="radio"][name="notif-tone"]');
  var vol = $$('input[type="range"]').filter(function (r) { return r.max === "100"; })[0];
  var volLabel = vol && vol.closest("label") ? $$("span", vol.closest("label")).pop() : null;
  var styleBtns = $$("button").filter(function (b) { return /^(Halus|Tegas)$/.test(txt(b)); });
  var playBtns = $$("button").filter(function (b) { return /^Putar /.test(b.getAttribute("aria-label") || ""); });
  var browserP = $$("p").filter(function (p) { return /^Status browser/i.test(txt(p)); })[0];
  if (!radios.length || !vol) return;

  function toneOf(radio) { return txt(radio.closest("label")); }

  // ---- penyimpanan ----
  function defaults() {
    var s = loadKey("settings", {}) || {}, n = (s && s.notifications) || {};
    return {
      inApp: true, sound: true,
      tone: TONES.indexOf(n.sound) >= 0 ? n.sound : "Lonceng lembut",
      volume: 55,
      style: n.tone === "Tegas" ? "Tegas" : "Halus"
    };
  }
  var prefs = (function () {
    var d = defaults(), s = loadKey(KEY, null);
    if (s && typeof s === "object") {
      if (typeof s.inApp === "boolean") d.inApp = s.inApp;
      if (typeof s.sound === "boolean") d.sound = s.sound;
      if (TONES.indexOf(s.tone) >= 0) d.tone = s.tone;
      if (typeof s.volume === "number" && s.volume >= 0 && s.volume <= 100) d.volume = Math.round(s.volume);
      if (s.style === "Tegas" || s.style === "Halus") d.style = s.style;
    }
    return d;
  })();
  function persist() {
    saveKey(KEY, prefs);
    // cermin ke pengaturan utama (nada + gaya) tanpa menimpa kunci lain
    try {
      var s = loadKey("settings", {}); if (!s || typeof s !== "object") s = {};
      s.notifications = Object.assign({}, s.notifications || {}, { sound: prefs.tone, tone: prefs.style });
      saveKey("settings", s);
    } catch (e) {}
  }

  // ---- umpan balik ----
  var status = document.createElement("p");
  status.setAttribute("role", "status"); status.style.cssText = "font-size:13px;margin-top:8px;min-height:18px";
  (vol.closest("label") || vol).insertAdjacentElement("afterend", status);
  function say(m, err) { status.textContent = m; status.style.color = err ? "#dc6b6b" : "inherit"; }
  function toast(m) {
    var d = document.createElement("div"); d.textContent = m; d.setAttribute("role", "alert");
    d.style.cssText = "position:fixed;right:20px;top:20px;max-width:320px;background:#1C263B;color:#E8E6E3;border:1px solid #6C8EEF;padding:12px 16px;border-radius:12px;font:500 14px Inter,sans-serif;z-index:100000;box-shadow:0 8px 24px rgba(0,0,0,.4)";
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 4200);
  }

  // ---- mesin nada (WebAudio, tanpa file) ----
  var ctx = null;
  function AC() {
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    if (!ctx) ctx = new C();
    if (ctx.state === "suspended") ctx.resume().catch(function () {});
    return ctx;
  }
  function voice(c, name, t, peak) {
    function note(freq, start, dur, type, p) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(Math.max(p, 0.0003), start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g); g.connect(c.destination); o.start(start); o.stop(start + dur + 0.05);
      return o;
    }
    if (name === "Lonceng lembut") {
      [[660, 1, 1.7], [1822, 0.35, 1.1], [3564, 0.12, 0.6]].forEach(function (a) { note(a[0], t, a[2], "sine", peak * a[1]); });
    } else if (name === "Chime") {
      note(1046.5, t, 0.9, "triangle", peak * 0.8); note(1568, t + 0.18, 1.1, "triangle", peak * 0.7);
    } else if (name === "Tetesan air") {
      [[0, 1], [0.22, 0.55]].forEach(function (a) {
        var o = note(1200, t + a[0], 0.32, "sine", peak * a[1]);
        o.frequency.exponentialRampToValueAtTime(380, t + a[0] + 0.2);
      });
    }
  }
  function play(name, volume, style) {
    if (name === "Tanpa suara") return "none";
    if (!(volume > 0)) return "mute";
    var c = AC(); if (!c) return "nosupport";
    var tegas = style === "Tegas", peak = (volume / 100) * (tegas ? 0.55 : 0.32), n = tegas ? 2 : 1, t0 = c.currentTime + 0.03;
    for (var i = 0; i < n; i++) voice(c, name, t0 + i * 0.6, peak);
    return "ok";
  }
  window.FukoriaNotifSound = {
    prefs: function () { return JSON.parse(JSON.stringify(prefs)); },
    play: function () { return prefs.sound ? play(prefs.tone, prefs.volume, prefs.style) : "off"; }
  };
  function report(r) {
    if (r === "none") say("Nada \"Tanpa suara\" dipilih, tidak ada bunyi.");
    else if (r === "mute") say("Volume 0%. Naikkan volume untuk mendengar nada.", true);
    else if (r === "nosupport") say("Browser ini tidak mendukung audio.", true);
    else if (r === "ok") say("Memutar: " + prefs.tone + " (" + prefs.style + ", " + prefs.volume + "%).");
  }

  // ---- tampilan awal sesuai pengaturan tersimpan ----
  function volText() { if (volLabel) volLabel.textContent = prefs.volume + "%"; }
  function applyAvailability() {
    var on = !!prefs.sound;
    radios.forEach(function (r) { r.disabled = !on; });
    vol.disabled = !on;
    playBtns.forEach(function (b) { b.disabled = !on; b.style.opacity = on ? "" : ".5"; b.style.cursor = on ? "" : "not-allowed"; });
    [vol.closest("label")].concat(radios.map(function (r) { return r.closest("label"); })).forEach(function (l) { if (l) l.style.opacity = on ? "" : ".55"; });
  }
  function swapStyle(target) {
    var cur = styleBtns.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0];
    if (!cur || cur === target) return;
    var a = cur.getAttribute("class"), b = target.getAttribute("class");
    cur.setAttribute("class", b); target.setAttribute("class", a);
    cur.removeAttribute("aria-pressed"); target.setAttribute("aria-pressed", "true");
  }
  function styleBtn(name) { return styleBtns.filter(function (b) { return txt(b) === name; })[0]; }

  function applyAll() {
    if (chIn) chIn.checked = prefs.inApp;
    if (chSound) chSound.checked = prefs.sound;
    radios.forEach(function (r) { r.checked = toneOf(r) === prefs.tone; });
    vol.value = prefs.volume; volText();
    var sb = styleBtn(prefs.style); if (sb) swapStyle(sb);
    applyAvailability();
    if (browserP && "Notification" in window) {
      var p = Notification.permission, label = p === "granted" ? "Diizinkan" : p === "denied" ? "Ditolak (ubah di pengaturan situs browser)" : "Belum diminta";
      browserP.textContent = browserP.textContent.replace(/Status browser:\s*[^•]*/i, "Status browser: " + label + " ");
    }
  }

  // ---- penangan ----
  if (chIn) chIn.addEventListener("change", function () { prefs.inApp = chIn.checked; persist(); say(prefs.inApp ? "Notifikasi Dalam Aplikasi aktif." : "Notifikasi Dalam Aplikasi dimatikan."); });
  if (chSound) chSound.addEventListener("change", function () { prefs.sound = chSound.checked; applyAvailability(); persist(); say(prefs.sound ? "Suara notifikasi aktif." : "Suara notifikasi dimatikan."); });
  radios.forEach(function (r) { r.addEventListener("change", function () { if (!r.checked) return; prefs.tone = toneOf(r); persist(); say("Nada dipilih: " + prefs.tone + "."); }); });
  playBtns.forEach(function (b) {
    b.addEventListener("click", function (e) {
      e.preventDefault(); if (b.disabled) return;
      var name = (b.getAttribute("aria-label") || "").replace(/^Putar\s+/, "");
      var radio = radios.filter(function (r) { return toneOf(r) === name; })[0];
      if (radio && !radio.checked) { radio.checked = true; prefs.tone = name; persist(); }
      var r = play(name, prefs.volume, prefs.style);
      if (r === "ok") say("Memutar: " + name + " (" + prefs.style + ", " + prefs.volume + "%)."); else report(r);
    });
  });
  var volTimer = null;
  vol.addEventListener("input", function () { prefs.volume = Math.max(0, Math.min(100, Math.round(Number(vol.value) || 0))); volText(); });
  vol.addEventListener("change", function () {
    prefs.volume = Math.max(0, Math.min(100, Math.round(Number(vol.value) || 0))); volText(); persist();
    clearTimeout(volTimer); volTimer = setTimeout(function () { report(play(prefs.tone, prefs.volume, prefs.style)); }, 60);
  });
  styleBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      prefs.style = txt(b); persist();
      setTimeout(function () { if (b.getAttribute("aria-pressed") !== "true") swapStyle(b); }, 60);
      say("Gaya pengingat: " + prefs.style + (prefs.style === "Tegas" ? " (nada diulang dan lebih keras)." : " (nada lembut)."));
    });
  });
  if (testBtn) testBtn.addEventListener("click", function () {
    if (master && !master.checked) { say("Aktifkan notifikasi utama terlebih dahulu.", true); return; }
    var parts = [];
    if (prefs.inApp) { toast("Pengingat: waktunya istirahat sejenak."); parts.push("tampilan dalam aplikasi"); }
    if (prefs.sound) { var r = play(prefs.tone, prefs.volume, prefs.style); if (r === "ok") parts.push("suara"); }
    if (!parts.length) say("Kanal Dalam Aplikasi dan Suara sedang nonaktif; hanya Web Push yang aktif.");
    else say("Uji lokal: " + parts.join(" + ") + ".");
  });

  function init() { applyAll(); setTimeout(applyAll, 700); }
  var a = dataApi();
  if (a && a.ready && a.ready.then) a.ready.then(init, init); else init();
})();
