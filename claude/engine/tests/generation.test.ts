// 업그레이드로 세대 올리기 (2026-12-18 만든 사람): 위 비용 유닛이 없으면 2세대 공격·체력 +1, 3세대 체력 +3, 4세대 공격·체력 +1, 4세대가 끝
import { describe, expect, it } from 'vitest';
import { SIM, applyAction, checkAction, createGame, maxHp, unitStats, type GameState, type UnitInst } from '../index';

SIM.frames = false;

function withHydra(): { s: GameState; hydra: () => UnitInst } {
  const s = createGame(['silicon', 'steel'], 3).state;
  const me = s.preparing;
  const p = s.players[me];
  p.slots = [null, null, null, null];
  p.souls = 99;
  p.hand = [
    { uid: 9001, defId: 'multicore_hydra' },
    { uid: 9002, defId: 'upgrade' },
    { uid: 9003, defId: 'upgrade' },
    { uid: 9004, defId: 'upgrade' },
    { uid: 9005, defId: 'upgrade' },
    { uid: 9006, defId: 'reboot' },
  ];
  const r = applyAction(s, me, { type: 'summon', card: 9001, slot: 0 });
  const st = r.state;
  return { s: st, hydra: () => st.players[me].slots[0]! };
}

describe('업그레이드: 세대 올리기', () => {
  it('2세대 공격·체력 +1, 3세대 체력 +3, 4세대 공격·체력 +1, 그 위는 없다. 재부팅해도 세대는 남는다', () => {
    let { s } = withHydra();
    const me = s.preparing;
    const u = () => s.players[me].slots[0]!;
    const base = unitStats(s, u(), 0);
    const hp0 = maxHp(s, u());
    const gain = () => {
      const st = unitStats(s, u(), 0);
      return [st.atk - base.atk, st.def - base.def, maxHp(s, u()) - hp0, st.coins - base.coins];
    };
    s = applyAction(s, me, { type: 'equip', card: 9002, slot: 0 }).state;
    expect(u().ascend).toBe(1);
    expect(gain()).toEqual([1, 0, 1, 0]);
    s = applyAction(s, me, { type: 'equip', card: 9003, slot: 0 }).state;
    expect(gain()).toEqual([1, 0, 4, 0]);
    s = applyAction(s, me, { type: 'equip', card: 9004, slot: 0 }).state;
    expect(u().ascend).toBe(3);
    expect(gain()).toEqual([2, 0, 5, 0]);
    expect(checkAction(s, me, { type: 'equip', card: 9005, slot: 0 })).toBe('4세대보다 더 올릴 수 없다');
    // 재부팅: 깎이고 오른 것은 되돌리지만 세대 보너스는 남는다
    u().dmg = 3;
    u().bonusAtk += 2;
    s = applyAction(s, me, { type: 'equip', card: 9006, slot: 0 }).state;
    expect(gain()).toEqual([2, 0, 5, 0]);
    expect(u().dmg).toBe(0);
  });
});
