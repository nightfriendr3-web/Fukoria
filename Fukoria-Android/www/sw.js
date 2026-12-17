// Fukoria service worker v20261215: file aplikasi SELALU divalidasi ulang ke server; cache hanya untuk offline.
var CACHE = "fukoria-v20261215";
var CDN = /^(cdn\.tailwindcss\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com)$/; // aset statis (dicache untuk offline, seperti SW lama)
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || !/^https?:/.test(r.url)) return;
  var u = new URL(r.url), same = u.origin === self.location.origin;
  if (!same && !(u.protocol === "https:" && CDN.test(u.hostname) && (u.hostname !== "www.gstatic.com" || u.pathname.indexOf("/firebasejs/") === 0))) return; // Firebase, Worker, API: tidak disentuh
  var req = same ? (r.mode === "navigate" ? new Request(r.url, { cache: "no-cache", credentials: "same-origin" }) : new Request(r, { cache: "no-cache" })) : r;
  e.respondWith(fetch(req).then(function (res) {
    if (res && (res.ok || res.type === "opaque")) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, copy); }).catch(function () {}); }
    return res;
  }).catch(function () {
    return caches.match(r).then(function (x) { return x || (r.mode === "navigate" ? caches.match("index.html") : undefined) || Response.error(); });
  }));
});
