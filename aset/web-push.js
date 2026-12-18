(function () {
  "use strict";

  var API = "https://fukoria-storage-api.nightfriendr.workers.dev";
  var data = window.FukoriaData;
  var auth = window.firebase && firebase.auth ? firebase.auth() : null;

  var heading = document.querySelector("h1");
  if (!heading || !/Notifikasi/i.test(heading.textContent)) return;

  var articles = Array.from(document.querySelectorAll("article"));
  var master = articles[0] && articles[0].querySelector('input[type="checkbox"]');
  var channelArticle = articles[1];
  var channels = channelArticle
    ? Array.from(channelArticle.querySelectorAll('input[type="checkbox"]')) : [];

  var allChecks = Array.from(document.querySelectorAll('input[type="checkbox"]'));
  var dailyArticle = articles.find(function (a) {
    var title = a.querySelector("h2");
    return title && /Check-in Harian/i.test(title.textContent);
  });

  var daily = dailyArticle
    ? dailyArticle.querySelector('input[type="checkbox"]')
    : null;

  var times = Array.from(document.querySelectorAll('input[type="time"]'));
  var quietArticle = articles.find(function (a) {
    return /Jam Tenang/i.test(a.textContent);
  });
  var quietTimes = quietArticle
    ? Array.from(quietArticle.querySelectorAll('input[type="time"]')) : [];

  var checkinTime = times.find(function (x) {
    return !quietTimes.includes(x);
  });

  var testButton = Array.from(document.querySelectorAll("button")).find(function (b) {
    return /Uji Notifikasi/i.test(b.textContent);
  });

  if (!master || !channels.length || !testButton) {
    console.warn("Fukoria Web Push: kontrol halaman tidak lengkap.");
    return;
  }

  var status = document.createElement("p");
  status.setAttribute("role", "status");
  status.style.cssText = "font-size:13px;margin-top:10px;min-height:20px";
  testButton.parentNode.appendChild(status);

  function say(message, error) {
    status.textContent = message;
    status.style.color = error ? "#dc6b6b" : "inherit";
  }

  function loadSettings() {
    var value = data && data.load ? data.load("settings", {}) : {};
    return value && typeof value === "object" ? value : {};
  }

  function getPrefs() {
    return {
      enabled: !!master.checked,
      webPush: !!channels[0].checked,
      dailyCheckin: daily ? !!daily.checked : true,
      checkinTime: checkinTime ? checkinTime.value : "08:30",
      quietStart: quietTimes[0] ? quietTimes[0].value : "22:00",
      quietEnd: quietTimes[1] ? quietTimes[1].value : "06:00"
    };
  }

  function savePrefs() {
    if (!data || !data.save) return;
    var settings = loadSettings();
    settings.notifications = Object.assign({}, settings.notifications || {}, getPrefs()); /* FK_NOTIF_MERGE_V1 */
    data.save("settings", settings);
  }

  function getToken() {
    var user = auth && auth.currentUser;
    if (!user || user.emailVerified !== true) {
      return Promise.reject(new Error("Login dengan akun Firebase terverifikasi diperlukan."));
    }
    return user.getIdToken();
  }

  function request(path, method, body) {
    return getToken().then(function (idToken) {
      return fetch(API + path, {
        method: method || "GET",
        headers: {
          "Authorization": "Bearer " + idToken,
          "Content-Type": "application/json"
        },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (result) {
        if (!response.ok) {
          throw new Error(result.error || "Push API gagal (" + response.status + ").");
        }
        return result;
      });
    });
  }

  function decodeKey(value) {
    var padding = "=".repeat((4 - value.length % 4) % 4);
    var raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") + padding);
    return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
  }

  function removeSubscription() {
    if (!("serviceWorker" in navigator)) return Promise.resolve();

    return navigator.serviceWorker.ready.then(function (registration) {
      return registration.pushManager.getSubscription().then(function (subscription) {
        if (!subscription) return;
        var endpoint = subscription.endpoint;

        return request("/v1/push/subscriptions", "DELETE", {
          endpoint: endpoint
        }).catch(function () {}).then(function () {
          return subscription.unsubscribe();
        });
      });
    });
  }

  function syncSubscription() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      return Promise.reject(new Error("Browser ini belum mendukung Web Push."));
    }

    return request("/v1/push/config").then(function (config) {
      if (!config.configured || !config.publicKey) {
        throw new Error("VAPID belum dikonfigurasi pada Worker.");
      }

      return navigator.serviceWorker.ready.then(function (registration) {
        return registration.pushManager.getSubscription().then(function (existing) {
          if (existing) return existing;
          return registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeKey(config.publicKey)
          });
        });
      }).then(function (subscription) {
        return request("/v1/push/subscriptions", "POST", {
          subscription: subscription.toJSON(),
          prefs: getPrefs(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta"
        });
      });
    });
  }

  function enablePush() {
    if (!master.checked || !channels[0].checked) {
      say("Aktifkan notifikasi utama dan Web Push terlebih dahulu.", true);
      return;
    }

    if (!("Notification" in window)) {
      say("Browser tidak mendukung notifikasi.", true);
      return;
    }

    Notification.requestPermission().then(function (permission) {
      if (permission !== "granted") {
        throw new Error("Izin notifikasi belum diberikan.");
      }
      return syncSubscription();
    }).then(function () {
      savePrefs();
      say("Web Push aktif pada perangkat ini.");
    }).catch(function (error) {
      say(error.message || "Gagal mengaktifkan Web Push.", true);
    });
  }

  master.addEventListener("change", function () {
    savePrefs();
    if (master.checked && channels[0].checked) {
      enablePush();
    } else {
      removeSubscription().then(function () {
        say("Notifikasi Web Push dinonaktifkan pada perangkat ini.");
      }).catch(function (error) {
        say(error.message, true);
      });
    }
  });

  channels.forEach(function (input, index) {
    input.addEventListener("change", function () {
      savePrefs();

      if (index !== 0) return;

      if (input.checked && master.checked) {
        enablePush();
      } else {
        removeSubscription().then(function () {
          say("Web Push dinonaktifkan pada perangkat ini.");
        }).catch(function (error) {
          say(error.message, true);
        });
      }
    });
  });

  [daily, checkinTime].concat(quietTimes).filter(Boolean).forEach(function (input) {
    input.addEventListener("change", function () {
      savePrefs();
      if (master.checked && channels[0].checked) {
        syncSubscription().catch(function (error) {
          say(error.message, true);
        });
      }
    });
  });

  testButton.addEventListener("click", function (event) {
    event.preventDefault();
    savePrefs();
    say("Mengirim notifikasi uji...");

    request("/v1/push/test", "POST", {}).then(function (result) {
      if (!result.sent) {
        throw new Error("Belum ada notifikasi yang berhasil dikirim. Periksa subscription dan VAPID.");
      }
      say("Notifikasi uji berhasil dikirim.");
    }).catch(function (error) {
      say(error.message || "Uji notifikasi gagal.", true);
    });
  });

  var saved = loadSettings().notifications;
  if (saved && typeof saved === "object") {
    if (typeof saved.enabled === "boolean") master.checked = saved.enabled;
    if (channels[0] && typeof saved.webPush === "boolean") channels[0].checked = saved.webPush;
    if (daily && typeof saved.dailyCheckin === "boolean") daily.checked = saved.dailyCheckin;
    if (checkinTime && saved.checkinTime) checkinTime.value = saved.checkinTime;
    if (quietTimes[0] && saved.quietStart) quietTimes[0].value = saved.quietStart;
    if (quietTimes[1] && saved.quietEnd) quietTimes[1].value = saved.quietEnd;
  }

  say("Pengaturan notifikasi siap. Izin browser hanya diminta setelah tindakan pengguna.");
})();