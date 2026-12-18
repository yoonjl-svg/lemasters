// 숨은 덱 암흑물질 (2026-12-05, docs/dark-matter.md): 헤일로의 성장·죽음, 바로 쓰는 카드, 건축물
import { afterEach, describe, expect, it } from 'vitest';
import { RULES, applyAction, checkAction, chooseAction, createGame, getDef, maxHp, unitStats, type GameState, type Side, type UnitInst } from '../index';
import { BURST, HALO_LAST, HALO_STAGES, SECRET_DECKS, burstParts } from '../cards';
import { chooseAt } from '../brain';
import { fireStarsNow, haloDeathKind, haloStats, isHalo } from '../game';

/** 지난 판의 별의 죽음 규칙으로 (2026-12-17부터 다 자란 헤일로는 언제나 초신성: 폭발 전술이 손에, 그 칸은 중성자별) */
const STAR = () => {
  RULES.darkDeath = 'star';
  RULES.darkCollapse = 'card';
};
/** 중력 붕괴를 '다 자라 죽는 것과 같은 별의 죽음'으로 (2026-12-17 블랙홀로 바뀌기 전): 죽음 규칙을 중력 붕괴로 시험할 때 */
const COLLAPSE_AS_DEATH = () => {
  RULES.darkCollapse = 'card';
};
afterEach(() => {
  RULES.darkDeath = 'burst';
  RULES.darkCollapse = 'hole';
});
/** 손에 카드를 넣고 코스트를 채운다 */
function give(s: GameState, side: Side, defId: string): number {
  const uid = s.nextUid++;
  s.players[side].hand.push({ uid, defId });
  s.players[side].souls = 12;
  return uid;
}
/** 중력 붕괴를 쓰고 (2026-12-07: 쓴 즉시 터진다), 그 사이 생긴 별의 죽음(궁수자리 A*의 블랙홀 등)도 터뜨린다 */
function boom(s: GameState, side: Side, a: Parameters<typeof applyAction>[2]) {
  const r = applyAction(s, side, a);
  const f = fireStarsNow(r.state);
  return { state: f.state, events: [...r.events, ...f.events] };
}
/** side 차례가 될 때까지 상대는 준비 완료만 누른다 */
function until(s: GameState, side: Side): GameState {
  for (let n = 0; n < 6 && s.preparing !== side && s.phase === 'prep'; n++) s = applyAction(s, s.preparing, { type: 'ready' }).state;
  return s;
}
/** 헤일로를 칸에 놓는다 (차례가 아니면 차례를 맞춘다) */
function halo(s: GameState, side: Side, slot: number): GameState {
  s = until(s, side);
  const uid = give(s, side, 'dm_halo');
  return applyAction(s, side, { type: 'summon', card: uid, slot }).state;
}
// 헤일로 자신의 수치를 공/방/체로 맞춘다 (기본 수치를 빼고 bonus로. 2026-12-17 기본 0/0/0)
function setStats(u: UnitInst, atk: number, def: number, hp: number, stage = HALO_LAST) {
  u.stage = stage;
  u.defId = HALO_STAGES[stage];
  const d = getDef(u.defId) as { atk: number; def: number; hp: number };
  u.bonusAtk = atk - d.atk;
  u.bonusDef = def - d.def;
  u.bonusHp = hp - d.hp;
}
const fresh = (seed = 7) => createGame(['dark', 'steel'], seed).state;
/** 두 쪽 모두 준비 완료: 전투를 치르고 다음 턴이 시작된다 */
function nextTurn(s: GameState): GameState {
  s = applyAction(s, s.preparing, { type: 'ready' }).state;
  return applyAction(s, s.preparing, { type: 'ready' }).state;
}
/** 두 턴 (내 공격 → 상대 공격 → 내 공격): 헤일로는 2턴에 한 번, 주인의 공격 턴이 시작될 때 자란다 (2026-12-07) */
const cycle = (s: GameState): GameState => nextTurn(nextTurn(s));

describe('숨은 덱 암흑물질', () => {
  it('덱은 34장, 유닛은 암흑 헤일로 한 종류이고 여섯 모습이 있다 (2026-12-07 극대거성을 뺐다, 2026-12-16 거성을 다시 넣었다)', () => {
    const d = SECRET_DECKS[0];
    expect(d.cards.reduce((n, [, c]) => n + c, 0)).toBe(34);
    // 덱에 드는 유닛은 헤일로뿐 (백색왜성은 쓰러진 헤일로가 남기는 것이라 0장)
    expect(d.cards.filter(([id, n]) => n > 0 && getDef(id).kind === 'unit').map(([id]) => id)).toEqual(['dm_halo']);
    expect(HALO_STAGES.map((id) => getDef(id).name)).toEqual(['암흑 헤일로', '분자운', '원시별', '주계열성', '거성', '초거성']);
    const h = getDef('dm_halo');
    expect(h.cost).toBe(1);
    // 2026-12-15 만든 사람: 0/0/0 → 0/0/1, 2026-12-17 다시 0/0/0
    expect(h.kind === 'unit' && [h.atk, h.def, h.hp]).toEqual([0, 0, 0]);
  });

  it('2턴에 한 번 자란다: 내 공격 턴이 시작될 때 (2026-12-07 만든 사람)', () => {
    let s = fresh();
    const side = s.attacker;
    s = halo(s, side, 0);
    const u0 = s.players[side].slots[0]!;
    // 놓을 때 한 번 3 자라고 바로 분자운이 된다 (2026-12-13 3~4 → 3, 2026-12-16 만든 사람: 놓이면 바로 분자운)
    expect(u0.stage).toBe(1);
    expect(u0.defId).toBe('dm_cloud');
    const st0 = haloStats(u0);
    expect(st0.atk + st0.def + st0.hp).toBe(3); // 기본 0/0/0에 3 (2026-12-17)
    s = applyAction(s, side, { type: 'ready' }).state; // 방어 쪽이 놓을 차례 → 그대로
    expect(s.players[side].slots[0]!.stage).toBe(1);
    s = applyAction(s, s.preparing, { type: 'ready' }).state; // 전투 → 상대의 공격 페이스 → 그대로
    expect(s.attacker).not.toBe(side);
    if (!s.players[side].slots[0]) return;
    expect(s.players[side].slots[0]!.stage).toBe(1);
    s = nextTurn(s); // 전투 → 내 공격 페이스 → 자란다
    const u = s.players[side].slots[0];
    if (u) {
      expect(s.attacker).toBe(side);
      expect(u.stage).toBe(2);
      const st = haloStats(u);
      expect(st.atk + st.def + st.hp - (st0.atk + st0.def + st0.hp)).toBe(3); // 한 번에 3
      expect(u.defId).toBe('dm_protostar');
    }
  });

  it('초거성(마지막 모습)은 전투를 한 번 치른 뒤 다음 턴 시작에 죽고, 별의 죽음은 그다음 턴이 시작될 때 터진다 (2026-12-07)', () => {
    let s = fresh(11);
    const side = s.attacker;
    s = halo(s, side, 0);
    const u = s.players[side].slots[0]!;
    setStats(u, 5, 1, 1, HALO_LAST - 1); // 거성, 공격이 높다
    s = cycle(s); // 2턴 뒤 내 공격 턴에 초거성이 된다 (아직 안 죽는다)
    const v = s.players[side].slots[0];
    if (!v) return;
    expect(v.stage).toBe(HALO_LAST);
    expect(v.defId).toBe('dm_supergiant');
    // 이 턴의 전투를 치르고, 다음 턴(상대 공격)이 시작될 때 죽어 별의 죽음 카드가 남는다 (초신성)
    let r = applyAction(s, s.preparing, { type: 'ready' });
    r = applyAction(r.state, r.state.preparing, { type: 'ready' });
    if (!r.events.some((e) => e.t === 'starForm')) return;
    expect(r.state.attacker).not.toBe(side);
    expect(r.events.some((e) => e.t === 'starForm' && e.kind === 'nova')).toBe(true);
    expect(r.events.some((e) => e.t === 'starDeath')).toBe(false);
    // 같은 턴 안에서 방어 쪽이 놓을 차례로 넘어가도 아직 안 터진다
    const m = applyAction(r.state, r.state.preparing, { type: 'ready' });
    expect(m.events.some((e) => e.t === 'starDeath')).toBe(false);
    // 다음 턴이 시작될 때 터진다
    const f = applyAction(m.state, m.state.preparing, { type: 'ready' });
    expect(f.events.some((e) => e.t === 'starDeath' && e.kind === 'nova')).toBe(true);
  });

  it('죽음의 종류: 방어가 공격보다 높으면 중성자별, 아니면 초신성 (같아도 초신성, 체력은 상관없다). 블랙홀은 궁수자리 A*로만 (2026-12-07)', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    let s = fresh();
    s = halo(s, s.attacker, 1);
    const side = s.attacker;
    const u = s.players[side].slots[1]!;
    setStats(u, 4, 2, 1);
    expect(haloDeathKind(s, u, 1)).toBe('nova');
    setStats(u, 1, 4, 2);
    expect(haloDeathKind(s, u, 1)).toBe('neutron');
    // 체력이 가장 높아도 공격·방어로만 정한다 (2026-12-06 백색왜성을 뺐다)
    setStats(u, 1, 2, 9);
    expect(haloDeathKind(s, u, 1)).toBe('neutron');
    setStats(u, 3, 3, 1);
    expect(haloDeathKind(s, u, 1)).toBe('nova');
    setStats(u, 5, 1, 1);
    s.terrains[3].site = { defId: 'dm_sgra', owner: side }; // 다른 땅에 서 있어도 (2026-12-06)
    expect(haloDeathKind(s, u, 1)).toBe('hole');
  });

  it('중력 붕괴로 효과를 확인: 초신성은 상대 유닛 모두에게 공격만큼, 블랙홀(궁수자리 A*)은 삼켜 삭제하고 코스트만큼', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    // 초신성
    let s = fresh(3);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s = halo(s, me, 0);
    setStats(s.players[me].slots[0]!, 3, 1, 1);
    s.players[op].slots[2] = { ...s.players[me].slots[0]!, uid: 9001, owner: op, defId: 'rivet_soldier', cardId: 'rivet_soldier', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined };
    const hp0 = getDef('rivet_soldier');
    let uid = give(s, me, 'dm_collapse');
    let r = boom(s, me, { type: 'equip', card: uid, slot: 0 });
    expect(r.events.some((e) => e.t === 'starDeath' && e.kind === 'nova' && e.power === 3)).toBe(true);
    expect(r.events.some((e) => e.t === 'hit' && e.to.side === op && e.damage === 2)).toBe(true); // 공격 3 − 리벳 병정 방어 1 (2026-12-06: 방어만큼 줄어든다)
    expect(r.state.players[me].slots[0]).toBeNull();
    expect(hp0.kind).toBe('unit');

    // 블랙홀: 마주 본 상대 유닛을 삼켜 삭제, 그 코스트만큼
    s = fresh(5);
    const me3 = s.attacker;
    const op3: Side = me3 === 0 ? 1 : 0;
    s = halo(s, me3, 2);
    setStats(s.players[me3].slots[2]!, 3, 3, 1);
    s.terrains[0].site = { defId: 'dm_sgra', owner: me3 };
    s.players[op3].slots[2] = { ...s.players[me3].slots[2]!, uid: 9002, owner: op3, defId: 'steel_titan', cardId: 'steel_titan', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined };
    const oLife = s.players[op3].life;
    const discard0 = s.players[op3].discard.length;
    uid = give(s, me3, 'dm_collapse');
    r = boom(s, me3, { type: 'equip', card: uid, slot: 2 });
    expect(r.state.players[op3].slots[2]).toBeNull();
    expect(r.state.players[op3].discard.length).toBe(discard0);
    expect(r.state.players[op3].life).toBe(oLife - getDef('steel_titan').cost);
    // 앞칸이 비었으면 가장 가까운 옆칸, 같은 거리면 왼쪽을 삼킨다 (2026-12-07). 상대 필드가 비었으면 아무 일도 없다
    s = fresh(6);
    const me4 = s.attacker;
    const op4: Side = me4 === 0 ? 1 : 0;
    s = halo(s, me4, 2);
    setStats(s.players[me4].slots[2]!, 4, 4, 1);
    s.terrains[0].site = { defId: 'dm_sgra', owner: me4 };
    const unit = (uid: number, defId: string) => ({ ...s.players[me4].slots[2]!, uid, owner: op4, defId, cardId: defId, bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0 });
    s.players[op4].slots = [null, unit(9601, 'rivet_soldier'), null, unit(9602, 'steel_titan')];
    let l4 = s.players[op4].life;
    uid = give(s, me4, 'dm_collapse');
    r = boom(s, me4, { type: 'equip', card: uid, slot: 2 });
    expect(r.state.players[op4].slots[1]).toBeNull(); // 거리 1의 왼쪽(리벳 병정)을 삼켰다
    expect(r.state.players[op4].slots[3]).not.toBeNull();
    expect(r.state.players[op4].life).toBe(l4 - getDef('rivet_soldier').cost);
    // 상대 필드가 비었으면 아무 일도 없다
    s = fresh(7);
    const me5 = s.attacker;
    const op5: Side = me5 === 0 ? 1 : 0;
    s = halo(s, me5, 3);
    setStats(s.players[me5].slots[3]!, 4, 4, 1);
    s.terrains[0].site = { defId: 'dm_sgra', owner: me5 };
    s.players[op5].slots = [null, null, null, null];
    l4 = s.players[op5].life;
    uid = give(s, me5, 'dm_collapse');
    r = boom(s, me5, { type: 'equip', card: uid, slot: 3 });
    expect(r.state.players[op5].life).toBe(l4);
  });

  it('초신성 피해로는 깨지지 않는다: 체력만 깎인다 (2026-12-07)', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    let s = createGame(['dark', 'glass'], 81).state;
    const me = s.attacker === 0 ? 0 : 1;
    s = until(s, me as Side);
    s = halo(s, me as Side, 0);
    setStats(s.players[me].slots[0]!, 6, 1, 1, HALO_LAST);
    const op: Side = me === 0 ? 1 : 0;
    // 샹들리에 수호자 (방어 2, 체력 5, 깨짐 3): 공격 6 − 방어 2 = 4 피해는 깨짐 3을 넘지만 깨지지 않고 체력 1로 남는다
    s.players[op].slots[1] = { ...s.players[me].slots[0]!, uid: 9700, owner: op, defId: 'chandelier_warden', cardId: 'chandelier_warden', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0 };
    const c = give(s, me as Side, 'dm_collapse');
    const r = boom(s, me as Side, { type: 'equip', card: c, slot: 0 });
    const w = r.state.players[op].slots[1];
    expect(w).not.toBeNull();
    expect(maxHp(r.state, w!) - w!.dmg).toBe(1);
    expect(r.events.some((e) => e.t === 'hit' && e.to.side === op && e.shattered)).toBe(false);
  });

  it('중성자별: 방어만큼의 수치를 내 유닛들의 공격·방어에 무작위로 나눈다 (2026-12-07 새 헤일로를 뺐다)', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    let s = fresh(8);
    const me = s.attacker;
    s = halo(s, me, 0);
    s = halo(s, me, 1);
    setStats(s.players[me].slots[0]!, 1, 3, 2);
    const sum = (st: GameState) => st.players[me].slots.reduce((n, x) => (x ? n + x.bonusAtk + x.bonusDef : n), 0);
    const hpSum = (st: GameState) => st.players[me].slots.reduce((n, x) => (x ? n + x.bonusHp : n), 0);
    const before = sum(s) - 4; // 죽는 헤일로의 공격 1 + 방어 3은 사라진다
    const hp0 = hpSum(s) - s.players[me].slots[0]!.bonusHp; // 죽는 헤일로의 몫은 빼고
    const uid = give(s, me, 'dm_collapse');
    const r = boom(s, me, { type: 'equip', card: uid, slot: 0 });
    expect(r.events.some((e) => e.t === 'starDeath' && e.kind === 'neutron' && e.power === 3)).toBe(true);
    expect(r.state.players[me].slots[0]).toBeNull(); // 새 헤일로는 생기지 않는다
    // 화면에는 자람이 아니라 중성자별이 나눠 준 수치로 보인다 (2026-12-07)
    const gifts = r.events.filter((e) => e.t === 'grow');
    expect(gifts.length).toBeGreaterThan(0);
    expect(gifts.every((e) => e.t === 'grow' && e.gift === 'neutron')).toBe(true);
    expect(sum(r.state) - before).toBe(3); // 공격·방어 3점이 남은 내 유닛에 나뉜다
    expect(hpSum(r.state) - hp0).toBe(0);
  });

  it('성간 이동은 내 유닛을 빈 칸으로 옮기거나 내 유닛과 자리를 바꾼다', () => {
    let s = fresh(9);
    const me = s.attacker;
    s = halo(s, me, 0);
    s = halo(s, me, 2);
    const a = s.players[me].slots[0]!.uid;
    const b = s.players[me].slots[2]!.uid;
    let uid = give(s, me, 'dm_transit');
    expect(() => applyAction(s, me, { type: 'equip', card: uid, slot: 0 })).toThrow();
    let r = applyAction(s, me, { type: 'equip', card: uid, slot: 0, to: 3 });
    expect(r.state.players[me].slots[3]!.uid).toBe(a);
    expect(r.state.players[me].slots[0]).toBeNull();
    s = r.state;
    uid = give(s, me, 'dm_transit');
    r = applyAction(s, me, { type: 'equip', card: uid, slot: 3, to: 2 });
    expect(r.state.players[me].slots[2]!.uid).toBe(a);
    expect(r.state.players[me].slots[3]!.uid).toBe(b);
    expect(r.events.some((e) => e.t === 'moved' && e.swap)).toBe(true);
  });

  it('핵융합은 지금 한 번 자라게 한다 (2026-12-07 두 번 → 한 번). 대류는 공방체를 뒤섞어 다시 나누되 공격·방어 높낮이를 뒤집는다 (2026-12-07)', () => {
    let s = fresh(10);
    const me = s.attacker;
    s = halo(s, me, 1);
    setStats(s.players[me].slots[1]!, 0, 0, 1, 0);
    // 핵융합: 지금 한 번 자란다 (단계 0 → 1, 합은 3 오른다)
    let uid = give(s, me, 'dm_fusion');
    let r = applyAction(s, me, { type: 'equip', card: uid, slot: 1 });
    const u = r.state.players[me].slots[1]!;
    const fu = haloStats(u);
    expect(u.stage).toBe(1);
    expect(fu.atk + fu.def + fu.hp - 1).toBe(3);
    // 거성이면 초거성이 된다
    {
      const t = r.state;
      setStats(t.players[me].slots[1]!, 2, 2, 2, HALO_LAST - 1);
      const c = give(t, me, 'dm_fusion');
      const rr = applyAction(t, me, { type: 'equip', card: c, slot: 1 });
      expect(rr.state.players[me].slots[1]!.stage).toBe(HALO_LAST);
    }
    s = r.state;
    // 대류 (2026-12-07 만든 사람): 공격·방어·체력을 모두 모아 무작위로 다시 나누되 높낮이를 뒤집는다. 덤은 없다
    {
      const flip = (atk: number, def: number, hp: number, want: (st: { atk: number; def: number }) => boolean) => {
        const seen = new Set<string>();
        for (let k = 0; k < 16; k++) {
          const t = r.state;
          setStats(t.players[me].slots[1]!, atk, def, hp, 4);
          t.rng = 2000 + k * 7919;
          const c = give(t, me, 'dm_convection');
          const rr = applyAction(t, me, { type: 'equip', card: c, slot: 1 });
          const st = haloStats(rr.state.players[me].slots[1]!);
          expect(st.atk + st.def + st.hp).toBe(atk + def + hp);
          expect(want(st)).toBe(true);
          seen.add(`${st.atk}/${st.def}/${st.hp}`);
        }
        expect(seen.size).toBeGreaterThan(3); // 무작위로 나뉜다
      };
      flip(3, 2, 4, (st) => st.def > st.atk); // 공격이 높았으면 → 방어가 더 높게
      flip(1, 4, 4, (st) => st.atk > st.def); // 방어가 높았으면 → 공격이 더 높게
      flip(3, 3, 3, (st) => st.def > st.atk); // 같으면(초신성이 될 별) → 방어가 더 높게
    }
    // 초거성에는 핵융합을 쓸 수 없다
    setStats(s.players[me].slots[1]!, 3, 2, 2, HALO_LAST);
    uid = give(s, me, 'dm_fusion');
    expect(() => applyAction(s, me, { type: 'equip', card: uid, slot: 1 })).toThrow();
  });

  it('사건의 지평선 (2026-12-07 만든 사람): 1코 전술. 전투가 시작될 때 열려 이번 턴에는 모든 유닛이 행동하지 못한다', () => {
    let s = fresh(12);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    expect([getDef('dm_dilation').kind, getDef('dm_dilation').cost]).toEqual(['spell', 1]);
    s = halo(s, me, 0);
    s = halo(s, me, 1);
    setStats(s.players[me].slots[0]!, 3, 0, 3, 3);
    s.players[op].slots[0] = { ...s.players[me].slots[0]!, uid: 9003, owner: op, defId: 'steel_titan', cardId: 'steel_titan', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0 };
    const uid = give(s, me, 'dm_dilation');
    s = applyAction(s, me, { type: 'spell', card: uid, slot: 0 }).state;
    const life = [s.players[0].life, s.players[1].life];
    s = applyAction(s, me, { type: 'ready' }).state;
    const r = applyAction(s, s.preparing, { type: 'ready' });
    expect(r.events.some((e) => e.t === 'ability' && e.text.startsWith('사건의 지평선'))).toBe(true);
    expect(r.events.some((e) => e.t === 'duelStart')).toBe(false); // 아무도 싸우지 않는다
    expect(r.events.some((e) => e.t === 'lifeHit')).toBe(false); // 빈 칸을 마주 본 유닛도 라이프를 치지 않는다
    expect([r.state.players[0].life, r.state.players[1].life]).toEqual(life);
  });

  it('장 수와 코스트 (2026-12-07 만든 사람, 2026-12-16 헤일로 16 → 15·핵융합 3 → 4, 2026-12-18 헤일로 16·중력 붕괴 1·사건의 지평선 3·대류 2): 헤일로 16, 중력 붕괴 3코 1, 사건의 지평선 1코 전술 3, 핵융합 2코 4, 대류 1코 2, 성간 이동 1코 4, 건축물 넷 1장씩 (안드로메다 다시)', () => {
    const d = new Map(SECRET_DECKS[0].cards);
    expect(d.get('dm_halo')).toBe(16);
    expect([getDef('dm_collapse').cost, d.get('dm_collapse')]).toEqual([3, 1]); // 2026-12-06 2 → 3 → 2장, 2026-12-18 1장
    expect([getDef('dm_dilation').name, getDef('dm_dilation').cost, d.get('dm_dilation')]).toEqual(['사건의 지평선', 1, 3]);
    expect([getDef('dm_fusion').cost, d.get('dm_fusion')]).toEqual([2, 4]);
    expect([getDef('dm_convection').cost, d.get('dm_convection')]).toEqual([1, 2]);
    expect([getDef('dm_transit').cost, d.get('dm_transit')]).toEqual([1, 4]);
    expect(['dm_sgra', 'dm_betelgeuse', 'dm_andromeda', 'dm_eta'].map((id) => d.get(id) ?? 0)).toEqual([1, 1, 1, 1]);
    // 건축물 단계 (2026-12-05 만든 사람: 에타 1, 안드로메다·베텔게우스 2, 궁수자리 A* 3단계 랜드마크. 코스트는 다른 덱처럼 단계 + 1)
    const tier = (id: string) => { const x = getDef(id); return x.kind === 'site' ? [x.hold, x.cost, x.landmark] : null; };
    // 2026-12-06 만든 사람: 베텔게우스 1, 에타 카리나이 2, 안드로메다 3, 궁수자리 A* 4단계 랜드마크
    // 2026-12-07 만든 사람: 베텔게우스 1 → 2단계, 궁수자리 A* 4 → 3단계 (랜드마크는 그대로)
    // 2026-12-07 만든 사람 (다시): 베텔게우스·에타 카리나이 2단계, 안드로메다·궁수자리 A* 3단계 (궁수자리는 랜드마크)
    expect(['dm_betelgeuse', 'dm_eta', 'dm_andromeda', 'dm_sgra'].map(tier)).toEqual([[2, 3, false], [2, 3, false], [3, 4, false], [3, 4, true]]);
  });

  it('창조의 기둥 (2026-12-08 만든 사람, 옛 에타 카리나이): 이 땅의 내 헤일로 중 분자운과 원시별은 체력이 1 아래로 줄지 않는다. 다른 땅은 막지 않는다', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    // 상대 초거성(공격 9)의 중력 붕괴 → 초신성으로 내 헤일로를 친다. 창조의 기둥은 그 헤일로의 땅(1)에, 또는 다른 땅(3)에
    const hitWith = (stage: number, seed: number, land = 1) => {
      let s = fresh(seed);
      const me = s.attacker;
      const op: Side = me === 0 ? 1 : 0;
      s = halo(s, me, 1);
      s.terrains[land].site = { defId: 'dm_eta', owner: me };
      s = until(s, op);
      setStats(s.players[me].slots[1]!, 1, 1, 3, stage);
      s.players[me].slots[1]!.dmg = 0;
      s.players[op].slots[0] = { ...s.players[me].slots[1]!, uid: 9100 + seed, owner: op, bonusAtk: 9, bonusDef: 0, bonusHp: 1, stage: HALO_LAST, defId: HALO_STAGES[HALO_LAST] };
      const c = give(s, op, 'dm_collapse');
      const r = boom(s, op, { type: 'equip', card: c, slot: 0 });
      return { st: r.state, v: r.state.players[me].slots[1] };
    };
    for (const stage of [1, 2]) {
      const { st, v } = hitWith(stage, 40 + stage);
      expect(v && isHalo(v)).toBe(true);
      expect(maxHp(st, v!) - v!.dmg).toBe(1); // 체력 1로 남는다
    }
    // 주계열성은 막지 않는다 (쓰러져 2/2/2 백색왜성), 암흑 헤일로(단계 0)는 흩어진다
    expect(hitWith(3, 44).v?.defId).toBe('dm_dwarf');
    expect(hitWith(0, 45).v).toBeNull();
    // 다른 땅에 선 창조의 기둥은 막지 않는다: 원시별이 쓰러져 흩어진다 (2026-12-17부터 원시별은 백색왜성을 남기지 않는다)
    expect(hitWith(2, 46, 3).v).toBeNull();
    expect(unitStats).toBeTypeOf('function');
  });

  it('헤일로는 자랄 때마다 코스트가 1 오르고, 주계열성·거성에서 쓰러지면 백색왜성이 남는다 (그 아래와 초거성은 흩어질 뿐)', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    expect(HALO_STAGES.map((id) => getDef(id).cost)).toEqual([1, 2, 3, 4, 5, 6]);
    // 2026-12-17 만든 사람: 백색왜성은 한 종류 4코 2/2/2, 주계열성과 거성만 남긴다 (초거성은 맞아 쓰러지면 흩어진다, 궁수자리 A*가 있으면 블랙홀)
    const want: Record<number, [string, number, number, number] | null> = { 0: null, 1: null, 2: null, 3: ['dm_dwarf', 2, 1, 2], 4: ['dm_dwarf', 2, 1, 2], 5: null };
    for (const stage of [0, 1, 2, 3, 4, 5]) {
      let s = fresh(60 + stage);
      const me = s.attacker;
      const op: Side = me === 0 ? 1 : 0;
      s = halo(s, me, 2);
      s = until(s, op);
      setStats(s.players[me].slots[2]!, 1, 0, 1, stage);
      // 상대 초거성(공격 9)의 중력 붕괴: 초신성으로 내 헤일로를 쓰러뜨린다
      s.players[op].slots[0] = { ...s.players[me].slots[2]!, uid: 9300 + stage, owner: op, bonusAtk: 9, bonusDef: 0, bonusHp: 1, stage: HALO_LAST, defId: HALO_STAGES[HALO_LAST] };
      const c = give(s, op, 'dm_collapse');
      const r = boom(s, op, { type: 'equip', card: c, slot: 0 });
      const left = r.state.players[me].slots[2];
      const w = want[stage];
      if (!w) expect(left).toBeNull();
      else {
        const d = getDef(left!.defId);
        expect([left!.defId, d.kind === 'unit' && d.atk, d.kind === 'unit' && d.def, d.kind === 'unit' && d.hp, d.cost, left!.token]).toEqual([w[0], w[1], w[2], w[3], 4, true]);
        expect(isHalo(left)).toBe(false);
      }
    }
  });

  it('다 자라 죽은 헤일로는 별의 죽음 카드를 남기고 다음 턴에 터진다. 그동안 그 칸에는 유닛을 놓을 수 없다 (중력 붕괴는 바로 터진다)', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    let s = fresh(71);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s = halo(s, me, 0);
    const u = s.players[me].slots[0]!;
    setStats(u, 3, 1, 1, HALO_LAST);
    u.finalBattle = true; // 초거성으로 전투를 치렀다
    s.players[op].slots[2] = { ...u, uid: 9500, owner: op, defId: 'rivet_soldier', cardId: 'rivet_soldier', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0, finalBattle: undefined };
    // 전투를 치르고 다음 턴이 시작될 때 죽어 카드가 남는다
    let r = applyAction(s, s.preparing, { type: 'ready' });
    r = applyAction(r.state, r.state.preparing, { type: 'ready' });
    expect(r.events.some((e) => e.t === 'starForm' && e.ref.side === me && e.kind === 'nova')).toBe(true);
    expect(r.events.some((e) => e.t === 'starDeath')).toBe(false);
    expect(r.state.players[me].slots[0]).toBeNull();
    expect(r.state.players[me].stars?.length).toBe(1);
    const h = give(r.state, me, 'dm_halo');
    if (r.state.preparing === me) expect(checkAction(r.state, me, { type: 'summon', card: h, slot: 0 })).toMatch(/별이 지는/);
    // 같은 턴 안에서 방어 쪽이 놓을 차례로 넘어갈 때는 안 터지고, 다음 턴이 시작될 때 터진다
    const m = applyAction(r.state, r.state.preparing, { type: 'ready' });
    expect(m.events.some((e) => e.t === 'starDeath')).toBe(false);
    const n = applyAction(m.state, m.state.preparing, { type: 'ready' });
    expect(n.events.some((e) => e.t === 'starDeath' && e.kind === 'nova')).toBe(true);
    expect(n.state.players[me].stars ?? []).toEqual([]);
  });

  it('대류는 체력을 0으로 만들지 않는다 (2026-12-16 만든 사람)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let s = fresh(200 + seed);
      const me = s.attacker;
      s = halo(s, me, 0);
      setStats(s.players[me].slots[0]!, 3, 1, 1, 2);
      const c = give(s, me, 'dm_convection');
      const r = applyAction(s, me, { type: 'equip', card: c, slot: 0 });
      const u = r.state.players[me].slots[0]!;
      // 수치 합 5를 다시 나눠도 체력은 1 이상, 합은 그대로
      const st = haloStats(u);
      expect(st.hp).toBeGreaterThanOrEqual(1);
      expect(st.atk + st.def + st.hp).toBe(5);
    }
  });

  it('중력 붕괴는 거성·초거성에 쓰고 쓴 즉시 터진다 (2026-12-07 만든 사람, 2026-12-16 거성부터). 별의 죽음 카드가 잠깐 나타났다 터지고, 궁수자리 A*가 있으면 바로 블랙홀', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    let s = fresh(70);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s = halo(s, me, 0);
    setStats(s.players[me].slots[0]!, 3, 1, 1, HALO_LAST - 2); // 주계열성: 아직 못 쓴다
    let c = give(s, me, 'dm_collapse');
    expect(checkAction(s, me, { type: 'equip', card: c, slot: 0 })).toMatch(/거성이나 초거성/);
    setStats(s.players[me].slots[0]!, 3, 1, 1, HALO_LAST - 1); // 거성: 쓸 수 있다
    expect(checkAction(s, me, { type: 'equip', card: c, slot: 0 })).toBeNull();
    setStats(s.players[me].slots[0]!, 3, 1, 1, HALO_LAST);
    expect(checkAction(s, me, { type: 'equip', card: c, slot: 0 })).toBeNull();
    s.players[op].slots[2] = { ...s.players[me].slots[0]!, uid: 9550, owner: op, defId: 'rivet_soldier', cardId: 'rivet_soldier', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0 };
    const r = applyAction(s, me, { type: 'equip', card: c, slot: 0 });
    // 별의 죽음 카드가 나타났다가 (연출) 바로 터진다. 다음 턴까지 남지 않는다
    const kinds = r.events.filter((e) => e.t === 'starForm' || e.t === 'starDeath').map((e) => e.t);
    expect(kinds).toEqual(['starForm', 'starDeath']);
    expect(r.events.some((e) => e.t === 'starForm' && e.now)).toBe(true);
    expect(r.events.some((e) => e.t === 'starDeath' && e.kind === 'nova' && e.power === 3)).toBe(true);
    expect(r.state.players[me].stars ?? []).toEqual([]);
    expect(r.events.some((e) => e.t === 'summoned')).toBe(false); // 백색왜성도 남기지 않는다
    // 궁수자리 A*: 바로 블랙홀
    s.terrains[3].site = { defId: 'dm_sgra', owner: me };
    c = give(s, me, 'dm_collapse');
    const r2 = applyAction(s, me, { type: 'equip', card: c, slot: 0 });
    expect(r2.events.some((e) => e.t === 'starDeath' && e.kind === 'hole')).toBe(true);
  });

  it('체력 0인 헤일로는 판에 서 있지만, 방어와 상관없이 공격받는 순간(피해 0이어도) 죽는다', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    let s = fresh(50);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s = halo(s, me, 1);
    setStats(s.players[me].slots[1]!, 0, 3, 0, 1);
    const u = s.players[me].slots[1]!;
    expect(maxHp(s, u)).toBe(1); // 안에서는 1로 서 있다
    s = until(s, op);
    setStats(s.players[me].slots[1]!, 0, 3, 0, 1);
    // 상대 헤일로(공격 2)의 초신성: 방어 3이면 보통은 피해 0이지만 체력 0이라 흩어진다
    s.players[op].slots[0] = { ...s.players[me].slots[1]!, uid: 9200, owner: op, bonusAtk: 2, bonusDef: 0, bonusHp: 1, stage: HALO_LAST, defId: HALO_STAGES[HALO_LAST] };
    const c = give(s, op, 'dm_collapse');
    const r = boom(s, op, { type: 'equip', card: c, slot: 0 });
    expect(r.state.players[me].slots[1]).toBeNull();
  });

  it('궁수자리 A*: 초거성인 내 헤일로는 맞아 쓰러져도 블랙홀이 된다 (그 아래는 백색왜성이나 흩어짐)', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    let s = fresh(51);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s = halo(s, me, 1);
    s = until(s, op);
    setStats(s.players[me].slots[1]!, 1, 0, 1, HALO_LAST); // 초거성
    s.terrains[3].site = { defId: 'dm_sgra', owner: me };
    s.players[op].slots[1] = { ...s.players[me].slots[1]!, uid: 9400, owner: op, defId: 'steel_titan', cardId: 'steel_titan', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0 };
    s.players[op].slots[0] = { ...s.players[me].slots[1]!, uid: 9401, owner: op, bonusAtk: 9, bonusDef: 0, bonusHp: 1, stage: HALO_LAST, defId: HALO_STAGES[HALO_LAST] };
    const oLife = s.players[op].life;
    const c = give(s, op, 'dm_collapse');
    let r = applyAction(s, op, { type: 'equip', card: c, slot: 0 }) as { state: GameState; events: ReturnType<typeof applyAction>['events'] };
    // 상대 초신성(중력 붕괴, 바로 터진다)에 맞아 쓰러진 내 초거성 자리에 블랙홀 카드가 생기고, 다음 턴에 마주 본 강철 타이탄을 삼킨다
    expect(r.events.some((e) => e.t === 'starForm' && e.ref.side === me && e.kind === 'hole')).toBe(true);
    expect(r.state.players[op].slots[1]).not.toBeNull();
    const f = fireStarsNow(r.state);
    r = { state: f.state, events: f.events };
    expect(r.events.some((e) => e.t === 'starDeath' && e.ref.side === me && e.kind === 'hole')).toBe(true);
    expect(r.state.players[op].slots[1]).toBeNull();
    expect(r.state.players[op].life).toBe(oLife - getDef('steel_titan').cost);
  });

  it('헤일로는 한 번에 3 자라고, 베텔게우스 땅에서는 2 더 자란다 (5, 놓을 때는 빼고). 카시오페이아 A(옛 안드로메다)가 있으면 초신성·중성자별 효과 +2', () => {
    STAR(); // 지난 판 규칙(별의 죽음 카드가 남아 초신성·중성자별로 터진다)으로 본다. 지금 규칙은 아래 '초신성 폭발' 시험
    const seen = new Set<number>();
    for (let seed = 20; seed < 40; seed++) {
      let s = fresh(seed);
      const me = s.attacker;
      s = halo(s, me, 0);
      setStats(s.players[me].slots[0]!, 0, 0, 1, 0);
      s = cycle(s);
      const st = haloStats(s.players[me].slots[0]!);
      seen.add(st.atk + st.def + st.hp - 1);
    }
    expect([...seen].sort()).toEqual([3]);
    const seenB = new Set<number>();
    for (let seed = 41; seed < 61; seed++) {
      let s = fresh(seed);
      const me = s.attacker;
      s = halo(s, me, 2);
      setStats(s.players[me].slots[2]!, 0, 0, 1, 0);
      s.terrains[2].site = { defId: 'dm_betelgeuse', owner: me };
      s = cycle(s);
      const st = haloStats(s.players[me].slots[2]!);
      seenB.add(st.atk + st.def + st.hp - 1);
    }
    expect([...seenB].sort()).toEqual([5]);
    let s = fresh(62);
    const me = s.attacker;
    s = halo(s, me, 1);
    const u = s.players[me].slots[1]!;
    setStats(u, 3, 1, 1, HALO_LAST); // 초거성, 초신성이 될 별
    s.terrains[3].site = { defId: 'dm_andromeda', owner: me };
    // 안드로메다 (2026-12-07 밤 만든 사람): 초신성과 중성자별의 효과 +2. 공격·방어·체력은 그대로
    const a0 = [unitStats(s, u, 1).atk, unitStats(s, u, 1).def, maxHp(s, u)];
    expect(a0).toEqual([3, 1, 1]);
    let c = give(s, me, 'dm_collapse');
    let r = applyAction(s, me, { type: 'equip', card: c, slot: 1 });
    expect(r.events.some((e) => e.t === 'starDeath' && e.kind === 'nova' && e.power === 6)).toBe(true); // 공격 3 + 3 (2026-12-17 +2 → +3)
    s = halo(s, me, 2);
    setStats(s.players[me].slots[2]!, 1, 3, 1, HALO_LAST); // 중성자별이 될 별
    c = give(s, me, 'dm_collapse');
    r = applyAction(s, me, { type: 'equip', card: c, slot: 2 });
    expect(r.events.some((e) => e.t === 'starDeath' && e.kind === 'neutron' && e.power === 6)).toBe(true); // 방어 3 + 3
  });

  it('암흑물질 건축물이 선 땅에는 잔해가 쌓이지 않고, 세우면 있던 잔해도 사라진다', () => {
    let s = createGame(['dark', 'plastic'], 13).state;
    const me = s.attacker;
    s.terrains[1].controller = me;
    s.terrains[1].hold = 5;
    s.terrains[1].debris = 3;
    s = until(s, me);
    const uid = give(s, me, 'dm_andromeda');
    const r = applyAction(s, me, { type: 'site', card: uid, index: 1 });
    expect(r.state.terrains[1].debris).toBe(0);
  });

  it('공통 엔진(기본)도 암흑물질로 끝까지 둔다: 준비 중에 판이 끝나도 내다보기가 멈추지 않는다', () => {
    let s = createGame(['dark', 'glass'], 77).state;
    let n = 0;
    while (s.phase === 'prep' && n++ < 3000) s = applyAction(s, s.preparing, chooseAt('basic', s, s.preparing).action).state;
    expect(s.phase).toBe('over');
  });

  it('암흑물질 덱으로 AI끼리 끝까지 둔다 (네 덱 모두와)', () => {
    for (const opp of ['glass', 'steel', 'silicon', 'plastic']) {
      for (const seed of [1, 2]) {
        let s = createGame(seed % 2 ? ['dark', opp] : [opp, 'dark'], 500 + seed).state;
        let n = 0;
        while (s.phase === 'prep' && n++ < 3000) s = applyAction(s, s.preparing, chooseAction(s, s.preparing)).state;
        expect(s.phase).toBe('over');
      }
    }
  });
  it('초신성 (2026-12-17 만든 사람): 다 자란 초거성은 언제나 초신성. 그 칸은 중성자별(2/3/2)이 되고, 그때의 공격·방어가 박힌 초신성 폭발 전술이 손에 들어온다', () => {
    COLLAPSE_AS_DEATH(); // 중력 붕괴로 별의 죽음을 일으켜 본다
    let s = fresh(81);
    const me = s.attacker;
    s = halo(s, me, 1);
    // 방어가 더 높아도 초신성 (지난 판의 중성자별 죽음은 없다)
    setStats(s.players[me].slots[1]!, 2, 5, 1, HALO_LAST);
    expect(haloDeathKind(s, s.players[me].slots[1]!, 1)).toBe('nova');
    const c = give(s, me, 'dm_collapse');
    const hand0 = s.players[me].hand.length - 1; // 중력 붕괴는 쓰고 나간다
    const r = applyAction(s, me, { type: 'equip', card: c, slot: 1 });
    const v = r.state.players[me].slots[1];
    expect(v?.defId).toBe('dm_neutron');
    const nd = getDef('dm_neutron');
    expect(nd.kind === 'unit' && [nd.atk, nd.def, nd.hp, nd.cost]).toEqual([2, 3, 2, 5]);
    expect(isHalo(v)).toBe(false);
    expect(v!.token).toBe(true);
    // 별의 죽음 카드는 남지 않는다
    expect(r.state.players[me].stars ?? []).toEqual([]);
    const hand = r.state.players[me].hand;
    expect(hand.length).toBe(hand0 + 1);
    const b = hand[hand.length - 1];
    expect(b.defId.startsWith(BURST)).toBe(true);
    expect(burstParts(b.defId)).toEqual({ dmg: 2, gift: 5 });
    expect(b.token).toBe(true);
    const bd = getDef(b.defId);
    expect([bd.kind, bd.name, bd.cost]).toEqual(['spell', '초신성 폭발', 5]);
    expect(bd.text).toBe('별의 공격력만큼 상대 유닛의 스탯 총량을 감소시키고, 방어력만큼 내 유닛의 스탯 총량을 증가시킨다.');
    expect(bd.short).toBe('상대 스탯 −2 · 내 스탯 +5');
  });

  it('초신성 폭발 (전술): 전투가 시작될 때 열려 상대 유닛들의 스탯 총량을 공격만큼 줄이고, 내 유닛들의 스탯 총량을 방어만큼 늘린다. 쓰고 나면 사라진다', () => {
    let s = fresh(82);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s = halo(s, me, 0);
    s.players[op].slots[2] = { ...s.players[me].slots[0]!, uid: 9700, owner: op, defId: 'rivet_soldier', cardId: 'rivet_soldier', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0 };
    s = until(s, me);
    const uid = s.nextUid++;
    s.players[me].hand.push({ uid, defId: `${BURST}9:4`, token: true });
    s.players[me].souls = 12;
    const before = s.players[me].slots.reduce((n, x) => (x ? n + x.bonusAtk + x.bonusDef + x.bonusHp : n), 0);
    let r = applyAction(s, me, { type: 'spell', card: uid, slot: 0 });
    expect(r.state.players[me].tactics[0]?.defId).toBe(`${BURST}9:4`);
    // 양쪽 준비 완료 → 전투 시작에 열린다
    r = applyAction(r.state, me, { type: 'ready' });
    const f = applyAction(r.state, r.state.preparing, { type: 'ready' });
    const ev = [...r.events, ...f.events];
    expect(ev.some((e) => e.t === 'spell' && e.defId === `${BURST}9:4`)).toBe(true);
    expect(ev.some((e) => e.t === 'blast' && e.kind === 'nova')).toBe(true);
    // 리벳 병사 하나의 스탯 총량에서 9를 깎으려 하지만 0인 스탯은 고르지 않는다: 깎인 만큼 = min(9, 그 유닛의 스탯 합)
    const drained = ev.filter((e) => e.t === 'grow' && e.drain).reduce((n, e) => n + (e.t === 'grow' ? e.stats.length : 0), 0);
    const rd = getDef('rivet_soldier');
    expect(drained).toBe(Math.min(9, rd.kind === 'unit' ? rd.atk + rd.def + rd.hp : 0));
    const gifts = ev.filter((e) => e.t === 'grow' && e.gift === 'nova' && !e.drain);
    expect(gifts.reduce((n, e) => n + (e.t === 'grow' ? e.stats.length : 0), 0)).toBe(4);
    expect(before).toBeGreaterThanOrEqual(0);
    // 효과로 생긴 카드라 매립지로 가지 않는다
    expect(f.state.players[me].discard.some((c) => c.defId.startsWith(BURST))).toBe(false);
  });

  it('초신성: 궁수자리 A*가 있으면 폭발 전술은 그대로 손에, 그 칸은 중성자별 대신 블랙홀. 카시오페이아 A마다 폭발의 공격·방어 +3 (2026-12-17 +2 → +3)', () => {
    COLLAPSE_AS_DEATH(); // 중력 붕괴로 별의 죽음을 일으켜 본다
    let s = fresh(83);
    const me = s.attacker;
    s = halo(s, me, 1);
    setStats(s.players[me].slots[1]!, 3, 1, 1, HALO_LAST);
    s.terrains[3].site = { defId: 'dm_sgra', owner: me };
    s.terrains[0].site = { defId: 'dm_andromeda', owner: me };
    const c = give(s, me, 'dm_collapse');
    const r = applyAction(s, me, { type: 'equip', card: c, slot: 1 });
    expect(r.events.some((e) => e.t === 'starDeath' && e.kind === 'hole')).toBe(true);
    expect(r.state.players[me].slots[1]?.defId).not.toBe('dm_neutron');
    const b = r.state.players[me].hand.find((h) => h.defId.startsWith(BURST));
    expect(b && burstParts(b.defId)).toEqual({ dmg: 6, gift: 4 });
  });

  it('초신성: 손 안이 가득 차 있으면 폭발 전술은 덱 맨 위로 간다 (2026-12-17 만든 사람)', () => {
    COLLAPSE_AS_DEATH(); // 중력 붕괴로 별의 죽음을 일으켜 본다
    let s = fresh(84);
    const me = s.attacker;
    s = halo(s, me, 1);
    setStats(s.players[me].slots[1]!, 3, 1, 1, HALO_LAST);
    const c = give(s, me, 'dm_collapse');
    while (s.players[me].hand.length < RULES.handCap + 1) s.players[me].hand.push({ uid: s.nextUid++, defId: 'dm_transit' });
    const r = applyAction(s, me, { type: 'equip', card: c, slot: 1 });
    expect(r.state.players[me].hand.some((h) => h.defId.startsWith(BURST))).toBe(false);
    expect(r.state.players[me].deck[0].defId.startsWith(BURST)).toBe(true);
    expect(r.state.players[me].slots[1]?.defId).toBe('dm_neutron');
  });
  it('중력 붕괴 (2026-12-17 만든 사람): 고른 거성·초거성이 바로 블랙홀(비용 5)이 된다. 다음 턴에 가까운 유닛을 삼켜 그 비용만큼 상대 라이프를 깎고 내 라이프를 회복한 뒤 사라진다. 초신성 폭발도 얻는다', () => {
    let s = fresh(85);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s = halo(s, me, 1);
    setStats(s.players[me].slots[1]!, 3, 1, 1, HALO_LAST - 1); // 거성
    s.players[op].slots[1] = { ...s.players[me].slots[1]!, uid: 9800, owner: op, defId: 'rivet_soldier', cardId: 'rivet_soldier', bonusAtk: 0, bonusDef: 0, bonusHp: 0, stage: undefined, dmg: 0 };
    const c = give(s, me, 'dm_collapse');
    const hand0 = s.players[me].hand.length;
    const r = applyAction(s, me, { type: 'equip', card: c, slot: 1 });
    // 바로 블랙홀: 칸은 비고 블랙홀 카드가 선다. 중성자별은 없고, 초신성 폭발은 손에 들어온다 (2026-12-17 만든 사람)
    expect(r.state.players[me].slots[1]).toBeNull();
    expect(r.state.players[me].stars).toEqual([expect.objectContaining({ slot: 1, kind: 'hole' })]);
    expect(r.state.players[me].hand.length).toBe(hand0); // 중력 붕괴는 나가고 폭발이 들어온다
    const got = r.state.players[me].hand.find((h) => h.defId.startsWith(BURST));
    expect(got && burstParts(got.defId)).toEqual({ dmg: 3, gift: 1 });
    expect(r.events.some((e) => e.t === 'starDeath' && e.kind === 'hole')).toBe(false); // 블랙홀은 이번 턴에는 터지지 않는다
    // 다음 턴이 시작될 때 터진다
    const lifeMe = r.state.players[me].life;
    const lifeOp = r.state.players[op].life;
    const cost = getDef('rivet_soldier').cost;
    const f = fireStarsNow(r.state);
    expect(f.state.players[op].slots[1]).toBeNull();
    expect(f.state.players[op].life).toBe(lifeOp - cost);
    expect(f.state.players[me].life).toBe(lifeMe + cost);
    expect(f.events.some((e) => e.t === 'lifeGain' && e.amount === cost)).toBe(true);
    expect(f.state.players[me].stars ?? []).toEqual([]); // 사라진다
    expect(getDef('dm_hole').cost).toBe(5);
  });

  it('블랙홀은 비용 5의 유닛으로 친다: 상대 블랙홀이 마주 보면 삼켜져 5만큼 깎이고, 삼킬 것이 없으면 라이프는 그대로', () => {
    let s = fresh(86);
    const me = s.attacker;
    const op: Side = me === 0 ? 1 : 0;
    s.players[me].stars = [{ slot: 2, kind: 'hole', power: 5, st: { atk: 0, def: 0, hp: 0 } }];
    s.players[op].stars = [{ slot: 2, kind: 'hole', power: 5, st: { atk: 0, def: 0, hp: 0 } }];
    for (const sd of [me, op]) s.players[sd].slots = s.players[sd].slots.map(() => null);
    const l = [s.players[me].life, s.players[op].life];
    const f = fireStarsNow(s);
    // 공격 쪽(me) 블랙홀이 먼저 터져 상대 블랙홀을 삼킨다: 상대 −5, 나 +5. 상대 블랙홀은 터지지 못한다
    expect(f.state.players[op].life).toBe(l[1] - 5);
    expect(f.state.players[me].life).toBe(l[0] + 5);
    expect(f.state.players[op].stars ?? []).toEqual([]);
    // 삼킬 것이 없으면 아무 일도 없다
    s.players[op].stars = [];
    const g = fireStarsNow(s);
    expect([g.state.players[me].life, g.state.players[op].life]).toEqual(l);
  });
});
