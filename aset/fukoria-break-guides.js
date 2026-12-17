/* Fukoria — Mesin Panduan 4 Sesi Istirahat (Halaman 24, 25, 26, 27)
 * Arsitektur sinkron tunggal mengacu pada Halaman 23 (neck-stretch-guide.js):
 * Video demonstrasi Canvas -> <video> (captureStream 30fps), Ilustrasi SVG bergerak,
 * instruksi, timer per langkah, hitung mundur total, dan kontrol pemutar berjalan serentak.
 */
(function () {
  "use strict";
  if (window.__fkBreakGuidesV2Mounted) return;

  var file = decodeURIComponent((location.pathname.split("/").pop() || "").toLowerCase());

  var GUIDES = {
    "24-panduan-box-breathing-4-4-4-4.html": {
      guideId: "box-breathing",
      title: "Box Breathing (4-4-4-4)",
      totalBadge: "4 menit",
      doneHeading: "Box Breathing (4-4-4-4) Selesai!",
      doneSummary: "4 tahap pernapasan terstruktur selama 4 menit (15 siklus penuh) telah selesai. Pikiran lebih tenang dan siap melanjutkan aktivitas.",
      accent: "#5EEAD4",
      accentSoft: "rgba(94, 234, 212, 0.16)",
      isBoxBreathing: true,
      steps: [
        {
          id: "box-stage-1",
          name: "Irama Dasar Box (4-4-4-4)",
          durationSec: 60,
          instruction: "Ikuti penanda cahaya di tepi kotak: tarik napas 4 detik, tahan 4 detik, buang napas 4 detik, lalu tahan sejenak 4 detik.",
          note: "Jaga bahu tetap turun dan biarkan napas mengalir tanpa terburu-buru."
        },
        {
          id: "box-stage-2",
          name: "Napas Diafragma Tenang",
          durationSec: 60,
          instruction: "Arahkan tarikan napas hingga perut mengembang lembut, bukan hanya dada bagian atas. Pertahankan hitungan 4 detik tiap sisi.",
          note: "Jika terasa sedikit penuh saat menahan, kurangi kedalaman tarikan napas."
        },
        {
          id: "box-stage-3",
          name: "Stabilkan Fokus & Tempo",
          durationSec: 60,
          instruction: "Pusatkan perhatian pada gerak lingkaran dan penanda kotak. Lepaskan ketegangan rahang dan otot sekitar mata saat membuang napas.",
          note: "Tempo tetap 4 detik membantu menenangkan sistem saraf."
        },
        {
          id: "box-stage-4",
          name: "Pendinginan & Kejernihan",
          durationSec: 60,
          instruction: "Selesaikan siklus terakhir dengan embusan napas yang panjang dan halus. Rasakan ketenangan sebelum kembali bekerja.",
          note: "Siklus terakhir menuju 4 menit penuh relaksasi pernapasan."
        }
      ]
    },
    "25-panduan-peregangan-pergelangan-tangan.html": {
      guideId: "wrist-stretch",
      title: "Peregangan Pergelangan Tangan",
      totalBadge: "2 menit",
      doneHeading: "Peregangan Pergelangan Tangan Selesai!",
      doneSummary: "4 gerakan selama 2 menit selesai. Pergelangan tangan dan jari kini lebih lentur dan nyaman untuk mengetik.",
      accent: "#5EEAD4",
      accentSoft: "rgba(94, 234, 212, 0.16)",
      steps: [
        {
          id: "wrist-right-up",
          name: "Tekuk Pergelangan Kanan ke Atas",
          durationSec: 30,
          instruction: "Luruskan lengan kanan ke depan dengan telapak menghadap ke luar. Gunakan tangan kiri untuk menarik jari kanan perlahan ke arah tubuh.",
          note: "Harus terasa tarikan ringan di pergelangan dan lengan bawah bagian dalam, bukan nyeri."
        },
        {
          id: "wrist-left-up",
          name: "Tekuk Pergelangan Kiri ke Atas",
          durationSec: 30,
          instruction: "Ganti sisi: luruskan lengan kiri ke depan, lalu gunakan tangan kanan untuk menarik jari kiri perlahan ke belakang.",
          note: "Jaga siku tetap rileks dan bahu tidak terangkat."
        },
        {
          id: "wrist-flex-down",
          name: "Tekuk Pergelangan ke Bawah",
          durationSec: 30,
          instruction: "Arahkan punggung tangan ke depan dan tekan lembut jari ke arah bawah secara bergantian (15 detik kanan, 15 detik kiri).",
          note: "Beralih sisi kanan lalu kiri mengikuti penanda animasi."
        },
        {
          id: "wrist-circle-open",
          name: "Putar Pergelangan & Buka Jari",
          durationSec: 30,
          instruction: "Putar kedua pergelangan tangan perlahan searah dan berlawanan jarum jam, lalu kepalkan lembut dan rentangkan jari lebar-lebar.",
          note: "Gerakan memompa ini membantu melancarkan aliran darah di tangan."
        }
      ]
    },
    "26-panduan-peregangan-punggung-dan-bahu.html": {
      guideId: "back-shoulder",
      title: "Peregangan Punggung & Bahu",
      totalBadge: "5 menit",
      doneHeading: "Peregangan Punggung & Bahu Selesai!",
      doneSummary: "5 gerakan selama 5 menit selesai. Otot punggung, dada, dan bahu kembali terasa ringan.",
      accent: "#6C8EEF",
      accentSoft: "rgba(108, 142, 239, 0.18)",
      steps: [
        {
          id: "cat-arch",
          name: "Cat Stretch (Lengkungkan Punggung)",
          durationSec: 60,
          instruction: "Duduk tegak dengan tangan bertumpu ringan di lutut. Buang napas sambil melengkungkan punggung ke belakang (bentuk huruf C) dan tundukkan dagu.",
          note: "Rasakan peregangan lembut di sepanjang punggung atas dan tengah."
        },
        {
          id: "cow-open",
          name: "Cow Stretch (Buka Dada)",
          durationSec: 60,
          instruction: "Tarik napas perlahan, dorong dada ke depan dan atas, tarik bahu ke belakang, dan biarkan punggung melengkung lembut ke depan.",
          note: "Gerakkan tulang belakang mengikuti irama napas secara halus."
        },
        {
          id: "shoulder-hug",
          name: "Peluk Bahu & Punggung Atas",
          durationSec: 60,
          instruction: "Silangkan kedua lengan di depan dada untuk memeluk bahu yang berlawanan. Tarik napas dalam dan rasakan ruang di antara tulang belikat.",
          note: "Jaga leher tetap panjang dan hindari menegang."
        },
        {
          id: "chest-opener",
          name: "Buka Dada & Tarik Bahu",
          durationSec: 60,
          instruction: "Tarik kedua siku dan bahu perlahan ke belakang untuk membuka area dada yang sering membungkuk di depan layar.",
          note: "Tahan posisi terbuka selama beberapa detik lalu rilekskan perlahan."
        },
        {
          id: "side-reach",
          name: "Peregangan Samping Kanan & Kiri",
          durationSec: 60,
          instruction: "Angkat satu lengan lurus ke atas lalu condongkan torso perlahan ke sisi berlawanan. Bergantian kanan dan kiri dengan tempo tenang.",
          note: "Jaga pinggul tetap stabil di kursi saat condong ke samping."
        }
      ]
    },
    "27-panduan-palming-mata.html": {
      guideId: "eye-palming",
      title: "Palming Mata",
      totalBadge: "2 menit",
      doneHeading: "Palming Mata Selesai!",
      doneSummary: "3 tahap relaksasi selama 2 menit selesai. Otot mata lebih tenang dan siap kembali menatap layar dengan nyaman.",
      accent: "#81C995",
      accentSoft: "rgba(129, 201, 149, 0.16)",
      steps: [
        {
          id: "warm-palms",
          name: "Hangatkan Telapak Tangan",
          durationSec: 25,
          instruction: "Duduk nyaman dengan bahu rileks. Gosok kedua telapak tangan satu sama lain dengan cepat dan lembut hingga terasa hangat.",
          note: "Kehangatan telapak tangan membantu merilekskan otot di sekitar rongga mata."
        },
        {
          id: "palming-hold",
          name: "Tutup Mata dengan Telapak (Palming)",
          durationSec: 75,
          instruction: "Pejamkan mata perlahan. Lengkungkan kedua telapak tangan menangkup depan mata tanpa menekan bola mata, hingga tercipta kegelapan total.",
          note: "Jangan menekan kelopak mata; bernapas tenang dan biarkan pandangan beristirahat dalam gelap."
        },
        {
          id: "palming-release",
          name: "Turunkan Tangan & Berkedip Santai",
          durationSec: 20,
          instruction: "Turunkan kedua tangan perlahan selagi mata masih terpejam. Buka mata secara bertahap dan berkedip ringan agar mata kembali lembap.",
          note: "Biarkan mata menyesuaikan cahaya sekitar sebelum menatap layar kembali."
        }
      ]
    }
  };

  var cfg = GUIDES[file];
  if (!cfg) return;
  window.__fkBreakGuidesV2Mounted = true;

  var STEPS = cfg.steps;
  var TOTAL_DURATION_SEC = STEPS.reduce(function (sum, s) { return sum + s.durationSec; }, 0);

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    return pad(Math.floor(sec / 60)) + ":" + pad(sec % 60);
  }
  function fmtShort(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ":" + pad(sec % 60);
  }

  function playGentleChime(freqStart, freqEnd) {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freqStart || 528, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freqEnd || 660, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.75);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
      setTimeout(function () { try { ctx.close(); } catch (_) {} }, 950);
    } catch (_) {}
  }

  var GUIDE_PAGE_MAP = {
    "box-breathing": 24,
    "wrist-stretch": 25,
    "back-shoulder": 26,
    "eye-palming": 27
  };

  function markGuideCompletedInCycle() {
    var pageNum = GUIDE_PAGE_MAP[cfg.guideId];
    if (!pageNum) return;
    try {
      if (typeof window.FkMarkGuideCompleted === "function") {
        window.FkMarkGuideCompleted(pageNum);
        return;
      }
      var raw = sessionStorage.getItem("fk_guide_completed_choices") || "[]";
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) list = [];
      if (list.indexOf(pageNum) < 0) list.push(pageNum);
      sessionStorage.setItem("fk_guide_completed_choices", JSON.stringify(list));
      sessionStorage.removeItem("fk_guide_choice_pending");
    } catch (_) {}
  }

  function logGuideCompletion() {
    try {
      var w = window.FukoriaData ? window.FukoriaData.load("wellness", null) : JSON.parse(localStorage.getItem("fk_wellness") || "null");
      if (!w || typeof w !== "object") w = { checkins: [], breaks: [] };
      if (!Array.isArray(w.stretches)) w.stretches = [];
      var d = new Date();
      var dateStr = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      w.stretches.push({
        id: "st_" + Date.now().toString(36),
        guide: cfg.guideId,
        durationSec: TOTAL_DURATION_SEC,
        date: dateStr,
        completedAt: Date.now()
      });
      w.stretches = w.stretches.slice(-200);
      if (window.FukoriaData) window.FukoriaData.save("wellness", w);
      else localStorage.setItem("fk_wellness", JSON.stringify(w));
    } catch (_) {}
  }

  function fallbackBackNavigate() {
    if (typeof window.FukoriaNavigateBack === "function") {
      window.FukoriaNavigateBack();
      return;
    }
    try {
      var ref = document.referrer || "";
      if (ref && ref.indexOf(location.origin) === 0 && /\/halaman\//.test(ref) &&
          !/07-perpustakaan-istirahat-break-library\.html/i.test(ref) &&
          ref.indexOf(file) < 0) {
        location.href = ref;
        return;
      }
      var hasBreakRun = localStorage.getItem("fk_break_run");
      if (hasBreakRun && hasBreakRun !== "null") {
        location.href = "04-micro-break-overlay-20-20-20.html";
        return;
      }
    } catch (_) {}
    location.href = "01-workspace-utama-idle-state.html";
  }

  // ---------- Box Breathing 4-4-4-4 Phase State (Synchronized) ----------
  function computeBoxState(totalElapsedSec) {
    var cycleSec = 16;
    var pos = ((totalElapsedSec % cycleSec) + cycleSec) % cycleSec;
    var phaseIdx = Math.min(3, Math.floor(pos / 4));
    var within = pos - phaseIdx * 4;
    var countdown = Math.max(1, Math.min(4, Math.ceil(4 - within)));
    var p = Math.max(0, Math.min(1, within / 4));
    var smooth = 0.5 - 0.5 * Math.cos(p * Math.PI);
    var cycleNum = Math.min(15, Math.floor(totalElapsedSec / cycleSec) + 1);

    var labels = ["Tarik Napas", "Tahan Napas", "Buang Napas", "Tahan Sejenak"];
    var tags = ["TARIK (4d)", "TAHAN (4d)", "BUANG (4d)", "TAHAN (4d)"];
    var scale = 0.48;
    if (phaseIdx === 0) scale = 0.48 + 0.52 * smooth;
    else if (phaseIdx === 1) scale = 1.0;
    else if (phaseIdx === 2) scale = 1.0 - 0.52 * smooth;
    else scale = 0.48;

    return {
      phaseIdx: phaseIdx,
      progress: p,
      countdown: countdown,
      scale: scale,
      label: labels[phaseIdx],
      tag: tags[phaseIdx],
      cycleNum: cycleNum
    };
  }

  // ---------- Canvas Helpers ----------
  function fillBackdrop(ctx, w, h, glowColor) {
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0D1526");
    bg.addColorStop(0.55, "#142238");
    bg.addColorStop(1, "#0E1829");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 18, w * 0.5, h * 0.5, 220);
    glow.addColorStop(0, glowColor || "rgba(94, 234, 212, 0.18)");
    glow.addColorStop(0.6, "rgba(108, 142, 239, 0.08)");
    glow.addColorStop(1, "rgba(13, 21, 38, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 20);
    ctx.lineTo(w * 0.5, h - 20);
    ctx.moveTo(w * 0.16, h * 0.54);
    ctx.lineTo(w * 0.84, h * 0.54);
    ctx.stroke();
  }

  function drawStepBadge(ctx, label, isPaused) {
    ctx.save();
    ctx.font = "600 13px Inter, sans-serif";
    var textW = Math.min(340, ctx.measureText(label).width);
    var pillW = Math.max(180, textW + 46);
    ctx.fillStyle = "rgba(13, 19, 33, 0.82)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(16, 16, pillW, 32, 999);
    else ctx.rect(16, 16, pillW, 32);
    ctx.fill();

    ctx.fillStyle = isPaused ? "#F4A261" : "#81C995";
    ctx.beginPath();
    ctx.arc(32, 32, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#E8E6E3";
    ctx.fillText(label, 45, 36.5);
    ctx.restore();
  }

  // ---------- 1. BOX BREATHING CANVAS + SVG ----------
  function drawBoxBreathingVideo(ctx, w, h, step, stepElapsed, totalElapsed, isPaused) {
    fillBackdrop(ctx, w, h, "rgba(94, 234, 212, 0.22)");
    var b = computeBoxState(totalElapsed);
    var cx = w * 0.5;
    var cy = h * 0.54;
    var side = 190;
    var left = cx - side / 2;
    var top = cy - side / 2;
    var right = left + side;
    var bottom = top + side;

    // Outer breathing square outline
    ctx.save();
    ctx.strokeStyle = "rgba(129, 140, 248, 0.32)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left, top, side, side, 20);
    else ctx.rect(left, top, side, side);
    ctx.stroke();

    // Active illuminated edges up to current progress
    var tracerX = left;
    var tracerY = top;
    ctx.strokeStyle = "#5EEAD4";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    if (b.phaseIdx === 0) {
      tracerX = left + side * b.progress;
      tracerY = top;
      ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(tracerX, top); ctx.stroke();
    } else if (b.phaseIdx === 1) {
      tracerX = right;
      tracerY = top + side * b.progress;
      ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(right, top); ctx.lineTo(right, tracerY); ctx.stroke();
    } else if (b.phaseIdx === 2) {
      tracerX = right - side * b.progress;
      tracerY = bottom;
      ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(right, top); ctx.lineTo(right, bottom); ctx.lineTo(tracerX, bottom); ctx.stroke();
    } else {
      tracerX = left;
      tracerY = bottom - side * b.progress;
      ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(right, top); ctx.lineTo(right, bottom); ctx.lineTo(left, bottom); ctx.lineTo(left, tracerY); ctx.stroke();
    }

    // Expanding/contracting lung orb inside the box
    var orbR = 32 + b.scale * 42;
    var orbGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, orbR);
    orbGrad.addColorStop(0, "rgba(94, 234, 212, 0.85)");
    orbGrad.addColorStop(0.6, "rgba(108, 142, 239, 0.45)");
    orbGrad.addColorStop(1, "rgba(94, 234, 212, 0.05)");
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#5EEAD4";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
    ctx.stroke();

    // Tracer glow dot on box edge
    ctx.fillStyle = "#5EEAD4";
    ctx.beginPath();
    ctx.arc(tracerX, tracerY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0D1526";
    ctx.beginPath();
    ctx.arc(tracerX, tracerY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Center phase text + countdown
    ctx.fillStyle = "#E8E6E3";
    ctx.textAlign = "center";
    ctx.font = "700 28px 'JetBrains Mono', monospace";
    ctx.fillText(String(b.countdown), cx, cy + 4);
    ctx.fillStyle = "#A7F3D0";
    ctx.font = "600 13px Inter, sans-serif";
    ctx.fillText(b.label.toUpperCase(), cx, cy + 24);
    ctx.textAlign = "left";
    ctx.restore();

    drawStepBadge(ctx, b.label + " · Siklus " + b.cycleNum + "/15", isPaused);
  }

  // ---------- 2. WRIST STRETCH CANVAS ----------
  function drawWristVideo(ctx, w, h, step, phaseRad, stepElapsed, isPaused) {
    fillBackdrop(ctx, w, h, "rgba(94, 234, 212, 0.2)");
    var cx = w * 0.5;
    var cy = h * 0.58;
    var pulse = (Math.sin(phaseRad - Math.PI / 2) + 1) / 2;

    ctx.save();
    if (step.id === "wrist-right-up" || step.id === "wrist-left-up") {
      var flip = step.id === "wrist-left-up" ? -1 : 1;
      var bendDeg = -48 * (0.35 + 0.65 * pulse);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(flip, 1);

      // Forearm
      ctx.fillStyle = "#D6B29B";
      ctx.strokeStyle = "rgba(232,230,227,0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-155, -16, 150, 34, 15);
      else ctx.rect(-155, -16, 150, 34);
      ctx.fill();
      ctx.stroke();

      // Sleeve cuff
      ctx.fillStyle = "#2E4A5D";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-165, -20, 62, 42, 12);
      else ctx.rect(-165, -20, 62, 42);
      ctx.fill();

      // Hand & fingers flexing upward
      ctx.save();
      ctx.translate(-6, 0);
      ctx.rotate((bendDeg * Math.PI) / 180);
      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-4, -15, 76, 30, 12);
      else ctx.rect(-4, -15, 76, 30);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Opposite guiding hand pressing softly
      var hx = -6 + Math.cos((bendDeg * Math.PI) / 180) * 52;
      var hy = Math.sin((bendDeg * Math.PI) / 180) * 52;
      ctx.fillStyle = "#CFA78D";
      ctx.beginPath();
      ctx.arc(hx - 14, hy - 8, 12, 0, Math.PI * 2);
      ctx.fill();

      // Guide arrow arc
      ctx.strokeStyle = "#5EEAD4";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(-6, 0, 72, -Math.PI * 0.45, -Math.PI * 0.08, false);
      ctx.stroke();
      ctx.restore();
    } else if (step.id === "wrist-flex-down") {
      var sideSign = stepElapsed < 15 ? 1 : -1;
      var flexDeg = 52 * (0.35 + 0.65 * pulse);
      ctx.save();
      ctx.translate(cx, cy - 18);
      ctx.scale(sideSign, 1);

      ctx.fillStyle = "#D6B29B";
      ctx.strokeStyle = "rgba(232,230,227,0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-150, -15, 145, 32, 14);
      else ctx.rect(-150, -15, 145, 32);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(-6, 0);
      ctx.rotate((flexDeg * Math.PI) / 180);
      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-4, -14, 74, 28, 11);
      else ctx.rect(-4, -14, 74, 28);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = "#5EEAD4";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(-6, 0, 70, Math.PI * 0.05, Math.PI * 0.42, false);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#5EEAD4";
      ctx.font = "700 13px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(stepElapsed < 15 ? "SISI KANAN (0–15d)" : "SISI KIRI (15–30d)", cx, h - 24);
      ctx.textAlign = "left";
    } else {
      // wrist-circle-open
      var rot = phaseRad * 1.1;
      var spread = pulse;
      [-1, 1].forEach(function (side) {
        var hx = cx + side * 95;
        var hy = cy - 10;
        ctx.save();
        ctx.translate(hx, hy);
        // Circular motion path
        ctx.strokeStyle = "rgba(94, 234, 212, 0.55)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.rotate(side * rot * 0.35);
        // Palm
        ctx.fillStyle = "#E4C2AA";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-22, -16, 44, 42, 14);
        else ctx.rect(-22, -16, 44, 42);
        ctx.fill();

        // 5 articulating fingers opening & closing
        for (var f = -2; f <= 2; f++) {
          var fAng = f * (0.14 + spread * 0.16);
          var fLen = 16 + spread * 18;
          ctx.save();
          ctx.translate(f * 8, -14);
          ctx.rotate(fAng);
          ctx.fillStyle = "#E4C2AA";
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(-4, -fLen, 8, fLen + 4, 4);
          else ctx.rect(-4, -fLen, 8, fLen + 4);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      });
    }
    ctx.restore();

    drawStepBadge(ctx, step.name, isPaused);
  }

  // ---------- 3. BACK & SHOULDER STRETCH CANVAS ----------
  function drawBackVideo(ctx, w, h, step, phaseRad, stepElapsed, isPaused) {
    fillBackdrop(ctx, w, h, "rgba(108, 142, 239, 0.22)");
    var cx = w * 0.5;
    var cy = h * 0.62;
    var uni = (Math.sin(phaseRad - Math.PI / 2) + 1) / 2;

    ctx.save();
    if (step.id === "cat-arch" || step.id === "cow-open") {
      var arch = step.id === "cat-arch" ? -34 * (0.3 + 0.7 * uni) : 28 * (0.3 + 0.7 * uni);
      var headTilt = step.id === "cat-arch" ? 20 * uni : -16 * uni;

      // Chair seat reference
      ctx.strokeStyle = "rgba(156, 163, 175, 0.35)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 50, cy + 52);
      ctx.lineTo(cx + 35, cy + 52);
      ctx.moveTo(cx - 46, cy - 10);
      ctx.lineTo(cx - 46, cy + 52);
      ctx.stroke();

      // Side torso spine curve
      ctx.strokeStyle = "#6C8EEF";
      ctx.lineWidth = 28;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 40);
      ctx.quadraticCurveTo(cx + arch, cy - 10, cx + 6, cy - 58);
      ctx.stroke();

      // Arm reaching forward to knees
      ctx.strokeStyle = "#D6B29B";
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(cx + 4, cy - 48);
      ctx.lineTo(cx + 58, cy + 16);
      ctx.stroke();

      // Head
      ctx.save();
      ctx.translate(cx + 8, cy - 76);
      ctx.rotate((headTilt * Math.PI) / 180);
      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      ctx.arc(0, -14, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2A2438";
      ctx.beginPath();
      ctx.arc(-4, -20, 23, Math.PI * 0.8, Math.PI * 2.1);
      ctx.fill();
      ctx.restore();

      // Spine direction arrow
      ctx.strokeStyle = step.id === "cat-arch" ? "#A78BFA" : "#5EEAD4";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      if (step.id === "cat-arch") {
        ctx.moveTo(cx - 35, cy - 10);
        ctx.lineTo(cx - 72, cy - 10);
      } else {
        ctx.moveTo(cx + 22, cy - 22);
        ctx.lineTo(cx + 68, cy - 34);
      }
      ctx.stroke();
    } else if (step.id === "shoulder-hug" || step.id === "chest-opener") {
      var expand = step.id === "shoulder-hug" ? -18 * (0.3 + 0.7 * uni) : 26 * (0.3 + 0.7 * uni);
      var shoulderTop = cy - 46;

      // Torso
      ctx.fillStyle = "#485C9A";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - 58, shoulderTop, 116, 120, 24);
      else ctx.rect(cx - 58, shoulderTop, 116, 120);
      ctx.fill();

      // Head
      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      ctx.arc(cx, shoulderTop - 36, 28, 0, Math.PI * 2);
      ctx.fill();

      // Arms
      ctx.strokeStyle = "#D6B29B";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      if (step.id === "shoulder-hug") {
        ctx.beginPath();
        ctx.moveTo(cx - 58, shoulderTop + 14);
        ctx.quadraticCurveTo(cx - 10, shoulderTop + 42, cx + 46 + expand * 0.3, shoulderTop + 10);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + 58, shoulderTop + 14);
        ctx.quadraticCurveTo(cx + 10, shoulderTop + 42, cx - 46 - expand * 0.3, shoulderTop + 10);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cx - 56, shoulderTop + 16);
        ctx.lineTo(cx - 95 - expand * 0.7, shoulderTop + 44);
        ctx.moveTo(cx + 56, shoulderTop + 16);
        ctx.lineTo(cx + 95 + expand * 0.7, shoulderTop + 44);
        ctx.stroke();
        ctx.strokeStyle = "#5EEAD4";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, shoulderTop + 20, 90 + expand * 0.4, -Math.PI * 0.25, Math.PI * 0.25);
        ctx.stroke();
      }
    } else {
      // side-reach
      var swayDeg = 20 * Math.sin(phaseRad * 0.75);
      ctx.save();
      ctx.translate(cx, cy + 56);
      ctx.rotate((swayDeg * Math.PI) / 180);

      ctx.fillStyle = "#485C9A";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-48, -102, 96, 108, 22);
      else ctx.rect(-48, -102, 96, 108);
      ctx.fill();

      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      ctx.arc(0, -134, 27, 0, Math.PI * 2);
      ctx.fill();

      // Overhead reaching arm
      var armSide = swayDeg >= 0 ? -1 : 1;
      ctx.strokeStyle = "#D6B29B";
      ctx.lineWidth = 13;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(armSide * 44, -90);
      ctx.quadraticCurveTo(armSide * 48, -162, -armSide * 10, -172);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    drawStepBadge(ctx, step.name, isPaused);
  }

  // ---------- 4. EYE PALMING CANVAS ----------
  function drawPalmingVideo(ctx, w, h, step, phaseRad, stepElapsed, isPaused) {
    fillBackdrop(ctx, w, h, "rgba(129, 201, 149, 0.14)");
    var cx = w * 0.5;
    var cy = h * 0.54;
    var uni = (Math.sin(phaseRad - Math.PI / 2) + 1) / 2;

    ctx.save();
    if (step.id === "warm-palms") {
      var slide = Math.sin(phaseRad * 2.8) * 16;
      // Warmth aura rings
      for (var r = 0; r < 3; r++) {
        var rr = 48 + r * 26 + uni * 12;
        ctx.strokeStyle = "rgba(244, 162, 97, " + (0.28 - r * 0.08) + ")";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Left & right palms rubbing
      ctx.fillStyle = "#D6B29B";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - 46, cy - 48 + slide, 38, 86, 16);
      else ctx.rect(cx - 46, cy - 48 + slide, 38, 86);
      ctx.fill();

      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx + 8, cy - 48 - slide, 38, 86, 16);
      else ctx.rect(cx + 8, cy - 48 - slide, 38, 86);
      ctx.fill();
    } else if (step.id === "palming-hold") {
      // Calm dark veil glow
      var aura = 104 + Math.sin(phaseRad * 0.8) * 10;
      var darkness = ctx.createRadialGradient(cx, cy - 10, 12, cx, cy - 10, aura);
      darkness.addColorStop(0, "rgba(10, 14, 20, 0.92)");
      darkness.addColorStop(0.7, "rgba(18, 43, 36, 0.55)");
      darkness.addColorStop(1, "rgba(129, 201, 149, 0)");
      ctx.fillStyle = darkness;
      ctx.beginPath();
      ctx.arc(cx, cy - 10, aura, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 6, 46, 56, 0, 0, Math.PI * 2);
      ctx.fill();

      // Closed calm eyes beneath cupped palms
      ctx.strokeStyle = "#3E2D24";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx - 17, cy - 14, 8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 17, cy - 14, 8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // Cupped hands over eye sockets with gentle breathing float
      var floatY = Math.sin(phaseRad * 0.8) * 3;
      ctx.fillStyle = "rgba(209, 169, 140, 0.92)";
      ctx.strokeStyle = "rgba(129, 201, 149, 0.45)";
      ctx.lineWidth = 2;
      [-1, 1].forEach(function (side) {
        ctx.save();
        ctx.translate(cx + side * 24, cy - 12 + floatY);
        ctx.rotate(side * -0.18);
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    } else {
      // palming-release: hands lower & eyes gently blink
      var lowerY = 12 + uni * 46;
      var blinkOpen = Math.sin(phaseRad * 1.4) > -0.6;

      ctx.fillStyle = "#E4C2AA";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 14, 46, 56, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eyes blinking gently
      ctx.strokeStyle = "#2E231D";
      ctx.fillStyle = "#2E231D";
      ctx.lineWidth = 2.6;
      [-17, 17].forEach(function (ex) {
        if (blinkOpen) {
          ctx.beginPath();
          ctx.ellipse(cx + ex, cy - 22, 7, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(cx + ex, cy - 22, 7, 0.1 * Math.PI, 0.9 * Math.PI);
          ctx.stroke();
        }
      });

      // Hands lowering smoothly
      ctx.fillStyle = "rgba(209, 169, 140, 0.86)";
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.ellipse(cx + side * 34, cy + lowerY, 18, 28, side * 0.25, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();

    drawStepBadge(ctx, step.name, isPaused);
  }

  // ---------- Unified Dispatcher ----------
  function drawGuideVideoFrame(ctx, w, h, step, phaseRad, stepElapsed, totalElapsed, isPaused) {
    if (cfg.isBoxBreathing) {
      drawBoxBreathingVideo(ctx, w, h, step, stepElapsed, totalElapsed, isPaused);
      return;
    }
    if (cfg.guideId === "wrist-stretch") {
      drawWristVideo(ctx, w, h, step, phaseRad, stepElapsed, isPaused);
      return;
    }
    if (cfg.guideId === "back-shoulder") {
      drawBackVideo(ctx, w, h, step, phaseRad, stepElapsed, isPaused);
      return;
    }
    drawPalmingVideo(ctx, w, h, step, phaseRad, stepElapsed, isPaused);
  }

  // ---------- Synchronized SVG Illustration Builders ----------
  function buildSvgMarkup(stepId) {
    if (cfg.isBoxBreathing) {
      return '' +
        '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
        '  <rect x="28" y="28" width="124" height="124" rx="18" stroke="rgba(129,140,248,0.35)" stroke-width="4"/>' +
        '  <circle id="fk-svg-breath-orb" cx="90" cy="90" r="34" fill="rgba(94,234,212,0.16)" stroke="#5EEAD4" stroke-width="3" style="transform-origin:90px 90px"/>' +
        '  <circle id="fk-svg-box-dot" cx="28" cy="28" r="6" fill="#5EEAD4"/>' +
        '  <text id="fk-svg-box-sec" x="90" y="96" text-anchor="middle" fill="#E8E6E3" font-size="22" font-weight="700" font-family="JetBrains Mono, monospace">4</text>' +
        '</svg>';
    }

    if (cfg.guideId === "wrist-stretch") {
      if (stepId === "wrist-circle-open") {
        return '' +
          '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
          '  <circle cx="90" cy="90" r="54" stroke="#5EEAD4" stroke-width="2.5" stroke-dasharray="6 5"/>' +
          '  <g id="fk-svg-wrist-hand" style="transform-origin:90px 104px">' +
          '    <rect x="70" y="76" width="40" height="44" rx="12" fill="rgba(94,234,212,0.12)" stroke="#E8E6E3" stroke-width="3"/>' +
          '    <line x1="74" y1="74" x2="66" y2="48" stroke="#E8E6E3" stroke-width="4" stroke-linecap="round"/>' +
          '    <line x1="84" y1="72" x2="82" y2="42" stroke="#E8E6E3" stroke-width="4" stroke-linecap="round"/>' +
          '    <line x1="96" y1="72" x2="98" y2="42" stroke="#E8E6E3" stroke-width="4" stroke-linecap="round"/>' +
          '    <line x1="106" y1="74" x2="114" y2="48" stroke="#E8E6E3" stroke-width="4" stroke-linecap="round"/>' +
          '  </g>' +
          '</svg>';
      }
      var dir = stepId === "wrist-left-up" ? "scale(-1,1) translate(-180,0)" : "";
      var isDown = stepId === "wrist-flex-down";
      return '' +
        '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
        '  <g transform="' + dir + '">' +
        '    <rect x="20" y="88" width="76" height="24" rx="10" fill="rgba(232,230,227,0.08)" stroke="#E8E6E3" stroke-width="3"/>' +
        '    <g id="fk-svg-wrist-pivot" style="transform-origin:96px 100px">' +
        '      <rect x="94" y="89" width="52" height="22" rx="9" fill="rgba(94,234,212,0.15)" stroke="#5EEAD4" stroke-width="3"/>' +
        '    </g>' +
        (isDown
          ? '<path d="M96 106 A48 48 0 0 1 136 140" stroke="#5EEAD4" stroke-width="3" stroke-linecap="round"/>'
          : '<path d="M96 94 A48 48 0 0 0 136 60" stroke="#5EEAD4" stroke-width="3" stroke-linecap="round"/>') +
        '  </g>' +
        '</svg>';
    }

    if (cfg.guideId === "back-shoulder") {
      if (stepId === "cat-arch" || stepId === "cow-open") {
        return '' +
          '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
          '  <circle cx="90" cy="48" r="18" stroke="#E8E6E3" stroke-width="3" fill="rgba(108,142,239,0.1)"/>' +
          '  <path id="fk-svg-spine" d="M90 70 Q90 108 90 148" stroke="#6C8EEF" stroke-width="8" stroke-linecap="round"/>' +
          '  <path d="M44 152 H136" stroke="#9CA3AF" stroke-width="3" stroke-linecap="round"/>' +
          '</svg>';
      }
      if (stepId === "side-reach") {
        return '' +
          '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
          '  <g id="fk-svg-torso" style="transform-origin:90px 146px">' +
          '    <circle cx="90" cy="54" r="20" stroke="#E8E6E3" stroke-width="3"/>' +
          '    <path d="M62 146 C64 96, 116 96, 118 146" stroke="#E8E6E3" stroke-width="3" fill="rgba(108,142,239,0.12)"/>' +
          '    <path d="M114 96 Q128 42 86 24" stroke="#A78BFA" stroke-width="4" stroke-linecap="round"/>' +
          '  </g>' +
          '</svg>';
      }
      return '' +
        '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
        '  <circle cx="90" cy="54" r="20" stroke="#E8E6E3" stroke-width="3"/>' +
        '  <path d="M44 148 C48 102, 132 102, 136 148" stroke="#E8E6E3" stroke-width="3" fill="rgba(108,142,239,0.1)"/>' +
        '  <g id="fk-svg-arms" style="transform-origin:90px 110px">' +
        (stepId === "shoulder-hug"
          ? '<path d="M48 112 Q90 128 128 102 M132 112 Q90 128 52 102" stroke="#5EEAD4" stroke-width="4" stroke-linecap="round"/>'
          : '<path d="M48 112 L24 128 M132 112 L156 128" stroke="#5EEAD4" stroke-width="4" stroke-linecap="round"/>') +
        '  </g>' +
        '</svg>';
    }

    // eye-palming
    return '' +
      '<svg viewBox="0 0 180 180" class="w-40 h-40" fill="none" aria-hidden="true">' +
      '  <circle cx="90" cy="78" r="36" stroke="#E8E6E3" stroke-width="3" fill="rgba(129,201,149,0.08)"/>' +
      '  <path d="M72 72 Q78 78 84 72 M96 72 Q102 78 108 72" stroke="#E8E6E3" stroke-width="2.5" stroke-linecap="round"/>' +
      '  <g id="fk-svg-palms" style="transform-origin:90px 92px">' +
      '    <ellipse cx="72" cy="82" rx="16" ry="24" fill="rgba(129,201,149,0.22)" stroke="#81C995" stroke-width="3"/>' +
      '    <ellipse cx="108" cy="82" rx="16" ry="24" fill="rgba(129,201,149,0.22)" stroke="#81C995" stroke-width="3"/>' +
      '  </g>' +
      '</svg>';
  }

  function applySvgPose(stepId, phaseRad, totalElapsed) {
    var uni = (Math.sin(phaseRad - Math.PI / 2) + 1) / 2;

    if (cfg.isBoxBreathing) {
      var b = computeBoxState(totalElapsed);
      var orb = document.getElementById("fk-svg-breath-orb");
      var dot = document.getElementById("fk-svg-box-dot");
      var secEl = document.getElementById("fk-svg-box-sec");
      if (orb) orb.style.transform = "scale(" + (0.62 + b.scale * 0.72).toFixed(3) + ")";
      if (secEl) secEl.textContent = String(b.countdown);
      if (dot) {
        var x = 28, y = 28, s = 124;
        if (b.phaseIdx === 0) { x = 28 + s * b.progress; y = 28; }
        else if (b.phaseIdx === 1) { x = 152; y = 28 + s * b.progress; }
        else if (b.phaseIdx === 2) { x = 152 - s * b.progress; y = 152; }
        else { x = 28; y = 152 - s * b.progress; }
        dot.setAttribute("cx", x.toFixed(1));
        dot.setAttribute("cy", y.toFixed(1));
      }
      return;
    }

    if (cfg.guideId === "wrist-stretch") {
      var pivot = document.getElementById("fk-svg-wrist-pivot");
      if (pivot) {
        var deg = stepId === "wrist-flex-down" ? 42 * (0.3 + 0.7 * uni) : -42 * (0.3 + 0.7 * uni);
        pivot.style.transform = "rotate(" + deg.toFixed(1) + "deg)";
      }
      var hand = document.getElementById("fk-svg-wrist-hand");
      if (hand) {
        var rotDeg = Math.sin(phaseRad) * 18;
        var sc = 0.92 + uni * 0.16;
        hand.style.transform = "rotate(" + rotDeg.toFixed(1) + "deg) scale(" + sc.toFixed(3) + ")";
      }
      return;
    }

    if (cfg.guideId === "back-shoulder") {
      var spine = document.getElementById("fk-svg-spine");
      if (spine) {
        var ctrlX = stepId === "cat-arch" ? 90 - 40 * (0.3 + 0.7 * uni) : 90 + 36 * (0.3 + 0.7 * uni);
        spine.setAttribute("d", "M90 70 Q" + ctrlX.toFixed(1) + " 108 90 148");
      }
      var torso = document.getElementById("fk-svg-torso");
      if (torso) {
        torso.style.transform = "rotate(" + (Math.sin(phaseRad * 0.75) * 18).toFixed(1) + "deg)";
      }
      var arms = document.getElementById("fk-svg-arms");
      if (arms) {
        arms.style.transform = "scale(" + (0.94 + uni * 0.12).toFixed(3) + ")";
      }
      return;
    }

    var palms = document.getElementById("fk-svg-palms");
    if (palms) {
      if (stepId === "warm-palms") {
        palms.style.transform = "translateX(" + (Math.sin(phaseRad * 2.8) * 8).toFixed(1) + "px)";
      } else if (stepId === "palming-hold") {
        palms.style.transform = "translateY(" + (Math.sin(phaseRad * 0.8) * 4).toFixed(1) + "px) scale(" + (1 + Math.sin(phaseRad * 0.8) * 0.04).toFixed(3) + ")";
      } else {
        palms.style.transform = "translateY(" + (uni * 36).toFixed(1) + "px)";
      }
    }
  }

  // ---------- Controller Initialization ----------
  function init() {
    var stageEl = document.getElementById("fk-guide-stage");
    if (!stageEl) return;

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

    var doneEl = document.getElementById("fk-guide-done");
    var restartBtn = document.getElementById("fk-guide-restart");
    var resumeFocusBtn = document.getElementById("fk-guide-resume-focus");
    var boxLivePhaseEl = document.getElementById("fk-box-live-phase");

    var currentIndex = 0;
    var stepElapsed = 0;
    var isPaused = false;
    var isCompleted = false;
    var soundEnabled = true;
    var phaseRad = 0;
    var lastFrameAt = performance.now();
    var lastBoxPhaseIdx = -1;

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


    if (resumeFocusBtn) {
      try {
        var hasBreakRun = !!localStorage.getItem("fk_break_run");
        if (!hasBreakRun || localStorage.getItem("fk_break_run") === "null") {
          resumeFocusBtn.classList.add("hidden");
        }
      } catch (_) {}
    }

    function getTotalElapsed() {
      var sum = stepElapsed;
      for (var i = 0; i < currentIndex; i++) sum += STEPS[i].durationSec;
      return sum;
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

      if (cfg.isBoxBreathing && boxLivePhaseEl) {
        var b = computeBoxState(getTotalElapsed());
        boxLivePhaseEl.textContent = b.tag + " · Hitungan " + b.countdown + " · Siklus " + b.cycleNum + "/15";
        if (soundEnabled && b.phaseIdx !== lastBoxPhaseIdx && lastBoxPhaseIdx !== -1 && !isPaused) {
          playGentleChime(b.phaseIdx === 0 ? 440 : 528, b.phaseIdx === 2 ? 432 : 594);
        }
        lastBoxPhaseIdx = b.phaseIdx;
      }
    }

    function renderDots() {
      if (!dotsWrap) return;
      dotsWrap.innerHTML = "";
      STEPS.forEach(function (step, idx) {
        if (idx > 0) {
          var line = document.createElement("span");
          line.className = "w-5 h-0.5 " + (idx <= currentIndex ? "bg-accent-teal/70" : "bg-border-subtle");
          dotsWrap.appendChild(line);
        }
        var dot = document.createElement("button");
        dot.type = "button";
        dot.setAttribute("data-fk-guide-control", "1");
        dot.setAttribute("aria-label", "Langkah " + (idx + 1) + ": " + step.name);
        dot.title = (idx + 1) + ". " + step.name;
        if (idx === currentIndex) {
          dot.className = "w-3.5 h-3.5 rounded-full bg-accent-teal shadow-md shadow-accent-teal/50 transition-all";
        } else if (idx < currentIndex) {
          dot.className = "w-3 h-3 rounded-full bg-accent-focus hover:scale-110 transition-transform";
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
      lastBoxPhaseIdx = -1;
      stageEl.classList.remove("hidden");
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

      var totalElapsed = getTotalElapsed();
      renderDots();
      updateProgressUI();
      applySvgPose(step.id, phaseRad, totalElapsed);
      drawGuideVideoFrame(ctx, canvasEl.width, canvasEl.height, step, phaseRad, stepElapsed, totalElapsed, isPaused);
      if (soundEnabled && idx > 0) playGentleChime(528, 660);
    }

    function completeGuide() {
      isCompleted = true;
      setPaused(true);
      logGuideCompletion();
      markGuideCompletedInCycle();
      if (soundEnabled) playGentleChime(528, 792);
      stageEl.classList.add("hidden");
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

    // Back / Finish links inside guide pages when fukoria.js doesn't intercept
    [].slice.call(document.querySelectorAll("[data-fk-back]")).forEach(function (el) {
      el.addEventListener("click", function (ev) {
        ev.preventDefault();
        fallbackBackNavigate();
      });
    });

    goToStep(0);
    syncPauseButtons();

    setInterval(function () {
      var now = performance.now();
      var dt = Math.min(0.5, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;

      if (!isPaused && !isCompleted) {
        stepElapsed += dt;
        phaseRad += dt * 1.45;
        var activeStep = STEPS[currentIndex];
        if (stepElapsed >= activeStep.durationSec) {
          goToStep(currentIndex + 1);
          return;
        }
        var totalElapsed = getTotalElapsed();
        updateProgressUI();
        applySvgPose(activeStep.id, phaseRad, totalElapsed);
        drawGuideVideoFrame(ctx, canvasEl.width, canvasEl.height, activeStep, phaseRad, stepElapsed, totalElapsed, false);
      } else if (!isCompleted) {
        var totalElapsedPaused = getTotalElapsed();
        drawGuideVideoFrame(ctx, canvasEl.width, canvasEl.height, STEPS[currentIndex], phaseRad, stepElapsed, totalElapsedPaused, true);
      }
    }, 33);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
