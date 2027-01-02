// 보상의 움직임 (2026-12-26 만든 사람: 효과 고치기 넷째. 전에는 받아도 수만 조용히 바뀌었다).
//   받은 것은 있던 자리에서 나와 제자리로 간다: 은화 · 정수 → 지갑, 카드 → 출전 덱, 배지 → 내 배지, 편지 → 메시지함.
//   지갑의 수는 닿은 만큼만 오르고, 쓴 은화는 지갑에서 나간다.
//
// 저장은 누른 순간 끝나 있다. 여기서는 아직 닿지 않은 몫(held)을 빼고 보여 줄 뿐이라, 도중에 나가도 잃지 않는다.
// 화면은 render()마다 새로 그려지므로 날아다니는 것은 #rw 층에 두고, 닿을 곳은 떠날 때마다 새로 찾는다. 누르기는 막지 않는다.
import { wallet, type Prize } from './collection';
import { shiftBusy, shiftRun } from './shift';
import { COIN, SHARD, sipAt, sipTime, sips, type Sip } from './sip';
import { sfx } from './sound';

type Kind = 'silver' | 'essence';
export interface Spot { x: number; y: number }
/** 보상이 있던 자리. 다시 그리면 사라지므로 그리기 전에 재 둔다 */
export interface Source { silver?: Spot; essence?: Spot; card?: Spot; face?: Spot; at: Spot }
/** 가운데에 크게 보여 줄 것 (카드 앞면이나 배지) */
export interface Gift { kind: 'card' | 'face'; html: string }

const held: Record<Kind, number> = { silver: 0, essence: 0 };
/** 지갑에 보일 수 */
export const purse = (k: Kind): number => wallet()[k] - held[k];

let queue: (() => void)[] = [];
let timers = new Set<number>();
let gifts = 0;
let ranked = false;
/** 지난번 첫 화면에서 본 등급 조건과 퀘스트의 진행 */
let seen: Map<string, string> | null = null;

const table = () => document.getElementById('table');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = (sel: string) => [...(table()?.querySelectorAll<HTMLElement>(sel) ?? [])].filter((e) => !e.closest('.husk'));
let scale = 1;
function spot(el: Element | null | undefined): Spot | undefined {
  const t = table();
  if (!t || !el) return undefined;
  const a = t.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  if (!b.width) return undefined;
  return { x: (b.left + b.width / 2 - a.left) / scale, y: (b.top + b.height / 2 - a.top) / scale };
}
function layer(): HTMLElement | null {
  const t = table();
  if (!t) return null;
  let l = document.getElementById('rw');
  if (!l) {
    l = document.createElement('div');
    l.id = 'rw';
    l.setAttribute('aria-hidden', 'true');
    t.appendChild(l);
  }
  return l;
}
function later(ms: number, fn: () => void): void {
  const id = window.setTimeout(() => {
    timers.delete(id);
    fn();
  }, ms);
  timers.add(id);
}
function put(cls: string, html = ''): HTMLElement {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  layer()?.appendChild(el);
  return el;
}
const paint = () => live('[data-purse]').forEach((e) => (e.textContent = String(purse(e.dataset.purse as Kind))));
/** 지금 보이는 지갑의 그 재화: 창 위의 지갑이 먼저, 없으면 화면의 것 */
const purseEl = (k: Kind) => live(`#ov [data-purse="${k}"]`)[0] ?? live(`[data-purse="${k}"]`)[0];

/** 화면이 바뀌었다: 날던 것을 거두고 수를 맞춘다. 새 화면에서 시작할 것(queue)은 둔다 */
export function rewardFlush(): void {
  timers.forEach((t) => clearTimeout(t));
  timers = new Set();
  held.silver = held.essence = 0;
  due.silver = [];
  due.essence = [];
  gifts = 0;
  document.getElementById('rw')?.remove();
}

// ── 알림: 그리기 전에 부른다 ──
export function rewardSource(el: Element | null, k: number): Source {
  scale = k || 1;
  // 스크롤에 가려진 줄은 창의 안쪽 가장자리에서 나오게
  const box = el?.closest('.sbody')?.getBoundingClientRect();
  const t = table()?.getBoundingClientRect();
  const clip = (p?: Spot): Spot | undefined => (p && box && t ? { x: p.x, y: Math.max((box.top - t.top) / scale, Math.min((box.bottom - t.top) / scale, p.y)) } : p);
  const at = clip(spot(el)) ?? { x: (table()?.offsetWidth ?? 960) / 2, y: (table()?.offsetHeight ?? 540) / 2 };
  const of = (sel: string) => clip(spot(el?.querySelector(sel))) ?? at;
  return { at, silver: of('.money.silver i'), essence: of('.money.ess i'), card: of('.pz-card'), face: of('.pz-face') };
}
/** 받았다. wait = 기다렸다 떠날 때까지 (ms) */
export function rewardGain(p: Prize, from: Source, things: Gift[], wait = 0): void {
  if (calm()) return p.silver || p.essence ? sfx.coin() : sfx.gift();
  for (const k of ['silver', 'essence'] as const) {
    const n = p[k] ?? 0;
    if (!n) continue;
    held[k] += n;
    queue.push(() => later(wait, () => pour(k, n, from[k] ?? from.at)));
  }
  things.forEach((g) => queue.push(() => later(wait + 60, () => show(g, from[g.kind] ?? from.at))));
}
/** 판의 보상: 결과 창의 '은화 +45'에서 창 위의 지갑으로 */
export function rewardPrize(p: Prize, wait: number, k: number): void {
  scale = k || 1;
  if (calm()) return;
  for (const kind of ['silver', 'essence'] as const) held[kind] += p[kind] ?? 0;
  queue.push(() => {
    shiftRun('.rprize', [{ opacity: 0, translate: '0 8px' }, {}], 240, Math.max(0, wait - 420));
    later(wait, () => {
      const at = spot(live('.rprize')[0]) ?? { x: 480, y: 270 };
      for (const [kind, sel] of [['silver', '.rprize .money.silver i'], ['essence', '.rprize .money.ess i']] as const) if (p[kind]) pour(kind, p[kind]!, spot(live(sel)[0]) ?? at, kind === 'essence' && p.silver ? 260 : 0);
    });
  });
}
/** 은화를 썼다: 지갑에서 나가 산 카드(to: 그 카드를 찾는 선택자)로 */
export function rewardSpend(n: number, to: string, k: number): void {
  scale = k || 1;
  if (calm()) return sfx.coin();
  held.silver -= n;
  queue.push(() => {
    const bought = () => live(to)[0];
    const src = spot(purseEl('silver'));
    const dst = spot(bought());
    if (!src || !dst) {
      held.silver += n;
      return paint();
    }
    const many = 7;
    let done = 0;
    const way = sips(many, src, () => ({ x: dst.x + (Math.random() - 0.5) * 34, y: dst.y + (Math.random() - 0.5) * 44 }), 20, 28, 0.62, 0.18);
    expect('silver', way.map(sipTime));
    way.forEach((s) =>
      coin('silver', s, () => {
        strike('silver');
        done++;
        held.silver += Math.floor((n * done) / many) - Math.floor((n * (done - 1)) / many);
        paint();
      }),
    );
    later(Math.max(...way.map(sipTime)) + 20, () => {
      sfx.gift(true);
      const el = bought();
      el?.animate([{ scale: 1.1, filter: 'brightness(1.7)' }, { scale: 0.98, offset: 0.5 }, { scale: 1, filter: 'brightness(1)' }], { duration: 420, easing: 'ease-out' });
      // 값표의 구슬 가운데 방금 찬 것이 한 번 튄다
      [...(el?.parentElement?.querySelectorAll('.sp-pips i.on') ?? [])].pop()?.animate([{ scale: 2.2 }, { scale: 1 }], { duration: 360, easing: 'ease-out' });
    });
  });
}
/** 퀘스트를 마쳤다: 줄을 긋고, 쪽지가 집게에서 떨어진다. 남은 쪽지는 올라와 자리를 메운다 */
export function rewardSlip(slip: HTMLElement | null, k: number): void {
  scale = k || 1;
  if (!slip || calm()) return;
  const t = table()!.getBoundingClientRect();
  const place = (e: Element) => (e.getBoundingClientRect().top - t.top) / scale;
  const kin = new Map([...(slip.parentElement?.querySelectorAll<HTMLElement>('.pp-slip') ?? [])].map((e) => [e.dataset.q!, place(e)]));
  const at = spot(slip)!;
  const el = slip.cloneNode(true) as HTMLElement;
  el.querySelectorAll('[data-act]').forEach((x) => x.remove());
  const w = slip.offsetWidth;
  const h = slip.offsetHeight;
  queue.push(() => {
    const g = put('rw-slip');
    Object.assign(g.style, { left: `${at.x - w / 2}px`, top: `${at.y - h / 2}px`, width: `${w}px`, height: `${h}px` });
    Object.assign(el.style, { width: '100%', height: '100%' });
    g.appendChild(el);
    pen(el.querySelector<HTMLElement>('.hm-qt b'), 0);
    sfx.pen();
    g.animate([{}, { offset: 0.5 }, { translate: '10px 150px', rotate: '17deg', opacity: 0 }], { duration: 900, easing: 'ease-in', fill: 'forwards' });
    later(900, () => g.remove());
    // 쪽지 칸이 짧아져 아래에서 올라오는 쪽지가 잘리지 않게, 움직이는 동안만 연다
    const box = live('.hm-notes')[0];
    if (box) {
      box.style.overflow = 'visible';
      later(820, () => (box.style.overflow = ''));
    }
    for (const [id, y] of kin) {
      const now = live(`.pp-slip[data-q="${id}"]`)[0];
      if (now) shiftRun(`.pp-slip[data-q="${id}"]`, [{ translate: `0 ${(y - place(now)).toFixed(1)}px` }, {}], 320, 460);
    }
  });
}
/** 메시지함에 편지가 왔다 */
export function rewardMail(): void {
  if (calm()) return;
  queue.push(() => {
    const go = shiftBusy() + 500;
    shiftRun('.hm-wax', [{ scale: 0 }, { scale: 1.5, offset: 0.6 }, {}], 320, go + 560);
    later(go, () => {
      const to = spot(live('[data-act="mail-open"] .hm-obj')[0]);
      const t = table()!;
      if (!to) return;
      const from = { x: t.offsetWidth / 2, y: t.offsetHeight + 30 };
      sfx.open();
      const el = put('rw-mail', '<svg viewBox="0 0 44 32"><path d="M1.5 1.5h41v29h-41z"/><path d="M1.5 2l20.5 17L42.500 2"/><circle cx="22" cy="18" r="5.500"/></svg>');
      arc(el, from, to, 560, 70, 1.25, 0.6, -14, () => {
        sfx.put();
        live('[data-act="mail-open"] .hm-obj')[0]?.animate([{}, { rotate: '-9deg', translate: '0 -4px' }, { rotate: '6deg' }, {}], { duration: 380, easing: 'ease-out' });
      });
    });
  });
}
/** 등급이 올랐다. 창이 닫혀 첫 화면이 보일 때 보여 준다 */
export function rewardRank(): void {
  ranked = true;
}

/** 모두 다시 그린 뒤에 */
export function rewardAfter(home: boolean, k: number): void {
  scale = k || 1;
  if (home) {
    if (ranked && !calm()) rank();
    ranked = false;
    progress();
  }
  const q = queue;
  queue = [];
  try {
    q.forEach((f) => f());
  } catch (err) {
    // 꾸밈이다: 탈이 나면 수만 맞추고 넘어간다
    console.warn('보상 오류', err);
    rewardFlush();
    paint();
  }
}

function rank(): void {
  const wait = shiftBusy() + 260;
  const n = live('.hm-ore svg').length;
  for (let i = 1; i <= n; i++) {
    shiftRun(`.hm-ore svg:nth-child(${i})`, [{ opacity: 0, translate: '0 -46px', rotate: '-80deg', easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, { opacity: 1, translate: '0 0', offset: 0.55 }, { translate: '0 -6px', offset: 0.75 }, {}], 460, wait + i * 170, 'linear');
    later(wait + i * 170 + 255, () => sfx.ore(i));
  }
  const end = wait + n * 170 + 300;
  shiftRun('.hm-rank', [{}, { scale: 1.16, filter: 'brightness(1.6)', offset: 0.35 }, {}], 520, end);
  shiftRun('.pp-rank', [{ opacity: 0, translate: '0 -40px', rotate: '-7deg' }, { opacity: 1, translate: '0 3px', rotate: '1deg', offset: 0.6 }, {}], 420, end + 160);
  later(end, () => {
    sfx.gift();
    const at = spot(live('.hm-ore')[0]);
    if (at) burst(at, 9);
  });
  rewardMail();
}
/** 등급 조건과 퀘스트가 지난번보다 나아갔으면 그 수가 튀고, 채운 조건에는 펜으로 줄을 긋는다 */
function progress(): void {
  const now = new Map<string, string>();
  const rows = [...live('.pp-rank li').map((e) => ({ e, key: `r ${e.querySelector('span')?.textContent}`, num: e.querySelector('b') })), ...live('.pp-slip').map((e) => ({ e, key: `q ${e.dataset.q}`, num: e.querySelector('small') }))];
  let n = 0;
  for (const { e, key, num } of rows) {
    const v = num?.textContent ?? '';
    now.set(key, v);
    const old = seen?.get(key);
    if (old === undefined || old === v || calm()) continue;
    const wait = shiftBusy() + 200 + n++ * 220;
    later(wait, () => sfx.tick());
    num?.animate([{ scale: 1 }, { scale: 1.55, color: '#8a2f1c', offset: 0.3 }, { scale: 1 }], { duration: 480, delay: wait, easing: 'ease-out' });
    if (e.classList.contains('ok')) {
      pen(e.querySelector('span'), wait + 260);
      later(wait + 260, () => sfx.pen());
    }
  }
  seen = now;
}
/** 펜으로 왼쪽에서 오른쪽으로 줄을 긋는다. 다 그으면 본디 모양(밑줄 장식)으로 */
function pen(el: HTMLElement | null | undefined, delay: number): void {
  if (!el) return;
  const st = el.style;
  const keep = st.cssText;
  st.textDecoration = 'none';
  st.background = 'linear-gradient(rgba(42, 29, 18, 0.8), rgba(42, 29, 18, 0.8)) no-repeat 0 56% / 0 1.6px';
  el.animate([{ backgroundSize: '0 1.6px' }, { backgroundSize: '100% 1.6px' }], { duration: 260, delay, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'forwards' });
  if (!el.closest('.rw-slip')) window.setTimeout(() => {
    st.cssText = keep;
    el.getAnimations().forEach((a) => a.cancel());
  }, delay + 420);
}

// ── 날아가는 것 ──
/** from에서 to로 휘어 날아간다. 처음엔 튀어나왔다가 점점 빨라져 빨려 든다 */
function arc(el: HTMLElement, from: Spot, to: Spot, ms: number, bend: number, s0: number, s1: number, spin: number, land: () => void): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const mx = (from.x + to.x) / 2 + (dy / len) * bend;
  const my = (from.y + to.y) / 2 - (dx / len) * bend;
  const frames: Keyframe[] = [];
  for (let i = 0; i <= 12; i++) {
    const p = i / 12;
    const t = 0.35 * p + 0.65 * p * p * p;
    const x = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * mx + t * t * to.x;
    const y = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * my + t * t * to.y;
    const s = s0 + (s1 - s0) * p ** 2.4;
    frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) rotate(${(spin * p).toFixed(0)}deg) scale(${(s * Math.min(1, 0.45 + p * 4)).toFixed(3)})`, opacity: p > 0.95 ? 0.4 : 1 });
  }
  el.animate(frames, { duration: ms, fill: 'both' });
  later(ms, () => {
    el.remove();
    land();
  });
}
/** 한 닢이 빨려 든다: 튀어나와 떠 있다가 점점 빨라지며 작아지고 흐려진다 (client/sip.ts). 은화는 뒤집히며, 결정은 기울며 난다 */
function coin(kind: Kind, s: Sip, land: () => void): void {
  const el = put(`rw-coin ${kind}`, `<img src="${kind === 'silver' ? COIN : SHARD}" alt="">`);
  const ms = sipTime(s);
  const n = Math.round(ms / 24);
  const flip = (Math.random() < 0.5 ? -1 : 1) * (420 + Math.random() * 380);
  const lean = Math.random() * 70 - 35;
  const spin = (Math.random() - 0.5) * 220;
  const frames: Keyframe[] = [];
  for (let i = 0; i <= n; i++) {
    const c = sipAt(s, (ms * i) / n);
    const d = (c.dir * 180) / Math.PI;
    const own = kind === 'silver' ? `rotate(${(lean - d).toFixed(1)}deg) rotateY(${((flip * i) / n).toFixed(0)}deg)` : `rotate(${(lean + (spin * i) / n - d).toFixed(1)}deg) rotateY(0deg)`;
    frames.push({ transform: `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) translate(-50%, -50%) rotate(${d.toFixed(1)}deg) scale(${(c.size * (1 + c.long)).toFixed(3)}, ${(c.size * (1 - c.long * 0.45)).toFixed(3)}) ${own}`, opacity: c.alpha.toFixed(3) });
  }
  el.animate(frames, { duration: ms, fill: 'both' });
  later(ms, () => {
    el.remove();
    land();
  });
}
/** 닿을 때마다 지갑의 그림이 살짝 부푼다. 움직임은 하나만 둔다: 부푸는 중에 또 닿으면 그대로 이어지고, 마지막에 가라앉는다
 *  (전에는 겹쳐 더해져, 모두 받으면 1.13배가 아니라 1.7배까지 커졌다. 2026-12-26 아스트라의 검토) */
const swell: Partial<Record<Kind, { a: Animation; el: Element }>> = {};
function gulp(kind: Kind): void {
  const i = purseEl(kind)?.parentElement?.querySelector('i');
  if (!i) return;
  const now = swell[kind];
  const last = !due[kind].length;
  const same = now?.el === i && now.a.playState === 'running';
  if (same && !last && Number(now.a.currentTime) < 55) return;
  const from = same ? Math.min(1.14, parseFloat(getComputedStyle(i).scale) || 1) : 1;
  if (same) now.a.cancel();
  const a = i.animate([{ scale: from, easing: 'ease-out' }, { scale: last ? 1.12 : 1.1, offset: 55 / 205, easing: 'cubic-bezier(0.18, 0.75, 0.25, 1)' }, { scale: 1 }], { duration: 205 });
  swell[kind] = { a, el: i };
}
/** 앞으로 닿을 때 (performance.now 기준). 여러 편지를 함께 받아도 같은 재화는 한 묶음으로 센다 */
const due: Record<Kind, number[]> = { silver: [], essence: [] };
/** 이번 묶음에서 낸 소리의 수와 마지막으로 낸 때 */
const rung: Record<Kind, { n: number; at: number }> = { silver: { n: 0, at: -1e9 }, essence: { n: 0, at: -1e9 } };
function expect(kind: Kind, ms: number[]): void {
  const now = performance.now();
  due[kind].push(...ms.map((t) => now + t));
  due[kind].sort((a, b) => a - b);
}
/** 하나가 닿았다. 소리는 첫째와 마지막, 그 사이 띄엄띄엄만: 다섯이면 두세 번, 열이 넘으면 네다섯 번 */
function strike(kind: Kind): void {
  const now = performance.now();
  due[kind].shift();
  const r = rung[kind];
  if (now - r.at > 600) r.n = 0;
  const rest = due[kind];
  const last = !rest.length;
  const gap = now - r.at;
  // 곧 마지막이 닿으면 거기에 맡긴다
  if (!last && r.n && (gap < 100 + r.n * 12 || (kind === 'silver' && now - rung.essence.at < 60) || rest[rest.length - 1] - now < 90)) return;
  if (kind === 'silver') sfx.coin(!r.n ? 'first' : last ? 'last' : 'mid');
  else sfx.essIn(r.n);
  r.n = last ? 0 : r.n + 1;
  r.at = now;
}
/** 재화가 지갑으로 빨려 든다. 많을수록 여러 닢, 닿을 때마다 소리가 나고 수가 오른다 */
function pour(kind: Kind, n: number, from: Spot, wait = 0): void {
  const many = Math.min(n, kind === 'silver' ? Math.round(5 + Math.min(9, n / 14)) : Math.round(4 + Math.min(6, n / 6)));
  later(wait, () => {
    const to = spot(purseEl(kind)?.parentElement?.querySelector('i'));
    let done = 0;
    const land = () => {
      const share = Math.floor((n * (done + 1)) / many) - Math.floor((n * done) / many);
      held[kind] -= share;
      paint();
      const box = purseEl(kind)?.parentElement;
      // 지갑이 보이지 않는 곳(기록 창 등)에서는 수만 맞춘다
      if (box) strike(kind);
      else due[kind].shift();
      gulp(kind);
      if (++done === many) {
        const p = spot(box);
        if (p) plus(kind, p, n);
      }
    };
    if (!to) {
      expect(kind, Array(many).fill(0));
      for (let i = 0; i < many; i++) land();
      return;
    }
    const way = sips(many, from, () => to, 42, 34, 0.62, kind === 'silver' ? 0.18 : 0.38);
    expect(kind, way.map(sipTime));
    // 떠나기 시작할 때 공기가 딸려 간다
    later(150, () => sfx.sip(0.35 + many * 0.034));
    way.forEach((s) => coin(kind, s, land));
  });
}
/** 다 닿으면 지갑 아래에 얼마가 늘었는지. 잇달아 받으면 한 수로 모인다 */
const sums: Partial<Record<Kind, { el: HTMLElement; n: number; no: number }>> = {};
function plus(kind: Kind, at: Spot, n: number): void {
  const old = sums[kind]?.el.isConnected ? sums[kind] : undefined;
  const s = (sums[kind] = old ?? { el: put('rw-plus'), n: 0, no: 0 });
  s.n += n;
  const no = ++s.no;
  s.el.textContent = `+${s.n}`;
  Object.assign(s.el.style, { left: `${at.x}px`, top: `${at.y + 26}px` });
  if (old) s.el.animate([{ scale: 1.3 }, { scale: 1 }], { duration: 180, easing: 'ease-out' });
  else s.el.animate([{ opacity: 0, translate: '0 -8px' }, { opacity: 1, translate: '0 0' }], 180);
  later(1100, () => {
    if (no !== s.no) return;
    s.el.animate([{ opacity: 1 }, { opacity: 0, translate: '0 6px' }], { duration: 300, fill: 'forwards' });
    later(300, () => {
      s.el.remove();
      delete sums[kind];
    });
  });
}
/** 작은 빛 조각이 튄다 */
function burst(at: Spot, n: number): void {
  for (let i = 0; i < n; i++) {
    const el = put('rw-bit');
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const r = 26 + Math.random() * 22;
    Object.assign(el.style, { left: `${at.x}px`, top: `${at.y}px` });
    el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.3, translate: `${Math.cos(a) * r}px ${Math.sin(a) * r}px` }], { duration: 460 + Math.random() * 160, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)', fill: 'forwards' });
    later(640, () => el.remove());
  }
}
/** 카드나 배지는 가운데에 크게 떠올랐다가 제자리로 간다. 여럿이면 옆으로 나란히 */
function show(g: Gift, from: Spot): void {
  const t = table();
  if (!t) return;
  const at = gifts++;
  const mid = { x: t.offsetWidth / 2 + (at ? (at % 2 ? 1 : -1) * Math.ceil(at / 2) * 178 : 0), y: t.offsetHeight / 2 };
  const el = put(`rw-gift g-${g.kind}`, `<i class="rw-ray"></i><div class="rw-in">${g.html}</div>`);
  el.querySelectorAll('[data-act]').forEach((x) => x.removeAttribute('data-act'));
  const pos = (p: Spot, s: number, extra = '') => `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%) scale(${s}) ${extra}`;
  el.animate([{ transform: pos(from, 0.12), opacity: 0.4 }, { transform: pos(mid, 1.07), opacity: 1, offset: 0.75 }, { transform: pos(mid, 1), opacity: 1 }], { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' });
  el.querySelector('.rw-in')?.animate([{ transform: 'rotateY(-200deg)' }, { transform: 'rotateY(0)' }], { duration: 460, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
  later(330, () => {
    sfx.gift();
    burst(mid, 12);
  });
  later(1500, () => {
    gifts = Math.max(0, gifts - 1);
    const sel = g.kind === 'card' ? '.hm-thumb' : '.hm-face';
    const to = spot(live(sel)[0]) ?? { x: mid.x, y: t.offsetHeight + 80 };
    el.classList.add('go');
    el.animate([{ transform: pos(mid, 1) }, { transform: pos({ x: mid.x + (to.x - mid.x) * 0.55, y: mid.y + (to.y - mid.y) * 0.3 }, 0.55, 'rotate(-8deg)'), offset: 0.55 }, { transform: pos(to, 0.24), opacity: 0.5 }], { duration: 460, easing: 'cubic-bezier(0.5, 0, 0.9, 0.7)', fill: 'forwards' });
    later(460, () => {
      el.remove();
      sfx.put();
      live(sel)[0]?.animate([{ scale: 1.16, filter: 'brightness(1.5)' }, { scale: 1, filter: 'brightness(1)' }], { duration: 300, easing: 'ease-out' });
    });
  });
}
