// 내 카드, 내 덱, 재화 (2026-12-19 만든 사람: 기본 덱에서 카드 구성을 바꿔 저장하고 그 덱으로 둔다.
// 재화는 둘: 카드를 사는 은화, 뽑기에 쓰는 정수). 기기 안에만 저장한다.
// 처음 가진 카드 = 고를 수 있는 네 기본 덱의 카드 그대로. 사거나 뽑거나 보상으로 받은 카드가 더해진다.
import { DECKS, NEUTRAL_CARDS, getDeck, getDef, listProblems, scenarioOf, seasonCards, type CardList } from '../engine';

export interface MyDeck {
  id: string;
  /** 바탕 기본 덱 (세력) */
  base: string;
  name: string;
  cards: CardList;
  /** 덱의 표지로 고른 카드 (2027-01-01 만든 사람: ''34장' 명패 대신 프로필 카드 등록하게 하자'). 없으면 가장 비싼 카드 */
  cover?: string;
}
/** 받을 것: 카드 한 장, 은화, 정수 */
export interface Prize {
  card?: string;
  /** 카드 여러 장 [카드 id, 장 수] (시나리오 단계의 보상, 2027-01-01) */
  cards?: [string, number][];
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
  /** 출전 덱이 무작위일 때 세력마다 쓸 덱 (내 덱 id, 기본 덱이면 ''). 정해 둔 적이 없는 세력은 여기에 없고, 그 세력에서 마지막으로 출전한 덱을 따라간다.
   *  2027-01-02 만든 사람: '기본 세팅은 자기가 쓴 마지막 덱으로 나오고 마지막 덱이 없으면 기본 덱으로 나오되 한번 그걸 바꿔두면은 그냥 그 상태가 저장돼 있게' */
  rnd: Record<string, string>;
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
  /** 시즌의 새 카드를 넣은 내 덱을 저장한 횟수 (이리스의 의뢰 '새 카드를 넣은 내 덱 저장', 2027-01-01) */
  seasonSaves: number;
  /** 더는 새 카드가 아닌 것 (2027-01-01 덱 틀의 'New' 딱지). 덱에 넣어 저장했거나, 덱 틀에서 한 번 눌렀거나, 딱지를 본 채 덱 틀을 닫은 카드.
   *  만든 사람: '안 쓸 카드인데 계속 붙는 것도 좀' → 처음엔 덱에 넣어 저장할 때까지 붙어 있었다 */
  tried: string[];
  /** 배지 효과로 더 받을 정수의 모자란 몫 (1이 차면 준다. 회로 사냥개 '정수 +5%') */
  essFrac: number;
}

/** 저장할 수 있는 내 덱 수: 세력을 가리지 않고 모두 합쳐 열둘 (덱 보관함의 둘째 · 셋째 줄, 한 줄에 여섯).
 *  2027-01-02 만든 사람: '커스텀한 덱은 그 아랫줄부터 … 세 번째 줄도 다 차면은 이제 덱을 지워야만 새로 추가할 수 있게 알림 메시지가 뜨는 거야'.
 *  전에는 세력마다 셋이었다 (합치면 똑같이 열둘이라, 옛 기기의 덱이 넘치는 일은 없다) */
export const MAX_MY_DECKS = 12;
/** 은화로 카드 사기: 커먼 10 · 언커먼 60 · 레어 300. 유니크는 팔지 않는다 (2027-01-02 만든 사람).
 *  · 기준: '사서 조합하는 쪽이 확실히 이득이지만 확률 때문에 망설여지는 정도가 되어야 해.' 같은 등급 셋을 가속기에 넣으면 한 등급 위가 나오니,
 *    셋의 값이 한 등급 위 한 장의 값보다 뚜렷이 싸야 한다: 커먼 셋 30 < 언커먼 60, 언커먼 셋 180 < 레어 300.
 *  · '차라리 유니크는 팔지 않고 커먼을 파는 걸로 할까?' → '10 60 300은 어때. 언커먼은 실제로 덱에 영향을 많이 줄 수 있기 때문'.
 *    유니크는 레어 셋을 넣어 만들거나(그 세력의 유니크가 나온다) 뽑는다.
 *  · 장 수 제한은 없다: 남는 카드는 가속기의 재료다.
 *  거쳐 온 값: 2026-12-19 언커먼 60 · 레어 150 · 유니크 400 (커먼은 팔지 않음, 등급 제한까지) */
export const PRICE: Partial<Record<string, number>> = { C: 10, UC: 60, R: 300 };
/** 중립 카드는 더 비싸다: 언커먼 100 · 레어 400 (2027-01-02 만든 사람: '중립은 더 비싸야하지 않을까?' → '100, 400으로 하자').
 *  한 장만 사도 네 세력의 내 덱에 모두 넣을 수 있기 때문이다. 여기에 없는 등급은 세력 카드의 값을 따른다.
 *  알아 둘 것: 중립 레어가 하나뿐이라 중립 언커먼 셋(300)을 가속기에 넣으면 그 레어(400)가 확정으로 나온다 */
export const NEUTRAL_PRICE: Partial<Record<string, number>> = { UC: 100, R: 400 };
/** 그 카드에 매긴 값 (팔지 않는 카드면 undefined). 시즌이 열렸는지는 보지 않는다 */
export const priceTag = (id: string): number | undefined => {
  const r = getDef(id).rarity ?? '';
  return NEUTRAL_CARDS.includes(id) ? (NEUTRAL_PRICE[r] ?? PRICE[r]) : PRICE[r];
};
/** 뽑기: 정수 10으로 1장, 언커먼 이상만. 덱에 넣을 수 있는 장 수를 넘겨도 카드는 그대로 갖는다
 *  (2026-12-26 만든 사람: 중복해서 가질 수 있다, 몇 장 넣을지는 다른 문제. 전에는 은화로 바꿔 주었다) */
export const DRAW_COST = 10;
export const DRAW_ODDS: [string, number][] = [
  ['UC', 70],
  ['R', 25],
  ['U', 5],
];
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
  store = { extra: s.extra ?? {}, decks: s.decks ?? [], active: s.active ?? {}, rnd: s.rnd ?? {}, rewards: s.rewards ?? [], rv: s.rv ?? 1, silver: s.silver ?? 0, essence: s.essence ?? 0, winDay: s.winDay ?? '', playDay: s.playDay ?? '', spentSilver: s.spentSilver ?? 0, spentEssence: s.spentEssence ?? 0, made: s.made ?? (s.decks?.length ?? 0) > 0, seasonSaves: s.seasonSaves ?? 0, tried: s.tried ?? [...new Set((s.decks ?? []).flatMap((d: MyDeck) => d.cards.filter(([, n]) => n > 0).map(([id]) => id)))], essFrac: s.essFrac ?? 0 };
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
/** 그 카드들은 이제 새 카드가 아니다 (덱 틀에서 눌렀거나, 딱지를 본 채 덱 틀을 닫았다) */
export function markSeen(ids: string[]): void {
  const s = load();
  let n = 0;
  for (const id of ids) if (!s.tried.includes(id)) n = s.tried.push(id);
  if (n) save();
}
/** 새 카드인가: 기본 덱에 없던 카드를 얻었고, 아직 덱 틀에서 눌러 보지도 덱에 넣어 저장하지도 않았다 (덱 틀의 선반에 'New' 딱지) */
export const isNewCard = (id: string): boolean => baseCount(id) === 0 && (load().extra[id] ?? 0) > 0 && !load().tried.includes(id);
/** 기본 덱 밖에서 얻은 장 수 (보상 · 사기 · 뽑기) */
export const extraOf = (id: string): number => load().extra[id] ?? 0;

// ── 재화 ──
export const wallet = (): { silver: number; essence: number } => ({ silver: load().silver, essence: load().essence });
/** 지금까지 쓴 은화·정수와 내 덱을 만든 적이 있는지 (등급 조건) */
export const spentSoFar = (): { silver: number; essence: number; madeDeck: boolean; seasonSaves: number } => ({ silver: load().spentSilver, essence: load().spentEssence, madeDeck: load().made, seasonSaves: load().seasonSaves });
/** 받을 것을 받는다 */
export function give(p: Prize): void {
  const s = load();
  if (p.card) s.extra[p.card] = (s.extra[p.card] ?? 0) + 1;
  for (const [id, n] of p.cards ?? []) s.extra[id] = (s.extra[id] ?? 0) + n;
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
/** 은화로 살 수 있는 값 (살 수 없으면 null: 유니크, 아직 열리지 않은 시즌의 카드).
 *  가진 장 수와 상관없이 살 수 있다 (2027-01-02 만든 사람: "'다 가짐'은 아무 의미가 없어. 다 가졌다고 해도 그걸 가지고 다른 카드를 조합하기 위해서
 *  더 살 수 있잖아"). 덱에 넣을 수 있는 장 수(등급 제한)는 덱의 문제고, 남는 카드는 연금술 가속기의 재료가 된다. 전에는 등급 제한까지만 살 수 있었다 */
export const priceOf = (id: string): number | null => {
  const d = getDef(id);
  // 열리지 않은 시즌의 카드는 은화로 살 수 없다
  if (d.season && !seasonOpen(d.season)) return null;
  return priceTag(id) ?? null;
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
// ── 연금술 가속기 (2026-12-31 만든 사람: 디아블로의 호라드릭 큐브처럼. 가진 카드를 넣고 정수를 촉매로 다른 카드를 얻는다) ──
// 규칙은 세 줄이다.
//  1. 정수만 넣으면 무작위 (DRAW_ODDS).
//  2. 카드를 넣으면 닮은 카드가 나온다: 넣은 카드의 세력에서만 나오고, 꼬리표(괴수 · 인간 …)나 종류(유닛 · 전술 …)가 같으면 더 잘 나온다.
//     등급은 넣은 카드 가운데 가장 낮은 등급을 따른다. 넣은 카드와 같은 카드는 나오지 않는다.
//  3. 두 장부터는 넣은 카드의 공통점으로 좁혀진다 (2026-12-31 만든 사람: 두 장을 넣는 이익이 없다 → 선택지가 좁혀져 한 카드를 노릴 수 있게).
//     꼬리표가 겹치면 그 꼬리표를 가진 카드만, 꼬리표는 달라도 종류가 같으면 그 종류만 나온다. 그런 카드가 없으면 좁히지 않는다.
//  4. 같은 등급 세 장을 넣으면 한 등급 위가 나온다 (확정). 넣은 카드는 사라진다.
//  그래서 한 장은 바꾸기, 두 장은 노리기, 세 장은 올리기다.
/** 카드 묶음: 기본 팩과 시즌. 가속기에서 고른다. 시즌은 그 시나리오를 깨야 열린다 */
export interface Pack {
  id: string;
  name: string;
  /** 잠겨 있으면 그 까닭 */
  locked?: string;
}
export const packs = (): Pack[] => [
  { id: 'base', name: '기본 팩' },
  { id: 's1', name: '시즌 1', ...(seasonDone(1) ? {} : { locked: '시즌 1의 시나리오를 완료하면 열립니다.' }) },
];
// ── 시나리오의 진행 (2027-01-01): 깬 단계는 받은 보상 목록(rewards)에 'sc<시즌>-<단계>'로 적는다 ──
const stageKey = (season: number, n: number): string => `sc${season}-${n}`;
/** 그 시즌에서 깬 단계의 번호 */
export const clearedStages = (season: number): number[] => (scenarioOf(season)?.stages ?? []).filter((st) => load().rewards.includes(stageKey(season, st.n))).map((st) => st.n);
/** 지금 도전할 단계 (차례로 연다). 다 깼으면 null */
export const nextStage = (season: number): number | null => (scenarioOf(season)?.stages ?? []).find((st) => !load().rewards.includes(stageKey(season, st.n)))?.n ?? null;
/** 단계를 깼다고 적는다. 처음 깬 것이면 true */
export function clearStage(season: number, n: number): boolean {
  const s = load();
  const k = stageKey(season, n);
  if (s.rewards.includes(k)) return false;
  s.rewards.push(k);
  save();
  return true;
}
/** 그 시즌의 시나리오를 끝까지 깼나 (시즌이 열린다: 가속기, 은화 구매, 상대 '무작위'의 암흑물질) */
export const seasonDone = (season: number): boolean => {
  const sc = scenarioOf(season);
  return !!sc && sc.stages.every((st) => load().rewards.includes(stageKey(season, st.n)));
};
/** 그 시즌이 열렸나 (시나리오를 완료하면 열린다) */
export const seasonOpen = (season: number): boolean => !packs().find((p) => p.id === `s${season}`)?.locked;
/** 그 묶음의 카드 (기본 팩 = 네 기본 덱의 카드) */
const packCards = (pack: string): string[] => (pack === 'base' ? [...new Set(DECKS.flatMap((d) => d.cards.filter(([, n]) => n > 0).map(([id]) => id)))] : /^s\d+$/.test(pack) ? seasonCards(Number(pack.slice(1))) : []);
const RANK = ['C', 'UC', 'R', 'U'];
const tagsOf = (id: string): string[] => (getDef(id) as { tags?: string[] }).tags ?? [];
/** 재료로 넣을 수 있는 장 수: 기본 덱의 몫과 내 덱에 넣은 몫을 뺀, 남는 카드 */
export const spare = (id: string): number => {
  const s = load();
  const need = Math.max(baseCount(id), ...s.decks.map((d) => d.cards.find(([c]) => c === id)?.[1] ?? 0));
  return Math.max(0, owned(id) - need);
};
/** 남는 카드 모두 [카드, 장 수]: 세력 · 등급 · 이름 차례 */
export function spares(): [string, number][] {
  // 저장된 것에 지금은 없는 카드가 남아 있을 수 있다 (카드가 빠진 뒤의 옛 저장): 건너뛴다
  const known = (id: string) => {
    try {
      return !!getDef(id);
    } catch {
      return false;
    }
  };
  const ids = Object.keys(load().extra).filter((id) => known(id) && spare(id) > 0);
  const key = (id: string) => `${getDef(id).faction} ${RANK.indexOf(getDef(id).rarity ?? '')} ${getDef(id).name}`;
  return ids.sort((a, b) => key(a).localeCompare(key(b), 'ko')).map((id) => [id, spare(id)]);
}
/** 가속기에 넣은 것으로 무엇이 나올지 */
export interface Forecast {
  ok: boolean;
  /** 돌릴 수 없는 까닭 */
  why: string;
  /** 등급마다의 확률 (%) */
  odds: [string, number][];
  /** 같은 등급 셋이라 한 등급 올랐는가 */
  up: boolean;
  /** 나올 수 있는 세력 (재료를 넣지 않으면 비어 있다 = 모두) */
  factions: string[];
  /** 두 장부터: 좁혀진 공통점 (꼬리표들, 없으면 종류 하나). 좁혀지지 않았으면 둘 다 비어 있다 */
  focus: { tags: string[]; kind: string };
  /** 후보와 확률(%), 큰 것부터. 재료를 넣었을 때만 */
  pool: [string, number][];
  /** 후보 수 */
  count: number;
}
/** 고른 묶음들 가운데 열린 것의 카드를 모은다. 포함 시즌은 여럿을 함께 고를 수 있다 (2026-12-31 만든 사람: 다 고를 수도, 하나만 고를 수도 있다) */
function poolOf(pack: string | string[]): { cards: string[]; why: string } {
  const want = (Array.isArray(pack) ? pack : [pack]).map((id) => packs().find((x) => x.id === id));
  const open = want.filter((p): p is Pack => !!p && !p.locked);
  if (!open.length) return { cards: [], why: want.find((p) => p?.locked)?.locked ?? '포함 시즌을 골라야 합니다.' };
  return { cards: [...new Set(open.flatMap((p) => packCards(p.id)))], why: '' };
}
export function forecast(pack: string | string[], mats: string[]): Forecast {
  const none: Forecast = { ok: false, why: '', odds: [], up: false, factions: [], focus: { tags: [], kind: '' }, pool: [], count: 0 };
  const { cards, why } = poolOf(pack);
  if (why) return { ...none, why };
  if (!mats.length) return { ...none, ok: true, odds: DRAW_ODDS, count: cards.filter((id) => DRAW_ODDS.some(([r]) => r === getDef(id).rarity)).length };
  const ranks = mats.map((id) => RANK.indexOf(getDef(id).rarity ?? ''));
  if (ranks.includes(-1)) return { ...none, why: '재료로 쓸 수 없는 카드입니다.' };
  const low = Math.min(...ranks);
  const up = mats.length === 3 && ranks.every((r) => r === low);
  const out = RANK[low + (up ? 1 : 0)];
  const factions = [...new Set(mats.map((id) => getDef(id).faction as string))];
  if (!out) return { ...none, up, factions, why: '유니크보다 높은 등급은 없습니다.' };
  // 닮은 만큼 잘 나온다: 같은 세력의 재료마다 1, 꼬리표가 겹치면 +2, 종류가 같으면 +1
  const weight = (id: string) =>
    mats.reduce((w, m) => (getDef(m).faction !== getDef(id).faction ? w : w + 1 + (tagsOf(m).some((t) => tagsOf(id).includes(t)) ? 2 : 0) + (getDef(m).kind === getDef(id).kind ? 1 : 0)), 0);
  let cand = cards.filter((id) => getDef(id).rarity === out && !mats.includes(id)).map((id) => [id, weight(id)] as [string, number]).filter(([, w]) => w > 0);
  // 두 장부터는 공통점으로 좁힌다: 모두가 가진 꼬리표, 없으면 모두 같은 종류. 그런 후보가 없으면 좁히지 않는다
  const focus = { tags: [] as string[], kind: '' };
  if (mats.length >= 2) {
    const tags = tagsOf(mats[0]).filter((t) => mats.every((m) => tagsOf(m).includes(t)));
    const kind = mats.every((m) => getDef(m).kind === getDef(mats[0]).kind) ? getDef(mats[0]).kind : '';
    const byTag = tags.length ? cand.filter(([id]) => tagsOf(id).some((t) => tags.includes(t))) : [];
    const byKind = kind ? cand.filter(([id]) => getDef(id).kind === kind) : [];
    if (byTag.length) {
      cand = byTag;
      focus.tags = tags;
    } else if (byKind.length) {
      cand = byKind;
      focus.kind = kind;
    }
  }
  const total = cand.reduce((a, [, w]) => a + w, 0);
  if (!total) return { ...none, up, factions, odds: [[out, 100]], why: '이 재료로 나올 카드가 없습니다.' };
  const pool = cand.map(([id, w]) => [id, (w / total) * 100] as [string, number]).sort((a, b) => b[1] - a[1] || getDef(a[0]).name.localeCompare(getDef(b[0]).name, 'ko'));
  return { ok: true, why: '', odds: [[out, 100]], up, factions, focus, pool, count: pool.length };
}
/** 정수로 한 장 얻는다. mats = 넣은 카드 (남는 카드만, 셋까지). 넣은 카드는 사라진다 */
export function draw(pack: string | string[] = 'base', mats: string[] = []): string | null {
  const s = load();
  const f = forecast(pack, mats);
  if (s.essence < DRAW_COST || !f.ok || mats.length > 3) return null;
  if (mats.some((id) => mats.filter((m) => m === id).length > spare(id))) return null;
  let id: string;
  if (!mats.length) {
    let roll = Math.random() * 100;
    const rarity = DRAW_ODDS.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'UC';
    const pool = poolOf(pack).cards.filter((c) => getDef(c).rarity === rarity);
    id = pool[Math.floor(Math.random() * pool.length)];
  } else {
    let roll = Math.random() * 100;
    id = (f.pool.find(([, w]) => (roll -= w) < 0) ?? f.pool[f.pool.length - 1])[0];
    for (const m of mats) s.extra[m] -= 1;
  }
  s.essence -= DRAW_COST;
  s.spentEssence += DRAW_COST;
  s.extra[id] = (s.extra[id] ?? 0) + 1;
  save();
  return id;
}

// ── 내 덱 ──
export const myDecks = (base: string): MyDeck[] => load().decks.filter((d) => d.base === base);
/** 내 덱 전부, 만든 차례로 (덱 보관함에 이 차례로 놓인다) */
export const allMyDecks = (): MyDeck[] => load().decks.filter((d) => DECKS.some((b) => b.id === d.base));
/** 내 덱 자리가 가득 찼나: 덱을 지워야 새로 만들 수 있다 */
export const decksFull = (): boolean => allMyDecks().length >= MAX_MY_DECKS;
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
/** 출전 덱이 무작위일 때 그 세력에서 쓸 내 덱 (기본 덱이면 undefined).
 *  덱 보관함에서 정해 두었으면 그 덱, 정해 둔 적이 없으면 그 세력에서 마지막으로 출전한 덱(없으면 기본 덱).
 *  정해 둔 덱이 쓸 수 없게 되었으면(가진 것보다 많이 든 옛 덱) 기본 덱. 지운 덱은 정해 둔 것도 함께 지워져 다시 마지막 출전 덱을 따라간다 */
export const randomDeck = (base: string): MyDeck | undefined => {
  const pick = load().rnd[base];
  if (pick === undefined) return activeDeck(base);
  const d = pick ? findDeck(pick) : undefined;
  return d && d.base === base && !deckIssues(d.base, d.cards).length ? d : undefined;
};
export const randomList = (base: string): CardList | null => randomDeck(base)?.cards ?? null;
/** 무작위일 때 그 세력에서 쓸 덱을 정해 둔다 (id가 ''이면 기본 덱). 한번 정하면 출전 덱을 바꿔도 그대로다 */
export function setRandomDeck(base: string, id: string): void {
  load().rnd[base] = id;
  save();
}

/** 새 내 덱: 기본 덱(또는 주어진 목록)을 복사한다. 이름은 내 덱 모두를 통틀어 비어 있는 가장 작은 번호 */
export function newDeck(base: string, from?: CardList): MyDeck {
  const s = load();
  // 덱 보관함에는 내 덱이 세력을 가리지 않고 한데 놓인다: 번호도 세력을 가리지 않고 센다 (전에는 세력마다 '내 덱 1'이 있었다)
  const used = new Set(allMyDecks().map((d) => d.name));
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
const RARITY_RANK: Record<string, number> = { C: 0, UC: 1, R: 2, U: 3 };
/** 덱의 표지: 고른 카드가 덱에 들어 있으면 그 카드, 아니면 가장 비싼 카드 (같으면 등급이 높은 것, 유닛, 이름 차례).
 *  표지는 비어 있을 수 없어서 고르지 않아도 늘 하나가 보인다 */
export function coverOf(cards: CardList, chosen = ''): string {
  const inDeck = cards.filter(([, n]) => n > 0).map(([id]) => getDef(id));
  if (chosen && inDeck.some((d) => d.id === chosen)) return chosen;
  const best = [...inDeck].sort((a, b) => b.cost - a.cost || (RARITY_RANK[b.rarity ?? 'C'] ?? 0) - (RARITY_RANK[a.rarity ?? 'C'] ?? 0) || Number(b.kind === 'unit') - Number(a.kind === 'unit') || a.name.localeCompare(b.name, 'ko'))[0];
  return best?.id ?? '';
}
export function saveDeck(id: string, cards: CardList, cover = ''): void {
  const d = findDeck(id);
  if (!d) return;
  d.cards = cards.filter(([, n]) => n > 0);
  if (cover) d.cover = cover;
  else delete d.cover;
  if (d.cards.some(([cid]) => !!getDef(cid).season)) load().seasonSaves += 1;
  for (const [cid] of d.cards) if (!load().tried.includes(cid)) load().tried.push(cid);
  save();
}
export function removeDeck(id: string): void {
  const s = load();
  const d = findDeck(id);
  if (!d) return;
  s.decks = s.decks.filter((x) => x.id !== id);
  if (s.active[d.base] === id) delete s.active[d.base];
  if (s.rnd[d.base] === id) delete s.rnd[d.base];
  save();
}
