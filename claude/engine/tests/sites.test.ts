// 건축물 효과 시험 (2026-12-08~)
import { describe, expect, it } from 'vitest';
import { createGame, maxHp, RULES, type Side } from '../index';
import { damageNow } from '../game';

describe('건축물', () => {
  it('온실 (2026-12-08 만든 사람): 이 땅의 내 유닛은 체력 +2, 깨짐 +2. 체력만 늘면 깨짐 앞에서 소용없었다', () => {
    expect(RULES.greenhouseShatter).toBe(2);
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
    // 피해 4면 온실 위에서도 깨진다 (깨짐 2 + 2)
    r = damageNow(s, { side: me, slot: 0 }, 4);
    expect(r.events.some((e) => e.t === 'hit' && e.shattered)).toBe(true);
    // 온실이 없는 땅에서는 피해 2에 깨진다
    r = damageNow(s, { side: me, slot: 1 }, 2);
    u = r.state.players[me].slots[1]!;
    expect(r.events.some((e) => e.t === 'hit' && e.shattered)).toBe(true);
    expect(maxHp(r.state, u) - u.dmg).toBeLessThanOrEqual(0);
  });
});
