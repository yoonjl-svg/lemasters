// 판 위 카드의 움직임 (2026-12-26 만든 사람: 첫 손패가 한꺼번에 나타나고, 놓은 카드는 순간이동했다).
// 덱 → 손 (한 장씩 뒤집히며), 손 → 칸 · 땅 · 전술 칸, 상대 손 → 칸, 셔플(손 → 덱 → 손), 손 안에서 자리 옮기기.
//
// 판은 사건마다 통째로 다시 그려지므로 (innerHTML) 움직이는 카드는 #fx 층의 분신이 맡고, 진짜 카드는 분신이 닿을 때까지 투명하게 둔다.
// 그리기 직전에 손 안 카드의 자리를 재 두고(motionBefore), 그린 뒤 달라진 것을 찾아 띄운다(motionAfter).
// 분신은 매번 새 자리를 다시 물어보므로, 날아가는 동안 손이 다시 정렬돼도 부드럽게 따라간다. 누르기는 막지 않는다.
import { sfx } from './sound';

type Box = { cx: number; cy: number; w: number; h: number; r: number };
export type PlaceKind = 'unit' | 'item' | 'spell' | 'terrain' | 'site';
interface Place { mine: boolean; sel: string; kind: PlaceKind; defId: string | null; face: string; heavy: boolean; land: () => void }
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
  /** 가운데에서 위로 솟는 높이 */
  arc: number;
  /** 1 = 뒷면에서 앞면으로, -1 = 앞면에서 뒷면으로 */
  flip: 0 | 1 | -1;
  /** 끝에 가서 사라진다 (유닛에 스미는 강화, 땅에 서는 건축) */
  melt: boolean;
  /** 흩어지는 카드: 장마다 제 굽은 길과 흔들림이 있다 (아래 scatter) */
  air: Air | null;
  /** 내려놓기: 들고, 탁자 위를 옮기고, 떨어진다 (아래 drop). heavy = 비용 6 이상은 더 높이 들고 더 깊이 눌린다 */
  slam: null | 'light' | 'heavy';
  /** 닿을 때까지 가려 둘 진짜 카드. 다시 그려질 때마다 이 자리로 목적지를 고친다 */
  hide: string | null;
  start?: () => void;
  land?: () => void;
}

/** 종이가 공기를 타는 길. 거리와 각도는 탁자 좌표 */
interface Air {
  /** 덱으로 모여든다 (아니면 덱에서 흩어진다) */
  home: boolean;
  /** 곧은 길에서 벗어나는 만큼: 위로 솟는 높이와 옆으로 휘는 폭 */
  up: number;
  bow: number;
  /** 좌우로 하늘거리는 폭, 번 수, 어디서 시작하나 */
  sway: number;
  beat: number;
  phase: number;
  /** 떠날 때의 기울기, 가는 동안의 기우뚱 */
  turn: number;
  tilt: number;
  /** 뒤집히기 시작하고 끝나는 때 (0~1). 뒷면뿐인 카드는 쓰지 않는다 */
  flip: [number, number] | null;
  shade: HTMLElement;
  /** 가는 도중 목적지가 바뀌었을 때(손이 다시 정렬될 때) 벌어진 만큼: 남은 길에서 서서히 메운다 */
  fix: { p: number; x: number; y: number; r: number } | null;
  /** 화면 합성 장치에 맡긴 움직임 [카드, 뒤집기, 그림자]과 떠나기 전 기다리는 시간 */
  play: Animation[];
  wait: number;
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
/** 이번에 움직일 것을 정한 때 */
let movedAt = 0;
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
  const now = (movedAt = performance.now());
  const was = hand!;
  const cards = [...(board()?.querySelectorAll<HTMLElement>('.hand .hcard') ?? [])];
  // 자리는 고치기 전에 한꺼번에 잰다: 재고 고치기를 번갈아 하면 그때마다 배치를 다시 계산해 느려진다
  const spots = new Map(cards.map((c) => [c, boxOf(c)]));
  const deck = small(boxOf(q(MINE)), 24);
  // 날고 있던 분신: 새로 그려진 진짜 카드를 다시 가리고 목적지를 고친다
  for (const g of ghosts) {
    if (!g.hide) continue;
    const el = q(g.hide);
    const b = el && (spots.get(el) ?? boxOf(el));
    if (!el || !b) continue;
    el.classList.add('inair');
    if (g.air) retarget(g, g.air, b);
    else g.to = b;
  }
  const flying = new Set(ghosts.map((g) => g.hide));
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
      const g = ghost({ front: src.el, back: p.kind === 'spell' ? copy(target) : null, mine: true, w, h, from: src.box, dur: (p.kind === 'unit' ? (p.heavy ? 266 : 250) : 290) / speed });
      if (p.kind === 'unit' || p.kind === 'spell') {
        g.to = to;
        g.hide = p.sel;
        target.classList.add('inair');
      } else {
        g.to = p.kind === 'item' ? { ...to, w: w * 0.62, h: h * 0.62, r: 0 } : { ...to, w: w * 0.42, h: h * 0.42, r: 0 };
        g.melt = true;
      }
      if (p.kind === 'spell') g.flip = -1;
      g.slam = p.heavy ? 'heavy' : 'light';
      g.land = () => {
        if (g.hide) settle(g.hide, p.kind === 'unit', p.heavy);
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
      g.arc = 16;
      g.slam = p.heavy ? 'heavy' : 'light';
      g.start = () => sfx.card();
      g.land = () => {
        if (g.hide) settle(g.hide, p.kind === 'unit', p.heavy);
        p.land();
      };
    }
  }

  // 셔플: 손 안의 카드가 한 장씩 떠올라 덱으로 모여들고, 새 손패가 다시 덱에서 흩어져 나온다
  const mix = shuffled && !!deck;
  if (mix) {
    const out = [...was.values()].filter((c) => !c.air);
    const order = loose(out.length);
    out.forEach((c, i) => {
      const g = ghost({ front: c.el, back: null, mine: true, w: c.box.w, h: c.box.h, from: c.box, dur: rnd(435, 465) / speed });
      g.t0 = now + (order[i] * 39 + rnd(-3, 3)) / speed;
      g.to = { ...deck!, w: c.box.w * 0.46, h: c.box.h * 0.46 };
      scatter(g, true, 1);
    });
    sfx.riffle(1 / speed);
    nextDeal = now + (232 + out.length * 39) / speed;
    all = true;
  }

  // 손 안: 자리를 옮긴 카드는 미끄러지고, 새 카드는 덱에서(또는 필드에서) 날아온다
  const gap = 110 / pace;
  // 여러 장을 받을 때는 먼 자리의 카드부터, 차례를 조금 섞어 떠난다: 가까운 것부터 보내면 뒤의 카드가 따라붙어 한 덩어리로 보인다
  const turns = loose(cards.length).map((i) => cards.length - 1 - i);
  const first = Math.max(now, nextDeal);
  let k = 0;
  const dealt: Ghost[] = [];
  for (const el of cards) {
    const uid = el.dataset.uid!;
    const sel = `.hcard[data-uid="${uid}"]`;
    if (flying.has(sel)) continue;
    const to = spots.get(el);
    if (!to) continue;
    const old = shuffled ? undefined : was.get(uid);
    // 진 판에서 쓰러지는 카드는 판의 끝(client/finale.ts)이 움직인다: 여기서 또 밀면 튀어 오른다
    if (old && el.classList.contains('fallen')) continue;
    if (old) {
      const dx = old.box.cx - to.cx;
      const dy = old.box.cy - to.cy;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) el.animate([{ translate: `${dx.toFixed(1)}px ${dy.toFixed(1)}px` }, { translate: '0 0' }], { duration: 260 / speed, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)' });
      continue;
    }
    const back = field.get(uid);
    const drawn = !back && (all || draws > 0);
    if (drawn && !all) draws--;
    const from = back ?? (drawn ? deck && { ...deck, w: to.w * 0.5, h: to.h * 0.5 } : { ...to, cy: to.cy - 46, w: to.w * 0.4, h: to.h * 0.4 });
    if (!from) continue;
    const g = ghost({ front: copy(el), back: null, mine: true, w: to.w, h: to.h, from, dur: drawn ? rnd(650, 700) / speed : 330 / pace });
    if (drawn) {
      const at = all ? turns[k++] : k++;
      g.t0 = first + (all ? (leaves(at) + rnd(-5, 5)) / speed : at * gap + rnd(0, 0.2) * gap);
      nextDeal = Math.max(nextDeal, g.t0 + gap);
      scatter(g, false, 1);
      // 여러 장이면 첫째 · 셋째 · 여섯째만 선명하게. 나머지는 한 번의 마찰 밑에 묻힌다
      const loud = all ? [0, 2, 5].indexOf(at) : undefined;
      if (loud !== -1) g.start = () => {
        sfx.deal(loud);
        if (all && !at) sfx.fan();
      };
      dealt.push(g);
    }
    g.to = to;
    g.hide = sel;
    el.classList.add('inair');
  }
  // 마지막 장이 닿을 때 모서리 소리 한 번
  const tail = dealt.sort((a, b) => b.t0 + b.dur - a.t0 - a.dur)[0];
  if (tail) tail.land = () => sfx.edge();

  // 손이 가득해 매립지로: 덱에서 나와 잠깐 보인 뒤 매립지로 떨어진다
  for (const face of burns) {
    const dump = small(boxOf(q('.ledger.me .dump')), 20);
    const h = boxOf(q('.hand'));
    if (!deck || !dump || !h) continue;
    const show: Box = { cx: h.cx, cy: h.cy - 96, w: 112, h: 149, r: 0 };
    const front = make(face);
    const g = ghost({ front, back: null, mine: true, w: 100, h: 133, from: { ...deck, w: 50, h: 67 }, dur: 640 / pace });
    g.t0 = Math.max(now, nextDeal);
    nextDeal = g.t0 + gap;
    g.to = show;
    scatter(g, false, 0.8);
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
      const back = m === 'shuffle';
      const hops: [Box, Box][] = back ? [[oh, od], [oh, od], [oh, od], [od, oh], [od, oh], [od, oh]] : [[od, oh]];
      for (const [a, b] of hops) {
        const g = ghost({ front: null, back: null, mine: false, w: 15, h: 21, from: a, dur: (470 * rnd(0.92, 1.12)) / pace });
        g.t0 = at + (rnd(0, 30) / pace);
        at += 72 / pace;
        g.to = b;
        scatter(g, false, 0.26);
        g.land = () => bump(b === oh ? `${OPP_HAND} b` : `${OPP_DECK} b`);
      }
      if (back) sfx.riffle();
    }
  }
}

// ── 흩어지기 ──
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** 여러 장을 나눠 줄 때 n번째 장이 덱을 떠나는 때 (ms). 간격이 조금씩 달라 기계처럼 들리지 않는다 */
const LEAVES = [0, 62, 133, 198, 274, 346, 424];
const leaves = (n: number) => LEAVES[n] ?? 424 + (n - 6) * 72;
/** 0..n-1을 이웃끼리만 조금 섞은 차례 */
function loose(n: number): number[] {
  const key = Array.from({ length: n }, (_, i) => i + rnd(-0.85, 0.85));
  const rank = [...key].sort((a, b) => a - b);
  return key.map((k) => rank.indexOf(k));
}
/** 종이 한 장이 공기를 타고 간다: 장마다 높이 · 휘는 쪽 · 기울기 · 하늘거림이 다르다. size = 움직임의 크기 (상대의 작은 뒷면은 작게)
 *  (2026-12-26 만든 사람: 덩어리가 툭 던져진 느낌이다 → 카드 하나하나가 유기적으로, 자연스럽게 흩어지게) */
function scatter(g: Ghost, home: boolean, size: number): void {
  const shade = document.createElement('div');
  shade.className = 'mv-s';
  g.el.insertBefore(shade, g.el.firstChild);
  const start = rnd(0.14, 0.2);
  g.air = {
    home,
    up: rnd(34, 96) * size,
    bow: rnd(-34, 34) * size,
    sway: rnd(5, 12) * size,
    beat: rnd(0.9, 1.35),
    phase: rnd(0, Math.PI * 2),
    turn: rnd(-30, 30),
    tilt: rnd(5, 10),
    flip: g.el.querySelector('.mv-f') ? [start, start + rnd(0.39, 0.42)] : null,
    shade,
    fix: null,
    play: [],
    wait: 0,
  };
}
const smooth = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
/** 살며시 떠나 일찍 빨라졌다가 길게 가라앉는다 (멈추기 직전까지 조금씩 움직여 '툭' 서지 않는다) */
const settleDown = (p: number) => (1 - (1 + 6.2 * p) * Math.exp(-6.2 * p)) / (1 - 7.2 * Math.exp(-6.2));
interface Pose { x: number; y: number; s: number; r: number; o: number; turn: number; high: number; near: number; gone: number; thin: number }
/** 길의 p(0~1)만큼 갔을 때의 모습 */
function pose(g: Ghost, a: Air, p: number): Pose {
  const e = a.home ? smooth(p) * 0.75 + p * p * 0.25 : settleDown(p);
  const u = 1 - e;
  const dx = g.to.cx - g.from.cx;
  const dy = g.to.cy - g.from.cy;
  const far = Math.hypot(dx, dy) || 1;
  // 곧은 길의 가운데에서 위로, 옆으로 벗어난 점을 지나는 굽은 길
  const mx = (g.from.cx + g.to.cx) / 2 - (dy / far) * a.bow;
  const my = (g.from.cy + g.to.cy) / 2 + (dx / far) * a.bow - a.up * 1.7;
  // 하늘거림은 떠난 뒤 커졌다가 앉으면서 잦아든다
  const live = Math.min(1, p * 5) * (1 - p) ** 1.4;
  const wave = Math.sin(Math.PI * 2 * a.beat * p + a.phase) * live;
  const f = a.flip ? 180 * smooth((p - a.flip[0]) / (a.flip[1] - a.flip[0])) : 0;
  // 마지막 0.1초: 한쪽 아래 모서리가 먼저 닿고, 살짝 넘어갔다가 눕는다. 그 모서리를 축으로 돌린다
  const left = a.home ? 1e9 : (1 - p) * g.dur;
  const lean = (left > 180 ? 0 : left > 105 ? smooth((180 - left) / 75) : left > 35 ? 1 - 1.205 * smooth((105 - left) / 70) : -0.205 * smooth(left / 35)) * 2.2 * (Math.cos(a.phase + Math.PI * 2 * a.beat) < 0 ? -1 : 1);
  const th = (lean * Math.PI) / 180;
  const px = (Math.sign(lean) * g.to.w) / 2;
  const py = g.to.h / 2;
  const k = a.fix && p >= a.fix.p ? (1 - smooth((p - a.fix.p) / Math.max(0.01, 1 - a.fix.p))) : 0;
  return {
    x: u * u * g.from.cx + 2 * u * e * mx + e * e * g.to.cx + wave * a.sway + px - (px * Math.cos(th) - py * Math.sin(th)) + k * (a.fix?.x ?? 0),
    y: u * u * g.from.cy + 2 * u * e * my + e * e * g.to.cy + Math.abs(wave) * a.sway * 0.5 + py - (px * Math.sin(th) + py * Math.cos(th)) + k * (a.fix?.y ?? 0),
    s: (g.from.w + (g.to.w - g.from.w) * (a.home ? smooth(p) : smooth(Math.min(1, p * 1.35)))) / g.w,
    r: (a.home ? g.from.r + (a.turn - g.from.r) * e : a.turn * u + g.to.r * e) + wave * a.tilt + lean + k * (a.fix?.r ?? 0),
    // 덱에서는 배어 나오고, 덱으로는 스며든다
    o: a.home ? 1 - smooth((p - 0.74) / 0.26) : smooth(p / 0.16),
    turn: a.home ? -f : 180 - f,
    high: Math.sin(Math.PI * Math.min(1, Math.max(0, e))),
    near: Math.min(1, left / 90),
    gone: Math.min(1, left / 35),
    thin: a.flip ? Math.abs(Math.cos((f * Math.PI) / 180)) : 1,
  };
}
/** 길 전체를 미리 잘게 나눠 적는다: [카드, 뒤집기, 그림자] */
function frames(g: Ghost, a: Air): Keyframe[][] {
  const n = Math.max(10, Math.round(g.dur / 32));
  const out: Keyframe[][] = [[], [], []];
  // 앉는 마지막 0.13초는 두 배로 잘게
  const at = Array.from({ length: n + 1 }, (_, i) => i / n);
  if (!a.home) at.push(...at.slice(0, -1).map((p) => p + 0.5 / n).filter((p) => (1 - p) * g.dur < 130));
  for (const p of at.sort((x, y) => x - y)) {
    const c = pose(g, a, p);
    const offset = p;
    out[0].push({ transform: `translate(${(c.x - g.w / 2).toFixed(2)}px,${(c.y - g.h / 2).toFixed(2)}px) scale(${c.s.toFixed(4)}) rotate(${c.r.toFixed(2)}deg)`, opacity: c.o.toFixed(3), offset });
    out[1].push({ offset, transform: `rotateY(${c.turn.toFixed(1)}deg)` });
    // 탁자에 드리운 그림자: 높이 떴을수록 멀고 흐리다. 앉으며 가까이 붙고, 마지막에 진짜 카드의 그림자로 넘긴다
    out[2].push({ offset, transform: `translate(${(c.high * 7).toFixed(1)}px,${(2 + 5 * c.near + c.high * 20).toFixed(1)}px) scaleX(${(0.25 + 0.75 * c.thin).toFixed(3)})`, opacity: (c.gone * (0.62 - 0.27 * c.high)).toFixed(3) });
  }
  return out;
}
/** 길을 화면 합성 장치에 맡긴다. 장마다 매 화면 자리를 고쳐 쓰면, 판을 다시 그리는 동안(느린 기기에서 0.1초) 멈췄다가 건너뛴다
 *  (2026-12-26 만든 사람: 느리고 끊기는 것 같다) */
function launch(g: Ghost, a: Air): void {
  // 판을 그리느라 첫 화면이 늦어도 장마다의 간격은 지킨다 (지난 시간을 빼면 앞의 몇 장이 한꺼번에 떠난다)
  a.wait = Math.max(0, g.t0 - movedAt);
  const [card, turn, shade] = frames(g, a);
  const o: KeyframeAnimationOptions = { duration: g.dur, delay: a.wait, fill: 'both', easing: 'linear' };
  a.play = [g.el.animate(card, o), a.shade.animate(shade, o)];
  if (a.flip) a.play.push(g.inner.animate(turn, o));
}
const progress = (g: Ghost, a: Air): number => (a.play[0]?.playState === 'finished' ? 1 : (Number(a.play[0]?.currentTime ?? 0) - a.wait) / g.dur);
/** 가는 도중 목적지가 바뀌었다: 지금 자리에서 이어서 새 자리로 */
function retarget(g: Ghost, a: Air, to: Box): void {
  if (Math.abs(to.cx - g.to.cx) + Math.abs(to.cy - g.to.cy) + Math.abs(to.r - g.to.r) < 0.6) return;
  const p = Math.min(1, progress(g, a));
  const was = pose(g, a, Math.max(0, p));
  g.to = to;
  a.fix = null;
  if (p > 0) {
    const is = pose(g, a, p);
    a.fix = { p, x: was.x - is.x, y: was.y - is.y, r: was.r - is.r };
  }
  if (!a.play.length) return;
  const [card] = frames(g, a);
  (a.play[0].effect as KeyframeEffect).setKeyframes(card);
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
  const g: Ghost = { el, inner, from: o.from, to: o.from, w: o.w, h: o.h, t0: performance.now(), dur: Math.max(60, o.dur), arc: 0, flip: 0, melt: false, air: null, slam: null, hide: null };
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
    if (g.air && !g.air.play.length) launch(g, g.air);
    const p = Math.min(1, g.air ? progress(g, g.air) : (now - g.t0) / g.dur);
    if (p < 0) continue;
    if (g.start) {
      g.start();
      g.start = undefined;
    }
    if (g.air) {
      if (p >= 1) done.push(g);
      continue;
    }
    // 내려놓기는 들었다가 떨어지고(drop), 나머지는 떠서 부드럽게 앉는다
    const d = g.slam ? drop(p, g.slam === 'heavy') : null;
    const e = d ? d.e : 1 - (1 - p) ** 3;
    const up = Math.sin(Math.PI * p);
    const s = ((g.from.w + (g.to.w - g.from.w) * e) / g.w) * (1 + (d?.grow ?? 0));
    const x = g.from.cx + (g.to.cx - g.from.cx) * e - g.w / 2;
    const y = g.from.cy + (g.to.cy - g.from.cy) * e - g.h / 2 - g.arc * up - (d?.high ?? 0);
    const r = g.from.r + (g.to.r - g.from.r) * e;
    g.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)}) rotate(${r.toFixed(2)}deg)`;
    g.el.style.opacity = g.melt && p > 0.72 ? ((1 - p) / 0.28).toFixed(3) : '1';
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
      const el = g.hide ? q(g.hide) : null;
      el?.classList.remove('inair');
      // 지금 낼 수 없는 카드는 조금 흐리다: 닿자마자 확 어두워지지 않게
      if (el && g.air) el.animate([{ opacity: 1 }, {}], { duration: 240, easing: 'ease-out' });
      try {
        g.land?.();
      } catch (err) {
        console.warn('움직임 오류', err);
      }
    }
  }
  if (ghosts.length && !raf) raf = requestAnimationFrame(tick);
}

/** 내려놓기의 p(0~1)만큼: 든다 → 탁자 위를 옮긴다(감속) → 떨어진다(닿을 때 가장 빠르다). e = 옮긴 몫, high = 뜬 높이
 *  (2026-12-26 아스트라의 검토: 앞뒤가 대칭이라 닿기 직전에 느려졌고, 닿은 뒤 도로 부풀었다) */
function drop(p: number, heavy: boolean): { e: number; high: number; grow: number } {
  const [a, b, far, h0, big] = heavy ? [0.218, 0.737, 0.95, 17, 0.09] : [0.168, 0.76, 0.96, 10, 0.065];
  const h = p < a ? smooth(p / a) : p < b ? 1 : 1 - ((p - b) / (1 - b)) ** 2;
  const m = Math.min(1, Math.max(0, (p - a * 0.5) / (b - a * 0.5)));
  const e = p < b ? far * (1 - (1 - m) ** 2.2) : far + (1 - far) * ((p - b) / (1 - b));
  return { e, high: h0 * h, grow: big * h };
}

/** 닿는 순간: 제 크기에서 살짝 눌렸다 펴지고, 유닛은 발밑에 먼지 고리 */
function settle(sel: string, ring: boolean, heavy: boolean): void {
  const el = q(sel);
  if (!el) return;
  const [down, up] = heavy ? [42, 145] : [35, 105];
  el.animate([{ scale: 1 }, { scale: heavy ? 0.977 : 0.988, offset: down / (down + up) }, { scale: 1 }], { duration: down + up, easing: 'ease-out' });
  const b = ring ? boxOf(el) : null;
  const fx = document.getElementById('fx');
  if (!b || !fx) return;
  const d = document.createElement('i');
  d.className = 'mv-dust';
  Object.assign(d.style, { left: `${b.cx - b.w * 0.72}px`, top: `${b.cy + b.h / 2 - 13}px`, width: `${b.w * 1.44}px` });
  fx.appendChild(d);
  setTimeout(() => d.remove(), 460);
}
const bump = (sel: string) => q(sel)?.animate([{ scale: 1.2 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
