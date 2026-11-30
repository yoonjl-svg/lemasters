// SVG 그림을 PNG로 굽는다 (그림에서 색을 뽑아 다시 짓는 생성기용).
// 사용: node rasterize.cjs <svg 폴더> <png 폴더> <배율> [카드ID,...]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [src, dst, scale = '2', only] = process.argv.slice(2);
const ids = only ? only.split(',') : fs.readdirSync(src).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));
(async () => {
  fs.mkdirSync(dst, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 300, height: 400 }, deviceScaleFactor: Number(scale) });
  for (const id of ids) {
    const uri = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(src, `${id}.svg`)).toString('base64');
    await p.setContent(`<body style="margin:0"><img src="${uri}" width="300" height="400" style="display:block"></body>`);
    await p.waitForTimeout(120);
    await p.screenshot({ path: path.join(dst, `${id}.png`) });
  }
  await b.close();
})();
