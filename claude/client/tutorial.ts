// 튜토리얼 (2026-12-18 만든 사람: 이 장르를 해 보지 않은 사람에게 진입 장벽이 있다. 규칙 화면만으로는 이해하기 어렵다).
// 레슨 6개 + 졸업 판. 안내자는 유리의 이리스(상냥한 해요체), 플레이어는 유리의 벨라, 상대는 강철의 볼크 (2026-12-18 만든 사람: 이리스가 더 온화하다).
// 레슨 판은 손·덱·상대 수를 정해 두어 질 수 없게 하고, 처음 결투의 동전은 앞면으로 정해 둔다 (하스스톤·포켓몬 TCG 라이브처럼).
// 한 단계에 말 한 줄, 시킨 행동을 해야 넘어간다. 화면은 밝힐 곳만 밝힌다. docs/tutorial.md
import type { Prize } from './collection';
import { RULES, applyAction, createGame, type Action, type AiLevel, type GameState, type Side } from '../engine';

export const TUT_ME: Side = 0;
export const TUT_OPP: Side = 1;
export const TUT_GUIDE = 'iris';
export const TUT_PLAYER = 'bella';
export const TUT_FOE = 'volk';

/** 단계를 판단할 때 보는 것 */
export interface TutCtx {
  s: GameState;
  /** 손에서 고른 카드 uid */
  sel: number | null;
  /** 이 단계가 시작될 때의 턴 */
  t0: number;
  /** 화면이 전투를 보여 주는 중인가 */
  busy: boolean;
}
export interface TutStep {
  /** 안내자의 말 (한두 문장) */
  say: string;
  /** 밝힐 곳 (CSS 선택자) */
  focus?: (c: TutCtx) => string | null;
  /** 단추로 넘어가는 단계 (설명) */
  button?: string;
  /** 이 조건이 되면 저절로 넘어간다 */
  until?: (c: TutCtx) => boolean;
  /** 이 단계에서 할 수 있는 행동 (없으면 단추를 누르기 전까지 아무것도 못 한다. 'free'면 무엇이든) */
  allow?: 'free' | ((a: Action, c: TutCtx) => boolean);
  /** 막힌 행동을 했을 때 */
  block?: string;
  /** 자동 점검이 이 단계에서 둘 수 (scripts/tutorial-check.ts) */
  demo?: (c: TutCtx) => Action | { select: number } | null;
  /** 이 단계 동안 상대는 준비 완료를 하지 않고 기다린다 (막는 쪽이 놓은 걸 보고 설명한 뒤 단추를 누르면 전투) */
  hold?: boolean;
}
export interface Lesson {
  id: string;
  title: string;
  desc: string;
  setup: () => GameState;
  /** 상대의 수 (null이면 규칙 AI) */
  opp: ((s: GameState) => Action) | null;
  steps: TutStep[];
  /** 졸업 판: 정식 판, 필요할 때만 한 줄 도움말 */
  free?: boolean;
  /** 상대 캐릭터와 덱 (없으면 강철의 볼크). 이리스의 시험은 이리스가 직접 상대한다 */
  foe?: { char: string; deck: 'glass' | 'steel' | 'silicon' | 'plastic' };
  /** 처음 마치면 받는 것 (2026-12-19 만든 사람: 은화·정수. 2026-12-20: 이리스의 시험 I은 신기루와 정수, II는 리벳 병정 배지와 정수. 시험은 이겨야 받는다) */
  reward?: Prize;
  /** 졸업 판 상대의 실력 (없으면 규칙 AI). 이리스의 시험 II는 마스터 (2026-12-20 만든 사람) */
  level?: AiLevel;
  /** 졸업 판의 한 줄 도움말을 띄우지 않는다 (II: '더 이상 배려할 필요는 없겠네요') */
  noTips?: boolean;
  /** '튜토리얼 완료'(등급 조건)에 세지 않는 덤 도전 */
  extra?: boolean;
}

// ── 판 만들기 ──
type Spec = {
  seed?: number;
  turn: number;
  attacker: Side;
  life?: [number, number];
  hand: [string[], string[]];
  deck: [string[], string[]];
  slots?: [(string | null)[], (string | null)[]];
  tactics?: [(string | null)[], (string | null)[]];
  lands?: { i: number; side: Side; hold: number }[];
  rigHeads?: number;
};
function build(o: Spec): GameState {
  let s = createGame(['glass', 'steel'], o.seed ?? 7).state;
  s.turn = o.turn;
  const cards = (ids: string[]) => ids.map((defId) => ({ uid: s.nextUid++, defId }));
  for (const side of [0, 1] as Side[]) {
    const p = s.players[side];
    p.life = o.life?.[side] ?? RULES.startLife;
    p.hand = [];
    p.deck = [];
    p.discard = [];
    p.slots = p.slots.map(() => null);
    p.tactics = p.tactics.map(() => null);
    p.bonus = null;
  }
  s.terrains.forEach((t) => Object.assign(t, { controller: null, hold: 0, site: null, debris: 0, claim: null }));
  // 미리 서 있는 유닛: 진짜로 놓아서 만든다 (그 칸의 자리 잡기까지)
  for (const side of [0, 1] as Side[]) {
    (o.slots?.[side] ?? []).forEach((id, i) => {
      if (!id) return;
      const c = { uid: s.nextUid++, defId: id };
      s.players[side].hand.push(c);
      s.players[side].souls = 99;
      s.preparing = side;
      s = applyAction(s, side, { type: 'summon', card: c.uid, slot: i }).state;
    });
    (o.tactics?.[side] ?? []).forEach((id, i) => {
      if (id) s.players[side].tactics[i] = { uid: s.nextUid++, defId: id };
    });
  }
  for (const side of [0, 1] as Side[]) {
    const p = s.players[side];
    p.hand = cards(o.hand[side]);
    p.deck = cards(o.deck[side]);
    p.souls = Math.min(Math.ceil(o.turn / 2), RULES.rampCap);
  }
  for (const l of o.lands ?? []) {
    const t = s.terrains[l.i];
    const u = s.players[l.side].slots[l.i];
    Object.assign(t, { controller: l.side, hold: l.hold, claim: u ? { side: l.side, uid: u.uid, since: o.turn - l.hold - 1 } : null });
  }
  s.attacker = o.attacker;
  s.preparing = o.attacker;
  s.phase = 'prep';
  s.winner = null;
  if (o.rigHeads) s.rigHeads = o.rigHeads;
  return s;
}

/** 상대가 이번 턴에 둘 수를 차례로 (카드 id와 칸). 다 두면 준비 완료 */
function script(plan: Record<number, ({ id: string; slot: number; as?: 'summon' | 'spell' })[]>): (s: GameState) => Action {
  return (s) => {
    const p = s.players[TUT_OPP];
    for (const step of plan[s.turn] ?? []) {
      const c = p.hand.find((h) => h.defId === step.id);
      if (!c) continue;
      if (step.as === 'spell') {
        if (!p.tactics[step.slot]) return { type: 'spell', card: c.uid, slot: step.slot };
      } else if (!p.slots[step.slot]) return { type: 'summon', card: c.uid, slot: step.slot };
    }
    return { type: 'ready' };
  };
}

// ── 고르기·자리 ──
const uidOf = (s: GameState, id: string) => s.players[TUT_ME].hand.find((h) => h.defId === id)?.uid ?? -1;
const handSel = (id: string) => (c: TutCtx) => `.hcard[data-uid="${uidOf(c.s, id)}"]`;
const mySlot = (i: number) => () => `[data-act="slot"][data-side="${TUT_ME}"][data-slot="${i}"]`;
const oppSlot = (i: number) => () => `[data-act="slot"][data-side="${TUT_OPP}"][data-slot="${i}"]`;
const myTac = (i: number) => () => `[data-act="tactic"][data-side="${TUT_ME}"][data-i="${i}"]`;
const oppTac = (i: number) => () => `[data-act="tactic"][data-side="${TUT_OPP}"][data-i="${i}"]`;
const land = (i: number) => () => `[data-act="land"][data-i="${i}"]`;
const MY_SLOTS = `[data-act="slot"][data-side="${TUT_ME}"]`;
/** 손에서 고르기 전엔 그 카드를, 고른 뒤엔 내 칸을 밝힌다 */
const place = (id: string) => (c: TutCtx) => (c.sel === null ? handSel(id)(c) : MY_SLOTS);
/** 정해 둔 필드에 놓기: 고르기 전엔 카드, 고른 뒤엔 그 필드를 밝힌다 */
const placeAt = (id: string, slot: number) => (c: TutCtx) => (c.sel === null ? handSel(id)(c) : mySlot(slot)());
const placeAtDemo = (id: string, slot: number) => (c: TutCtx) => (c.sel === null ? { select: uidOf(c.s, id) } : { type: 'summon' as const, card: uidOf(c.s, id), slot });
const onlyAt = (id: string, slot: number) => (a: Action, c: TutCtx) => a.type === 'summon' && a.slot === slot && a.card === uidOf(c.s, id);
const has = (id: string, slot: number, side: Side = TUT_ME) => (c: TutCtx) => c.s.players[side].slots[slot]?.defId === id;
const READY = () => '[data-act="ready"]';
const picked = (id: string) => (c: TutCtx) => c.sel !== null && c.sel === uidOf(c.s, id);
const units = (c: TutCtx, side: Side = TUT_ME) => c.s.players[side].slots.filter(Boolean).length;
const fought = (c: TutCtx) => c.s.turn > c.t0 || c.s.phase === 'over';
const settled = (c: TutCtx) => fought(c) && !c.busy;
const pickDemo = (id: string) => (c: TutCtx): { select: number } | null => (uidOf(c.s, id) >= 0 ? { select: uidOf(c.s, id) } : null);
const summonAt = (id: string, slot: number) => (c: TutCtx): Action => ({ type: 'summon', card: uidOf(c.s, id), slot });
const only = (type: Action['type'], ok: (a: Action, c: TutCtx) => boolean = () => true) => (a: Action, c: TutCtx) => a.type === type && ok(a, c);

export const LESSONS: Lesson[] = [
  {
    id: 'attack',
    reward: { silver: 100 },
    title: '첫 공격',
    desc: '유닛을 놓고 상대 라이프를 깎는다.',
    setup: () => build({ turn: 5, attacker: TUT_ME, life: [20, 4], hand: [['glass_butterfly', 'lens_archer'], []], deck: [['glass_butterfly', 'lens_archer', 'mirror_shieldbearer'], ['rivet_soldier', 'rivet_soldier', 'rivet_soldier']] }),
    opp: script({}),
    steps: [
      { say: '안녕하세요, 저는 이리스예요. 오늘은 제가 옆에서 하나씩 알려 드릴게요.', button: '좋아요' },
      { say: '상대 라이프를 먼저 0으로 만들면 이겨요. 상대 라이프는 지금 4예요.', focus: () => '.ledger.opp .life', button: '다음' },
      { say: '이번 턴은 우리가 공격할 차례예요. 손에서 유리 나비를 눌러 보세요.', focus: handSel('glass_butterfly'), until: picked('glass_butterfly'), demo: pickDemo('glass_butterfly') },
      { say: '빛나는 필드 아무 곳에나 놓아 보세요.', focus: place('glass_butterfly'), until: (c) => units(c) >= 1, allow: only('summon'), demo: summonAt('glass_butterfly', 0) },
      { say: '잘했어요! 렌즈 궁수도 놓아 볼까요?', focus: place('lens_archer'), until: (c) => units(c) >= 2, allow: only('summon'), demo: (c) => (c.sel === null ? { select: uidOf(c.s, 'lens_archer') } : summonAt('lens_archer', 1)(c)) },
      { say: '다 놓았으면 Ready를 눌러요. 상대가 응수하고 나면 전투가 벌어져요.', focus: READY, until: settled, allow: only('ready'), demo: () => ({ type: 'ready' }) },
      { say: '상대 필드가 비어 있어서 우리 유닛이 상대 라이프를 공격력만큼 바로 깎았어요. 2 + 2 = 4, 우리가 이겼어요!', button: '레슨 끝내기' },
    ],
  },
  {
    id: 'duel',
    reward: { essence: 10 },
    title: '결투',
    desc: '유닛끼리 동전을 던져 싸운다.',
    setup: () => build({ turn: 7, attacker: TUT_OPP, life: [20, 2], hand: [['glass_paladin'], ['rivet_soldier']], deck: [['glass_butterfly', 'lens_archer', 'glass_butterfly'], ['rivet_soldier', 'rivet_soldier', 'rivet_soldier']], rigHeads: 12 }),
    opp: script({ 7: [{ id: 'rivet_soldier', slot: 1 }], 8: [{ id: 'rivet_soldier', slot: 3 }] }),
    steps: [
      { say: '이번엔 방어할 차례예요. 공격하는 쪽이 먼저 카드를 놓고, 우리는 그걸 보고 막아요.', button: '다음' },
      { say: '상대가 두 번째 필드에 리벳 병정을 놓았어요. 공격 1, 방어 1, 체력 1이에요.', focus: oppSlot(1), button: '다음' },
      { say: '맞은편에 성기사를 놓아 막아 볼까요? 성기사를 눌러요.', focus: handSel('glass_paladin'), until: picked('glass_paladin'), demo: pickDemo('glass_paladin') },
      { say: '리벳 병정과 마주 보는 두 번째 필드에 놓아요.', focus: mySlot(1), until: (c) => !!c.s.players[TUT_ME].slots[1], allow: only('summon', (a) => a.type === 'summon' && a.slot === 1), block: '리벳 병정과 마주 보는 두 번째 필드에 놓아 볼까요?', demo: summonAt('glass_paladin', 1) },
      { say: 'Ready를 누르면 결투가 시작돼요. 공격하는 쪽이 먼저 치고 우리가 반격해요. 동전 앞면이 나온 수만큼 번갈아 쳐요.', focus: READY, until: settled, allow: only('ready'), demo: () => ({ type: 'ready' }) },
      { say: '리벳 병정의 공격 1에서 성기사의 방어 1을 빼면 피해는 0이에요. 성기사는 공격 5에서 방어 1을 뺀 4로 리벳 병정을 쓰러뜨렸어요.', button: '다음' },
      { say: '이제 우리가 공격할 차례예요. 방금 뽑은 유리 나비를 성기사 오른쪽, 세 번째 필드에 놓아요.', focus: placeAt('glass_butterfly', 2), until: has('glass_butterfly', 2), allow: onlyAt('glass_butterfly', 2), block: '유리 나비를 세 번째 필드에 놓아 볼까요?', demo: placeAtDemo('glass_butterfly', 2) },
      { say: 'Ready를 눌러요. 이번엔 상대가 우리 배치를 보고 막을 차례예요.', focus: READY, until: (c) => units(c, TUT_OPP) >= 1 || fought(c), allow: only('ready'), demo: () => ({ type: 'ready' }) },
      { say: '상대가 네 번째 필드에 리벳 병정을 놓았어요. 성기사와 나비 맞은편이 모두 비어 있죠? 마주 보는 유닛이 없으면 상대의 가장 왼쪽 유닛과 순서대로 싸워요.', focus: oppSlot(3), button: '전투 보기', hold: true },
      { say: '', until: settled },
      { say: '성기사가 왼쪽부터 먼저 나서서 리벳 병정을 쓰러뜨렸어요. 그러자 상대 필드가 비어서, 나비는 상대 라이프를 바로 깎았어요. 이겼어요!', button: '레슨 끝내기' },
    ],
  },
  {
    id: 'cost',
    reward: { silver: 100 },
    title: '코스트와 손',
    desc: '코스트를 쓰는 방식과 셔플을 배운다.',
    setup: () =>
      build({
        seed: 11,
        turn: 1,
        attacker: TUT_ME,
        hand: [['glass_butterfly', 'lens_archer', 'mirror_shieldbearer', 'glass_paladin', 'glass_butterfly'], ['rivet_soldier', 'steel_hound', 'girder_shieldbearer', 'rivet_soldier']],
        deck: [['lens_archer', 'glass_butterfly', 'mirror_shieldbearer', 'lens_archer', 'glass_butterfly', 'glass_paladin', 'glass_butterfly', 'lens_archer', 'refraction', 'mirror_shieldbearer', 'glass_butterfly'], ['rivet_soldier', 'steel_hound', 'girder_shieldbearer', 'rivet_soldier', 'steel_hound', 'girder_shieldbearer', 'rivet_soldier', 'steel_hound']],
      }),
    opp: null,
    steps: [
      { say: '카드 왼쪽 위의 숫자가 비용이에요. 내 코스트 안에서 카드를 낼 수 있어요.', focus: handSel('glass_paladin'), button: '다음' },
      { say: '여기가 내 코스트예요. 지금은 1이라서 비용 1인 유리 나비만 낼 수 있어요.', focus: () => '.ledger.me .soul', button: '다음' },
      { say: '유리 나비를 놓아 볼까요?', focus: place('glass_butterfly'), until: (c) => units(c) >= 1, allow: only('summon'), demo: (c) => (c.sel === null ? { select: uidOf(c.s, 'glass_butterfly') } : summonAt('glass_butterfly', 0)(c)) },
      { say: 'Ready를 눌러 턴을 넘겨요.', focus: READY, until: settled, allow: only('ready'), demo: () => ({ type: 'ready' }) },
      { say: '턴이 시작되면 카드를 1장 뽑아요. 코스트는 양쪽이 한 번씩 공격할 때마다 1씩 늘어요. 이번 턴은 아직 1이에요.', focus: () => '.ledger.me .soul', button: '다음' },
      { say: '이번엔 우리가 막는 차례예요. 놓고 싶은 카드를 놓고 Ready를 눌러요.', focus: READY, until: settled, allow: (a) => a.type !== 'shuffle', demo: () => ({ type: 'ready' }) },
      { say: '코스트가 2가 됐어요! 쓰지 않은 코스트는 다음 턴으로 넘어가지 않으니 아끼지 말고 써요.', focus: () => '.ledger.me .soul', button: '다음' },
      { say: '손이 마음에 들지 않으면 셔플을 쓸 수 있어요. 라이프 1을 내고 손의 카드를 덱에 섞어 6장까지 다시 뽑아요. 한번 눌러 볼까요?', focus: () => '[data-act="shuffle"]', until: (c) => c.s.players[TUT_ME].shuffledTurn === c.s.turn, allow: only('shuffle'), demo: () => ({ type: 'shuffle' }) },
      { say: '새 손으로 카드를 놓고 Ready를 눌러요.', focus: READY, until: settled, allow: (a) => a.type !== 'shuffle', demo: () => ({ type: 'ready' }) },
      { say: '잘했어요! 코스트는 최대 9까지 늘어요. 처음엔 작은 카드로, 나중엔 큰 카드로 싸워요.', button: '레슨 끝내기' },
    ],
  },
  {
    id: 'tactic',
    reward: { essence: 10 },
    title: '전술과 강화',
    desc: '전술·강화 카드의 사용법을 익힌다.',
    // 2026-12-18 만든 사람: 깨짐까지 이해하기는 복잡하다. 원래 사냥개에게 쓰러지는 유리 나비를 굴절로 지키는 직관적인 장면으로
    setup: () =>
      build({
        turn: 11,
        attacker: TUT_OPP,
        hand: [['glass_butterfly', 'polishing', 'staining', 'refraction'], ['steel_hound', 'mobilization', 'rivet_soldier']],
        deck: [['glass_butterfly', 'lens_archer', 'glass_butterfly'], ['rivet_soldier', 'rivet_soldier', 'rivet_soldier']],
        rigHeads: 8,
      }),
    opp: script({ 11: [{ id: 'steel_hound', slot: 0 }, { id: 'mobilization', slot: 0, as: 'spell' }] }),
    steps: [
      { say: '상대가 첫 번째 필드에 강철 사냥개를 놓고, 전술 필드에 뒷면 카드도 하나 놓았어요.', focus: oppSlot(0), button: '다음' },
      { say: '사냥개 맞은편, 첫 번째 필드에 유리 나비를 놓아 막아요.', focus: placeAt('glass_butterfly', 0), until: has('glass_butterfly', 0), allow: onlyAt('glass_butterfly', 0), block: '유리 나비를 사냥개 맞은편, 첫 번째 필드에 놓아 볼까요?', demo: placeAtDemo('glass_butterfly', 0) },
      { say: '강화는 유닛에 붙여 힘을 더해 줘요. 유닛 하나에 하나만 붙일 수 있어요. 연마를 눌러요.', focus: handSel('polishing'), until: picked('polishing'), demo: pickDemo('polishing') },
      { say: '유리 나비에 붙여요. 연마는 공격 +1, 동전 +1이에요.', focus: mySlot(0), until: (c) => (c.s.players[TUT_ME].slots[0]?.items.length ?? 0) > 0, allow: (a, c) => a.type === 'equip' && a.card === uidOf(c.s, 'polishing') && a.slot === 0, block: '연마를 유리 나비에 붙여 볼까요?', demo: (c) => ({ type: 'equip', card: uidOf(c.s, 'polishing'), slot: 0 }) },
      { say: '어떤 강화는 상대 유닛에 써요. 착색을 눌러요.', focus: handSel('staining'), until: picked('staining'), demo: pickDemo('staining') },
      { say: '강철 사냥개에 발라요. 착색을 바른 유닛은 공격 −1이에요.', focus: oppSlot(0), until: (c) => (c.s.players[TUT_OPP].slots[0]?.items.length ?? 0) > 0, allow: (a, c) => a.type === 'equip' && a.card === uidOf(c.s, 'staining') && a.slot === 0, block: '착색을 강철 사냥개에 발라 볼까요?', demo: (c) => ({ type: 'equip', card: uidOf(c.s, 'staining'), slot: 0 }) },
      { say: '사냥개의 공격이 3에서 2로 줄었어요. 그리고 유닛 하나에는 강화를 하나만 붙일 수 있으니, 상대는 이제 이 사냥개를 강화할 수 없어요.', focus: oppSlot(0), button: '다음' },
      { say: '그래도 나비는 방어 0, 체력 1이라 사냥개에게 한 번만 맞아도 쓰러져요. 이럴 때 전술이 필요해요.', focus: mySlot(0), button: '다음' },
      { say: '전술은 오른쪽 아래 전술 필드에 뒷면으로 놓아요. 상대는 무슨 카드인지 몰라요. 굴절을 눌러요.', focus: handSel('refraction'), until: picked('refraction'), demo: pickDemo('refraction') },
      { say: '빛나는 전술 필드에 놓아요. 굴절은 이번 전투에서 처음 받는 피해를 막아 줘요.', focus: myTac(0), until: (c) => c.s.players[TUT_ME].tactics.some(Boolean), allow: only('spell'), demo: (c) => ({ type: 'spell', card: uidOf(c.s, 'refraction'), slot: 0 }) },
      { say: '상대 전술 필드의 뒷면 카드도 보이죠? 전투가 시작되면 양쪽 전술이 한꺼번에 열려요.', focus: oppTac(0), button: '다음' },
      { say: 'Ready를 눌러 볼까요?', focus: READY, until: settled, allow: only('ready'), demo: () => ({ type: 'ready' }) },
      { say: '사냥개의 첫 공격을 굴절이 막아 준 덕분에, 원래는 쓰러졌을 나비가 살아남아 사냥개를 쓰러뜨렸어요.', focus: mySlot(0), button: '다음' },
      { say: '상대 전술은 총동원이었어요. 전투가 끝난 뒤 한 번 더 싸우게 하는 전술인데, 사냥개가 이미 쓰러져서 소용없었어요. 이렇게 전술은 열려야 무엇인지 알 수 있어요.', button: '레슨 끝내기' },
    ],
  },
  {
    id: 'land',
    reward: { silver: 200 },
    title: '땅과 건축',
    desc: '땅을 점거하고 건축물을 세운다.',
    setup: () =>
      build({
        turn: 9,
        attacker: TUT_ME,
        hand: [['greenhouse', 'glass_butterfly'], []],
        deck: [['glass_butterfly', 'lens_archer', 'glass_butterfly'], ['rivet_soldier', 'rivet_soldier', 'rivet_soldier']],
        slots: [[null, null, 'lens_archer', null], [null, null, null, null]],
        lands: [{ i: 2, side: TUT_ME, hold: 1 }],
      }),
    opp: script({}),
    steps: [
      { say: '유닛을 필드에 놓고 버티면 다음 턴부터 그 앞의 땅을 점거해요. 세 번째 땅을 보세요. 우리가 점거하고 있어요.', focus: land(2), button: '다음' },
      { say: '점거한 턴이 카드에 적힌 만큼 쌓이면 그 땅에 건축물을 세울 수 있어요. 온실은 1턴이면 돼요. 온실을 눌러요.', focus: handSel('greenhouse'), until: picked('greenhouse'), demo: pickDemo('greenhouse') },
      { say: '세 번째 땅에 세워요.', focus: land(2), until: (c) => !!c.s.terrains[2].site, allow: only('site'), demo: (c) => ({ type: 'site', card: uidOf(c.s, 'greenhouse'), index: 2 }) },
      { say: '온실이 선 땅의 유닛은 체력 +2, 깨짐 +1을 얻어요. 건축물은 땅을 빼앗겨도 계속 작동해요.', focus: land(2), button: '다음' },
      { say: '먼저 점거된 땅을 빼앗으려면 점거 중인 유닛을 쓰러뜨려야 해요. 그러니 점거한 유닛은 잘 지켜요.', focus: mySlot(2), button: '다음' },
      { say: '이제 Ready를 눌러 마무리해요.', focus: READY, until: settled, allow: (a) => a.type === 'ready' || a.type === 'summon', demo: () => ({ type: 'ready' }) },
      { say: '잘했어요! 다음 레슨에서는 유닛의 특수 능력을 알아볼게요.', button: '레슨 끝내기' },
    ],
  },
  {
    id: 'ability',
    reward: { essence: 20 },
    title: '특수 능력',
    desc: '유닛이 가진 특수 능력을 활용한다.',
    setup: () =>
      build({
        turn: 15,
        attacker: TUT_OPP,
        life: [20, 5],
        hand: [['lens_archer', 'mirror_shieldbearer'], ['steel_hound', 'girder_shieldbearer', 'rivet_soldier']],
        deck: [['prism_dragon', 'glass_butterfly', 'lens_archer'], ['steel_titan', 'rivet_soldier', 'rivet_soldier']],
        rigHeads: 18,
      }),
    opp: script({
      15: [{ id: 'steel_hound', slot: 0 }, { id: 'girder_shieldbearer', slot: 2 }],
      16: [{ id: 'steel_titan', slot: 1 }, { id: 'rivet_soldier', slot: 2 }],
    }),
    steps: [
      { say: '어떤 유닛은 특수 능력을 가지고 있어요. 카드 아래쪽에 적혀 있으니 눌러서 읽어 보세요.', focus: handSel('lens_archer'), button: '다음' },
      { say: '상대가 강철 사냥개와 철골 방패병으로 공격해 와요. 사냥개는 공격 3이라, 먼저 맞으면 렌즈 궁수는 깨져요.', focus: oppSlot(0), button: '다음' },
      { say: '하지만 렌즈 궁수는 선공이 있어 결투에서 언제나 먼저 쳐요. 사냥개 맞은편, 첫 번째 필드에 놓아요.', focus: placeAt('lens_archer', 0), until: has('lens_archer', 0), allow: onlyAt('lens_archer', 0), block: '렌즈 궁수를 사냥개 맞은편, 첫 번째 필드에 놓아 볼까요?', demo: placeAtDemo('lens_archer', 0) },
      { say: '거울 방패병은 받은 피해의 절반을 친 유닛에게 되돌려요. 철골 방패병 맞은편, 세 번째 필드에 놓아요.', focus: placeAt('mirror_shieldbearer', 2), until: has('mirror_shieldbearer', 2), allow: onlyAt('mirror_shieldbearer', 2), block: '거울 방패병을 철골 방패병 맞은편, 세 번째 필드에 놓아 볼까요?', demo: placeAtDemo('mirror_shieldbearer', 2) },
      { say: 'Ready를 눌러 볼까요?', focus: READY, until: settled, allow: only('ready'), demo: () => ({ type: 'ready' }) },
      { say: '렌즈 궁수가 사냥개보다 먼저 쳐서, 사냥개는 한 번도 치지 못하고 쓰러졌어요.', focus: mySlot(0), button: '다음' },
      { say: '철골 방패병이 피해 1을 주자 거울 방패병이 그 절반을 반올림한 1을 되돌렸어요. 그래서 반격 한 번으로 쓰러뜨릴 수 있었어요.', focus: mySlot(2), button: '다음' },
      { say: '이제 우리가 공격할 차례예요. 방금 뽑은 프리즘 드래곤을 두 번째 필드에 놓아요.', focus: placeAt('prism_dragon', 1), until: has('prism_dragon', 1), allow: onlyAt('prism_dragon', 1), block: '프리즘 드래곤을 두 번째 필드에 놓아 볼까요?', demo: placeAtDemo('prism_dragon', 1) },
      { say: 'Ready를 눌러요. 상대가 보고 막을 거예요.', focus: READY, until: (c) => units(c, TUT_OPP) >= 2 || fought(c), allow: only('ready'), demo: () => ({ type: 'ready' }) },
      { say: '상대가 강철 타이탄과 리벳 병정으로 막았어요. 드래곤은 관통이 있어서, 친 유닛을 쓰러뜨리면 남은 공격력으로 오른쪽 다음 유닛까지 쳐요.', focus: () => `${oppSlot(1)()}, ${oppSlot(2)()}`, button: '전투 보기', hold: true },
      { say: '', until: settled },
      { say: '드래곤이 공격 12로 타이탄을 쓰러뜨리고, 남은 공격력으로 리벳 병정까지 쓰러뜨렸어요. 상대 필드가 비어서 렌즈 궁수와 거울 방패병이 라이프를 깎아 이겼어요!', button: '다음' },
      { say: '이제 기본은 다 배웠군요. 그러면...', button: '레슨 끝내기' },
    ],
  },
  {
    id: 'final',
    reward: { card: 'mirage', essence: 30 },
    title: '이리스의 시험 I',
    desc: '',
    setup: () => {
      const s = createGame(['glass', 'glass'], (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0).state;
      return s;
    },
    opp: null,
    free: true,
    foe: { char: 'iris', deck: 'glass' },
    steps: [
      { say: '준비하세요. 저를 이기기는 쉽지 않을 겁니다. 빛의 가호가 있기를.', button: '시작' },
      { say: '', until: (c) => c.s.phase === 'over', allow: 'free' },
      { say: '이제 덱을 골라 Play로 다른 상대와도 겨뤄 보세요.', button: '튜토리얼 마치기' },
    ],
  },
  {
    // 이리스의 시험 II (2026-12-20 만든 사람): 이리스가 마스터 실력으로, 도움말 없이. 튜토리얼 완료에는 세지 않는 덤 도전
    id: 'final2',
    reward: { face: 'rivet_soldier', essence: 30 },
    title: '이리스의 시험 II',
    desc: '',
    setup: () => createGame(['glass', 'glass'], (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0).state,
    opp: null,
    free: true,
    level: 'master',
    noTips: true,
    extra: true,
    foe: { char: 'iris', deck: 'glass' },
    steps: [
      { say: '더 이상 배려할 필요는 없겠네요. 갑니다.', button: '시작' },
      { say: '', until: (c) => c.s.phase === 'over', allow: 'free' },
      { say: '이제 덱을 골라 Play로 다른 상대와도 겨뤄 보세요.', button: '튜토리얼 마치기' },
    ],
  },
];

/** 졸업 판의 한 줄 도움말: 처음 한 번씩만 (언제 띄우는지는 화면 쪽에서 정한다) */
export const TIPS = {
  openLane: '제 유닛 맞은편이 비어 있네요. 막지 않으면 그 유닛이 당신 유닛을 치거나, 필드가 비면 라이프를 깎아요.',
  unusedCost: '당신 코스트가 남았군요. 쓰지 않은 코스트는 다음 턴으로 넘어가지 않아요.',
  shatter: '깨졌어요! 유리 유닛은 한 번에 깨짐 수치 이상의 피해를 받으면 체력이 남아 있어도 깨져요.',
} as const;
