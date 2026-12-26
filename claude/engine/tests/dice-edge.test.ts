// 첫 공격자 주사위의 운 (2026-12-20 만든 사람: 렌즈 궁수 배지 '주사위 확률 +5%')
import { describe, expect, it } from 'vitest';
import { DICE_EDGE, createGame } from '../index';

const first = (edge: [number, number] | undefined, n: number) => {
  let me = 0;
  for (let seed = 1; seed <= n; seed++) if (createGame(['glass', 'steel'], seed * 7919, edge ? { diceEdge: edge } : {}).state.attacker === 0) me++;
  return me / n;
};

describe('주사위 운', () => {
  it('운이 없으면 같은 씨앗은 예전과 같은 판이다', () => {
    for (const seed of [1, 42, 9999]) {
      const a = createGame(['glass', 'steel'], seed).state;
      const b = createGame(['glass', 'steel'], seed, { diceEdge: [0, 0] }).state;
      expect(b).toEqual(a);
    }
  });
  it('한쪽만 운이 있으면 그쪽이 먼저 공격할 확률이 55% 안팎, 둘 다 있으면 50% 안팎', () => {
    expect(DICE_EDGE).toBeCloseTo(9 / 35);
    const none = first(undefined, 4000);
    expect(none).toBeGreaterThan(0.47);
    expect(none).toBeLessThan(0.53);
    const one = first([DICE_EDGE, 0], 6000);
    expect(one).toBeGreaterThan(0.525);
    expect(one).toBeLessThan(0.575);
    const both = first([DICE_EDGE, DICE_EDGE], 4000);
    expect(both).toBeGreaterThan(0.47);
    expect(both).toBeLessThan(0.53);
  }, 30_000); // 1만 4천 판을 만든다: 다른 점검과 함께 돌면 기본 제한 5초를 넘긴다
});
