// 공통 판단 엔진 (2026-12-04, docs/ai-characters.md §5).
// 1) 판 읽기: 판의 특징값으로 이길 확률을 가늠한다. 무게는 덱마다 자동 대국에서 배운다 (scripts/brain-fit.py → brain-weights.json).
// 2) 한 턴 계획: 코스트 안에서 낼 카드 묶음을 빔 탐색으로 만들고, 계획마다 상대 응수와 이번 전투를 동전 몇 갈래로 두어 본 뒤
//    판 읽기의 평균으로 고른다 (전투의 승패가 아니라 그 뒤의 판).
// 3) 캐릭터의 성향(축·자원·노림수)과 단계의 깊이는 이 위에 얹는다.
import { chooseAction, itemSane, keepGearFor, spellWorthwhile } from './ai';
import { getDef } from './cards';
import { BOTH_ITEMS, ENEMY_ITEMS, RULES, SIM, applyAction, checkAction, other, unitHp, unitStats } from './game';
import type { Action, CardInst, GameState, ItemDef, Side, UnitInst } from './types';
import { getView } from './view';
import WEIGHTS from './brain-weights.json';

/** 판 읽기의 특징값 이름 (순서가 무게와 맞아야 한다) */
export const FEATURES = [
  'bias',
  'lifeDiff',
  'meLow',
  'opLow',
  'powMe',
  'powOp',
  'unitsMe',
  'unitsOp',
  'landsMe',
  'landsOp',
  'holdMe',
  'sitesMe',
  'sitesOp',
  'handMe',
  'handOp',
  'deckMe',
  'tacMe',
  'tacOp',
  'debris',
  'gearHand',
  'atkNow',
  'edge',
] as const;
export type Feature = (typeof FEATURES)[number];

const power = (s: GameState, u: UnitInst) => {
  const st = unitStats(s, u, null);
  return st.atk * 1.3 + Math.max(0, st.def) * 1.5 + Math.max(0, unitHp(s, u));
};
const isGear = (c: CardInst) => {
  const d = getDef(c.defId);
  return d.kind === 'item' && (d as ItemDef).sub === '장비';
};

/** side 쪽에서 본 판의 특징값. 숨은 정보(상대 손 안·덱·뒷면 전술)는 장수만 쓴다 */
export function features(s: GameState, side: Side): number[] {
  const me = s.players[side];
  const op = s.players[other(side)];
  const mine = me.slots.filter((x): x is UnitInst => !!x);
  const theirs = op.slots.filter((x): x is UnitInst => !!x);
  const lands = (sd: Side) => s.terrains.filter((t) => t.controller === sd).length;
  const sites = (sd: Side) => s.terrains.reduce((n, t) => n + (t.site?.owner === sd ? getDef(t.site.defId).cost : 0), 0);
  // 마주 본 칸의 힘 차 (내가 이길 만한 마주침이 많을수록)
  let edge = 0;
  me.slots.forEach((u, i) => {
    const o = op.slots[i];
    if (u && o) edge += Math.tanh((power(s, u) - power(s, o)) / 6);
  });
  return [
    1,
    (me.life - op.life) / 20,
    Math.max(0, 8 - me.life) / 8,
    Math.max(0, 8 - op.life) / 8,
    mine.reduce((n, u) => n + power(s, u), 0) / 30,
    theirs.reduce((n, u) => n + power(s, u), 0) / 30,
    mine.length / RULES.slots,
    theirs.length / RULES.slots,
    lands(side) / RULES.terrains,
    lands(other(side)) / RULES.terrains,
    s.terrains.reduce((n, t) => n + (t.controller === side ? Math.min(t.hold, 4) : 0), 0) / 16,
    sites(side) / 10,
    sites(other(side)) / 10,
    me.hand.length / 8,
    op.hand.length / 8,
    me.deck.length / 34,
    me.tactics.filter(Boolean).length / 3,
    op.tactics.filter(Boolean).length / 3,
    s.terrains.reduce((n, t) => n + t.debris, 0) / 6,
    me.hand.filter(isGear).length / 3,
    s.attacker === side ? 1 : 0,
    edge / RULES.slots,
  ];
}

type Weights = Record<string, number[]>;
const W = WEIGHTS as unknown as Weights;
const IDX = Object.fromEntries(FEATURES.map((f, i) => [f, i])) as Record<Feature, number>;
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

// ── 캐릭터의 성향 (docs/ai-characters.md §3) ──

/** 그 캐릭터가 값을 더 쳐주는 덱 자원 */
export type Eye = 'protected' | 'heldTactics' | 'guard' | 'equipped' | 'alloy' | 'holdProg' | 'tacticsSet' | 'squeeze' | 'oppTop' | 'wide' | 'regrow' | 'debris';
/** 노림수: 만들고 싶은 판의 모습 */
export type Goal = 'bigSafe' | 'threeLands' | 'breakAttack' | 'threeEquipped' | 'alloyStreak' | 'skyscraper' | 'fullTactics' | 'starve' | 'topGone' | 'fourWide' | 'revive' | 'garbageKing';

/** 성향 축은 0~1 (0.5가 중립). 정보는 마스터 이상에서만 쓰인다 */
export interface Style {
  attack: number;
  land: number;
  thrift: number;
  risk: number;
  info: number;
  eye?: Partial<Record<Eye, number>>;
  goal?: Goal;
  /** 즐겨 쓰는 카드 (0~1). 점수가 비슷한 계획 사이에서는 이 카드를 쓰는 쪽을 고른다 ('alloy'는 합금 장비 모두) */
  likes?: Record<string, number>;
}

/** 성향이 판 읽기를 옮기는 폭 (묶인 범위: 같은 단계 캐릭터끼리 승률 ±5%p 안을 목표로 맞춘다) */
export const STYLE_GAIN = { attack: 0.5, safety: 0.4, land: 0.7, thrift: 0.7, eye: 0.45, goal: 0.6, risk: 0.6, like: 0.025 };

/** 계획에 든 즐겨 쓰는 카드의 값 (이길 확률 단위). 지고 있으면 줄인다 */
function likeBonus(st: Style | undefined, s0: GameState, side: Side, plan: Action[], k: number): number {
  if (!st?.likes) return 0;
  let n = 0;
  for (const a of plan) {
    if (a.type === 'ready' || a.type === 'shuffle') continue;
    const id = s0.players[side].hand.find((h) => h.uid === a.card)?.defId;
    if (!id) continue;
    n += st.likes[id.startsWith('alloy:') ? 'alloy' : id] ?? 0;
  }
  return k * STYLE_GAIN.like * n;
}

/** 성향에 따라 옮긴 무게. k = 성향의 힘 (지고 있으면 줄인다) */
function styledWeights(w: number[], st: Style, k: number): number[] {
  const a = (st.attack - 0.5) * 2 * k;
  const l = (st.land - 0.5) * 2 * k;
  const t = (st.thrift - 0.5) * 2 * k;
  const out = [...w];
  const mul = (f: Feature, m: number) => (out[IDX[f]] *= Math.max(0.2, 1 + m));
  mul('lifeDiff', STYLE_GAIN.attack * a);
  mul('opLow', STYLE_GAIN.attack * a);
  mul('meLow', -STYLE_GAIN.safety * a);
  mul('powMe', -STYLE_GAIN.safety * a * 0.5);
  for (const f of ['landsMe', 'landsOp', 'holdMe', 'sitesMe', 'sitesOp'] as Feature[]) mul(f, STYLE_GAIN.land * l);
  mul('handMe', STYLE_GAIN.thrift * t);
  return out;
}

const ITEM_GUARDS = new Set(['tempered_glass', 'rebar']);
const unitCost = (u: UnitInst) => getDef(u.defId).cost;
const hasAlloy = (u: UnitInst) => u.items.some((i) => i.defId.startsWith('alloy:'));
const debrisOf = (s: GameState) => s.terrains.reduce((n, t) => n + t.debris, 0);
const owns = (s: GameState, side: Side, id: string) => s.terrains.some((t) => t.site?.defId === id && t.site.owner === side);

/** 계획 쪽 사정 (전투 전): 이번 계획으로 깐 전술 수, 재활용을 썼나 */
interface PlanCtx {
  s0: GameState;
  plan: Action[];
}
const planSpells = (c?: PlanCtx) => c?.plan.filter((a) => a.type === 'spell').length ?? 0;
const planUses = (c: PlanCtx | undefined, id: string) =>
  !!c?.plan.some((a) => a.type === 'equip' && c.s0.players[c.s0.preparing].hand.find((h) => h.uid === a.card)?.defId === id);

function eyeValue(e: Eye, s: GameState, side: Side, c?: PlanCtx): number {
  const me = s.players[side];
  const op = s.players[other(side)];
  const mine = me.slots.filter((x): x is UnitInst => !!x);
  switch (e) {
    case 'protected':
      return Math.min(1, mine.filter((u, i) => u.items.some((it) => ITEM_GUARDS.has(it.defId)) || (s.terrains[i]?.site?.defId === 'greenhouse' && s.terrains[i].site!.owner === side)).length / 2);
    case 'heldTactics':
      return Math.min(1, me.hand.filter((h) => getDef(h.defId).kind === 'spell').length / 3);
    case 'guard': {
      let n = 0;
      me.slots.forEach((u, i) => {
        const o = op.slots[i];
        if (u && o && unitStats(s, u, i).def + unitHp(s, u) >= unitStats(s, o, i).atk + 2) n++;
      });
      return n / RULES.slots;
    }
    case 'equipped':
      return mine.filter((u) => u.items.length).length / RULES.slots;
    case 'alloy':
      return Math.min(1, (mine.filter(hasAlloy).length + me.hand.filter((h) => h.defId.startsWith('alloy:')).length) / 2);
    case 'holdProg':
      return s.terrains.reduce((n, t) => n + (t.controller === side ? Math.min(t.hold, 4) : 0), 0) / 16;
    case 'tacticsSet':
      return Math.min(1, planSpells(c) / 3);
    case 'squeeze':
      return Math.min(1, mine.filter((u) => u.defId === 'server_sentinel').length / 2 + (op.exiled ?? 0) / 6);
    case 'oppTop': {
      const top = Math.max(0, ...op.slots.map((u) => (u ? unitCost(u) : 0)));
      return 1 - top / 8;
    }
    case 'wide':
      return mine.length / RULES.slots;
    case 'regrow':
      return Math.min(1, debrisOf(s) / 6 + (owns(s, side, 'vinyl_greenhouse') || owns(s, side, 'injection_factory') ? 0.3 : 0));
    case 'debris':
      return Math.min(1, debrisOf(s) / 6);
  }
}

/** 노림수가 얼마나 가까운가 (0~1). s0 = 계획 전, s = 두어 본 뒤 */
export function goalProgress(g: Goal, s: GameState, side: Side, c?: PlanCtx): number {
  const me = s.players[side];
  const op = s.players[other(side)];
  const mine = me.slots.filter((x): x is UnitInst => !!x);
  const count = (st: GameState, sd: Side) => st.players[sd].slots.filter(Boolean).length;
  switch (g) {
    case 'bigSafe': {
      const big = mine.filter((u) => unitCost(u) >= 5);
      if (!big.length) return 0;
      const safe = big.some((u) => u.items.some((it) => ITEM_GUARDS.has(it.defId))) || owns(s, side, 'glass_cathedral');
      return safe ? 1 : 0.5;
    }
    case 'threeLands':
      return Math.min(1, s.terrains.filter((t) => t.controller === side).length / 3);
    case 'breakAttack': {
      if (!c) return 0;
      const oppLost = Math.max(0, count(c.s0, other(side)) - count(s, other(side)));
      const myLost = Math.max(0, count(c.s0, side) - count(s, side));
      return Math.max(0, Math.min(1, (oppLost - myLost) / 2));
    }
    case 'threeEquipped':
      return Math.min(1, mine.filter((u) => u.items.length).length / 3);
    case 'alloyStreak':
      return (mine.some(hasAlloy) ? 0.5 : 0) + Math.min(0.5, Math.max(0, ...mine.map((u) => u.streak)) / 4);
    case 'skyscraper': {
      if (owns(s, side, 'skyscraper')) return 1;
      const fr = s.terrains.find((t) => t.site?.defId === 'skyscraper_frame' && t.site.owner === side);
      return fr ? Math.min(0.9, 0.3 + 0.2 * (fr.site!.age ?? 0)) : 0;
    }
    case 'fullTactics':
      return Math.min(1, planSpells(c) / 2);
    case 'starve':
      return Math.min(1, mine.filter((u) => u.defId === 'server_sentinel').length / 2);
    case 'topGone': {
      if (!c) return 0;
      const top = (st: GameState) => Math.max(0, ...st.players[other(side)].slots.map((u) => (u ? unitCost(u) : 0)));
      return top(c.s0) > top(s) ? 1 : 0;
    }
    case 'fourWide':
      return mine.length / RULES.slots;
    case 'revive':
      return planUses(c, 'recycling') ? 1 : Math.min(0.5, debrisOf(s) / 8);
    case 'garbageKing':
      return Math.min(1, debrisOf(s) / 6) * 0.6 + (mine.some((u) => u.defId === 'plastic_leviathan') ? 0.4 : 0);
  }
  void op;
  return 0;
}

/** 판 읽기: side가 이길 확률 (덱마다 배운 무게). 성향을 주면 그 캐릭터의 눈으로 (자원·노림수 포함) */
export function evaluate(s: GameState, side: Side, style?: Style, c?: PlanCtx): number {
  if (s.phase === 'over') return s.winner === side ? 1 : 0;
  const f = features(s, side);
  const w = W[s.players[side].deckId] ?? W.all;
  const dot = (ww: number[]) => ww.reduce((n, x, i) => n + x * f[i], 0);
  if (!w) return sigmoid(3 * f[1] + 2 * (f[4] - f[5]));
  const z0 = dot(w);
  if (!style) return sigmoid(z0);
  // 지고 있으면 성향을 줄이고 이기는 데 집중한다
  const k = sigmoid(z0) < 0.3 ? 0.4 : 1;
  let z = dot(styledWeights(w, style, k));
  for (const [e, v] of Object.entries(style.eye ?? {})) z += k * STYLE_GAIN.eye * (v ?? 0) * eyeValue(e as Eye, s, side, c);
  if (style.goal) z += k * STYLE_GAIN.goal * goalProgress(style.goal, s, side, c);
  return sigmoid(z);
}

// ── 한 턴 계획 ──

export interface ThinkOptions {
  /** 계획마다 두어 보는 갈래 수 (동전·상대의 숨은 카드) */
  samples?: number;
  /** 빔 폭과 계획 길이 */
  beam?: number;
  depth?: number;
  /** 끝까지 두어 볼 계획 수 */
  finalists?: number;
  /** 같은 판·같은 결정이면 같은 답 (시드) */
  seed?: number;
  /** 캐릭터의 성향 (없으면 중립) */
  style?: Style;
}

function mulberry(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(xs: T[], rnd: () => number): void {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
}

/** side가 볼 수 있는 것만 남기고 나머지(상대 손 안·덱·뒷면 전술, 내 덱 순서, 난수)를 무작위로 다시 채운 사본 */
export function determinize(s: GameState, side: Side, rnd: () => number): GameState {
  const t = structuredClone(s);
  const view = getView(s, side);
  t.rng = Math.floor(rnd() * 2147483647);
  shuffle(t.players[side].deck, rnd);
  const o = t.players[other(side)];
  const pool: CardInst[] = [...o.hand, ...o.deck];
  const hidden: number[] = [];
  o.tactics.forEach((c, i) => {
    if (c && view.players[other(side)].tactics[i]?.defId === null) {
      pool.push(c);
      hidden.push(i);
    }
  });
  shuffle(pool, rnd);
  for (const i of hidden) {
    const j = pool.findIndex((c) => getDef(c.defId).kind === 'spell');
    o.tactics[i] = j >= 0 ? pool.splice(j, 1)[0] : o.tactics[i];
  }
  o.hand = pool.splice(0, o.hand.length);
  o.deck = pool;
  return t;
}

/** 지금 둘 수 있는 카드 행동 (덱 섞기·준비 완료는 빼고). 전술은 효과를 낼 수 있을 때만, 첫 빈 칸 하나에만 */
export function placements(s: GameState, side: Side): Action[] {
  const p = s.players[side];
  const out: Action[] = [];
  const seen = new Set<string>();
  const add = (a: Action, key: string) => {
    if (seen.has(key) || checkAction(s, side, a) !== null) return;
    seen.add(key);
    out.push(a);
  };
  const free = p.tactics.findIndex((t) => !t);
  for (const c of p.hand) {
    const d = getDef(c.defId);
    const k = `${c.defId}:${c.boost ?? 0}`;
    if (d.kind === 'unit') p.slots.forEach((_, i) => add({ type: 'summon', card: c.uid, slot: i }, `u:${k}:${i}`));
    else if (d.kind === 'item') {
      if (keepGearFor(s, side, c)) continue;
      p.slots.forEach((_, i) => (ENEMY_ITEMS.has(d.id) || itemSane(s, side, d.id, i)) && add({ type: 'equip', card: c.uid, slot: i }, `i:${k}:${i}`));
      if (BOTH_ITEMS.has(d.id)) p.slots.forEach((_, i) => itemSane(s, side, d.id, i, true) && add({ type: 'equip', card: c.uid, slot: i, enemy: true }, `ie:${k}:${i}`));
    } else if (d.kind === 'spell') {
      if (free >= 0 && spellWorthwhile(s, side, d.id)) add({ type: 'spell', card: c.uid, slot: free }, `s:${k}`);
    } else if (d.kind === 'site') s.terrains.forEach((_, i) => add({ type: 'site', card: c.uid, index: i }, `b:${k}:${i}`));
  }
  return out;
}

const keyOf = (plan: Action[], s: GameState, side: Side) =>
  plan
    .map((a) => {
      if (a.type === 'ready' || a.type === 'shuffle') return a.type;
      const c = s.players[side].hand.find((h) => h.uid === a.card);
      return `${a.type}:${c?.defId ?? a.card}:${'slot' in a ? a.slot : a.index}:${'enemy' in a && a.enemy ? 'e' : ''}`;
    })
    .sort()
    .join('|');

/** 계획을 두고 이번 전투까지(내가 공격이면 상대의 응수도) 두어 본 뒤의 판 읽기 평균 */
function rollout(s: GameState, side: Side, plan: Action[], samples: number, rnd: () => number, style?: Style): { score: number; sd: number; f: number[] } {
  let sum = 0;
  let sq = 0;
  const fs = FEATURES.map(() => 0);
  for (let k = 0; k < samples; k++) {
    let t = determinize(s, side, rnd);
    for (const a of plan) t = applyAction(t, side, a).state;
    t = applyAction(t, side, { type: 'ready' }).state;
    // 내가 먼저 놓는 공격 쪽이면 상대가 보고 응수한다 (상대 모형: 규칙 AI)
    for (let n = 0; n < 30 && t.phase === 'prep' && t.preparing !== side; n++) {
      const o = t.preparing;
      t = applyAction(t, o, chooseAction(t, o)).state;
    }
    const v = evaluate(t, side, style, { s0: s, plan });
    sum += v;
    sq += v * v;
    features(t, side).forEach((x, i) => (fs[i] += x / samples));
  }
  const mean = sum / samples;
  return { score: mean, sd: Math.sqrt(Math.max(0, sq / samples - mean * mean)), f: fs };
}

/** 의도: 아무것도 안 했을 때보다 이 계획이 판 읽기의 어느 항목을 가장 크게 끌어올리나 */
const INTENT: Partial<Record<Feature, string>> = {
  lifeDiff: '라이프를 친다',
  meLow: '라이프를 지킨다',
  opLow: '마무리를 노린다',
  powMe: '필드를 키운다',
  powOp: '상대 유닛을 깎는다',
  unitsMe: '칸을 채운다',
  unitsOp: '상대 칸을 비운다',
  landsMe: '땅을 차지한다',
  landsOp: '상대 땅을 빼앗는다',
  holdMe: '땅을 지킨다',
  sitesMe: '건축물을 세운다',
  sitesOp: '상대 건축물을 부순다',
  handMe: '카드를 아낀다',
  handOp: '상대 손을 줄인다',
  edge: '마주침에서 이긴다',
};
export function intentOf(deck: string, best: number[], stop: number[]): string {
  const w = W[deck] ?? W.all;
  if (!w) return '';
  let top = '';
  let tv = 0.02;
  FEATURES.forEach((f, i) => {
    const label = INTENT[f];
    if (!label) return;
    const v = (w[i] ?? 0) * (best[i] - stop[i]);
    if (v > tv) {
      tv = v;
      top = label;
    }
  });
  return top || '판을 지킨다';
}

export interface Thought {
  action: Action;
  /** 고른 계획 전체와 그 점수 (검토용) */
  plan: Action[];
  score: number;
  /** 아무것도 더 놓지 않고 준비 완료했을 때의 점수 */
  stop: number;
  /** 의도 한 줄 */
  intent: string;
}

/** 한 턴 계획을 세우고 그 첫 행동을 돌려준다 (행동마다 다시 세운다) */
export function think(s: GameState, side: Side, opts: ThinkOptions = {}): Thought {
  const samples = opts.samples ?? 4;
  const beam = opts.beam ?? 5;
  const depth = opts.depth ?? 5;
  const finalists = opts.finalists ?? 10;
  const rnd = mulberry(opts.seed ?? (s.rng ^ (s.turn * 7919) ^ (side * 104729) ^ (s.players[side].hand.length * 131)));
  const prev = { ...SIM };
  SIM.frames = false;
  SIM.inPlace = false;
  try {
    // 빔 탐색: 계획의 앞부분을 두고 난 판(전투 전)을 판 읽기로 가늠해 가장 나은 몇 갈래만 늘린다
    type Node = { plan: Action[]; state: GameState; est: number };
    const style = opts.style;
    const root: Node = { plan: [], state: s, est: evaluate(s, side, style, { s0: s, plan: [] }) };
    const pool = new Map<string, Node>([['', root]]);
    let frontier: Node[] = [root];
    for (let d = 0; d < depth && frontier.length; d++) {
      const next: Node[] = [];
      for (const n of frontier) {
        for (const a of placements(n.state, side)) {
          const st = applyAction(n.state, side, a).state;
          const plan = [...n.plan, a];
          const key = keyOf(plan, s, side);
          if (pool.has(key)) continue;
          const node = { plan, state: st, est: evaluate(st, side, style, { s0: s, plan }) + likeBonus(style, s, side, plan, 1) };
          pool.set(key, node);
          next.push(node);
        }
      }
      next.sort((x, y) => y.est - x.est);
      frontier = next.slice(0, beam);
    }
    // 끝까지 두어 볼 계획: 아무것도 안 하기 + 전투 전 가늠이 높은 것들 + 가장 긴 계획들
    const all = [...pool.values()];
    const picked = new Set<Node>([root]);
    for (const n of [...all].sort((x, y) => y.est - x.est)) {
      if (picked.size >= finalists) break;
      picked.add(n);
    }
    let best = root;
    let bestScore = -1;
    let bestF: number[] = [];
    let stop = 0;
    let stopF: number[] = [];
    for (const n of picked) {
      const r = rollout(s, side, n.plan, samples, rnd, style);
      // 위험 성향: 평균 + 위험 × 흩어짐 (모험을 즐기면 흩어진 계획을, 조심스러우면 고른 계획을)
      const sc = r.score + (style ? (style.risk - 0.5) * 2 * STYLE_GAIN.risk * r.sd + likeBonus(style, s, side, n.plan, r.score < 0.3 ? 0.4 : 1) : 0);
      if (n === root) {
        stop = sc;
        stopF = r.f;
      }
      // 같으면 아끼는 쪽 (짧은 계획)
      if (sc > bestScore + 1e-9 || (Math.abs(sc - bestScore) <= 1e-9 && n.plan.length < best.plan.length)) {
        best = n;
        bestScore = sc;
        bestF = r.f;
      }
    }
    // 더 놓을 것이 없으면: 손이 적고 덱이 넉넉하면 덱 섞기, 아니면 준비 완료
    let action: Action = best.plan[0] ?? { type: 'ready' };
    if (!best.plan.length) {
      const p = s.players[side];
      if (p.shuffledTurn !== s.turn && RULES.shuffleRefill - p.hand.length >= 2 && p.deck.length >= 10) action = { type: 'shuffle' };
    }
    const intent = best.plan.length ? intentOf(s.players[side].deckId, bestF, stopF) : action.type === 'shuffle' ? '손을 다시 채운다' : '더 놓지 않고 아낀다';
    return { action, plan: best.plan, score: bestScore, stop, intent };
  } finally {
    SIM.frames = prev.frames;
    SIM.inPlace = prev.inPlace;
  }
}

/** 새 엔진의 입문: 한 턴 계획 + 이번 전투 */
export function chooseThink(s: GameState, side: Side, opts: ThinkOptions = {}): Action {
  return think(s, side, opts).action;
}
