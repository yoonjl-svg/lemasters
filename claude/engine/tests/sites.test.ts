// 건축물 효과 시험 (2026-12-08~)
import { describe, expect, it } from 'vitest';
import { applyAction, BONUS_POOL, checkAction, createGame, DECKS, getDef, maxHp, RULES, unitStats, type Side, type UnitInst } from '../index';
import { damageNow, upkeepNow } from '../game';

describe('건축물', () => {
  it('온실 (2026-12-13 만든 사람): 이 땅의 내 유닛은 체력 +2, 깨짐 +1. 체력만 늘면 깨짐 앞에서 소용없었다 (12-08엔 깨짐 +2)', () => {
    expect(RULES.greenhouseShatter).toBe(1);
    const s = createGame(['glass', 'steel'], 5).state;
    const me: Side = s.players[0].deckId === 'glass' ? 0 : 1;
    const base = { owner: me, bonusAtk: 0, bonusDef: 0, bonusHp: 0, dmg: 0, items: [], revealed: true } as never as Record<string, unknown>;
    // 렌즈 궁수 (체력 1, 깨짐 2)
    s.players[me].slots[0] = { ...base, uid: 9901, defId: 'lens_archer', cardId: 'lens_archer' } as never;
    s.players[me].slots[1] = { ...base, uid: 9902, defId: 'lens_archer', cardId: 'lens_archer' } as never;
    s.terrains[0].site = { defId: 'greenhouse', owner: me };
    const a = s.players[me].slots[0]!;
    expect(maxHp(s, a)).toBe(3);
    // 피해 2: 온실 위에서는 깨지지 않고 체력 1로 남는다
    let r = damageNow(s, { side: me, slot: 0 }, 2);
    let u = r.state.players[me].slots[0]!;
    expect(maxHp(r.state, u) - u.dmg).toBe(1);
    expect(r.events.some((e) => e.t === 'hit' && e.shattered)).toBe(false);
    // 피해 3이면 온실 위에서도 깨진다 (깨짐 2 + 1)
    r = damageNow(s, { side: me, slot: 0 }, 3);
    expect(r.events.some((e) => e.t === 'hit' && e.shattered)).toBe(true);
    // 온실이 없는 땅에서는 피해 2에 깨진다
    r = damageNow(s, { side: me, slot: 1 }, 2);
    u = r.state.players[me].slots[1]!;
    expect(r.events.some((e) => e.t === 'hit' && e.shattered)).toBe(true);
    expect(maxHp(r.state, u) - u.dmg).toBeLessThanOrEqual(0);
  });
  it('보너스 카드는 보이는 네 덱에 1장 이상 든 카드에서만 나온다 (2026-12-08 만든 사람: 안 쓰는 리벳 고정이 섞였다)', () => {
    const inDecks = new Set(DECKS.flatMap((d) => d.cards.filter(([, n]) => n > 0).map(([id]) => id)));
    expect(BONUS_POOL.every((id) => inDecks.has(id))).toBe(true);
    expect(BONUS_POOL).not.toContain('rivet_lock');
    expect(BONUS_POOL).not.toContain('skyscraper');
    // 2026-12-14 만든 사람: 건축물은 보너스로 뽑지 않는다
    expect(BONUS_POOL.some((id) => ['greenhouse', 'steelworks', 'chip_fab', 'garbage_island', 'skyscraper_frame'].includes(id))).toBe(false);
  });
  it('리바이어던·까마귀 떼는 자기가 선 땅의 잔해만 먹고 센다 (2026-12-14 만든 사람: 전에는 모든 땅의 잔해를 삼켜 쓰레기섬이 할 일이 없었다)', () => {
    let s = createGame(['plastic', 'glass'], 7).state;
    const me: Side = s.preparing;
    s.players[me].slots = [null, null, null, null];
    s.terrains.forEach((t, i) => (t.debris = [3, 2, 0, 0][i] ?? 0));
    s.players[me].hand = [{ uid: 9200, defId: 'plastic_leviathan' }];
    s.players[me].souls = 9;
    const a = { type: 'summon', card: 9200, slot: 1 } as const;
    expect(checkAction(s, me, a)).toBeNull();
    s = applyAction(s, me, a).state;
    const lev = s.players[me].slots[1]!;
    expect(lev.swallowed).toBe(2);
    expect(s.terrains.map((t) => t.debris)).toEqual([3, 0, 0, 0]);
    expect(maxHp(s, lev)).toBe(6 + 2 * 2);
    // 까마귀 떼: 0번 칸에 서면 그 땅의 잔해 3만큼 공격 +3, 다른 땅의 잔해는 세지 않는다
    const crow: UnitInst = {
      ...{ fought: false, uid: 9201, defId: 'vinyl_crows', cardId: 'vinyl_crows', owner: me, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
      ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
      ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
    } as UnitInst;
    s.players[me].slots[0] = crow;
    expect(unitStats(s, crow, null).atk).toBe(4 + 3);
    s.players[me].slots[0] = null;
    s.players[me].slots[3] = crow;
    expect(unitStats(s, crow, null).atk).toBe(4);
  });
  it('사출 공장은 매 턴 비용 0인 아크릴 인형 1장을 손에 넣는다. 놓으면 효과로 생긴 유닛이다 (2026-12-18 만든 사람)', () => {
    const s = createGame(['plastic', 'glass'], 7).state;
    const me: Side = s.players[0].deckId === 'plastic' ? 0 : 1;
    s.players[me].slots = [null, null, null, null];
    s.players[me].hand = [];
    s.terrains[2].site = { defId: 'injection_factory', owner: me };
    let r = upkeepNow(s, me);
    // 필드에는 찍지 않는다
    expect(r.state.players[me].slots.every((u) => !u)).toBe(true);
    const doll = r.state.players[me].hand[0];
    expect(doll).toMatchObject({ defId: 'vinyl_doll', token: true, free: true });
    // 코스트 0으로도 낸다
    const t = r.state;
    if (t.preparing !== me) t.preparing = me;
    t.players[me].souls = 0;
    expect(checkAction(t, me, { type: 'summon', card: doll.uid, slot: 1 })).toBeNull();
    r = applyAction(t, me, { type: 'summon', card: doll.uid, slot: 1 });
    expect(r.state.players[me].souls).toBe(0);
    expect(r.state.players[me].slots[1]).toMatchObject({ defId: 'vinyl_doll', token: true });
    // 손 안이 가득이면 덱 맨 위로 (2026-12-18 만든 사람: 손에 카드를 만드는 효과의 공통 규칙)
    const full = structuredClone(s);
    full.players[me].hand = Array.from({ length: RULES.handCap }, (_, k) => ({ uid: 9800 + k, defId: 'block_soldier' }));
    const deckBefore = full.players[me].deck.length;
    const after = upkeepNow(full, me).state.players[me];
    expect(after.hand.length).toBe(RULES.handCap);
    expect(after.deck.length).toBe(deckBefore + 1);
    expect(after.deck[0]).toMatchObject({ defId: 'vinyl_doll', token: true, free: true });
  });
  it('비닐하우스는 2턴마다 이 땅의 잔해 +1 (2026-12-18 만든 사람)', () => {
    const s = createGame(['plastic', 'glass'], 7).state;
    const me: Side = s.players[0].deckId === 'plastic' ? 0 : 1;
    s.terrains[1].site = { defId: 'vinyl_greenhouse', owner: me };
    s.terrains.forEach((t) => (t.debris = 0));
    let r = upkeepNow(s, me);
    expect(r.state.terrains[1].debris).toBe(0);
    r = upkeepNow(r.state, me);
    expect(r.state.terrains[1].debris).toBe(1);
    r = upkeepNow(upkeepNow(r.state, me).state, me);
    expect(r.state.terrains[1].debris).toBe(2);
    // 상대의 턴 시작 효과로는 세지 않는다
    r = upkeepNow(upkeepNow(r.state, me === 0 ? 1 : 0).state, me === 0 ? 1 : 0);
    expect(r.state.terrains[1].debris).toBe(2);
  });
  it('반도체 공장은 내 공격 턴에만 카드를 준다 (2026-12-18 만든 사람: 매 턴은 세다)', () => {
    const s = createGame(['silicon', 'glass'], 7).state;
    const me: Side = s.players[0].deckId === 'silicon' ? 0 : 1;
    s.players[me].hand = [];
    s.terrains[1].site = { defId: 'chip_fab', owner: me };
    s.attacker = me;
    expect(upkeepNow(s, me).state.players[me].hand).toHaveLength(1);
    s.attacker = me === 0 ? 1 : 0;
    expect(upkeepNow(s, me).state.players[me].hand).toHaveLength(0);
    // 손 안이 가득이면 덱 맨 위로
    s.attacker = me;
    s.players[me].hand = Array.from({ length: RULES.handCap }, (_, k) => ({ uid: 9850 + k, defId: 'chip_bug' }));
    const top = upkeepNow(s, me).state.players[me].deck[0];
    expect(top.token).toBe(true);
    expect(['item', 'spell']).toContain(getDef(top.defId).kind);
  });
  it('재활용은 별의 죽음 카드가 놓인 칸에 되살리지 못한다 (2026-12-14 퍼징에서 찾음)', () => {
    const s = createGame(['dark', 'plastic'], 7).state;
    const me: Side = s.preparing;
    const p = s.players[me];
    p.slots = [null, null, null, null];
    p.stars = [{ slot: 0, kind: 'nova', power: 3, st: { atk: 3, def: 1, hp: 3 } }];
    p.discard.push({ uid: 9300, defId: 'dm_halo' });
    p.hand = [{ uid: 9301, defId: 'recycling' }];
    p.souls = 9;
    s.terrains[0].debris = 3;
    s.terrains[1].debris = 3;
    expect(checkAction(s, me, { type: 'equip', card: 9301, slot: 0 })).toMatch(/별이 지는 칸/);
    expect(checkAction(s, me, { type: 'equip', card: 9301, slot: 1 })).toBeNull();
  });
});
