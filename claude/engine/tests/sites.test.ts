// 건축물 효과 시험 (2026-12-08~)
import { describe, expect, it } from 'vitest';
import { BONUS_POOL, createGame, DECKS, maxHp, RULES, type Side } from '../index';
import { damageNow } from '../game';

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
  });
});
