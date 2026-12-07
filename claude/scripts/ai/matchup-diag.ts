// 상성 뜯어보기 (2026-12-07, 암흑물질이 유리에 세고 실리콘에 약한 까닭을 찾으려고 만듦): 한 덱이 한 상대와 둔 판들을 사건 단위로 센다.
// 사용: DECK=dark OPP=glass,silicon LEVEL=basic N=80 npx vite-node scripts/ai/matchup-diag.ts
// 센 것 (덱 쪽 = me): 라이프를 무엇으로 깎았나·깎였나, 상대 유닛을 무엇으로 쓰러뜨렸나, 내 유닛이 무엇에 쓰러졌나,
// 판 길이, 결투 승패, 땅, 놓은 유닛의 코스트 합, 별의 죽음. 이긴 판/진 판으로 나눠 판당 평균을 낸다.
import { applyAction, chooseAction, chooseBy, createGame, getDef, RULES, SIM, controlledCount, type AiLevel, type GameEvent, type GameState, type Side } from '../../engine/index';
import { chooseAt, type DEPTH } from '../../engine/brain';

SIM.frames = false;
if (process.env.RULES_JSON) Object.assign(RULES, JSON.parse(process.env.RULES_JSON));
const DECK = process.env.DECK ?? 'dark';
const OPPS = (process.env.OPP ?? 'glass,silicon').split(',');
const N = Number(process.env.N ?? 80);
const LEVEL = process.env.LEVEL ?? 'basic';
const pick = (lv: string, s: GameState, side: Side) =>
  lv.startsWith('n-') ? chooseAt(lv.slice(2) as keyof typeof DEPTH, s, side).action : lv === 'intro' ? chooseAction(s, side) : chooseBy(lv as AiLevel, s, side);

const kindOf = (id: string | undefined) => {
  if (!id) return '?';
  if (id.startsWith('dm_dwarf')) return '백색왜성';
  if (id.startsWith('dm_')) return getDef(id).kind === 'unit' ? '헤일로' : getDef(id).name;
  return getDef(id).name;
};

type Tally = Record<string, number>;
const add = (t: Tally, k: string, v = 1) => (t[k] = (t[k] ?? 0) + v);

for (const opp of OPPS) {
  const agg = { win: newRow(), loss: newRow() };
  let wins = 0;
  for (let g = 0; g < N; g++) {
    const me: Side = (g % 2) as Side;
    const op: Side = (1 - me) as Side;
    let s = createGame(me === 0 ? [DECK, opp] : [opp, DECK], 9100 + g * 31).state;
    const row = newRow();
    let ctxt = '전투 밖';
    for (let k = 0; s.phase === 'prep' && k < 4000; k++) {
      const side = s.preparing;
      const before = s;
      const r = applyAction(s, side, pick(LEVEL, s, side));
      const look = (sd: Side, slot: number) => r.state.players[sd].slots[slot]?.defId ?? before.players[sd].slots[slot]?.defId;
      let lastHit: Record<string, string> = {};
      for (const e of r.events as GameEvent[]) {
        switch (e.t) {
          case 'battleStart': ctxt = '전술'; break;
          case 'duelStart': ctxt = '결투'; lastHit = {}; break;
          case 'duelEnd':
            ctxt = '전투 뒤';
            if (e.winner === me) row.duelWin++;
            else if (e.winner === op) row.duelLoss++;
            else row.duelDraw++;
            break;
          case 'battleEnd': ctxt = '전투 밖'; break;
          case 'starDeath': add(row.star, e.ref.side === me ? `내 ${e.kind}` : `상대 ${e.kind}`); ctxt = `별:${e.kind}`; break;
          case 'spell': if (ctxt !== '결투') ctxt = '전술'; break;
          case 'turnStart': row.turns = e.turn; break;
          case 'hit': {
            const key = `${e.to.side}:${e.to.slot}`;
            lastHit[key] = e.from ? kindOf(look(e.from.side, e.from.slot)) : ctxt;
            if (e.shattered) add(e.to.side === me ? row.meShattered : row.oppShattered, kindOf(look(e.to.side, e.to.slot)));
            break;
          }
          case 'death': {
            const who = kindOf(e.defId);
            const how = e.to === 'gone' && ctxt === '별:hole' ? '블랙홀' : ctxt.startsWith('별:') ? ctxt.slice(2) : ctxt;
            if (e.ref.side === me) add(row.meDied, `${who} ← ${how}`);
            else add(row.oppKilled, how);
            break;
          }
          case 'lifeHit': {
            const src = ctxt === '별:hole' ? '블랙홀' : kindOf(look(e.ref.side, e.ref.slot));
            if (e.ref.side === me) add(row.dealt, src, e.damage);
            else add(row.taken, src, e.damage);
            break;
          }
          case 'fatigue': add(e.side === me ? row.taken : row.dealt, '탈진', e.damage); break;
          case 'placed':
            if (e.kind === 'unit' && e.defId) {
              const c = getDef(e.defId).cost;
              if (e.side === me) { row.meUnits++; row.meCost += c; } else { row.oppUnits++; row.oppCost += c; }
            }
            break;
        }
      }
      s = r.state;
    }
    const won = s.winner === me;
    if (won) wins++;
    row.lands = controlledCount(s, me) - controlledCount(s, op);
    row.byTurns = s.players[0].life > 0 && s.players[1].life > 0 ? 1 : 0;
    merge(won ? agg.win : agg.loss, row);
  }
  console.log(`\n===== ${DECK} 대 ${opp}: ${wins}/${N} (${Math.round((100 * wins) / N)}%) =====`);
  for (const [k, a] of Object.entries(agg)) {
    if (!a.games) continue;
    const per = (v: number) => Math.round((10 * v) / a.games) / 10;
    const top = (t: Tally, n = 8) => Object.entries(t).sort((x, y) => y[1] - x[1]).slice(0, n).map(([x, v]) => `${x} ${per(v)}`).join(', ');
    console.log(`-- ${k === 'win' ? '이긴' : '진'} 판 ${a.games}: 턴 ${per(a.turns)}, 시간 끝 ${per(a.byTurns)}, 결투 이김/짐/비김 ${per(a.duelWin)}/${per(a.duelLoss)}/${per(a.duelDraw)}, 땅 차이 ${per(a.lands)}`);
    console.log(`   놓은 유닛 나 ${per(a.meUnits)}장 ${per(a.meCost)}코 / 상대 ${per(a.oppUnits)}장 ${per(a.oppCost)}코`);
    console.log(`   준 라이프: ${top(a.dealt)}`);
    console.log(`   받은 라이프: ${top(a.taken)}`);
    console.log(`   상대 유닛 쓰러뜨림: ${top(a.oppKilled)}`);
    console.log(`   내 유닛 쓰러짐: ${top(a.meDied, 10)}`);
    console.log(`   깨짐 (상대/나): ${top(a.oppShattered, 4)} / ${top(a.meShattered, 4)}`);
    console.log(`   별의 죽음: ${top(a.star)}`);
  }
}

function newRow() {
  return {
    games: 0, turns: 0, byTurns: 0, duelWin: 0, duelLoss: 0, duelDraw: 0, lands: 0, meUnits: 0, meCost: 0, oppUnits: 0, oppCost: 0,
    dealt: {} as Tally, taken: {} as Tally, oppKilled: {} as Tally, meDied: {} as Tally, oppShattered: {} as Tally, meShattered: {} as Tally, star: {} as Tally,
  };
}
function merge(a: ReturnType<typeof newRow>, b: ReturnType<typeof newRow>) {
  a.games += 1;
  for (const k of ['turns', 'byTurns', 'duelWin', 'duelLoss', 'duelDraw', 'lands', 'meUnits', 'meCost', 'oppUnits', 'oppCost'] as const) a[k] += b[k];
  for (const k of ['dealt', 'taken', 'oppKilled', 'meDied', 'oppShattered', 'meShattered', 'star'] as const) for (const [x, v] of Object.entries(b[k])) add(a[k], x, v);
}
