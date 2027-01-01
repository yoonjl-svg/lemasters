// 판 위 카드 움직임 점검 (2026-12-26): npm run motion-check   (먼저 npm run build)
//  1) 첫 손패 7장이 한 장씩 나뉘고, 다 닿으면 가려진 카드가 남지 않는다
//  2) 놓기: 분신이 날고 칸의 카드는 닿을 때 보인다. 날아가는 동안에도 다른 카드를 누를 수 있다
//  3) 셔플: 손이 덱으로 돌아갔다 새로 받는다
//     셔플 직후 아직 날아오는 카드는 눌리지 않고, 먼저 닿은 카드는 바로 눌린다. 내 말풍선이 손패를 덮지 않는다
//  4) 몇 턴 이어 두어도 가려진 채 남는 카드·분신·오류가 없다. 상대가 놓는 카드도 난다
//  5) 움직임 줄이기: 분신이 하나도 없다
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
(async () => {
  const b = await chromium.launch();
  const bad = [];
  const flow = async (name, deck, calm, fn) => {
    const ctx = await b.newContext({ ...devices['iPhone 14 landscape'], deviceScaleFactor: 1, reducedMotion: calm ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    const say = (m) => bad.push(`${name}: ${m}`);
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    pg.on('console', (m) => /오류/.test(m.text()) && say(m.text()));
    await pg.goto(URL);
    // 분신을 모두 센다. 700ms 넘게 가려진 카드는 분신이 없으면 버려진 것
    await pg.evaluate(() => {
      window.__mv = { me: 0, opp: 0, lost: 0 };
      new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.classList?.contains('mv') && window.__mv[n.classList.contains('me') ? 'me' : 'opp']++))).observe(document.body, { childList: true, subtree: true });
      setInterval(() => { if (document.querySelector('.inair') && !document.querySelector('.mv')) window.__mv.lost++; }, 100);
    });
    const tap = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
    const h = {
      tap,
      n: () => pg.evaluate(() => ({ ...window.__mv, inair: document.querySelectorAll('.inair').length, mv: document.querySelectorAll('.mv').length, hand: document.querySelectorAll('.hcard').length })),
      myTurn: (ms = 25000) => pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: ms }).then(() => true, () => false),
    };
    try {
      await tap('[data-act="deck-room"]');
      await tap(`[data-act="room-pick"][data-id="${deck}:"]`);
      await tap('[data-act="home"]');
      await tap('[data-act="play"]');
      await tap('[data-act="pick-ai"][data-id="steel"]');
      await tap('[data-act="play-go"]');
      await pg.waitForSelector('[data-act="dice-go"]:not([disabled])', { timeout: 15000 });
      await tap('[data-act="dice-go"]');
      await fn(pg, h, say);
    } catch (e) {
      say(e.message.split('\n')[0]);
    }
    const end = await h.n().catch(() => null);
    console.log(name, JSON.stringify(end));
    await ctx.close();
  };
  await Promise.all([
    flow('나눠 주기 · 셔플', 'plastic', false, async (pg, h, say) => {
      await pg.waitForTimeout(350);
      const a = await h.n();
      if (!a.inair) say('나눠 주는 중인데 가려진 카드가 없다');
      // 길을 화면 합성 장치에 맡겼는지: 게임이 바빠도 카드가 멈추지 않는다
      const own = await pg.$$eval('.mv.me', (es) => es.map((e) => e.getAnimations().length));
      if (own.some((k) => !k)) say(`합성 장치에 맡기지 않은 카드가 있다 (${own})`);
      if (!(await h.myTurn())) return say('내 차례가 오지 않았다');
      await pg.waitForTimeout(900);
      const c = await h.n();
      const over = await pg.evaluate(() => { const b = document.querySelector('.bubble.me')?.getBoundingClientRect(); return b && [...document.querySelectorAll('.hand .hcard')].some((e) => { const r = e.getBoundingClientRect(); return r.left < b.right && r.right > b.left && r.top < b.bottom; }); });
      if (over) say('내 말풍선이 손패를 덮는다');
      if (c.me < 7) say(`내 분신이 ${c.me}개 (7 이상이어야 한다)`);
      if (c.opp < 7) say(`상대가 받는 카드가 ${c.opp}개`);
      if (c.inair || c.mv) say(`다 받았는데 남았다 ${JSON.stringify(c)}`);
      await h.tap('[data-act="shuffle"]');
      await pg.waitForTimeout(200);
      if (!(await h.tap('[data-act="shuffle-go"]'))) return say('셔플 단추가 없다');
      await pg.waitForTimeout(170);
      // 날아오는 카드 자리를 누른다: 보이지 않는 카드가 골라지면 안 된다
      const spot = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); const r = e?.getBoundingClientRect(); return r && [r.left + r.width / 2, r.top + r.height / 3]; }, sel);
      const far = await spot('.hand .hcard.inair:nth-last-child(2)');
      if (!far) say('셔플 직후 날아오는 카드가 없다');
      else {
        await pg.mouse.click(...far);
        await pg.waitForTimeout(30);
        if (await pg.$('.hcard.sel, .inspect')) say('보이지 않는 카드가 눌렸다');
      }
      await pg.waitForFunction(() => document.querySelector('.hand .hcard:not(.inair)') && document.querySelector('.hand .hcard.inair'), null, { timeout: 3000, polling: 'raf' });
      const near = await spot('.hand .hcard:not(.inair)');
      await pg.mouse.click(...near);
      await pg.waitForTimeout(40);
      if (!(await pg.$('.hcard.sel, .inspect'))) say('먼저 닿은 카드가 눌리지 않는다');
      await pg.mouse.click(...near);
      await pg.waitForTimeout(2000);
      const d = await h.n();
      if (d.me - c.me !== c.hand + d.hand) say(`셔플 분신 ${d.me - c.me}개 (돌아간 ${c.hand} + 받은 ${d.hand})`);
      if (d.inair || d.mv) say(`셔플 뒤에 남았다 ${JSON.stringify(d)}`);
    }),
    flow('놓기', 'steel', false, async (pg, h, say) => {
      let placed = 0;
      for (let turn = 0; turn < 8 && placed < 3; turn++) {
        if (!(await h.myTurn())) return say('내 차례가 오지 않았다');
        await pg.waitForTimeout(700);
        while (await h.tap('.hcard.ok')) {
          await pg.waitForTimeout(60);
          const was = await h.n();
          if (!(await h.tap('#board .target'))) break;
          await pg.waitForTimeout(40);
          const now = await h.n();
          if (now.me <= was.me) say('놓았는데 분신이 없다');
          // 날아가는 동안 다른 카드를 누른다
          await h.tap('.hcard:not(.inair)');
          await pg.waitForTimeout(30);
          if (!(await pg.$('.hcard.sel, .hcard.looking, .inspect'))) say('날아가는 동안 카드가 눌리지 않는다');
          await pg.waitForTimeout(700);
          const end = await h.n();
          if (end.inair || end.mv) say(`놓은 뒤에 남았다 ${JSON.stringify(end)}`);
          placed++;
          await h.tap('.hcard.sel');
        }
        await h.tap('[data-act="ready"]');
      }
      if (placed < 3) say(`놓은 카드가 ${placed}장뿐`);
    }),
    flow('이어 두기', 'glass', false, async (pg, h, say) => {
      const t0 = Date.now();
      while (Date.now() - t0 < 42000 && !(await pg.$('[data-act="again"], [data-act="menu-select"]'))) {
        if (!(await h.myTurn(20000))) break;
        await pg.waitForTimeout(400);
        if (await h.tap('.hcard.ok')) await h.tap('#board .target');
        await h.tap('[data-act="ready"]');
      }
      await pg.waitForTimeout(1500);
      const e = await h.n();
      if (e.lost > 1) say(`분신 없이 가려진 카드가 있었다 (${e.lost}번)`);
      if (e.opp < 10) say(`상대 카드가 거의 날지 않았다 (${e.opp})`);
    }),
    flow('움직임 줄이기', 'steel', true, async (pg, h, say) => {
      if (!(await h.myTurn())) return say('내 차례가 오지 않았다');
      if (await h.tap('.hcard.ok')) await h.tap('#board .target');
      await pg.waitForTimeout(400);
      const e = await h.n();
      if (e.me || e.opp || e.inair) say(`움직임이 있다 ${JSON.stringify(e)}`);
    }),
  ]);
  await b.close();
  if (bad.length) {
    console.log('문제\n - ' + bad.join('\n - '));
    process.exit(1);
  }
  console.log('카드 움직임 이상 없음');
})();
