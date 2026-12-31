// 1:1 맞대결 (2026-12-31 만든 사람: 새 유닛이 센지 알맞은지는 같은 비용의 기존 유닛과 견줘 봐야 안다).
// 사용: UNITS=star_gatherer,glass_owl [N=400] [TURNS=16] [COST=all] npx vite-node scripts/ai/duel-check.ts
//
// 빈 판의 같은 칸에 새 유닛과 기존 유닛을 하나씩 마주 세우고, 양쪽이 아무것도 놓지 않은 채 턴만 넘긴다.
// 한쪽이 쓰러질 때까지(또는 TURNS턴) 두고 누가 남았는지 센다. 먼저 공격하는 쪽은 판마다 번갈아.
// 맨몸의 힘만 본다: 덱 전체에 걸치는 능력(칩 버그의 덱 없애기, 크레인의 건축, 사제의 회복)은 드러나지 않는다.
// 결과 (JSON 한 줄): 새 유닛마다 같은 비용의 기존 유닛(고를 수 있는 네 덱, 1장 이상) 하나하나에 대해 이긴 판 · 비긴 판 · 진 판의 %.
import { applyAction, createGame, DECKS, getDef, RULES, SIM, unitHp, type GameState, type Side, type UnitDef, type UnitInst } from '../../engine/index';

SIM.frames = false;
// RULES_JSON  규칙 손잡이를 바꿔 본다 (예: '{"flakMode":"pierce"}')
if (process.env.RULES_JSON) Object.assign(RULES, JSON.parse(process.env.RULES_JSON));
const N = Number(process.env.N ?? 400);
const TURNS = Number(process.env.TURNS ?? 16);
const UNITS = (process.env.UNITS ?? '').split(',').filter(Boolean);
// STATS  수치 바꿔 보기: id=공/방/체,…   COSTS  견줄 비용을 직접 정하기: id=n,… (없으면 그 카드의 비용)
for (const part of (process.env.STATS ?? '').split(',').filter(Boolean)) {
  const [id, v] = part.split('=');
  const [atk, def, hp] = v.split('/').map(Number);
  Object.assign(getDef(id) as { atk: number; def: number; hp: number }, { atk, def, hp });
}
const costs: Record<string, number> = {};
for (const part of (process.env.COSTS ?? '').split(',').filter(Boolean)) costs[part.split('=')[0]] = Number(part.split('=')[1]);

const deckOf = (id: string): string => DECKS.find((d) => d.cards.some(([c]) => c === id))?.id ?? 'glass';
const unit = (id: string, owner: Side, uid: number): UnitInst =>
  ({
    ...{ fought: false, uid, defId: id, cardId: id, owner, dmg: 0, bonusHp: 0, bonusAtk: 0, bonusDef: 0 },
    ...{ placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true },
    ...{ streak: 0, firstNext: false, returned: false, overclock: 0 },
  }) as UnitInst;

function trial(x: string, y: string, seed: number): 'win' | 'draw' | 'lose' {
  let s: GameState = createGame([deckOf(x), deckOf(y)], 7000 + seed * 13).state;
  for (const p of s.players) Object.assign(p, { slots: [null, null, null, null], tactics: [null, null, null], hand: [], life: 99 });
  s.terrains.forEach((t) => Object.assign(t, { site: null, debris: 0 }));
  s.players[0].slots[0] = unit(x, 0, 9001);
  s.players[1].slots[0] = unit(y, 1, 9002);
  s.attacker = (seed % 2) as Side;
  s.preparing = s.attacker;
  s.turn = 6;
  const alive = (sd: Side, uid: number) => s.players[sd].slots.some((u) => u?.uid === uid && unitHp(s, u) > 0);
  for (let k = 0; k < TURNS * 2 && s.phase === 'prep'; k++) {
    // 뽑은 카드는 쓰지 않는다 (맨몸끼리만)
    for (const p of s.players) p.hand = [];
    s = applyAction(s, s.preparing, { type: 'ready' }).state;
    if (!alive(0, 9001) || !alive(1, 9002)) break;
  }
  const a = alive(0, 9001);
  const b = alive(1, 9002);
  return a && !b ? 'win' : b && !a ? 'lose' : 'draw';
}

const out: Record<string, unknown> = {};
for (const x of UNITS) {
  const dx = getDef(x) as UnitDef;
  const cost = costs[x] ?? dx.cost;
  const rivals = DECKS.flatMap((d) => d.cards.filter(([id, n]) => n > 0 && getDef(id).kind === 'unit' && getDef(id).cost === cost).map(([id]) => id));
  const rows = rivals.map((y) => {
    const r = { win: 0, draw: 0, lose: 0 };
    for (let seed = 1; seed <= N; seed++) r[trial(x, y, seed)]++;
    const dy = getDef(y) as UnitDef;
    const pct = (n: number) => Math.round((100 * n) / N);
    return { id: y, name: dy.name, faction: dy.faction, stats: `${dy.atk}/${dy.def}/${dy.hp}`, rarity: dy.rarity, ability: dy.short ?? '', win: pct(r.win), draw: pct(r.draw), lose: pct(r.lose) };
  });
  out[x] = { name: dx.name, cost, stats: `${dx.atk}/${dx.def}/${dx.hp}`, rarity: dx.rarity, ability: dx.short ?? '', rivals: rows };
}
console.log(JSON.stringify(out));
