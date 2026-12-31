// 시험용 AI (v0.2). 자기 패와 판, 그리고 상대에 대해 공개된 정보만 보고 결정한다.
// 자동 대국 검증용이므로 '무난하게 두는' 정도만 목표로 한다.
// 2026-12-03부터 이 규칙 AI는 '입문' 단계이고, 기본·마스터 AI(master.ts)가 앞날을 두어 볼 때 쓰는 정책이기도 하다.
import { BURST, CONSUMED_ITEMS, burstParts, getDeck, getDef, itemHas } from './cards';
import {
  ENEMY_ITEMS,
  RULES,
  activeSite,
  SIM,
  applyAction,
  handCost,
  checkAction,
  controlledCount,
  other,
  unitHp,
  unitStats,
  upgradeTarget,
  recyclePlan,
  sortingPick,
  COLLAPSE_FROM,
  openSlot,
  starAt,
  haloDeathKind,
  haloDeathStats,
  isHalo,
  isMirage,
  NO_ITEMS,
  starBonus,
  holeTarget,
} from './game';
import { HALO_LAST } from './cards';
import type { Action, CardInst, GameState, HaloStat, ItemDef, Side, UnitDef, UnitInst } from './types';
import { getView } from './view';
import type { PlayerView } from './view';

export interface AiOptions {
  /** 전술 카드를 쓰지 않는다 (기여도 측정용) */
  noSpells?: boolean;
  /** 강화 카드를 쓰지 않는다 (기여도 측정용) */
  noItems?: boolean;
  /** 덱을 섞지 않는다 */
  noShuffle?: boolean;
}

const statSum = (d: UnitDef) => d.atk + d.def + d.hp;
/** 강화 행동 (암흑물질의 시간 팽창은 상대 칸이지만 enemy 표시 없이 칸 번호만 쓴다) */
const equipOf = (c: CardInst, t: ItemTarget): Action => ({
  type: 'equip',
  card: c.uid,
  slot: t.slot,
  ...(t.enemy && !c.defId.startsWith('dm_') ? { enemy: true } : {}),
  ...(t.to !== undefined ? { to: t.to } : {}),
  ...(t.stat ? { stat: t.stat } : {}),
});

export function chooseAction(s: GameState, side: Side, opts: AiOptions = {}): Action {
  const p = s.players[side];
  const v = getView(s, side);
  const opp = v.players[other(side)];
  const ok = (a: Action) => checkAction(s, side, a) === null;
  const hand = p.hand;
  const cost = (c: CardInst) => handCost(s, side, c);
  const attacking = s.attacker === side;
  const mine = p.slots.map((u, i) => ({ u, i })).filter((x) => x.u) as { u: UnitInst; i: number }[];
  const power = (u: UnitInst) => {
    const st = unitStats(s, u, null);
    return st.atk * 1.3 + st.def * 1.5 + unitHp(s, u);
  };
  const byPower = [...mine].sort((a, b) => power(b.u) - power(a.u));

  // 비싼 유닛을 위해 아껴 둘 코스트
  const income = RULES.baseIncome + controlledCount(s, side);
  const big = hand
    .filter((c) => getDef(c.defId).kind === 'unit' && cost(c) >= 6 && cost(c) > p.souls)
    .sort((a, b) => cost(b) - cost(a))[0];
  // 코스트가 턴마다 다시 채워지는 방식(ramp)에서는 아껴 둘 수 없다
  const reserve = big && mine.length >= 3 && RULES.income === 'land' ? Math.max(0, cost(big) - income) : 0;
  const spendable = p.souls - reserve;

  // 1) 건축물: 세울 수 있으면 세운다 (판에 유닛이 둘 이상일 때)
  if (mine.length >= 2) {
    for (const c of hand) {
      if (getDef(c.defId).kind !== 'site' || cost(c) > spendable) continue;
      let best = -1;
      let bs = -1;
      s.terrains.forEach((t, i) => {
        if (!ok({ type: 'site', card: c.uid, index: i })) return;
        // 플라네타륨 (시즌 1)은 잔해를 써서 코스트를 얻는다: 잔해가 쌓인 땅을 먼저 고른다
        const sc = (p.slots[i] ? 2 : 0) + t.hold * 0.1 + (c.defId === 'planetarium' ? Math.min(3, t.debris) * 1.5 : 0);
        if (sc > bs) {
          bs = sc;
          best = i;
        }
      });
      if (best >= 0) return { type: 'site', card: c.uid, index: best };
    }
  }

  // 2) 유닛: 빈 칸에, 비싼 것부터
  const empties = p.slots.map((_, i) => (openSlot(p, i) ? i : -1)).filter((i) => i >= 0);
  if (empties.length) {
    const units = hand
      .filter((c) => getDef(c.defId).kind === 'unit' && cost(c) <= p.souls)
      .filter((c) => cost(c) <= spendable || (big && c.uid === big.uid))
      .sort((a, b) => cost(b) - cost(a) || statSum(getDef(b.defId) as UnitDef) - statSum(getDef(a.defId) as UnitDef));
    if (units.length) {
      const c = units[0];
      return { type: 'summon', card: c.uid, slot: summonSlot(s, side, getDef(c.defId) as UnitDef, empties, opp, mine, attacking) };
    }
  }

  // 3) 강화 카드
  // 용광로가 손이나 전술 칸에 있고 손에 장비가 2장 이상이면, 장비는 달지 않고 녹일 때까지 모아 둔다
  const isGear = (c: CardInst) => (getDef(c.defId) as ItemDef).sub === '장비';
  const holdGear =
    (hand.some((c) => c.defId === 'blast_furnace') || p.tactics.some((t) => t?.defId === 'blast_furnace')) &&
    hand.filter(isGear).length >= 2;
  if (!opts.noItems) {
    for (const c of hand) {
      const d = getDef(c.defId);
      if (d.kind !== 'item' || cost(c) > spendable) continue;
      if (holdGear && isGear(c)) continue;
      const t = itemChoice(s, side, d.id, byPower, attacking);
      const a: Action | null = t ? equipOf(c, t) : null;
      if (a && ok(a)) return a;
    }
  }

  // 4) 전술 카드: 판에 유닛이 있으면 전술 칸의 빈자리에 (내 유닛이 결투할 때마다 왼쪽부터 열린다)
  if (!opts.noSpells && mine.length) {
    const free = p.tactics.findIndex((c) => !c);
    for (const c of hand) {
      if (free < 0) break;
      const d = getDef(c.defId);
      if (d.kind !== 'spell' || cost(c) > spendable) continue;
      if (!spellWorthwhile(s, side, d.id)) continue;
      const a: Action = { type: 'spell', card: c.uid, slot: free };
      if (ok(a)) return a;
    }
  }

  // 5) 지형: 나에게 더 유리한 곳에
  for (const c of hand) {
    if (getDef(c.defId).kind !== 'terrain' || cost(c) > spendable) continue;
    let best = -1;
    let bestGain = 0.4;
    s.terrains.forEach((t, i) => {
      if (!ok({ type: 'terrain', card: c.uid, index: i })) return;
      const gain = terrainValue(s, side, c.defId, i) - terrainValue(s, side, t.defId, i) - i * 0.02;
      if (gain > bestGain) {
        bestGain = gain;
        best = i;
      }
    });
    if (best >= 0) return { type: 'terrain', card: c.uid, index: best };
  }

  // 6) 덱 섞기: 할 것을 다 한 뒤 손 안의 카드가 적으면 다시 채운다 (덱이 넉넉할 때만)
  // 섞기는 라이프 1을 잃는다 (2026-12-13): 라이프가 넉넉할 때만
  if (!opts.noShuffle && p.shuffledTurn !== s.turn && RULES.shuffleRefill - hand.length >= 2 && p.deck.length >= 10 && p.life > RULES.shuffleLife + 4) {
    return { type: 'shuffle' };
  }

  return { type: 'ready' };
}

/** 유닛을 놓을 빈 칸: 마주 본 적과 싸울 칸을 고른다 */
function summonSlot(s: GameState, side: Side, d: UnitDef, empties: number[], opp: PlayerView, mine: { u: UnitInst; i: number }[], attacking: boolean): number {
  // 잔해를 먹는 유닛 (2026-12-14): 리바이어던은 선 땅의 잔해마다 체력 +2, 까마귀 떼는 공격 +1. 쓰레기섬 땅에는 잔해가 계속 모인다
  const isl = activeSite(s, side, 'garbage_island');
  const lure = (j: number) => {
    const per = d.id === 'plastic_leviathan' ? 2 : d.id === 'vinyl_crows' ? 1.3 : 0;
    return per ? per * 0.05 * (s.terrains[j].debris + (j === isl ? 2 : 0)) : 0;
  };
  let best = empties[0];
  let bs = -Infinity;
  for (const j of empties) {
    const o = opp.slots[j];
    let sc: number;
    if (o) {
      // 마주 본 적이 있으면 그 칸에서 싸운다. 아는 적이면 이길 만한지 본다.
      const op = o.defId ? o.atk! * 1.3 + o.def! * 1.5 + o.hp! : 8;
      sc = 1 + (d.atk * 1.3 + d.def * 1.5 + d.hp - op) * 0.05;
    } else sc = 0.5;
    // 방어할 때 가장 왼쪽 유닛은 빈 칸을 상대하는 적을 모두 받는다: 튼튼한 유닛을 왼쪽에
    if (!attacking && mine.every((m) => m.i > j)) sc += (d.def + d.hp) * 0.05;
    sc += lure(j);
    sc -= j * 0.01;
    if (sc > bs) {
      bs = sc;
      best = j;
    }
  }
  return best;
}

/** 손 안 카드마다 이 규칙 AI가 고를 자리 하나 (2026-12-03, 기본 AI의 후보). 같은 카드는 한 번만.
 *  전술은 '쓸모 있는지'를 따지지 않는다 (앞날을 두어 보고 가린다) */
export function cardActions(s: GameState, side: Side): Action[] {
  const p = s.players[side];
  const opp = getView(s, side).players[other(side)];
  const ok = (a: Action) => checkAction(s, side, a) === null;
  const attacking = s.attacker === side;
  const mine = p.slots.map((u, i) => ({ u, i })).filter((x) => x.u) as { u: UnitInst; i: number }[];
  const power = (u: UnitInst) => {
    const st = unitStats(s, u, null);
    return st.atk * 1.3 + st.def * 1.5 + unitHp(s, u);
  };
  const byPower = [...mine].sort((a, b) => power(b.u) - power(a.u));
  const empties = p.slots.map((_, i) => (openSlot(p, i) ? i : -1)).filter((i) => i >= 0);
  const out: Action[] = [];
  const seen = new Set<string>();
  for (const c of p.hand) {
    const d = getDef(c.defId);
    const key = `${c.defId}:${c.boost ?? 0}`;
    if (seen.has(key)) continue;
    let a: Action | null = null;
    if (d.kind === 'unit' && empties.length) a = { type: 'summon', card: c.uid, slot: summonSlot(s, side, d as UnitDef, empties, opp, mine, attacking) };
    else if (d.kind === 'item') {
      // 용광로를 놓았으면 녹일 장비는 붙이지 않고 손에 둔다 (2026-12-03: 용광로를 놓고 장비를 붙여 용광로가 헛돌았다)
      if (keepGearFor(s, side, c)) continue;
      const t = itemChoice(s, side, d.id, byPower, attacking);
      if (t) a = equipOf(c, t);
    } else if (d.kind === 'spell') {
      // 전술은 이번 전투에서 효과를 낼 수 있을 때만 후보로 (2026-12-03 만든 사람: 기본·마스터 AI가 전술을 의미 없이 버린다.
      // 전에는 '앞날을 두어 보고 가린다'며 모든 전술을 넣었지만, 효과 없는 전술의 승률 손해가 0에 가까워 가려지지 않았다)
      const free = p.tactics.findIndex((t) => !t);
      if (free >= 0 && spellWorthwhile(s, side, d.id)) a = { type: 'spell', card: c.uid, slot: free };
    } else if (d.kind === 'site') {
      let best = -1;
      let bs = -1;
      s.terrains.forEach((t, i) => {
        if (!ok({ type: 'site', card: c.uid, index: i })) return;
        // 플라네타륨 (시즌 1)은 잔해를 써서 코스트를 얻는다: 잔해가 쌓인 땅을 먼저 고른다
        const sc = (p.slots[i] ? 2 : 0) + t.hold * 0.1 + (c.defId === 'planetarium' ? Math.min(3, t.debris) * 1.5 : 0);
        if (sc > bs) {
          bs = sc;
          best = i;
        }
      });
      if (best >= 0) a = { type: 'site', card: c.uid, index: best };
    }
    if (a && ok(a)) {
      seen.add(key);
      out.push(a);
    }
  }
  return out;
}

/** 강화를 쓸 곳: 내 칸, 또는 (오버클럭을 역강화로) 상대 칸 */
/** 강화 행동의 대상 (암흑물질 카드는 옮길 칸·올릴 수치까지) */
export type ItemTarget = { slot: number; enemy?: boolean; to?: number; stat?: HaloStat };

// ── 암흑물질의 바로 쓰는 카드 (2026-12-05, docs/dark-matter.md) ──
/** 둘 수 있는 모든 꼴 (기본·마스터 AI의 후보): 성간 이동은 칸 둘, 핵융합은 수치 셋까지 */
export function darkActions(s: GameState, side: Side, c: CardInst): Action[] {
  const p = s.players[side];
  const out: Action[] = [];
  const add = (a: Action) => checkAction(s, side, a) === null && out.push(a);
  for (let i = 0; i < RULES.slots; i++) {
    switch (c.defId) {
      case 'dm_transit':
        if (p.slots[i]) for (let j = 0; j < RULES.slots; j++) if (j !== i && !(p.slots[j] && j < i)) add({ type: 'equip', card: c.uid, slot: i, to: j });
        break;
      default:
        add({ type: 'equip', card: c.uid, slot: i });
    }
  }
  return out;
}

/** 마주 보기 점수: 내 유닛이 마주 본 상대와 싸워 얼마나 이득인가 (성간 이동을 고를 때) */
function lineup(s: GameState, side: Side, slots: (UnitInst | null)[], attacking: boolean): number {
  const op = s.players[other(side)].slots;
  let sc = 0;
  slots.forEach((u, i) => {
    if (!u) return;
    const me = unitStats(s, u, i);
    const o = op[i];
    if (!o) {
      sc += attacking ? me.atk * 0.3 : 0;
      return;
    }
    const them = unitStats(s, o, i);
    const give = Math.max(0, me.atk - them.def);
    const take = Math.max(0, them.atk - me.def);
    sc += attacking ? give * 1.0 - take * 0.6 : give * 0.6 - take * 1.0;
  });
  return sc;
}

/** 공격 atk의 초신성이 상대 유닛 모두를 칠 때의 값 */
function novaValue(s: GameState, side: Side, atk: number): number {
  return s.players[other(side)].slots.reduce((n, o) => (o ? n + Math.min(atk, unitHp(s, o)) * 1.2 : n), 0);
}

/** 헤일로가 지금 죽으면 얻는 값 (중력 붕괴를 고를 때) */
function deathValue(s: GameState, side: Side, i: number): number {
  const u = s.players[side].slots[i]!;
  const st = haloDeathStats(s, u, i);
  const op = s.players[other(side)];
  switch (haloDeathKind(s, u, i)) {
    case 'nova':
      // 2026-12-17: 초신성은 폭발 전술(다음 전투에서 쓸 수 있다, 5코)과 중성자별(2/3/2)을 남긴다
      if (RULES.darkDeath === 'burst') return (st.atk + st.def + 2 * starBonus(s, side, 'nova')) * 0.8 + 2;
      return novaValue(s, side, st.atk + starBonus(s, side, 'nova'));
    case 'neutron':
      // 방어만큼의 공격·방어를 내 유닛들에 나눈다 (2026-12-07 새 헤일로를 뺐다. 안드로메다면 +2)
      return (RULES.darkNeutronHalo ? 2 : 0) + (st.def + starBonus(s, side, 'neutron')) * 0.8;
    default: {
      const t = op.slots[i];
      return t ? getDef(t.defId).cost * 2 : Math.max(st.atk, st.def, st.hp);
    }
  }
}

/** 중력 붕괴로 블랙홀을 만들 값 (2026-12-17): 삼킬 상대 유닛 비용의 두 배(상대 라이프와 내 라이프) + 그 유닛을 없앤 몫,
 *  빼기 이 헤일로가 다 자라 얻을 몫 (초거성이면 곧, 거성이면 두 턴 뒤) */
function collapseHoleValue(s: GameState, side: Side, i: number, u: UnitInst): number {
  const at = holeTarget(s, side, i);
  const t = at >= 0 ? s.players[other(side)].slots[at] : null;
  if (!t) return 0;
  const c = getDef(t.defId).cost;
  // 2026-12-17: 중력 붕괴도 초신성 폭발을 얻는다 (중성자별 대신 블랙홀)
  const st = haloDeathStats(s, u, i);
  const b = starBonus(s, side, 'nova');
  const gain = c * 2 + c * 0.8 + (st.atk + st.def + 2 * b) * 0.8;
  const keep = deathValue(s, side, i) * ((u.stage ?? 0) >= HALO_LAST ? 0.9 : 0.6);
  return gain - keep;
}

/** 규칙 AI가 고르는 대상 하나 */
function darkChoice(s: GameState, side: Side, id: string, attacking: boolean): ItemTarget | null {
  const p = s.players[side];
  const halos = p.slots.map((u, i) => ({ u, i })).filter((x) => isHalo(x.u)) as { u: UnitInst; i: number }[];
  switch (id) {
    case 'dm_collapse': {
      let best: ItemTarget | null = null;
      let bv = 4;
      for (const h of halos) {
        if ((h.u.stage ?? 0) < COLLAPSE_FROM) continue;
        const v = RULES.darkCollapse === 'hole' ? collapseHoleValue(s, side, h.i, h.u) : deathValue(s, side, h.i);
        if (v > bv) {
          bv = v;
          best = { slot: h.i };
        }
      }
      return best;
    }
    case 'dm_fusion': {
      // 두 번 자라 죽음에 가까워진다: 가장 많이 자란 헤일로를 마저 키운다
      const h = halos.filter((x) => (x.u.stage ?? 0) < HALO_LAST).sort((a, b) => (b.u.stage ?? 0) - (a.u.stage ?? 0))[0];
      return h ? { slot: h.i } : null;
    }
    case 'dm_convection': {
      // 대류 (2026-12-07 만든 사람): 공격·방어 높낮이를 뒤집어 다시 나눈다 → 죽음이 바뀌어 더 나아지는 헤일로에 (많이 자란 것부터)
      if (!RULES.darkConvFlip) {
        const h = halos.filter((x) => (x.u.stage ?? 0) >= 2).sort((a, b) => (b.u.stage ?? 0) - (a.u.stage ?? 0))[0];
        return h ? { slot: h.i } : null;
      }
      let best: ItemTarget | null = null;
      let bg = 1;
      for (const h of halos) {
        if ((h.u.stage ?? 0) < 2) continue;
        const st = haloDeathStats(s, h.u, h.i);
        if (haloDeathKind(s, h.u, h.i) === 'hole') continue;
        const t = st.atk + st.def + st.hp;
        const now = deathValue(s, side, h.i);
        // 뒤집은 뒤의 수치를 어림한다: 높은 쪽이 절반, 낮은 쪽이 4분의 1
        const flipped = st.def > st.atk ? novaValue(s, side, t * 0.5) : t * 0.5 * 0.8;
        const g = (flipped - now) * (1 + (h.u.stage ?? 0) * 0.2);
        if (g > bg) {
          bg = g;
          best = { slot: h.i };
        }
      }
      return best;
    }
    case 'dm_transit': {
      const base = lineup(s, side, p.slots, attacking);
      let best: ItemTarget | null = null;
      let bg = 1;
      for (let i = 0; i < RULES.slots; i++) {
        if (!p.slots[i]) continue;
        for (let j = 0; j < RULES.slots; j++) {
          if (j === i || starAt(p, j)) continue;
          const next = [...p.slots];
          [next[i], next[j]] = [next[j], next[i]];
          const g = lineup(s, side, next, attacking) - base;
          if (g > bg) {
            bg = g;
            best = { slot: i, to: j };
          }
        }
      }
      return best;
    }
  }
  return null;
}

export function itemChoice(s: GameState, side: Side, id: string, byPower: { u: UnitInst; i: number }[], attacking: boolean): ItemTarget | null {
  if (id.startsWith('dm_')) return darkChoice(s, side, id, attacking);
  // 오버클럭 (2026-12-03 만든 사람: 상대에 붙여 턴 끝에 터뜨린다): 턴 끝 체력 −2로 쓰러질 상대 유닛이 있으면 그쪽이 먼저
  if (id === 'overclock') {
    const kill = overclockKill(s, side);
    if (kill >= 0) return { slot: kill, enemy: true };
  }
  const slot = itemTarget(s, side, id, byPower, attacking);
  return slot >= 0 ? { slot } : null;
}

/** 오버클럭을 붙여 턴 끝에 쓰러뜨릴 상대 유닛 (가장 비싼 것).
 *  내가 공격하는 턴: 공격 +3을 얻어도 싸우지 않을 유닛만 (내 유닛이 치지 않을 상대 유닛. 상대는 방어라 먼저 치지 않는다).
 *  내가 방어하는 턴 (2026-12-16 만든 사람: '골치 아픈 상대 유닛을 날릴 수 있다면 어차피 죽을 유닛이나 값싼 유닛(1~2코스트)을
 *  내어주고 방어 턴에 오버클럭을 쓸 수 있다. 마스터라면 그 정도 판단은 해야 한다'): 비용 3 이상인 상대 공격 유닛이 이번 턴 공격 +3으로
 *  칠 것이 값싼 내 유닛(1~2코스트)이거나 어차피 쓰러질 내 유닛이거나, 라이프를 쳐도 넉넉히 버틸 때 */
function overclockKill(s: GameState, side: Side): number {
  if (s.attacker !== side) return overclockKillDefending(s, side);
  const p = s.players[side];
  const op = s.players[other(side)];
  const left = op.slots.findIndex(Boolean);
  // 내 공격 유닛이 칠 상대 칸: 마주 본 상대 유닛, 없으면 상대의 가장 왼쪽 유닛
  const hit = new Set<number>();
  p.slots.forEach((u, i) => {
    if (u) hit.add(op.slots[i] ? i : left);
  });
  let best = -1;
  let bc = -1;
  op.slots.forEach((u, j) => {
    if (!u || u.items.length || hit.has(j) || unitHp(s, u) > 2) return;
    const c = (getDef(u.defId) as UnitDef).cost;
    if (c > bc) {
      bc = c;
      best = j;
    }
  });
  return best;
}

function itemTarget(
  s: GameState,
  side: Side,
  id: string,
  byPower: { u: UnitInst; i: number }[],
  _attacking: boolean,
): number {
  const p = s.players[side];
  const empty = p.slots.findIndex((x) => !x);
  // 붙여 두는 강화는 강화가 없는 유닛에만 (2026-12-03: 강화는 유닛 하나에 하나)
  const attach = !CONSUMED_ITEMS.has(id);
  // 강화를 붙일 수 없는 유닛(대공포)은 내 유닛에 쓰는 강화의 대상에서 뺀다 (시즌 1)
  const first = (f: (x: { u: UnitInst; i: number }) => boolean) => byPower.find((x) => (!attach || !x.u.items.length) && !NO_ITEMS.has(x.u.defId) && f(x))?.i ?? -1;
  const d = (u: UnitInst) => getDef(u.defId) as UnitDef;
  switch (id) {
    case 'recycling': {
      // 재활용: 되살릴 유닛이 가장 비싼 빈 칸
      let best = -1;
      let bc = -1;
      p.slots.forEach((x, j) => {
        if (x) return;
        const plan = recyclePlan(s, side, j);
        if (plan.pick < 0) return;
        const c = getDef(p.discard[plan.pick].defId).cost;
        if (c > bc) {
          bc = c;
          best = j;
        }
      });
      return best;
    }
    case 'reboot': {
      // 재부팅: 오른 것도 되돌리므로 (피해 + 깎인 것 − 오른 것)이 2 이상인 유닛 중 가장 이득인 것
      const gain = (u: UnitInst) => u.dmg - u.bonusAtk - u.bonusDef - u.bonusHp - 2 * u.streak;
      const hurt = [...byPower].filter((x) => gain(x.u) >= 2).sort((a, b) => gain(b.u) - gain(a.u))[0];
      return hurt ? hurt.i : -1;
    }
    case 'replicate':
      return empty >= 0 ? first((x) => !x.u.token && d(x.u).cost <= 4) : -1;
    case 'upgrade':
      return first((x) => !!upgradeTarget(x.u));
    case 'molding':
      // 성형: 공격과 체력을 맞바꿔 공격이 3 이상 오를 때
      return first((x) => unitHp(s, x.u) >= d(x.u).atk + x.u.bonusAtk + 3);
    case 'overclock':
      return first((x) => overclockHelps(s, side, x.i));
    case 'staining': {
      // 착색 (2026-12-03): 강화가 붙지 않은 상대 유닛 중 공격이 가장 센 것에 (그 유닛의 강화도 막는다)
      const os = side === 0 ? 1 : 0;
      let best = -1;
      let ba = -Infinity;
      s.players[os].slots.forEach((u, j) => {
        if (!u || u.items.length) return;
        const a = unitStats(s, u, null).atk + (getDef(u.defId) as UnitDef).cost * 0.3;
        if (a > ba) {
          ba = a;
          best = j;
        }
      });
      return best;
    }
    case 'sorting': {
      // 분리수거 (2026-12-03): 상대가 붙인 강화 중 가장 비싼 것이 붙은 상대 유닛에
      const os = side === 0 ? 1 : 0;
      let best = -1;
      let bc = -1;
      s.players[os].slots.forEach((u, j) => {
        if (!u) return;
        const k = sortingPick(u, os);
        if (k < 0) return;
        const c = getDef(u.items[k].defId).cost + (getDef(u.defId) as UnitDef).cost * 0.1;
        if (c > bc) {
          bc = c;
          best = j;
        }
      });
      return best;
    }
    case 'forging':
      return first((x) => x.u.items.some((i) => (getDef(i.defId) as ItemDef).sub === '장비'));
    case 'coating':
      // 코팅: 상대 전술을 받지 않는다. 아직 코팅하지 않은 가장 강한 유닛에
      return first((x) => !x.u.items.some((i) => i.defId === 'coating'));
    case 'tempered_glass':
      return first((x) => !!d(x.u).shatter && !x.u.items.some((i) => itemHas(i.defId, 'rebar') || i.defId === 'tempered_glass'));
    case 'star_shard': {
      // 별의 조각 (시즌 1 중립): 쓰러지면 마주 본 유닛의 체력 −2. 상대 유닛과 마주 선 내 유닛 가운데 가장 약한 것에 (쓰러질 유닛에 달아야 터진다)
      const os = side === 0 ? 1 : 0;
      const facing = [...byPower].reverse().find((x) => !x.u.items.length && !NO_ITEMS.has(x.u.defId) && !!s.players[os].slots[x.i]);
      return facing ? facing.i : -1;
    }
    default: {
      // 장비친화 유닛을 먼저, 그다음 가장 강한 유닛
      const fav = ['girder_shieldbearer', 'welder_knight'];
      const f = byPower.find((x) => fav.includes(x.u.defId) && !x.u.items.length && !NO_ITEMS.has(x.u.defId));
      if (f && attach) return f.i;
      return first(() => true);
    }
  }
}

const isGearCard = (c: CardInst) => (getDef(c.defId) as ItemDef).sub === '장비';
const coatedUnit = (u: UnitInst | null | undefined) => !!u && u.items.some((i) => i.defId === 'coating');

/** 용광로를 전술 칸에 놓았으면 녹일 장비 2장(용광로마다)은 손에 남긴다: 이 장비 카드를 붙이면 모자라게 되나 */
export function keepGearFor(s: GameState, side: Side, c: CardInst): boolean {
  const p = s.players[side];
  if (!isGearCard(c)) return false;
  const furnaces = p.tactics.filter((t) => t?.defId === 'blast_furnace').length;
  return furnaces > 0 && p.hand.filter(isGearCard).length <= 2 * furnaces;
}

/** 필드의 힘 (대략) */
function fieldPower(s: GameState, side: Side): number {
  return s.players[side].slots.reduce((n, u) => {
    if (!u) return n;
    const st = unitStats(s, u, null);
    return n + st.atk * 1.3 + Math.max(0, st.def) * 1.5 + unitHp(s, u);
  }, 0);
}

/**
 * 전술이 이번 전투에서 효과를 낼 수 있나 (2026-12-03 만든 사람: AI가 전술을 의미 없이 버린다. 진단은 docs/validation.md).
 * 전술은 전투가 시작될 때 양쪽 모두 열리므로, 놓는 때의 판으로 효과를 가늠한다.
 * - 방어 차례(상대가 다 놓은 뒤)에는 보이는 판 그대로 엄격하게 본다.
 * - 공격 차례(내가 먼저 놓는다)에는 상대가 유닛을 더 놓을 여지를 남긴다.
 * - 겹쳐도 소용없는 것(눈부심·미세플라스틱·총동원)은 전술 칸에 이미 있으면 또 놓지 않는다.
 * 입문 AI, 그리고 기본·마스터의 후보 거르기와 두어 보기가 모두 이것을 쓴다.
 */
/**
 * 사건의 지평선을 따질 때 (2026-12-07 만든 사람: 기본 이상은 '공격력 차이'가 아니라 잃을 가능성이 높은 유닛의 수):
 * 방어 쪽이 놓을 차례에, 이번 전투를 몇 번 두어 보고 내가 잃는 유닛 수(+ 받는 라이프 피해 4마다 1)의 평균.
 * 상대의 뒷면 전술은 모르는 것이니 빼고 둔다.
 */
export function haltLoss(s: GameState, side: Side, n = 3): number {
  if (s.attacker === side || s.preparing !== side || s.phase !== 'prep') return 0;
  const prev = { ...SIM };
  SIM.frames = false;
  SIM.inPlace = false;
  let loss = 0;
  try {
    for (let k = 0; k < n; k++) {
      const t = structuredClone(s);
      t.rng = (s.rng + 7919 * (k + 1)) >>> 0;
      const op = t.players[other(side)];
      op.tactics = op.tactics.map(() => null);
      let inBattle = false;
      for (const e of applyAction(t, side, { type: 'ready' }).events) {
        if (e.t === 'battleStart') inBattle = true;
        else if (e.t === 'battleEnd') break;
        else if (!inBattle) continue;
        else if (e.t === 'death' && e.ref.side === side) loss += 1;
        else if (e.t === 'lifeHit' && e.ref.side !== side) loss += e.damage / 4;
      }
    }
  } finally {
    Object.assign(SIM, prev);
  }
  return loss / n;
}

/** 상대 덱에 아직 남아 있을 전술 (덱 목록 − 매립지에서 본 것). 공개 정보로만 어림한다 */
function tacticsLeft(s: GameState, os: Side): [string, number][] {
  const op = s.players[os];
  const seen = new Map<string, number>();
  for (const c of op.discard) seen.set(c.defId, (seen.get(c.defId) ?? 0) + 1);
  return (op.list ?? getDeck(op.deckId).cards)
    .filter(([id, n]) => n > 0 && getDef(id).kind === 'spell')
    .map(([id, n]) => [id, Math.max(0, n - (seen.get(id) ?? 0))] as [string, number])
    .filter(([, n]) => n > 0);
}

function overclockKillDefending(s: GameState, side: Side): number {
  const p = s.players[side];
  const os = other(side);
  const op = s.players[os];
  const left = p.slots.findIndex(Boolean);
  let best = -1;
  let bc = -1;
  op.slots.forEach((u, j) => {
    if (!u || u.items.length || unitHp(s, u) > 2) return;
    const c = (getDef(u.defId) as UnitDef).cost;
    if (c < 3) return;
    // 이 상대 유닛이 칠 내 유닛: 마주 본 유닛, 없으면 내 가장 왼쪽 유닛, 내 필드가 비면 라이프
    const ti = p.slots[j] ? j : left;
    const atk = unitStats(s, u, ti >= 0 ? ti : j).atk + 3;
    let ok: boolean;
    if (ti < 0) ok = p.life - atk >= 8;
    else {
      const mine = p.slots[ti]!;
      const mc = (getDef(mine.defId) as UnitDef).cost;
      // 내어줄 만한 유닛: 값싼 유닛(1~2코스트), 또는 오버클럭 없이도 이 상대에게 한 번에 쓰러질 유닛
      const doomed = unitHp(s, mine) <= Math.max(0, atk - 3 - unitStats(s, mine, ti).def);
      ok = mc <= 2 || doomed || mc + 2 <= c;
    }
    if (ok && c > bc) {
      bc = c;
      best = j;
    }
  });
  return best;
}

/** 오버클럭이 이번 턴 결투를 바꾸는가 (2026-12-16 만든 사람: 마스터가 오버클럭을 무의미하게 남발한다).
 *  공격 +3으로 상대를 쓰러뜨리는 데 드는 앞면 수가 줄 때만 (이미 한 번에 쓰러뜨리는 상대에게는 헛되다). 상대 필드가 비었으면 라이프 +3이라 쓸모 있다.
 *  방어할 때는 마주 본 상대 유닛에 반격으로. 끝나면 체력 −2를 견뎌야 한다.
 *  ('둘 이하로 줄 때만'으로 좁혔더니 쓸모 있던 오버클럭까지 걸러 실리콘이 덜 이겼다) */
function overclockHelps(s: GameState, side: Side, slot: number): boolean {
  const p = s.players[side];
  const op = s.players[other(side)];
  const u = p.slots[slot];
  if (!u || unitHp(s, u) <= 2) return false;
  const attacking = s.attacker === side;
  const tj = op.slots[slot] ? slot : attacking ? op.slots.findIndex(Boolean) : -1;
  if (tj < 0) return attacking;
  const t = op.slots[tj]!;
  const atk = unitStats(s, u, tj).atk;
  const def = unitStats(s, t, tj).def;
  const hp = unitHp(s, t);
  const hits = (a: number) => (a - def > 0 ? Math.ceil(hp / (a - def)) : 99);
  return hits(atk + 3) < hits(atk);
}

/** judge: 'rule' 입문·규칙 AI의 어림 / 'search' 기본·마스터 (판을 두어 보고 고르는 AI의 후보 거르기) */
export function spellWorthwhile(s: GameState, side: Side, id: string, judge: 'rule' | 'search' = 'rule'): boolean {
  const p = s.players[side];
  const os = other(side);
  const op = s.players[os];
  const attacking = s.attacker === side;
  const mine = p.slots.filter((x): x is UnitInst => !!x);
  const theirs = op.slots.filter((x): x is UnitInst => !!x);
  const placed = (x: string) => p.tactics.filter((t) => t?.defId === x).length;
  // 결투가 벌어질 수 있나: 양쪽 필드에 유닛이 있을 때. 공격 차례에 상대 필드가 비어 있으면 상대가 뒤에 놓기를 기대하지 않는다
  // (2026-12-03 다시 재 보니 그렇게 놓은 굴절·눈부심·연산 가속이 대부분 헛돌았다)
  const duel = mine.length > 0 && theirs.length > 0;
  // 초신성 폭발 (2026-12-17): 칠 상대 유닛이나 올려 줄 내 유닛이 있을 때. 한 번에 한 장
  if (id.startsWith(BURST)) {
    const { dmg, gift } = burstParts(id);
    if (p.tactics.some((t) => t?.defId.startsWith(BURST))) return false;
    return (dmg > 0 && theirs.length > 0) || (gift > 0 && mine.length > 0);
  }
  switch (id) {
    case 'refraction':
      // 굴절: 내 유닛이 처음 받는 피해를 막는다. 맞을 일이 있어야 한다
      return duel;
    case 'glare':
      // 눈부심: 상대 동전을 지운다. 상대 유닛이 결투해야 하고, 둘을 놓아도 한 번뿐
      return duel && !placed('glare');
    case 'compute_boost':
      // 연산 가속: 상대 유닛 모두 체력 −1, 첫 결투 동전 모두 앞면. 예측 모델을 놓았으면 '모두 앞면'이 지워지니 함께 놓지 않는다
      return theirs.length > 0 && !placed('forecast_model');
    case 'meteor_shower':
      // 유성우 (시즌 1): 별 다섯이 무작위 상대 유닛의 체력을 1씩 깎는다 (방어 무시). 맞아 줄 유닛(코팅 없음)이 상대 필드에 있을 때. 한 번에 한 장
      return !placed('meteor_shower') && theirs.some((u) => !coatedUnit(u));
    case 'orbit_calc':
      // 궤도 계산 (시즌 1): 내 유닛마다 무작위 스탯 +1 (남는다). 유닛이 둘 이상일 때
      return mine.filter((u) => !isMirage(u)).length >= 2;
    case 'forecast_model': {
      // 예측 모델 (시즌 1): 이번 턴 모든 결투에서 양쪽 모두 앞면 하나. 양날이라 상대 필드가 내 필드보다 셀 때만
      // (상대가 몰아쳐 내 유닛을 쓰러뜨리는 턴을 넘긴다). 연산 가속(동전 모두 앞면)과 함께 놓으면 서로 지운다. 한 번에 한 장
      if (!duel || placed('forecast_model') || placed('compute_boost')) return false;
      return fieldPower(s, os) > fieldPower(s, side) * 1.15;
    }
    case 'shooting_star': {
      // 별똥별 (시즌 1 중립): 가장 비싼 상대 유닛(코팅 없는)의 체력 −3. 비용 3 이상이거나 그것으로 쓰러질 때
      const t = theirs.filter((u) => !coatedUnit(u) && !isMirage(u)).sort((a, b) => (getDef(b.defId) as UnitDef).cost - (getDef(a.defId) as UnitDef).cost)[0];
      return !!t && ((getDef(t.defId) as UnitDef).cost >= 3 || unitHp(s, t) <= RULES.shootingDamage);
    }
    case 'dm_dilation': {
      // 사건의 지평선 (2026-12-07): 이번 페이스에는 아무도 싸우지 않는다. 방어할 때만
      if (attacking || placed('dm_dilation') || !theirs.length) return false;
      // 기본·마스터: 이번 전투에서 유닛을 하나 넘게 잃을 것 같을 때만 후보로 (그다음은 두어 보아 고른다. 마스터는 3턴 앞까지 보아 판세에 결정적인지 따진다)
      if (judge === 'search') return haltLoss(s, side) >= 1;
      // 입문: 상대 공격이 내 쪽보다 2 이상 셀 때
      const pow = (xs: UnitInst[], sd: Side) => xs.reduce((n, u) => n + unitStats(s, u, s.players[sd].slots.indexOf(u)).atk, 0);
      return pow(theirs, os) >= pow(mine, side) + 2;
    }
    case 'patch': {
      // 과부하: 모든 유닛이 자기 방어만큼 체력을 잃는다. 상대가 잃는 체력이 내 것보다 많을 때
      const loss = (sd: Side) =>
        s.players[sd].slots.reduce((n, u) => (u && !(sd === os && coatedUnit(u)) ? n + Math.min(Math.max(0, unitStats(s, u, null).def), unitHp(s, u)) : n), 0);
      // 내 쪽이 뒤에 놓는 유닛이나 상대가 먼저 연 전술로 판이 바뀌므로 2 이상 앞설 때만
      return loss(os) >= loss(side) + 2;
    }
    case 'microplastic': {
      // 미세플라스틱: 이번 전투에서 상대 유닛은 싸우는 땅의 잔해마다 방어 −1. 결투는 방어 유닛이 선 땅에서 벌어진다
      if (placed('microplastic') || !mine.length) return false;
      const deb = (j: number) => s.terrains[j].debris > 0;
      // 내가 공격: 상대 유닛이 선 땅. 내가 방어: 상대 유닛이 칠 내 유닛의 땅 (마주 본 내 유닛, 없으면 내 가장 왼쪽 유닛)
      if (attacking) return op.slots.some((u, j) => !!u && deb(j));
      const left = p.slots.findIndex(Boolean);
      return op.slots.some((u, j) => !!u && (p.slots[j] ? deb(j) : left >= 0 && deb(left)));
    }
    case 'mass_production':
      // 대량생산: 찍어낼 빈 칸이 있어야 한다
      return p.slots.some((u) => !u);
    case 'mirage':
      // 신기루 (2026-12-16, 1/1/1): 방어할 때는 내 빈 칸과 마주 본 상대 유닛이 있어야 한다 (그 유닛은 신기루가 없으면 내 가장 왼쪽 유닛이나 라이프를 친다).
      // 공격할 때는 신기루도 1로 치니 내 빈 칸이 둘 이상일 때. 한 장이면 된다
      if (placed('mirage')) return false;
      if (attacking) return p.slots.filter((u) => !u).length >= 2;
      return op.slots.some((u, j) => !!u && !p.slots[j]);
    case 'return_goods': {
      // 반품: 상대가 이번 턴 놓은 카드. 공격 차례에는 상대가 내 뒤에 놓을 것을 기대한다 (코스트와 손 안 카드가 있을 때)
      if (attacking) return op.souls > 0 && op.hand.length > 0;
      const unit = op.slots.filter((u): u is UnitInst => !!u && !u.token && u.placedTurn === s.turn).sort((a, b) => (getDef(b.defId) as UnitDef).cost - (getDef(a.defId) as UnitDef).cost)[0];
      if (unit) return !coatedUnit(unit);
      if (op.slots.some((u) => !!u && u.items.some((c) => c.turn === s.turn && !c.token))) return true;
      return op.sitesPlaced.some((i) => s.terrains[i].site?.owner === os);
    }
    case 'simulation': {
      // 시뮬레이션: 상대가 이번 전투에서 연 전술, 없으면 상대가 마지막으로 연 전술을 복제한다.
      // 2026-12-16 만든 사람: '마스터가 무의미하게 남발한다. 마지막 전술이 나에게 유리한지, 어떤 전술이 예측되는지 생각하지 않는다'.
      // 복제될 전술을 내가 지금 쓴다고 보고 쓸모 있을 때만. 상대가 뒷면으로 놓은 전술은 모르므로(공개 정보만),
      // 상대 덱에 남은 전술 가운데 나에게 쓸모 있는 것이 ⅓ 이상일 때만 (절반으로 하면 쓸모 있던 복제까지 걸러 실리콘이 덜 이겼다)
      if (placed('simulation')) return false;
      const good = (id: string) => id !== 'simulation' && spellWorthwhile(s, side, id, judge);
      const hidden = op.tactics.filter(Boolean).length;
      if (hidden > 0) {
        const left = tacticsLeft(s, os);
        let all = 0;
        let ok = 0;
        for (const [id, n] of left) {
          all += n;
          if (good(id)) ok += n;
        }
        return all > 0 && ok * 3 >= all;
      }
      return !!op.lastTactic && good(op.lastTactic);
    }
    case 'mobilization': {
      // 총동원: 전투가 끝나면 공격 쪽이 한 번 더 친다. 한 번뿐이다.
      // 내가 공격이면 내 유닛이 크게 밀리지 않을 때, 방어면 반격으로 이길 만큼 셀 때만
      if (placed('mobilization') || !mine.length) return false;
      const me = fieldPower(s, side);
      const them = fieldPower(s, os);
      return attacking ? me >= them * 0.8 : theirs.length > 0 && me > them * 1.3;
    }
    case 'hacking': {
      // 해킹: 비용 4 이하인 상대 유닛 중 가장 비싼 것을 빼앗는다. 그것이 코팅돼 있으면 헛돈다
      const score = (u: UnitInst) => (getDef(u.defId) as UnitDef).cost * 100 + statSum(getDef(u.defId) as UnitDef);
      const t = theirs.filter((u) => (getDef(u.defId) as UnitDef).cost <= 4).sort((a, b) => score(b) - score(a))[0];
      return !!t && !coatedUnit(t);
    }
    case 'demolition':
      return s.terrains.filter((t) => t.site && t.site.owner === os).length > placed('demolition');
    case 'blast_furnace':
      // 용광로: 손에 장비가 2장 이상 (용광로마다)
      return p.hand.filter(isGearCard).length >= 2 * (placed('blast_furnace') + 1);
    case 'quenching':
      // 담금질: 손에 유닛이 있을 때
      return p.hand.some((c) => getDef(c.defId).kind === 'unit');
    case 'crack_mending':
      return mine.some((u) => !!(getDef(u.defId) as UnitDef).shatter);
    default:
      return true;
  }
}

/** 마스터 AI의 강화 후보 거르기 (2026-12-03): 둘 수 있는 수 가운데 뻔히 헛된 것만 뺀다 (대상 고르기는 마스터가 두어 보고 정한다) */
export function itemSane(s: GameState, side: Side, id: string, slot: number, enemy = false): boolean {
  const p = s.players[side];
  // 오버클럭을 상대 유닛에: 턴 끝 체력 −2로 쓰러질 때만. 내 공격 턴에는 그 유닛이 싸우지 않을 때, 방어 턴에는 비용 3 이상인 상대를
  // 값싼 내 유닛이나 버틸 만한 라이프와 맞바꿀 때 (규칙 AI의 overclockKill과 같은 조건, 2026-12-16)
  if (enemy) return id === 'overclock' && overclockKill(s, side) === slot;
  const u = p.slots[slot];
  if (!u || ENEMY_ITEMS.has(id)) return true;
  const d = getDef(u.defId) as UnitDef;
  switch (id) {
    case 'overclock':
      // 오버클럭: 이번 턴 공격 +3, 끝나면 체력 −2. +3이 이번 턴 결투를 바꿀 때만 (2026-12-16)
      return overclockHelps(s, side, slot);
    case 'molding':
      // 성형: 공격과 지금 체력을 맞바꾼다. 공격이 2 이상 오를 때만
      return unitHp(s, u) >= d.atk + u.bonusAtk + 2;
    case 'tempered_glass':
      // 강화유리: 깨지지 않는다. 깨지는 유닛에만
      return !!d.shatter && !u.items.some((i) => itemHas(i.defId, 'rebar') || i.defId === 'tempered_glass');
    case 'reboot':
      return u.dmg - u.bonusAtk - u.bonusDef - u.bonusHp - 2 * u.streak >= 1;
    default:
      return true;
  }
}
/** 지형이 그 칸에서 나에게 주는 이득 (대략) */
function terrainValue(s: GameState, side: Side, id: string, i: number): number {
  const me = s.players[side].slots[i];
  const them = s.players[other(side)].slots[i];
  const d = (u: UnitInst | null) => (u ? (getDef(u.defId) as UnitDef) : null);
  const t = s.terrains[i];
  // 불리함을 받지 않는 범주 (2026-12-02 지형 개편). 상대가 불리함을 받고 내가 안 받으면 이득
  const free: Record<string, string> = { hill: '비행', sandbank: '코드', riverside: '인형', ruins: '기계' };
  const hurt = (u: UnitInst | null, known: boolean) => (u && known && !d(u)!.tags.includes(free[id]) ? 1 : 0);
  switch (id) {
    case 'hill':
    case 'sandbank':
    case 'riverside':
      return hurt(them, !!them?.revealed) - hurt(me, true);
    case 'forest':
      return (d(me)?.tags.includes('괴수') ? 1.2 : 0) - (them?.revealed && d(them)?.tags.includes('괴수') ? 1.2 : 0) + 0.1; // 숨은 유닛(투명·위장)은 모른다
    case 'ruins':
      return hurt(them, !!them?.revealed) - hurt(me, true);
    case 'vacant_lot':
      return t.controller === side ? 0.9 : 0.2;
    default:
      return 0;
  }
}
