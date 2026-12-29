// 뽑기 무대(연금술 가속기) 점검: 빌드한 페이지로 네 흐름을 함께 돌려
//  1) 등급마다: 누르지 않아도 앞면이 드러나고(뒷면은 없다), 가진 장 수가 는다
//     앞면이 또렷해진 뒤에야 몇 장째인지 알린다
//  2) 빛무리: 언커먼 < 레어 < 유니크로 더 크고 더 길다. 유니크는 덱 제한(1장)을 넘어도 카드로 갖는다
//  3) 건너뛰기: 도는 동안 누르면 곧바로 카드가 나온다
//  4) 도는 도중 닫기: 무대가 걷히고, 뽑은 카드는 저장돼 있고, 첫 화면 지갑이 맞는다
// 를 확인한다. 사용: npm run build && npm run draw-check
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(process.argv[2] ?? 'dist/game.html');

(async () => {
  const b = await chromium.launch();
  const problems = [];
  const omen = {};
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
        up: () => pg.waitForSelector('.dw-hold.up .face.front', { timeout: 9000 }),
        // 앞면이 보일 때까지(가린 빛이 10% 아래로) 걸린 시간과, 그동안 빛이 가운데에서 어디까지 닿았는지 (뒤 화폭의 투명도)
        omen: () => pg.evaluate(() => new Promise((ok) => {
          const c = document.querySelector('.dw-back');
          const k = c.width / c.offsetWidth;
          const t = performance.now();
          let far = 0;
          let early = false;
          const look = () => {
            const y = Math.round((c.offsetHeight / 2 - 4) * k);
            const row = c.getContext('2d').getImageData(0, y, c.width, 1).data;
            for (let r = 480; r > far; r -= 8) if ((row[Math.round((c.offsetWidth / 2 + r) * k) * 4 + 3] ?? 0) > 12) far = r;
            const veil = document.querySelector('.dw-hold.up .dw-veil');
            const clear = veil && +getComputedStyle(veil).opacity < 0.1;
            // 화면이 느리면 한 장면 사이에 둘 다 일어난다: 앞면이 가려진 채로 장 수가 보일 때만 센다
            if (!clear && /장 →/.test(document.querySelector('.dw-line').textContent)) early = true;
            if (clear || performance.now() - t > 9000) return ok({ early, ms: Math.round(performance.now() - t), far, back: !!document.querySelector('.dw-hold .back') });
            requestAnimationFrame(look);
          };
          setTimeout(look, 60);
        })),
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
    ...[['UC', '언커먼', 0.1, 0.05], ['R', '레어', 0.8, 0.55], ['U', '유니크', 0.97, 0.1]].map(([k, name, r, i]) => flow(name, false, async (pg, h, bad) => {
      await h.go(r, i);
      omen[k] = await h.omen();
      if (omen[k].back) bad('뒷면이 보인다');
      if (omen[k].early) bad('앞면이 보이기 전에 가진 장 수가 떴다');
      await h.up();
      await h.idle();
      if (!new RegExp(`${name} · 가진 카드 \\d장 → \\d장`).test(await h.line())) bad(`결과 줄 「${await h.line()}」`);
      const s = await h.saved();
      if (s.silver !== 0 || s.extra !== 1) bad(`카드로 갖지 않았다 (${JSON.stringify(s)})`);
      if (await pg.$eval('.dw-veil', (e) => +getComputedStyle(e).opacity) > 0.02) bad('앞면을 가린 빛이 남았다');
    })),
    flow('건너뛰기 · 닫기', false, async (pg, h, bad) => {
      await h.go(0.97, 0.1);
      await pg.waitForTimeout(120);
      const t = Date.now();
      await h.tap();
      await h.up();
      if (Date.now() - t > 1200) bad(`건너뛰기가 느리다 (${Date.now() - t}ms)`);
      await h.idle();
      await h.go(0.1, 0.05);
      await pg.waitForTimeout(300);
      await pg.click('#draw .xclose');
      await pg.waitForTimeout(400);
      if (await pg.$('#draw')) bad('닫았는데 무대가 남았다');
      const s = await h.saved();
      if (s.essence !== 10 || s.extra !== 2) bad(`도중에 닫은 뽑기가 저장되지 않았다 (${JSON.stringify(s)})`);
      const home = (await pg.$eval('.home > .wallet', (e) => e.innerText)).replace(/\s+/g, ' ').trim();
      if (home !== `${s.silver} ${s.essence}`) bad(`첫 화면 지갑 ${home}`);
    }),
    flow('움직임 줄이기', true, async (pg, h, bad) => {
      await h.go(0.8, 0.55);
      await h.up();
      await h.idle();
      if (!/가진 카드/.test(await h.line())) bad(`결과 줄 「${await h.line()}」`);
    }),
  ]);
  await b.close();
  const { UC, R, U } = omen;
  console.log('예고 ' + Object.entries(omen).map(([k, o]) => `${k} ${o.ms}ms · 빛 ${o.far}`).join(', '));
  // 2026-12-29 만든 사람: 무엇을 뽑든 가속기는 같은 시간을 돈다 (전에는 등급이 높을수록 길었다)
  if (UC && R && U && Math.max(UC.ms, R.ms, U.ms) - Math.min(UC.ms, R.ms, U.ms) > 350) problems.push('무엇을 뽑든 가속기가 도는 시간이 같아야 한다');
  // 누른 때부터 앞면이 보일 때까지: 정수가 드는 0.76초 + 도는 3.28초 + 빛이 모이고 걷히는 0.6초쯤
  if (UC && R && U && !(U.ms > 4200 && U.ms < 5600)) problems.push(`앞면이 보일 때까지 4.7초쯤이어야 한다 (${U.ms}ms)`);
  if (UC && R && U && !(UC.far + 60 < R.far && R.far + 80 < U.far)) problems.push('등급이 높을수록 빛무리가 커야 한다');
  console.log(problems.length ? problems.join('\n') : '문제 없음');
  process.exit(problems.length ? 1 : 0);
})();
