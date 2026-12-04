// 웹앱 아이콘 굽기 (2026-12-04 만든 사람이 고름: 유리 덱 '굴절'): 스테인드글라스 프리즘과 무지개를 화면 가득, 가장자리만 살짝 어둡게.
// 프리즘이 가운데 있어 홈 화면이 아이콘을 둥글게 잘라도(maskable) 그림의 핵심은 남는다.
// (이전: 호두나무 바탕에 금박 테, IM Fell의 M, 네 재료 문양)
// 사용: node scripts/app-icon.cjs   →  assets/app/icon-{512,192,180}.png
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const art = fs.readFileSync(path.join(root, 'assets/cards/refraction.svg'), 'utf8');
// 그림 단위(300×400)에서 자를 정사각형: 가운데 x, y, 한 변
const [cx, cy, side] = [150, 195, 230];
const k = 512 / side;

const html = `<!doctype html><html><head><style>
html,body{margin:0;width:512px;height:512px;overflow:hidden;background:#141a2b}
.i{position:relative;width:512px;height:512px;overflow:hidden}
.a{position:absolute;left:${-(cx - side / 2) * k}px;top:${-(cy - side / 2) * k}px;width:${300 * k}px;height:${400 * k}px}
.a svg{width:100%;height:100%;display:block}
.v{position:absolute;inset:0;box-shadow:inset 0 0 90px rgba(0,0,0,.42)}
</style></head><body><div class="i"><div class="a">${art}</div><div class="v"></div></div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 512, height: 512 } });
  await pg.setContent(html);
  await pg.waitForTimeout(200);
  const out = path.join(root, 'assets/app');
  fs.mkdirSync(out, { recursive: true });
  for (const size of [512, 192, 180]) {
    const p2 = await b.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: size / 512 });
    await p2.setContent(html);
    await p2.waitForTimeout(150);
    await p2.screenshot({ path: path.join(out, `icon-${size}.png`) });
    await p2.close();
  }
  await b.close();
  console.log('assets/app/icon-{512,192,180}.png');
})();
