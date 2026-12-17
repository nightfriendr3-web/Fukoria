// Fukoria Soundscape: 13 suara bawaan (dibuat langsung di browser, tanpa file, bebas hak cipta) + lagu milik pengguna (MP3/MP4, tersinkron antarperangkat melalui Tigris).
(function () {
  function start() {
  var page = parseInt((location.pathname.split("/").pop() || "").slice(0, 2), 10) || 0;
  var fkUI = page === 1 || page === 14;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function toast(m) { var t = document.getElementById("fg-toast"); if (!t) { t = document.createElement("div"); t.id = "fg-toast"; document.body.appendChild(t); } t.textContent = m; t.className = "show"; clearTimeout(t._h); t._h = setTimeout(function () { t.className = ""; }, 2600); }
  function load(k, d) { if (window.FukoriaData) return window.FukoriaData.load(k, d); try { var v = JSON.parse(localStorage.getItem("fk_" + k)); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v) { if (window.FukoriaData) { window.FukoriaData.save(k, v); return; } try { localStorage.setItem("fk_" + k, JSON.stringify(v)); } catch (e) {} }

  var BUILT = [
    ["rain", "water_drop", "Hujan", "Tetesan hujan alami"],
    ["lofi", "headphones", "Lo-fi", "Musik instrumental santai"],
    ["brown", "graphic_eq", "Brown Noise", "Noise rendah dan lembut"],
    ["fire", "local_fire_department", "Perapian", "Keretakan kayu alami"],
    ["cafe", "local_cafe", "Suasana Kafe", "Ambience kafe"]
  ].map(function (a) {
    return {
      id: a[0],
      icon: a[1],
      name: a[2],
      sub: a[3],
      built: true
    };
  });

  // ---------- Mesin suara (WebAudio) ----------
  var ctx, master, cur = null, curId = null, audioEl = null;
  function AC() {
    if (!ctx) {
      var AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Web Audio API tidak didukung perangkat ini.");

      ctx = new AudioContextClass();
      master = ctx.createGain();

      var savedMaster = Number(load("vol", 0.6));
      if (!Number.isFinite(savedMaster) || savedMaster < 0) { savedMaster = 0.6; save("vol", savedMaster); }

      master.gain.value = Math.max(0, Math.min(1, savedMaster));
      var fkLimit = ctx.createDynamicsCompressor(); fkLimit.threshold.value = -3; fkLimit.knee.value = 0; fkLimit.ratio.value = 20; fkLimit.attack.value = 0.003; fkLimit.release.value = 0.25; master.connect(fkLimit); fkLimit.connect(ctx.destination);
    }

    if (ctx.state === "suspended") {
      ctx.resume().catch(function (err) {
        console.warn("AudioContext belum dapat diaktifkan:", err);
      });
    }

    return ctx;
  }

// FUKORIA V8 - AUDIO CONTEXT UNLOCK
  function fkUnlockAudioContext() {
    try {
      var audioContext = AC();
      if (audioContext && audioContext.state === "suspended") {
        audioContext.resume().catch(function (err) {
          console.warn("Gagal membuka AudioContext:", err);
        });
      }
    } catch (err) {
      console.error("Audio Fukoria tidak dapat diaktifkan:", err);
    }
  }

  ["pointerdown", "touchstart", "keydown"].forEach(function (eventName) {
    document.addEventListener(eventName, fkUnlockAudioContext, {
      capture: true,
      passive: true
    });
  });
// END FUKORIA V8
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
  function Rig(destination) { this.nodes = []; this.timers = []; this.out = ctx.createGain(); this.out.connect(destination || master); }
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
    // Kalibrasi awal loudness kanal bawaan.
  // Terpisah dari slider kanal dan Master.
  var CHANNEL_CALIBRATION = {
    rain: 0.85,
    lofi: 0.55,
    brown: 0.28,
    fire: 0.60,
    cafe: 0.45
  };
  var RECIPE = {
    rain: function (r) {
    // Dasar hujan lembut dengan desis yang dikurangi.
    var bed = r.noise("pink", [["lowpass", 1250]], 0.18);
    r.lfo(bed.gain, 0.035, 0.025);

    // Tekstur tetesan air.
    var patter = r.noise("white", [
        ["highpass", 1900],
        ["lowpass", 5600]
    ], 0.025);
    r.lfo(patter.gain, 0.085, 0.009);

    // Tetesan acak dengan variasi frekuensi dan intensitas.
    var drops = noiseBuf("white");

    r.every(function () {
        var t = ctx.currentTime;
        var source = ctx.createBufferSource();
        var high = ctx.createBiquadFilter();
        var band = ctx.createBiquadFilter();
        var envelope = ctx.createGain();

        source.buffer = drops;

        high.type = "highpass";
        high.frequency.value = 1100 + Math.random() * 1500;

        band.type = "bandpass";
        band.frequency.value = 1700 + Math.random() * 3000;
        band.Q.value = 0.8;

        var peak = 0.025 + Math.random() * 0.035;
        var duration = 0.09 + Math.random() * 0.15;

        envelope.gain.setValueAtTime(0.0001, t);
        envelope.gain.exponentialRampToValueAtTime(peak, t + 0.009);
        envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);

        source.connect(high);
        high.connect(band);
        band.connect(envelope);
        envelope.connect(r.out);

        source.start(t, Math.random() * 3.5, 0.24);
        source.stop(t + 0.25);
        r.nodes.push(source);
    }, 260, 720);
},
    forest: function (r) { var g = r.noise("pink", [["lowpass", 900]], 0.3); r.lfo(g.gain, 0.07, 0.1); r.every(function () { var f = 2200 + Math.random() * 1800, o = ctx.createOscillator(), e = ctx.createGain(), t = ctx.currentTime; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.12); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.05, t + 0.03); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(e); e.connect(r.out); o.start(t); o.stop(t + 0.25); }, 1500, 3500); },
    ocean: function (r) { var g = r.noise("brown", [["lowpass", 700]], 0.5); r.lfo(g.gain, 0.09, 0.35); r.noise("pink", [["bandpass", 1800, 0.5]], 0.05); },
    piano: function (r) { var sc = [60, 62, 64, 67, 69, 72, 74, 76]; r.every(function () { var m = sc[Math.floor(Math.random() * sc.length)]; r.tone(N(m), 3.5, "triangle", 0.18, null, 0.01); if (Math.random() < 0.3) r.tone(N(m - 12), 4, "sine", 0.12); }, 1100, 1600); },
    lofi: function (r) {
    var progression = [
        [57, 60, 64, 67],
        [53, 57, 60, 64],
        [48, 52, 55, 59],
        [55, 59, 62, 65]
    ];

    var index = 0;
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1750;
    filter.connect(r.out);

    // Tekstur vinyl sangat halus.
    r.noise("white", [["highpass", 3800]], 0.006);

    function step() {
        var chord = progression[index % progression.length];

        chord.forEach(function (note) {
            r.tone(N(note), 2.2, "triangle", 0.055, filter, 0.07);
        });

        // Bass lembut.
        r.tone(N(chord[0] - 12), 1.8, "sine", 0.11, filter, 0.035);

        // Ketukan low-end ringan.
        r.tone(58, 0.16, "sine", 0.075, filter, 0.008);

        // Aksen ritmis halus.
        if (index % 2 === 1) {
            r.tone(1750, 0.055, "triangle", 0.009, filter, 0.006);
        }

        index++;
    }

    step();
    r.every(step, 2400, 0);
},
    ambient: function (r) { [110, 164.8, 220, 277.2].forEach(function (f, k) { var o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = k * 4 - 6; l.type = "lowpass"; l.frequency.value = 500; g.gain.value = 0.05; o.connect(l); l.connect(g); g.connect(r.out); o.start(); r.nodes.push(o); r.lfo(g.gain, 0.05 + k * 0.02, 0.03); }); },
    cafe: function (r) {
    // Lapisan ambience rendah dan teredam.
    r.noise("pink", [["lowpass", 650]], 0.075);
    r.noise("pink", [["bandpass", 1050, 0.55]], 0.065);
    r.noise("pink", [["bandpass", 430, 0.65]], 0.045);

    // Bunyi kecil menyerupai aktivitas cangkir/peralatan.
    r.every(function () {
        var frequency = 1250 + Math.random() * 1300;
        var duration = 0.045 + Math.random() * 0.07;
        var volume = 0.006 + Math.random() * 0.006;

        r.tone(frequency, duration, "sine", volume, null, 0.012);
    }, 1700, 4200);

    // Percakapan latar sintetis yang sangat pelan.
    r.every(function () {
        var frequency = 180 + Math.random() * 260;

        r.tone(
            frequency,
            0.22 + Math.random() * 0.25,
            "triangle",
            0.008,
            null,
            0.045
        );
    }, 900, 1800);
},
    fire: function (r) {
    // Bara api dengan frekuensi rendah.
    r.noise("brown", [["lowpass", 420]], 0.16);

    // Letupan kayu acak dengan variasi karakter.
    r.every(function () {
        var t = ctx.currentTime;
        var source = ctx.createBufferSource();
        var high = ctx.createBiquadFilter();
        var band = ctx.createBiquadFilter();
        var envelope = ctx.createGain();

        source.buffer = noiseBuf("white");

        high.type = "highpass";
        high.frequency.value = 900 + Math.random() * 1500;

        band.type = "bandpass";
        band.frequency.value = 1300 + Math.random() * 2600;
        band.Q.value = 0.75;

        var peak = 0.025 + Math.random() * 0.045;
        var duration = 0.045 + Math.random() * 0.11;

        envelope.gain.setValueAtTime(0.0001, t);
        envelope.gain.exponentialRampToValueAtTime(peak, t + 0.006);
        envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);

        source.connect(high);
        high.connect(band);
        band.connect(envelope);
        envelope.connect(r.out);

        source.start(t, Math.random() * 2.8, 0.16);
        source.stop(t + 0.18);
        r.nodes.push(source);
    }, 420, 1450);
},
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
  function updateMine(row) { return tx("readwrite", function (s) { return s.put(row); }); }
  function localMine() {
    return tx("readonly", function (s) { return s.getAll(); }).then(function (rows) {
      rows = rows || [];
      var api = window.FukoriaData, currentUid = api && api.uid;
      var guest = false, guestSession = null, guestMigrationSession = null, owner = null;
      try {
        guest = localStorage.getItem("fk_guest") === "1";
        guestSession = localStorage.getItem("fk_guest_session");
        guestMigrationSession = localStorage.getItem("fk_guest_audio_migration_session");
        owner = localStorage.getItem("fk_data_owner_uid");
      } catch (e) {}
      var visible = [];
      rows.forEach(function (row) {
        if (currentUid) {
          if (row.ownerUid === currentUid) { visible.push(row); return; }
          if (guestMigrationSession && row.ownerUid === "guest:" + guestMigrationSession) {
            row.ownerUid = currentUid; updateMine(row).catch(function () {}); visible.push(row); return;
          }
          // Baris lama tanpa owner hanya boleh diadopsi jika cache sebelumnya
          // belum dimiliki akun lain atau memang milik akun yang sedang aktif.
          if (!row.ownerUid && (!owner || owner === currentUid)) {
            row.ownerUid = currentUid; updateMine(row).catch(function () {}); visible.push(row);
          }
          return;
        }
        if (guest && guestSession && row.ownerUid === "guest:" + guestSession) visible.push(row);
        else if (guest && guestSession && !row.ownerUid && !owner) {
          row.ownerUid = "guest:" + guestSession; updateMine(row).catch(function () {}); visible.push(row);
        }
      });
      return visible;
    }).catch(function () { return []; });
  }
  function contentTypeOf(file) {
    if (file && file.type && /^(audio\/|video\/mp4$)/.test(file.type)) return file.type;
    var ext = String(file && file.name || "").split(".").pop().toLowerCase();
    return ({ mp3: "audio/mpeg", mp4: "video/mp4", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg" })[ext] || "";
  }
  function migrateLegacy(rows) {
    var api = window.FukoriaData;
    if (!api || !api.synced || !api.uploadSoundscape || !rows.length) return Promise.resolve(rows);
    var owner = null; try { owner = localStorage.getItem("fk_data_owner_uid"); } catch (_) {}
    if (owner && owner !== api.uid) return Promise.resolve(rows);
    var chain = Promise.resolve();
    rows.forEach(function (row) {
      if (row.cloudId || !row.blob) return;
      chain = chain.then(function () {
        var type = contentTypeOf({ type: row.type, name: row.name });
        if (!type) return;
        return api.uploadSoundscape(row.name, row.blob, type).then(function (remote) {
          row.cloudId = remote.id; row.storagePath = remote.storagePath; row.type = remote.contentType;
          return updateMine(row).then(function () {
            var active = load("active", null);
            if (active && active.id === "u" + row.id) save("active", { id: "u" + remote.id, name: row.name });
          });
        }).catch(function (err) { console.warn("Migrasi lagu lama ke cloud gagal; file lokal tetap dipertahankan dan akan dicoba lagi:", row.name, err); });
      });
    });
    return chain.then(function () { return localMine(); });
  }
  function listMine() {
    return localMine().then(function (local) {
      var api = window.FukoriaData;
      if (!api || !api.synced || !api.listSoundscapes) return local;
      return migrateLegacy(local).then(function (cached) {
        return api.listSoundscapes().then(function (remote) {
          return remote.map(function (r) {
            var hit = cached.filter(function (x) { return x.cloudId === r.id; })[0];
            return { id: r.id, cloudId: r.id, name: r.name, type: r.contentType, blob: hit && hit.blob, storagePath: r.storagePath, at: r.createdAt };
          }).concat(cached.filter(function (x) { return !x.cloudId; }));
        });
      });
    }).catch(function (err) { console.warn("Gagal memuat daftar lagu:", err); return localMine(); });
  }
  function addMine(name, blob) {
    var type = contentTypeOf(blob);
    var api = window.FukoriaData, ownerUid = api && api.uid;
    if (!ownerUid) {
      try {
        if (localStorage.getItem("fk_guest") === "1") ownerUid = "guest:" + (localStorage.getItem("fk_guest_session") || "legacy");
      } catch (e) {}
    }
    var localRow = { name: name, type: type || blob.type, blob: blob, at: Date.now(), ownerUid: ownerUid || "guest:legacy" };
    return tx("readwrite", function (s) { return s.add(localRow); }).then(function (id) {
      localRow.id = id;
      var api = window.FukoriaData;
      if (!api || !api.synced || !api.uploadSoundscape) return { localOnly: true, id: id };
      if (!type) return { localOnly: true, id: id };
      return api.uploadSoundscape(name, blob, type).then(function (remote) {
        localRow.cloudId = remote.id; localRow.storagePath = remote.storagePath; localRow.type = remote.contentType;
        return updateMine(localRow).then(function () { return { synced: true, id: id, cloudId: remote.id }; });
      }).catch(function (err) { console.warn("Lagu tersimpan lokal, tetapi upload cloud gagal:", err); return { localOnly: true, id: id, error: err }; });
    });
  }
  function delMine(track) {
    if (track && track.cloudId && window.FukoriaData && window.FukoriaData.synced) {
      return window.FukoriaData.deleteSoundscape(track.cloudId, track.storagePath).then(function () {
        return localMine().then(function (rows) {
          return Promise.all(rows.filter(function (r) { return r.cloudId === track.cloudId; }).map(function (r) { return tx("readwrite", function (s) { return s.delete(r.id); }); }));
        });
      });
    }
    return tx("readwrite", function (s) { return s.delete(track.id); });
  }

  // ---------- FUKORIA SOUND MULTICHANNEL V1 ----------
  var channels = {};
  var userAudioUrls = {};

  function channelGain(id) {
    AC();
    if (!channels[id]) {
      var gain = ctx.createGain();
      gain.gain.value = Number(load("sound_channel_" + id, 1));
      gain.connect(master);
      channels[id] = {
        id: id,
        gain: gain,
        rig: null,
        audio: null,
        source: null,
        name: id,
        playing: false
      };
    }
    return channels[id];
  }

  function stopChannel(id) {
    var ch = channels[id];
    if (!ch) return;

    if (ch.rig) {
      try { ch.rig.stop(); } catch (e) {}
      ch.rig = null;
    }

    if (ch.audio) {
      try { ch.audio.pause(); } catch (e) {}
      try { ch.audio.removeAttribute("src"); ch.audio.load(); } catch (e) {}
      ch.audio = null;
    }

    if (ch.source) {
      try { ch.source.disconnect(); } catch (e) {}
      ch.source = null;
    }

    ch.playing = false; fkSimpanLive();
  }

  function stopAll() {
    Object.keys(channels).forEach(stopChannel);
    cur = null;
    curId = null;
    audioEl = null;
  }

  function play(t) {
    if (!t || !t.id) return;

    var ch = channelGain(t.id);
    ch.name = t.name || t.id;

    if (ch.playing) {
      stopChannel(t.id);
      if (curId === t.id) {
        curId = null;
        cur = null;
        audioEl = null;
      }
      save("sound_active_channels", activeChannelIds());
      paint();
      return;
    }

    if (t.built) {
      try {
        ch.rig = new Rig(ch.gain);
        ch.rig.out.gain.value = CHANNEL_CALIBRATION[t.id] || 1;
        RECIPE[t.id](ch.rig);
        ch.playing = true;
        cur = ch.rig;
        curId = t.id;
        save("active", { id: t.id, name: t.name }); save("sound_active_channels", activeChannelIds()); fkSimpanLive(); fkCekSenyap();
        paint();
      } catch (err) {
        stopChannel(t.id);
        console.error("Soundscape preset gagal dimainkan:", err);
        toast("Preset tidak dapat dimainkan.");
      }
      return;
    }

    function startAudio(src) {
      if (!src) {
        toast("File lagu belum tersedia di perangkat ini.");
        return;
      }

      var audio = new Audio();
      audio.preload = "auto";
      audio.loop = true;
      audio.volume = 1;
      audio.src = src;

      try {
        var mediaSource = ctx.createMediaElementSource(audio);
        mediaSource.connect(ch.gain);
        ch.source = mediaSource;
      } catch (err) {
        console.error("Audio channel:", err);
        toast("Gagal membuat kanal audio.");
        return;
      }

      ch.audio = audio;

      audio.play().then(function () {
        ch.playing = true;
        curId = t.id;
        audioEl = audio;
        save("active", { id: t.id, name: t.name }); save("sound_active_channels", activeChannelIds()); fkSimpanLive(); fkCekSenyap();
        paint();
      }).catch(function (err) {
        stopChannel(t.id);
        console.error(err);
        toast("Browser menolak pemutaran. Tekan tombol Putar kembali.");
      });
    }

    if (t.blob) {
      startAudio(URL.createObjectURL(t.blob));
    } else if (t.storagePath && window.FukoriaData &&
               window.FukoriaData.getSoundscapeUrl) {
      window.FukoriaData.getSoundscapeUrl(t.storagePath)
        .then(startAudio)
        .catch(function (err) {
          console.warn(err);
          toast("Gagal mengambil lagu dari cloud.");
        });
    } else {
      toast("File lagu belum tersedia di perangkat ini.");
    }
  }

  function toggle(t) {
    play(t);
  }

  function setVol(v) {
    v = Math.max(0, Math.min(1, Number(v) || 0));
    save("vol", v);
    if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
  }

  function setChannelVol(id, value) {
    var v = Math.max(0, Math.min(1, Number(value) || 0));

    // Simpan nilai pilihan pengguna, termasuk 0%.
    save("sound_channel_" + id, v);

    // Jangan membuat AudioContext ketika slider digerakkan.
    // Perbarui kanal hanya jika kanal tersebut sudah tersedia.
    var existing = channels[id];

    if (existing && existing.gain) {
      if (ctx && ctx.state === "running") {
        existing.gain.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
      } else {
        existing.gain.gain.value = v;
      }
    }
  }

  function playAll() {
    var active = Object.keys(channels).filter(function (id) {
      return channels[id].playing;
    });
    if (active.length) {
      active.forEach(stopChannel);
      curId = null;
      paint();
      return;
    }

    var saved = load("sound_active_channels", []);
    if (!Array.isArray(saved) || !saved.length) {
      play(BUILT[0]);
      return;
    }

    saved.forEach(function (id) {
      var item = all().filter(function (x) { return x.id === id; })[0];
      if (item) play(item);
    });
  }

  function activeChannelIds() {
    return Object.keys(channels).filter(function (id) {
      return channels[id].playing;
    });
  }

  // ---------- END MULTICHANNEL ----------

  // ---------- Tampilan ----------
  var css = document.createElement("style");
  css.textContent = "#fk-pm{position:absolute;right:0;top:calc(100% + 8px);bottom:auto;width:300px;max-width:88vw;max-height:var(--fk-pm-max-height, min(360px, calc(100dvh - 24px)));z-index:60;background:rgba(15,22,40,.97);border:1px solid rgba(255,255,255,.12);border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.5);overflow:hidden;display:none;flex-direction:column;color:#E8E6E3}" +
    "#fk-pm.open{display:flex}#fk-pm .l{flex:1 1 auto;min-height:0;max-height:none;overflow-y:auto;overscroll-behavior:contain}#fk-pm .i{display:flex;align-items:center;gap:10px;padding:8px 10px;cursor:pointer;border:0;background:none;width:100%;text-align:left;color:inherit;flex:0 0 auto}" +
    "#fk-pm .i:hover,#fk-pm .i.on{background:rgba(108,142,239,.18)}#fk-pm .ic{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:rgba(255,255,255,.06);color:#5EEAD4}" +
    "#fk-pm .t{flex:1;min-width:0;font-size:12px;font-weight:600}#fk-pm .t small{display:block;font-weight:400;opacity:.65;font-size:10px}" +
    "#fk-pm .p{width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,.4);display:grid;place-items:center;background:none;color:#fff;cursor:pointer}" +
    "#fk-pm .add{border-top:1px solid rgba(255,255,255,.12);font-size:12px;font-weight:600}#fk-pm .ft{padding:6px 12px 10px;font-size:10px;color:#5EEAD4;display:flex;gap:6px;align-items:center}" +
    "#fk-up{margin-top:16px;padding:18px;border-radius:16px;background:rgba(15,22,40,.6);border:1px dashed rgba(108,142,239,.5);color:#E8E6E3}#fk-up input[type=text]{width:100%;padding:10px;border-radius:10px;background:#0B1222;border:1px solid rgba(255,255,255,.15);color:#fff;margin:8px 0}" +
    "#fk-up .b{padding:10px 16px;border-radius:10px;background:linear-gradient(90deg,#6C8EEF,#A78BFA);color:#0B1222;font-weight:700;border:0;cursor:pointer}#fk-up .r{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid rgba(255,255,255,.08);font-size:13px}#fk-up .r span.n{flex:1}" +
    "#fk-up .s{padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:none;color:#fff;cursor:pointer;font-size:12px}";
  document.head.appendChild(css);
  var mine = [];
  function all() { return BUILT.concat(mine.map(function (m) { var id = m.cloudId || m.id; return { id: "u" + id, uid: m.id, cloudId: m.cloudId || null, storagePath: m.storagePath || null, icon: "audio_file", name: m.name, sub: m.cloudId ? "Lagumu Â· Tersinkron" : "Lagumu Â· Lokal", blob: m.blob }; })); }
  function ico(n) { return '<span class="material-symbols-outlined" style="font-size:18px">' + n + "</span>"; }
  function paint() {
    var pm = $("#fk-pm"); if (pm) {
      pm.querySelector(".l").innerHTML = all().map(function (t) { var on = !!(channels[t.id] && channels[t.id].playing); return '<button class="i' + (on ? " on" : "") + '" data-id="' + t.id + '"><span class="ic">' + ico(on ? "equalizer" : t.icon) + '</span><span class="t">' + esc(t.name) + "<small>" + esc(t.sub) + '</small></span><span class="p" data-p="' + t.id + '">' + ico(on ? "pause" : "play_arrow") + "</span></button>"; }).join("");
      var a = load("active", null); pm.querySelector(".ft b").textContent = a ? a.name : "belum dipilih";
    }
    var f = $$("span").filter(function (s) { return /^Preset:/.test(s.textContent.trim()) && s.children.length === 0; })[0]; var a2 = load("active", null); if (f && a2) f.textContent = "Preset: " + a2.name;
    var ml = $("#fk-ml"); if (ml) ml.innerHTML = mine.length ? mine.map(function (m) { var id = "u" + (m.cloudId || m.id), key = m.cloudId || String(m.id); return '<div class="r"><span class="material-symbols-outlined">audio_file</span><span class="n">' + esc(m.name) + '</span><button class="s" data-play="' + esc(key) + '">' + (curId === id ? "Jeda" : "Putar") + '</button><button class="s" data-del="' + esc(key) + '">Hapus</button></div>'; }).join("") : '<p style="opacity:.6;font-size:13px;margin:8px 0 0">Belum ada lagu. Pilih file di atas.</p>';
    var mp = $("#fk-masterbtn span.material-symbols-outlined"); if (mp) mp.textContent = activeChannelIds().length ? "pause" : "play_arrow";
  }
  function formatBytes(n) {
    n = Math.max(0, Number(n) || 0);
    if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2) + " GB";
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
    return (n / 1024).toFixed(0) + " KB";
  }
  function refreshQuota() {
    var el = $("#fk-quota"); if (!el) return Promise.resolve();
    var api = window.FukoriaData;
    if (!api || !api.synced || !api.getSoundscapeQuotaStatus) { el.textContent = "Kuota cloud tampil setelah login dengan akun terverifikasi."; return Promise.resolve(); }
    el.textContent = "Memeriksa penyimpanan akunâ€¦";
    return api.getSoundscapeQuotaStatus().then(function (q) {
      var used = (Number(q.accountUsedBytes) || 0) + (Number(q.accountReservedBytes) || 0);
      var limit = Number(q.safeAccountStorageLimitBytes) || (4 * 1024 * 1024 * 1024);
      el.textContent = "Penyimpanan cloud akun: " + formatBytes(used) + " / 4 GB";
    }).catch(function (err) { el.textContent = "Status kuota cloud belum tersedia."; console.warn("Gagal membaca kuota Fukoria:", err); });
  }
  function refresh() { return listMine().then(function (a) { mine = a; paint(); return refreshQuota(); }); }

  function build() {
    if (page === 1) {
      var btn = $$("button").filter(function (b) { return /^music_note\s*Preset/.test(b.textContent.replace(/\s+/g, " ").trim()); })[0]; if (!btn) return;
      var host = btn.parentElement; host.style.position = "relative";
      var pm = document.createElement("div"); pm.id = "fk-pm"; pm.innerHTML = '<div class="l"></div><button class="i add" data-add="1"><span class="ic">' + ico("add") + '</span><span class="t">Tambahkan Lagumu</span></button><div class="ft">â— Preset aktif: <b></b></div>'; host.appendChild(pm);
      btn.setAttribute("data-fk-preset", "1");
    } else {
      var addBtn = $$("button").filter(function (b) { return /Tambah Preset Baru/.test(b.textContent); })[0]; if (!addBtn) return;
      addBtn.setAttribute("data-fk-addbtn", "1");
      var box = document.createElement("section"); box.id = "fk-up"; box.style.display = "none";
      box.innerHTML = '<h2 style="font-weight:700;font-size:18px;margin:0">Tambahkan lagumu</h2><p style="opacity:.7;font-size:13px;margin:4px 0 8px">Pilih file MP3 dari perangkatmu. Lagu tersinkron ke akun Fukoria agar tersedia di perangkat lain. Jika offline, lagu disimpan sementara di perangkat. Maksimal 80 MB per file.</p>' +
        '<input id="fk-file" type="file" accept=".mp3,audio/mpeg" hidden><button type="button" id="fk-pick" style="width:100%;display:flex;align-items:center;gap:12px;padding:15px;margin:10px 0;border:1px solid rgba(108,142,239,.55);border-radius:14px;background:linear-gradient(135deg,rgba(108,142,239,.2),rgba(167,139,250,.12));color:#fff;text-align:left;cursor:pointer"><span class="material-symbols-outlined" style="font-size:28px;color:#8FA8FF">upload_file</span><span><b style="display:block">Pilih file MP3</b><small id="fk-file-label" style="opacity:.7">Buka file dari perangkatmu</small></span></button><input id="fk-name" type="text" placeholder="Nama lagu" maxlength="40"><button class="b" id="fk-save">Simpan lagu</button><p id="fk-msg" style="font-size:12px;color:#FBBF24;min-height:1.2em;margin:8px 0 0"></p><p id="fk-quota" style="font-size:12px;opacity:.75;margin:6px 0"></p><div id="fk-ml"></div>';
      addBtn.closest("div").parentElement.insertBefore(box, addBtn.closest("div").nextSibling);
      var mb = $$("button").filter(function (b) { return b.previousElementSibling === null && /Master/.test(b.parentElement.textContent) && b.querySelector(".material-symbols-outlined"); })[0] || $$("button").filter(function (b) { return /Master/.test((b.parentElement || {}).textContent || "") && b.querySelector("svg,.material-symbols-outlined"); })[0];
      if (mb) {
    mb.id = "fk-masterbtn";
    var rg = $('input[type=range]', mb.parentElement);
    if (rg) rg.value = Math.round(load("vol", 0.6) * 100);
}
    }
  }
  function openUp() { var b = $("#fk-up"); if (b) { b.style.display = "block"; b.scrollIntoView({ behavior: "smooth", block: "center" }); } }

  document.addEventListener("click", function (e) {
    var t = e.target, pm = $("#fk-pm");
    if (pm && pm.classList.contains("open") && !t.closest("#fk-pm") && !t.closest("[data-fk-preset]")) pm.classList.remove("open");
    var pb = t.closest("[data-fk-preset]");
    if (pb) { e.preventDefault(); e.stopImmediatePropagation(); refresh(); pm.classList.toggle("open"); if (pm.classList.contains("open")) { var anchorRect = pb.getBoundingClientRect(); var availableBelow = Math.max(120, window.innerHeight - anchorRect.bottom - 16); pm.style.setProperty("--fk-pm-max-height", Math.min(360, availableBelow) + "px"); } else { pm.style.removeProperty("--fk-pm-max-height"); } return; }
    if (t.closest("#fk-pm")) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (t.closest("[data-add]")) { location.href = "14-pengaturan-soundscape.html#tambah"; return; }
      var it = t.closest(".i[data-id]"); if (it) { var tr = all().filter(function (x) { return x.id === it.dataset.id; })[0]; if (tr) toggle(tr); }
      return;
    }
    if (t.closest("[data-fk-addbtn]")) { e.preventDefault(); e.stopImmediatePropagation(); openUp(); return; }
    if (t.closest("#fk-pick")) {
      e.preventDefault(); e.stopImmediatePropagation();
      var input = $("#fk-file");
      if (input) input.click();
      return;
    }
    if (t.closest("#fk-up")) {
      e.preventDefault(); e.stopImmediatePropagation();
      var d = t.closest("[data-del]"), p = t.closest("[data-play]");
      if (d) {
        var key = d.dataset.del, track = mine.filter(function (x) { return String(x.cloudId || x.id) === key; })[0];
        if (track) { if (curId === "u" + (track.cloudId || track.id)) stopAll(); delMine(track).then(refresh).catch(function (err) { toast("Gagal menghapus lagu dari cloud."); console.warn(err); }); }
      }
      else if (p) { var m = mine.filter(function (x) { return String(x.cloudId || x.id) === p.dataset.play; })[0]; if (m) toggle({ id: "u" + (m.cloudId || m.id), name: m.name, blob: m.blob, storagePath: m.storagePath }); }
      else if (t.closest("#fk-save")) save_();
      return;
    }
    var mbt = t.closest("#fk-masterbtn");
    if (mbt) {
      e.preventDefault();
      e.stopImmediatePropagation();

      if (activeChannelIds().length) {
        stopAll();
        save("sound_active_channels", []);
        paint();
      } else {
        fkMixerStartConfigured();

        var masterValue = Number(load("vol", 0.6));
        var allChannelsSilent = BUILT.every(function (item) {
          var saved = load("sound_channel_" + item.id, null);
          var value = saved === null ? 1 : Number(saved);
          return !Number.isFinite(value) || value <= 0;
        });

        if (masterValue <= 0 || allChannelsSilent) {
          toast("Pemutaran aktif dalam keadaan senyap. Periksa volume Master dan kanal jika ingin mendengar audio.");
        }
      }
      return;
    }
  }, true);
  document.addEventListener("change", function (e) { if (e.target.id === "fk-file" && e.target.files[0]) { var label = $("#fk-file-label"); if (label) label.textContent = e.target.files[0].name; } });
  document.addEventListener("change", function (e) { if (e.target.id === "fk-file" && e.target.files[0]) { var n = $("#fk-name"); if (n && !n.value) n.value = e.target.files[0].name.replace(/\.[^.]+$/, "").slice(0, 40); } });
  function save_() {
    var f = $("#fk-file").files[0], name = $("#fk-name").value.trim(), msg = $("#fk-msg"); msg.style.color = "#FBBF24";
    if (!f) { msg.textContent = "Pilih file lagu dulu."; return; }
    if (!/\.mp3$/i.test(f.name) || (f.type && f.type !== "audio/mpeg" && f.type !== "audio/mp3" && f.type !== "application/octet-stream")) { msg.textContent = "Format tidak didukung. Pilih file MP3."; return; }
    if (f.size > 80 * 1048576) { msg.textContent = "File terlalu besar (maksimal 80 MB)."; return; }
    if (name.length < 2) { msg.textContent = "Beri nama lagu (minimal 2 huruf)."; return; }
    addMine(name, f).then(function (result) {
      msg.style.color = "#5EEAD4";
      msg.textContent = result && result.synced ? "Lagu tersimpan dan tersinkron ke akun Fukoria." : (result && result.error && /Tigris|Storage|upload|403|413|500/i.test(String(result.error.message || result.error)) ? "Lagu tersimpan di perangkat. Sinkronisasi audio cloud belum berhasil; data Fukoria lainnya tetap aman." : "Lagu tersimpan di perangkat. Login dengan akun terverifikasi dan sambungkan internet untuk sinkronisasi.");
      $("#fk-file").value = ""; $("#fk-name").value = ""; return refresh();
    }).catch(function (err) { msg.textContent = "Gagal menyimpan lagu. Periksa ruang penyimpanan perangkat."; console.warn(err); });
  }
  window.addEventListener("online", function () { if (fkUI) refresh(); });
// FUKORIA SOUND REPAIR V12
function fkMixerStart(id) {
  var item = BUILT.filter(function (x) {
    return x.id === id;
  })[0];

  if (!item) return;

  var ch = channelGain(id);

  // Volume 0% tetap boleh diputar dalam keadaan senyap.
  if (!ch.playing) {
    play(item);
  }
}
function fkMixerStop(id) {
  stopChannel(id);

  if (curId === id) {
    curId = null;
    cur = null;
    audioEl = null;
  }

  save("sound_active_channels", activeChannelIds());
  paint();
}

function fkMixerSet(id, value) {
  value = Math.max(0, Math.min(1, Number(value) || 0));

  setChannelVol(id, value);

  // Jangan hentikan kanal yang sedang diputar saat volumenya 0%.
  if (value > 0) {
    fkMixerStart(id);
  }

  save("sound_active_channels", activeChannelIds());
  paint();
}
function fkMixerStartConfigured() {
  var defaults = {
    rain: 1,
    lofi: 1,
    brown: 1,
    fire: 1,
    cafe: 1
  };

  BUILT.forEach(function (item) {
    var id = item.id;
    var key = "sound_channel_" + id;
    var stored = load(key, null);

    var value = stored === null
      ? defaults[id]
      : Number(stored);

    value = Math.max(0, Math.min(1, Number(value) || 0));

    if (stored === null) {
      save(key, value);
    }

    setChannelVol(id, value);
    fkMixerStart(id);
  });

  save("sound_active_channels", activeChannelIds());
  paint();
}
function fkMixerWire() {
  var article = $$("article").filter(function (a) {
    var heading = a.querySelector("h2");
    return heading && /^(Soundscape|Mixer)$/i.test(
      heading.textContent.trim()
    );
  })[0];

  if (!article) return;

  var defaults = {
    rain: 1,
    lofi: 1,
    brown: 1,
    fire: 1,
    cafe: 1
  };

  // Migrasi hanya jika kelima nilai masih persis default V12.
  // Jika ada nilai yang berbeda, pertahankan pengaturan pengguna.
  var legacyDefaults = {
    rain: 0.60,
    lofi: 0,
    brown: 0.40,
    fire: 0,
    cafe: 0.15
  };

  var migrationKey = "sound_v13_default_migration";

  if (load(migrationKey, null) === null) {
    var isLegacyDefaultSet = BUILT.every(function (item) {
      var saved = load("sound_channel_" + item.id, null);
      return saved !== null &&
        Number(saved) === legacyDefaults[item.id];
    });

    if (isLegacyDefaultSet) {
      BUILT.forEach(function (item) {
        save("sound_channel_" + item.id, 1);
      });
    }

    save(migrationKey, true);
  }

  var mapping = [
    { id: "rain", name: "Hujan", match: "hujan", icon: "water_drop" },
    { id: "lofi", name: "Lo-fi", match: "lo-fi", icon: "headphones" },
    { id: "brown", name: "Brown Noise", match: "brown noise", icon: "graphic_eq" },
    { id: "fire", name: "Perapian", match: "perapian", icon: "local_fire_department" },
    { id: "cafe", name: "Suasana Kafe", match: "suasana kafe", icon: "local_cafe" }
  ];

  // Tambahkan kanal yang belum ada pada Workspace.
  var existingLabels = $$("label", article).filter(function (label) {
    return !!label.querySelector('input[type="range"]');
  });

  var rowParent = existingLabels.length
    ? existingLabels[0].parentElement
    : null;

  if (rowParent) {
    mapping.forEach(function (item) {
      var found = existingLabels.some(function (label) {
        return label.textContent.toLowerCase().indexOf(item.match) !== -1;
      });

      if (found) return;

      var label = document.createElement("label");
      label.className = "flex items-center gap-gutter-md";

      label.innerHTML =
        '<span class="w-40 text-body-md text-text-primary">' +
        item.name +
        '</span>' +
        '<input type="range" min="0" max="100" value="' +
        Math.round(defaults[item.id] * 100) +
        '" step="1" class="flex-1 h-2 rounded-full bg-bg-primary accent-accent-focus">' +
        '<span class="w-12 text-right font-display text-label-sm text-text-secondary">' +
        Math.round(defaults[item.id] * 100) +
        '%</span>';

      rowParent.appendChild(label);
      existingLabels.push(label);
    });
  }

  // Migrasi nilai Brown Noise lama jika tersedia.
  var brownStored = load("sound_channel_brown", null);
  var oldWhite = load("sound_channel_white", null);

  if (
    brownStored === null && oldWhite !== null && isFinite(Number(oldWhite))
  ) {
    save("sound_channel_brown", Number(oldWhite));
  }

  // Hubungkan kelima slider ke kanal yang benar.
  var rows = $$("label", article).filter(function (label) {
    return !!label.querySelector('input[type="range"]');
  });

  rows.forEach(function (row) {
    var title = row.textContent.toLowerCase();

    var item = mapping.filter(function (x) {
      return title.indexOf(x.match) !== -1;
    })[0];

    if (!item) return;

    var range = row.querySelector('input[type="range"]');

    var spans = $$("span", row);
    var output = spans.filter(function (span) {
      return /^\s*\d+\s*%\s*$/.test(span.textContent);
    })[0];

    if (!range || range.dataset.fkMixerV12) return;

    range.dataset.fkMixerV12 = "1";

    var key = "sound_channel_" + item.id;
    var stored = load(key, null);

    var value = stored === null ? defaults[item.id] : Number(stored);

    value = Math.max(0, Math.min(1, Number(value) || 0));

    if (stored === null) save(key, value);

    range.value = Math.round(value * 100);

    if (output) {
      output.textContent = range.value + "%";
    }

    range.addEventListener("input", function () {
      var next = Number(range.value) / 100;

      if (output) {
        output.textContent = range.value + "%";
      }

      fkMixerSet(item.id, next);
    });
  });

  // Temukan tombol Master Settings atau buat tombol Master Workspace.
  var masterButton = article.querySelector(
    'button[aria-label="Putar atau jeda audio"]'
  );

  if (!masterButton) {
    masterButton = $$("button", article).filter(function (button) {
      return /Master/.test(
        (button.parentElement || {}).textContent || ""
      );
    })[0];
  }

  if (!masterButton && page === 1) {
    var header = article.querySelector("header");

    if (header) {
      var masterWrap = document.createElement("div");

      masterWrap.className =
        "flex flex-wrap items-center gap-2 px-2 py-2 rounded-full " +
        "bg-bg-elevated/70 border border-text-primary/10";

      masterWrap.innerHTML =
        '<button type="button" id="fk-masterbtn" ' +
        'aria-label="Putar atau jeda semua audio" ' +
        'title="Putar atau jeda Soundscape" ' +
        'class="w-9 h-9 rounded-full bg-accent-focus text-on-accent-focus flex items-center justify-center">' +
        '<span class="material-symbols-outlined text-[20px]">play_arrow</span>' +
        '</button>';header.appendChild(masterWrap);
      masterButton = masterWrap.querySelector("#fk-masterbtn");
    }
  }

  if (masterButton) {
    masterButton.id = "fk-masterbtn";

    var masterRange = masterButton.parentElement.querySelector(
      'input[type="range"]'
    );

    if (masterRange && !masterRange.dataset.fkMixerV12) {
      masterRange.dataset.fkMixerV12 = "1";

      var masterValue = Number(load("vol", 0.6));
      masterValue = Math.max(0, Math.min(1, masterValue));

      masterRange.value = Math.round(masterValue * 100);

      masterRange.addEventListener("input", function () {
        setVol(Number(masterRange.value) / 100);
      });
    }
  }

  paint();
}
// END FUKORIA SOUND REPAIR V12
  // FUKORIA-LANJUT-V1
  var fkResume = false, fkSenyapTimer = null;
  function fkSimpanLive() {
    try { sessionStorage.setItem("fk_audio_live", JSON.stringify(activeChannelIds())); } catch (e) {}
  }
  function fkCekSenyap() {
    if (fkResume) return;
    clearTimeout(fkSenyapTimer);
    fkSenyapTimer = setTimeout(function () {
      var ids = activeChannelIds();
      if (!ids.length) return;
      if (Number(load("vol", 0.6)) <= 0) { toast("Volume Master 0%. Suara diputar tanpa bunyi, naikkan volume."); return; }
      var semuaNol = ids.every(function (id) { return Number(load("sound_channel_" + id, 1)) <= 0; });
      if (semuaNol) toast("Volume suara 0%. Suara diputar tanpa bunyi, naikkan volume.");
    }, 80);
  }
  function fkLanjutkan() {
    var ids = [];
    try { ids = JSON.parse(sessionStorage.getItem("fk_audio_live")) || []; } catch (e) {}
    if (!ids.length) return;
    function putar(id) {
      var item = all().filter(function (x) { return x.id === id; })[0];
      if (item && !(channels[id] && channels[id].playing)) play(item);
    }
    var bawaan = BUILT.map(function (b) { return b.id; });
    fkResume = true;
    ids.filter(function (id) { return bawaan.indexOf(id) >= 0; }).forEach(putar);
    fkResume = false;
    var milik = ids.filter(function (id) { return bawaan.indexOf(id) < 0; });
    if (milik.length) listMine().then(function (a) { mine = a; milik.forEach(putar); });
  }
  // FUKORIA-LANJUT-V2
  var fkHost = null;
  function fkSambung() {
    var nama = {};
    BUILT.forEach(function (b) { nama[b.id] = b.name; });
    function vol(id) { return Number(load("sound_channel_" + id, 1)); }

    fkCekSenyap = function () {
      if (fkResume) return;
      clearTimeout(fkSenyapTimer);
      fkSenyapTimer = setTimeout(function () {
        var ids = activeChannelIds();
        if (!ids.length) return;
        if (Number(load("vol", 0.6)) <= 0) { toast("Volume Master 0%. Suara tidak terdengar."); return; }
        var nol = ids.filter(function (id) { return vol(id) <= 0; }).map(function (id) { return nama[id] || "Lagu"; });
        if (nol.length) toast("Volume " + nol.join(", ") + " 0%. Tidak terdengar.");
      }, 120);
    };

    fkMixerStartConfigured = function () {
      var semuaNol = BUILT.every(function (b) { return vol(b.id) <= 0; });
      var dilewati = [];
      BUILT.forEach(function (b) {
        var v = Math.max(0, Math.min(1, vol(b.id) || 0));
        setChannelVol(b.id, v);
        if (v > 0 || semuaNol) fkMixerStart(b.id);
        else { fkMixerStop(b.id); dilewati.push(b.name); }
      });
      paint();
      setTimeout(function () {
        if (Number(load("vol", 0.6)) <= 0) toast("Volume Master 0%. Suara tidak terdengar.");
        else if (semuaNol) toast("Semua volume 0%. Suara tidak terdengar.");
        else if (dilewati.length) toast(dilewati.join(", ") + " 0%, tidak diputar.");
      }, 200);
    };

    try { if (window.parent !== window) fkHost = window.parent.fkEngine || null; } catch (e) {}

    if (!fkHost) {
      window.fkEngine = {
        channels: channels,
        unlock: function () { AC(); },
        play: function (t, v, m) {
          var salin = { id: t.id, name: t.name, built: t.built, blob: t.blob, storagePath: t.storagePath };
          AC(); setVol(m);
          var ch = channelGain(t.id);
          if (!ch.playing) ch.gain.gain.value = v;
          play(salin);
        },
        stop: function (id) { stopChannel(id); },
        setVol: function (v) { setVol(v); },
        setChannelVol: function (id, v) { setChannelVol(id, v); },
        listTracks: function () {
          return listMine().then(function (a) {
            mine = a;
            return all();
          });
        }
      };
      return;
    }

    // Di dalam app.html: semua suara dikendalikan pemutar induk
    channels = fkHost.channels;
    function segarkan() { save("sound_active_channels", activeChannelIds()); paint(); }
    AC = function () { fkHost.unlock(); return null; };
    channelGain = function (id) { return channels[id] || { playing: false }; };
    play = function (t) {
      if (!t || !t.id) return;
      var mulai = !(channels[t.id] && channels[t.id].playing);
      fkHost.play(t, vol(t.id), Number(load("vol", 0.6)));
      if (mulai) { curId = t.id; save("active", { id: t.id, name: t.name }); fkCekSenyap(); }
      segarkan(); setTimeout(segarkan, 600); setTimeout(segarkan, 2500);
    };
    stopChannel = function (id) { fkHost.stop(id); };
    setVol = function (v) { v = Math.max(0, Math.min(1, Number(v) || 0)); save("vol", v); fkHost.setVol(v); };
    setChannelVol = function (id, v) { v = Math.max(0, Math.min(1, Number(v) || 0)); save("sound_channel_" + id, v); fkHost.setChannelVol(id, v); };
  }
  // FUKORIA-PRESET-V1
  function fkPreset() {
    if (page !== 14) return;
    var panel = $("#fk-up"); if (panel) panel.style.display = "block";
    var bawaan = { "Mode Nulis Skripsi": { rain: 60, brown: 40 }, "Mode Coding Malam": { lofi: 50, fire: 30 } };
    var kanal = [["rain", "hujan"], ["lofi", "lo-fi"], ["brown", "brown noise"], ["fire", "perapian"], ["cafe", "suasana kafe"]];
    var tambah = $$("button").filter(function (b) { return /Tambah Preset Baru/.test(b.textContent); })[0];
    if (!tambah) return;
    var wadah = tambah.parentElement;
    function judul(c) { var h = c.querySelector("h2"); return h ? h.textContent.trim() : ""; }
    function kartu() { return $$("button", wadah).filter(function (c) { return c !== tambah && judul(c); }); }
    var contoh = kartu();
    if (!contoh.length) return;
    var aktifCls = contoh[0].className, biasaCls = (contoh[1] || contoh[0]).className;
    var labelAktif = contoh[0].querySelector("span").className, labelBiasa = (contoh[1] || contoh[0]).querySelector("span").className;
    function milik() { var a = load("sound_presets", []); return Array.isArray(a) ? a : []; }
    function tandai(nama) {
      kartu().forEach(function (c) {
        var on = judul(c) === nama, s = c.querySelector("span");
        c.className = on ? aktifCls : biasaCls;
        c.setAttribute("aria-pressed", on ? "true" : "false");
        s.className = on ? labelAktif : labelBiasa;
        s.textContent = on ? "Aktif" : "Preset";
      });
    }
    function baris() {
      var hasil = {};
      $$("article label").forEach(function (l) {
        var r = l.querySelector('input[type="range"]'); if (!r) return;
        var t = l.textContent.toLowerCase();
        kanal.forEach(function (k) { if (t.indexOf(k[1]) >= 0) hasil[k[0]] = r; });
      });
      return hasil;
    }
    function terapkan(nama, campuran) {
      var r = baris();
      kanal.forEach(function (k) {
        var id = k[0], v = Number(campuran[id]) || 0;
        setChannelVol(id, v / 100);
        if (r[id]) {
          r[id].value = v;
          var out = $$("span", r[id].parentElement).filter(function (s) { return /^\s*\d+\s*%\s*$/.test(s.textContent); })[0];
          if (out) out.textContent = v + "%";
        }
        if (v > 0) fkMixerStart(id); else fkMixerStop(id);
      });
      save("sound_preset_active", nama);
      tandai(nama);
      toast(nama + " diputar.");
    }
    function gambar() {
      $$("[data-fk-milik]", wadah).forEach(function (x) { x.remove(); });
      milik().forEach(function (p) {
        var c = document.createElement("button");
        c.type = "button"; c.className = biasaCls; c.setAttribute("data-fk-milik", "1");
        c.innerHTML = "<span></span><h2></h2><p></p><small>Hapus preset</small>";
        var asal = (contoh[1] || contoh[0]);
        ["span", "h2", "p"].forEach(function (s) { c.querySelector(s).className = asal.querySelector(s).className; });
        c.querySelector("small").style.cssText = "opacity:.6;font-size:11px;text-decoration:underline";
        c.querySelector("h2").textContent = p.nama;
        c.querySelector("p").textContent = kanal.filter(function (k) { return p.campuran[k[0]] > 0; }).map(function (k) { return k[1] + " " + p.campuran[k[0]] + "%"; }).join(" + ") || "Semua 0%";
        wadah.insertBefore(c, tambah);
      });
      tandai(load("sound_preset_active", ""));
    }
    window.addEventListener("click", function (e) {
      var t = e.target;
      // Jangan batalkan klik input file, agar jendela pilih file bisa terbuka
      if (t.id === "fk-file") { e.stopImmediatePropagation(); return; }
      var c = t.closest ? t.closest("button") : null;
      if (!c || c.parentElement !== wadah) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (c === tambah) {
        var nama = (window.prompt("Nama preset baru (menyimpan posisi slider saat ini):") || "").trim().slice(0, 30);
        if (!nama) return;
        if (bawaan[nama]) { toast("Nama itu sudah dipakai preset bawaan."); return; }
        var campuran = {}, r = baris();
        Object.keys(r).forEach(function (id) { campuran[id] = Number(r[id].value); });
        var daftar = milik().filter(function (p) { return p.nama !== nama; });
        daftar.push({ nama: nama, campuran: campuran });
        save("sound_presets", daftar.slice(-6)); save("sound_preset_active", nama);
        gambar(); toast("Preset " + nama + " disimpan.");
        return;
      }
      var n = judul(c);
      if (t.closest("small")) { save("sound_presets", milik().filter(function (p) { return p.nama !== n; })); gambar(); return; }
      var p = bawaan[n] || (milik().filter(function (x) { return x.nama === n; })[0] || {}).campuran;
      if (p) terapkan(n, p);
    }, true);
    gambar();
  }
  // FUKORIA-VOLUME-V1
  function fkVolume() {
    // Kalibrasi suara bawaan agar tidak tertutup lagu
    CHANNEL_CALIBRATION.rain = 1.7;
    CHANNEL_CALIBRATION.lofi = 2.2;
    CHANNEL_CALIBRATION.brown = 0.56;
    CHANNEL_CALIBRATION.fire = 2.4;
    CHANNEL_CALIBRATION.cafe = 4;

    var paintLama = paint;
    paint = function () {
      paintLama();
      $$("#fk-ml [data-play]").forEach(function (tombol) {
        var id = "u" + tombol.getAttribute("data-play"), row = tombol.parentElement;
        var v = Math.round(Number(load("sound_channel_" + id, 1)) * 100);
        var kotak = document.createElement("span");
        kotak.style.cssText = "display:flex;align-items:center;gap:6px";
        kotak.innerHTML = '<input type="range" min="0" max="100" data-fk-vol="1" aria-label="Volume lagu" style="width:110px"><small style="width:34px;text-align:right"></small>';
        var geser = kotak.querySelector("input"), angka = kotak.querySelector("small");
        geser.value = v; angka.textContent = v + "%";
        geser.addEventListener("input", function () {
          angka.textContent = geser.value + "%";
          setChannelVol(id, Number(geser.value) / 100);
        });
        row.insertBefore(kotak, tombol);
      });
    };
    window.addEventListener("click", function (e) {
      if (e.target.getAttribute && e.target.getAttribute("data-fk-vol")) e.stopImmediatePropagation();
    }, true);
  }
  function init() { fkVolume(); fkSambung(); if (fkUI) { build(); fkMixerWire(); refresh(); if (location.hash === "#tambah") setTimeout(openUp, 300); } if (!fkHost) fkLanjutkan(); fkPreset(); }
  window.addEventListener("fukoria:soundscapeschange", function () { if (fkUI) refresh(); });
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
  }
  if (window.FukoriaData && window.FukoriaData.ready) { window.FukoriaData.ready.then(start, start); }
  else { start(); }
})();;



