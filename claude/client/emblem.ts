// 세력의 도상 (2026-12 무렵 첫 화면의 제목 아래 장식으로 만든 것: client/emblems.svg에 넷이 한 줄로 놓여 있다).
// 점과 선으로 지은 작은 무늬: 유리는 깨진 조각, 강철은 강판, 실리콘은 육각 결정, 플라스틱은 사슬.
// 여기서는 세력 하나씩 떼어 쓴다 (2027-01-02 만든 사람: '세력 탭에 색 대신 전에 만들었던 도상을 써봐. 메인 타이틀 밑에 있는').
// 선은 글자색(currentColor)을 따르고 점은 금빛이라, 밝은 종이 위에서도 어두운 나무 위에서도 읽힌다.
// 중립에는 도상이 없었다: 중립 카드의 선판화가 가로선 한 줄로 짓는 그림이라, 가로선 하나에 점 셋으로 지었다.
const SHAPES: Record<string, { box: string; lines: string; dots: [number, number][] }> = {
  glass: { box: '3 0 22 24', lines: 'M7 8L13 3L20 6L19 15L10 17ZM10 17L8 22M20 6L23 3', dots: [[7, 8], [13, 3], [20, 6], [19, 15], [10, 17]] },
  steel: { box: '35 1 22 22', lines: 'M38 4H54V20H38Z', dots: [[38, 4], [54, 4], [54, 20], [38, 20], [46, 12]] },
  silicon: { box: '67 1 22 22', lines: 'M78 3.5L85.4 7.8V16.2L78 20.5L70.6 16.2V7.8Z', dots: [[78, 3.5], [85.4, 7.8], [85.4, 16.2], [78, 20.5], [70.6, 16.2], [70.6, 7.8]] },
  plastic: { box: '95 1 30 22', lines: 'M98 15L103 9L108 15L113 9L118 15L123 9', dots: [[98, 15], [103, 9], [108, 15], [113, 9], [118, 15]] },
  neutral: { box: '0 1 26 22', lines: 'M3 12H23', dots: [[3, 12], [13, 12], [23, 12]] },
};
/** 그 세력의 도상 (없는 이름이면 빈 글) */
export function emblemSvg(id: string): string {
  const s = SHAPES[id];
  if (!s) return '';
  return `<svg class="emb" viewBox="${s.box}" aria-hidden="true"><path d="${s.lines}"/>${s.dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.1"/>`).join('')}</svg>`;
}
