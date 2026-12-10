// Fukoria Soundscape: 13 suara bawaan (dibuat langsung di browser, tanpa file, bebas hak cipta) + lagu milik pengguna (MP3/MP4, disimpan di perangkat).
(function () {
  var page = parseInt((location.pathname.split("/").pop() || "").slice(0, 2), 10) || 0;
  if (page !== 1 && page !== 14) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function toast(m) { var t = document.getElementById("fg-toast"); if (!t) { t = document.createElement("div"); t.id = "fg-toast"; document.body.appendChild(t); } t.textContent = m; t.className = "show"; clearTimeout(t._h); t._h = setTimeout(function () { t.className = ""; }, 2600); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem("fk_" + k)); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem("fk_" + k, JSON.stringify(v)); } catch (e) {} }

  var BUILT = [
    ["rain", "water_drop", "Hujan di Jendela", "Suara hujan lembut"], ["forest", "park", "Hutan Pagi", "Suasana alam"],
    ["ocean", "waves", "Ombak Laut", "Suara ombak"], ["piano", "piano", "Piano Lembut", "Musik instrumental"],
    ["lofi", "headphones", "Lo-fi Instrumental", "Musik santai"], ["ambient", "blur_on", "Ambient Fokus", "Suara ambient"],
    ["cafe", "local_cafe", "Kafe Tenang", "Suasana kafe"], ["fire", "local_fire_department", "Perapian Hangat", "Suara perapian"],
    ["night", "bedtime", "Suara Malam", "Ambience malam"], ["white", "graphic_eq", "White Noise", "Suara putih"],
    ["brown", "water", "Brown Noise", "Noise seimbang"], ["deep", "psychology", "Deep Focus", "Fokus mendalam"], ["pink", "equalizer", "Pink Noise", "Noise lembut"]
  ].map(function (a) { return { id: a[0], icon: a[1], name: a[2], sub: a[3], built: true }; });

  // ---------- Mesin suara (WebAudio) ----------
  var ctx, master, cur = null, curId = null, audioEl = null;
  function AC() { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = load("vol", 0.6); master.connect(ctx.destination); } if (ctx.state === "suspended") ctx.resume(); return ctx; }
  function noiseBuf(kind) {
    var n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === "pink") { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
      else d[i] = w;
    }
    return b;
  }
  function Rig() { this.nodes = []; this.timers = []; this.out = ctx.createGain(); this.out.connect(master); }
  Rig.prototype.noise = function (kind, filters, gain) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf(kind); s.loop = true; var n = s; this.nodes.push(s);
    (filters || []).forEach(function (f) { var x = ctx.createBiquadFilter(); x.type = f[0]; x.frequency.value = f[1]; if (f[2]) x.Q.value = f[2]; n.connect(x); n = x; });
    var g = ctx.createGain(); g.gain.value = gain; n.connect(g); g.connect(this.out); s.start(); return g;
  };
  Rig.prototype.lfo = function (param, hz, depth) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); this.nodes.push(o); };
  Rig.prototype.every = function (fn, ms, jitter) { var self = this; (function loop() { var t = setTimeout(function () { fn(); loop(); }, ms + Math.random() * (jitter || 0)); self.timers.push(t); self._last = t; })(); };
  Rig.prototype.tone = function (f, dur, type, vol, dest, atk) {
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = type || "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (atk || 0.02)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.out); o.start(t); o.stop(t + dur + 0.1);
  };
  Rig.prototype.stop = function () { var self = this, t = ctx.currentTime; this.timers.forEach(clearTimeout); this.out.gain.setTargetAtTime(0, t, 0.15); setTimeout(function () { self.nodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); self.out.disconnect(); }, 600); };
  var N = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  var RECIPE = {
    rain: function (r) { r.noise("white", [["highpass", 700], ["lowpass", 7000]], 0.35); r.noise("pink", [["bandpass", 2500, 0.6]], 0.25); },
    forest: function (r) { var g = r.noise("pink", [["lowpass", 900]], 0.3); r.lfo(g.gain, 0.07, 0.1); r.every(function () { var f = 2200 + Math.random() * 1800, o = ctx.createOscillator(), e = ctx.createGain(), t = ctx.currentTime; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.12); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.05, t + 0.03); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(e); e.connect(r.out); o.start(t); o.stop(t + 0.25); }, 1500, 3500); },
    ocean: function (r) { var g = r.noise("brown", [["lowpass", 700]], 0.5); r.lfo(g.gain, 0.09, 0.35); r.noise("pink", [["bandpass", 1800, 0.5]], 0.05); },
    piano: function (r) { var sc = [60, 62, 64, 67, 69, 72, 74, 76]; r.every(function () { var m = sc[Math.floor(Math.random() * sc.length)]; r.tone(N(m), 3.5, "triangle", 0.18, null, 0.01); if (Math.random() < 0.3) r.tone(N(m - 12), 4, "sine", 0.12); }, 1100, 1600); },
    lofi: function (r) { var ch = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], i = 0, f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1400; f.connect(r.out); r.noise("white", [["highpass", 3000]], 0.012);
      var step = function () { ch[i % 4].forEach(function (m) { r.tone(N(m), 2.6, "triangle", 0.09, f, 0.05); }); r.tone(N(ch[i % 4][0] - 12), 2.4, "sine", 0.18, f, 0.03); i++; }; step(); r.every(step, 2400, 0); },
    ambient: function (r) { [110, 164.8, 220, 277.2].forEach(function (f, k) { var o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = k * 4 - 6; l.type = "lowpass"; l.frequency.value = 500; g.gain.value = 0.05; o.connect(l); l.connect(g); g.connect(r.out); o.start(); r.nodes.push(o); r.lfo(g.gain, 0.05 + k * 0.02, 0.03); }); },
    cafe: function (r) { r.noise("pink", [["bandpass", 900, 0.4]], 0.3); r.every(function () { r.tone(2400 + Math.random() * 1500, 0.12, "sine", 0.03); }, 2500, 5000); },
    fire: function (r) { r.noise("brown", [["lowpass", 500]], 0.4); r.every(function () { var s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = noiseBuf("white"); g.gain.setValueAtTime(0.25 * Math.random() + 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); var h = ctx.createBiquadFilter(); h.type = "highpass"; h.frequency.value = 2000; s.connect(h); h.connect(g); g.connect(r.out); s.start(t, Math.random() * 2, 0.08); }, 120, 500); },
    night: function (r) { r.noise("pink", [["lowpass", 400]], 0.15); var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 4300; g.gain.value = 0.0; o.connect(g); g.connect(r.out); o.start(); r.nodes.push(o); var m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.value = 6; mg.gain.value = 0.02; m.connect(mg); mg.connect(g.gain); m.start(); r.nodes.push(m); var b = ctx.createConstantSource ? ctx.createConstantSource() : null; if (b) { b.offset.value = 0.02; b.connect(g.gain); b.start(); r.nodes.push(b); } },
    white: function (r) { r.noise("white", [["lowpass", 9000]], 0.15); },
    brown: function (r) { r.noise("brown", [], 0.5); },
    pink: function (r) { r.noise("pink", [], 0.6); },
    deep: function (r) { var o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.createGain(); o.frequency.value = 110; a.gain.value = 0.12; g.gain.value = 0.5; o.connect(a); a.connect(r.out); r.lfo(a.gain, 40, 0.05); o.start(); r.nodes.push(o); r.noise("brown", [["lowpass", 300]], 0.3); }
  };

  // ---------- Lagu pengguna (IndexedDB) ----------
  var DB = null;
  function db() { return new Promise(function (ok, no) { if (DB) return ok(DB); var q = indexedDB.open("fukoria-audio", 1); q.onupgradeneeded = function () { q.result.createObjectStore("tracks", { keyPath: "id", autoIncrement: true }); }; q.onsuccess = function () { DB = q.result; ok(DB); }; q.onerror = function () { no(q.error); }; }); }
  function tx(mode, fn) { return db().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction("tracks", mode), r = fn(t.objectStore("tracks")); t.oncomplete = function () { ok(r && r.result); }; t.onerror = function () { no(t.error); }; }); }); }
  function listMine() { return tx("readonly", function (s) { return s.getAll(); }).then(function (a) { return a || []; }).catch(function () { return []; }); }
  function addMine(name, blob) { return tx("readwrite", function (s) { return s.add({ name: name, type: blob.type, blob: blob, at: Date.now() }); }); }
  function delMine(id) { return tx("readwrite", function (s) { return s.delete(id); }); }

  // ---------- Putar / hentikan ----------
  function stopAll() { if (cur) { cur.stop(); cur = null; } if (audioEl) { audioEl.pause(); try { URL.revokeObjectURL(audioEl.src); } catch (e) {} audioEl = null; } curId = null; }
  function play(t) {
    stopAll(); curId = t.id; save("active", { id: t.id, name: t.name });
    if (t.built) { AC(); cur = new Rig(); RECIPE[t.id](cur); }
    else { AC(); audioEl = new Audio(URL.createObjectURL(t.blob)); audioEl.loop = true; audioEl.volume = load("vol", 0.6); audioEl.play().catch(function () { toast("Browser tidak bisa memutar file ini."); }); }
    paint();
  }
  function toggle(t) { if (curId === t.id) { stopAll(); paint(); } else play(t); }
  function setVol(v) { save("vol", v); if (master) master.gain.value = v; if (audioEl) audioEl.volume = v; }

  // ---------- Tampilan ----------
  var css = document.createElement("style");
  css.textContent = "#fk-pm{position:absolute;right:0;top:calc(100% + 8px);width:300px;max-width:88vw;z-index:60;background:rgba(15,22,40,.97);border:1px solid rgba(255,255,255,.12);border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.5);overflow:hidden;display:none;color:#E8E6E3}" +
    "#fk-pm.open{display:block}#fk-pm .l{max-height:176px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#4b5b85 transparent}#fk-pm .l::-webkit-scrollbar{width:5px}#fk-pm .l::-webkit-scrollbar-thumb{background:#4b5b85;border-radius:4px}#fk-pm .i{padding:6px 10px}#fk-pm.up{top:auto;bottom:calc(100% + 8px)}#fk-pm .i{display:flex;align-items:center;gap:10px;padding:8px 10px;cursor:pointer;border:0;background:none;width:100%;text-align:left;color:inherit}" +
    "#fk-pm .i:hover,#fk-pm .i.on{background:rgba(108,142,239,.18)}#fk-pm .ic{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:rgba(255,255,255,.06);color:#5EEAD4}" +
    "#fk-pm .t{flex:1;min-width:0;font-size:12px;font-weight:600}#fk-pm .t small{display:block;font-weight:400;opacity:.65;font-size:10px}" +
    "#fk-pm .p{width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,.4);display:grid;place-items:center;background:none;color:#fff;cursor:pointer}" +
    "#fk-pm .add{border-top:1px solid rgba(255,255,255,.12);font-size:12px;font-weight:600}#fk-pm .ft{padding:6px 12px 10px;font-size:10px;color:#5EEAD4;display:flex;gap:6px;align-items:center}" +
    "#fk-up{margin-top:16px;padding:18px;border-radius:16px;background:rgba(15,22,40,.6);border:1px dashed rgba(108,142,239,.5);color:#E8E6E3}#fk-up input[type=text]{width:100%;padding:10px;border-radius:10px;background:#0B1222;border:1px solid rgba(255,255,255,.15);color:#fff;margin:8px 0}" +
    "#fk-up .b{padding:10px 16px;border-radius:10px;background:linear-gradient(90deg,#6C8EEF,#A78BFA);color:#0B1222;font-weight:700;border:0;cursor:pointer}#fk-up .r{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid rgba(255,255,255,.08);font-size:13px}#fk-up .r span.n{flex:1}" +
    "#fk-up .s{padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:none;color:#fff;cursor:pointer;font-size:12px}";
  document.head.appendChild(css);
  var mine = [];
  function all() { return BUILT.concat(mine.map(function (m) { return { id: "u" + m.id, uid: m.id, icon: "audio_file", name: m.name, sub: "Lagumu", blob: m.blob }; })); }
  function ico(n) { return '<span class="material-symbols-outlined" style="font-size:18px">' + n + "</span>"; }
  function paint() {
    var pm = $("#fk-pm"); if (pm) {
      pm.querySelector(".l").innerHTML = all().map(function (t) { var on = curId === t.id; return '<button class="i' + (on ? " on" : "") + '" data-id="' + t.id + '"><span class="ic">' + ico(on ? "equalizer" : t.icon) + '</span><span class="t">' + esc(t.name) + "<small>" + esc(t.sub) + '</small></span><span class="p" data-p="' + t.id + '">' + ico(on ? "pause" : "play_arrow") + "</span></button>"; }).join("");
      var a = load("active", null); pm.querySelector(".ft b").textContent = a ? a.name : "belum dipilih";
    }
    var f = $$("span").filter(function (s) { return /^Preset:/.test(s.textContent.trim()) && s.children.length === 0; })[0]; var a2 = load("active", null); if (f && a2) f.textContent = "Preset: " + a2.name;
    var ml = $("#fk-ml"); if (ml) ml.innerHTML = mine.length ? mine.map(function (m) { var id = "u" + m.id; return '<div class="r"><span class="material-symbols-outlined">audio_file</span><span class="n">' + esc(m.name) + '</span><button class="s" data-play="' + m.id + '">' + (curId === id ? "Jeda" : "Putar") + '</button><button class="s" data-del="' + m.id + '">Hapus</button></div>'; }).join("") : '<p style="opacity:.6;font-size:13px;margin:8px 0 0">Belum ada lagu. Pilih file di atas.</p>';
    var mp = $("#fk-masterbtn span.material-symbols-outlined"); if (mp) mp.textContent = curId ? "pause" : "play_arrow";
  }
  function refresh() { return listMine().then(function (a) { mine = a; paint(); }); }

  function build() {
    if (page === 1) {
      var btn = $$("button").filter(function (b) { return /^music_note\s*Preset/.test(b.textContent.replace(/\s+/g, " ").trim()); })[0]; if (!btn) return;
      var host = btn.parentElement; host.style.position = "relative";
      var pm = document.createElement("div"); pm.id = "fk-pm"; pm.innerHTML = '<div class="l"></div><button class="i add" data-add="1"><span class="ic">' + ico("add") + '</span><span class="t">Tambahkan Lagumu</span></button><div class="ft">● Preset aktif: <b></b></div>'; host.appendChild(pm);
      btn.setAttribute("data-fk-preset", "1");
    } else {
      var addBtn = $$("button").filter(function (b) { return /Tambah Preset Baru/.test(b.textContent); })[0]; if (!addBtn) return;
      addBtn.setAttribute("data-fk-addbtn", "1");
      var box = document.createElement("section"); box.id = "fk-up"; box.style.display = "none";
      box.innerHTML = '<h2 style="font-weight:700;font-size:18px;margin:0">Tambahkan lagumu</h2><p style="opacity:.7;font-size:13px;margin:4px 0 8px">Pilih file MP3, MP4, M4A, WAV, atau OGG dari perangkatmu. Lagu hanya disimpan di perangkat ini, tidak diunggah ke internet. Maksimal 80 MB per file.</p>' +
        '<input id="fk-file" type="file" accept="audio/*,video/mp4,.mp3,.mp4,.m4a,.wav,.ogg" style="display:block;margin:6px 0;color:#fff"><input id="fk-name" type="text" placeholder="Nama lagu" maxlength="40"><button class="b" id="fk-save">Simpan lagu</button><p id="fk-msg" style="font-size:12px;color:#FBBF24;min-height:1.2em;margin:8px 0 0"></p><div id="fk-ml"></div>';
      addBtn.closest("div").parentElement.insertBefore(box, addBtn.closest("div").nextSibling);
      var mb = $$("button").filter(function (b) { return b.previousElementSibling === null && /Master/.test(b.parentElement.textContent) && b.querySelector(".material-symbols-outlined"); })[0] || $$("button").filter(function (b) { return /Master/.test((b.parentElement || {}).textContent || "") && b.querySelector("svg,.material-symbols-outlined"); })[0];
      if (mb) { mb.id = "fk-masterbtn"; var rg = $('input[type=range]', mb.parentElement); if (rg) { rg.value = Math.round(load("vol", 0.6) * 100); rg.addEventListener("input", function () { setVol(rg.value / 100); }); } }
    }
  }
  function openUp() { var b = $("#fk-up"); if (b) { b.style.display = "block"; b.scrollIntoView({ behavior: "smooth", block: "center" }); } }

  document.addEventListener("click", function (e) {
    var t = e.target, pm = $("#fk-pm");
    if (pm && pm.classList.contains("open") && !t.closest("#fk-pm") && !t.closest("[data-fk-preset]")) pm.classList.remove("open");
    var pb = t.closest("[data-fk-preset]");
    if (pb) { e.preventDefault(); e.stopImmediatePropagation(); refresh(); pm.classList.remove("up"); pm.classList.toggle("open"); if (pm.classList.contains("open")) { var r = pm.getBoundingClientRect(); if (r.bottom > innerHeight - 8) pm.classList.add("up"); } return; }
    if (t.closest("#fk-pm")) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (t.closest("[data-add]")) { location.href = "14-pengaturan-soundscape.html#tambah"; return; }
      var it = t.closest(".i[data-id]"); if (it) { var tr = all().filter(function (x) { return x.id === it.dataset.id; })[0]; if (tr) toggle(tr); }
      return;
    }
    if (t.closest("[data-fk-addbtn]")) { e.preventDefault(); e.stopImmediatePropagation(); openUp(); return; }
    if (t.closest("#fk-up")) {
      e.preventDefault(); e.stopImmediatePropagation();
      var d = t.closest("[data-del]"), p = t.closest("[data-play]");
      if (d) { var id = +d.dataset.del; if (curId === "u" + id) stopAll(); delMine(id).then(refresh); }
      else if (p) { var m = mine.filter(function (x) { return x.id === +p.dataset.play; })[0]; if (m) toggle({ id: "u" + m.id, name: m.name, blob: m.blob }); }
      else if (t.closest("#fk-save")) save_();
      return;
    }
    var mbt = t.closest("#fk-masterbtn");
    if (mbt) { e.preventDefault(); e.stopImmediatePropagation(); if (curId) { stopAll(); paint(); } else { var a = load("active", null), tr2 = a && all().filter(function (x) { return x.id === a.id; })[0]; play(tr2 || BUILT[0]); } }
  }, true);
  document.addEventListener("change", function (e) { if (e.target.id === "fk-file" && e.target.files[0]) { var n = $("#fk-name"); if (n && !n.value) n.value = e.target.files[0].name.replace(/\.[^.]+$/, "").slice(0, 40); } });
  function save_() {
    var f = $("#fk-file").files[0], name = $("#fk-name").value.trim(), msg = $("#fk-msg"); msg.style.color = "#FBBF24";
    if (!f) { msg.textContent = "Pilih file lagu dulu."; return; }
    if (!/^(audio\/|video\/mp4)/.test(f.type) && !/\.(mp3|mp4|m4a|wav|ogg)$/i.test(f.name)) { msg.textContent = "Format tidak didukung. Pakai MP3, MP4, M4A, WAV, atau OGG."; return; }
    if (f.size > 80 * 1048576) { msg.textContent = "File terlalu besar (maksimal 80 MB)."; return; }
    if (name.length < 2) { msg.textContent = "Beri nama lagu (minimal 2 huruf)."; return; }
    addMine(name, f).then(function () { msg.style.color = "#5EEAD4"; msg.textContent = "Lagu tersimpan. Sekarang ada di daftar Preset di Home."; $("#fk-file").value = ""; $("#fk-name").value = ""; return refresh(); }).catch(function () { msg.textContent = "Gagal menyimpan (penyimpanan penuh atau mode privat)."; });
  }
  function init() { build(); refresh(); if (location.hash === "#tambah") setTimeout(openUp, 300); }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
