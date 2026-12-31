// 시즌 1 '별이 지는 밤' (2026-12-31 만든 사람): 성장, 대공포, 방공호, 시즌 카드가 덱에 드는 법
import { describe, expect, it } from 'vitest';
import { ALL_DECKS, applyAction, checkAction, createGame, DECKS, deckPool, getDef, listProblems, RULES, unitHp, unitStats, type CardList, type GameEvent, type GameState, type Side, type UnitDef, type UnitInst } from '../index';
import { BONUS_POOL, burstId, seasonCards } from '../cards';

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
    expect(s1.sort()).toEqual(['air_raid_shelter', 'chondrule_doll', 'flak_cannon', 'glass_owl', 'meteor_dino', 'meteor_shower', 'star_balloon', 'star_gatherer']);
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

  it('대공포: 비행 유닛과 결투할 때 공격이 두 배. 걷는 유닛에게는 그대로', () => {
    expect(RULES.flakMode).toBe('double');
    const d0 = getDef('flak_cannon') as UnitDef;
    expect([d0.atk, d0.def, d0.hp]).toEqual([3, 0, 4]);
    for (const [target, want] of [['drone_scout', d0.atk * 2], ['chip_bug', d0.atk]] as [string, number][]) {
      const seen = new Set<number>();
      for (let seed = 1; seed <= 20; seed++) {
        const s = bare(['steel', 'silicon'], seed);
        const a = s.attacker;
        const d = (1 - a) as Side;
        s.players[a].slots[0] = unit('flak_cannon', a, 9001, { bonusHp: 40 });
        s.players[d].slots[0] = unit(target, d, 9002, { bonusHp: 60 });
        for (const e of fight(s).events) if (e.t === 'hit' && e.to.side === d && e.to.slot === 0) seen.add(e.damage);
      }
      expect([...seen]).toEqual([want]);
    }
  });

  it('대공포: 암흑 헤일로와 헤일로가 자라는 별은 비행이다 (대공포가 듣는다). 백색왜성과 중성자별은 아니다', () => {
    for (const id of ['dm_halo', 'dm_cloud', 'dm_protostar', 'dm_mainseq', 'dm_giant', 'dm_supergiant']) expect((getDef(id) as UnitDef).flying).toBe(true);
    for (const id of ['dm_dwarf', 'dm_neutron']) expect((getDef(id) as UnitDef).flying).toBe(false);
    for (let seed = 1; seed <= 20; seed++) {
      const s = bare(['steel', 'dark'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots[0] = unit('flak_cannon', a, 9001, { bonusHp: 40 });
      // 방어 4인 주계열성: 공격 3으로는 하나도 안 들어가지만 두 배(6)면 2씩 들어간다
      s.players[d].slots[0] = unit('dm_mainseq', d, 9002, { cardId: 'dm_halo', stage: 3, bonusAtk: 1, bonusDef: 4, bonusHp: 30 });
      const hits = fight(s).events.filter((e) => e.t === 'hit' && e.to.side === d && e.to.slot === 0 && e.from?.side === a);
      for (const h of hits) if (h.t === 'hit') expect(h.damage).toBe(2);
    }
  });

  it('대공포: 강화를 붙일 수 없다 (내 강화도 상대의 강화도)', () => {
    const s = bare(['steel', 'glass'], 4);
    const me: Side = s.preparing;
    const foe = (1 - me) as Side;
    s.players[me].slots[0] = unit('flak_cannon', me, 9001);
    s.players[me].slots[1] = unit('rivet_soldier', me, 9002);
    s.players[me].hand = [{ uid: 9100, defId: 'hammer' }];
    s.players[me].souls = 9;
    expect(checkAction(s, me, { type: 'equip', card: 9100, slot: 0 })).toBe('대공포에는 강화를 쓸 수 없다');
    expect(checkAction(s, me, { type: 'equip', card: 9100, slot: 1 })).toBeNull();
    // 상대가 대공포에 착색을 바르지도 못한다
    const s2 = bare(['glass', 'steel'], 4);
    const g: Side = s2.preparing;
    s2.players[(1 - g) as Side].slots[2] = unit('flak_cannon', (1 - g) as Side, 9003);
    s2.players[g].hand = [{ uid: 9101, defId: 'staining' }];
    s2.players[g].souls = 9;
    expect(checkAction(s2, g, { type: 'equip', card: 9101, slot: 2, enemy: true })).toBe('대공포에는 강화를 쓸 수 없다');
    void foe;
  });

  it("대공포 (지난 판 'pierce'): 비행 유닛을 칠 때 방어를 무시한다", () => {
    RULES.flakMode = 'pierce';
    try {
      const atk = (getDef('flak_cannon') as UnitDef).atk;
      for (const [target, want] of [['drone_scout', atk], ['chip_bug', 0]] as [string, number][]) {
        const seen = new Set<number>();
        for (let seed = 1; seed <= 12; seed++) {
          const s = bare(['steel', 'silicon'], seed);
          const a = s.attacker;
          const d = (1 - a) as Side;
          s.players[a].slots[0] = unit('flak_cannon', a, 9001, { bonusHp: 40 });
          s.players[d].slots[0] = unit(target, d, 9002, { bonusHp: 60, bonusDef: 9 });
          for (const e of fight(s).events) if (e.t === 'hit' && e.to.side === d && e.to.slot === 0) seen.add(e.damage);
        }
        expect([...seen]).toEqual([want]);
      }
    } finally {
      RULES.flakMode = 'double';
    }
  });

  it("대공포 (지난 판 'barrage'): 전투가 시작될 때 모든 상대 비행 유닛의 체력을 1 깎는다", () => {
    RULES.flakMode = 'barrage';
    try {
      for (let seed = 1; seed <= 6; seed++) {
        const s = bare(['steel', 'silicon'], seed);
        const a = s.attacker;
        const d = (1 - a) as Side;
        s.players[a].slots[0] = unit('flak_cannon', a, 9001, { bonusHp: 40 });
        s.players[d].slots[1] = unit('drone_scout', d, 9002, { bonusHp: 20, bonusDef: 9 });
        s.players[d].slots[2] = unit('drone_scout', d, 9003, { bonusHp: 20, bonusDef: 9 });
        s.players[d].slots[3] = unit('chip_bug', d, 9004, { bonusHp: 20 });
        let r = applyAction(s, s.preparing, { type: 'ready' });
        if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
        const to = r.events.findIndex((e) => e.t === 'duelStart' || e.t === 'lifeHit');
        const at = r.frames[to > 0 ? to : r.frames.length - 1];
        expect([1, 2, 3].map((j) => at.players[d].slots[j]!.dmg)).toEqual([1, 1, 0]);
      }
    } finally {
      RULES.flakMode = 'double';
    }
  });

  it("대공포 (지난 판 'twice'): 비행 유닛을 칠 때 타격 하나마다 한 번 더 치고, 그 타격은 동전 없이 이어 친 것으로 표시된다", () => {
    RULES.flakMode = 'twice';
    try {
      for (let seed = 1; seed <= 12; seed++) {
        const s = bare(['steel', 'silicon'], seed);
        const a = s.attacker;
        const d = (1 - a) as Side;
        s.players[a].slots[0] = unit('flak_cannon', a, 9001, { bonusHp: 40 });
        s.players[d].slots[0] = unit('drone_scout', d, 9002, { bonusHp: 60 });
        const ev = fight(s).events;
        const hits = ev.filter((e) => e.t === 'hit' && e.to.side === d);
        const coins = ev.find((e) => e.t === 'coins' && e.ref.side === a);
        if (coins && coins.t === 'coins') expect(hits.length).toBe(coins.strikes * 2);
        hits.forEach((e, k) => expect(e.t === 'hit' && !!e.extra).toBe(k % 2 === 1));
      }
    } finally {
      RULES.flakMode = 'double';
    }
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

  it('유성우: 별 넷이 무작위 상대 유닛에게 하나씩 떨어져 체력을 1씩 깎는다. 방어가 높아도 그대로 깎이고, 한 유닛에 몰릴 수 있다', () => {
    const spread = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = bare(['glass', 'silicon'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].tactics[0] = { uid: 9701, defId: 'meteor_shower' };
      s.players[a].slots[3] = unit('glass_butterfly', a, 9702);
      // 방어 0인 유닛 둘, 방어 5인 유닛 하나 (체력 넉넉히)
      s.players[d].slots[0] = unit('chip_bug', d, 9703, { bonusHp: 20 });
      s.players[d].slots[1] = unit('chip_bug', d, 9704, { bonusHp: 20 });
      s.players[d].slots[2] = unit('chip_bug', d, 9705, { bonusHp: 20, bonusDef: 5 });
      let r = applyAction(s, s.preparing, { type: 'ready' });
      if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
      const from = r.events.findIndex((e) => e.t === 'blast' && e.kind === 'meteor');
      const to = r.events.findIndex((e) => e.t === 'duelStart');
      expect(from).toBeGreaterThan(0);
      const stars = r.events.slice(from, to).filter((e) => e.t === 'hit');
      expect(stars.length).toBe(RULES.meteorStars);
      for (const e of stars) if (e.t === 'hit') expect(e.damage).toBe(RULES.meteorDamage);
      const at = r.frames[to];
      const dmg = [0, 1, 2].map((j) => at.players[d].slots[j]!.dmg);
      // 방어 5인 유닛도 맞은 만큼 그대로 깎인다
      expect(dmg[2]).toBe(stars.filter((e) => e.t === 'hit' && e.to.slot === 2).length);
      expect(dmg[0] + dmg[1] + dmg[2]).toBe(RULES.meteorStars);
      spread.add(dmg.join('/'));
    }
    // 나뉘는 모양이 판마다 다르다 (무작위)
    expect(spread.size).toBeGreaterThan(5);
  });

  it('유성우: 체력 깎기라 굴절이 막지 못하고 깨짐도 없다. 방공호 땅과 코팅한 유닛에게 떨어진 별은 사라진다', () => {
    let shelter = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = bare(['glass', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].tactics[0] = { uid: 9701, defId: 'meteor_shower' };
      s.players[d].tactics[0] = { uid: 9711, defId: 'refraction' };
      s.players[a].slots[3] = unit('glass_butterfly', a, 9702);
      // 깨짐 2인 나비: 별이 여러 번 떨어져도 깨지지 않는다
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
      expect(r.events.slice(0, to).some((e) => e.t === 'hit' && e.shattered)).toBe(false);
    }
    expect(shelter).toBeGreaterThan(20);
  });

  it('방공호: 초신성 폭발이 이 땅의 내 유닛의 수치를 깎지 못한다 (암흑물질과 싸울 때)', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = bare(['dark', 'steel'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].tactics[0] = { uid: 9721, defId: burstId(6, 0) };
      s.players[a].slots[3] = unit('dm_cloud', a, 9722, { cardId: 'dm_halo', stage: 1, bonusHp: 9 });
      s.players[d].slots[0] = unit('girder_shieldbearer', d, 9723);
      s.players[d].slots[1] = unit('girder_shieldbearer', d, 9724);
      s.terrains[0].site = { defId: 'air_raid_shelter', owner: d };
      let r = applyAction(s, s.preparing, { type: 'ready' });
      if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
      const k = r.events.findIndex((e) => e.t === 'grow' && e.drain);
      expect(k).toBeGreaterThan(0);
      const at = r.frames[k];
      const lost = (u: UnitInst) => 0 - (u.bonusAtk + u.bonusDef + u.bonusHp);
      expect(lost(at.players[d].slots[0]!)).toBe(0);
      expect(lost(at.players[d].slots[1]!)).toBe(6);
    }
  });

  it('방공호: 미세플라스틱이 이 땅의 유닛의 방어를 깎지 못한다 (문구: 전술로 스탯이 깎이지 않는다)', () => {
    const s = bare(['plastic', 'steel'], 5);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.terrains.forEach((x) => (x.debris = 2));
    s.players[a].tactics[0] = { uid: 9731, defId: 'microplastic' };
    s.players[a].slots[0] = unit('block_soldier', a, 9732, { bonusHp: 20 });
    s.players[a].slots[1] = unit('block_soldier', a, 9733, { bonusHp: 20 });
    s.players[d].slots[0] = unit('girder_shieldbearer', d, 9734, { bonusHp: 20 });
    s.players[d].slots[1] = unit('girder_shieldbearer', d, 9735, { bonusHp: 20 });
    s.terrains[0].site = { defId: 'air_raid_shelter', owner: d };
    const ev = fight(s).events;
    const cut = ev.filter((e) => e.t === 'ability' && e.text?.startsWith('미세플라스틱') && e.mod?.def);
    expect(cut.map((e) => e.t === 'ability' && e.ref.slot)).toEqual([1]);
    expect(ev.some((e) => e.t === 'ability' && e.text === '방공호: 미세플라스틱 막음' && e.ref.slot === 0)).toBe(true);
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

  it('이리듐 공룡: 턴마다 50% 안팎으로 운석이 떨어져 공룡과 마주 본 유닛의 체력을 2 깎는다 (방어 무시, 잔해는 쌓이지 않는다)', () => {
    let turns = 0;
    let falls = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let s = bare(['plastic', 'steel'], seed);
      s.terrains.forEach((t) => (t.debris = 0));
      s.players[0].slots[1] = unit('meteor_dino', 0, 9001, { bonusHp: 60 });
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
        expect(s.terrains[1].debris).toBe(before[2]);
      }
    }
    expect(turns).toBeGreaterThan(400);
    const rate = falls / turns;
    expect(rate).toBeGreaterThan(0.44);
    expect(rate).toBeLessThan(0.56);
  });

  it('이리듐 공룡: 운석에 쓰러지면 바로 치워지고, 마주 본 상대가 없으면 공룡만 맞는다', () => {
    let died = 0;
    for (let seed = 1; seed <= 80 && died < 3; seed++) {
      let s = bare(['plastic', 'steel'], seed);
      // 체력 2만 남은 공룡, 마주 본 상대 없음. 상대는 다른 칸에 하나
      s.players[0].slots[1] = unit('meteor_dino', 0, 9001, { dmg: (getDef('meteor_dino') as UnitDef).hp - 2 });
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

  it('카드 문구 (docs/card-text.md): 피해와 체력 깎기를 풀어 쓰지 않고, 공격·방어·체력을 함께 부를 때는 스탯', () => {
    for (const d of ALL_DECKS)
      for (const [id] of d.cards) {
        const c = getDef(id);
        for (const text of [c.text, c.short ?? '']) {
          // '피해'는 방어로 깎이는 것, '체력을 n 깎는다'는 방어를 무시하는 것: 그 풀이를 덧붙이지 않는다
          expect(text, `${c.name}: ${text}`).not.toMatch(/방어로 (줄|깎)|방어 무시 피해|방어로 줄지/);
          // 셋을 늘어놓지 않는다
          expect(text, `${c.name}: ${text}`).not.toMatch(/공격\s*[·,]\s*방어\s*[·,]\s*체력/);
          // 시즌 카드는 '수치'·'능력치'라고 쓰지 않는다 (기존 카드의 문구는 그대로 둔다)
          if (c.season) expect(text, `${c.name}: ${text}`).not.toMatch(/수치|능력치/);
        }
      }
  });
});
