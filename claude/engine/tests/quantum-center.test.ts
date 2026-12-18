// 양자 연구소 (2026-12-18 만든 사람, 전 슈퍼컴퓨터 센터): 누가 세웠든 필드의 모든 유닛은 방어 −3, 0 아래로는 내려가지 않는다
import { describe, expect, it } from 'vitest';
import { SIM, applyAction, createGame, unitStats } from '../index';

SIM.frames = false;

describe('양자 연구소', () => {
  it('양쪽 유닛 모두 방어 −3, 0에서 멈춘다', () => {
    let s = createGame(['silicon', 'steel'], 4).state;
    const si = s.players.findIndex((p) => p.deckId === 'silicon');
    const st = 1 - si;
    s.preparing = si as 0 | 1;
    for (const [side, id, uid] of [[si, 'multicore_hydra', 9001], [st, 'steam_unicorn', 9002], [st, 'rivet_soldier', 9003]] as const) {
      const p = s.players[side];
      p.souls = 99;
      p.hand.push({ uid, defId: id });
      s.preparing = side as 0 | 1;
      s = applyAction(s, side as 0 | 1, { type: 'summon', card: uid, slot: uid - 9001 }).state;
    }
    const def = (side: number, slot: number) => unitStats(s, s.players[side].slots[slot]!, slot).def;
    const before = [def(si, 0), def(st, 1), def(st, 2)];
    expect(before).toEqual([2, 3, 1]);
    // 실리콘이 세운 센터 (점거 조건은 건너뛰고 땅에 바로 둔다)
    s.terrains[3].site = { defId: 'supercomputer_center', owner: si as 0 | 1 };
    expect([def(si, 0), def(st, 1), def(st, 2)]).toEqual([0, 0, 0]);
  });
});
