// 뽑기 무대(연금술 가속기) 점검: 빌드한 페이지로 네 흐름을 함께 돌려
//  1) 새 카드: 뒷면이 나오고, 눌러야 뒤집히고, 봉랍 '획득'이 찍히고, 가진 장 수가 는다
//  2) 중복: 카드가 부서지고 은화가 지갑에 쌓인다 (보이는 수 = 저장된 수)
//  3) 건너뛰기: 도는 동안 누르면 곧바로 뒷면이 나온다
//  4) 도는 도중 닫기: 무대가 걷히고, 뽑은 카드는 저장돼 있고, 첫 화면 지갑이 맞는다
// 를 확인한다. 사용: npm run build && npm run draw-check
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(process.argv[2] ?? 'dist/game.html');

(async () => {
  const b = await chromium.launch();
  const problems = [];
  const flow = async (name, reduced, fn) => {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    const bad = (t) => problems.push(`${name}: ${t}`);
    pg.on('pageerror', (e) => bad(`페이지 오류 ${e.message}`));
    try {
      await pg.goto(FILE);
      await pg.evaluate(() => localStorage.setItem('materials-collection', JSON.stringify({ essence: 30, silver: 0, rv: 2 })));
      await pg.reload();
      await pg.waitForTimeout(500);
      await pg.click('[data-act="draw-open"]');
      await pg.waitForTimeout(350);
      const h = {
        // 다음 뽑기의 등급과 카드를 정한다 (난수 두 번)
        go: async (r, i) => {
          await pg.evaluate(([r, i]) => { const o = Math.random; let n = 0; Math.random = () => (++n === 1 ? r : n === 2 ? ((Math.random = o), i) : o()); }, [r, i]);
          await pg.click('.dw-go', { timeout: 4000 });
        },
        tap: () => pg.mouse.click(422, 190),
        back: () => pg.waitForSelector('.dw-hold .scard.down', { timeout: 8000 }),
        idle: () => pg.waitForSelector('#draw:not(.busy) .dw-go', { timeout: 9000 }),
        line: () => pg.$eval('.dw-line', (e) => e.textContent),
        shown: () => pg.$$eval('.dw-wallet b', (e) => e.map((x) => +x.textContent)),
        saved: () => pg.evaluate(() => { const c = JSON.parse(localStorage.getItem('materials-collection')); return { silver: c.silver, essence: c.essence, extra: Object.values(c.extra ?? {}).reduce((a, n) => a + n, 0) }; }),
      };
      await fn(pg, h, bad);
      const s = await h.saved();
      if (await pg.$('#draw')) {
        const [silver, essence] = await h.shown();
        if (silver !== s.silver || essence !== s.essence) bad(`보이는 지갑 ${silver}/${essence}, 저장된 지갑 ${s.silver}/${s.essence}`);
      }
    } catch (e) {
      bad(String(e.message).split('\n')[0]);
    }
    await ctx.close();
  };
  await Promise.all([
    flow('새 카드', false, async (pg, h, bad) => {
      await h.go(0.8, 0.55);
      await h.back();
      await pg.waitForTimeout(500);
      if (!(await pg.$('.scard.down'))) bad('누르지 않았는데 뒤집혔다');
      await h.tap();
      await h.idle();
      if (!(await pg.$('.dw-seal'))) bad("봉랍 '획득'이 없다");
      if (!/레어 · 가진 카드 1장 → 2장/.test(await h.line())) bad(`결과 줄 「${await h.line()}」`);
      if ((await h.saved()).extra !== 1) bad('카드가 저장되지 않았다');
    }),
    flow('중복', false, async (pg, h, bad) => {
      await h.go(0.97, 0.1);
      await h.back();
      await h.tap();
      await h.idle();
      if (!/은화 \+150/.test(await h.line())) bad(`결과 줄 「${await h.line()}」`);
      if (await pg.$('.dw-seal')) bad('중복인데 봉랍이 찍혔다');
      if (await pg.$('.dw-hold .scard')) bad('부서진 카드가 남아 있다');
    }),
    flow('건너뛰기 · 닫기', false, async (pg, h, bad) => {
      await h.go(0.97, 0.1);
      await pg.waitForTimeout(120);
      const t = Date.now();
      await h.tap();
      await h.back();
      if (Date.now() - t > 1200) bad(`건너뛰기가 느리다 (${Date.now() - t}ms)`);
      await h.tap();
      await h.idle();
      await h.go(0.1, 0.05);
      await pg.waitForTimeout(300);
      await pg.click('#draw .xclose');
      await pg.waitForTimeout(400);
      if (await pg.$('#draw')) bad('닫았는데 무대가 남았다');
      const s = await h.saved();
      if (s.essence !== 10 || s.extra !== 1) bad(`도중에 닫은 뽑기가 저장되지 않았다 (${JSON.stringify(s)})`);
      const home = (await pg.$eval('.home > .wallet', (e) => e.innerText)).replace(/\s+/g, ' ').trim();
      if (home !== `${s.silver} ${s.essence}`) bad(`첫 화면 지갑 ${home}`);
    }),
    flow('움직임 줄이기', true, async (pg, h, bad) => {
      await h.go(0.8, 0.55);
      await h.back();
      await h.tap();
      await h.idle();
      if (!(await pg.$('.dw-seal'))) bad("봉랍 '획득'이 없다");
    }),
  ]);
  await b.close();
  console.log(problems.length ? problems.join('\n') : '문제 없음');
  process.exit(problems.length ? 1 : 0);
})();
