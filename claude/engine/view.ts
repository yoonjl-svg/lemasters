// 플레이어마다 볼 수 있는 정보만 남긴 화면용 상태.
// 나중에 서버가 생기면 서버는 이 함수의 결과만 각 기기로 보낸다.
import { getDef } from './cards';
import { activeSite, maxHp, unitHp, unitStats } from './game';
import type { CardInst, GameEvent, GameState, Side, TerrainSlot, UnitDef } from './types';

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
  /** 업그레이드로 '차세대'가 된 횟수 */
  ascend?: number;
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
    // 기지국: 상대의 다음에 열릴 전술 카드 하나를 본다
    const peek = !mine && activeSite(s, viewer, 'base_station') >= 0 ? p.tactics.findIndex(Boolean) : -1;
    return {
      deckId: p.deckId,
      life: p.life,
      souls: p.souls,
      hand: mine ? p.hand.map((c) => ({ ...c })) : null,
      handCount: p.hand.length,
      deckCount: p.deck.length,
      discardCount: p.discard.length,
      discard: p.discard.map((c) => c.defId),
      slots: p.slots.map((u) => {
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
          hp: visible ? unitHp(s, u) : null,
          maxHp: visible ? maxHp(s, u) : null,
          atk: st ? st.atk : null,
          def: st ? st.def : null,
          items: visible ? u.items.map((i) => i.defId) : [],
          token: !!u.token,
          ascend: visible ? u.ascend : undefined,
        };
      }),
      // 정찰 드론: 내 필드에 있으면 상대 전술 카드가 보인다
      tactics: p.tactics.map((c, k) => (c ? { defId: mine || scouting || k === peek ? c.defId : null } : null)),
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
