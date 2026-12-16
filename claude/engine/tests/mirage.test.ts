// 신기루 (2026-12-16 만든 사람): 유리 전술. 내 빈 칸마다 1/1/1 허상을 일으킨다.
// 허상은 보통 유닛처럼 결투하고(동전을 던져 반격한다), 전술·강화의 영향을 받지 않으며, 전투가 끝나면 사라진다
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, type GameEvent, type GameState, type Side, type UnitInst } from '../index';

const unit = (id: string, owner: Side, uid: number): UnitInst => ({
  ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
  ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
  ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
});

function battle(s: GameState): { s: GameState; ev: GameEvent[] } {
  const t0 = s.turn;
  let ev: GameEvent[] = [];
  for (let k = 0; k < 4 && s.turn === t0 && s.phase === 'prep'; k++) {
    const r = applyAction(s, s.preparing, { type: 'ready' });
    ev = ev.concat(r.events);
    s = r.state;
  }
  return { s, ev };
}

/** 빈 판: 양쪽 필드·손·전술을 비운다 */
function empty(decks: [string, string], seed: number): GameState {
  const s = createGame(decks, seed).state;
  s.players.forEach((p) => {
    p.slots = [null, null, null, null];
    p.hand = [];
    p.tactics = p.tactics.map(() => null);
  });
  return s;
}

const vanishes = (ev: GameEvent[]) => ev.filter((e) => e.t === 'vanish').length;
const mirageDeaths = (ev: GameEvent[]) => ev.filter((e) => e.t === 'death' && e.defId === 'mirage_image').length;

describe('신기루', () => {
  it('방어할 때 빈 칸마다 일어나 공격 유닛과 결투하고, 전투가 끝나면 사라진다', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const s = empty(['steel', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots[0] = unit('colossus_prototype', a, 9800);
      s.players[a].slots[2] = unit('colossus_prototype', a, 9802);
      s.players[d].tactics[0] = { uid: 9900, defId: 'mirage' };
      const life = s.players[d].life;
      const { s: t, ev } = battle(s);
      expect(ev.filter((e) => e.t === 'summoned' && e.defId === 'mirage_image')).toHaveLength(4);
      // 두 공격 유닛이 마주 본 신기루와 결투한다. 라이프는 치지 않는다
      const duels = ev.filter((e): e is Extract<GameEvent, { t: 'duelStart' }> => e.t === 'duelStart');
      expect(duels).toHaveLength(2);
      expect(duels.every((e) => e.dfd.side === d)).toBe(true);
      expect(ev.some((e) => e.t === 'lifeHit')).toBe(false);
      // 맞은 신기루는 쓰러지고(앞면이 없으면 버틴다), 남은 신기루는 전투가 끝나면 사라진다
      expect(mirageDeaths(ev) + vanishes(ev)).toBe(4);
      // 신기루도 동전을 던져 반격한다 (1/1/1)
      expect(ev.some((e) => e.t === 'coins' && e.ref.side === d)).toBe(true);
      expect(t.players[d].life).toBe(life);
      expect(t.players[d].slots.every((x) => !x)).toBe(true);
      // 허상은 땅을 잡지 않고, 쓰러짐이 아니라 매립지·잔해도 없다
      expect(t.terrains.some((x) => x.claim?.side === d || x.controller === d)).toBe(false);
      expect(ev.some((e) => e.t === 'death' && e.defId !== 'mirage_image')).toBe(false);
      expect(t.players[d].discard.some((c) => c.defId === 'mirage_image')).toBe(false);
    }
  });

  it('공격할 때 일으킨 신기루도 치고, 상대 전술(연산 가속·해킹)의 영향을 받지 않는다', () => {
    const s = empty(['glass', 'silicon'], 3);
    const a = s.attacker;
    const d = (1 - a) as Side;
    // 공격 쪽이 유리: 신기루를 띄우고 진짜 유닛 하나. 방어 쪽 실리콘은 연산 가속·해킹
    s.players[a].slots[0] = unit('glass_paladin', a, 9800);
    s.players[a].tactics[0] = { uid: 9900, defId: 'mirage' };
    s.players[d].tactics[0] = { uid: 9901, defId: 'compute_boost' };
    s.players[d].tactics[1] = { uid: 9902, defId: 'hacking' };
    const { ev } = battle(s);
    // 전술이 열릴 때(첫 결투 전)의 피해: 연산 가속은 진짜 유닛(0칸)만 친다
    const first = ev.findIndex((e) => e.t === 'duelStart' || e.t === 'lifeHit');
    const hits = ev.slice(0, first < 0 ? ev.length : first).filter((e): e is Extract<GameEvent, { t: 'hit' }> => e.t === 'hit' && e.to.side === a);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.to.slot === 0)).toBe(true);
    expect(vanishes(ev) + mirageDeaths(ev)).toBe(3);
    // 신기루도 공격한다 (빼앗긴 성기사와 결투하거나, 상대 필드가 비었으면 라이프를 1씩)
    expect(ev.some((e) => (e.t === 'duelStart' && e.att.side === a && e.att.slot > 0) || (e.t === 'lifeHit' && e.ref.side === a && e.ref.slot > 0))).toBe(true);
    // 해킹은 신기루를 빼앗지 않는다 (성기사는 비용 4라 빼앗긴다)
    const stolen = ev.filter((e): e is Extract<GameEvent, { t: 'steal' }> => e.t === 'steal').map((e) => e.defId);
    expect(stolen.includes('mirage_image')).toBe(false);
  });

  it('굴절은 신기루를 지키지 않는다: 맞으면 쓰러진다', () => {
    let downs = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const s = empty(['steel', 'glass'], seed);
      const a = s.attacker;
      const d = (1 - a) as Side;
      s.players[a].slots[1] = unit('colossus_prototype', a, 9801);
      s.players[d].tactics[0] = { uid: 9900, defId: 'mirage' };
      s.players[d].tactics[1] = { uid: 9901, defId: 'refraction' };
      const { ev } = battle(s);
      const hit = ev.some((e) => e.t === 'hit' && e.to.side === d && e.to.slot === 1);
      // 맞았으면 반드시 쓰러진다 (굴절의 '첫 피해 무시'가 신기루에 쓰이지 않는다)
      if (hit) {
        expect(ev.some((e) => e.t === 'death' && e.defId === 'mirage_image' && e.ref.slot === 1)).toBe(true);
        downs++;
      }
    }
    expect(downs).toBeGreaterThan(0);
  });
});
