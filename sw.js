// Service Worker v19 — Offline-First + Silent Background Update
const CACHE_NAME = 'bahr-asela-v19';
const CORE_ASSETS = ['./', './index.html', './manifest.json', './icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Cache-First: opens immediately offline; silently updates in background when online
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkUpdate = fetch(req, { cache: 'no-cache' })
        .then((resp) => {
          if (resp && resp.ok) {
            caches.open(CACHE_NAME).then((c) => c.put(req, resp.clone())).catch(() => {});
          }
          return resp;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkUpdate);
        return cached;
      }
      return networkUpdate.then((resp) => resp || caches.match('./index.html'));
    })
  );
});
