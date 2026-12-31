// 카드 점검 (2026-12-05, 암흑물질 균형을 맞추며 만든 방법을 모든 덱에 쓰게): 한 덱의 카드가 제 몫을 하는지 자동 대국으로 본다.
// 사용: DECK=dark [손잡이…] npx vite-node scripts/ai/card-check.ts > out.json   (docs/ai-tuning.md §8)
//
// 손잡이 (환경 변수):
//   DECK   점검할 덱 (기본 dark). 상대는 나머지 보이는 덱 넷 (DECKS)
//   FILL   빼낸 장을 채울 유닛 (기본: 그 덱에서 가장 싼 유닛 가운데 장 수가 가장 많은 것. 암흑물질이면 암흑 헤일로)
//   DROP   빼 보기: 카드 id들(쉼표)을 FILL로 바꾼다. tactics | sites | all 이면 그 덱의 전술·강화 | 건축물 | 둘 다
//   SET    장 수 바꾸기: id=n,id=n … 남거나 모자란 장은 FILL로 (34장 유지)
//   DEAD   들고만 있기: 그 카드들의 코스트를 99로 (손에 쥐지만 못 쓴다). 빼 보기와 견주면 '카드가 해로운지, 몸이 모자란지'가 갈린다
//   LEVEL  양쪽 AI (intro | basic | master = 옛 AI, n-intro | n-basic | n-master = 새 엔진. 기본 intro)
//   LME, LOPP  점검하는 덱 쪽 / 상대 쪽 AI를 따로 (교차 대국: 덱이 잘 두는 상대에게 약한지)
//   OPPS   상대 덱 직접 정하기 (예: dark)
//   N      상대 덱마다 판 수 (기본 80, 자리는 번갈아), OFF  시드를 밀어 같은 설정을 여러 갈래로 나눠 돌린다
//   STATS  유닛 수치를 바꿔 본다: id=공/방/체 (쉼표로 여럿)
//   COST   카드 비용을 바꿔 본다: id=n (쉼표로 여럿. 2026-12-31 시즌 카드의 비용을 맞추려고)
//   RULES_JSON  규칙 손잡이를 바꿔 본다 (예: '{"darkDwarf":false}'), NOCOST=1  헤일로 코스트가 자라지 않게 (모두 1)
// 결과 (JSON 한 줄): 승률, 상대 덱마다 이긴 판, 카드마다 쓴 판·그 판의 승리·쓴 횟수 (쓴 판의 승률은 '질 때 쓰는 카드'와 섞여 있으니 원인으로 읽지 않는다)
import { applyAction, chooseAction, chooseBy, createGame, DECKS, getDeck, getDef, RULES, SIM, type AiLevel, type GameState, type Side } from '../../engine/index';
import { HALO_STAGES } from '../../engine/cards';
import { chooseAt, type DEPTH } from '../../engine/brain';

SIM.frames = false;
if (process.env.RULES_JSON) Object.assign(RULES, JSON.parse(process.env.RULES_JSON));
if (process.env.NOCOST) for (const id of HALO_STAGES) (getDef(id) as { cost: number }).cost = 1;
// STATS  유닛 수치 바꿔 보기: id=공/방/체,id=공/방/체 (예: pet_bottle_archer=4/1/2, 2026-12-14)
for (const part of (process.env.STATS ?? '').split(',').filter(Boolean)) {
  const [id, v] = part.split('=');
  const [atk, def, hp] = v.split('/').map(Number);
  Object.assign(getDef(id) as { atk: number; def: number; hp: number }, { atk, def, hp });
}
for (const part of (process.env.COST ?? '').split(',').filter(Boolean)) {
  const [id, v] = part.split('=');
  (getDef(id) as { cost: number }).cost = Number(v);
}
const DECK = process.env.DECK ?? 'dark';
const N = Number(process.env.N ?? 80);
const OFF = Number(process.env.OFF ?? 0);
const LEVEL = process.env.LEVEL ?? 'intro';
const LME = process.env.LME ?? LEVEL;
const LOPP = process.env.LOPP ?? LEVEL;
const pick = (lv: string, s: GameState, side: Side) =>
  lv.startsWith('n-') ? chooseAt(lv.slice(2) as keyof typeof DEPTH, s, side).action : lv === 'intro' ? chooseAction(s, side) : chooseBy(lv as AiLevel, s, side);

const cards = getDeck(DECK).cards;
const units = cards.filter(([id, n]) => n > 0 && getDef(id).kind === 'unit');
const cheapest = Math.min(...units.map(([id]) => getDef(id).cost));
const FILL = process.env.FILL ?? units.filter(([id]) => getDef(id).cost === cheapest).sort((a, b) => b[1] - a[1])[0][0];
const fill = cards.find(([id]) => id === FILL)!;
const GROUPS: Record<string, (id: string) => boolean> = {
  tactics: (id) => ['spell', 'item'].includes(getDef(id).kind),
  sites: (id) => getDef(id).kind === 'site',
  all: (id) => getDef(id).kind !== 'unit',
};
const drop = process.env.DROP ?? '';
const dropIds = !drop ? [] : GROUPS[drop] ? cards.map(([id]) => id).filter(GROUPS[drop]) : drop.split(',');
for (const id of dropIds) {
  const c = cards.find((x) => x[0] === id)!;
  fill[1] += c[1];
  c[1] = 0;
}
for (const kv of (process.env.SET ?? '').split(',').filter(Boolean)) {
  const [id, v] = kv.split('=');
  // 덱 목록에 없는 카드(중립 카드, 2026-12-31)는 0장으로 더해 두고 센다
  if (!cards.some((x) => x[0] === id)) {
    getDef(id);
    cards.push([id, 0]);
  }
  const c = cards.find((x) => x[0] === id)!;
  fill[1] += c[1] - Number(v);
  c[1] = Number(v);
}
for (const id of (process.env.DEAD ?? '').split(',').filter(Boolean)) (getDef(id) as { cost: number }).cost = 99;

const used: Record<string, { games: number; wins: number; times: number }> = {};
const byOpp: Record<string, number> = {};
let win = 0;
let n = 0;
// OPPS  상대 덱을 직접 정한다 (쉼표, 예: dark 또는 steel,glass,silicon,dark). 없으면 보이는 덱 가운데 나 말고 모두
const OPPS = process.env.OPPS ? process.env.OPPS.split(',') : DECKS.map((d) => d.id).filter((id) => id !== DECK);
for (const opp of OPPS) {
  let w = 0;
  for (let g = 0; g < N; g++) {
    const me: Side = (g % 2) as Side;
    let s = createGame(me === 0 ? [DECK, opp] : [opp, DECK], 9100 + (g + OFF) * 31).state;
    const seen = new Set<string>();
    for (let k = 0; s.phase === 'prep' && k < 4000; k++) {
      const side = s.preparing;
      const r = applyAction(s, side, pick(side === me ? LME : LOPP, s, side));
      for (const e of r.events) {
        const id = e.t === 'used' && e.side === me ? e.defId : e.t === 'placed' && e.side === me && e.kind !== 'unit' ? e.defId : e.t === 'spell' && e.ref.side === me ? e.defId : undefined;
        if (!id) continue;
        seen.add(id);
        (used[id] ??= { games: 0, wins: 0, times: 0 }).times++;
      }
      s = r.state;
    }
    const won = s.winner === me;
    if (won) w++;
    for (const id of seen) {
      used[id].games++;
      if (won) used[id].wins++;
    }
  }
  byOpp[opp] = w;
  win += w;
  n += N;
}
console.log(
  JSON.stringify({
    deck: DECK,
    fill: FILL,
    drop,
    set: process.env.SET ?? '',
    dead: process.env.DEAD ?? '',
    me: LME,
    opp: LOPP,
    n,
    win,
    rate: Math.round((1000 * win) / n) / 10,
    byOpp,
    used: Object.fromEntries(Object.entries(used).map(([k, v]) => [getDef(k).name, v])),
  }),
);
