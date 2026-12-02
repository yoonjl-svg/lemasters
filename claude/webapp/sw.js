const CACHE = 'materials-9ae03de814';
const FILES = ["index.html","manifest.json","icon-192.png","icon-512.png","icon-180.png"];
async function good(r) {
  if (!r || !r.ok) return false;
  if (!(r.headers.get('content-type') || '').includes('text/html')) return true;
  return (await r.clone().text()).includes('name="materials-app"');
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => fetch(f, { cache: 'reload' }).then(async (r) => { if (await good(r)) await c.put(f, r); }).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const nav = e.request.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const key = nav ? 'index.html' : e.request;
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(e.request).then(async (r) => { if (await good(r)) await c.put(key, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
