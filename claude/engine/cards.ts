// 카드와 덱: 덱 데이터(data/decks/*.json, 구글 시트 구성표에서 옮긴 것)를 그대로 읽는다.
// 수치(공·방·체, 깨짐)는 scripts/stats.py가 덱 데이터에 적은 값이다. 효과는 game.ts가 카드 ID로 처리한다.
import glass from '../data/decks/glass.json';
import plastic from '../data/decks/plastic.json';
import silicon from '../data/decks/silicon.json';
import steel from '../data/decks/steel.json';
import dark from '../data/decks/dark.json';
import neutral from '../data/decks/neutral.json';
import type { CardDef, Faction, ItemDef, Rarity } from './types';

interface RawCard {
  id: string;
  name: string;
  category: string;
  cost: number;
  count: number;
  faction: string;
  effect: string;
  /** 손 안용 짧은 문구 */
  short?: string;
  ability?: string;
  tags?: string[];
  kind?: string;
  hold?: number;
  landmark?: boolean;
  atk?: number;
  def?: number;
  hp?: number;
  shatter?: number;
  rarity?: string;
  family?: string;
  /** 시즌 카드: 덱에는 0장이고(count 0) 얻어서 넣는다 */
  season?: number;
  /** 성장: 턴마다 무작위 수치 +1 */
  grow?: boolean;
}
interface RawDeck {
  id: string;
  name: string;
  motto: string;
  tagline?: string;
  /** 덱 고르기 화면의 한 줄 (『재료 도감』의 표제 문장) */
  epigraph?: string;
  /** 덱 고르기 화면의 덱 설명 (2026-12-15 만든 사람: 표제 문장 대신 덱이 어떻게 싸우는지) */
  blurb?: string;
  apex: string;
  cards: RawCard[];
  faction_rule?: { name: string; effect: string };
}

export interface DeckDef {
  id: string;
  name: string;
  faction: Faction;
  pitch: string;
  /** 『재료 도감』의 한 줄. 덱 고르기 화면에 설명 대신 보였다 (2026-12-15부터 blurb) */
  epigraph?: string;
  /** 덱 고르기 화면의 덱 설명 (2026-12-15) */
  blurb?: string;
  apex: string;
  rule?: string;
  /** [카드 ID, 장수] */
  cards: [string, number][];
}

/** 강화 카드의 고정 능력치 (나머지 강화는 game.ts에서 효과로 처리) */
const ITEM_STATS: Record<string, Partial<ItemDef>> = {
  hammer: { atk: 2 },
  // 판금 갑옷 (2026-12-03 만든 사람): 방어 +2 → 방어 +1, 체력 +1
  plate_armor: { def: 1, hp: 1 },
  rebar: { hp: 3 },
  forging: { atk: 1 },
  bolt_joint: { atk: 1, def: 1 },
  polishing: { atk: 1, coins: 1 },
  // 착색 (2026-12-03 만든 사람): 상대 유닛 하나에 바르는 역강화. 붙어 있는 동안 공격 −1
  staining: { atk: -1 },
  // 오버클럭 (2026-12-03 만든 사람): 쓰고 버리는 강화 → 한 턴 강화. 내 유닛이나 상대 유닛에 붙여 이번 턴 공격 +3, 턴이 끝나면 체력 −2 하고 떨어진다
  overclock: { atk: 3, oneTurn: true },
  // 운철 검 (시즌 1): 공격 +1. 공격할 때 결투마다 처음 친 유닛의 무작위 스탯 −1 (game.ts 결투. 처음엔 든 유닛이 매 턴 무작위 스탯 +1, 다음엔 매 턴 마주 본 유닛 −1)
  meteoric_sword: { atk: 1 },
};

/** 붙이지 않고 쓰고 버리는 강화 카드 */
export const CONSUMED_ITEMS = new Set(['recycling', 'replicate', 'upgrade', 'molding', 'reboot', 'sorting', 'dm_transit', 'dm_convection', 'dm_fusion', 'dm_collapse']);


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
    ability: c.ability,
    rarity: c.rarity as Rarity | undefined,
    family: c.family,
    ...(c.season ? { season: c.season } : {}),
  };
  switch (c.category) {
    case '유닛':
      // 유닛 범주 (2026-12-02): 인간·괴수·기계·코드·거인·비행·인형 중 여럿. form은 화면에 보일 이름 ('괴수·비행': 같은 층의 둘은 붙은 가운뎃점, 2026-12-16)
      return { ...base, kind: 'unit', tags: c.tags ?? [], form: (c.tags ?? []).join('·'), atk: c.atk ?? 1, def: c.def ?? 0, hp: c.hp ?? 1, shatter: c.shatter, flying: (c.tags ?? []).includes('비행'), ...(c.grow ? { grow: true } : {}) };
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
      // 지형 카드: 2026-12-03 만든 사람이 네 덱에서 모두 뺐다. 엔진의 지형 규칙은 되살릴 때를 위해 남겨 둔다
      return { ...base, kind: 'terrain' };
  }
}

function toDeck(d: RawDeck): DeckDef {
  for (const c of d.cards) if (!BY_ID.has(c.id)) BY_ID.set(c.id, toDef(c));
  return {
    id: d.id,
    name: d.name,
    faction: d.name as Faction,
    pitch: d.tagline ?? d.motto,
    epigraph: d.epigraph,
    blurb: d.blurb,
    apex: d.apex,
    rule: d.faction_rule ? `${d.faction_rule.name}: ${d.faction_rule.effect}` : undefined,
    cards: d.cards.map((c) => [c.id, c.count] as [string, number]),
  };
}

export const DECKS: DeckDef[] = RAW.map(toDeck);
/** 중립 카드 (시즌 1부터, 2026-12-31 만든 사람: 시즌마다 둘): 어느 세력의 덱에나 넣을 수 있다. 덱이 아니라 카드 묶음이다 */
export const NEUTRAL_CARDS: string[] = (neutral as { cards: RawCard[] }).cards.map((c) => {
  BY_ID.set(c.id, toDef(c));
  return c.id;
});
/** 숨은 덱 (2026-12-05, docs/dark-matter.md): 덱 고르기의 '무작위'로만 나온다. 덱 고르기 칸·세력 규칙 목록(DECKS)에는 보이지 않는다 */
export const SECRET_DECKS: DeckDef[] = [toDeck(dark as RawDeck)];
/** 판에 나올 수 있는 모든 덱: 무작위 뽑기(덱마다 같은 확률), 덱 이름, 대전 서버의 덱 확인 */
export const ALL_DECKS: DeckDef[] = [...DECKS, ...SECRET_DECKS];

// 암흑 헤일로의 단계 (0 암흑 헤일로 … 5 초거성). 턴마다 한 번 자라며 모습(defId)이 바뀐다 (2026-12-07 만든 사람: 페이스마다 자라면 흐름이 산만하다. 극대거성을 뺐다 — 극대거성은 초거성 다음 단계가 아니라 가장 무거운 별의 이름이다).
// (지난 판: 0 … 6 극대거성, 페이스마다 = 한 턴에 두 번) 수치는 자라며 얻은 보너스로 센다 (모두 0/0/0에서)
// 2026-12-07 만든 사람 (다시): 거성도 뺐다 — 무거운 별은 주계열성에서 바로 초거성이 되어 초신성·중성자별로 끝난다 (거성은 백색왜성으로 끝나는 가벼운 별의 단계)
// 2026-12-16 만든 사람: 거성을 다시 넣는다 (주계열성과 초거성 사이). 놓으면 바로 분자운이 되니 자라는 횟수(놓은 뒤 네 번)는 그대로다
export const HALO_STAGES = ['dm_halo', 'dm_cloud', 'dm_protostar', 'dm_mainseq', 'dm_giant', 'dm_supergiant'];
export const HALO_LAST = HALO_STAGES.length - 1;
{
  const halo = BY_ID.get('dm_halo')!;
  const names = ['암흑 헤일로', '분자운', '원시별', '주계열성', '거성', '초거성'];
  HALO_STAGES.forEach((id, i) => {
    if (i === 0) return;
    const last = i === HALO_LAST;
    BY_ID.set(id, {
      ...halo,
      id,
      name: names[i],
      // 자랄 때마다 코스트가 1 오른다 (2026-12-06 만든 사람). 쓰러지면 남는 백색왜성의 코스트, 블랙홀이 삼킬 때의 피해에도 쓰인다
      cost: halo.cost + i,
      short: last ? '다음 턴에 죽는다' : `자라는 중 ${i}/${HALO_LAST}`,
    });
  });
  // 지난 판의 극대거성: 이어 하던 판이나 기록을 읽을 때 깨지지 않게만 둔다 (단계 목록에는 없다)
  BY_ID.set('dm_hypergiant', { ...halo, id: 'dm_hypergiant', name: '극대거성', cost: halo.cost + 6, short: '다음 턴에 죽는다' });
  // 블랙홀 (2026-12-17 만든 사람: 중력 붕괴가 거성·초거성을 바로 블랙홀로. 비용 5의 유닛으로 친다, 싸우지도 맞지도 않는다).
  // 판에서는 별의 죽음 카드(PendingStar 'hole')로 칸을 차지하고 다음 턴에 터진 뒤 사라진다. 이 정의는 상세 화면과 덧붙임용 (카드 목록에는 없다)
  BY_ID.set('dm_hole', { ...halo, id: 'dm_hole', name: '블랙홀', rarity: 'U', cost: 5, atk: 0, def: 0, hp: 0, family: '버티기', text: '다음 턴에 가까운 유닛을 삼켜 그 비용만큼 상대 라이프를 깎고 내 라이프를 회복한 뒤 사라진다.', short: '삼키고 라이프 흡수', ability: undefined } as CardDef);
  // 지난 판의 백색왜성 셋 (3·4·5코): 이어 하던 판을 읽을 때 깨지지 않게 지금의 한 종류로 읽는다 (2026-12-17)
  const dwarf = BY_ID.get('dm_dwarf')!;
  for (const old of ['dm_dwarf3', 'dm_dwarf4', 'dm_dwarf5']) BY_ID.set(old, { ...dwarf, id: old });
}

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
  text: '이번 턴 유닛은 장비를 잃거나 빼앗기지 않는다.',
});

export const CARDS: CardDef[] = [...BY_ID.values()];

/** 등급마다 덱에 넣을 수 있는 최대 장 수: 커먼 5 · 언커먼 4 · 레어 3 · 유니크 2
 *  (2027-01-02 만든 사람: '포함할 수 있는 카드 수 제한을 커먼부터 각각 5,4,3,2로 바꾸자'. 2026-12-15에는 4 · 3 · 2 · 1).
 *  숨은 덱(암흑물질)은 헤일로 한 종류로 짓는 덱이라 따지지 않는다 */
export const RARITY_LIMIT: Record<Rarity, number> = { C: 5, UC: 4, R: 3, U: 2, E: 99 }; // 이벤트는 장 수를 따지지 않는다 (암흑 헤일로 15장)
/** 등급 점수 (2026-12-16 만든 사람: 커먼 2 · 언커먼 3 · 레어 4 · 유니크 5). 덱의 등급 점수 = 카드마다 점수 × 장 수의 합 */
export const RARITY_POINTS: Record<Rarity, number> = { C: 2, UC: 3, R: 4, U: 5, E: 3 }; // 이벤트 3 (2026-12-16 만든 사람)
export const deckRarityPoints = (deck: DeckDef): number => listPoints(deck.cards);

// ── 덱 짜기 (2026-12-19 만든 사람: 기본 덱에서 카드 구성을 바꿔 내 덱으로) ──
/** 카드 목록: [카드 id, 장 수] */
export type CardList = [string, number][];
/** 덱은 34장, 덱 점수는 120 이하 (모든 판) */
export const DECK_SIZE = 34;
export const DECK_POINT_CAP = 120;
/** 카드 목록의 등급 점수 합 */
export const listPoints = (cards: CardList): number => cards.reduce((a, [id, n]) => a + (BY_ID.get(id)?.rarity ? RARITY_POINTS[BY_ID.get(id)!.rarity!] * n : 0), 0);
/** 기본 덱을 바탕으로 내 덱을 만들 때 넣을 수 있는 카드: 그 기본 덱에 든 카드와 그 세력의 시즌 카드 (한 세력), 그리고 중립 카드 */
export const deckPool = (base: string): string[] => [...getDeck(base).cards.filter(([id, n]) => n > 0 || !!BY_ID.get(id)?.season).map(([id]) => id), ...NEUTRAL_CARDS];
/** 그 시즌의 카드 (모든 세력) */
export const seasonCards = (season: number): string[] => [...BY_ID.values()].filter((c) => c.season === season).map((c) => c.id);
/** 기본 덱 base를 바탕으로 짠 카드 목록의 문제 (없으면 빈 배열). 고를 수 있는 네 덱만 고쳐 쓸 수 있다 */
export function listProblems(base: string, cards: CardList): string[] {
  if (!DECKS.some((d) => d.id === base)) return ['고쳐 쓸 수 없는 덱이다'];
  const pool = new Set(deckPool(base));
  const out: string[] = [];
  let total = 0;
  for (const [id, n] of cards) {
    if (n <= 0) continue;
    total += n;
    const d = BY_ID.get(id);
    if (!d || !pool.has(id)) out.push(`${d?.name ?? id}: 이 덱에 넣을 수 없는 카드`);
    else if (d.rarity && n > RARITY_LIMIT[d.rarity]) out.push(`${d.name}: ${n}장 (최대 ${RARITY_LIMIT[d.rarity]}장)`);
  }
  if (total !== DECK_SIZE) out.push(`${total}장 (${DECK_SIZE}장이어야 한다)`);
  const pts = listPoints(cards);
  if (pts > DECK_POINT_CAP) out.push(`덱 점수 ${pts} (${DECK_POINT_CAP} 이하)`);
  return out;
}
/** 덱이 등급 제한을 어기는 카드 (없으면 빈 배열) */
export function rarityProblems(deck: DeckDef): string[] {
  const out: string[] = [];
  for (const [id, n] of deck.cards) {
    if (n <= 0) continue;
    const d = BY_ID.get(id);
    if (!d) continue;
    if (!d.rarity) out.push(`${d.name}: 등급 없음`);
    else if (n > RARITY_LIMIT[d.rarity]) out.push(`${d.name}: ${n}장 (등급 ${d.rarity} 최대 ${RARITY_LIMIT[d.rarity]}장)`);
  }
  return out;
}

/** 대전에서 상대에게 보내는 상태의 가린 카드 (상대 손 안·덱·뒷면 전술, 내 덱 순서). 카드 목록에는 넣지 않는다 (2026-12-04) */
export const HIDDEN = 'hidden';
const HIDDEN_DEF = { id: HIDDEN, name: '뒷면 카드', kind: 'spell', cost: 0, faction: '중립', text: '', short: '' } as unknown as CardDef;

export function getDef(id: string): CardDef {
  if (id === HIDDEN) return HIDDEN_DEF;
  let d = BY_ID.get(id);
  if (!d && id.startsWith(ALLOY)) {
    d = makeAlloy(id);
    BY_ID.set(id, d);
  }
  if (!d && id.startsWith(BURST)) {
    d = makeBurst(id);
    BY_ID.set(id, d);
  }
  if (!d) throw new Error(`알 수 없는 카드: ${id}`);
  return d;
}

// ── 초신성 폭발 (2026-12-17 만든 사람): 초거성이 터지며 손에 남기는 전술. 그때의 공격·방어가 카드에 박힌다 ──
// ID는 'dm_burst:<피해>:<올릴 수치>'. 합금처럼 상태에는 이 문자열만 남고 정의는 그때그때 만든다. 그림은 'dm_burst'
export const BURST = 'dm_burst:';
export const burstId = (dmg: number, gift: number): string => `${BURST}${Math.max(0, dmg)}:${Math.max(0, gift)}`;
export const burstParts = (id: string): { dmg: number; gift: number } => {
  const [dmg, gift] = id.slice(BURST.length).split(':').map(Number);
  return { dmg: dmg || 0, gift: gift || 0 };
};
// 2026-12-17 만든 사람: 문구는 '별의 공격력만큼 … 방어력만큼 …' 그대로 (카드마다 같다). 박힌 숫자는 상세의 수치 줄(공격·방어)과 손 안 문구로 보인다
function makeBurst(id: string): CardDef {
  const base = BY_ID.get('dm_burst')!;
  const { dmg, gift } = burstParts(id);
  return { ...base, id, short: `상대 스탯 −${dmg} · 내 스탯 +${gift}` } as CardDef;
}

// ── 합금 장비 (용광로): 손의 장비 2~3장을 합친 카드 ──
// ID는 'alloy:<장비ID>+<장비ID>[+<장비ID>]'. 상태에는 이 문자열만 남고 정의는 그때그때 만든다.
// 수치는 합친 장비들의 합 (보너스 없음), 비용은 합 − 2. 이름은 종류와 장수에 상관없이 '합금' (2026-12-03 만든 사람, 전에는 '벼린 ○○'·'명장의 ○○').
export const ALLOY = 'alloy:';
export const alloyParts = (id: string): string[] => (id.startsWith(ALLOY) ? id.slice(ALLOY.length).split('+') : []);
export const alloyId = (parts: string[]): string => ALLOY + parts.join('+');
/** 이 강화 카드가 그 장비이거나, 그 장비를 품은 합금인가 (철근의 '깨지지 않는다' 등) */
export const itemHas = (defId: string, part: string): boolean => defId === part || alloyParts(defId).includes(part);

function makeAlloy(id: string): ItemDef {
  const parts = alloyParts(id).map((p) => getDef(p) as ItemDef);
  const sum = (k: 'atk' | 'def' | 'hp' | 'coins') => parts.reduce((n, p) => n + (p[k] ?? 0), 0);
  const atk = sum('atk'), def = sum('def'), hp = sum('hp'), coins = sum('coins');
  const unbreakable = parts.some((p) => p.id === 'rebar');
  // 운철 검을 녹인 합금도 공격할 때 처음 친 유닛의 스탯을 깎는다 (시즌 1)
  const grows = parts.some((p) => p.id === 'meteoric_sword');
  const lines: string[] = [];
  if (atk && atk === def) lines.push(`공격·방어 +${atk}`);
  else {
    if (atk) lines.push(`공격 +${atk}`);
    if (def) lines.push(`방어 +${def}`);
  }
  if (hp) lines.push(`체력 +${hp}`);
  if (coins) lines.push(`동전 +${coins}`);
  const stat = lines.join(', ');
  const names = parts.map((p) => p.name);
  // 받침이 있으면 '과'·'을', 없으면 '와'·'를'
  const batchim = (w: string) => {
    const c = w.charCodeAt(w.length - 1) - 0xac00;
    return c >= 0 && c <= 11171 && c % 28 !== 0;
  };
  const joined = names.length === 2 ? `${names[0]}${batchim(names[0]) ? '과' : '와'} ${names[1]}` : names.join(', ');
  const obj = batchim(names[names.length - 1]) ? '을' : '를';
  return {
    id,
    kind: 'item',
    sub: '장비',
    name: '합금',
    // 2026-12-18 만든 사람: 효과로 생기는 카드에도 등급 (용광로가 장비 2~3장을 녹여 만든다 → 레어)
    rarity: 'R',
    faction: parts[0].faction,
    cost: Math.max(0, parts.reduce((n, p) => n + p.cost, 0) - 2),
    text: `${stat}.${unbreakable ? ' 깨지지 않는다.' : ''}${grows ? ' 공격할 때 결투마다 처음 친 유닛의 무작위 스탯 −1.' : ''} ${joined}${obj} 녹여 합친 장비.`,
    short: `${stat}${unbreakable ? ', 안 깨짐' : ''}${grows ? ', 공격할 때 친 유닛 스탯 −1' : ''}`,
    atk: atk || undefined,
    def: def || undefined,
    hp: hp || undefined,
    coins: coins || undefined,
  };
}

export function getDeck(id: string): DeckDef {
  const d = DECKS.find((x) => x.id === id) ?? SECRET_DECKS.find((x) => x.id === id);
  if (!d) throw new Error(`알 수 없는 덱: ${id}`);
  return d;
}

/** 보너스 카드 후보: 지형을 뺀 모든 카드 종류 (2026-12-03부터 덱에 지형 카드가 없다) */
// 보너스 카드 후보 (2026-12-08 만든 사람: 덱에서 쓰지 않는 카드가 섞이면 안 된다 — 리벳 고정, 마천루(골조가 올라간 모습)가 나왔다):
// 보이는 네 덱에 1장 이상 든 카드만 (지형·암흑물질 제외)
const IN_DECKS = new Set(DECKS.flatMap((d) => d.cards.filter(([, n]) => n > 0).map(([id]) => id)));
// 2026-12-14 만든 사람: 건축물은 보너스로 뽑지 않는다 (같은 건축물 두 장이 겹치거나 겹치지 않는 문제가 생기지 않게)
export const BONUS_POOL: string[] = CARDS.filter((c) => c.kind !== 'terrain' && c.kind !== 'site' && c.faction !== '암흑물질' && IN_DECKS.has(c.id)).map((c) => c.id);

