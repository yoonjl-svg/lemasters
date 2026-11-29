// 플레이어마다 볼 수 있는 정보만 남긴 화면용 상태.
// 나중에 서버가 생기면 서버는 이 함수의 결과만 각 기기로 보낸다.
import { maxHp } from './game';
import type { CardInst, GameEvent, GameState, Side, TerrainSlot } from './types';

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
  items: string[];
  hasSpell: boolean;
  /** 내 유닛에 붙인 마법만 보인다 */
  spellDefId: string | null;
}

export interface PlayerView {
  deckId: string;
  life: number;
  souls: number;
  hand: CardInst[] | null;
  handCount: number;
  deckCount: number;
  discardCount: number;
  slots: (UnitView | null)[];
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
    return {
      deckId: p.deckId,
      life: p.life,
      souls: p.souls,
      hand: mine ? p.hand.map((c) => ({ ...c })) : null,
      handCount: p.hand.length,
      deckCount: p.deck.length,
      discardCount: p.discard.length,
      slots: p.slots.map((u) => {
        if (!u) return null;
        const visible = mine || u.revealed;
        return {
          uid: u.uid,
          owner: u.owner,
          hidden: !visible,
          faceDown: mine && !u.revealed,
          defId: visible ? u.defId : null,
          hp: visible ? u.hp : null,
          maxHp: visible ? maxHp(u) : null,
          items: u.items.map((i) => i.defId),
          hasSpell: !!u.spell,
          spellDefId: mine && u.spell ? u.spell.defId : null,
        };
      }),
    };
  };
  return {
    viewer,
    turn: s.turn,
    attacker: s.attacker,
    preparing: s.preparing,
    phase: s.phase,
    winner: s.winner,
    terrains: s.terrains.map((t) => ({ ...t })),
    players: [pv(0), pv(1)],
  };
}

/** 상대에게 숨겨야 할 내용을 지운 사건 */
export function eventFor(ev: GameEvent, viewer: Side): GameEvent {
  if (ev.t === 'draw' && ev.side !== viewer) return { ...ev, defId: null };
  if (ev.t === 'placed' && ev.side !== viewer && (ev.kind === 'unit' || ev.kind === 'spell')) {
    return { ...ev, defId: null };
  }
  return ev;
}
