/* Fukoria On-Cam Posture Check Engine (Page 15 + Active Focus Session Page 03) */
(function () {
  'use strict';

  var match = (location.pathname.split('/').pop() || '').match(/^(\d\d)-/);
  var page = match ? parseInt(match[1], 10) : 0;
  if (page !== 15 && page !== 3) return;
  if (page === 3 && window.parent === window && /^https?:$/.test(location.protocol) && !/daftar-layar\.html/.test(document.referrer || '')) {
    return;
  }

  var DEFAULTS = {
    enabled: false,
    sensitivity: 'Sedang',
    interval: '1 menit',
    alertType: 'Keduanya',
    calibratedAt: null,
    baseline: null
  };

  var SENSITIVITY_MAP = {
    'Rendah': { drop: 0.105, neckDropRatio: 0.32, zoom: 1.35, tilt: 0.11, fallbackShift: 0.085, fallbackScale: 0.30 },
    'Sedang': { drop: 0.070, neckDropRatio: 0.23, zoom: 1.25, tilt: 0.08, fallbackShift: 0.055, fallbackScale: 0.20 },
    'Tinggi': { drop: 0.045, neckDropRatio: 0.16, zoom: 1.18, tilt: 0.055, fallbackShift: 0.035, fallbackScale: 0.13 }
  };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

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

  function readPostureState() {
    var all = storageLoad('settings', null);
    var raw = all && all.posture && typeof all.posture === 'object' ? all.posture : {};
    return Object.assign({}, clone(DEFAULTS), raw);
  }

  function savePostureState(nextPosture) {
    var all = storageLoad('settings', null);
    if (!all || typeof all !== 'object') all = {};
    all.posture = clone(nextPosture);
    storageSave('settings', all);
    window.dispatchEvent(new CustomEvent('fukoria:settings-changed', { detail: all }));
  }

  var state = readPostureState();
  var stream = null;
  var rafId = null;
  var lastInferAt = 0;
  var badStreak = 0;
  var lastAlertAt = 0;
  var audioCtx = null;
  var poseLandmarker = null;
  var engineMode = 'off'; // 'off' | 'loading-mp' | 'mediapipe' | 'fallback'
  var offscreenCanvas = document.createElement('canvas');
  offscreenCanvas.width = 64;
  offscreenCanvas.height = 48;
  var offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
  var latestSample = null;
  var lastEvaluation = { status: 'idle', reason: 'Kamera nonaktif', score: 0 };

  function intervalSeconds() {
    var raw = String(state.interval || '1 menit');
    var n = parseInt(raw, 10) || 1;
    return /detik/i.test(raw) ? Math.max(5, n) : Math.max(1, n) * 60;
  }

  function toast(msg, isAlert) {
    var id = 'fk-posture-toast';
    var t = document.getElementById(id);
    if (!t) {
      t = document.createElement('div');
      t.id = id;
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.style.cssText = 'position:fixed;z-index:99999;bottom:24px;left:50%;transform:translateX(-50%);max-width:92vw;padding:12px 18px;border-radius:12px;font:500 14px/1.4 system-ui;text-align:center;box-shadow:0 10px 30px #0007;' +
      (isAlert
        ? 'background:#332011;color:#FFDCC4;border:1px solid #F4A261;'
        : 'background:#172033;color:#E8E6E3;border:1px solid #64748b;');
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.style.display = 'none'; }, isAlert ? 4800 : 3200);
  }

  function playAlertTone() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
      var now = audioCtx.currentTime;
      [523.25, 659.25].forEach(function (freq, idx) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.28);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.3);
      });
    } catch (_) {}
  }

  function triggerPostureAlert(reasonText, isManualTest) {
    var mode = state.alertType || 'Keduanya';
    if (!isManualTest) {
      var now = Date.now();
      if (now - lastAlertAt < intervalSeconds() * 1000) return;
      lastAlertAt = now;
    }
    if (mode === 'Visual' || mode === 'Keduanya') {
      toast('Peringatan Postur: ' + reasonText, true);
    } else if (isManualTest) {
      toast('Peringatan Suara dikirim (' + reasonText + ').', false);
    }
    if (mode === 'Suara' || mode === 'Keduanya') {
      playAlertTone();
    }
  }

  // ---------- MediaPipe Pose Loader (Primary) + Visual Fallback ----------
  function loadPoseLandmarker() {
    if (poseLandmarker) return Promise.resolve(poseLandmarker);
    if (engineMode === 'loading-mp') return Promise.resolve(null);
    engineMode = 'loading-mp';
    updateStatusUI();

    return import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs')
      .then(function (vision) {
        return vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm')
          .then(function (fileset) {
            var modelPath = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
            return vision.PoseLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
              runningMode: 'VIDEO',
              numPoses: 1
            }).catch(function () {
              return vision.PoseLandmarker.createFromOptions(fileset, {
                baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
                runningMode: 'VIDEO',
                numPoses: 1
              });
            });
          });
      })
      .then(function (detector) {
        poseLandmarker = detector;
        if (stream) engineMode = 'mediapipe';
        updateStatusUI();
        return detector;
      })
      .catch(function (err) {
        console.warn('MediaPipe Pose fallback ke sensor visual lokal:', err && err.message ? err.message : err);
        if (stream) engineMode = 'fallback';
        updateStatusUI();
        return null;
      });
  }

  function extractMediaPipeSample(landmarks) {
    if (!landmarks || !landmarks.length) return null;
    var nose = landmarks[0];
    var lEye = landmarks[2];
    var rEye = landmarks[5];
    var lEar = landmarks[7];
    var rEar = landmarks[8];
    var lSho = landmarks[11];
    var rSho = landmarks[12];
    if (!nose || !lSho || !rSho) return null;

    var headRefY = lEar && rEar ? (lEar.y + rEar.y) / 2 : (lEye && rEye ? (lEye.y + rEye.y) / 2 : nose.y);
    var shoulderMidY = (lSho.y + rSho.y) / 2;
    var earDist = lEar && rEar ? Math.abs(lEar.x - rEar.x) : (lEye && rEye ? Math.abs(lEye.x - rEye.x) * 1.8 : 0.12);
    var shoulderSpan = Math.hypot(rSho.x - lSho.x, rSho.y - lSho.y);
    return {
      engine: 'mediapipe',
      noseX: nose.x,
      noseY: nose.y,
      headRefY: headRefY,
      shoulderMidY: shoulderMidY,
      earShoulderDist: Math.max(0.03, shoulderMidY - headRefY),
      shoulderTilt: Math.abs(lSho.y - rSho.y),
      headScale: Math.max(0.04, earDist, shoulderSpan * 0.35),
      points: { nose: nose, lEar: lEar, rEar: rEar, lSho: lSho, rSho: rSho }
    };
  }

  function extractFallbackSample(video) {
    if (!video || !video.videoWidth || !video.videoHeight) return null;
    var w = offscreenCanvas.width;
    var h = offscreenCanvas.height;
    offscreenCtx.drawImage(video, 0, 0, w, h);
    var img = offscreenCtx.getImageData(0, 0, w, h).data;

    var sumWeight = 0;
    var weightedY = 0;
    var topHitY = h;
    var rowActivity = new Array(h);
    var colMinX = w;
    var colMaxX = 0;

    // Sample centered upper-body band while suppressing flat edges
    for (var y = 0; y < h; y++) {
      var rowSum = 0;
      for (var x = 8; x < w - 8; x++) {
        var idx = (y * w + x) * 4;
        var lum = (img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114) / 255;
        var centerBias = 1 - Math.abs(x - w / 2) / (w / 2);
        var weight = lum * (0.4 + 0.6 * centerBias);
        rowSum += weight;
        if (lum > 0.18) {
          if (x < colMinX) colMinX = x;
          if (x > colMaxX) colMaxX = x;
        }
      }
      rowActivity[y] = rowSum;
      sumWeight += rowSum;
      weightedY += rowSum * (y / h);
      if (topHitY === h && rowSum > (w - 16) * 0.16) topHitY = y / h;
    }

    if (sumWeight <= 0.01) return null;
    return {
      engine: 'fallback',
      centroidY: weightedY / sumWeight,
      topY: topHitY === h ? 0.25 : topHitY,
      spreadX: Math.max(0.08, (colMaxX - colMinX) / w)
    };
  }

  function evaluatePosture(sample) {
    if (!sample) return { status: 'no-person', reason: 'Wajah/bahu belum terdeteksi di kamera.', score: 0 };
    var base = state.posture ? state.posture.baseline : state.baseline;
    if (!base) return { status: 'uncalibrated', reason: 'Kamera aktif — tekan "Kalibrasi Postur Tegak" saat duduk tegak.', score: 0 };

    var cfg = SENSITIVITY_MAP[state.sensitivity] || SENSITIVITY_MAP.Sedang;
    if (sample.engine === 'mediapipe' && base.engine === 'mediapipe') {
      var headDrop = sample.noseY - base.noseY;
      var neckCompress = (base.earShoulderDist - sample.earShoulderDist) / Math.max(0.05, base.earShoulderDist);
      var zoomRatio = sample.headScale / Math.max(0.04, base.headScale);
      var tilt = sample.shoulderTilt;

      if (headDrop >= cfg.drop) {
        return { status: 'bad', reason: 'Kepala & bahu turun (membungkuk). Duduk tegak kembali.', score: headDrop };
      }
      if (neckCompress >= cfg.neckDropRatio) {
        return { status: 'bad', reason: 'Leher condong ke depan — jauhkan kepala ke garis tegak.', score: neckCompress };
      }
      if (zoomRatio >= cfg.zoom) {
        return { status: 'bad', reason: 'Wajah terlalu dekat ke layar — jaga jarak duduk.', score: zoomRatio - 1 };
      }
      if (tilt >= cfg.tilt) {
        return { status: 'bad', reason: 'Posisi bahu tampak miring — sejajarkan kedua bahu.', score: tilt };
      }
      return { status: 'good', reason: 'Postur tegak dan seimbang.', score: 0 };
    }

    if (sample.engine === 'fallback' && base.engine === 'fallback') {
      var yShift = sample.centroidY - base.centroidY;
      var topDrop = sample.topY - base.topY;
      var spreadDelta = (sample.spreadX - base.spreadX) / Math.max(0.1, base.spreadX);
      if (yShift >= cfg.fallbackShift || topDrop >= cfg.fallbackShift * 1.4) {
        return { status: 'bad', reason: 'Posisi kepala/tubuh turun dari garis kalibrasi.', score: Math.max(yShift, topDrop) };
      }
      if (spreadDelta >= cfg.fallbackScale) {
        return { status: 'bad', reason: 'Posisi tubuh terlalu maju mendekati layar.', score: spreadDelta };
      }
      return { status: 'good', reason: 'Postur berada di zona kalibrasi tegak.', score: 0 };
    }

    return { status: 'uncalibrated', reason: 'Kalibrasi ulang diperlukan untuk mode kamera saat ini.', score: 0 };
  }

  function drawOverlay(canvas, video, sample, evalRes) {
    if (!canvas || !video) return;
    var cw = canvas.clientWidth || video.clientWidth || 480;
    var ch = canvas.clientHeight || video.clientHeight || 270;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    var isBad = evalRes.status === 'bad';
    var guideColor = isBad ? 'rgba(244, 162, 97, 0.85)' : 'rgba(94, 234, 212, 0.55)';
    var base = state.baseline;

    // Guide crosshair / shoulder line
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = guideColor;
    ctx.lineWidth = 1.5;

    var baseShoulderY = (base && typeof base.shoulderMidY === 'number') ? base.shoulderMidY * ch : ch * 0.68;
    var baseHeadY = (base && typeof base.noseY === 'number')
      ? base.noseY * ch
      : ((base && typeof base.topY === 'number') ? base.topY * ch : ch * 0.28);

    ctx.beginPath();
    ctx.moveTo(cw * 0.18, baseShoulderY);
    ctx.lineTo(cw * 0.82, baseShoulderY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cw * 0.5, baseHeadY, Math.min(cw, ch) * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (sample && sample.engine === 'mediapipe' && sample.points) {
      var pts = sample.points;
      var mirrorX = function (normX) { return (1 - normX) * cw; };
      var color = isBad ? '#F4A261' : '#5EEAD4';

      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(mirrorX(pts.lSho.x), pts.lSho.y * ch);
      ctx.lineTo(mirrorX(pts.rSho.x), pts.rSho.y * ch);
      ctx.stroke();

      [pts.nose, pts.lEar, pts.rEar, pts.lSho, pts.rSho].forEach(function (pt) {
        if (!pt) return;
        ctx.beginPath();
        ctx.arc(mirrorX(pt.x), pt.y * ch, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  function processLoop() {
    if (!stream) return;
    var video = document.getElementById(page === 3 ? 'fk-focus-posture-video' : 'fk-posture-video');
    var canvas = document.getElementById(page === 3 ? 'fk-focus-posture-canvas' : 'fk-posture-canvas');

    var now = performance.now();
    if (video && video.readyState >= 2 && now - lastInferAt >= 180) {
      lastInferAt = now;
      var sample = null;
      if (poseLandmarker && typeof poseLandmarker.detectForVideo === 'function') {
        try {
          var res = poseLandmarker.detectForVideo(video, now);
          if (res && res.landmarks && res.landmarks.length) {
            sample = extractMediaPipeSample(res.landmarks[0]);
          }
          if (engineMode !== 'mediapipe') {
            engineMode = 'mediapipe';
            updateStatusUI();
          }
        } catch (_) {}
      }
      if (!sample) {
        sample = extractFallbackSample(video);
        if (engineMode === 'off') engineMode = 'fallback';
      }
      latestSample = sample;
      lastEvaluation = evaluatePosture(sample);
      drawOverlay(canvas, video, sample, lastEvaluation);

      if (state.enabled) {
        if (lastEvaluation.status === 'bad') {
          badStreak++;
          if (badStreak >= 12) { // ~2.2 seconds continuous slouching before alert
            triggerPostureAlert(lastEvaluation.reason, false);
            badStreak = 0;
          }
        } else {
          badStreak = 0;
        }
      }
      updateStatusUI();
    }

    rafId = requestAnimationFrame(processLoop);
  }

  function stopCamera(updateToggleOff) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      stream = null;
    }
    var video = document.getElementById(page === 3 ? 'fk-focus-posture-video' : 'fk-posture-video');
    if (video) { try { video.srcObject = null; } catch (_) {} }
    var canvas = document.getElementById(page === 3 ? 'fk-focus-posture-canvas' : 'fk-posture-canvas');
    if (canvas) { var ctx = canvas.getContext('2d'); if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height); }
    engineMode = 'off';
    badStreak = 0;
    lastEvaluation = { status: 'idle', reason: 'Kamera nonaktif', score: 0 };
    if (updateToggleOff) {
      state.enabled = false;
      savePostureState(state);
    }
    updateStatusUI();
  }

  function startCamera() {
    if (stream) return Promise.resolve(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      var noCam = 'Browser ini tidak mendukung akses kamera (gunakan HTTPS atau localhost).';
      toast(noCam, true);
      updatePermissionText('Tidak didukung', false);
      return Promise.resolve(false);
    }
    updatePermissionText('Meminta izin kamera…', null);
    return navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    }).then(function (mediaStream) {
      stream = mediaStream;
      var video = document.getElementById(page === 3 ? 'fk-focus-posture-video' : 'fk-posture-video');
      if (video) {
        video.srcObject = mediaStream;
        return video.play().catch(function () {}).then(function () { return true; });
      }
      return true;
    }).then(function (ok) {
      if (!ok) return false;
      updatePermissionText('Diizinkan · Kamera aktif', true);
      engineMode = poseLandmarker ? 'mediapipe' : 'fallback';
      loadPoseLandmarker();
      updateStatusUI();
      if (!rafId) rafId = requestAnimationFrame(processLoop);
      return true;
    }).catch(function (err) {
      var msg = err && err.name === 'NotAllowedError'
        ? 'Izin kamera ditolak oleh pengguna.'
        : (err && err.name === 'NotFoundError'
          ? 'Tidak ada kamera yang terdeteksi.'
          : ('Gagal mengakses kamera: ' + (err && err.message ? err.message : 'Error')));
      updatePermissionText(msg, false);
      toast(msg, true);
      state.enabled = false;
      savePostureState(state);
      updateStatusUI();
      return false;
    });
  }

  function calibrateNow() {
    var runCalibrate = function () {
      var video = document.getElementById('fk-posture-video');
      var sample = latestSample;
      if (!sample && video && video.readyState >= 2) {
        sample = extractFallbackSample(video);
      }
      if (!sample) {
        setTimeout(function () {
          var retrySample = latestSample || (video && video.readyState >= 2 ? extractFallbackSample(video) : null);
          if (!retrySample) {
            toast('Frame kamera belum terbaca. Pastikan kamera menyala & pencahayaan cukup.', true);
            return;
          }
          commitCalibration(retrySample);
        }, 450);
        return;
      }
      commitCalibration(sample);
    };

    if (!stream) {
      startCamera().then(function (ok) {
        if (!ok) return;
        setTimeout(runCalibrate, 550);
      });
      return;
    }
    runCalibrate();
  }

  function commitCalibration(sample) {
    state.baseline = clone(sample);
    delete state.baseline.points;
    state.calibratedAt = new Date().toISOString();
    badStreak = 0;
    savePostureState(state);
    lastEvaluation = evaluatePosture(sample);
    updateStatusUI();
    toast('Kalibrasi postur tegak tersimpan (' + (sample.engine === 'mediapipe' ? 'MediaPipe Pose' : 'Sensor Kamera Lokal') + ').');
  }

  function updatePermissionText(text, ok) {
    var el = document.getElementById('fk-posture-cam-status');
    if (!el) return;
    el.textContent = text;
    el.className = ok === true
      ? 'text-accent-teal'
      : (ok === false ? 'text-accent-danger' : 'text-accent-warning');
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

  function updateStatusUI() {
    if (page === 15) {
      var chk = document.getElementById('fk-posture-enabled');
      if (chk) chk.checked = !!state.enabled;

      var camBtn = document.getElementById('fk-posture-cam-toggle');
      if (camBtn) camBtn.textContent = stream ? 'Matikan Kamera' : 'Nyalakan Kamera';

      var video = document.getElementById('fk-posture-video');
      var placeholder = document.getElementById('fk-posture-placeholder');
      if (video) video.classList.toggle('hidden', !stream);
      if (placeholder) placeholder.classList.toggle('hidden', !!stream);

      var calBadge = document.getElementById('fk-posture-calib-badge');
      if (calBadge) {
        if (state.calibratedAt && state.baseline) {
          var d = new Date(state.calibratedAt);
          var hhmm = isNaN(d.getTime()) ? '' : (' · ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));
          calBadge.textContent = 'Terkalibrasi' + hhmm;
          calBadge.className = 'px-gutter-sm py-1 rounded-full bg-break-container text-on-break-container text-label-sm';
        } else {
          calBadge.textContent = 'Belum dikalibrasi';
          calBadge.className = 'px-gutter-sm py-1 rounded-full bg-warning-container text-on-warning-container text-label-sm';
        }
      }

      var engineEl = document.getElementById('fk-posture-engine-label');
      if (engineEl) {
        var engMap = {
          'off': 'Kamera nonaktif',
          'loading-mp': 'Memuat model MediaPipe Pose…',
          'mediapipe': 'Aktif: MediaPipe Pose (On-Device)',
          'fallback': 'Aktif: Sensor Kamera Lokal'
        };
        engineEl.textContent = engMap[engineMode] || 'Kamera nonaktif';
      }

      var liveText = document.getElementById('fk-posture-live-status');
      if (liveText) {
        liveText.textContent = lastEvaluation.reason || 'Kamera nonaktif';
        liveText.className = lastEvaluation.status === 'bad'
          ? 'text-label-lg text-accent-warning'
          : (lastEvaluation.status === 'good' ? 'text-label-lg text-accent-teal' : 'text-label-lg text-text-secondary');
      }

      document.querySelectorAll('[data-fk-choice="posture-sensitivity"]').forEach(function (b) {
        var val = b.getAttribute('data-fk-choice-value') || b.textContent.trim();
        setButtonChoiceClasses(b, val === state.sensitivity);
      });
      var intSel = document.getElementById('fk-posture-interval');
      var alertSel = document.getElementById('fk-posture-alert');
      if (intSel) intSel.value = state.interval || '1 menit';
      if (alertSel) alertSel.value = state.alertType || 'Keduanya';
    }

    if (page === 3) {
      var pill = document.getElementById('fk-focus-posture-status');
      if (pill) {
        pill.textContent = !stream ? 'Kamera nonaktif' : (lastEvaluation.status === 'bad' ? 'Membungkuk!' : (lastEvaluation.status === 'good' ? 'Postur Tegak' : 'Memantau'));
        pill.className = lastEvaluation.status === 'bad'
          ? 'text-caption-xs text-accent-warning'
          : (lastEvaluation.status === 'good' ? 'text-caption-xs text-accent-teal' : 'text-caption-xs text-text-secondary');
      }
      var btn3 = document.getElementById('fk-focus-posture-toggle');
      if (btn3) btn3.textContent = stream ? 'Matikan Cam' : 'Nyalakan Cam';
    }
  }

  function initPage15() {
    var chk = document.getElementById('fk-posture-enabled');
    var camBtn = document.getElementById('fk-posture-cam-toggle');
    var calBtn = document.getElementById('fk-posture-calibrate');
    var testBtn = document.getElementById('fk-posture-test-alert');
    var intSel = document.getElementById('fk-posture-interval');
    var alertSel = document.getElementById('fk-posture-alert');

    if (chk) {
      chk.addEventListener('change', function () {
        state.enabled = !!chk.checked;
        savePostureState(state);
        if (state.enabled) {
          startCamera();
        } else {
          stopCamera(false);
        }
        updateStatusUI();
      });
    }

    if (camBtn) {
      camBtn.addEventListener('click', function () {
        if (stream) {
          stopCamera(false);
        } else {
          startCamera();
        }
      });
    }

    if (calBtn) calBtn.addEventListener('click', calibrateNow);
    if (testBtn) testBtn.addEventListener('click', function () {
      triggerPostureAlert('Contoh peringatan postur aktif sesuai pengaturan Anda.', true);
    });

    document.querySelectorAll('[data-fk-choice="posture-sensitivity"]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.sensitivity = b.getAttribute('data-fk-choice-value') || b.textContent.trim();
        savePostureState(state);
        updateStatusUI();
        toast('Sensitivitas Posture Check: ' + state.sensitivity);
      });
    });

    if (intSel) {
      intSel.addEventListener('change', function () {
        state.interval = intSel.value;
        savePostureState(state);
        toast('Interval pengecekan: ' + state.interval);
      });
    }

    if (alertSel) {
      alertSel.addEventListener('change', function () {
        state.alertType = alertSel.value;
        savePostureState(state);
        toast('Jenis peringatan: ' + state.alertType);
      });
    }

    updateStatusUI();
    if (state.enabled) {
      startCamera();
    }
  }

  function initPage03Widget() {
    if (!state.enabled) return;
    if (document.getElementById('fk-focus-posture-widget')) return;

    var widget = document.createElement('aside');
    widget.id = 'fk-focus-posture-widget';
    widget.setAttribute('aria-label', 'Pemantau Postur Kamera');
    widget.className = 'fixed bottom-4 right-4 z-40 w-52 rounded-xl bg-bg-surface/90 backdrop-blur-xl border border-text-primary/15 shadow-2xl p-2.5 flex flex-col gap-2';
    widget.innerHTML =
      '<div class="flex items-center justify-between gap-2">' +
        '<span class="text-caption-xs font-semibold text-text-primary">Posture Cam</span>' +
        '<span id="fk-focus-posture-status" class="text-caption-xs text-text-secondary">Memuat…</span>' +
      '</div>' +
      '<div class="relative w-full h-28 rounded-lg overflow-hidden bg-bg-primary border border-text-primary/10">' +
        '<video id="fk-focus-posture-video" class="w-full h-full object-cover -scale-x-100" autoplay playsinline muted></video>' +
        '<canvas id="fk-focus-posture-canvas" class="absolute inset-0 w-full h-full pointer-events-none"></canvas>' +
      '</div>' +
      '<div class="flex items-center justify-between gap-2">' +
        '<button id="fk-focus-posture-toggle" type="button" class="text-caption-xs px-2 py-1 rounded bg-bg-elevated border border-text-primary/10 text-text-primary hover:bg-bg-primary">Matikan Cam</button>' +
        '<span class="text-caption-xs text-text-secondary">' + state.sensitivity + '</span>' +
      '</div>';
    document.body.appendChild(widget);

    document.getElementById('fk-focus-posture-toggle').addEventListener('click', function () {
      if (stream) stopCamera(false);
      else startCamera();
    });

    startCamera();
  }

  function boot() {
    state = readPostureState();
    if (page === 15) initPage15();
    if (page === 3) initPage03Widget();

    var refresh = function () {
      state = readPostureState();
      updateStatusUI();
    };
    if (window.FukoriaData && window.FukoriaData.ready) {
      window.FukoriaData.ready.then(refresh, function () {});
    }
    window.addEventListener('pagehide', function () { stopCamera(false); });
    window.addEventListener('beforeunload', function () { stopCamera(false); });
  }

  window.FukoriaPosture = {
    startCamera: startCamera,
    stopCamera: stopCamera,
    calibrate: calibrateNow,
    getState: function () { return clone(state); },
    getStatus: function () { return Object.assign({ streaming: !!stream, engineMode: engineMode }, lastEvaluation); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
