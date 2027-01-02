// 재료 상점 (2027-01-02). 은화로 카드를 사는 곳.
// 만든 사람: '재화는 둘. 카드를 사는 은화, 뽑기에 쓰는 정수' (2026-12-19), '상점에서 살 수 있는 카드 추천은 복잡하니 없애자.
//  (어차피 바로 상점 개발도 들어가야 함)' (2027-01-01), '재료상점 개발로 이어가' (2027-01-02).
//
// 연금술 가속기가 '무엇이 나올지 모르는 길'이라면 재료 상점은 '고른 것을 얻는 길'이다.
// 그래서 날마다 돌려 가며 내놓지 않고, 살 수 있는 카드를 모두 진열한다.
//  · 진열장은 재료(세력)마다 한 칸: 유리 · 강철 · 실리콘 · 플라스틱, 그리고 어느 덱에나 넣는 중립.
//  · 커먼 · 언커먼 · 레어를 판다. 유니크는 팔지 않는다: 레어 셋을 가속기에 넣어 만든다 (2027-01-02 만든 사람: '차라리 유니크는 팔지 않고
//    커먼을 파는 걸로 할까?'). 상점은 재료를 파는 곳, 가속기는 만드는 곳이다. 값은 등급으로 정해진다 (collection.ts의 PRICE).
//  · 칸마다 스무 장 안팎이라 두 줄에 다 들어가지 않는다: 진열장을 위아래로 밀어 본다 (셋째 줄의 머리가 보여 더 있음을 알린다).
//  · 카드마다 종이 값표가 달려 있다: 값 하나만. 아직 열리지 않은 시즌의 카드는 자물쇠.
//    가진 장 수는 값표에 적지 않는다 (2027-01-02 만든 사람: "'1장' 이런 식으로 써있는 게 헷갈려. 마치 상점 재고 같기도 해").
//    크게 보는 창에 '가진 장 수'로 적는다.
//  · 몇 장을 가졌든 살 수 있다. '다 가짐'이라는 말은 쓰지 않는다 (2027-01-02 만든 사람: '그건 아무 의미가 없어. 다 가졌다고 해도
//    그걸 가지고 다른 카드를 조합하기 위해서 더 살 수 있잖아'). 덱에 몇 장 넣을 수 있는지는 덱 틀이 말한다. 남는 카드는 가속기의 재료다.
//  · 카드를 누르면 크게 보는 창이 뜨고 거기서 산다. 무엇을 얼마에 사는지 보고 누르게: 그 창이 곧 확인이다.
import { DECKS, NEUTRAL_CARDS, deckPool, getDef, type CardDef } from '../engine';
import { PRICE, owned, seasonOpen, wallet } from './collection';
import { emblemSvg } from './emblem';

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const RARITY: Record<string, string> = { C: '커먼', UC: '언커먼', R: '레어', U: '유니크' };
const RANK: Record<string, number> = { R: 0, UC: 1, C: 2 };
const KIND_ORDER: Record<string, number> = { unit: 0, spell: 1, item: 2, site: 3 };
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';

/** 진열장의 칸: 네 세력과 중립 */
export const SHOP_TABS: { id: string; name: string }[] = [...DECKS.map((d) => ({ id: d.id, name: d.name })), { id: 'neutral', name: '중립' }];

/** 진열된 카드 한 장 */
export interface ShopItem {
  def: CardDef;
  price: number;
  /** 가진 장 수 */
  have: number;
  /** open = 살 수 있다, locked = 아직 열리지 않은 시즌의 카드 */
  state: 'open' | 'locked';
  /** 은화가 넉넉한가 */
  afford: boolean;
}
export function shopItem(id: string): ShopItem | null {
  const def = getDef(id);
  const price = PRICE[def.rarity ?? ''];
  if (price === undefined || !def.rarity) return null;
  const state = def.season && !seasonOpen(def.season) ? 'locked' : 'open';
  return { def, price, have: owned(id), state, afford: wallet().silver >= price };
}
/** 그 칸에 진열된 카드 (값이 있는 것: 커먼 · 언커먼 · 레어). 등급이 높은 것부터, 비용, 종류, 이름 차례. 아직 열리지 않은 시즌의 카드는 맨 뒤에 */
export function shopItems(tab: string): ShopItem[] {
  const ids = tab === 'neutral' ? NEUTRAL_CARDS : DECKS.some((d) => d.id === tab) ? deckPool(tab).filter((id) => !NEUTRAL_CARDS.includes(id)) : [];
  const items = ids.map(shopItem).filter((x): x is ShopItem => !!x);
  const key = (a: ShopItem): number => Number(a.state === 'locked');
  return items.sort(
    (a, b) =>
      key(a) - key(b) ||
      (RANK[a.def.rarity ?? ''] ?? 9) - (RANK[b.def.rarity ?? ''] ?? 9) ||
      a.def.cost - b.def.cost ||
      (KIND_ORDER[a.def.kind] ?? 9) - (KIND_ORDER[b.def.kind] ?? 9) ||
      a.def.name.localeCompare(b.def.name, 'ko'),
  );
}
/** 살 수 없는 까닭 (살 수 있으면 빈 글) */
export function shopWhy(it: ShopItem): string {
  if (it.state === 'locked') return `시즌 ${it.def.season}의 시나리오를 완료하면 살 수 있습니다.`;
  if (!it.afford) return `은화가 ${it.price - wallet().silver} 모자랍니다.`;
  return '';
}

const money = (n: number): string => `<span class="money silver"><i aria-hidden="true"></i>${n}</span>`;

export interface ShopView {
  tab: string;
  /** 카드 한 장의 너비 (탁자 눈금). 한 줄에 여덟 장이 들어가게 화면 너비에서 셈한다 */
  cw: number;
  /** 카드의 얼굴 (손 안의 카드와 같은 그림, 너비 100) */
  face: (id: string) => string;
  /** 머리글 줄의 단추들: 첫 화면, 설정, 지갑 */
  top: string;
  /** 방금 산 것 같은 알림 (없으면 안내 한 줄) */
  note: string;
}
export function shopHtml(v: ShopView): string {
  const tabs = SHOP_TABS.map((t) => `<button class="sp-tab t-${t.id}" data-act="shop-tab" data-id="${t.id}" aria-pressed="${t.id === v.tab}">${emblemSvg(t.id)}${esc(t.name)}</button>`).join('');
  const items = shopItems(v.tab)
    .map((it) => {
      const d = it.def;
      const r = RARITY[d.rarity ?? ''];
      // 값표: 값 하나만
      const tag = it.state === 'locked' ? `<span class="sp-tag">${LOCK}<b>시즌 ${d.season}</b></span>` : `<span class="sp-tag">${money(it.price)}</span>`;
      const say = it.state === 'locked' ? `시즌 ${d.season}을 완료하면 열림` : `은화 ${it.price}, 가진 장 수 ${it.have}`;
      return `<button class="sp-item s-${it.state}${it.state === 'open' && !it.afford ? ' poor' : ''} r-${d.rarity}" data-act="shop-pick" data-id="${d.id}" aria-label="${esc(d.name)}, ${r}, ${say}"><span class="sp-card">${v.face(d.id)}</span>${tag}</button>`;
    })
    .join('');
  return `<div class="select shop" style="--cw:${v.cw}px;--k:${(v.cw / 100).toFixed(3)}">
    ${v.top}
    <h2 class="sp-h">재료 상점</h2>
    <section class="sp-body" aria-label="진열장">
      <div class="sp-tabs" role="group" aria-label="재료">${tabs}</div>
      <div class="sp-case" data-tab="${v.tab}">${items}</div>
      <p class="sp-hint${v.note ? ' note' : ''}"${v.note ? ' role="status"' : ''}>${esc(v.note || '카드를 누르면 자세히 보고 살 수 있습니다. 유니크는 레어 셋을 연금술 가속기에 넣어 만듭니다.')}</p>
    </section>
  </div>`;
}
/** 크게 보는 창의 아래 줄: 가진 장 수와 값, 살 수 없으면 그 까닭. 단추는 살 수 있을 때만 */
export function shopFoot(it: ShopItem): string {
  const why = shopWhy(it);
  const deal = `<p class="sp-deal"><span>가진 장 수 <b>${it.have}</b></span>${it.state === 'open' ? ` <span>값 ${money(it.price)}</span>` : ''}</p>`;
  return why ? `${deal}<p class="sp-why">${esc(why)}</p>` : `${deal}<button class="btn primary" data-act="shop-buy" data-id="${it.def.id}">사기</button>`;
}
