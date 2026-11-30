// 카드 그림 검토용 한 장짜리 시트를 만든다.
// 각 카드마다 큰 그림(225x300)과 판 위 작은 카드 크기의 가운데 띠(63x44)를 나란히 보여준다.
// 작은 띠에서 주제가 읽히지 않으면 구도를 고쳐야 한다.
//
// 사용: node contact_sheet.cjs <svg 폴더> <출력 png> [카드ID,카드ID,...]
// 필요: playwright (require('playwright')가 되는 환경)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [dir, out, only] = process.argv.slice(2);
if (!dir || !out) {
  console.error('사용: node contact_sheet.cjs <svg 폴더> <출력 png> [카드ID,...]');
  process.exit(1);
}
const filter = only ? new Set(only.split(',')) : null;

(async () => {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.svg') && (!filter || filter.has(f.replace(/\.svg$/, '')))).sort();
  const cells = files
    .map((f) => {
      const uri = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
      return `<figure><img src="${uri}" width="225" height="300"><div class="row"><div class="thumb" style="background-image:url('${uri}')"></div><figcaption>${f.replace('.svg', '')}</figcaption></div></figure>`;
    })
    .join('');
  const html = `<html><body style="margin:0;background:#1d1f24;color:#e8e8e8;font:12px sans-serif;display:flex;flex-wrap:wrap;gap:12px;padding:12px">
  <style>figure{margin:0}.row{display:flex;gap:8px;align-items:center;margin-top:5px}.thumb{width:63px;height:44px;background-size:cover;background-position:50% 38%;border-radius:4px;flex:none}</style>${cells}</body></html>`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 980, height: 720 } });
  await page.setContent(html);
  await page.waitForTimeout(500);
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  console.log(`${files.length}장 → ${out}`);
})();
