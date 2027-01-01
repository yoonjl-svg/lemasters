// 덱 한 벌의 모습: 끈으로 묶은 카드 더미 (2027-01-01). 덱 보관함(main.ts)과 덱 틀의 표지 자리(decktray.ts)가 같은 물건을 쓴다.
// 모양은 style.css의 .dk
import { artClass } from './art';

const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** 덱을 묶은 끈 (너비 100, 높이 133의 카드 위에 그린다). 덱마다 조금씩 다르게 묶인다: 기울기와 높이, 매듭의 자리, 묶는 법 셋
 *  (리본 매듭 · 홑매듭 · 십자로 한 번 더 두른 것). 같은 덱은 언제나 같은 매듭이다 (덱의 열쇠말에서 씨앗을 낸다).
 *  2027-01-01 만든 사람: '끈이 더 자연스럽게 … 좀 더 얇아져도 되고, 살짝 묶여 있다거나 매듭이 지어져 있다거나, 너무 수평으로만 가로지르기보다는 …
 *  조금씩 다르게 묶여 있거나 약간 다른 매듭이 지어져 있거나, 약간 랜덤한 느낌으로' */
export function tieSvg(key: string): string {
  let h = 2166136261;
  for (const ch of `tie:${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const R = (): number => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = (v: number): string => v.toFixed(1);
  const style = Math.floor(R() * 3);
  // 가로로 두른 끈: 양 끝의 높이가 달라 조금 기울고, 가운데가 살짝 처진다
  const y0 = 84 + R() * 12;
  const y1 = y0 + (R() - 0.5) * 18;
  const sag = 1.5 + R() * 3.5;
  const yAt = (x: number): number => y0 + (y1 - y0) * (x / 100) + sag * 4 * (x / 100) * (1 - x / 100) * 0.5;
  const strands = [`M-2 ${n(y0)} Q50 ${n((y0 + y1) / 2 + sag)} 102 ${n(y1)}`];
  let kx = 24 + R() * 52;
  if (style === 2) {
    // 세로로 한 번 더: 매듭은 두 끈이 만나는 자리에
    const x0 = 34 + R() * 32;
    const x1 = x0 + (R() - 0.5) * 12;
    strands.push(`M${n(x0)} -2 Q${n((x0 + x1) / 2 + (R() - 0.5) * 5)} 66 ${n(x1)} 136`);
    kx = x0 + (x1 - x0) * (yAt(50) / 133);
  }
  const ky = yAt(kx);
  const knot: string[] = [];
  const tilt = (R() - 0.5) * 36;
  if (style === 0) {
    // 리본 매듭: 고리 둘과 늘어진 끝 둘
    const a = 7 + R() * 3;
    knot.push(`M0 0 C${n(-a * 0.6)} ${n(-a * 1.5)} ${n(-a * 2.3)} ${n(-a * 1.1)} ${n(-a * 1.9)} ${n(a * 0.1)} C${n(-a * 1.6)} ${n(a * 0.9)} ${n(-a * 0.5)} ${n(a * 0.5)} 0 0`);
    knot.push(`M0 0 C${n(a * 0.7)} ${n(-a * 1.4)} ${n(a * 2.4)} ${n(-a * 0.9)} ${n(a * 1.9)} ${n(a * 0.3)} C${n(a * 1.5)} ${n(a)} ${n(a * 0.5)} ${n(a * 0.5)} 0 0`);
    knot.push(`M0 0 Q${n(-3 - R() * 3)} ${n(8 + R() * 3)} ${n(-7 - R() * 4)} ${n(14 + R() * 5)}`);
    knot.push(`M0 0 Q${n(4 + R() * 3)} ${n(7 + R() * 3)} ${n(5 + R() * 5)} ${n(15 + R() * 5)}`);
  } else {
    // 홑매듭: 끝 둘이 제멋대로 늘어진다
    knot.push(`M0 0 Q${n(5 + R() * 4)} ${n(3 + R() * 4)} ${n(9 + R() * 6)} ${n(10 + R() * 7)}`);
    knot.push(`M0 0 Q${n(-1 - R() * 4)} ${n(7 + R() * 4)} ${n(1 + R() * 5)} ${n(15 + R() * 6)}`);
  }
  const draw = (d: string): string => `<path class="o" d="${d}"/><path class="c" d="${d}"/>`;
  return `<svg class="dk-tie" viewBox="0 0 100 133" preserveAspectRatio="none" aria-hidden="true" data-tie="${style}">${strands.map(draw).join('')}<g transform="translate(${n(kx)} ${n(ky)}) rotate(${n(tilt)})">${knot.map(draw).join('')}<ellipse class="k" cx="0" cy="0" rx="3.3" ry="2.7"/></g></svg>`;
}
/** 덱 한 벌의 모습 (2027-01-01 만든 사람: '카드 한 장이 아니라 덱. 카드 묶음이나 팩처럼'): 끈으로 묶은 카드 더미.
 *  조금씩 어긋나게 쌓인 더미(아래로 모서리가 겹겹이, 뒤로 돌아간 카드 두 장) 위에 표지 카드, 세력 빛깔의 가는 끈, 종이 이름표.
 *  거쳐 온 것: 옆으로 누인 금박 팩 → 금테 팔각 → 종이 띠 두른 더미(조악) → 기울인 면의 상자('딱 떨어지는 직육면체가 되니까 어색') →
 *  주머니 · 묶은 더미 · 펼친 석 장을 견줌 → '끈으로 묶은 더미가 제일 마음에 들고' */
export function deckObjHtml(deckId: string, key: string, cover: string, name: string, inner = ''): string {
  return `<span class="dk d-${deckId}"><i class="dk-back b1"></i><i class="dk-back b2"></i><i class="dk-pile"></i><i class="dk-card${inner ? '' : artClass(cover)}">${inner}</i>${tieSvg(key)}<span class="dk-plate rd-nm">${esc(name)}</span></span>`;
}
