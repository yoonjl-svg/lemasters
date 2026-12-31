// 시나리오의 지도 (2027-01-01 만든 사람: '튜토리얼 같은 시작 팝업 싫어. 더 이미지적으로... 지도나 맵이 표현된다거나').
// 밤의 선판화: 별이 떨어지는 하늘, 가로 결로 새긴 언덕, 별의 조각을 따라가는 길. 단계의 자리는 960×540 안에 두고,
// 그림은 그 둘레로 넉넉히(1280×720) 그린다: 탁자는 화면 비율에 따라 가로 1280, 세로 720까지 늘어난다 (main.ts fit).
// 그림과 단계의 자리는 같은 눈금이라 어느 화면에서도 어긋나지 않는다 (2027-01-01: 처음엔 그림만 늘어나 길과 얼굴이 어긋났다).
// 그림은 코드로 짓는다 (같은 씨앗이면 같은 그림). 단계의 얼굴과 이름은 화면(main.ts)이 이 위에 얹는다.

/** 단계의 자리 (1단계부터). 아래에서 굽이쳐 올라 별이 지는 곳에 닿는다 */
export const MAP_AT: [number, number][] = [
  [122, 440],
  [296, 404],
  [474, 444],
  [654, 408],
  [820, 322],
  [646, 250],
  [466, 288],
  [288, 236],
  [704, 118],
];

/** 그림이 덮는 넓이: 단계의 자리(0~960, 0~540) 둘레로 가로 160, 세로 90씩 더 */
export const MAP_BOX = { x: -160, y: -90, w: 1280, h: 720 };

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const f = (n: number): string => n.toFixed(1);

/** 점들을 부드럽게 잇는 길 (Catmull-Rom → 3차 곡선) */
function trail(pts: [number, number][]): string {
  if (pts.length < 2) return '';
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const k = 0.2;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) * k)} ${f(p1[1] + (p2[1] - p0[1]) * k)} ${f(p2[0] - (p3[0] - p1[0]) * k)} ${f(p2[1] - (p3[1] - p1[1]) * k)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

/** 언덕 한 겹: 능선의 높이 */
type Ridge = { base: number; a1: number; f1: number; p1: number; a2: number; f2: number; p2: number };
const ridgeY = (r: Ridge, x: number): number => r.base + r.a1 * Math.sin(x / r.f1 + r.p1) + r.a2 * Math.sin(x / r.f2 + r.p2);

/** 지도 그림. lit = 밝힐 길의 끝 단계 (깬 단계 다음, 지금 도전할 곳까지) */
export function mapSvg(lit: number, id = 'mp'): string {
  const R = rng(20270101);
  const end = MAP_AT[MAP_AT.length - 1];
  // 별: 위쪽 하늘에 촘촘하고 언덕 쪽으로 성기다
  let stars = '';
  for (let i = 0; i < 260; i++) {
    const x = MAP_BOX.x + R() * MAP_BOX.w;
    const y = MAP_BOX.y + R() * R() * 420;
    const r = 0.35 + R() * R() * 1.25;
    const o = 0.25 + R() * 0.7;
    stars += `<circle cx="${f(x)}" cy="${f(y)}" r="${r.toFixed(2)}" fill="${R() < 0.3 ? '#c8d6ff' : '#f6ecd2'}" opacity="${o.toFixed(2)}"/>`;
  }
  // 큰 별 몇 개는 네 갈래로 반짝인다
  for (let i = 0; i < 9; i++) {
    const x = MAP_BOX.x + 40 + R() * (MAP_BOX.w - 80);
    const y = MAP_BOX.y + 30 + R() * 280;
    const s = 3 + R() * 3.5;
    stars += `<path d="M${f(x)} ${f(y - s)} L${f(x + s * 0.18)} ${f(y - s * 0.18)} L${f(x + s)} ${f(y)} L${f(x + s * 0.18)} ${f(y + s * 0.18)} L${f(x)} ${f(y + s)} L${f(x - s * 0.18)} ${f(y + s * 0.18)} L${f(x - s)} ${f(y)} L${f(x - s * 0.18)} ${f(y - s * 0.18)}Z" fill="#fbf3dc" opacity="${(0.5 + R() * 0.4).toFixed(2)}"/>`;
  }
  // 떨어지는 별: 왼쪽 위에서 비스듬히 내려 별이 지는 곳 둘레에 진다. 하나는 크게, 바로 그 자리로
  let meteors = '';
  const streak = (ex: number, ey: number, len: number, ang: number, w: number, o: number): void => {
    const sx = ex - Math.cos(ang) * len;
    const sy = ey - Math.sin(ang) * len;
    meteors += `<line x1="${f(sx)}" y1="${f(sy)}" x2="${f(ex)}" y2="${f(ey)}" stroke="url(#${id}-mt)" stroke-width="${w.toFixed(2)}" stroke-linecap="round" opacity="${o.toFixed(2)}"/><circle cx="${f(ex)}" cy="${f(ey)}" r="${(w * 0.9).toFixed(2)}" fill="#fffbe9" opacity="${Math.min(1, o + 0.2).toFixed(2)}"/>`;
  };
  for (let i = 0; i < 9; i++) streak(end[0] - 300 + R() * 520, 26 + R() * (end[1] - 40), 46 + R() * 90, 0.52 + R() * 0.2, 0.9 + R() * 1.1, 0.4 + R() * 0.45);
  streak(end[0] - 26, end[1] - 44, 210, 0.6, 2.6, 0.95);
  // 언덕: 뒤에서 앞으로 네 겹. 겹마다 어두운 덩어리 위에 가로 결을 새긴다 (중립 카드의 선판화와 같은 손)
  const X0 = MAP_BOX.x;
  const X1 = MAP_BOX.x + MAP_BOX.w;
  const Y1 = MAP_BOX.y + MAP_BOX.h;
  const ridges: Ridge[] = [
    { base: 190, a1: 22, f1: 210, p1: 0.6, a2: 9, f2: 61, p2: 1.9 },
    { base: 268, a1: 26, f1: 170, p1: 2.4, a2: 10, f2: 53, p2: 0.4 },
    { base: 352, a1: 24, f1: 230, p1: 4.1, a2: 8, f2: 47, p2: 2.8 },
    { base: 446, a1: 18, f1: 190, p1: 1.2, a2: 7, f2: 71, p2: 5.0 },
  ];
  const fills = ['#141126', '#17122a', '#1b1424', '#1e1519'];
  let hills = '';
  ridges.forEach((r, k) => {
    let top = '';
    for (let x = X0; x <= X1; x += 16) top += `${x === X0 ? 'M' : 'L'}${x} ${f(ridgeY(r, x))} `;
    hills += `<path d="${top}L${X1} ${Y1} L${X0} ${Y1}Z" fill="${fills[k]}"/>`;
    const lines = 7 + k;
    for (let j = 0; j < lines; j++) {
      const off = j * (5 + k * 1.4) + j * j * 0.5;
      // 결은 군데군데 끊긴다: 새긴 자국처럼
      let d = '';
      let pen = false;
      for (let x = X0; x <= X1; x += 12) {
        const gap = Math.sin(x / (37 + j * 5) + k * 2 + j * 1.3) > 0.82 - j * 0.03;
        const y = ridgeY(r, x) + off + Math.sin(x / 29 + j) * 0.8;
        if (gap) pen = false;
        else {
          d += `${pen ? 'L' : 'M'}${x} ${f(y)} `;
          pen = true;
        }
      }
      hills += `<path d="${d}" fill="none" stroke="#e9dcbc" stroke-width="${j === 0 ? 1.1 : 0.8}" opacity="${Math.max(0.04, 0.3 - j * 0.03 - (3 - k) * 0.03).toFixed(2)}"/>`;
    }
  });
  const whole = trail(MAP_AT);
  const bright = trail(MAP_AT.slice(0, Math.max(1, Math.min(MAP_AT.length, lit))));
  const box = `x="${MAP_BOX.x}" y="${MAP_BOX.y}" width="${MAP_BOX.w}" height="${MAP_BOX.h}"`;
  return `<svg class="mp-art" viewBox="${MAP_BOX.x} ${MAP_BOX.y} ${MAP_BOX.w} ${MAP_BOX.h}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07061a"/><stop offset="0.45" stop-color="#151033"/><stop offset="0.78" stop-color="#241733"/><stop offset="1" stop-color="#2a1a1c"/></linearGradient>
      <radialGradient id="${id}-fall" cx="${end[0]}" cy="${end[1]}" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe9b8" stop-opacity="0.5"/><stop offset="0.25" stop-color="#c99bd8" stop-opacity="0.22"/><stop offset="1" stop-color="#3a2a6a" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}-mt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d8" stop-opacity="0"/><stop offset="1" stop-color="#fff6d8" stop-opacity="1"/></linearGradient>
    </defs>
    <rect ${box} fill="url(#${id}-sky)"/>
    ${stars}
    <rect ${box} fill="url(#${id}-fall)"/>
    ${meteors}
    ${hills}
    <path d="${whole}" fill="none" stroke="#e9dcbc" stroke-width="2" stroke-dasharray="2 9" stroke-linecap="round" opacity="0.38"/>
    ${lit > 1 ? `<path d="${bright}" fill="none" stroke="#f1d48a" stroke-width="2.6" stroke-dasharray="3 8" stroke-linecap="round" opacity="0.95"/>` : ''}
  </svg>`;
}

// ── 둘째 시안 (2027-01-01 만든 사람: '다른 시안도 하나 더 해봐. 비교할 만한 차이를 지닌 것으로'): 탁자 위에 펼친 종이 성도 ──
// 첫째가 화면 가득한 밤의 풍경이라면, 이쪽은 탁자에 놓인 물건이다: 먹으로 그린 별자리판. 단계는 별이고, 깬 데까지 붉은 먹으로 선을 긋는다.
// 별들은 가장자리에서 돌아 들어가 한가운데(별이 지는 곳)에 닿는다. 종이는 912×476

/** 성도의 한가운데와 바깥 원의 반지름 */
export const CHART = { w: 912, h: 476, cx: 536, cy: 240, r: 212 };
/** 성도 위 단계의 자리: 바깥에서 한 바퀴 남짓 돌아 들어간다 */
export const CHART_AT: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let k = 0; k < 8; k++) {
    const a = ((196 + k * 52) * Math.PI) / 180;
    const r = 192 - k * 16;
    out.push([CHART.cx + Math.cos(a) * r, CHART.cy + Math.sin(a) * r * 0.98]);
  }
  out.push([CHART.cx, CHART.cy]);
  return out;
})();

/** 성도 그림 (먹선). lit = 붉은 선을 그을 끝 단계 */
export function chartSvg(lit: number): string {
  const R = rng(1227);
  const { w, h, cx, cy, r } = CHART;
  const ink = '#3a2a1a';
  let g = '';
  // 바깥 겹테와 눈금
  g += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ink}" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="${r - 9}" fill="none" stroke="${ink}" stroke-width="0.7"/>`;
  for (let d = 0; d < 360; d += 5) {
    const a = (d * Math.PI) / 180;
    const long = d % 15 === 0;
    const r0 = r - (long ? 9 : 5);
    g += `<line x1="${f(cx + Math.cos(a) * r0)}" y1="${f(cy + Math.sin(a) * r0)}" x2="${f(cx + Math.cos(a) * r)}" y2="${f(cy + Math.sin(a) * r)}" stroke="${ink}" stroke-width="${long ? 0.9 : 0.5}"/>`;
  }
  // 위도 원과 시간 선 (옅게)
  for (const rr of [158, 104, 50]) g += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="${ink}" stroke-width="0.6" opacity="0.32"/>`;
  for (let d = 0; d < 360; d += 30) {
    const a = (d * Math.PI) / 180;
    g += `<line x1="${f(cx + Math.cos(a) * 50)}" y1="${f(cy + Math.sin(a) * 50)}" x2="${f(cx + Math.cos(a) * (r - 9))}" y2="${f(cy + Math.sin(a) * (r - 9))}" stroke="${ink}" stroke-width="0.5" opacity="0.26"/>`;
  }
  // 황도: 비껴 놓인 원 (점선)
  g += `<circle cx="${cx - 34}" cy="${cy + 22}" r="${r - 52}" fill="none" stroke="${ink}" stroke-width="0.7" stroke-dasharray="1.5 5" opacity="0.5"/>`;
  // 잔별: 먹점과 작은 네 갈래 별
  for (let i = 0; i < 130; i++) {
    const a = R() * Math.PI * 2;
    const rr = Math.sqrt(R()) * (r - 14);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    const s = 0.5 + R() * R() * 1.6;
    if (R() < 0.14) {
      const q = 2.2 + R() * 2.4;
      g += `<path d="M${f(x)} ${f(y - q)} L${f(x + q * 0.2)} ${f(y - q * 0.2)} L${f(x + q)} ${f(y)} L${f(x + q * 0.2)} ${f(y + q * 0.2)} L${f(x)} ${f(y + q)} L${f(x - q * 0.2)} ${f(y + q * 0.2)} L${f(x - q)} ${f(y)} L${f(x - q * 0.2)} ${f(y - q * 0.2)}Z" fill="${ink}" opacity="0.55"/>`;
    } else g += `<circle cx="${f(x)}" cy="${f(y)}" r="${s.toFixed(2)}" fill="${ink}" opacity="${(0.25 + R() * 0.45).toFixed(2)}"/>`;
  }
  // 떨어지는 별의 자취: 오른쪽 위 귀퉁이에서 한가운데로 (붓으로 그은 점선과 꼬리)
  g += `<path d="M${w - 60} 26 Q ${cx + 150} ${cy - 150} ${cx + 12} ${cy - 10}" fill="none" stroke="#8c2f1f" stroke-width="1.1" stroke-dasharray="7 5" opacity="0.7"/>`;
  // 별자리의 선: 깬 데까지 붉은 먹, 남은 길은 옅은 점선
  const seg = (a: [number, number], b: [number, number], on: boolean) =>
    `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${on ? '#8c2f1f' : ink}" stroke-width="${on ? 1.8 : 0.9}" ${on ? '' : 'stroke-dasharray="2 6"'} opacity="${on ? 0.92 : 0.45}" stroke-linecap="round"/>`;
  for (let k = 0; k < CHART_AT.length - 1; k++) g += seg(CHART_AT[k], CHART_AT[k + 1], k + 2 <= lit);
  return `<svg class="ch-art" viewBox="0 0 ${w} ${h}" aria-hidden="true">${g}</svg>`;
}
