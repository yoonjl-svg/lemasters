// 시험판 화면 점검: 빌드한 페이지로 AI와 한 판을 두며
//  1) 페이지 오류가 없는지
//  2) 결투 무대가 열릴 때마다 실제로 보이는지 (두 번째부터 투명해졌던 오류의 재발 방지)
//  3) 무대가 닫힌 뒤 무대에 붙었던 말풍선이 남지 않는지
//  4) 판 도중 설정(≡)을 열면 판이 그대로인 채 설정 창만 열리는지
// 를 확인한다. 사용: npm run build && npm run ui-check   (Playwright 필요)
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const file = path.resolve(process.argv[2] ?? 'dist/game.html');
  const secs = Number(process.argv[3] ?? 90);
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.goto('file://' + file);
  await pg.waitForTimeout(400);
  // 첫 화면의 Play → Play 창에서 상대 덱을 고르고 시작 (2026-12-05)
  await pg.click('[data-act="play"]');
  await pg.click('[data-act="pick-ai"][data-id="steel"]');
  await pg.click('[data-act="play-go"]');
  for (let i = 0; i < 12; i++) {
    try {
      await pg.click('[data-act="dice-go"]:not([disabled])', { timeout: 600 });
      break;
    } catch {}
  }
  const opens = [];
  const problems = [];
  await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 20000 }).catch(() => {});
  await pg.click('.menubtn');
  await pg.waitForTimeout(200);
  const menu = await pg.evaluate(() => ({ sheet: !!document.querySelector('[data-act="speed-set"]'), board: !!document.querySelector('.field') }));
  if (!menu.sheet || !menu.board) problems.push(`판 도중 설정을 열면 설정 창 ${menu.sheet ? '열림' : '안 열림'}, 판 ${menu.board ? '유지' : '사라짐'}`);
  await pg.click('[data-act="close"]').catch(() => {});
  let wasOpen = false;
  const t0 = Date.now();
  while (Date.now() - t0 < secs * 1000 && opens.length < 6) {
    const st = await pg.evaluate(() => {
      const s = document.getElementById('stage');
      return { open: !s.hidden, staleBubbles: s.hidden ? document.querySelectorAll('#talk .bubble[data-stage]').length : 0 };
    });
    if (st.staleBubbles) problems.push('무대가 닫혔는데 무대 말풍선이 남아 있다');
    if (st.open && !wasOpen) {
      await pg.waitForTimeout(700);
      const op = await pg.evaluate(() => getComputedStyle(document.getElementById('stage')).opacity);
      opens.push(op);
      if (op !== '1') problems.push(`${opens.length}번째 무대가 보이지 않는다 (투명도 ${op})`);
    }
    wasOpen = st.open;
    if (!st.open && (await pg.$('[data-act="ready"]:not([disabled])'))) {
      for (let k = 0; k < 4; k++) {
        const c = await pg.$$eval('[data-act="hand"]:not(.dim)', (els) => els.filter((e) => /k-unit/.test(e.className)).map((e) => e.dataset.uid));
        if (!c.length) break;
        await pg.click(`[data-act="hand"][data-uid="${c[0]}"]`);
        const t = await pg.$('[data-act="slot"][data-side="0"].target');
        if (!t) break;
        await t.click();
      }
      await pg.click('[data-act="ready"]').catch(() => {});
    }
    if (await pg.$('.result')) break;
    await pg.waitForTimeout(120);
  }
  await b.close();
  if (opens.length < 2) problems.push(`결투 무대가 ${opens.length}번만 열렸다 (2번 이상 필요)`);
  problems.push(...errs.map((e) => `페이지 오류: ${e}`));
  console.log(`무대 ${opens.length}번 열림, 투명도 ${opens.join(' ')}`);
  if (problems.length) {
    console.log([...new Set(problems)].join('\n'));
    process.exit(1);
  }
  console.log('문제 없음');
})();
