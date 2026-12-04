// 웹앱 아이콘 굽기 (2026-12-04 만든 사람이 고름: 유리 덱 '굴절'): 스테인드글라스 프리즘과 무지개를 화면 가득, 가장자리만 살짝 어둡게.
// 프리즘이 가운데 있어 홈 화면이 아이콘을 둥글게 잘라도(maskable) 그림의 핵심은 남는다.
// (이전: 호두나무 바탕에 금박 테, IM Fell의 M, 네 재료 문양)
// 사용: node scripts/app-icon.cjs   →  assets/app/icon-{512,192,180}.png (+ iOS 앱 아이콘 1024·띄우는 화면)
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
  // iOS 앱 (Capacitor): 앱스토어 아이콘 1024 (투명 없이) + 띄우는 화면(어두운 호두나무 바탕에 제목)
  const ios = path.join(root, 'ios/App/App/Assets.xcassets');
  if (fs.existsSync(ios)) {
    const p3 = await b.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 2 });
    await p3.setContent(html);
    await p3.waitForTimeout(150);
    await p3.screenshot({ path: path.join(ios, 'AppIcon.appiconset/AppIcon-512@2x.png') });
    await p3.close();
    // 가로 화면은 정사각형 그림의 가운데 띠(높이 약 45%)만 보이므로 제목을 가운데에 둔다
    const title = fs.readFileSync(path.join(root, 'client/title.svg'), 'utf8');
    const splash = `<!doctype html><html><head><style>
html,body{margin:0;width:2732px;height:2732px;overflow:hidden}
.s{position:relative;width:2732px;height:2732px;display:grid;place-items:center;background:
 radial-gradient(circle at 50% 50%,rgba(255,190,110,.14),transparent 45%),
 repeating-linear-gradient(91deg,rgba(0,0,0,.18) 0 8px,transparent 8px 38px,rgba(255,220,170,.035) 38px 46px,transparent 46px 100px),
 linear-gradient(#22160d,#0b0704)}
.s svg{width:1250px;height:auto;filter:drop-shadow(0 10px 14px rgba(0,0,0,.6))}
</style></head><body><div class="s">${title}</div></body></html>`;
    const p4 = await b.newPage({ viewport: { width: 2732, height: 2732 } });
    await p4.setContent(splash);
    await p4.waitForTimeout(300);
    // 한 장(JPEG)으로: 크기 배율마다 같은 그림을 세 장 두지 않는다
    const set = path.join(ios, 'Splash.imageset');
    for (const f of fs.readdirSync(set)) if (/\.(png|jpe?g)$/.test(f)) fs.rmSync(path.join(set, f));
    await p4.screenshot({ path: path.join(set, 'splash.jpg'), type: 'jpeg', quality: 86 });
    fs.writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({ images: [{ idiom: 'universal', filename: 'splash.jpg' }], info: { version: 1, author: 'xcode' } }, null, 2) + '\n');
    await p4.close();
    console.log('ios/App/App/Assets.xcassets: AppIcon 1024, Splash 2732');
  }
  await b.close();
  console.log('assets/app/icon-{512,192,180}.png');
})();
