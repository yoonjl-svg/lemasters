// 보상 연출 점검 (2026-12-26): npm run reward-check   (먼저 npm run build)
//  1) 메시지에서 받기 · 모두 받기: 수가 닿은 만큼 오르고, 끝나면 보이는 수 = 저장된 수. 카드와 배지가 가운데에 떠오른다
//  2) 날아가는 도중에 화면을 넘겨도 수가 맞다
//  3) 카드 사기, 퀘스트 완료, 등급 오름
//  4) 이긴 판의 결과 창: 창 위의 지갑으로 은화가 간다. 도중에 나가도 수가 맞다
//  5) 움직임 줄이기: 날지 않고 수만 바로 바뀐다
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
const TUT = ['attack', 'duel', 'cost', 'tactic', 'land', 'ability', 'final', 'final2'];
const single = (won, played) => ({ single: { played, won, lost: played - won } });
const coll = (silver, essence, rewards = ['catchup-1220']) => ({ silver, essence, rv: 2, rewards });
const SCENE = {
  mail: { 'materials-tut': TUT, 'materials-collection': coll(120, 5, []), 'materials-profile': { name: '시험', rank: 1, stats: single(4, 5), quests: [{ id: 'q-single-1', base: 3 }, { id: 'q-multi-1', base: 0 }] } },
  rank: { 'materials-tut': TUT, 'materials-collection': coll(120, 5, [...TUT, 'catchup-1220']), 'materials-profile': { name: '시험', rank: 0, stats: single(3, 5) } },
  rich: { 'materials-collection': coll(640, 5), 'materials-profile': { name: '시험' } },
};
(async () => {
  const b = await chromium.launch();
  const bad = [];
  const flow = async (name, scene, calm, fn) => {
    const ctx = await b.newContext({ ...devices['iPhone 14 landscape'], deviceScaleFactor: 1, reducedMotion: calm ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    const say = (m) => bad.push(`${name}: ${m}`);
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    pg.on('console', (m) => /오류/.test(m.text()) && say(m.text()));
    await pg.goto(URL);
    await pg.evaluate((o) => { for (const k in o) localStorage.setItem(k, JSON.stringify(o[k])); }, SCENE[scene]);
    await pg.addInitScript(() => {
      // 날아간 것을 종류마다 센다
      window.__rw = {};
      new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { const k = n.classList?.[0]; if (k?.startsWith('rw-')) window.__rw[k] = (window.__rw[k] ?? 0) + 1; }))).observe(document, { childList: true, subtree: true });
    });
    await pg.reload();
    await pg.waitForSelector('.home');
    const h = {
      tap: (sel) => pg.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel).then((ok) => ok || say(`${sel} 단추가 없다`)),
      flown: () => pg.evaluate(() => { const r = window.__rw; window.__rw = {}; return r; }),
      saved: () => pg.evaluate(() => { const c = JSON.parse(localStorage.getItem('materials-collection')); return [c.silver, c.essence]; }),
      shown: () => pg.evaluate(() => { const f = (k) => { const e = document.querySelector(`#ov [data-purse="${k}"]`) ?? document.querySelector(`#board [data-purse="${k}"]`); return e ? Number(e.textContent) : null; }; return [f('silver'), f('essence')]; }),
      same: async (what, silverOnly) => {
        const [a, c] = [await h.shown(), await h.saved()];
        if (a[0] !== c[0] || (!silverOnly && a[1] !== c[1])) say(`${what}: 보이는 수 ${a} · 저장된 수 ${c}`);
      },
      clean: async (what) => {
        const n = await pg.$$eval('#rw > *', (e) => e.map((x) => x.className));
        if (n.length) say(`${what}: 날던 것이 남았다 (${n.join(', ')})`);
      },
    };
    try {
      await fn(pg, h, say);
    } catch (e) {
      say(e.message.split('\n')[0]);
    }
    await ctx.close();
  };
  await Promise.all([
    flow('메시지', 'mail', false, async (pg, h, say) => {
      await pg.waitForTimeout(1300);
      if (!(await h.flown())['rw-mail']) say('편지가 메시지함으로 날아가지 않았다');
      await h.tap('[data-act="mail-open"]');
      await pg.waitForTimeout(300);
      await h.tap('[data-act="mail-get"][data-id="tut-attack"]');
      const [s] = await h.shown();
      if (s !== 120) say(`닿기 전에 수가 올랐다 (${s})`);
      await pg.waitForTimeout(2900);
      if ((await h.flown())['rw-coin'] < 5) say('은화가 날지 않았다');
      await h.same('받기');
      await h.clean('받기');
      await h.tap('[data-act="mail-all"]');
      // 여러 닢이 잇달아 닿아도 지갑의 그림은 조금만 부푼다 (전에는 겹쳐 더해져 1.7배까지 커졌다)
      const big = await pg.evaluate(async () => { let m = 1; const t = performance.now(); while (performance.now() - t < 6500) { for (const e of document.querySelectorAll('.wallet .money i')) m = Math.max(m, parseFloat(getComputedStyle(e).scale) || 1); await new Promise(requestAnimationFrame); } return m; });
      if (big > 1.15 || big < 1.05) say(`지갑의 그림이 ${big.toFixed(2)}배까지 커졌다`);
      const f = await h.flown();
      if (!(f['rw-gift'] >= 3)) say(`카드와 배지가 ${f['rw-gift'] ?? 0}개만 떠올랐다`);
      await h.same('모두 받기');
      await h.clean('모두 받기');
    }),
    flow('도중에 넘기기 · 퀘스트', 'mail', false, async (pg, h, say) => {
      await pg.waitForTimeout(900);
      await h.tap('[data-act="q-get"]');
      if ((await pg.$$('#board .pp-slip')).length !== 1) say('마친 쪽지가 남았다');
      await pg.waitForTimeout(2900);
      if (!(await h.flown())['rw-slip']) say('쪽지가 떨어지지 않았다');
      await h.same('퀘스트');
      await h.clean('퀘스트');
      await h.tap('[data-act="mail-open"]');
      await h.tap('[data-act="mail-all"]');
      await pg.waitForTimeout(350);
      await h.tap('#ov .xclose');
      await pg.waitForTimeout(250);
      await h.tap('[data-act="deck-room"]');
      await pg.waitForTimeout(150);
      await h.same('도중에 넘기기');
      await h.clean('도중에 넘기기');
    }),
    flow('등급', 'rank', false, async (pg, h, say) => {
      await pg.waitForTimeout(2600);
      const f = await h.flown();
      if (!f['rw-bit'] || !f['rw-mail']) say(`등급 연출이 없다 ${JSON.stringify(f)}`);
      await h.clean('등급');
    }),
    flow('카드 사기', 'rich', false, async (pg, h, say) => {
      await h.tap('[data-act="deck-room"]');
      await h.tap('[data-act="deck-view"][data-id="glass"]');
      await h.tap('[data-act="deck-new"]');
      await h.tap('[data-act="deck-buy"]:not([disabled])');
      await h.tap('[data-act="deck-buy"].arm');
      await pg.waitForTimeout(1300);
      if (!((await h.flown())['rw-coin'] >= 5)) say('은화가 나가지 않았다');
      const [s] = await h.saved();
      if (s >= 640) say('사지지 않았다');
      await h.same('사기', true);
      await h.clean('사기');
    }),
    flow('결과 창', 'rich', false, async (pg, h, say) => {
      // 상대 덱을 비우고 라이프를 1로 만들어 이어 하면 다음 턴에 탈진으로 이긴다
      await h.tap('[data-act="play"]');
      await h.tap('[data-act="play-go"]');
      await pg.waitForSelector('[data-act="dice-go"]:not([disabled])', { timeout: 15000 });
      await h.tap('[data-act="dice-go"]');
      await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 25000 });
      await pg.waitForTimeout(700);
      await pg.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('materials-save'));
        Object.assign(s.state.players[1], { deck: [], life: 1 });
        const t = JSON.stringify(s);
        window.addEventListener('pagehide', () => localStorage.setItem('materials-save', t));
      });
      await pg.reload();
      await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 9000 });
      await h.tap('[data-act="ready"]');
      await pg.waitForSelector('.result.win', { timeout: 30000 });
      await pg.waitForTimeout(200);
      if ((await h.shown())[0] !== 640) say(`은화가 떠나기 전에 수가 올랐다 (${await h.shown()})`);
      await pg.waitForTimeout(3300);
      if (!((await h.flown())['rw-coin'] >= 5)) say('은화가 날지 않았다');
      if ((await h.saved())[0] <= 640) say('보상이 저장되지 않았다');
      await h.same('결과 창');
      await h.tap('#ov [data-act="again"]');
      await pg.waitForTimeout(500);
      await h.clean('한 판 더');
      await h.tap('#board [data-act="menu"]');
      await h.tap('#ov [data-act="menu-select"]');
      await pg.waitForTimeout(700);
      if (await pg.$('#ov [data-act="ask-yes"]')) await h.tap('#ov [data-act="ask-yes"]');
      await pg.waitForTimeout(300);
      await h.same('첫 화면');
    }),
    flow('움직임 줄이기', 'mail', true, async (pg, h, say) => {
      await h.tap('[data-act="mail-open"]');
      await h.tap('[data-act="mail-all"]');
      await h.same('모두 받기');
      const f = await h.flown();
      if (Object.keys(f).length) say(`움직임이 있다 ${JSON.stringify(f)}`);
    }),
  ]);
  await b.close();
  if (bad.length) {
    console.log('문제\n - ' + bad.join('\n - '));
    process.exit(1);
  }
  console.log('보상 연출 이상 없음');
})();
