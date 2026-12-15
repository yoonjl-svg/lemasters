// 글꼴 규칙 점검: 화면에 찍힌 글자가 정한 글꼴로 나오는지 브라우저에 직접 묻는다.
//  - 로마자(A–Z, a–z)는 IM Fell English
//  - 숫자는 본문 글꼴(마루부리)
//  - 시스템 글꼴로 빠지는 글자가 없을 것
// 사용: npm run build && node scripts/font-audit.cjs [dist/game.html]
const { chromium } = require('playwright');
const path = require('path');

const LATIN = 'IM FELL English';
const BODY = /MaruBuri/;

(async () => {
  const file = path.resolve(process.argv[2] ?? 'dist/game.html');
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 844, height: 390 } });
  await pg.goto('file://' + file);
  await pg.waitForTimeout(400);
  const cdp = await pg.context().newCDPSession(pg);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const problems = [];
  let checked = 0;

  async function audit(scene) {
    await pg.evaluate(() => document.fonts.ready);
    const texts = await pg.evaluate(() => {
      document.querySelectorAll('[data-audit]').forEach((e) => e.removeAttribute('data-audit'));
      const out = [];
      for (const el of document.querySelectorAll('#table *')) {
        const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
        if (!own) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
        el.setAttribute('data-audit', String(out.length));
        out.push(own);
      }
      return out;
    });
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-audit]' });
    for (let i = 0; i < nodeIds.length; i++) {
      const t = texts[i];
      // 점검하는 사이에 화면이 다시 그려져 사라진 글자는 건너뛴다 (결투 무대는 계속 움직인다)
      let fonts;
      try {
        ({ fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: nodeIds[i] }));
      } catch {
        continue;
      }
      const names = fonts.map((f) => f.familyName);
      checked++;
      const sys = fonts.filter((f) => !f.isCustomFont).map((f) => f.familyName);
      if (sys.length) problems.push(`[${scene}] 시스템 글꼴 ${sys.join(', ')}: "${t.slice(0, 30)}"`);
      if (/[A-Za-z]/.test(t) && !names.includes(LATIN)) problems.push(`[${scene}] 로마자가 IM Fell이 아님 (${names.join(', ')}): "${t.slice(0, 30)}"`);
      if (/[0-9]/.test(t) && !names.some((n) => BODY.test(n))) problems.push(`[${scene}] 숫자가 본문 글꼴이 아님 (${names.join(', ')}): "${t.slice(0, 30)}"`);
    }
  }

  await audit('시작 화면');
  await pg.click('[data-act="menu"]');
  await audit('설정');
  await pg.click('[data-act="close"]');
  // 첫 화면의 Play → Play 창의 시작 (2026-12-05)
  await pg.click('[data-act="play"]');
  await pg.click('[data-act="play-go"]');
  for (let i = 0; i < 12; i++) {
    try {
      await pg.click('[data-act="dice-go"]:not([disabled])', { timeout: 600 });
      break;
    } catch {}
  }
  let stage = false;
  let board = false;
  for (let turn = 0; turn < 40 && !stage; turn++) {
    for (let i = 0; i < 100; i++) {
      if (await pg.$('#stage:not([hidden]) .coin')) break;
      if (await pg.$('[data-act="ready"]:not([disabled])')) break;
      if (await pg.$('[data-act="again"]')) break;
      await pg.waitForTimeout(150);
    }
    // 결투 무대가 열리기 전에 판이 끝나면 (사건의 지평선으로 전투가 멈추는 판 등) 더 기다리지 않는다 (2026-12-07: 턴마다 15초씩 40번을 기다려 멈춘 것처럼 보였다)
    if (await pg.$('[data-act="again"]')) break;
    if (await pg.$('#stage:not([hidden]) .coin')) {
      await pg.waitForTimeout(2200);
      await audit('결투 무대');
      stage = true;
      break;
    }
    // 판과 살펴보기는 내 차례가 처음 왔을 때 본다 (2026-12-03: 1코스트 카드가 늘어 첫 턴부터 결투가 나서,
    // 둘째 턴에 보던 때는 결투 무대에서 먼저 멈춰 이 둘을 건너뛰었다)
    if (!board && (await pg.$('[data-act="ready"]:not([disabled])'))) {
      board = true;
      await audit('판');
      const h = await pg.$('[data-act="hand"]');
      if (h) {
        await h.click();
        await audit('살펴보기');
        await pg.click('[data-act="close-insp"]').catch(() => {});
      }
    }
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
  await b.close();
  console.log(`글자 덩이 ${checked}개 점검${stage ? '' : ' (결투 무대는 못 봄)'}`);
  // 화면에 다 나오지 않는 글자(캐릭터 대사 등)도 글꼴 묶음에 있는지 (2026-12-15: '앙'이 시스템 글꼴로 찍혔다)
  try {
    require('child_process').execSync('python3 scripts/fonts.py --check', { cwd: require('path').join(__dirname, '..'), stdio: 'pipe' });
  } catch (e) {
    problems.push(String(e.stdout || e.message).trim());
  }
  if (problems.length) {
    console.log([...new Set(problems)].join('\n'));
    process.exit(1);
  }
  console.log('문제 없음');
})();
