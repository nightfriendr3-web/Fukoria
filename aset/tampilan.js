/* Fukoria: halaman Tampilan (tema, filter cahaya biru, ukuran font, aksesibilitas) + penerapan ke semua halaman. */
(function () {
  "use strict";
  if (window.__fkTampilan) return; window.__fkTampilan = true;
  var file = (location.pathname.split("/").pop() || "").toLowerCase();
  var isPage = /^12-/.test(file);
  var DEF = { theme: "Dark", blueLight: true, highContrast: false, reduceMotion: false, flowMode: true };
  var DEF2 = { blueLevel: 35, blueStart: "20:00", blueEnd: "06:00", fontPx: 16, dyslexia: false };
  var THEMES = ["Dark", "Terang", "Sepia", "Forest", "Otomatis"];

  // ---------- penyimpanan ----------
  function api() { return window.FukoriaData && window.FukoriaData.load ? window.FukoriaData : null; }
  function ld(k, d) {
    try { var a = api(); if (a) { var v = a.load(k, d); return v === undefined || v === null ? d : v; } var r = JSON.parse(localStorage.getItem("fk_" + k)); return r === null ? d : r; } catch (e) { return d; }
  }
  function sv(k, v) {
    try { var a = api(); if (a && a.save) { a.save(k, v); return; } localStorage.setItem("fk_" + k, JSON.stringify(v)); } catch (e) {}
  }
  function isTime(v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(v || ""); }
  function get() {
    var s = ld("settings", {}) || {}, a = Object.assign({}, DEF, (s && s.appearance) || {}), x = Object.assign({}, DEF2, ld("appearance2", {}) || {});
    var o = Object.assign({}, a, x);
    if (THEMES.indexOf(o.theme) < 0) o.theme = "Dark";
    o.fontPx = Math.max(14, Math.min(20, Math.round(Number(o.fontPx)) || 16));
    o.blueLevel = Math.max(0, Math.min(80, Math.round(Number(o.blueLevel)) || 0));
    if (!isTime(o.blueStart)) o.blueStart = DEF2.blueStart;
    if (!isTime(o.blueEnd)) o.blueEnd = DEF2.blueEnd;
    return o;
  }
  var K1 = ["theme", "blueLight", "highContrast", "reduceMotion", "flowMode"], K2 = ["blueLevel", "blueStart", "blueEnd", "fontPx", "dyslexia"];
  function put(p) {
    var a = {}, x = {}, has1 = false, has2 = false;
    Object.keys(p).forEach(function (k) { if (K1.indexOf(k) >= 0) { a[k] = p[k]; has1 = true; } else if (K2.indexOf(k) >= 0) { x[k] = p[k]; has2 = true; } });
    if (has1) { var s = ld("settings", {}) || {}; s.appearance = Object.assign({}, s.appearance || {}, a); sv("settings", s); }
    if (has2) sv("appearance2", Object.assign({}, ld("appearance2", {}) || {}, x));
  }

  // ---------- penerapan ke halaman ----------
  function mins(t) { var p = t.split(":"); return (+p[0]) * 60 + (+p[1]); }
  function inWindow(start, end) {
    var d = new Date(), n = d.getHours() * 60 + d.getMinutes(), s = mins(start), e = mins(end);
    if (s === e) return false;
    return s < e ? (n >= s && n < e) : (n >= s || n < e);
  }
  function effTheme(t) { if (t !== "Otomatis") return t; var h = new Date().getHours(); return h >= 6 && h < 18 ? "Terang" : "Dark"; }
  function applyGlobal(o) {
    var root = document.documentElement;
    if (o.fontPx !== 16 || root.getAttribute("data-fk-font")) { root.style.fontSize = o.fontPx === 16 ? "" : o.fontPx + "px"; if (o.fontPx === 16) root.removeAttribute("data-fk-font"); else root.setAttribute("data-fk-font", "1"); }
    applyTheme(o);
    var css = "";
    if (o.highContrast) css += 'body [class*="text-text-secondary"]{color:inherit!important;opacity:1!important} body [class*="border-text-primary"]{border-color:currentColor!important}';
    if (o.reduceMotion) css += "*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}";
    if (o.dyslexia) css += '*:not(.material-symbols-outlined):not(.material-icons){font-family:"OpenDyslexic","Atkinson Hyperlegible","Trebuchet MS","Comic Sans MS",Verdana,sans-serif!important;letter-spacing:.02em;word-spacing:.08em}';
    var st = document.getElementById("fk-tampilan-style");
    if (css) { if (!st) { st = document.createElement("style"); st.id = "fk-tampilan-style"; (document.head || document.documentElement).appendChild(st); } if (st.textContent !== css) st.textContent = css; }
    else if (st) st.remove();
    var ov = document.getElementById("fk-bluelight");
    var on = o.blueLight && o.blueLevel > 0 && (inWindow(o.blueStart, o.blueEnd) || Date.now() < forceUntil);
    if (on && document.body) {
      if (!ov) { ov = document.createElement("div"); ov.id = "fk-bluelight"; ov.setAttribute("aria-hidden", "true"); ov.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483000"; document.body.appendChild(ov); }
      ov.style.background = "rgba(255,150,40," + (o.blueLevel / 100 * 0.32).toFixed(3) + ")";
    } else if (ov) ov.remove();
  }


  // ---------- tema seluruh aplikasi (filter warna pada halaman paling luar) ----------
  var FIL = { Terang: "invert(1) hue-rotate(180deg)", Sepia: "invert(1) hue-rotate(180deg) sepia(.5)", Forest: "hue-rotate(-75deg) saturate(.9)" };
  var CNT = { Terang: "invert(1) hue-rotate(180deg)", Sepia: "invert(1) hue-rotate(180deg)", Forest: "hue-rotate(75deg)" };
  function topDoc() { try { if (window.parent && window.parent !== window) { var d = window.parent.document; if (d && d.documentElement) return d; } } catch (e) {} return document; }
  function putStyle(d, css) {
    var st = d.getElementById("fk-tema-style");
    if (!css) { if (st) st.remove(); d.documentElement.removeAttribute("data-fk-tema"); return; }
    if (!st) { st = d.createElement("style"); st.id = "fk-tema-style"; (d.head || d.documentElement).appendChild(st); }
    if (st.textContent !== css) st.textContent = css;
  }
  function applyTheme(o) {
    var t = effTheme(o.theme), top = topDoc(), f = FIL[t], c = CNT[t];
    var counter = f ? 'img,video,picture,[style*="background-image"],[data-fk-theme-btn]>div:first-child{filter:' + c + '}body[data-fk-theme]{background-color:#0D1321!important;color:#E8E6E3!important}' : "";
    var root = f ? "html[data-fk-tema]{filter:" + f + "}" : "";
    if (f) { top.documentElement.setAttribute("data-fk-tema", t.toLowerCase()); if (top !== document) putStyle(document, counter); putStyle(top, root + counter); }
    else { putStyle(top, ""); if (top !== document) putStyle(document, ""); }
    if (top !== document && f) document.documentElement.removeAttribute("data-fk-tema");
  }

  // ---------- halaman Tampilan ----------
  var UI = null;
  var SW = {
    Dark: { cls: "bg-bg-primary", inner: '<div class="h-10 rounded-sm bg-bg-elevated border border-text-primary/10 p-1.5 flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-accent-focus"></span><span class="h-1.5 w-8 rounded-full bg-text-primary/40"></span></div><span data-design-text-token="label-sm" class="text-label-sm text-text-primary">Dark</span>' },
    Terang: { cls: "bg-bg-elevated/50", inner: '<div class="h-10 rounded-sm bg-text-primary p-1.5 flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-accent-focus"></span><span class="h-1.5 w-8 rounded-full bg-bg-primary/40"></span></div><span data-design-text-token="label-sm" class="text-label-sm text-text-primary">Terang</span>' },
    Sepia: { cls: "bg-sepia-bg", inner: '<div class="h-10 rounded-sm bg-sepia-bg border border-sepia-text/20 p-1.5 flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-accent-warning"></span><span class="h-1.5 w-8 rounded-full bg-sepia-text/40"></span></div><span data-design-text-token="label-sm" class="text-label-sm text-sepia-text">Sepia</span>' },
    Forest: { cls: "bg-forest-bg", inner: '<div class="h-10 rounded-sm bg-forest-bg border border-forest-accent/30 p-1.5 flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-forest-accent"></span><span class="h-1.5 w-8 rounded-full bg-forest-accent/40"></span></div><span data-design-text-token="label-sm" class="text-label-sm text-forest-accent">Forest</span>' },
    Otomatis: { cls: "bg-bg-elevated/50", inner: '<div class="h-10 rounded-sm bg-gradient-to-r from-bg-primary to-sepia-bg p-1.5 flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-accent-teal"></span></div><span data-design-text-token="label-sm" class="text-label-sm text-text-primary">Otomatis</span>' }
  };
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function txt(e) { return (e.textContent || "").replace(/\s+/g, " ").trim(); }
  function article(h) { return $$("article").filter(function (a) { var t = a.querySelector("h2"); return t && txt(t).indexOf(h) === 0; })[0] || null; }

  function buildThemeButtons(grid, cur) {
    grid.setAttribute("role", "radiogroup"); grid.setAttribute("aria-label", "Tema warna");
    var btns = $$("button", grid);
    THEMES.forEach(function (name) {
      var b = btns.filter(function (x) { var s = $$("span", x); return s.length && txt(s[s.length - 1]) === name; })[0];
      if (!b) return;
      var sel = name === cur;
      b.className = "p-gutter-sm rounded-md " + SW[name].cls + " border " + (sel ? "border-accent-focus" : "border-border-subtle") + " text-left flex flex-col gap-gutter-xs";
      b.innerHTML = SW[name].inner;
      b.removeAttribute("aria-pressed"); b.setAttribute("role", "radio"); b.setAttribute("aria-checked", sel ? "true" : "false"); b.setAttribute("data-fk-theme-btn", name);
      b.style.boxShadow = sel ? "0 0 0 1px #6C8EEF" : "";
    });
  }
  function paintPreview(o) {
    if (!UI || !UI.card) return;
    var c = UI.card;
    if (UI.text) { UI.text.style.fontSize = (o.fontPx * 1.125).toFixed(1) + "px"; UI.text.style.lineHeight = "1.5"; }
    var tint = document.getElementById("fk-prev-tint");
    if (o.blueLight && o.blueLevel > 0) {
      if (!tint) { tint = document.createElement("div"); tint.id = "fk-prev-tint"; tint.setAttribute("aria-hidden", "true"); tint.style.cssText = "position:absolute;inset:0;pointer-events:none;border-radius:inherit"; c.appendChild(tint); }
      tint.style.background = "rgba(255,150,40," + (o.blueLevel / 100 * 0.32).toFixed(3) + ")";
    } else if (tint) tint.remove();
  }
  function sync() {
    if (!UI) return;
    var o = get();
    buildThemeButtons(UI.grid, o.theme);
    UI.blue.checked = !!o.blueLight;
    UI.level.value = o.blueLevel; UI.levelTxt.textContent = o.blueLevel + "%";
    UI.t1.value = o.blueStart; UI.t2.value = o.blueEnd;
    [UI.level, UI.t1, UI.t2].forEach(function (e) { e.disabled = !o.blueLight; e.style.opacity = o.blueLight ? "" : ".45"; });
    UI.font.value = o.fontPx; UI.fontTxt.textContent = o.fontPx + "px";
    blueInfo();
    UI.hc.checked = !!o.highContrast; UI.rm.checked = !!o.reduceMotion; UI.dys.checked = !!o.dyslexia; UI.flow.checked = o.flowMode !== false;
    applyGlobal(o); paintPreview(o);
  }
  var forceUntil = 0;
  function blueInfo() {
    if (!UI) return; var o = get(), el = document.getElementById("fk-blue-info");
    if (!el) { el = document.createElement("p"); el.id = "fk-blue-info"; el.style.cssText = "font-size:12px;opacity:.75;margin:4px 0 0"; var art = UI.t1.closest("article"); if (art) art.appendChild(el); }
    el.textContent = !o.blueLight ? "Filter cahaya biru mati." : inWindow(o.blueStart, o.blueEnd) ? "Filter sedang aktif di seluruh aplikasi (" + o.blueStart + " - " + o.blueEnd + ")." : "Filter menyala otomatis pukul " + o.blueStart + " sampai " + o.blueEnd + ". Menggeser slider menampilkan pratinjau sekarang.";
  }
  function change(p) {
    put(p);
    if ("blueLevel" in p || "blueLight" in p || "blueStart" in p) { forceUntil = Date.now() + 5000; setTimeout(function () { applyGlobal(get()); blueInfo(); }, 5100); }
    var o = get(); applyGlobal(o); paintPreview(o); blueInfo();
  }

  function initPage() {
    var aT = article("Tema"), aB = article("Filter Cahaya"), aA = article("Aksesibilitas");
    if (!aT || !aB || !aA) return false;
    var grid = $$("button", aT)[0] && $$("button", aT)[0].parentElement;
    var ranges = $$('input[type="range"]'), times = $$('input[type="time"]', aB);
    var blue = $$('input[type="checkbox"]', aB)[0];
    function chk(label) { var l = $$("label", aA).filter(function (x) { return txt(x).indexOf(label) === 0; })[0]; return l && l.querySelector('input[type="checkbox"]'); }
    var mulai = $$("button").filter(function (b) { return txt(b) === "Mulai Sesi"; })[0];
    var lvl = $$('input[type="range"]', aB)[0], fnt = $$('input[type="range"]', aA)[0];
    if (!grid || !blue || !lvl || !fnt || times.length < 2) return false;
    var card = mulai ? mulai.parentElement : null, text = null;
    if (card) $$("*", card).forEach(function (e) { if (!text && !e.children.length && /Contoh kartu/.test(txt(e))) text = e; });
    UI = {
      grid: grid, blue: blue, level: lvl, levelTxt: lvl.parentElement.querySelector("span.font-display") || document.createElement("span"),
      t1: times[0], t2: times[1], font: fnt, fontTxt: fnt.parentElement.querySelector("span.font-display") || document.createElement("span"),
      hc: chk("Kontras tinggi"), rm: chk("Kurangi animasi"), dys: chk("Font ramah disleksia"), flow: chk("Flow Mode"), card: card, text: text
    };
    if (!UI.hc || !UI.rm || !UI.dys || !UI.flow) { UI = null; return false; }
    if (card) card.style.position = "relative";
    // tombol tema: hentikan penukar gaya umum fukoria.js, simpan pilihan sendiri
    grid.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-fk-theme-btn]"); if (!b || !grid.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      var name = b.getAttribute("data-fk-theme-btn");
      put({ theme: name }); var o = get(); buildThemeButtons(grid, o.theme); applyGlobal(o); paintPreview(o);
      setTimeout(function () { $$("button", grid).forEach(function (x) { x.classList.remove("fg-picked"); }); }, 0);
    });
    blue.addEventListener("change", function () { change({ blueLight: blue.checked }); sync(); });
    lvl.addEventListener("input", function () { UI.levelTxt.textContent = lvl.value + "%"; change({ blueLevel: +lvl.value }); });
    [UI.t1, UI.t2].forEach(function (t) { t.addEventListener("change", function () { if (isTime(UI.t1.value) && isTime(UI.t2.value)) change({ blueStart: UI.t1.value, blueEnd: UI.t2.value }); }); });
    fnt.addEventListener("input", function () { UI.fontTxt.textContent = fnt.value + "px"; change({ fontPx: +fnt.value }); });
    UI.hc.addEventListener("change", function () { change({ highContrast: UI.hc.checked }); });
    UI.rm.addEventListener("change", function () { change({ reduceMotion: UI.rm.checked }); });
    UI.dys.addEventListener("change", function () { change({ dyslexia: UI.dys.checked }); });
    UI.flow.addEventListener("change", function () { change({ flowMode: UI.flow.checked }); });
    sync();
    return true;
  }

  function init() {
    applyGlobal(get());
    if (isPage) { if (!initPage()) setTimeout(initPage, 400); [300, 900, 2200].forEach(function (ms) { setTimeout(sync, ms); }); }
    setInterval(function () { applyGlobal(get()); if (UI) paintPreview(get()); }, 60000);
    try { var a = api(), r = a && a.ready; if (typeof r === "function") r = r.call(a); if (r && r.then) r.then(function () { applyGlobal(get()); sync(); }, function () {}); } catch (e) {}
  }
  window.addEventListener("storage", function () { applyGlobal(get()); sync(); });
  window.FukoriaAppearance = { get: get, apply: function () { applyGlobal(get()); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();