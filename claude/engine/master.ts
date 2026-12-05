// 마스터 AI (2026-12-03): 둘 수 있는 수를 모두 펼쳐 놓고, 수마다 그 뒤를 기본 AI로 판이 끝날 때까지
// 여러 번 두어 본 승률로 고른다 (몬테카를로 내다보기).
// - 덱마다 규칙을 손으로 써 넣지 않는다. 카드 연계는 두어 본 결과로 저절로 드러난다.
//   그래서 어느 덱이 '어렵지만 고수가 잡으면 센 덱'인지 가리는 데 쓸 수 있다.
// - 보지 못하는 정보는 쓰지 않는다: 상대의 손 안·덱·뒷면 전술, 내 덱의 순서는 두어 볼 때마다 무작위로 다시 섞고,
//   동전을 정하는 난수도 새로 뽑는다. (정찰 드론으로 보이는 상대 전술은 그대로 둔다)
// - 기본 AI의 결정은 chooseAction (ai.ts). 마스터는 그 위에 얹는다.
import { cardActions, chooseAction, darkActions, itemSane, keepGearFor, spellWorthwhile } from './ai';
import { getDef } from './cards';
import { BOTH_ITEMS, SIM, applyAction, checkAction, other } from './game';
import type { Action, CardInst, GameState, Side } from './types';
import { getView } from './view';

export interface MasterOptions {
  /** 한 번 결정할 때 두어 보는 판 수의 대략 (기본 320) */
  budget?: number;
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

/** 지금 둘 수 있는 수 (같은 카드를 같은 곳에 두는 수는 하나로) */
export function candidateActions(s: GameState, side: Side): Action[] {
  const p = s.players[side];
  const out: Action[] = [];
  const seen = new Set<string>();
  const add = (a: Action, key: string) => {
    if (seen.has(key)) return;
    if (checkAction(s, side, a) !== null) return;
    seen.add(key);
    out.push(a);
  };
  // (2026-12-03 만든 사람: AI가 전술을 의미 없이 버린다) 뻔히 헛된 수는 넣지 않는다.
  // 전술은 이번 전투에서 효과를 낼 수 있을 때만, 그리고 첫 빈 전술 칸 하나에만 (전술은 전투 전에 모두 열리므로 칸은 상관없다).
  // 같은 점수면 먼저 적힌 수가 뽑히므로 '준비 완료'·'덱 섞기'를 전술보다 앞에 둔다 (아끼는 쪽이 이긴다)
  const spells: Action[] = [];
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
      p.slots.forEach((_, i) => itemSane(s, side, d.id, i) && add({ type: 'equip', card: c.uid, slot: i }, `i:${k}:${i}`));
      // 양쪽에 쓰는 강화(오버클럭)는 상대 유닛에도
      if (BOTH_ITEMS.has(d.id)) p.slots.forEach((_, i) => itemSane(s, side, d.id, i, true) && add({ type: 'equip', card: c.uid, slot: i, enemy: true }, `ie:${k}:${i}`));
    } else if (d.kind === 'site') s.terrains.forEach((_, i) => add({ type: 'site', card: c.uid, index: i }, `b:${k}:${i}`));
    else if (d.kind === 'terrain') s.terrains.forEach((_, i) => add({ type: 'terrain', card: c.uid, index: i }, `t:${k}:${i}`));
    else if (d.kind === 'spell' && free >= 0 && !seen.has(`s:${k}`) && spellWorthwhile(s, side, d.id)) {
      const a: Action = { type: 'spell', card: c.uid, slot: free };
      if (checkAction(s, side, a) === null) {
        seen.add(`s:${k}`);
        spells.push(a);
      }
    }
  }
  add({ type: 'ready' }, 'ready');
  add({ type: 'shuffle' }, 'shuffle');
  out.push(...spells);
  return out;
}

/** side가 볼 수 있는 것만 남기고 나머지를 무작위로 다시 채운 사본 */
function determinize(s: GameState, side: Side, knownTac: boolean[], rnd: () => number): GameState {
  const t = structuredClone(s);
  t.rng = Math.floor(rnd() * 2147483647);
  shuffle(t.players[side].deck, rnd);
  const o = t.players[other(side)];
  const pool: CardInst[] = [...o.hand, ...o.deck];
  const hidden: number[] = [];
  o.tactics.forEach((c, i) => {
    if (c && !knownTac[i]) {
      pool.push(c);
      hidden.push(i);
    }
  });
  shuffle(pool, rnd);
  for (const i of hidden) {
    const j = pool.findIndex((c) => getDef(c.defId).kind === 'spell');
    o.tactics[i] = pool.splice(j, 1)[0];
  }
  o.hand = pool.splice(0, o.hand.length);
  o.deck = pool;
  return t;
}

/** 사본 t에서 첫 수를 두고, 그 뒤를 양쪽 모두 기본 AI로 끝까지. side가 이기면 1 */
function playout(t: GameState, side: Side, first: Action): number {
  let st = applyAction(t, side, first).state;
  for (let n = 0; st.phase === 'prep' && n < 4000; n++) st = applyAction(st, st.preparing, chooseAction(st, st.preparing)).state;
  if (st.phase !== 'over') return 0.5;
  return st.winner === side ? 1 : 0;
}

export function chooseMaster(s: GameState, side: Side, opts: MasterOptions = {}): Action {
  const cands = candidateActions(s, side);
  if (cands.length <= 1) return cands[0] ?? { type: 'ready' };
  return search(s, side, cands, opts.budget ?? 320);
}

/** 기본 AI (2026-12-03): 마스터와 같은 방법을 가볍게. 후보는 손 안 카드마다 규칙 AI가 고를 자리 하나와
 *  덱 섞기·준비 완료뿐이고, 두어 보는 판도 적다. 덱마다 다른 규칙은 없다 (중립) */
export function chooseLight(s: GameState, side: Side, opts: MasterOptions = {}): Action {
  const base = chooseAction(s, side);
  const cands: Action[] = [base];
  const key = (a: Action) => JSON.stringify(a);
  const have = new Set([key(base)]);
  // 같은 점수면 먼저 적힌 수가 뽑힌다: 규칙 AI의 수 → 준비 완료·덱 섞기 → 전술 아닌 카드 → 전술 (2026-12-03, 아끼는 쪽이 이긴다)
  const acts = cardActions(s, side);
  for (const a of [{ type: 'ready' } as Action, { type: 'shuffle' } as Action, ...acts.filter((x) => x.type !== 'spell'), ...acts.filter((x) => x.type === 'spell')]) {
    if (have.has(key(a)) || checkAction(s, side, a) !== null) continue;
    have.add(key(a));
    cands.push(a);
  }
  if (cands.length <= 1) return base;
  return search(s, side, cands, opts.budget ?? 40);
}

function search(s: GameState, side: Side, cands: Action[], budget: number): Action {
  const view = getView(s, side);
  const knownTac = view.players[other(side)].tactics.map((x) => !!x && x.defId !== null);
  // 같은 판·같은 턴·같은 손이면 같은 결정 (다시 돌려도 같은 결과)
  const rnd = mulberry((s.rng ^ (s.turn * 7919) ^ (side * 104729) ^ (s.players[side].hand.length * 131)) | 0);
  const prev = { ...SIM };
  SIM.frames = false;
  SIM.inPlace = true;
  try {
    // 차례로 반씩 걸러 낸다 (sequential halving). 한 바퀴 안에서는 모든 후보가 같은 '보이지 않는 정보'로 겨룬다.
    let pool = cands.map((a) => ({ a, w: 0, n: 0 }));
    const rounds = Math.ceil(Math.log2(pool.length));
    const per = Math.max(pool.length * 2, Math.floor(budget / rounds));
    for (let r = 0; r < rounds && pool.length > 1; r++) {
      const each = Math.max(2, Math.floor(per / pool.length));
      for (let i = 0; i < each; i++) {
        const base = determinize(s, side, knownTac, rnd);
        for (const c of pool) {
          c.w += playout(structuredClone(base), side, c.a);
          c.n++;
        }
      }
      pool.sort((x, y) => y.w / y.n - x.w / x.n);
      pool = pool.slice(0, Math.ceil(pool.length / 2));
    }
    return pool[0].a;
  } finally {
    SIM.frames = prev.frames;
    SIM.inPlace = prev.inPlace;
  }
}

/** AI 단계 (2026-12-03): 'intro' = 입문 (규칙만, ai.ts) · 'basic' = 기본 (가볍게 내다보기) · 'master' = 마스터 */
export type AiLevel = 'intro' | 'basic' | 'master';
export function chooseBy(level: AiLevel, s: GameState, side: Side, opts: MasterOptions = {}): Action {
  if (level === 'master') return chooseMaster(s, side, opts);
  if (level === 'basic') return chooseLight(s, side, opts);
  return chooseAction(s, side);
}
