// Fukoria service worker v7: bypass local development and always return a Response.
var CACHE = 'fukoria-v10';
self.addEventListener('install', function (event) {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET' || !/^https?:/.test(request.url)) return;

  var url = new URL(request.url);
  // Localhost is used for development: do not intercept it or serve stale cached scripts.
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return;

  event.respondWith(
    fetch(request).then(function (response) {
      if (response && (response.ok || response.type === 'opaque')) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { return cache.put(request, copy); }).catch(function () {});
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (cached) {
        if (cached) return cached;
        var fallbackUrl = new URL('index.html', self.registration.scope).toString();
        return caches.match(fallbackUrl).then(function (home) {
          if (home) return home;
          return new Response('Fukoria sedang offline dan halaman ini belum tersedia di cache.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      }).catch(function () {
        return new Response('Fukoria sedang offline.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });
    })
  );
});

