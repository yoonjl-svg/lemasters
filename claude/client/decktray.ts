// 덱 틀 (2027-01-01). 덱을 고치는 화면.
// 만든 사람: 앞선 시안 셋은 '여러 레퍼런스를 혼란스럽고 조잡하게 뒤섞은 듯해. 리서치한 것들을 우리 식으로 녹여내야지. 창조적으로' →
// '덱틀 컨셉 마음에 듦. 근데 상단 카드 누르면 자동으로 아래로 빠지고, 아래 카드 누르면 자동으로 상단으로 올라가면 더 편하겠네.
//  넣고 빠질 때의 소리와 약간의 이펙트는 있어야겠지' / '상점에서 살 수 있는 카드 추천은 복잡하니 없애자. 현재 있는 걸로만 편집 화면을 구성'.
//
// 덱은 34칸짜리 틀이다. 카드 한 장이 한 칸을 차지하고, 빈 칸이 곧 모자란 장 수다 (35번째 칸은 없다).
// 틀의 카드를 누르면 아래 선반(남는 카드)으로 빠지고, 선반의 카드를 누르면 틀의 빈 칸으로 올라간다.
// 틀 안의 카드는 늘 비용 차례로 눕고(건축은 맨 뒤), 비용이 바뀌는 자리에 색인 쪽지가 솟는다: 쪽지 사이의 길이가 곧 비용 곡선이다.
// 틀의 마지막 두 칸에는 덱의 표지가 놓인다: 카드 팩처럼 생긴 틀 속에 고른 카드(없으면 가장 비싼 카드)의 그림.
// 화면에는 덱 이름, Pow 계기, 취소, 저장만 둔다. 카드의 설명은 가운데 한 줄에 (방금 옮긴 카드), 길게 누르면 크게.
// 빈 칸의 수는 글로 적지 않는다: 틀의 빈 칸이 말한다 (2027-01-01 만든 사람: ''빈 칸' 표시하는 거 없애고 pow 표시를 그리로 옮기자.
//  그러면 글자와 눈금 바늘 기계의 크기도 더 여유로워질 수 있음'). Pow 글자는 계기 왼쪽에 크게, 계기는 띠 높이를 다 쓴다.
import { DECK_POINT_CAP, DECK_SIZE, RARITY_LIMIT, RARITY_POINTS, deckPool, getDef, type CardDef } from '../engine';
import { artClass } from './art';
import { isNewCard, owned } from './collection';

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const KIND: Record<string, string> = { unit: '유닛', spell: '전술', item: '강화', site: '건축' };
const KIND_ORDER: Record<string, number> = { unit: 0, spell: 1, item: 2, site: 3 };
const RARITY: Record<string, string> = { C: '커먼', UC: '언커먼', R: '레어', U: '유니크' };
const PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4 11-11 3 3-11 11z"/><path d="M14 7l3 3"/></svg>';
// 비용 차례. 건축은 비용과 상관없이 맨 뒤에 따로 모은다 (2027-01-01 만든 사람: '건축은 맨 뒤로'. 땅을 점거해야 놓으니 같은 비용의 유닛과 한 줄에 두면 곡선이 흐려진다)
const isSite = (d: CardDef): boolean => d.kind === 'site';
const order = (a: CardDef, b: CardDef): number =>
  Number(isSite(a)) - Number(isSite(b)) || a.cost - b.cost || (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) || a.name.localeCompare(b.name, 'ko');
/** 색인 쪽지로 가르는 묶음: 비용, 건축은 한 묶음 */
const groupOf = (d: CardDef): string => (isSite(d) ? '건축' : String(d.cost));

/** 가운데 한 줄에 적을 것: 방금 옮긴 카드(id)나 안 되는 까닭(msg) */
export interface TrayNote {
  id?: string;
  msg?: string;
  bad?: boolean;
}
export interface TrayView {
  base: string;
  name: string;
  edit: Record<string, number>;
  note: TrayNote | null;
  renaming: boolean;
  /** 저장할 수 있나 (빈 칸이 없고 Pow가 한도 안이고 다른 문제가 없다) */
  canSave: boolean;
  /** 빈 칸과 Pow 말고 다른 문제가 있으면 그 글 (드물다: 가진 것보다 많이 넣은 옛 덱) */
  issue: string;
  nameMax: number;
  /** 덱의 표지 (늘 하나 있다) */
  cover: string;
  /** 표지를 고르는 중: 틀의 카드를 누르면 옮기지 않고 표지로 삼는다 */
  picking: boolean;
}
/** 그 카드를 덱에 몇 장까지 넣을 수 있나: 가진 장 수와 등급 제한 가운데 작은 것 */
export const trayMax = (id: string): number => {
  const d = getDef(id);
  return Math.min(owned(id), d.rarity ? RARITY_LIMIT[d.rarity] : 0);
};
export const trayTotal = (edit: Record<string, number>): number => Object.values(edit).reduce((a, n) => a + Math.max(0, n), 0);
const points = (edit: Record<string, number>): number => Object.entries(edit).reduce((a, [id, n]) => a + Math.max(0, n) * (RARITY_POINTS[getDef(id).rarity ?? 'C'] ?? 0), 0);

/** 선반의 카드를 눌렀을 때 넣지 못하는 까닭 (넣을 수 있으면 빈 글) */
export function trayBlock(edit: Record<string, number>, id: string): string {
  const d = getDef(id);
  const n = edit[id] ?? 0;
  if (d.rarity && n >= RARITY_LIMIT[d.rarity]) return `${RARITY[d.rarity]}${d.rarity === 'C' ? '은' : d.rarity === 'R' ? '는' : d.rarity === 'U' ? '는' : '은'} 덱에 ${RARITY_LIMIT[d.rarity]}장까지 넣습니다.`;
  if (n >= owned(id)) return '가진 카드를 모두 넣었습니다.';
  if (trayTotal(edit) >= DECK_SIZE) return '빈 칸이 없습니다.';
  return '';
}

const DIAL_MAX = 140;
const angleOf = (p: number): number => -90 + (Math.min(DIAL_MAX, Math.max(0, p)) / DIAL_MAX) * 180;
/** Pow 계기: 황동 반원, 120부터 붉은 눈금 (출전 덱 화면도 같은 계기를 쓴다) */
export function dialHtml(p: number): string {
  const cx = 32;
  const cy = 31;
  const pt = (v: number, r: number): string => {
    const t = Math.PI * (1 - v / DIAL_MAX);
    return `${(cx + r * Math.cos(t)).toFixed(1)} ${(cy - r * Math.sin(t)).toFixed(1)}`;
  };
  const arc = (a: number, b: number, r: number): string => `M${pt(a, r)} A${r} ${r} 0 0 1 ${pt(b, r)}`;
  const ticks = [0, 20, 40, 60, 80, 100, 120, 140].map((v) => `<path d="M${pt(v, 24.5)} L${pt(v, v === DECK_POINT_CAP ? 17 : 21)}" stroke="${v >= DECK_POINT_CAP ? '#7f3427' : '#5e4b37'}" stroke-width="${v === DECK_POINT_CAP ? 1.6 : 1}"/>`).join('');
  const over = p > DECK_POINT_CAP;
  return `<span class="tr-pow${over ? ' over' : ''}" aria-hidden="true">Pow <b>${p}</b><i>/${DECK_POINT_CAP}</i></span><div class="tr-dial${over ? ' over' : ''}" role="img" aria-label="Pow ${p}, 한도 ${DECK_POINT_CAP}" data-pow="${p}">
    <svg viewBox="0 0 64 35"><defs><linearGradient id="tr-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ecd497"/><stop offset=".55" stop-color="#a47c33"/><stop offset="1" stop-color="#d6b25e"/></linearGradient></defs>
      <path d="M2 ${cy} A30 30 0 0 1 62 ${cy} L62 ${cy + 3} L2 ${cy + 3} Z" fill="url(#tr-brass)" stroke="#2b1c11" stroke-width="1"/>
      <path d="M5.5 ${cy} A26.5 26.5 0 0 1 58.5 ${cy} Z" fill="${over ? '#f0b9a4' : '#efe3c4'}" stroke="#4a3413" stroke-width=".8"/>
      <path d="${arc(DECK_POINT_CAP, DIAL_MAX, 22.5)}" fill="none" stroke="#a03a28" stroke-width="5"/>${ticks}
      <g class="tr-needle" style="transform:rotate(${angleOf(p)}deg)"><path d="M${cx} ${cy} L${cx} ${cy - 23}" stroke="${over ? '#8f2a1c' : '#2a1d12'}" stroke-width="1.8" stroke-linecap="round"/></g>
      <circle cx="${cx}" cy="${cy}" r="3.4" fill="url(#tr-brass)" stroke="#2b1c11" stroke-width=".8"/>
    </svg></div>`;
}

/** 카드 한 장의 한 줄: 이름 · 종류 · 비용 · 수치 · 짧은 효과, 오른쪽에 등급과 Pow */
/** 표지의 가장자리: 옆으로 누인 카드 팩처럼 양 끝이 톱니로 물려 있다 */
const COVER_CLIP = (() => {
  const w = 148;
  const h = 88;
  const t = 3;
  const n = 11;
  const pts: string[] = [`${t}px 0`, `${w - t}px 0`];
  for (let i = 0; i < n; i++) pts.push(`${w}px ${((i + 0.5) * h) / n}px`, `${w - t}px ${((i + 1) * h) / n}px`);
  pts.push(`${t}px ${h}px`);
  for (let i = n - 1; i >= 0; i--) pts.push(`0 ${((i + 0.5) * h) / n}px`, `${t}px ${(i * h) / n}px`);
  return `polygon(${pts.join(', ')})`;
})();
/** 덱의 표지 (2027-01-01 만든 사람: ''34장' 명패 대신 프로필 카드 등록. 카드와 구분되게 카드 팩 디자인 같은 특별한 틀, 기본은 가장 비싼 카드,
 *  광택이나 애니메이션으로 눈이 가게'). 옆으로 누인 금박 카드 팩 속에 고른 카드의 그림, 딱지에는 덱 이름 ('표지' 말고 '내 덱 1'이 뜨고
 *  이름을 바꾸면 바로 따라 바뀐다). **모양은 임시다**: 금테 팔각과 세워 둔 팩으로 다시 그려 봤으나 '더 구려' →
 *  '우선 너가 잡은 원안으로 임시로 해두고 넘어가고'. 다른 게임의 카드 팩을 참고해 다시 그릴 것 (docs/design.md).
 *  누르면 고르는 중이 되고, 틀의 카드를 누르면 그 카드가 표지가 된다 */
function coverHtml(id: string, picking: boolean, name: string): string {
  if (!id) return '<div class="tr-cover empty" aria-hidden="true"></div>';
  const d = getDef(id);
  return `<button class="tr-cover${picking ? ' picking' : ''}" data-act="tray-cover" data-cover="${id}" data-hold="${id}" style="clip-path:${COVER_CLIP}" aria-pressed="${picking}" aria-label="덱의 표지: ${esc(d.name)}. 눌러서 바꾸기"><i class="tr-cover-art${artClass(id)}"></i><i class="tr-cover-shine"></i><span class="tr-cover-name">${esc(name)}</span></button>`;
}
function captionHtml(note: TrayNote | null): string {
  if (!note || (!note.id && !note.msg)) return '<p class="tr-capt"><span class="hint">카드를 누르면 틀과 선반을 오갑니다. 길게 누르면 크게 봅니다.</span></p>';
  if (note.msg && !note.id) return `<p class="tr-capt" role="status"><span class="hint ${note.bad ? 'no' : 'said'}">${esc(note.msg)}</span></p>`;
  const d = getDef(note.id!);
  const stats = d.kind === 'unit' ? ` · ${d.atk}/${d.def}/${d.hp}` : '';
  const short = (d as { short?: string }).short ?? '';
  const right = note.msg ? `<span class="rt no">${esc(note.msg)}</span>` : `<span class="rt">${d.rarity ? `${RARITY[d.rarity]} · Pow ${RARITY_POINTS[d.rarity]}` : ''}</span>`;
  return `<p class="tr-capt" role="status"><b class="nm">${esc(d.name)}</b><span class="tx">${KIND[d.kind] ?? ''} · 비용 ${d.cost}${stats}${short ? ` · ${esc(short)}` : ''}</span>${right}</p>`;
}

export function trayHtml(v: TrayView): string {
  const edit = v.edit;
  // 틀: 한 장이 한 칸. 비용, 종류, 이름 차례
  const list: { d: CardDef; k: number }[] = [];
  for (const [id, n] of Object.entries(edit)) for (let k = 0; k < n; k++) list.push({ d: getDef(id), k });
  list.sort((a, b) => order(a.d, b.d) || a.k - b.k);
  const tile = (d: CardDef, key: string, act: string, label: string, cls = ''): string =>
    `<button class="tc k-${d.kind}${cls}" data-act="${act}" data-id="${d.id}" data-fk="${key}" data-hold="${d.id}" aria-label="${esc(d.name)}, 비용 ${d.cost}, ${label}"><i class="tc-art${artClass(d.id)}"></i></button>`;
  const slots: string[] = [];
  for (let i = 0; i < DECK_SIZE; i++) {
    const it = list[i];
    if (!it) {
      slots.push('<div class="tr-slot empty"></div>');
      continue;
    }
    const { d, k } = it;
    const first = i === 0 || groupOf(list[i - 1].d) !== groupOf(d);
    // 줄이 바뀌어도 같은 비용이 이어지면 줄 머리에 옅은 쪽지를 한 번 더 세운다
    const cont = !first && i % 12 === 0;
    slots.push(`<div class="tr-slot">${first || cont ? `<span class="tr-tab${cont ? ' cont' : ''}${isSite(d) ? ' word' : ''}" aria-label="${isSite(d) ? '건축' : `비용 ${d.cost}`}">${groupOf(d)}</span>` : ''}${tile(d, `t:${d.id}:${k}`, 'tray-out', '틀에서 빼기')}</div>`);
  }
  const total = list.length;
  // 선반: 가졌지만 이 덱에 넣지 않은 카드. 더 넣을 수 없는 것(등급 제한)은 흐리게
  const spares = deckPool(v.base)
    .map(getDef)
    .map((d) => ({ d, n: owned(d.id) - (edit[d.id] ?? 0) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => order(a.d, b.d));
  const shelf = spares
    .map(({ d, n }) => {
      const capped = !!d.rarity && (edit[d.id] ?? 0) >= RARITY_LIMIT[d.rarity];
      const under = n >= 2 ? `<i class="tr-under u1${artClass(d.id)}"></i>${n >= 3 ? `<i class="tr-under u2${artClass(d.id)}"></i>` : ''}` : '';
      // 새 카드: 얻고 나서 어느 덱에도 넣어 본 적 없는 카드에 'New' 딱지 (2027-01-01 만든 사람: 처음의 작은 별은 'new라는 뱃지 하든가 아니면 아예 하지 말자')
      const fresh = isNewCard(d.id);
      return `<div class="tr-ht k-${d.kind} r-${d.rarity ?? 'C'} n${Math.min(3, n)}${capped ? ' capped' : ''}">${under}${tile(d, `s:${d.id}`, 'tray-in', `${fresh ? '새 카드, ' : ''}남는 카드 ${n}장, 틀에 넣기`)}${fresh ? '<i class="tr-new" aria-hidden="true">New</i>' : ''}${n > 3 ? `<b class="tr-more">×${n}</b>` : ''}</div>`;
    })
    .join('');
  const name = v.renaming
    ? `<span class="tr-nm"><input id="dk-name" type="text" maxlength="${v.nameMax}" value="${esc(v.name)}" autocomplete="off" spellcheck="false" aria-label="덱 이름"></span>`
    : `<button class="tr-nm" data-act="tray-name" aria-label="덱 이름 바꾸기: ${esc(v.name)}">${esc(v.name)}${PEN}</button>`;
  return `<div class="ov tr-ov"><div class="tr-col" role="dialog" aria-label="덱 고치기: ${esc(v.name)}">
    <header class="tr-bar">${name}<span class="sp"></span>${v.issue ? `<span class="tr-why" role="status">${esc(v.issue)}</span>` : ''}${dialHtml(points(edit))}<button class="btn" data-act="deck-cancel">취소</button><button class="btn primary" data-act="deck-save"${v.canSave ? '' : ' disabled'}>저장</button></header>
    <section class="tray${v.picking ? ' picking' : ''}" aria-label="덱 틀, ${total}장"><div class="tr-felt">${slots.join('')}${coverHtml(v.cover, v.picking, v.name)}</div></section>
    ${captionHtml(v.note)}
    <section class="tr-shelf" aria-label="남는 카드"><div class="tr-row"><span class="tr-vlab">남는 카드</span><div class="tr-grp">${shelf || '<span class="tr-none">남는 카드가 없습니다.</span>'}</div></div></section>
  </div></div>`;
}

// ── 움직임: 틀과 선반 사이를 건너는 카드는 날고, 틀 안에서 밀리는 카드는 옆으로 미끄러진다 ──
type Spot = { x: number; y: number };
const root = (): HTMLElement | null => document.querySelector<HTMLElement>('.tr-ov');
const calm = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function spotOf(el: Element, base: DOMRect, k: number): Spot {
  const r = el.getBoundingClientRect();
  return { x: (r.left - base.left) / k, y: (r.top - base.top) / k };
}
/** 고치기 전에: 카드마다 지금 자리와 계기의 값 */
export function trayCapture(scale: number): { at: Record<string, Spot>; pow: number | null } {
  const r = root();
  const at: Record<string, Spot> = {};
  if (!r) return { at, pow: null };
  const base = r.getBoundingClientRect();
  r.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => (at[el.dataset.fk!] = spotOf(el, base, scale || 1)));
  const pow = r.querySelector<HTMLElement>('.tr-dial')?.dataset.pow;
  return { at, pow: pow === undefined ? null : Number(pow) };
}
/** 다시 그린 뒤에: moved = 옮긴 카드의 [앞 열쇠, 뒤 열쇠]. landed = 카드가 닿았을 때 (소리) */
export function trayFlip(before: ReturnType<typeof trayCapture>, moved: [string, string] | null, scale: number, landed?: () => void): void {
  const r = root();
  if (!r || calm()) return void landed?.();
  const k = scale || 1;
  const base = r.getBoundingClientRect();
  const ease = 'cubic-bezier(.2,.7,.25,1)';
  let flew = false;
  r.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => {
    const key = el.dataset.fk!;
    const now = spotOf(el, base, k);
    if (moved && key === moved[1] && before.at[moved[0]]) {
      // 건너는 카드: 화면 위의 그림자 카드가 날고, 닿으면 제자리의 카드가 나타난다 (선반은 넘치는 것을 가려서 제 몸으로는 못 난다)
      const from = before.at[moved[0]];
      const g = el.cloneNode(true) as HTMLElement;
      g.className = `${el.className} tr-ghost`;
      for (const a of ['data-fk', 'data-act', 'data-hold']) g.removeAttribute(a);
      g.style.left = `${now.x}px`;
      g.style.top = `${now.y}px`;
      r.appendChild(g);
      el.style.visibility = 'hidden';
      flew = true;
      const fly = g.animate([{ transform: `translate(${from.x - now.x}px, ${from.y - now.y}px) scale(1.06)` }, { transform: 'translate(0, 0) scale(1)' }], { duration: 230, easing: ease });
      fly.onfinish = fly.oncancel = () => {
        g.remove();
        el.style.visibility = '';
        // 닿은 자리가 잠깐 밝아진다
        el.animate([{ filter: 'brightness(1.7)' }, { filter: 'brightness(1)' }], { duration: 420, easing: 'ease-out' });
        landed?.();
      };
      return;
    }
    const was = before.at[key];
    if (!was) return void el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    const dx = was.x - now.x;
    const dy = was.y - now.y;
    // 같은 줄에서는 옆으로 밀리고, 줄이 바뀌는 카드는 날지 않고 스르르 나타난다
    if (Math.abs(dy) > 1) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    else if (Math.abs(dx) > 1) el.animate([{ transform: `translate(${dx}px, 0)` }, { transform: 'translate(0, 0)' }], { duration: 230, easing: ease });
  });
  if (!flew) landed?.();
  // 계기 바늘
  const needle = r.querySelector<HTMLElement>('.tr-needle');
  const pow = Number(r.querySelector<HTMLElement>('.tr-dial')?.dataset.pow ?? NaN);
  if (needle && before.pow !== null && Number.isFinite(pow) && before.pow !== pow) needle.animate([{ transform: `rotate(${angleOf(before.pow)}deg)` }, { transform: `rotate(${angleOf(pow)}deg)` }], { duration: 320, easing: ease });
  // 새로 생긴 빈 칸은 한 번 밝아졌다 가라앉는다
  if (moved && moved[1].startsWith('s:')) r.querySelector<HTMLElement>('.tr-slot.empty')?.animate([{ background: 'rgba(226, 208, 168, 0.42)' }, { background: 'rgba(0, 0, 0, 0.34)' }], { duration: 800, easing: 'ease-out' });
}
/** 안 되는 카드를 눌렀을 때: 좌우로 한 번 떤다 */
/** 표지가 바뀌었다: 새 그림이 한 번 밝게 번쩍인다 */
export function trayCoverFlash(): void {
  if (calm()) return;
  root()
    ?.querySelector<HTMLElement>('.tr-cover')
    ?.animate([{ filter: 'brightness(2.2) saturate(1.3)', scale: '1.06' }, { filter: 'brightness(1)', scale: '1' }], { duration: 520, easing: 'ease-out' });
}
export function trayShake(key: string): void {
  if (calm()) return;
  root()
    ?.querySelector<HTMLElement>(`[data-fk="${key}"]`)
    ?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 240 });
}
