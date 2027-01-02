// Service Worker - Silent Background Update + Periodic Background Sync
const CACHE_NAME = 'bahr-asela-v7';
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

async function silentRefreshCache() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const req = new Request('./index.html', { cache: 'no-store' });
    const resp = await fetch(req);
    if (resp && resp.ok) {
      await cache.put('./index.html', resp.clone());
      await cache.put('./', resp.clone());
    }
  } catch (e) {}
}

// Background update even when the app is closed (supported on installed Android PWAs)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'bahr-bg-update') {
    event.waitUntil(silentRefreshCache());
  }
});

// Stale-While-Revalidate: opens instantly from cache, updates silently in background without reloading
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      const networkPromise = fetch(req).then((resp) => {
        if (resp && resp.ok) cache.put(req, resp.clone());
        return resp;
      }).catch(() => null);

      return cached || (await networkPromise) || caches.match('./index.html');
    })
  );
});
