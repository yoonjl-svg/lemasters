// 출시 전 성능 (2026-12-14): 판 중간 상태들에서 AI 한 수 생각 시간을 단계별로 잰다 (이 서버 기준. 휴대폰은 몇 배 느리다)
// 사용: npx vite-node scripts/qa/perf.ts [상태 수=60]
import { applyAction, chooseAction, createGame, type GameState } from '../../engine';
import { chooseAt } from '../../engine/brain';
const N = Number(process.argv[2] ?? 60);
const decks = ['steel', 'glass', 'silicon', 'plastic', 'dark'];
const states: GameState[] = [];
let k = 0;
while (states.length < N) {
  const pair: [string, string] = [decks[k % 5], decks[(k * 3 + 1) % 5]];
  let s = createGame(pair, 1000 + k++, { bonus: true }).state;
  for (let i = 0; i < 400 && s.phase === 'prep'; i++) {
    if (i % 9 === 4 && states.length < N) states.push(s);
    s = applyAction(s, s.preparing, chooseAction(s, s.preparing)).state;
  }
}
const q = (xs: number[], p: number) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const BUDGET = Number(process.env.BUDGET ?? 0);
for (const lv of ['intro', 'basic', 'master'] as const) {
  const t: number[] = [];
  for (const s of states) {
    const t0 = performance.now();
    chooseAt(lv, s, s.preparing, undefined, lv === 'master' && BUDGET ? { budgetMs: BUDGET } : {});
    t.push(performance.now() - t0);
  }
  console.log(`${lv}: 중간 ${q(t, 0.5).toFixed(0)}ms · 95% ${q(t, 0.95).toFixed(0)}ms · 최대 ${Math.max(...t).toFixed(0)}ms (${t.length}수)`);
}
