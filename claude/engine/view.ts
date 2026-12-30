// 플레이어마다 볼 수 있는 정보만 남긴 화면용 상태.
// 나중에 서버가 생기면 서버는 이 함수의 결과만 각 기기로 보낸다.
import { HIDDEN, getDef } from './cards';
import { haloDeathKind, haloDeathStats, isHalo, maxHp, unitHp, unitStats, voidHalo } from './game';
import type { CardInst, GameEvent, GameState, Side, StarDeath, TerrainSlot, UnitDef } from './types';

export interface UnitView {
  uid: number;
  owner: Side;
  /** 상대가 뒷면으로 놓아서 정체를 모른다 */
  hidden: boolean;
  /** 내 유닛이 아직 상대에게 공개되지 않았다 */
  faceDown: boolean;
  defId: string | null;
  hp: number | null;
  maxHp: number | null;
  /** 장비·건축물·세력 규칙을 더한 공격·방어 (지형 보너스는 싸우는 땅에 따라 달라서 뺀다) */
  atk: number | null;
  def: number | null;
  items: string[];
  token: boolean;
  /** 업그레이드로 세대가 오른 횟수 (1 = 2세대 … 3 = 4세대) */
  ascend?: number;
  /** 사출 공장이 찍어낸 비용 0 인형 (빨간 그림) */
  free?: boolean;
  /** 암흑 헤일로: 단계(0~6), 지금 죽으면 맞을 죽음, 죽음을 정하는 수치(자라며 얻은 공격·방어·최대 체력) */
  stage?: number;
  fate?: StarDeath;
  grown?: { atk: number; def: number; hp: number };
  /** 성장 (시즌 1)으로 얻은 수치 */
  growth?: { atk: number; def: number; hp: number };
}

/** 전술 칸 한 자리: null = 빈칸, defId = null이면 뒷면(상대 것) */
export type TacticView = { defId: string | null } | null;

export interface PlayerView {
  deckId: string;
  life: number;
  souls: number;
  hand: CardInst[] | null;
  handCount: number;
  deckCount: number;
  /** 매립지 장수 */
  discardCount: number;
  /** 매립지 카드 (공개 정보) */
  discard: string[];
  slots: (UnitView | null)[];
  /** 별의 죽음 카드 (2026-12-06): 다 자란 헤일로가 죽은 칸에 한 페이스 머물렀다가 터진다. 양쪽 모두 보인다 */
  stars: { slot: number; kind: StarDeath; power: number }[];
  /** 전술 칸: 내 것은 앞면, 상대 것은 뒷면만 */
  tactics: TacticView[];
  shuffledThisTurn: boolean;
  bonus: string | null;
}

export interface GameView {
  viewer: Side;
  turn: number;
  attacker: Side;
  preparing: Side;
  phase: GameState['phase'];
  winner: Side | null;
  terrains: TerrainSlot[];
  players: [PlayerView, PlayerView];
}

export function getView(s: GameState, viewer: Side): GameView {
  const pv = (side: Side): PlayerView => {
    const p = s.players[side];
    const mine = side === viewer;
    const scouting = !mine && s.players[viewer].slots.some((u) => u?.defId === 'drone_scout');
    return {
      deckId: p.deckId,
      life: p.life,
      souls: p.souls,
      hand: mine ? p.hand.map((c) => ({ ...c })) : null,
      handCount: p.hand.length,
      deckCount: p.deck.length,
      discardCount: p.discard.length,
      discard: p.discard.map((c) => c.defId),
      stars: (p.stars ?? []).map((x) => ({ slot: x.slot, kind: x.kind, power: x.power })),
      slots: p.slots.map((u, j) => {
        if (!u) return null;
        const visible = mine || u.revealed;
        const st = visible ? unitStats(s, u, null) : null;
        // 상대의 위장한 홀로그램 기사는 위장한 카드의 기본 수치로 보인다
        const fake = !visible && u.disguise ? (getDef(u.disguise) as UnitDef) : null;
        if (fake) {
          return {
            uid: u.uid,
            owner: u.owner,
            hidden: false,
            faceDown: false,
            defId: fake.id,
            hp: fake.hp,
            maxHp: fake.hp,
            atk: fake.atk,
            def: fake.def,
            items: u.items.map((i) => i.defId),
            token: !!u.token,
          };
        }
        return {
          uid: u.uid,
          owner: u.owner,
          hidden: !visible,
          faceDown: mine && !u.revealed,
          defId: visible ? u.defId : null,
          // 체력 0인 헤일로는 안에서 1로 두지만 화면에는 0으로 보인다
          hp: visible ? unitHp(s, u) - (voidHalo(s, u) ? 1 : 0) : null,
          maxHp: visible ? maxHp(s, u) - (voidHalo(s, u) ? 1 : 0) : null,
          atk: st ? st.atk : null,
          def: st ? st.def : null,
          items: visible ? u.items.map((i) => i.defId) : [],
          token: !!u.token,
          ascend: visible ? u.ascend : undefined,
          ...(visible && u.free ? { free: true } : {}),
          ...(visible && isHalo(u) ? { stage: u.stage ?? 0, fate: haloDeathKind(s, u, j), grown: haloDeathStats(s, u, j) } : {}),
          ...(visible && u.growth?.length ? { growth: { atk: u.growth.filter((x) => x === 'atk').length, def: u.growth.filter((x) => x === 'def').length, hp: u.growth.filter((x) => x === 'hp').length } } : {}),
        };
      }),
      // 정찰 드론: 내 필드에 있으면 상대 전술 카드가 보인다
      tactics: p.tactics.map((c) => (c ? { defId: mine || scouting ? c.defId : null } : null)),
      shuffledThisTurn: p.shuffledTurn === s.turn,
      bonus: mine ? p.bonus : null,
    };
  };
  return {
    viewer,
    turn: s.turn,
    attacker: s.attacker,
    preparing: s.preparing,
    phase: s.phase,
    winner: s.winner,
    terrains: s.terrains.map((t) => ({ ...t, site: t.site ? { ...t.site } : null })),
    players: [pv(0), pv(1)],
  };
}

/**
 * 대전 (2026-12-04): 한 플레이어에게 보내도 되는 상태. 그 사람이 볼 수 없는 것을 가린다:
 * 상대 손 안, 양쪽 덱의 카드와 순서, 상대의 뒷면 전술(정찰 드론으로 보이면 그대로), 상대 보너스 카드, 동전·뽑기 난수.
 * 화면은 이 상태로 놓을 자리와 비용을 검사한다 (규칙 판정은 서버가 한다)
 */
export function redactState(s: GameState, viewer: Side): GameState {
  const t = structuredClone(s);
  const v = getView(s, viewer);
  const hide = (c: CardInst): CardInst => ({ uid: c.uid, defId: HIDDEN });
  t.rng = 0;
  t.players.forEach((p, side) => {
    p.deck = p.deck.map(hide);
    if (side === viewer) return;
    p.hand = p.hand.map(hide);
    // 직접 짠 덱의 목록은 상대에게 보이지 않는다 (2026-12-19)
    delete p.list;
    p.tactics = p.tactics.map((c, i) => (c && v.players[side].tactics[i]?.defId === null ? hide(c) : c));
    p.bonus = null;
  });
  return t;
}

/** 상대에게 숨겨야 할 내용을 지운 사건 */
export function eventFor(ev: GameEvent, viewer: Side): GameEvent {
  if (ev.t === 'draw' && ev.side !== viewer) return { ...ev, defId: null };
  // 유닛은 놓는 순간 공개된다 (위장한 홀로그램 기사는 위장한 모습으로). 전술 카드만 뒷면이다.
  if (ev.t === 'placed' && ev.side !== viewer) {
    if (ev.kind === 'spell') return { ...ev, defId: null };
    if (ev.kind === 'unit' && ev.shown) return { ...ev, defId: ev.shown, shown: undefined };
  }
  if (ev.t === 'placed' && ev.side === viewer && ev.shown) return { ...ev, shown: undefined };
  return ev;
}
