// AI 단계 맞대결 (docs/ai-tuning.md §5). 한 바퀴 = 덱 4×4(거울전 포함) × 자리 바꿔 두 번 = 32판, 덱 수가 바뀌면 덱²×2.
// 사용: npx vite-node scripts/ai/vs.ts A B 바퀴 shard shards > 결과.jsonl   (보통 scripts/ai/ladder.sh로 네 갈래)
// 단계 이름:
//   intro basic master  옛 AI (engine/ai.ts의 규칙 AI, engine/master.ts의 몬테카를로). god = 옛 마스터 ×4 (측정용)
//   n-intro n-basic n-master  새 엔진 (engine/brain.ts의 DEPTH). 캐릭터는 n-master@bella 처럼
//   n-<변형>  환경 변수 VARIANTS='{"이름":{ThinkOptions}}'로 DEPTH에 더한 변형 (실험용)
//            "base":"master"를 주면 그 단계의 설정 위에 덮어쓴다. 판 읽기 모형은 EVAL_MODELS (scripts/ai/value-models.ts)
import './value-models';
import { ALL_DECKS, DECKS, RULES, SIM, applyAction, chooseBy, createGame, type Action, type GameState, type Side } from '../../engine/index';
import { DEPTH, chooseAt } from '../../engine/brain';
import { characterById } from '../../engine/characters';
for (const [k, v] of Object.entries(JSON.parse(process.env.VARIANTS ?? '{}') as Record<string, { base?: keyof typeof DEPTH }>)) {
  const { base, ...rest } = v;
  (DEPTH as Record<string, unknown>)[k] = { ...(base ? DEPTH[base] : {}), ...rest };
}
SIM.frames = false;
// 동전 규칙 실험: COINS='2+1' = 동전 2개 + 늘 앞면 1 (기본 '3+0')
if (process.env.COINS) {
  const [c, sure] = process.env.COINS.split('+').map(Number);
  Object.assign(RULES, { coins: c, sureHeads: sure ?? 0 });
}
const [A, B, R, shard, shards] = process.argv.slice(2);
// 같은 판을 다시 두지 않으려면 VS_SEED를 바꾼다 (기본 424242: 같은 바퀴 수면 같은 판들)
const SEED = Number(process.env.VS_SEED ?? 424242);
// ALLDECKS=1이면 숨은 덱 암흑물질까지 (한 바퀴 = 5×5×2 = 50판)
const D = (process.env.ALLDECKS ? ALL_DECKS : DECKS).map((d) => d.id);
const pick = (who: string, s: GameState, side: Side): Action => {
  const [lv, ch] = who.split('@');
  if (lv.startsWith('n-')) return chooseAt(lv.slice(2) as keyof typeof DEPTH, s, side, ch ? characterById(ch)?.style : undefined).action;
  if (lv === 'god') return chooseBy('master', s, side, { budget: 1280 });
  return chooseBy(lv as 'intro' | 'basic' | 'master', s, side);
};
let gi = 0;
for (let r = 0; r < Number(R); r++)
  for (const da of D)
    for (const db of D)
      for (const aSide of [0, 1] as Side[]) {
        // NOMIRROR=1이면 같은 덱끼리는 건너뛴다 (덱 균형을 볼 때 판을 아끼려고)
        if (process.env.NOMIRROR && da === db) continue;
        if (gi++ % Number(shards) !== Number(shard)) continue;
        const decks: [string, string] = aSide === 0 ? [da, db] : [db, da];
        let s = createGame(decks, SEED + gi * 7919).state;
        const lvOf = (side: Side) => (side === aSide ? A : B);
        const t0 = Date.now();
        for (let n = 0; s.phase === 'prep' && n < 5000; n++) s = applyAction(s, s.preparing, pick(lvOf(s.preparing), s, s.preparing)).state;
        console.log(JSON.stringify({ A, B, aDeck: da, bDeck: db, aSide, aWin: s.winner === aSide ? 1 : 0, turns: s.turn, ms: Date.now() - t0 }));
      }
