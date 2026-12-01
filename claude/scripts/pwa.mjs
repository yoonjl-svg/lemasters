// 웹앱 묶음 만들기: dist/game.html을 홈 화면에 설치할 수 있는 웹앱(PWA)으로 감싼다.
// dist/webapp/  index.html · manifest.webmanifest · sw.js · icon-*.png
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
const head = `
    <meta name="theme-color" content="${THEME}" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Materials" />
    <link rel="manifest" href="manifest.webmanifest" />
    <link rel="icon" type="image/png" href="icon-192.png" />
    <link rel="apple-touch-icon" href="icon-180.png" />`;
html = html.replace(/<title>[^<]*<\/title>/, `<title>${NAME}</title>`).replace('</head>', `${head}\n  </head>`);
// 서비스 워커는 안전한 주소(HTTPS, localhost)에서만 등록된다. 파일로 열면 그냥 건너뛴다.
const reg = `<script>if('serviceWorker' in navigator&&window.isSecureContext&&location.protocol!=='file:'){addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))}</script>`;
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
writeFileSync(join(out, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// 판이 바뀌면 캐시 이름도 바뀌어 새 판을 받는다
const version = createHash('sha1').update(html).digest('hex').slice(0, 10);
const files = ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png'];
const sw = `// 오프라인 실행: 처음 열 때 모두 저장해 두고, 그다음부터는 저장본을 먼저 쓴다 (새 판이 있으면 뒤에서 받아 다음에 연다)
const CACHE = 'materials-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
`;
writeFileSync(join(out, 'sw.js'), sw);

const zip = join(dist, 'materials-webapp.zip');
rmSync(zip, { force: true });
execFileSync('zip', ['-q', '-r', zip, '.'], { cwd: out });
console.log(`webapp/ (${(html.length / 1024).toFixed(0)}KB, 캐시 ${version}), materials-webapp.zip`);
