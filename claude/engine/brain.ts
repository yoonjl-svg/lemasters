// 공통 판단 엔진 (2026-12-04, docs/ai-characters.md §5).
// 1) 판 읽기: 판의 특징값으로 이길 확률을 가늠한다. 무게는 덱마다 자동 대국에서 배운다 (scripts/brain-fit.py → brain-weights.json).
// 2) 한 턴 계획: 코스트 안에서 낼 카드 묶음을 빔 탐색으로 만들고, 계획마다 상대 응수와 이번 전투를 동전 몇 갈래로 두어 본 뒤
//    판 읽기의 평균으로 고른다 (전투의 승패가 아니라 그 뒤의 판).
// 3) 캐릭터의 성향(축·자원·노림수)과 단계의 깊이는 이 위에 얹는다.
import { chooseAction, darkActions, itemSane, keepGearFor, spellWorthwhile } from './ai';
import { BURST, HALO_LAST, getDef } from './cards';
import { BOTH_ITEMS, ENEMY_ITEMS, RULES, SIM, applyAction, checkAction, isHalo, other, unitHp, unitStats } from './game';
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

// ── 판 읽기 실험용 넓힌 특징값 (2026-12-04, docs/ai-tuning.md §3): 자료 만들기(scripts/brain-data2.ts)에만 쓴다. 엔진의 판 읽기는 아직 FEATURES 22개 ──
export const EXT_FEATURES = [
  'turn', 'handUnitsMe', 'handSpellsMe', 'handSitesMe', 'handCostMe', 'bestPowMe', 'bestPowOp', 'dmgMe', 'dmgOp',
  'equippedMe', 'equippedOp', 'discardMe', 'discardOp', 'openLanesMe', 'openLanesOp', 'atkMe', 'atkOp', 'hpMe', 'hpOp', 'deckOp',
] as const;
export function featuresExt(s: GameState, side: Side): number[] {
  const me = s.players[side];
  const op = s.players[other(side)];
  const units = (p: typeof me) => p.slots.filter((x): x is UnitInst => !!x);
  const kindCount = (p: typeof me, k: string) => p.hand.filter((c) => getDef(c.defId).kind === k).length;
  const best = (p: typeof me) => units(p).reduce((m, u) => Math.max(m, power(s, u)), 0);
  const dmg = (p: typeof me) => units(p).reduce((n, u) => n + u.dmg, 0);
  const equipped = (p: typeof me) => units(p).filter((u) => u.items.length > 0).length;
  const open = (a: typeof me, b: typeof me) => a.slots.filter((u, i) => u && !b.slots[i]).length;
  const sum = (p: typeof me, f: (u: UnitInst) => number) => units(p).reduce((n, u) => n + f(u), 0);
  return [
    s.turn / 20,
    kindCount(me, 'unit') / 5,
    kindCount(me, 'spell') / 4,
    kindCount(me, 'site') / 3,
    me.hand.length ? me.hand.reduce((n, c) => n + getDef(c.defId).cost, 0) / me.hand.length / 8 : 0,
    best(me) / 15,
    best(op) / 15,
    dmg(me) / 20,
    dmg(op) / 20,
    equipped(me) / RULES.slots,
    equipped(op) / RULES.slots,
    me.discard.length / 34,
    op.discard.length / 34,
    open(me, op) / RULES.slots,
    open(op, me) / RULES.slots,
    sum(me, (u) => unitStats(s, u, null).atk) / 30,
    sum(op, (u) => unitStats(s, u, null).atk) / 30,
    sum(me, (u) => Math.max(0, unitHp(s, u))) / 40,
    sum(op, (u) => Math.max(0, unitHp(s, u))) / 40,
    op.deck.length / 34,
  ];
}
// ── 암흑물질 특징값 (2026-12-18, 자료에만 적어 둔다. 판 읽기에 넣을지는 docs/ai-tuning.md §12) ──
export const DARK_FEATURES = ['haloGrowMe', 'haloGrowOp', 'starsMe', 'starsOp', 'burstHand'] as const;
export function darkFeatures(s: GameState, side: Side): number[] {
  const grow = (sd: Side) => s.players[sd].slots.reduce((n, u) => n + (isHalo(u) ? (HALO_LAST - (u.stage ?? 0)) / HALO_LAST : 0), 0) / RULES.slots;
  const stars = (sd: Side) => (s.players[sd].stars ?? []).length / 2;
  return [grow(side), grow(other(side)), stars(side), stars(other(side)), s.players[side].hand.filter((c) => c.defId.startsWith(BURST)).length / 2];
}
/** 카드 특징값: side 쪽 덱 카드마다 손 안 장수와 필드(유닛·붙은 강화·건축물) 장수. 'h:카드'·'f:카드' → 장수 */
export function cardCounts(s: GameState, side: Side): Record<string, number> {
  const me = s.players[side];
  const out: Record<string, number> = {};
  const add = (k: string) => (out[k] = (out[k] ?? 0) + 1);
  for (const c of me.hand) add(`h:${c.defId.startsWith('alloy:') ? 'alloy' : c.defId}`);
  for (const u of me.slots) {
    if (!u) continue;
    add(`f:${u.cardId}`);
    for (const it of u.items) add(`f:${it.defId.startsWith('alloy:') ? 'alloy' : it.defId}`);
  }
  for (const t of s.terrains) if (t.site?.owner === side) add(`f:${t.site.defId}`);
  return out;
}

type Weights = Record<string, number[]>;
const W = WEIGHTS as unknown as Weights;
/** 판 읽기를 바꿔 끼우는 자리 (실험용, docs/ai-tuning.md §3): 이름 → (판, 쪽) → 로짓 (null이면 덱마다 배운 선형 무게).
 *  측정 스크립트(scripts/ai/value-models.ts)만 채운다. 게임은 비워 둔다 */
export const VALUE_MODELS: Record<string, (s: GameState, side: Side) => number | null> = {};
let curModel: string | undefined;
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
  /** 성향의 힘 (1이 기본, 개성 캐릭터는 2: 덱마다 둘로 줄이며 개성 쪽을 세웠다, 2026-12-04) */
  gain?: number;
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
  return k * (st.gain ?? 1) * STYLE_GAIN.like * n;
}

/** 성향에 따라 옮긴 무게. k = 성향의 힘 (지고 있으면 줄인다) */
function styledWeights(w: number[], st: Style, k0: number): number[] {
  const k = k0 * (st.gain ?? 1);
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
  const m = curModel ? (VALUE_MODELS[curModel]?.(s, side) ?? null) : null;
  if (!style) return sigmoid(m ?? z0);
  // 지고 있으면 성향을 줄이고 이기는 데 집중한다
  const k = sigmoid(m ?? z0) < 0.3 ? 0.4 : 1;
  let z = m === null ? dot(styledWeights(w, style, k)) : m + dot(styledWeights(w, style, k)) - z0;
  const g = k * (style.gain ?? 1);
  for (const [e, v] of Object.entries(style.eye ?? {})) z += g * STYLE_GAIN.eye * (v ?? 0) * eyeValue(e as Eye, s, side, c);
  if (style.goal) z += g * STYLE_GAIN.goal * goalProgress(style.goal, s, side, c);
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
  /** 몇 턴 앞까지 두어 보나: 1 = 이번 전투까지, 2 = 다음 턴까지, 3 = 그다음 턴까지 (그 뒤는 규칙 AI로 빨리) */
  horizon?: number;
  /** 내가 먼저 놓는 공격 턴에 상대가 어떻게 받아치나: 규칙 AI, 또는 상대도 짧게 생각한다(마스터) */
  opponent?: 'rule' | 'think';
  /** 좋은 계획만 남기며 갈래를 늘려 두어 본다 (차례로 반씩 거르기) */
  halving?: boolean;
  /** 빔과 결선에 전술·장비·건축물이 든 갈래를 하나씩 남긴다 (놓은 직후의 판 읽기로는 값이 안 보이는 수) */
  diverse?: boolean;
  /** 가늠이 좋은 계획 몇 개에 '그다음 덱 섞기'를 붙인 갈래도 두어 본다 (섞은 뒤의 손은 모르니 두어 볼 때 규칙 AI가 마저 둔다).
   *  2026-12-04: 옛 마스터는 판당 5번 섞는데 새 마스터는 0.9번이라 카드를 쥐고만 있었다 */
  shuffles?: number;
  /** 판 읽기 모형 이름 (VALUE_MODELS, 실험용). 이 생각 안에서 부르는 짧은 생각(상대 모형)도 따른다 */
  model?: string;
  /** 판 읽기 모형을 어디에 쓰나: 'all' (기본) 또는 'rollout' (두어 본 끝, 곧 턴이 막 시작한 판에만. 빔의 놓는 중인 판은 선형 무게) */
  modelIn?: 'all' | 'rollout';
  /** 두어 본 끝에만 쓸 다른 판 읽기 모형 (실험용). 빔은 model, 두어 본 끝은 이것 — 놓는 중인 판으로 배운 모형과 턴 시작 판으로 배운 모형을 나눠 쓸 때 */
  rolloutModel?: string;
  /** 한 수 생각에 쓸 시간 (ms, 화면에서만. 2026-12-14 출시 전 점검: 마스터가 공격 턴에 이 서버에서도 9초까지 걸렸다).
   *  첫 계획을 두어 본 시간으로 전체를 어림해 넘칠 것 같으면 상대 응수를 규칙 AI로 바꾸고, 시간이 다 되면 반씩 거르기를 멈춘다.
   *  자동 대국(밸런스 측정)은 기기 빠르기에 따라 결과가 달라지지 않게 쓰지 않는다 */
  budgetMs?: number;
  /** 판 읽기와 '판 끝까지 빨리 두어 본 승패'를 섞는 비율 (0 = 판 읽기만, 알파고가 가치망과 끝까지 두기를 반반 섞은 것과 같은 생각) */
  mix?: number;
  /** 두어 볼 때 다음 턴들을 누가 두나 (2026-12-05 실험): 'rule' 규칙 AI(기본), 'quick' 짧은 생각(QUICK). futureTurns는 짧은 생각으로 둘 턴 수 (없으면 끝까지) */
  future?: 'rule' | 'quick';
  futureTurns?: number;
  /** 공통 난수 (2026-12-18): 모든 계획을 같은 갈래(같은 상대 손·덱 순서·동전)에서 두어 보고 견준다 */
  crn?: boolean;
  /** 고른 계획에서 카드를 하나씩 빼 보고, 빼도 나쁘지 않으면 내지 않는다 (같은 갈래로 견준다, 2026-12-18) */
  prune?: boolean;
  /** 계획을 다 둔 뒤 덱을 섞을지도 두어 보고 정한다 (지금은 규칙: 손이 적고 덱이 넉넉하면 섞기, 2026-12-18) */
  shuffleEval?: boolean;
  /** 빼 보기·섞기 견주기에 쓰는 갈래 수 (기본 24) */
  pruneSamples?: number;
  /** 상대 모형(짧은 생각)이 내 뒷면 전술을 없는 것으로 본다 (2026-12-18): 상대 모형은 내 뒷면 카드를 내 덱의 아무 전술로 상상해
   *  겁을 먹고 다르게 둔다. 그 덕에 아무 효과 없는 전술을 뒷면으로 놓기만 해도 두어 본 값이 올라, 실제로는 헛수인 전술을 냈다 */
  noBluff?: boolean;
  /** 이 생각 안에서 상대의 뒷면 전술을 없는 것으로 본다 (noBluff가 상대 모형에 넘긴다) */
  blindTactics?: boolean;
}

/** 단계마다의 깊이 (docs/ai-characters.md §2). 같은 엔진, 같은 판 읽기, 생각의 깊이만 다르다 */
/** 더 놓을 것이 없을 때 덱을 섞을까: 손이 적고 덱이 넉넉하고, 규칙상 섞을 수 있고(라이프), 라이프가 넉넉할 때 (규칙 AI와 같은 여유).
 *  2026-12-14 출시 전 점검에서 찾음: 섞기가 라이프를 깎게 바뀐 뒤에도 라이프를 보지 않아, 라이프 1에서 막힌 수를 내 AI가 멈출 수 있었다 */
function shuffleOk(s: GameState, side: Side): boolean {
  const p = s.players[side];
  return RULES.shuffleRefill - p.hand.length >= 2 && p.deck.length >= 10 && p.life > RULES.shuffleLife + 4 && checkAction(s, side, { type: 'shuffle' }) === null;
}

export const DEPTH: Record<'intro' | 'basic' | 'master', ThinkOptions> = {
  intro: { samples: 4, beam: 5, depth: 5, finalists: 10, horizon: 1, opponent: 'rule' },
  basic: { samples: 6, beam: 6, depth: 6, finalists: 12, horizon: 2, opponent: 'rule' },
  // 마스터 (2026-12-04 튜닝): 3턴 + 상대도 짧게 생각 + 반씩 거르기 + 전술·장비·건축물 갈래 남기기 + 덱 섞기 따지기.
  // 2026-12-05 탐색 늘리기: 두어 보는 갈래 6 → 12 (같은 판 256판에서 옛 마스터에게 44% → 50%, 한 수 0.27초 → 0.58초).
  // 24는 51%로 거의 그대로에 시간 두 배, 후보·빔을 넓히는 것은 효과 없음. docs/ai-tuning.md §3, validation.md
  master: { samples: 12, beam: 7, depth: 6, finalists: 14, horizon: 3, opponent: 'think', halving: true, diverse: true, shuffles: 3, crn: true, prune: true, shuffleEval: true, noBluff: true },
};
/** 계획에 사건의 지평선(이번 페이스 모든 유닛 행동 불가)을 놓는 수가 있나 */
const hasHalt = (plan: Action[], s: GameState, side: Side): boolean =>
  plan.some((a) => a.type === 'spell' && s.players[side].hand.find((c) => c.uid === a.card)?.defId === 'dm_dilation');
/** diverse가 챙기는 수의 종류 */
const KINDS: Action['type'][] = ['spell', 'equip', 'site'];
/** 상대 모형(마스터가 내 공격 턴에 상대의 응수를 가늠할 때)의 짧은 생각 */
const QUICK: ThinkOptions = { samples: 1, beam: 3, depth: 3, finalists: 4, horizon: 1, opponent: 'rule' };

export function mulberry(seed: number) {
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
export function determinize(s: GameState, side: Side, rnd: () => number, blind = false): GameState {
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
  // blind (2026-12-18): 상대의 뒷면 전술을 없는 것으로 본다 (마스터가 상대 모형으로 짧게 생각할 때. 아래 noBluff)
  if (blind) for (const i of hidden) o.tactics[i] = null;
  else for (const i of hidden) {
    const j = pool.findIndex((c) => getDef(c.defId).kind === 'spell');
    o.tactics[i] = j >= 0 ? pool.splice(j, 1)[0] : o.tactics[i];
  }
  o.hand = pool.splice(0, o.hand.length);
  o.deck = pool;
  return t;
}

/** 지금 둘 수 있는 카드 행동 (덱 섞기·준비 완료는 빼고). 전술은 효과를 낼 수 있을 때만, 첫 빈 칸 하나에만 */
export function placements(s: GameState, side: Side, judge: 'rule' | 'search' = 'rule'): Action[] {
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
      if (d.faction === '암흑물질') {
        for (const a of darkActions(s, side, c)) if (a.type === 'equip') add(a, `d:${k}:${a.slot}:${a.to ?? ''}:${a.stat ?? ''}`);
        continue;
      }
      if (keepGearFor(s, side, c)) continue;
      p.slots.forEach((_, i) => (ENEMY_ITEMS.has(d.id) || itemSane(s, side, d.id, i)) && add({ type: 'equip', card: c.uid, slot: i }, `i:${k}:${i}`));
      if (BOTH_ITEMS.has(d.id)) p.slots.forEach((_, i) => itemSane(s, side, d.id, i, true) && add({ type: 'equip', card: c.uid, slot: i, enemy: true }, `ie:${k}:${i}`));
    } else if (d.kind === 'spell') {
      if (free >= 0 && spellWorthwhile(s, side, d.id, judge)) add({ type: 'spell', card: c.uid, slot: free }, `s:${k}`);
    } else if (d.kind === 'site') s.terrains.forEach((_, i) => add({ type: 'site', card: c.uid, index: i }, `b:${k}:${i}`));
  }
  return out;
}

const keyOf = (plan: Action[], s: GameState, side: Side) =>
  plan
    .map((a) => {
      if (a.type === 'ready' || a.type === 'shuffle') return a.type;
      const c = s.players[side].hand.find((h) => h.uid === a.card);
      return `${a.type}:${c?.defId ?? a.card}:${'slot' in a ? a.slot : a.index}:${'enemy' in a && a.enemy ? 'e' : ''}${a.type === 'equip' ? `:${a.to ?? ''}:${a.stat ?? ''}` : ''}`;
    })
    .sort()
    .join('|');

/** 계획을 두고 이번 전투까지(내가 공격이면 상대의 응수도) 두어 본 뒤의 판 읽기 평균 */
function rollout(
  s: GameState,
  side: Side,
  plan: Action[],
  samples: number,
  rnd0: (() => number) | number[],
  style?: Style,
  horizon = 1,
  opponent: 'rule' | 'think' = 'rule',
  mix = 0,
  model?: string,
  future: { policy: 'rule' | 'quick'; turns?: number; noBluff?: boolean; blind?: boolean } = { policy: 'rule' },
): { score: number; sd: number; f: number[]; vals: number[] } {
  let sum = 0;
  let sq = 0;
  const fs = FEATURES.map(() => 0);
  const vals: number[] = [];
  for (let k = 0; k < samples; k++) {
    // 공통 난수 (2026-12-18): 씨앗 목록을 받으면 갈래 k는 언제나 같은 세계(상대의 숨은 카드·덱 순서·동전)에서 두어 본다.
    // 그래서 계획끼리 같은 주사위로 견준다 — 아무 효과 없는 카드를 넣은 계획이 운으로 이기는 일이 없다
    const rnd = Array.isArray(rnd0) ? mulberry(rnd0[k]) : rnd0;
    let t = determinize(s, side, rnd, future.blind);
    // 준비 중에 판이 끝날 수 있다 (암흑물질의 중력 붕괴 → 블랙홀·초신성, 2026-12-05)
    // 무작위 결과(대류·성장·백색왜성)가 달라 뒤의 수를 둘 수 없게 되면 그 수는 건너뛴다
    for (const a of plan) if (t.phase === 'prep' && checkAction(t, side, a) === null) t = applyAction(t, side, a).state;
    if (plan.length && plan[plan.length - 1].type === 'shuffle')
      for (let k = 0; k < 12 && t.phase === 'prep' && t.preparing === side; k++) {
        const a = chooseAction(t, side);
        if (a.type === 'ready' || a.type === 'shuffle') break;
        t = applyAction(t, side, a).state;
      }
    if (t.phase === 'prep') t = applyAction(t, side, { type: 'ready' }).state;
    // 내가 먼저 놓는 공격 쪽이면 상대가 보고 응수한다. 마스터는 상대도 짧게 생각한다고 본다
    // (상대 쪽에서는 내 뒷면 전술이 보이지 않으니 허세·숨기기의 값이 여기서 저절로 생긴다)
    for (let n = 0; n < 30 && t.phase === 'prep' && t.preparing !== side; n++) {
      const o = t.preparing;
      const a = opponent === 'think' ? think(t, o, { ...QUICK, seed: Math.floor(rnd() * 2147483647), blindTactics: future.noBluff }).action : chooseAction(t, o);
      t = applyAction(t, o, a).state;
    }
    // 더 멀리: 다음 턴들은 양쪽 모두 규칙 AI로 빨리 두고, 그 끝에서 판을 읽는다
    const until = t.turn + horizon - 1;
    const quickUntil = future.policy === 'quick' ? t.turn + (future.turns ?? horizon) : -1;
    for (let n = 0; n < 200 && t.phase === 'prep' && t.turn < until; n++) {
      const who = t.preparing;
      const a = t.turn < quickUntil ? think(t, who, { ...QUICK, seed: Math.floor(rnd() * 2147483647) }).action : chooseAction(t, who);
      t = applyAction(t, who, a).state;
    }
    const pm = curModel;
    if (model) curModel = model;
    let v = evaluate(t, side, style, { s0: s, plan });
    curModel = pm;
    if (mix > 0) {
      // 판 끝까지 양쪽 규칙 AI로 빨리 두어 실제 승패를 본다 (판 읽기의 치우침을 덜어 준다)
      let u = t;
      for (let n = 0; n < 400 && u.phase === 'prep'; n++) u = applyAction(u, u.preparing, chooseAction(u, u.preparing)).state;
      const won = u.phase === 'prep' ? evaluate(u, side) : u.winner === side ? 1 : 0;
      v = (1 - mix) * v + mix * won;
    }
    sum += v;
    sq += v * v;
    vals.push(v);
    features(t, side).forEach((x, i) => (fs[i] += x / samples));
  }
  const mean = sum / samples;
  return { score: mean, sd: Math.sqrt(Math.max(0, sq / samples - mean * mean)), f: fs, vals };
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
  /** 계획을 다 둔 뒤의 수 (shuffleEval: 두어 보고 정한 덱 섞기 또는 준비 완료) */
  end?: 'shuffle' | 'ready';
}

/** 한 턴 계획을 세우고 그 첫 행동을 돌려준다 (행동마다 다시 세운다) */
export function think(s: GameState, side: Side, opts: ThinkOptions = {}): Thought {
  const samples = opts.samples ?? 4;
  const beam = opts.beam ?? 5;
  const depth = opts.depth ?? 5;
  const finalists = opts.finalists ?? 10;
  const rnd = mulberry(opts.seed ?? (s.rng ^ (s.turn * 7919) ^ (side * 104729) ^ (s.players[side].hand.length * 131)));
  const prev = { ...SIM };
  const prevModel = curModel;
  if (opts.model && opts.modelIn !== 'rollout') curModel = opts.model;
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
        // 기본 이상(두 턴 넘게 내다보는 AI)은 전술을 고를 때 판을 두어 보고 거른다 (2026-12-07, 사건의 지평선)
        for (const a of placements(n.state, side, (opts.horizon ?? 1) >= 2 ? 'search' : 'rule')) {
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
      // 뒷면 전술·장비·건축물은 놓은 직후의 판 읽기로는 값이 잘 안 보인다 (전술은 전투에서야 열린다).
      // 그런 수가 든 갈래도 하나씩은 남겨 두어 본다 (2026-12-04: 유리·강철 마스터가 옛 마스터에게 처지던 까닭)
      if (opts.diverse) for (const kind of KINDS) {
        const best = next.find((n) => n.plan.some((a) => a.type === kind));
        if (best && !frontier.includes(best)) frontier.push(best);
      }
      // 사건의 지평선이 든 갈래는 놓은 직후 판 읽기로는 값이 안 보인다: 후보로 걸렀다면(잃을 유닛이 있다) 하나는 끝까지 두어 본다
      {
        const best = next.find((n) => hasHalt(n.plan, s, side));
        if (best && !frontier.includes(best)) frontier.push(best);
      }
    }
    // 끝까지 두어 볼 계획: 아무것도 안 하기 + 전투 전 가늠이 높은 것들 (+ 종류마다 가장 나은 것)
    const all = [...pool.values()].sort((x, y) => y.est - x.est);
    const picked = new Set<Node>([root]);
    if (opts.diverse) for (const kind of KINDS) {
      const best = all.find((n) => n.plan.some((a) => a.type === kind));
      if (best) picked.add(best);
    }
    {
      const best = all.find((n) => hasHalt(n.plan, s, side));
      if (best) picked.add(best);
    }
    for (const n of all) {
      if (picked.size >= finalists) break;
      picked.add(n);
    }
    const p0 = s.players[side];
    if (opts.shuffles && p0.shuffledTurn !== s.turn && p0.deck.length >= 6) {
      for (const n of [root, ...all.filter((x) => x !== root).slice(0, opts.shuffles - 1)]) {
        const plan: Action[] = [...n.plan, { type: 'shuffle' }];
        if (checkAction(n.state, side, { type: 'shuffle' }) !== null) continue;
        picked.add({ plan, state: n.state, est: n.est });
      }
    }
    const horizon = opts.horizon ?? 1;
    const opponent = opts.opponent ?? 'rule';
    // 계획마다 두어 본 결과를 모은다. 차례로 반씩 거르기면 남은 계획에 갈래를 더한다
    type Cand = { n: Node; sum: number; sq: number; cnt: number; f: number[]; vals: number[] };
    let cands: Cand[] = [...picked].map((n) => ({ n, sum: 0, sq: 0, cnt: 0, f: FEATURES.map(() => 0), vals: [] }));
    // 공통 난수: 갈래 k의 씨앗은 모든 계획이 같다 (반씩 거르기에서 남은 계획은 같은 횟수만큼 두어 보았으니 같은 씨앗을 이어 쓴다)
    const seeds: number[] = [];
    const seedsFrom = (from: number, n: number): number[] => {
      while (seeds.length < from + n) seeds.push(Math.floor(rnd() * 2147483647));
      return seeds.slice(from, from + n);
    };
    const scoreOf = (c: Cand) => {
      const mean = c.sum / c.cnt;
      const sd = Math.sqrt(Math.max(0, c.sq / c.cnt - mean * mean));
      // 위험 성향: 평균 + 위험 × 흩어짐 (모험을 즐기면 흩어진 계획을, 조심스러우면 고른 계획을)
      return mean + (style ? (style.risk - 0.5) * 2 * STYLE_GAIN.risk * (style.gain ?? 1) * sd + likeBonus(style, s, side, c.n.plan, mean < 0.3 ? 0.4 : 1) : 0);
    };
    const all0 = cands;
    const t0 = Date.now();
    const budget = opts.budgetMs ?? Infinity;
    let opp = opponent;
    for (let round = 0; ; round++) {
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        const t1 = Date.now();
        const r = rollout(s, side, c.n.plan, samples, opts.crn ? seedsFrom(c.cnt, samples) : rnd, style, horizon, opp, opts.mix ?? 0, opts.rolloutModel ?? (opts.modelIn === 'rollout' ? opts.model : undefined), { policy: opts.future ?? 'rule', turns: opts.futureTurns, noBluff: opts.noBluff, blind: opts.blindTactics });
        // 첫 계획으로 어림: 반씩 거르기까지 대략 두 배. 넘칠 것 같으면 상대 응수를 가볍게 하고 처음부터 다시 (갈래끼리 같은 잣대로 견주게)
        if (round === 0 && i === 0 && opp === 'think' && (Date.now() - t1) * cands.length * 2 > budget) {
          opp = 'rule';
          i = -1;
          continue;
        }
        c.sum += r.score * samples;
        c.sq += (r.sd * r.sd + r.score * r.score) * samples;
        r.f.forEach((v, i) => (c.f[i] = (c.f[i] * c.cnt + v * samples) / (c.cnt + samples)));
        c.cnt += samples;
        c.vals.push(...r.vals);
      }
      if (!opts.halving || cands.length <= 2 || round >= 3 || Date.now() - t0 > budget) break;
      cands = [...cands].sort((x, y) => scoreOf(y) - scoreOf(x)).slice(0, Math.ceil(cands.length / 2));
      // 아무것도 안 하기는 늘 견줄 거리로 남긴다
      const r0 = all0.find((c) => c.n === root)!;
      if (!cands.includes(r0)) cands.push(r0);
    }
    let best = root;
    let bestScore = -1;
    let bestF: number[] = [];
    let stop = 0;
    let stopF: number[] = [];
    for (const c of cands) {
      const sc = scoreOf(c);
      if (c.n === root) {
        stop = sc;
        stopF = c.f;
      }
      // 같으면 아끼는 쪽 (짧은 계획)
      if (sc > bestScore + 1e-9 || (Math.abs(sc - bestScore) <= 1e-9 && c.n.plan.length < best.plan.length)) {
        best = c.n;
        bestScore = sc;
        bestF = c.f;
      }
    }
    // 빼 보기 (2026-12-18): 고른 계획에서 카드를 하나씩 빼고 같은 갈래로 다시 두어 본다. 빼도 나쁘지 않으면(같거나 나으면) 내지 않는다.
    // 카드마다 '언제 쓰지 말라'를 적지 않아도, 아무 효과 없는 전술(빈 필드의 눈부심 등)·지금 내지 않아도 되는 유닛은 손에 남는다
    const M = Math.max(1, opts.pruneSamples ?? 24);
    const fixed = (plan: Action[]) => {
      const sd = seedsFrom(0, M);
      const r = rollout(s, side, plan, M, sd, style, horizon, opp, opts.mix ?? 0, opts.rolloutModel ?? (opts.modelIn === 'rollout' ? opts.model : undefined), { policy: opts.future ?? 'rule', turns: opts.futureTurns, noBluff: opts.noBluff, blind: opts.blindTactics });
      return r.score + (style ? likeBonus(style, s, side, plan, r.score < 0.3 ? 0.4 : 1) : 0);
    };
    let endShuffle: boolean | undefined;
    // 화면에서는 시간이 남을 때만 (budgetMs)
    if (opts.crn && (opts.prune || opts.shuffleEval) && Date.now() - t0 <= budget) {
      let plan = best.plan;
      // 고른 계획은 이미 같은 씨앗으로 두어 본 값이 있으면 그대로 쓴다
      const bc = cands.find((c) => c.n === best);
      const head = bc && bc.vals.length >= M ? bc.vals.slice(0, M) : null;
      let cur = head ? head.reduce((a, x) => a + x, 0) / M + (style ? likeBonus(style, s, side, plan, head.reduce((a, x) => a + x, 0) / M < 0.3 ? 0.4 : 1) : 0) : fixed(plan);
      if (opts.prune) {
        for (let i = plan.length - 1; i >= 0; i--) {
          if (i >= plan.length || plan[i].type === 'ready') continue;
          // 뺀 카드에 기대던 뒤의 수(빼 본 유닛에 붙일 강화 등)는 함께 뺀다 (2026-12-18: 남겨 두면 둘 수 없는 수가 계획에 남았다)
          const without = legalPlan(s, side, plan.filter((_, j) => j !== i));
          const v = fixed(without);
          if (v >= cur) {
            plan = without;
            cur = v;
          }
        }
      }
      // 섞기: 계획을 다 둔 뒤 섞을까 말까도 같은 갈래로 견준다 (규칙 AI처럼 '손이 적으면 섞기'로 정하지 않는다)
      if (opts.shuffleEval && (!plan.length || plan[plan.length - 1].type !== 'shuffle')) {
        let t = s;
        for (const a of plan) if (t.phase === 'prep' && checkAction(t, side, a) === null) t = applyAction(t, side, a).state;
        if (t.phase === 'prep' && checkAction(t, side, { type: 'shuffle' }) === null) {
          const withShuffle = [...plan, { type: 'shuffle' } as Action];
          const v = fixed(withShuffle);
          endShuffle = v > cur;
        } else endShuffle = false;
      }
      if (plan !== best.plan) best = { ...best, plan };
      bestScore = cur;
    }
    // 더 놓을 것이 없으면: 손이 적고 덱이 넉넉하면 덱 섞기, 아니면 준비 완료 (두어 보고 정했으면 그대로)
    let action: Action = best.plan[0] ?? { type: 'ready' };
    if (!best.plan.length && (endShuffle ?? shuffleOk(s, side))) action = { type: 'shuffle' };
    const intent = best.plan.length ? intentOf(s.players[side].deckId, bestF, stopF) : action.type === 'shuffle' ? '손을 다시 채운다' : '더 놓지 않고 아낀다';
    return { action, plan: best.plan, score: bestScore, stop, intent, ...(endShuffle !== undefined ? { end: endShuffle ? 'shuffle' : 'ready' } : {}) };
  } finally {
    curModel = prevModel;
    SIM.frames = prev.frames;
    SIM.inPlace = prev.inPlace;
  }
}

/** 차례대로 두어 보며 둘 수 있는 수만 남긴다 */
function legalPlan(s: GameState, side: Side, plan: Action[]): Action[] {
  const out: Action[] = [];
  let t = s;
  for (const a of plan) {
    if (t.phase !== 'prep' || t.preparing !== side) break;
    if (checkAction(t, side, a) !== null) continue;
    out.push(a);
    t = applyAction(t, side, a).state;
  }
  return out;
}

/** 새 엔진의 입문: 한 턴 계획 + 이번 전투 */
export function chooseThink(s: GameState, side: Side, opts: ThinkOptions = {}): Action {
  return think(s, side, opts).action;
}

// ── 한 턴의 계획을 기억해 두기: 준비 차례 처음에 한 번 세우고, 판이 예상대로면 그 다음 수를 그대로 둔다 ──
const sigOf = (s: GameState, side: Side) =>
  JSON.stringify([
    s.turn,
    s.preparing,
    s.players[side].souls,
    s.players[side].hand.map((c) => c.uid),
    s.players[side].slots.map((u) => (u ? [u.uid, u.items.length] : 0)),
    s.players[side].tactics.map((c) => c?.uid ?? 0),
    s.players[other(side)].slots.map((u) => u?.uid ?? 0),
    s.terrains.map((t) => t.site?.defId ?? ''),
  ]);
/** 쪽마다 이번 준비 차례의 계획. key = 단계와 성향: 다른 단계·성향으로 물으면 쓰지 않는다 (2026-12-18 외부 리뷰 C06: 입문 다음에 기본을 물으면 입문의 계획이 나왔다) */
const memo = new Map<Side, { key: string; steps: Map<string, Action>; intent: string }>();
/** 기억해 둔 계획을 지운다 (장면 시험처럼 같은 판을 다른 갈래로 여러 번 물을 때, scripts/ai/scenes.ts) */
export function forgetPlans(): void {
  memo.clear();
}

/** 단계(깊이)와 성향으로 둔다. 한 준비 차례의 계획은 한 번만 세운다 */
export function chooseAt(level: keyof typeof DEPTH, s: GameState, side: Side, style?: Style, extra: Pick<ThinkOptions, 'budgetMs'> = {}): { action: Action; intent: string } {
  const sig = sigOf(s, side);
  const key = `${level}|${JSON.stringify(style ?? DEPTH[level].style ?? null)}`;
  const m = memo.get(side);
  const hit = m?.key === key ? m.steps.get(sig) : undefined;
  if (hit && checkAction(s, side, hit) === null) return { action: hit, intent: m!.intent };
  const th = think(s, side, { ...DEPTH[level], style: style ?? DEPTH[level].style, ...extra });
  // 계획을 따라가며 판마다 다음 수를 적어 둔다 (덱 섞기는 손이 무작위로 바뀌니 거기서 끊는다)
  const steps = new Map<string, Action>();
  const prev = { ...SIM };
  SIM.frames = false;
  SIM.inPlace = false;
  try {
    let t = s;
    for (const a of th.plan) {
      if (t.phase !== 'prep' || checkAction(t, side, a) !== null) break;
      steps.set(sigOf(t, side), a);
      t = applyAction(t, side, a).state;
    }
    if (!th.plan.length && (th.action.type === 'ready' || th.action.type === 'shuffle')) steps.set(sigOf(t, side), th.action);
    // 덱 섞기로 끝나는 계획은 섞은 뒤 새 손을 보고 다시 생각한다 (끝 수를 적어 두지 않는다)
    else if (th.plan.length && th.plan[th.plan.length - 1].type !== 'shuffle') {
      const end: Action = (th.end ? th.end === 'shuffle' : shuffleOk(t, side)) ? { type: 'shuffle' } : { type: 'ready' };
      steps.set(sigOf(t, side), end);
    }
  } finally {
    SIM.frames = prev.frames;
    SIM.inPlace = prev.inPlace;
  }
  memo.set(side, { key, steps, intent: th.intent });
  return { action: th.action, intent: th.intent };
}
