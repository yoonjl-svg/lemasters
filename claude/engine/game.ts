// 규칙 엔진의 핵심 (v0.2). 상태 + 행동 → 새 상태 + 사건 목록.
// 입력 상태는 바꾸지 않는다. 운(주사위·동전·섞기)은 상태 안의 시드로 굴린다.
//
// v0.2 규칙 (2026-11-30, 만든 사람 확정)
// - 결투: 공격 쪽 동전 3개 → 앞면 수만큼 친다. 방어 쪽도 동전 3개 → 앞면 수만큼 반격. 번갈아.
//   피해 = 공격 − 방어 (최소 0). 깎인 체력은 다음 턴으로 이어진다(회복 없음).
// - 짝짓기: 공격 쪽 유닛이 왼쪽부터 한 번씩. 마주 본 칸의 적과, 없으면 적의 가장 왼쪽 유닛과.
//   적 필드가 비면 라이프를 공격력만큼 1회 친다.
// - 결투가 벌어진 땅(방어 유닛의 칸)은 이긴 쪽이 점거한다. 점거 턴이 쌓이면 건축물을 세운다.
// - 유닛은 놓는 순간 상대에게도 공개된다. 전술 카드는 유닛과 따로 '전술 칸'에 뒷면으로 놓고,
//   내 유닛이 결투에 나설 때마다 왼쪽부터 하나씩 열린다.
// - 덱 섞기는 한 턴에 한 번: 손 안의 카드를 덱에 돌려보내 섞고, 그중 1장을 매립지로 버린 뒤, 손 안의 카드를 다시 채운다.
import { BONUS_POOL, BURST, CARDS, CONSUMED_ITEMS, HALO_LAST, HALO_STAGES, alloyId, burstId, burstParts, getDef, getDeck, itemHas, type CardList } from './cards';
import type {
  Action,
  CardDef,
  CardInst,
  GameEvent,
  GameState,
  HaloStat,
  ItemDef,
  PendingStar,
  PlayerState,
  Side,
  SiteDef,
  StarDeath,
  StepResult,
  TerrainSlot,
  UnitDef,
  UnitInst,
  UnitRef,
} from './types';

export const RULES = {
  slots: 4,
  terrains: 4,
  startLife: 20,
  /** 처음 손 안의 카드 (2026-12-02 만든 사람: 5 → 7) */
  startHand: 7,
  /** 'land' 방식에서 매 턴 기본 코스트, 여기에 점거한 땅 수를 더한다 (2026-12-02 만든 사람: 3 → 1) */
  baseIncome: 1,
  /**
   * 코스트 받는 방식. 기본은 'ramp' (2026-12-02 만든 사람 확정): 땅과 무관하게 한 바퀴(양쪽이 한 번씩 공격하는
   * 두 턴)마다 1씩 늘어 최대 rampCap. 남은 코스트는 넘어가지 않고 턴마다 그 값으로 다시 채운다.
   * 'land' = 옛 방식: 매 턴 기본 + 점거한 땅 수를 받아 모은다 (최대 soulCap)
   */
  income: 'ramp' as 'land' | 'ramp',
  rampCap: 9,
  /** 양자 연구소 (전 슈퍼컴퓨터 센터, 2026-12-18 만든 사람): 'allDef' = 필드 유닛 모두(내 유닛도) 방어 −superCenterDef, 0 아래로는 내려가지 않음.
   *  'enemyDef2' = 지난 규칙 (상대 유닛 모두 방어 −2, 0 아래로도 내려감. 견줄 때만) */
  superCenter: 'allDef' as 'allDef' | 'enemyDef2',
  superCenterDef: 2,
  soulCap: 12,
  handCap: 9, // 2026-12-31 밤 만든 사람: 8 → 9
  coins: 3,
  /** 결투마다 동전 없이 늘 앞면으로 치는 수 (2026-12-05 실험: '1개는 기본으로, 2개만 던지기' = coins 2 + sureHeads 1) */
  sureHeads: 0,
  fatigueDamage: 2,
  maxTurns: 60,
  /** 덱 섞기 뒤 다시 채우는 손 안 수 ('가득' = 처음 손 안 수로 해석) */
  shuffleRefill: 6,
  /** 섞기의 값: 라이프 (2026-12-13 만든 사람: '섞을 때 덱을 없애지 말고 라이프를 1씩 깎아'. 0이면 지난 판 — 덱 1장을 매립지로) */
  shuffleLife: 1,
  /** 전술 칸 수 */
  tactics: 3,
  /** 암흑물질 실험 (2026-12-05): '' 지금 규칙, 'heal' 한 번에 안 죽으면 헤일로 체력을 다시 채운다 */
  darkVariant: '' as '' | 'heal',
  /** 헤일로를 놓을 때 한 번 자란다 (2026-12-05 만든 사람: '수치만 주는 거야'). 'cloud' = 놓을 때만큼의 수치에 단계도 분자운으로 (2026-12-16 만든 사람: '놓이면 바로 분자운'),
   *  'stats' = 수치만 (단계는 암흑 헤일로 그대로, 지난 판), 'stage' = 보통 성장처럼 (실험), '' = 자라지 않는다 */
  darkPlaceGrow: 'cloud' as '' | 'stage' | 'stats' | 'cloud',
  /** 놓을 때 자라는 양 (2026-12-05 만든 사람: 1~2 → 2. 기본 AI끼리 19% → 30%: 놓은 채 체력 0으로 남을 확률이 56%에서 44%로). 0이면 보통 성장처럼 1~2 */
  darkPlaceN: 0, // 실험용 고정값 (0이면 아래 darkPlaceMin~Max). 2026-12-07: 2 → 3 → 4 → 무작위 3~4
  /** 놓을 때 자라는 수치 (2026-12-07 만든 사람: '헤일로가 여전히 세다' → 놓을 때와 성장할 때 모두 3~4) */
  darkPlaceMin: 3, // 2026-12-13 만든 사람: 3~4 → 3
  darkPlaceMax: 3,
  /** 실험 손잡이 (카드 점검용, 규칙은 켜 둔다): 주계열성·거성이 쓰러지면 백색왜성, 대류의 덤(단계만큼) */
  darkDwarf: true,
  darkConvBonus: false, // 2026-12-07 만든 사람: 대류의 덤을 없앴다 (지난 판 true)
  /** 대류가 공격·방어 높낮이를 뒤집는다 (2026-12-07 만든 사람): 방어가 공격보다 높았으면 공격이 더 높게, 아니면 방어가 더 높게 */
  darkConvFlip: true,
  /** 실험: 블랙홀이 마주 본 상대가 없을 때 치는 값 ('cost' = 죽은 헤일로의 코스트, 'max' = 가장 높은 수치) */
  darkHoleFallback: 'cost' as 'cost' | 'max',
  /** 블랙홀이 삼키는 칸 (2026-12-07 만든 사람): 'near' = 마주 본 칸, 비었으면 가까운 옆칸부터(같은 거리면 왼쪽). 'face' = 마주 본 칸만 (실험) */
  darkHoleReach: 'near' as 'face' | 'near',
  /** 페트병 궁수 '방어 이용' (2026-12-14 만든 사람, 시험 중): 결투하는 상대의 방어만큼 공격이 오른다 */
  petBottleDef: false as false | 'full' | 'net',
  /** 페트병 궁수 '먼저 쏜다' (2026-12-14 만든 사람, 시험 중. 12-01에 뺐던 능력): 결투가 시작될 때 상대의 체력을 1 깎는다 */
  petBottleShot: false,
  /** 페트병 궁수 '탄산 압력' (2026-12-15 만든 사람, 시험 중): 놓은 턴의 결투에서 공격 +n (true면 2) */
  petBottleFizz: false as boolean | number,
  /** 페트병 궁수 '저격' (2026-12-15 만든 사람이 정함): 전투가 시작될 때 체력이 가장 낮은(true·'low') 또는 높은('high', 시험) 상대 유닛의 체력을 1 깎는다. false면 없음 */
  petBottleSnipe: 'low' as boolean | 'low' | 'high',
  /** 저격을 언제 쏘나 (2026-12-15 만든 사람: 방어하는 턴에만): 'all' 매 전투, 'defense' 내가 방어하는 턴에만, 'attack' 내가 공격하는 턴에만 */
  petBottleSnipeWhen: 'defense' as 'all' | 'defense' | 'attack',
  /** 반격 제한 (2026-12-15 만든 사람, 시험 중): 방어 쪽은 공격을 받은 만큼만 반격한다 (자기 앞면 수 안에서). 방어 쪽 치는 횟수 = min(방어 앞면, 공격 앞면) */
  counterCap: false,
  /** 땅 점거 (2026-12-16 만든 사람: '적을 죽여야 점거가 시작되나? 와닿지 않는다' → 서 있으면 점거).
   *  'presence': 땅 앞 칸에 먼저 와서 선 유닛이 그 턴을 버티면 다음 턴부터 점거한다(2턴째부터). 먼저 온 쪽이 우선이고, 빼앗으려면 그 유닛을 쓰러뜨려야 한다.
   *  점거한 유닛이 쓰러지면 점거가 풀려 주인 없는 땅이 되고, 바로 다음 턴부터 그 자리에 선 유닛이 다시 센다.
   *  'duel': 지난 규칙. 결투에서 이긴 쪽이 결투 땅을, 라이프를 친 유닛이 자기 칸 앞 땅을 점거한다 */
  land: 'presence' as 'presence' | 'duel',
  /** 서 있으면 점거에서, 점거한 유닛이 쓰러지거나 떠나도 맞은편(상대 칸)에 유닛이 없으면 점거가 그대로 남는다 (2026-12-16 만든 사람: '땅 점유가 너무 어려워졌나?').
   *  주인만 남은 땅에 주인 쪽 유닛이 서면 그 유닛이 이어 점거하고(점거 턴 그대로), 상대 유닛이 들어서면 그때 풀린다. false면 쓰러지는 즉시 풀린다 */
  landKeep: true,
  /** 페트병 궁수 '무리' (2026-12-15 만든 사람, 시험 중): 결투가 시작될 때 내 필드 유닛이 3 이상이면 이번 결투에서 공격 +1('atk') 또는 체력 +1('hp') */
  petBottleSwarm: false as false | 'atk' | 'hp',
  /** 삼킬 유닛이 없을 때 치는 라이프 (2026-12-07 만든 사람: 상대 필드가 비면 아무 일도 없다 = 0. -1이면 darkHoleFallback대로, 실험) */
  darkHoleEmpty: 0,
  /** 실험 (2026-12-07, 유리 상대 승률): 삼킨 유닛 코스트의 절반(올림)만 라이프를 친다 */
  darkHoleHalf: false,
  /** 실험 (2026-12-07, 몸 수 싸움): 체력 0인 헤일로는 공격을 막지 못한다 (공격이 다음 상대 유닛이나 라이프로 지나간다) */
  darkHaloGhost: false,
  /** 다 자란 헤일로의 죽음 (2026-12-17 만든 사람): 'burst' = 언제나 초신성. 그 칸은 중성자별 유닛이 되고, 그때의 공격·방어가 박힌
   *  초신성 폭발 전술이 손에 들어온다 (궁수자리 A*면 중성자별 대신 블랙홀). 'star' = 지난 판: 별의 죽음 카드가 남아 다음 턴에
   *  초신성(공격이 높으면)·중성자별(방어가 높으면)로 터진다 */
  darkDeath: 'burst' as 'burst' | 'star',
  /** 중력 붕괴 (2026-12-17 만든 사람): 'hole' = 고른 거성·초거성이 바로 블랙홀이 된다 (다음 턴에 삼키고 사라진다, 폭발 전술·중성자별 없음).
   *  실험: 'card' = 다 자라 죽을 때처럼 초신성 폭발 전술이 손에, 'now' = 폭발이 그 자리에서 바로 */
  darkCollapse: 'hole' as 'hole' | 'card' | 'now',
  /** 블랙홀이 삼킨 유닛의 비용만큼 내 라이프를 회복한다 (2026-12-17 만든 사람) */
  darkHoleHeal: true,
  /** 중성자별이 새 헤일로를 부르는지 (2026-12-07 만든 사람: 뺐다 — 수치 나누기만. 지난 판 true) */
  darkNeutronHalo: false,
  /** 실험 (2026-12-07, 온실의 모순: 체력 +2는 깨짐 앞에서 소용없다): 온실 땅의 내 유닛 깨짐 수치에 더하는 값 */
  greenhouseShatter: 1, // 2026-12-08 만든 사람: 온실은 체력 +2, 깨짐 +2 (체력만 늘면 깨짐 앞에서 소용없었다) → 2026-12-13 깨짐 +1 (한 줄이 너무 단단했다)
  /** 헤일로가 자라는 때 (2026-12-07 만든 사람: 턴은 예전 그대로 한쪽의 공격 한 번, 페이스는 그 안의 놓는 차례 둘).
   *  'attack' 2턴에 한 번 = 주인의 공격 턴이 시작될 때 (지금). 'turn' 턴마다, 'phase' 페이스마다 (처음 판) */
  darkGrowEvery: 'attack' as 'attack' | 'turn' | 'phase',
  /** 별의 죽음이 터지는 때: 'turn' 다음 턴이 시작될 때 (2026-12-07 만든 사람). 'prep' 페이스가 바뀔 때마다 (지난 판) */
  darkStarEvery: 'turn' as 'turn' | 'prep',
  /** 한 번 자랄 때 오르는 수치 (가장 적게~가장 많이, 고르게 무작위. 2026-12-05 만든 사람: 1~2) */
  darkGrowMin: 3, // 2026-12-07 만든 사람: 1~2 → 3 → 4 → 3~4 → (2026-12-13) 3
  darkGrowMax: 3,
  /** 핵융합이 지금 몇 번 자라게 하나 (2026-12-07 만든 사람: 2 → 1. 턴마다 한 번 자라게 바뀌어, 한 번이 예전 두 번처럼 '한 턴 앞당기기') */
  darkFusionN: 1,
  /** 유성우 (시즌 1, 2026-12-31 만든 사람): 떨어지는 별의 수와 별 하나가 깎는 체력.
   *  처음엔 방어로 줄어드는 피해였다. 같은 날 만든 사람: 연산 가속처럼 체력을 깎는 것으로 (방어 무시. 그래야 방어가 높은 헤일로를 잡는 데 쓴다) */
  meteorStars: 4, // 2026-12-31: 다섯(비용 2)은 체력 깎기로 바꾼 뒤 너무 셌다 (유리 덱 51.8 → 67.9%). 넷에 비용 3 (57.0%)
  meteorDamage: 1,
  /** 대공포 (시즌 1): 비행 유닛을 상대하는 법 (2026-12-31 하루에 세 번 바뀌었다. 암흑물질 상대 승률은 강철 + 대공포 둘, 기준 16.4%).
   *  'double' 비행 유닛과의 결투에서 공격이 두 배 (지금. 만든 사람이 정함: 비행 유닛에게 두 배, 스탯 3/0/4, 강화 불가. 3/1/2였을 때 23.6%)
   *  'pierce' 비행 유닛을 칠 때 방어를 무시한다 (3/1/2로 21.4%, 2/2/2로 31.4%: 방어 2라 헤일로 앞에서 오래 버틴다)
   *  'ddmg' 비행 유닛에게 주는 피해(공격 − 방어)가 두 배 (견주려고 둔 것: 방어 3 이상에게는 0의 두 배라 그대로 0)
   *  'barrage' 전투가 시작될 때 모든 상대 비행 유닛의 체력을 flakBarrage만큼 깎는다 (29.5%. 만든 사람: 페트병 궁수랑 너무 비슷하다)
   *  (공격 두 배는 한 번 '공격 6이면 드래곤을 한 번에 잡는다'로 물렸다가, 드래곤이 12/2/6이라 한 방에 죽지 않음을 확인하고 돌아왔다)
   *  'cut' 전투가 시작될 때 마주 본 비행 유닛의 체력을 flakCut만큼 (18.2%)
   *  'twice' 타격 하나마다 한 번 더 친다 (처음 판. 17.7%: 헤일로의 방어가 높아 안 들어간다)
   *  'plus' 비행 유닛을 칠 때마다 체력을 flakPlus 더 깎는다 (1이면 16.4%, 2면 20.0%) · 'shred' 비행 유닛을 칠 때마다 그 유닛의 방어 −1 (남는다)
   *  프리즘 드래곤과 1:1로 붙으면 대공포가 이기는 판은 두 번 치기 6%, 두 배 · 방어 무시 10%다 (드래곤이 한 번만 쳐도 대공포가 쓰러진다) */
  flakMode: 'double' as 'double' | 'twice' | 'cut' | 'barrage' | 'pierce' | 'plus' | 'shred' | 'ddmg',
  flakPlus: 1,
  flakCut: 2,
  flakBarrage: 1,
  /** 이리듐 공룡 (시즌 1): 턴마다 운석이 떨어질 확률, 운석이 깎는 체력 (공룡 자신과 마주 본 상대) */
  dinoMeteorChance: 0.5, // 2026-12-31 만든 사람: 30% → 50%, 잔해가 쌓이는 효과는 없앤다
  dinoMeteorDamage: 2,
  /** 운석이 공룡 자신도 때리나 (지금 true. 플라스틱의 보스 대책으로 바꿔 볼 때의 손잡이) */
  dinoMeteorSelf: true,
  /** 운석이 떨어지는 곳과 때 (플라스틱의 보스 대책을 찾으며 둔 손잡이, 2026-12-31. 지금은 'lane'):
   *  'lane' 턴마다 확률로, 공룡의 칸 (공룡과 마주 본 유닛) · 'rain' 턴마다 확률로, 모든 상대 유닛
   *  'deathAll' 공룡이 쓰러질 때, 필드 유닛 전체 · 'deathFoes' 공룡이 쓰러질 때, 모든 상대 유닛 */
  dinoMode: 'lane' as 'lane' | 'rain' | 'deathAll' | 'deathFoes',
  /** 별똥별 (시즌 1 중립 전술): 가장 비싼 상대 유닛의 체력을 깎는 양, 그 땅에 쌓이는 잔해 (2026-12-31 만든 사람: 레어, 잔해 +2) */
  shootingDamage: 3,
  shootingDebris: 2,
  /** 별의 조각 (시즌 1 중립 강화): 든 유닛이 쓰러질 때 마주 본 유닛의 체력을 깎는 양 (2026-12-31 만든 사람: '지금 너무 세다' → 2) */
  shardDamage: 2,
  /** 운철 검 (시즌 1)의 둘째 줄 (2026-12-31 만든 사람: '차라리 상대 스탯 −1로 할까?' → 재 본 뒤 '상대 스탯 −1로 가자'). 강철 + 운철 검 둘의 승률(일반 덱 · 암흑물질):
   *  'drainAtk' 공격할 때 결투마다 처음 친 유닛의 무작위 스탯 −1, 반격으로는 나가지 않는다 (지금. 2027-01-01 만든 사람: '공격(나의 선공)받은 유닛을 대상으로 해. 결투당 1회. 즉 반격으론 안 나가')
   *  'drainTurn' 매 턴 마주 본 유닛의 무작위 스탯 −1 (2026-12-31 밤. 43.3% · 15.0%) · 'grow' 든 유닛이 매 턴 무작위 스탯 +1 (처음. 44.2% · 17.7%)
   *  'drainHit' 칠 때마다 맞은 유닛의 무작위 스탯 −1 (44.2% · 20.0%). 차이는 모두 흔들림 안 */
  swordMode: 'drainAtk' as 'grow' | 'drainTurn' | 'drainHit' | 'drainAtk',
};

export interface GameOptions {
  /** 덱에 보너스 카드 1장을 더한다 (지형을 뺀 모든 카드 종류 중 무작위) */
  bonus?: boolean;
  /** 자리마다 직접 짠 덱의 카드 목록 (2026-12-19). 없으면 기본 덱. 규칙에 맞는지는 부르는 쪽이 listProblems로 본다 */
  lists?: [CardList | null | undefined, CardList | null | undefined];
  /** 자리마다 첫 공격자 주사위의 운 (2026-12-20 만든 사람: 렌즈 궁수 배지 '주사위 확률 +5%').
   *  이 확률로 주사위를 두 번 굴려 높은 눈을 쓴다. DICE_EDGE면 운이 없는 상대보다 먼저 공격할 확률이 50% → 55% */
  diceEdge?: [number, number];
  /** 시나리오: 자리마다 처음 손에 쥐고(또는 놓고) 시작하는 카드 (그 쪽 덱에 든 카드를 꺼내 온다. openWith와 같다) */
  open?: [StageOpen | null | undefined, StageOpen | null | undefined];
  /** 시나리오: 자리마다 빌린 카드 한 장 (2027-01-01 만든 사람: 무작위 보너스 카드 대신. 덱 밖에서 와서 처음 손에 한 장 더 쥐고 시작한다) */
  lend?: [string | null | undefined, string | null | undefined];
}
/** 주사위 운: 두 번 굴려 높은 눈을 쓸 확률 q. 상대(운 없음)보다 먼저 공격할 확률 = (90 + 35q) / 180 이므로 55%가 되는 q = 9/35 */
export const DICE_EDGE = 9 / 35;

// ── 운 ──
function rand(s: GameState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const die = (s: GameState) => 1 + Math.floor(rand(s) * 6);
const flip = (s: GameState, n: number) =>
  Array.from({ length: n }, () => {
    // 튜토리얼: 정해 둔 앞면부터 쓴다 (2026-12-18)
    if (s.rigHeads && s.rigHeads > 0) {
      s.rigHeads--;
      return true;
    }
    return rand(s) < 0.5;
  });

function shuffle<T>(s: GameState, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

// ── 사건 기록 ──
/** 한 번의 전투 동안만 유지되는 상태 */
interface Battle {
  /** 이 쪽 동전 총합의 절반이 지워진다 (눈부심) */
  glare: [boolean, boolean];
  /** 눈부심 (2026-12-15 만든 사람): 이번 턴 유닛(uid)마다 덜 던질 동전 수. 상대 동전 전체의 절반(올림)을 무작위로 나눠 둔다 */
  glareCut: Record<number, number>;
  /** 시뮬레이션: 결투 하나의 동전을 다시 던질 기회 */
  sim: [number, number];
  /** 균열 메우기: 깨진 유닛을 체력 1로 되살릴 기회 */
  mending: [number, number];
  /** 총동원: 이번 전투가 끝나면 살아남은 유닛끼리 한 번 더 싸운다 (그 전술을 연 유닛) */
  again: UnitRef | null;
  /** 착색: 이번 전투에서 이 쪽 유닛 모두 공격 −n (코팅한 유닛은 받지 않는다) */
  weaken: [number, number];
  /** 이번 턴 아군이 쓰러졌다 (마네킹 기사) */
  died: [boolean, boolean];
  /** 샹들리에 수호자: 이번 전투에서 첫 피해를 이미 절반으로 줄인 유닛(uid) */
  halved: number[];
  over: boolean;
  /** 전투 전에 연 전술이 남긴 것 (쪽마다): 굴절(첫 피해 막기), 반사, 연산 가속(다음 결투 동전 모두 앞면), 포장(상대의 다음 결투 유닛 봉인), 미세플라스틱 */
  block: [number, number];
  reflect: [number, number];
  heads: [number, number];
  seal: [number, number];
  micro: [boolean, boolean];
  /** 사건의 지평선 (2026-12-07 만든 사람): 이번 턴에는 모든 유닛이 행동하지 못한다 */
  halt: boolean;
  /** 예측 모델 (시즌 1): 그 쪽이 열었다. 이번 턴 모든 결투에서 양쪽 모두 앞면이 하나만 나온다 */
  oneHead: [boolean, boolean];
}

interface Ctx {
  s: GameState;
  events: GameEvent[];
  frames: GameState[];
  b?: Battle;
  /** 이번 결투에서만 체력 +1을 받은 유닛 (결투가 끝나면 거둔다) */
  tempHp?: UnitInst[];
  /** 지금 치는 타격은 동전 없이 이어 치는 것 (대공포의 두 번째 타격). 화면이 동전을 하나 더 쓰지 않게 */
  extraHit?: boolean;
}
/** 시뮬레이션 손잡이. frames = false면 화면 재생용 장면(frames)을 만들지 않는다.
 *  자동 대국과 마스터 AI의 앞날 내다보기에서 끈다 (장면 복사가 계산의 대부분이라서). 규칙에는 영향이 없다.
 *  inPlace = true면 applyAction이 받은 상태를 복사하지 않고 그대로 고친다 (내다보기용 사본에서만 쓴다). */
export const SIM = { frames: true, inPlace: false };
function emit(ctx: Ctx, ev: GameEvent): void {
  ctx.events.push(ev);
  if (SIM.frames) ctx.frames.push(structuredClone(ctx.s));
}
const result = (ctx: Ctx): StepResult => {
  // 행동마다 땅의 자리 잡기를 맞춘다 (놓기·반품·해킹·전투로 칸이 바뀐다)
  if (ctx.s.phase !== 'over') updateClaims(ctx);
  return { state: ctx.s, events: ctx.events, frames: ctx.frames };
};

// ── 조회 도우미 ──
export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const unitDef = (u: { defId: string }) => getDef(u.defId) as UnitDef;

export function slotOf(s: GameState, u: UnitInst): number {
  return s.players[u.owner].slots.findIndex((x) => x?.uid === u.uid);
}

/** 그 쪽이 가진 건축물이 작동하는 땅의 번호 (건축물이 선 땅을 주인이 점거하고 있어야 한다). 없으면 −1 */
export function activeSite(s: GameState, side: Side, id: string): number {
  // 2026-12-03 만든 사람: 건축물은 땅을 빼앗겨도 작동한다 (전에는 주인이 그 땅을 점거할 때만). 마천루 골조가 올라가는 데는 여전히 점거가 필요하다
  return s.terrains.findIndex((t) => t.site?.defId === id && t.site.owner === side);
}

/** 이 땅에 내 건축물 id가 서 있나 (같은 건축물이 둘이면 activeSite는 첫 땅만 돌려주므로 '이 땅' 효과는 이것으로 본다) */
export function siteOn(s: GameState, side: Side, id: string, index: number): boolean {
  const t = s.terrains[index];
  return !!t && t.site?.defId === id && t.site.owner === side;
}

/** 내 건축물 id의 수. 같은 건축물 효과는 겹친다 (2026-12-03 만든 사람: 마천루 둘이면 두 번) */
export function siteCount(s: GameState, side: Side, id: string): number {
  return s.terrains.filter((t) => t.site?.defId === id && t.site.owner === side).length;
}

export function controlledCount(s: GameState, side: Side): number {
  return s.terrains.filter((t) => t.controller === side).length;
}

export function totalDebris(s: GameState): number {
  return s.terrains.reduce((n, t) => n + t.debris, 0);
}

export function maxHp(s: GameState, u: UnitInst): number {
  const d = unitDef(u);
  let hp = d.hp + u.bonusHp;
  // 체력 0인 암흑 헤일로 (2026-12-05 만든 사람): 판에 서 있을 수는 있지만 맞는 순간 흩어진다. 안에서는 1로 두고, 맞으면 바로 쓰러뜨린다 (damage)
  if (voidHalo(s, u)) hp += 1;
  for (const it of u.items) hp += (getDef(it.defId) as ItemDef).hp ?? 0;
  const slot = slotOf(s, u);
  if (slot >= 0 && siteOn(s, u.owner, 'greenhouse', slot)) hp += 2;
  // 폐허 (2026-12-02): 이 땅(같은 칸)의 유닛은 체력 −1, 남은 체력이 1 아래로는 내려가지 않는다. 기계는 받지 않는다
  if (slot >= 0 && s.terrains[slot].defId === 'ruins' && !d.tags.includes('기계')) hp = Math.max(hp - 1, Math.min(hp, u.dmg + 1));
  // 마천루 골조: 이 땅의 내 유닛 체력 +1 / 마천루: 내 유닛 모두 체력 +1, 마천루마다 겹친다
  // (2026-12-03 만든 사람: 골조 +2/+2 → +1/+1, 마천루 +2/+1 → +1/+1, 골조와 마천루·마천루와 마천루는 겹친다)
  if (slot >= 0 && siteOn(s, u.owner, 'skyscraper_frame', slot)) hp += 1;
  hp += siteCount(s, u.owner, 'skyscraper');
  return hp;
}
/** 에타 카리나이 (2026-12-05 만든 사람): 이 땅의 거성(단계 4) 이상 헤일로는 피해로 쓰러지지 않는다. 다 자라 죽는 것만 남는다.
 *  (대분출로 터질 뻔하고도 살아남은 별. 처음엔 '공격·체력 2배'였다) */
// 창조의 기둥 (2026-12-07 만든 사람, 에타 카리나이에서 이름을 바꿈: 늙은 별 이름이 젊은 별을 지키는 효과와 맞지 않았다. id는 dm_eta 그대로): 내 헤일로 중 원시별부터 거성 이전 단계까지(원시별·주계열성)는 체력이 1 아래로 줄지 않는다. 땅을 가리지 않는다
// (지난 판: 이 땅의 거성 이상)
// 2026-12-07 밤 만든 사람: 분자운과 원시별로 (가스 기둥 속에서 별이 태어나는 단계). 지난 판: 원시별·주계열성
const ETA_FROM = 1;
const ETA_TO = 2;
// 2026-12-08 만든 사람: 그 땅에만 ('창조의 기둥은 그 자리에만 해당해야 함')
export const etaGuard = (s: GameState, u: UnitInst, slot: number): boolean =>
  slot >= 0 && u.cardId === 'dm_halo' && (u.stage ?? 0) >= ETA_FROM && (u.stage ?? 0) <= ETA_TO && siteOn(s, u.owner, 'dm_eta', slot);
/** 카시오페이아 A (2026-12-07 밤 만든 사람, 안드로메다에서 이름을 바꿈: 초신성 잔해 한가운데 중성자별이 있다. id는 dm_andromeda 그대로): 내 초신성과 중성자별의 효과 +2 (안드로메다마다, 별의 죽음이 생길 때 세기에 더한다).
 *  지난 판: 암흑 헤일로·분자운 체력 +2 → 그 전: 내 유닛 모두 공격 +1, 방어 +1 */
// 2026-12-17 만든 사람: +2 → +3 (초신성 폭발의 공격·방어에 각각)
export const starBonus = (s: GameState, side: Side, kind: StarDeath): number => (kind === 'hole' ? 0 : 3 * siteCount(s, side, 'dm_andromeda'));
export const unitHp = (s: GameState, u: UnitInst) => maxHp(s, u) - u.dmg;

export interface Stats {
  atk: number;
  def: number;
  coins: number;
}

/** 장비·건축물·지형·세력 규칙·임시 효과를 모두 더한 능력치. terrainIdx는 싸우는 땅 */
export function unitStats(
  s: GameState,
  u: UnitInst,
  terrainIdx: number | null,
  opts: { sealed?: boolean; buff?: Partial<Stats> } = {},
): Stats {
  const d = unitDef(u);
  const side = u.owner;
  const slot = slotOf(s, u);
  let atk = d.atk + u.bonusAtk;
  let def = d.def + u.bonusDef;
  let coins = RULES.coins;
  for (const it of u.items) {
    const i = getDef(it.defId) as ItemDef;
    atk += i.atk ?? 0;
    def += i.def ?? 0;
    coins += i.coins ?? 0;
  }
  if (!opts.sealed) {
    switch (u.defId) {
      // 비닐 까마귀 떼 (2026-12-02 매립지 거인을 바꿈): 잔해 하나마다 공격 +1.
      // 2026-12-14 만든 사람: 모든 땅이 아니라 자기가 선 땅(같은 칸)의 잔해만 센다. 쓰레기섬 땅에 서면 세진다
      case 'vinyl_crows':
        if (slot >= 0) atk += s.terrains[slot].debris;
        break;
      // 강철 타이탄: 연승마다 공격 +2. 2026-12-14 만든 사람: 결투에서만 쓰던 것을 수치에 넣어 라이프 공격에도 쓰고 화면에도 보인다
      case 'steel_titan':
        atk += 2 * u.streak;
        break;
      // 쓰레기섬: 이 땅의 리바이어던 공격 +3. 2026-12-14 만든 사람: 싸우는 땅이 아니라 선 땅 기준 (화면 수치에도 보인다)
      case 'plastic_leviathan':
        if (slot >= 0 && siteOn(s, side, 'garbage_island', slot)) atk += 3;
        break;
      // 양자 연구소: 이 땅의 히드라는 동전 +2 (2026-12-18 만든 사람: 선 땅 기준, 쓰레기섬의 리바이어던처럼. 전에는 어디에 서든)
      case 'multicore_hydra':
        coins += (slot >= 0 && siteOn(s, side, 'supercomputer_center', slot) ? 2 : 0) - u.lostHeads;
        break;
    }
  }
  // 세력 규칙 '규격품'(플라스틱 유닛 둘마다 공격 +1)은 2026-12-03 만든 사람이 없앴다: 다른 덱에는 세력 규칙이 없고, 설명하기 어렵다
  // 건축물
  // 마천루: 내 유닛 모두 공격 +1, 마천루마다 겹친다 / 마천루 골조: 이 땅(같은 칸)의 내 유닛 공격 +1 (2026-12-03 만든 사람, +2에서)
  atk += siteCount(s, side, 'skyscraper');
  if (slot >= 0 && siteOn(s, side, 'skyscraper_frame', slot)) atk += 1;
  // 안드로메다 (2026-12-06 만든 사람, 베텔게우스와 효과를 바꿈: 별 수천억 개의 은하라 판 전체): 내 유닛은 모두 공격 +1, 방어 +1
  // 2026-12-07 만든 사람: 덱에서 뺐다 (0장). 이어 하던 판을 위해 효과만 남긴다
  if (terrainIdx !== null) {
    // 지형
    const t = s.terrains[terrainIdx].defId;
    // 지형 (2026-12-02 개편): 모두에게 걸리는 불리함 하나와 그것을 받지 않는 범주 하나. 숲은 괴수 공격 +1
    const has = (tag: string) => d.tags.includes(tag);
    // 지형 효과: 2026-12-03부터 덱에 지형 카드가 없어 땅은 모두 빈 땅이다 (규칙은 되살릴 때를 위해 남겨 둔다)
    if (t === 'forest' && (has('괴수') || u.stained)) atk += 1;
    if (t === 'hill' && !has('비행')) atk -= 1;
    if (t === 'sandbank' && !has('코드')) coins -= 1; // 사막 (2026-12-02 모래밭에서 이름을 바꿈)
    if (t === 'riverside' && !has('인형')) def -= 1;
  }
  atk += opts.buff?.atk ?? 0;
  def += opts.buff?.def ?? 0;
  coins += opts.buff?.coins ?? 0;
  // 양자 연구소 (2026-12-18 만든 사람, 전 슈퍼컴퓨터 센터 '상대 유닛 모두 방어 −2'): 누가 세웠든 필드의 모든 유닛은 방어 −2 (−3을 재 보고 −2로),
  // 0 아래로는 내려가지 않는다 (기본 단계 990판: 센터를 세운 판의 실리콘 승률 82 → 72%, −2일 때)
  const theirCenter = activeSite(s, other(side), 'supercomputer_center') >= 0;
  if (RULES.superCenter === 'enemyDef2') {
    if (theirCenter) def -= 2;
  } else if (def > 0 && (theirCenter || activeSite(s, side, 'supercomputer_center') >= 0)) def = Math.max(0, def - RULES.superCenterDef);
  // 방어는 0 아래로도 내려간다 (그만큼 더 아프다)
  return { atk: Math.max(0, atk), def, coins: Math.min(6, Math.max(0, coins)) };
}

/** 건축물 효과를 반영한 카드 비용 */
export function cardCost(s: GameState, side: Side, d: CardDef): number {
  let c = d.cost;
  if (d.id === 'prism_dragon' && activeSite(s, side, 'glass_cathedral') >= 0) c -= 2;
  // 마천루의 거신병 초호기 비용 −2는 2026-12-03 만든 사람이 없앴다
  // 제철소 (2026-12-02): 장비 대신 내 유닛 카드 비용 −1
  if (d.kind === 'unit' && activeSite(s, side, 'steelworks') >= 0) c -= 1;
  if (d.kind === 'spell' && activeSite(s, side, 'data_center') >= 0) c -= 1;
  return Math.max(0, c);
}

/** 손 안 카드 한 장의 비용 (사출 공장이 찍어낸 카드는 0) */
export const handCost = (s: GameState, side: Side, c: CardInst): number => (c.free ? 0 : cardCost(s, side, getDef(c.defId)));

/** 건축물을 세우는 데 필요한 점거 턴 (빈터는 1턴 줄어든다) */
export function siteNeed(t: TerrainSlot, d: SiteDef): number {
  return Math.max(0, d.hold - (t.defId === 'vacant_lot' ? 1 : 0));
}

/** 이 땅에 건축물을 세우는 데 필요한 점거 턴. 크레인 거인이 내 칸(그 땅)에 서 있으면 0 */
export function siteNeedFor(s: GameState, side: Side, index: number, d: SiteDef): number {
  if (s.players[side].slots[index]?.defId === 'crane_giant') return 0;
  return siteNeed(s.terrains[index], d);
}

/** 재활용에 쓸 잔해가 있는 땅: 내가 점거한 땅 (2026-12-02 쓰레기 산을 없앰) */
export function debrisSource(s: GameState, side: Side): number {
  let best = -1;
  s.terrains.forEach((t, i) => {
    if (t.debris <= 0) return;
    if (t.controller !== side) return;
    if (best < 0 || t.debris > s.terrains[best].debris) best = i;
  });
  return best;
}

/** 재활용: 고른 빈 칸 땅의 잔해를 모두 쓴다. 되살릴 유닛은 비용이 쓴 잔해 수 이하인 것 중 가장 비싼 것 */
export function recyclePlan(s: GameState, side: Side, slot: number): { lands: number[]; count: number; pick: number } {
  const lands = s.terrains.map((_t, i) => i).filter((i) => s.terrains[i].debris > 0 && i === slot);
  const count = lands.reduce((n, i) => n + s.terrains[i].debris, 0);
  const p = s.players[side];
  let pick = -1;
  p.discard.forEach((c, i) => {
    const d = getDef(c.defId);
    if (d.kind !== 'unit' || d.cost > count) return;
    if (pick < 0 || d.cost > getDef(p.discard[pick].defId).cost) pick = i;
  });
  return { lands, count, pick };
}

/** 업그레이드: 같은 세력의 한 코스트 높은 유닛 */
/** 위 비용 유닛이 없는 유닛에 업그레이드를 쓰면 세대가 오른다 (2026-12-18 만든 사람, 전에는 '차세대': 공격·체력 +1씩 무한히).
 *  세대마다 오르는 것: 2세대 공격·체력 +1, 3세대 체력 +3, 4세대 공격·체력 +1. 4세대가 끝이다.
 *  (같은 날 처음 안: 2세대 공격·방어 +1, 3세대 공격·동전 +1, 3세대가 끝) */
export const GEN_STEPS: readonly { atk: number; hp: number }[] = [
  { atk: 1, hp: 1 },
  { atk: 0, hp: 3 },
  { atk: 1, hp: 1 },
];
export const MAX_ASCEND = GEN_STEPS.length;
/** n번 올랐을 때 더해진 공격·체력 합 (n = UnitInst.ascend) */
export function genBonus(n = 0): { atk: number; hp: number } {
  return GEN_STEPS.slice(0, n).reduce((a, g) => ({ atk: a.atk + g.atk, hp: a.hp + g.hp }), { atk: 0, hp: 0 });
}
/** 세대가 오른 유닛의 이름: 멀티코어 히드라 2G, 3G, 4G (2026-12-18 만든 사람: '2세대'는 자리를 너무 차지해 대문자 G로) */
export const genName = (name: string, n?: number): string => (n ? `${name} ${n + 1}G` : name);
/** 한 세대 오를 때 붙는 말: '공격·체력 +1', '체력 +3' */
export function genStepText(g: { atk: number; hp: number }): string {
  if (g.atk && g.atk === g.hp) return `공격·체력 +${g.atk}`;
  return [g.atk ? `공격 +${g.atk}` : '', g.hp ? `체력 +${g.hp}` : ''].filter(Boolean).join(', ');
}
export function upgradeTarget(u: UnitInst): string | null {
  const d = unitDef(u);
  const pool = CARDS.filter((c): c is UnitDef => c.kind === 'unit' && c.faction === d.faction && c.cost === d.cost + 1);
  pool.sort((a, b) => b.atk + b.def + b.hp - (a.atk + a.def + a.hp));
  return pool[0]?.id ?? null;
}

function newUnit(s: GameState, card: CardInst, owner: Side, token = false): UnitInst {
  // 위장(다른 유닛처럼 보이기)은 지금 쓰는 카드가 없다. 자리만 남겨 둔다
  const disguise: string | undefined = undefined;
  return {
    disguise,
    fought: false,
    uid: card.uid,
    defId: card.defId,
    cardId: card.defId,
    owner,
    dmg: 0,
    // 담금질로 받은 영구 보너스: 공격·체력만 (2026-12-03 만든 사람: 방어 제외)
    bonusHp: card.boost ?? 0,
    bonusAtk: card.boost ?? 0,
    bonusDef: 0,
    boost: card.boost,
    placedTurn: s.turn,
    token: token || card.token,
    ward: 0,
    endured: false,
    swallowed: 0,
    lostHeads: 0,
    stained: false,
    items: [],
    revealed: !disguise,
    streak: 0,
    firstNext: false,
    returned: !!card.returned,
    overclock: 0,
    ...(card.free ? { free: true } : {}),
  };
}

/** 코팅: 이 유닛은 사건의 지평선 말고는 상대 전술의 효과를 받지 않는다. 유닛 하나를 노리는 전술(반품·해킹)은 코팅한 유닛을 건너뛰고 다음 대상으로 간다 (2026-12-14 만든 사람) */
const coated = (u: UnitInst | null | undefined): boolean => !!u && u.items.some((i) => i.defId === 'coating');
/** 코팅이 상대 전술을 튕겨낸다 (2026-12-14 만든 사람: 코팅한 유닛은 사건의 지평선 말고는 상대 전술을 받지 않는다. 튕겨낼 때 코팅될 때와 같은 연출) */
const coatBlock = (ctx: Ctx, ref: UnitRef, name: string) => emit(ctx, { t: 'ability', ref, text: `코팅: ${name} 튕겨냄`, fx: 'coat' });
// 방공호 (시즌 1, 이 땅의 유닛은 전술로 스탯이 깎이지 않는다)는 2026-12-31 밤 시즌에서 뺐다 (세력별 신규 카드 셋으로). 규칙은 그날 저녁의 판(2170653)에 있다
/** 붙어 있던 카드를 매립지·손으로 보낼 때 붙어 있던 표시(turn, owner)를 지운다 */
const plain = (c: CardInst): CardInst => ({ uid: c.uid, defId: c.defId, ...(c.boost ? { boost: c.boost } : {}) });

function discardCard(p: PlayerState, c: CardInst): void {
  // 담금질 보너스는 매립지에서도 남는다 (재활용으로 되살리면 그대로)
  if (!c.token) p.discard.push(c.boost ? { uid: c.uid, defId: c.defId, boost: c.boost } : { uid: c.uid, defId: c.defId });
}

/** 효과로 새로 생긴 카드를 손에 넣는다. 손 안이 가득 차 있으면 덱 맨 위로 가고 false
 *  (2026-12-18 만든 사람: 손에 카드를 만드는 효과의 공통 규칙. 12-17 초신성 폭발에서 넓힘) */
function giveCard(ctx: Ctx, side: Side, c: CardInst): boolean {
  const p = ctx.s.players[side];
  if (p.hand.length < RULES.handCap) {
    p.hand.push(c);
    return true;
  }
  p.deck.unshift(c);
  return false;
}

/** 손으로 보낸다. 손 안이 가득 차 있으면 매립지로 가고 false */
function toHand(ctx: Ctx, side: Side, c: CardInst): boolean {
  const p = ctx.s.players[side];
  if (p.hand.length >= RULES.handCap) {
    discardCard(p, c);
    return false;
  }
  p.hand.push(c);
  return true;
}

// ── 게임 시작 ──
export function createGame(deckIds: [string, string], seed: number, opts: GameOptions = {}): StepResult {
  const s: GameState = {
    rng: seed | 0,
    nextUid: 1,
    turn: 0,
    attacker: 0,
    preparing: 0,
    phase: 'prep',
    winner: null,
    players: [null, null] as unknown as [PlayerState, PlayerState],
    terrains: Array.from({ length: RULES.terrains }, () => ({ defId: 'plain', controller: null, hold: 0, site: null, debris: 0 })),
  };
  for (const side of [0, 1] as Side[]) {
    const deck: CardInst[] = [];
    const list = opts.lists?.[side] ?? null;
    for (const [defId, n] of list ?? getDeck(deckIds[side]).cards) {
      for (let i = 0; i < n; i++) deck.push({ uid: s.nextUid++, defId });
    }
    let bonus: string | null = null;
    if (opts.bonus) {
      bonus = BONUS_POOL[Math.floor(rand(s) * BONUS_POOL.length)];
      deck.push({ uid: s.nextUid++, defId: bonus });
    }
    shuffle(s, deck);
    s.players[side] = {
      deckId: deckIds[side],
      life: RULES.startLife,
      souls: 0,
      deck,
      hand: [],
      discard: [],
      slots: Array.from({ length: RULES.slots }, () => null),
      tactics: Array.from({ length: RULES.tactics }, () => null),
      sitesPlaced: [],
      shuffledTurn: 0,
      returning: [],
      bonus,
      ...(list ? { list: list.map(([id, n]) => [id, n] as [string, number]) } : {}),
    };
  }
  const ctx: Ctx = { s, events: [], frames: [] };

  // 주사위는 첫 공격자를 정할 때만 쓴다. 같으면 다시 굴린다. 운이 있는 쪽은 그 확률로 두 번 굴려 높은 눈을 쓴다
  // (운이 없으면 난수를 더 쓰지 않아, 같은 씨앗이면 예전과 같은 판이 된다)
  const roll = (side: Side): number => {
    const q = opts.diceEdge?.[side] ?? 0;
    return q > 0 && rand(s) < q ? Math.max(die(s), die(s)) : die(s);
  };
  const rolls: [number, number][] = [];
  for (;;) {
    const r: [number, number] = [roll(0), roll(1)];
    rolls.push(r);
    if (r[0] !== r[1]) {
      s.attacker = r[0] > r[1] ? 0 : 1;
      break;
    }
  }
  emit(ctx, { t: 'dice', rolls, attacker: s.attacker });

  for (const side of [0, 1] as Side[]) {
    for (let i = 0; i < RULES.startHand; i++) drawCard(ctx, side, false);
    const open = opts.open?.[side];
    if (open) applyOpen(s, side, open);
    const lend = opts.lend?.[side];
    if (lend) s.players[side].hand.push({ uid: s.nextUid++, defId: lend, token: true, lent: true });
  }
  startTurn(ctx, true);
  return result(ctx);
}

function drawCard(ctx: Ctx, side: Side, announce: boolean): void {
  const p = ctx.s.players[side];
  const c = p.deck.shift();
  if (!c) {
    p.life -= RULES.fatigueDamage;
    emit(ctx, { t: 'fatigue', side, damage: RULES.fatigueDamage, life: p.life });
    return;
  }
  const ok = toHand(ctx, side, c);
  if (announce) emit(ctx, { t: 'draw', side, defId: c.defId, ...(ok ? {} : { burned: true }) });
}

function firstEmpty(p: PlayerState): number {
  return p.slots.findIndex((x, i) => !x && !starAt(p, i));
}
/** 이 칸에 별의 죽음 카드가 있나 (2026-12-06) */
export const starAt = (p: PlayerState, slot: number): boolean => !!p.stars?.some((x) => x.slot === slot);
/** 유닛을 놓을 수 있는 빈 칸인가 */
export const openSlot = (p: PlayerState, slot: number): boolean => !p.slots[slot] && !starAt(p, slot);

/** 효과로 유닛을 빈 칸에 찍어낸다 */
function spawnToken(ctx: Ctx, side: Side, defId: string, slot = -1): boolean {
  const s = ctx.s;
  const p = s.players[side];
  const at = slot >= 0 && openSlot(p, slot) ? slot : firstEmpty(p);
  if (at < 0) return false;
  const u = newUnit(s, { uid: s.nextUid++, defId }, side, true);
  p.slots[at] = u;
  emit(ctx, { t: 'summoned', ref: { side, slot: at }, defId });
  return true;
}

/** 전투가 끝나면 남은 신기루가 모두 사라진다: 쓰러짐이 아니다 (매립지·잔해·쓰러질 때 능력·점거 풀림 없음) */
function clearMirages(ctx: Ctx): void {
  for (const side of [0, 1] as Side[])
    ctx.s.players[side].slots.forEach((u, j) => {
      if (!isMirage(u)) return;
      ctx.s.players[side].slots[j] = null;
      emit(ctx, { t: 'vanish', ref: { side, slot: j }, defId: MIRAGE });
    });
}

function addDebris(ctx: Ctx, index: number, n: number, owner?: Side): void {
  if (n <= 0) return;
  const s = ctx.s;
  // 쓰레기 섬: 모든 땅의 잔해가 이 땅으로 모인다.
  // 양쪽 모두 섬이 있으면 잔해를 낸 쪽(쓰러진 유닛의 주인)의 섬으로 (2026-12-14: 전에는 늘 side 1의 섬으로 갔다)
  let at = index;
  const own = owner !== undefined ? activeSite(s, owner, 'garbage_island') : -1;
  if (own >= 0) at = own;
  else
    for (const side of [0, 1] as Side[]) {
      const isl = activeSite(s, side, 'garbage_island');
      if (isl >= 0) at = isl;
    }
  // 암흑물질 건축물이 선 땅에는 잔해가 쌓이지 않는다 (2026-12-05 만든 사람)
  if (darkSite(s.terrains[at])) return;
  s.terrains[at].debris += n;
  emit(ctx, { t: 'debris', index: at, count: s.terrains[at].debris });
}

/** 백색왜성이 남는 가장 이른 단계 (주계열성). 거성까지 (초거성 아래). 2026-12-17 만든 사람: 원시별은 남기지 않는다 */
export const DWARF_FROM = 3;
/** 백색왜성은 한 종류 (2026-12-17 만든 사람: 4코 2/1/2, 같은 날 2/2/2에서. 지난 판: 원시별 1/1/1, 주계열성 2/1/2, 거성 2/2/2를 따로) */
export const DWARF = 'dm_dwarf';
/** 중력 붕괴를 쓸 수 있는 가장 이른 단계 (2026-12-06 만든 사람) */
export const COLLAPSE_FROM = HALO_LAST - 1; // 중력 붕괴는 거성·초거성에, 쓴 즉시 터진다 (2026-12-16 만든 사람: 거성을 다시 넣으며 거성부터. 그 직전: 주계열성·초거성, 그 전: 초거성에만)

/** 체력 0인 암흑 헤일로 (자라며 체력을 하나도 얻지 못했다) */
export const voidHalo = (_s: GameState, u: UnitInst): boolean => u.cardId === 'dm_halo' && unitDef(u).hp + u.bonusHp <= 0;
/** 신기루 (2026-12-16 만든 사람): 유리 전술 '신기루'가 내 빈 칸마다 일으키는 허상. 1/1/1 (처음엔 0/0/0).
 *  전술과 강화의 영향을 받지 않고, 전투가 끝나면 사라진다. 땅을 점거하지도 막지도 않는다.
 *  그 밖에는 보통 유닛처럼 결투한다: 동전을 던져 반격하고, 피해 = 공격 − 방어 1 (2026-12-16 만든 사람: 결투 없이 공격이 사라지면 사건의 지평선과 다를 바 없다) */
export const MIRAGE = 'mirage_image';
export const isMirage = (u: UnitInst | null | undefined): boolean => !!u && u.cardId === MIRAGE;
/** 땅·점거를 따질 때 서 있는 유닛 (신기루는 허상이라 세지 않는다) */
const standing = (u: UnitInst | null | undefined): boolean => !!u && !isMirage(u);

/** 실험 'heal': 살아남은 헤일로의 깎인 체력을 모두 되찾는다 */
function healHalos(s: GameState): void {
  for (const p of s.players) for (const u of p.slots) if (isHalo(u) && unitHp(s, u) > 0) u.dmg = 0;
}

/** 암흑물질 건축물이 선 땅인가 */
const darkSite = (t: TerrainSlot): boolean => !!t.site && getDef(t.site.defId).faction === '암흑물질';

// ── 암흑 헤일로 (2026-12-05 만든 사람, docs/dark-matter.md) ──
/** 암흑 헤일로인가 (자라며 모습이 바뀌어도 원래 카드는 그대로) */
export const isHalo = (u: UnitInst | null | undefined): u is UnitInst => !!u && u.cardId === 'dm_halo';
/** 헤일로 자신의 공격·방어·체력 (자라며 얻은 것만. 건축물·지형은 넣지 않는다) */
export function haloStats(u: UnitInst): Record<HaloStat, number> {
  const d = unitDef(u);
  return { atk: d.atk + u.bonusAtk, def: d.def + u.bonusDef, hp: d.hp + u.bonusHp };
}
/** 죽음을 정하는 수치: 자라며 얻은 것 */
export function haloDeathStats(_s: GameState, u: UnitInst, _slot: number): Record<HaloStat, number> {
  return haloStats(u);
}
/** 죽는다면 어떤 죽음인가 (2026-12-07 만든 사람: 죽음은 초신성·중성자별 둘. 블랙홀은 궁수자리 A*로만):
 *  방어가 공격보다 높으면 중성자별, 아니면 초신성 (같으면 초신성 — 따로 정하는 경우를 두지 않는다). 체력은 죽음과 상관없다.
 *  (지난 판: 같으면 블랙홀) */
export function haloDeathKind(s: GameState, u: UnitInst, slot: number): StarDeath {
  // 2026-12-17 만든 사람: 언제나 초신성 (궁수자리 A*면 블랙홀)
  if (RULES.darkDeath === 'burst') return (u.stage ?? 0) >= HALO_LAST && activeSite(s, u.owner, 'dm_sgra') >= 0 ? 'hole' : 'nova';
  // 궁수자리 A* (2026-12-06 만든 사람): 초거성 이상의 내 헤일로는 어떻게 죽든 블랙홀 (판 어디서든. 다 자라 죽음은 초거성에서, 중력 붕괴는 거성에서도 일어난다. 거성은 블랙홀이 되지 않는다)
  if ((u.stage ?? 0) >= HALO_LAST && activeSite(s, u.owner, 'dm_sgra') >= 0) return 'hole';
  const st = haloDeathStats(s, u, slot);
  return st.def > st.atk ? 'neutron' : 'nova';
}

/** 헤일로 하나가 한 번 자란다: 무작위 수치에 1~2 (2026-12-05 만든 사람: 1 → 1~2), 안드로메다 땅이면 2.
 *  pick이 있으면 모두 그 수치에 (핵융합). place면 놓을 때의 자람 (RULES.darkPlaceGrow) */
function growHalo(ctx: Ctx, side: Side, slot: number, pick?: HaloStat, place = false): void {
  const s = ctx.s;
  const u = s.players[side].slots[slot];
  if (!isHalo(u) || (u.stage ?? 0) >= HALO_LAST) return;
  const placeAmount = place && RULES.darkPlaceGrow !== 'stage';
  // 베텔게우스 (2026-12-06 만든 사람, 안드로메다와 효과를 바꿈: 부풀어 오른 초거성): 이 땅의 내 헤일로는 자랄 때마다 더 자란다.
  // 2026-12-07 만든 사람: 1 → 2, 놓을 때(중성자별의 새 헤일로도)는 빼고 (턴마다·핵융합)
  const n = (placeAmount ? RULES.darkPlaceN || RULES.darkPlaceMin + Math.floor(rand(s) * (RULES.darkPlaceMax - RULES.darkPlaceMin + 1)) : RULES.darkGrowMin + Math.floor(rand(s) * (RULES.darkGrowMax - RULES.darkGrowMin + 1))) + (!place && siteOn(s, side, 'dm_betelgeuse', slot) ? 2 : 0);
  const ups: HaloStat[] = [];
  for (let k = 0; k < n; k++) {
    const st: HaloStat = pick ?? (['atk', 'def', 'hp'] as HaloStat[])[Math.floor(rand(s) * 3)];
    if (st === 'atk') u.bonusAtk += 1;
    else if (st === 'def') u.bonusDef += 1;
    else u.bonusHp += 1;
    ups.push(st);
  }
  // 놓을 때 'stats'만 단계가 그대로다 (지난 판). 'cloud'면 암흑 헤일로가 바로 분자운이 된다
  if (!(place && RULES.darkPlaceGrow === 'stats')) u.stage = (u.stage ?? 0) + 1;
  u.defId = HALO_STAGES[u.stage ?? 0];
  emit(ctx, { t: 'grow', ref: { side, slot }, defId: u.defId, stats: ups, stage: u.stage ?? 0 });
}

/** 성장 (시즌 1 '별이 지는 밤', 2026-12-31 만든 사람): 턴이 시작될 때마다 무작위 수치 하나가 +1.
 *  헤일로의 성장과 이름은 같지만 다른 유닛이 되지 않고, 누구의 공격 턴이든 턴마다 자란다 */
/** 유닛 하나의 무작위 스탯을 n번 올린다 (성장). 오른 것은 남는다. 운철 검의 지난 방식, 시즌에서 뺀 천체 망원경과 궤도 계산도 이것을 썼다 */
function growStats(ctx: Ctx, side: Side, slot: number, n: number): void {
  const s = ctx.s;
  const u = s.players[side].slots[slot];
  if (!u || n <= 0) return;
  const got: HaloStat[] = [];
  for (let k = 0; k < n; k++) {
    const st = (['atk', 'def', 'hp'] as HaloStat[])[Math.floor(rand(s) * 3)];
    if (st === 'atk') u.bonusAtk += 1;
    else if (st === 'def') u.bonusDef += 1;
    else u.bonusHp += 1;
    (u.growth ??= []).push(st);
    got.push(st);
  }
  emit(ctx, { t: 'grow', ref: { side, slot }, defId: u.defId, stats: got, stage: 0 });
}
/** 유닛 하나의 무작위 스탯 −1 (운철 검). 0보다 큰 스탯 가운데서 고르고, 깎인 것은 남는다. 체력이 0이 되면 쓰러진다(부르는 쪽이 치운다) */
function drainStat(ctx: Ctx, side: Side, slot: number, why: string): void {
  const s = ctx.s;
  const u = s.players[side].slots[slot];
  if (!u || isMirage(u) || unitHp(s, u) <= 0) return;
  const st = unitStats(s, u, slot);
  const opts = [...(st.atk > 0 ? ['atk'] : []), ...(st.def > 0 ? ['def'] : []), 'hp'] as HaloStat[];
  const pick = opts[Math.floor(rand(s) * opts.length)];
  if (pick === 'atk') u.bonusAtk -= 1;
  else if (pick === 'def') u.bonusDef -= 1;
  else u.bonusHp -= 1;
  const KO = { atk: '공격', def: '방어', hp: '체력' } as const;
  emit(ctx, { t: 'ability', ref: { side, slot }, text: `${why}: ${KO[pick]} −1`, mod: pick === 'hp' ? undefined : { [pick]: -1 }, fx: 'curse' });
}
/** 운철 검(이나 그것을 녹인 합금)을 든 유닛인가 */
const hasSword = (u: UnitInst): boolean => u.items.some((it) => itemHas(it.defId, 'meteoric_sword'));

function growUnits(ctx: Ctx): void {
  const s = ctx.s;
  for (const side of [s.attacker, other(s.attacker)] as Side[])
    for (let i = 0; i < RULES.slots; i++) {
      const u = s.players[side].slots[i];
      if (!u || isMirage(u) || unitHp(s, u) <= 0) continue;
      // 매 턴 무작위 스탯 +1을 주는 것마다 한 번씩 (겹친다): 성장 능력, 그리고 운철 검의 지난 방식 'grow'.
      // (천체 망원경 '이 땅의 유닛은 매 턴 무작위 스탯 +1'도 여기 있었다. 2026-12-31 밤 시즌에서 뺐다)
      // 헤일로와 신기루는 성장 능력이 없다 (헤일로는 제 성장이 따로 있다)
      const n = (unitDef(u).grow ? 1 : 0) + (hasSword(u) && RULES.swordMode === 'grow' ? 1 : 0);
      growStats(ctx, side, i, n);
      // 운철 검의 지난 방식 'drainTurn' (2026-12-31 밤. 2027-01-01에 '공격할 때 처음 친 유닛'으로 바뀌었다): 매 턴 마주 본 유닛의 무작위 스탯 −1.
      // 0보다 큰 스탯 가운데 하나가 깎이고 남는다. 체력이 0이 되면 쓰러진다. 강화의 효과라 코팅이 막지 않고, 신기루는 받지 않는다
      if (RULES.swordMode === 'drainTurn' && hasSword(u)) {
        const os = other(side);
        const foe = s.players[os].slots[i];
        if (foe && !isMirage(foe) && unitHp(s, foe) > 0) {
          drainStat(ctx, os, i, '운철 검');
          if (unitHp(s, foe) <= 0) kill(ctx, { side: os, slot: i }, i);
        }
      }
    }
}

/** 이리듐 공룡 (시즌 1, 2026-12-31 만든 사람. 처음 이름은 레진 공룡): 턴이 시작될 때마다 50% 확률로(처음엔 30%) 공룡이 선 칸에 운석이 떨어진다.
 *  공룡 자신과 마주 본 상대 유닛의 체력을 깎는다. 쓰러진 유닛은 바로 치운다 */
function dinoMeteors(ctx: Ctx): void {
  const s = ctx.s;
  for (const side of [s.attacker, other(s.attacker)] as Side[])
    for (let i = 0; i < RULES.slots; i++) {
      const u = s.players[side].slots[i];
      if (!u || u.defId !== 'meteor_dino' || unitHp(s, u) <= 0) continue;
      if (RULES.dinoMode !== 'lane' && RULES.dinoMode !== 'rain') continue;
      if (rand(s) >= RULES.dinoMeteorChance) continue;
      const os = other(side);
      if (RULES.dinoMode === 'rain') {
        const targets = s.players[os].slots.map((x, j) => (x && unitHp(s, x) > 0 ? j : -1)).filter((j) => j >= 0);
        if (!targets.length) continue;
        emit(ctx, { t: 'ability', ref: { side, slot: i }, text: '운석이 떨어진다' });
        emit(ctx, { t: 'blast', kind: 'meteor', side, targets: os });
        for (const j of targets) damage(ctx, null, { side: os, slot: j }, RULES.dinoMeteorDamage, j, 'cut');
        for (const j of targets) {
          const x = s.players[os].slots[j];
          if (x && unitHp(s, x) <= 0) kill(ctx, { side: os, slot: j }, j);
        }
        if (isOver(s)) return;
        continue;
      }
      emit(ctx, { t: 'ability', ref: { side, slot: i }, text: '운석이 떨어진다' });
      emit(ctx, { t: 'blast', kind: 'meteor', side, targets: 'both', ref: { side, slot: i } });
      const foe = s.players[os].slots[i];
      // 카드 문구가 '체력을 2 깎는다'이므로 체력 깎기다 (방어 무시, 깨짐과 피해에 반응하는 능력은 일어나지 않는다. docs/card-text.md)
      if (foe && unitHp(s, foe) > 0) damage(ctx, null, { side: os, slot: i }, RULES.dinoMeteorDamage, i, 'cut');
      if (RULES.dinoMeteorSelf) damage(ctx, null, { side, slot: i }, RULES.dinoMeteorDamage, i, 'cut');
      for (const sd of [os, side] as Side[]) {
        const x = s.players[sd].slots[i];
        if (x && unitHp(s, x) <= 0) kill(ctx, { side: sd, slot: i }, i);
      }
      // 그 땅에 잔해가 1 쌓이던 효과는 없앴다 (2026-12-31 만든 사람)
      if (isOver(s)) return;
    }
}

/** 페이스가 바뀔 때 (한 턴에 두 번: 턴 시작, 방어 쪽으로 넘어갈 때): 지난 페이스의 별의 죽음이 터진다.
 *  grow면 모든 헤일로가 자란다 (2026-12-07: 턴 시작에만). 초거성은 전투를 한 번 치렀으면 죽는다 */
function growHalos(ctx: Ctx, grow = true): void {
  const s = ctx.s;
  // 지난 페이스에 생긴 별의 죽음이 먼저 터진다
  fireStars(ctx);
  if (isOver(s) || !grow) return;
  // 2026-12-07 만든 사람: 헤일로는 주인의 공격 페이스가 시작될 때만 자란다 (내 공격 → 다음 내 공격)
  // 2026-12-07 만든 사람: 헤일로는 2턴에 한 번(주인의 공격 턴이 시작될 때) 자란다. 다 자란 초거성은 전투를 한 번 보낸 뒤 다음 턴에 죽는다 (누구의 턴이든)
  for (const side of [s.attacker, other(s.attacker)] as Side[]) {
    for (let i = 0; i < RULES.slots; i++) {
      const u = s.players[side].slots[i];
      if (!isHalo(u)) continue;
      if ((u.stage ?? 0) >= HALO_LAST) {
        if (u.finalBattle) haloDeath(ctx, side, i);
      } else if (RULES.darkGrowEvery !== 'attack' || side === s.attacker) growHalo(ctx, side, i);
      if (s.phase === 'over') return;
    }
  }
}

/** 헤일로가 다 자라(또는 중력 붕괴로) 죽는다. 공격·방어가 죽음을 정하고, 그 자리에 별의 죽음 카드가 남아 다음 페이스에 터진다
 *  (2026-12-06 만든 사람: '바로 터지면 사람들이 어떤 효과가 일어나는지 알기 어렵다') */
function haloDeath(ctx: Ctx, side: Side, slot: number, now = false): void {
  const s = ctx.s;
  const u = s.players[side].slots[slot];
  if (!isHalo(u)) return;
  const st = haloDeathStats(s, u, slot);
  const kind = haloDeathKind(s, u, slot);
  kill(ctx, { side, slot }, slot, true);
  if (RULES.darkDeath === 'burst') {
    supernova(ctx, side, slot, kind, st, unitDef(u).cost, now);
    return;
  }
  // 다 자라 죽으면 별의 죽음 카드가 남아 다음 턴에 터진다.
  // 중력 붕괴는 바로 터진다 (2026-12-07): 그래도 별의 죽음 카드가 잠깐 나타났다가 터지는 연출은 똑같이 (만든 사람)
  formStar(ctx, side, slot, kind, st, unitDef(u).cost, now);
  if (now) {
    const p = s.players[side];
    const star = p.stars!.pop()!;
    fireStar(ctx, side, star);
    checkGameOver(ctx);
  }
}

/** 블랙홀은 비용 5의 유닛으로 친다 (2026-12-17 만든 사람): 상대 블랙홀이 삼킬 때의 라이프 등 */
export const HOLE_COST = 5;
const holeAt = (p: PlayerState, slot: number): boolean => !!p.stars?.some((x) => x.slot === slot && x.kind === 'hole');
/** 중성자별 (2026-12-17 만든 사람): 초신성이 남긴 작고 단단한 별. 정해진 수치의 유닛 (data/decks/dark.json) */
export const NEUTRON = 'dm_neutron';
/** 초신성 (2026-12-17 만든 사람): 그때의 공격·방어가 박힌 초신성 폭발 전술이 손에 들어오고, 그 칸은 중성자별이 된다.
 *  궁수자리 A*면 중성자별 대신 블랙홀 카드가 남아 다음 턴에 터진다 (중력 붕괴면 바로). 카시오페이아 A마다 폭발의 두 수치 +2 */
function supernova(ctx: Ctx, side: Side, slot: number, kind: StarDeath, st: Record<HaloStat, number>, cost: number, now: boolean): void {
  const s = ctx.s;
  const p = s.players[side];
  const bonus = starBonus(s, side, 'nova');
  const instant = now && RULES.darkCollapse === 'now';
  // 터지는 연출 (별의 죽음 카드는 남지 않는다): 초신성이 터지고 폭발 카드가 손에, 그 칸에는 중성자별 (궁수자리 A*면 블랙홀)
  emit(ctx, { t: 'starDeath', ref: { side, slot }, kind: 'nova', power: st.atk + bonus });
  if (instant) burstEffect(ctx, side, { side, slot }, st.atk + bonus, st.def + bonus);
  else gainBurst(ctx, side, slot, st);
  if (kind === 'hole') {
    formStar(ctx, side, slot, 'hole', st, cost, now);
    if (now) {
      const star = p.stars!.pop()!;
      fireStar(ctx, side, star);
      checkGameOver(ctx);
    }
    return;
  }
  emit(ctx, { t: 'ability', ref: { side, slot }, text: '중성자별이 남는다', fx: 'transform' });
  spawnToken(ctx, side, NEUTRON, slot);
}

/** 초신성 폭발 전술을 얻는다: 그때의 공격·방어(+카시오페이아 A)가 박힌다. 손이 가득하면 덱 맨 위로 (2026-12-17 만든 사람) */
function gainBurst(ctx: Ctx, side: Side, slot: number, st: Record<HaloStat, number>): void {
  const s = ctx.s;
  const bonus = starBonus(s, side, 'nova');
  const card: CardInst = { uid: s.nextUid++, defId: burstId(st.atk + bonus, st.def + bonus), token: true };
  if (giveCard(ctx, side, card)) emit(ctx, { t: 'ability', ref: { side, slot }, text: '초신성: 초신성 폭발이 손에 들어왔다', fx: 'transform' });
  else emit(ctx, { t: 'ability', ref: { side, slot }, text: '초신성: 손 안이 가득 차 초신성 폭발이 덱 맨 위로 갔다', fx: 'transform' });
}

/** 초신성 폭발 (전술, 2026-12-17 만든 사람): 별의 공격만큼 상대 유닛들의 스탯 총량을 줄이고, 방어만큼 내 유닛들의 스탯 총량을 늘린다.
 *  한 점씩 무작위 유닛의 무작위 스탯(공격·방어·체력, 0인 스탯은 빼고)에. 체력이 0이 된 유닛은 전투 전에 쓰러진다.
 *  신기루는 받지 않고, 코팅한 상대 유닛은 튕겨낸다 (다른 전술처럼). (그 전 판: 모든 상대 유닛에 공격만큼 피해) */
function burst(ctx: Ctx, me: Fighter, _opp: Fighter, id: string): void {
  const { dmg, gift } = burstParts(id);
  burstEffect(ctx, me.ref.side, me.ref, dmg, gift);
}
function burstEffect(ctx: Ctx, side: Side, ref: UnitRef, dmg: number, gift: number): void {
  const s = ctx.s;
  const os = other(side);
  emit(ctx, { t: 'ability', ref, text: `초신성 폭발: 상대 스탯 −${dmg}, 내 스탯 +${gift}` });
  if (dmg > 0) {
    const targets: number[] = [];
    s.players[os].slots.forEach((x, j) => {
      if (!x || isMirage(x)) return;
      if (coated(x)) coatBlock(ctx, { side: os, slot: j }, '초신성 폭발');
      else targets.push(j);
    });
    if (targets.length) emit(ctx, { t: 'blast', kind: 'nova', side, targets: os, ref });
    drainStats(ctx, os, dmg, targets);
  }
  giveStats(ctx, side, gift, ['atk', 'def', 'hp'], 'nova');
}

/** 수치 n점을 그 칸들의 유닛에서 한 점씩 무작위로 깎는다 (0인 스탯은 고르지 않는다. 체력은 최대 체력이 준다) */
function drainStats(ctx: Ctx, side: Side, n: number, slots: number[]): void {
  const s = ctx.s;
  const p = s.players[side];
  const got = new Map<number, HaloStat[]>();
  const left = (u: UnitInst, j: number): HaloStat[] => {
    const st = unitStats(s, u, j);
    return [...(st.atk > 0 ? ['atk'] : []), ...(st.def > 0 ? ['def'] : []), ...(unitHp(s, u) > 0 ? ['hp'] : [])] as HaloStat[];
  };
  for (let k = 0; k < n; k++) {
    const can = slots.filter((j) => p.slots[j] && left(p.slots[j]!, j).length);
    if (!can.length) break;
    const j = can[Math.floor(rand(s) * can.length)];
    const u = p.slots[j]!;
    const opts = left(u, j);
    const st = opts[Math.floor(rand(s) * opts.length)];
    if (st === 'atk') u.bonusAtk -= 1;
    else if (st === 'def') u.bonusDef -= 1;
    else u.bonusHp -= 1;
    if (!got.has(j)) got.set(j, []);
    got.get(j)!.push(st);
  }
  for (const [j, sts] of got) emit(ctx, { t: 'grow', ref: { side, slot: j }, defId: p.slots[j]!.defId, stats: sts, stage: p.slots[j]!.stage ?? 0, gift: 'nova', drain: true });
}

/** 수치 n점을 내 필드 유닛들에 한 점씩 무작위로 나눈다 (신기루는 빼고). 화면에는 자람과 갈리게 gift로 */
function giveStats(ctx: Ctx, side: Side, n: number, stats: HaloStat[], gift: 'nova' | 'neutron'): void {
  const s = ctx.s;
  const p = s.players[side];
  const got = new Map<number, HaloStat[]>();
  for (let k = 0; k < n; k++) {
    const mine = p.slots.map((x, j) => (x && !isMirage(x) && unitHp(s, x) > 0 ? j : -1)).filter((j) => j >= 0);
    if (!mine.length) break;
    const j = mine[Math.floor(rand(s) * mine.length)];
    const st: HaloStat = stats[Math.floor(rand(s) * stats.length)];
    if (st === 'atk') p.slots[j]!.bonusAtk += 1;
    else if (st === 'def') p.slots[j]!.bonusDef += 1;
    else p.slots[j]!.bonusHp += 1;
    if (!got.has(j)) got.set(j, []);
    got.get(j)!.push(st);
  }
  for (const [j, sts] of got) emit(ctx, { t: 'grow', ref: { side, slot: j }, defId: p.slots[j]!.defId, stats: sts, stage: p.slots[j]!.stage ?? 0, gift });
}

/** 별의 죽음의 세기: 초신성은 공격, 중성자별은 방어, 블랙홀은 마주 본 상대가 없을 때 치는 값 (죽은 헤일로의 코스트) */
const starPower = (kind: StarDeath, st: Record<HaloStat, number>, cost: number): number =>
  kind === 'nova' ? st.atk : kind === 'neutron' ? st.def : RULES.darkHoleFallback === 'max' ? Math.max(st.atk, st.def, st.hp) : cost;

/** 별의 죽음 카드를 그 칸에 남긴다 */
function formStar(ctx: Ctx, side: Side, slot: number, kind: StarDeath, st: Record<HaloStat, number>, cost: number, now = false): void {
  const p = ctx.s.players[side];
  // 블랙홀의 세기는 마주 본 상대가 없을 때 치는 값: 죽은 헤일로의 코스트 (2026-12-06 만든 사람, 처음엔 가장 높은 수치)
  const power = starPower(kind, st, cost) + starBonus(ctx.s, side, kind);
  (p.stars ??= []).push({ slot, kind, power, st: { ...st } });
  emit(ctx, { t: 'starForm', ref: { side, slot }, kind, power, ...(now ? { now } : {}) });
}

/** 페이스가 바뀔 때 기다리던 별의 죽음이 터진다 (공격 쪽 먼저, 왼쪽 칸부터) */
const isOver = (s: GameState): boolean => s.phase === 'over';
function fireStars(ctx: Ctx): void {
  const s = ctx.s;
  // 터지는 동안 새로 생긴 별의 죽음(궁수자리 A*의 블랙홀 등)은 다음 페이스까지 기다리게 먼저 양쪽 목록을 떼어 둔다
  const sides = [s.attacker, other(s.attacker)] as Side[];
  // 2026-12-17: 목록에서는 하나씩 빼며 터뜨린다 — 먼저 터진 블랙홀이 상대 블랙홀(비용 5의 유닛으로 친다)을 삼키면 그 블랙홀은 터지지 못한다
  const lists = sides.map((side) => [...(s.players[side].stars ?? [])].sort((a, b) => a.slot - b.slot));
  for (let k = 0; k < 2; k++) {
    const side = sides[k];
    for (const star of lists[k]) {
      const p = s.players[side];
      if (!p.stars?.includes(star)) continue;
      p.stars = p.stars.filter((x) => x !== star);
      fireStar(ctx, side, star);
      checkGameOver(ctx);
      if (s.phase === 'over') return;
    }
  }
}

/** 블랙홀이 깎을 라이프: 삼킬 유닛의 비용 (없으면 darkHoleEmpty) */
function holeHit(s: GameState, side: Side, slot: number, fallback: number): number {
  const at = holeTarget(s, side, slot);
  const t = at >= 0 ? s.players[other(side)].slots[at] : null;
  if (t) return RULES.darkHoleHalf ? Math.ceil(unitDef(t).cost / 2) : unitDef(t).cost;
  return RULES.darkHoleEmpty >= 0 ? RULES.darkHoleEmpty : fallback;
}

function fireStar(ctx: Ctx, side: Side, star: PendingStar): void {
  const s = ctx.s;
  const { slot, kind, power } = star;
  const os = other(side);
  const ref = { side, slot };
  // 블랙홀이 적는 세기는 실제로 깎을 라이프 (2026-12-14: 죽은 헤일로의 비용이 적혀 실제 피해와 달랐다)
  const shown = kind === 'hole' ? holeHit(s, side, slot, power) : power;
  emit(ctx, { t: 'starDeath', ref, kind, power: shown, ...(kind === 'hole' ? { target: holeTarget(s, side, slot) } : {}) });
  if (kind === 'nova') {
    // 초신성: 상대 유닛 모두를 자기 공격으로 친다. 보통 피해라 상대 방어만큼 줄어든다 (2026-12-06 만든 사람, 처음엔 방어로 줄지 않았다)
    emit(ctx, { t: 'ability', ref, text: `초신성: 모든 상대 유닛에 ${power}의 피해를 입힌다` });
    emit(ctx, { t: 'blast', kind: 'nova', side, targets: os, ref });
    // 깨짐은 일어나지 않는다 (체력만 깎는다. 2026-12-07 만든 사람: 유리 상대로 너무 셌다 — 초신성 한 번에 유리 필드가 통째로 깨졌다)
    s.players[os].slots.forEach((x, j) => x && damage(ctx, null, { side: os, slot: j }, Math.max(0, power - unitStats(s, x, j).def), j, 'heat'));
    s.players[os].slots.forEach((x, j) => x && unitHp(s, x) <= 0 && kill(ctx, { side: os, slot: j }, j));
  } else if (kind === 'neutron') {
    // 중성자별 (2026-12-06 만든 사람): 그 자리에 새 암흑 헤일로가 생기고(놓을 때처럼 수치가 자란다), 자기 방어만큼의 수치를 내 필드 유닛의 공격이나 방어에 한 점씩 무작위로 나눈다 (새 헤일로도 받는다)
    // 2026-12-07 만든 사람: 새 헤일로를 뺐다. 이제 방어만큼의 수치를 나누기만 한다 (RULES.darkNeutronHalo로 지난 판을 볼 수 있다)
    emit(ctx, { t: 'ability', ref, text: RULES.darkNeutronHalo ? `중성자별: 새 암흑 헤일로가 생기고 공격·방어 ${power}점을 나눈다` : `중성자별: 공격·방어 ${power}점을 내 유닛들에 나눈다` });
    if (RULES.darkNeutronHalo && spawnToken(ctx, side, 'dm_halo', slot) && RULES.darkPlaceGrow) growHalo(ctx, side, slot, undefined, true);
    // 화면에는 유닛마다 오른 수치를 보인다. 자람과 헷갈리지 않게 중성자별 빛으로 (2026-12-07 만든 사람: '페이스마다 자라는 것 같다')
    giveStats(ctx, side, power, ['atk', 'def'], 'neutron');
  } else blackHole(ctx, side, slot, power);
}

/** 블랙홀이 삼킬 상대 칸: 마주 본 칸, 비었으면 가까운 옆칸부터(같은 거리면 왼쪽). 없으면 -1 */
export function holeTarget(s: GameState, side: Side, slot: number): number {
  const op = s.players[other(side)];
  const occ = (j: number) => !!op.slots[j] || holeAt(op, j);
  if (occ(slot)) return slot;
  if (RULES.darkHoleReach !== 'near') return -1;
  for (let d = 1; d < RULES.slots; d++) {
    if (slot - d >= 0 && occ(slot - d)) return slot - d;
    if (slot + d < RULES.slots && occ(slot + d)) return slot + d;
  }
  return -1;
}

/** 시험용: 기다리던 별의 죽음을 지금 터뜨린다 (페이스가 바뀐 것처럼) */
/** 시험용: 유닛 하나에 바로 피해를 준다 (깨짐·버티기 처리까지) */
export function damageNow(state: GameState, to: UnitRef, amount: number): StepResult {
  const s = structuredClone(state);
  const ctx: Ctx = { s, events: [], frames: [] };
  damage(ctx, null, to, amount, to.slot);
  return result(ctx);
}

/** 시나리오의 시작 배치 (초안, 2026-12-31): 판이 열린 직후에 그 쪽의 덱(없으면 손)에서 카드를 찾아 필드에 놓거나 손에 쥐여 준다.
 *  새 카드가 판마다 꼭 보이게 하려는 것. 덱 34장의 구성은 그대로이고, 손은 같은 장 수를 덱 맨 아래로 돌려보내 처음 손 그대로다 */
export interface StageOpen {
  /** 놓인 채 시작하는 유닛: 칸, 카드, 붙여 둘 강화 */
  field?: { slot: number; id: string; item?: string }[];
  /** 처음 손에 꼭 들어 있는 카드 */
  hand?: string[];
}
function applyOpen(s: GameState, side: Side, open: StageOpen): void {
  const p = s.players[side];
  /** 덱에서, 없으면 손에서 그 카드 한 장을 꺼낸다 (손에서 꺼냈으면 덱 맨 위 한 장으로 메운다) */
  const take = (id: string): CardInst | null => {
    let k = p.deck.findIndex((c) => c.defId === id);
    if (k >= 0) return p.deck.splice(k, 1)[0];
    k = p.hand.findIndex((c) => c.defId === id);
    if (k < 0) return null;
    const [c] = p.hand.splice(k, 1);
    const fill = p.deck.shift();
    if (fill) p.hand.push(fill);
    return c;
  };
  for (const f of open.field ?? []) {
    if (p.slots[f.slot]) continue;
    const c = take(f.id);
    if (!c || getDef(c.defId).kind !== 'unit') continue;
    const u = newUnit(s, c, side);
    u.revealed = true;
    p.slots[f.slot] = u;
    const it = f.item ? take(f.item) : null;
    if (it) u.items.push({ ...it, turn: s.turn });
  }
  // 처음 손에 꼭 있어야 할 카드: 모자란 만큼 덱에서 가져오고, 필요 없는 손 카드 한 장을 덱 맨 아래로 돌려보낸다
  const need = open.hand ?? [];
  const count = (ids: string[], id: string) => ids.filter((x) => x === id).length;
  for (const id of new Set(need)) {
    while (count(p.hand.map((c) => c.defId), id) < count(need, id)) {
      const k = p.deck.findIndex((c) => c.defId === id);
      if (k < 0) break;
      const [c] = p.deck.splice(k, 1);
      const j = p.hand.findIndex((h) => !need.includes(h.defId));
      if (j >= 0) p.deck.push(...p.hand.splice(j, 1));
      p.hand.push(c);
    }
  }
}
export function openWith(state: GameState, side: Side, open: StageOpen): GameState {
  const s = structuredClone(state);
  const ctx: Ctx = { s, events: [], frames: [] };
  applyOpen(s, side, open);
  return result(ctx).state;
}

/** 시험용: 유닛 하나를 쓰러뜨린다 (쓰러질 때의 효과를 본다) */
export function killNow(state: GameState, ref: UnitRef): StepResult {
  const s = structuredClone(state);
  const ctx: Ctx = { s, events: [], frames: [] };
  kill(ctx, ref, ref.slot);
  return result(ctx);
}

/** 시험용: 한쪽의 턴 시작 건축물 효과만 돌린다 */
export function upkeepNow(state: GameState, side: Side): StepResult {
  const s = structuredClone(state);
  const ctx: Ctx = { s, events: [], frames: [] };
  siteUpkeep(ctx, side);
  return result(ctx);
}

export function fireStarsNow(state: GameState): StepResult {
  const s = structuredClone(state);
  const ctx: Ctx = { s, events: [], frames: [] };
  fireStars(ctx);
  return result(ctx);
}

/** 블랙홀: 마주 본 상대 유닛을 삼켜 삭제하고(매립지로 가지 않는다) 그 코스트만큼 상대 라이프를 친다.
 *  마주 본 상대가 없으면 죽은 헤일로의 코스트만큼 친다 (2026-12-06 만든 사람) */
function blackHole(ctx: Ctx, side: Side, slot: number, fallback: number): void {
  const s = ctx.s;
  const os = other(side);
  const ref = { side, slot };
  const op = s.players[os];
  const at = holeTarget(s, side, slot);
  const t = at >= 0 ? op.slots[at] : null;
  let hit: number;
  if (!t && at >= 0 && holeAt(op, at)) {
    // 상대 블랙홀(비용 5의 유닛으로 친다)을 삼킨다: 그 블랙홀은 터지지 못하고 사라진다
    hit = HOLE_COST;
    op.stars = (op.stars ?? []).filter((x) => !(x.slot === at && x.kind === 'hole'));
    emit(ctx, { t: 'ability', ref, text: `블랙홀: 상대 블랙홀을 삼키고 상대 라이프 ${hit}` });
    emit(ctx, { t: 'death', ref: { side: os, slot: at }, defId: 'dm_hole', to: 'gone' });
  } else if (t) {
    hit = RULES.darkHoleHalf ? Math.ceil(unitDef(t).cost / 2) : unitDef(t).cost;
    emit(ctx, { t: 'ability', ref, text: `블랙홀: ${unitDef(t).name}을(를) 삼키고 상대 라이프 ${hit}` });
    op.slots[at] = null;
    for (const it of t.items) if (!it.token) s.players[it.owner ?? os].discard.push(plain(it));
    op.exiled = (op.exiled ?? 0) + (t.token ? 0 : 1);
    emit(ctx, { t: 'death', ref: { side: os, slot: at }, defId: t.defId, to: 'gone' });
  } else {
    hit = RULES.darkHoleEmpty >= 0 ? RULES.darkHoleEmpty : fallback;
    emit(ctx, { t: 'ability', ref, text: hit ? `블랙홀: 상대 라이프 ${hit}` : '블랙홀: 삼킬 것이 없다' });
    if (!hit) return;
  }
  op.life -= hit;
  emit(ctx, { t: 'lifeHit', ref, damage: hit, life: op.life });
  // 삼킨 유닛의 비용만큼 내 라이프를 회복한다 (2026-12-17 만든 사람. 삼킨 것이 없으면 없다)
  if (RULES.darkHoleHeal && at >= 0) {
    const me = s.players[side];
    me.life += hit;
    emit(ctx, { t: 'lifeGain', side, ref, amount: hit, life: me.life });
  }
}

/** 리바이어던이 자기가 선 땅(같은 칸)의 잔해를 삼킨다.
 *  2026-12-14 만든 사람: 전에는 모든 땅의 잔해를 삼켜 쓰레기섬이 할 일이 없었다. 쓰레기섬이 한 땅으로 모아 주면 그 땅의 리바이어던이 먹는 짝 */
function swallow(ctx: Ctx, side: Side, slot: number): void {
  const s = ctx.s;
  const u = s.players[side].slots[slot];
  if (!u || u.defId !== 'plastic_leviathan') return;
  const n = s.terrains[slot].debris;
  if (!n) return;
  const from = [slot];
  // 잔해가 리바이어던에게 빨려 드는 연출을 먼저, 그 다음 땅마다 잔해 0 (2026-12-03)
  emit(ctx, { t: 'gather', side, from, to: slot, ref: { side, slot }, count: n });
  for (const i of from) {
    s.terrains[i].debris = 0;
    emit(ctx, { t: 'debris', index: i, count: 0 });
  }
  u.swallowed += n;
  u.bonusHp += 2 * n;
  emit(ctx, { t: 'ability', ref: { side, slot }, text: `잔해 ${n}개를 삼켰다 (체력 +${2 * n})` , fx: 'buff' });
}

function startTurn(ctx: Ctx, first: boolean): void {
  const s = ctx.s;
  s.turn += 1;
  if (!first) s.attacker = other(s.attacker);
  emit(ctx, { t: 'turnStart', turn: s.turn, attacker: s.attacker });
  for (const p of s.players) p.sitesPlaced = [];
  for (const side of [s.attacker, other(s.attacker)]) {
    const p = s.players[side];
    // 비닐하우스: 쓰러졌던 유닛이 손으로 돌아온다 (손 안이 가득 차 있으면 매립지로).
    // 2026-12-03: 전에는 아무 기록 없이 손에 들어와 돌아왔는지 알 수 없었다
    for (const c of p.returning.splice(0)) {
      const ok = toHand(ctx, side, c);
      emit(ctx, { t: 'returned', side, defId: c.defId, index: activeSite(s, side, 'vinyl_greenhouse'), to: ok ? 'hand' : 'discard' });
    }
    // 히드라의 잘린 머리가 다시 자란다
    for (const u of p.slots) if (u) u.lostHeads = 0;
    siteUpkeep(ctx, side);
    // (플라네타륨 '매 턴 이 땅의 잔해 하나를 써서 코스트 +1'이 여기 있었다. 2026-12-31 밤 시즌에서 뺐다)
    p.slots.forEach((u, i) => u && swallow(ctx, side, i));
    // 서버 파수꾼 (2026-12-03 만든 사람): 필드에 살아 있는 동안 매 턴 상대 코스트 −1 (여럿이면 겹친다, 0 아래로는 내려가지 않는다).
    // 전에는 내 코스트 +1을 매 턴 받고 전술이 열릴 때마다 체력 +1이었다 (실리콘은 코스트를 남기는 덱이라 거의 효과가 없었다)
    const os = other(side);
    let extra = 0;
    s.players[os].slots.forEach((u, j) => {
      if (u?.defId !== 'server_sentinel') return;
      extra -= 1;
      emit(ctx, { t: 'ability', ref: { side: os, slot: j }, text: '서버 파수꾼: 상대 코스트 −1' , fx: 'curse' });
    });
    if (RULES.income === 'ramp') {
      const amount = Math.max(0, Math.min(Math.ceil(s.turn / 2), RULES.rampCap) + extra);
      p.souls = Math.min(RULES.soulCap, amount);
      emit(ctx, { t: 'income', side, amount, souls: p.souls });
      continue;
    }
    const amount = Math.max(0, RULES.baseIncome + controlledCount(s, side) + extra);
    p.souls = Math.min(RULES.soulCap, p.souls + amount);
    emit(ctx, { t: 'income', side, amount, souls: p.souls });
  }
  // 첫 턴에는 뽑지 않는다: 처음 손 안 7장 그대로 시작한다 (2026-12-03 만든 사람)
  if (s.turn > 1)
    for (const side of [s.attacker, other(s.attacker)]) {
      drawCard(ctx, side, true);
    }
  if (checkGameOver(ctx)) return;
  // 암흑 헤일로: 턴 시작에 자란다 (2026-12-07 만든 사람. 지난 판은 페이스마다). 기다리던 별의 죽음도 터진다
  growHalos(ctx);
  if (checkGameOver(ctx)) return;
  // 성장 (시즌 1): 헤일로 다음에, 성장을 가진 유닛이 한 번씩 자란다
  growUnits(ctx);
  // 이리듐 공룡 (시즌 1): 운석이 떨어질 수 있다
  dinoMeteors(ctx);
  if (checkGameOver(ctx)) return;
  s.preparing = s.attacker;
  emit(ctx, { t: 'prepTurn', side: s.attacker });
}

/** 턴마다 작동하는 건축물 */
function siteUpkeep(ctx: Ctx, side: Side): void {
  const s = ctx.s;
  // 마천루 골조 (2026-12-02): 세운 뒤 내가 그 땅을 3턴 점거하면 마천루가 된다 (땅을 빼앗기면 처음부터 센다)
  s.terrains.forEach((t, i) => {
    const st = t.site;
    if (!st || st.defId !== 'skyscraper_frame' || st.owner !== side) return;
    // 점거 중단(지키는 유닛 없음)이면 나이가 늘지 않는다 (2026-12-16). 땅을 잃으면 처음부터
    st.age = t.controller === side ? (RULES.land !== 'presence' || t.claim ? (st.age ?? 0) + 1 : st.age ?? 0) : 0;
    if (st.age >= 3) {
      st.defId = 'skyscraper';
      st.age = 0;
      emit(ctx, { t: 'site', index: i, side, defId: 'skyscraper', text: '마천루 골조가 마천루로 올라갔다', fx: 'rise' });
    }
  });
  // 비닐하우스 (2026-12-18 만든 사람: 기존 능력에 더해): 2턴마다 이 땅의 잔해 +1. 세운 뒤 주인의 턴 시작마다 나이를 세어 짝수마다.
  // 잔해는 다른 잔해처럼 쓰레기섬이 있으면 섬으로 간다 (addDebris)
  s.terrains.forEach((t, i) => {
    if (!siteOn(s, side, 'vinyl_greenhouse', i)) return;
    const st = t.site!;
    st.age = (st.age ?? 0) + 1;
    if (st.age % 2) return;
    emit(ctx, { t: 'site', index: i, side, defId: 'vinyl_greenhouse', text: '잔해 1개가 생겼다' });
    addDebris(ctx, i, 1, side);
  });
  // 사출 공장 (2026-12-18 만든 사람: 필드 자리를 차지해 성가시다): 매 턴 비용 0인 아크릴 인형 1장을 손에 넣는다 (손 안이 가득이면 덱 맨 위로).
  // 효과로 생긴 카드라 쓰러지면 손으로 돌아오지 않고 사라진다 (잔해 1). 전에는 공장이 선 땅의 칸에 바로 찍어냈다 (12-14).
  // 공장이 둘이면 (보너스 카드) 저마다 1장
  s.terrains.forEach((_t, fac) => {
    if (!siteOn(s, side, 'injection_factory', fac)) return;
    const ok = giveCard(ctx, side, { uid: s.nextUid++, defId: 'vinyl_doll', token: true, free: true });
    emit(ctx, { t: 'site', index: fac, side, defId: 'injection_factory', text: ok ? '아크릴 인형 1장을 찍어냈다' : '손 안이 가득 차 아크릴 인형이 덱 맨 위로 갔다' });
  });
  // 반도체 공장 (2026-12-18 만든 사람: 매 턴은 세다): 내 공격 턴마다 실리콘의 모든 전술·강화 중 무작위 1장을 손에 넣는다 (종류마다 같은 확률).
  // 12-03부터 매 턴(내 턴과 상대 턴 모두)이었다. 그 전에는 손 안의 왼쪽부터 첫 전술·강화 카드 1장을 복제했다.
  // 만든 카드는 효과로 생긴 카드라 쓰면 매립지로 가지 않고 사라진다
  const fab = activeSite(s, side, 'chip_fab');
  if (fab >= 0 && side === s.attacker) {
    const pool = getDeck('silicon').cards.map(([id]) => id).filter((id) => ['item', 'spell'].includes(getDef(id).kind));
    const id = pool[Math.floor(rand(s) * pool.length)];
    const ok = giveCard(ctx, side, { uid: s.nextUid++, defId: id, token: true });
    emit(ctx, { t: 'site', index: fab, side, defId: 'chip_fab', text: ok ? `${getDef(id).name}을(를) 찍어냈다` : `손 안이 가득 차 ${getDef(id).name}이(가) 덱 맨 위로 갔다` });
  }
  const isl = activeSite(s, side, 'garbage_island');
  if (isl >= 0) {
    let moved = 0;
    const from: number[] = [];
    s.terrains.forEach((t, i) => {
      if (i !== isl && t.debris) {
        moved += t.debris;
        from.push(i);
      }
    });
    if (moved) {
      emit(ctx, { t: 'gather', side, from, to: isl, count: moved });
      for (const i of from) {
        s.terrains[i].debris = 0;
        emit(ctx, { t: 'debris', index: i, count: 0 });
      }
      s.terrains[isl].debris += moved;
      emit(ctx, { t: 'site', index: isl, side, defId: 'garbage_island', text: `잔해 ${moved}개가 모였다` });
      emit(ctx, { t: 'debris', index: isl, count: s.terrains[isl].debris });
    }
  }
}

// ── 행동 검사 ──
/** 할 수 없는 행동이면 이유를, 할 수 있으면 null을 돌려준다 */
export function checkAction(s: GameState, side: Side, a: Action): string | null {
  if (s.phase !== 'prep') return '게임이 끝났다';
  if (s.preparing !== side) return '지금은 상대가 준비할 차례다';
  const p = s.players[side];
  if (a.type === 'ready') return null;
  if (a.type === 'shuffle') {
    if (p.shuffledTurn === s.turn) return '덱 섞기는 한 턴에 한 번이다';
    if (p.deck.length + p.hand.length === 0) return '덱과 손 안의 카드가 모두 비었다';
    if (RULES.shuffleLife && p.life <= RULES.shuffleLife) return '라이프가 모자라 섞을 수 없다';
    return null;
  }
  const card = p.hand.find((c) => c.uid === a.card);
  if (!card) return '손에 없는 카드다';
  const def = getDef(card.defId);
  if (handCost(s, side, card) > p.souls) return '코스트가 모자란다';
  switch (a.type) {
    case 'summon':
      if (def.kind !== 'unit') return '유닛 카드가 아니다';
      if (!(a.slot >= 0 && a.slot < RULES.slots)) return '잘못된 칸';
      if (p.slots[a.slot]) return '빈 칸이 아니다';
      if (starAt(p, a.slot)) return '별이 지는 칸이라 놓을 수 없다';
      return null;
    case 'equip':
      return checkItem(s, side, def, a.slot, a.enemy, a);
    case 'spell': {
      if (def.kind !== 'spell') return '전술 카드가 아니다';
      if (!(a.slot >= 0 && a.slot < RULES.tactics)) return '잘못된 전술 칸';
      if (p.tactics[a.slot]) return '이미 전술 카드가 놓인 칸이다';
      return null;
    }
    case 'terrain': {
      if (def.kind !== 'terrain') return '지형 카드가 아니다';
      const t = s.terrains[a.index];
      if (!t) return '잘못된 땅';
      if (t.controller !== null && t.controller !== side) return '상대가 점거한 땅은 덮어쓸 수 없다';
      if (t.site) return '건축물이 선 땅은 바꿀 수 없다';
      if (t.defId === def.id) return '이미 같은 지형이다';
      return null;
    }
    case 'site': {
      if (def.kind !== 'site') return '건축물 카드가 아니다';
      const t = s.terrains[a.index];
      if (!t) return '잘못된 땅';
      // 크레인 거인 (2026-12-16 만든 사람: 놓는 즉시 건축할 수 있게, 상대 땅에서는 못 세운다): 이 유닛이 선 주인 없는 땅·내 땅에는 점거 턴 없이 바로 세운다
      const crane = s.players[side].slots[a.index]?.defId === 'crane_giant';
      if (crane && t.controller !== null && t.controller !== side) return '상대가 점거한 땅에는 세울 수 없다';
      if (t.controller !== side && !crane) return '내가 점거한 땅에만 세울 수 있다';
      if (t.site) return '이미 건축물이 서 있다';
      const need = siteNeedFor(s, side, a.index, def);
      if (t.hold < need) return `점거 ${need}턴이 필요하다 (지금 ${t.hold}턴)`;
      return null;
    }
  }
}

/** 상대 유닛에 바르는 강화 (착색). 행동의 칸 번호는 상대 칸이다 (2026-12-03 만든 사람: 전체 공격 −1 → 유닛 하나에 바르는 역강화) */
export const ENEMY_ITEMS = new Set<string>(['staining', 'sorting']);
/** 내 유닛에도 상대 유닛에도 쓸 수 있는 강화 (2026-12-03 만든 사람: 오버클럭을 상대에게 붙여 턴 끝에 터뜨린다). 행동의 enemy로 고른다 */
export const BOTH_ITEMS = new Set<string>(['overclock']);
/** 이 강화 행동이 상대 유닛을 노리나 */
export const itemOnEnemy = (id: string, enemy?: boolean): boolean => ENEMY_ITEMS.has(id) || (BOTH_ITEMS.has(id) && !!enemy);

/** 분리수거가 부술 강화: 그 유닛에 주인(상대)이 붙인 강화 중 가장 비싼 것 (상대 유닛에 내가 바른 착색 등은 고르지 않는다) */
export function sortingPick(u: UnitInst, owner: Side): number {
  let k = -1;
  u.items.forEach((it, j) => {
    if ((it.owner ?? owner) !== owner) return;
    if (k < 0 || getDef(it.defId).cost > getDef(u.items[k].defId).cost) k = j;
  });
  return k;
}

/** 강화를 붙일 수 없는 유닛 (카드 문구 '강화를 붙일 수 없다') */
export const NO_ITEMS = new Set(['flak_cannon']);
/** 강화는 유닛 하나에 하나만 붙는다 (2026-12-03 만든 사람). 쓰고 버리는 강화(CONSUMED_ITEMS)는 세지 않는다 */
export const ONE_ITEM = '강화는 유닛 하나에 하나만 붙일 수 있다';

function checkItem(s: GameState, side: Side, def: CardDef, slot: number, enemy?: boolean, a?: Extract<Action, { type: 'equip' }>): string | null {
  if (def.kind !== 'item') return '강화 카드가 아니다';
  if (def.faction === '암흑물질') return checkDark(s, side, def.id, slot, a);
  if (enemy && !ENEMY_ITEMS.has(def.id) && !BOTH_ITEMS.has(def.id)) return '상대 유닛에는 쓸 수 없다';
  if (!(slot >= 0 && slot < RULES.slots)) return '잘못된 칸';
  const p = s.players[side];
  const u = p.slots[slot];
  if (isMirage(enemy ? s.players[other(side)].slots[slot] : u)) return '신기루에는 강화를 쓸 수 없다';
  // 대공포 (시즌 1, 2026-12-31 만든 사람: 강화 불가): 누구의 어떤 강화도 쓸 수 없다. 공격이 두 배가 되는 유닛이라 장비로 올린 공격까지 두 배가 되지 않게
  const aim = enemy ? s.players[other(side)].slots[slot] : u;
  if (aim && NO_ITEMS.has(aim.defId)) return `${unitDef(aim).name}에는 강화를 쓸 수 없다`;
  if (def.id === 'recycling') {
    if (u) return '빈 칸을 골라야 한다';
    // 2026-12-14 퍼징에서 찾음: 별의 죽음 카드가 놓인 칸에도 되살려 유닛이 겹쳤다 (보너스 카드로 암흑물질 덱이 재활용을 들 때)
    if (starAt(p, slot)) return '별이 지는 칸이라 놓을 수 없다';
    const plan = recyclePlan(s, side, slot);
    if (plan.count === 0) return '이 칸 땅에 잔해가 없다';
    if (plan.pick < 0) return `매립지에 비용 ${plan.count} 이하인 내 유닛이 없다`;
    return null;
  }
  // 착색: 강화가 붙지 않은 상대 유닛 하나에 바른다. 분리수거: 상대가 붙인 강화가 있는 상대 유닛 하나에 쓴다
  if (ENEMY_ITEMS.has(def.id)) {
    const t = s.players[other(side)].slots[slot];
    if (!t) return '상대 유닛에만 쓸 수 있다';
    if (def.id === 'sorting') return sortingPick(t, other(side)) < 0 ? '강화가 붙은 상대 유닛에만 쓸 수 있다' : null;
    if (t.items.length) return ONE_ITEM;
    return null;
  }
  // 양쪽에 쓰는 강화(오버클럭)를 상대 유닛에
  if (BOTH_ITEMS.has(def.id) && enemy) {
    const t = s.players[other(side)].slots[slot];
    if (!t) return '유닛에만 쓸 수 있다';
    if (t.items.length) return ONE_ITEM;
    return null;
  }
  if (!u) return '내 유닛에만 쓸 수 있다';
  if (!CONSUMED_ITEMS.has(def.id) && u.items.length) return ONE_ITEM;
  // 보너스 카드로 암흑물질 덱이 받은 업그레이드·복제·재부팅은 헤일로에 쓸 수 없다 (2026-12-14: 백색왜성 모습으로 바뀌었다 되돌아가거나, 체력 0 유닛을 만들거나, 자란 수치를 지웠다)
  if (isHalo(u) && ['upgrade', 'replicate', 'reboot'].includes(def.id)) return '헤일로에는 쓸 수 없다';
  if (def.id === 'upgrade' && !upgradeTarget(u) && (u.ascend ?? 0) >= MAX_ASCEND) return `${genName('', MAX_ASCEND).trim()}보다 더 올릴 수 없다`;
  if (def.id === 'replicate' && unitDef(u).cost > 4) return '비용 4 이하인 유닛에만 쓸 수 있다';
  if (def.id === 'replicate' && firstEmpty(p) < 0) return '필드가 가득 차 복제할 수 없다';
  if (def.id === 'forging' && !u.items.some((i) => (getDef(i.defId) as ItemDef).sub === '장비')) {
    return '장비를 단 유닛에만 쓸 수 있다';
  }
  return null;
}


/** 암흑물질의 바로 쓰는 카드 (2026-12-05 만든 사람: 대상을 직접 고르는 카드는 전술 칸에 두지 않고 강화처럼 쓴다) */
function checkDark(s: GameState, side: Side, id: string, slot: number, a?: Extract<Action, { type: 'equip' }>): string | null {
  if (!(slot >= 0 && slot < RULES.slots)) return '잘못된 칸';
  const u = s.players[side].slots[slot];
  switch (id) {
    case 'dm_transit': {
      if (!u) return '내 유닛에만 쓸 수 있다';
      const to = a?.to;
      if (to === undefined || !(to >= 0 && to < RULES.slots) || to === slot) return '옮길 칸을 골라야 한다';
      if (starAt(s.players[side], to)) return '별이 지는 칸으로는 옮길 수 없다';
      return null;
    }
    case 'dm_convection': {
      if (!isHalo(u)) return '내 헤일로에만 쓸 수 있다';
      const st = haloStats(u);
      return RULES.darkConvFlip && st.atk + st.def + st.hp <= 0 ? '수치가 없는 헤일로에는 쓸 수 없다' : null;
    }
    case 'dm_fusion':
      if (!isHalo(u)) return '내 헤일로에만 쓸 수 있다';
      if ((u.stage ?? 0) >= HALO_LAST) return '초거성에는 쓸 수 없다';
      return null;
    case 'dm_collapse':
      if (!isHalo(u)) return '내 헤일로에만 쓸 수 있다';
      return (u.stage ?? 0) >= COLLAPSE_FROM ? null : '거성이나 초거성인 헤일로에만 쓸 수 있다';
    default:
      return '알 수 없는 카드';
  }
}

/** 암흑물질의 바로 쓰는 카드를 쓴다 */
function useDark(ctx: Ctx, side: Side, card: CardInst, slot: number, a: Extract<Action, { type: 'equip' }>, used: (text: string) => void): void {
  const s = ctx.s;
  const p = s.players[side];
  const u = p.slots[slot]!;
  switch (card.defId) {
    case 'dm_transit': {
      const to = a.to!;
      const there = p.slots[to];
      p.slots[to] = u;
      p.slots[slot] = there;
      emit(ctx, { t: 'moved', side, from: slot, to, swap: !!there });
      used(there ? `${unitDef(u).name}와(과) ${unitDef(there).name}의 자리를 바꿨다` : `${unitDef(u).name}을(를) 옮겼다`);
      return;
    }
    case 'dm_convection': {
      // 대류 (2026-12-06 만든 사람: 처음 효과로 돌아감 + 덤): 별을 뒤섞어 공격·방어·체력을 모두 모아 한 점씩 무작위로 다시 나눈다.
      // 대상의 코스트 − 1(= 단계)만큼 더 얹어 함께 나눈다. (2026-12-05엔 '가장 낮은 수치를 0으로, 그만큼 가장 높은 수치에')
      // 2026-12-07 만든 사람: 덤을 없애고 높낮이를 뒤집는다. 방어가 공격보다 높았으면 공격이 더 높게, 아니면(같아도) 방어가 더 높게.
      // 무작위로 나눈 뒤 어긋나면 공격·방어를 맞바꾼다 (조건을 채우는 나눔 가운데 고르게 뽑는 것과 같다). 같게 나오면 다시 나눈다
      // 2026-12-16 만든 사람: 대류를 쓰면 가끔 체력이 0이 됐다 (모두 공격·방어로 가면 체력 0 헤일로 = 맞는 순간 흩어진다).
      // 체력 1은 늘 남기고, 나머지를 무작위로 나눈다
      const st = haloStats(u);
      const total = st.atk + st.def + st.hp + (RULES.darkConvBonus ? (u.stage ?? 0) : 0);
      const pool = Math.max(0, total - 1);
      const wantAtk = st.def > st.atk;
      const ok = (n: Record<HaloStat, number>) => !RULES.darkConvFlip || (wantAtk ? n.atk > n.def : n.def > n.atk);
      let next: Record<HaloStat, number> = { atk: 0, def: 0, hp: 1 };
      for (let tries = 0; tries < 60; tries++) {
        next = { atk: 0, def: 0, hp: 1 };
        for (let k = 0; k < pool; k++) next[(['atk', 'def', 'hp'] as HaloStat[])[Math.floor(rand(s) * 3)]] += 1;
        if (!ok(next) && next.atk !== next.def) [next.atk, next.def] = [next.def, next.atk];
        if (ok(next)) break;
      }
      if (!ok(next)) next = { atk: wantAtk ? pool : 0, def: wantAtk ? 0 : pool, hp: 1 };
      const d = unitDef(u);
      u.bonusAtk = next.atk - d.atk;
      u.bonusDef = next.def - d.def;
      u.bonusHp = next.hp - d.hp;
      const mx = maxHp(s, u);
      if (u.dmg >= mx) u.dmg = mx - 1;
      used(`공격 ${next.atk} · 방어 ${next.def} · 체력 ${next.hp}`);
      return;
    }
    case 'dm_fusion': {
      // 핵융합 (2026-12-05 만든 사람): 지금 두 번 자란다 (보통 성장과 같이 무작위 수치 1~2, 단계도 넘어간다). 초거성까지 한 번만 남았으면 한 번
      const n = Math.min(RULES.darkFusionN, HALO_LAST - (u.stage ?? 0));
      used(n === 2 ? '두 번 자란다' : n === 1 ? '한 번 자란다' : `${n}번 자란다`);
      for (let k = 0; k < n; k++) growHalo(ctx, side, slot);
      return;
    }
    case 'dm_collapse':
      // 중력 붕괴 (2026-12-17 만든 사람): 고른 거성·초거성이 바로 블랙홀이 된다. 블랙홀은 다음 턴에 삼키고 사라진다 (폭발 전술·중성자별 없음)
      if (RULES.darkCollapse === 'hole') {
        // 2026-12-17 만든 사람: 중력 붕괴로 블랙홀을 만들 때도 초신성 폭발을 얻는다
        used('초신성 폭발을 얻고 블랙홀이 된다');
        const st = haloDeathStats(s, u, slot);
        kill(ctx, { side, slot }, slot, true);
        emit(ctx, { t: 'starDeath', ref: { side, slot }, kind: 'nova', power: st.atk + starBonus(s, side, 'nova') });
        gainBurst(ctx, side, slot, st);
        formStar(ctx, side, slot, 'hole', st, HOLE_COST);
        return;
      }
      // (지난 판, 2026-12-07 만든 사람): 쓴 즉시 터진다 (별의 죽음 카드를 남기지 않는다)
      used('지금 붕괴한다');
      haloDeath(ctx, side, slot, true);
      return;
  }
}

export function applyAction(state: GameState, side: Side, a: Action): StepResult {
  const err = checkAction(state, side, a);
  if (err) throw new Error(err);
  const s = SIM.inPlace ? state : structuredClone(state);
  const ctx: Ctx = { s, events: [], frames: [] };
  const p = s.players[side];

  if (a.type === 'ready') {
    if (s.preparing === s.attacker) {
      // 방어 쪽이 놓을 차례로 넘어간다 (같은 페이스 안): 지난 판(prep·phase)만 여기서도 별이 터지고 헤일로가 자란다
      if (RULES.darkStarEvery === 'prep' || RULES.darkGrowEvery === 'phase') {
        growHalos(ctx, RULES.darkGrowEvery === 'phase');
        if (checkGameOver(ctx)) return result(ctx);
      }
      s.preparing = other(s.attacker);
      emit(ctx, { t: 'prepTurn', side: s.preparing });
    } else {
      resolveBattle(ctx);
      if (!checkGameOver(ctx)) {
        endTurn(ctx);
        if (!checkGameOver(ctx)) startTurn(ctx, false);
      }
    }
    return result(ctx);
  }

  if (a.type === 'shuffle') {
    // 손 안의 카드를 덱 묶음으로 돌려보내 섞고, 라이프를 1 잃은 뒤(2026-12-13 만든 사람. 지난 판: 1장을 매립지로), 손 안의 카드를 무작위로 다시 채운다
    p.shuffledTurn = s.turn;
    // 빌린 카드(시나리오)는 손에 남는다: 섞어도 잃지 않는다 (2027-01-01 만든 사람)
    const kept = p.hand.filter((c) => c.lent);
    const back = p.hand.filter((c) => !c.lent);
    const returned = back.length;
    p.hand = kept;
    p.deck.push(...back);
    shuffle(s, p.deck);
    let burned: CardInst | undefined;
    if (RULES.shuffleLife) p.life -= RULES.shuffleLife;
    else {
      burned = p.deck.shift()!;
      discardCard(p, burned);
    }
    const drawn = Math.min(RULES.shuffleRefill, p.deck.length);
    p.hand.push(...p.deck.splice(0, drawn));
    emit(ctx, { t: 'shuffle', side, burned: burned?.defId ?? null, returned, drawn, ...(RULES.shuffleLife ? { lifeCost: RULES.shuffleLife, life: p.life } : {}) });
    checkGameOver(ctx);
    return result(ctx);
  }

  const idx = p.hand.findIndex((c) => c.uid === a.card);
  const card = p.hand.splice(idx, 1)[0];
  const def = getDef(card.defId);
  p.souls -= handCost(s, side, card);

  switch (a.type) {
    case 'summon': {
      const u = newUnit(s, card, side);
      p.slots[a.slot] = u;
      emit(ctx, { t: 'placed', side, kind: 'unit', target: a.slot, defId: card.defId, shown: u.disguise });
      // 암흑 헤일로는 놓을 때 한 번 자란다: 수치 3에 바로 분자운이 된다 (2026-12-16 만든 사람)
      if (isHalo(u) && RULES.darkPlaceGrow) growHalo(ctx, side, a.slot, undefined, true);
      if (card.defId === 'server_sentinel') emit(ctx, { t: 'ability', ref: { side, slot: a.slot }, text: '필드에 있는 동안 매 턴 상대 코스트 −1' });
      // 콘드룰 인형 (시즌 1): 놓일 때 이 땅에 잔해가 1 쌓인다 (운석 속의 알갱이가 흩어진다). 리바이어던이 아니니 삼키지 않는다
      if (card.defId === 'chondrule_doll') {
        emit(ctx, { t: 'ability', ref: { side, slot: a.slot }, text: '이 땅에 잔해 +1' });
        addDebris(ctx, a.slot, 1, side);
      }
      swallow(ctx, side, a.slot);
      break;
    }
    case 'equip':
      if (def.faction === '암흑물질') {
        const enemy = false;
        emit(ctx, { t: 'placed', side, kind: 'item', target: a.slot, defId: card.defId, ...(enemy ? { enemy } : {}) });
        useDark(ctx, side, card, a.slot, a, (text) => {
          discardCard(p, card);
          emit(ctx, { t: 'used', side, defId: card.defId, target: a.slot, text, ...(enemy ? { enemy } : {}) });
        });
        checkGameOver(ctx);
      } else useItem(ctx, side, card, a.slot, a.enemy);
      break;
    case 'spell': {
      p.tactics[a.slot] = { ...card, turn: s.turn };
      emit(ctx, { t: 'placed', side, kind: 'spell', target: a.slot, defId: card.defId });
      break;
    }
    case 'terrain':
      s.terrains[a.index].defId = card.defId;
      discardCard(p, card);
      emit(ctx, { t: 'placed', side, kind: 'terrain', target: a.index, defId: card.defId });
      break;
    case 'site': {
      const t = s.terrains[a.index];
      t.site = { defId: card.defId, owner: side };
      p.sitesPlaced.push(a.index);
      emit(ctx, { t: 'placed', side, kind: 'site', target: a.index, defId: card.defId });
      if (darkSite(t) && t.debris > 0) {
        t.debris = 0;
        emit(ctx, { t: 'debris', index: a.index, count: 0 });
      }
      break;
    }
  }
  // 체력이 바닥난 유닛 정리 (2026-12-14 퍼징에서 찾음: 성간 이동으로 체력을 주던 땅(마천루 골조·온실)을 떠나
  // 체력이 0 이하가 된 유닛이 필드에 남아, 피해를 받지 않는 채 전투에 나갔다)
  for (const sd of [0, 1] as Side[]) {
    s.players[sd].slots.forEach((u, i) => {
      if (u && unitHp(s, u) <= 0) kill(ctx, { side: sd, slot: i }, i);
    });
  }
  if (checkGameOver(ctx)) return result(ctx);
  return result(ctx);
}

/** 강화 카드: 붙여 두는 것(장비·연마 등)과 쓰고 버리는 것(업그레이드·복제·재활용 등) */
function useItem(ctx: Ctx, side: Side, card: CardInst, slot: number, enemyFlag?: boolean): void {
  const s = ctx.s;
  const p = s.players[side];
  const u = p.slots[slot];
  const enemy = itemOnEnemy(card.defId, enemyFlag);
  emit(ctx, { t: 'placed', side, kind: 'item', target: slot, defId: card.defId, ...(enemy ? { enemy } : {}) });
  const used = (text: string) => {
    discardCard(p, card);
    emit(ctx, { t: 'used', side, defId: card.defId, target: slot, text, ...(enemy ? { enemy } : {}) });
  };
  switch (card.defId) {
    case 'recycling': {
      // 재활용: 그 칸 땅의 잔해를 모두 쓰고, 비용이 쓴 잔해 수 이하인 가장 비싼 내 유닛을 되살린다
      const plan = recyclePlan(s, side, slot);
      for (const i of plan.lands) {
        s.terrains[i].debris = 0;
        emit(ctx, { t: 'debris', index: i, count: 0 });
      }
      const back = p.discard.splice(plan.pick, 1)[0];
      p.slots[slot] = newUnit(s, back, side);
      p.slots[slot]!.revealed = true;
      used(`잔해 ${plan.count}개를 모두 써서 ${getDef(back.defId).name}을(를) 되살렸다`);
      emit(ctx, { t: 'summoned', ref: { side, slot }, defId: back.defId });
      return;
    }
    case 'reboot': {
      // 재부팅 (강화): 이 유닛을 처음 상태로. 입은 피해, 오르거나 깎인 능력치(대장장이 기사의 체력, 성형 등),
      // 연승으로 쌓인 공격, 잘린 머리가 모두 사라진다 (2026-12-02 만든 사람: 오른 것도 되돌린다).
      // 붙여 둔 강화 카드(장비, 한 턴 강화인 오버클럭 등), 담금질(카드에 새긴 보너스), 업그레이드로 바뀐 유닛은 그대로
      const amt = u!.dmg;
      u!.dmg = 0;
      u!.overclock = 0;
      u!.lostHeads = 0;
      u!.streak = 0;
      // 담금질 보너스(카드에 새긴 것)와 업그레이드로 오른 세대의 보너스는 남긴다 (2026-12-03 고침: 전에는 이것까지 지웠다)
      const gen = genBonus(u!.ascend);
      u!.bonusAtk = (u!.boost ?? 0) + gen.atk;
      u!.bonusDef = 0;
      u!.bonusHp = (u!.boost ?? 0) + gen.hp;
      used('처음 상태로 되돌렸다');
      if (amt > 0) emit(ctx, { t: 'heal', ref: { side, slot }, amount: amt, hp: unitHp(s, u!) });
      return;
    }
    case 'replicate': {
      const at = firstEmpty(p);
      used(`${unitDef(u!).name}을(를) 하나 더 만들었다`);
      spawnToken(ctx, side, u!.defId, at);
      return;
    }
    case 'upgrade': {
      // 업그레이드: 비용이 1 높은 같은 세력 유닛으로. 위가 없으면(멀티코어 히드라 같은 8코스트) 세대가 오른다 (GEN_STEPS)
      const to = upgradeTarget(u!);
      if (to) transform(s, u!, to);
      else {
        const step = GEN_STEPS[u!.ascend ?? 0];
        u!.ascend = (u!.ascend ?? 0) + 1;
        u!.bonusAtk += step.atk;
        u!.bonusHp += step.hp;
      }
      used(to ? `${getDef(to).name}(으)로 바뀌었다` : `${genName(unitDef(u!).name, u!.ascend)}가 되었다 (${genStepText(GEN_STEPS[u!.ascend! - 1])})`);
      return;
    }
    case 'molding': {
      // 성형: 공격과 지금 체력을 맞바꾼다
      const atk = unitDef(u!).atk + u!.bonusAtk;
      const hp = unitHp(s, u!);
      const newHp = Math.max(1, atk);
      u!.bonusAtk += hp - atk;
      let mx = maxHp(s, u!);
      if (newHp > mx) {
        u!.bonusHp += newHp - mx;
        mx = newHp;
      }
      u!.dmg = mx - newHp;
      used(`공격과 체력을 맞바꿨다 (공격 ${hp}, 체력 ${newHp})`);
      return;
    }
    case 'sorting': {
      // 분리수거 (2026-12-03 만든 사람: 전술에서 강화로, 상대 유닛을 직접 고른다): 고른 상대 유닛에 붙은 강화를 부수고
      // 그 칸의 땅에 부순 강화의 비용만큼 잔해가 쌓인다. 쓰고 버린다
      const os = other(side);
      const t = s.players[os].slots[slot]!;
      const k = sortingPick(t, os);
      const [it] = t.items.splice(k, 1);
      if (!it.token) s.players[it.owner ?? os].discard.push(plain(it));
      const cost = getDef(it.defId).cost;
      used(`상대 ${getDef(t.defId).name}의 ${getDef(it.defId).name}을(를) 부수고 잔해 ${cost}`);
      addDebris(ctx, slot, cost);
      // 체력을 올려 주던 강화가 빠져 체력이 0 이하가 되면 쓰러진다
      if (unitHp(s, t) <= 0) kill(ctx, { side: os, slot }, slot);
      return;
    }
    case 'overclock': {
      // 오버클럭 (2026-12-03 만든 사람): 한 턴 강화. 내 유닛이나 상대 유닛에 붙인다. 이번 턴 공격 +3(붙어 있는 동안),
      // 턴이 끝나면 체력 −2 하고 떨어져 붙인 사람의 매립지로 (endTurn). 강화라 이미 강화가 붙은 유닛에는 못 붙인다
      const ts = enemy ? other(side) : side;
      const t = s.players[ts].slots[slot]!;
      t.items.push({ ...card, turn: s.turn, owner: side });
      emit(ctx, { t: 'ability', ref: { side: ts, slot }, text: '오버클럭: 이번 턴 공격 +3, 턴이 끝나면 체력 −2' , fx: 'buff' });
      return;
    }
    case 'staining': {
      // 착색 (2026-12-03 만든 사람): 상대 유닛 하나에 바르는 역강화. 붙어 있는 동안 공격 −1이고,
      // 강화는 유닛 하나에 하나뿐이라 그 유닛은 다른 강화를 붙이지 못한다. 쓰러지면 착색은 바른 사람의 매립지로
      const t = s.players[other(side)].slots[slot]!;
      t.items.push({ ...card, turn: s.turn, owner: side });
      emit(ctx, { t: 'ability', ref: { side: other(side), slot }, text: '착색: 공격 −1' , fx: 'curse' });
      return;
    }
    default:
      u!.items.push({ ...card, turn: s.turn });
  }
}

function transform(s: GameState, u: UnitInst, to: string): void {
  u.defId = to;
  const mx = maxHp(s, u);
  if (u.dmg >= mx) u.dmg = mx - 1;
}

// ── 전투 ──
interface Fighter {
  ref: UnitRef;
  u: UnitInst;
  buff: Stats;
  /** 포장: 이 결투 동안 능력이 봉인된다 */
  sealed: boolean;
  /** 받지 않을 첫 피해의 수 */
  block: number;
  reflect: boolean;
  headsPlus: number;
  headsMinus: number;
  strikes: number;
  /** 연산 가속: 이번 결투에서 동전이 모두 앞면 */
  allHeads?: boolean;
}

type DuelResult = 'att' | 'dfd' | 'both' | 'none';

function resolveBattle(ctx: Ctx): void {
  const s = ctx.s;
  const att = s.attacker;
  const b: Battle = {
    glare: [false, false],
    glareCut: {},
    sim: [0, 0],
    mending: [0, 0],
    again: null,
    weaken: [0, 0],
    died: [false, false],
    halved: [],
    over: false,
    block: [0, 0],
    reflect: [0, 0],
    heads: [0, 0],
    seal: [0, 0],
    micro: [false, false],
    halt: false,
    oneHead: [false, false],
  };
  ctx.b = b;
  emit(ctx, { t: 'battleStart' });
  // 전술 카드는 전투가 시작되기 전에 모두 열린다 (2026-12-03 만든 사람). 전술로 쓰러진 유닛은 짝을 짓기 전에 치운다
  openAllTactics(ctx);
  // 페트병 궁수 '저격' (2026-12-15 만든 사람: 방어하는 턴에만): 전투가 시작될 때 체력이 가장 낮은 상대 유닛의 체력을 1 깎는다 (사건의 지평선이면 쏘지 않는다)
  if (RULES.petBottleSnipe && !b.halt)
    for (const side of [att, other(att)] as Side[])
      s.players[side].slots.forEach((x, j) => {
        if (!x || x.defId !== 'pet_bottle_archer' || unitHp(s, x) <= 0) return;
        if ((RULES.petBottleSnipeWhen === 'defense' && side === att) || (RULES.petBottleSnipeWhen === 'attack' && side !== att)) return;
        const os = other(side);
        let k = -1;
        s.players[os].slots.forEach((y, m) => {
          // 체력이 가장 낮은 상대 (기본) 또는 가장 높은 상대 ('high')
          const better = (a: number, b: number) => (RULES.petBottleSnipe === 'high' ? a > b : a < b);
          if (y && unitHp(s, y) > 0 && (k < 0 || better(unitHp(s, y), unitHp(s, s.players[os].slots[k]!)))) k = m;
        });
        if (k < 0) return;
        emit(ctx, { t: 'ability', ref: { side, slot: j }, text: '저격', fx: 'curse' });
        damage(ctx, { side, slot: j }, { side: os, slot: k }, 1, k, 'cut');
      });
  // 대공포 (시즌 1) 'cut' · 'barrage': 전투가 시작될 때 비행 유닛의 체력을 깎는다 (능력이라 코팅과 방공호가 막지 않는다. 사건의 지평선이면 쏘지 않는다)
  if ((RULES.flakMode === 'cut' || RULES.flakMode === 'barrage') && !b.halt)
    for (const side of [att, other(att)] as Side[])
      s.players[side].slots.forEach((x, j) => {
        if (!x || x.defId !== 'flak_cannon' || unitHp(s, x) <= 0) return;
        const os = other(side);
        const targets = (RULES.flakMode === 'cut' ? [j] : s.players[os].slots.map((_, m) => m)).filter((m) => {
          const y = s.players[os].slots[m];
          return !!y && unitHp(s, y) > 0 && unitDef(y).flying;
        });
        if (!targets.length) return;
        emit(ctx, { t: 'ability', ref: { side, slot: j }, text: '대공', fx: 'curse' });
        // 여럿을 한꺼번에 맞히면 화면이 한 묶음으로 보이게 (필드 전체 타격과 같은 길)
        if (targets.length > 1) emit(ctx, { t: 'blast', kind: 'flak', side, targets: os, ref: { side, slot: j } });
        for (const m of targets) damage(ctx, { side, slot: j }, { side: os, slot: m }, RULES.flakMode === 'cut' ? RULES.flakCut : RULES.flakBarrage, m, 'cut');
      });
  for (const side of [0, 1] as Side[])
    s.players[side].slots.forEach((x, j) => {
      if (x && unitHp(s, x) <= 0) kill(ctx, { side, slot: j }, j);
    });
  if (checkGameOver(ctx)) {
    b.over = true;
    clearMirages(ctx);
    emit(ctx, { t: 'battleEnd' });
    return;
  }


  // 싸우는 차례 (2026-12-16 만든 사람: 마주 보는 유닛끼리 왼쪽부터 먼저 싸우는 게 원칙. 마주 보는 유닛이 없는 유닛은
  // 마주 보는 짝이 모두 싸운 뒤에 상대의 가장 왼쪽 유닛을 친다). 전엔 칸 번호대로 한 번씩이라, 마주 보는 상대가 없는
  // 왼쪽 유닛이 오른쪽 짝보다 먼저 맨 왼쪽 유닛을 쳤다.
  // 1) 마주 보는 짝: 왼쪽부터. 차례가 왔을 때 마주 본 상대가 이미 쓰러졌으면(관통 등) 2)로 넘어간다
  // 2) 남은 유닛: 왼쪽부터 상대의 가장 왼쪽 유닛, 상대 필드가 비었으면 라이프
  const faces = (i: number) => {
    const x = s.players[other(att)].slots[i];
    return !!x && x.frozen !== s.turn && !(RULES.darkHaloGhost && voidHalo(s, x));
  };
  const round = () => {
    const acted = new Set<number>();
    for (const pass of [1, 2])
      for (let i = 0; i < RULES.slots && !b.over; i++) {
        const u = s.players[att].slots[i];
        if (!u || acted.has(u.uid)) continue;
        if (pass === 1 && !faces(i)) continue;
        acted.add(u.uid);
        attackWith(ctx, i);
      }
  };
  round();
  clearMirages(ctx);
  // 총동원: 전투가 끝나면 살아남은 유닛끼리 한 번 더 (공격·방어는 그대로, 한 턴에 한 번)
  if (b.again && !b.over) {
    const p0 = s.players[b.again.side];
    const ref = p0.slots[b.again.slot] ? b.again : { side: b.again.side, slot: Math.max(0, p0.slots.findIndex(Boolean)) };
    emit(ctx, { t: 'ability', ref, text: '총동원: 살아남은 유닛끼리 한 번 더 싸운다' });
    b.again = null;
    round();
  }
  if (RULES.darkVariant === 'heal') healHalos(s);
  // 초거성(마지막 모습)은 이 전투를 치렀다: 다음에 자랄 차례(다음 턴 시작)에 죽는다 (싸우지 않았어도 전투 한 번을 보낸 것으로 본다)
  for (const p of s.players) for (const u of p.slots) if (isHalo(u) && (u.stage ?? 0) >= HALO_LAST) u.finalBattle = true;
  emit(ctx, { t: 'battleEnd' });
}

/** 공격 쪽 유닛 하나의 행동: 마주 본 적 → 없으면 가장 왼쪽 적 → 적이 없으면 라이프 */
function attackWith(ctx: Ctx, i: number): void {
  const s = ctx.s;
  const b = ctx.b!;
  const att = s.attacker;
  const dfd = other(att);
  // 사건의 지평선: 이번 턴에는 아무 유닛도 행동하지 못한다
  if (b.halt) return;
  for (let n = 0; n < RULES.slots + 1 && !b.over; n++) {
    const u = s.players[att].slots[i];
    if (!u || u.frozen === s.turn) return;
    const opp = s.players[dfd].slots;
    const live = (x: UnitInst | null) => !!x && x.frozen !== s.turn;
    const blocks = (x: UnitInst | null) => live(x) && !(RULES.darkHaloGhost && voidHalo(s, x!));
    const target = opp[i] && !live(opp[i]) ? -1 : blocks(opp[i]) ? i : opp.findIndex(blocks);
    if (target < 0) {
      const dmg = Math.max(0, unitStats(s, u, i).atk - (coated(u) ? 0 : b.weaken[att]));
      const p = s.players[dfd];
      p.life -= dmg;
      if (!u.revealed) {
        u.revealed = true;
        emit(ctx, { t: 'reveal', ref: { side: att, slot: i }, defId: u.defId });
      }
      emit(ctx, { t: 'lifeHit', ref: { side: att, slot: i }, damage: dmg, life: p.life });
      if (RULES.land === 'duel') capture(ctx, i, att);
      if (checkGameOver(ctx)) b.over = true;
      return;
    }
    const dUid = s.players[dfd].slots[target]?.uid;
    duel(ctx, { side: att, slot: i }, { side: dfd, slot: target }, target);
    afterDuel(ctx, [
      { side: att, slot: i, uid: u.uid },
      { side: dfd, slot: target, uid: dUid },
    ]);
    if (checkGameOver(ctx)) {
      b.over = true;
      return;
    }
    // 결투에서 이기고 다음 상대와 이어 싸우는 유닛은 지금 없다 (옛 강철 타이탄, 2026-12-02에 없앰)
    return;
  }
}

/** 결투가 끝난 뒤: 칩 버그는 살아남았으면 상대 덱 맨 위 카드 1장을 소멸시킨다 (매립지로 가지 않는 영구 삭제) */
function afterDuel(ctx: Ctx, fighters: { side: Side; slot: number; uid: number | undefined }[]): void {
  const s = ctx.s;
  if (RULES.darkVariant === 'heal') healHalos(s);
  for (const f of fighters) {
    const u = s.players[f.side].slots[f.slot];
    if (!u || u.uid !== f.uid || unitHp(s, u) <= 0 || u.defId !== 'chip_bug') continue;
    const op = s.players[other(f.side)];
    const c = op.deck.shift();
    if (!c) continue;
    op.exiled = (op.exiled ?? 0) + 1;
    emit(ctx, { t: 'ability', ref: { side: f.side, slot: f.slot }, text: `상대 덱 맨 위 ${getDef(c.defId).name}을(를) 소멸시켰다` });
    emit(ctx, { t: 'exile', side: other(f.side), defId: c.defId });
  }
}

function capture(ctx: Ctx, index: number, side: Side): void {
  const t = ctx.s.terrains[index];
  if (t.controller === side) return;
  t.controller = side;
  t.hold = 0;
  emit(ctx, { t: 'capture', index, side });
}

/** 자리 잡기가 풀린다 (RULES.land 'presence'). 점거하고 있었으면 주인 없는 땅이 된다. 바로 다음 턴부터 다시 센다 */
function releaseLand(ctx: Ctx, index: number, why: 'death' | 'left' | 'enemy' = 'left'): void {
  const t = ctx.s.terrains[index];
  t.claim = null;
  t.free = ctx.s.turn + 1;
  if (t.controller === null) return;
  const side = t.controller;
  t.controller = null;
  t.hold = 0;
  emit(ctx, { t: 'release', index, side, why });
}

/** 땅마다 자리 잡은 유닛을 맞춘다 (행동마다, 턴 끝에). 떠난 유닛의 자리는 풀고, 빈 자리는 먼저 와 있던 유닛이 잡는다.
 *  먼저 = 놓인 턴이 이른 유닛, 같으면 공격 쪽 (한 턴 안에서 공격 쪽이 먼저 놓는다. 놓는 행동마다 맞추므로 보통은 놓은 순서 그대로).
 *  RULES.landKeep: 점거한 유닛이 떠나도 맞은편에 상대 유닛이 없으면 주인은 그대로 (주인만 남은 땅). 그 땅에 주인 쪽 유닛이 서면 이어 점거하고,
 *  상대 유닛이 들어서면 풀린다 */
function updateClaims(ctx: Ctx): void {
  if (RULES.land !== 'presence') return;
  const s = ctx.s;
  s.terrains.forEach((t, i) => {
    if (t.claim) {
      const u = s.players[t.claim.side].slots[i];
      if (u && u.uid === t.claim.uid) return;
      if (RULES.landKeep && t.controller === t.claim.side && !s.players[other(t.claim.side)].slots[i]) t.claim = null;
      else releaseLand(ctx, i);
    }
    if (t.controller !== null) {
      const own = s.players[t.controller].slots[i];
      if (own) {
        // 주인만 남은 땅에 주인 쪽 유닛이 섰다: 이어 점거 (점거 턴 그대로)
        t.claim = { side: t.controller, uid: own.uid, since: s.turn };
        return;
      }
      if (!s.players[other(t.controller)].slots[i]) return;
      // 비어 있던 내 땅에 상대가 들어섰다: 풀리고, 상대는 다음 턴부터 센다
      releaseLand(ctx, i, 'enemy');
    }
    const sides = ([s.attacker, other(s.attacker)] as Side[]).filter((sd) => s.players[sd].slots[i]);
    if (!sides.length) return;
    sides.sort((a, b) => s.players[a].slots[i]!.placedTurn - s.players[b].slots[i]!.placedTurn);
    const sd = sides[0];
    t.claim = { side: sd, uid: s.players[sd].slots[i]!.uid, since: Math.max(s.turn, t.free ?? 0) };
  });
}

/** 턴 끝: 자리 잡은 유닛이 이번 턴을 버텼으면 다음 턴부터 점거 (2턴째부터) */
function settleClaims(ctx: Ctx): void {
  if (RULES.land !== 'presence') return;
  updateClaims(ctx);
  ctx.s.terrains.forEach((t, i) => {
    if (t.claim && t.claim.since <= ctx.s.turn && t.controller !== t.claim.side) capture(ctx, i, t.claim.side);
  });
}

function duel(ctx: Ctx, aRef: UnitRef, dRef: UnitRef, ti: number): DuelResult {
  const temp: UnitInst[] = [];
  ctx.tempHp = temp;
  try {
    return duelBody(ctx, aRef, dRef, ti);
  } finally {
    ctx.tempHp = undefined;
    // 결투에서만 받은 체력을 거둔다. 살아 있던 유닛은 그 때문에 쓰러지지 않는다 (남은 체력 1 아래로 내려가지 않는다)
    for (const u of temp) {
      const alive = slotOf(ctx.s, u) >= 0 && unitHp(ctx.s, u) > 0;
      u.bonusHp -= 1;
      if (alive) u.dmg = Math.max(0, Math.min(u.dmg, maxHp(ctx.s, u) - 1));
    }
  }
}

function duelBody(ctx: Ctx, aRef: UnitRef, dRef: UnitRef, ti: number): DuelResult {
  const s = ctx.s;
  const b = ctx.b!;
  emit(ctx, { t: 'duelStart', index: ti, terrain: s.terrains[ti].defId, att: aRef, dfd: dRef });

  const mk = (ref: UnitRef): Fighter => ({
    ref,
    u: s.players[ref.side].slots[ref.slot]!,
    // 착색: 이번 전투에서 이 쪽 유닛 모두 공격 −n (코팅한 유닛은 받지 않는다)
    buff: { atk: coated(s.players[ref.side].slots[ref.slot]) ? 0 : -(ctx.b?.weaken[ref.side] ?? 0), def: 0, coins: 0 },
    sealed: false,
    block: 0,
    reflect: false,
    headsPlus: 0,
    headsMinus: 0,
    strikes: 0,
  });
  const A = mk(aRef);
  const D = mk(dRef);
  const pairs: [Fighter, Fighter][] = [
    [A, D],
    [D, A],
  ]; // 같은 순간의 효과는 공격 쪽 먼저
  const stats = (f: Fighter) => unitStats(s, f.u, ti, { sealed: f.sealed, buff: f.buff });
  const present = (f: Fighter) => s.players[f.ref.side].slots[f.ref.slot]?.uid === f.u.uid;
  const dead = (f: Fighter) => present(f) && unitHp(s, f.u) <= 0;

  // 숨어 있던 유닛(투명·위장)은 결투에 나서며 정체를 드러낸다
  for (const [me] of pairs) {
    if (!me.u.revealed) {
      me.u.revealed = true;
      me.u.disguise = undefined;
      emit(ctx, { t: 'reveal', ref: me.ref, defId: me.u.defId });
    }
  }
  A.u.fought = true;
  D.u.fought = true;
  // 전망대 (2026-12-02): 내가 방어하는 결투에서 상대(공격 쪽) 유닛은 동전 −1. 대성당 창은 없앴다
  // 2026-12-15 만든 사람: 전망대가 선 땅에서 방어할 때만 (전에는 어느 땅이든)
  if (siteOn(s, D.ref.side, 'observatory', ti)) {
    A.buff.coins -= 1;
    emit(ctx, { t: 'ability', ref: D.ref, text: '전망대: 상대 동전 −1' , fx: 'curse' });
  }

  // 전투 전에 연 전술이 남긴 것: 포장(봉인), 미세플라스틱(이 땅의 잔해마다 방어 −1)
  for (const [me] of pairs) {
    const sd = me.ref.side;
    if (isMirage(me.u)) continue;
    if (b.seal[sd] > 0) {
      b.seal[sd]--;
      me.sealed = true;
      emit(ctx, { t: 'ability', ref: me.ref, text: '포장: 이번 결투에서 능력이 봉인된다' });
    }
    if (b.micro[other(sd)] && s.terrains[ti].debris > 0) {
      if (coated(me.u)) coatBlock(ctx, me.ref, '미세플라스틱');
      else {
        me.buff.def -= s.terrains[ti].debris;
        emit(ctx, { t: 'ability', ref: me.ref, text: `미세플라스틱: 잔해 ${s.terrains[ti].debris}개, 방어 −${s.terrains[ti].debris}`, mod: { def: -s.terrains[ti].debris } , fx: 'curse' });
      }
    }
  }

  // 결투가 시작될 때의 능력
  for (const [me, opp] of pairs) {
    if (me.sealed || !present(me) || !present(opp)) continue;
    switch (me.u.defId) {
      // 대공포 (시즌 1): 비행 유닛과 결투할 때 공격이 두 배 (장비와 건축물로 오른 공격까지)
      case 'flak_cannon': {
        if (RULES.flakMode !== 'double' || !unitDef(opp.u).flying) break;
        const up = Math.max(0, stats(me).atk);
        if (up > 0) {
          me.buff.atk += up;
          emit(ctx, { t: 'ability', ref: me.ref, text: `대공: 비행 유닛이라 공격이 두 배 (+${up})`, mod: { atk: up }, fx: 'buff' });
        }
        break;
      }
      // 페트병 궁수 '방어 이용': 무대에 오른 공격을 보인다 (피해 계산은 strike에서)
      case 'pet_bottle_archer': {
        if (RULES.petBottleFizz && me.u.placedTurn === s.turn) {
          const up = RULES.petBottleFizz === true ? 2 : Number(RULES.petBottleFizz);
          me.buff.atk += up;
          emit(ctx, { t: 'ability', ref: me.ref, text: `탄산 압력 (공격 +${up})`, mod: { atk: up }, fx: 'buff' });
        }
        if (RULES.petBottleSwarm && s.players[me.ref.side].slots.filter(Boolean).length >= 3) {
          if (RULES.petBottleSwarm === 'atk') {
            me.buff.atk += 1;
            emit(ctx, { t: 'ability', ref: me.ref, text: '무리 지어 쏜다 (공격 +1)', mod: { atk: 1 }, fx: 'buff' });
          } else {
            me.u.bonusHp += 1;
            ctx.tempHp?.push(me.u);
            emit(ctx, { t: 'ability', ref: me.ref, text: '무리 지어 버틴다 (체력 +1)', fx: 'buff' });
          }
        }
        if (RULES.petBottleShot) {
          emit(ctx, { t: 'ability', ref: me.ref, text: '먼저 쏜다', fx: 'curse' });
          damage(ctx, me.ref, opp.ref, 1, ti, 'cut');
        }
        if (!RULES.petBottleDef) break;
        const od = stats(opp).def;
        if (od > 0) emit(ctx, { t: 'ability', ref: me.ref, text: `방어 이용 (공격 +${od})`, mod: { atk: od }, fx: 'buff' });
        break;
      }
      // 강철 타이탄 (2026-12-02 기관차 기병에게서 이어받음): 연승마다 공격 +2
      case 'steel_titan':
        // 연승 보너스는 unitStats에 들어 있다 (여기서는 알리기만)
        if (me.u.streak > 0) emit(ctx, { t: 'ability', ref: me.ref, text: `${me.u.streak}연승 (공격 +${2 * me.u.streak})` , fx: 'buff' });
        break;
    }
  }

  const settle = (): DuelResult | null => {
    // 관통·되돌림 등으로 쓰러진 다른 유닛
    for (const side of [0, 1] as Side[]) {
      s.players[side].slots.forEach((x, j) => {
        if (x && x.uid !== A.u.uid && x.uid !== D.u.uid && unitHp(s, x) <= 0) kill(ctx, { side, slot: j }, j);
      });
    }
    const aDown0 = !present(A) || dead(A);
    const dDown0 = !present(D) || dead(D);
    if (!aDown0 && !dDown0) return null;
    if (dead(A)) kill(ctx, A.ref, ti);
    if (dead(D)) kill(ctx, D.ref, ti);
    // 거신병 초호기가 쓰러지며 터지면 결투 상대도 함께 쓰러질 수 있다
    const aDown = aDown0 || !present(A);
    const dDown = dDown0 || !present(D);
    const res: DuelResult = aDown && dDown ? 'both' : aDown ? 'dfd' : 'att';
    const W = res === 'att' ? A : res === 'dfd' ? D : null;
    if (W) {
      W.u.streak += 1;
      // 프리즘 사제: 이기면 자기를 뺀 내 유닛을 맨 왼쪽부터 차례로, 모두 합쳐 체력 3만큼 회복한다.
      // 2026-12-15 만든 사람: 결투가 끝나자마자 (전투가 끝날 때로 옮겼다가 되돌림). 화면은 관통처럼 무대 구석에 대상의 작은 카드와 +n
      if (!W.sealed && W.u.defId === 'prism_priest') {
        let left = 3;
        s.players[W.ref.side].slots.forEach((ally, j) => {
          if (!ally || ally.uid === W.u.uid || left <= 0 || ally.dmg <= 0 || unitHp(s, ally) <= 0) return;
          const amt = Math.min(left, ally.dmg);
          ally.dmg -= amt;
          left -= amt;
          emit(ctx, { t: 'heal', ref: { side: W.ref.side, slot: j }, amount: amt, hp: unitHp(s, ally) });
        });
      }
      if (RULES.land === 'duel') capture(ctx, ti, W.ref.side);
    }
    emit(ctx, { t: 'duelEnd', index: ti, winner: W ? W.ref.side : null });
    return res;
  };

  let r = settle();
  if (r) return r;

  // 동전: 결투마다 따로 3개씩
  for (const f of [A, D]) {
    const side = f.ref.side;
    const st = stats(f);
    // 예측 모델 (시즌 1, 2026-12-31 만든 사람): 이번 턴 모든 결투에서 양쪽 모두 앞면이 하나만 나온다.
    // 동전을 더하거나 지우는 것(연마, 눈부심, 전망대), 연산 가속의 '모두 앞면'보다 앞선다 (연산 가속의 첫 결투는 그대로 지나간다).
    // 신기루는 전술의 영향을 받지 않고, 코팅한 유닛은 상대가 연 예측 모델을 받지 않는다
    if (!isMirage(f.u) && (b.oneHead[side] || (b.oneHead[other(side)] && !coated(f.u)))) {
      if (!f.allHeads && b.heads[side] > 0) b.heads[side]--;
      const flips = Array.from({ length: Math.max(1, st.coins) }, (_, k) => k === 0);
      f.strikes = 1;
      emit(ctx, { t: 'coins', ref: f.ref, flips, strikes: 1, erased: 0 });
      continue;
    }
    if (!f.allHeads && b.heads[side] > 0 && !isMirage(f.u)) {
      b.heads[side]--;
      f.allHeads = true;
      emit(ctx, { t: 'ability', ref: f.ref, text: '연산 가속: 동전이 모두 앞면' , fx: 'buff' });
    }
    // 눈부심: 이 유닛 몫으로 나눠 둔 만큼 덜 던진다 (지워진 동전으로 보인다). 무작위로 고른 동전을 지우는 것과 같은 효과
    const erased = Math.min(st.coins, b.glareCut[f.u.uid] ?? 0);
    const left = st.coins - erased;
    const flips = f.allHeads ? Array.from({ length: left }, () => true) : flip(s, left);
    const heads = Math.max(0, flips.filter(Boolean).length + RULES.sureHeads + f.headsPlus - f.headsMinus);
    f.strikes = heads;
    emit(ctx, { t: 'coins', ref: f.ref, flips, strikes: heads, erased });
  }

  // 번갈아 친다. 공격 쪽 먼저, 단 '먼저 친다'가 있으면 그쪽이 먼저.
  // 렌즈 궁수: 선공 (공격하든 방어하든 언제나 먼저 친다)
  const firstOf = (f: Fighter) => (!f.sealed && f.u.defId === 'lens_archer') || f.u.firstNext;
  const aFirst = firstOf(A);
  const dFirst = firstOf(D);
  A.u.firstNext = false;
  D.u.firstNext = false;
  const order: [Fighter, Fighter] = dFirst && !aFirst ? [D, A] : [A, D];
  // 반격 제한 (시험): 방어 쪽은 공격 쪽이 치는 만큼만 친다
  if (RULES.counterCap) D.strikes = Math.min(D.strikes, A.strikes);
  let flak = false;
  let sword = false;
  while (order[0].strikes > 0 || order[1].strikes > 0) {
    for (const f of order) {
      if (f.strikes <= 0) continue;
      f.strikes--;
      const g = f === A ? D : A;
      strike(ctx, f, g, ti, stats);
      // 운철 검 (2027-01-01 만든 사람: '공격(나의 선공)받은 유닛을 대상으로 해. 결투당 1회. 즉 반격으론 안 나가'):
      // 공격하는 쪽일 때 처음 친 유닛의 무작위 스탯 −1. 결투마다 한 번이고, 방어하며 되받아칠 때는 나가지 않는다. 피해가 0이어도 깎는다
      if (f === A && !sword && RULES.swordMode === 'drainAtk' && hasSword(A.u)) {
        sword = true;
        if (unitHp(s, D.u) > 0) drainStat(ctx, D.ref.side, D.ref.slot, '운철 검');
      }
      r = settle();
      if (r) return r;
      // 대공포 (시즌 1): 비행 유닛을 칠 때는 한 번에 두 번 때린다
      if (RULES.flakMode === 'twice' && !f.sealed && f.u.defId === 'flak_cannon' && unitDef(g.u).flying) {
        if (!flak) emit(ctx, { t: 'ability', ref: f.ref, text: '비행 유닛은 두 번씩 때린다' });
        flak = true;
        ctx.extraHit = true;
        strike(ctx, f, g, ti, stats);
        ctx.extraHit = false;
        r = settle();
        if (r) return r;
      }
    }
  }
  // 아무도 쓰러지지 않았다: 깎인 체력은 그대로 남는다
  A.u.streak = 0;
  D.u.streak = 0;
  emit(ctx, { t: 'noKill', index: ti });
  emit(ctx, { t: 'duelEnd', index: ti, winner: null });
  return 'none';
}

/** 전투 전에 양쪽 전술 칸의 카드를 모두 연다: 공격 쪽 먼저, 왼쪽 칸부터. 시뮬레이션은 다른 전술이 모두 열린 뒤에 */
function openAllTactics(ctx: Ctx): void {
  const s = ctx.s;
  const att = s.attacker;
  // 전술을 쓰는 쪽의 대표 (기록과 효과 표시용): 그 쪽 필드의 맨 왼쪽 유닛, 없으면 1번 칸
  const holder = (side: Side): Fighter => {
    const slot = Math.max(0, s.players[side].slots.findIndex(Boolean));
    return { ref: { side, slot }, u: s.players[side].slots[slot] as UnitInst, buff: { atk: 0, def: 0, coins: 0 }, sealed: false, block: 0, reflect: false, headsPlus: 0, headsMinus: 0, strikes: 0 };
  };
  const opened: [string[], string[]] = [[], []];
  const sims: { side: Side; tactic: number }[] = [];
  for (const side of [att, other(att)] as Side[]) {
    s.players[side].tactics.forEach((c, i) => {
      if (!c) return;
      if (c.defId === 'simulation') {
        sims.push({ side, tactic: i });
        return;
      }
      const me = holder(side);
      openSpell(ctx, me, i);
      opened[side].push(c.defId);
      s.players[side].lastTactic = c.defId;
      applySpell(ctx, me, holder(other(side)), c.defId, me.ref.slot);
    });
  }
  // 시뮬레이션: 상대가 이번 전투에서 연 전술 하나(맨 왼쪽)를, 없으면 상대가 지난 전투들에서 마지막으로 연 전술을 복제해 바로 발동한다
  // (2026-12-18 만든 사람: 예비 규칙은 그대로, 카드 문구도 그대로. 다만 실제로 연 전술만: 손패가 넘쳐 버려진 카드는 제외)
  for (const { side, tactic } of sims) {
    const me = holder(side);
    openSpell(ctx, me, tactic);
    const os = other(side);
    const copy = opened[os].find((id) => id !== 'simulation') ?? s.players[os].lastTactic ?? null;
    if (!copy) {
      emit(ctx, { t: 'ability', ref: me.ref, text: '시뮬레이션: 복제할 상대 전술이 없다' });
      continue;
    }
    emit(ctx, { t: 'ability', ref: me.ref, text: `시뮬레이션: 상대의 ${getDef(copy).name}을(를) 복제해 발동한다` , fx: 'transform' });
    emit(ctx, { t: 'spell', ref: me.ref, defId: copy, tactic });
    applySpell(ctx, me, holder(os), copy, me.ref.slot);
  }
}

function openSpell(ctx: Ctx, me: Fighter, tactic: number): void {
  const s = ctx.s;
  const p = s.players[me.ref.side];
  const sp = p.tactics[tactic]!;
  p.tactics[tactic] = null;
  discardCard(p, sp);
  emit(ctx, { t: 'spell', ref: me.ref, defId: sp.defId, tactic });
}

function applySpell(ctx: Ctx, me: Fighter, opp: Fighter, id: string, _ti: number): void {
  const s = ctx.s;
  const b = ctx.b!;
  const side = me.ref.side;
  const p = s.players[side];
  const say = (text: string) => emit(ctx, { t: 'ability', ref: me.ref, text });
  if (id.startsWith(BURST)) return burst(ctx, me, opp, id);
  switch (id) {
    case 'dm_dilation':
      // 사건의 지평선 (2026-12-07 만든 사람: 대상 하나 얼리기 → 이번 페이스 모든 유닛 행동 불가, 전술로)
      b.halt = true;
      emit(ctx, { t: 'ability', ref: me.ref, text: '사건의 지평선: 이번 턴에는 필드 유닛 전체가 행동하지 못한다', fx: 'halt' });
      break;
    case 'refraction':
      // 굴절: 이번 전투에서 내 유닛이 처음 받는 피해를 받지 않는다
      b.block[side] += 1;
      say('굴절: 이번 전투에서 내 유닛이 처음 받는 피해를 받지 않는다');
      break;
    case 'reflection':
      b.reflect[side] += 1;
      break;
    case 'glare': {
      // 눈부심 (2026-12-15 만든 사람): 상대 동전 전체(필드의 상대 유닛마다 던질 동전 수의 합)에서 절반을 올림한 만큼을 골라,
      // 그 동전이 속한 유닛이 이번 턴 그만큼 덜 던진다. 코팅한 유닛은 받지 않는다 (전체에도 세지 않는다)
      b.glare[opp.ref.side] = true;
      const os = opp.ref.side;
      const pool: number[] = [];
      s.players[os].slots.forEach((u) => {
        if (!u || unitHp(s, u) <= 0 || isMirage(u)) return;
        if (coated(u)) {
          coatBlock(ctx, { side: os, slot: slotOf(s, u) }, '눈부심');
          return;
        }
        const left = unitStats(s, u, null).coins - (b.glareCut[u.uid] ?? 0);
        for (let k = 0; k < left; k++) pool.push(u.uid);
      });
      const cut = Math.ceil(pool.length / 2);
      for (let k = 0; k < cut; k++) {
        const i = Math.floor(rand(s) * pool.length);
        const uid = pool.splice(i, 1)[0];
        b.glareCut[uid] = (b.glareCut[uid] ?? 0) + 1;
      }
      say(`상대 동전 ${cut}개가 지워진다`);
      break;
    }
    case 'crack_mending':
      b.mending[side] += 1;
      break;
    case 'quenching': {
      // 담금질: 손 안의 유닛 카드는 모두 공격·체력 +1 (영구. 2026-12-03 만든 사람: 방어 제외)
      const units = p.hand.filter((c) => getDef(c.defId).kind === 'unit');
      for (const c of units) c.boost = (c.boost ?? 0) + 1;
      say(units.length ? `손의 유닛 ${units.length}장을 담금질했다 (공격·체력 +1)` : '손에 담금질할 유닛이 없다');
      break;
    }
    case 'demolition':
      // 2026-12-14: 부술 건축물이 없으면 아무 알림 없이 끝났다
      if (!demolish(ctx, opp.ref.side)) say('부술 상대 건축물이 없다');
      break;
    case 'mobilization':
      // 총동원: 이번 전투가 끝나면 살아남은 유닛끼리 전투를 한 번 더 벌인다
      if (!b.again) b.again = me.ref;
      say('총동원: 이번 전투가 끝나면 한 번 더 싸운다');
      break;
    case 'blast_furnace': {
      // 용광로: 손의 장비를 왼쪽부터 최대 3장 녹여 합친 장비 한 장을 손에 넣는다 (2장 이상일 때)
      const gear = p.hand.filter((c) => (getDef(c.defId) as ItemDef).sub === '장비').slice(0, 3);
      if (gear.length < 2) {
        say('녹여 합칠 장비가 모자라다 (손에 2장 이상)');
        break;
      }
      for (const c of gear) p.hand.splice(p.hand.indexOf(c), 1);
      // 합금을 다시 녹이면 그 부품을 모두 이어받는다 (2026-12-14: 전에는 3부품을 넘는 몫이 사라졌다)
      const parts = gear.flatMap((c) => (c.defId.startsWith('alloy:') ? c.defId.slice(6).split('+') : [c.defId]));
      const id = alloyId(parts);
      giveCard(ctx, side, { uid: s.nextUid++, defId: id, token: true });
      emit(ctx, { t: 'forge', side, parts: gear.map((c) => c.defId), result: id });
      say(`장비 ${gear.length}장을 녹여 ${getDef(id).name}을(를) 만들었다`);
      break;
    }
    case 'decoy_signal':
      drawCard(ctx, side, true);
      break;
    case 'hacking':
      steal(ctx, side, say);
      break;
    case 'patch': {
      // 과부하 (2026-12-03 만든 사람): 필드의 모든 유닛(내 유닛도)은 자기 방어만큼 체력이 준다. 방어로 줄지 않는다.
      // 방어 0 이하면 줄지 않는다. 방어를 쌓는 덱을 노린다 (실리콘 유닛은 방어가 거의 0). 쓰러진 유닛은 결투 정산에서 치운다
      // (전에는 1코스트 3장, 상대 유닛 모두 체력 −1)
      const os = opp.ref.side;
      say('과부하: 필드 유닛 전체의 체력을 자기 방어만큼 깎는다');
      const hits: { ref: UnitRef; n: number }[] = [];
      for (const sd of [side, os] as Side[])
        s.players[sd].slots.forEach((x, j) => {
          if (!x || isMirage(x)) return;
          if (sd === os && coated(x)) {
            coatBlock(ctx, { side: os, slot: j }, '과부하');
            return;
          }
          const n = unitStats(s, x, null).def;
          if (n > 0) hits.push({ ref: { side: sd, slot: j }, n });
        });
      // 방어를 먼저 모두 잰 뒤에 한꺼번에 깎는다 (먼저 쓰러진 유닛 때문에 다른 유닛의 방어가 바뀌지 않게)
      if (hits.length) emit(ctx, { t: 'blast', kind: 'patch', side, targets: 'both' });
      // 체력 깎기는 깨짐을 일으키지 않는다 (2026-12-14 만든 사람: 오버클럭이 상대 유리 유닛을 1코스트로 확정 처치했다)
      for (const h of hits) damage(ctx, me.ref, h.ref, h.n, h.ref.slot, 'cut');
      break;
    }
    case 'reboot': {
      let best: UnitInst | null = null;
      for (const x of p.slots) if (x && (!best || x.dmg > best.dmg)) best = x;
      if (best && (best.dmg > 0 || best.overclock)) {
        const amt = best.dmg;
        best.dmg = 0;
        best.overclock = 0;
        best.lostHeads = 0;
        emit(ctx, { t: 'heal', ref: { side, slot: slotOf(s, best) }, amount: amt, hp: unitHp(s, best) });
      }
      break;
    }
    case 'compute_boost': {
      // 연산 가속: 이번 결투에서 내 동전은 모두 앞면. 그리고 상대 유닛 모두 체력 −1 (2026-12-03 만든 사람: 방어로 줄지 않는다.
      // 떼를 치는 몫. 방어를 쌓은 유닛은 과부하가 맡는다. 코팅한 유닛은 받지 않는다)
      b.heads[side] += 1;
      say('연산 가속: 이번 전투의 첫 결투에서 동전이 모두 앞면, 모든 상대 유닛의 체력을 1 깎는다');
      const os = opp.ref.side;
      const targets: number[] = [];
      s.players[os].slots.forEach((x, j) => {
        if (!x || isMirage(x)) return;
        if (coated(x)) coatBlock(ctx, { side: os, slot: j }, '연산 가속');
        else targets.push(j);
      });
      if (targets.length) emit(ctx, { t: 'blast', kind: 'compute', side, targets: os });
      for (const j of targets) damage(ctx, me.ref, { side: os, slot: j }, 1, j, 'cut');
      break;
    }
    case 'meteor_shower': {
      // 유성우 (시즌 1, 2026-12-31 만든 사람): 별 넷(meteorStars)이 무작위 상대 유닛에게 하나씩 떨어져 체력을 1씩 깎는다.
      // 연산 가속(모두에게 확정 −1)과 달리 운에 맡기고 한 유닛에 몰릴 수 있다. 연산 가속처럼 체력 깎기라 방어로 줄지 않고
      // (방어가 높은 헤일로에게도 듣는다) 깨짐·굴절과 상관없다. 코팅한 유닛에게 떨어진 별은 사라진다. 신기루에도 떨어진다
      const os = opp.ref.side;
      say(`유성우: 별 ${RULES.meteorStars}개가 무작위 상대 유닛에게 떨어진다`);
      const alive = () => s.players[os].slots.map((x, j) => (x && unitHp(s, x) > 0 ? j : -1)).filter((j) => j >= 0);
      if (alive().length) emit(ctx, { t: 'blast', kind: 'meteor', side, targets: os });
      for (let k = 0; k < RULES.meteorStars; k++) {
        const pool = alive();
        if (!pool.length) break;
        const j = pool[Math.floor(rand(s) * pool.length)];
        const x = s.players[os].slots[j]!;
        const ref = { side: os, slot: j };
        if (!isMirage(x) && coated(x)) coatBlock(ctx, ref, '유성우');
        else damage(ctx, me.ref, ref, RULES.meteorDamage, j, 'cut');
      }
      break;
    }
    case 'forecast_model':
      // 예측 모델 (시즌 1): 강화였다가 전술로 (2026-12-31 만든 사람: '이번 턴의 모든 결투에서 상대와 나 모두 앞면을 1개로 확정')
      b.oneHead[side] = true;
      // 연출은 바꾸기 계열(시뮬레이션과 같은 빛과 소리). 필드가 멈추는 연출(사건의 지평선)은 '아무도 싸우지 않는다'로 읽혀 쓰지 않는다
      emit(ctx, { t: 'ability', ref: me.ref, text: '예측 모델: 이번 턴 모든 결투에서 양쪽 모두 앞면이 하나만 나온다', fx: 'transform' });
      break;
    case 'shooting_star': {
      // 별똥별 (시즌 1 중립, 2026-12-31 만든 사람: 레어, 잔해 +2): 가장 비싼 상대 유닛의 체력을 3 깎고(방어 무시) 그 땅에 잔해 2가 쌓인다.
      // 해킹처럼 코팅한 유닛은 튕겨내고 다음으로 비싼 유닛에게 떨어진다
      const os = opp.ref.side;
      const score = (u: UnitInst) => unitDef(u).cost * 100 + unitDef(u).atk + unitDef(u).def + unitDef(u).hp;
      let k = -1;
      s.players[os].slots.forEach((x, j) => {
        if (!x || unitHp(s, x) <= 0) return;
        if (!isMirage(x) && coated(x)) return coatBlock(ctx, { side: os, slot: j }, '별똥별');
        if (k < 0 || score(x) > score(s.players[os].slots[k]!)) k = j;
      });
      if (k < 0) {
        say('별똥별: 떨어질 상대 유닛이 없다');
        break;
      }
      const ref = { side: os, slot: k };
      say(`별똥별: 상대 ${unitDef(s.players[os].slots[k]!).name}에게 떨어진다`);
      emit(ctx, { t: 'blast', kind: 'meteor', side, targets: os });
      damage(ctx, me.ref, ref, RULES.shootingDamage, k, 'cut');
      addDebris(ctx, k, RULES.shootingDebris, side);
      break;
    }
    case 'wrapping':
      b.seal[opp.ref.side] += 1;
      say('포장: 상대의 다음 결투 유닛 능력을 봉인한다');
      break;
    case 'mirage': {
      // 신기루 (2026-12-16 만든 사람): 내 빈 칸마다 신기루를 일으킨다. 방어하는 턴에 쓰기 좋다 (방어 쪽 전술은 공격 쪽보다 나중에 열린다)
      let made = 0;
      for (let j = 0; j < RULES.slots; j++) if (openSlot(p, j) && spawnToken(ctx, side, MIRAGE, j)) made++;
      say(made ? `빈 칸 ${made}곳에 신기루가 일어났다` : '빈 칸이 없어 신기루가 일어나지 않았다');
      break;
    }
    case 'mass_production': {
      // 2026-12-14: 기록이 '병정 둘'이었다. 실제로 생긴 수를 적는다
      const made = [spawnToken(ctx, side, 'vinyl_doll'), spawnToken(ctx, side, 'vinyl_doll')].filter(Boolean).length;
      say(made ? `아크릴 인형 ${made === 2 ? '둘' : '하나'}을 찍어냈다` : '필드가 가득 차 찍어내지 못했다');
      break;
    }
    case 'microplastic':
      // 미세플라스틱: 이번 전투에서 상대 유닛은 싸우는 땅의 잔해 하나마다 방어 −1 (결투가 시작될 때 적용)
      b.micro[side] = true;
      say('미세플라스틱: 이번 전투에서 상대 유닛은 싸우는 땅의 잔해마다 방어 −1');
      break;
    case 'return_goods':
      returnGoods(ctx, me, opp);
      break;
  }
}

/**
 * 반품: 상대가 이번 턴 놓은 카드 하나를 주인의 손으로 되돌린다.
 * 고르는 순서: 결투 상대 유닛 → 상대의 다른 유닛(가장 비싼 것) → 유닛에 단 강화 → 건축물.
 * (이전에는 결투 상대만 봐서, 되돌릴 것이 없으면 아무 표시 없이 사라졌다)
 */
function returnGoods(ctx: Ctx, me: Fighter, opp: Fighter): void {
  const s = ctx.s;
  const os = opp.ref.side;
  const op = s.players[os];
  const say = (text: string) => emit(ctx, { t: 'ability', ref: me.ref, text });
  const bounceUnit = (slot: number) => {
    const u = op.slots[slot]!;
    op.slots[slot] = null;
    if (!u.token) toHand(ctx, os, { uid: u.uid, defId: u.cardId, boost: u.boost });
    for (const it of u.items) if (!it.token) toHand(ctx, it.owner ?? os, plain(it));
    emit(ctx, { t: 'bounce', side: os, kind: 'unit', defId: u.defId, slot });
    say(`이번 턴 놓인 ${unitDef(u).name}을(를) 주인의 손으로 되돌렸다`);
  };
  // (전술이 전투 전에 열리면서 '결투 상대'를 먼저 보던 단계는 없앴다, 2026-12-03)
  // 1) 상대가 이번 턴 놓은 유닛 (가장 비싼 것)
  // 코팅한 유닛은 대상에서 빠진다: 튕겨내고 다음 대상으로 (2026-12-14 만든 사람. 전에는 반품이 통째로 헛돌았다)
  let best = -1;
  op.slots.forEach((u, j) => {
    if (!u || u.token || u.placedTurn !== s.turn) return;
    if (coated(u)) return coatBlock(ctx, { side: os, slot: j }, '반품');
    if (best < 0 || unitDef(u).cost > unitDef(op.slots[best]!).cost) best = j;
  });
  if (best >= 0) return bounceUnit(best);
  // 3) 이번 턴 단 강화
  for (let j = 0; j < op.slots.length; j++) {
    const u = op.slots[j];
    // 그 유닛의 주인(상대)이 이번 턴 붙인 강화만 (내가 상대 유닛에 붙인 착색·오버클럭은 아니다)
    const k = u ? u.items.findIndex((c) => c.turn === s.turn && !c.token && (c.owner ?? os) === os) : -1;
    if (!u || k < 0) continue;
    if (coated(u)) {
      coatBlock(ctx, { side: os, slot: j }, '반품');
      continue;
    }
    const [c] = u.items.splice(k, 1);
    toHand(ctx, os, c);
    emit(ctx, { t: 'bounce', side: os, kind: 'item', defId: c.defId, slot: j });
    say(`이번 턴 단 ${getDef(c.defId).name}을(를) 주인의 손으로 되돌렸다`);
    return;
  }
  // 4) 이번 턴 세운 건축물
  const si = op.sitesPlaced.find((i) => s.terrains[i].site?.owner === os);
  if (si !== undefined) {
    const id = s.terrains[si].site!.defId;
    s.terrains[si].site = null;
    toHand(ctx, os, { uid: s.nextUid++, defId: id });
    emit(ctx, { t: 'bounce', side: os, kind: 'site', defId: id, slot: si });
    say(`이번 턴 세운 ${getDef(id).name}을(를) 주인의 손으로 되돌렸다`);
    return;
  }
  say('상대가 이번 턴 놓은 카드가 없어 되돌릴 것이 없다');
}

/** 해킹: 비용 4 이하인 상대 유닛 중 가장 비싼 하나(같으면 능력치 합이 큰 것)를 빼앗아 내 필드에 놓는다.
 *  내 필드가 가득 차 있으면 그 유닛을 쓰러뜨려 내 매립지로 보낸다 (붙은 강화도 내 매립지로, 잔해는 남지 않는다). */
function steal(ctx: Ctx, side: Side, say: (t: string) => void): void {
  const s = ctx.s;
  const os = other(side);
  const op = s.players[os];
  const me = s.players[side];
  let k = -1;
  const score = (u: UnitInst) => unitDef(u).cost * 100 + unitDef(u).atk + unitDef(u).def + unitDef(u).hp;
  // 코팅한 유닛은 대상에서 빠진다: 튕겨내고 다음으로 비싼 유닛을 (2026-12-14 만든 사람. 전에는 해킹이 통째로 헛돌았다)
  op.slots.forEach((u, j) => {
    if (!u || isMirage(u) || unitDef(u).cost > 4) return;
    if (coated(u)) return coatBlock(ctx, { side: os, slot: j }, '해킹');
    if (k < 0 || score(u) > score(op.slots[k]!)) k = j;
  });
  if (k < 0) {
    say('빼앗을 상대 유닛이 없다 (비용 4 이하)');
    return;
  }
  const u = op.slots[k]!;
  op.slots[k] = null;
  const at = firstEmpty(me);
  if (at >= 0) {
    u.owner = side;
    u.revealed = true;
    me.slots[at] = u;
    say(`${unitDef(u).name}을(를) 빼앗았다`);
    emit(ctx, { t: 'steal', side: os, slot: k, to: at, defId: u.defId });
  } else {
    if (!u.token) me.discard.push({ uid: u.uid, defId: u.cardId, boost: u.boost });
    for (const it of u.items) if (!it.token) s.players[it.owner ?? side].discard.push(plain(it));
    say(`${unitDef(u).name}을(를) 빼앗았지만 필드가 가득 차 쓰러뜨렸다`);
    emit(ctx, { t: 'steal', side: os, slot: k, to: null, defId: u.defId });
  }
}

function demolish(ctx: Ctx, side: Side): boolean {
  const s = ctx.s;
  let best = -1;
  s.terrains.forEach((t, i) => {
    if (t.site?.owner !== side) return;
    const sd = getDef(t.site.defId) as SiteDef;
    const bd = best >= 0 ? (getDef(s.terrains[best].site!.defId) as SiteDef) : null;
    // 철거: 상대 건축물 중 가장 비싼 것 (같으면 점거 조건이 높은 것)
    if (!bd || sd.cost > bd.cost || (sd.cost === bd.cost && sd.hold > bd.hold)) best = i;
  });
  if (best < 0) return false;
  const t = s.terrains[best];
  const id = t.site!.defId;
  s.players[side].discard.push({ uid: s.nextUid++, defId: id });
  t.site = null;
  emit(ctx, { t: 'site', index: best, side, defId: id, text: '건축물이 부서졌다', fx: 'demolish' });
  return true;
}

function strike(ctx: Ctx, f: Fighter, g: Fighter, ti: number, stats: (f: Fighter) => Stats): void {
  const s = ctx.s;
  const sf = stats(f);
  const sg = stats(g);
  // 웨이퍼 마도사 (2026-12-02): 상대의 방어를 무시하고 친다 (음수 방어는 그대로 더 아프다)
  // 페트병 궁수 '방어 이용' (2026-12-14 만든 사람, 시험 중): 상대의 방어를 내 공격에 더하고 방어로 깎지 않는다 (상대가 단단할수록 더 아프다).
  // 'net' = 더한 뒤 평소처럼 깎는다 (= 방어 무시, 비교용)
  const useDef = RULES.petBottleDef && !f.sealed && f.u.defId === 'pet_bottle_archer' ? RULES.petBottleDef : false;
  // 대공포 (시즌 1): 비행 유닛을 칠 때의 방식들 (RULES.flakMode)
  const flak = !f.sealed && f.u.defId === 'flak_cannon' && unitDef(g.u).flying ? RULES.flakMode : null;
  const gdef = !f.sealed && (f.u.defId === 'wafer_mage' || useDef === 'net' || flak === 'pierce') ? Math.min(0, sg.def) : sg.def;
  let dmg = useDef === 'full' ? Math.max(0, sf.atk + Math.max(0, sg.def)) : Math.max(0, sf.atk - gdef);
  if (flak === 'ddmg') dmg *= 2;
  // 프리즘 드래곤: 맞은 유닛을 쓰러뜨리는 데 든 공격력(방어 + 남은 체력)을 뺀 나머지가 다음 유닛으로 넘어간다
  const hpBefore = unitHp(s, g.u);
  const bb = ctx.b;
  // 신기루는 굴절·반사 같은 전술의 보호를 받지 않는다
  if (dmg > 0 && !isMirage(g.u) && (g.block > 0 || (bb && bb.block[g.ref.side] > 0))) {
    if (g.block > 0) g.block--;
    else bb!.block[g.ref.side]--;
    emit(ctx, { t: 'ability', ref: g.ref, text: '첫 피해를 받지 않는다' , fx: 'ward' });
    dmg = 0;
  }
  damage(ctx, f.ref, g.ref, dmg, ti);
  if (flak === 'plus' && unitHp(s, g.u) > 0) damage(ctx, f.ref, g.ref, RULES.flakPlus, ti, 'cut');
  // 운철 검의 시험 방식 'drainHit': 칠 때마다 맞은 유닛의 무작위 스탯 −1 (피해가 0이어도)
  if (RULES.swordMode === 'drainHit' && hasSword(f.u) && unitHp(s, g.u) > 0) drainStat(ctx, g.ref.side, g.ref.slot, '운철 검');
  if (flak === 'shred' && unitHp(s, g.u) > 0) {
    g.u.bonusDef -= 1;
    emit(ctx, { t: 'ability', ref: g.ref, text: '대공: 방어 −1', mod: { def: -1 }, fx: 'curse' });
  }
  if (dmg > 0) {
    // 거울 방패병: 받은 피해의 절반을 되돌린다. 절반은 반올림 (2026-12-03: 전에는 내림이라 피해 1은 되돌리지 못했다)
    if (!g.sealed && g.u.defId === 'mirror_shieldbearer') {
      emit(ctx, { t: 'ability', ref: g.ref, text: '받은 피해의 절반을 되돌린다' , fx: 'coat' });
      damage(ctx, g.ref, f.ref, Math.ceil(dmg / 2), ti);
    }
    if (!g.reflect && bb && bb.reflect[g.ref.side] > 0 && !isMirage(g.u)) {
      bb.reflect[g.ref.side]--;
      g.reflect = true;
    }
    if (g.reflect) {
      if (coated(f.u)) coatBlock(ctx, f.ref, '반사');
      else {
        emit(ctx, { t: 'ability', ref: g.ref, text: '받은 피해를 되돌린다' , fx: 'coat' });
        damage(ctx, g.ref, f.ref, dmg, ti);
      }
    }
  }
  // 프리즘 드래곤: 맞은 유닛을 쓰러뜨리면 남은 공격력으로 오른쪽의 다음 상대 유닛을 친다
  if (!f.sealed && f.u.defId === 'prism_dragon' && dmg > 0 && hpBefore > 0 && unitHp(s, g.u) <= 0) {
    const left = sf.atk - (sg.def + hpBefore);
    const os = s.players[g.ref.side].slots;
    let k = -1;
    for (let j = g.ref.slot + 1; j < RULES.slots; j++) {
      if (os[j]) {
        k = j;
        break;
      }
    }
    if (k >= 0 && left > 0) {
      const v = os[k]!;
      const d2 = Math.max(0, left - unitStats(s, v, k).def);
      emit(ctx, { t: 'ability', ref: f.ref, text: `남은 공격력 ${left}로 다음 유닛까지 친다` });
      damage(ctx, f.ref, { side: g.ref.side, slot: k }, d2, k);
    }
  }
}

/** 피해를 준다. 깨짐·버티기 처리. 죽음 처리는 하지 않는다(정산에서). */
/** 체력이 줄어드는 까닭.
 *  hit  피해: 결투·반사·관통·거신병. 깨짐이 일어나고, '피해를 받으면' 하는 능력이 모두 듣는다.
 *  heat 깨뜨리지 않는 피해 (초신성, 2026-12-07 만든 사람: 넓게 퍼지는 열과 빛이라 유리를 깨뜨리지 않는다).
 *  cut  체력 깎기 (카드 문구 '체력을 n 깎는다': 연산 가속·과부하·오버클럭·저격). 피해가 아니라서 깨짐도 없고(2026-12-14 만든 사람),
 *       대장장이 기사의 체력 +1, 샹들리에 수호자의 첫 피해 절반, 히드라의 머리 잘림도 일어나지 않는다 (2026-12-26 만든 사람:
 *       연산 가속이 체력을 깎지 못할 때가 있다 → 대장장이 기사가 깎인 1을 바로 되돌리고 있었다) */
type Hurt = 'hit' | 'heat' | 'cut';
function damage(ctx: Ctx, from: UnitRef | null, to: UnitRef, amount: number, _ti: number, how: Hurt = 'hit'): void {
  const s = ctx.s;
  const u = s.players[to.side].slots[to.slot];
  if (!u || unitHp(s, u) <= 0) return;
  const mx = maxHp(s, u);
  const d = unitDef(u);
  // 체력 0인 헤일로: 방어와 상관없이 공격받는 순간 죽는다 (피해가 0이어도). 에타 카리나이는 그래도 막는다
  if (voidHalo(s, u)) {
    u.dmg = mx;
    if (etaGuard(s, u, to.slot)) {
      u.dmg = mx - 1;
      emit(ctx, { t: 'ability', ref: to, text: '창조의 기둥: 쓰러지지 않는다' , fx: 'ward' });
    } else emit(ctx, { t: 'ability', ref: to, text: '체력 0: 맞는 순간 흩어진다' });
    emit(ctx, { t: 'hit', from, to, damage: amount, hp: mx - u.dmg, shattered: false, ...(ctx.extraHit ? { extra: true } : {}) });
    return;
  }
  // 샹들리에 수호자: 전투마다 처음 받는 피해를 절반으로 (반올림)
  if (how !== 'cut' && amount > 0 && u.defId === 'chandelier_warden' && ctx.b && !ctx.b.halved.includes(u.uid)) {
    ctx.b.halved.push(u.uid);
    const half = Math.round(amount / 2);
    emit(ctx, { t: 'ability', ref: to, text: `첫 피해를 절반으로 줄인다 (${amount} → ${half})` , fx: 'ward' });
    amount = half;
  }
  u.dmg += amount;
  let shattered = false;
  if (amount > 0) {
    const th = d.shatter ? d.shatter + (siteOn(s, u.owner, 'greenhouse', to.slot) ? RULES.greenhouseShatter : 0) : 0;
    // 강화유리·철근: 깨지지 않는다
    if (th && how === 'hit' && amount >= th) {
      if (!u.items.some((i) => itemHas(i.defId, 'rebar') || i.defId === 'tempered_glass')) shattered = true;
      // 깨질 피해를 강화유리·철근이 막았다: 막음 연출 (2026-12-14)
      else emit(ctx, { t: 'ability', ref: to, text: '깨지지 않는다', fx: 'ward' });
    }
    // 대장장이 기사: 피해를 입을 때마다 체력 +1 (두드릴수록 단단해진다)
    if (how !== 'cut' && u.defId === 'welder_knight' && unitHp(s, u) > 0) {
      u.bonusHp += 1;
      emit(ctx, { t: 'ability', ref: to, text: '두드릴수록 단단해진다 (체력 +1)' , fx: 'buff' });
    }
    if (how !== 'cut' && u.defId === 'multicore_hydra' && amount >= 4 && u.lostHeads < 2) {
      u.lostHeads++;
      emit(ctx, { t: 'ability', ref: to, text: '머리 하나가 잘렸다 (동전 −1, 다음 턴에 다시 자란다)' , fx: 'curse' });
    }
  }
  if (shattered) u.dmg = Math.max(u.dmg, mx);
  // 창조의 기둥 (옛 에타 카리나이): 원시별·주계열성 헤일로는 체력이 1 아래로 내려가지 않는다
  if (mx - u.dmg <= 0 && etaGuard(s, u, to.slot)) {
    u.dmg = mx - 1;
    emit(ctx, { t: 'ability', ref: to, text: '창조의 기둥: 쓰러지지 않는다' , fx: 'ward' });
  }
  if (mx - u.dmg <= 0 && shattered) {
    if (!u.endured && activeSite(s, to.side, 'glass_cathedral') >= 0) {
      u.endured = true;
      u.dmg = mx - 1;
      emit(ctx, { t: 'ability', ref: to, text: '유리 대성당: 깨져도 체력 1로 버틴다' , fx: 'ward' });
    } else if (ctx.b && ctx.b.mending[to.side] > 0) {
      ctx.b.mending[to.side]--;
      u.dmg = mx - 1;
      emit(ctx, { t: 'ability', ref: to, text: '균열 메우기: 체력 1로 되살아난다' });
    }
  }
  emit(ctx, { t: 'hit', from, to, damage: amount, hp: mx - u.dmg, shattered: shattered && mx - u.dmg <= 0, ...(ctx.extraHit ? { extra: true } : {}) });
}

/** 유닛이 쓰러진다. ti는 쓰러진 땅 */
/** 유닛이 쓰러진다. noRemnant: 헤일로가 다 자라 죽거나 중력 붕괴로 죽을 때 (그 죽음은 haloDeath가 정했다) */
function kill(ctx: Ctx, ref: UnitRef, ti: number, noRemnant = false): void {
  const s = ctx.s;
  const p = s.players[ref.side];
  const u = p.slots[ref.slot];
  if (!u) return;
  p.slots[ref.slot] = null;
  if (ctx.b) ctx.b.died[ref.side] = true;
  const d = unitDef(u);
  const items = [...u.items];
  for (const it of items) {
    if (it.token) continue;
    // 상대가 바른 착색은 바른 사람의 매립지로
    s.players[it.owner ?? ref.side].discard.push(plain(it));
  }
  const card: CardInst = { uid: u.uid, defId: u.cardId, boost: u.boost };
  let to: 'discard' | 'hand' | 'gone' | 'deck' = 'discard';
  if (u.token) to = 'gone';
  else if (u.cardId === 'vinyl_doll' && !u.returned) {
    // 손 안이 가득하면 매립지로 (2026-12-14: 사건은 손으로 갔다고 알리고 잔해도 남기지 않았다)
    to = toHand(ctx, ref.side, { ...card, returned: true }) ? 'hand' : 'discard';
  } else if (!u.token && !u.returned && siteOn(s, ref.side, 'vinyl_greenhouse', ref.slot)) {
    // 비닐하우스 (2026-12-15 만든 사람: '너무 세다'): 이 땅(유닛이 선 칸)에서 처음 쓰러진 유닛은 덱 맨 뒤로 돌아간다.
    // 처음 = 아직 돌아온 적이 없는 카드 (아크릴 인형의 복귀와 같은 표시). 복귀와 겹치면 복귀가 먼저 (위에서 손으로).
    // 지난 판: 이 땅에서 쓰러진 유닛은 몇 번이든 다음 턴에 손으로 돌아왔다
    to = 'deck';
    p.deck.push({ ...card, returned: true });
  } else p.discard.push(card);
  const next = to === 'hand' && p.returning.includes(card);
  emit(ctx, { t: 'death', ref, defId: u.defId, to, ...(next ? { next } : {}) });
  // 점거한(자리 잡은) 유닛이 쓰러지면 그 자리에서 점거가 풀린다 (2026-12-16 만든 사람. 맞은편이 비었으면 그대로: landKeep)
  const land = s.terrains[ref.slot];
  if (RULES.land === 'presence' && land?.claim && land.claim.side === ref.side && land.claim.uid === u.uid) {
    // 맞은편에 상대 유닛이 없으면 점거는 그대로 남는다 (RULES.landKeep, 2026-12-16 만든 사람)
    if (RULES.landKeep && land.controller === ref.side && !standing(s.players[other(ref.side)].slots[ref.slot])) land.claim = null;
    else releaseLand(ctx, ref.slot, 'death');
  }
  // 쓰러진 플라스틱은 잔해를 남긴다 (손이나 덱으로 돌아가면 남기지 않는다)
  if (d.faction === '플라스틱' && to !== 'hand' && to !== 'deck') addDebris(ctx, ti, 1 + u.swallowed, ref.side);
  // 백색왜성 (2026-12-06 만든 사람): 주계열성·거성(단계 3·4)의 헤일로가 쓰러지면 그 자리에 백색왜성이 남는다.
  // 겉껍질을 벗은 가벼운 별의 끝 (암흑 헤일로·분자운·원시별은 아직 다 자란 별이 아니라 흩어질 뿐). 초거성은 다 자라 죽거나 중력 붕괴로 죽는다 (haloDeath)
  const stage = u.stage ?? 0;
  // 2026-12-17 만든 사람: 백색왜성은 한 종류 4코 2/1/2 (같은 날 2/2/2에서), 원시별은 남기지 않는다 (지난 판: 원시별 1/1/1)
  if (RULES.darkDwarf && isHalo(u) && !noRemnant && stage >= DWARF_FROM && stage < HALO_LAST) {
    emit(ctx, { t: 'ability', ref, text: '백색왜성이 남는다' , fx: 'transform' });
    spawnToken(ctx, ref.side, DWARF, ref.slot);
  }
  // 궁수자리 A* (2026-12-06 만든 사람): 초거성 이상의 내 헤일로가 맞아 쓰러져도 블랙홀이 된다 ('어떤 죽음이든')
  if (isHalo(u) && !noRemnant && stage >= HALO_LAST && activeSite(s, ref.side, 'dm_sgra') >= 0) formStar(ctx, ref.side, ref.slot, 'hole', haloStats(u), unitDef(u).cost);
  // 폴리머 키메라: 키메라(3코스트 3/1/3) 둘로 갈라진다 (2026-12-16 만든 사람: 블록 병정 둘 대신)
  if (u.defId === 'polymer_chimera') {
    emit(ctx, { t: 'ability', ref, text: '키메라 둘로 갈라진다' });
    spawnToken(ctx, ref.side, 'chimera_spawn', ref.slot);
    spawnToken(ctx, ref.side, 'chimera_spawn');
  }
  // 탐사 로버 (시즌 1, 2026-12-31 만든 사람: '유닛 카드를 1장 뽑는 것으로'): 쓰러지면 덱에서 맨 위에 가까운 유닛 카드 1장을 뽑는다.
  // 덱에 유닛 카드가 없으면 아무 일도 없다. 손 안이 가득하면 매립지로 (보통 뽑기와 같다)
  if (u.defId === 'probe_rover') {
    const k = p.deck.findIndex((c) => getDef(c.defId).kind === 'unit');
    if (k < 0) emit(ctx, { t: 'ability', ref, text: '송신: 덱에 유닛 카드가 없다' });
    else {
      emit(ctx, { t: 'ability', ref, text: '송신: 유닛 카드 1장을 뽑는다' });
      const [c] = p.deck.splice(k, 1);
      const ok = toHand(ctx, ref.side, c);
      emit(ctx, { t: 'draw', side: ref.side, defId: c.defId, ...(ok ? {} : { burned: true }) });
    }
  }
  // 별의 조각 (시즌 1 중립 강화): 든 유닛이 쓰러지면 마주 본 유닛의 체력을 2 깎는다 (방어 무시). 강화의 효과라 코팅과 방공호가 막지 않고,
  // 신기루는 강화의 영향을 받지 않는다
  if (items.some((it) => it.defId === 'star_shard')) {
    const os = other(ref.side);
    const foe = s.players[os].slots[ref.slot];
    if (foe && !isMirage(foe) && unitHp(s, foe) > 0) {
      emit(ctx, { t: 'ability', ref, text: `별의 조각: 마주 본 유닛의 체력을 ${RULES.shardDamage} 깎는다`, fx: 'curse' });
      damage(ctx, null, { side: os, slot: ref.slot }, RULES.shardDamage, ref.slot, 'cut');
      const hit = s.players[os].slots[ref.slot];
      if (hit && hit.uid === foe.uid && unitHp(s, hit) <= 0) kill(ctx, { side: os, slot: ref.slot }, ref.slot);
    }
  }
  // 이리듐 공룡 (시즌 1, 시험 손잡이 dinoMode 'deathAll' · 'deathFoes'): 쓰러질 때 운석이 떨어져 유닛들의 체력을 깎는다
  if (u.defId === 'meteor_dino' && (RULES.dinoMode === 'deathAll' || RULES.dinoMode === 'deathFoes')) {
    emit(ctx, { t: 'ability', ref, text: '운석이 떨어진다' });
    const sides = (RULES.dinoMode === 'deathAll' ? [0, 1] : [other(ref.side)]) as Side[];
    emit(ctx, { t: 'blast', kind: 'meteor', side: ref.side, targets: sides.length === 2 ? 'both' : sides[0] });
    for (const side of sides) s.players[side].slots.forEach((x, j) => x && unitHp(s, x) > 0 && damage(ctx, null, { side, slot: j }, RULES.dinoMeteorDamage, j, 'cut'));
    for (const side of sides)
      s.players[side].slots.forEach((x, j) => {
        if (x && unitHp(s, x) <= 0) kill(ctx, { side, slot: j }, j);
      });
  }
  // 거신병 초호기 (데우스 엑스 마키나): 쓰러지면 노심이 터져 양쪽 필드의 유닛 모두를 공격 4로 친다.
  // 보통 피해라 방어만큼 줄어든다 (2026-12-02 만든 사람. 처음엔 방어 무시였다)
  if (u.defId === 'colossus_prototype') {
    emit(ctx, { t: 'ability', ref, text: '데우스 엑스 마키나: 필드 유닛 전체에 4의 피해를 입힌다' });
    emit(ctx, { t: 'blast', kind: 'colossus', side: ref.side, targets: 'both', ref });
    for (const side of [0, 1] as Side[]) {
      s.players[side].slots.forEach((x, j) => {
        if (x) damage(ctx, null, { side, slot: j }, Math.max(0, COLOSSUS_BLAST - unitStats(s, x, j).def), j);
      });
    }
    // 터져서 쓰러진 유닛은 그 자리에서 쓰러진다 (그 칸의 땅)
    for (const side of [0, 1] as Side[]) {
      s.players[side].slots.forEach((x, j) => {
        if (x && unitHp(s, x) <= 0) kill(ctx, { side, slot: j }, j);
      });
    }
  }
}

/** 거신병 초호기가 쓰러질 때 양쪽 필드의 유닛을 치는 공격 (방어만큼 줄어든다) */
const COLOSSUS_BLAST = 4;

function endTurn(ctx: Ctx): void {
  const s = ctx.s;
  // 한 턴 강화 (2026-12-03 만든 사람): 턴이 끝나면 떨어져 붙인 사람의 매립지로. 오버클럭은 떨어지며 체력 −2
  for (const side of [0, 1] as Side[]) {
    s.players[side].slots.forEach((u, i) => {
      if (!u) return;
      const gone = u.items.filter((it) => (getDef(it.defId) as ItemDef).oneTurn);
      if (!gone.length) return;
      u.items = u.items.filter((it) => !gone.includes(it));
      for (const it of gone) {
        if (!it.token) s.players[it.owner ?? side].discard.push(plain(it));
        if (it.defId === 'overclock') {
          emit(ctx, { t: 'ability', ref: { side, slot: i }, text: '오버클럭 과열: 체력을 2 깎고 강화가 떨어진다' , fx: 'curse' });
          damage(ctx, null, { side, slot: i }, 2, i, 'cut');
        }
      }
    });
  }
  // 체력이 바닥난 유닛 정리 (온실을 잃는 등)
  for (const side of [0, 1] as Side[]) {
    s.players[side].slots.forEach((u, i) => {
      if (u && unitHp(s, u) <= 0) kill(ctx, { side, slot: i }, i);
    });
  }
  // 자리 잡은 유닛이 이번 턴을 버텼으면 다음 턴부터 점거 (RULES.land 'presence')
  settleClaims(ctx);
  // 점거 턴이 쌓인다. 서 있으면 점거에서는 지키는 유닛(자리 잡은 유닛)이 있을 때만 (2026-12-16 만든 사람: 땅에 유닛이 없으면 '점거 중단', 점거 턴도 늘지 않는다)
  for (const t of s.terrains) if (t.controller !== null && (RULES.land !== 'presence' || t.claim)) t.hold += 1;
  ctx.b = undefined;
}

function checkGameOver(ctx: Ctx): boolean {
  const s = ctx.s;
  if (s.phase === 'over') return true;
  const [a, b] = s.players;
  let winner: Side | null = null;
  if (a.life <= 0 && b.life <= 0) winner = s.attacker;
  else if (a.life <= 0) winner = 1;
  else if (b.life <= 0) winner = 0;
  else if (s.turn > RULES.maxTurns) {
    // 라이프 → 점거한 땅 → 그래도 같으면 선공(첫 턴에 공격한 쪽)이 진다 (2026-12-14 만든 사람. 전에는 먼저 앉은 side 0이 이겨 대전에서 방장이 유리했다)
    // 공격 쪽은 턴마다 바뀌므로 홀수 턴의 공격 쪽이 선공이다
    const first: Side = s.turn % 2 === 1 ? s.attacker : other(s.attacker);
    const la = controlledCount(s, 0);
    const lb = controlledCount(s, 1);
    winner = a.life !== b.life ? (a.life > b.life ? 0 : 1) : la !== lb ? (la > lb ? 0 : 1) : other(first);
  }
  if (winner === null) return false;
  s.phase = 'over';
  s.winner = winner;
  emit(ctx, { t: 'gameOver', winner });
  return true;
}
