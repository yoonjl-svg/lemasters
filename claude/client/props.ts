// 첫 화면 오른쪽 단추와 쪽지 (2026-12-20 만든 사람: 호두나무 탁자 위에 정말 올려져 있다고 생각하고 입체로.
// 배우기 = 책, 메시지 = 잉크병과 깃털펜, 상점 = 재료 주머니, 소환 = 광석 덩어리. 쪽지는 낡은 종이와 부드러운 양피지)
// 빛은 왼쪽 위에서 온다. 물건마다 탁자에 번진 그림자를 깐다. 그라데이션 id는 물건마다 앞글자를 달리한다.

/** 배우기: 탁자에 눕힌 가죽 장정 책 (책등 · 금박 띠 · 책장 · 가름끈) */
export const PROP_BOOK = `<svg viewBox="0 0 120 100" aria-hidden="true"><defs>
<filter id="pb-sh" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="3.2"/></filter>
<linearGradient id="pb-cov" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9a4330"/><stop offset=".5" stop-color="#6b2618"/><stop offset="1" stop-color="#3d130b"/></linearGradient>
<linearGradient id="pb-sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5e2014"/><stop offset="1" stop-color="#2a0b06"/></linearGradient>
<linearGradient id="pb-pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4e8c8"/><stop offset="1" stop-color="#c2a676"/></linearGradient>
<radialGradient id="pb-hl" cx=".3" cy=".25" r=".8"><stop offset="0" stop-color="#ffe2c0" stop-opacity=".35"/><stop offset="1" stop-color="#ffe2c0" stop-opacity="0"/></radialGradient>
<linearGradient id="pb-gd" x1="0" x2="1"><stop offset="0" stop-color="#8d6a2b"/><stop offset=".5" stop-color="#f2d58a"/><stop offset="1" stop-color="#9c7630"/></linearGradient>
</defs>
<ellipse cx="62" cy="80" rx="47" ry="9" fill="#000" opacity=".6" filter="url(#pb-sh)"/>
<path d="M14 50 L54 65 L54 78 L14 63 Z" fill="url(#pb-sp)"/>
<path d="M14 54.3 L54 69.3 M14 58.6 L54 73.6" stroke="url(#pb-gd)" stroke-width="1.1"/>
<path d="M54 65 L106 47 L106 60 L54 78 Z" fill="#3d130b"/>
<path d="M55.5 67.2 L104.5 50.2 L104.5 58.2 L55.5 75.6 Z" fill="url(#pb-pg)"/>
<path d="M55.5 69.3 L104.5 52.3 M55.5 71.4 L104.5 54.4 M55.5 73.5 L104.5 56.4" stroke="#9c7f50" stroke-width=".45" opacity=".75"/>
<path d="M14 50 L64 34 L106 47 L54 65 Z" fill="url(#pb-cov)"/>
<path d="M22.5 50.4 L63.6 37.4 L96.8 47.6 L54.6 61.1 Z" fill="none" stroke="url(#pb-gd)" stroke-width="1"/>
<ellipse cx="59.6" cy="49.2" rx="9" ry="4.4" transform="rotate(-6 59.6 49.2)" fill="none" stroke="url(#pb-gd)" stroke-width="1"/>
<path d="M59.6 46.4 L63.4 49.2 L59.6 52 L55.8 49.2 Z" fill="url(#pb-gd)"/>
<path d="M14 50 L64 34 L106 47 L54 65 Z" fill="url(#pb-hl)"/>
<path d="M14 50 L54 65 L106 47" fill="none" stroke="#c07a5e" stroke-width=".8" opacity=".55"/>
<path d="M83 70 L84.6 88 L82.2 85 L79.6 89 L79.2 71.3 Z" fill="#a3201c"/><path d="M83 70 L84.6 88" stroke="#5c0d0b" stroke-width=".6" opacity=".6"/>
</svg>`;

/** 메시지: 잉크병과 깃털펜 (유리병 속 검푸른 잉크 · 놋쇠 테 · 깃) */
export const PROP_INK = `<svg viewBox="0 0 120 100" aria-hidden="true"><defs>
<filter id="pi-sh" x="-40%" y="-80%" width="180%" height="260%"><feGaussianBlur stdDeviation="3"/></filter>
<linearGradient id="pi-gl" x1="0" x2="1"><stop offset="0" stop-color="#34466c"/><stop offset=".4" stop-color="#151e34"/><stop offset="1" stop-color="#05080f"/></linearGradient>
<linearGradient id="pi-br" x1="0" x2="1"><stop offset="0" stop-color="#7a5418"/><stop offset=".38" stop-color="#f4d88e"/><stop offset=".7" stop-color="#b08a3e"/><stop offset="1" stop-color="#5e3f10"/></linearGradient>
<linearGradient id="pi-va" x1="0" y1="1" x2=".6" y2="0"><stop offset="0" stop-color="#cfc6b2"/><stop offset=".55" stop-color="#fbf8ef"/><stop offset="1" stop-color="#e6dcc6"/></linearGradient>
<linearGradient id="pi-vb" x1="0" y1="1" x2=".6" y2="0"><stop offset="0" stop-color="#a89e88"/><stop offset="1" stop-color="#ddd3bd"/></linearGradient>
</defs>
<ellipse cx="52" cy="86" rx="31" ry="6.5" fill="#000" opacity=".6" filter="url(#pi-sh)"/>
<path d="M60 34 C66 24 80 12 106 3 C98 12 86 22 72 32 C68 35 64 36 60 34 Z" fill="url(#pi-vb)"/>
<path d="M59 37 C63 26 78 12 106 3 C92 9 78 18 66 31 C63 34 61 36 59 37 Z" fill="url(#pi-va)"/>
<path d="M70 27 L75 23.5 M78 19.5 L83 16 M88 12.5 L92 10" stroke="#a89e88" stroke-width=".7"/>
<path d="M51 48 C60 34 78 15 106 3" fill="none" stroke="#efe6d2" stroke-width="1.4" stroke-linecap="round"/>
<path d="M51 48 C56 41 61 35 66 30" fill="none" stroke="#8a7f68" stroke-width=".6" opacity=".7"/>
<path d="M28 84 C25 70 27 62 34 58 L66 58 C73 62 75 70 72 84 Q50 89.5 28 84 Z" fill="url(#pi-gl)"/>
<ellipse cx="50" cy="58.2" rx="16" ry="3.4" fill="#2c3b5e"/>
<path d="M42.5 58 L42.5 51 L57.5 51 L57.5 58 Z" fill="url(#pi-gl)"/>
<rect x="40" y="46.5" width="20" height="5" rx="1.4" fill="url(#pi-br)"/>
<ellipse cx="50" cy="46.6" rx="10" ry="2.1" fill="#0b0805"/>
<path d="M36 67 L64 67 L64.6 77 L35.4 77 Z" fill="#e7d8b4" opacity=".9"/>
<path d="M40 71 L60 71 M42 73.6 L58 73.6" stroke="#8a6a3a" stroke-width=".6" opacity=".7"/>
<path d="M31.5 64 C30.5 71 31 78 33 83" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".32" fill="none"/>
<path d="M66 62 C68 65 69 68 69.5 72" stroke="#9fb4e0" stroke-width="1.1" opacity=".5" fill="none" stroke-linecap="round"/>
<circle cx="35.5" cy="61.5" r="1.3" fill="#fff" opacity=".75"/>
</svg>`;

/** 상점: 재료가 든 가죽 주머니와 은화 (주름 · 바늘땀 · 묶은 끈) */
export const PROP_POUCH = `<svg viewBox="0 0 120 100" aria-hidden="true"><defs>
<filter id="pp-sh" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="3.2"/></filter>
<radialGradient id="pp-le" cx=".36" cy=".34" r=".78"><stop offset="0" stop-color="#c99257"/><stop offset=".55" stop-color="#8a5627"/><stop offset="1" stop-color="#43250d"/></radialGradient>
<linearGradient id="pp-nk" x1="0" x2="1"><stop offset="0" stop-color="#5e3613"/><stop offset=".45" stop-color="#ad7a46"/><stop offset="1" stop-color="#4d2b0f"/></linearGradient>
<radialGradient id="pp-co" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#c4ccd4"/><stop offset="1" stop-color="#69737d"/></radialGradient>
</defs>
<ellipse cx="58" cy="86" rx="40" ry="7" fill="#000" opacity=".6" filter="url(#pp-sh)"/>
<path d="M34 86 C15 82 13 60 30 48 C36 44 42 42 46 40 L62 40 C66 42 72 44 78 48 C95 60 93 82 74 86 Q54 90.5 34 86 Z" fill="url(#pp-le)"/>
<path d="M46 42 C43 52 40 63 38 77" stroke="#341a07" stroke-width="1.4" opacity=".45" fill="none"/>
<path d="M62 42 C66 54 70 64 72 79" stroke="#341a07" stroke-width="1.2" opacity=".35" fill="none"/>
<path d="M54 44 C54 56 55 68 56 83" stroke="#f0c48c" stroke-width="1" opacity=".22" fill="none"/>
<path d="M25 70 C34 81 74 83 87 70" stroke="#ecca92" stroke-width=".9" stroke-dasharray="2.2 2" opacity=".55" fill="none"/>
<ellipse cx="39" cy="59" rx="7" ry="12" transform="rotate(-22 39 59)" fill="#fff" opacity=".13"/>
<path d="M44 41 L42 30.5 L66 30.5 L64 41 Z" fill="url(#pp-nk)"/>
<path d="M37 30.5 L41 22 L45.5 28 L49.5 19.5 L54 27 L58 18.5 L62 27 L66.5 20.5 L71 30.5 Z" fill="#a46c37"/>
<path d="M41 22 L45.5 28 L49.5 19.5 M58 18.5 L62 27 L66.5 20.5" stroke="#5e3613" stroke-width=".7" fill="none" opacity=".7"/>
<path d="M37 30.5 L71 30.5 L67 33.5 L41 33.5 Z" fill="#5e3613"/>
<path d="M40.5 36.5 C50 39.5 58 39.5 67.5 36.5" stroke="#dcc38c" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M66.5 37.5 C72 44 70 52 74 59" stroke="#dcc38c" stroke-width="1.7" fill="none" stroke-linecap="round"/>
<path d="M66.5 37.5 C76 40 80 46 85 50" stroke="#dcc38c" stroke-width="1.7" fill="none" stroke-linecap="round"/>
<ellipse cx="90" cy="86.6" rx="9.5" ry="3.6" fill="#525b64"/><ellipse cx="90" cy="85.6" rx="9.5" ry="3.4" fill="url(#pp-co)"/>
<ellipse cx="99" cy="80" rx="6.6" ry="7.4" fill="url(#pp-co)" stroke="#525b64" stroke-width="1.2"/><ellipse cx="99" cy="80" rx="3.8" ry="4.4" fill="none" stroke="#8b949c" stroke-width=".6"/>
</svg>`;

/** 소환 (연금술): 보랏빛 결정이 박힌 광석 덩어리 (정수의 빛) */
const CRYSTAL = `<path d="M48 60 L50 26 L56 13 L56 58 Z" fill="url(#po-a)"/><path d="M56 58 L56 13 L63 26 L64 60 Z" fill="url(#po-b)"/><path d="M50 26 L56 13 L63 26 L56 21 Z" fill="#f1e6ff" opacity=".55"/><path d="M56 13 L56 58" stroke="#fff" stroke-width=".7" opacity=".55"/>`;
export const PROP_ORE = `<svg viewBox="0 0 120 100" aria-hidden="true"><defs>
<filter id="po-sh" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="po-gw" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
<linearGradient id="po-a" x1="0" x2="1"><stop offset="0" stop-color="#efe2ff"/><stop offset=".55" stop-color="#ad84ec"/><stop offset="1" stop-color="#6a42ad"/></linearGradient>
<linearGradient id="po-b" x1="0" x2="1"><stop offset="0" stop-color="#7a52c0"/><stop offset="1" stop-color="#2f1759"/></linearGradient>
</defs>
<ellipse cx="58" cy="86" rx="40" ry="7" fill="#000" opacity=".62" filter="url(#po-sh)"/>
<ellipse cx="56" cy="40" rx="24" ry="20" fill="#a77be6" opacity=".38" filter="url(#po-gw)"/>
<path d="M22 80 L26 62 L40 52 L60 50 L80 54 L94 66 L92 82 L60 88 Z" fill="#544d44"/>
<path d="M26 62 L40 52 L52 60 L36 72 Z" fill="#8f877b"/>
<path d="M40 52 L60 50 L64 60 L52 60 Z" fill="#a9a194"/>
<path d="M60 50 L80 54 L74 64 L64 60 Z" fill="#7b7367"/>
<path d="M80 54 L94 66 L84 72 L74 64 Z" fill="#5c544a"/>
<path d="M22 80 L26 62 L36 72 L40 84 Z" fill="#70685c"/>
<path d="M36 72 L52 60 L64 60 L74 64 L84 72 L70 82 L40 84 Z" fill="#665e53"/>
<path d="M84 72 L94 66 L92 82 L70 82 Z" fill="#3f3932"/>
<path d="M40 84 L70 82 L92 82 L60 88 L22 80 Z" fill="#37312b"/>
<circle cx="45" cy="76" r=".9" fill="#c9bfae"/><circle cx="78" cy="76" r=".8" fill="#b7ad9c"/><circle cx="31" cy="70" r=".7" fill="#d4cab8"/>
<g transform="translate(-14 14) rotate(-24 48 60) scale(.72)">${CRYSTAL}</g>
<g transform="translate(22 18) rotate(26 64 60) scale(.62)">${CRYSTAL}</g>
<g>${CRYSTAL}</g>
<path d="M74 28 l1.2 3.2 3.2 1.2 -3.2 1.2 -1.2 3.2 -1.2 -3.2 -3.2 -1.2 3.2 -1.2 z" fill="#fff" opacity=".85"/>
<path d="M44 40 l.8 2 2 .8 -2 .8 -.8 2 -.8 -2 -2 -.8 2 -.8 z" fill="#fff" opacity=".7"/>
</svg>`;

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
