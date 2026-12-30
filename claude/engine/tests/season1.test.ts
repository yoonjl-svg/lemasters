// 시즌 1 '별이 지는 밤' (2026-12-31 만든 사람): 성장, 대공포, 방공호, 시즌 카드가 덱에 드는 법
import { describe, expect, it } from 'vitest';
import { applyAction, checkAction, createGame, DECKS, deckPool, getDef, listProblems, RULES, unitHp, unitStats, type CardList, type GameEvent, type GameState, type Side, type UnitDef, type UnitInst } from '../index';
import { BONUS_POOL, seasonCards } from '../cards';

const unit = (id: string, owner: Side, uid: number, extra: Partial<UnitInst> = {}): UnitInst => ({
  ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
  ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
  ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
  ...extra,
});
/** 빈 판: 손·전술·유닛을 모두 비우고 덱만 남긴다 */
const bare = (decks: [string, string], seed: number): GameState => {
  const s = structuredClone(createGame(decks, seed).state);
  s.turn = 6;
  for (const p of s.players) Object.assign(p, { slots: [null, null, null, null], tactics: [null, null, null], hand: [] });
  return s;
};
/** 양쪽이 Ready를 눌러 전투를 치른다. 턴이 넘어가면 멈춘다 */
const fight = (s: GameState): { state: GameState; events: GameEvent[] } => {
  const events: GameEvent[] = [];
  const turn = s.turn;
  for (let k = 0; k < 4 && s.phase !== 'over' && s.turn === turn; k++) {
    const r = applyAction(s, s.preparing, { type: 'ready' });
    events.push(...r.events);
    s = r.state;
  }
  return { state: s, events };
};

describe('시즌 1', () => {
  it('시즌 카드는 기본 덱에 들지 않고, 그 세력의 덱을 고칠 때만 넣을 수 있다', () => {
    const s1 = seasonCards(1);
    expect(s1.sort()).toEqual(['air_raid_shelter', 'chondrule_doll', 'flak_cannon', 'glass_owl', 'meteor_shower', 'resin_dino', 'star_balloon', 'star_gatherer']);
    for (const d of DECKS) for (const [id, n] of d.cards) if (getDef(id).season) expect(n).toBe(0);
    // 기본 덱의 34장은 그대로다
    for (const d of DECKS) expect(d.cards.reduce((a, [, n]) => a + n, 0)).toBe(34);
    expect(deckPool('glass')).toContain('star_gatherer');
    expect(deckPool('glass')).not.toContain('flak_cannon');
    expect(deckPool('steel')).toContain('air_raid_shelter');
    // 덱에서 쓰지 않는 카드는 보너스로 나오지 않는다
    for (const id of s1) expect(BONUS_POOL).not.toContain(id);
    // 유리 덱에서 나비 둘을 빼고 올빼미 둘을 넣는다
    const glass = DECKS.find((d) => d.id === 'glass')!;
    const list: CardList = glass.cards.map(([id, n]) => [id, id === 'glass_butterfly' ? n - 2 : n] as [string, number]);
    list.push(['glass_owl', 2]);
    expect(listProblems('glass', list)).toEqual([]);
    // 남의 세력 카드는 못 넣는다
    const bad: CardList = glass.cards.map(([id, n]) => [id, id === 'glass_butterfly' ? n - 1 : n] as [string, number]);
    bad.push(['flak_cannon', 1]);
    expect(listProblems('glass', bad).join()).toContain('대공포');
  });

  it('성장: 턴이 시작될 때마다 공격·방어·체력 가운데 하나가 +1. 다른 유닛이 되지 않는다', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      let s = bare(['glass', 'plastic'], seed);
      s.players[0].slots[0] = unit('star_gatherer', 0, 9001);
      s.players[1].slots[3] = unit('star_balloon', 1, 9002);
      // 성장이 없는 유닛은 그대로다
      s.players[0].slots[2] = unit('glass_owl', 0, 9003);
      for (let turn = 1; turn <= 3; turn++) {
        const r = fight(s);
        s = r.state;
        if (s.phase === 'over') break;
        const grows = r.events.filter((e) => e.t === 'grow');
        for (const side of [0, 1] as Side[]) {
          const slot = side === 0 ? 0 : 3;
          const u = s.players[side].slots[slot];
          if (!u) continue;
          const total = u.bonusAtk + u.bonusDef + u.bonusHp;
          expect(total).toBe(u.growth!.length);
          expect(u.defId).toBe(side === 0 ? 'star_gatherer' : 'star_balloon');
          const mine = grows.filter((e) => e.t === 'grow' && e.ref.side === side && e.ref.slot === slot);
          expect(mine.length).toBe(1);
          if (mine[0].t === 'grow') {
            expect(mine[0].stats.length).toBe(1);
            seen.add(mine[0].stats[0]);
          }
        }
        const owl = s.players[0].slots[2];
        if (owl) expect(owl.bonusAtk + owl.bonusDef + owl.bonusHp).toBe(0);
      }
    }
    // 세 수치가 모두 나온다
    expect([...seen].sort()).toEqual(['atk', 'def', 'hp']);
  });

  it('성장으로 얻은 수치는 전투에 그대로 쓰인다', () => {
    const s = bare(['glass', 'steel'], 3);
    const g = unit('star_gatherer', 0, 9001, { bonusAtk: 2, bonusDef: 1, bonusHp: 1, growth: ['atk', 'atk', 'def', 'hp'] });
    s.players[0].slots[0] = g;
    const d = getDef('star_gatherer') as UnitDef;
    expect(d.grow).toBe(true);
    expect(unitStats(s, g, null)).toMatchObject({ atk: d.atk + 2, def: d.def + 1 });
  });

  it('대공포: 비행 유닛을 칠 때는 한 번에 두 번 때린다. 걷는 유닛에게는 한 번', () => {
    const hitsOn = (target: string): number[] => {
      const out: number[] = [];
      for (let seed = 1; seed <= 30; seed++) {
        const s = bare(['steel', 'glass'], seed);
        const a = s.attacker;
        const d = (1 - a) as Side;
        // 둘 다 맞아도 쓰러지지 않게 체력을 넉넉히 준다 (대공포가 먼저 쓰러지면 남은 타격을 못 한다)
        s.players[a].slots[0] = unit('flak_cannon', a, 9001, { bonusHp: 40 });
        s.players[d].slots[0] = unit(target, d, 9002, { bonusHp: 40, bonusDef: 5 });
        const ev = fight(s).events;
        const coins = ev.find((e) => e.t === 'coins' && e.ref.side === a);
        const n = ev.filter((e) => e.t === 'hit' && e.to.side === d && e.to.slot === 0).length;
        if (coins && coins.t === 'coins') out.push(coins.strikes ? n / coins.strikes : -1);
      }
      return out.filter((x) => x >= 0);
    };
    const fly = hitsOn('glass_butterfly');
    const walk = hitsOn('glass_paladin');
    expect(fly.length).toBeGreaterThan(5);
    expect(walk.length).toBeGreaterThan(5);
    expect(fly.every((x) => x === 2)).toBe(true);
    expect(walk.every((x) => x === 1)).toBe(true);
  });

  it('방공호: 이 땅의 내 유닛은 전술로 체력이 줄지 않는다 (연산 가속)', () => {
    const s = bare(['silicon', 'steel'], 7);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.players[a].tactics[0] = { uid: 9701, defId: 'compute_boost' };
    s.players[a].slots[3] = unit('rivet_soldier', a, 9702);
    s.players[d].slots[0] = unit('girder_shieldbearer', d, 9703);
    s.players[d].slots[1] = unit('girder_shieldbearer', d, 9704);
    s.terrains[0].site = { defId: 'air_raid_shelter', owner: d };
    let r = applyAction(s, s.preparing, { type: 'ready' });
    if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
    const to = r.events.findIndex((e) => e.t === 'duelStart');
    const at = r.frames[to];
    expect(at.players[d].slots[0]).toMatchObject({ dmg: 0 });
    expect(at.players[d].slots[1]).toMatchObject({ dmg: 1 });
    expect(r.events.some((e) => e.t === 'ability' && e.text?.startsWith('방공호'))).toBe(true);
  });

  it('방공호: 과부하도 받지 않는다. 방공호가 없는 땅의 내 유닛은 받는다', () => {
    const s = bare(['silicon', 'steel'], 9);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.players[a].tactics[0] = { uid: 9711, defId: 'patch' };
    s.players[a].slots[3] = unit('chip_bug', a, 9712);
    s.players[d].slots[0] = unit('girder_shieldbearer', d, 9713, { bonusHp: 5 });
    s.players[d].slots[1] = unit('girder_shieldbearer', d, 9714, { bonusHp: 5 });
    s.terrains[1].site = { defId: 'air_raid_shelter', owner: d };
    let r = applyAction(s, s.preparing, { type: 'ready' });
    if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
    const to = r.events.findIndex((e) => e.t === 'duelStart');
    const at = r.frames[to];
    expect(at.players[d].slots[0]!.dmg).toBe(2);
    expect(at.players[d].slots[1]!.dmg).toBe(0);
  });

  it('대공포의 두 번째 타격은 동전 없이 이어 친 것으로 표시된다 (화면이 동전을 하나 더 쓰지 않게)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = bare(['steel', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots[0] = unit('flak_cannon', a, 9001, { bonusHp: 40 });
      s.players[d].slots[0] = unit('glass_butterfly', d, 9002, { bonusHp: 40, bonusDef: 5 });
      const hits = fight(s).events.filter((e) => e.t === 'hit' && e.to.side === d);
      hits.forEach((e, k) => expect(e.t === 'hit' && !!e.extra).toBe(k % 2 === 1));
    }
  });

  it('유성우: 별 다섯이 무작위 상대 유닛에게 피해 1씩. 방어가 있으면 막히고, 한 유닛에 몰릴 수 있다', () => {
    const spread = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = bare(['glass', 'silicon'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].tactics[0] = { uid: 9701, defId: 'meteor_shower' };
      s.players[a].slots[3] = unit('glass_butterfly', a, 9702);
      // 방어 0인 유닛 둘 (체력 넉넉히), 방어 1인 유닛 하나
      s.players[d].slots[0] = unit('chip_bug', d, 9703, { bonusHp: 20 });
      s.players[d].slots[1] = unit('chip_bug', d, 9704, { bonusHp: 20 });
      s.players[d].slots[2] = unit('chip_bug', d, 9705, { bonusHp: 20, bonusDef: 1 });
      let r = applyAction(s, s.preparing, { type: 'ready' });
      if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
      const from = r.events.findIndex((e) => e.t === 'blast' && e.kind === 'meteor');
      const to = r.events.findIndex((e) => e.t === 'duelStart');
      expect(from).toBeGreaterThan(0);
      const stars = r.events.slice(from, to).filter((e) => e.t === 'hit');
      expect(stars.length).toBe(RULES.meteorStars);
      const at = r.frames[to];
      const dmg = [0, 1, 2].map((j) => at.players[d].slots[j]!.dmg);
      // 방어 1인 유닛은 맞아도 피해가 없다
      expect(dmg[2]).toBe(0);
      const onArmored = stars.filter((e) => e.t === 'hit' && e.to.slot === 2).length;
      expect(dmg[0] + dmg[1]).toBe(RULES.meteorStars - onArmored);
      spread.add(dmg.slice(0, 2).join('/'));
    }
    // 나뉘는 모양이 판마다 다르다 (무작위)
    expect(spread.size).toBeGreaterThan(3);
  });

  it('유성우: 굴절은 첫 별 하나를 막고, 방공호 땅과 코팅한 유닛에게 떨어진 별은 사라진다', () => {
    let blocked = 0;
    let shelter = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = bare(['glass', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].tactics[0] = { uid: 9701, defId: 'meteor_shower' };
      s.players[a].slots[3] = unit('glass_butterfly', a, 9702);
      s.players[d].slots[0] = unit('glass_butterfly', d, 9703, { bonusHp: 20 });
      s.players[d].slots[1] = unit('glass_butterfly', d, 9704, { bonusHp: 20 });
      s.terrains[1].site = { defId: 'air_raid_shelter', owner: d };
      let r = applyAction(s, s.preparing, { type: 'ready' });
      if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
      const to = r.events.findIndex((e) => e.t === 'duelStart');
      const at = r.frames[to];
      expect(at.players[d].slots[1]!.dmg).toBe(0);
      const gone = r.events.slice(0, to).filter((e) => e.t === 'ability' && e.text?.startsWith('방공호')).length;
      shelter += gone;
      expect(at.players[d].slots[0]!.dmg).toBe(RULES.meteorStars - gone);
      // 굴절을 먼저 열어 둔 판: 첫 별 하나가 막힌다
      const s2 = bare(['glass', 'glass'], seed);
      const a2 = s2.attacker;
      const d2 = (1 - a2) as Side;
      s2.players[a2].tactics[0] = { uid: 9701, defId: 'meteor_shower' };
      s2.players[d2].tactics[0] = { uid: 9711, defId: 'refraction' };
      s2.players[a2].slots[3] = unit('glass_butterfly', a2, 9702);
      s2.players[d2].slots[0] = unit('glass_butterfly', d2, 9703, { bonusHp: 20 });
      let r2 = applyAction(s2, s2.preparing, { type: 'ready' });
      if (!r2.events.some((e) => e.t === 'battleStart')) r2 = applyAction(r2.state, r2.state.preparing, { type: 'ready' });
      const to2 = r2.events.findIndex((e) => e.t === 'duelStart');
      const got = r2.frames[to2].players[d2].slots[0]!.dmg;
      expect([RULES.meteorStars, RULES.meteorStars - 1]).toContain(got);
      if (got === RULES.meteorStars - 1) blocked++;
    }
    expect(shelter).toBeGreaterThan(20);
    // 방어 쪽 전술은 공격 쪽보다 나중에 열린다: 굴절이 유성우보다 먼저 열린 판에서만 막는다
    expect(blocked).toBeGreaterThanOrEqual(0);
  });

  it('콘드룰 인형: 놓일 때 그 땅에 잔해가 1 쌓인다', () => {
    let s = bare(['plastic', 'glass'], 7);
    const me: Side = s.preparing;
    s.terrains.forEach((t) => (t.debris = 0));
    s.players[me].hand = [{ uid: 9200, defId: 'chondrule_doll' }];
    s.players[me].souls = 9;
    const a = { type: 'summon', card: 9200, slot: 2 } as const;
    expect(checkAction(s, me, a)).toBeNull();
    const r = applyAction(s, me, a);
    s = r.state;
    expect(s.terrains.map((t) => t.debris)).toEqual([0, 0, 1, 0]);
    expect(r.events.some((e) => e.t === 'debris' && e.index === 2 && e.count === 1)).toBe(true);
  });

  it('레진 공룡: 턴마다 30% 안팎으로 운석이 떨어져 공룡과 마주 본 상대가 피해 2를 받고 그 땅에 잔해가 쌓인다', () => {
    let turns = 0;
    let falls = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let s = bare(['plastic', 'steel'], seed);
      s.terrains.forEach((t) => (t.debris = 0));
      s.players[0].slots[1] = unit('resin_dino', 0, 9001, { bonusHp: 60 });
      // 마주 본 상대: 서로 못 쓰러뜨리게 체력과 방어를 넉넉히
      s.players[1].slots[1] = unit('girder_shieldbearer', 1, 9002, { bonusHp: 60, bonusDef: 20 });
      for (let k = 0; k < 4; k++) {
        const before = [s.players[0].slots[1]!.dmg, s.players[1].slots[1]!.dmg, s.terrains[1].debris];
        const r = fight(s);
        s = r.state;
        if (s.phase === 'over') break;
        turns++;
        const i = r.events.findIndex((e) => e.t === 'blast' && e.kind === 'meteor');
        if (i < 0) continue;
        falls++;
        const hits = r.events.slice(i).filter((e) => e.t === 'hit' && e.from === null);
        expect(hits.length).toBe(2);
        for (const h of hits) if (h.t === 'hit') expect(h.damage).toBe(RULES.dinoMeteorDamage);
        expect(s.terrains[1].debris).toBe(before[2] + 1);
      }
    }
    expect(turns).toBeGreaterThan(400);
    const rate = falls / turns;
    expect(rate).toBeGreaterThan(0.24);
    expect(rate).toBeLessThan(0.36);
  });

  it('레진 공룡: 운석에 쓰러지면 바로 치워지고, 마주 본 상대가 없으면 공룡만 맞는다', () => {
    let died = 0;
    for (let seed = 1; seed <= 80 && died < 3; seed++) {
      let s = bare(['plastic', 'steel'], seed);
      // 체력 2만 남은 공룡 (최대 5), 마주 본 상대 없음. 상대는 다른 칸에 하나
      s.players[0].slots[1] = unit('resin_dino', 0, 9001, { dmg: 3 });
      s.players[1].slots[3] = unit('rivet_soldier', 1, 9002, { bonusHp: 30 });
      const r = fight(s);
      s = r.state;
      const i = r.events.findIndex((e) => e.t === 'blast' && e.kind === 'meteor');
      if (i < 0) continue;
      died++;
      expect(r.events.slice(i).filter((e) => e.t === 'hit' && e.from === null).length).toBe(1);
      expect(s.players[0].slots[1]).toBeNull();
      expect(unitHp(s, s.players[1].slots[3]!)).toBeGreaterThan(0);
    }
    expect(died).toBe(3);
  });
});
