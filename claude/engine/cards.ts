// 임시 카드와 임시 덱. 이름·수치는 모두 시험용이다.
import type { CardDef, Keyword, Race, TerrainDef, UnitDef } from './types';

const unit = (
  id: string,
  name: string,
  faction: UnitDef['faction'],
  race: Race,
  cost: number,
  atk: number,
  def: number,
  hp: number,
  coins: number,
  keywords: Keyword[] = [],
  extra: Partial<UnitDef> = {},
): UnitDef => ({ kind: 'unit', id, name, faction, race, cost, atk, def, hp, coins, keywords, ...extra });

const terrain = (id: string, name: string, mods: TerrainDef['mods'], text: string): TerrainDef => ({
  kind: 'terrain',
  id,
  name,
  faction: '중립',
  cost: 1,
  mods,
  text,
});

const LIST: CardDef[] = [
  // ── 쇠: 장비를 쌓아 한 유닛으로 휩쓴다 ──
  unit('iron_apprentice', '견습 대장장이', '쇠', '인간', 1, 1, 1, 3, 0, [], { flavor: '값싼 방패막이. 뒤에 올 영웅을 위해 시간을 번다.' }),
  unit('iron_shield', '쇠방패병', '쇠', '인간', 2, 2, 3, 5, 0),
  unit('hollow_armor', '빈 갑주', '쇠', '도깨비', 3, 1, 2, 6, 0, ['장비친화'], { flavor: '낡은 갑옷이 변한 도깨비. 장비가 곧 몸이다.' }),
  unit('smith_knight', '대장장이 기사', '쇠', '인간', 4, 4, 3, 7, 0),
  unit('iron_dragon', '강철 드래곤', '쇠', '드래곤', 7, 6, 5, 12, 0, ['비행']),
  { kind: 'item', id: 'hammer', name: '망치', faction: '쇠', cost: 1, atk: 2 },
  { kind: 'item', id: 'plate', name: '판금 갑옷', faction: '쇠', cost: 2, def: 2 },
  { kind: 'item', id: 'runeblade', name: '룬 대검', faction: '쇠', cost: 3, atk: 3, hp: 2 },
  { kind: 'spell', id: 'temper', name: '담금질', faction: '쇠', cost: 1, effect: { type: 'buff', atk: 2, def: 1 }, text: '이 결투 동안 공격력 +2, 방어력 +1.' },

  // ── 유리: 하나하나가 강하지만 깨진다 ──
  unit('glass_archer', '유리 궁수', '유리', '엘프', 2, 3, 1, 4, 1, ['선제']),
  unit('spire_priest', '첨탑 사제', '유리', '엘프', 2, 2, 2, 5, 0, ['재생']),
  unit('light_warden', '빛의 수호자', '유리', '엘프', 3, 3, 3, 5, 0, ['재생']),
  unit('glass_paladin', '유리 성기사', '유리', '인간', 4, 5, 4, 7, 1, ['깨짐'], { shatter: 4 }),
  unit('prism_dragon', '프리즘 드래곤', '유리', '드래곤', 6, 7, 4, 10, 1, ['비행', '깨짐'], { shatter: 6 }),
  { kind: 'item', id: 'glass_shield', name: '유리 방패', faction: '유리', cost: 2, def: 2, hp: 1 },
  { kind: 'spell', id: 'refract', name: '굴절', faction: '유리', cost: 1, effect: { type: 'shield' }, text: '이 결투의 첫 합에서 받는 피해를 없앤다.' },
  { kind: 'spell', id: 'blessing', name: '축복', faction: '유리', cost: 1, effect: { type: 'buff', def: 2 }, text: '이 결투 동안 방어력 +2.' },

  // ── 재: 동전에 걸고 빠르게 민다 ──
  unit('ember_goblin', '불씨 도깨비', '재', '도깨비', 1, 2, 0, 2, 2),
  unit('ash_wolf', '잿빛 늑대인간', '재', '늑대인간', 2, 3, 1, 4, 2),
  unit('pilgrim', '순례 전사', '재', '인간', 3, 4, 1, 5, 2, ['관통']),
  unit('berserker', '화염 광전사', '재', '인간', 4, 5, 2, 6, 3),
  unit('ash_dragon', '잿불 드래곤', '재', '드래곤', 6, 6, 3, 9, 3, ['비행']),
  { kind: 'item', id: 'torch', name: '횃불', faction: '재', cost: 1, atk: 1, coins: 1 },
  { kind: 'spell', id: 'frenzy', name: '광폭', faction: '재', cost: 1, effect: { type: 'buff', atk: 3 }, text: '이 결투 동안 공격력 +3.' },
  { kind: 'spell', id: 'burn', name: '불사르기', faction: '재', cost: 2, effect: { type: 'burnItems' }, text: '상대 유닛의 장비를 모두 태운다.' },

  // ── 먹: 속이고 빼앗는다 ──
  unit('scribe', '서원 필경사', '먹', '인간', 1, 1, 1, 4, 1),
  unit('ink_naga', '먹물 나가', '먹', '나가', 2, 2, 2, 5, 1),
  unit('thief', '그림자 강탈자', '먹', '인간', 3, 3, 1, 5, 1, ['강탈']),
  unit('disarmer', '무장 해제사', '먹', '나가', 3, 3, 3, 5, 0, ['무장해제']),
  unit('vampire_count', '흡혈귀 백작', '먹', '흡혈귀', 5, 5, 2, 8, 1, ['흡혈']),
  unit('ink_dragon', '먹구름 드래곤', '먹', '드래곤', 7, 5, 4, 11, 1, ['비행', '흡혈']),
  { kind: 'spell', id: 'decoy', name: '미끼', faction: '먹', cost: 0, effect: { type: 'decoy' }, text: '아무 효과도 없다. 상대를 망설이게 할 뿐.' },
  { kind: 'spell', id: 'ambush', name: '기습', faction: '먹', cost: 1, effect: { type: 'strike', damage: 3 }, text: '결투가 시작될 때 상대 유닛에게 3 피해.' },

  // ── 지형 (모두 중립) ──
  terrain('plain', '평지', [], '효과 없음.'),
  terrain('forge', '대장간', [{ equipped: true, atk: 1 }], '장비를 단 유닛 공격력 +1.'),
  terrain('wall', '성벽', [{ races: ['인간'], def: 1 }], '인간 방어력 +1.'),
  terrain('highland', '고지', [{ coins: 1 }], '모든 유닛 동전 +1.'),
  terrain('forest', '숲', [{ races: ['엘프', '늑대인간'], atk: 1 }], '엘프·늑대인간 공격력 +1.'),
  terrain('fullmoon', '보름달', [{ races: ['늑대인간'], atk: 2 }], '늑대인간 공격력 +2.'),
  terrain('fog', '안개', [{ races: ['흡혈귀', '나가'], def: 1 }], '흡혈귀·나가 방어력 +1.'),
  terrain('waterside', '물가', [{ races: ['나가'], atk: 1, def: 1 }], '나가 공격력 +1, 방어력 +1.'),
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(LIST.map((c) => [c.id, c]));

export function getDef(id: string): CardDef {
  const d = CARDS[id];
  if (!d) throw new Error(`알 수 없는 카드: ${id}`);
  return d;
}

export const KEYWORD_TEXT: Record<Keyword, string> = {
  선제: '첫 합에서 먼저 친다. 상대가 쓰러지면 반격을 받지 않는다.',
  흡혈: '준 피해만큼 체력을 회복한다.',
  비행: '늪 같은 지형의 불리함을 받지 않는다.',
  강탈: '결투가 시작될 때 상대의 가장 강한 장비를 빼앗아 장착한다.',
  무장해제: '이 유닛과 싸우는 동안 상대 장비의 효과가 사라진다.',
  장비친화: '장비 하나마다 공격력 +1을 더 얻는다.',
  재생: '결투에서 이기면 체력을 3 회복한다.',
  깨짐: '한 번에 정해진 만큼 이상 피해를 받으면 즉시 깨진다.',
  관통: '돌파할 때 본진에 피해 +2.',
};

export interface DeckDef {
  id: string;
  name: string;
  faction: UnitDef['faction'];
  pitch: string;
  cards: [string, number][];
}

export const DECKS: DeckDef[] = [
  {
    id: 'iron',
    name: '쇠',
    faction: '쇠',
    pitch: '장비를 쌓은 한 유닛이 휩쓴다',
    cards: [
      ['iron_apprentice', 3], ['iron_shield', 3], ['hollow_armor', 2], ['smith_knight', 2], ['iron_dragon', 1],
      ['hammer', 2], ['plate', 2], ['runeblade', 1], ['temper', 1], ['forge', 2], ['wall', 1],
    ],
  },
  {
    id: 'glass',
    name: '유리',
    faction: '유리',
    pitch: '하나하나 강하지만 큰 일격에 깨진다',
    cards: [
      ['glass_archer', 3], ['spire_priest', 3], ['light_warden', 3], ['glass_paladin', 2], ['prism_dragon', 1],
      ['refract', 2], ['blessing', 2], ['glass_shield', 2], ['highland', 1], ['forest', 1],
    ],
  },
  {
    id: 'ash',
    name: '재',
    faction: '재',
    pitch: '동전에 걸고 빠르게 밀어붙인다',
    cards: [
      ['ember_goblin', 3], ['ash_wolf', 3], ['pilgrim', 3], ['berserker', 2], ['ash_dragon', 1],
      ['frenzy', 2], ['burn', 2], ['torch', 2], ['highland', 1], ['fullmoon', 1],
    ],
  },
  {
    id: 'ink',
    name: '먹',
    faction: '먹',
    pitch: '뒷면으로 속이고 장비를 빼앗는다',
    cards: [
      ['scribe', 3], ['ink_naga', 3], ['thief', 2], ['disarmer', 2], ['vampire_count', 2], ['ink_dragon', 1],
      ['decoy', 2], ['ambush', 3], ['fog', 1], ['waterside', 1],
    ],
  },
];

export function getDeck(id: string): DeckDef {
  const d = DECKS.find((x) => x.id === id);
  if (!d) throw new Error(`알 수 없는 덱: ${id}`);
  return d;
}
