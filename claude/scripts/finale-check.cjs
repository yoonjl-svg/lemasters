// 판의 끝 점검 (2026-12-26): npm run finale-check   (먼저 npm run build)
//  이어 하기 저장본을 고쳐 곧 끝나는 판을 만든다: 진 쪽 라이프 1에 덱을 비우면 다음 턴에 탈진, 손을 비우고 두면 라이프 공격
//  1) 이긴 판 · 진 판: 심장이 깨지고, 진 쪽만 쓰러지고, 결과 창이 뜨고, 결과 소리가 창과 함께 난다
//  2) 누르면 건너뛰고, 남은 것이 결과 창 뒤에서 이어지지 않는다   3) 움직임 줄이기: 날지 않고 바로 결과 창   4) 한 판 더 · 첫 화면: 남는 것이 없다
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
(async () => {
  const b = await chromium.launch();
  const bad = [];
  const flow = async (name, { win, how, calm = false }, fn) => {
    const ctx = await b.newContext({ ...devices['iPhone 14 landscape'], deviceScaleFactor: 1, reducedMotion: calm ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    const say = (m) => bad.push(`${name}: ${m}`);
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    pg.on('console', (m) => /오류/.test(m.text()) && say(m.text()));
    const tap = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
    try {
      await pg.goto(URL);
      await pg.waitForSelector('.home');
      await tap('[data-act="play"]');
      await tap('[data-act="play-go"]');
      await pg.waitForSelector('[data-act="dice-go"]:not([disabled])', { timeout: 20000 });
      await tap('[data-act="dice-go"]');
      await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 30000 });
      await pg.waitForTimeout(600);
      await pg.evaluate(({ win, how }) => {
        const s = JSON.parse(localStorage.getItem('materials-save'));
        const p = s.state.players[win ? 1 : 0];
        p.life = 1;
        if (how === 'fatigue') p.deck = [];
        else {
          p.hand = [];
          // 진 쪽이 첫 턴에 놓아 둔 유닛이 길을 막으면 몇 턴을 더 싸워 26초가 넘기도 했다 (24초만 기다리므로 가끔 실패했다)
          p.slots = p.slots.map(() => null);
          p.tactics = p.tactics.map(() => null);
          p.deck.forEach((c) => (c.defId = 'colossus_prototype'));
          // 이길 쪽은 싼 유닛만 쥐어 곧장 친다
          s.state.players[win ? 0 : 1].hand.forEach((c) => (c.defId = 'glass_butterfly'));
        }
        const t = JSON.stringify(s);
        window.addEventListener('pagehide', () => localStorage.setItem('materials-save', t));
      }, { win, how });
      await pg.addInitScript(() => {
        // 나타난 차례를 적는다
        window.__m = {};
        const mark = (k) => (window.__m[k] ??= Math.round(performance.now()));
        new MutationObserver(() => {
          if (document.querySelector('.end-heart')) mark('heart');
          if (document.querySelector('.end-glow')) mark('glow');
          if (document.querySelector('.result')) mark('result');
        }).observe(document, { childList: true, subtree: true });
      });
      await pg.reload();
      await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 9000 });
      const until = async (sel) => {
        for (let i = 0; i < 300; i++) {
          if (await pg.$(sel)) return true;
          // 내 차례면 놓을 수 있는 유닛을 하나 놓고 넘긴다 (이길 판만)
          if (await pg.$('[data-act="ready"]:not([disabled])')) {
            if (win && (await tap('.hcard.ok.k-unit'))) await tap('.slot.target');
            await tap('[data-act="ready"]:not([disabled])');
          }
          await pg.waitForTimeout(80);
        }
        say(`${sel}이 나오지 않았다`);
        return false;
      };
      await fn({ pg, say, tap, until, marks: () => pg.evaluate(() => window.__m) });
    } catch (e) {
      say(e.message.split('\n')[0]);
    }
    await ctx.close();
  };
  const done = async ({ pg, say, marks }, win) => {
    await pg.waitForTimeout(400);
    const m = await marks();
    if (!m.heart) say('심장이 깨지지 않았다');
    if (!m.glow) say('탁자의 빛이 바뀌지 않았다');
    if (m.result - m.glow > 3200) say(`결과 창까지 ${m.result - m.glow}ms`);
    const s = await pg.evaluate(() => ({ res: document.querySelector('.result')?.textContent, me: document.querySelector('.ledger.me').className, opp: document.querySelector('.ledger.opp').className, out: document.querySelectorAll('.life.out').length, up: document.querySelectorAll('.hcard.fallen').length, hand: document.querySelectorAll('.hand .hcard').length, tap: !!document.querySelector('.end-tap') }));
    if (s.res !== (win ? '승리' : '패배')) say(`결과가 ${s.res}`);
    if (!s[win ? 'opp' : 'me'].includes('fallen') || !s[win ? 'me' : 'opp'].includes('won')) say(`쓰러진 쪽이 틀렸다 (나 ${s.me} · 상대 ${s.opp})`);
    if (s.out !== 1) say(`깨진 라이프 자리가 ${s.out}개`);
    if (s.up !== (win ? 0 : s.hand)) say(`쓰러진 손패가 ${s.up}장`);
    if (s.tap) say('건너뛰는 막이 남아 단추를 가린다');
  };
  const clean = async ({ pg, say }, what) => {
    const n = await pg.evaluate(() => [...document.querySelectorAll('#end > *, #board .fallen, #board .won, #board .out')].map((e) => e.className || e.tagName));
    if (n.length) say(`${what}: ${n.join(', ')}이 남았다`);
  };
  const skip = async (h) => {
    if (!(await h.until('.end-tap'))) return;
    // 눌린 때부터 화면 안에서 센다: 점검 여럿이 함께 돌면 누름이 늦게 닿는다
    await h.pg.evaluate(() => document.querySelector('.end-tap')?.addEventListener('click', () => (window.__hit = performance.now())));
    await h.pg.mouse.click(420, 170);
    await h.pg.waitForFunction(() => window.__hit && performance.now() - window.__hit > 120, null, { timeout: 5000 });
    if (!(await h.pg.$('.result.lose'))) h.say('눌러도 결과 창이 바로 뜨지 않는다');
    if (await h.pg.$('.end-tap')) h.say('막이 남았다');
    // 넘긴 뒤에 심장이 뒤늦게 깨지거나 손패가 쓰러지기 시작하면 안 된다 (2026-12-26)
    for (let i = 0; i < 12; i++) {
      const late = await h.pg.evaluate(() => [document.querySelector('.end-heart') && '심장', [...document.querySelectorAll('.hand .hcard')].some((e) => e.getAnimations().some((a) => a.playState === 'running' && !a.transitionProperty)) && '손패'].filter(Boolean));
      if (late.length) return h.say(`넘겼는데 뒤에서 움직인다: ${late.join(' · ')}`);
      await h.pg.waitForTimeout(60);
    }
  };
  await Promise.all([
    flow('이긴 판 · 라이프 공격', { win: true, how: 'life' }, async (h) => {
      if (!(await h.until('.result'))) return;
      await done(h, true);
      await h.pg.waitForTimeout(5200);
      const n = await h.pg.$$eval('#end > *', (e) => e.length);
      if (n) h.say(`조각이 ${n}개 남았다`);
      await h.tap('#ov [data-act="again"]');
      await h.pg.waitForTimeout(500);
      await clean(h, '한 판 더');
    }),
    flow('진 판 · 탈진', { win: false, how: 'fatigue' }, async (h) => {
      if (!(await h.until('.result'))) return;
      await done(h, false);
      await h.tap('#ov [data-act="menu-select"]');
      await h.pg.waitForTimeout(500);
      if (!(await h.pg.$('#board .home'))) h.say('첫 화면으로 나가지 않았다');
      await clean(h, '첫 화면');
    }),
    flow('건너뛰기', { win: false, how: 'fatigue' }, skip),
    // 무대에서 깨진 심장은 판의 끝이 시작될 때 아직 떨어지고 있다
    flow('건너뛰기 · 라이프 공격', { win: false, how: 'life' }, skip),
    flow('움직임 줄이기', { win: true, how: 'fatigue', calm: true }, async (h) => {
      if (!(await h.until('.result'))) return;
      const m = await h.marks();
      if (m.heart || m.glow || (await h.pg.$('#end > *'))) h.say('움직임이 있다');
      if (!(await h.pg.$('.ledger.opp.fallen .life.out'))) h.say('깨진 라이프 자리가 없다');
    }),
  ]);
  await b.close();
  if (bad.length) {
    console.log('문제\n - ' + bad.join('\n - '));
    process.exit(1);
  }
  console.log('판의 끝 이상 없음');
})();
