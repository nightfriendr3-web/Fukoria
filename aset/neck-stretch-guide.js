/* Fukoria — Panduan Peregangan Leher & Bahu (Halaman 23)
 * Menyinkronkan Video Demonstrasi, Ilustrasi/Animasi Gerakan, dan Instruksi Teks dalam 1 state tunggal.
 * Tanpa URL eksternal: video dirender lokal via Canvas + captureStream ke elemen <video>.
 */
(function () {
  "use strict";
  if (!/23-panduan-peregangan-leher-dan-bahu\.html$/i.test(location.pathname)) return;

  var STEPS = [
    {
      id: "tilt-right",
      name: "Miringkan Kepala ke Kanan",
      shortLabel: "Miring Kanan",
      durationSec: 45,
      instruction: "Duduk tegak dan rilekskan kedua bahu. Miringkan kepala perlahan ke arah kanan hingga terasa tarikan lembut di sisi kiri leher. Tahan dengan nyaman.",
      note: "Jangan menarik paksa kepala dan hentikan jika terasa sakit."
    },
    {
      id: "tilt-left",
      name: "Miringkan Kepala ke Kiri",
      shortLabel: "Miring Kiri",
      durationSec: 45,
      instruction: "Kembalikan kepala ke tengah sebentar, lalu miringkan perlahan ke arah kiri hingga sisi kanan leher terasa rileks. Jaga kedua bahu tetap rendah.",
      note: "Bernapas perlahan dan jangan mengangkat bahu saat menahan posisi."
    },
    {
      id: "neck-roll",
      name: "Putar Kepala Perlahan",
      shortLabel: "Putar Perlahan",
      durationSec: 45,
      instruction: "Tundukkan dagu sedikit ke arah dada, lalu putar kepala perlahan membentuk setengah lingkaran dari kanan ke kiri secara bergantian.",
      note: "Lakukan dengan lambat dan hentikan segera bila terasa pusing."
    },
    {
      id: "shoulder-roll",
      name: "Angkat & Putar Bahu",
      shortLabel: "Putar Bahu",
      durationSec: 45,
      instruction: "Angkat kedua bahu perlahan ke arah telinga sambil menarik napas, putar ke belakang, lalu turunkan perlahan sambil membuang napas.",
      note: "Rasakan otot bahu dan punggung bagian atas menjadi lebih ringan."
    }
  ];

  var TOTAL_DURATION_SEC = STEPS.reduce(function (sum, s) { return sum + s.durationSec; }, 0);

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    return pad(Math.floor(sec / 60)) + ":" + pad(sec % 60);
  }
  function fmtShort(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ":" + pad(sec % 60);
  }

  function playGentleChime() {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.85);
      setTimeout(function () { try { ctx.close(); } catch (_) {} }, 1000);
    } catch (_) {}
  }

  function logStretchCompletion() {
    try {
      var w = window.FukoriaData ? window.FukoriaData.load("wellness", null) : JSON.parse(localStorage.getItem("fk_wellness") || "null");
      if (!w || typeof w !== "object") w = { checkins: [], breaks: [] };
      if (!Array.isArray(w.stretches)) w.stretches = [];
      var d = new Date();
      var dateStr = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
      w.stretches.push({
        id: "st_" + Date.now().toString(36),
        guide: "neck-shoulder",
        durationSec: TOTAL_DURATION_SEC,
        date: dateStr,
        completedAt: Date.now()
      });
      w.stretches = w.stretches.slice(-200);
      if (window.FukoriaData) window.FukoriaData.save("wellness", w);
      else localStorage.setItem("fk_wellness", JSON.stringify(w));
    } catch (_) {}
  }

  // ---------- Pose Kinematics (Shared between Video Canvas & SVG) ----------
  function computePoseAngles(poseId, phaseRad) {
    // Smooth periodic curve: hold smoothly at peak for stretch clarity
    var s = Math.sin(phaseRad);
    var holdWave = Math.max(-1, Math.min(1, s * 1.35));
    var uni = (Math.sin(phaseRad - Math.PI / 2) + 1) / 2; // 0..1 smooth

    if (poseId === "tilt-right") {
      return { headAngleDeg: 22 * uni, shoulderY: 0, shoulderBack: 0, headBobY: 2 * uni };
    }
    if (poseId === "tilt-left") {
      return { headAngleDeg: -22 * uni, shoulderY: 0, shoulderBack: 0, headBobY: 2 * uni };
    }
    if (poseId === "neck-roll") {
      return { headAngleDeg: 24 * holdWave, shoulderY: 0, shoulderBack: 0, headBobY: 6 * Math.abs(Math.cos(phaseRad)) };
    }
    // shoulder-roll
    var angle = phaseRad % (Math.PI * 2);
    var lift = Math.sin(angle);
    var back = Math.cos(angle);
    return {
      headAngleDeg: 0,
      shoulderY: -14 * Math.max(-0.2, lift),
      shoulderBack: 6 * back,
      headBobY: 0
    };
  }

  // ---------- 2D Canvas Video Demonstrator ----------
  function drawVideoFrame(ctx, w, h, step, phaseRad, elapsedSec, isPaused) {
    var k = computePoseAngles(step.id, phaseRad);

    // Rich dark studio gradient backdrop
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0D1526");
    bg.addColorStop(0.55, "#142238");
    bg.addColorStop(1, "#101B2D");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Ambient calm glow behind figure
    var glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.48, 210);
    glow.addColorStop(0, "rgba(167, 139, 250, 0.22)");
    glow.addColorStop(0.55, "rgba(108, 142, 239, 0.10)");
    glow.addColorStop(1, "rgba(13, 21, 38, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle posture grid reference
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 24);
    ctx.lineTo(w * 0.5, h - 24);
    ctx.moveTo(w * 0.2, h * 0.63);
    ctx.lineTo(w * 0.8, h * 0.63);
    ctx.stroke();

    // Draw figure centered at (cx, cy)
    var cx = w * 0.5;
    var torsoTopY = h * 0.58 + k.shoulderY;
    var shoulderSpan = 88 - k.shoulderBack;

    // Torso / sweater
    ctx.save();
    var shirtGrad = ctx.createLinearGradient(cx - 90, torsoTopY, cx + 90, h);
    shirtGrad.addColorStop(0, "#5B4B8A");
    shirtGrad.addColorStop(1, "#3B3160");
    ctx.fillStyle = shirtGrad;
    ctx.strokeStyle = "rgba(232, 230, 227, 0.35)";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(cx - shoulderSpan - 18, h + 10);
    ctx.quadraticCurveTo(cx - shoulderSpan - 12, torsoTopY + 12, cx - shoulderSpan + 22, torsoTopY);
    ctx.lineTo(cx - 20, torsoTopY - 8);
    ctx.lineTo(cx + 20, torsoTopY - 8);
    ctx.lineTo(cx + shoulderSpan - 22, torsoTopY);
    ctx.quadraticCurveTo(cx + shoulderSpan + 12, torsoTopY + 12, cx + shoulderSpan + 18, h + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Neck
    ctx.fillStyle = "#D6B29B";
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(cx - 15, torsoTopY - 40, 30, 42, 10) : ctx.rect(cx - 15, torsoTopY - 40, 30, 42);
    ctx.fill();

    // Head (pivoted from base of neck)
    ctx.save();
    ctx.translate(cx, torsoTopY - 30 + k.headBobY);
    ctx.rotate((k.headAngleDeg * Math.PI) / 180);

    // Hair back / silhouette
    ctx.fillStyle = "#2A2438";
    ctx.beginPath();
    ctx.arc(0, -48, 46, 0, Math.PI * 2);
    ctx.fill();

    // Face
    ctx.fillStyle = "#E4C2AA";
    ctx.beginPath();
    ctx.ellipse(0, -44, 36, 43, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair bangs
    ctx.fillStyle = "#2A2438";
    ctx.beginPath();
    ctx.ellipse(0, -73, 37, 20, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Calm closed eyes & gentle smile
    ctx.strokeStyle = "#3E2D24";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(-13, -46, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(13, -46, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    ctx.strokeStyle = "#9C6B5A";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -30, 8, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
    ctx.restore();

    // Movement guide arrows directly matching the current movement
    ctx.strokeStyle = "#A78BFA";
    ctx.fillStyle = "#A78BFA";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";

    if (step.id === "tilt-right") {
      ctx.beginPath();
      ctx.arc(cx, torsoTopY - 48, 86, -Math.PI * 0.56, -Math.PI * 0.24, false);
      ctx.stroke();
      var axR = cx + Math.cos(-Math.PI * 0.24) * 86;
      var ayR = (torsoTopY - 48) + Math.sin(-Math.PI * 0.24) * 86;
      ctx.beginPath();
      ctx.arc(axR, ayR, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (step.id === "tilt-left") {
      ctx.beginPath();
      ctx.arc(cx, torsoTopY - 48, 86, -Math.PI * 0.76, -Math.PI * 0.44, false);
      ctx.stroke();
      var axL = cx + Math.cos(-Math.PI * 0.76) * 86;
      var ayL = (torsoTopY - 48) + Math.sin(-Math.PI * 0.76) * 86;
      ctx.beginPath();
      ctx.arc(axL, ayL, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (step.id === "neck-roll") {
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(cx, torsoTopY - 58, 78, Math.PI * 0.15, Math.PI * 0.85, false);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (step.id === "shoulder-roll") {
      [-1, 1].forEach(function (dir) {
        var sx = cx + dir * (shoulderSpan - 12);
        var sy = torsoTopY - 8;
        ctx.beginPath();
        ctx.arc(sx, sy, 22, 0, Math.PI * 1.45, dir < 0);
        ctx.stroke();
      });
    }

    // Top-left live step tag inside video frame
    ctx.fillStyle = "rgba(13, 19, 33, 0.78)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(16, 16, 250, 32, 999);
    else ctx.rect(16, 16, 250, 32);
    ctx.fill();
    ctx.fillStyle = isPaused ? "#F4A261" : "#81C995";
    ctx.beginPath();
    ctx.arc(32, 32, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#E8E6E3";
    ctx.font = "600 13px Inter, sans-serif";
    ctx.fillText(step.name, 45, 36.5);

    ctx.restore();
  }

  // ---------- Synchronized SVG Illustration Builder ----------
  function buildSvgMarkup(stepId) {
    if (stepId === "tilt-right") {
      return '' +
        '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
        '  <path d="M38 158 C42 122, 138 122, 142 158" stroke="#E8E6E3" stroke-width="3" stroke-linecap="round"/>' +
        '  <line x1="90" y1="112" x2="90" y2="128" stroke="#9CA3AF" stroke-width="4" stroke-linecap="round"/>' +
        '  <g id="fk-svg-head" style="transform-origin:90px 112px">' +
        '    <circle cx="90" cy="74" r="26" stroke="#E8E6E3" stroke-width="3" fill="rgba(167,139,250,0.08)"/>' +
        '    <path d="M80 71 Q83 74 86 71 M94 71 Q97 74 100 71" stroke="#E8E6E3" stroke-width="2" stroke-linecap="round"/>' +
        '  </g>' +
        '  <path d="M84 26 A54 54 0 0 1 140 66" stroke="#A78BFA" stroke-width="3" stroke-linecap="round"/>' +
        '  <polygon points="144,72 132,66 144,58" fill="#A78BFA"/>' +
        '</svg>';
    }
    if (stepId === "tilt-left") {
      return '' +
        '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
        '  <path d="M38 158 C42 122, 138 122, 142 158" stroke="#E8E6E3" stroke-width="3" stroke-linecap="round"/>' +
        '  <line x1="90" y1="112" x2="90" y2="128" stroke="#9CA3AF" stroke-width="4" stroke-linecap="round"/>' +
        '  <g id="fk-svg-head" style="transform-origin:90px 112px">' +
        '    <circle cx="90" cy="74" r="26" stroke="#E8E6E3" stroke-width="3" fill="rgba(108,142,239,0.08)"/>' +
        '    <path d="M80 71 Q83 74 86 71 M94 71 Q97 74 100 71" stroke="#E8E6E3" stroke-width="2" stroke-linecap="round"/>' +
        '  </g>' +
        '  <path d="M96 26 A54 54 0 0 0 40 66" stroke="#6C8EEF" stroke-width="3" stroke-linecap="round"/>' +
        '  <polygon points="36,72 48,66 36,58" fill="#6C8EEF"/>' +
        '</svg>';
    }
    if (stepId === "neck-roll") {
      return '' +
        '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
        '  <path d="M38 158 C42 122, 138 122, 142 158" stroke="#E8E6E3" stroke-width="3" stroke-linecap="round"/>' +
        '  <line x1="90" y1="112" x2="90" y2="128" stroke="#9CA3AF" stroke-width="4" stroke-linecap="round"/>' +
        '  <g id="fk-svg-head" style="transform-origin:90px 112px">' +
        '    <circle cx="90" cy="74" r="26" stroke="#E8E6E3" stroke-width="3" fill="rgba(94,234,212,0.08)"/>' +
        '    <path d="M80 73 Q83 76 86 73 M94 73 Q97 76 100 73" stroke="#E8E6E3" stroke-width="2" stroke-linecap="round"/>' +
        '  </g>' +
        '  <path d="M40 84 A52 52 0 0 0 140 84" stroke="#5EEAD4" stroke-width="3" stroke-dasharray="6 5" stroke-linecap="round"/>' +
        '  <polygon points="144,78 134,85 144,91" fill="#5EEAD4"/>' +
        '  <polygon points="36,78 46,85 36,91" fill="#5EEAD4"/>' +
        '</svg>';
    }
    // shoulder-roll
    return '' +
      '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
      '  <circle cx="90" cy="64" r="24" stroke="#E8E6E3" stroke-width="3"/>' +
      '  <g id="fk-svg-shoulders">' +
      '    <path d="M34 156 C38 118, 142 118, 146 156" stroke="#E8E6E3" stroke-width="3" stroke-linecap="round" fill="rgba(129,201,149,0.08)"/>' +
      '  </g>' +
      '  <path d="M34 114 A18 18 0 1 1 54 134" stroke="#81C995" stroke-width="3" stroke-linecap="round"/>' +
      '  <polygon points="56,138 46,133 54,126" fill="#81C995"/>' +
      '  <path d="M146 114 A18 18 0 1 0 126 134" stroke="#81C995" stroke-width="3" stroke-linecap="round"/>' +
      '  <polygon points="124,138 134,133 126,126" fill="#81C995"/>' +
      '</svg>';
  }

  function applySvgPose(stepId, phaseRad) {
    var k = computePoseAngles(stepId, phaseRad);
    var head = document.getElementById("fk-svg-head");
    if (head) {
      head.style.transform = "translateY(" + k.headBobY.toFixed(2) + "px) rotate(" + k.headAngleDeg.toFixed(2) + "deg)";
    }
    var shoulders = document.getElementById("fk-svg-shoulders");
    if (shoulders) {
      shoulders.style.transform = "translateY(" + k.shoulderY.toFixed(2) + "px)";
    }
  }

  // ---------- Controller Initialization ----------
  function init() {
    var mount = document.getElementById("fk-guide-stage");
    if (!mount) return;

    if (mount.__fkNeckStretchInitialized) return;
    mount.__fkNeckStretchInitialized = true;

    var videoEl = document.getElementById("fk-stretch-video");
    var canvasEl = document.getElementById("fk-stretch-canvas");
    var videoCard = document.getElementById("fk-video-card");
    var svgWrap = document.getElementById("fk-stretch-svg-wrap");
    var titleEl = document.getElementById("fk-step-title");
    var instEl = document.getElementById("fk-step-instruction");
    var noteEl = document.getElementById("fk-step-note");
    var timerEl = document.getElementById("fk-step-timer");
    var barEl = document.getElementById("fk-step-bar");
    var stepCountEl = document.getElementById("fk-step-count");
    var totalLeftEl = document.getElementById("fk-total-left");
    var dotsWrap = document.getElementById("fk-step-dots");

    var videoPlayBtn = document.getElementById("fk-video-play");
    var videoTimeEl = document.getElementById("fk-video-time");
    var videoBarEl = document.getElementById("fk-video-bar");
    var videoSoundBtn = document.getElementById("fk-video-sound");
    var videoFsBtn = document.getElementById("fk-video-fs");

    var pauseBtn = document.getElementById("fk-guide-pause");
    var prevBtn = document.getElementById("fk-guide-prev");
    var nextBtn = document.getElementById("fk-guide-next");

    var stageEl = document.getElementById("fk-guide-stage");
    var doneEl = document.getElementById("fk-guide-done");
    var restartBtn = document.getElementById("fk-guide-restart");
    var resumeFocusBtn = document.getElementById("fk-guide-resume-focus");

    var currentIndex = 0;
    var stepElapsed = 0;
    var isPaused = false;
    var isCompleted = false;
    var soundEnabled = true;
    var phaseRad = 0;
    var lastFrameAt = performance.now();

        // Animasi Canvas langsung - tanpa elemen video.
    var ctx = canvasEl.getContext("2d");
    var usingVideoStream = false;

    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.removeAttribute("src");
        videoEl.srcObject = null;
        videoEl.classList.add("hidden");
      } catch (_) {}
    }

    if (canvasEl) {
      canvasEl.classList.remove("hidden");
      canvasEl.style.display = "block";
    }


    // Show "Kembali Fokus" on completion if user arrived from an active/recent focus session
    if (resumeFocusBtn) {
      try {
        var hasBreakRun = !!localStorage.getItem("fk_break_run");
        if (!hasBreakRun || localStorage.getItem("fk_break_run") === "null") {
          resumeFocusBtn.classList.add("hidden");
        }
      } catch (_) {}
    }

    function updateProgressUI() {
      var step = STEPS[currentIndex];
      var remaining = Math.max(0, step.durationSec - stepElapsed);
      var pct = Math.min(100, Math.max(0, (stepElapsed / step.durationSec) * 100));

      var totalRemaining = remaining;
      for (var i = currentIndex + 1; i < STEPS.length; i++) {
        totalRemaining += STEPS[i].durationSec;
      }

      if (timerEl) timerEl.textContent = fmtTime(Math.ceil(remaining));
      if (barEl) barEl.style.width = pct.toFixed(1) + "%";
      if (totalLeftEl) totalLeftEl.textContent = "Sisa total: " + fmtShort(totalRemaining);
      if (videoTimeEl) videoTimeEl.textContent = fmtShort(Math.floor(stepElapsed)) + " / " + fmtShort(step.durationSec);
      if (videoBarEl) videoBarEl.style.width = pct.toFixed(1) + "%";
    }

    function renderDots() {
      if (!dotsWrap) return;
      dotsWrap.innerHTML = "";
      STEPS.forEach(function (step, idx) {
        if (idx > 0) {
          var line = document.createElement("span");
          line.className = "w-5 h-0.5 " + (idx <= currentIndex ? "bg-accent-purple/70" : "bg-border-subtle");
          dotsWrap.appendChild(line);
        }
        var dot = document.createElement("button");
        dot.type = "button";
        dot.setAttribute("data-fk-guide-control", "1");
        dot.setAttribute("aria-label", "Langkah " + (idx + 1) + ": " + step.name);
        dot.title = (idx + 1) + ". " + step.name;
        if (idx === currentIndex) {
          dot.className = "w-3.5 h-3.5 rounded-full bg-accent-purple shadow-md shadow-accent-purple/50 transition-all";
        } else if (idx < currentIndex) {
          dot.className = "w-3 h-3 rounded-full bg-accent-teal hover:scale-110 transition-transform";
        } else {
          dot.className = "w-3 h-3 rounded-full bg-border-subtle hover:bg-text-secondary/60 transition-colors";
        }
        dot.addEventListener("click", function () {
          goToStep(idx);
        });
        dotsWrap.appendChild(dot);
      });
    }

    function syncPauseButtons() {
      if (pauseBtn) {
        var icon = pauseBtn.querySelector(".material-symbols-outlined");
        var text = pauseBtn.querySelector("[data-fk-pause-label]");
        if (icon) icon.textContent = isPaused ? "play_arrow" : "pause";
        if (text) text.textContent = isPaused ? "Lanjutkan" : "Jeda";
      }
      if (videoPlayBtn) {
        var vIcon = videoPlayBtn.querySelector(".material-symbols-outlined");
        if (vIcon) vIcon.textContent = isPaused ? "play_arrow" : "pause";
        videoPlayBtn.setAttribute("aria-label", isPaused ? "Putar demonstrasi" : "Jeda demonstrasi");
      }
      if (usingVideoStream && videoEl) {
        if (isPaused) {
          try { videoEl.pause(); } catch (_) {}
        } else {
          try {
            var pr = videoEl.play();
            if (pr && typeof pr.catch === "function") pr.catch(function () {});
          } catch (_) {}
        }
      }
    }

    function setPaused(nextPaused) {
      isPaused = !!nextPaused;
      syncPauseButtons();
    }

    function goToStep(idx) {
      if (idx < 0) idx = 0;
      if (idx >= STEPS.length) {
        completeGuide();
        return;
      }
      isCompleted = false;
      currentIndex = idx;
      stepElapsed = 0;
      phaseRad = 0;
      if (stageEl) stageEl.classList.remove("hidden");
      if (doneEl) doneEl.classList.add("hidden");

      var step = STEPS[currentIndex];
      if (stepCountEl) stepCountEl.textContent = "Langkah " + (currentIndex + 1) + " dari " + STEPS.length;
      if (titleEl) titleEl.textContent = step.name;
      if (instEl) instEl.textContent = step.instruction;
      if (noteEl) noteEl.textContent = step.note;
      if (svgWrap) svgWrap.innerHTML = buildSvgMarkup(step.id);

      if (prevBtn) {
        prevBtn.disabled = currentIndex === 0;
        prevBtn.style.opacity = currentIndex === 0 ? "0.45" : "1";
      }
      if (nextBtn) {
        var nextLabel = nextBtn.querySelector("[data-fk-next-label]");
        if (nextLabel) {
          nextLabel.textContent = currentIndex === STEPS.length - 1 ? "Selesai" : "Lanjut";
        }
      }

      renderDots();
      updateProgressUI();
      applySvgPose(step.id, phaseRad);
      drawVideoFrame(ctx, canvasEl.width, canvasEl.height, step, phaseRad, stepElapsed, isPaused);
      if (soundEnabled && idx > 0) playGentleChime();
    }

    function markCompleted() {
      try {
        if (typeof window.FkMarkGuideCompleted === "function") {
          window.FkMarkGuideCompleted(23);
          return;
        }
        var raw = sessionStorage.getItem("fk_guide_completed_choices") || "[]";
        var list = JSON.parse(raw);
        if (!Array.isArray(list)) list = [];
        if (list.indexOf(23) < 0) list.push(23);
        sessionStorage.setItem("fk_guide_completed_choices", JSON.stringify(list));
        sessionStorage.removeItem("fk_guide_choice_pending");
      } catch (_) {}
    }

    function completeGuide() {
      isCompleted = true;
      setPaused(true);
      logStretchCompletion();
      markCompleted();
      if (soundEnabled) playGentleChime();
      if (stageEl) stageEl.classList.add("hidden");
      if (doneEl) doneEl.classList.remove("hidden");
    }

    // Bind Controls
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        setPaused(!isPaused);
      });
    }
    if (videoPlayBtn) {
      videoPlayBtn.addEventListener("click", function () {
        setPaused(!isPaused);
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        if (currentIndex > 0) goToStep(currentIndex - 1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        goToStep(currentIndex + 1);
      });
    }
    if (videoSoundBtn) {
      videoSoundBtn.addEventListener("click", function () {
        soundEnabled = !soundEnabled;
        var ic = videoSoundBtn.querySelector(".material-symbols-outlined");
        if (ic) ic.textContent = soundEnabled ? "volume_up" : "volume_off";
        videoSoundBtn.setAttribute("aria-label", soundEnabled ? "Matikan audio jeda" : "Aktifkan audio jeda");
      });
    }
    if (videoFsBtn && videoCard) {
      videoFsBtn.addEventListener("click", function () {
        try {
          if (document.fullscreenElement) document.exitFullscreen();
          else if (videoCard.requestFullscreen) videoCard.requestFullscreen();
        } catch (_) {}
      });
    }
    if (restartBtn) {
      restartBtn.addEventListener("click", function () {
        setPaused(false);
        goToStep(0);
      });
    }
    if (resumeFocusBtn) {
      resumeFocusBtn.addEventListener("click", function () {
        try {
          var raw = localStorage.getItem("fk_break_run");
          var br = raw ? JSON.parse(raw) : null;
          if (br && br.left > 1) {
            localStorage.setItem("fk_run", JSON.stringify({
              total: br.total,
              end: Date.now() + br.left * 1000,
              startedAt: br.startedAt || Date.now(),
              paused: false,
              left: null,
              n: br.n || 1,
              priorityTasks: br.priorityTasks || [],
              creditedSec: br.creditedSec || 0,
              sessionCounted: !!br.sessionCounted
            }));
          }
          localStorage.removeItem("fk_break_run");
        } catch (_) {}
        location.href = "03-active-focus-session-flow-mode.html";
      });
    }

    // Back / Finish safe history navigation
    [].slice.call(document.querySelectorAll("[data-fk-back]")).forEach(function (el) {
      el.addEventListener("click", function (ev) {
        ev.preventDefault();
        if (typeof window.FukoriaNavigateBack === "function") {
          window.FukoriaNavigateBack();
          return;
        }
        try {
          var ref = document.referrer || "";
          if (ref && ref.indexOf(location.origin) === 0 && /\/halaman\//.test(ref) &&
              !/07-perpustakaan-istirahat-break-library\.html/i.test(ref) &&
              ref.indexOf("23-panduan-peregangan-leher-dan-bahu.html") < 0) {
            location.href = ref;
            return;
          }
          var hasBreak = localStorage.getItem("fk_break_run");
          if (hasBreak && hasBreak !== "null") {
            location.href = "04-micro-break-overlay-20-20-20.html";
            return;
          }
        } catch (_) {}
        location.href = "01-workspace-utama-idle-state.html";
      });
    });

    // Unified 30 FPS Animation + Timer Loop
    goToStep(0);
    syncPauseButtons();

    setInterval(function () {
      var now = performance.now();
      var dt = Math.min(0.25, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;

      if (!isPaused && !isCompleted) {
        stepElapsed += dt;
        phaseRad += dt * 1.45;
        var activeStep = STEPS[currentIndex];
        if (stepElapsed >= activeStep.durationSec) {
          goToStep(currentIndex + 1);
          return;
        }
        updateProgressUI();
        applySvgPose(activeStep.id, phaseRad);
        drawVideoFrame(ctx, canvasEl.width, canvasEl.height, activeStep, phaseRad, stepElapsed, false);
      } else if (!isCompleted) {
        drawVideoFrame(ctx, canvasEl.width, canvasEl.height, STEPS[currentIndex], phaseRad, stepElapsed, true);
      }
    }, 33);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
