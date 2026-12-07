// 웹앱 새 판 받기 점검 (2026-12-02)
// 로컬 서버 둘로 githack과 GitHub를 흉내 낸다:
//  - localhost  = githack: 올린 뒤에도 한동안 옛 판을 내줄 수 있다 (stale)
//  - 127.0.0.1  = GitHub: api(가장 최근 커밋)와 raw(커밋을 박은 주소, 늘 정확)
// 점검: 다시 열면 / 돌아오면 새 판으로 바뀌는지, 인터넷 없이 열리는지, GitHub에 못 물어도 옛 판으로 되돌리지 않는지,
//       예전 방식으로 깔린 앱이 새 방식으로 넘어오는지, githack이 옛 게임 파일을 주면 새 서비스 워커가 설치를 미루는지
// 사용: npm run build && node scripts/webapp-update-check.cjs [예전 방식 webapp 폴더]
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'dist', 'webapp');
const load = (d) => Object.fromEntries(fs.readdirSync(d).map((f) => [f, fs.readFileSync(path.join(d, f))]));
const BASE = load(src);
const V1 = JSON.parse(BASE['version.json'].toString());
// 판 이름과 만든 때만 바꾼 가짜 새 판
function makeVer(tag, later) {
  const out = {};
  for (const [f, b] of Object.entries(BASE)) {
    out[f] = /\.(html|json)$/.test(f) ? Buffer.from(b.toString('utf8').split(V1.v).join(tag).split(String(V1.built)).join(String(V1.built + later))) : b;
  }
  return out;
}
const V = { v1: makeVer('1111111111', 0), v2: makeVer('2222222222', 1000), v3: makeVer('3333333333', 2000), v4: makeVer('4444444444', 3000) };
const vOf = (x) => /name="materials-app" content="([^"]+)"/.exec(x['index.html'].toString())[1];

let origin = V.v1; // githack이 내주는 판
let originIndex = null; // githack이 게임 파일만 다른 판을 줄 때
let gh = 'v1'; // GitHub의 가장 최근 판
let apiDown = false;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const site = http.createServer((req, res) => {
  const f = req.url.split('?')[0].slice(1) || 'index.html';
  const b = f === 'index.html' && originIndex ? originIndex : origin[f];
  if (!b) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  res.end(b);
});
const github = http.createServer((req, res) => {
  const cors = { 'access-control-allow-origin': '*' };
  const p = req.url.split('?')[0];
  if (p === '/api') {
    if (apiDown) return res.writeHead(500, cors).end();
    res.writeHead(200, { ...cors, 'content-type': 'application/json' });
    return res.end(JSON.stringify([{ sha: gh }]));
  }
  const m = /^\/raw\/(\w+)\/(.+)$/.exec(p);
  const b = m && V[m[1]]?.[m[2]];
  if (!b) return res.writeHead(404, cors).end();
  res.writeHead(200, { ...cors, 'content-type': 'text/plain; charset=utf-8' });
  res.end(b);
});

const ver = (pg) => pg.evaluate(() => document.querySelector('meta[name="materials-app"]')?.content).catch(() => null);
async function waitVer(pg, want, ms = 8000) {
  const t = Date.now();
  for (;;) {
    if ((await ver(pg)) === want) return true;
    if (Date.now() - t > ms) return false;
    await new Promise((r) => setTimeout(r, 200));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => site.listen(0, '127.0.0.1', r));
  await new Promise((r) => github.listen(0, '127.0.0.1', r));
  const url = `http://localhost:${site.address().port}/index.html`;
  const gb = `http://127.0.0.1:${github.address().port}`;
  const b = await chromium.launch();
  const out = [];
  const newCtx = async () => {
    const ctx = await b.newContext();
    await ctx.addInitScript((g) => {
      window.__MATERIALS_UPD__ = { on: true, api: `${g}/api`, raw: `${g}/raw/{sha}/`, gap: 0 };
    }, gb);
    return ctx;
  };

  // 1) 새 방식으로 처음 깐 앱
  {
    const ctx = await newCtx();
    const pg = await ctx.newPage();
    await pg.goto(url);
    await pg.evaluate(() => navigator.serviceWorker.ready);
    await pg.reload();
    out.push(['처음 설치', (await ver(pg)) === vOf(V.v1)]);

    gh = 'v2'; // 올렸지만 githack은 아직 옛 판
    await pg.reload();
    out.push(['다시 열면 GitHub의 새 판으로 (githack이 옛 판이어도)', await waitVer(pg, vOf(V.v2))]);

    gh = 'v3';
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    out.push(['다른 앱에서 돌아오면 새 판으로', await waitVer(pg, vOf(V.v3))]);

    await ctx.setOffline(true);
    await pg.reload();
    out.push(['인터넷 없이 열림', (await ver(pg)) === vOf(V.v3)]);
    await ctx.setOffline(false);

    apiDown = true; // GitHub에 못 묻고, githack은 옛 판(v1)
    await pg.reload();
    await sleep(2500);
    out.push(['GitHub에 못 물어도 옛 판으로 되돌리지 않음', (await ver(pg)) === vOf(V.v3)]);

    origin = V.v4; // githack이 따라오면 그쪽으로 받는다
    await pg.reload();
    out.push(['GitHub 대신 githack으로 새 판 받기', await waitVer(pg, vOf(V.v4))]);
    apiDown = false;
    gh = 'v4';

    // 다시 열 때 저절로 시작된 확인이 아직 돌고 있으면 'busy'가 온다: 끝날 때까지 기다렸다가 누른다 (2026-12-03, 가끔 실패하던 까닭)
    // 다시 연 직후에는 새 판 확인 기능이 아직 없을 수 있다: 생길 때까지 기다린다 (2026-12-07, 컴퓨터가 바쁠 때 가끔 실패하던 까닭)
    await pg.waitForFunction(() => typeof window.materialsUpdate === 'function', null, { timeout: 30000 });
    let msg = 'busy';
    for (let k = 0; k < 40 && msg === 'busy'; k++) {
      msg = await pg.evaluate(() => window.materialsUpdate(true));
      if (msg === 'busy') await sleep(250);
    }
    out.push(['새 판 확인 단추: 최신이면 latest', msg === 'latest']);
    await ctx.close();
  }

  // 2) 예전 방식으로 깐 앱이 새 방식으로 넘어오는지
  const oldDir = process.argv[2];
  if (oldDir) {
    const OLD = load(oldDir);
    origin = OLD;
    originIndex = null;
    gh = 'v1';
    const ctx = await newCtx();
    const pg = await ctx.newPage();
    await pg.goto(url);
    await pg.evaluate(() => navigator.serviceWorker.ready);
    await pg.reload();
    const oldV = await ver(pg);

    // githack이 새 서비스 워커를 주지만 게임 파일은 아직 옛 판: 새 서비스 워커는 설치를 미룬다
    origin = { ...V.v1, 'index.html': OLD['index.html'] };
    await pg.reload();
    await sleep(2500);
    await pg.reload();
    await sleep(1500);
    out.push(['githack 게임 파일이 옛 판이면 예전 앱 그대로 (갇히지 않음)', (await ver(pg)) === oldV]);

    origin = V.v1; // githack이 따라왔다
    let n = 0;
    for (; n < 4 && (await ver(pg)) !== vOf(V.v1); n++) {
      await pg.reload();
      await sleep(2500);
    }
    out.push([`예전 앱이 새 방식으로 넘어옴 (다시 연 횟수 ${n})`, (await ver(pg)) === vOf(V.v1)]);
    gh = 'v2';
    await pg.reload();
    out.push(['넘어온 뒤로는 다시 열면 바로 새 판', await waitVer(pg, vOf(V.v2))]);
    await ctx.close();
  }

  for (const [k, v] of out) console.log(v ? 'ok  ' : 'FAIL', k);
  if (out.some(([, v]) => !v)) process.exitCode = 1;
  await b.close();
  site.close();
  github.close();
})();
