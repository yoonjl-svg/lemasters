// 규칙 엔진의 자료형. 화면·서버와 독립적이다.
// 게임 상태는 함수 없는 순수 JSON이라 복제·저장·전송이 쉽다.

export type Side = 0 | 1;

export type Faction = '쇠' | '유리' | '재' | '먹' | '중립';
export type Race = '인간' | '엘프' | '나가' | '드래곤' | '흡혈귀' | '늑대인간' | '도깨비';
export type Keyword =
  | '선제'
  | '흡혈'
  | '비행'
  | '강탈'
  | '무장해제'
  | '장비친화'
  | '재생'
  | '깨짐'
  | '관통';

export interface UnitDef {
  kind: 'unit';
  id: string;
  name: string;
  faction: Faction;
  race: Race;
  cost: number;
  atk: number;
  def: number;
  hp: number;
  coins: number;
  keywords: Keyword[];
  /** 깨짐: 한 번에 이만큼 이상 피해를 받으면 즉시 쓰러진다 */
  shatter?: number;
  flavor?: string;
}

export interface ItemDef {
  kind: 'item';
  id: string;
  name: string;
  faction: Faction;
  cost: number;
  atk?: number;
  def?: number;
  hp?: number;
  coins?: number;
  flavor?: string;
}

export type SpellEffect =
  | { type: 'buff'; atk?: number; def?: number; coins?: number }
  | { type: 'strike'; damage: number }
  | { type: 'burnItems' }
  | { type: 'shield' }
  | { type: 'decoy' };

export interface SpellDef {
  kind: 'spell';
  id: string;
  name: string;
  faction: Faction;
  cost: number;
  effect: SpellEffect;
  text: string;
}

export interface TerrainMod {
  races?: Race[];
  equipped?: boolean;
  nonFlying?: boolean;
  atk?: number;
  def?: number;
  coins?: number;
}

export interface TerrainDef {
  kind: 'terrain';
  id: string;
  name: string;
  faction: Faction;
  cost: number;
  mods: TerrainMod[];
  text: string;
}

export type CardDef = UnitDef | ItemDef | SpellDef | TerrainDef;

export interface CardInst {
  uid: number;
  defId: string;
}

export interface UnitInst {
  uid: number;
  defId: string;
  owner: Side;
  hp: number;
  items: CardInst[];
  spell: CardInst | null;
  revealed: boolean;
}

export interface TerrainSlot {
  defId: string;
  controller: Side | null;
}

export interface PlayerState {
  deckId: string;
  life: number;
  souls: number;
  deck: CardInst[];
  hand: CardInst[];
  discard: CardInst[];
  slots: (UnitInst | null)[];
}

export interface GameState {
  rng: number;
  nextUid: number;
  turn: number;
  attacker: Side;
  preparing: Side;
  phase: 'prep' | 'over';
  winner: Side | null;
  players: [PlayerState, PlayerState];
  terrains: TerrainSlot[];
}

export type Action =
  | { type: 'summon'; card: number; slot: number }
  | { type: 'equip'; card: number; slot: number }
  | { type: 'spell'; card: number; slot: number }
  | { type: 'terrain'; card: number; index: number }
  | { type: 'ready' };

export interface UnitRef {
  side: Side;
  slot: number;
}

export type GameEvent =
  | { t: 'dice'; rolls: [number, number][]; attacker: Side }
  | { t: 'turnStart'; turn: number; attacker: Side }
  | { t: 'income'; side: Side; amount: number; souls: number }
  | { t: 'draw'; side: Side; defId: string | null }
  | { t: 'fatigue'; side: Side; damage: number; life: number }
  | { t: 'prepTurn'; side: Side }
  | {
      t: 'placed';
      side: Side;
      kind: 'unit' | 'item' | 'spell' | 'terrain';
      target: number;
      defId: string | null;
    }
  | { t: 'battleStart' }
  | { t: 'duelStart'; index: number; terrain: string; att: UnitRef; dfd: UnitRef }
  | { t: 'reveal'; ref: UnitRef; defId: string }
  | { t: 'spell'; ref: UnitRef; defId: string }
  | { t: 'ability'; ref: UnitRef; keyword: Keyword; text: string }
  | { t: 'steal'; ref: UnitRef; from: UnitRef; itemDefId: string }
  | { t: 'burn'; ref: UnitRef; count: number }
  | { t: 'coins'; ref: UnitRef; flips: boolean[] }
  | { t: 'hit'; from: UnitRef | null; to: UnitRef; damage: number; hp: number; shattered: boolean }
  | { t: 'heal'; ref: UnitRef; amount: number; hp: number }
  | { t: 'death'; ref: UnitRef; defId: string }
  | { t: 'duelEnd'; index: number; winner: Side | null }
  | { t: 'capture'; index: number; side: Side }
  | { t: 'sweep'; side: Side; from: number }
  | { t: 'breakthrough'; ref: UnitRef; damage: number; life: number }
  | { t: 'battleEnd' }
  | { t: 'gameOver'; winner: Side };

export interface StepResult {
  state: GameState;
  events: GameEvent[];
  /** frames[i]는 events[i]가 일어난 직후의 상태. 화면이 한 장면씩 재생할 때 쓴다. */
  frames: GameState[];
}
