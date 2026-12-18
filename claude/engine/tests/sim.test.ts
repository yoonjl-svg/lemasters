import { describe, expect, it } from 'vitest';
import {
  DECKS,
  RULES,
  SIM,
  applyAction,
  cardCost,
  checkAction,
  chooseAction,
  chooseLight,
  chooseMaster,
  createGame,
  getDef,
  getView,
  maxHp,
  siteCount,
  unitStats,
  type GameState,
  type Side,
  type UnitDef,
  type UnitInst,
} from '../index';
import { DEPTH, FEATURES, chooseAt, evaluate, features, think } from '../brain';
import { CHARACTERS } from '../characters';

const SEEDS = 20;

function playOut(deckA: string, deckB: string, seed: number) {
  let { state } = createGame([deckA, deckB], seed, { bonus: seed % 2 === 0 });
  let steps = 0;
  let duels = 0;
  let lifeHits = 0;
  while (state.phase === 'prep') {
    const side = state.preparing;
    const action = chooseAction(state, side);
    const res = applyAction(state, side, action);
    duels += res.events.filter((e) => e.t === 'duelStart').length;
    lifeHits += res.events.filter((e) => e.t === 'lifeHit').length;
    for (const f of res.frames) checkInvariants(f);
    state = res.state;
    if (++steps > 5000) throw new Error('끝나지 않는 게임');
  }
  return { state, duels, lifeHits };
}

function checkInvariants(s: GameState) {
  for (const p of s.players) {
    expect(p.souls).toBeGreaterThanOrEqual(0);
    expect(p.souls).toBeLessThanOrEqual(RULES.soulCap);
    expect(p.hand.length).toBeLessThanOrEqual(RULES.handCap);
    expect(p.slots.length).toBe(RULES.slots);
    for (const u of p.slots) if (u) expect(u.dmg).toBeGreaterThanOrEqual(0);
  }
  for (const t of s.terrains) expect(t.debris).toBeGreaterThanOrEqual(0);
  expect(s.terrains.length).toBe(RULES.terrains);
}

describe('규칙 엔진', () => {
  it('같은 시드면 같은 게임이 나온다', () => {
    const a = playOut('steel', 'plastic', 42).state;
    const b = playOut('steel', 'plastic', 42).state;
    expect(a).toEqual(b);
  });

  it('입력 상태를 바꾸지 않는다', () => {
    const { state } = createGame(['glass', 'silicon'], 7);
    const before = structuredClone(state);
    applyAction(state, state.preparing, chooseAction(state, state.preparing));
    expect(state).toEqual(before);
  });

  it('차례가 아닌 쪽의 행동은 거절한다', () => {
    const { state } = createGame(['steel', 'glass'], 3);
    const waiting = (state.preparing === 0 ? 1 : 0) as Side;
    expect(checkAction(state, waiting, { type: 'ready' })).not.toBeNull();
  });

  it('유닛은 놓는 순간 상대에게 보이고, 전술 카드는 보이지 않는다', () => {
    // 첫 준비에서 유닛을 내는 판을 고른다 (덱 구성이 바뀌어도 시험이 흔들리지 않게)
    let state = createGame(['steel', 'glass'], 11).state;
    let side = state.preparing;
    for (let seed = 11; seed < 60; seed++) {
      state = createGame(['steel', 'glass'], seed).state;
      side = state.preparing;
      for (let i = 0; i < 20; i++) {
        const a = chooseAction(state, side);
        if (a.type === 'ready') break;
        state = applyAction(state, side, a).state;
      }
      if (state.players[side].slots.some(Boolean)) break;
    }
    const oppView = getView(state, side === 0 ? 1 : 0);
    const mine = state.players[side].slots;
    expect(mine.some(Boolean)).toBe(true);
    oppView.players[side].slots.forEach((u, i) => {
      if (!u) return;
      if (!mine[i]!.revealed) return; // 투명·위장
      expect(u.hidden).toBe(false);
      expect(u.defId).toBe(mine[i]!.defId);
    });
    // 전술 칸은 뒷면만 보인다
    state.players[side].tactics.forEach((c, i) => {
      const t = oppView.players[side].tactics[i];
      if (c) expect(t).toEqual({ defId: null });
      else expect(t).toBeNull();
    });
    expect(oppView.players[side].hand).toBeNull();
  });

  it('덱은 34장이고 지형 카드가 없다. 보너스를 켜면 1장이 더 들어간다', () => {
    // 2026-12-03 만든 사람: 지형 카드 6장을 빼고 1코스트 유닛 +1, 1코스트 전술·강화 하나 +1 → 네 덱 모두 34장
    const size = (_id: string) => 34;
    for (const d of DECKS) {
      expect(d.cards.reduce((n, [, c]) => n + c, 0)).toBe(size(d.id));
      for (const [id] of d.cards) expect(getDef(id).kind).not.toBe('terrain');
    }
    const { state } = createGame(['glass', 'steel'], 5, { bonus: true });
    for (const p of state.players) {
      expect(p.bonus).not.toBeNull();
      expect(getDef(p.bonus!).kind).not.toBe('terrain');
      expect(p.deck.length + p.hand.length + p.discard.length).toBe(size(p.deckId) + 1);
    }
  });

  it('반품은 상대가 이번 턴 놓은 카드를 찾아 손으로 되돌린다', () => {
    let seen = 0;
    for (let k = 0; k < 120 && seen < 5; k++) {
      let { state } = createGame(['plastic', 'steel'], 555 + k);
      while (state.phase === 'prep') {
        const side = state.preparing;
        const r = applyAction(state, side, chooseAction(state, side));
        r.events.forEach((e, i) => {
          if (e.t !== 'spell' || e.defId !== 'return_goods') return;
          seen++;
          const next = r.events.slice(i + 1).find((x) => x.t === 'bounce' || (x.t === 'ability' && x.text.includes('되돌릴 것이 없다')));
          expect(next).toBeDefined();
          if (next?.t === 'bounce') {
            const owner = r.state.players[next.side];
            const back = [...owner.hand, ...owner.discard].some((c) => c.defId === (next.kind === 'unit' ? (getDef(next.defId).kind === 'unit' ? c.defId : '') : next.defId));
            expect(back || next.kind === 'unit').toBe(true);
          }
        });
        state = r.state;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('덱 섞기: 손 안의 카드를 덱에 돌려보내 섞고 라이프를 1 잃은 뒤 손 안의 카드를 다시 채운다 (한 턴에 한 번, 2026-12-13)', () => {
    let { state } = createGame(['glass', 'steel'], 9);
    const side = state.preparing;
    // 손 안의 카드를 줄여 둔다
    for (let i = 0; i < 3; i++) {
      const a = chooseAction(state, side, { noShuffle: true });
      if (a.type === 'ready') break;
      state = applyAction(state, side, a).state;
    }
    const p0 = state.players[side];
    const total = p0.deck.length + p0.hand.length;
    const r = applyAction(state, side, { type: 'shuffle' });
    const p1 = r.state.players[side];
    expect(p1.hand.length).toBe(RULES.shuffleRefill);
    // 2026-12-13 만든 사람: 카드를 버리지 않고 라이프를 1 잃는다
    expect(p1.discard.length).toBe(p0.discard.length);
    expect(p1.deck.length + p1.hand.length).toBe(total);
    expect(p1.life).toBe(p0.life - 1);
    const ev = r.events.find((e) => e.t === 'shuffle');
    expect(ev && ev.t === 'shuffle' && ev.returned).toBe(p0.hand.length);
    expect(ev && ev.t === 'shuffle' && ev.lifeCost).toBe(1);
    expect(checkAction(r.state, side, { type: 'shuffle' })).not.toBeNull();
    // 라이프가 1이면 섞을 수 없다 (섞다가 지지 않게)
    const low = structuredClone(state);
    low.players[side].life = 1;
    expect(checkAction(low, side, { type: 'shuffle' })).toMatch(/라이프/);
  });

  it('모든 덱 조합으로 AI끼리 끝까지 둔다', () => {
    const ids = DECKS.map((d) => d.id);
    const wins: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
    const games: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
    let totalTurns = 0;
    let totalDuels = 0;
    let totalLife = 0;
    let n = 0;
    let firstWins = 0;
    const lines: string[] = [];
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) continue;
        let aw = 0;
        for (let seed = 1; seed <= SEEDS; seed++) {
          const { state, duels, lifeHits } = playOut(a, b, seed * 7919 + a.length * 31 + b.length);
          const w = state.winner!;
          if (w === 0) aw++;
          wins[w === 0 ? a : b]++;
          games[a]++;
          games[b]++;
          totalTurns += state.turn;
          totalDuels += duels;
          totalLife += lifeHits;
          n++;
          // 1턴 공격자(주사위 승자)가 이겼는가: 짝수 턴에 끝나면 공수 한 번 더 바뀐 상태
          const firstAttacker = state.turn % 2 === 1 ? state.attacker : (state.attacker === 0 ? 1 : 0);
          if (w === firstAttacker) firstWins++;
        }
        lines.push(`${a} vs ${b}: ${aw}/${SEEDS}`);
      }
    }
    const summary = [
      ...lines,
      '— 덱별 승률 —',
      ...ids.map((i) => `${i}: ${((wins[i] / games[i]) * 100).toFixed(0)}%`),
      `평균 턴 수: ${(totalTurns / n).toFixed(1)}`,
      `턴당 결투 수: ${(totalDuels / totalTurns).toFixed(2)}`,
      `게임당 라이프 공격 수: ${(totalLife / n).toFixed(1)}`,
      `선공 승률: ${((firstWins / n) * 100).toFixed(0)}%`,
    ].join('\n');
    console.log(summary);
    expect(n).toBe(ids.length * (ids.length - 1) * SEEDS);
  }, 300_000);

  it('마스터·기본 AI는 늘 둘 수 있는 수를 고르고, 시뮬레이션 손잡이를 되돌려 둔다', () => {
    for (const [a, b] of [['silicon', 'steel'], ['plastic', 'glass']] as [string, string][]) {
      let s = createGame([a, b], 11).state;
      for (let n = 0; s.phase === 'prep' && n < 60; n++) {
        const side = s.preparing;
        const act = side === 0 ? chooseMaster(s, side, { budget: 24 }) : chooseLight(s, side, { budget: 12 });
        expect(checkAction(s, side, act)).toBeNull();
        expect(SIM.frames).toBe(true);
        expect(SIM.inPlace).toBe(false);
        s = applyAction(s, side, act).state;
      }
    }
  }, 120_000);

  it('강화는 유닛 하나에 하나만 붙고, 착색은 상대 유닛에 붙었다가 바른 사람의 매립지로 간다', () => {
    const ids = DECKS.map((d) => d.id);
    let stained = 0;
    for (const a of ids)
      for (const b of ids)
        for (let k = 0; k < 6; k++) {
          let s = createGame([a, b], 900 + k * 17).state;
          for (let n = 0; s.phase === 'prep' && n < 4000; n++) {
            const side = s.preparing;
            const res = applyAction(s, side, chooseAction(s, side));
            s = res.state;
            for (const p of s.players) for (const u of p.slots) if (u) expect(u.items.length).toBeLessThanOrEqual(1);
            for (const e of res.events) if (e.t === 'placed' && e.kind === 'item' && e.defId === 'staining') stained++;
          }
          // 착색 카드는 늘 유리 덱 쪽에만 있다 (상대 매립지·손·덱으로 가지 않는다)
          s.players.forEach((p) => {
            const mine = p.deckId === 'glass';
            for (const c of [...p.discard, ...p.hand, ...p.deck]) if (c.defId === 'staining') expect(mine).toBe(true);
          });
        }
    expect(stained).toBeGreaterThan(0);
  }, 120_000);

  it('서버 파수꾼이 필드에 있는 동안 상대 코스트가 매 턴 1 줄고, 반도체 공장은 내 공격 턴마다 실리콘 전술·강화 중 무작위 1장을 준다 (2026-12-18)', () => {
    let s = createGame(['silicon', 'glass'], 21).state;
    // 실리콘 쪽이 준비할 차례가 될 때까지
    while (s.players[s.preparing].deckId !== 'silicon') s = applyAction(s, s.preparing, { type: 'ready' }).state;
    const me = s.preparing;
    const op = me === 0 ? 1 : 0;
    s.players[me].souls = 12;
    s.players[me].hand.push({ uid: 99001, defId: 'server_sentinel' });
    const slot = s.players[me].slots.findIndex((u) => !u);
    s = applyAction(s, me, { type: 'summon', card: 99001, slot }).state;
    // 반도체 공장을 내 땅에 세워 둔다
    s.terrains[0].site = { defId: 'chip_fab', owner: me };
    s.terrains[0].controller = me;
    // 손 안이 가득이면 복제하지 못하므로 손을 비우고 전술 한 장만
    s.players[me].hand = [{ uid: 99002, defId: 'patch' }];
    const turn = s.turn;
    let income: number | null = null;
    let copied = 0;
    while (s.turn === turn && s.phase === 'prep') {
      const res = applyAction(s, s.preparing, { type: 'ready' });
      for (const e of res.events) {
        if (e.t === 'income' && e.side === op) income = e.souls;
        if (e.t === 'site' && e.defId === 'chip_fab') copied++;
      }
      s = res.state;
    }
    if (s.phase === 'prep') {
      expect(income).toBe(Math.max(0, Math.min(Math.ceil(s.turn / 2), RULES.rampCap) - 1));
      // 새 턴에 내가 공격하면 1장, 방어하면 없다
      const mine = s.attacker === me;
      expect(copied).toBe(mine ? 1 : 0);
      const pool = DECKS.find((d) => d.id === 'silicon')!.cards.map(([id]) => id).filter((id) => ['item', 'spell'].includes(getDef(id).kind));
      expect(s.players[me].hand.some((c) => c.token && pool.includes(c.defId))).toBe(mine);
      // 파수꾼이 살아 있으면 그다음 턴에도 깎인다
      const t2 = s.turn;
      let income2: number | null = null;
      while (s.turn === t2 && s.phase === 'prep') {
        const res = applyAction(s, s.preparing, { type: 'ready' });
        for (const e of res.events) if (e.t === 'income' && e.side === op) income2 = e.souls;
        s = res.state;
      }
      if (s.phase === 'prep' && s.players[me].slots.some((u) => u?.defId === 'server_sentinel'))
        expect(income2).toBe(Math.max(0, Math.min(Math.ceil(s.turn / 2), RULES.rampCap) - 1));
    }
  });

  it('첫 턴에는 뽑지 않아 손 안 7장으로 시작하고, 둘째 턴부터 뽑는다', () => {
    let s = createGame(['glass', 'steel'], 5).state;
    expect(s.turn).toBe(1);
    for (const p of s.players) expect(p.hand.length).toBe(RULES.startHand);
    const before = s.players.map((p) => p.hand.length);
    while (s.turn === 1 && s.phase === 'prep') s = applyAction(s, s.preparing, { type: 'ready' }).state;
    if (s.phase === 'prep') s.players.forEach((p, i) => expect(p.hand.length).toBe(before[i] + 1));
  });

  it('전술은 전투 전에 모두 열리고, 전술로 쓰러진 유닛은 짝을 짓기 전에 치운다', () => {
    let s = createGame(['silicon', 'glass'], 33).state;
    // 실리콘이 공격 쪽이 될 때까지
    for (let n = 0; n < 6 && !(s.attacker === s.preparing && s.players[s.preparing].deckId === 'silicon'); n++)
      s = applyAction(s, s.preparing, { type: 'ready' }).state;
    const me = s.preparing;
    const op = me === 0 ? 1 : 0;
    expect(s.players[me].deckId).toBe('silicon');
    for (const p of s.players) p.slots = p.slots.map(() => null);
    s.players[me].souls = 12;
    s.players[me].hand.push({ uid: 91001, defId: 'circuit_hound' }, { uid: 91002, defId: 'compute_boost' });
    s = applyAction(s, me, { type: 'summon', card: 91001, slot: 0 }).state;
    s = applyAction(s, me, { type: 'spell', card: 91002, slot: 0 }).state;
    s = applyAction(s, me, { type: 'ready' }).state;
    // 상대: 체력 1인 유리 나비 하나
    s.players[op].souls = 12;
    s.players[op].hand.push({ uid: 92001, defId: 'glass_butterfly' });
    s = applyAction(s, op, { type: 'summon', card: 92001, slot: 0 }).state;
    const life = s.players[op].life;
    const res = applyAction(s, op, { type: 'ready' });
    const ev = res.events;
    const opened = ev.findIndex((e) => e.t === 'spell' && e.defId === 'compute_boost');
    const died = ev.findIndex((e) => e.t === 'death' && e.ref.side === op);
    const duel = ev.findIndex((e) => e.t === 'duelStart');
    const hit = ev.findIndex((e) => e.t === 'lifeHit');
    expect(opened).toBeGreaterThanOrEqual(0);
    expect(died).toBeGreaterThan(opened);
    expect(duel).toBe(-1);
    expect(hit).toBeGreaterThan(died);
    expect(res.state.players[op].life).toBeLessThan(life);
  });

  it('분리수거는 고른 상대 유닛의 강화를 부수고 그 칸의 땅에 비용만큼 잔해를 쌓는다', () => {
    let s = createGame(['steel', 'plastic'], 41).state;
    // 강철이 먼저 놓고 플라스틱이 응수하는 차례가 될 때까지
    for (let n = 0; n < 8 && !(s.players[s.preparing].deckId === 'steel' && s.attacker === s.preparing); n++)
      s = applyAction(s, s.preparing, { type: 'ready' }).state;
    const op = s.preparing;
    const me: Side = op === 0 ? 1 : 0;
    expect(s.players[op].deckId).toBe('steel');
    for (const p of s.players) p.slots = p.slots.map(() => null);
    for (const t of s.terrains) t.debris = 0;
    // 상대: 망치(1코스트)를 붙인 리벳 병정, 철근(2코스트)을 붙인 철골 방패병
    s.players[op].souls = 20;
    s.players[op].hand.push(
      { uid: 94001, defId: 'rivet_soldier' },
      { uid: 94002, defId: 'hammer' },
      { uid: 94003, defId: 'girder_shieldbearer' },
      { uid: 94004, defId: 'rebar' },
    );
    s = applyAction(s, op, { type: 'summon', card: 94001, slot: 0 }).state;
    s = applyAction(s, op, { type: 'equip', card: 94002, slot: 0 }).state;
    s = applyAction(s, op, { type: 'summon', card: 94003, slot: 2 }).state;
    s = applyAction(s, op, { type: 'equip', card: 94004, slot: 2 }).state;
    s = applyAction(s, op, { type: 'ready' }).state;
    expect(s.preparing).toBe(me);
    s.players[me].souls = 12;
    s.players[me].hand.push({ uid: 93001, defId: 'sorting' }, { uid: 93002, defId: 'sorting' });
    // 강화가 없는 칸이나 빈 칸에는 쓸 수 없다
    expect(checkAction(s, me, { type: 'equip', card: 93001, slot: 1 })).not.toBeNull();
    // 망치가 붙은 리벳 병정을 직접 고른다 (더 비싼 철근이 있어도 고른 유닛의 것을 부순다)
    const res = applyAction(s, me, { type: 'equip', card: 93001, slot: 0 });
    expect(res.events.find((e) => e.t === 'debris')).toEqual({ t: 'debris', index: 0, count: 1 });
    expect(res.state.players[op].slots[0]!.items.length).toBe(0);
    expect(res.state.players[op].discard.some((c) => c.defId === 'hammer')).toBe(true);
    expect(res.state.players[me].discard.some((c) => c.uid === 93001)).toBe(true);
  });

  it('건축물은 땅을 빼앗겨도 작동한다 (제철소: 상대가 점거한 땅에서도 유닛 비용 −1)', () => {
    const s = createGame(['steel', 'glass'], 7).state;
    const me: Side = s.players[0].deckId === 'steel' ? 0 : 1;
    const op: Side = me === 0 ? 1 : 0;
    s.terrains[0].site = { defId: 'steelworks', owner: me };
    s.terrains[0].controller = op;
    const rivet = getDef('steel_hound');
    expect(cardCost(s, me, rivet)).toBe(rivet.cost - 1);
  });

  it('마천루 골조는 이 땅의 내 유닛 +1/+1, 마천루는 모든 내 유닛 +1/+1이고 겹친다', () => {
    const s = createGame(['steel', 'glass'], 7).state;
    const me: Side = s.players[0].deckId === 'steel' ? 0 : 1;
    const d = getDef('steel_hound') as UnitDef;
    const u: UnitInst = {
      ...{ fought: false, uid: 9001, defId: d.id, cardId: d.id, owner: me, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
      ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
      ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
    };
    s.players[me].slots[1] = u;
    const atk = () => unitStats(s, u, 1).atk;
    expect(atk()).toBe(d.atk);
    expect(maxHp(s, u)).toBe(d.hp);
    s.terrains[1].site = { defId: 'skyscraper_frame', owner: me };
    expect([atk(), maxHp(s, u)]).toEqual([d.atk + 1, d.hp + 1]);
    s.terrains[0].site = { defId: 'skyscraper', owner: me };
    expect([atk(), maxHp(s, u)]).toEqual([d.atk + 2, d.hp + 2]);
    s.terrains[3].site = { defId: 'skyscraper', owner: me };
    expect([atk(), maxHp(s, u)]).toEqual([d.atk + 3, d.hp + 3]);
    // 둘째 골조도 제 땅의 유닛에 작동한다 (전에는 첫 골조만 봤다)
    s.terrains[1].site = null;
    s.terrains[2].site = { defId: 'skyscraper_frame', owner: me };
    s.terrains[1].site = { defId: 'skyscraper_frame', owner: me };
    expect([atk(), maxHp(s, u)]).toEqual([d.atk + 3, d.hp + 3]);
    expect(siteCount(s, me, 'skyscraper_frame')).toBe(2);
  });

  it('오버클럭은 한 턴 강화: 상대 유닛에도 붙고, 이번 턴 공격 +3, 턴이 끝나면 체력 −2 하고 떨어져 붙인 사람의 매립지로 간다', () => {
    let s = createGame(['silicon', 'glass'], 7).state;
    const me: Side = s.preparing;
    const op: Side = me === 0 ? 1 : 0;
    const d = getDef('glass_butterfly') as UnitDef;
    const mk = (owner: Side, uid: number): UnitInst => ({
      ...{ fought: false, uid, defId: d.id, cardId: d.id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
      ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
      ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
    });
    // 서로 싸우지 않게 다른 칸에 둔다 (내 유닛 0번 칸, 상대 유닛 3번 칸은 내 유닛이 치는 '가장 왼쪽'이 되므로 상대 유닛 둘)
    s.players[me].slots = [null, null, null, null];
    s.players[op].slots = [mk(op, 9001), null, null, mk(op, 9002)];
    s.players[me].hand = [{ uid: 9100, defId: 'overclock' }, { uid: 9101, defId: 'overclock' }];
    s.players[me].souls = 5;
    const a = { type: 'equip', card: 9100, slot: 3, enemy: true } as const;
    expect(checkAction(s, me, a)).toBeNull();
    // 내 필드에 유닛이 없으면 내 칸에는 못 쓴다
    expect(checkAction(s, me, { type: 'equip', card: 9100, slot: 3 })).not.toBeNull();
    s = applyAction(s, me, a).state;
    const t = s.players[op].slots[3]!;
    expect(unitStats(s, t, null).atk).toBe(d.atk + 3);
    // 강화는 유닛 하나에 하나
    expect(checkAction(s, me, { type: 'equip', card: 9101, slot: 3, enemy: true })).not.toBeNull();
    const turn = s.turn;
    for (let n = 0; n < 6 && s.turn === turn && s.phase === 'prep'; n++) s = applyAction(s, s.preparing, { type: 'ready' }).state;
    const after = s.players[op].slots[3];
    // 체력 1인 유리 나비는 턴 끝에 쓰러지고, 오버클럭은 내 매립지로
    expect(d.hp <= 2 ? after : after?.items.length ?? 0).toBeFalsy();
    expect(s.players[me].discard.some((c) => c.defId === 'overclock')).toBe(true);
    expect(s.players[op].discard.some((c) => c.defId === 'overclock')).toBe(false);
  });

  it('공통 판단 엔진: 판 읽기는 0~1, 한 턴 계획의 첫 행동은 늘 둘 수 있는 수이고 의도를 남긴다', () => {
    for (let k = 0; k < 6; k++) {
      let s = createGame([DECKS[k % 4].id, DECKS[(k + 1) % 4].id], 900 + k).state;
      for (let n = 0; n < 60 && s.phase === 'prep'; n++) {
        const side = s.preparing;
        expect(features(s, side).length).toBe(FEATURES.length);
        const v = evaluate(s, side);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        const th = think(s, side, { samples: 2, beam: 3, depth: 3, finalists: 5 });
        expect(checkAction(s, side, th.action)).toBeNull();
        expect(typeof th.intent).toBe('string');
        s = applyAction(s, side, th.action).state;
      }
    }
  });

  it('공통 엔진의 단계와 캐릭터: 덱마다 정석 하나 + 개성 하나, 단계마다 둘 수 있는 수만 두고 한 판을 끝낸다', () => {
    for (const d of ['glass', 'steel', 'silicon', 'plastic']) {
      const cs = CHARACTERS.filter((c) => c.deck === d);
      expect(cs.length).toBe(2);
      expect(cs.filter((c) => c.reference && !c.style).length).toBe(1);
      expect(cs.filter((c) => !c.reference && c.style?.gain === 2).length).toBe(1);
    }
    expect(DEPTH.basic.horizon).toBe(2);
    expect(DEPTH.master.horizon).toBe(3);
    // 기본 대 기본(캐릭터) 한 판: 계획을 기억해 두고 따라가도 늘 둘 수 있는 수
    const bella = CHARACTERS.find((c) => c.id === 'bella')!;
    let s = createGame(['glass', 'steel'], 4242).state;
    for (let n = 0; n < 3000 && s.phase === 'prep'; n++) {
      const side = s.preparing;
      const a = chooseAt('basic', s, side, side === 0 ? bella.style : undefined).action;
      expect(checkAction(s, side, a)).toBeNull();
      s = applyAction(s, side, a).state;
    }
    expect(s.phase).toBe('over');
  }, 60_000);

  it('거울 방패병은 피해 1을 받아도 1을 되돌린다 (절반은 반올림)', () => {
    let reflected = 0;
    for (let k = 0; k < 40 && !reflected; k++) {
      let s = createGame(['glass', 'plastic'], 700 + k).state;
      for (let n = 0; s.phase === 'prep' && n < 3000 && !reflected; n++) {
        const res = applyAction(s, s.preparing, chooseAction(s, s.preparing));
        for (let i = 0; i < res.events.length; i++) {
          const e = res.events[i];
          if (e.t === 'ability' && e.text === '받은 피해의 절반을 되돌린다') {
            const got = res.events.slice(0, i).reverse().find((x) => x.t === 'hit');
            const back = res.events.slice(i + 1).find((x) => x.t === 'hit');
            if (got && got.t === 'hit' && got.damage === 1 && back && back.t === 'hit') {
              expect(back.damage).toBeGreaterThanOrEqual(1);
              reflected++;
            }
          }
        }
        s = res.state;
      }
    }
    expect(reflected).toBeGreaterThan(0);
  }, 60_000);
});
