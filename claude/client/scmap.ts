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

/** 지도 그림. lit = 밝힐 길의 끝 단계 (깬 단계 다음, 지금 도전할 곳까지).
 *  draw = 밝은 길이 처음부터 그어진다 (지도에 들어설 때), calm = 시즌을 다 깬 뒤의 하늘 (떨어지는 별이 없고 별이 더 밝다) */
export function mapSvg(lit: number, id = 'mp', opts: { draw?: boolean; calm?: boolean } = {}): string {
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
  // 언덕과 길은 landSvg가 그린다 (뒤에서 앞으로 네 겹, 겹마다 어두운 덩어리 위에 가로 결: 중립 카드의 선판화와 같은 손)
  const box = `x="${MAP_BOX.x}" y="${MAP_BOX.y}" width="${MAP_BOX.w}" height="${MAP_BOX.h}"`;
  return `<svg class="mp-art" viewBox="${MAP_BOX.x} ${MAP_BOX.y} ${MAP_BOX.w} ${MAP_BOX.h}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07061a"/><stop offset="0.45" stop-color="#151033"/><stop offset="0.78" stop-color="#241733"/><stop offset="1" stop-color="#2a1a1c"/></linearGradient>
      <radialGradient id="${id}-fall" cx="${end[0]}" cy="${end[1]}" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe9b8" stop-opacity="0.5"/><stop offset="0.25" stop-color="#c99bd8" stop-opacity="0.22"/><stop offset="1" stop-color="#3a2a6a" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}-mt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d8" stop-opacity="0"/><stop offset="1" stop-color="#fff6d8" stop-opacity="1"/></linearGradient>
    </defs>
    <rect ${box} fill="url(#${id}-sky)"/>
    ${stars}
    ${opts.calm ? `<g opacity="0.55">${stars}</g>` : `<rect ${box} fill="url(#${id}-fall)"/>${meteors}`}
    ${landSvg(lit, id, !!opts.draw)}
  </svg>`;
}

/** 언덕과 길 (지도 그림의 땅). mapSvg와 mapLive가 함께 쓴다.
 *  결(가로로 새긴 가는 선)은 겹마다 한 무리(.mp-grain)로 묶는다: 지도에서는 이 무리가 아주 조금씩 흐른다 (2027-01-02 만든 사람: '지도 부분에
 *  가느다란 선들 있잖아. 그것도 정말 아주 미세하고 천천하게 움직일 수 있는지'). 능선을 따라 그은 맨 윗줄은 언덕의 윤곽이라 묶지 않는다.
 *  흘러도 끝이 드러나지 않게 결은 그림보다 양옆으로 조금 더 길다 */
function landSvg(lit: number, id: string, draw: boolean): string {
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
    let grain = '';
    for (let j = 0; j < lines; j++) {
      const off = j * (5 + k * 1.4) + j * j * 0.5;
      // 결은 군데군데 끊긴다: 새긴 자국처럼
      let d = '';
      let pen = false;
      for (let x = X0 - 24; x <= X1 + 24; x += 12) {
        const gap = Math.sin(x / (37 + j * 5) + k * 2 + j * 1.3) > 0.82 - j * 0.03;
        const y = ridgeY(r, x) + off + Math.sin(x / 29 + j) * 0.8;
        if (gap) pen = false;
        else {
          d += `${pen ? 'L' : 'M'}${x} ${f(y)} `;
          pen = true;
        }
      }
      const line = `<path d="${d}" fill="none" stroke="#e9dcbc" stroke-width="${j === 0 ? 1.1 : 0.8}" opacity="${Math.max(0.04, 0.3 - j * 0.03 - (3 - k) * 0.03).toFixed(2)}"/>`;
      if (j === 0) hills += line;
      else grain += line;
    }
    hills += `<g class="mp-grain g${k}">${grain}</g>`;
  });
  const whole = trail(MAP_AT);
  const bright = trail(MAP_AT.slice(0, Math.max(1, Math.min(MAP_AT.length, lit))));
  const box = `x="${MAP_BOX.x}" y="${MAP_BOX.y}" width="${MAP_BOX.w}" height="${MAP_BOX.h}"`;
  return `${hills}
    <path d="${whole}" fill="none" stroke="#e9dcbc" stroke-width="2" stroke-dasharray="2 9" stroke-linecap="round" opacity="0.38"/>
    ${lit > 1 && draw ? `<mask id="${id}-draw" maskUnits="userSpaceOnUse" ${box}><path class="mp-draw" d="${bright}" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" pathLength="1"/></mask>` : ''}
    ${lit > 1 ? `<path d="${bright}" fill="none" stroke="#f1d48a" stroke-width="2.6" stroke-dasharray="3 8" stroke-linecap="round" opacity="0.95"${draw ? ` mask="url(#${id}-draw)"` : ''}/>` : ''}`;
}

/** 골짜기를 따라 흘러가는 안개 (2027-01-02 만든 사람: '안개는 여전히 안 움직이던데?' → '안개가 움직일 때 가끔 점멸하는데 왜지?').
 *  ① 처음에는 골짜기마다 무늬 없는 넓은 덩어리 하나를 오가게 했다: 움직이고는 있었지만 밋밋하고 넓어 밀려도 그대로로 보였다.
 *  ② 그래서 작은 조각 여럿이 왼쪽으로 줄지어 흘러가게 했는데, 한 골짜기의 조각들을 그림 너비의 세 배(3840)짜리 띠 하나에 담아 통째로 밀었다.
 *     휴대폰은 그렇게 큰 겹을 한 장으로 그리지 못하고 조각내어 그때그때 다시 그린다: 밀려 들어오는 조각이 늦게 그려지면 깜박인다
 *     (점검하는 기계에서는 나지 않아 보지 못했다. 가장 그럴듯한 까닭으로 보고 고쳤다).
 *  ③ 이제 조각 하나하나가 제 작은 겹(너비 380 이하)으로 따로 흘러간다. 오른쪽 밖에서 들어와 왼쪽 밖으로 나가면 다시 오른쪽에서 들어온다.
 *     한 골짜기의 조각들은 가는 길이와 빠르기가 같아 서로의 간격이 그대로다. 가까운 골짜기일수록 빠르고 짙다 */
const FOG = { from: MAP_BOX.w + 40, to: -420 };
function mistHtml(): string {
  const R = rng(20270103);
  // 골짜기의 높이(그림 눈금), 빠르기(1초에 가는 거리), 짙기
  const valleys: [number, number, number][] = [
    [350, 9, 0.2],
    [440, 12, 0.26],
    [538, 15.5, 0.3],
    [618, 20, 0.34],
  ];
  const way = FOG.from - FOG.to;
  let out = '';
  valleys.forEach(([y, speed, dense], k) => {
    const t = way / speed;
    const n = 7 + (k % 2);
    for (let i = 0; i < n; i++) {
      // 조각들은 길을 따라 고르게 흩어 놓되 조금씩 어긋나게. 사이사이에 빈 데가 남는다
      const w = 150 + R() * 230;
      const h = 26 + R() * 34;
      const dy = (R() - 0.5) * 26;
      const o = dense * (0.6 + R() * 0.6);
      const phase = Math.max(0, (i + (R() - 0.5) * 0.5) / n);
      // --x는 움직임을 줄인 기기에서 조각이 놓일 자리
      out += `<i class="mp-fog" style="top:${f(y + dy - h / 2)}px;width:${f(w)}px;height:${f(h)}px;--o:${o.toFixed(2)};--t:${t.toFixed(1)}s;--d:${(-phase * t).toFixed(1)}s;--x:${f(FOG.from - phase * way)}px"></i>`;
    }
  });
  return out;
}

/** 늘 움직이는 지도 (2027-01-01 만든 사람: '모션이 너무 제한적이더라. 지도가 살아있는 것처럼 아주 천천히 대류한다거나 별이 자연스럽게 반짝거리거나
 *  아주 천천히 떨어지고 있다거나, 뭔가 상시적인 움직임이 있으면 좋겠는데'). mapSvg의 한 장짜리 그림을 겹으로 나눠 겹마다 따로 움직인다:
 *  하늘 바탕 → 별(별이 지는 곳을 굴대로 하늘과 함께 아주 천천히 돈다, 한 무리는 밝아졌다 어두워지고 몇몇은 저마다 반짝인다) → 성운(흘러 다닌다)
 *  → 하늘의 조각(숨 쉬는 빛, 저마다 다르게 떨어지는 별: 기어가듯 느린 것부터 빠르게 스치는 것까지) → 언덕과 길(결이 아주 조금씩 흐른다)
 *  → 골짜기를 따라 흘러가는 안개 조각들 → 길을 따라가는 빛.
 *  움직임은 CSS가 맡는다 (style.css의 mp-* · fx-*): 자리와 투명도만 움직여 그림을 다시 그리지 않는다.
 *  calm = 시즌을 다 깬 하늘 (떨어지는 별이 그치고 별이 더 밝고 많이 반짝인다), rise = 처음 돌아온 길 (별들이 다시 떠오른다) */
export function mapLive(lit: number, opts: { draw?: boolean; calm?: boolean; rise?: boolean } = {}): string {
  const id = 'mp';
  const R = rng(20270102);
  const end = MAP_AT[MAP_AT.length - 1];
  const calm = !!opts.calm;
  const box = `x="${MAP_BOX.x}" y="${MAP_BOX.y}" width="${MAP_BOX.w}" height="${MAP_BOX.h}"`;
  const view = `viewBox="${MAP_BOX.x} ${MAP_BOX.y} ${MAP_BOX.w} ${MAP_BOX.h}"`;
  // 별은 보이는 넓이보다 넉넉히 (하늘이 돌아도 가장자리가 비지 않게). 무리 둘: 가만한 별(s1), 함께 밝아졌다 어두워지는 별(s2)
  const SB = { x: -230, y: -160, w: 1420, h: 520 };
  const groups = ['', ''];
  let tw = '';
  const glint = (x: number, y: number, size: number): void => {
    tw += `<i class="fx-tw on" style="left:${f(x - MAP_BOX.x)}px;top:${f(y - MAP_BOX.y)}px;--t:${(2.4 + R() * 4.8).toFixed(2)}s;--d:${(-R() * 7).toFixed(2)}s;--s:${size.toFixed(1)}px"></i>`;
  };
  const N = 320;
  for (let i = 0; i < N; i++) {
    const x = SB.x + R() * SB.w;
    const y = SB.y + R() * R() * 500;
    const r = (0.35 + R() * R() * 1.25) * (calm ? 1.12 : 1);
    const o = Math.min(1, (0.25 + R() * 0.7) * (calm ? 1.45 : 1));
    groups[i % 5 < 2 ? 1 : 0] += `<circle cx="${f(x)}" cy="${f(y)}" r="${r.toFixed(2)}" fill="${R() < 0.3 ? '#c8d6ff' : '#f6ecd2'}" opacity="${o.toFixed(2)}"/>`;
    // 몇몇 별은 저마다의 박자로 반짝인다
    if (i % (calm ? 6 : 8) === 0) glint(x, y, 1.6 + r * 1.5);
  }
  // 큰 별 몇 개는 네 갈래로 빛난다
  for (let i = 0; i < 10; i++) {
    const x = MAP_BOX.x + 40 + R() * (MAP_BOX.w - 80);
    const y = MAP_BOX.y + 30 + R() * 280;
    const s = 3 + R() * 3.5;
    groups[0] += `<path d="M${f(x)} ${f(y - s)} L${f(x + s * 0.18)} ${f(y - s * 0.18)} L${f(x + s)} ${f(y)} L${f(x + s * 0.18)} ${f(y + s * 0.18)} L${f(x)} ${f(y + s)} L${f(x - s * 0.18)} ${f(y + s * 0.18)} L${f(x - s)} ${f(y)} L${f(x - s * 0.18)} ${f(y - s * 0.18)}Z" fill="#fbf3dc" opacity="${(0.5 + R() * 0.4).toFixed(2)}"/>`;
    glint(x, y, 3 + R() * 1.6);
  }
  const starSvg = (k: number): string =>
    `<svg class="mp-stars s${k + 1}" viewBox="${SB.x} ${SB.y} ${SB.w} ${SB.h}" style="left:${SB.x - MAP_BOX.x}px;top:${SB.y - MAP_BOX.y}px;width:${SB.w}px;height:${SB.h}px" aria-hidden="true">${groups[k]}</svg>`;
  // 하늘의 조각: 별이 지는 곳의 숨 쉬는 빛과 꼬리 달린 별들. 2027-01-02 만든 사람: '별이 다 너무 일정한 밝기로, 일정한 속도로 떨어지는 것 같아.
  // 너무 다 떨어지는 것보다는 어떤 건 떨어지고 어떤 거는 고정돼 있고, 그런 게 더 역동적인 느낌'.
  //  · 기어가는 별 여섯: 아주 천천히 내려온다 (1초에 3~6). 큰 것 하나는 별이 지는 곳으로 간다.
  //    처음에는 제자리에 걸어 두었다가 바꿨다 (2027-01-02 만든 사람: "'떨어지는 별'이 고정돼 있으니까 어색해. 아주 천천히라도 움직이게 해").
  //    꼬리가 달린 것은 떨어지는 별로 읽히니 멈춰 있으면 안 된다. 제자리에 있는 것은 꼬리 없는 별들이다
  //  · 떨어지는 별(slow) 일곱: 먼 별 둘(흐리고 가늘고 아주 느리다), 보통 셋, 가까운 별 둘(밝고 굵고 빠르며 지나간 뒤 한참 쉰다).
  //    기울기도 저마다 조금씩 다르고, 내려오는 동안의 밝기도 셋으로 갈린다 (고르게 · 한 번 타오르다 · 깜박이다)
  //  · 이따금 빠르게 스치는 별 넷
  let sky = '';
  if (!calm) {
    sky += `<i class="fx-glow" style="left:${end[0]}px;top:${end[1]}px"></i>`;
    // (hx, hy) = 다 내려온 자리. 거기까지 run만큼 기어 내려오며 나타났다 스러진다
    const crawl = (hx: number, hy: number, len: number, w: number, o: number, deg: number, run: number, t: number, big = false): void => {
      const rad = (deg * Math.PI) / 180;
      sky += `<i class="fx-fall slow crawl${big ? ' big' : ''}" style="left:${f(hx - Math.cos(rad) * run)}px;top:${f(hy - Math.sin(rad) * run)}px;--len:${f(len)}px;--run:${f(run)}px;--t:${t.toFixed(2)}s;--d:${(-R() * t).toFixed(2)}s;--w:${w.toFixed(1)}px;--o:${o.toFixed(2)};--a:${deg.toFixed(1)}deg;--cx:${Math.cos(rad).toFixed(3)};--cy:${Math.sin(rad).toFixed(3)}"></i>`;
    };
    for (let i = 0; i < 5; i++) crawl(end[0] - 120 + R() * 380, 14 + R() * (end[1] - 30), 40 + R() * 80, 0.9 + R() * 0.9, 0.28 + R() * 0.5, 30 + R() * 11, 70 + R() * 60, 20 + R() * 10);
    crawl(end[0] - 26, end[1] - 44, 210, 2.6, 0.95, 34.4, 110, 22, true);
    type Fall = { len: [number, number]; w: [number, number]; o: [number, number]; run: [number, number]; t: [number, number]; kind: string };
    const FAR: Fall = { len: [34, 58], w: [0.8, 1.1], o: [0.2, 0.36], run: [80, 130], t: [21, 31], kind: '' };
    const MID: Fall = { len: [60, 110], w: [1.1, 1.7], o: [0.45, 0.72], run: [130, 210], t: [10, 16], kind: ' flare' };
    const NEAR: Fall = { len: [110, 170], w: [1.9, 2.7], o: [0.86, 1], run: [230, 330], t: [11, 17], kind: ' pass' };
    const pick = (r: [number, number]): number => r[0] + R() * (r[1] - r[0]);
    [FAR, MID, NEAR, MID, FAR, MID, NEAR].forEach((c, i) => {
      const deg = 29 + R() * 12;
      const rad = (deg * Math.PI) / 180;
      const run = pick(c.run);
      const t = pick(c.t);
      // 자리는 길의 한가운데를 기준으로: 거기를 지나며 가장 또렷하다. 보통 별 가운데 하나는 깜박이며 내려온다
      const mx = end[0] - 200 + R() * 450;
      const my = 10 + R() * (end[1] - 20);
      const kind = c === MID && i === 3 ? ' blink' : c.kind;
      sky += `<i class="fx-fall slow${kind}" style="left:${f(mx - Math.cos(rad) * run * 0.5)}px;top:${f(my - Math.sin(rad) * run * 0.5)}px;--len:${f(pick(c.len))}px;--run:${f(run)}px;--t:${t.toFixed(2)}s;--d:${(-R() * t).toFixed(2)}s;--w:${pick(c.w).toFixed(1)}px;--o:${pick(c.o).toFixed(2)};--a:${deg.toFixed(1)}deg;--cx:${Math.cos(rad).toFixed(3)};--cy:${Math.sin(rad).toFixed(3)}"></i>`;
    });
    sky += fallHtml(4, 101, [end[0] - 560, -140, end[0] + 60, end[1] - 60]);
  } else if (opts.rise) sky += fallHtml(16, 909, [end[0] - 260, end[1] - 10, end[0] + 200, end[1] + 150], 'rise');
  // 길을 따라가는 빛: 밝힌 길을 처음부터 지금 단계까지 (길이 그어지는 동안은 기다린다)
  const n = Math.max(1, Math.min(MAP_AT.length, lit));
  let bead = '';
  if (n > 1) {
    const path = trail(MAP_AT.slice(0, n));
    const t = 2 + (n - 1) * 2.4;
    const one = (d: number): string => `<i class="fx-bead" style="offset-path:path('${path}');--t:${t.toFixed(1)}s;--d:${d.toFixed(1)}s"></i>`;
    bead = one(opts.draw ? 2.2 : 0.4) + (n > 4 ? one((opts.draw ? 2.2 : 0.4) + t / 2) : '');
  }
  return `<svg class="mp-art" ${view} aria-hidden="true">
      <defs>
        <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07061a"/><stop offset="0.45" stop-color="#151033"/><stop offset="0.78" stop-color="#241733"/><stop offset="1" stop-color="#2a1a1c"/></linearGradient>
        <radialGradient id="${id}-fall" cx="${end[0]}" cy="${end[1]}" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe9b8" stop-opacity="0.5"/><stop offset="0.25" stop-color="#c99bd8" stop-opacity="0.22"/><stop offset="1" stop-color="#3a2a6a" stop-opacity="0"/></radialGradient>
      </defs>
      <rect ${box} fill="url(#${id}-sky)"/>${calm ? '' : `<rect ${box} fill="url(#${id}-fall)"/>`}
    </svg>
    <div class="mp-wheel" style="transform-origin:${end[0] - MAP_BOX.x}px ${end[1] - MAP_BOX.y}px" aria-hidden="true">${starSvg(0)}${starSvg(1)}${tw}</div>
    <div class="mp-neb" aria-hidden="true"><i class="n1"></i><i class="n4"></i><i class="n2"></i><i class="n3"></i></div>
    <div class="mp-sky" aria-hidden="true">${sky}</div>
    <svg class="mp-art mp-land" ${view} aria-hidden="true">${landSvg(lit, id, !!opts.draw)}</svg>
    <div class="mp-mist" aria-hidden="true">${mistHtml()}</div>
    <div class="mp-sky over" aria-hidden="true">${bead}</div>`;
}

// ── 움직임 (2027-01-01 만든 사람: '모션 그래픽이 가능하면 좋겠는데?' → '3번까지 한 번에 해').
// 그림 위에 얹는 가벼운 조각들: 자리와 때는 씨앗으로 정하고 움직임은 CSS가 맡는다 (style.css의 fx-*). 좌표는 단계의 자리와 같은 960×540 ──

/** 떨어지는 별 n개. 왼쪽 위에서 비스듬히 내려 (x0~x1, y0~y1)에서 나타난다. shower = 촘촘하고 빠른 유성우, rise = 거꾸로 오르는 별 */
export function fallHtml(n: number, seed: number, box: [number, number, number, number], kind: 'fall' | 'shower' | 'rise' | 'ascend' = 'fall'): string {
  const R = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = box[0] + R() * (box[2] - box[0]);
    const y = box[1] + R() * (box[3] - box[1]);
    const len = kind === 'shower' ? 50 + R() * 90 : 44 + R() * 80;
    const up = kind === 'rise' || kind === 'ascend';
    const run = up ? 260 + R() * 220 : 170 + R() * 200;
    const t = kind === 'shower' ? 1.3 + R() * 1.5 : kind === 'rise' ? 2.2 + R() * 1.6 : kind === 'ascend' ? 3.2 + R() * 3 : 7 + R() * 8;
    const d = kind === 'rise' ? R() * 1.6 : -R() * t;
    out += `<i class="fx-fall${kind === 'fall' ? '' : ` ${kind}`}" style="left:${f(x)}px;top:${f(y)}px;--len:${f(len)}px;--run:${f(run)}px;--t:${t.toFixed(2)}s;--d:${d.toFixed(2)}s;--w:${(1 + R() * 1.2).toFixed(1)}px"></i>`;
  }
  return out;
}

/** 반짝이는 별 n개 (그림 속 별은 움직이지 않는다: 그림을 통째로 다시 그리게 되어 무겁다. 반짝임은 이 조각들이 맡는다) */
export function twinkleHtml(n: number, seed: number): string {
  const R = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) out += `<i class="fx-tw" style="left:${f(-120 + R() * 1200)}px;top:${f(-70 + R() * R() * 330)}px;--t:${(2.8 + R() * 3.6).toFixed(2)}s;--d:${(-R() * 6).toFixed(2)}s;--s:${(2 + R() * 2).toFixed(1)}px"></i>`;
  return out;
}

/** 단계의 장면 뒤에 깔리는 움직임. 1~5: 이따금 떨어지는 별. 6: 유성우. 7: 하늘을 쏘는 포화. 8: 한 점으로 모이는 궤도. 9: 별을 거두는 어둠.
 *  0: 맺는 장면 (별들이 하늘로 돌아간다) */
export function sceneFx(n: number): string {
  const R = rng(9100 + n);
  if (n === 0) return fallHtml(14, 1000, [140, 250, 900, 580], 'ascend') + twinkleHtml(10, 77);
  if (n === 6) return fallHtml(16, 606, [-40, -120, 900, 300], 'shower');
  if (n === 7) {
    let out = fallHtml(5, 707, [60, -80, 860, 200]);
    // 예광탄: 아래에서 비스듬히 오른다. 터지는 빛: 하늘 높이에서 피었다 진다
    for (let i = 0; i < 6; i++) out += `<i class="fx-shell" style="left:${f(120 + R() * 720)}px;top:${f(430 + R() * 110)}px;--t:${(2.2 + R() * 1.8).toFixed(2)}s;--d:${(-R() * 4).toFixed(2)}s;--run:${f(300 + R() * 160)}px"></i>`;
    for (let i = 0; i < 7; i++) out += `<i class="fx-burst" style="left:${f(140 + R() * 700)}px;top:${f(20 + R() * 190)}px;--s:${f(26 + R() * 40)}px;--t:${(2.6 + R() * 2.2).toFixed(2)}s;--d:${(-R() * 5).toFixed(2)}s"></i>`;
    return out;
  }
  if (n === 8) {
    // 가장자리에서 휘어 들어와 한 점에 모이는 궤도. 밝은 점이 선을 따라 그 점으로 간다
    const F: [number, number] = [578, 100];
    let paths = '';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + R() * 0.5;
      const sx = F[0] + Math.cos(a) * (620 + R() * 160);
      const sy = F[1] + Math.sin(a) * (420 + R() * 120);
      const bend = (R() < 0.5 ? -1 : 1) * (120 + R() * 140);
      const mx = (sx + F[0]) / 2 - Math.sin(a) * bend;
      const my = (sy + F[1]) / 2 + Math.cos(a) * bend;
      const d = `M${f(sx)} ${f(sy)} Q${f(mx)} ${f(my)} ${F[0]} ${F[1]}`;
      paths += `<path d="${d}" class="fx-orbit"/><path d="${d}" class="fx-orbit run" pathLength="100" style="animation-duration:${(3.4 + R() * 3).toFixed(2)}s;animation-delay:${(-R() * 6).toFixed(2)}s"/>`;
    }
    return `<svg class="fx-orbits" viewBox="0 0 960 540" aria-hidden="true">${paths}<circle cx="${F[0]}" cy="${F[1]}" r="3.2" class="fx-focus"/><circle cx="${F[0]}" cy="${F[1]}" r="14" class="fx-focus ring"/></svg>`;
  }
  if (n === 9) {
    // 어둠 한가운데로 별들이 돌며 빨려 든다
    let orbs = '';
    for (let i = 0; i < 18; i++) orbs += `<i class="fx-orb" style="--a:${Math.round(R() * 360)}deg;--r:${f(150 + R() * 230)}px;--t:${(3.6 + R() * 3.6).toFixed(2)}s;--d:${(-R() * 7).toFixed(2)}s;--s:${(1.6 + R() * 2.4).toFixed(1)}px"><b></b></i>`;
    return `<div class="fx-void" style="left:578px;top:104px"><i class="fx-halo"></i><i class="fx-halo two"></i><i class="fx-hole"></i>${orbs}</div>`;
  }
  return fallHtml(3, 300 + n, [80, -80, 820, 160]);
}
