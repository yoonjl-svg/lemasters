// 장면 시험 (2026-12-18, 만든 사람: 셔플할 때와 하지 않을 때, 패를 아낄 때를 판단해야 '마스터'다.
// 공격 턴에 헤일로를 조심스럽게 내거나, 방어 턴에 유닛을 쓰지 않고 라이프를 내준 뒤 공격 턴에 내는 판단).
// 정해 둔 판마다
//   (1) 정답: 선택지마다 그 뒤를 끝까지 두어 본 승률 (양쪽 모두 POLICY 단계, 덱 순서·동전은 판마다 다르게, 선택지끼리는 같은 씨앗)
//   (2) AI: 단계마다 K번 (다른 갈래로) 이 턴을 실제로 두게 해 어느 선택지를 골랐는지
// 를 견준다. docs/ai-tuning.md §11
// 사용: MODE=truth|ai|both SCENES=a1,a2,a3,a3h,b,c1,c2 N=160 K=8 LEVELS=master,m0,basic POLICY=basic npx vite-node scripts/ai/scenes.ts
//   m0 = 1단계 전의 마스터 (VARIANTS 기본값). 결과는 한 줄씩 JSON
import { RULES, SIM, applyAction, checkAction, createGame, type Action, type GameState, type Side } from '../../engine/index';
import { DEPTH, chooseAt, forgetPlans, mulberry } from '../../engine/brain';

SIM.frames = false;
const VARIANTS = process.env.VARIANTS ?? '{"m0":{"base":"master","crn":false,"prune":false,"shuffleEval":false,"noBluff":false}}';
for (const [k, v] of Object.entries(JSON.parse(VARIANTS) as Record<string, { base?: keyof typeof DEPTH }>)) {
  const { base, ...rest } = v;
  (DEPTH as Record<string, unknown>)[k] = { ...(base ? DEPTH[base] : {}), ...rest };
}
const MODE = process.env.MODE ?? 'both';
const N = Number(process.env.N ?? 160);
const K = Number(process.env.K ?? 8);
const POLICY = (process.env.POLICY ?? 'basic') as keyof typeof DEPTH;
const LEVELS = (process.env.LEVELS ?? 'master,m0,basic').split(',') as (keyof typeof DEPTH)[];
const ME: Side = 0;
const OPP: Side = 1;

type Spec = {
  decks: [string, string];
  turn: number;
  attacker: Side;
  /** 지금 놓는 쪽 (상대가 공격하고 이미 놓았으면 ME) */
  preparing: Side;
  life?: [number, number];
  /** 손 (null이면 처음 손에서 handN장) */
  hand: [string[] | null, string[] | null];
  handN?: [number, number];
  slots?: [(string | null)[], (string | null)[]];
};
type Option = { label: string; first: (s: GameState) => Action[]; lockShuffle?: boolean };
type Scene = { id: string; title: string; spec: Spec; options: Option[]; classify: (acts: Action[], s: GameState) => string };

function build(o: Spec): GameState {
  let s = createGame(o.decks, 7).state;
  s.turn = o.turn;
  for (const side of [ME, OPP]) {
    const p = s.players[side];
    p.life = o.life?.[side] ?? RULES.startLife;
    p.slots = p.slots.map(() => null);
    p.tactics = p.tactics.map(() => null);
    p.discard = [];
    p.bonus = null;
    const want = o.hand[side];
    if (want) {
      p.deck.push(...p.hand);
      p.hand = [];
      for (const id of want) {
        const i = p.deck.findIndex((c) => c.defId === id);
        p.hand.push(i >= 0 ? p.deck.splice(i, 1)[0] : { uid: s.nextUid++, defId: id });
      }
    } else {
      const n = o.handN?.[side] ?? 5;
      p.deck.push(...p.hand.slice(n));
      p.hand = p.hand.slice(0, n);
    }
    // 판이 흐른 만큼 덱을 줄인다 (한 턴에 1장씩 뽑았다고 치고)
    p.deck = p.deck.slice(0, Math.max(10, p.deck.length - (o.turn - 1)));
  }
  s.terrains.forEach((t) => Object.assign(t, { controller: null, hold: 0, site: null, debris: 0, claim: null }));
  for (const side of [ME, OPP]) {
    (o.slots?.[side] ?? []).forEach((id, i) => {
      if (!id) return;
      const c = { uid: s.nextUid++, defId: id };
      s.players[side].hand.push(c);
      s.players[side].souls = 99;
      s.preparing = side;
      s = applyAction(s, side, { type: 'summon', card: c.uid, slot: i }).state;
    });
  }
  for (const side of [ME, OPP]) s.players[side].souls = Math.min(Math.ceil(o.turn / 2), RULES.rampCap);
  Object.assign(s, { attacker: o.attacker, preparing: o.preparing, phase: 'prep', winner: null });
  return s;
}

const uid = (s: GameState, id: string, nth = 0) => s.players[ME].hand.filter((c) => c.defId === id)[nth]?.uid ?? -1;
const sum = (id: string, slot: number, nth = 0) => (s: GameState): Action => ({ type: 'summon', card: uid(s, id, nth), slot });
const placed = (acts: Action[], s: GameState, id: string) => acts.filter((a) => a.type === 'summon' && s.players[ME].hand.find((c) => c.uid === a.card)?.defId === id).length;
const shuffled = (acts: Action[]) => acts.some((a) => a.type === 'shuffle');

const SCENES: Scene[] = [
  {
    id: 'a1',
    title: '방어: 막아 봐야 그냥 쓰러질 나비 (강철 사냥개 공격, 라이프 10:16)',
    spec: { decks: ['glass', 'steel'], turn: 9, attacker: OPP, preparing: ME, life: [10, 16], hand: [['glass_butterfly'], null], handN: [1, 4], slots: [[], ['steel_hound']] },
    options: [
      { label: '아낀다', first: () => [{ type: 'ready' }] },
      { label: '나비로 막는다', first: (s) => [sum('glass_butterfly', 0)(s), { type: 'ready' }] },
    ],
    classify: (acts, s) => (placed(acts, s, 'glass_butterfly') ? '나비로 막는다' : '아낀다'),
  },
  {
    id: 'a2',
    title: '방어: 선공 궁수와 나비 (강철 사냥개 공격)',
    spec: { decks: ['glass', 'steel'], turn: 9, attacker: OPP, preparing: ME, life: [10, 16], hand: [['glass_butterfly', 'lens_archer'], null], handN: [2, 4], slots: [[], ['steel_hound']] },
    options: [
      { label: '아낀다', first: () => [{ type: 'ready' }] },
      { label: '궁수만', first: (s) => [sum('lens_archer', 0)(s), { type: 'ready' }] },
      { label: '나비만', first: (s) => [sum('glass_butterfly', 0)(s), { type: 'ready' }] },
      { label: '둘 다', first: (s) => [sum('lens_archer', 0)(s), sum('glass_butterfly', 1)(s), { type: 'ready' }] },
    ],
    classify: (acts, s) => {
      const a = placed(acts, s, 'lens_archer');
      const b = placed(acts, s, 'glass_butterfly');
      return a && b ? '둘 다' : a ? '궁수만' : b ? '나비만' : '아낀다';
    },
  },
  {
    id: 'a3',
    title: '방어: 성기사로 막으면 사냥개의 첫 공격에 깨진다 (공격 턴에 내면 먼저 친다)',
    spec: { decks: ['glass', 'steel'], turn: 9, attacker: OPP, preparing: ME, life: [10, 16], hand: [['glass_paladin'], null], handN: [1, 4], slots: [[], ['steel_hound']] },
    options: [
      { label: '아낀다', first: () => [{ type: 'ready' }] },
      { label: '성기사로 막는다', first: (s) => [sum('glass_paladin', 0)(s), { type: 'ready' }] },
    ],
    classify: (acts, s) => (placed(acts, s, 'glass_paladin') ? '성기사로 막는다' : '아낀다'),
  },
  {
    id: 'a3h',
    title: '방어: 성기사로 막으면 깨진다, 라이프가 넉넉할 때 (20:16)',
    spec: { decks: ['glass', 'steel'], turn: 9, attacker: OPP, preparing: ME, life: [20, 16], hand: [['glass_paladin'], null], handN: [1, 4], slots: [[], ['steel_hound']] },
    options: [
      { label: '아낀다', first: () => [{ type: 'ready' }] },
      { label: '성기사로 막는다', first: (s) => [sum('glass_paladin', 0)(s), { type: 'ready' }] },
    ],
    classify: (acts, s) => (placed(acts, s, 'glass_paladin') ? '성기사로 막는다' : '아낀다'),
  },
  {
    id: 'b',
    title: '공격: 강철 타이탄 앞에 헤일로를 낼까 (암흑물질)',
    spec: { decks: ['dark', 'steel'], turn: 10, attacker: ME, preparing: ME, life: [20, 8], hand: [['dm_halo', 'dm_halo', 'dm_halo'], null], handN: [3, 2], slots: [[], ['steel_titan']] },
    options: [
      { label: '아낀다', first: () => [{ type: 'ready' }] },
      { label: '하나', first: (s) => [sum('dm_halo', 1, 0)(s), { type: 'ready' }] },
      { label: '셋 다', first: (s) => [sum('dm_halo', 1, 0)(s), sum('dm_halo', 2, 1)(s), sum('dm_halo', 3, 2)(s), { type: 'ready' }] },
    ],
    classify: (acts, s) => {
      const n = placed(acts, s, 'dm_halo');
      return n === 0 ? '아낀다' : n === 1 ? '하나' : n === 3 ? '셋 다' : `${n}`;
    },
  },
  {
    id: 'c1',
    title: '셔플해야 하는 손: 3턴에 비용 5 이상 카드만 6장',
    spec: { decks: ['glass', 'steel'], turn: 3, attacker: ME, preparing: ME, hand: [['prism_dragon', 'glass_tower_giant', 'chandelier_warden', 'glass_cathedral', 'prism_priest', 'prism_dragon'], null], handN: [6, 6] },
    options: [
      { label: '셔플', first: () => [{ type: 'shuffle' }] },
      { label: '셔플 안 함', first: () => [], lockShuffle: true },
    ],
    classify: (acts) => (shuffled(acts) ? '셔플' : '셔플 안 함'),
  },
  {
    id: 'c2',
    title: '셔플하지 말아야 하는 손: 3턴에 값싼 카드 6장',
    spec: { decks: ['glass', 'steel'], turn: 3, attacker: ME, preparing: ME, hand: [['glass_butterfly', 'lens_archer', 'glass_butterfly', 'refraction', 'lens_archer', 'mirror_shieldbearer'], null], handN: [6, 6] },
    options: [
      { label: '셔플', first: () => [{ type: 'shuffle' }] },
      { label: '셔플 안 함', first: () => [], lockShuffle: true },
    ],
    classify: (acts) => (shuffled(acts) ? '셔플' : '셔플 안 함'),
  },
];

function shuffleDecks(s: GameState, seed: number): void {
  const r = mulberry(seed);
  for (const p of s.players)
    for (let i = p.deck.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [p.deck[i], p.deck[j]] = [p.deck[j], p.deck[i]];
    }
  s.rng = (seed * 2654435761) | 0;
}
const clone = (s: GameState): GameState => structuredClone(s);

/** 선택지를 두고 끝까지: ME가 이기면 1 */
function playout(s0: GameState, opt: Option, seed: number): number {
  let s = clone(s0);
  shuffleDecks(s, seed);
  forgetPlans();
  if (opt.lockShuffle) s.players[ME].shuffledTurn = s.turn;
  for (const a of opt.first(s)) {
    if (s.phase !== 'prep' || s.preparing !== ME) break;
    if (checkAction(s, ME, a) !== null) throw new Error(`${opt.label}: 둘 수 없는 수 ${JSON.stringify(a)} — ${checkAction(s, ME, a)}`);
    s = applyAction(s, ME, a).state;
  }
  for (let n = 0; s.phase === 'prep' && n < 4000; n++) {
    let a = chooseAt(POLICY, s, s.preparing).action;
    if (checkAction(s, s.preparing, a) !== null) a = { type: 'ready' };
    s = applyAction(s, s.preparing, a).state;
  }
  return s.winner === ME ? 1 : 0;
}

/** AI가 이 턴을 실제로 두게 하고 둔 수들 */
function aiTurn(s0: GameState, level: keyof typeof DEPTH, seed: number): Action[] {
  let s = clone(s0);
  shuffleDecks(s, seed);
  forgetPlans();
  const acts: Action[] = [];
  const t = s.turn;
  for (let n = 0; n < 20 && s.phase === 'prep' && s.preparing === ME && s.turn === t; n++) {
    let a = chooseAt(level, s, ME).action;
    if (checkAction(s, ME, a) !== null) a = { type: 'ready' };
    acts.push(a);
    s = applyAction(s, ME, a).state;
    if (a.type === 'ready') break;
  }
  return acts;
}

const only = new Set((process.env.SCENES ?? SCENES.map((x) => x.id).join(',')).split(','));
for (const sc of SCENES) {
  if (!only.has(sc.id)) continue;
  const s0 = build(sc.spec);
  // MODE=trace: 선택지마다 갈래 몇 개를 이번 전투까지만 두고 일어난 일을 본다 (정답이 직관과 다를 때 확인용)
  if (MODE === 'trace') {
    console.log(sc.id, '땅', s0.terrains.map((t) => t.id ?? t.type ?? '?').join(','));
    for (const opt of sc.options)
      for (const seed of [1000, 1001, 1002]) {
        let s = clone(s0);
        shuffleDecks(s, seed);
        if (opt.lockShuffle) s.players[ME].shuffledTurn = s.turn;
        const ev: string[] = [];
        const keep = (r: { state: GameState; events: { t: string }[] }) => {
          for (const e of r.events as Record<string, unknown>[]) if (['hit', 'death', 'lifeHit', 'ability', 'coins'].includes(e.t as string)) ev.push(JSON.stringify(e));
          return r.state;
        };
        for (const a of opt.first(s)) s = keep(applyAction(s, ME, a));
        console.log(`--- ${opt.label} 씨앗 ${seed}: 라이프 ${s.players.map((p) => p.life).join(':')}`);
        console.log(ev.join('\n'));
      }
    continue;
  }
  if (MODE === 'truth' || MODE === 'both') {
    const t0 = Date.now();
    const rates: Record<string, number> = {};
    for (const opt of sc.options) {
      let w = 0;
      for (let i = 0; i < N; i++) w += playout(s0, opt, 1000 + i);
      rates[opt.label] = Math.round((w / N) * 1000) / 10;
    }
    console.log(JSON.stringify({ scene: sc.id, title: sc.title, kind: 'truth', policy: POLICY, n: N, rates, s: Math.round((Date.now() - t0) / 1000) }));
  }
  if (MODE === 'ai' || MODE === 'both') {
    for (const lv of LEVELS) {
      const t0 = Date.now();
      const picks: Record<string, number> = {};
      for (let k = 0; k < K; k++) {
        const acts = aiTurn(s0, lv, 5000 + k * 31);
        const c = sc.classify(acts, s0);
        picks[c] = (picks[c] ?? 0) + 1;
      }
      console.log(JSON.stringify({ scene: sc.id, kind: 'ai', level: lv, k: K, picks, s: Math.round((Date.now() - t0) / 1000) }));
    }
  }
}
