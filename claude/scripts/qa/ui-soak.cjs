// 출시 전 화면 담금 시험 (2026-12-14): 실제 화면을 눌러 혼자 하기를 여러 판 끝까지 둔다.
// 손 안 카드를 무작위로 골라 빛나는 자리(.target)를 무작위로 누르고, 가끔 덱 섞기도 누른다.
// 모은다: 페이지 오류·콘솔 오류 · 멈춤(90초 동안 내 차례가 오지 않음. 결투 연출이 길면 30초는 넘을 수 있다) · 판마다 걸린 시간 · 긴 작업(50ms 넘게 막힌 것) · JS 힙 크기
// 사용: npm run build && node scripts/qa/ui-soak.cjs [판 수=2] [화면=phone|tablet|desktop|all]
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const GAMES = Number(process.argv[2] ?? 2);
const which = process.argv[3] ?? 'all';
const OUT = process.env.OUT ?? '/tmp';
const VIEWS = {
  phone: { ...devices['iPhone 14 landscape'] },
  tablet: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 } },
};

async function run(name, opts) {
  const b = await chromium.launch();
  const ctx = await b.newContext(opts);
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  pg.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await pg.addInitScript(() => {
    window.__long = [];
    try {
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ type: 'longtask', buffered: true });
    } catch {}
  });
  await pg.goto('file://' + path.resolve('dist/game.html'));
  await pg.waitForTimeout(800);
  // 빠르게: 설정에서 가장 빠른 속도
  await pg.click('[data-act="menu"]', { timeout: 5000 }).catch(() => {});
  const sp = await pg.$$('.sheet [data-act="speed-set"]');
  if (sp.length) await sp[sp.length - 1].click({ timeout: 3000 }).catch(() => {});
  await pg.click('[data-act="close"]').catch(() => {});
  const results = [];
  let rnd = 12345 + name.length;
  const r = () => ((rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let g = 0; g < GAMES; g++) {
    const t0 = Date.now();
    if (g === 0 || !(await pg.$('[data-act="again"]'))) {
      await pg.click('[data-act="play"]', { timeout: 5000 }).catch(() => {});
      await pg.click('.sheet [data-act="pick-my"][data-id="random"]', { timeout: 3000 }).catch(() => {});
      const ai = await pg.$$('.sheet [data-act="pick-ai"]');
      if (ai.length) await ai[ai.length - 1].click({ timeout: 3000 }).catch(() => {});
      await pg.click('.sheet [data-act="pick-level"][data-id="intro"]', { timeout: 3000 }).catch(() => {});
      await pg.click('.sheet [data-act="play-go"]', { timeout: 5000 }).catch(() => {});
    } else {
      const ok = await pg.click('[data-act="again"]', { timeout: 5000 }).then(() => true, (e) => String(e).split('\n')[0]);
      if (ok !== true) {
        errors.push(`'한 판 더'를 누르지 못함 (판${g}): ${ok}`);
        await pg.screenshot({ path: `${OUT}/again-${name}-${g}.png` });
      }
    }
    // 지난 판의 '한 판 더'가 사라질 때까지 (바로 끝난 판으로 잘못 세지 않게)
    for (let i = 0; i < 50 && (await pg.$('[data-act="again"]')); i++) await pg.waitForTimeout(100);
    for (let i = 0; i < 20; i++) {
      try {
        await pg.click('[data-act="dice-go"]:not([disabled])', { timeout: 500 });
        break;
      } catch {}
    }
    let plays = 0;
    let readies = 0;
    let stuck = false;
    let lastProgress = Date.now();
    for (let guard = 0; guard < 4000; guard++) {
      if (await pg.$('[data-act="again"]')) break;
      const ready = await pg.$('[data-act="ready"]:not([disabled])');
      if (!ready) {
        if (Date.now() - lastProgress > 90000) {
          stuck = true;
          await pg.screenshot({ path: `${OUT}/stuck-${name}-${g}.png` });
          const info = await pg.evaluate(() => ({
            acts: [...document.querySelectorAll('[data-act]')].filter((e) => e.getBoundingClientRect().width).map((e) => e.dataset.act + (e.disabled ? '(off)' : '')).slice(0, 40),
            stage: !document.querySelector('#stage')?.hidden,
            ov: document.querySelector('#ov')?.innerText?.slice(0, 200),
            status: document.querySelector('.status, .pstatus')?.innerText,
          }));
          errors.push('멈춤 정보: ' + JSON.stringify(info));
          break;
        }
        await pg.waitForTimeout(150);
        continue;
      }
      lastProgress = Date.now();
      // 내 차례: 카드 몇 장을 무작위로
      const tries = Math.floor(r() * 5);
      for (let k = 0; k < tries; k++) {
        const hand = await pg.$$eval('[data-act="hand"]:not(.dim)', (els) => els.map((e) => e.dataset.uid));
        if (!hand.length) break;
        const uid = hand[Math.floor(r() * hand.length)];
        await pg.click(`[data-act="hand"][data-uid="${uid}"]`, { timeout: 3000 }).catch(() => {});
        // 여러 단계가 필요한 카드(성간 이동 등)도 있으니 빛나는 자리가 남아 있는 동안 누른다
        for (let step = 0; step < 3; step++) {
          const t = await pg.$$('.target');
          if (!t.length) break;
          await t[Math.floor(r() * t.length)].click({ timeout: 3000 }).catch(() => {});
          plays++;
          await pg.waitForTimeout(60);
        }
        // 고르는 창이 떴으면 첫 선택지
        const opt = await pg.$('.sheet .opt:not([disabled]), .sheet .btn.primary:not([disabled])');
        if (opt && !(await pg.$('[data-act="again"]'))) await opt.click({ timeout: 3000 }).catch(() => {});
        await pg.keyboard.press('Escape').catch(() => {});
      }
      if (r() < 0.03) {
        const sh = await pg.$('[data-act="shuffle"]:not([disabled])');
        if (sh) {
          await sh.click({ timeout: 3000 }).catch(() => {});
          await pg.click('[data-act="shuffle-go"]', { timeout: 3000 }).catch(() => {});
        }
      }
      await pg.click('[data-act="ready"]', { timeout: 3000 }).catch(() => {});
      readies++;
    }
    const heap = await pg.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null));
    const long = await pg.evaluate(() => {
      const l = window.__long.splice(0);
      return { n: l.length, max: Math.round(Math.max(0, ...l)), over200: l.filter((x) => x > 200).length };
    });
    const nodes = await pg.evaluate(() => document.getElementsByTagName('*').length);
    results.push({ game: g, sec: Math.round((Date.now() - t0) / 1000), plays, readies, stuck, heapMB: heap, nodes, long });
  }
  await b.close();
  return { name, results, errors: [...new Set(errors)] };
}

(async () => {
  const names = which === 'all' ? Object.keys(VIEWS) : [which];
  const all = [];
  for (const n of names) all.push(await run(n, VIEWS[n]));
  fs.writeFileSync(`${OUT}/ui-soak-${which}.json`, JSON.stringify(all, null, 1));
  for (const a of all) {
    console.log(`== ${a.name}`);
    for (const x of a.results) console.log(`  판${x.game}: ${x.sec}초 · 놓기 ${x.plays} · 준비 ${x.readies}${x.stuck ? ' · 멈춤!' : ''} · 힙 ${x.heapMB}MB · 요소 ${x.nodes} · 긴 작업 ${x.long.n}개 (최대 ${x.long.max}ms, 200ms 넘음 ${x.long.over200})`);
    console.log(`  오류 ${a.errors.length}${a.errors.length ? '\n    ' + a.errors.slice(0, 10).join('\n    ') : ''}`);
  }
  // 오류나 멈춘 판이 있으면 실패로 (2026-12-18 외부 리뷰 C04)
  if (all.some((a) => a.errors.length || a.results.some((x) => x.stuck))) process.exitCode = 1;
})();
