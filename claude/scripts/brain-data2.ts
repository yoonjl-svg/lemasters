// 판 읽기 실험 자료 2판 (2026-12-04, docs/ai-tuning.md §3): 기본 특징값 22개 + 넓힌 특징값 20개 + 카드 장수, 판 번호.
// 줄: 판번호,내 덱,상대 덱,이겼나,끝난 턴,이 턴,기본 22,넓힌 20,카드("h:id=n;f:id=n")
// 사용: npx vite-node scripts/brain-data2.ts 판수 shard shards 정책(basic|master|intro) [시작 번호] > out.csv
//   MIDPREP=1: 놓는 중인 판도 모은다 — 수를 하나 둘 때마다 다음에 둘 쪽의 판 (빔이 읽는 모양). 줄 끝에 갈래 t(턴 시작)·m(놓는 중)을 붙인다
import { DECKS, SIM, applyAction, chooseAction, createGame, type GameState, type Side } from '../engine';
import { DEPTH, cardCounts, chooseAt, features, featuresExt } from '../engine/brain';
SIM.frames = false;
Object.assign(DEPTH as Record<string, unknown>, JSON.parse(process.env.VARIANTS ?? '{}'));
const [N, shard, shards, pol, base] = [Number(process.argv[2] ?? 100), Number(process.argv[3] ?? 0), Number(process.argv[4] ?? 1), process.argv[5] ?? 'basic', Number(process.argv[6] ?? 0)];
const D = DECKS.map((d) => d.id);
const MID = process.env.MIDPREP === '1';
const pick = (s: GameState, side: Side) => (pol === 'intro' ? chooseAction(s, side) : chooseAt(pol as keyof typeof DEPTH, s, side).action);
for (let g = base + shard; g < base + N; g += shards) {
  const decks: [string, string] = [D[g % D.length], D[Math.floor(g / D.length) % D.length]];
  let s = createGame(decks, 991000 + g * 17).state;
  const rows: { side: Side; turn: number; f: number[]; c: Record<string, number>; k: string }[] = [];
  const row = (side: Side, k: string) => rows.push({ side, turn: s.turn, f: [...features(s, side), ...featuresExt(s, side)], c: cardCounts(s, side), k });
  let lastTurn = -1;
  for (let n = 0; s.phase === 'prep' && n < 5000; n++) {
    if (s.turn !== lastTurn) {
      lastTurn = s.turn;
      for (const side of [0, 1] as Side[]) row(side, 't');
    }
    s = applyAction(s, s.preparing, pick(s, s.preparing)).state;
    if (MID && s.phase === 'prep' && s.turn === lastTurn) row(s.preparing, 'm');
  }
  if (s.phase !== 'over') continue;
  for (const r of rows) {
    const cards = Object.entries(r.c).map(([k, v]) => `${k}=${v}`).join(';');
    console.log([g, s.players[r.side].deckId, s.players[r.side === 0 ? 1 : 0].deckId, s.winner === r.side ? 1 : 0, s.turn, r.turn, ...r.f.map((x) => +x.toFixed(4)), cards, ...(MID ? [r.k] : [])].join(','));
  }
}
