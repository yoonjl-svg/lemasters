// 웹앱 묶음 만들기: dist/game.html을 홈 화면에 설치할 수 있는 웹앱(PWA)으로 감싼다.
// dist/webapp/  index.html · version.json · manifest.json · sw.js · icon-*.png
// dist/materials-webapp.zip  위 폴더를 압축한 것 (정적 호스팅에 그대로 올린다)
// HTTPS 주소에 올리면 휴대폰에서 '홈 화면에 추가'로 설치되고, 한 번 연 뒤에는 인터넷 없이도 돈다.
//
// 새 판 받기 (2026-12-02 고침)
// 전에는 설치한 앱이 저장본을 먼저 열고 새 판은 뒤에서 받아 두기만 해서, 새 판이 다음 실행 때에야 보였다.
// 홈 화면 앱은 껐다 켜지 않고 이어지기만 하는 일이 많고, githack은 올린 뒤 4~5분 동안 서버마다 옛 판과 새 판을
// 섞어 내준다 (주소에 ?를 붙여도 마찬가지). 그래서 이제는:
// - 앱이 열릴 때와 다른 앱에서 돌아올 때 GitHub에 이 브랜치의 가장 최근 판(webapp/version.json을 바꾼 커밋)을 묻고,
//   그 커밋의 파일을 raw.githubusercontent.com에서 받는다. 커밋을 박은 주소라 옛 판이 섞이지 않는다.
// - 받은 판이 지금 판보다 나중에 만든 것이면 저장본(index.html)을 바꾸고 한 번 새로 연다. 판은 기기에 저장돼 있어 이어서 한다.
// - GitHub에 묻지 못하면 githack의 version.json으로 대신 확인한다 (늦을 수는 있어도 옛 판으로 되돌리지는 않는다).
// - 서비스 워커는 판마다 바뀌지 않는다. 저장본만 쓰고 뒤에서 바꿔 넣지 않는다. 처음 설치할 때만 게임 파일을 받는다.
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

// 이 웹앱이 올라가는 저장소·브랜치·폴더 (githack 주소와 같은 곳). git에서 읽고, 못 읽으면 지금 쓰는 곳으로
const git = (...a) => {
  try {
    return execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};
const repo = /([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git('remote', 'get-url', 'origin'))?.[1] ?? 'yoonjl-svg/lemasters';
const branch = git('rev-parse', '--abbrev-ref', 'HEAD') || 'claude/beautiful-turing-jn0gdb';
const dir = `${git('rev-parse', '--show-prefix') || 'claude/'}webapp`;

let html = readFileSync(join(dist, 'game.html'), 'utf8');
const version = createHash('sha1').update(html).digest('hex').slice(0, 10);
// 판을 만든 때. 내용이 같으면 올려 둔 webapp/의 것을 그대로 써서 커밋할 거리를 만들지 않는다
let built = Date.now();
try {
  const prev = JSON.parse(readFileSync(join(root, 'webapp', 'version.json'), 'utf8'));
  if (prev.v === version && prev.built) built = prev.built;
} catch {}
const builtText = new Date(built).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

const head = `
    <meta name="materials-app" content="${version}" />
    <meta name="materials-built" content="${builtText}" />
    <meta name="materials-updater" content="2" />
    <meta name="theme-color" content="${THEME}" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Materials" />
    <link rel="manifest" href="manifest.json" />
    <link rel="icon" type="image/png" href="icon-192.png" />
    <link rel="apple-touch-icon" href="icon-180.png" />`;
html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${NAME}</title>`).replace('</head>', () => `${head}\n  </head>`);

// 서비스 워커는 안전한 주소(HTTPS, localhost)에서만 등록된다. 파일로 열면 그냥 건너뛴다.
// 새 판 확인은 githack 주소와 대전 서버(Render, /play/)에서만 한다 (로컬 점검 서버에서는 window.__MATERIALS_UPD__로 켠다).
const app = {
  v: version,
  built,
  api: `https://api.github.com/repos/${repo}/commits?sha=${encodeURIComponent(branch)}&path=${encodeURIComponent(`${dir}/version.json`)}&per_page=1`,
  raw: `https://raw.githubusercontent.com/${repo}/{sha}/${dir}/`,
  gap: 30000,
};
const reg = `<script>
(() => {
  const cfg = Object.assign({ on: /(^|\\.)githack\\.com$|\\.onrender\\.com$/.test(location.hostname) }, ${JSON.stringify(app)}, window.__MATERIALS_UPD__ || {});
  const sw = 'serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:';
  const json = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(u); return r.json(); };
  // 새 판으로 다시 연다: 인트로가 나오는 중이면 끝난 뒤에. 다시 열린 뒤에는 인트로를 또 틀지 않게 적어 둔다
  const reopen = async () => {
    try { await window.materialsHold; } catch (_) {}
    try { sessionStorage.setItem('materials-reload', '1'); } catch (_) {}
    location.reload();
  };
  let busy = false;
  let queued = false;
  // 새 판 확인: 'latest' 이미 최신 · 'updating' 바꿔 넣고 새로 연다 · 'busy' 확인하는 중 · 'offline' · 'error'
  // · 'skip' (설치한 웹앱이 아니거나 방금 확인함)
  async function update(force) {
    // 확인이 도는 중에 또 부르면 (다시 열 때의 확인 중에 다른 앱에서 돌아오는 등) 끝난 뒤 한 번 더 본다 (2026-12-08: 그 사이 올라온 새 판을 놓쳤다)
    if (busy) {
      queued = true;
      return 'busy';
    }
    if (!cfg.on || !sw || !navigator.serviceWorker.controller) return 'skip';
    if (!navigator.onLine) return 'offline';
    try {
      const last = Number(localStorage.getItem('materials-upd')) || 0;
      if (!force && Date.now() - last < cfg.gap) return 'skip';
      localStorage.setItem('materials-upd', String(Date.now()));
    } catch (_) {}
    busy = true;
    try {
      let base;
      let ver;
      try {
        const list = await json(cfg.api);
        base = cfg.raw.replace('{sha}', list[0].sha);
        ver = await json(base + 'version.json');
      } catch (_) {
        base = '';
        ver = await json('version.json?t=' + Date.now());
      }
      if (ver.v === cfg.v || !(ver.built > cfg.built)) return 'latest';
      const r = await fetch(base ? base + 'index.html' : 'index.html?t=' + Date.now(), { cache: 'no-store' });
      const text = r.ok ? await r.text() : '';
      if (!text.includes('name="materials-app" content="' + ver.v + '"')) return 'error';
      const names = (await caches.keys()).filter((k) => k === 'materials' || k.startsWith('materials-'));
      if (!names.length) return 'error';
      const page = () => new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      for (const n of names) await (await caches.open(n)).put('index.html', page());
      reopen();
      return 'updating';
    } catch (_) {
      return 'error';
    } finally {
      busy = false;
      if (queued) {
        queued = false;
        setTimeout(() => update(false), 0);
      }
    }
  }
  window.materialsUpdate = update;
  if (!sw) return;
  const had = !!navigator.serviceWorker.controller;
  let again = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had && !again) {
      again = true;
      reopen();
    }
  });
  addEventListener('load', () =>
    navigator.serviceWorker
      .register('sw.js')
      .then((r) => {
        const check = () => {
          r.update().catch(() => {});
          update(false);
        };
        check();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
      })
      .catch(() => {}),
  );
})();
</script>`;
// 맨 끝 </body> 앞에 넣는다: 본문 JS 안에 같은 글자가 있어도 거기에 끼어들지 않게 (2026-12-03)
const bodyEnd = html.lastIndexOf('</body>');
html = html.slice(0, bodyEnd) + `${reg}\n` + html.slice(bodyEnd);
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, 'version.json'), JSON.stringify({ v: version, built }) + '\n');

// 인트로 영상: 게임 파일에 넣지 않고 옆에 둔다 (client/intro.ts가 하나만 골라 받아 기기에 저장한다)
for (const f of ['ember-60.mp4', 'ember-120.mp4']) copyFileSync(join(root, 'assets/intro', f), join(out, f));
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

// 서비스 워커 (판마다 바뀌지 않는다)
// - 처음 설치할 때 파일을 받아 저장한다. 게임 파일은 새 판 확인이 들어 있는 판(materials-updater)만 받는다:
//   githack이 아직 옛 판을 주면 설치를 멈추고 지금 쓰던 것을 그대로 둔다 (옛 판에는 새 판 확인이 없어 거기 갇힌다).
// - 열 때는 저장본만 쓴다. 저장본은 페이지의 새 판 확인만 바꾼다.
// - CDN이 내미는 안내 화면 같은 다른 HTML은 저장하지 않는다.
const files = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-180.png'];
const sw = `const CACHE = 'materials';
const FILES = ${JSON.stringify(files)};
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
`;
writeFileSync(join(out, 'sw.js'), sw);

const zip = join(dist, 'materials-webapp.zip');
rmSync(zip, { force: true });
execFileSync('zip', ['-q', '-r', zip, '.'], { cwd: out });
console.log(`webapp/ (${(html.length / 1024).toFixed(0)}KB, 판 ${version}, ${builtText}, 새 판 확인: ${repo} ${branch} ${dir}), materials-webapp.zip`);
