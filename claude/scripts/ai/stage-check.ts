// 시나리오 단계의 난이도 재기 (시즌 1 초안, 2026-12-31): 플레이어 노릇을 하는 AI가 기본 덱으로 단계의 상대와 둔다.
// 사용: [STAGES=1,2 | all] [N=40] [OFF=0] [ME=glass,steel,silicon,plastic] [LME=basic] [LOPP=intro|basic|master] [OPEN=0] [BOOST=1] npx vite-node scripts/ai/stage-check.ts
//   LOPP  상대의 단계를 바꿔 본다 (없으면 단계에 적힌 것)   OPEN=0  시작 배치 없이
//   BOOST=1  플레이어가 기본 덱 대신 등급 한도를 채운 덱을 든다 (scripts/ai/boost.ts, 2027-01-02: 덱 제한이 5 · 4 · 3 · 2로 늘고 상점이 생긴 뒤의 난이도)
// 상대는 단계의 캐릭터 성향과 컨셉 덱을 쓴다. 결과는 단계마다 플레이어 덱별 승률(%)
import { DECKS, SIM, applyAction, createGame, type GameState, type Side } from '../../engine/index';
import { chooseAt } from '../../engine/brain';
import { characterById } from '../../engine/characters';
import { openWith } from '../../engine/game';
import { scenarioOf, stageList } from '../../engine/scenario';
import { boostList } from './boost';

SIM.frames = false;
const sc = scenarioOf(1)!;
const want = (process.env.STAGES ?? 'all') === 'all' ? sc.stages.map((s) => s.n) : (process.env.STAGES ?? '').split(',').map(Number);
const N = Number(process.env.N ?? 40);
const OFF = Number(process.env.OFF ?? 0);
const ME = (process.env.ME ?? DECKS.map((d) => d.id).join(',')).split(',');
const LME = (process.env.LME ?? 'basic') as 'intro' | 'basic' | 'master';
const OPEN = process.env.OPEN !== '0';
const BOOST = process.env.BOOST === '1';
const out: Record<string, unknown>[] = [];
for (const st of sc.stages.filter((s) => want.includes(s.n))) {
  const level = (process.env.LOPP ?? st.level) as 'intro' | 'basic' | 'master';
  const style = characterById(st.foe)?.style;
  const list = stageList(st);
  const byDeck: Record<string, number> = {};
  let turns = 0;
  for (const deck of ME) {
    const mine = BOOST ? boostList(deck).list : null;
    let w = 0;
    for (let g = 0; g < N; g++) {
      const me: Side = (g % 2) as Side;
      const foe = (1 - me) as Side;
      const lists = me === 0 ? [mine, list] : [list, mine];
      let s: GameState = createGame(me === 0 ? [deck, st.deck] : [st.deck, deck], 7300 + st.n * 1000 + (g + OFF) * 37, { lists: lists as [null, null] }).state;
      if (OPEN && st.open) s = openWith(s, foe, st.open);
      for (let k = 0; s.phase === 'prep' && k < 4000; k++) {
        const side = s.preparing;
        const a = side === me ? chooseAt(LME, s, side).action : chooseAt(level, s, side, style).action;
        s = applyAction(s, side, a).state;
      }
      if (s.winner === me) w++;
      turns += s.turn;
    }
    byDeck[deck] = w;
  }
  out.push({ stage: st.n, foe: st.foe, level, open: OPEN && !!st.open, boost: BOOST, n: N, byDeck, turns: Math.round((turns / (N * ME.length)) * 10) / 10 });
}
console.log(JSON.stringify(out));
