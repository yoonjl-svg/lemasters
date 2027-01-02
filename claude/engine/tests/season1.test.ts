// 시즌 1 '별이 지는 밤' (2026-12-31 만든 사람): 성장, 떨어지는 별, 시즌 카드가 덱에 드는 법.
// 같은 날 밤 세력별 신규 카드를 넷에서 셋으로 줄였다: 천체 망원경, 방공호, 궤도 계산, 플라네타륨을 뺐다 (그 시험은 커밋 2170653에 있다)
import { describe, expect, it } from 'vitest';
import { ALL_DECKS, applyAction, checkAction, createGame, DECKS, deckPool, getDef, listProblems, RULES, unitHp, unitStats, type CardList, type GameEvent, type GameState, type Side, type UnitDef, type UnitInst } from '../index';
import { BONUS_POOL, NEUTRAL_CARDS, alloyId, seasonCards } from '../cards';
import { killNow } from '../game';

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
    // 세력마다 셋, 중립 둘: 열넷 (2026-12-31 밤 만든 사람: '신규 카드는 세력별 셋으로 하자')
    expect(s1.length).toBe(14);
    for (const f of ['유리', '강철', '실리콘', '플라스틱']) expect(s1.filter((id) => getDef(id).faction === f).length, f).toBe(3);
    // 뺀 카드는 카드 목록에 없다
    for (const id of ['star_telescope', 'air_raid_shelter', 'orbit_calc', 'planetarium']) expect(() => getDef(id), id).toThrow();
    expect(s1.filter((id) => getDef(id).faction === '중립').sort()).toEqual(['shooting_star', 'star_shard']);
    expect([...NEUTRAL_CARDS].sort()).toEqual(['shooting_star', 'star_shard']);
    for (const d of DECKS) for (const [id, n] of d.cards) if (getDef(id).season) expect(n).toBe(0);
    // 기본 덱의 34장은 그대로다
    for (const d of DECKS) expect(d.cards.reduce((a, [, n]) => a + n, 0)).toBe(34);
    expect(deckPool('glass')).toContain('star_gatherer');
    expect(deckPool('glass')).not.toContain('flak_cannon');
    expect(deckPool('steel')).toContain('meteoric_sword');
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
    // 중립 카드는 어느 세력의 덱에나 넣을 수 있다 (등급 제한은 그대로: 레어 3장까지, 2027-01-02부터)
    for (const d of DECKS) {
      for (const id of NEUTRAL_CARDS) expect(deckPool(d.id)).toContain(id);
      const cheap = d.cards.filter(([id, n]) => n >= 3 && getDef(id).kind === 'unit')[0][0];
      const mix: CardList = d.cards.map(([id, n]) => [id, id === cheap ? n - 3 : n] as [string, number]);
      mix.push(['shooting_star', 3]);
      expect(listProblems(d.id, mix), d.id).toEqual([]);
      // 넉 장은 잡는다: 다른 카드 한 장을 더 덜어 34장을 맞춘다
      const other = d.cards.filter(([id, n]) => n >= 1 && id !== cheap)[0][0];
      const over: CardList = d.cards.map(([id, n]) => [id, id === cheap ? n - 3 : id === other ? n - 1 : n] as [string, number]);
      over.push(['shooting_star', 4]);
      expect(listProblems(d.id, over).join(), d.id).toContain('별똥별: 4장');
    }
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

  it('유성우: 체력 깎기라 굴절이 막지 못하고 깨짐도 없다. 코팅한 유닛에게 떨어진 별은 사라진다', () => {
    let blocked = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = bare(['glass', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].tactics[0] = { uid: 9701, defId: 'meteor_shower' };
      s.players[d].tactics[0] = { uid: 9711, defId: 'refraction' };
      s.players[a].slots[3] = unit('glass_butterfly', a, 9702);
      // 깨짐 2인 나비: 별이 여러 번 떨어져도 깨지지 않는다
      s.players[d].slots[0] = unit('glass_butterfly', d, 9703, { bonusHp: 20 });
      s.players[d].slots[1] = unit('glass_butterfly', d, 9704, { bonusHp: 20, items: [{ uid: 9100, defId: 'coating' }] });
      let r = applyAction(s, s.preparing, { type: 'ready' });
      if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
      const to = r.events.findIndex((e) => e.t === 'duelStart');
      const at = r.frames[to];
      expect(at.players[d].slots[1]!.dmg).toBe(0);
      const gone = r.events.slice(0, to).filter((e) => e.t === 'ability' && e.text === '코팅: 유성우 튕겨냄').length;
      blocked += gone;
      expect(at.players[d].slots[0]!.dmg).toBe(RULES.meteorStars - gone);
      expect(r.events.slice(0, to).some((e) => e.t === 'hit' && e.shattered)).toBe(false);
    }
    expect(blocked).toBeGreaterThan(20);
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

  // ── 남은 열 장 (2026-12-31 만든 사람: '이 초안대로 만들기 시작해') ──
  it("운철 검: 공격 +1. 공격할 때 결투마다 처음 친 유닛의 무작위 스탯 −1. 반격으로는 나가지 않는다 (2027-01-01 만든 사람: '공격받은 유닛을 대상으로 해. 결투당 1회. 즉 반격으론 안 나가')", () => {
    expect(RULES.swordMode).toBe('drainAtk');
    const drains = (r: { events: { t: string; text?: string; ref?: { side: number; slot: number } }[] }, side: number, slot: number) =>
      r.events.filter((e) => e.t === 'ability' && (e.text ?? '').startsWith('운철 검: ') && e.ref?.side === side && e.ref?.slot === slot).length;
    const seen = new Set<string>();
    let hit = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const s = bare(['steel', 'glass'], seed);
      s.attacker = 0;
      s.preparing = 0;
      // 0번 자리가 공격한다. 전투에서 쓰러지지 않게 체력을 넉넉히
      const u = unit('rivet_soldier', 0, 9001, { bonusHp: 90, items: [{ uid: 9100, defId: 'meteoric_sword' }] });
      s.players[0].slots[0] = u;
      s.players[0].slots[1] = unit('rivet_soldier', 0, 9002, { bonusHp: 90 });
      // 검을 든 유닛과 결투하는 유닛(1번 칸), 검이 없는 유닛과 결투하는 유닛(2번 칸), 결투하지 않는 유닛(3번 칸)
      s.players[1].slots[0] = unit('glass_tower_giant', 1, 9003, { bonusHp: 30 });
      s.players[1].slots[1] = unit('glass_tower_giant', 1, 9004, { bonusHp: 30 });
      s.players[1].slots[2] = unit('glass_tower_giant', 1, 9005, { bonusHp: 30 });
      const d = getDef('rivet_soldier') as UnitDef;
      expect(unitStats(s, u, null).atk).toBe(d.atk + 1);
      const r = fight(s);
      const foe = r.state.players[1].slots[0]!;
      const sum = (x: UnitInst) => x.bonusAtk + x.bonusDef + x.bonusHp;
      // 검을 든 유닛이 한 번이라도 쳤으면 맞은 유닛의 스탯 하나가 1 깎이고 남는다. 여러 번 쳐도 결투마다 한 번
      const struck = r.events.some((e) => e.t === 'coins' && e.ref.side === 0 && e.ref.slot === 0 && e.strikes > 0);
      expect(drains(r, 1, 0)).toBe(struck ? 1 : 0);
      expect(sum(foe)).toBe(struck ? 29 : 30);
      if (struck) {
        hit++;
        seen.add(foe.bonusAtk < 0 ? 'atk' : foe.bonusDef < 0 ? 'def' : 'hp');
      }
      // 다른 칸은 그대로다. 턴이 넘어가도 더 깎이지 않는다 (매 턴 깎던 것은 지난 방식)
      expect(sum(r.state.players[1].slots[1]!)).toBe(30);
      expect(sum(r.state.players[1].slots[2]!)).toBe(30);
      expect(r.state.players[0].slots[0]!.growth).toBeUndefined();
    }
    expect(hit).toBeGreaterThan(12);
    expect([...seen].sort()).toEqual(['atk', 'def', 'hp']);
    // 방어하며 되받아칠 때는 나가지 않는다: 1번 자리가 공격하고 검은 0번 자리(방어 쪽)에 있다
    for (let seed = 1; seed <= 12; seed++) {
      const s = bare(['steel', 'glass'], seed);
      s.attacker = 1;
      s.preparing = 1;
      s.players[0].slots[0] = unit('rivet_soldier', 0, 9001, { bonusHp: 90, items: [{ uid: 9100, defId: 'meteoric_sword' }] });
      s.players[1].slots[0] = unit('glass_tower_giant', 1, 9003, { bonusHp: 30 });
      const r = fight(s);
      expect(drains(r, 1, 0)).toBe(0);
      const foe = r.state.players[1].slots[0]!;
      expect(foe.bonusAtk + foe.bonusDef + foe.bonusHp).toBe(30);
    }
    // 장비다 (용광로가 녹일 수 있다). 녹인 합금도 깎는다
    expect((getDef('meteoric_sword') as { sub: string }).sub).toBe('장비');
    const id = alloyId(['meteoric_sword', 'hammer']);
    expect(getDef(id).text).toContain('공격 +3. 공격할 때 결투마다 처음 친 유닛의 무작위 스탯 −1.');
    let n = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s2 = bare(['steel', 'glass'], seed);
      s2.attacker = 0;
      s2.preparing = 0;
      s2.players[0].slots[0] = unit('rivet_soldier', 0, 9003, { bonusHp: 90, items: [{ uid: 9101, defId: id }] });
      s2.players[1].slots[0] = unit('glass_tower_giant', 1, 9004, { bonusHp: 60 });
      n += drains(fight(s2), 1, 0);
    }
    expect(n).toBeGreaterThan(4);
  });

  it("운철 검: 총동원으로 한 턴에 두 번 결투하면 결투마다 한 번씩, 두 번 깎는다 (2027-01-01 만든 사람: '두 번 치면 두 번 발동하는 거야. 개별 결투니까')", () => {
    let twice = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const s = bare(['steel', 'glass'], seed);
      s.attacker = 0;
      s.preparing = 0;
      s.players[0].slots[0] = unit('rivet_soldier', 0, 9001, { bonusHp: 90, items: [{ uid: 9100, defId: 'meteoric_sword' }] });
      s.players[1].slots[0] = unit('glass_tower_giant', 1, 9003, { bonusHp: 60 });
      s.players[0].tactics[0] = { uid: 9200, defId: 'mobilization' };
      const r = fight(s);
      // 검을 든 유닛이 한 번이라도 친 결투의 수만큼 깎인다
      const duels = r.events.filter((e) => e.t === 'coins' && e.ref.side === 0 && e.ref.slot === 0);
      expect(duels.length).toBe(2);
      const struck = duels.filter((e) => e.t === 'coins' && e.strikes > 0).length;
      const n = r.events.filter((e) => e.t === 'ability' && e.text.startsWith('운철 검: ') && e.ref.side === 1 && e.ref.slot === 0).length;
      expect(n).toBe(struck);
      if (n === 2) twice++;
    }
    expect(twice).toBeGreaterThan(3);
  });

  it('운철 검: 0인 스탯은 깎지 않고, 체력이 0이 되면 쓰러진다. 신기루는 깎이지 않는다', () => {
    // 공격 0 · 방어 0 · 체력 1인 유닛: 깎을 것이 체력뿐이라 쓰러진다. 검을 든 유닛의 공격은 0이라 피해로는 쓰러지지 않는다
    let felled = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = bare(['steel', 'silicon'], seed);
      s.attacker = 0;
      s.preparing = 0;
      s.players[0].slots[2] = unit('rivet_soldier', 0, 9001, { bonusHp: 90, bonusAtk: -2, items: [{ uid: 9100, defId: 'meteoric_sword' }] });
      s.players[1].slots[2] = unit('chip_bug', 1, 9002, { bonusAtk: -1, dmg: 1 });
      expect(unitStats(s, s.players[0].slots[2]!, null).atk).toBe(0);
      expect(unitHp(s, s.players[1].slots[2]!)).toBe(1);
      const r = fight(s);
      const struck = r.events.some((e) => e.t === 'coins' && e.ref.side === 0 && e.ref.slot === 2 && e.strikes > 0);
      if (!struck) {
        expect(r.events.some((e) => e.t === 'ability' && e.text.startsWith('운철 검: '))).toBe(false);
        continue;
      }
      felled++;
      expect(r.events.some((e) => e.t === 'ability' && e.text === '운철 검: 체력 −1')).toBe(true);
      expect(r.events.some((e) => e.t === 'death' && e.ref.side === 1 && e.ref.slot === 2)).toBe(true);
    }
    expect(felled).toBeGreaterThan(3);
    // 신기루
    const s2 = bare(['steel', 'glass'], 22);
    s2.attacker = 0;
    s2.preparing = 0;
    s2.players[0].slots[1] = unit('rivet_soldier', 0, 9005, { bonusHp: 90, items: [{ uid: 9102, defId: 'meteoric_sword' }] });
    s2.players[1].slots[1] = unit('mirage_image', 1, 9006);
    const r2 = fight(s2);
    expect(r2.events.some((e) => e.t === 'ability' && e.text.startsWith('운철 검: '))).toBe(false);
  });

  it("운철 검 (지난 방식 'drainTurn'): 매 턴 마주 본 유닛의 무작위 스탯 −1", () => {
    RULES.swordMode = 'drainTurn';
    try {
      let s = bare(['steel', 'glass'], 5);
      s.players[0].slots[0] = unit('rivet_soldier', 0, 9001, { bonusHp: 90, items: [{ uid: 9100, defId: 'meteoric_sword' }] });
      s.players[1].slots[0] = unit('glass_tower_giant', 1, 9003, { bonusHp: 30 });
      s.players[1].slots[2] = unit('glass_tower_giant', 1, 9004, { bonusHp: 30 });
      s = fight(s).state;
      const foe = s.players[1].slots[0]!;
      const far = s.players[1].slots[2]!;
      expect(foe.bonusAtk + foe.bonusDef + foe.bonusHp).toBe(29);
      expect(far.bonusAtk + far.bonusDef + far.bonusHp).toBe(30);
    } finally {
      RULES.swordMode = 'drainAtk';
    }
  });

  it("운철 검 (지난 방식 'grow'): 든 유닛이 매 턴 무작위 스탯 +1", () => {
    RULES.swordMode = 'grow';
    try {
      let s = bare(['steel', 'glass'], 8);
      s.players[0].slots[0] = unit('rivet_soldier', 0, 9001, { bonusHp: 90, items: [{ uid: 9100, defId: 'meteoric_sword' }] });
      s.players[1].slots[0] = unit('glass_tower_giant', 1, 9003, { bonusHp: 30 });
      s = fight(s).state;
      expect(s.players[0].slots[0]!.growth?.length).toBe(1);
      const foe = s.players[1].slots[0]!;
      expect(foe.bonusAtk + foe.bonusDef + foe.bonusHp).toBe(30);
    } finally {
      RULES.swordMode = 'drainAtk';
    }
  });

  it('운석 파수꾼 2/1/2, 궤도 요격기 6/3/5 비행 (능력 없음. 처음 이름은 탐사선)', () => {
    const a = getDef('meteor_sentinel') as UnitDef;
    expect([a.cost, a.atk, a.def, a.hp, a.rarity, a.text]).toEqual([2, 2, 1, 2, 'C', '']);
    const b = getDef('space_probe') as UnitDef;
    expect([b.cost, b.atk, b.def, b.hp, b.rarity, b.text]).toEqual([7, 6, 3, 5, 'C', '']);
    expect(b.flying).toBe(true);
    expect(b.tags).toEqual(['기계', '비행']);
  });

  it('탐사 로버: 쓰러지면 덱에서 가장 위의 유닛 카드 1장을 뽑는다. 덱에 유닛 카드가 없으면 아무 일도 없다', () => {
    const s = bare(['silicon', 'glass'], 10);
    s.players[0].slots[2] = unit('probe_rover', 0, 9001);
    s.players[0].deck = [
      { uid: 9200, defId: 'compute_boost' },
      { uid: 9201, defId: 'overclock' },
      { uid: 9202, defId: 'hologram_knight' },
      { uid: 9203, defId: 'chip_bug' },
    ];
    const r = killNow(s, { side: 0, slot: 2 });
    expect(r.state.players[0].hand.map((c) => c.defId)).toEqual(['hologram_knight']);
    expect(r.state.players[0].deck.map((c) => c.defId)).toEqual(['compute_boost', 'overclock', 'chip_bug']);
    expect(r.events.some((e) => e.t === 'draw' && e.side === 0 && e.defId === 'hologram_knight')).toBe(true);
    // 유닛 카드가 없는 덱
    const s2 = bare(['silicon', 'glass'], 11);
    s2.players[0].slots[2] = unit('probe_rover', 0, 9001);
    s2.players[0].deck = [{ uid: 9200, defId: 'compute_boost' }];
    const r2 = killNow(s2, { side: 0, slot: 2 });
    expect(r2.state.players[0].hand.length).toBe(0);
    expect(r2.state.players[0].deck.length).toBe(1);
    // 손 안이 가득하면 뽑은 카드는 매립지로 (보통 뽑기와 같다)
    const s3 = bare(['silicon', 'glass'], 12);
    s3.players[0].slots[2] = unit('probe_rover', 0, 9001);
    s3.players[0].deck = [{ uid: 9202, defId: 'hologram_knight' }];
    s3.players[0].hand = Array.from({ length: RULES.handCap }, (_, k) => ({ uid: 9300 + k, defId: 'chip_bug' }));
    const r3 = killNow(s3, { side: 0, slot: 2 });
    expect(r3.state.players[0].hand.length).toBe(RULES.handCap);
    expect(r3.state.players[0].discard.map((c) => c.defId)).toContain('hologram_knight');
  });

  /** 전술 하나를 공격 쪽 전술 칸에 놓고 전투가 시작될 때까지 돌린다 */
  const open = (s: GameState, caster: Side, id: string) => {
    s.players[caster].tactics[0] = { uid: 9701, defId: id };
    let r = applyAction(s, s.preparing, { type: 'ready' });
    if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
    return r;
  };

  it('예측 모델: 이번 턴 모든 결투에서 양쪽 모두 앞면이 하나만 나온다. 연산 가속의 모두 앞면과 연마의 동전보다 앞선다', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = bare(['silicon', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots[0] = unit('chip_bug', a, 9001, { bonusHp: 30 });
      s.players[a].slots[1] = unit('circuit_hound', a, 9002, { bonusHp: 30 });
      s.players[d].slots[0] = unit('glass_owl', d, 9003, { bonusHp: 30, items: [{ uid: 9100, defId: 'polishing' }] });
      s.players[d].slots[1] = unit('glass_owl', d, 9004, { bonusHp: 30 });
      s.players[a].tactics[1] = { uid: 9702, defId: 'compute_boost' };
      const r = open(s, a, 'forecast_model');
      const coins = r.events.filter((e) => e.t === 'coins');
      expect(coins.length).toBe(4);
      for (const e of coins)
        if (e.t === 'coins') {
          expect(e.strikes).toBe(1);
          expect(e.flips.filter(Boolean).length).toBe(1);
        }
      // 맞은 횟수도 결투마다 한 번씩이다 (연산 가속의 체력 깎기는 따로)
      expect(r.events.filter((e) => e.t === 'hit' && e.from !== null && e.from.side === d).length).toBe(2);
    }
    expect((getDef('forecast_model') as { kind: string }).kind).toBe('spell');
  });

  it('예측 모델: 코팅한 유닛은 상대가 연 예측 모델을 받지 않고, 신기루도 받지 않는다 (여느 때처럼 던진다)', () => {
    const strikes = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const s = bare(['silicon', 'plastic'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots[0] = unit('chip_bug', a, 9001, { bonusHp: 60 });
      s.players[d].slots[0] = unit('block_soldier', d, 9003, { bonusHp: 60, items: [{ uid: 9100, defId: 'coating' }] });
      const r = open(s, a, 'forecast_model');
      const mine = r.events.find((e) => e.t === 'coins' && e.ref.side === a);
      const theirs = r.events.find((e) => e.t === 'coins' && e.ref.side === d);
      if (mine?.t === 'coins') expect(mine.strikes).toBe(1);
      if (theirs?.t === 'coins') strikes.add(theirs.strikes);
    }
    expect(strikes.size).toBeGreaterThan(2);
  });

  it('별똥별: 가장 비싼 상대 유닛의 체력을 3 깎고(방어 무시) 그 땅에 잔해 2가 쌓인다', () => {
    const s = bare(['glass', 'silicon'], 15);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.players[a].slots[3] = unit('glass_butterfly', a, 9001);
    s.players[d].slots[0] = unit('chip_bug', d, 9002, { bonusHp: 20 });
    s.players[d].slots[2] = unit('server_sentinel', d, 9003, { bonusHp: 20, bonusDef: 5 });
    const r = open(s, a, 'shooting_star');
    const to = r.events.findIndex((e) => e.t === 'duelStart');
    const at = r.frames[to];
    expect(at.players[d].slots[2]!.dmg).toBe(RULES.shootingDamage);
    expect(at.players[d].slots[0]!.dmg).toBe(0);
    expect(at.terrains[2].debris).toBe(RULES.shootingDebris);
    expect(RULES.shootingDamage).toBe(3);
    expect(RULES.shootingDebris).toBe(2);
    const c = getDef('shooting_star');
    // 2026-12-31 만든 사람: 비용 2 → 3 (비용 2에서 유리 51.8 → 61.2%, 플라스틱 49.4 → 56.1%로 셌다)
    expect([c.faction, c.cost, c.rarity]).toEqual(['중립', 3, 'R']);
  });

  it('별똥별: 코팅한 유닛은 튕겨내고 다음으로 비싼 유닛에게 떨어진다. 상대 유닛이 없으면 아무 일도 없다', () => {
    const s = bare(['glass', 'plastic'], 16);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.players[a].slots[3] = unit('glass_butterfly', a, 9001);
    s.players[d].slots[0] = unit('balloon_giant', d, 9002, { items: [{ uid: 9100, defId: 'coating' }] });
    s.players[d].slots[1] = unit('mannequin_knight', d, 9003, { bonusHp: 20 });
    s.players[d].slots[2] = unit('block_soldier', d, 9004, { bonusHp: 20 });
    const r = open(s, a, 'shooting_star');
    const at = r.frames[r.events.findIndex((e) => e.t === 'duelStart')];
    expect(at.players[d].slots[0]!.dmg).toBe(0);
    expect(at.players[d].slots[1]!.dmg).toBe(3);
    expect(at.terrains[1].debris).toBe(2);
    // 상대 필드가 비었으면 잔해도 쌓이지 않는다
    const s2 = bare(['glass', 'steel'], 17);
    const a2 = s2.attacker;
    s2.players[a2].slots[3] = unit('glass_butterfly', a2, 9001);
    const r2 = open(s2, a2, 'shooting_star');
    expect(r2.state.terrains.reduce((n, x) => n + x.debris, 0)).toBe(0);
    expect(r2.events.some((e) => e.t === 'blast' && e.kind === 'meteor')).toBe(false);
  });

  it('별의 조각: 든 유닛이 쓰러지면 마주 본 유닛의 체력을 2 깎는다 (방어 무시). 그것으로 쓰러지면 바로 치운다', () => {
    const s = bare(['steel', 'glass'], 18);
    s.players[0].slots[1] = unit('rivet_soldier', 0, 9001, { items: [{ uid: 9100, defId: 'star_shard' }] });
    s.players[1].slots[1] = unit('glass_tower_giant', 1, 9002, { bonusDef: 5 });
    s.players[1].slots[2] = unit('glass_owl', 1, 9003);
    const r = killNow(s, { side: 0, slot: 1 });
    expect(r.state.players[0].slots[1]).toBeNull();
    expect(r.state.players[1].slots[1]!.dmg).toBe(RULES.shardDamage);
    expect(r.state.players[1].slots[2]!.dmg).toBe(0);
    expect(RULES.shardDamage).toBe(2);
    // 조각은 주인의 매립지로
    expect(r.state.players[0].discard.map((c) => c.defId)).toContain('star_shard');
    // 마주 본 유닛이 그것으로 쓰러진다
    const s2 = bare(['steel', 'glass'], 19);
    s2.players[0].slots[0] = unit('rivet_soldier', 0, 9001, { items: [{ uid: 9100, defId: 'star_shard' }] });
    s2.players[1].slots[0] = unit('glass_butterfly', 1, 9002);
    const r2 = killNow(s2, { side: 0, slot: 0 });
    expect(r2.state.players[1].slots[0]).toBeNull();
    expect(r2.events.filter((e) => e.t === 'death').length).toBe(2);
    // 마주 본 유닛이 없으면 아무 일도 없고, 신기루는 강화의 영향을 받지 않는다
    const s3 = bare(['steel', 'glass'], 20);
    s3.players[0].slots[0] = unit('rivet_soldier', 0, 9001, { items: [{ uid: 9100, defId: 'star_shard' }] });
    s3.players[1].slots[0] = unit('mirage_image', 1, 9002);
    const r3 = killNow(s3, { side: 0, slot: 0 });
    expect(r3.state.players[1].slots[0]!.dmg).toBe(0);
    const c = getDef('star_shard');
    expect([c.faction, c.cost, c.rarity]).toEqual(['중립', 2, 'UC']);
  });

  it('별의 조각: 결투에서 쓰러져도 터진다 (양쪽 다 쓰러질 수 있다)', () => {
    let both = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = bare(['steel', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[d].slots[0] = unit('rivet_soldier', d, 9001, { items: [{ uid: 9100, defId: 'star_shard' }] });
      s.players[a].slots[0] = unit('glass_tower_giant', a, 9002, { dmg: 3 });
      const r = fight(s);
      const fell = r.events.filter((e) => e.t === 'death').map((e) => (e.t === 'death' ? e.defId : ''));
      if (fell.includes('rivet_soldier')) {
        expect(fell).toContain('glass_tower_giant');
        both++;
      }
      expect(r.state.players.every((p) => p.slots.every((u) => !u || unitHp(r.state, u) > 0))).toBe(true);
    }
    expect(both).toBeGreaterThan(5);
  });

  it('카드 문구 (docs/card-text.md): 피해와 체력 깎기를 풀어 쓰지 않고, 공격·방어·체력을 함께 부를 때는 스탯', () => {
    for (const id of [...ALL_DECKS.flatMap((d) => d.cards.map(([x]) => x)), ...NEUTRAL_CARDS])
      {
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
