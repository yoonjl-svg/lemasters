// 카드와 덱: 덱 데이터(data/decks/*.json, 구글 시트 구성표에서 옮긴 것)를 그대로 읽는다.
// 수치(공·방·체, 깨짐)는 scripts/stats.py가 덱 데이터에 적은 값이다. 효과는 game.ts가 카드 ID로 처리한다.
import glass from '../data/decks/glass.json';
import plastic from '../data/decks/plastic.json';
import silicon from '../data/decks/silicon.json';
import steel from '../data/decks/steel.json';
import type { CardDef, Faction, ItemDef, Rarity } from './types';

interface RawCard {
  id: string;
  name: string;
  category: string;
  cost: number;
  count: number;
  faction: string;
  effect: string;
  /** 손패용 짧은 문구 */
  short?: string;
  form?: string;
  kind?: string;
  hold?: number;
  landmark?: boolean;
  atk?: number;
  def?: number;
  hp?: number;
  shatter?: number;
  rarity?: string;
  family?: string;
}
interface RawDeck {
  id: string;
  name: string;
  motto: string;
  tagline?: string;
  /** 덱 고르기 화면의 한 줄 (『재료 도감』의 표제 문장) */
  epigraph?: string;
  apex: string;
  cards: RawCard[];
  faction_rule?: { name: string; effect: string };
}

export interface DeckDef {
  id: string;
  name: string;
  faction: Faction;
  pitch: string;
  /** 『재료 도감』의 한 줄. 덱 고르기 화면에 설명 대신 보인다 */
  epigraph?: string;
  apex: string;
  rule?: string;
  /** [카드 ID, 장수] */
  cards: [string, number][];
}

/** 강화 카드의 고정 능력치 (나머지 강화는 game.ts에서 효과로 처리) */
const ITEM_STATS: Record<string, Partial<ItemDef>> = {
  hammer: { atk: 2 },
  plate_armor: { def: 2 },
  rebar: { hp: 3 },
  forging: { atk: 1 },
  bolt_joint: { atk: 1, def: 1 },
  polishing: { atk: 1, coins: 1 },
};

/** 붙이지 않고 쓰고 버리는 강화 카드 */
export const CONSUMED_ITEMS = new Set(['recycling', 'replicate', 'upgrade', 'molding', 'overclock', 'patch', 'staining']);

/** 날 수 있는 유닛 (모래밭의 공격 −1을 무시한다) */
const FLYING = new Set(['glass_butterfly', 'prism_dragon', 'drone_scout']);

const RAW: RawDeck[] = [glass as RawDeck, steel as RawDeck, silicon as RawDeck, plastic as RawDeck];

const BY_ID = new Map<string, CardDef>();

function toDef(c: RawCard): CardDef {
  const base = {
    id: c.id,
    name: c.name,
    faction: c.faction as Faction,
    cost: c.cost,
    text: c.effect,
    short: c.short,
    rarity: c.rarity as Rarity | undefined,
    family: c.family,
  };
  switch (c.category) {
    case '유닛':
      return { ...base, kind: 'unit', form: c.form ?? '', atk: c.atk ?? 1, def: c.def ?? 0, hp: c.hp ?? 1, shatter: c.shatter, flying: FLYING.has(c.id) };
    case '강화':
    case '특수':
      return { ...base, kind: 'item', sub: c.kind ?? '', ...ITEM_STATS[c.id] };
    case '전술':
    case '전략':
      return { ...base, kind: 'spell' };
    case '건축':
    case '지물':
      return { ...base, kind: 'site', hold: c.hold ?? 1, landmark: !!c.landmark };
    default:
      return { ...base, kind: 'terrain' };
  }
}

export const DECKS: DeckDef[] = RAW.map((d) => {
  for (const c of d.cards) if (!BY_ID.has(c.id)) BY_ID.set(c.id, toDef(c));
  return {
    id: d.id,
    name: d.name,
    faction: d.name as Faction,
    pitch: d.tagline ?? d.motto,
    epigraph: d.epigraph,
    apex: d.apex,
    rule: d.faction_rule ? `${d.faction_rule.name}: ${d.faction_rule.effect}` : undefined,
    cards: d.cards.map((c) => [c.id, c.count] as [string, number]),
  };
});

// 처음 깔려 있는 빈 땅 (덱에 들지 않는다)
BY_ID.set('plain', { kind: 'terrain', id: 'plain', name: '빈 땅', faction: '중립', cost: 0, text: '아무 효과 없음.' });
// 기본 덱에서 빠져 획득 카드가 된 카드 (보너스로 나올 수 있다)
BY_ID.set('rivet_lock', {
  kind: 'spell',
  id: 'rivet_lock',
  name: '리벳 고정',
  faction: '강철',
  cost: 1,
  rarity: 'R',
  text: '이번 턴 내 유닛은 장비를 잃거나 빼앗기지 않는다.',
});

export const CARDS: CardDef[] = [...BY_ID.values()];

export function getDef(id: string): CardDef {
  const d = BY_ID.get(id);
  if (!d) throw new Error(`알 수 없는 카드: ${id}`);
  return d;
}

export function getDeck(id: string): DeckDef {
  const d = DECKS.find((x) => x.id === id);
  if (!d) throw new Error(`알 수 없는 덱: ${id}`);
  return d;
}

/** 보너스 카드 후보: 지형을 뺀 모든 카드 종류 */
export const BONUS_POOL: string[] = CARDS.filter((c) => c.kind !== 'terrain').map((c) => c.id);

/** 세력 규칙 '규격품'을 받는 세력 */
export const STANDARD_PART_FACTION: Faction = '플라스틱';
