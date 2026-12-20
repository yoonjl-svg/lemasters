// 내 카드, 내 덱, 재화 (2026-12-19 만든 사람: 기본 덱에서 카드 구성을 바꿔 저장하고 그 덱으로 둔다.
// 재화는 둘: 카드를 사는 은화, 뽑기에 쓰는 정수). 기기 안에만 저장한다.
// 처음 가진 카드 = 고를 수 있는 네 기본 덱의 카드 그대로. 사거나 뽑거나 보상으로 받은 카드가 더해진다.
import { DECKS, RARITY_LIMIT, getDeck, getDef, listProblems, type CardList } from '../engine';

export interface MyDeck {
  id: string;
  /** 바탕 기본 덱 (세력) */
  base: string;
  name: string;
  cards: CardList;
}
/** 받을 것: 카드 한 장, 은화, 정수 */
export interface Prize {
  card?: string;
  silver?: number;
  essence?: number;
  /** 배지 (내 정보 profile.ts가 받는다. 여기 give()는 건너뛴다) */
  face?: string;
}
interface Store {
  /** 기본 덱 밖으로 더 가진 장 수 (보상·사기·뽑기) */
  extra: Record<string, number>;
  decks: MyDeck[];
  /** 세력마다 쓰는 내 덱 id (없으면 기본 덱) */
  active: Record<string, string>;
  /** 받은 보상 (튜토리얼 레슨 id) */
  rewards: string[];
  /** 보상 표의 판 (2: 은화·정수로 바꾼 표, 2026-12-19) */
  rv: number;
  silver: number;
  essence: number;
  /** 첫 승·첫 판 보상을 받은 날 (YYYY-MM-DD, 기기 시각) */
  winDay: string;
  playDay: string;
  /** 지금까지 쓴 은화·정수, 내 덱을 만든 적이 있나 (등급 조건, 2026-12-20) */
  spentSilver: number;
  spentEssence: number;
  made: boolean;
  /** 배지 효과로 더 받을 정수의 모자란 몫 (1이 차면 준다. 회로 사냥개 '정수 +5%') */
  essFrac: number;
}

/** 세력마다 저장할 수 있는 내 덱 수 */
export const MAX_MY_DECKS = 3;
/** 은화로 카드 사기 (2026-12-19). 커먼은 기본 덱에 넉넉해 사고팔지 않는다 */
export const PRICE: Partial<Record<string, number>> = { UC: 60, R: 150, U: 400 };
/** 뽑기: 정수 10으로 1장, 언커먼 이상만. 장 수 제한이 찬 카드가 나오면 은화로 */
export const DRAW_COST = 10;
export const DRAW_ODDS: [string, number][] = [
  ['UC', 70],
  ['R', 25],
  ['U', 5],
];
export const DUP_SILVER: Partial<Record<string, number>> = { UC: 20, R: 50, U: 150 };
/** AI와 둔 판의 보상: 승리·패배 은화, 그날 첫 승 은화 더, 그날 첫 판 정수 */
export const PRIZE = { win: 15, lose: 5, firstWin: 30, firstPlay: 5 };

const KEY = 'materials-collection';
/** 처음 보상 표 (카드): 은화·정수 표로 바꿀 때 거둬들인다 */
const OLD_REWARDS: Record<string, string> = { attack: 'glass_butterfly', duel: 'mirror_shieldbearer', cost: 'glass_paladin', tactic: 'staining', land: 'crane_giant', ability: 'prism_priest', final: 'mirage' };
let store: Store | null = null;

function load(): Store {
  if (store) return store;
  let s: Partial<Store> = {};
  try {
    s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    /* 저장소를 못 쓰면 빈 것으로 */
  }
  store = { extra: s.extra ?? {}, decks: s.decks ?? [], active: s.active ?? {}, rewards: s.rewards ?? [], rv: s.rv ?? 1, silver: s.silver ?? 0, essence: s.essence ?? 0, winDay: s.winDay ?? '', playDay: s.playDay ?? '', spentSilver: s.spentSilver ?? 0, spentEssence: s.spentEssence ?? 0, made: s.made ?? (s.decks?.length ?? 0) > 0, essFrac: s.essFrac ?? 0 };
  // 보상 표가 바뀌었다 (2026-12-19 만든 사람: 커먼을 더 받아도 쓸 데가 없다 → 은화·정수): 받은 카드를 거두고 새 표로 다시 준다
  if (store.rv < 2) {
    for (const k of store.rewards) {
      const id = OLD_REWARDS[k];
      if (id && store.extra[id]) store.extra[id] -= 1;
    }
    store.rewards = [];
    store.rv = 2;
    save();
  }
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
/** 기본 덱 밖에서 얻은 장 수 (보상 · 사기 · 뽑기) */
export const extraOf = (id: string): number => load().extra[id] ?? 0;
/** 그 카드를 더 가질 수 있는 장 수 (등급 제한까지) */
const room = (id: string): number => {
  const r = getDef(id).rarity;
  return r ? RARITY_LIMIT[r] - owned(id) : 0;
};

// ── 재화 ──
export const wallet = (): { silver: number; essence: number } => ({ silver: load().silver, essence: load().essence });
/** 지금까지 쓴 은화·정수와 내 덱을 만든 적이 있는지 (등급 조건) */
export const spentSoFar = (): { silver: number; essence: number; madeDeck: boolean } => ({ silver: load().spentSilver, essence: load().spentEssence, madeDeck: load().made });
/** 받을 것을 받는다 */
export function give(p: Prize): void {
  const s = load();
  if (p.card) s.extra[p.card] = (s.extra[p.card] ?? 0) + 1;
  s.silver += p.silver ?? 0;
  s.essence += p.essence ?? 0;
  save();
}
/** 보상을 이미 받았는가 / 받았다고 적는다 */
export const rewarded = (key: string): boolean => load().rewards.includes(key);
export function markRewarded(key: string): void {
  const s = load();
  if (!s.rewards.includes(key)) s.rewards.push(key);
  save();
}
const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** AI와 둔 판이 끝났다: 보상을 주고 무엇을 받았는지 돌려준다. silverMul: 은화에 곱할 배지 효과 (리벳 병정 1.05, 반올림) */
/** 판 보상. 배지 효과는 곱한다: 은화는 반올림 (리벳 병정 '은화 +5%'),
 *  정수는 판 보상이 그날 첫 판 5뿐이라 반올림하면 늘 5 → 모자란 몫을 모아 1이 차면 더 준다 (회로 사냥개 '정수 +5%', 2026-12-20) */
export function gamePrize(win: boolean, silverMul = 1, essMul = 1): { silver: number; essence: number; firstWin: boolean; firstPlay: boolean } {
  const s = load();
  const day = today();
  const firstWin = win && s.winDay !== day;
  const firstPlay = s.playDay !== day;
  const silver = Math.round(((win ? PRIZE.win : PRIZE.lose) + (firstWin ? PRIZE.firstWin : 0)) * silverMul);
  let essence = firstPlay ? PRIZE.firstPlay : 0;
  if (essence && essMul > 1) {
    const extra = essence * (essMul - 1) + s.essFrac;
    essence += Math.floor(extra + 1e-9);
    s.essFrac = Math.round((extra - Math.floor(extra + 1e-9)) * 1000) / 1000;
  }
  if (firstWin) s.winDay = day;
  if (firstPlay) s.playDay = day;
  give({ silver, essence });
  return { silver, essence, firstWin, firstPlay };
}
/** 은화로 살 수 있는 값 (살 수 없으면 null: 커먼, 등급 제한까지 다 가졌을 때) */
export const priceOf = (id: string): number | null => {
  const p = PRICE[getDef(id).rarity ?? ''];
  return p !== undefined && room(id) > 0 ? p : null;
};
/** 은화로 카드 한 장을 산다 */
export function buy(id: string): boolean {
  const p = priceOf(id);
  const s = load();
  if (p === null || s.silver < p) return false;
  s.silver -= p;
  s.spentSilver += p;
  s.extra[id] = (s.extra[id] ?? 0) + 1;
  save();
  return true;
}
/** 뽑을 수 있는 카드: 네 기본 덱의 언커먼 이상 */
const drawPool = (rarity: string): string[] => [...new Set(DECKS.flatMap((d) => d.cards.filter(([id, n]) => n > 0 && getDef(id).rarity === rarity).map(([id]) => id)))];
/** 정수로 한 장 뽑는다. 장 수 제한이 찼으면 카드 대신 은화 */
export function draw(): { id: string; silver: number } | null {
  const s = load();
  if (s.essence < DRAW_COST) return null;
  s.essence -= DRAW_COST;
  s.spentEssence += DRAW_COST;
  let roll = Math.random() * 100;
  const rarity = DRAW_ODDS.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'UC';
  const pool = drawPool(rarity);
  const id = pool[Math.floor(Math.random() * pool.length)];
  let silver = 0;
  if (room(id) > 0) s.extra[id] = (s.extra[id] ?? 0) + 1;
  else {
    silver = DUP_SILVER[rarity] ?? 0;
    s.silver += silver;
  }
  save();
  return { id, silver };
}

// ── 내 덱 ──
export const myDecks = (base: string): MyDeck[] => load().decks.filter((d) => d.base === base);
export const findDeck = (id: string): MyDeck | undefined => load().decks.find((d) => d.id === id);
/** 내 덱을 쓸 수 없는 까닭 (규칙, 그리고 가진 장 수보다 많이 넣은 카드). 없으면 빈 배열 */
export function deckIssues(base: string, cards: CardList): string[] {
  const over = cards.filter(([id, n]) => n > owned(id)).map(([id]) => `${getDef(id).name}: 가진 카드 ${owned(id)}장`);
  return [...over, ...listProblems(base, cards)];
}
/** 그 세력에서 쓰는 내 덱 (기본 덱을 쓰거나, 쓸 수 없게 된 덱이면 undefined) */
export const activeDeck = (base: string): MyDeck | undefined => {
  const d = findDeck(load().active[base] ?? '');
  return d && !deckIssues(d.base, d.cards).length ? d : undefined;
};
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
  s.made = true;
  save();
  return d;
}
/** 내 덱 이름 바꾸기 (2026-12-20 만든 사람): 공백 하나로, 12글자까지. 비면 그대로 */
export const DECK_NAME_MAX = 12;
export function renameDeck(id: string, name: string): void {
  const d = findDeck(id);
  const t = name.replace(/\s+/g, ' ').trim().slice(0, DECK_NAME_MAX);
  if (!d || !t) return;
  d.name = t;
  save();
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
