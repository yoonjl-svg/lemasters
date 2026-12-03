// 덱 펼쳐보기 페이지를 파일 하나로 만든다.
// 사용: node scripts/build-gallery.mjs glass
//   → dist/gallery-glass.html (문서 뼈대 없는 공유 페이지용)
//   → dist/gallery-glass.full.html (그대로 열어 보는 용도)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const deckId = process.argv[2] ?? 'glass';
const deck = JSON.parse(readFileSync(join(root, 'data', 'decks', `${deckId}.json`), 'utf8'));
deck.tagline ??= `${deck.motto}. 하나하나가 강하지만 큰 일격에 깨진다.`;

const ids = new Set([...deck.cards.map((c) => c.id), deck.apex]);
const css = [];
const missing = [];
for (const id of ids) {
  const file = join(root, 'assets', 'cards', `${id}.svg`);
  if (!existsSync(file)) { missing.push(id); continue; }
  const b64 = Buffer.from(readFileSync(file)).toString('base64');
  css.push(`.a-${id}{background-image:url("data:image/svg+xml;base64,${b64}")}`);
}
if (missing.length) console.warn('그림 없음:', missing.join(', '));
// 덱마다 바탕색을 바꿀 수 있다 (deck.theme = { bg, bg2 }). 기본은 유리 덱의 밤빛 파랑.
if (deck.theme) {
  const { bg, bg2 } = deck.theme;
  const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
  css.unshift(`:root{--bg:${bg};--bg2:${bg2}}.hero-art::after{background:linear-gradient(180deg,${rgba(bg, 0.2)},${rgba(bg, 0.65)} 55%,var(--bg))}`
    + `.controls{background:${rgba(bg, 0.92)}}.tile .card{background-color:${bg2}}.big{background:${bg2}}`);
}

const title = `${deck.name} 덱 펼쳐보기`;
const page = readFileSync(join(root, 'gallery', 'template.html'), 'utf8')
  .replace('__TITLE__', title)
  .replace('/*__ART_CSS__*/', () => css.join('\n'))
  .replace('/*__DATA__*/null', () => JSON.stringify(deck).replace(/</g, '\\u003c'));

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', `gallery-${deckId}.html`), page);
const full = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${page}`
  .replace('</style>', '</style></head><body>') + '</body></html>';
writeFileSync(join(root, 'dist', `gallery-${deckId}.full.html`), full);
console.log(`dist/gallery-${deckId}.html ${(page.length / 1024).toFixed(0)}KB, 카드 ${deck.cards.length}종`);
