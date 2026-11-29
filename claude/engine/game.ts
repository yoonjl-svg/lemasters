// 규칙 엔진의 핵심. 상태 + 행동 → 새 상태 + 사건 목록.
// 입력 상태는 바꾸지 않는다. 운(주사위·동전·섞기)은 상태 안의 시드로 굴린다.
import { getDef, getDeck } from './cards';
import type {
  Action,
  CardInst,
  GameEvent,
  GameState,
  ItemDef,
  Keyword,
  PlayerState,
  Side,
  SpellDef,
  StepResult,
  TerrainDef,
  UnitDef,
  UnitInst,
  UnitRef,
} from './types';

export const RULES = {
  slots: 5,
  terrains: 5,
  startLife: 20,
  startHand: 5,
  baseIncome: 3,
  soulCap: 12,
  handCap: 10,
  maxExchanges: 3,
  fatigueDamage: 2,
  maxTurns: 60,
};

// ── 운 ──
function rand(s: GameState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const die = (s: GameState) => 1 + Math.floor(rand(s) * 6);

function shuffle<T>(s: GameState, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

// ── 사건 기록 ──
interface Ctx {
  s: GameState;
  events: GameEvent[];
  frames: GameState[];
}
function emit(ctx: Ctx, ev: GameEvent): void {
  ctx.events.push(ev);
  ctx.frames.push(structuredClone(ctx.s));
}

// ── 조회 도우미 ──
export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const unitDef = (u: { defId: string }) => getDef(u.defId) as UnitDef;
const hasKw = (u: UnitInst, k: Keyword) => unitDef(u).keywords.includes(k);
export function maxHp(u: UnitInst): number {
  return unitDef(u).hp + u.items.reduce((n, it) => n + ((getDef(it.defId) as ItemDef).hp ?? 0), 0);
}
export function controlledCount(s: GameState, side: Side): number {
  return s.terrains.filter((t) => t.controller === side).length;
}

export interface Stats {
  atk: number;
  def: number;
  coins: number;
}

/** 장비·지형·임시 효과를 모두 더한 능력치 */
export function unitStats(
  u: UnitInst,
  terrainId: string | null,
  opts: { disarmed?: boolean; buff?: Partial<Stats> } = {},
): Stats {
  const d = unitDef(u);
  let atk = d.atk;
  let def = d.def;
  let coins = d.coins;
  const itemsActive = !opts.disarmed;
  if (itemsActive) {
    for (const it of u.items) {
      const idef = getDef(it.defId) as ItemDef;
      atk += idef.atk ?? 0;
      def += idef.def ?? 0;
      coins += idef.coins ?? 0;
    }
    if (d.keywords.includes('장비친화')) atk += u.items.length;
  }
  if (terrainId) {
    const t = getDef(terrainId) as TerrainDef;
    for (const m of t.mods) {
      if (m.races && !m.races.includes(d.race)) continue;
      if (m.equipped && !(itemsActive && u.items.length > 0)) continue;
      if (m.nonFlying && d.keywords.includes('비행')) continue;
      atk += m.atk ?? 0;
      def += m.def ?? 0;
      coins += m.coins ?? 0;
    }
  }
  atk += opts.buff?.atk ?? 0;
  def += opts.buff?.def ?? 0;
  coins += opts.buff?.coins ?? 0;
  return { atk: Math.max(0, atk), def: Math.max(0, def), coins: Math.min(6, Math.max(0, coins)) };
}

// ── 게임 시작 ──
export function createGame(deckIds: [string, string], seed: number): StepResult {
  const s: GameState = {
    rng: seed | 0,
    nextUid: 1,
    turn: 0,
    attacker: 0,
    preparing: 0,
    phase: 'prep',
    winner: null,
    players: [null, null] as unknown as [PlayerState, PlayerState],
    terrains: Array.from({ length: RULES.terrains }, () => ({ defId: 'plain', controller: null })),
  };
  for (const side of [0, 1] as Side[]) {
    const deck: CardInst[] = [];
    for (const [defId, n] of getDeck(deckIds[side]).cards) {
      for (let i = 0; i < n; i++) deck.push({ uid: s.nextUid++, defId });
    }
    shuffle(s, deck);
    s.players[side] = {
      deckId: deckIds[side],
      life: RULES.startLife,
      souls: 0,
      deck,
      hand: [],
      discard: [],
      slots: Array.from({ length: RULES.slots }, () => null),
    };
  }
  const ctx: Ctx = { s, events: [], frames: [] };

  // 주사위로 공수를 정한다. 같으면 다시 굴린다.
  const rolls: [number, number][] = [];
  for (;;) {
    const r: [number, number] = [die(s), die(s)];
    rolls.push(r);
    if (r[0] !== r[1]) {
      s.attacker = r[0] > r[1] ? 0 : 1;
      break;
    }
  }
  emit(ctx, { t: 'dice', rolls, attacker: s.attacker });

  for (const side of [0, 1] as Side[]) {
    for (let i = 0; i < RULES.startHand; i++) drawCard(ctx, side, false);
  }
  startTurn(ctx, true);
  return { state: s, events: ctx.events, frames: ctx.frames };
}

function drawCard(ctx: Ctx, side: Side, announce: boolean): void {
  const p = ctx.s.players[side];
  const c = p.deck.shift();
  if (!c) {
    p.life -= RULES.fatigueDamage;
    emit(ctx, { t: 'fatigue', side, damage: RULES.fatigueDamage, life: p.life });
    return;
  }
  if (p.hand.length >= RULES.handCap) p.discard.push(c);
  else p.hand.push(c);
  if (announce) emit(ctx, { t: 'draw', side, defId: c.defId });
}

function startTurn(ctx: Ctx, first: boolean): void {
  const s = ctx.s;
  s.turn += 1;
  if (!first) s.attacker = other(s.attacker);
  emit(ctx, { t: 'turnStart', turn: s.turn, attacker: s.attacker });
  for (const side of [s.attacker, other(s.attacker)]) {
    const p = s.players[side];
    const amount = RULES.baseIncome + controlledCount(s, side);
    p.souls = Math.min(RULES.soulCap, p.souls + amount);
    emit(ctx, { t: 'income', side, amount, souls: p.souls });
  }
  for (const side of [s.attacker, other(s.attacker)]) drawCard(ctx, side, true);
  if (checkGameOver(ctx)) return;
  s.preparing = s.attacker;
  emit(ctx, { t: 'prepTurn', side: s.attacker });
}

// ── 행동 검사 ──
/** 할 수 없는 행동이면 이유를, 할 수 있으면 null을 돌려준다 */
export function checkAction(s: GameState, side: Side, a: Action): string | null {
  if (s.phase !== 'prep') return '게임이 끝났다';
  if (s.preparing !== side) return '지금은 상대가 준비할 차례다';
  if (a.type === 'ready') return null;
  const p = s.players[side];
  const card = p.hand.find((c) => c.uid === a.card);
  if (!card) return '손에 없는 카드다';
  const def = getDef(card.defId);
  if (def.cost > p.souls) return '소울이 모자란다';
  switch (a.type) {
    case 'summon':
      if (def.kind !== 'unit') return '유닛 카드가 아니다';
      if (!(a.slot >= 0 && a.slot < RULES.slots)) return '잘못된 칸';
      if (p.slots[a.slot]) return '빈 칸이 아니다';
      return null;
    case 'equip':
      if (def.kind !== 'item') return '장비 카드가 아니다';
      if (!p.slots[a.slot]) return '내 유닛에만 장착할 수 있다';
      return null;
    case 'spell': {
      if (def.kind !== 'spell') return '마법 카드가 아니다';
      const u = p.slots[a.slot];
      if (!u) return '내 유닛에만 붙일 수 있다';
      if (u.spell) return '이미 마법이 붙어 있다';
      return null;
    }
    case 'terrain': {
      if (def.kind !== 'terrain') return '지형 카드가 아니다';
      const t = s.terrains[a.index];
      if (!t) return '잘못된 지형 칸';
      if (t.controller !== null && t.controller !== side) return '상대가 장악한 땅은 덮어쓸 수 없다';
      if (t.defId === def.id) return '이미 같은 지형이다';
      return null;
    }
  }
}

export function applyAction(state: GameState, side: Side, a: Action): StepResult {
  const err = checkAction(state, side, a);
  if (err) throw new Error(err);
  const s = structuredClone(state);
  const ctx: Ctx = { s, events: [], frames: [] };
  const p = s.players[side];

  if (a.type === 'ready') {
    if (s.preparing === s.attacker) {
      s.preparing = other(s.attacker);
      emit(ctx, { t: 'prepTurn', side: s.preparing });
    } else {
      resolveBattle(ctx);
      if (!checkGameOver(ctx)) {
        endTurn(ctx);
        startTurn(ctx, false);
      }
    }
    return { state: s, events: ctx.events, frames: ctx.frames };
  }

  const idx = p.hand.findIndex((c) => c.uid === a.card);
  const card = p.hand.splice(idx, 1)[0];
  const def = getDef(card.defId);
  p.souls -= def.cost;

  switch (a.type) {
    case 'summon':
      p.slots[a.slot] = { uid: card.uid, defId: card.defId, owner: side, hp: (def as UnitDef).hp, items: [], spell: null, revealed: false };
      emit(ctx, { t: 'placed', side, kind: 'unit', target: a.slot, defId: card.defId });
      break;
    case 'equip': {
      const u = p.slots[a.slot]!;
      u.items.push(card);
      u.hp += (def as ItemDef).hp ?? 0;
      emit(ctx, { t: 'placed', side, kind: 'item', target: a.slot, defId: card.defId });
      break;
    }
    case 'spell':
      p.slots[a.slot]!.spell = card;
      emit(ctx, { t: 'placed', side, kind: 'spell', target: a.slot, defId: card.defId });
      break;
    case 'terrain':
      s.terrains[a.index].defId = card.defId;
      p.discard.push(card);
      emit(ctx, { t: 'placed', side, kind: 'terrain', target: a.index, defId: card.defId });
      break;
  }
  return { state: s, events: ctx.events, frames: ctx.frames };
}

// ── 전투: 연전 ──
interface DuelSide {
  ref: UnitRef;
  u: UnitInst;
  buff: Stats;
  shield: boolean;
  disarmed: boolean;
  coinAtk: number;
}

function killUnit(ctx: Ctx, ref: UnitRef): void {
  const p = ctx.s.players[ref.side];
  const u = p.slots[ref.slot];
  if (!u) return;
  p.slots[ref.slot] = null;
  p.discard.push({ uid: u.uid, defId: u.defId }, ...u.items);
  if (u.spell) p.discard.push(u.spell);
  emit(ctx, { t: 'death', ref, defId: u.defId });
}

function resolveBattle(ctx: Ctx): void {
  const s = ctx.s;
  const att = s.attacker;
  const dfd = other(att);
  emit(ctx, { t: 'battleStart' });

  const queue = (side: Side) =>
    s.players[side].slots.map((u, slot) => (u ? slot : -1)).filter((x) => x >= 0);
  const qa = queue(att);
  const qd = queue(dfd);
  let ca: number | undefined = qa.shift();
  let cd: number | undefined = qd.shift();

  for (let ti = 0; ti < RULES.terrains; ti++) {
    if (ca === undefined && cd === undefined) break;
    if (ca !== undefined && cd !== undefined) {
      const result = duel(ctx, { side: att, slot: ca }, { side: dfd, slot: cd }, ti);
      if (result === 'att') {
        capture(ctx, ti, att);
        cd = qd.shift();
      } else if (result === 'dfd') {
        capture(ctx, ti, dfd);
        ca = qa.shift();
      } else if (result === 'both') {
        ca = qa.shift();
        cd = qd.shift();
      } else {
        // 무승부: 둘 다 물러나고 다음 유닛이 나온다
        ca = qa.shift();
        cd = qd.shift();
      }
      continue;
    }
    // 한쪽 유닛이 바닥났다: 남은 쪽이 나머지 땅을 휩쓴다
    const sweeper: Side = ca !== undefined ? att : dfd;
    emit(ctx, { t: 'sweep', side: sweeper, from: ti });
    for (let k = ti; k < RULES.terrains; k++) capture(ctx, k, sweeper);
    if (sweeper === att && ca !== undefined) {
      const u = s.players[att].slots[ca]!;
      const dmg = unitStats(u, null).atk + (hasKw(u, '관통') ? 2 : 0);
      s.players[dfd].life -= dmg;
      emit(ctx, { t: 'breakthrough', ref: { side: att, slot: ca }, damage: dmg, life: s.players[dfd].life });
    }
    break;
  }
  emit(ctx, { t: 'battleEnd' });
}

function capture(ctx: Ctx, index: number, side: Side): void {
  const t = ctx.s.terrains[index];
  if (t.controller === side) return;
  t.controller = side;
  emit(ctx, { t: 'capture', index, side });
}

type DuelResult = 'att' | 'dfd' | 'both' | 'draw';

function duel(ctx: Ctx, aRef: UnitRef, dRef: UnitRef, ti: number): DuelResult {
  const s = ctx.s;
  const terrainId = s.terrains[ti].defId;
  emit(ctx, { t: 'duelStart', index: ti, terrain: terrainId, att: aRef, dfd: dRef });

  const mk = (ref: UnitRef): DuelSide => ({
    ref,
    u: s.players[ref.side].slots[ref.slot]!,
    buff: { atk: 0, def: 0, coins: 0 },
    shield: false,
    disarmed: false,
    coinAtk: 0,
  });
  const A = mk(aRef);
  const D = mk(dRef);
  const pairs: [DuelSide, DuelSide][] = [
    [A, D],
    [D, A],
  ]; // 같은 순간의 효과는 공격자 먼저

  for (const f of [A, D]) {
    if (!f.u.revealed) {
      f.u.revealed = true;
      emit(ctx, { t: 'reveal', ref: f.ref, defId: f.u.defId });
    }
  }

  // 결투 시작 능력
  for (const [me, opp] of pairs) {
    if (hasKw(me.u, '무장해제') && opp.u.items.length) {
      opp.disarmed = true;
      emit(ctx, { t: 'ability', ref: me.ref, keyword: '무장해제', text: '상대 장비의 효과가 사라졌다' });
    }
    if (hasKw(me.u, '강탈') && opp.u.items.length) {
      const score = (c: CardInst) => {
        const d = getDef(c.defId) as ItemDef;
        return (d.atk ?? 0) * 2 + (d.def ?? 0) * 2 + (d.hp ?? 0) + (d.coins ?? 0);
      };
      let best = 0;
      opp.u.items.forEach((c, i) => {
        if (score(c) > score(opp.u.items[best])) best = i;
      });
      const item = opp.u.items.splice(best, 1)[0];
      const idef = getDef(item.defId) as ItemDef;
      if (idef.hp) opp.u.hp = Math.min(opp.u.hp, maxHp(opp.u));
      me.u.items.push(item);
      if (idef.hp) me.u.hp += idef.hp;
      emit(ctx, { t: 'steal', ref: me.ref, from: opp.ref, itemDefId: item.defId });
      if (opp.u.hp <= 0) opp.u.hp = 1;
    }
  }

  // 붙여 둔 마법이 열린다
  for (const [me, opp] of pairs) {
    const sp = me.u.spell;
    if (!sp) continue;
    me.u.spell = null;
    s.players[me.ref.side].discard.push(sp);
    const sd = getDef(sp.defId) as SpellDef;
    emit(ctx, { t: 'spell', ref: me.ref, defId: sp.defId });
    const e = sd.effect;
    if (e.type === 'buff') {
      me.buff.atk += e.atk ?? 0;
      me.buff.def += e.def ?? 0;
      me.buff.coins += e.coins ?? 0;
    } else if (e.type === 'shield') {
      me.shield = true;
    } else if (e.type === 'strike') {
      opp.u.hp -= e.damage;
      emit(ctx, { t: 'hit', from: null, to: opp.ref, damage: e.damage, hp: opp.u.hp, shattered: false });
    } else if (e.type === 'burnItems') {
      const n = opp.u.items.length;
      if (n) {
        s.players[opp.ref.side].discard.push(...opp.u.items);
        opp.u.items = [];
        opp.u.hp = Math.min(opp.u.hp, maxHp(opp.u));
      }
      emit(ctx, { t: 'burn', ref: opp.ref, count: n });
    }
  }

  const finish = (): DuelResult | null => {
    const aDead = A.u.hp <= 0;
    const dDead = D.u.hp <= 0;
    if (!aDead && !dDead) return null;
    if (aDead) killUnit(ctx, A.ref);
    if (dDead) killUnit(ctx, D.ref);
    const res: DuelResult = aDead && dDead ? 'both' : aDead ? 'dfd' : 'att';
    const winner = res === 'att' ? A : res === 'dfd' ? D : null;
    if (winner && hasKw(winner.u, '재생')) heal(ctx, winner, 3);
    emit(ctx, { t: 'duelEnd', index: ti, winner: res === 'att' ? aRef.side : res === 'dfd' ? dRef.side : null });
    return res;
  };

  let r = finish();
  if (r) return r;

  // 동전
  for (const f of [A, D]) {
    const st = unitStats(f.u, terrainId, { disarmed: f.disarmed, buff: f.buff });
    const flips = Array.from({ length: st.coins }, () => rand(s) < 0.5);
    f.coinAtk = flips.filter(Boolean).length;
    if (flips.length) emit(ctx, { t: 'coins', ref: f.ref, flips });
  }

  const statsOf = (f: DuelSide) => {
    const st = unitStats(f.u, terrainId, { disarmed: f.disarmed, buff: f.buff });
    return { ...st, atk: st.atk + f.coinAtk };
  };

  for (let ex = 1; ex <= RULES.maxExchanges; ex++) {
    const sa = statsOf(A);
    const sd = statsOf(D);
    let toD = Math.max(1, sa.atk - sd.def);
    let toA = Math.max(1, sd.atk - sa.def);
    if (ex === 1 && D.shield) toD = 0;
    if (ex === 1 && A.shield) toA = 0;
    const aFirst = hasKw(A.u, '선제');
    const dFirst = hasKw(D.u, '선제');
    if (ex === 1 && aFirst !== dFirst) {
      const [first, second, d1, d2] = aFirst ? [A, D, toD, toA] : [D, A, toA, toD];
      hit(ctx, first, second, d1);
      if (second.u.hp > 0) hit(ctx, second, first, d2);
    } else {
      hit(ctx, A, D, toD);
      hit(ctx, D, A, toA);
    }
    r = finish();
    if (r) return r;
  }
  emit(ctx, { t: 'duelEnd', index: ti, winner: null });
  return 'draw';
}

function hit(ctx: Ctx, from: DuelSide, to: DuelSide, damage: number): void {
  to.u.hp -= damage;
  let shattered = false;
  const td = unitDef(to.u);
  if (td.keywords.includes('깨짐') && td.shatter && damage >= td.shatter && to.u.hp > 0) {
    to.u.hp = 0;
    shattered = true;
  }
  emit(ctx, { t: 'hit', from: from.ref, to: to.ref, damage, hp: to.u.hp, shattered });
  if (damage > 0 && hasKw(from.u, '흡혈') && from.u.hp > 0) heal(ctx, from, damage);
}

function heal(ctx: Ctx, f: DuelSide, amount: number): void {
  const cap = maxHp(f.u);
  const real = Math.min(amount, cap - f.u.hp);
  if (real <= 0) return;
  f.u.hp += real;
  emit(ctx, { t: 'heal', ref: f.ref, amount: real, hp: f.u.hp });
}

function endTurn(ctx: Ctx): void {
  // 살아남은 유닛은 턴이 끝나면 체력을 회복한다 (판타지 마스터즈 방식)
  for (const p of ctx.s.players) {
    for (const u of p.slots) if (u) u.hp = maxHp(u);
  }
}

function checkGameOver(ctx: Ctx): boolean {
  const s = ctx.s;
  const [a, b] = s.players;
  let winner: Side | null = null;
  if (a.life <= 0 && b.life <= 0) winner = s.attacker;
  else if (a.life <= 0) winner = 1;
  else if (b.life <= 0) winner = 0;
  else if (s.turn > RULES.maxTurns) {
    winner = a.life !== b.life ? (a.life > b.life ? 0 : 1) : controlledCount(s, 0) >= controlledCount(s, 1) ? 0 : 1;
  }
  if (winner === null) return false;
  s.phase = 'over';
  s.winner = winner;
  emit(ctx, { t: 'gameOver', winner });
  return true;
}
