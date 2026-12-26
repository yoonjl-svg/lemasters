// 판 위 카드의 움직임 (2026-12-26 만든 사람: 첫 손패가 한꺼번에 나타나고, 놓은 카드는 순간이동했다).
// 덱 → 손 (한 장씩 뒤집히며), 손 → 칸 · 땅 · 전술 칸, 상대 손 → 칸, 셔플(손 → 덱 → 손), 손 안에서 자리 옮기기.
//
// 판은 사건마다 통째로 다시 그려지므로 (innerHTML) 움직이는 카드는 #fx 층의 분신이 맡고, 진짜 카드는 분신이 닿을 때까지 투명하게 둔다.
// 그리기 직전에 손 안 카드의 자리를 재 두고(motionBefore), 그린 뒤 달라진 것을 찾아 띄운다(motionAfter).
// 분신은 매번 새 자리를 다시 물어보므로, 날아가는 동안 손이 다시 정렬돼도 부드럽게 따라간다. 누르기는 막지 않는다.
import { sfx } from './sound';

type Box = { cx: number; cy: number; w: number; h: number; r: number };
export type PlaceKind = 'unit' | 'item' | 'spell' | 'terrain' | 'site';
interface Place { mine: boolean; sel: string; kind: PlaceKind; defId: string | null; face: string; land: () => void }
interface Ghost {
  el: HTMLElement;
  inner: HTMLElement;
  from: Box;
  to: Box;
  /** 분신의 본디 크기 */
  w: number;
  h: number;
  t0: number;
  dur: number;
  /** 가운데에서 위로 솟는 높이, 가운데에서 더 커지는 몫 (탁자에서 들어 올린 느낌) */
  arc: number;
  lift: number;
  /** 1 = 뒷면에서 앞면으로, -1 = 앞면에서 뒷면으로 */
  flip: 0 | 1 | -1;
  /** 끝에 가서 사라진다 (유닛에 스미는 강화, 땅에 서는 건축) */
  melt: boolean;
  /** 셔플: 떠오르며 나타나거나(in) 스러지거나(out) 둘 다(both). 솟거나 뒤집히지 않는다 */
  fade: '' | 'in' | 'out' | 'both';
  slam: boolean;
  /** 닿을 때까지 가려 둘 진짜 카드. 다시 그려질 때마다 이 자리로 목적지를 고친다 */
  hide: string | null;
  start?: () => void;
  land?: () => void;
}

let ghosts: Ghost[] = [];
let raf = 0;
let scale = 1;
let game = -1;
/** 첫 손패를 나눠 줄 차례 */
let opening = false;
/** 그리기 직전의 손 안 카드와 필드 유닛의 자리. 판이 없었으면 null (움직임 없이 그대로 보인다) */
let hand: Map<string, { box: Box; el: HTMLElement; def: string; air: boolean }> | null = null;
let field = new Map<string, Box>();
let places: Place[] = [];
let burns: string[] = [];
/** 그 사이 뽑은 장 수: 새로 생긴 손 안 카드가 덱에서 온 것인지 가린다 */
let draws = 0;
let oppMoves: ('draw' | 'shuffle')[] = [];
let shuffled = false;
/** 다음 카드가 덱을 떠날 때 (한 장씩 차례로) */
let nextDeal = 0;

const table = () => document.getElementById('table');
// 치우는 중인 옛 화면(client/shift.ts)이 탁자에 잠깐 겹쳐 있으므로 판 안에서만 찾는다
const board = () => document.getElementById('board');
const q = (sel: string) => board()?.querySelector<HTMLElement>(sel) ?? null;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const MINE = '.ledger.me .cnt span:nth-child(1)';
const OPP_DECK = '.ledger.opp .cnt span:nth-child(1)';
const OPP_HAND = '.ledger.opp .cnt span:nth-child(2)';

/** 요소의 가운데와 본디 크기 (탁자 좌표). 손 안 카드는 부챗살로 기울어 있다 */
function boxOf(el: Element | null): Box | null {
  const t = table();
  if (!t || !(el instanceof HTMLElement)) return null;
  const a = t.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  if (!b.width) return null;
  return { cx: (b.left + b.width / 2 - a.left) / scale, cy: (b.top + b.height / 2 - a.top) / scale, w: el.offsetWidth, h: el.offsetHeight, r: el.classList.contains('sel') ? 0 : parseFloat(el.style.getPropertyValue('--r')) || 0 };
}
const small = (b: Box | null, w: number): Box | null => (b ? { ...b, w, h: w * 1.4, r: 0 } : null);

export function motionReset(): void {
  cancelAnimationFrame(raf);
  raf = 0;
  for (const g of ghosts) g.el.remove();
  ghosts = [];
  hand = null;
  field = new Map();
  places = [];
  burns = [];
  oppMoves = [];
  draws = 0;
  shuffled = opening = false;
  nextDeal = 0;
  document.querySelectorAll('.inair').forEach((e) => e.classList.remove('inair'));
}

// ── 알림: 사건이 일어날 때 부르고, 다음 그리기에서 움직인다 ──
/** 주사위가 끝났다: 다음에 보이는 손패는 덱에서 한 장씩 나눠 준다 */
export function motionDeal(): void {
  opening = true;
}
export function motionPlaced(p: Place): void {
  places.push(p);
}
export function motionDraw(mine: boolean, burnedFace?: string): void {
  if (!mine) oppMoves.push('draw');
  else if (burnedFace) burns.push(burnedFace);
  else draws++;
}
export function motionShuffle(mine: boolean): void {
  if (mine) shuffled = true;
  else oppMoves.push('shuffle');
}

/** 판을 다시 그리기 직전 */
export function motionBefore(k: number, gameNo: number): void {
  scale = k || 1;
  if (gameNo !== game) {
    motionReset();
    game = gameNo;
  }
  const els = board()?.querySelectorAll<HTMLElement>('.hand .hcard');
  if (!q('.hand')) {
    hand = null;
    return;
  }
  hand = new Map();
  for (const el of els ?? []) {
    const box = boxOf(el);
    if (box) hand.set(el.dataset.uid!, { box, el, def: el.dataset.def ?? '', air: el.classList.contains('inair') });
  }
  field = new Map();
  for (const el of board()?.querySelectorAll<HTMLElement>('.slot[data-u]') ?? []) {
    const box = boxOf(el);
    if (box) field.set(el.dataset.u!, box);
  }
}

/** 판을 다시 그린 직후. pace = 연출 빠르기, speed = 내 손놀림 빠르기 */
export function motionAfter(pace: number, speed: number): void {
  const t = table();
  if (!t) return;
  const drop = () => {
    places.forEach((p) => p.land());
    places = [];
    burns = [];
    oppMoves = [];
    draws = 0;
    shuffled = false;
  };
  if (!hand || calm()) return drop();
  try {
    move(pace, speed);
  } catch (err) {
    // 움직임은 꾸밈이다: 탈이 나면 카드를 제자리에 보이고 넘어간다
    console.warn('움직임 오류', err);
    ghosts.forEach((g) => g.el.remove());
    ghosts = [];
    t.querySelectorAll('.inair').forEach((e) => e.classList.remove('inair'));
  }
  places = [];
  burns = [];
  oppMoves = [];
  draws = 0;
  shuffled = false;
}

function move(pace: number, speed: number): void {
  const now = performance.now();
  const was = hand!;
  // 날고 있던 분신: 새로 그려진 진짜 카드를 다시 가리고 목적지를 고친다
  for (const g of ghosts) {
    if (!g.hide) continue;
    const el = q(g.hide);
    const b = boxOf(el);
    if (!el || !b) continue;
    el.classList.add('inair');
    g.to = b;
  }
  const flying = new Set(ghosts.map((g) => g.hide));
  const cards = [...(board()?.querySelectorAll<HTMLElement>('.hand .hcard') ?? [])];
  let all = false;
  if (opening && cards.length) {
    opening = false;
    all = true;
    for (let i = 0; i < cards.length; i++) oppMoves.push('draw');
  }
  const have = new Set(cards.map((c) => c.dataset.uid!));

  // 놓기. 내 카드는 손에서 사라진 그 카드가 날아간다
  const gone = [...was].filter(([uid]) => !have.has(uid));
  for (const p of places) {
    const target = q(p.sel);
    const to = boxOf(target);
    if (!target || !to) {
      p.land();
      continue;
    }
    if (p.mine) {
      const k = gone.findIndex(([, c]) => c.def === p.defId);
      const src = k >= 0 ? gone.splice(k, 1)[0][1] : null;
      if (!src) {
        p.land();
        continue;
      }
      const w = src.box.w;
      const h = src.box.h;
      const g = ghost({ front: src.el, back: p.kind === 'spell' ? copy(target) : null, mine: true, w, h, from: src.box, dur: (p.kind === 'unit' ? 250 : 290) / speed });
      if (p.kind === 'unit' || p.kind === 'spell') {
        g.to = to;
        g.hide = p.sel;
        target.classList.add('inair');
      } else {
        g.to = p.kind === 'item' ? { ...to, w: w * 0.62, h: h * 0.62, r: 0 } : { ...to, w: w * 0.42, h: h * 0.42, r: 0 };
        g.melt = true;
      }
      if (p.kind === 'spell') g.flip = -1;
      g.lift = 0.17;
      g.slam = true;
      g.land = () => {
        if (g.hide) settle(g.hide, p.kind === 'unit');
        p.land();
      };
    } else {
      const from = small(boxOf(q(OPP_HAND)), 17);
      if (!from) {
        p.land();
        continue;
      }
      const solid = p.kind === 'unit' || p.kind === 'spell';
      const w = solid ? to.w : 100;
      const h = solid ? to.h : 133;
      const g = ghost({ front: solid ? copy(target) : make(p.face), back: null, mine: false, w, h, from, dur: 380 / pace });
      g.to = solid ? to : { ...to, w: w * (p.kind === 'item' ? 0.62 : 0.42), h: h * (p.kind === 'item' ? 0.62 : 0.42), r: 0 };
      if (solid) {
        g.hide = p.sel;
        target.classList.add('inair');
      } else g.melt = true;
      if (p.kind !== 'spell') g.flip = 1;
      g.arc = 26;
      g.lift = 0.12;
      g.slam = true;
      g.start = () => sfx.card();
      g.land = () => {
        if (g.hide) settle(g.hide, p.kind === 'unit');
        p.land();
      };
    }
  }

  const deck = small(boxOf(q(MINE)), 24);
  // 셔플: 손 안의 카드가 덱 쪽으로 조금 밀리며 스러지고, 새 손패가 덱 쪽에서 조금 밀려 오며 떠오른다.
  // 한 장씩 날려 보내고 다시 던져 주던 것은 너무 공격적이었다 (2026-12-26 만든 사람: 부드럽고 덜 티나게)
  const drift = (b: Box, by: number): Box => {
    const dx = (deck?.cx ?? b.cx) - b.cx;
    const dy = (deck?.cy ?? b.cy) - b.cy;
    const k = Math.min(1, by / (Math.hypot(dx, dy) || 1));
    return { ...b, cx: b.cx + dx * k, cy: b.cy + dy * k + 5, w: b.w * 0.95, h: b.h * 0.95 };
  };
  const soft = shuffled && !!deck;
  if (soft) {
    let i = 0;
    for (const [, c] of was) {
      if (c.air) continue;
      const g = ghost({ front: c.el, back: null, mine: true, w: c.box.w, h: c.box.h, from: c.box, dur: 320 / speed });
      g.t0 = now + (i++ * 18) / speed;
      g.to = drift(c.box, 30);
      g.fade = 'out';
    }
    sfx.riffle();
    nextDeal = now + (300 + i * 18) / speed;
    all = true;
  }

  // 손 안: 자리를 옮긴 카드는 미끄러지고, 새 카드는 덱에서(또는 필드에서) 날아온다
  const gap = (soft ? 38 : all ? 92 : 120) / pace;
  for (const el of cards) {
    const uid = el.dataset.uid!;
    const sel = `.hcard[data-uid="${uid}"]`;
    if (flying.has(sel)) continue;
    const to = boxOf(el);
    if (!to) continue;
    const old = shuffled ? undefined : was.get(uid);
    if (old) {
      const dx = old.box.cx - to.cx;
      const dy = old.box.cy - to.cy;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) el.animate([{ translate: `${dx.toFixed(1)}px ${dy.toFixed(1)}px` }, { translate: '0 0' }], { duration: 190 / speed, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
      continue;
    }
    const back = field.get(uid);
    const drawn = !back && (all || draws > 0);
    if (drawn && !all) draws--;
    const from = back ?? (drawn ? (soft ? drift(to, 26) : deck) : { ...to, cy: to.cy - 46, w: to.w * 0.4, h: to.h * 0.4 });
    if (!from) continue;
    const g = ghost({ front: copy(el), back: null, mine: true, w: to.w, h: to.h, from, dur: (soft ? 460 : drawn ? 400 : 330) / pace });
    if (drawn && soft) {
      g.t0 = Math.max(now, nextDeal);
      nextDeal = g.t0 + gap;
      g.fade = 'in';
    } else if (drawn) {
      g.t0 = Math.max(now, nextDeal);
      nextDeal = g.t0 + gap;
      g.flip = 1;
      g.arc = 34;
      g.start = () => sfx.deal();
    }
    g.to = to;
    g.hide = sel;
    el.classList.add('inair');
  }

  // 손이 가득해 매립지로: 덱에서 나와 잠깐 보인 뒤 매립지로 떨어진다
  for (const face of burns) {
    const dump = small(boxOf(q('.ledger.me .dump')), 20);
    const h = boxOf(q('.hand'));
    if (!deck || !dump || !h) continue;
    const show: Box = { cx: h.cx, cy: h.cy - 96, w: 112, h: 149, r: 0 };
    const front = make(face);
    const g = ghost({ front, back: null, mine: true, w: 100, h: 133, from: deck, dur: 380 / pace });
    g.t0 = Math.max(now, nextDeal);
    nextDeal = g.t0 + gap;
    g.to = show;
    g.flip = 1;
    g.arc = 20;
    g.start = () => sfx.deal();
    g.land = () => {
      const d = ghost({ front, back: null, mine: true, w: 100, h: 133, from: show, dur: 340 / pace });
      d.t0 = performance.now() + 420 / pace;
      d.to = dump;
      d.melt = true;
      d.land = () => {
        sfx.card();
        bump('.ledger.me .dump b');
      };
    };
  }

  // 상대가 뽑는다: 장부의 '덱'에서 '손'으로 작은 뒷면이 건너간다
  const od = small(boxOf(q(OPP_DECK)), 15);
  const oh = small(boxOf(q(OPP_HAND)), 15);
  if (od && oh) {
    let at = now;
    for (const m of oppMoves) {
      const hops: [Box, Box][] = m === 'draw' ? [[od, oh]] : [[oh, od], [oh, od], [od, oh], [od, oh]];
      const mix = m === 'shuffle';
      for (const [a, b] of hops) {
        const g = ghost({ front: null, back: null, mine: false, w: 15, h: 21, from: a, dur: (mix ? 460 : 290) / pace });
        g.t0 = at;
        at += (mix ? 130 : 80) / pace;
        g.to = b;
        g.arc = mix ? 4 : 15;
        if (mix) g.fade = 'both';
        else g.land = () => bump(b === oh ? `${OPP_HAND} b` : `${OPP_DECK} b`);
      }
      if (m === 'shuffle') sfx.riffle();
    }
  }
}

// ── 분신 ──
function copy(el: HTMLElement): HTMLElement {
  const c = el.cloneNode(true) as HTMLElement;
  c.classList.remove('inair');
  return c;
}
function make(html: string): HTMLElement {
  const d = document.createElement('div');
  d.innerHTML = html;
  return (d.firstElementChild as HTMLElement) ?? d;
}
function ghost(o: { front: HTMLElement | null; back: HTMLElement | null; mine: boolean; w: number; h: number; from: Box; dur: number }): Ghost {
  const el = document.createElement('div');
  el.className = `mv ${o.mine ? 'me' : 'opp'}`;
  el.setAttribute('aria-hidden', 'true');
  el.style.width = `${o.w}px`;
  el.style.height = `${o.h}px`;
  const inner = document.createElement('div');
  inner.className = 'mv-in';
  const back = document.createElement('div');
  back.className = `mv-b${o.back ? '' : ' plain'}`;
  if (o.back) back.appendChild(bare(o.back));
  inner.appendChild(back);
  if (o.front) {
    const f = document.createElement('div');
    f.className = 'mv-f';
    f.appendChild(bare(o.front));
    inner.appendChild(f);
  } else back.style.transform = 'none';
  el.appendChild(inner);
  el.style.opacity = '0';
  document.getElementById('fx')?.appendChild(el);
  const g: Ghost = { el, inner, from: o.from, to: o.from, w: o.w, h: o.h, t0: performance.now(), dur: Math.max(60, o.dur), arc: 0, lift: 0, flip: 0, melt: false, fade: '', slam: false, hide: null };
  ghosts.push(g);
  if (!raf) raf = requestAnimationFrame(tick);
  return g;
}
/** 분신에 넣을 카드: 누르기와 상태 표시를 떼고 상자에 꽉 채운다 (style.css .mv) */
function bare(el: HTMLElement): HTMLElement {
  for (const a of ['data-act', 'data-uid', 'data-u', 'aria-label']) el.removeAttribute(a);
  el.classList.remove('sel', 'dim', 'target', 'looking', 'duel', 'inair', 'next');
  el.tabIndex = -1;
  return el;
}

function tick(): void {
  raf = 0;
  const now = performance.now();
  const done: Ghost[] = [];
  for (const g of ghosts) {
    const p = Math.min(1, (now - g.t0) / g.dur);
    if (p < 0) continue;
    if (g.start) {
      g.start();
      g.start = undefined;
    }
    // 내려놓기는 들었다가 빠르게 떨어지고, 나머지는 떠서 부드럽게 앉는다
    const e = g.slam ? (p < 0.5 ? 2 * p * p : 1 - (1 - p) ** 2 * 2) : g.fade === 'out' || g.fade === 'both' ? p * p * (3 - 2 * p) : 1 - (1 - p) ** 3;
    const up = Math.sin(Math.PI * p);
    const s = ((g.from.w + (g.to.w - g.from.w) * e) / g.w) * (1 + g.lift * up);
    const x = g.from.cx + (g.to.cx - g.from.cx) * e - g.w / 2;
    const y = g.from.cy + (g.to.cy - g.from.cy) * e - g.h / 2 - g.arc * up;
    const r = g.from.r + (g.to.r - g.from.r) * e;
    g.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)}) rotate(${r.toFixed(2)}deg)`;
    const ink = p * p * (3 - 2 * p);
    g.el.style.opacity = g.melt && p > 0.72 ? ((1 - p) / 0.28).toFixed(3) : g.fade === 'in' ? Math.min(1, ink * 1.25).toFixed(3) : g.fade === 'out' ? (1 - ink).toFixed(3) : g.fade === 'both' ? (Math.sin(Math.PI * p) * 0.8).toFixed(3) : '1';
    if (g.flip) {
      const f = Math.min(1, Math.max(0, (p - 0.12) / 0.6));
      const a = 180 * (f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) ** 2);
      g.inner.style.transform = `rotateY(${(g.flip > 0 ? 180 - a : -a).toFixed(1)}deg)`;
    }
    if (p >= 1) done.push(g);
  }
  if (done.length) {
    ghosts = ghosts.filter((g) => !done.includes(g));
    for (const g of done) {
      g.el.remove();
      if (g.hide) q(g.hide)?.classList.remove('inair');
      try {
        g.land?.();
      } catch (err) {
        console.warn('움직임 오류', err);
      }
    }
  }
  if (ghosts.length && !raf) raf = requestAnimationFrame(tick);
}

/** 닿는 순간: 살짝 눌렸다 펴지고, 유닛은 발밑에 먼지 고리 */
function settle(sel: string, ring: boolean): void {
  const el = q(sel);
  if (!el) return;
  el.animate([{ scale: 1.07 }, { scale: 0.965, offset: 0.45 }, { scale: 1 }], { duration: 210, easing: 'ease-out' });
  const b = ring ? boxOf(el) : null;
  const fx = document.getElementById('fx');
  if (!b || !fx) return;
  const d = document.createElement('i');
  d.className = 'mv-dust';
  Object.assign(d.style, { left: `${b.cx - b.w * 0.72}px`, top: `${b.cy + b.h / 2 - 13}px`, width: `${b.w * 1.44}px` });
  fx.appendChild(d);
  setTimeout(() => d.remove(), 460);
}
const bump = (sel: string) => q(sel)?.animate([{ scale: 1.45 }, { scale: 1 }], { duration: 220, easing: 'ease-out' });
