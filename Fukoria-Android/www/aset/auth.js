// Fukoria — autentikasi Firebase (Email/Password) + penjaga halaman.
// Tidak ada login simulasi, OTP buatan sendiri, atau kode demo. Jika Firebase gagal, akses DITOLAK (fail closed).
/* FUKORIA-ONB-RECOVERY v2 begin */
(function () {
  try {
    var ls = window.localStorage;
    if (ls.getItem("fk_guest") === "1") return;                       // akun tamu: jangan sentuh
    var uid = ls.getItem("fk_data_owner_uid");                        // pemilik data lokal
    if (!uid || typeof uid !== "string" || uid.length < 6) return;    // UID kosong/tidak wajar
    if (ls.getItem("fk_onb_" + uid) !== null) return;                 // flag yang sudah ada (0 atau 1) TIDAK PERNAH ditimpa
    var raw = ls.getItem("fk_profile"); if (!raw) return;
    var p = JSON.parse(raw);
    if (!p || typeof p !== "object" || Array.isArray(p)) return;
    var owner = p.uid || p.ownerUid || p.userId;                      // bila profil menyebut pemiliknya, harus sama
    if (owner && owner !== uid) return;
    if (p.completed === false || p.onboardingCompleted === false || p.partial === true || p.draft === true) return;
    function text(k) {
      var s = [p], i, v;
      for (var key in p) if (p[key] && typeof p[key] === "object" && !Array.isArray(p[key])) s.push(p[key]);
      for (i = 0; i < s.length; i++) { v = s[i][k]; if (typeof v === "string" && v.replace(/\s/g, "")) return v; }
      return null;
    }
    var at = Number(p.completedAt), ver = Number(p.schemaVersion);
    if (!(at > 0 && at <= Date.now() + 172800000)) return;            // waktu selesai nyata (ms epoch)
    if (!(ver >= 2)) return;
    if (!text("nickname") || !text("activityStatus")) return;
    ls.setItem("fk_onb_" + uid, "1");
  } catch (e) {}
})();
/* FUKORIA-ONB-RECOVERY v2 end */
(function () {
  "use strict";
  var SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  var FILE = location.pathname.split("/").pop() || "";
  var page = parseInt(FILE.slice(0, 2), 10) || 0;
  var inApp = /\/halaman\/[^\/]*$/.test(location.pathname);
  var PUBLIC = { 19: 1, 28: 1, 29: 1, 30: 1 };
  var LOGIN = "19-landing-login-fukoria.html", VERIFY = "29-verifikasi-email.html", HOME = "01-workspace-utama-idle-state.html", ONBOARD = "20-quick-onboarding-3-langkah.html";
  var COOLDOWN = 60; // detik antar pengiriman ulang email verifikasi

  // Sembunyikan isi halaman sampai status login jelas (mencegah kilatan isi halaman terlindungi)
  if (inApp) {
    var st = document.createElement("style");
    st.textContent = "html.fk-wait body{visibility:hidden!important}";
    document.documentElement.appendChild(st);
    document.documentElement.classList.add("fk-wait");
  }

  // Bersihkan sisa sistem login simulasi lama (akun/password di localStorage, OTP, sesi palsu)
  try {
    if (localStorage.getItem("fk_authv") !== "3") {
      ["fk_user", "fk_accounts", "fk_otp", "fk_pending", "fk_gacc", "fk_guest"].forEach(function (k) { localStorage.removeItem(k); });
      localStorage.setItem("fk_authv", "3");
    }
  } catch (e) {}

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function isGuest() { return ls("fk_guest") === "1"; }

  var ERR = {
    "auth/invalid-email": "Email belum benar. Masukkan alamat email yang valid.",
    "auth/missing-email": "Email wajib diisi.",
    "auth/missing-password": "Password wajib diisi.",
    "auth/user-not-found": "Akun belum terdaftar. Silakan daftar terlebih dahulu.",
    "auth/wrong-password": "Password salah.",
    "auth/invalid-credential": "Email atau password salah, atau akun belum terdaftar.",
    "auth/invalid-login-credentials": "Email atau password salah, atau akun belum terdaftar.",
    "auth/email-already-in-use": "Email ini sudah terdaftar. Silakan login.",
    "auth/weak-password": "Password terlalu lemah. Gunakan minimal 8 karakter.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi nanti.",
    "auth/network-request-failed": "Koneksi internet bermasalah. Periksa koneksi lalu coba lagi.",
    "auth/user-disabled": "Akun ini dinonaktifkan.",
    "auth/operation-not-allowed": "Metode masuk ini belum diaktifkan di Firebase Authentication.",
    "auth/popup-closed-by-user": "Jendela Google ditutup sebelum selesai.",
    "auth/cancelled-popup-request": "Permintaan masuk dibatalkan. Coba lagi.",
    "auth/operation-not-supported-in-this-environment": "Masuk dengan Google belum didukung di lingkungan ini. Gunakan email dan password.",
    "auth/popup-blocked": "Pop-up diblokir browser. Izinkan pop-up lalu coba lagi.",
    "auth/unauthorized-domain": "Domain ini belum diizinkan di Firebase Authentication.",
    "auth/unauthorized-continue-uri": "Domain tautan verifikasi belum diizinkan di Firebase Authentication.",
    "auth/requires-recent-login": "Demi keamanan, login ulang lalu coba lagi.",
    "auth/internal-error": "Terjadi gangguan pada layanan. Coba lagi sebentar lagi.",
    "auth/timeout": "Koneksi terlalu lambat. Coba lagi.",
    "sdk": "Layanan autentikasi tidak dapat dimuat. Periksa koneksi internet lalu muat ulang halaman."
  };
  function msg(e) {
    var c = e && (e.code || e.message);
    return ERR[c] || "Terjadi kesalahan (" + (c || "tidak diketahui") + "). Coba lagi.";
  }

  // ---------- Muat Firebase SDK (compat) ----------
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"), t = setTimeout(function () { rej({ code: "sdk" }); }, 15000);
      s.src = src; s.async = false;
      s.onload = function () { clearTimeout(t); res(); };
      s.onerror = function () { clearTimeout(t); rej({ code: "sdk" }); };
      document.head.appendChild(s);
    });
  }
  var sdkP = null;
  function sdk() {
    if (sdkP) return sdkP;
    sdkP = (window.firebase && firebase.auth ? Promise.resolve() :
      loadScript(SDK + "firebase-app-compat.js").then(function () { return loadScript(SDK + "firebase-auth-compat.js"); }))
      .then(function () {
        if (!window.firebase || !window.FUKORIA_FIREBASE) throw { code: "sdk" };
        if (!firebase.apps.length) firebase.initializeApp(window.FUKORIA_FIREBASE);
        var auth = firebase.auth();
        auth.languageCode = "id"; // email verifikasi berbahasa Indonesia
        return auth;
      });
    sdkP.catch(function () { sdkP = null; });
    return sdkP;
  }
  var stateP = null;

  function state() {
    if (!stateP) {
      stateP = sdk().then(function (auth) {

        // Gunakan akun yang sudah tersedia jika sesi telah pulih.
        if (auth.currentUser) return auth.currentUser;

        return new Promise(function (resolve) {
          var settled = false;
          var off = null;
          var timer = null;

          function finish(user) {
            if (settled) return;
            settled = true;

            if (timer) clearTimeout(timer);
            if (typeof off === "function") {
              try { off(); } catch (e) {}
            }

            // Pemeriksaan terakhir sebelum menetapkan status null.
            resolve(user || auth.currentUser || null);
          }

          try {
            off = auth.onAuthStateChanged(function (user) {
              if (user) {
                finish(user);
                return;
              }

              // Observer pertama null belum langsung dianggap Guest.
              // Beri waktu untuk pemulihan sesi Firebase.
              if (!timer) {
                timer = setTimeout(function () {
                  finish(auth.currentUser || null);
                }, 2000);
              }
            }, function () {
              finish(auth.currentUser || null);
            });

            // Tangani akun yang muncul saat observer sedang dipasang.
            if (auth.currentUser) finish(auth.currentUser);

          } catch (e) {
            finish(auth.currentUser || null);
          }
        });
      });

      stateP = stateP.then(function (user) {
        // Jangan menyimpan hasil null selamanya.
        // Pemanggilan berikutnya boleh memeriksa sesi kembali.
        if (!user) stateP = null;
        return user;
      }, function (error) {
        stateP = null;
        throw error;
      });
    }

    return stateP;
  }  // Setelah klik tautan verifikasi, Firebase menampilkan tombol "Lanjutkan" ke alamat ini (domain sudah diizinkan di Firebase).
  // Selalu alamat publik GitHub Pages, supaya juga benar saat dibuka dari aplikasi Android (yang beralamat localhost).
  var CONTINUE_URL = "https://nightfriendr3-web.github.io/Fukoria/halaman/" + LOGIN;
  function actionSettings() { return { url: CONTINUE_URL }; }
  // Pemulihan onboarding: hanya profil final milik UID aktif yang boleh dipercaya.
  function hasCompletedProfile() {
    try {
      var uid = currentUid();
      if (!uid || ls("fk_data_owner_uid") !== uid) return false;

      var p = JSON.parse(ls("fk_profile") || "null");
      if (!p || typeof p !== "object" || Array.isArray(p)) return false;

      return Number(p.completedAt) > 0 &&
        Number(p.schemaVersion) >= 2 &&
        !!(p.identity && typeof p.identity.nickname === "string" &&
           p.identity.nickname.trim()) &&
        typeof p.activityStatus === "string" &&
        p.activityStatus.trim().length > 0;
    } catch (e) {
      return false;
    }
  }

  function isOnboarded() {
    var uid = currentUid();
    if (!uid) return false;

    if (ls("fk_onb_" + uid) === "1") return true;

    if (hasCompletedProfile()) {
      lsSet("fk_onb_" + uid, "1");
      return true;
    }

    return false;
  }

  function nextPage() {
    return isOnboarded() ? HOME : ONBOARD;
  }
  function currentUid() { try { return firebase.auth().currentUser && firebase.auth().currentUser.uid; } catch (e) { return null; } }
  function go(f) { location.replace(f); return new Promise(function () {}); } // halaman berpindah; tidak pernah selesai

  // ---------- API ----------
  var API = {
    msg: msg, isGuest: isGuest, LOGIN: LOGIN, VERIFY: VERIFY, HOME: HOME, ONBOARD: ONBOARD, COOLDOWN: COOLDOWN,
    signUp: function (name, email, pw) {
      if (isGuest()) { lsSet("fk_guest_data", "1"); lsSet("fk_guest_data_session", ls("fk_guest_session") || ""); }
      return sdk().then(function (auth) {
        return auth.createUserWithEmailAndPassword(email, pw).then(function (cred) {
          var u = cred.user; lsDel("fk_guest");
          return u.updateProfile({ displayName: name }).catch(function () {}).then(function () {
            return u.sendEmailVerification(actionSettings()).then(
              function () { lsSet("fk_resend_at", String(Date.now())); return { user: u, sent: true }; },
              function (e) { return { user: u, sent: false, error: e }; });
          });
        });
      });
    },
    signIn: function (email, pw) {
      if (isGuest()) { lsSet("fk_guest_data", "1"); lsSet("fk_guest_data_session", ls("fk_guest_session") || ""); }
      return sdk().then(function (auth) {
        return auth.signInWithEmailAndPassword(email, pw);
      }).then(function (cred) {
        lsDel("fk_guest");
        return cred.user.reload().then(function () { return firebase.auth().currentUser; });
      });
    },
    google: function () {
      if (isGuest()) { lsSet("fk_guest_data", "1"); lsSet("fk_guest_data_session", ls("fk_guest_session") || ""); }
      return sdk().then(function (auth) { return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); })
        .then(function (cred) { lsDel("fk_guest"); return cred.user; });
    },
    resend: function () { // kirim ulang email verifikasi (dengan jeda)
      var left = COOLDOWN - (Date.now() - (+ls("fk_resend_at") || 0)) / 1000;
      if (left > 0) return Promise.reject({ code: "cooldown", left: Math.ceil(left) });
      return sdk().then(function (auth) {
        var u = auth.currentUser; if (!u) throw { code: "auth/user-not-found" };
        return u.sendEmailVerification(actionSettings()).then(function () { lsSet("fk_resend_at", String(Date.now())); });
      });
    },
    resendLeft: function () { return Math.max(0, Math.ceil(COOLDOWN - (Date.now() - (+ls("fk_resend_at") || 0)) / 1000)); },
    refresh: function () { // cek status emailVerified langsung dari Firebase
      return sdk().then(function (auth) {
        var u = auth.currentUser; if (!u) throw { code: "auth/user-not-found" };
        return u.reload().then(function () { return u.getIdToken(true); }).then(function () { return auth.currentUser.emailVerified === true; });
      });
    },
    updateName: function (name) {
      var u = firebase.auth().currentUser;
      name = String(name || "").trim().slice(0, 60);
      return u.updateProfile({ displayName: name }).then(function () {
        if (window.FukoriaData && window.FukoriaData.updateProfile) {
          return window.FukoriaData.updateProfile({ displayName: name }).catch(function (err) {
            console.warn("Nama tersimpan di Firebase Auth; pembaruan dokumen profil akan dicoba saat sinkronisasi pulih:", err);
          }).then(function () { return u; });
        }
        return u;
      });
    },
    changePassword: function (oldPw, newPw) {
      var auth = firebase.auth(), u = auth.currentUser;
      return u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, oldPw)).then(function () { return u.updatePassword(newPw); });
    },
    startGuest: function () { // mode tamu: BUKAN akun Firebase
      return sdk().then(function (a) { return a.signOut(); }, function () {}).then(function () {
        lsSet("fk_guest", "1");
        if (!ls("fk_guest_session")) lsSet("fk_guest_session", "g_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10));
      });
    },
    signOut: function () {
      lsDel("fk_guest"); lsDel("fk_resend_at");
      return sdk().then(function (a) { return a.signOut(); }, function () {}).then(function () { return go(LOGIN); });
    },
    setOnboarded: function (v) { lsSet("fk_onb_" + (currentUid() || "x"), v ? "1" : "0"); },
    isOnboarded: isOnboarded,
    next: nextPage
  };

  // ---------- Penjaga halaman ----------
  function reveal() { document.documentElement.classList.remove("fk-wait"); }
  function flash(type, text) { try { sessionStorage.setItem("fk_vmsg", JSON.stringify({ type: type, text: text })); } catch (e) {} }

  API.ready = !inApp ? Promise.resolve({ kind: "none", user: null }) : (function () {
    var needApp = !PUBLIC[page];
    // Preview katalog layar: hanya melewati guard antarmuka.
    var fromScreenList = /(?:^|\/)daftar-layar\.html(?:$|[?#])/i.test(document.referrer || "");
    if (fromScreenList && needApp) { try { sessionStorage.setItem("fk_screen_preview", "1"); } catch (e) {} }
    var previewMode = fromScreenList;
    try { previewMode = previewMode || sessionStorage.getItem("fk_screen_preview") === "1"; } catch (e) {}
    if (previewMode && needApp) {
      // Preview tetap melewati guard, tetapi jangan menyamarkan akun Firebase.
      return state().then(function (user) {
        reveal();

        if (user && user.emailVerified) {
          // Akun terverifikasi ditemukan: keluar dari mode preview lama.
          try { sessionStorage.removeItem("fk_screen_preview"); } catch (e) {}
          return { kind: "user", user: user };
        }

        // Tidak ada akun terverifikasi: preview tetap dapat digunakan sebagai tamu.
        return { kind: "guest", user: null };
      }, function () {
        // Firebase gagal dimuat: jangan mematikan akses katalog preview.
        reveal();
        return { kind: "guest", user: null };
      });
    }
    // Tamu: boleh ke halaman aplikasi tanpa Firebase (tetap BUKAN akun terverifikasi)
    if (isGuest() && needApp) { reveal(); return Promise.resolve({ kind: "guest", user: null }); }
    return state().then(function (user) {
      var chain = Promise.resolve(user);
      var rl = false; try { rl = sessionStorage.getItem("fk_rl") === "1"; } catch (e) {}
      if (user && (!user.emailVerified || !rl)) { // segarkan status; pastikan akun belum dihapus/dinonaktifkan
        chain = user.reload().then(function () { try { sessionStorage.setItem("fk_rl", "1"); } catch (e) {} return firebase.auth().currentUser; }, function (e) {
          var c = e && e.code;
          if (c === "auth/user-token-expired" || c === "auth/user-not-found" || c === "auth/user-disabled" || c === "auth/invalid-user-token") return firebase.auth().signOut().then(function () { return null; });
          return user; // gangguan jaringan: pakai data tersimpan
        });
      }
      return chain;
    }).then(function (user) {
      var verified = !!(user && user.emailVerified);
      if (needApp) {
        if (verified) {
          if (page === 20 && isOnboarded()) return go(HOME);
          reveal();
          return { kind: "user", user: user };
        }
        if (user) { flash("info", "Email kamu belum diverifikasi. Buka email dari Firebase dan klik tautan verifikasi."); return go(VERIFY); }
        return go(LOGIN);
      }
      if (page === 19) {
        // Login yang dibuka secara sengaja harus tetap terlihat.
        // Jangan alihkan akun aktif secara otomatis dari halaman Login.
        reveal();
        return { kind: verified ? "user" : "none", user: user };
      }
      if (page === 28) {
        if (verified) return go(isOnboarded() ? HOME : ONBOARD);
        reveal();
        return { kind: "none", user: user };
      }
      if (page === 29) { if (verified) return go(isOnboarded() ? HOME : ONBOARD); if (!user) return go(LOGIN); reveal(); return { kind: "pending", user: user }; }
      reveal(); return { kind: "none", user: user };
    }, function (e) { // Firebase tidak bisa dimuat: tolak akses (fail closed)
      if (needApp) { flash("err", msg(e)); return go(LOGIN); }
      reveal(); return { kind: "none", user: null, error: e };
    });
  })();

  window.FukoriaAuth = API;
})();
