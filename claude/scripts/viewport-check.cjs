// 화면 크기 점검: 휴대폰·태블릿에서 흔한 보기 크기마다 한 판을 열어
//  1) 탁자가 화면 밖으로 넘치지 않는지
//  2) 꼭 보여야 할 것(봉인 단추, 손 안 이름, 장부 숫자, 전략 칸, 최근 기록)이 화면 안에 다 들어오는지
// 를 확인하고, 크기별 캡처를 한 장으로 묶는다.
// 사용: npm run build && node scripts/viewport-check.cjs [dist/game.html] [캡처 폴더]
const { chromium } = require('playwright');
const path = require('path');

// [이름, 너비, 높이] (CSS 픽셀, 가로 화면)
const SIZES = [
  ['아이폰 Pro Max · 홈 화면 앱', 932, 430],
  ['아이폰 Pro Max · 사파리', 932, 380],
  ['아이폰 Pro Max · Claude 앱', 932, 322],
  ['아이폰 기본 · 홈 화면 앱', 844, 390],
  ['아이폰 기본 · Claude 앱', 844, 290],
  ['아이폰 SE · 사파리', 667, 330],
  ['안드로이드 · 크롬', 800, 340],
  ['아이패드 가로', 1180, 820],
  ['노트북', 1440, 820],
];
const MUST = ['.seal', '.hcard .snm', '.ledger .cnt', '.tz.me .tslots', '.tz.opp .tslots', '.recent', '.lane .land'];

(async () => {
  const file = path.resolve(process.argv[2] ?? 'dist/game.html');
  const out = process.argv[3];
  const b = await chromium.launch();
  const problems = [];
  const shots = [];
  for (const [name, w, h] of SIZES) {
    const pg = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true });
    const errs = [];
    pg.on('pageerror', (e) => errs.push(String(e)));
    await pg.goto('file://' + file);
    await pg.waitForTimeout(300);
    // 첫 화면의 Play → Play 창의 시작 (2026-12-05)
    await pg.click('[data-act="play"]');
    await pg.click('[data-act="play-go"]');
    for (let i = 0; i < 40; i++) {
      try {
        await pg.click('[data-act="dice-go"]:not([disabled])', { timeout: 600 });
        break;
      } catch {}
    }
    await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 20000 }).catch(() => errs.push('판이 시작되지 않았다'));
    await pg.waitForTimeout(500);
    const r = await pg.evaluate((must) => {
      const vw = innerWidth, vh = innerHeight;
      const t = document.getElementById('table').getBoundingClientRect();
      const out = { table: [Math.round(t.left), Math.round(t.top), Math.round(t.right), Math.round(t.bottom)], miss: [] };
      for (const sel of must) {
        const els = [...document.querySelectorAll(sel)];
        if (!els.length) { out.miss.push(sel + ' 없음'); continue; }
        for (const el of els) {
          const r = el.getBoundingClientRect();
          if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) { out.miss.push(`${sel} 화면 밖 (${Math.round(r.top)}~${Math.round(r.bottom)} / ${vh})`); break; }
        }
      }
      out.over = t.left < -1 || t.top < -1 || t.right > vw + 1 || t.bottom > vh + 1;
      return out;
    }, MUST);
    if (r.over) problems.push(`${name} ${w}×${h}: 탁자가 화면 밖으로 넘침 ${r.table}`);
    for (const m of r.miss) problems.push(`${name} ${w}×${h}: ${m}`);
    for (const e of errs) problems.push(`${name}: 페이지 오류 ${e}`);
    if (out) {
      const p = path.join(out, `vp_${w}x${h}.png`);
      await pg.screenshot({ path: p });
      shots.push([name, w, h, p]);
    }
    await pg.close();
  }
  if (out) {
    // 크기별 캡처를 한 장에 (축소해서 나란히)
    const pg = await b.newPage({ viewport: { width: 1400, height: 400 } });
    const fs = require('fs');
    const html = `<body style="margin:0;background:#222;font:14px sans-serif;color:#eee;display:flex;flex-wrap:wrap;gap:14px;padding:14px;width:1372px">${shots
      .map(([n, w, h, p]) => `<figure style="margin:0"><img src="data:image/png;base64,${fs.readFileSync(p).toString('base64')}" style="width:${Math.round(w * 0.48)}px;height:${Math.round(h * 0.48)}px;display:block;outline:1px solid #666"><figcaption>${n} ${w}×${h}</figcaption></figure>`)
      .join('')}</body>`;
    await pg.setContent(html);
    await pg.screenshot({ path: path.join(out, 'viewports.png'), fullPage: true });
  }
  await b.close();
  console.log(`화면 크기 ${SIZES.length}가지 점검`);
  if (problems.length) {
    console.log(problems.join('\n'));
    process.exit(1);
  }
  console.log('문제 없음');
})();
