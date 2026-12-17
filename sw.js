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
