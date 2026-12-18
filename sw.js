// Fukoria service worker v20261215: SELALU minta versi terbaru dari server (revalidasi), cache hanya untuk offline.
var CACHE = "fukoria-v20261215";
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || !/^https?:/.test(r.url)) return;
  if (new URL(r.url).origin !== self.location.origin) return; // CDN/Firebase: biarkan browser
  var fresh = r.mode === "navigate" ? new Request(r.url, { cache: "no-cache", credentials: "same-origin" }) : new Request(r, { cache: "no-cache" });
  e.respondWith(fetch(fresh).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, copy); }).catch(function () {}); }
    return res;
  }).catch(function () {
    return caches.match(r).then(function (x) { return x || caches.match("index.html"); });
  }));
});

// FUKORIA_WEB_PUSH_HANDLER
self.addEventListener("push", function (event) {
  event.waitUntil((async function () {
    var payload = {};

    try {
      payload = event.data ? event.data.json() : {};
    } catch (_) {}

    await self.registration.showNotification(
      payload.title || "Fukoria",
      {
        body: payload.body || "Ada pengingat dari Fukoria.",
        data: { url: payload.url || "app.html" },
        tag: "fukoria-push"
      }
    );
  })());
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();

  event.waitUntil((async function () {
    var target = new URL(
      event.notification.data && event.notification.data.url
        ? event.notification.data.url
        : "app.html",
      self.registration.scope
    );

    if (target.origin !== self.location.origin) return;

    var windows = await clients.matchAll({
      type: "window",
      includeUncontrolled: true
    });

    for (var i = 0; i < windows.length; i++) {
      if (new URL(windows[i].url).origin === target.origin &&
          "focus" in windows[i]) {
        await windows[i].navigate(target.href);
        return windows[i].focus();
      }
    }

    return clients.openWindow(target.href);
  })());
});