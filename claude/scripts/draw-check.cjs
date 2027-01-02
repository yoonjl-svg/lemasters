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
  const flow = async (name, reduced, fn, extra = {}) => {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    const bad = (t) => problems.push(`${name}: ${t}`);
    pg.on('pageerror', (e) => bad(`페이지 오류 ${e.message}`));
    try {
      await pg.goto(FILE);
      await pg.evaluate((extra) => localStorage.setItem('materials-collection', JSON.stringify({ essence: 30, silver: 0, rv: 2, extra })), extra);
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
      await pg.click('#draw .hm-back');
      await pg.waitForTimeout(400);
      if (await pg.$('#draw')) bad('닫았는데 무대가 남았다');
      const s = await h.saved();
      if (s.essence !== 10 || s.extra !== 2) bad(`도중에 닫은 뽑기가 저장되지 않았다 (${JSON.stringify(s)})`);
      const home = (await pg.$eval('.home > .wallet', (e) => e.innerText)).replace(/\s+/g, ' ').trim();
      if (home !== `${s.silver} ${s.essence}`) bad(`첫 화면 지갑 ${home}`);
    }),
    // 재료를 넣는 조합 (2026-12-31 만든 사람: 가진 카드를 넣고 정수를 촉매로 다른 카드를 얻는다)
    flow('조합', false, async (pg, h, bad) => {
      const fore = () => pg.$eval('.dw-right', (e) => e.innerText.replace(/\s+/g, ' '));
      const btn = () => pg.$eval('.dw-go', (e) => `${e.textContent}${e.disabled ? ' 꺼짐' : ''}`);
      if (!/언커먼 70% · 레어 25% · 유니크 5%/.test(await fore())) bad(`재료가 없을 때의 예측 「${await fore()}」`);
      // 잠긴 시즌은 고를 수 없고 까닭을 알린다
      await pg.click('[data-dw="pack:s1"]');
      if (!/시나리오/.test(await h.line())) bad(`잠긴 시즌의 안내 「${await h.line()}」`);
      if (!(await pg.$('.dw-pack.on[data-dw="pack:base"]'))) bad('잠긴 시즌이 골라졌다');
      if (await pg.$('.dw-pack.on[data-dw="pack:s1"]')) bad('잠긴 시즌이 켜졌다');
      // 포함 시즌은 여럿을 켤 수 있지만 마지막 하나는 끌 수 없다
      await pg.click('[data-dw="pack:base"]');
      if (!(await pg.$('.dw-pack.on[data-dw="pack:base"]')) || !/하나는 골라야/.test(await h.line())) bad(`마지막 포함 시즌이 꺼졌다 「${await h.line()}」`);
      if (await pg.$('#draw header p')) bad('제목 밑의 설명이 남았다');
      // 남는 카드만 재료로 보인다: 렌즈 궁수 둘, 거울 방패병 하나 (모두 유리 언커먼)
      await pg.click('.dw-slot >> nth=0');
      const tiles = await pg.$$eval('.dw-tile', (t) => t.map((x) => `${x.querySelector('b').textContent} ${x.querySelector('em').textContent}`));
      if (tiles.join() !== '거울 방패병 1장,렌즈 궁수 2장') bad(`고르는 창의 카드 「${tiles.join()}」`);
      await pg.click('.dw-tile:has-text("렌즈 궁수")');
      // 한 장: 같은 등급의 같은 세력, 넣은 카드는 나오지 않는다
      await pg.click('[data-dw="pick-close"]');
      if (!/언커먼 확정 유리에서/.test(await fore()) || /렌즈 궁수/.test(await fore()) || /한 등급 위/.test(await fore())) bad(`한 장을 넣었을 때의 예측 「${await fore()}」`);
      if ((await btn()) !== '조합 · 정수 10') bad(`단추 「${await btn()}」`);
      // 넣은 칸을 누르면 빠진다
      await pg.click('.dw-slot.has');
      if (await pg.$('.dw-slot.has')) bad('칸을 눌러도 재료가 빠지지 않았다');
      // 같은 등급 셋: 한 등급 위가 확정. 셋이 차면 창이 닫힌다
      await pg.click('.dw-slot >> nth=0');
      await pg.click('.dw-tile:has-text("렌즈 궁수")');
      await pg.click('.dw-tile:has-text("렌즈 궁수")');
      if (!(await pg.$('.dw-tile:has-text("렌즈 궁수"):disabled'))) bad('다 넣은 카드를 더 넣을 수 있다');
      await pg.click('.dw-tile:has-text("거울 방패병")');
      await pg.waitForTimeout(250);
      if (await pg.$('.dw-pick')) bad('셋을 넣었는데 고르는 창이 남았다');
      if (!/레어 확정 · 한 등급 위 유리에서/.test(await fore())) bad(`셋을 넣었을 때의 예측 「${await fore()}」`);
      const sum = (await pg.$$eval('.dw-cands li i', (e) => e.map((x) => parseInt(x.textContent, 10)))).reduce((a, n) => a + n, 0);
      if (Math.abs(sum - 100) > 4) bad(`후보 확률의 합 ${sum}%`);
      await pg.click('.dw-go');
      await pg.waitForTimeout(200);
      if ((await pg.$$('.dw-fly')).length !== 3) bad('재료 셋이 가속기로 날아가지 않았다');
      await h.up();
      await h.idle();
      if (!/레어 · 가진 카드 \d장 → \d장/.test(await h.line())) bad(`결과 줄 「${await h.line()}」`);
      const c = await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')));
      const got = Object.entries(c.extra).filter(([, n]) => n > 0).map(([id]) => id);
      if (c.essence !== 20 || c.extra.lens_archer !== 0 || c.extra.mirror_shieldbearer !== 0 || got.length !== 1) bad(`조합한 뒤의 저장 ${JSON.stringify(c.extra)} 정수 ${c.essence}`);
      if (await pg.$('.dw-slot.has')) bad('돌린 뒤에 재료 칸이 비지 않았다');
      if ((await btn()) !== '한 번 더 · 정수 10') bad(`돌린 뒤의 단추 「${await btn()}」`);
    }, { lens_archer: 2, mirror_shieldbearer: 1 }),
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
