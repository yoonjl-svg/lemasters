// 서 있으면 점거 (2026-12-16 만든 사람): 땅 앞 칸에 먼저 와서 선 유닛이 그 턴을 버티면 다음 턴부터 점거.
// 먼저 온 쪽이 우선, 빼앗으려면 그 유닛을 쓰러뜨려야 한다. 점거한 유닛이 쓰러지면 풀리고 바로 다음 턴부터 다시 센다.
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, RULES, type GameEvent, type GameState, type Side, type UnitInst } from '../index';

const unit = (id: string, owner: Side, uid: number, extra: Partial<UnitInst> = {}): UnitInst => ({
  ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
  ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
  ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
  ...extra,
});

/** 손·필드를 비운 판 */
function bare(seed: number): GameState {
  const s = createGame(['steel', 'glass'], seed).state;
  s.players.forEach((p) => {
    p.slots = [null, null, null, null];
    p.hand = [];
    p.souls = 20;
  });
  return s;
}

/** 이번 턴이 끝날 때까지 양쪽 다 준비 끝 */
function finishTurn(s: GameState): { s: GameState; events: GameEvent[] } {
  const t0 = s.turn;
  let events: GameEvent[] = [];
  for (let k = 0; k < 4 && s.turn === t0 && s.phase === 'prep'; k++) {
    const r = applyAction(s, s.preparing, { type: 'ready' });
    events = events.concat(r.events);
    s = r.state;
  }
  return { s, events };
}

describe('서 있으면 점거', () => {
  it('규칙 기본값은 서 있으면 점거', () => {
    expect(RULES.land).toBe('presence');
  });

  it('놓은 턴을 버티면 다음 턴부터 점거한다 (그 턴에는 아직 아니다)', () => {
    let s = bare(5);
    const a = s.attacker;
    s.players[a].hand = [{ uid: 9900, defId: 'crane_giant' }];
    s = applyAction(s, a, { type: 'summon', card: 9900, slot: 2 }).state;
    expect(s.terrains[2].claim).toMatchObject({ side: a, uid: 9900, since: s.turn });
    expect(s.terrains[2].controller).toBe(null);
    const r = finishTurn(s);
    expect(r.events.some((e) => e.t === 'capture' && e.index === 2 && e.side === a)).toBe(true);
    expect(r.s.terrains[2].controller).toBe(a);
    expect(r.s.terrains[2].hold).toBe(1);
  });

  it('먼저 온 쪽이 우선이다: 나중에 마주 선 상대 유닛은 땅을 잡지 못한다', () => {
    let s = bare(5);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.players[a].slots[1] = unit('girder_shieldbearer', a, 9901, { placedTurn: s.turn - 2 });
    s.players[d].slots[1] = unit('girder_shieldbearer', d, 9902, { placedTurn: s.turn });
    s = applyAction(s, a, { type: 'ready' }).state;
    expect(s.terrains[1].claim?.side).toBe(a);
  });

  it('결투에서 이겨도 땅을 바로 가져가지 않는다 (지난 규칙의 결투 점거는 없다)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      let s = bare(seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots[0] = unit('prism_dragon', a, 9910, { placedTurn: s.turn });
      s.players[d].slots[0] = unit('rivet_soldier', d, 9911, { placedTurn: s.turn - 3 });
      const before = finishTurn(s);
      const died = before.events.some((e) => e.t === 'death' && e.ref.side === d);
      if (!died) continue;
      // 결투에서 이겨도 점거는 없다. 먼저 와 있던 방어 쪽 유닛이 쓰러졌으니 용은 다음 턴부터 센다
      expect(before.events.some((e) => e.t === 'capture')).toBe(false);
      expect(before.s.terrains[0].controller).toBe(null);
      expect(before.s.terrains[0].claim).toMatchObject({ side: a, uid: 9910, since: s.turn + 1 });
      return;
    }
    throw new Error('결투로 쓰러지는 판을 찾지 못했다');
  });

  it('점거한 유닛이 쓰러지면 점거가 풀리고, 그 자리에 선 상대는 다음 턴부터 센다', () => {
    for (let seed = 1; seed <= 30; seed++) {
      let s = bare(seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      // 방어 쪽이 땅 0을 점거하고 있다. 공격 쪽 용은 다른 칸(3)에서 와서 방어 쪽 맨 왼쪽(0)과 싸운다
      s.players[d].slots[0] = unit('rivet_soldier', d, 9921, { placedTurn: s.turn - 4 });
      s.terrains[0].controller = d;
      s.terrains[0].hold = 3;
      s.terrains[0].claim = { side: d, uid: 9921, since: s.turn - 4 };
      s.players[a].slots[3] = unit('prism_dragon', a, 9920, { placedTurn: s.turn - 1 });
      // 공격 쪽도 땅 0 앞에 미리 서 있었다 (나중에 와서 기다리던 유닛)
      s.players[a].slots[0] = unit('girder_shieldbearer', a, 9922, { placedTurn: s.turn - 1 });
      const t0 = s.turn;
      const r = finishTurn(s);
      const died = r.events.some((e) => e.t === 'death' && e.ref.side === d && e.ref.slot === 0);
      if (!died) continue;
      expect(r.events.some((e) => e.t === 'release' && e.index === 0 && e.side === d)).toBe(true);
      // 턴 t0이 끝나도 아직 주인 없음 (다음 턴부터 센다)
      expect(r.s.terrains[0].controller).toBe(null);
      expect(r.s.terrains[0].claim).toMatchObject({ side: a, since: t0 + 1 });
      if (r.s.phase !== 'prep') return;
      // 턴 t0+1을 버티면 점거 (방어 쪽 필드가 비어 공격 쪽 유닛이 살아남는다)
      const r2 = finishTurn(r.s);
      if (r2.s.players[a].slots[0]?.uid === 9922) expect(r2.s.terrains[0].controller).toBe(a);
      return;
    }
    throw new Error('점거한 유닛이 쓰러지는 판을 찾지 못했다');
  });

  it('점거한 유닛이 쓰러져도 맞은편에 상대 유닛이 없으면 점거가 남고, 상대가 들어서면 풀린다 (다음 턴부터 센다)', () => {
    let found = false;
    for (let seed = 1; seed <= 30 && !found; seed++) {
      let s = bare(seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      // 방어 쪽이 땅 1을 점거. 공격 쪽은 칸 1이 비어 있고 칸 3의 용이 맨 왼쪽(1)과 싸운다
      s.players[d].slots[1] = unit('rivet_soldier', d, 9931, { placedTurn: s.turn - 4 });
      s.terrains[1].controller = d;
      s.terrains[1].hold = 3;
      s.terrains[1].claim = { side: d, uid: 9931, since: s.turn - 4 };
      s.players[a].slots[3] = unit('prism_dragon', a, 9930, { placedTurn: s.turn - 1 });
      const r = finishTurn(s);
      if (!r.events.some((e) => e.t === 'death' && e.ref.side === d && e.ref.slot === 1)) continue;
      found = true;
      expect(r.events.some((e) => e.t === 'release')).toBe(false);
      expect(r.s.terrains[1].controller).toBe(d);
      expect(r.s.terrains[1].claim ?? null).toBe(null);
      // 상대(공격 쪽)가 비어 있는 그 땅 앞에 유닛을 놓으면 풀린다
      let t = r.s;
      while (t.phase === 'prep' && t.preparing !== a) t = applyAction(t, t.preparing, { type: 'ready' }).state;
      if (t.phase !== 'prep') return;
      t.players[a].hand = [{ uid: 9932, defId: 'girder_shieldbearer' }];
      t.players[a].souls = 20;
      const r2 = applyAction(t, a, { type: 'summon', card: 9932, slot: 1 });
      expect(r2.events.some((e) => e.t === 'release' && e.index === 1 && e.why === 'enemy')).toBe(true);
      expect(r2.state.terrains[1].controller).toBe(null);
      expect(r2.state.terrains[1].claim).toMatchObject({ side: a, since: r2.state.turn + 1 });
    }
    expect(found).toBe(true);
  });

  it('크레인 거인은 놓은 턴에 그 땅에 바로 건축물을 세운다', () => {
    let s = bare(5);
    const a = s.attacker;
    s.players[a].deckId = 'steel';
    s.players[a].hand = [{ uid: 9940, defId: 'crane_giant' }, { uid: 9941, defId: 'steelworks' }];
    s = applyAction(s, a, { type: 'summon', card: 9940, slot: 2 }).state;
    expect(s.terrains[2].controller).toBe(null);
    const r = applyAction(s, a, { type: 'site', card: 9941, index: 2 });
    expect(r.state.terrains[2].site).toMatchObject({ defId: 'steelworks', owner: a });
  });

  it('크레인 거인도 상대가 점거한 땅에는 세우지 못한다', () => {
    let s = bare(5);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.players[a].hand = [{ uid: 9950, defId: 'crane_giant' }, { uid: 9951, defId: 'steelworks' }];
    s.players[d].slots[2] = unit('girder_shieldbearer', d, 9952, { placedTurn: s.turn - 3 });
    s.terrains[2].controller = d;
    s.terrains[2].hold = 2;
    s.terrains[2].claim = { side: d, uid: 9952, since: s.turn - 3 };
    s = applyAction(s, a, { type: 'summon', card: 9950, slot: 2 }).state;
    expect(() => applyAction(s, a, { type: 'site', card: 9951, index: 2 })).toThrow('상대가 점거한 땅에는 세울 수 없다');
  });

  it('지키는 유닛이 없는 점거 땅(점거 중단)은 점거 턴이 늘지 않고, 내 유닛을 다시 놓으면 이어 간다', () => {
    let s = bare(5);
    const a = s.attacker;
    s.terrains[3].controller = a;
    s.terrains[3].hold = 2;
    s.terrains[3].claim = null;
    const r = finishTurn(s);
    expect(r.s.terrains[3].controller).toBe(a);
    expect(r.s.terrains[3].hold).toBe(2);
    let t = r.s;
    while (t.phase === 'prep' && t.preparing !== a) t = applyAction(t, t.preparing, { type: 'ready' }).state;
    if (t.phase !== 'prep') return;
    t.players[a].hand = [{ uid: 9960, defId: 'girder_shieldbearer' }];
    t.players[a].souls = 20;
    t = applyAction(t, a, { type: 'summon', card: 9960, slot: 3 }).state;
    expect(t.terrains[3].claim).toMatchObject({ side: a, uid: 9960 });
    const r2 = finishTurn(t);
    expect(r2.s.terrains[3].hold).toBe(3);
  });
});
