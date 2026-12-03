// 실력 검증 (2026-12-03): 기본 AI와 마스터 AI(engine/master.ts)로 덱마다 '고수가 잡으면 얼마나 세지는지'를 잰다.
//
//   gain   : 덱 X를 마스터가, 상대 덱 Y를 기본 AI가 둔다. 같은 시드로 X도 기본 AI가 둔 판과 견준다.
//            차이 = 그 덱을 잘 두면 오르는 승률 (운용 난도·실력 상한)
//   expert : 양쪽 모두 마스터. 고수끼리 두면 덱 사이 승률이 어떤지
//
// 실행 (코어 4개로 나눠서):
//   for i in 0 1 2 3; do npx vite-node scripts/skill.ts run gain 30 $i 4 > /tmp/gain$i.jsonl & done; wait
//   npx vite-node scripts/skill.ts report /tmp/gain*.jsonl
// 환경 변수 B = 마스터가 한 번 결정할 때 두어 보는 판 수 (기본 320)
import { DECKS, SIM, applyAction, chooseAction, chooseMaster, createGame } from '../engine/index';
import type { Action, GameState, Side } from '../engine/index';
import { readFileSync } from 'node:fs';

SIM.frames = false;
const ids = DECKS.map((d) => d.id);
const KO: Record<string, string> = { glass: '유리', steel: '강철', silicon: '실리콘', plastic: '플라스틱' };
const budget = Number(process.env.B ?? 320);

type Lv = 'basic' | 'master';
function play(decks: [string, string], lv: [Lv, Lv], seed: number): { winner: Side; turns: number } {
  let s: GameState = createGame(decks, seed).state;
  for (let n = 0; s.phase === 'prep' && n < 5000; n++) {
    const side = s.preparing;
    const a: Action = lv[side] === 'master' ? chooseMaster(s, side, { budget }) : chooseAction(s, side);
    s = applyAction(s, side, a).state;
  }
  return { winner: s.winner ?? 0, turns: s.turn };
}

interface Row {
  mode: string;
  x: string;
  y: string;
  xSide: Side;
  seed: number;
  /** x가 이겼나: 마스터(또는 expert의 x)로 둔 판 */
  xWin: number;
  /** gain만: 같은 시드로 x도 기본 AI가 둔 판에서 x가 이겼나 */
  xWinBasic?: number;
  turns: number;
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'run') {
  const [mode, nStr, shardStr, shardsStr] = rest;
  const N = Number(nStr);
  const shard = Number(shardStr ?? 0);
  const shards = Number(shardsStr ?? 1);
  const jobs: { x: string; y: string; xSide: Side; seed: number }[] = [];
  for (const x of ids)
    for (const y of ids) {
      if (mode === 'expert' && ids.indexOf(y) <= ids.indexOf(x)) continue; // 고수끼리는 짝마다 한 번 (자리는 바꿔 양쪽)
      for (const xSide of [0, 1] as Side[])
        for (let k = 0; k < N; k++) jobs.push({ x, y, xSide, seed: 20261203 + 7919 * k + 104729 * ids.indexOf(x) + 1299709 * ids.indexOf(y) + 15485863 * xSide });
    }
  jobs.forEach((j, i) => {
    if (i % shards !== shard) return;
    const decks: [string, string] = j.xSide === 0 ? [j.x, j.y] : [j.y, j.x];
    const lv: [Lv, Lv] = mode === 'expert' ? ['master', 'master'] : j.xSide === 0 ? ['master', 'basic'] : ['basic', 'master'];
    const g = play(decks, lv, j.seed);
    const row: Row = { mode, ...j, xWin: g.winner === j.xSide ? 1 : 0, turns: g.turns };
    if (mode === 'gain') row.xWinBasic = play(decks, ['basic', 'basic'], j.seed).winner === j.xSide ? 1 : 0;
    console.log(JSON.stringify(row));
  });
} else if (cmd === 'report') {
  const rows: Row[] = rest.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .filter((l) => l.startsWith('{'))
      .map((l) => JSON.parse(l)),
  );
  const pct = (a: number, n: number) => (n ? `${Math.round((100 * a) / n)}%` : '-');
  const gain = rows.filter((r) => r.mode === 'gain');
  if (gain.length) {
    console.log(`## 마스터가 둔 덱 vs 기본 AI가 둔 상대 (같은 시드로 기본 AI끼리 둔 판과 견줌, 판 ${gain.length})`);
    console.log('| 덱 | 기본으로 둘 때 | 마스터로 둘 때 | 오른 폭 | 거울전 (마스터 vs 기본) | 판 |');
    console.log('|---|---|---|---|---|---|');
    for (const x of ids) {
      const g = gain.filter((r) => r.x === x && r.y !== x);
      const m = gain.filter((r) => r.x === x && r.y === x);
      const b = g.reduce((n, r) => n + (r.xWinBasic ?? 0), 0);
      const w = g.reduce((n, r) => n + r.xWin, 0);
      const mw = m.reduce((n, r) => n + r.xWin, 0);
      console.log(`| ${KO[x]} | ${pct(b, g.length)} | ${pct(w, g.length)} | ${g.length ? `${Math.round((100 * (w - b)) / g.length) >= 0 ? '+' : ''}${Math.round((100 * (w - b)) / g.length)}%p` : '-'} | ${pct(mw, m.length)} | ${g.length} |`);
    }
    console.log('\n상대별 (행 = 마스터가 둔 덱, 칸 = 기본으로 둘 때 → 마스터로 둘 때)');
    console.log(`| 덱 | ${ids.map((y) => KO[y]).join(' | ')} |`);
    console.log(`|---|${ids.map(() => '---').join('|')}|`);
    for (const x of ids)
      console.log(`| ${KO[x]} | ${ids
        .map((y) => {
          const g = gain.filter((r) => r.x === x && r.y === y);
          return `${pct(g.reduce((n, r) => n + (r.xWinBasic ?? 0), 0), g.length)} → ${pct(g.reduce((n, r) => n + r.xWin, 0), g.length)}`;
        })
        .join(' | ')} |`);
  }
  const ex = rows.filter((r) => r.mode === 'expert');
  if (ex.length) {
    console.log(`\n## 고수끼리 (양쪽 모두 마스터, 판 ${ex.length}, 거울전 없음)`);
    const wins: Record<string, number> = {};
    const games: Record<string, number> = {};
    for (const r of ex) {
      for (const d of [r.x, r.y]) games[d] = (games[d] ?? 0) + 1;
      const w = r.xWin ? r.x : r.y;
      wins[w] = (wins[w] ?? 0) + 1;
    }
    for (const d of ids) console.log(`- ${KO[d]}: ${pct(wins[d] ?? 0, games[d] ?? 0)} (${wins[d] ?? 0}/${games[d] ?? 0})`);
    console.log('\n| 행 덱의 승률 | ' + ids.map((y) => KO[y]).join(' | ') + ' |');
    console.log(`|---|${ids.map(() => '---').join('|')}|`);
    for (const x of ids)
      console.log(`| ${KO[x]} | ${ids
        .map((y) => {
          if (x === y) return '-';
          const g = ex.filter((r) => (r.x === x && r.y === y) || (r.x === y && r.y === x));
          const w = g.filter((r) => (r.xWin ? r.x : r.y) === x).length;
          return pct(w, g.length);
        })
        .join(' | ')} |`);
    console.log(`\n평균 턴: ${(ex.reduce((n, r) => n + r.turns, 0) / ex.length).toFixed(1)}`);
  }
} else {
  console.log('사용: run <gain|expert> <판수> <조각> <조각 수> / report <파일...>');
}
