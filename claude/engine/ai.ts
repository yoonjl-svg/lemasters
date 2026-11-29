// 아주 단순한 시험용 AI. 자기에게 보이는 정보(view)만 보고 결정한다.
import { getDef } from './cards';
import { checkAction } from './game';
import type { Action, GameState, ItemDef, Race, Side, TerrainDef, UnitDef } from './types';
import { getView, type UnitView } from './view';

function terrainValue(defId: string, mine: (UnitView | null)[], theirs: (UnitView | null)[]): number {
  const t = getDef(defId) as TerrainDef;
  const score = (units: (UnitView | null)[]) => {
    let v = 0;
    for (const u of units) {
      if (!u || !u.defId) continue;
      const d = getDef(u.defId) as UnitDef;
      for (const m of t.mods) {
        if (m.races && !m.races.includes(d.race as Race)) continue;
        if (m.equipped && u.items.length === 0) continue;
        if (m.nonFlying && d.keywords.includes('비행')) continue;
        v += (m.atk ?? 0) * 1.2 + (m.def ?? 0) + (m.coins ?? 0) * 0.5;
      }
    }
    return v;
  };
  return score(mine) - score(theirs);
}

export function chooseAction(s: GameState, side: Side): Action {
  const v = getView(s, side);
  const me = v.players[side];
  const opp = v.players[side === 0 ? 1 : 0];
  const hand = me.hand ?? [];
  const ok = (a: Action) => checkAction(s, side, a) === null;
  const defOf = (uid: number) => getDef(hand.find((c) => c.uid === uid)!.defId);
  const myUnits = me.slots.map((u, i) => ({ u, i })).filter((x) => x.u) as { u: UnitView; i: number }[];

  // 1) 빈 칸이 있으면 가장 비싼 유닛부터 왼쪽 칸에
  const emptySlot = me.slots.findIndex((u) => !u);
  if (emptySlot >= 0) {
    const units = hand
      .filter((c) => getDef(c.defId).kind === 'unit')
      .sort((a, b) => {
        const da = getDef(a.defId) as UnitDef;
        const db = getDef(b.defId) as UnitDef;
        return db.cost - da.cost || db.atk + db.hp - (da.atk + da.hp);
      });
    for (const c of units) {
      const a: Action = { type: 'summon', card: c.uid, slot: emptySlot };
      if (ok(a)) {
        // 유닛이 이미 3기 이상이면 장비를 위해 비싼 유닛은 아낀다
        if (myUnits.length >= 3 && (getDef(c.defId) as UnitDef).cost >= me.souls && hand.some((h) => getDef(h.defId).kind === 'item')) continue;
        return a;
      }
    }
  }

  // 2) 장비는 가장 강한 유닛(장비친화 우선)에
  if (myUnits.length) {
    const target = [...myUnits].sort((x, y) => {
      const dx = getDef(x.u.defId!) as UnitDef;
      const dy = getDef(y.u.defId!) as UnitDef;
      const fx = dx.keywords.includes('장비친화') ? 100 : 0;
      const fy = dy.keywords.includes('장비친화') ? 100 : 0;
      return fy + dy.atk + dy.hp + y.u.items.length * 3 - (fx + dx.atk + dx.hp + x.u.items.length * 3);
    })[0];
    for (const c of hand) {
      if (getDef(c.defId).kind !== 'item') continue;
      const a: Action = { type: 'equip', card: c.uid, slot: target.i };
      if (ok(a)) return a;
    }
  }

  // 3) 마법은 먼저 싸울 유닛(왼쪽)부터
  for (const c of hand) {
    if (getDef(c.defId).kind !== 'spell') continue;
    for (const { u, i } of myUnits) {
      if (u.hasSpell) continue;
      const sp = defOf(c.uid);
      if (sp.kind === 'spell' && sp.effect.type === 'burnItems' && !opp.slots.some((o) => o && o.items.length)) continue;
      const a: Action = { type: 'spell', card: c.uid, slot: i };
      if (ok(a)) return a;
    }
  }

  // 4) 지형은 나에게 더 유리한 곳에
  for (const c of hand) {
    if (getDef(c.defId).kind !== 'terrain') continue;
    let best = -1;
    let bestGain = 0.5;
    v.terrains.forEach((t, i) => {
      if (t.controller !== null && t.controller !== side) return;
      if (t.defId === c.defId) return;
      const gain =
        terrainValue(c.defId, me.slots, opp.slots) - terrainValue(t.defId, me.slots, opp.slots) - i * 0.05;
      if (gain > bestGain) {
        bestGain = gain;
        best = i;
      }
    });
    if (best >= 0) {
      const a: Action = { type: 'terrain', card: c.uid, index: best };
      if (ok(a)) return a;
    }
  }

  // 5) 남은 소울로 장비 하나 더
  for (const c of hand) {
    const d = getDef(c.defId);
    if (d.kind !== 'item' || !myUnits.length) continue;
    const a: Action = { type: 'equip', card: c.uid, slot: myUnits[0].i };
    if (ok(a) && (d as ItemDef).cost <= me.souls) return a;
  }

  return { type: 'ready' };
}
