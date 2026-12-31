// 규칙 엔진의 자료형. 화면·서버와 독립적이다.
// 게임 상태는 함수 없는 순수 JSON이라 복제·저장·전송이 쉽다.

export type Side = 0 | 1;

export type Faction = '강철' | '플라스틱' | '유리' | '실리콘' | '암흑물질' | '중립';
/** 카드 등급 (2026-12-15 만든 사람: 유닛·건축에도 등급, 언커먼 추가). 커먼 C · 언커먼 UC · 레어 R · 유니크 U */
/** 등급: 커먼·언커먼·레어·유니크, 그리고 이벤트 E (2026-12-16 만든 사람: 암흑 헤일로처럼 덱의 바탕이 되는 특별한 카드. 딱지는 오팔) */
export type Rarity = 'C' | 'UC' | 'R' | 'U' | 'E';

/** 덱 데이터(data/decks/*.json)의 카드 한 장 */
interface BaseDef {
  id: string;
  name: string;
  faction: Faction;
  cost: number;
  text: string;
  /** 손 안에 보이는 짧은 문구 (없으면 text를 그대로). 자세한 조건은 text(상세 페이지) */
  short?: string;
  /** 능력 이름 (2026-12-15 만든 사람: 상세 화면에서 설명 앞에 '선공'처럼). 능력이 있는 유닛만 */
  ability?: string;
  rarity?: Rarity;
  family?: string;
  /** 시즌 카드 (1부터). 기본 덱에는 들지 않고, 얻어서 내 덱에 넣는다 (2026-12-31) */
  season?: number;
}

export interface UnitDef extends BaseDef {
  kind: 'unit';
  /** 범주 (2026-12-02): 인간·괴수·기계·코드·거인·비행·인형 중 여럿. 괴수는 숲에서 공격 +1, 비행은 모래밭의 공격 −1을 받지 않는다 */
  tags: string[];
  /** 화면에 보일 범주 이름 ('괴수 · 비행') */
  form: string;
  atk: number;
  def: number;
  hp: number;
  /** 깨짐: 한 번에 이만큼 이상 피해를 받으면 즉시 쓰러진다 (유리) */
  shatter?: number;
  flying?: boolean;
  /** 성장 (시즌 1): 턴마다 무작위 수치 하나가 +1. 헤일로와 달리 다른 유닛이 되지 않는다 */
  grow?: boolean;
}

/** 강화 카드: 내 유닛 하나에 붙여 강화한다 (장비·연마·업그레이드·복제·재활용 등) */
export interface ItemDef extends BaseDef {
  kind: 'item';
  sub: string;
  atk?: number;
  def?: number;
  hp?: number;
  coins?: number;
  /** 한 턴 강화 (2026-12-03 만든 사람): 붙인 턴이 끝나면 떨어져 붙인 사람의 매립지로 간다 */
  oneTurn?: boolean;
}

/** 전술 카드: 내 유닛에 뒷면으로 붙여 두었다가 결투 때 열린다 */
export interface SpellDef extends BaseDef {
  kind: 'spell';
}

/** 건축물: 점거한 턴 수가 조건 이상인 내 땅에 세운다 */
export interface SiteDef extends BaseDef {
  kind: 'site';
  hold: number;
  landmark: boolean;
}

/** 지형: 중립. 공유 지형 줄에 깐다 */
export interface TerrainDef extends BaseDef {
  kind: 'terrain';
}

export type CardDef = UnitDef | ItemDef | SpellDef | SiteDef | TerrainDef;

export interface CardInst {
  uid: number;
  defId: string;
  /** 판에 놓인 턴 (반품 판정) */
  turn?: number;
  /** 효과로 생긴 카드: 쓰러지거나 쓰이면 매립지로 가지 않고 사라진다 */
  token?: boolean;
  /** 담금질: 이 유닛 카드의 영구 공격·체력 보너스 (손·필드·덱·매립지를 오가도 남는다) */
  boost?: number;
  /** 아크릴 인형: 이미 한 번 손으로 돌아왔다 */
  returned?: boolean;
  /** 비용 0으로 낸다 (사출 공장이 찍어낸 아크릴 인형, 2026-12-18) */
  free?: boolean;
  /** 빌린 카드 (시나리오, 2027-01-01 만든 사람): 처음부터 손에 쥐고 시작하고, 덱을 섞어도 손에 남는다. 효과로 생긴 카드처럼 쓰면 사라진다 (token) */
  lent?: boolean;
  /** 상대 유닛에 바른 강화(착색)의 주인. 유닛이 쓰러지거나 손으로 돌아가면 이 카드는 주인에게 간다 */
  owner?: Side;
}

export interface UnitInst {
  uid: number;
  /** 지금 모습 (업그레이드·성형으로 바뀔 수 있다) */
  defId: string;
  /** 원래 카드 (쓰러지면 이 카드가 매립지나 손으로 간다) */
  cardId: string;
  /** 담금질로 받은 영구 보너스 (카드로 돌아갈 때 함께 간다) */
  boost?: number;
  /** 업그레이드로 위 코스트가 없는 유닛의 세대를 올린 횟수 (1 = 2세대 … 3 = 4세대, 오른 수치는 GEN_STEPS·genBonus. 비용 표시는 +1씩) */
  ascend?: number;
  owner: Side;
  /** 받은 피해 (체력 = 최대 체력 − 피해). 턴이 지나도 남는다 */
  dmg: number;
  /** 효과로 늘어난 최대 체력 (리바이어던의 잔해 등) */
  bonusHp: number;
  /** 효과로 영구히 늘어난 공격·방어 */
  bonusAtk: number;
  bonusDef: number;
  /** 성장으로 얻은 수치 (얻은 차례대로) */
  growth?: HaloStat[];
  /** 소환된 턴 */
  placedTurn: number;
  /** 효과로 생긴 유닛 */
  token?: boolean;
  /** 깨짐을 한 번 막는다 (코팅) */
  ward: number;
  /** 유리 대성당으로 이미 한 번 버텼다 */
  endured: boolean;
  /** 리바이어던이 삼킨 잔해 */
  swallowed: number;
  /** 히드라의 잘린 머리 (다음 턴에 다시 자란다) */
  lostHeads: number;
  /** 형태가 바뀌었다 (옛 착색: 숲 보너스에 맞춘다) */
  stained: boolean;
  items: CardInst[];
  /** 상대에게 정체가 보인다. 유닛은 놓는 순간 공개된다 (예외: 홀로그램 기사의 위장, 투명) */
  revealed: boolean;
  /** 홀로그램 기사: 공개될 때까지 상대에게는 이 카드로 보인다 */
  disguise?: string;
  /** 결투를 한 번이라도 했다 (유리 나비의 첫 결투 효과) */
  fought: boolean;
  /** 연승 수 (강철 타이탄) */
  streak: number;
  /** 다음 결투에서 먼저 친다 (강철 사냥개) */
  firstNext: boolean;
  /** 아크릴 인형: 이미 한 번 손으로 돌아왔다 */
  returned: boolean;
  /** 사출 공장이 찍어낸 비용 0 카드로 놓았다: 그림만 빨간 인형 (2026-12-18) */
  free?: boolean;
  /** 이 턴이 끝나면 체력 −2 (오버클럭). 0이면 없음 */
  overclock: number;
  /** 암흑 헤일로의 단계 (0 암흑 헤일로 … 5 초거성, 2026-12-07 극대거성을 뺐다). docs/dark-matter.md */
  stage?: number;
  /** 마지막 모습(초거성)으로 전투를 한 번 치렀다 (다음 턴 시작에 죽는다) */
  finalBattle?: boolean;
  /** 시간 팽창: 이 턴(값)에는 싸우지 않는다 */
  frozen?: number;
}

export interface TerrainSlot {
  defId: string;
  controller: Side | null;
  /** 지금 주인이 연달아 점거한 턴 수 */
  hold: number;
  site: { defId: string; owner: Side; /** 마천루 골조: 점거한 턴 수 (3이면 마천루) */ age?: number } | null;
  /** 쓰러진 플라스틱 유닛이 남긴 잔해 */
  debris: number;
  /** 자리 잡기 (RULES.land 'presence', 2026-12-16 만든 사람: 서 있으면 점거). 이 땅 앞 칸에 먼저 와서 선 유닛.
   *  since 턴부터 세어 그 턴을 버티면 다음 턴부터 점거한다. 그 유닛이 자리를 떠나면(쓰러짐·반품·해킹) 풀린다 */
  claim?: { side: Side; uid: number; since: number } | null;
  /** 점거가 풀린 다음 턴: 이 턴부터 다시 센다 ('바로 다음 턴부터 다시 카운트') */
  free?: number;
}

export interface PlayerState {
  /** 기본 덱(세력) id. 직접 짠 덱이어도 그 바탕 덱 */
  deckId: string;
  /** 직접 짠 덱의 카드 목록 (2026-12-19). 없으면 기본 덱 그대로. 대전에서 상대에게는 가린다 */
  list?: [string, number][];
  life: number;
  souls: number;
  deck: CardInst[];
  hand: CardInst[];
  /** 매립지: 죽거나 사용된 카드가 가는 곳 */
  discard: CardInst[];
  slots: (UnitInst | null)[];
  /** 별의 죽음 카드 (2026-12-06): 다 자란 헤일로가 죽은 칸에 한 페이스 머물렀다가 터진다. 그 칸에는 유닛을 놓을 수 없다 */
  stars?: PendingStar[];
  /** 이 플레이어가 전투에서 마지막으로 연 전술 (시뮬레이션 제외). 시뮬레이션이 이번 전투에 연 전술이 없을 때 복제한다 (2026-12-18: 매립지에서 찾으면 손패가 넘쳐 버려진, 한 번도 열지 않은 카드까지 잡혔다) */
  lastTactic?: string;
  /** 전술 칸: 전술 카드를 뒷면으로 놓아 둔다. 내 유닛이 결투할 때마다 왼쪽부터 하나씩 열린다 */
  tactics: (CardInst | null)[];
  /** 이번 턴 세운 건축물 (반품 대상) */
  sitesPlaced: number[];
  /** 덱을 섞은 턴 (한 턴에 한 번) */
  shuffledTurn: number;
  /** 판에서 쓰러진 플라스틱 유닛 등이 다음 턴 손으로 돌아올 카드 (비닐 온실) */
  returning: CardInst[];
  /** 칩 버그가 소멸시킨 카드 수 (매립지로 가지 않고 게임에서 빠진다) */
  exiled?: number;
  /** 덱에 든 보너스 카드 (없으면 null) */
  bonus: string | null;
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
  /** 튜토리얼 (2026-12-18): 남은 동전 n개는 무조건 앞면 (처음 결투를 정해진 대로 보여 줄 때) */
  rigHeads?: number;
}

export type Action =
  | { type: 'summon'; card: number; slot: number }
  /** enemy: 양쪽에 쓸 수 있는 강화(오버클럭)를 상대 유닛에 쓴다. 상대에게만 쓰는 강화(착색·분리수거)는 늘 상대 칸 */
  | { type: 'equip'; card: number; slot: number; enemy?: boolean; /** 성간 이동: 옮길 칸 */ to?: number; /** 핵융합: 올릴 수치 */ stat?: HaloStat }
  | { type: 'spell'; card: number; slot: number }
  | { type: 'terrain'; card: number; index: number }
  | { type: 'site'; card: number; index: number }
  | { type: 'shuffle' }
  | { type: 'ready' };

/** 암흑 헤일로가 자라는 수치 */
export type HaloStat = 'atk' | 'def' | 'hp';
/** 능력 알림의 연출 범주 (화면이 범주마다 같은 빛·소리를 낸다) */
export type AbilityFx = 'coat' | 'ward' | 'buff' | 'curse' | 'restore' | 'transform' | 'halt';
/** 터지기를 기다리는 별의 죽음 (칸, 종류, 세기, 죽을 때의 수치) */
export interface PendingStar {
  slot: number;
  kind: StarDeath;
  power: number;
  st: Record<HaloStat, number>;
}
/** 암흑 헤일로의 죽음: 초신성(공격이 높다)·중성자별(방어가 높다)·블랙홀(같다). 백색왜성은 2026-12-06에 뺐다 */
export type StarDeath = 'nova' | 'neutron' | 'hole';

export interface UnitRef {
  side: Side;
  slot: number;
}

export type GameEvent =
  | { t: 'dice'; rolls: [number, number][]; attacker: Side }
  | { t: 'turnStart'; turn: number; attacker: Side }
  | { t: 'income'; side: Side; amount: number; souls: number }
  | { t: 'draw'; side: Side; defId: string | null; /** 손 안이 가득해 뽑은 카드가 매립지로 갔다 (2026-12-14) */ burned?: boolean }
  | { t: 'fatigue'; side: Side; damage: number; life: number }
  /** side의 덱에서 카드 한 장이 소멸했다 (영구 삭제) */
  | { t: 'exile'; side: Side; defId: string }
  | { t: 'prepTurn'; side: Side }
  /** shown: 상대에게 보이는 모습 (홀로그램 기사의 위장) */
  /** enemy: 강화를 상대 유닛에 썼다 (target은 상대 칸) */
  | { t: 'placed'; side: Side; kind: 'unit' | 'item' | 'spell' | 'terrain' | 'site'; target: number; defId: string | null; shown?: string; enemy?: boolean }
  /** 덱 섞기: 손 안 returned장을 덱에 섞고, 1장(burned)을 매립지로 버리고, drawn장을 다시 뽑았다 */
  | { t: 'shuffle'; side: Side; burned: string | null; returned: number; drawn: number; /** 섞기로 잃은 라이프 (2026-12-13) */ lifeCost?: number; life?: number }
  | { t: 'used'; side: Side; defId: string; target: number; text: string; enemy?: boolean }
  /** fx: 화면 연출 종류 (demolish = 철거로 무너진다, rise = 마천루 골조가 마천루로 올라간다) */
  | { t: 'site'; index: number; side: Side; defId: string; text: string; fx?: 'demolish' | 'rise' }
  | { t: 'debris'; index: number; count: number }
  | { t: 'battleStart' }
  | { t: 'duelStart'; index: number; terrain: string; att: UnitRef; dfd: UnitRef }
  | { t: 'reveal'; ref: UnitRef; defId: string }
  /** 전술 칸의 카드가 열렸다. ref는 그 결투에 나선 내 유닛, tactic은 전술 칸 번호 */
  | { t: 'spell'; ref: UnitRef; defId: string; tactic: number }
  /** 해킹 등으로 전술이 무효가 됐다 */
  | { t: 'cancel'; side: Side; tactic: number; defId: string; by: string }
  /** 반품: 놓인 카드가 주인의 손으로 돌아갔다 */
  | { t: 'bounce'; side: Side; kind: 'unit' | 'item' | 'site'; defId: string; slot: number }
  /** 해킹: side의 slot 유닛을 빼앗겼다. to = 빼앗은 쪽의 칸, null이면 빈 칸이 없어 쓰러뜨렸다 */
  | { t: 'steal'; side: Side; slot: number; to: number | null; defId: string }
  /** mod: 이 결투에서만 바뀌는 능력치 (미세플라스틱 방어 −n, 강철 타이탄 공격 +n). 결투 무대의 카드에 보인다 */
  | { t: 'ability'; ref: UnitRef; text: string; mod?: { atk?: number; def?: number }; /** 연출 범주 (2026-12-14): coat 튕겨냄(코팅·거울 반사) · ward 막음(굴절·샹들리에·대성당·창조의 기둥) · buff 강해짐 · curse 약해짐 · restore 되돌림 · transform 바뀜 · halt 시간이 멈춤 */ fx?: AbilityFx }
  /** 필드 전체를 치는 효과가 시작된다 (거신병 초호기의 폭발, 과부하, 연산 가속). 뒤따르는 피해는 한꺼번에 보인다.
   *  side = 효과를 낸 쪽, targets = 맞는 쪽 (both = 양쪽 필드), ref = 터진 유닛 (거신병) */
  | { t: 'blast'; kind: 'colossus' | 'patch' | 'compute' | 'nova' | 'meteor' | 'flak'; side: Side; targets: Side | 'both'; ref?: UnitRef }
  /** 성간 이동: side의 from 칸 유닛을 to 칸으로 옮겼다 (swap이면 두 유닛이 자리를 바꿨다) */
  | { t: 'moved'; side: Side; from: number; to: number; swap: boolean }
  /** 암흑 헤일로가 자랐다: 오른 수치들과 새 모습 */
  | { t: 'grow'; ref: UnitRef; defId: string; stats: HaloStat[]; stage: number; /** 자란 것이 아니라 중성자별이 나눠 준 수치 (2026-12-07: 화면에서 자람과 갈리게) */ gift?: 'neutron' | 'nova'; /** 깎인 수치 (초신성 폭발이 상대 유닛의 스탯을 줄일 때, 2026-12-17) */ drain?: boolean }
  /** 암흑 헤일로가 다 자라 죽는다: 죽음의 종류와 세기 */
  /** 다 자란 헤일로가 죽어 그 자리에 별의 죽음 카드가 생긴다 (다음 페이스에 터진다) */
  | { t: 'starForm'; ref: UnitRef; kind: StarDeath; power: number; /** 중력 붕괴: 카드가 나타났다가 바로 터진다 (2026-12-07) */ now?: boolean }
  /** 별의 죽음 카드가 터진다 */
  | { t: 'starDeath'; ref: UnitRef; kind: StarDeath; power: number; /** 블랙홀이 삼킬 상대 칸 (없으면 -1) */ target?: number }
  /** 용광로: 손의 장비 parts를 녹여 합금 result를 손에 넣었다 */
  | { t: 'forge'; side: Side; parts: string[]; result: string }
  /** 잔해가 여러 땅에서 한 곳으로 모인다 (쓰레기섬: 땅으로, 리바이어던: 유닛으로) */
  | { t: 'gather'; side: Side; from: number[]; to: number; ref?: UnitRef; count: number }
  | { t: 'coins'; ref: UnitRef; flips: boolean[]; strikes: number; erased: number }
  | { t: 'hit'; from: UnitRef | null; to: UnitRef; damage: number; hp: number; shattered: boolean; /** 동전 없이 이어 치는 타격 (대공포의 두 번째 타격) */ extra?: boolean }
  | { t: 'heal'; ref: UnitRef; amount: number; hp: number }
  | { t: 'summoned'; ref: UnitRef; defId: string }
  /** 전투가 끝나 신기루가 사라졌다. 쓰러짐이 아니다 (결투에서 맞아 쓰러지면 'death') */
  | { t: 'vanish'; ref: UnitRef; defId: string }
  /** next: 비닐하우스처럼 다음 턴에 손으로 돌아온다 */
  | { t: 'death'; ref: UnitRef; defId: string; /** deck = 덱 맨 뒤로 (비닐하우스, 2026-12-15) */ to: 'discard' | 'hand' | 'gone' | 'deck'; next?: boolean }
  /** 비닐하우스에서 쓰러졌던 유닛이 다음 턴 시작에 돌아왔다 (손 안이 가득 차면 매립지로). index는 비닐하우스 땅 (없으면 −1) */
  | { t: 'returned'; side: Side; defId: string; index: number; to: 'hand' | 'discard' }
  | { t: 'noKill'; index: number }
  | { t: 'duelEnd'; index: number; winner: Side | null }
  | { t: 'capture'; index: number; side: Side }
  /** 점거한 유닛이 자리를 떠나 땅이 주인 없는 땅이 됐다 (RULES.land 'presence') */
  | { t: 'release'; index: number; side: Side; /** death 쓰러짐 · left 자리를 떠남(옮김·반품·해킹) · enemy 비어 있던 땅에 상대가 들어섬 */ why: 'death' | 'left' | 'enemy' }
  | { t: 'lifeHit'; ref: UnitRef; damage: number; life: number }
  /** 라이프 회복 (블랙홀이 삼킨 유닛의 비용만큼, 2026-12-17) */
  | { t: 'lifeGain'; side: Side; ref?: UnitRef; amount: number; life: number }
  | { t: 'battleEnd' }
  | { t: 'gameOver'; winner: Side };

export interface StepResult {
  state: GameState;
  events: GameEvent[];
  /** frames[i]는 events[i]가 일어난 직후의 상태. 화면이 한 장면씩 재생할 때 쓴다. */
  frames: GameState[];
}
