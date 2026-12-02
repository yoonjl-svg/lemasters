// 실리콘 진단: 실리콘이 다른 덱과 둘 때 덱이 바닥나 라이프를 잃는 판, 웨이퍼 마도사로 더 뽑은 장수, 손 안의 카드가 넘쳐 버린 장수, 칩 버그 소멸 수를 센다.
// 사용: npx tsx scripts/diag-silicon.ts [판 수]
import { applyAction, chooseAction, createGame } from '../engine/index';
import type { GameEvent, Side } from '../engine/index';

const N = Number(process.argv[2] ?? 100);
const foes = ['glass', 'steel', 'plastic'];
let games = 0, wins = 0, fatigueGames = 0, exiles = 0, drawsTotal = 0, turnsTotal = 0;
for (const foe of foes) {
  for (let i = 0; i < N; i++) {
    const me: Side = (i % 2) as Side;
    const decks: [string, string] = me === 0 ? ['silicon', foe] : [foe, 'silicon'];
    let { state } = createGame(decks, 1000 + i);
    let fat = false;
    const scan = (evs: GameEvent[]) => {
      for (const e of evs) {
        if (e.t === 'fatigue' && e.side === me) fat = true;
        if (e.t === 'draw' && e.side === me) drawsTotal++;
        if (e.t === 'exile' && e.side !== me) exiles++;
      }
    };
    for (let step = 0; step < 4000 && state.phase !== 'over'; step++) {
      const side = state.preparing;
      const a = chooseAction(state, side);
      const r = applyAction(state, side, a);
      state = r.state;
      scan(r.events);
    }
    games++;
    turnsTotal += state.turn;
    if (state.winner === me) wins++;
    if (fat) fatigueGames++;
  }
}
console.log(`실리콘 ${games}판: 승률 ${((wins / games) * 100).toFixed(0)}%, 실리콘 덱이 바닥난 판 ${((fatigueGames / games) * 100).toFixed(0)}%, 판당 실리콘이 뽑은 장수 ${(drawsTotal / games).toFixed(1)}, 판당 소멸 ${(exiles / games).toFixed(2)}, 평균 ${(turnsTotal / games).toFixed(1)}턴`);
