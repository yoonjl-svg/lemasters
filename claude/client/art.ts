// 카드 그림은 카드 ID로 연결한다: assets/cards/<카드ID>.<png|webp|jpg|svg>
// 같은 ID에 래스터 그림이 있으면 SVG보다 먼저 쓴다. 파일만 바꾸면 그림이 바뀐다.
const files = import.meta.glob('../assets/cards/*.{svg,png,webp,jpg,jpeg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const RANK: Record<string, number> = { png: 2, webp: 2, jpg: 2, jpeg: 2, svg: 1 };
const best: Record<string, { url: string; rank: number }> = {};
for (const [path, url] of Object.entries(files)) {
  const m = path.match(/\/([\w-]+)\.(\w+)$/);
  if (!m) continue;
  const [, id, ext] = m;
  const rank = RANK[ext.toLowerCase()] ?? 0;
  if (!best[id] || rank > best[id].rank) best[id] = { url, rank };
}

export const ART_IDS = new Set(Object.keys(best));

/** 그림이 있으면 그 카드의 CSS 클래스, 없으면 빈 문자열 */
export const artClass = (id: string | null | undefined): string => (id && ART_IDS.has(id) ? ` art art-${id}` : '');

export function injectArtStyles(): void {
  const css = Object.entries(best)
    .map(([id, { url }]) => `.art-${id}{background-image:url("${url.replace(/"/g, '%22')}") !important}`)
    .join('\n');
  const el = document.createElement('style');
  el.textContent = css;
  document.head.appendChild(el);
}
