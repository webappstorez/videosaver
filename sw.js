// ZacVideoLoader service worker: lets the page open with no connection.
// The page itself is fetched fresh when online (so updates show up) and served
// from the cache when offline. Videos are NOT stored here — the page keeps
// offline playlist files in IndexedDB.
const CACHE = 'zvl-v1';
const PAGE = './index.html';
const ASSETS = [
  './',
  PAGE,
  'https://cdn.jsdelivr.net/npm/@azure/msal-browser@3/lib/msal-browser.min.js',
];
const ASSET_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One failing file must not stop the install.
    await Promise.all(ASSETS.map(url => cache.add(url).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('zvl-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The page: network first, cache when offline.
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(CACHE)).put(PAGE, res.clone());
        return res;
      } catch {
        return (await caches.match(PAGE)) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // Sign-in library and fonts: cache first.
  if (ASSET_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') (await caches.open(CACHE)).put(req, res.clone());
        return res;
      } catch {
        return Response.error();
      }
    })());
  }
  // Everything else (OneDrive, Microsoft sign-in, the Mac) goes straight to the network.
});
