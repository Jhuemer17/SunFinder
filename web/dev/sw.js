// Service Worker: hält die App-Hülle für offline bereit. Wetter und Ortsliste cacht die App selbst
// (src/data/api.ts). Version und Dateiliste setzt der Build ein.
const CACHE = 'sunfinder-app-__VERSION__';
const FILES = ['__FILES__'];

self.addEventListener('install', event => {
  // "reload" umgeht den HTTP-Cache, sonst könnte eine alte Datei in die neue Version geraten
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('sunfinder-app-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;
  const key = request.mode === 'navigate' ? '/' : url.pathname;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(key)) ?? fetch(request)));
});
