import { describe, expect, it } from 'vitest';
import {
  DECKS,
  RULES,
  applyAction,
  checkAction,
  chooseAction,
  createGame,
  getView,
  type GameState,
  type Side,
} from '../index';

const SEEDS = 50;

function playOut(deckA: string, deckB: string, seed: number) {
  let { state } = createGame([deckA, deckB], seed);
  let steps = 0;
  let duels = 0;
  let breakthroughs = 0;
  while (state.phase === 'prep') {
    const side = state.preparing;
    const action = chooseAction(state, side);
    const res = applyAction(state, side, action);
    duels += res.events.filter((e) => e.t === 'duelStart').length;
    breakthroughs += res.events.filter((e) => e.t === 'breakthrough').length;
    for (const f of res.frames) checkInvariants(f);
    state = res.state;
    if (++steps > 5000) throw new Error('끝나지 않는 게임');
  }
  return { state, duels, breakthroughs };
}

function checkInvariants(s: GameState) {
  for (const p of s.players) {
    expect(p.souls).toBeGreaterThanOrEqual(0);
    expect(p.souls).toBeLessThanOrEqual(RULES.soulCap);
    expect(p.hand.length).toBeLessThanOrEqual(RULES.handCap);
    expect(p.slots.length).toBe(RULES.slots);
  }
  expect(s.terrains.length).toBe(RULES.terrains);
}

describe('규칙 엔진', () => {
  it('같은 시드면 같은 게임이 나온다', () => {
    const a = playOut('iron', 'ash', 42).state;
    const b = playOut('iron', 'ash', 42).state;
    expect(a).toEqual(b);
  });

  it('입력 상태를 바꾸지 않는다', () => {
    const { state } = createGame(['glass', 'ink'], 7);
    const before = structuredClone(state);
    applyAction(state, state.preparing, chooseAction(state, state.preparing));
    expect(state).toEqual(before);
  });

  it('차례가 아닌 쪽의 행동은 거절한다', () => {
    const { state } = createGame(['iron', 'glass'], 3);
    const waiting = (state.preparing === 0 ? 1 : 0) as Side;
    expect(checkAction(state, waiting, { type: 'ready' })).not.toBeNull();
  });

  it('상대의 뒷면 유닛은 보이지 않는다', () => {
    let { state } = createGame(['iron', 'ink'], 11);
    const side = state.preparing;
    for (let i = 0; i < 20; i++) {
      const a = chooseAction(state, side);
      if (a.type === 'ready') break;
      state = applyAction(state, side, a).state;
    }
    const oppView = getView(state, side === 0 ? 1 : 0);
    for (const u of oppView.players[side].slots) {
      if (u) {
        expect(u.hidden).toBe(true);
        expect(u.defId).toBeNull();
      }
    }
    expect(oppView.players[side].hand).toBeNull();
  });

  it('모든 덱 조합으로 AI끼리 끝까지 둔다', () => {
    const ids = DECKS.map((d) => d.id);
    const wins: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
    const games: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
    let totalTurns = 0;
    let totalDuels = 0;
    let totalBreak = 0;
    let n = 0;
    let firstWins = 0;
    const lines: string[] = [];
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) continue;
        let aw = 0;
        for (let seed = 1; seed <= SEEDS; seed++) {
          const { state, duels, breakthroughs } = playOut(a, b, seed * 7919 + a.length * 31 + b.length);
          const w = state.winner!;
          if (w === 0) aw++;
          wins[w === 0 ? a : b]++;
          games[a]++;
          games[b]++;
          totalTurns += state.turn;
          totalDuels += duels;
          totalBreak += breakthroughs;
          n++;
          // 1턴 공격자(주사위 승자)가 이겼는가: 짝수 턴에 끝나면 공수 한 번 더 바뀐 상태
          const firstAttacker = state.turn % 2 === 1 ? state.attacker : (state.attacker === 0 ? 1 : 0);
          if (w === firstAttacker) firstWins++;
        }
        lines.push(`${a} vs ${b}: ${aw}/${SEEDS}`);
      }
    }
    const summary = [
      ...lines,
      '— 덱별 승률 —',
      ...ids.map((i) => `${i}: ${((wins[i] / games[i]) * 100).toFixed(0)}%`),
      `평균 턴 수: ${(totalTurns / n).toFixed(1)}`,
      `턴당 결투 수: ${(totalDuels / totalTurns).toFixed(2)}`,
      `게임당 돌파 수: ${(totalBreak / n).toFixed(1)}`,
      `선공 승률: ${((firstWins / n) * 100).toFixed(0)}%`,
    ].join('\n');
    console.log(summary);
    expect(n).toBe(ids.length * (ids.length - 1) * SEEDS);
  }, 300_000);
});
