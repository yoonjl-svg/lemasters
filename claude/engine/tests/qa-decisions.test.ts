// 출시 전 점검 뒤 만든 사람이 정한 것 (2026-12-14)
import { describe, expect, it } from 'vitest';
import { ALL_DECKS, applyAction, createGame, DECKS, getDef, rarityProblems, unitStats, RULES, type GameState, type Side, type UnitInst } from '../index';
import { damageNow } from '../game';

const unit = (id: string, owner: Side, uid: number, extra: Partial<UnitInst> = {}): UnitInst => ({
  ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
  ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
  ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
  ...extra,
});

describe('출시 전 점검 결정', () => {
  it('강철 타이탄의 연승 공격은 수치에 들어간다 (라이프 공격·화면에도)', () => {
    const s = createGame(['steel', 'glass'], 3).state;
    const t = unit('steel_titan', 0, 9500, { streak: 2 });
    s.players[0].slots[0] = t;
    expect(unitStats(s, t, null).atk).toBe(6 + 4);
  });
  it('쓰레기섬의 리바이어던 +3은 선 땅 기준이다', () => {
    const s = createGame(['plastic', 'glass'], 3).state;
    const l = unit('plastic_leviathan', 0, 9501);
    s.players[0].slots[2] = l;
    s.terrains[2].site = { defId: 'garbage_island', owner: 0 };
    expect(unitStats(s, l, null).atk).toBe(6 + 3);
    expect(unitStats(s, l, 0).atk).toBe(6 + 3);
    s.terrains[2].site = null;
    s.terrains[1].site = { defId: 'garbage_island', owner: 0 };
    expect(unitStats(s, l, 1).atk).toBe(6);
  });
  it('61턴 판정이 라이프·땅 모두 같으면 선공이 진다', () => {
    let s: GameState = createGame(['steel', 'glass'], 3).state;
    // 끝 직전으로 돌린다: 양쪽 라이프·땅 같게
    s.turn = RULES.maxTurns;
    s.players.forEach((p) => {
      p.slots = [null, null, null, null];
      p.hand = [];
      p.life = 10;
    });
    s.terrains.forEach((t) => (t.controller = null));
    const first: Side = s.turn % 2 === 1 ? s.attacker : ((1 - s.attacker) as Side);
    for (let k = 0; k < 6 && s.phase === 'prep'; k++) s = applyAction(s, s.preparing, { type: 'ready' }).state;
    expect(s.phase).toBe('over');
    expect(s.winner).toBe(1 - first);
  });
  it('페트병 궁수 무리 (시험): 체력 +1은 그 결투에서만, 끝나면 거둔다', () => {
    const was = RULES.petBottleSwarm;
    RULES.petBottleSwarm = 'hp';
    try {
      for (let seed = 1; seed <= 12; seed++) {
        let s: GameState = createGame(['plastic', 'glass'], seed).state;
        const a = s.attacker;
        const d = (1 - a) as Side;
        s.players[a].slots = [unit('pet_bottle_archer', a, 9600), unit('pet_bottle_archer', a, 9601), unit('pet_bottle_archer', a, 9602), null];
        s.players[d].slots = [unit('glass_paladin', d, 9700), null, null, null];
        const t0 = s.turn;
        let events: { t: string; text?: string }[] = [];
        for (let k = 0; k < 4 && s.turn === t0 && s.phase === 'prep'; k++) {
          const r = applyAction(s, s.preparing, { type: 'ready' });
          events = events.concat(r.events as { t: string; text?: string }[]);
          s = r.state;
        }
        expect(events.some((e) => e.t === 'ability' && e.text?.includes('무리'))).toBe(true);
        for (const u of s.players[a].slots) if (u) expect(u.bonusHp).toBe(0);
      }
    } finally {
      RULES.petBottleSwarm = was;
    }
  });
  // 한 턴의 전투까지 돌린다 (양쪽 준비 끝)
  const battle = (s: GameState) => {
    const t0 = s.turn;
    let events: { t: string; text?: string; ref?: { side: Side; slot: number } }[] = [];
    for (let k = 0; k < 4 && s.turn === t0 && s.phase === 'prep'; k++) {
      const r = applyAction(s, s.preparing, { type: 'ready' });
      events = events.concat(r.events as typeof events);
      s = r.state;
    }
    return events;
  };
  it('전망대는 그 땅에서 방어할 때만 상대 동전 −1 (2026-12-15)', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s: GameState = createGame(['steel', 'glass'], seed).state;
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots = [unit('steel_titan', a, 9800), null, unit('steel_titan', a, 9801), null];
      s.players[d].slots = [unit('glass_paladin', d, 9810), null, unit('glass_paladin', d, 9811), null];
      s.terrains[2].site = { defId: 'observatory', owner: d };
      const obs = battle(s).filter((e) => e.t === 'ability' && e.text?.startsWith('전망대'));
      expect(obs.length).toBe(1);
      expect(obs[0].ref).toEqual({ side: d, slot: 2 });
    }
  });
  it('체력 깎기는 피해가 아니다: 대장장이 기사·샹들리에 수호자가 반응하지 않는다 (2026-12-26)', () => {
    const { state } = createGame(['silicon', 'steel'], 7);
    const s = structuredClone(state);
    const a = s.attacker;
    const d = (1 - a) as Side;
    s.turn = 6;
    for (const p of s.players) Object.assign(p, { slots: [null, null, null, null], tactics: [null, null, null], hand: [] });
    s.players[a].tactics[0] = { uid: 9701, defId: 'compute_boost' };
    s.players[a].slots[3] = unit('rivet_soldier', a, 9702);
    s.players[d].slots[0] = unit('welder_knight', d, 9703);
    s.players[d].slots[1] = unit('chandelier_warden', d, 9704);
    let r = applyAction(s, s.preparing, { type: 'ready' });
    if (!r.events.some((e) => e.t === 'battleStart')) r = applyAction(r.state, r.state.preparing, { type: 'ready' });
    const from = r.events.findIndex((e) => e.t === 'blast');
    const to = r.events.findIndex((e) => e.t === 'duelStart');
    expect(from).toBeGreaterThan(0);
    const end = r.frames[to];
    // 깎인 1이 그대로 남는다
    expect(end.players[d].slots[0]).toMatchObject({ defId: 'welder_knight', dmg: 1, bonusHp: 0 });
    expect(end.players[d].slots[1]).toMatchObject({ defId: 'chandelier_warden', dmg: 1 });
    expect(r.events.slice(from, to).filter((e) => e.t === 'ability')).toEqual([]);
    // 샹들리에의 '첫 피해 절반'은 아직 쓰지 않았고, 결투의 피해에는 대장장이가 그대로 반응한다
    const hurt = damageNow(end, { side: d, slot: 0 }, 1).state.players[d].slots[0]!;
    expect(hurt).toMatchObject({ dmg: 2, bonusHp: 1 });
  });
  it('페트병 궁수 저격은 방어하는 턴에만, 체력이 가장 낮은 상대에게 (2026-12-15)', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s: GameState = createGame(['plastic', 'plastic'], seed).state;
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots = [unit('pet_bottle_archer', a, 9900), unit('mannequin_knight', a, 9901), null, null];
      s.players[d].slots = [unit('pet_bottle_archer', d, 9910), null, null, null];
      const ev = battle(s);
      const snipes = ev.filter((e) => e.t === 'ability' && e.text === '저격');
      expect(snipes.length).toBe(1);
      expect(snipes[0].ref?.side).toBe(d);
      // 공격 쪽에서 체력이 가장 낮은 것은 궁수(2) — 마네킹 기사(3)가 아니라
      const hit = ev[ev.indexOf(snipes[0]) + 1] as unknown as { t: string; to: { side: Side; slot: number } };
      expect(hit.t).toBe('hit');
      expect(hit.to).toEqual({ side: a, slot: 0 });
    }
  });
  it('프리즘 사제는 결투에서 이기면 그 결투가 끝나자마자 회복한다 (사제 자신에게는 능력 알림 없음)', () => {
    let healed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s: GameState = createGame(['glass', 'plastic'], seed).state;
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots = [unit('prism_priest', a, 9950), unit('glass_paladin', a, 9951, { dmg: 2 }), null, null];
      s.players[d].slots = [unit('block_soldier', d, 9960), null, null, null];
      const ev = battle(s) as { t: string; text?: string; winner?: Side | null }[];
      const heals = ev.map((e, i) => (e.t === 'heal' ? i : -1)).filter((i) => i >= 0);
      if (!heals.length) continue;
      healed++;
      // 첫 결투(사제의 결투)의 duelEnd 바로 앞
      const firstEnd = ev.findIndex((e) => e.t === 'duelEnd');
      for (const i of heals) expect(i < firstEnd).toBe(true);
      expect(ev.some((e) => e.t === 'ability' && e.text === '빛으로 회복')).toBe(false);
    }
    expect(healed).toBeGreaterThan(0);
  });
  it('덱 다섯은 등급 제한을 지킨다 (커먼 4 · 언커먼 3 · 레어 2 · 유니크 1, 2026-12-15. 이벤트는 장 수를 따지지 않는다, 2026-12-16)', () => {
    for (const d of ALL_DECKS) expect(rarityProblems(d)).toEqual([]);
    // 암흑물질의 헤일로는 이벤트 (2026-12-16 만든 사람)
    expect(getDef('dm_halo').rarity).toBe('E');
    // 8코스트 유닛은 레어, 4장 든 유닛은 커먼
    for (const d of DECKS)
      for (const [id, n] of d.cards) {
        const c = getDef(id);
        if (c.kind !== 'unit' || n <= 0) continue;
        if (c.cost === 8) expect(c.rarity).toBe('R');
        if (n === 4) expect(c.rarity).toBe('C');
      }
    // 건축: 비용 1~4 레어, 5 이상 유니크 (2026-12-15 만든 사람). 랜드마크는 비용과 상관없이 유니크 (2026-12-16 만든 사람: 쓰레기섬 유니크)
    for (const d of DECKS)
      for (const [id] of d.cards) {
        const c = getDef(id);
        if (c.kind === 'site') expect(c.rarity).toBe(c.landmark || c.cost >= 5 ? 'U' : 'R');
      }
  });
  it('눈부심은 상대 동전 전체의 절반(올림)을 무작위로 나눠 지운다 (2026-12-15)', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s: GameState = createGame(['steel', 'glass'], seed).state;
      const a = s.attacker;
      const d = (1 - a) as Side;
      // 공격 쪽 리벳 병정 셋 (동전 3개씩 = 9개) → 5개가 지워진다
      s.players[a].slots = [unit('rivet_soldier', a, 9970), unit('rivet_soldier', a, 9971), unit('rivet_soldier', a, 9972), null];
      s.players[d].slots = [unit('glass_paladin', d, 9980), unit('glass_paladin', d, 9981), unit('glass_paladin', d, 9982), null];
      s.players[d].tactics = [{ uid: 9990, defId: 'glare' }, null, null];
      const ev = battle(s) as unknown as { t: string; ref?: { side: Side }; erased?: number; flips?: boolean[] }[];
      const coins = ev.filter((e) => e.t === 'coins' && e.ref?.side === a);
      expect(coins.length).toBe(3);
      expect(coins.reduce((n, e) => n + (e.erased ?? 0), 0)).toBe(5);
      for (const e of coins) expect((e.flips?.length ?? 0) + (e.erased ?? 0)).toBe(3);
    }
  });
  it('비닐하우스: 이 땅에서 처음 쓰러진 유닛은 덱 맨 뒤로, 복귀가 먼저 (2026-12-15)', () => {
    let deckSeen = 0;
    let dollSeen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      for (const who of ['block_soldier', 'vinyl_doll'] as const) {
        const s: GameState = createGame(['steel', 'plastic'], seed).state;
        const a = s.attacker;
        const d = (1 - a) as Side;
        s.players[a].slots = [unit('colossus_prototype', a, 9995), null, null, null];
        s.players[d].slots = [unit(who, d, 9996), null, null, null];
        s.terrains[0].site = { defId: 'vinyl_greenhouse', owner: d };
        const ev = battle(s) as unknown as { t: string; defId?: string; to?: string; ref?: { side: Side } }[];
        const death = ev.find((e) => e.t === 'death' && e.ref?.side === d);
        if (!death) continue;
        if (who === 'block_soldier') {
          deckSeen++;
          expect(death.to).toBe('deck');
        } else {
          dollSeen++;
          expect(death.to).toBe('hand');
        }
      }
    }
    expect(deckSeen).toBeGreaterThan(0);
    expect(dollSeen).toBeGreaterThan(0);
  });
});

