// 첫 화면 오른쪽 단추와 쪽지 (2026-12-20 만든 사람: 호두나무 탁자 위에 정말 올려져 있다고 생각하고 입체로, 만화적으로.
// 튜토리얼 = 책, 메시지 = 잉크병과 깃털펜, 재료 상점 = 재료 주머니, 연금술 가속기 = 광석 덩어리. 쪽지는 낡은 종이와 부드러운 양피지)
// 빛은 왼쪽 위에서 온다. 물건마다 탁자에 번진 그림자를 깐다. 그라데이션 id는 물건마다 앞글자를 달리한다.

// 물건 그림은 만든 사람이 준 그림을 잘라 쓴다 (assets/props, scripts/props-cut.py)

// ── 쪽지 ──
/** 놋쇠 압정 (머리 · 테 · 그림자) */
export const PIN = `<svg class="pp-pin" viewBox="0 0 24 24" aria-hidden="true"><defs><radialGradient id="pin-h" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff3c8"/><stop offset=".35" stop-color="#e4bd62"/><stop offset=".8" stop-color="#94681f"/><stop offset="1" stop-color="#5c3d0e"/></radialGradient><filter id="pin-b"><feGaussianBlur stdDeviation="1.1"/></filter></defs>
<ellipse cx="14.5" cy="15.5" rx="6.2" ry="4.6" fill="#000" opacity=".5" filter="url(#pin-b)"/><circle cx="11" cy="11" r="6.4" fill="url(#pin-h)"/><circle cx="11" cy="11" r="6.4" fill="none" stroke="#5c3d0e" stroke-width=".6" opacity=".6"/><ellipse cx="9" cy="8.6" rx="2.2" ry="1.4" fill="#fff" opacity=".7" transform="rotate(-30 9 8.6)"/></svg>`;
/** 검은 집게 (앞판 · 은빛 손잡이) */
export const CLIP = `<svg class="pp-clip" viewBox="0 0 30 28" aria-hidden="true"><defs><linearGradient id="clip-b" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#55575c"/><stop offset=".45" stop-color="#1d1e21"/><stop offset="1" stop-color="#0c0c0e"/></linearGradient><linearGradient id="clip-w" x1="0" x2="1"><stop offset="0" stop-color="#8b9096"/><stop offset=".5" stop-color="#f2f4f6"/><stop offset="1" stop-color="#7c8187"/></linearGradient><filter id="clip-s"><feGaussianBlur stdDeviation="1"/></filter></defs>
<path d="M5 18 L25 18 L23 27 L7 27 Z" fill="#000" opacity=".45" filter="url(#clip-s)" transform="translate(2 1)"/>
<path d="M9 12 C8 6 6 3 4.5 1.5 M21 12 C22 6 24 3 25.5 1.5" stroke="url(#clip-w)" stroke-width="1.5" fill="none" stroke-linecap="round"/>
<path d="M4 14 L26 14 L24 25 L6 25 Z" fill="url(#clip-b)"/><path d="M4 14 L26 14" stroke="#9a9ea4" stroke-width=".8"/><path d="M7 16.5 L23 16.5" stroke="#fff" stroke-width=".5" opacity=".25"/></svg>`;

/** 결정적 난수 (같은 쪽지는 늘 같은 모양) */
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
/**
 * 쪽지 바탕 (w×h, 쪽지와 같은 크기로 그린다). parch = 부드러운 양피지 (따뜻한 색, 그을린 가장자리, 찻잔 자국),
 * slip = 낡은 종이 (밝은 색, 옅은 줄, 접힌 자국). 둘 다 들쭉날쭉한 가장자리, 종이 결, 얼룩, 말린 귀퉁이
 */
export function paperSvg(key: string, w: number, h: number, seed: number, kind: 'parch' | 'slip'): string {
  const r = rng(seed * 7919 + 17);
  const id = `pp-${key}`;
  const j = (a: number) => r() * a;
  const curl = kind === 'parch' ? 13 : 10;
  const pts: [number, number][] = [];
  for (let x = 2; x <= w - 3; x += 4) pts.push([x, 1 + j(1.7)]);
  for (let y = 3; y <= h - curl; y += 4) pts.push([w - 1 - j(1.7), y]);
  // 오른쪽 아래 귀퉁이는 접혀 올라갔다
  pts.push([w - 1.5, h - curl], [w - curl, h - 1.5]);
  for (let x = w - curl - 3; x >= 2; x -= 4) pts.push([x, h - 1 - j(1.7)]);
  for (let y = h - 3; y >= 3; y -= 4) pts.push([1 + j(1.7), y]);
  // 한두 군데 조금 뜯긴 자리
  const tear = 3 + Math.floor(r() * (pts.length / 3));
  pts[tear] = [pts[tear][0], pts[tear][1] + 2.2];
  const d = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}Z`;
  const [c0, c1, burn] = kind === 'parch' ? ['#eedfba', '#d3b883', '#6d4517'] : ['#f4ead3', '#ddcaa0', '#7c5a2a'];
  const stains = Array.from({ length: kind === 'parch' ? 3 : 2 }, () => `<ellipse cx="${(8 + j(w - 16)).toFixed(1)}" cy="${(6 + j(h - 12)).toFixed(1)}" rx="${(3 + j(7)).toFixed(1)}" ry="${(2 + j(5)).toFixed(1)}" fill="#8a5a22" opacity="${(0.06 + j(0.08)).toFixed(2)}"/>`).join('');
  const ring = kind === 'parch' ? `<circle cx="${(w * 0.78).toFixed(1)}" cy="${(h * 0.22).toFixed(1)}" r="${(h * 0.42).toFixed(1)}" fill="none" stroke="#7a4a18" stroke-width="1.6" opacity=".12" stroke-dasharray="${(30 + j(20)).toFixed(0)} 6"/>` : '';
  const lines = kind === 'slip' ? Array.from({ length: Math.floor((h - 8) / 9) }, (_, k) => `<path d="M6 ${(10 + k * 9).toFixed(1)} H${w - 6}" stroke="#7f95a8" stroke-width=".4" opacity=".28"/>`).join('') : '';
  const fold = kind === 'slip' ? `<path d="M${(w * 0.42).toFixed(1)} 1 V${h - 1}" stroke="#8a6a3a" stroke-width=".7" opacity=".28"/><path d="M${(w * 0.42 + 0.8).toFixed(1)} 1 V${h - 1}" stroke="#fff" stroke-width=".6" opacity=".35"/><rect x="${(w * 0.42).toFixed(1)}" y="0" width="${(w * 0.58).toFixed(1)}" height="${h}" fill="#5a3a14" opacity=".045"/>` : `<path d="M1 ${(h * 0.52).toFixed(1)} H${w - 1}" stroke="#8a6a3a" stroke-width=".6" opacity=".18"/><path d="M1 ${(h * 0.52 + 0.8).toFixed(1)} H${w - 1}" stroke="#fff" stroke-width=".5" opacity=".28"/>`;
  return `<svg class="pp-bg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs>
<clipPath id="${id}-c"><path d="${d}"/></clipPath>
<linearGradient id="${id}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>
<filter id="${id}-f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="${seed}"/><feColorMatrix values="0 0 0 0 .42 0 0 0 0 .3 0 0 0 0 .15 .9 0 0 0 -.33"/></filter>
<filter id="${id}-m" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="${seed + 3}"/><feColorMatrix values="0 0 0 0 .45 0 0 0 0 .3 0 0 0 0 .12 .7 0 0 0 -.3"/></filter>
<filter id="${id}-e" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.6"/></filter>
<linearGradient id="${id}-k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff8e6"/><stop offset="1" stop-color="${c1}"/></linearGradient>
</defs>
<g clip-path="url(#${id}-c)">
<rect width="${w}" height="${h}" fill="url(#${id}-g)"/>
<rect width="${w}" height="${h}" filter="url(#${id}-m)"/>
<rect width="${w}" height="${h}" filter="url(#${id}-f)"/>
${lines}${stains}${ring}${fold}
<path d="${d}" fill="none" stroke="${burn}" stroke-width="${kind === 'parch' ? 7 : 5}" opacity="${kind === 'parch' ? 0.42 : 0.3}" filter="url(#${id}-e)"/>
</g>
<path d="M${w - curl} ${h - 1.5} L${w - 1.5} ${h - curl} L${(w - curl * 0.82).toFixed(1)} ${(h - curl * 0.82).toFixed(1)} Z" fill="url(#${id}-k)"/>
<path d="M${w - curl} ${h - 1.5} L${(w - curl * 0.82).toFixed(1)} ${(h - curl * 0.82).toFixed(1)} L${w - 1.5} ${h - curl}" fill="none" stroke="${burn}" stroke-width=".5" opacity=".35"/>
</svg>`;
}
