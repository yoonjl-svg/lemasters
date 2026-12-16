// 싸우는 차례 (2026-12-16 만든 사람): 마주 보는 유닛끼리 왼쪽부터 먼저, 마주 볼 상대가 없는 유닛은 그 뒤에 상대의 가장 왼쪽 유닛과
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, type GameEvent, type GameState, type Side, type UnitInst } from '../index';

const unit = (id: string, owner: Side, uid: number): UnitInst => ({
  ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
  ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
  ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
});

function battle(s: GameState): GameEvent[] {
  const t0 = s.turn;
  let ev: GameEvent[] = [];
  for (let k = 0; k < 4 && s.turn === t0 && s.phase === 'prep'; k++) {
    const r = applyAction(s, s.preparing, { type: 'ready' });
    ev = ev.concat(r.events);
    s = r.state;
  }
  return ev;
}

describe('싸우는 차례', () => {
  it('마주 보는 짝이 왼쪽부터 먼저 싸우고, 마주 볼 상대가 없는 유닛은 그 뒤에 나선다', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = createGame(['steel', 'glass'], seed).state;
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players.forEach((p) => { p.slots = [null, null, null, null]; p.hand = []; });
      // 공격 쪽: 0칸(마주 볼 상대 없음), 2칸, 3칸(마주 봄). 방어 쪽: 1칸, 2칸, 3칸
      s.players[a].slots[0] = unit('colossus_prototype', a, 9800);
      s.players[a].slots[2] = unit('colossus_prototype', a, 9802);
      s.players[a].slots[3] = unit('colossus_prototype', a, 9803);
      s.players[d].slots[1] = unit('rivet_soldier', d, 9811);
      s.players[d].slots[2] = unit('rivet_soldier', d, 9812);
      s.players[d].slots[3] = unit('rivet_soldier', d, 9813);
      const duels = battle(s).filter((e): e is Extract<GameEvent, { t: 'duelStart' }> => e.t === 'duelStart').map((e) => e.att.slot);
      // 2칸·3칸 짝이 먼저, 0칸은 그 뒤
      expect(duels.slice(0, 2)).toEqual([2, 3]);
      if (duels.length > 2) expect(duels[2]).toBe(0);
    }
  });
});
