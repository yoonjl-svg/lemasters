// 화면 · 창 전환과 단추 소리 점검 (2026-12-26): npm run shift-check   (먼저 npm run build)
//  1) 첫 화면의 단추를 하나씩 눌러 창을 열고 닫는다: 누를 때마다 소리가 나고, 창이 움직이며 뜨고, 닫힌 뒤 허물이 남지 않는다
//  2) 화면 넘기기, 판 열기 · 나가기: 새 화면이 바로 눌리고 허물이 남지 않는다
//  3) 빠르게 여닫기: 마지막 상태가 맞다
//  4) 움직임 줄이기: 허물도 움직임도 없다 (소리는 난다)
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const bad = [];
  const flow = async (name, calm, fn) => {
    const ctx = await b.newContext({ ...devices['iPhone 14 landscape'], deviceScaleFactor: 1, reducedMotion: calm ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    const say = (m) => bad.push(`${name}: ${m}`);
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    pg.on('console', (m) => /오류/.test(m.text()) && say(m.text()));
    // 소리는 소리 조각이 몇 개 시작했는지로 센다. 움직임은 창 · 화면 · 허물에 걸린 것
    await pg.addInitScript(() => {
      window.__snd = 0;
      window.__acs = [];
      const A = window.AudioContext;
      window.AudioContext = class extends A { constructor(...a) { super(...a); window.__acs.push(this); } };
      // 음(발진기)과 잡음(버퍼)은 start가 따로 있다. 소리 장치를 깨우는 빈 버퍼(길이 1)는 세지 않는다
      for (const P of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) {
        const st = P.start;
        P.start = function (...a) { if (!this.buffer || this.buffer.length > 1) window.__snd++; return st.apply(this, a); };
      }
      window.__anim = 0;
      const an = Element.prototype.animate;
      Element.prototype.animate = function (...a) { if (!this.matches('[data-act]')) window.__anim++; return an.apply(this, a); };
    });
    await pg.goto(URL);
    await pg.evaluate(() => localStorage.setItem('materials-collection', JSON.stringify({ essence: 25, silver: 5000, rv: 2 })));
    await pg.reload();
    await pg.waitForTimeout(500);
    await pg.mouse.click(420, 4);
    // 소리 장치가 켜질 때까지 (점검용 브라우저는 느리다)
    await pg.waitForFunction(() => window.__acs.some((c) => c.state === 'running'), null, { timeout: 9000 }).catch(() => say('소리 장치가 켜지지 않았다'));
    const h = {
      // 실제로 그 자리를 눌러 본다 (다른 것이 가리고 있으면 안 눌린다)
      tap: async (sel, mute = false) => {
        const box = await pg.$(sel).then((e) => e && e.boundingBox());
        if (!box) return say(`${sel} 단추가 없다`), false;
        await pg.waitForTimeout(60); // 사람은 이보다 빨리 잇달아 누르지 못한다
        const s = await pg.evaluate(() => window.__snd);
        await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        const e = await pg.evaluate(() => window.__snd);
        if (e === s && !mute) say(`${sel}: 소리가 없다`);
        return true;
      },
      anim: () => pg.evaluate(() => { const n = window.__anim; window.__anim = 0; return n; }),
      left: async (what) => {
        await pg.waitForTimeout(380);
        const n = await pg.$$eval('.husk', (x) => x.length);
        if (n) say(`${what}: 허물 ${n}개가 남았다`);
      },
      win: () => pg.$eval('#ov .sheet', (e) => e.getAttribute('aria-label')).catch(() => null),
    };
    try {
      await fn(pg, h, say);
    } catch (e) {
      say(e.message.split('\n')[0]);
    }
    await ctx.close();
  };
  const WINS = ['tut-list', 'mail-open', 'face-open', 'name-open', 'play', 'pvp-create', 'menu'];
  await Promise.all([
    flow('창', false, async (pg, h, say) => {
      for (const act of WINS) {
        await h.anim();
        await h.tap(`.home [data-act="${act}"]`);
        // 움직이는 동안 종이가 비치지 않는다: 종이의 불투명도와 그 밑의 바탕
        const thin = await pg.evaluate(async () => { const t = performance.now(); let low = 1; while (performance.now() - t < 150) { const e = document.querySelector('#ov .sheet'); if (e && e.getAnimations().some((a) => a.playState === 'running')) { const c = getComputedStyle(e); low = Math.min(low, +c.opacity, +(c.backgroundColor.match(/rgba\(.*, ([\d.]+)\)/)?.[1] ?? 1)); } await new Promise(requestAnimationFrame); } return low; });
        if (thin < 0.99) say(`${act}: 여는 동안 종이가 비친다 (${thin})`);
        if (!(await h.win())) say(`${act}: 창이 뜨지 않았다`);
        if ((await h.anim()) < 2) say(`${act}: 창이 움직이지 않는다`);
        await h.left(act);
        // 창 안에서 고르는 단추 하나
        const pick = await pg.$('#ov [aria-pressed="false"]');
        if (pick) await h.tap('#ov [aria-pressed="false"]');
        await h.tap('#ov .xclose');
        if (await h.win()) say(`${act}: 닫히지 않았다`);
        await h.left(`${act} 닫기`);
      }
      await h.tap('[data-act="draw-open"]');
      await pg.waitForTimeout(300);
      await h.tap('#draw .hm-back');
      await h.left('뽑기 닫기');
    }),
    flow('화면과 판', false, async (pg, h, say) => {
      await h.anim();
      await h.tap('[data-act="deck-room"]');
      if (!(await h.anim())) say('출전 덱: 움직이지 않는다');
      await h.left('출전 덱');
      // 출전 덱 화면 (2027-01-01 다시 만듦): 꾸러미를 누르면 출전 덱, 대표 카드를 누르면 크게 보기, 새 덱 자리를 누르면 덱 틀
      await h.tap('[data-act="room-pick"][data-id="steel:"]');
      await h.left('덱 고르기');
      // 시안 가에만 대표 카드가 있다
      if (await pg.$('.rm-key')) {
        await h.tap('.rm-key');
        await h.left('크게 보기');
        await h.tap('#ov [data-act="deck-back"]');
      }
      await h.tap('.rm-foot [data-act="deck-new"]');
      await h.left('고치기');
      // 고치기는 덱 틀 (2027-01-01): 카드 한 장을 선반으로 빼 보고, 취소하면 출전 덱 화면으로 돌아온다
      await h.tap('#ov [data-act="tray-out"]');
      await h.tap('#ov [data-act="deck-cancel"]');
      await h.left('고치기 취소');
      await h.tap('[data-act="home"]');
      await h.left('첫 화면');
      await h.tap('[data-act="play"]');
      await h.left('Play');
      await h.anim();
      await h.tap('[data-act="play-go"]');
      if (!(await pg.$('#board .field'))) say('판이 바로 열리지 않았다');
      if ((await h.anim()) < 3) say('판이 펴지는 움직임이 없다');
      await h.left('판 열기');
      await pg.waitForSelector('[data-act="dice-go"]:not([disabled])', { timeout: 15000 });
      await h.tap('[data-act="dice-go"]');
      await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 25000 });
      await pg.waitForTimeout(700);
      await h.tap('.hcard');
      if (!(await pg.$('#board .inspect'))) say('살펴보기 쪽지가 없다');
      await pg.waitForTimeout(250);
      await h.tap('[data-act="close-insp"]');
      if (await pg.$('#board .inspect')) say('쪽지가 닫히지 않았다');
      await h.left('쪽지 닫기');
      for (const act of ['log', 'shuffle', 'menu']) {
        await h.tap(`#board [data-act="${act}"]`);
        await h.left(act);
        if (act !== 'menu') await h.tap('#ov .xclose');
        await h.left(`${act} 닫기`);
      }
      await h.tap('#ov [data-act="menu-select"]');
      await pg.waitForTimeout(60);
      const ask = await pg.$('#ov .ask [data-act="ask-yes"]');
      if (ask) await h.tap('#ov .ask [data-act="ask-yes"]');
      if (!(await pg.$('.home'))) say('첫 화면으로 나가지 않았다');
      await h.left('나가기');
    }),
    flow('빠르게 여닫기', false, async (pg, h, say) => {
      for (let i = 0; i < 6; i++) {
        await h.tap('.home [data-act="mail-open"]');
        await pg.waitForTimeout(20 + i * 15);
        await pg.evaluate(() => document.querySelector('#ov .xclose')?.click());
        await pg.waitForTimeout(10 + i * 10);
      }
      if (await h.win()) say('창이 남았다');
      await h.left('여닫기');
      for (let i = 0; i < 4; i++) {
        await pg.evaluate(() => document.querySelector('#board [data-act="deck-room"]')?.click());
        await pg.waitForTimeout(40);
        await pg.evaluate(() => document.querySelector('#board [data-act="home"]')?.click());
        await pg.waitForTimeout(40);
      }
      if (!(await pg.$('#board .home')) || (await pg.$$('#board > *')).length !== 1) say('첫 화면이 아니다');
      await h.left('화면 넘기기');
      // 재료 상점 (2027-01-02부터 창이 아니라 화면이다): 넘어갔다가 카드를 크게 보는 창을 여닫고 첫 화면으로 돌아온다
      await h.tap('.home [data-act="shop"]');
      if (!(await pg.$('#board .shop'))) say('재료 상점이 아니다');
      await h.tap('#board .sp-item');
      if (!(await h.win())) say('재료 상점에서 카드를 크게 보는 창이 뜨지 않았다');
      await h.left('상점의 창 열기');
      await h.tap('#ov .xclose');
      await h.left('상점의 창 닫기');
      await h.tap('#board [data-act="home"]');
      if (!(await pg.$('#board .home'))) say('재료 상점에서 첫 화면으로 돌아오지 않았다');
      await h.left('재료 상점');
      // 시나리오 (2027-01-01부터 열렸다): 지도로 넘어갔다가 첫 화면으로 돌아온다
      await h.tap('[data-act="scenario"]');
      if (!(await pg.$('#board .scmap'))) say(`시나리오의 지도가 아니다 (화면 ${await pg.evaluate(() => [...document.querySelectorAll('#board > *')].map((e) => e.className).join(' / '))}, 창 ${await h.win()})`);
      await h.tap('#board [data-act="home"]');
      if (!(await pg.$('#board .home'))) say('지도에서 첫 화면으로 돌아오지 않았다');
    }),
    flow('움직임 줄이기', true, async (pg, h, say) => {
      for (const act of ['tut-list', 'mail-open']) {
        await h.tap(`.home [data-act="${act}"]`);
        await h.tap('#ov .xclose');
      }
      await h.tap('[data-act="deck-room"]');
      await h.tap('[data-act="home"]');
      const n = await h.anim();
      if (n || (await pg.$('.husk'))) say(`움직임이 있다 (${n})`);
    }),
  ]);
  await b.close();
  if (bad.length) {
    console.log('문제\n - ' + bad.join('\n - '));
    process.exit(1);
  }
  console.log('전환과 단추 소리 이상 없음');
})();
