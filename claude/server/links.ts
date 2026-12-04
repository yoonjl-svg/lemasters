// 초대 링크 안내 페이지와 앱 연결 파일 (2026-12-04, docs/pvp.md '링크를 누르면 앱이 열리게').
// 초대 링크: https://<서버>/m/<코드>
//  - iOS 앱이 깔려 있고 유니버설 링크가 켜져 있으면(APPLE_TEAM_ID) iOS가 이 주소를 앱으로 바로 연다 (페이지는 안 뜬다).
//  - 아니면 이 페이지가 뜬다. APP_LIVE=1이면 '앱에서 열기'(materials://join/<코드>)와 '웹에서 하기' 두 단추,
//    아니면 바로 웹 게임으로 넘긴다 (앱이 나오기 전).
//  - 메신저 미리보기(아이메시지·카카오톡)는 이 페이지의 og 태그를 읽는다.
// 웹 게임: 이 서버가 /play/에서 저장소의 webapp/ 폴더를 그대로 내준다 (2026-12-04: githack이 처음 여는 사람에게
//   광고 붙은 'One more step' 중간 페이지를 보여 초대받은 친구가 막혔다).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const APP_BUNDLE_ID = 'io.github.yoonjlsvg.materials';
export const APP_SCHEME = 'materials';
const WEB_DEFAULT = '/play/index.html';
/** /play/에서 내주는 파일 (이것만) */
const PLAY_FILES: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'manifest.json': 'application/manifest+json',
  'sw.js': 'text/javascript; charset=utf-8',
  'version.json': 'application/json',
  'icon-512.png': 'image/png',
  'icon-192.png': 'image/png',
  'icon-180.png': 'image/png',
};

export interface LinkEnv {
  /** 웹 게임 주소 (초대 코드는 #m=로 붙인다). 기본은 이 서버의 /play/ */
  web: string;
  /** /play/로 내줄 웹앱 폴더 (저장소의 claude/webapp) */
  webDir: string;
  /** iOS 앱이 나왔나: '앱에서 열기' 단추를 보인다 */
  appLive: boolean;
  /** 애플 개발자 팀 ID: 있으면 유니버설 링크 파일을 내준다 */
  teamId: string;
}

export const linkEnv = (env: Record<string, string | undefined>): LinkEnv => ({
  web: env.WEB_URL || WEB_DEFAULT,
  webDir: env.WEB_DIR || join(process.cwd(), 'webapp'),
  appLive: env.APP_LIVE === '1',
  teamId: env.APPLE_TEAM_ID || '',
});

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface Reply {
  status: number;
  type: string;
  body: string | Buffer;
  /** 덧붙일 응답 머리 */
  headers?: Record<string, string>;
}

/** 경로 하나를 처리한다. 맡지 않는 경로면 null. origin은 이 서버의 바깥 주소 (미리보기 그림 주소에 쓴다) */
export function linkRoute(path: string, e: LinkEnv, origin = ''): Reply | null {
  if (path === '/play') return { status: 301, type: 'text/plain', body: '', headers: { location: '/play/' } };
  const pf = /^\/play\/([\w.-]*)$/.exec(path);
  if (pf) {
    const name = pf[1] || 'index.html';
    const type = PLAY_FILES[name];
    if (!type) return { status: 404, type: 'text/plain', body: '' };
    try {
      // 판이 바뀌면 같은 주소의 내용이 바뀐다: 게임 파일은 늘 새로 묻게 하고, 그림만 하루 둔다
      const cache = name.endsWith('.png') ? 'public, max-age=86400' : 'no-cache';
      return { status: 200, type, body: readFileSync(join(e.webDir, name)), headers: { 'cache-control': cache } };
    } catch {
      return { status: 404, type: 'text/plain', body: '' };
    }
  }
  if (path === '/.well-known/apple-app-site-association' || path === '/apple-app-site-association') {
    if (!e.teamId) return { status: 404, type: 'text/plain', body: '' };
    const body = { applinks: { details: [{ appIDs: [`${e.teamId}.${APP_BUNDLE_ID}`], components: [{ '/': '/m/*', comment: '친구 대전 초대' }] }] } };
    return { status: 200, type: 'application/json', body: JSON.stringify(body) };
  }
  const m = /^\/m\/([A-Za-z0-9]{4,8})\/?$/.exec(path);
  if (!m) return null;
  const code = m[1].toUpperCase();
  return { status: 200, type: 'text/html; charset=utf-8', body: invitePage(code, e, origin) };
}

function invitePage(code: string, e: LinkEnv, origin: string): string {
  const web = `${e.web}#m=${code}`;
  const install = e.web.replace(/[^/]*$/, '');
  const app = `${APP_SCHEME}://join/${code}`;
  const icon = (e.web.startsWith('/') ? origin : '') + e.web.replace(/[^/]*$/, 'icon-512.png');
  const title = 'Materials · 친구 대전 초대';
  const desc = `초대 코드 ${code} · 링크는 15분 동안 한 번 쓸 수 있습니다.`;
  // 웹(Safari)에서는 화면이 깨져 앱으로 하게 한다 (만든 사람 2026-12-04: "웹으로 하면 화면이 많이 깨져. 앱 구동은 필수야").
  // iOS 앱이 나오기 전: 코드를 복사해 홈 화면 앱에서 붙여넣는다. 나온 뒤(APP_LIVE): '앱에서 열기'가 앞.
  const copyText = `Materials 초대 코드 ${code}`;
  const steps = e.appLive
    ? `<a class="btn app" href="${esc(app)}">앱에서 열기</a>
<p class="hint">앱이 없으면 App Store(TestFlight)에서 Materials를 받은 뒤 다시 이 링크를 누르세요.</p>`
    : `<button class="btn app" id="copy" type="button">코드 복사</button>
<ol class="steps">
<li><b>앱이 있으면</b> 홈 화면의 <b>Materials</b>를 열고 <b>Battle</b> → 들어가기의 <b>붙여넣기</b>.</li>
<li><b>앱이 없으면</b> 아래 <b>앱 설치하기</b> → Safari 아래쪽 <b>공유</b> 단추 → <b>홈 화면에 추가</b>. 그다음 홈 화면의 Materials에서 <b>Battle</b> → <b>붙여넣기</b>.</li>
</ol>
<a class="btn web" href="${esc(install)}">앱 설치하기</a>`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(icon)}"><meta property="og:type" content="website">
<meta name="theme-color" content="#1b120b">
<style>
html,body{margin:0;min-height:100%;background:#0b0704;color:#f1e5c8;font:16px/1.5 -apple-system,'Apple SD Gothic Neo',sans-serif}
main{min-height:100vh;display:grid;place-items:center;padding:24px 16px;box-sizing:border-box;text-align:center;
 background:radial-gradient(circle at 50% 30%,rgba(255,190,110,.12),transparent 60%),linear-gradient(#2b1c11,#170f08)}
.box{max-width:380px;width:100%}
img{width:88px;height:88px;border-radius:22%;box-shadow:0 8px 20px rgba(0,0,0,.5)}
h1{margin:14px 0 4px;font:400 30px/1.1 Georgia,serif;letter-spacing:.12em;color:#e9cf8a}
p{margin:6px 0;color:#d6c39c}
b.code{display:inline-block;margin-top:2px;font:600 30px/1.1 Georgia,serif;letter-spacing:.22em;color:#f6e6c2;user-select:all;-webkit-user-select:all}
.btn{display:block;width:100%;box-sizing:border-box;margin:14px 0 0;padding:15px 12px;border:0;border-radius:999px;text-decoration:none;font:700 17px/1.2 inherit;cursor:pointer}
.app{color:#f6e6c2;background:radial-gradient(circle at 40% 32%,#4f73a3,#2c4c78 52%,#16294a);box-shadow:0 0 0 2px #c9a453}
.web{color:#d6c39c;background:transparent;border:1px solid #8d6a2b}
.steps{margin:16px 0 0;padding:0 0 0 1.3em;text-align:left;color:#d6c39c;font-size:15px}
.steps li{margin:8px 0}.steps b{color:#f1e5c8}
.hint{font-size:14px}
a.plain{display:inline-block;margin-top:18px;color:#8f7a5a;font-size:13px}
</style></head><body><main><div class="box">
<img src="${esc(icon)}" alt="">
<h1>MATERIALS</h1>
<p>친구가 대전에 초대했습니다</p>
<p>초대 코드<br><b class="code">${esc(code)}</b></p>
${steps}
<a class="plain" href="${esc(web)}">웹에서 그냥 하기 (화면이 작게 보일 수 있습니다)</a>
</div></main>
<script>
(function () {
  var b = document.getElementById('copy');
  if (!b) return;
  var text = ${JSON.stringify(copyText)} + ' ' + location.href;
  b.addEventListener('click', function () {
    var done = function () { b.textContent = '복사했습니다 · 이제 홈 화면의 Materials를 여세요'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (_) { b.textContent = '코드를 길게 눌러 복사하세요'; }
      document.body.removeChild(t);
    }
  });
})();
</script></body></html>`;
}
