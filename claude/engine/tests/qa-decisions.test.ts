// 출시 전 점검 뒤 만든 사람이 정한 것 (2026-12-14)
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, unitStats, RULES, type GameState, type Side, type UnitInst } from '../index';

const unit = (id: string, owner: Side, uid: number, extra: Partial<UnitInst> = {}): UnitInst => ({
  ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
  ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
  ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
  ...extra,
});

describe('출시 전 점검 결정', () => {
  it('강철 타이탄의 연승 공격은 수치에 들어간다 (라이프 공격·화면에도)', () => {
    const s = createGame(['steel', 'glass'], 3).state;
    const t = unit('steel_titan', 0, 9500, { streak: 2 });
    s.players[0].slots[0] = t;
    expect(unitStats(s, t, null).atk).toBe(6 + 4);
  });
  it('쓰레기섬의 리바이어던 +3은 선 땅 기준이다', () => {
    const s = createGame(['plastic', 'glass'], 3).state;
    const l = unit('plastic_leviathan', 0, 9501);
    s.players[0].slots[2] = l;
    s.terrains[2].site = { defId: 'garbage_island', owner: 0 };
    expect(unitStats(s, l, null).atk).toBe(6 + 3);
    expect(unitStats(s, l, 0).atk).toBe(6 + 3);
    s.terrains[2].site = null;
    s.terrains[1].site = { defId: 'garbage_island', owner: 0 };
    expect(unitStats(s, l, 1).atk).toBe(6);
  });
  it('61턴 판정이 라이프·땅 모두 같으면 선공이 진다', () => {
    let s: GameState = createGame(['steel', 'glass'], 3).state;
    // 끝 직전으로 돌린다: 양쪽 라이프·땅 같게
    s.turn = RULES.maxTurns;
    s.players.forEach((p) => {
      p.slots = [null, null, null, null];
      p.hand = [];
      p.life = 10;
    });
    s.terrains.forEach((t) => (t.controller = null));
    const first: Side = s.turn % 2 === 1 ? s.attacker : ((1 - s.attacker) as Side);
    for (let k = 0; k < 6 && s.phase === 'prep'; k++) s = applyAction(s, s.preparing, { type: 'ready' }).state;
    expect(s.phase).toBe('over');
    expect(s.winner).toBe(1 - first);
  });
});
