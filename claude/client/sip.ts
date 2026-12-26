// 재화가 빨려 드는 길 (2026-12-26 만든 사람: 자원이 빨려들 때 경직된 느낌이 난다).
//   전에는 아이콘(탁자에 누운 동전 두 닢, 돌받침이 붙은 수정 무더기)이 똑같은 간격과 빠르기로 곧장 떠나, 크기도 빛깔도 그대로인 채 닿는 순간 사라졌다.
//   이제 한 닢 · 한 조각씩 튀어나와 흩어지고, 잠깐 떠 있다가, 저마다 다른 때에 끌려가기 시작해 점점 빨라지며 작아지고 흐려진다.
// 지갑(client/reward.ts, 화면 요소)과 가속기(client/drawfx.ts, 그림판)가 함께 쓴다.
const svg = (box: string, body: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="96" height="96">${body}</svg>`)}`;
/** 은화 한 닢의 앞면 (아이콘의 은화와 같은 빛깔) */
export const COIN = svg(
  '0 0 48 48',
  '<circle cx="24" cy="24" r="22" fill="#8c8171" stroke="#33271d" stroke-width="2.4"/><circle cx="24" cy="24" r="18.6" fill="#b8ad9a"/><path d="M8.5 31A18.6 18.6 0 0 1 32 7.2L15 38.6A18.6 18.6 0 0 1 8.5 31Z" fill="#dcd3c0"/><circle cx="24" cy="24" r="12.6" fill="#a39886" stroke="#5c5041" stroke-width="1.6"/><path d="M13.4 28.6A11.6 11.6 0 0 1 28.6 13.4L19 34.4A11.6 11.6 0 0 1 13.4 28.6Z" fill="#c9bfab"/><path d="M6.5 22A17.6 17.6 0 0 1 22 6.5" fill="none" stroke="#f6efdf" stroke-width="2" stroke-linecap="round"/>',
);
/** 정수 결정 한 조각 */
export const SHARD = svg(
  '0 0 48 48',
  '<path d="M25 2 34.5 13 32.5 38 24 46 15 37.5 14 14Z" fill="#7a4687" stroke="#2a1722" stroke-width="2.2" stroke-linejoin="round"/><path d="M25 3.6 22.8 17 23.6 44.5 16 37 15.2 14.5Z" fill="#a56bb3"/><path d="M25 3.6 33.2 13.5 22.8 17Z" fill="#f0c9ad"/><path d="M22.8 17 33.2 13.5 31.4 37.5 23.6 44.5Z" fill="#6b3b79"/><path d="M18 18.5 18.8 33" stroke="#dcb2e2" stroke-width="1.8" stroke-linecap="round"/>',
);

export interface Sip {
  x0: number;
  y0: number;
  /** 튀어나와 흩어지는 만큼 */
  hx: number;
  hy: number;
  x1: number;
  y1: number;
  /** 끌려가는 길이 옆으로 휘는 만큼 */
  bend: number;
  /** 떠서 기다리는 때까지, 끌려가는 데 걸리는 시간 (ms) */
  wait: number;
  pull: number;
  /** 길의 어디쯤(0~1)부터 흐려지나. 삼키는 입이 크면 더 깊이 들어간 뒤에 */
  fade: number;
  /** 끌려가며 가는 쪽으로 늘어나는 몫. 쇠인 은화는 조금만, 결정은 길게 */
  stretch: number;
}
export const sipTime = (s: Sip): number => s.wait + s.pull;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const soft = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
};

/** 여러 닢의 길. 가까이에 저마다 흩어지고, 떠나는 차례와 간격이 고르지 않다. reach = 흩어지는 넓이 */
export function sips(n: number, from: { x: number; y: number }, to: (i: number) => { x: number; y: number }, reach: number, gap = 34, fade = 0.62, stretch = 0.38): Sip[] {
  const turn = rnd(0, Math.PI * 2);
  return Array.from({ length: n }, (_, i) => {
    // 고르게 돌려 가며 흩어 한쪽에 뭉치지 않게 (황금각), 갈 쪽으로 조금 기운다
    const a = turn + i * 2.4 + rnd(-0.35, 0.35);
    const r = reach * Math.sqrt((i + rnd(0.6, 1)) / n);
    const t = to(i);
    const far = Math.hypot(t.x - from.x, t.y - from.y) || 1;
    const lean = (reach * 0.7) / far;
    return { x0: from.x, y0: from.y, hx: Math.cos(a) * r + (t.x - from.x) * lean, hy: Math.sin(a) * r * 0.85 + (t.y - from.y) * lean, x1: t.x, y1: t.y, bend: rnd(-0.26, 0.26), wait: 180 + i * gap + rnd(0, gap * 1.5), pull: rnd(420, 530), fade, stretch };
  });
}

/** 떠난 지 t ms 뒤의 모습: 자리, 크기(1 = 제 크기), 투명도, 끌려가는 쪽으로 늘어난 만큼과 그 방향(rad) */
export function sipAt(s: Sip, t: number): { x: number; y: number; size: number; alpha: number; long: number; dir: number } {
  // 튀어나온 힘은 서서히 빠진다: 뚝 멈추지 않고 떠나기 직전까지 조금씩 흐른다
  const out = 1 - Math.exp(-t / 105);
  const x = s.x0 + s.hx * out;
  const y = s.y0 + s.hy * out;
  const q = Math.min(1, Math.max(0, (t - s.wait) / s.pull));
  const e = q * q * (0.5 + 0.5 * q);
  const u = 1 - e;
  const dx = s.x1 - x;
  const dy = s.y1 - y;
  const cx = (x + s.x1) / 2 - dy * s.bend;
  const cy = (y + s.y1) / 2 + dx * s.bend;
  return {
    x: u * u * x + 2 * u * e * cx + e * e * s.x1,
    y: u * u * y + 2 * u * e * cy + e * e * s.y1,
    size: (0.35 + 0.65 * soft(t / 130)) * (1 - 0.62 * soft((e - s.fade + 0.22) / (1.22 - s.fade))),
    alpha: soft(t / 60) * (1 - soft((e - s.fade) / (1 - s.fade))),
    long: s.stretch * soft((e - 0.15) / 0.5),
    dir: Math.atan2(u * (cy - y) + e * (s.y1 - cy), u * (cx - x) + e * (s.x1 - cx)),
  };
}
