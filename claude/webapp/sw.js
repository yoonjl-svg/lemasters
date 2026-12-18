const CACHE = 'materials';
const FILES = ["index.html","manifest.json","icon-192.png","icon-512.png","icon-180.png"];
async function good(r) {
  if (!r || !r.ok) return false;
  if (!(r.headers.get('content-type') || '').includes('text/html')) return true;
  return (await r.clone().text()).includes('name="materials-updater"');
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map(async (f) => {
    if (await c.match(f)) return;
    try {
      const r = await fetch(f + '?t=' + Date.now(), { cache: 'reload' });
      if (await good(r)) return c.put(f, r);
    } catch (_) {}
    if (f === 'index.html') throw new Error('게임 파일을 받지 못했다');
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // 지난 판의 이 앱 캐시(materials-…)만 지운다. 같은 주소(github.io)를 쓰는 다른 웹앱의 캐시는 건드리지 않는다 (2026-12-18 외부 리뷰 C03)
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k.startsWith('materials-')).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 저장해 둔 파일과 화면 열기만 맡는다. 새 판 확인이 붙이는 ?t= 요청과 다른 파일은 그대로 인터넷으로 보낸다
  const nav = e.request.mode === 'navigate';
  const name = u.pathname.split('/').pop();
  if (!nav && (u.search || !FILES.includes(name))) return;
  const key = nav ? 'index.html' : name;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(key);
    if (hit) return hit;
    const r = await fetch(e.request);
    if (await good(r)) await c.put(key, r.clone());
    return r;
  }));
});
