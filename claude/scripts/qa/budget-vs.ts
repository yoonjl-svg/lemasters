// 마스터 생각 시간 예산이 실력을 떨어뜨리나 (2026-12-14): 예산 있는 마스터 대 예산 없는 마스터, 자리 번갈아
// 사용: npx vite-node scripts/qa/budget-vs.ts [판 수=20] [예산ms=700] [씨앗=1]
import { applyAction, createGame, type Side } from '../../engine';
import { chooseAt } from '../../engine/brain';
const N = Number(process.argv[2] ?? 20);
const B = Number(process.argv[3] ?? 700);
const S = Number(process.argv[4] ?? 1);
const decks = ['steel', 'glass', 'silicon', 'plastic', 'dark'];
let win = 0;
let draw = 0;
for (let g = 0; g < N; g++) {
  const pair: [string, string] = [decks[(g + S) % 5], decks[(g * 2 + S + 1) % 5]];
  const budgeted: Side = (g % 2) as Side;
  let s = createGame(pair, 5000 + S * 1000 + g, { bonus: true }).state;
  for (let i = 0; i < 2000 && s.phase === 'prep'; i++) {
    const side = s.preparing;
    const a = chooseAt('master', s, side, undefined, side === budgeted ? { budgetMs: B } : {}).action;
    s = applyAction(s, side, a).state;
  }
  if (s.winner === budgeted) win++;
  else if (s.winner === null) draw++;
}
console.log(`예산 ${B}ms 마스터: ${win}승 / ${N}판 (${((100 * win) / N).toFixed(0)}%), 무 ${draw}`);
