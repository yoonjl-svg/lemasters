// 내 카드와 재화 (2026-12-19): 옛 보상 카드 거두기, 판 보상, 은화로 사기, 정수 뽑기. 시험에서는 localStorage 없이 메모리로 돈다
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
});

describe('내 카드와 재화', () => {
  it('옛 보상 카드는 거두고, 가진 것보다 많이 넣은 내 덱은 고칠 때까지 쓰지 않는다', async () => {
    mem.set('materials-collection', JSON.stringify({ extra: { glass_butterfly: 1, mirage: 1 }, rewards: ['attack', 'final'], decks: [{ id: 'g1', base: 'glass', name: '내 덱 1', cards: [['glass_butterfly', 4], ['glass_paladin', 1]] }], active: { glass: 'g1' } }));
    const c = await import('../collection');
    expect(c.owned('glass_butterfly')).toBe(3);
    expect(c.owned('mirage')).toBe(1);
    expect(c.rewarded('attack')).toBe(false);
    expect(c.activeDeck('glass')).toBeUndefined();
    expect(c.deckIssues('glass', c.findDeck('g1')!.cards)[0]).toMatch(/유리 나비: 가진 카드 3장/);
  });

  it('판 보상: 이기면 15, 지면 5, 그날 첫 승 30 더, 그날 첫 판 정수 5', async () => {
    const c = await import('../collection');
    expect(c.gamePrize(false)).toEqual({ silver: 5, essence: 5, firstWin: false, firstPlay: true });
    expect(c.gamePrize(true)).toEqual({ silver: 45, essence: 0, firstWin: true, firstPlay: false });
    expect(c.gamePrize(true)).toEqual({ silver: 15, essence: 0, firstWin: false, firstPlay: false });
    expect(c.wallet()).toEqual({ silver: 65, essence: 5 });
  });

  it('은화로 사기: 언커먼 이상, 등급 제한까지, 은화가 모자라면 못 산다', async () => {
    const c = await import('../collection');
    expect(c.priceOf('glass_paladin')).toBeNull(); // 커먼
    expect(c.priceOf('lens_archer')).toBeNull(); // 언커먼 3장을 이미 가졌다
    expect(c.priceOf('mirror_shieldbearer')).toBe(60);
    expect(c.buy('mirror_shieldbearer')).toBe(false);
    c.give({ silver: 100 });
    expect(c.buy('mirror_shieldbearer')).toBe(true);
    expect(c.owned('mirror_shieldbearer')).toBe(3);
    expect(c.wallet().silver).toBe(40);
    expect(c.priceOf('mirror_shieldbearer')).toBeNull();
  });

  it('뽑기: 정수 10, 언커먼 이상만, 덱 제한을 넘어도 그대로 갖는다 (은화로 바꾸지 않는다)', async () => {
    const c = await import('../collection');
    const { RARITY_LIMIT, getDef } = await import('../../engine');
    expect(c.draw()).toBeNull();
    c.give({ essence: 1000 });
    const rar: Record<string, number> = {};
    const got: Record<string, number> = {};
    for (let k = 0; k < 100; k++) {
      const id = c.draw()!;
      const d = getDef(id);
      rar[d.rarity!] = (rar[d.rarity!] ?? 0) + 1;
      got[id] = (got[id] ?? 0) + 1;
      expect(['UC', 'R', 'U']).toContain(d.rarity);
      expect(c.extraOf(id)).toBe(got[id]);
    }
    expect(c.wallet()).toEqual({ silver: 0, essence: 0 });
    expect(rar.UC).toBeGreaterThan(rar.R ?? 0);
    expect(Object.keys(got).some((id) => c.owned(id) > RARITY_LIMIT[getDef(id).rarity!])).toBe(true);
  });
  it('내 덱 이름 바꾸기: 공백 하나로 12글자까지, 비면 그대로 (2026-12-20)', async () => {
    const c = await import('../collection');
    const d = c.newDeck('glass');
    expect(d.name).toBe('내 덱 1');
    c.renameDeck(d.id, '  빛의   성채  ');
    expect(c.findDeck(d.id)!.name).toBe('빛의 성채');
    c.renameDeck(d.id, '   ');
    expect(c.findDeck(d.id)!.name).toBe('빛의 성채');
    c.renameDeck(d.id, '아주아주아주아주긴덱이름입니다');
    expect(c.findDeck(d.id)!.name).toBe('아주아주아주아주긴덱이름');
    expect(c.newDeck('glass').name).toBe('내 덱 1');
  });
  it('판 은화에 배지 효과를 곱한다 (반올림): 15 → 16, 첫 승 45 → 47, 5 → 5', async () => {
    const c = await import('../collection');
    expect(c.gamePrize(true, 1.05).silver).toBe(47);
    expect(c.gamePrize(true, 1.05).silver).toBe(16);
    expect(c.gamePrize(false, 1.05).silver).toBe(5);
  });

  it('정수 +5%: 그날 첫 판 정수 5에 모자란 몫(0.25)을 모아 네 번째 날 1을 더 준다', async () => {
    const c = await import('../collection');
    const got: number[] = [];
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let d = 1; d <= 8; d++) {
      vi.setSystemTime(new Date(2026, 11, d, 12));
      got.push(c.gamePrize(false, 1, 1.05).essence);
    }
    vi.useRealTimers();
    expect(got).toEqual([5, 5, 5, 6, 5, 5, 5, 6]);
  });
});
