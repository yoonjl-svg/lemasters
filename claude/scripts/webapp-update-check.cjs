// 웹앱 새 판 받기 점검: 로컬 서버가 githack처럼 '같은 주소는 옛 판, 처음 보는 주소(?붙은)는 새 판'을 내줄 때
//  설치한 앱이 다시 열거나 돌아올 때 새 판으로 바뀌는지, 인터넷 없이 열리는지, 새 판을 못 받으면 옛 판을 지키는지
// 사용: npm run build && node scripts/webapp-update-check.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'dist', 'webapp');
const v1 = /name="materials-app" content="([^"]+)"/.exec(fs.readFileSync(src + '/index.html', 'utf8'))[1];
const files = {};
function makeVer(tag) {
  const out = {};
  for (const f of fs.readdirSync(src)) {
    let b = fs.readFileSync(path.join(src, f));
    if (/\.(html|js)$/.test(f) && tag !== v1) b = Buffer.from(b.toString('utf8').split(v1).join(tag));
    out[f] = b;
  }
  return out;
}
const vers = { [v1]: makeVer(v1), aaaaaaaaaa: makeVer('aaaaaaaaaa'), bbbbbbbbbb: makeVer('bbbbbbbbbb') };
let fresh = v1, stale = v1, staleQuery = false;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const [p, q] = req.url.split('?');
  const f = (p === '/' ? 'index.html' : p.slice(1));
  const ver = q && !staleQuery ? fresh : stale;
  const b = vers[ver][f];
  if (!b) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  res.end(b);
});
const ver = (pg) => pg.evaluate(() => document.querySelector('meta[name="materials-app"]')?.content);
async function waitVer(pg, want, ms = 8000) {
  const t = Date.now();
  for (;;) {
    try { if ((await ver(pg)) === want) return true; } catch (_) {}
    if (Date.now() - t > ms) return false;
    await new Promise((r) => setTimeout(r, 200));
  }
}
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://localhost:${server.address().port}/index.html`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 } });
  const pg = await ctx.newPage();
  const out = [];
  await pg.goto(url);
  await pg.evaluate(() => navigator.serviceWorker.ready);
  await pg.reload();
  out.push(['처음 설치', await ver(pg) === v1]);

  // 새 판 A를 올렸다. 같은 주소는 아직 옛 판(CDN), ?붙은 주소만 새 판
  fresh = 'aaaaaaaaaa';
  await pg.reload(); // 앱을 다시 연다
  out.push(['다시 열면 바로 A로 바뀜', await waitVer(pg, 'aaaaaaaaaa')]);

  // 새 판 B. 이번엔 앱을 닫지 않고 다른 앱에 갔다 돌아온다 (visibilitychange)
  fresh = 'bbbbbbbbbb';
  await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  out.push(['돌아오면 B로 바뀜', await waitVer(pg, 'bbbbbbbbbb')]);

  // 인터넷 없이 다시 열기
  await ctx.setOffline(true);
  await pg.reload();
  out.push(['인터넷 없이 B가 열림', await ver(pg) === 'bbbbbbbbbb']);
  await ctx.setOffline(false);

  // 새 판 C를 알렸지만 CDN이 ?붙은 주소까지 옛 판을 주면: 설치를 멈추고 B를 지킨다
  vers.cccccccccc = makeVer('cccccccccc');
  fresh = 'cccccccccc'; staleQuery = true; stale = 'bbbbbbbbbb';
  // sw.js만 새 것으로 (index는 옛 B)
  const swC = vers.cccccccccc['sw.js'];
  vers.bbbbbbbbbb = { ...vers.bbbbbbbbbb, 'sw.js': swC };
  await pg.reload();
  await new Promise((r) => setTimeout(r, 2500));
  out.push(['새 판 파일을 못 받으면 B 유지', await ver(pg) === 'bbbbbbbbbb']);
  await ctx.setOffline(true);
  await pg.reload();
  out.push(['그 뒤에도 인터넷 없이 열림', await ver(pg) === 'bbbbbbbbbb']);
  for (const [k, v] of out) console.log(v ? 'ok  ' : 'FAIL', k);
  if (out.some(([, v]) => !v)) process.exitCode = 1;
  await b.close();
  server.close();
})();
