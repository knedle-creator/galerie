/* Service worker Tabata časovače: vždy nejdřív síť (nejnovější verze),
   uložená kopie jen když není internet. Patří jen ke složce tabata/. */
const CACHE = 'tabata-casovac';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
      if (r && r.ok && !new URL(req.url).search) (await caches.open(CACHE)).put(req, r.clone());
      return r;
    } catch (err) {
      return (await caches.match(req, { ignoreSearch: true })) || Response.error();
    }
  })());
});
