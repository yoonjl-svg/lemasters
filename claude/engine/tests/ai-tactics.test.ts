// AI의 오버클럭·시뮬레이션 판단 (2026-12-16 만든 사람: 마스터가 오버클럭과 시뮬레이션을 무의미하게 남발한다)
import { describe, expect, it } from 'vitest';
import { createGame, type GameState, type Side, type UnitInst } from '../index';
import { itemSane, spellWorthwhile } from '../ai';

const unit = (id: string, owner: Side, uid: number): UnitInst => ({
  ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
  ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
  ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
});
function board(seed = 5): { s: GameState; me: Side; op: Side } {
  const s = createGame(['silicon', 'steel'], seed).state;
  s.players.forEach((p) => {
    p.slots = [null, null, null, null];
    p.tactics = p.tactics.map(() => null);
    p.discard = [];
  });
  const me = s.players.findIndex((p) => p.deckId === 'silicon') as Side;
  return { s, me, op: (1 - me) as Side };
}

describe('AI 전술 판단', () => {
  it('시뮬레이션: 복제될 상대 전술이 나에게 쓸모없으면 쓰지 않는다', () => {
    const { s, me, op } = board();
    s.players[me].slots[0] = unit('circuit_hound', me, 9001);
    s.players[op].slots[0] = unit('rivet_soldier', op, 9002);
    // 상대가 마지막으로 연 전술이 용광로: 나(실리콘)는 손에 장비가 없어 복제해도 헛돈다
    s.players[op].lastTactic = 'blast_furnace';
    s.players[me].hand = [];
    expect(spellWorthwhile(s, me, 'simulation', 'search')).toBe(false);
    // 철거: 상대 건축물이 있으면 쓸모 있다
    s.players[op].lastTactic = 'demolition';
    s.terrains[1].site = { defId: 'steelworks', owner: op };
    expect(spellWorthwhile(s, me, 'simulation', 'search')).toBe(true);
    // 상대 전술 칸이 비었고 상대가 연 전술도 없으면 복제할 것이 없다 (매립지에 버려진 전술은 세지 않는다)
    s.players[op].lastTactic = undefined;
    s.players[op].discard = [{ uid: 9102, defId: 'quenching' }];
    expect(spellWorthwhile(s, me, 'simulation', 'search')).toBe(false);
  });

  it('오버클럭: 공격 +3이 결투를 바꿀 때만, 상대 유닛에는 내 공격 턴에 싸우지 않을 유닛에만', () => {
    const { s, me, op } = board();
    s.attacker = me;
    // 회로 사냥개 3/0/3 vs 리벳 병정 1/1/1: 지금도 한 번에 쓰러뜨린다 → 오버클럭 쓸모없음
    s.players[me].slots[0] = unit('circuit_hound', me, 9001);
    s.players[op].slots[0] = unit('rivet_soldier', op, 9002);
    expect(itemSane(s, me, 'overclock', 0)).toBe(false);
    // 증기 유니콘 5/3/4 상대: 3−3=0이라 못 치다가 +3이면 6−3=3, 두 번이면 쓰러뜨린다 → 쓸모 있음
    s.players[op].slots[0] = unit('steam_unicorn', op, 9003);
    expect(itemSane(s, me, 'overclock', 0)).toBe(true);
    // 방어하는 턴에 상대 공격 유닛에 붙이면 상대에게 공격 +3만 준다
    s.attacker = op;
    s.players[op].slots[1] = unit('rivet_soldier', op, 9004);
    expect(itemSane(s, me, 'overclock', 1, true)).toBe(false);
  });

  it('오버클럭: 방어 턴에도 값싼 내 유닛을 내어주고 비싼 상대 유닛을 턴 끝에 날린다 (2026-12-16 만든 사람)', () => {
    const { s, me, op } = board();
    s.attacker = op;
    // 상대 증기 유니콘(6코스트)이 체력 2만 남았다. 마주 본 내 유닛은 회로 사냥개(2코스트)
    const uni = unit('steam_unicorn', op, 9003);
    uni.dmg = 2;
    s.players[op].slots[2] = uni;
    s.players[me].slots[2] = unit('circuit_hound', me, 9001);
    expect(itemSane(s, me, 'overclock', 2, true)).toBe(true);
    // 체력이 넉넉한 상대에게는 공격 +3만 주므로 쓰지 않는다
    uni.dmg = 0;
    expect(itemSane(s, me, 'overclock', 2, true)).toBe(false);
  });
});
