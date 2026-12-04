// 판 읽기 무게를 배울 자료 (2026-12-04): 자동 대국에서 턴이 시작될 때마다 양쪽의 특징값과 그 쪽이 이겼는지를 적는다.
// 사용: vite-node scripts/brain-data.ts 판수 shard shards [정책: intro|think|basic|master] > out.csv
// 정책: intro = 옛 입문(규칙 AI), think = 새 엔진 가벼운 한 턴 계획, basic·master = 새 엔진의 그 단계 (docs/ai-tuning.md)
import { DECKS, SIM, applyAction, chooseAction, createGame, type GameState, type Side } from '../engine';
import { chooseAt, chooseThink, features } from '../engine/brain';
SIM.frames = false;
const [N, shard, shards, pol] = [Number(process.argv[2] ?? 100), Number(process.argv[3] ?? 0), Number(process.argv[4] ?? 1), process.argv[5] ?? 'intro'];
const D = DECKS.map((d) => d.id);
const pick = (s: GameState, side: Side) =>
  pol === 'think'
    ? chooseThink(s, side, { samples: 2, beam: 3, depth: 4, finalists: 6 })
    : pol === 'basic' || pol === 'master'
      ? chooseAt(pol, s, side).action
      : chooseAction(s, side);
for (let g = shard; g < N; g += shards) {
  const decks: [string, string] = [D[g % 4], D[Math.floor(g / 4) % 4]];
  let s = createGame(decks, 777000 + g * 13).state;
  const rows: { side: Side; deck: string; opp: string; f: number[] }[] = [];
  let lastTurn = -1;
  for (let n = 0; s.phase === 'prep' && n < 5000; n++) {
    if (s.turn !== lastTurn) {
      lastTurn = s.turn;
      for (const side of [0, 1] as Side[]) rows.push({ side, deck: s.players[side].deckId, opp: s.players[side === 0 ? 1 : 0].deckId, f: features(s, side) });
    }
    s = applyAction(s, s.preparing, pick(s, s.preparing)).state;
  }
  if (s.phase !== 'over') continue;
  for (const r of rows) console.log([r.deck, r.opp, s.winner === r.side ? 1 : 0, s.turn, ...r.f.map((x) => +x.toFixed(4))].join(','));
}
