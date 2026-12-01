// 웹앱 아이콘 굽기: 호두나무 바탕에 금박 테, IM Fell의 M, 아래에 네 재료 문양.
// 홈 화면이 아이콘을 둥글게 잘라도(maskable) 안 잘리도록 가운데 70% 안에만 그린다.
// 사용: node scripts/app-icon.cjs   →  assets/app/icon-{512,192,180}.png
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const fell = fs.readFileSync(path.join(root, 'assets/fonts/fell.woff2')).toString('base64');
const emblems = fs.readFileSync(path.join(root, 'client/emblems.svg'), 'utf8');

const html = `<!doctype html><html><head><style>
@font-face{font-family:'Fell';src:url(data:font/woff2;base64,${fell}) format('woff2')}
html,body{margin:0;width:512px;height:512px;overflow:hidden}
.i{position:relative;width:512px;height:512px;background:
 radial-gradient(circle at 50% 42%,rgba(255,190,110,.18),transparent 60%),
 repeating-linear-gradient(91deg,rgba(0,0,0,.18) 0 3px,transparent 3px 14px,rgba(255,220,170,.04) 14px 17px,transparent 17px 38px),
 linear-gradient(#2b1c11,#170f08)}
.ring{position:absolute;left:78px;top:78px;width:356px;height:356px;border-radius:50%;box-shadow:0 0 0 3px #8d6a2b,inset 0 0 0 10px rgba(0,0,0,.25),inset 0 0 0 12px #c9a453,inset 0 0 40px rgba(0,0,0,.45)}
.m{position:absolute;left:0;right:0;top:118px;text-align:center;font:400 230px/1 'Fell',serif;
 background:linear-gradient(#f7e7b0,#d9b462 45%,#9a7330 55%,#ecd497);-webkit-background-clip:text;background-clip:text;color:transparent;
 -webkit-text-stroke:2px #3a2410;filter:drop-shadow(0 4px 4px rgba(0,0,0,.55))}
.e{position:absolute;left:50%;top:352px;width:160px;margin-left:-80px}
.e svg{width:160px;height:31px}
</style></head><body><div class="i"><div class="ring"></div><div class="m">M</div><div class="e">${emblems}</div></div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 512, height: 512 } });
  await pg.setContent(html);
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForTimeout(200);
  const out = path.join(root, 'assets/app');
  fs.mkdirSync(out, { recursive: true });
  for (const size of [512, 192, 180]) {
    const p2 = await b.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: size / 512 });
    await p2.setContent(html);
    await p2.evaluate(() => document.fonts.ready);
    await p2.waitForTimeout(150);
    await p2.screenshot({ path: path.join(out, `icon-${size}.png`) });
    await p2.close();
  }
  await b.close();
  console.log('assets/app/icon-{512,192,180}.png');
})();
