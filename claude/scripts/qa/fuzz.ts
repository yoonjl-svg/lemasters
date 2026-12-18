// 출시 전 엔진 퍼징 (2026-12-14): 사람이 둘 수 있는 모든 합법 수를 무작위로 섞어 끝까지 두며, 매 걸음마다 불변 조건을 검사한다.
// 사용: npx vite-node scripts/qa/fuzz.ts [판 수=200] [씨앗=1]
//   정책은 자리마다 무작위: random(모든 합법 수 중 아무거나) · rule(규칙 AI) · mixed(반반)
//   검사: 예외 없음 · 카드 uid 중복 없음 · 필드 유닛 체력 > 0 · 수치가 유한 · 코스트 ≥ 0 · 칸·전술 칸 길이 · 손 안 한도
//         · 끝나면 승자 · 턴 상한 안에서 끝남 · JSON 왕복 · 보기(getView)·가린 상태(redactState)가 손 안·덱을 새지 않음
//         · 막힌 수는 applyAction이 거절 · 같은 씨앗·같은 수면 같은 결과(재연)
import { ALL_DECKS, RULES, applyAction, checkAction, chooseAction, createGame, getDef } from '../../engine';
import { check } from './invariants';
import { chooseAt } from '../../engine/brain';
import type { Action, GameState, HaloStat, Side } from '../../engine';

const N = Number(process.argv[2] ?? 200);
let seed = Number(process.argv[3] ?? 1);
const rnd = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];

/** 사람이 화면에서 만들 수 있는 모든 모양의 수 (합법인 것만) */
function allLegal(s: GameState, side: Side): Action[] {
  const p = s.players[side];
  const out: Action[] = [];
  const add = (a: Action) => {
    if (checkAction(s, side, a) === null) out.push(a);
  };
  const stats: HaloStat[] = ['atk', 'def', 'hp'];
  for (const c of p.hand) {
    const d = getDef(c.defId);
    for (let i = 0; i < RULES.slots; i++) {
      if (d.kind === 'unit') add({ type: 'summon', card: c.uid, slot: i });
      if (d.kind === 'item') {
        add({ type: 'equip', card: c.uid, slot: i });
        add({ type: 'equip', card: c.uid, slot: i, enemy: true });
        for (let to = 0; to < RULES.slots; to++) add({ type: 'equip', card: c.uid, slot: i, to });
        for (const stat of stats) add({ type: 'equip', card: c.uid, slot: i, stat });
      }
    }
    if (d.kind === 'spell') for (let i = 0; i < RULES.tactics; i++) add({ type: 'spell', card: c.uid, slot: i });
    if (d.kind === 'site') for (let i = 0; i < s.terrains.length; i++) add({ type: 'site', card: c.uid, index: i });
  }
  add({ type: 'shuffle' });
  add({ type: 'ready' });
  return out;
}

type Policy = 'random' | 'rule' | 'mixed' | 'brain';
function choose(pol: Policy, s: GameState, side: Side): Action {
  // 화면의 입문·기본·마스터는 새 엔진(brain)으로 둔다. 느리니 입문 깊이로
  if (pol === 'brain') {
    const a = chooseAt('intro', s, side).action;
    if (checkAction(s, side, a) !== null) throw new Error(`brain이 막힌 수를 냈다: ${JSON.stringify(a)} (${checkAction(s, side, a)})`);
    return a;
  }
  const useRule = pol === 'rule' || (pol === 'mixed' && rnd() < 0.5);
  if (useRule) return chooseAction(s, side);
  const legal = allLegal(s, side);
  // 아무거나 두면 판이 끝나지 않으니 '준비 완료'를 자주 섞는다. 덱 섞기는 라이프를 깎으므로 드물게
  if (rnd() < 0.3) return { type: 'ready' };
  const nonShuffle = legal.filter((a) => a.type !== 'shuffle');
  if (rnd() < 0.03 && legal.some((a) => a.type === 'shuffle')) return { type: 'shuffle' };
  return pick(nonShuffle.length ? nonShuffle : legal);
}

interface Problem {
  game: number;
  step: number;
  decks: [string, string];
  seed: number;
  what: string;
}
const problems: Problem[] = [];
const seen = new Map<string, number>();
const report = (p: Problem) => {
  const key = p.what.replace(/\d+/g, '#');
  seen.set(key, (seen.get(key) ?? 0) + 1);
  if ((seen.get(key) ?? 0) <= 3) problems.push(p);
};


const decks = ALL_DECKS.map((d) => d.id);
const pols: Policy[] = process.env.BRAIN ? ['brain', 'random', 'mixed'] : ['random', 'rule', 'mixed'];
let steps = 0;
let illegalChecked = 0;
let replays = 0;
const usedCards = new Map<string, number>();
const evKinds = new Map<string, number>();
const ends = { life: 0, turns: 0, other: 0 };
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const pair: [string, string] = [pick(decks), pick(decks)];
  const gameSeed = Math.floor(rnd() * 1e9);
  const pol: [Policy, Policy] = [pick(pols), pick(pols)];
  let s: GameState;
  try {
    s = createGame(pair, gameSeed, { bonus: true }).state;
  } catch (e) {
    report({ game: g, step: 0, decks: pair, seed: gameSeed, what: `createGame 예외: ${(e as Error).message}` });
    continue;
  }
  // 집중 모드 (FOCUS=1): 카드 하나를 골라 두 장을 손에 넣고 코스트와 땅을 넉넉히 준 뒤, 둘 수 있게 되면 먼저 둔다.
  // 무작위로는 거의 나오지 않는 카드(점거가 오래 필요한 건축물 등)도 매번 지나가게 한다
  let focus: string | null = null;
  if (process.env.FOCUS) {
    const pool = ALL_DECKS.flatMap((d) => d.cards.filter(([, n]) => n > 0).map(([id]) => id));
    focus = pick(pool);
    for (const sd of [0, 1] as Side[]) {
      const p = s.players[sd];
      while (p.hand.length > RULES.handCap - 2) p.deck.push(p.hand.pop()!);
      p.hand.push({ uid: s.nextUid++, defId: focus }, { uid: s.nextUid++, defId: focus });
      p.souls = 12;
    }
    s.terrains.forEach((t, i) => {
      t.controller = (i % 2) as Side;
      t.hold = 9;
    });
  }
  const start = s;
  const log: [Side, Action][] = [];
  let n = 0;
  for (; s.phase === 'prep' && n < 3000; n++) {
    const side = s.preparing;
    let a: Action;
    try {
      a = choose(pol[side], s, side);
      if (focus && rnd() < 0.7) {
        const f = allLegal(s, side).filter((x) => 'card' in x && s.players[side].hand.find((c) => c.uid === x.card)?.defId === focus);
        if (f.length) a = pick(f);
      }
    } catch (e) {
      report({ game: g, step: n, decks: pair, seed: gameSeed, what: `AI(${pol[side]}) 예외: ${(e as Error).message}` });
      break;
    }
    // 막힌 수는 거절되어야 한다: 상대 차례에 두기
    if (rnd() < 0.05) {
      illegalChecked++;
      const wrong = (1 - side) as Side;
      try {
        applyAction(s, wrong, { type: 'ready' });
        report({ game: g, step: n, decks: pair, seed: gameSeed, what: '차례가 아닌 쪽의 수가 통과했다' });
      } catch {
        /* 거절이 맞다 */
      }
    }
    const prevHand = s.players[side].hand;
    let res;
    try {
      res = applyAction(s, side, a);
      s = res.state;
      for (const ev of res.events) {
        const k = ev.t === 'starDeath' ? `starDeath:${(ev as { kind: string }).kind}` : ev.t;
        evKinds.set(k, (evKinds.get(k) ?? 0) + 1);
      }
    } catch (e) {
      report({ game: g, step: n, decks: pair, seed: gameSeed, what: `applyAction 예외 (${JSON.stringify(a)}): ${(e as Error).message}` });
      break;
    }
    log.push([side, a]);
    steps++;
    if ('card' in a) {
      const c = [...prevHand].find((x) => x.uid === a.card);
      if (c) usedCards.set(c.defId, (usedCards.get(c.defId) ?? 0) + 1);
    }
    const found = check(s);
    for (const b of found) report({ game: g, step: n, decks: pair, seed: gameSeed, what: b });
    if (found.length && process.env.DEBUG) {
      const prev = log.length >= 2 ? log[log.length - 2] : null;
      console.log('DEBUG', g, n, 'focus', focus, 'side', side, 'action', JSON.stringify(a), 'prev', JSON.stringify(prev));
      console.log('DEBUG events', res!.events.map((e) => JSON.stringify(e)).join('\n'));
      console.log('DEBUG stars', JSON.stringify(s.players.map((p) => p.stars)), 'slots', JSON.stringify(s.players.map((p) => p.slots.map((u) => u?.defId ?? null))));
    }
  }
  if (s.phase === 'prep') report({ game: g, step: n, decks: pair, seed: gameSeed, what: `3000걸음 안에 끝나지 않았다 (턴 ${s.turn})` });
  else if (s.players.some((p) => p.life <= 0)) ends.life++;
  else if (s.turn > RULES.maxTurns) ends.turns++;
  else ends.other++;
  // 재연: 같은 시작·같은 수면 같은 끝
  if (g % 5 === 0 && s.phase === 'over') {
    replays++;
    let r = start;
    try {
      for (const [sd, a] of log) r = applyAction(r, sd, a).state;
      if (JSON.stringify(r) !== JSON.stringify(s)) report({ game: g, step: log.length, decks: pair, seed: gameSeed, what: '재연 결과가 다르다 (결정성 깨짐)' });
    } catch (e) {
      report({ game: g, step: log.length, decks: pair, seed: gameSeed, what: `재연 예외: ${(e as Error).message}` });
    }
  }
}
const sec = (Date.now() - t0) / 1000;
console.log(`판 ${N} · 걸음 ${steps} · ${sec.toFixed(1)}초 · 끝: 라이프 ${ends.life} 턴 상한 ${ends.turns} 기타 ${ends.other} · 차례 검사 ${illegalChecked} · 재연 ${replays}`);
const allCards = ALL_DECKS.flatMap((d) => d.cards.filter(([, n]) => n > 0).map(([id]) => id));
const never = allCards.filter((id) => !usedCards.has(id));
console.log(`카드 ${allCards.length}종 중 한 번도 안 쓰인 것 ${never.length}: ${never.join(', ')}`);
console.log(`적게 쓰인 카드: ${[...usedCards.entries()].sort((a, b) => a[1] - b[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`사건 종류 ${evKinds.size}: ${[...evKinds.entries()].sort((a, b) => a[1] - b[1]).slice(0, 15).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`문제 종류 ${seen.size}`);
for (const [k, c] of [...seen.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${c}× ${k}`);
for (const p of problems.slice(0, 40)) console.log(JSON.stringify(p));
if (seen.size) process.exitCode = 1;
