// 덱 한 벌의 모습: 끈으로 묶은 카드 더미 (2027-01-01). 덱 보관함(main.ts)과 덱 틀의 표지 자리(decktray.ts)가 같은 물건을 쓴다.
// 모양은 style.css의 .dk
import { artClass } from './art';

const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** 덱을 묶은 끈 (너비 100, 높이 133의 카드 위에 그린다). 덱마다 다르게 묶인다.
 *  **한번 만든 덱은 언제나 같은 매듭이다**: 씨앗은 덱의 열쇠말(세력:덱 id)이고, 덱 id는 덱을 만들 때 정해져 표지나 이름을 바꿔도 그대로다.
 *  (세력마다 매듭이 하나씩 있는 것이 아니다. 기본 덱 넷과 무작위는 열쇠말이 늘 같아 매듭도 늘 같다.)
 *  가짓수: 두르는 법 다섯(한 번 · 나란히 두 번 · 십자 · 비스듬히 · 엑스) × 매듭 넷(리본 · 한쪽 고리 · 홑매듭 · 늘어진 고리) = 스무 가지,
 *  그 안에서 기울기 · 높이 · 처짐 · 매듭의 자리와 방향 · 고리의 크기 · 늘어진 끝이 이어진 값이라 같은 가지 안에서도 덱마다 다르다.
 *  2027-01-01 만든 사람: '끈이 더 자연스럽게 … 조금씩 다르게 묶여 있거나 약간 다른 매듭이 지어져 있거나, 약간 랜덤한 느낌으로',
 *  '한번 만든 덱은 언제나 같은 매듭으로 묶여있는 게 맞지 … 대신 생성될 수 있는 매듭의 가짓수가 많으면 좋겠어' */
export function tieSvg(key: string): string {
  let h = 2166136261;
  // 머리말 'tie13'은 기본 덱 넷과 무작위가 두르는 법 다섯을 하나씩 나눠 갖게 고른 것
  for (const ch of `tie13:${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const R = (): number => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = (v: number): string => v.toFixed(1);
  const wrap = Math.floor(R() * 5);
  const knotKind = Math.floor(R() * 4);
  // 끈 한 가닥: 왼쪽 끝에서 오른쪽 끝으로, 가운데가 살짝 처진다
  type Line = { a: number; b: number; sag: number };
  const yOn = (l: Line, x: number): number => l.a + (l.b - l.a) * (x / 100) + l.sag * 2 * (x / 100) * (1 - x / 100);
  const across = (l: Line): string => `M-2 ${n(l.a)} Q50 ${n((l.a + l.b) / 2 + l.sag)} 102 ${n(l.b)}`;
  const strands: string[] = [];
  let kx = 24 + R() * 52;
  let ky: number;
  if (wrap === 3 || wrap === 4) {
    // 비스듬히: 한쪽 아래에서 다른 쪽 위로
    const up = R() < 0.5;
    const lo = 100 + R() * 14;
    const hi = 58 + R() * 16;
    const one: Line = { a: up ? lo : hi, b: up ? hi : lo, sag: 1 + R() * 2 };
    strands.push(across(one));
    ky = yOn(one, kx);
    if (wrap === 4) {
      // 엑스: 반대로 한 가닥 더. 매듭은 두 가닥이 만나는 자리에
      const two: Line = { a: up ? hi + R() * 8 : lo - R() * 8, b: up ? lo - R() * 8 : hi + R() * 8, sag: 1 + R() * 2 };
      strands.push(across(two));
      const t = (two.a - one.a) / (one.b - one.a - (two.b - two.a));
      kx = Math.min(78, Math.max(22, t * 100));
      ky = yOn(one, kx);
    }
  } else {
    const y0 = 82 + R() * 12;
    const one: Line = { a: y0, b: y0 + (R() - 0.5) * 18, sag: 1.5 + R() * 3.5 };
    strands.push(across(one));
    ky = yOn(one, kx);
    if (wrap === 1) {
      // 나란히 두 번: 조금 아래로 한 가닥 더 (기울기가 살짝 다르다)
      const gap = 5 + R() * 4;
      strands.push(across({ a: one.a + gap + (R() - 0.5) * 3, b: one.b + gap + (R() - 0.5) * 3, sag: one.sag + (R() - 0.5) }));
      ky += gap / 2;
    } else if (wrap === 2) {
      // 십자: 세로로 한 번 더. 매듭은 두 끈이 만나는 자리에
      const x0 = 34 + R() * 32;
      const x1 = x0 + (R() - 0.5) * 12;
      strands.push(`M${n(x0)} -2 Q${n((x0 + x1) / 2 + (R() - 0.5) * 5)} 66 ${n(x1)} 136`);
      kx = x0 + (x1 - x0) * (yOn(one, 50) / 133);
      ky = yOn(one, kx);
    }
  }
  const knot: string[] = [];
  const tilt = (R() - 0.5) * 40;
  const a = 6.5 + R() * 3.5;
  const loopL = `M0 0 C${n(-a * 0.6)} ${n(-a * 1.5)} ${n(-a * 2.3)} ${n(-a * 1.1)} ${n(-a * 1.9)} ${n(a * 0.1)} C${n(-a * 1.6)} ${n(a * 0.9)} ${n(-a * 0.5)} ${n(a * 0.5)} 0 0`;
  const loopR = `M0 0 C${n(a * 0.7)} ${n(-a * 1.4)} ${n(a * 2.4)} ${n(-a * 0.9)} ${n(a * 1.9)} ${n(a * 0.3)} C${n(a * 1.5)} ${n(a)} ${n(a * 0.5)} ${n(a * 0.5)} 0 0`;
  const endL = `M0 0 Q${n(-3 - R() * 3)} ${n(8 + R() * 3)} ${n(-7 - R() * 4)} ${n(14 + R() * 6)}`;
  const endR = `M0 0 Q${n(4 + R() * 3)} ${n(7 + R() * 3)} ${n(5 + R() * 6)} ${n(15 + R() * 6)}`;
  if (knotKind === 0) knot.push(loopL, loopR, endL, endR); // 리본
  else if (knotKind === 1) knot.push(R() < 0.5 ? loopL : loopR, endL, endR); // 한쪽 고리
  else if (knotKind === 2) knot.push(endL, endR); // 홑매듭
  else knot.push(`M0 0 C${n(-a * 0.9)} ${n(a * 0.9)} ${n(-a * 0.7)} ${n(a * 2.3)} ${n(a * 0.1)} ${n(a * 2.2)} C${n(a * 0.9)} ${n(a * 2.1)} ${n(a * 0.8)} ${n(a * 0.8)} 0 0`, endR); // 아래로 늘어진 고리 하나
  const draw = (d: string): string => `<path class="o" d="${d}"/><path class="c" d="${d}"/>`;
  return `<svg class="dk-tie" viewBox="0 0 100 133" preserveAspectRatio="none" aria-hidden="true" data-tie="${wrap}${knotKind}">${strands.map(draw).join('')}<g transform="translate(${n(kx)} ${n(ky)}) rotate(${n(tilt)})">${knot.map(draw).join('')}<ellipse class="k" cx="0" cy="0" rx="3.3" ry="2.7"/></g></svg>`;
}
/** 덱 한 벌의 모습 (2027-01-01 만든 사람: '카드 한 장이 아니라 덱. 카드 묶음이나 팩처럼'): 끈으로 묶은 카드 더미.
 *  조금씩 어긋나게 쌓인 더미(아래로 모서리가 겹겹이, 뒤로 돌아간 카드 두 장) 위에 표지 카드, 세력 빛깔의 가는 끈, 종이 이름표.
 *  거쳐 온 것: 옆으로 누인 금박 팩 → 금테 팔각 → 종이 띠 두른 더미(조악) → 기울인 면의 상자('딱 떨어지는 직육면체가 되니까 어색') →
 *  주머니 · 묶은 더미 · 펼친 석 장을 견줌 → '끈으로 묶은 더미가 제일 마음에 들고' */
/** 끈이 풀렸을 때 뒤의 카드 두 장이 흐트러지는 모양 (CSS 변수 --u1 · --u2에 담는 transform). 덱마다 다르고, 좌우가 같지 않다
 *  (2027-01-02 만든 사람: '풀린 모습의 좌우가 너무 대칭이라 재미없어 보여' → 크게 어긋나게 했더니 '지금은 너무 비대칭이야. 아까와의 중간으로').
 *  한 장이 다른 한 장보다 조금 더 나온다: 똑같이 벌어진 것(10도씩)과 한 장만 크게 나온 것(14도와 4도)의 가운데.
 *  어느 쪽이 크게 나오는지, 얼마나 돌고 얼마나 내려앉는지가 덱의 열쇠말에서 정해진다 (같은 덱은 언제나 같은 모양으로 흐트러진다) */
function spread(key: string, n = 2): string {
  // 무작위는 네 세력의 덱이 한 장씩 부채처럼 펴진다: 바깥 둘(--u1 왼쪽, --u2 오른쪽)이 뒤에, 안쪽 둘(--u3 왼쪽, --u4 오른쪽)이 그 위에.
  // 좌우가 똑같지 않게 왼쪽이 조금 더 벌어진다
  if (n === 4) return '--u1:rotate(-17deg) translate(-20%, 2%);--u2:rotate(14.5deg) translate(17.5%, 0.5%);--u3:rotate(-8.5deg) translate(-10.5%, -1.5%);--u4:rotate(6.5deg) translate(8%, -1%)';
  let h = 2166136261;
  for (const ch of `loose7:${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const R = (): number => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const side = R() < 0.5 ? -1 : 1; // 더 나오는 쪽
  // 더 나오는 카드: 10.5~13.5도 돌고 옆으로 10.5~13.5%, 아래로 0~4%
  const big = `rotate(${(side * (10.5 + R() * 3)).toFixed(1)}deg) translate(${(side * (10.5 + R() * 3)).toFixed(1)}%, ${(R() * 4).toFixed(1)}%)`;
  // 덜 나오는 카드: 반대쪽으로 6~8도, 옆으로 6.5~9%, 위아래로 -1~3%
  const small = `rotate(${(-side * (6 + R() * 2)).toFixed(1)}deg) translate(${(-side * (6.5 + R() * 2.5)).toFixed(1)}%, ${(-1 + R() * 4).toFixed(1)}%)`;
  // 뒤의 두 장 가운데 어느 장이 크게 나올지도 덱마다 다르다
  const [u1, u2] = R() < 0.5 ? [big, small] : [small, big];
  return `--u1:${u1};--u2:${u2}`;
}
export function deckObjHtml(deckId: string, key: string, cover: string, name: string, inner = '', peek: string[] = []): string {
  // 뒤로 돌아간 카드 두 장. peek를 주면 그 카드의 그림을 품는다: 묶여 있을 때는 종이 빛으로 덮여 있다가, 끈이 풀리면(덱 보관함에서 고른 덱) 드러난다.
  // peek가 넷이면(무작위) 뒤의 카드도 넷이다: 셋째와 넷째는 묶여 있을 때 표지 밑에 숨어 있다
  const n = peek.length > 2 ? 4 : 2;
  const back = (k: number): string => `<i class="dk-back b${k + 1}${peek[k] ? ` has${artClass(peek[k])}` : ''}"></i>`;
  return `<span class="dk d-${deckId}" style="${spread(key, n)}">${Array.from({ length: n }, (_, k) => back(k)).join('')}<i class="dk-pile"></i><i class="dk-card${inner ? '' : artClass(cover)}">${inner}</i>${tieSvg(key)}<span class="dk-plate rd-nm">${esc(name)}</span></span>`;
}
