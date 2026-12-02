const VERSION = 'df4ea9ca63';
const CACHE = 'materials-' + VERSION;
const FILES = ["index.html","manifest.json","icon-192.png","icon-512.png","icon-180.png"];
async function good(r, exact) {
  if (!r || !r.ok) return false;
  if (!(r.headers.get('content-type') || '').includes('text/html')) return true;
  const t = await r.clone().text();
  return exact ? t.includes('name="materials-app" content="' + VERSION + '"') : t.includes('name="materials-app"');
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map(async (f) => {
    try {
      const r = await fetch(f + '?v=' + VERSION, { cache: 'reload' });
      if (await good(r, true)) return c.put(f, r);
    } catch (_) {}
    if (f === 'index.html') throw new Error('새 판을 아직 받지 못했다');
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(key, { ignoreSearch: true });
    if (hit) return hit;
    const r = await fetch(e.request);
    if (await good(r, false)) await c.put(key, r.clone());
    return r;
  }));
});
