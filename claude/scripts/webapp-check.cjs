// 웹앱 묶음 점검: dist/webapp을 로컬 서버로 띄워
//  1) 설치 정보(manifest)와 아이콘이 읽히는지
//  2) 서비스 워커가 등록되고, 인터넷을 끊어도 다시 열리는지
//  3) 판을 시작하고 새로 열면 이어서 하는지 (기기 저장)
// 사용: npm run build && node scripts/webapp-check.cjs
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'dist', 'webapp');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(dir) || !fs.existsSync(p)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  const problems = [];

  await pg.goto(url);
  const man = await pg.evaluate(async () => {
    const l = document.querySelector('link[rel="manifest"]');
    const m = await (await fetch(l.href)).json();
    const icons = await Promise.all(m.icons.map(async (i) => (await fetch(i.src)).ok));
    return { name: m.name, display: m.display, icons };
  });
  if (!man.icons.every(Boolean)) problems.push('아이콘을 못 읽음');
  await pg.evaluate(() => navigator.serviceWorker.ready);
  await pg.reload();
  const controlled = await pg.evaluate(() => !!navigator.serviceWorker.controller);
  if (!controlled) problems.push('서비스 워커가 페이지를 맡지 않음');

  // 판 시작 → 새로 열기 → 이어 하기
  // 첫 화면의 Play → Play 창의 시작 (2026-12-05)
  await pg.click('[data-act="play"]');
  await pg.click('[data-act="play-go"]');
  // 다른 점검과 함께 돌면 주사위 창이 늦게 뜬다: 넉넉히 기다린다 (전에는 12번 = 7초쯤이라 함께 돌 때 떨어진 적이 있다)
  for (let i = 0; i < 50; i++) {
    try {
      await pg.click('[data-act="dice-go"]:not([disabled])', { timeout: 600 });
      break;
    } catch {}
  }
  await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 40000 });
  const turn = await pg.textContent('.command .turn');
  await ctx.setOffline(true);
  await pg.reload();
  await pg.waitForSelector('.field', { timeout: 10000 }).catch(() => problems.push('인터넷을 끊고 다시 열었을 때 판이 안 보임'));
  if (await pg.$('#intro')) problems.push('이어 하기인데 인트로가 나옴');
  const turn2 = await pg.textContent('.command .turn').catch(() => '');
  if (turn2 !== turn) problems.push(`이어 하기 실패 (전: ${turn}, 후: ${turn2})`);
  await ctx.setOffline(false);
  await b.close();
  server.close();
  problems.push(...errs.map((e) => `페이지 오류: ${e}`));
  console.log(`설치 정보: ${man.name} · ${man.display} · 아이콘 ${man.icons.length}개, 서비스 워커 ${controlled ? '작동' : '없음'}, 오프라인 다시 열기·이어 하기 점검`);
  if (problems.length) {
    console.log(problems.join('\n'));
    process.exit(1);
  }
  console.log('문제 없음');
})();
