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

/** 판 읽기: side가 이길 확률 (덱마다 배운 무게). 배운 무게가 없으면 라이프·필드 힘만으로 */
export function evaluate(s: GameState, side: Side): number {
  if (s.phase === 'over') return s.winner === side ? 1 : 0;
  const f = features(s, side);
  const w = W[s.players[side].deckId] ?? W.all;
  let z = 0;
  if (w) for (let i = 0; i < f.length; i++) z += (w[i] ?? 0) * f[i];
  else z = 3 * f[1] + 2 * (f[4] - f[5]);
  return 1 / (1 + Math.exp(-z));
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
function rollout(s: GameState, side: Side, plan: Action[], samples: number, rnd: () => number): { score: number; f: number[] } {
  let sum = 0;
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
    sum += evaluate(t, side);
    features(t, side).forEach((v, i) => (fs[i] += v / samples));
  }
  return { score: sum / samples, f: fs };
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
    const root: Node = { plan: [], state: s, est: evaluate(s, side) };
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
          const node = { plan, state: st, est: evaluate(st, side) };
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
      const r = rollout(s, side, n.plan, samples, rnd);
      const sc = r.score;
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
