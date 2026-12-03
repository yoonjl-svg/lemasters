// 마스터와 기본 AI의 수가 갈리는 장면 모으기 (2026-12-03)
// 마스터끼리 두면서, 결정마다 기본 AI라면 무엇을 두었을지도 함께 적는다. 덱마다 자주 갈리는 짝을 센다.
// 실행: for i in 0 1 2 3; do B=160 npx vite-node scripts/ai-diff.ts run 4 $i 4 > /tmp/diff$i.jsonl & done; wait
//       npx vite-node scripts/ai-diff.ts report /tmp/diff*.jsonl
import { readFileSync } from 'node:fs';
import { DECKS, SIM, applyAction, chooseAction, chooseMaster, createGame, getDef } from '../engine/index';
import type { Action, GameState, Side } from '../engine/index';

SIM.frames = false;
const ids = DECKS.map((d) => d.id);
const KO: Record<string, string> = { glass: '유리', steel: '강철', silicon: '실리콘', plastic: '플라스틱' };
const budget = Number(process.env.B ?? 160);

function desc(s: GameState, side: Side, a: Action): { card: string; where: string } {
  if (a.type === 'ready') return { card: '준비 완료', where: '' };
  if (a.type === 'shuffle') return { card: '덱 섞기', where: '' };
  const c = s.players[side].hand.find((h) => h.uid === a.card);
  const name = c ? getDef(c.defId).name : '?';
  const where = a.type === 'site' || a.type === 'terrain' ? `땅${a.index}` : `칸${a.slot}`;
  return { card: name, where };
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'run') {
  const [nStr, shardStr, shardsStr] = rest;
  const N = Number(nStr);
  const shard = Number(shardStr ?? 0);
  const shards = Number(shardsStr ?? 1);
  let job = 0;
  for (const x of ids)
    for (const y of ids) {
      if (ids.indexOf(y) <= ids.indexOf(x)) continue;
      for (const xSide of [0, 1] as Side[])
        for (let k = 0; k < N; k++) {
          if (job++ % shards !== shard) continue;
          const decks: [string, string] = xSide === 0 ? [x, y] : [y, x];
          let s = createGame(decks, 777 + 7919 * k + 104729 * ids.indexOf(x) + 1299709 * ids.indexOf(y) + 15485863 * xSide).state;
          for (let n = 0; s.phase === 'prep' && n < 5000; n++) {
            const side = s.preparing;
            const m = chooseMaster(s, side, { budget });
            const b = chooseAction(s, side);
            const dm = desc(s, side, m);
            const db = desc(s, side, b);
            console.log(JSON.stringify({ deck: decks[side], turn: s.turn, attacking: s.attacker === side, m: dm, b: db, souls: s.players[side].souls }));
            s = applyAction(s, side, m).state;
          }
        }
    }
} else if (cmd === 'report') {
  const rows = rest.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .filter((l) => l.startsWith('{'))
      .map((l) => JSON.parse(l)),
  );
  for (const d of ids) {
    const r = rows.filter((x) => x.deck === d);
    const same = r.filter((x) => x.m.card === x.b.card && x.m.where === x.b.where).length;
    const sameCard = r.filter((x) => x.m.card === x.b.card && x.m.where !== x.b.where).length;
    console.log(`\n## ${KO[d]}: 결정 ${r.length}, 같은 수 ${Math.round((100 * same) / r.length)}%, 같은 카드 다른 자리 ${Math.round((100 * sameCard) / r.length)}%`);
    const pairs: Record<string, number> = {};
    for (const x of r) {
      if (x.m.card === x.b.card && x.m.where === x.b.where) continue;
      const k = x.m.card === x.b.card ? `${x.m.card}: 다른 자리 (기본 ${x.b.where} → 마스터 ${x.m.where})` : `기본 '${x.b.card}' → 마스터 '${x.m.card}'`;
      pairs[k] = (pairs[k] ?? 0) + 1;
    }
    const top = Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 14);
    for (const [k, n] of top) console.log(`- ${k}: ${n}`);
    // 카드별: 마스터가 고른 횟수 − 기본이 고른 횟수 (같은 장면에서)
    const cnt: Record<string, [number, number]> = {};
    for (const x of r) {
      (cnt[x.m.card] ??= [0, 0])[0]++;
      (cnt[x.b.card] ??= [0, 0])[1]++;
    }
    console.log(
      '  카드별 (마스터 / 기본): ' +
        Object.entries(cnt)
          .sort((a, b) => b[1][0] - b[1][1] - (a[1][0] - a[1][1]))
          .map(([k, [m, b]]) => `${k} ${m}/${b}`)
          .join(', '),
    );
  }
}
