// 자동 대국 검증: 34장 기본 덱만으로 (보너스 카드 없이) AI끼리 둔다. 2026-12-03 지형 카드를 빼서 38장 → 34장.
// 실행: npx vite-node scripts/validate.ts [판수/짝]
import { CARDS, DECKS, RULES, SIM, applyAction, chooseAction, createGame, getDef } from '../engine/index';
// 화면 재생용 장면을 만들지 않고 상태를 그 자리에서 고친다 (결과는 같고 열 배쯤 빠르다, 2026-12-03 확인)
SIM.frames = false;
SIM.inPlace = true;
import type { AiOptions, GameEvent, Side } from '../engine/index';

// 실험용 손잡이 (환경 변수): INCOME=기본 소득, LIFE=시작 라이프, BUFF='실리콘:atk:1' 같은 세력 일괄 보정
if (process.env.INCOME) RULES.baseIncome = Number(process.env.INCOME);
if (process.env.LIFE) RULES.startLife = Number(process.env.LIFE);
if (process.env.HAND) RULES.startHand = Number(process.env.HAND);
// 코스트는 기본이 바퀴 방식 (2026-12-02). LAND=1: 옛 방식(매 턴 기본 + 점거한 땅, 모아서)으로
if (process.env.LAND) RULES.income = 'land';
for (const spec of (process.env.BUFF ?? '').split(',').filter(Boolean)) {
  const [fac, stat, n] = spec.split(':');
  for (const c of CARDS) if (c.kind === 'unit' && c.faction === fac) (c as unknown as Record<string, number>)[stat] += Number(n);
}
if (process.env.SKIP_EXTRA) process.argv.push('--skip-extra');

const N = Number(process.argv[2] ?? 200);
const ids = DECKS.map((d) => d.id);
const KO: Record<string, string> = { glass: '유리', steel: '강철', silicon: '실리콘', plastic: '플라스틱' };

interface GameStat {
  winner: Side;
  turns: number;
  duels: number;
  noKill: number;
  lifeHits: number;
  firstAttacker: Side;
  timeout: boolean;
  played: [Set<string>, Set<string>];
  sites: [number, number];
  captures: number;
  shuffles: number;
  fatigue: number;
}

function play(a: string, b: string, seed: number, ai: [AiOptions, AiOptions] = [{}, {}]): GameStat {
  const r0 = createGame([a, b], seed);
  let state = r0.state;
  const firstAttacker = state.attacker;
  const st: GameStat = {
    winner: 0,
    turns: 0,
    duels: 0,
    noKill: 0,
    lifeHits: 0,
    firstAttacker,
    timeout: false,
    played: [new Set(), new Set()],
    sites: [0, 0],
    captures: 0,
    shuffles: 0,
    fatigue: 0,
  };
  const scan = (evs: GameEvent[]) => {
    for (const e of evs) {
      if (e.t === 'duelStart') st.duels++;
      else if (e.t === 'noKill') st.noKill++;
      else if (e.t === 'lifeHit') st.lifeHits++;
      else if (e.t === 'capture') st.captures++;
      else if (e.t === 'shuffle') st.shuffles++;
      else if (e.t === 'fatigue') st.fatigue++;
      else if (e.t === 'placed' && e.defId) {
        st.played[e.side].add(e.defId);
        if (e.kind === 'site') st.sites[e.side]++;
      }
    }
  };
  let steps = 0;
  while (state.phase === 'prep') {
    const side = state.preparing;
    const res = applyAction(state, side, chooseAction(state, side, ai[side]));
    scan(res.events);
    state = res.state;
    if (++steps > 5000) throw new Error(`끝나지 않는 게임 ${a} ${b} ${seed}`);
  }
  st.winner = state.winner!;
  st.turns = state.turn;
  st.timeout = state.players.every((p) => p.life > 0);
  return st;
}

const pct = (x: number, n: number) => (n ? `${((x / n) * 100).toFixed(0)}%` : '-');
const out: string[] = [];
const log = (s = '') => {
  out.push(s);
  console.log(s);
};

// ── 1. 기본 대국 ──
const wins: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
const games: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
const matrix: Record<string, Record<string, number>> = {};
let n = 0;
let firstWins = 0;
let turns = 0;
let duels = 0;
let noKill = 0;
let lifeHits = 0;
let timeouts = 0;
let captures = 0;
let shuffles = 0;
let fatigueGames = 0;
const turnHist: Record<string, number> = {};
const sitesBy: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
// 카드별: 그 카드를 낸 판의 승률
const cardPlayed: Record<string, { g: number; w: number; deck: string }> = {};

for (const a of ids) {
  matrix[a] = {};
  for (const b of ids) {
    let aw = 0;
    for (let k = 0; k < N; k++) {
      const seed = 1000003 * (ids.indexOf(a) + 1) + 7919 * (ids.indexOf(b) + 1) + k * 31337;
      const g = play(a, b, seed);
      const w = g.winner;
      if (w === 0) aw++;
      n++;
      if (w === g.firstAttacker) firstWins++;
      turns += g.turns;
      duels += g.duels;
      noKill += g.noKill;
      lifeHits += g.lifeHits;
      captures += g.captures;
      shuffles += g.shuffles;
      if (g.fatigue) fatigueGames++;
      if (g.timeout) timeouts++;
      const bucket = g.turns <= 6 ? '≤6' : g.turns <= 10 ? '7-10' : g.turns <= 16 ? '11-16' : g.turns <= 30 ? '17-30' : '31+';
      turnHist[bucket] = (turnHist[bucket] ?? 0) + 1;
      if (a !== b) {
        wins[w === 0 ? a : b]++;
        games[a]++;
        games[b]++;
      }
      sitesBy[a] += g.sites[0];
      sitesBy[b] += g.sites[1];
      ([0, 1] as Side[]).forEach((side) => {
        const deck = side === 0 ? a : b;
        for (const id of g.played[side]) {
          if (id.startsWith('alloy:')) continue; // 용광로가 만든 합금 장비는 덱 카드가 아니다
          const key = `${deck}:${id}`;
          cardPlayed[key] ??= { g: 0, w: 0, deck };
          cardPlayed[key].g++;
          if (w === side) cardPlayed[key].w++;
        }
      });
    }
    matrix[a][b] = aw;
  }
}

log(`# 자동 대국 검증 (34장 기본 덱, 보너스 없음, 짝마다 ${N}판, 자리 바꿔 양쪽; 코스트 ${RULES.income === "ramp" ? `한 바퀴마다 1씩, 최대 ${RULES.rampCap}, 턴마다 다시 채움` : `매 턴 ${RULES.baseIncome} + 점거한 땅, 모아서 최대 ${RULES.soulCap}`}, 첫 손 ${RULES.startHand}장, 섞기 ${RULES.shuffleRefill}장)`);
log();
log('## 덱별 승률 (거울전 제외)');
for (const i of ids) log(`- ${KO[i]}: ${pct(wins[i], games[i])} (${wins[i]}/${games[i]})`);
log();
log('## 상성표 (행 덱이 P0일 때 승률)');
log(`| P0 \\ P1 | ${ids.map((i) => KO[i]).join(' | ')} |`);
log(`|---|${ids.map(() => '---').join('|')}|`);
for (const a of ids) log(`| ${KO[a]} | ${ids.map((b) => pct(matrix[a][b], N)).join(' | ')} |`);
log();
log('## 판 흐름');
log(`- 선공(첫 공격자) 승률: ${pct(firstWins, n)}`);
log(`- 평균 턴 수: ${(turns / n).toFixed(1)}`);
log(`- 턴 분포: ${Object.entries(turnHist).map(([k, v]) => `${k}턴 ${pct(v, n)}`).join(', ')}`);
log(`- 턴당 결투 수: ${(duels / turns).toFixed(2)}`);
log(`- 아무도 안 쓰러진 결투: ${pct(noKill, duels)}`);
log(`- 판당 라이프 공격 수: ${(lifeHits / n).toFixed(1)}`);
log(`- 판당 점거 변화: ${(captures / n).toFixed(1)}`);
log(`- 판당 세운 건축물 (덱별, 한쪽 기준): ${ids.map((i) => `${KO[i]} ${(sitesBy[i] / (n / 2)).toFixed(2)}`).join(', ')}`);
log(`- 60턴까지 간 판: ${pct(timeouts, n)}`);
log(`- 판당 덱 섞기 (양쪽 합): ${(shuffles / n).toFixed(1)}, 덱이 바닥나 라이프를 잃은 판: ${pct(fatigueGames, n)}`);

if (process.argv.includes('--skip-extra')) process.exit(0);
// ── 2. 기여도: 전술 / 강화를 끄면 승률이 얼마나 떨어지나 ──
log();
log('## 원칙 4 확인: 전술·강화 카드(그리고 덱 섞기)를 쓰지 않으면 승률이 얼마나 떨어지나');
log('(그 덱만 해당 카드를 안 쓰고, 상대 세 덱은 정상. 카드는 덱에 그대로 있어 죽은 패가 된다)');
log('| 덱 | 정상 | 전술 안 씀 | 강화 안 씀 | 섞기 안 씀 |');
log('|---|---|---|---|---|');
for (const a of ids) {
  const rate = (opts: AiOptions) => {
    let w = 0;
    let g = 0;
    for (const b of ids) {
      if (a === b) continue;
      for (let k = 0; k < N; k++) {
        const seed = 424242 + 1000003 * (ids.indexOf(a) + 1) + 7919 * (ids.indexOf(b) + 1) + k * 31337;
        // 자리를 번갈아
        if (k % 2 === 0) {
          if (play(a, b, seed, [opts, {}]).winner === 0) w++;
        } else if (play(b, a, seed, [{}, opts]).winner === 1) w++;
        g++;
      }
    }
    return w / g;
  };
  const base = rate({});
  const ns = rate({ noSpells: true });
  const ni = rate({ noItems: true });
  const nsh = rate({ noShuffle: true });
  const f = (x: number) => `${(x * 100).toFixed(0)}%`;
  const d = (x: number) => `${f(x)} (${x - base >= 0 ? '+' : ''}${((x - base) * 100).toFixed(0)})`;
  log(`| ${KO[a]} | ${f(base)} | ${d(ns)} | ${d(ni)} | ${d(nsh)} |`);
}

// ── 3. 카드별: 낸 판의 승률 (같은 덱 평균과의 차이) ──
log();
log('## 카드별: 그 카드를 한 번이라도 낸 판의 승률 − 덱 평균 승률 (거울전 포함)');
const deckAvg: Record<string, number> = {};
for (const i of ids) {
  let w = 0;
  let g = 0;
  for (const b of ids) {
    w += matrix[i][b];
    g += N;
    w += N - matrix[b][i];
    g += N;
  }
  deckAvg[i] = w / g;
}
for (const i of ids) {
  const rows = Object.entries(cardPlayed)
    .filter(([, v]) => v.deck === i)
    .map(([k, v]) => ({ id: k.split(':')[1], rate: v.w / v.g, g: v.g }))
    .sort((x, y) => y.rate - x.rate);
  log(`- **${KO[i]}** (덱 평균 ${(deckAvg[i] * 100).toFixed(0)}%): ` +
    rows.map((r) => `${getDef(r.id).name} ${r.rate - deckAvg[i] >= 0 ? '+' : ''}${((r.rate - deckAvg[i]) * 100).toFixed(0)} (${r.g}판)`).join(', '));
}

import('node:fs').then((fs) => fs.writeFileSync(process.env.OUT ?? '/dev/null', out.join('\n') + '\n'));
