(function () {
  "use strict";
  var login = document.getElementById("auth-login-panel");
  var signup = document.getElementById("auth-signup-panel");
  var indicator = document.getElementById("auth-mode-indicator");
  var soundButton = document.getElementById("auth-sound-toggle");
  var switching = false, soundOn = false, audioContext = null;

  function tone(freq, duration, volume) {
    if (!soundOn) return;
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioContext = audioContext || new AudioCtx();
      if (audioContext.state === "suspended") audioContext.resume();
      var osc = audioContext.createOscillator(), gain = audioContext.createGain();
      osc.type = "sine"; osc.frequency.setValueAtTime(freq, audioContext.currentTime);
      gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(volume || 0.025, audioContext.currentTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration);
      osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime + duration + 0.02);
    } catch (_) {}
  }

  function switchMode(mode) {
    if (switching) return;

    var toSignup = mode === "signup";
    var current = toSignup ? login : signup;
    var next = toSignup ? signup : login;

    if (!current || !next || current.hidden || !next.hidden) return;

    switching = true;

    var oldFocus = document.activeElement;
    if (oldFocus && current.contains(oldFocus)) oldFocus.blur();

    current.inert = true;
    next.hidden = false;
    next.inert = false;

    current.classList.remove(
      "is-entering", "is-leaving",
      "is-leaving-left", "is-leaving-right"
    );

    next.classList.remove(
      "is-entering", "is-leaving",
      "is-entering-left", "is-entering-right"
    );

    tone(toSignup ? 510 : 430, 0.12, 0.018);

    indicator.textContent = toSignup ? "SIGN UP" : "LOGIN";
    document.title = (toSignup ? "Sign Up" : "Login") + " - Fukoria";

    var finished = false;

    function finishTransition() {
      if (finished) return;
      finished = true;

      current.hidden = true;
      current.inert = true;
      current.classList.remove(
        "is-active", "is-leaving-left", "is-leaving-right"
      );

      next.hidden = false;
      next.inert = false;
      next.classList.add("is-active");
      next.classList.remove(
        "is-entering-left", "is-entering-right"
      );

      switching = false;
    }

    function onAnimationEnd(event) {
      if (event.target !== next) return;
      next.removeEventListener("animationend", onAnimationEnd);
      finishTransition();
    }

    next.addEventListener("animationend", onAnimationEnd);

    window.requestAnimationFrame(function () {
      current.classList.add(
        toSignup ? "is-leaving-left" : "is-leaving-right"
      );
      next.classList.add(
        toSignup ? "is-entering-right" : "is-entering-left"
      );
    });

    window.setTimeout(finishTransition, 600);
  }
  document.addEventListener("fukoria:authmode", function (event) {
    switchMode(event.detail === "signup" ? "signup" : "login");
  });
  // Tautan lama /halaman/28 diarahkan ke halaman yang sama dengan mode Sign Up aktif.
  if (window.location.hash.toLowerCase() === "#signup") {
    login.hidden = true; login.inert = true; login.classList.remove("is-active");
    signup.hidden = false; signup.inert = false; signup.classList.add("is-active");
    indicator.textContent = "SIGN UP";
    document.title = "Sign Up — Fukoria";
  }
  document.addEventListener("click", function (event) {
    var switcher = event.target.closest("[data-auth-switch]");
    if (switcher) {
      event.preventDefault();
      switchMode(switcher.getAttribute("data-auth-switch"));
      return;
    }

  });

  if (soundButton) soundButton.addEventListener("click", function () {
    soundOn = !soundOn;
    soundButton.setAttribute("aria-pressed", soundOn ? "true" : "false");
    soundButton.textContent = soundOn ? "Suara: Aktif" : "Suara: Mati";
    if (soundOn) tone(620, 0.1, 0.02);
  });

  // Floating labels: label naik saat input fokus atau memiliki isi.
  document.querySelectorAll(".fk-field input").forEach(function (input) {
    function update() { input.parentElement.classList.toggle("has-value", input.value.length > 0); }
    input.addEventListener("input", update);
    input.addEventListener("change", update);
    update();
  });

  // Riak air halus pada sentuhan/klik; tidak menghalangi elemen interaktif.
  document.addEventListener("pointerdown", function (event) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var ripple = document.createElement("span");
    ripple.className = "fk-ripple";
    ripple.style.left = event.clientX + "px";
    ripple.style.top = event.clientY + "px";
    document.body.appendChild(ripple);
    window.setTimeout(function () { ripple.remove(); }, 850);
    tone(360, 0.075, 0.009);
  }, { passive: true });

  // Mesh garis interaktif: node terdorong menjauhi pointer, lalu kembali secara elastis.
  var canvas = document.getElementById("auth-field");
  if (!canvas || !canvas.getContext || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
  var ctx = canvas.getContext("2d"), points = [], width = 0, height = 0, dpr = 1;
  var pointer = { x: -9999, y: -9999, active: false };
  function resize() {
    width = window.innerWidth; height = window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    canvas.style.width = width + "px"; canvas.style.height = height + "px"; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    points = [];
    var step = width < 600 ? 68 : 82;
    for (var y = 28; y < height + step; y += step) {
      for (var x = 22; x < width + step; x += step) {
        points.push({ ox: x + (Math.random() - .5) * 24, oy: y + (Math.random() - .5) * 24, x: x, y: y, vx: 0, vy: 0, phase: Math.random() * 6.28 });
      }
    }
  }
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", function (event) { pointer.x = event.clientX; pointer.y = event.clientY; pointer.active = true; }, { passive: true });
  window.addEventListener("pointerleave", function () { pointer.active = false; }, { passive: true });
  resize();
  var frame = 0;
  function draw() {
    frame++;
    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      var dx = p.x - pointer.x, dy = p.y - pointer.y, dist = Math.sqrt(dx * dx + dy * dy);
      if (pointer.active && dist < 155 && dist > 0.1) {
        var force = (155 - dist) / 155 * 2.2;
        p.vx += dx / dist * force; p.vy += dy / dist * force;
      }
      p.vx += (p.ox - p.x) * .012; p.vy += (p.oy - p.y) * .012;
      p.vx *= .88; p.vy *= .88; p.x += p.vx; p.y += p.vy;
      for (var j = i + 1; j < points.length; j++) {
        var q = points[j], lx = p.x - q.x, ly = p.y - q.y, ld = Math.sqrt(lx * lx + ly * ly);
        if (ld < 116) {
          var alpha = (1 - ld / 116) * .15;
          ctx.strokeStyle = "rgba(137,211,163," + alpha + ")";
          ctx.lineWidth = .65; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
      }
      ctx.fillStyle = "rgba(167,226,185," + (.13 + Math.sin(frame * .018 + p.phase) * .035) + ")";
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.05, 0, Math.PI * 2); ctx.fill();
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
