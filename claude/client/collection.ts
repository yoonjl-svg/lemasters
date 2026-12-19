// 내 카드와 내 덱 (2026-12-19 만든 사람: 기본 덱에서 카드 구성을 바꿔 저장하고 그 덱으로 둔다).
// 기기 안에만 저장한다. 처음 가진 카드 = 고를 수 있는 네 기본 덱의 카드 그대로, 보상으로 받은 카드가 더해진다.
import { DECKS, getDeck, type CardList } from '../engine';

export interface MyDeck {
  id: string;
  /** 바탕 기본 덱 (세력) */
  base: string;
  name: string;
  cards: CardList;
}
interface Store {
  /** 기본 덱 밖으로 더 가진 장 수 (보상) */
  extra: Record<string, number>;
  decks: MyDeck[];
  /** 세력마다 쓰는 내 덱 id (없으면 기본 덱) */
  active: Record<string, string>;
  /** 받은 보상 (튜토리얼 레슨 id) */
  rewards: string[];
}

/** 세력마다 저장할 수 있는 내 덱 수 */
export const MAX_MY_DECKS = 3;
const KEY = 'materials-collection';
let store: Store | null = null;

function load(): Store {
  if (store) return store;
  let s: Partial<Store> = {};
  try {
    s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    /* 저장소를 못 쓰면 빈 것으로 */
  }
  store = { extra: s.extra ?? {}, decks: s.decks ?? [], active: s.active ?? {}, rewards: s.rewards ?? [] };
  return store;
}
function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(load()));
  } catch {
    /* 저장이 막혀도 이번 실행 동안은 쓴다 */
  }
}

/** 기본 덱에 든 장 수 (카드는 한 세력의 기본 덱에만 든다) */
const baseCount = (id: string): number => DECKS.reduce((a, d) => a + (d.cards.find(([c]) => c === id)?.[1] ?? 0), 0);
/** 가진 장 수 */
export const owned = (id: string): number => baseCount(id) + (load().extra[id] ?? 0);
/** 카드 한 장을 받는다 */
export function grant(id: string): void {
  const s = load();
  s.extra[id] = (s.extra[id] ?? 0) + 1;
  save();
}
/** 보상을 이미 받았는가 / 받았다고 적는다 */
export const rewarded = (key: string): boolean => load().rewards.includes(key);
export function markRewarded(key: string): void {
  const s = load();
  if (!s.rewards.includes(key)) s.rewards.push(key);
  save();
}

export const myDecks = (base: string): MyDeck[] => load().decks.filter((d) => d.base === base);
export const findDeck = (id: string): MyDeck | undefined => load().decks.find((d) => d.id === id);
/** 그 세력에서 쓰는 내 덱 (기본 덱을 쓰면 undefined) */
export const activeDeck = (base: string): MyDeck | undefined => findDeck(load().active[base] ?? '');
/** 판을 열 때 넘길 카드 목록 (기본 덱이면 null) */
export const activeList = (base: string): CardList | null => activeDeck(base)?.cards ?? null;
export function setActive(base: string, id: string): void {
  const s = load();
  if (id) s.active[base] = id;
  else delete s.active[base];
  save();
}

/** 새 내 덱: 기본 덱(또는 주어진 목록)을 복사한다. 이름은 비어 있는 가장 작은 번호 */
export function newDeck(base: string, from?: CardList): MyDeck {
  const s = load();
  const used = new Set(myDecks(base).map((d) => d.name));
  let k = 1;
  while (used.has(`내 덱 ${k}`)) k++;
  const cards = (from ?? getDeck(base).cards).filter(([, n]) => n > 0).map(([id, n]) => [id, n] as [string, number]);
  const d: MyDeck = { id: `${base}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, base, name: `내 덱 ${k}`, cards };
  s.decks.push(d);
  save();
  return d;
}
export function saveDeck(id: string, cards: CardList): void {
  const d = findDeck(id);
  if (!d) return;
  d.cards = cards.filter(([, n]) => n > 0);
  save();
}
export function removeDeck(id: string): void {
  const s = load();
  const d = findDeck(id);
  if (!d) return;
  s.decks = s.decks.filter((x) => x.id !== id);
  if (s.active[d.base] === id) delete s.active[d.base];
  save();
}
