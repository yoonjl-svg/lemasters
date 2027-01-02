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

  it('은화로 사기: 커먼 10 · 언커먼 60 · 레어 300, 유니크는 팔지 않는다. 은화가 모자라면 못 산다. 덱에 넣을 수 있는 장 수를 넘겨도 살 수 있다', async () => {
    const c = await import('../collection');
    expect(c.priceOf('glass_paladin')).toBe(10); // 커먼
    expect(c.priceOf('greenhouse')).toBe(300); // 레어
    expect(c.priceOf('glass_cathedral')).toBeNull(); // 유니크는 팔지 않는다 (레어 셋으로 만든다)
    // 중립은 더 비싸다 (언커먼 100 · 레어 400). 시즌의 카드라 그 시나리오를 완료해야 살 수 있다
    expect([c.priceTag('star_shard'), c.priceTag('shooting_star')]).toEqual([100, 400]);
    expect(c.priceOf('shooting_star')).toBeNull();
    // 사서 조합하는 쪽이 이득이다: 같은 등급 셋의 값이 한 등급 위 한 장의 값보다 싸다
    expect(3 * c.PRICE.C!).toBeLessThan(c.PRICE.UC!);
    expect(3 * c.PRICE.UC!).toBeLessThan(c.PRICE.R!);
    expect(c.priceOf('lens_archer')).toBe(60); // 언커먼을 넉넉히 가졌어도 살 수 있다
    expect(c.priceOf('mirror_shieldbearer')).toBe(60);
    expect(c.buy('mirror_shieldbearer')).toBe(false);
    c.give({ silver: 200 });
    expect(c.buy('mirror_shieldbearer')).toBe(true);
    expect(c.owned('mirror_shieldbearer')).toBe(3);
    expect(c.wallet().silver).toBe(140);
    expect(c.priceOf('mirror_shieldbearer')).toBe(60);
    expect(c.buy('mirror_shieldbearer')).toBe(true);
    expect(c.owned('mirror_shieldbearer')).toBe(4);
    expect(c.spare('mirror_shieldbearer')).toBe(2); // 기본 덱의 두 장을 뺀 나머지는 가속기의 재료
    expect(c.wallet().silver).toBe(80);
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
  it('새 카드: 기본 덱에 없던 카드를 얻으면 새 카드, 덱에 넣어 저장했거나 눌러 봤으면 아니다 (2027-01-01 덱 틀의 New 딱지)', async () => {
    const c = await import('../collection');
    // 기본 덱에 든 카드는 더 얻어도 새 카드가 아니다
    expect(c.isNewCard('lens_archer')).toBe(false);
    c.give({ cards: [['lens_archer', 1], ['star_gatherer', 1], ['shooting_star', 1]] });
    expect(c.isNewCard('lens_archer')).toBe(false);
    expect(c.isNewCard('star_gatherer')).toBe(true);
    expect(c.isNewCard('shooting_star')).toBe(true);
    // 갖지 않은 카드는 새 카드가 아니다
    expect(c.isNewCard('glass_owl')).toBe(false);
    const d = c.newDeck('glass');
    const cards = d.cards.map(([id, n]) => [id, id === 'glass_butterfly' ? n - 1 : n] as [string, number]);
    c.saveDeck(d.id, [...cards, ['star_gatherer', 1]]);
    expect(c.isNewCard('star_gatherer')).toBe(false);
    expect(c.isNewCard('shooting_star')).toBe(true);
    // 덱 틀에서 눌러 봤거나 딱지를 본 채 닫았으면 새 카드가 아니다 (만든 사람: '안 쓸 카드인데 계속 붙는 것도 좀')
    c.markSeen(['shooting_star']);
    expect(c.isNewCard('shooting_star')).toBe(false);
  });

  it('덱의 표지: 고른 카드가 덱에 있으면 그 카드, 없으면 가장 비싼 카드 (2027-01-01)', async () => {
    const c = await import('../collection');
    const base = (await import('../../engine')).getDeck('glass').cards;
    // 유리 기본 덱에서 가장 비싼 카드는 프리즘 드래곤 (8)
    expect(c.coverOf(base)).toBe('prism_dragon');
    expect(c.coverOf(base, 'glass_butterfly')).toBe('glass_butterfly');
    // 고른 카드가 덱에 없으면 고르지 않은 것과 같다
    expect(c.coverOf(base, 'star_gatherer')).toBe('prism_dragon');
    expect(c.coverOf(base.map(([id, n]) => [id, id === 'prism_dragon' ? 0 : n] as [string, number]))).toBe('glass_tower_giant');
    expect(c.coverOf([])).toBe('');
    const d = c.newDeck('glass');
    c.saveDeck(d.id, d.cards, 'lens_archer');
    expect(c.findDeck(d.id)!.cover).toBe('lens_archer');
    c.saveDeck(d.id, d.cards);
    expect(c.findDeck(d.id)!.cover).toBeUndefined();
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

  it('가속기: 정수만 넣으면 무작위, 카드를 넣으면 같은 세력의 같은 등급, 같은 등급 셋이면 한 등급 위', async () => {
    // 유리 언커먼 넷(나비 둘 + 성기사 둘)과 강철 언커먼 하나를 더 가졌다
    mem.set('materials-collection', JSON.stringify({ extra: { glass_butterfly: 2, glass_paladin: 2, rivet_soldier: 1 }, essence: 100, rv: 2 }));
    const c = await import('../collection');
    const { getDef } = await import('../../engine');
    expect(c.packs().map((p) => [p.name, !!p.locked])).toEqual([['기본 팩', false], ['시즌 1', true]]);
    expect(c.forecast('s1', []).ok).toBe(false);
    // 재료가 없으면 지금까지의 뽑기
    const none = c.forecast('base', []);
    expect([none.ok, none.odds, none.pool.length]).toEqual([true, c.DRAW_ODDS, 0]);
    // 한 장: 같은 세력, 같은 등급, 넣은 카드는 빼고. 확률의 합은 100
    const rar = getDef('glass_butterfly').rarity!;
    const one = c.forecast('base', ['glass_butterfly']);
    expect([one.ok, one.up, one.odds, one.factions]).toEqual([true, false, [[rar, 100]], ['유리']]);
    expect(one.pool.every(([id]) => getDef(id).faction === '유리' && getDef(id).rarity === rar && id !== 'glass_butterfly')).toBe(true);
    expect(one.pool.reduce((a, [, w]) => a + w, 0)).toBeCloseTo(100, 5);
    // 닮은 카드가 더 잘 나온다: 꼬리표나 종류가 같은 후보가 맨 앞, 아무것도 같지 않은 후보보다 크다
    const like = (id: string) => (getDef(id) as { tags?: string[] }).tags?.some((t) => (getDef('glass_butterfly') as { tags?: string[] }).tags?.includes(t)) || getDef(id).kind === getDef('glass_butterfly').kind;
    expect(like(one.pool[0][0])).toBe(true);
    const far = one.pool.find(([id]) => !like(id));
    if (far) expect(one.pool[0][1]).toBeGreaterThan(far[1]);
    // 같은 등급 셋: 한 등급 위가 확정
    const three = c.forecast('base', ['glass_butterfly', 'glass_butterfly', 'glass_paladin']);
    const upRar = ['C', 'UC', 'R', 'U'][['C', 'UC', 'R', 'U'].indexOf(rar) + 1];
    expect([three.ok, three.up, three.odds]).toEqual([true, true, [[upRar, 100]]]);
    // 두 장: 공통점(꼬리표)으로 좁혀진다. 유리의 인간 언커먼은 셋뿐이라 둘을 넣으면 남은 하나가 확정
    const two = c.forecast('base', ['lens_archer', 'mirror_shieldbearer']);
    expect([two.ok, two.up, two.focus, two.pool.map(([id, w]) => [id, Math.round(w)])]).toEqual([true, false, { tags: ['인간'], kind: '' }, [['prism_priest', 100]]]);
    // 같은 등급 셋도 공통점으로 좁혀진다: 인간 셋이면 인간 레어
    const aimed = c.forecast('base', ['lens_archer', 'mirror_shieldbearer', 'prism_priest']);
    expect([aimed.up, aimed.focus.tags, aimed.pool.every(([id]) => (getDef(id) as { tags?: string[] }).tags?.includes('인간'))]).toEqual([true, ['인간'], true]);
    // 꼬리표가 없는 둘은 종류로 좁혀진다: 실리콘의 강화 언커먼은 셋이라 둘을 넣으면 남은 하나
    const items = c.forecast('base', ['replicate', 'overclock']);
    expect([items.focus, items.pool.map(([id, w]) => [id, Math.round(w)])]).toEqual([{ tags: [], kind: 'item' }, [['reboot', 100]]]);
    // 공통점을 가진 다른 카드가 없으면 좁히지 않는다 (유리의 전술 언커먼은 둘뿐). 공통점이 없어도 마찬가지
    const spells = c.forecast('base', ['refraction', 'glare']);
    expect([spells.ok, spells.focus, spells.pool.length > 1]).toEqual([true, { tags: [], kind: '' }, true]);
    const apart = c.forecast('base', ['lens_archer', 'refraction']);
    expect([apart.ok, apart.focus, apart.pool.length > 1]).toEqual([true, { tags: [], kind: '' }, true]);
    // 세력이 섞이면 넣은 세력들에서만
    const mix = c.forecast('base', ['glass_butterfly', 'rivet_soldier']);
    expect(new Set(mix.pool.map(([id]) => getDef(id).faction))).toEqual(new Set(['유리', '강철']));
    // 돌린다: 재료는 사라지고 정수 10이 든다. 남는 것보다 많이는 못 넣는다
    expect(c.draw('base', ['rivet_soldier', 'rivet_soldier'])).toBeNull();
    const got = c.draw('base', ['glass_butterfly', 'glass_butterfly', 'glass_paladin'])!;
    expect([getDef(got).faction, getDef(got).rarity]).toEqual(['유리', upRar]);
    expect([c.extraOf('glass_butterfly'), c.extraOf('glass_paladin'), c.extraOf(got), c.wallet().essence]).toEqual([0, 1, 1, 90]);
    expect(c.draw('s1', [])).toBeNull();
    // 포함 시즌은 여럿을 함께 고를 수 있다: 잠긴 것은 빼고 열린 것의 카드를 모은다. 아무것도 안 고르면 돌릴 수 없다
    expect(c.forecast(['base', 's1'], []).count).toBe(c.forecast('base', []).count);
    expect([c.forecast([], []).ok, c.forecast([], []).why]).toEqual([false, '포함 시즌을 골라야 합니다.']);
    expect(c.forecast(['s1'], []).why).toMatch(/시나리오/);
  });

  it('가속기: 내 덱에 넣은 카드와 기본 덱의 카드는 재료가 아니다. 유니크 셋은 올릴 등급이 없다', async () => {
    const { getDef, getDeck } = await import('../../engine');
    const base = getDeck('glass').cards.map(([id, n]) => [id, id === 'glass_butterfly' ? n + 1 : n]);
    mem.set('materials-collection', JSON.stringify({ extra: { glass_butterfly: 2 }, essence: 100, rv: 2, decks: [{ id: 'g1', base: 'glass', name: '내 덱', cards: base }] }));
    const c = await import('../collection');
    // 두 장을 더 가졌지만 한 장은 내 덱에 넣었다
    expect(c.spare('glass_butterfly')).toBe(1);
    expect(c.spare('glass_paladin')).toBe(0);
    expect(c.spares()).toEqual([['glass_butterfly', 1]]);
    expect(c.draw('base', ['glass_butterfly', 'glass_butterfly'])).toBeNull();
    const u = getDeck('glass').cards.map(([id]) => id).find((id) => getDef(id).rarity === 'U')!;
    const f = c.forecast('base', [u, u, u]);
    expect([f.ok, f.why]).toEqual([false, '유니크보다 높은 등급은 없습니다.']);
  });
  it('무작위로 둘 때 세력마다 쓸 덱: 정해 두지 않았으면 마지막으로 출전한 덱, 한번 정하면 그대로, 지우면 다시 따라간다', async () => {
    let t = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (t += 1000));
    const c = await import('../collection');
    const a = c.newDeck('steel');
    const b = c.newDeck('steel');
    // 정해 둔 적이 없다: 기본 덱, 출전 덱을 바꾸면 따라간다
    expect(c.randomDeck('steel')).toBeUndefined();
    expect(c.randomList('steel')).toBeNull();
    c.setActive('steel', a.id);
    expect(c.randomDeck('steel')?.id).toBe(a.id);
    // 한번 정하면 출전 덱을 바꿔도 그대로다
    c.setRandomDeck('steel', b.id);
    c.setActive('steel', '');
    expect(c.randomDeck('steel')?.id).toBe(b.id);
    expect(c.randomList('steel')).toEqual(b.cards);
    expect(c.activeDeck('steel')).toBeUndefined();
    // 기본 덱으로 정해 둘 수도 있다 (마지막 출전 덱이 따로 있어도)
    c.setRandomDeck('steel', '');
    c.setActive('steel', a.id);
    expect(c.randomDeck('steel')).toBeUndefined();
    // 다른 세력의 덱을 넣어도 그 세력의 덱이 아니면 쓰지 않는다
    c.setRandomDeck('glass', a.id);
    expect(c.randomDeck('glass')).toBeUndefined();
    // 기기에 남는다
    c.setRandomDeck('steel', b.id);
    vi.resetModules();
    const c2 = await import('../collection');
    expect(c2.randomDeck('steel')?.id).toBe(b.id);
    // 정해 둔 덱을 지우면 다시 마지막으로 출전한 덱을 따라간다
    c2.removeDeck(b.id);
    expect(c2.randomDeck('steel')?.id).toBe(a.id);
    vi.restoreAllMocks();
  });

  it('내 덱은 세력을 가리지 않고 열둘까지, 만든 차례로 놓인다', async () => {
    let t = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (t += 1000));
    const c = await import('../collection');
    expect(c.MAX_MY_DECKS).toBe(12);
    const made: string[] = [];
    for (let k = 0; k < 12; k++) {
      expect(c.decksFull()).toBe(false);
      made.push(c.newDeck(['glass', 'steel', 'steel', 'plastic', 'glass'][k % 5]).id);
    }
    expect(c.decksFull()).toBe(true);
    expect(c.allMyDecks().map((d) => d.id)).toEqual(made);
    expect(c.myDecks('steel').length).toBe(5);
    c.removeDeck(made[3]);
    expect(c.decksFull()).toBe(false);
    vi.restoreAllMocks();
  });
});
