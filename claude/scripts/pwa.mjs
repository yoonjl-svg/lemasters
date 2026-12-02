// 웹앱 묶음 만들기: dist/game.html을 홈 화면에 설치할 수 있는 웹앱(PWA)으로 감싼다.
// dist/webapp/  index.html · manifest.json · sw.js · icon-*.png
// dist/materials-webapp.zip  위 폴더를 압축한 것 (정적 호스팅에 그대로 올린다)
// HTTPS 주소에 올리면 휴대폰에서 '홈 화면에 추가'로 설치되고, 한 번 연 뒤에는 인터넷 없이도 돈다.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(dist, 'webapp');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const NAME = 'Materials · 머티리얼즈';
const BG = '#0b0704';
const THEME = '#1b120b';

let html = readFileSync(join(dist, 'game.html'), 'utf8');
// 판이 바뀌면 캐시 이름과 서비스 워커 주소가 바뀌어 새 판을 받는다
const version = createHash('sha1').update(html).digest('hex').slice(0, 10);
// 판을 만든 때 (한국 시간). 내용이 같으면 올려 둔 webapp/의 날짜를 그대로 써서 커밋할 거리를 만들지 않는다
let built = new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
try {
  const prev = readFileSync(join(root, 'webapp', 'index.html'), 'utf8');
  if (prev.includes(`name="materials-app" content="${version}"`)) built = /name="materials-built" content="([^"]*)"/.exec(prev)?.[1] ?? built;
} catch {}
const head = `
    <meta name="materials-app" content="${version}" />
    <meta name="materials-built" content="${built}" />
    <meta name="theme-color" content="${THEME}" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Materials" />
    <link rel="manifest" href="manifest.json" />
    <link rel="icon" type="image/png" href="icon-192.png" />
    <link rel="apple-touch-icon" href="icon-180.png" />`;
html = html.replace(/<title>[^<]*<\/title>/, `<title>${NAME}</title>`).replace('</head>', `${head}\n  </head>`);
// 서비스 워커는 안전한 주소(HTTPS, localhost)에서만 등록된다. 파일로 열면 그냥 건너뛴다.
// 새 판의 서비스 워커가 자리를 잡으면 한 번 새로 연다 (판은 기기에 저장돼 있어 이어서 한다).
// 열 때와 앱으로 돌아올 때마다 새 판을 확인한다: 홈 화면 앱은 껐다 켜지 않고 이어지기만 해서 열 때만 보면 놓친다
const reg = `<script>if('serviceWorker' in navigator&&window.isSecureContext&&location.protocol!=='file:'){const had=!!navigator.serviceWorker.controller;let again=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!again){again=true;location.reload()}});addEventListener('load',()=>navigator.serviceWorker.register('sw.js?v=${version}').then((r)=>{const check=()=>r.update().catch(()=>{});check();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check()})}).catch(()=>{}))}</script>`;
html = html.replace('</body>', `${reg}\n</body>`);
writeFileSync(join(out, 'index.html'), html);

for (const s of [512, 192, 180]) copyFileSync(join(root, 'assets/app', `icon-${s}.png`), join(out, `icon-${s}.png`));

const manifest = {
  name: NAME,
  short_name: 'Materials',
  description: '네 재료가 다섯 땅을 두고 다투는 카드 전투',
  lang: 'ko',
  start_url: './index.html',
  scope: './',
  display: 'fullscreen',
  orientation: 'landscape',
  background_color: BG,
  theme_color: THEME,
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));

const files = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-180.png'];
// 오프라인 실행과 새 판 받기 (2026-12-02 고침: 전에는 저장본을 먼저 열고 새 판은 뒤에서 받아 다음 실행 때에야 보였다).
// - 판마다 서비스 워커가 다르다 (캐시 이름 = 판). 새 서비스 워커는 설치할 때 이 판의 파일을 '?v=판'을 붙여 받는다:
//   githack의 CDN은 주소가 같으면 몇 분 동안 옛 판을 내주지만, 처음 보는 주소는 GitHub에서 새로 가져온다.
// - 게임 파일(index.html)이 이 판이 아니거나 못 받으면 설치를 멈춘다. 옛 판이 그대로 남고, 다음 확인 때 다시 받는다.
// - 열 때는 저장본만 쓴다 (뒤에서 바꿔 넣지 않는다). 새 판은 서비스 워커가 바뀔 때 통째로 들어온다.
// - CDN이 내미는 안내 화면 같은 다른 HTML은 저장하지 않는다 (게임 표식 materials-app이 있는 것만).
const sw = `const VERSION = '${version}';
const CACHE = 'materials-' + VERSION;
const FILES = ${JSON.stringify(files)};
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
`;
writeFileSync(join(out, 'sw.js'), sw);

const zip = join(dist, 'materials-webapp.zip');
rmSync(zip, { force: true });
execFileSync('zip', ['-q', '-r', zip, '.'], { cwd: out });
console.log(`webapp/ (${(html.length / 1024).toFixed(0)}KB, 캐시 ${version}), materials-webapp.zip`);
