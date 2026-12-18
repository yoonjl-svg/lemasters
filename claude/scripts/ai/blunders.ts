// 헛수 측정기 (2026-12-18, 만든 사람: '필드가 비었는데 눈부심을 쓴다' 같은 무의미한 전술 사용을 근본적으로 줄이자).
// AI끼리 두게 하고, 전투가 벌어질 때마다 놓인 전술 하나하나를 '그 전술이 없었다면'으로 다시 두어 본다 (같은 난수).
// 전투가 끝난 판(라이프·유닛·땅·별)이 똑같으면 그 전술은 아무 효과가 없었던 헛수다.
// 사용: LEVEL=n-master GAMES=10 OFF=0 [OPTS='{"crn":false,"prune":false,"shuffleEval":false}'] npx vite-node scripts/ai/blunders.ts
//   OPTS  마스터 생각 옵션을 덮어쓴다 (고치기 전과 견줄 때)
// 결과 (JSON 한 줄): 판 수, 놓은 전술 수, 헛수 수, 카드마다 [놓은 수, 헛수], 판당 덱 섞기 수
import { writeFileSync } from 'node:fs';
import { ALL_DECKS, RULES, SIM, applyAction, chooseAction, createGame, getDef, type GameState, type Side } from '../../engine/index';
import { DEPTH, chooseAt, determinize, mulberry } from '../../engine/brain';

SIM.frames = false;
const LEVEL = (process.env.LEVEL ?? 'n-master').replace(/^n-/, '') as keyof typeof DEPTH;
if (process.env.OPTS) Object.assign(DEPTH[LEVEL], JSON.parse(process.env.OPTS));
const GAMES = Number(process.env.GAMES ?? 10);
const OFF = Number(process.env.OFF ?? 0);

/** 전투 뒤 판의 모습: side의 손·매립지·전술 칸은 빼고 (빼 본 전술이 거기 남으니) */
function sig(s: GameState, skip: Side, drop = -1): string {
  return JSON.stringify({
    // 빼 본 카드만 빼고 손도 견준다 (담금질·용광로처럼 손에 효과를 내는 전술)
    myHand: s.players[skip].hand.filter((c) => c.uid !== drop).map((c) => [c.defId, c.boost ?? 0]).sort(),
    life: s.players.map((p) => p.life),
    slots: s.players.map((p) => p.slots.map((u) => (u ? [u.defId, u.dmg, u.bonusAtk, u.bonusDef, u.bonusHp, u.items.map((i) => i.defId)] : 0))),
    stars: s.players.map((p) => (p.stars ?? []).map((x) => [x.slot, x.kind])),
    lands: s.terrains.map((t) => [t.controller, t.hold, t.site?.defId ?? '', t.debris]),
    hands: s.players.map((p, i) => (i === skip ? 0 : p.hand.length)),
    phase: s.phase,
  });
}

/** 두는 순간 이미 쓸모없는 전술인가: 이 쪽이 아는 것만 남기고 갈래 K개를 뽑아, 이 전술을 놓고 바로 준비 완료한 판과
 *  놓지 않고 준비 완료한 판을 끝까지(이번 전투까지, 상대는 규칙 AI) 두어 견준다. 모든 갈래에서 판이 같으면 명백한 헛수 */
function obviousWaste(s: GameState, side: Side, a: { type: 'spell'; card: number; slot: number }, K = 6): boolean {
  for (let k = 0; k < K; k++) {
    const base = determinize(s, side, mulberry(7919 * (k + 1) + s.turn));
    const finish = (t: GameState) => {
      if (t.phase === 'prep' && t.preparing === side) t = applyAction(t, side, { type: 'ready' }).state;
      for (let n = 0; n < 40 && t.phase === 'prep' && t.preparing !== side; n++) t = applyAction(t, t.preparing, chooseAction(t, t.preparing)).state;
      if (t.phase === 'prep' && t.preparing === side && t.turn === s.turn) t = applyAction(t, side, { type: 'ready' }).state;
      return t;
    };
    const withIt = finish(applyAction(base, side, a).state);
    const without = finish(base);
    if (sig(withIt, side, a.card) !== sig(without, side, a.card)) return false;
  }
  return true;
}

let obvious = 0;
let placed = 0;
const obviousBy: Record<string, number> = {};
let tactics = 0;
let wasted = 0;
let shuffles = 0;
const byCard: Record<string, [number, number]> = {};
const decks = ALL_DECKS.map((d) => d.id);
for (let g = 0; g < GAMES; g++) {
  const seed = 1000 + OFF + g;
  const a = decks[(seed * 7) % decks.length];
  const b = decks[(seed * 13 + 3) % decks.length];
  let s = createGame([a, b], seed).state;
  for (let k = 0; k < 2000 && s.phase === 'prep'; k++) {
    const side = s.preparing;
    const act = chooseAt(LEVEL, s, side).action;
    if (act.type === 'shuffle') shuffles++;
    if (act.type === 'spell') {
      placed++;
      if (obviousWaste(s, side, act)) {
        obvious++;
        // DUMP=파일: 처음 찾은 명백한 헛수의 판을 저장한다 (뜯어보기용)
        if (process.env.DUMP && obvious === 1) writeFileSync(process.env.DUMP, JSON.stringify({ s, side, act }));
        const id = s.players[side].hand.find((c) => c.uid === act.card)!.defId;
        const nm = getDef(id.startsWith('dm_burst:') ? 'dm_burst' : id).name;
        obviousBy[nm] = (obviousBy[nm] ?? 0) + 1;
      }
    }
    // 준비 완료로 전투가 벌어지는 순간: 놓인 전술마다 빼 본 판과 견준다
    if (act.type === 'ready') {
      const r = applyAction(s, side, act);
      const fought = r.events.some((e) => e.t === 'battleStart');
      if (fought) {
        for (const sd of [0, 1] as Side[]) {
          s.players[sd].tactics.forEach((c, i) => {
            if (!c) return;
            const t = structuredClone(s);
            t.players[sd].tactics[i] = null;
            t.players[sd].hand.push(c);
            const r2 = applyAction(t, side, act);
            const id = c.defId.startsWith('dm_burst:') ? 'dm_burst' : c.defId;
            const row = (byCard[id] ??= [0, 0]);
            row[0]++;
            tactics++;
            if (sig(r.state, sd, c.uid) === sig(r2.state, sd, c.uid)) {
              row[1]++;
              wasted++;
            }
          });
        }
      }
      s = r.state;
      continue;
    }
    s = applyAction(s, side, act).state;
  }
}
const named = Object.fromEntries(Object.entries(byCard).sort((x, y) => y[1][1] - x[1][1]).map(([id, v]) => [getDef(id).name, v]));
console.log(JSON.stringify({ level: LEVEL, opts: process.env.OPTS ?? '', games: GAMES, placed, obvious, obviousRate: placed ? +(100 * obvious / placed).toFixed(1) : 0, obviousBy, tactics, wasted, rate: tactics ? +(100 * wasted / tactics).toFixed(1) : 0, shufflesPerGame: +(shuffles / GAMES).toFixed(2), byCard: named, rule: RULES.tactics, chooser: typeof chooseAction }));
