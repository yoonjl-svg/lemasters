// 업그레이드로 세대 올리기 (2026-12-18 만든 사람): 위 비용 유닛이 없으면 2세대(공격·방어 +1), 3세대(공격·동전 +1 더), 3세대가 끝
import { describe, expect, it } from 'vitest';
import { SIM, applyAction, checkAction, createGame, unitStats, type GameState, type UnitInst } from '../index';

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
  ];
  const r = applyAction(s, me, { type: 'summon', card: 9001, slot: 0 });
  const st = r.state;
  return { s: st, hydra: () => st.players[me].slots[0]! };
}

describe('업그레이드: 세대 올리기', () => {
  it('2세대는 공격·방어 +1, 3세대는 공격·동전 +1 더, 그 위는 없다', () => {
    let { s } = withHydra();
    const me = s.preparing;
    const base = unitStats(s, s.players[me].slots[0]!, 0);
    s = applyAction(s, me, { type: 'equip', card: 9002, slot: 0 }).state;
    const g2 = unitStats(s, s.players[me].slots[0]!, 0);
    expect(s.players[me].slots[0]!.ascend).toBe(1);
    expect([g2.atk - base.atk, g2.def - base.def, g2.coins - base.coins]).toEqual([1, 1, 0]);
    s = applyAction(s, me, { type: 'equip', card: 9003, slot: 0 }).state;
    const g3 = unitStats(s, s.players[me].slots[0]!, 0);
    expect(s.players[me].slots[0]!.ascend).toBe(2);
    expect([g3.atk - base.atk, g3.def - base.def, g3.coins - base.coins]).toEqual([2, 1, 1]);
    expect(checkAction(s, me, { type: 'equip', card: 9004, slot: 0 })).toBe('3세대보다 더 올릴 수 없다');
  });
});
