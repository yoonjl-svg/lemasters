// 카드 그림은 카드 ID로 연결한다. 원본은 assets/cards/<카드ID>.svg (화풍 생성기가 그린 벡터),
// 화면에는 미리 구운 비트맵 assets/raster/<카드ID>.webp를 쓴다 (npm run raster).
// 복잡한 SVG를 애니메이션 중에 계속 다시 그리면 휴대폰에서 끊기기 때문이다.
const files = import.meta.glob('../assets/raster/*.{webp,png,jpg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const urls: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const m = path.match(/\/([\w-]+)\.\w+$/);
  if (m) urls[m[1]] = url;
}

export const ART_IDS = new Set(Object.keys(urls));
export const artUrl = (id: string | null | undefined): string | null => (id && urls[id]) || null;

/** 그림이 있으면 그 카드의 CSS 클래스, 없으면 빈 문자열 */
export const artClass = (id: string | null | undefined): string => {
  // 용광로가 합친 장비(alloy:망치+판금 갑옷…)는 맨 왼쪽 장비 그림에 쇳물 빛을 덧씌운다
  if (id && id.startsWith('alloy:')) {
    const first = id.slice(6).split('+')[0];
    return ART_IDS.has(first) ? ` art art-${first} fused` : '';
  }
  // 초신성 폭발 (2026-12-17): 'dm_burst:<피해>:<수치>'는 모두 같은 그림
  if (id && id.startsWith('dm_burst:')) return ART_IDS.has('dm_burst') ? ' art art-dm_burst' : '';
  return id && ART_IDS.has(id) ? ` art art-${id}` : '';
};

/** 같은 그림의 다른 색 (2026-12-18 만든 사람: 재미 요소로). 사출 공장이 찍어낸 비용 0 아크릴 인형은 청록 (`_free`),
 *  업그레이드로 2세대 이상이 된 히드라는 금빛 (`_gen`, 세대마다 같은 그림). 그 그림이 없는 카드는 원래 그림 */
export function skin(id: string, o: { free?: boolean; ascend?: number } = {}): string {
  const alt = o.free ? `${id}_free` : o.ascend ? `${id}_gen` : '';
  return alt && ART_IDS.has(alt) ? alt : id;
}

export function injectArtStyles(): void {
  const css = Object.entries(urls)
    .map(([id, url]) => `.art-${id}{background-image:url("${url.replace(/"/g, '%22')}")}`)
    .join('\n');
  const el = document.createElement('style');
  el.textContent = css;
  document.head.appendChild(el);
}
