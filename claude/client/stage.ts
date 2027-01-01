// 결투 무대: 싸우는 두 카드를 탁자 한가운데로 불러내, 촛불 아래에서 동전을 던지고 치고받는 장면을 연출한다.
// 판타지 마스터즈처럼 두 카드가 마주 서고, 하스스톤처럼 치는 카드가 달려들어 부딪친다.
// 엔진 사건(GameEvent)을 받아 장면을 만들고, 다음 사건까지 기다릴 시간(ms, 1배속 기준)을 돌려준다.
// 성능: 그림은 비트맵, 움직임은 transform·opacity만 쓴다 (filter·box-shadow 애니메이션 금지).
import { genName, getDef, type GameEvent, type GameView, type Side, type UnitDef, type UnitRef, type UnitView } from '../engine';
import { artClass, skin } from './art';
import { badges, fitNames, nameStrip } from './cardface';
import { heartBreak } from './finale';
import { sfx } from './sound';

// 나의 자리 (친구 대전에서는 1일 수 있다, 2026-12-04)
let ME: Side = 0;
export function setStageMe(side: Side): void {
  ME = side;
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** 동전 한 번 던지기의 길이와 동전 사이 간격 (1배속) */
const TOSS = 1250;
const STAGGER = 140;
const LAND = 0.8;

interface SCard {
  ref: UnitRef;
  defId: string | null;
  hp: number;
  max: number;
  atk: number;
  def: number;
  items: number;
  ascend?: number;
  free?: boolean;
}

const S = {
  el: null as HTMLElement | null,
  open: false,
  mode: 'duel' as 'duel' | 'life',
  ended: false,
  att: ME as Side,
  index: -1,
  cards: new Map<Side, SCard>(),
  spent: new Map<Side, number>(),
  gen: 0,
  k: 1,
  /** 화면에 보이는 재생 배수 */
  label: 1,
};

export const stageIsOpen = () => S.open;

/** 양쪽 지휘관 초상 그림 ID [나, 상대] */
let HERO_ART: [string, string] = ['', ''];
export function setStageHeroes(a: [string, string]): void {
  HERO_ART = a;
}
const HERO_FAC: Record<string, string> = { hero_glass: '유리', hero_steel: '강철', hero_silicon: '실리콘', hero_plastic: '플라스틱', hero_dark: '암흑물질', hero_bella: '유리', hero_hagen: '강철', hero_rico: '실리콘', hero_pip: '플라스틱' };
/** 덱의 세력 이름 (심장이 깨질 때의 재료) */
let FAC_OF = (_deck: string): string => '';
export function setStageFaction(f: (deck: string) => string): void {
  FAC_OF = f;
}
const mini = (s: Side) => `<span class="mini f-${HERO_FAC[HERO_ART[s]] ?? ''}${artClass(HERO_ART[s])}"></span>`;

export function stageReset(): void {
  S.gen++;
  S.open = false;
  S.el = null;
  S.cards.clear();
}

/** pace = 실제 빠르기 (배수 × 기본 빠르기), label = 화면에 보이는 배수 (×1, ×1.6) */
export function stageSpeed(pace: number, label = pace): void {
  S.k = 1 / pace;
  S.label = label;
  const el = host();
  if (!el) return;
  el.style.setProperty('--k', String(S.k));
  const b = el.querySelector('.spd');
  if (b) b.textContent = `×${label}`;
}

function host(): HTMLElement | null {
  if (S.el && S.el.isConnected) return S.el;
  S.el = document.getElementById('stage');
  return S.el;
}

function later(ms: number, fn: () => void): void {
  const g = S.gen;
  setTimeout(() => {
    if (g === S.gen) fn();
  }, ms * S.k);
}

function restart(el: Element | null | undefined, cls: string): void {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}

const sideEl = (side: Side) => host()?.querySelector<HTMLElement>(`.side[data-s="${side}"]`) ?? null;
const cardEl = (side: Side) => sideEl(side)?.querySelector<HTMLElement>('.scard') ?? null;
const inStage = (r: UnitRef | null | undefined) => {
  if (!r) return false;
  const c = S.cards.get(r.side);
  return !!c && c.ref.slot === r.slot;
};

function snap(v: GameView | null, r: UnitRef): SCard {
  const u: UnitView | null | undefined = v?.players[r.side].slots[r.slot];
  return { ref: r, defId: u?.defId ?? null, hp: u?.hp ?? 0, max: u?.maxHp ?? 0, atk: u?.atk ?? 0, def: u?.def ?? 0, items: u?.items.length ?? 0, ascend: u?.ascend, free: u?.free };
}

// ── 그림 조각 ──

/** 동전 두 면: 금빛 해(앞면) · 은빛 달(뒷면). 완결된 SVG를 데이터 URI 배경으로 써서 한 번만 래스터된다
 *  (3D로 도는 층 안에서는 <use> 참조가 그려지지 않는 브라우저가 있다) */
/**
 * 동전 앞뒷면: 손으로 두드려 찍은 옛 주화. 테두리가 고르지 않고, 구슬 테 안쪽에 문양이 조금 비껴 찍혔고,
 * 오래 손을 타서 높은 곳은 밝게 닳고 낮은 곳에는 녹(파티나)이 앉았다. 앞면 = 해(묵은 금), 뒷면 = 달(바랜 은).
 */
function coinSvg(kind: 'sun' | 'moon'): string {
  const gold = kind === 'sun';
  const [hi, mid, low, deep] = gold ? ['#f0d48a', '#c39543', '#7c5321', '#3f2a10'] : ['#ebe6d8', '#a9a393', '#6a665c', '#36332d'];
  const patina = gold ? '#4f4a24' : '#3a3d38';
  // 고르지 않은 테두리 (시드 고정)
  let seed = gold ? 7 : 13;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pts = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    const r = 48.2 + rnd() * 1.8;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  });
  const disc = `M${pts.join('L')}Z`;
  // 구슬 테
  const beads = Array.from({ length: 34 }, (_, i) => {
    const a = (i / 34) * Math.PI * 2;
    const r = 40.5 + (rnd() - 0.5) * 0.8;
    const x = (50 + Math.cos(a) * r).toFixed(1);
    const y = (50 + Math.sin(a) * r).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="${(1.5 + rnd() * 0.5).toFixed(2)}"/>`;
  }).join('');
  // 문양: 해는 물결 빛살과 얼굴, 달은 초승달과 별 셋
  const emblem = gold
    ? `${Array.from({ length: 12 }, (_, i) => `<path d="M50 20 C53 25 47 28 50.5 33 L46.5 33 C43 28 49 25 50 20Z" transform="rotate(${i * 30} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="13"/>`
    : `<path d="M58 24 A26 26 0 1 0 58 76 A21 21 0 1 1 58 24Z"/><path d="M67 34 l1.7 4.3 4.3 1.7 -4.3 1.7 -1.7 4.3 -1.7 -4.3 -4.3 -1.7 4.3 -1.7Z"/><path d="M72 55 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2Z"/><path d="M62 66 l.9 2.3 2.3.9 -2.3.9 -.9 2.3 -.9 -2.3 -2.3 -.9 2.3 -.9Z"/>`;
  const face = gold
    ? `<g fill="none" stroke="${deep}" stroke-width="1.3" stroke-linecap="round"><path d="M44.5 47.5 q2-1.8 4 0 M51.5 47.5 q2-1.8 4 0"/><path d="M50 49 v4"/><path d="M45.5 55.5 q4.5 3 9 0"/></g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>
    <radialGradient id="b" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="${hi}"/><stop offset=".5" stop-color="${mid}"/><stop offset=".85" stop-color="${low}"/><stop offset="1" stop-color="${deep}"/></radialGradient>
    <radialGradient id="f" cx="40%" cy="36%" r="70%"><stop offset="0" stop-color="${mid}"/><stop offset="1" stop-color="${low}"/></radialGradient>
    <radialGradient id="p" cx="50%" cy="50%" r="50%"><stop offset=".55" stop-color="${patina}" stop-opacity="0"/><stop offset=".9" stop-color="${patina}" stop-opacity=".45"/><stop offset="1" stop-color="${patina}" stop-opacity=".2"/></radialGradient>
    <filter id="w" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="${gold ? 3 : 9}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.05"/></filter>
    <clipPath id="c"><path d="${disc}"/></clipPath></defs>
    <path d="${disc}" fill="url(#b)" stroke="${deep}" stroke-width="1.6"/>
    <g clip-path="url(#c)">
      <circle cx="50" cy="50" r="44" fill="none" stroke="${low}" stroke-width="2.2"/>
      <circle cx="50" cy="50" r="45.2" fill="none" stroke="${hi}" stroke-width=".8" opacity=".7"/>
      <circle cx="50.6" cy="49.4" r="37" fill="url(#f)"/>
      <g fill="${deep}" opacity=".75" transform="translate(.5 .7)">${beads}</g><g fill="${hi}" opacity=".85">${beads}</g>
      <g transform="translate(1.6 -1.1)">
        <g fill="${deep}" opacity=".8" transform="translate(1 1.3)">${emblem}</g>
        <g fill="${gold ? '#d9b062' : '#d2cdbf'}" stroke="${low}" stroke-width=".6">${emblem}</g>
        <g fill="none" stroke="${hi}" stroke-width=".9" opacity=".8" transform="translate(-.5 -.6)">${emblem}</g>
        ${face}
      </g>
      <rect width="100" height="100" fill="url(#p)"/>
      <rect width="100" height="100" fill="${patina}" filter="url(#w)" opacity=".35"/>
      <ellipse cx="38" cy="30" rx="22" ry="12" fill="#fff" opacity=".12" transform="rotate(-30 38 30)"/>
    </g></svg>`;
}
const svgUrl = (svg: string) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s+/g, ' '))}")`;
{
  const st = document.createElement('style');
  st.textContent = `.fh{background-image:${svgUrl(coinSvg('sun'))}}.ft{background-image:${svgUrl(coinSvg('moon'))}}`;
  document.head.appendChild(st);
  // 동전 면을 처음 한 번 비트맵으로 굽는다 (2026-12-03 만든 사람: 동전이 뒤집힐 때 끊긴다).
  // SVG의 녹 질감 필터(feTurbulence)를 3D로 도는 동안 매번 다시 그리면 휴대폰에서 느리다. 굽지 못하면 SVG 그대로
  const bake = (kind: 'sun' | 'moon') =>
    new Promise<string | null>((done) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = c.height = 160;
          c.getContext('2d')!.drawImage(img, 0, 0, 160, 160);
          done(c.toDataURL('image/png'));
        } catch {
          done(null);
        }
      };
      img.onerror = () => done(null);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(coinSvg(kind).replace(/\s+/g, ' '))}`;
    });
  void Promise.all([bake('sun'), bake('moon')]).then(([h, t]) => {
    if (h && t) st.textContent = `.fh{background-image:url("${h}")}.ft{background-image:url("${t}")}`;
  });
}

function frontHtml(c: SCard): string {
  if (!c.defId) return '';
  const d = getDef(c.defId) as UnitDef;
  // 판·손 안과 같은 종이쪽지: 그림 가득, 비용 쪽지, 아래 쪽지에 이름 / 형태와 공방체 (세력은 그림 화풍으로 보인다)
  return `<div class="sart${artClass(skin(d.id, c))}"></div>
    <span class="tagc stag">${d.cost + (c.ascend ?? 0)}</span>
    <span class="slip sslip"><i class="pin"></i>${nameStrip(genName(d.name, c.ascend), 'snm')}<span class="srow"><small class="sform">${esc(d.form)}${c.items ? ` · 강화 ${c.items}` : ''}</small><span class="bdg">${badges(c, { atk: d.atk, def: d.def, hp: d.hp, maxHp: c.max })}</span></span></span>`;
}

function cardHtml(c: SCard): string {
  const fac = c.defId ? getDef(c.defId).faction : '';
  return `<div class="scard f-${fac}${c.defId ? '' : ' down'}">
    <div class="flip"><div class="face front">${frontHtml(c)}</div><div class="face back"><span>?</span></div></div>
    <div class="dim"></div><div class="flash"></div>
    <div class="fxl"></div>
  </div>`;
}

function refreshCard(side: Side): void {
  const c = S.cards.get(side);
  const el = cardEl(side);
  if (!c || !el) return;
  const front = el.querySelector('.front');
  if (front) {
    front.innerHTML = frontHtml(c);
    fitNames(front);
  }
  if (c.defId) el.className = el.className.replace(/f-\S*/, `f-${getDef(c.defId).faction}`);
}

function setHp(side: Side, hp: number): void {
  const c = S.cards.get(side);
  const el = cardEl(side);
  if (!c || !el) return;
  c.hp = hp;
  if (hp > c.max) c.max = hp;
  const h = el.querySelector('.srow .bdg .h');
  if (h) {
    h.textContent = String(Math.max(0, hp));
    h.classList.toggle('down', hp < c.max);
    if (hp < c.max) h.classList.remove('up');
    restart(h, 'tick');
  }
}

function float(side: Side, text: string, cls: string, delay = 0): void {
  later(delay, () => {
    const fxl = cardEl(side)?.querySelector('.fxl');
    if (!fxl) return;
    const el = document.createElement('div');
    el.className = `fnum ${cls}`;
    el.textContent = text;
    fxl.appendChild(el);
    later(1400, () => el.remove());
  });
}

function say(side: Side, text: string): void {
  const s = sideEl(side);
  if (!s) return;
  s.querySelectorAll('.say').forEach((x) => x.remove());
  const el = document.createElement('div');
  el.className = 'say';
  el.textContent = text;
  s.appendChild(el);
  later(1700, () => el.remove());
}

function caption(text: string | null): void {
  const c = host()?.querySelector('.cap');
  if (c && text) {
    c.textContent = text;
    restart(c, 'new');
    // 가운데 글과 양쪽 동전 아래 '몇 번 친다'가 같은 줄에서 겹쳤다: 가운데 글이 뜨면 '몇 번 친다'는 걷는다
    host()?.querySelectorAll('.stg:not(.life) .tally.show').forEach((t) => t.classList.remove('show'));
  }
}
function clearCaption(): void {
  const c = host()?.querySelector('.cap');
  if (c) c.textContent = '';
}
/** 무대 위에서 이미 보이는 사건은 가운데 글로 다시 적지 않는다 (2026-12-18 만든 사람: 하단 메시지가 겹쳐 잘 안 읽힌다).
 *  동전 → 동전 아래 '몇 번 친다', 피해·회복 → 카드 위 숫자, 버팀 → 카드 위 '버팀', 능력 → 카드 옆 말풍선. 기록에는 그대로 남는다 */
const SHOWN_ON_STAGE = new Set(['coins', 'hit', 'heal', 'noKill', 'ability']);

function burst(side: Side, cls: string, delay: number): void {
  later(delay, () => {
    const fxl = cardEl(side)?.querySelector('.fxl');
    if (!fxl) return;
    const el = document.createElement('div');
    el.className = `burst ${cls}`;
    el.innerHTML = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36 + 12}deg;--l:${i % 2 ? 60 : 86}px"></i>`).join('') + '<b></b>';
    fxl.appendChild(el);
    later(800, () => el.remove());
  });
}

function shake(): void {
  restart(host()?.querySelector('.stg'), 'quake');
}

function shatter(side: Side, delay: number): void {
  later(delay, () => {
    const el = cardEl(side);
    if (!el) return;
    const fxl = el.querySelector('.fxl')!;
    fxl.insertAdjacentHTML(
      'beforeend',
      `<svg class="cracks" viewBox="0 0 100 140" preserveAspectRatio="none"><path d="M52 58 L20 8 M52 58 L88 18 M52 58 L96 74 M52 58 L70 136 M52 58 L28 128 M52 58 L4 82 M36 30 L58 20 M80 46 L72 98 M22 96 L44 104"/></svg>`,
    );
    sfx.shatter();
    let seed = 7 + side * 13;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const shards = Array.from({ length: 16 }, () => {
      const dx = (r() - 0.5) * 320;
      const dy = (r() - 0.65) * 260;
      return `<i class="shard" style="left:${10 + r() * 80}%;top:${10 + r() * 80}%;--dx:${dx.toFixed(0)}px;--dy:${dy.toFixed(0)}px;--r:${((r() - 0.5) * 600).toFixed(0)}deg;--s:${(0.6 + r()).toFixed(2)}"></i>`;
    }).join('');
    later(280, () => {
      fxl.insertAdjacentHTML('beforeend', shards);
      el.classList.add('broken');
    });
  });
}

/** 무대 밖 유닛이 결투 중에 맞거나 쓰러질 때 (프리즘 드래곤의 관통, 거울 방패병이 되돌린 피해 등):
 *  그 유닛의 작은 카드를 주인 쪽 무대 아래 구석에 잠깐 띄우고 숫자를 붙인다 (2026-12-03: 자막에만 나왔다) */
function ghost(v: GameView | null, r: UnitRef, text: string, cls: string): void {
  const sd = sideEl(r.side);
  if (!sd || !v?.players[r.side].slots[r.slot]) return;
  sd.querySelectorAll(`.ghost[data-slot="${r.slot}"]`).forEach((x) => x.remove());
  const el = document.createElement('div');
  el.className = 'ghost';
  el.dataset.slot = String(r.slot);
  el.innerHTML = `${cardHtml(snap(v, r))}<span class="gnum ${cls}">${esc(text)}</span><span class="gwhere">${ROMAN[r.slot]} 칸</span>`;
  sd.appendChild(el);
  fitNames(el);
  later(1500, () => el.remove());
}

function shell(inner: string, plaque: string, cls = ''): string {
  return `<div class="stg ${cls}">
    <div class="vignette"></div>
    ${plaque}
    <div class="arena">${inner}</div>
    <p class="cap" aria-live="polite"></p>
    <div class="stg-tools"><button class="tool spd" data-act="speed" aria-label="재생 속도">×${S.label}</button></div>
  </div>`;
}

// ── 장면 ──

function openDuel(ev: Extract<GameEvent, { t: 'duelStart' }>, v: GameView): void {
  const el = host();
  if (!el) return;
  S.gen++;
  S.open = true;
  S.mode = 'duel';
  S.ended = false;
  S.att = ev.att.side;
  S.index = ev.index;
  S.cards.clear();
  S.spent.clear();
  S.cards.set(ev.att.side, snap(v, ev.att));
  S.cards.set(ev.dfd.side, snap(v, ev.dfd));
  const t = v.terrains[ev.index];
  const tdef = getDef(ev.terrain);
  const site = t.site ? ` · 건축물 ${getDef(t.site.defId).name}` : '';
  const side = (s: Side) => {
    const role = s === S.att ? '<span class="role att">공격</span>' : '<span class="role dfd">방어</span>';
    return `<div class="side ${s === ME ? 'me' : 'opp'}" data-s="${s}">
      <div class="who">${mini(s)}${s === ME ? '나' : '상대'} ${role}</div>
      ${cardHtml(S.cards.get(s)!)}
      <div class="coins"></div><div class="tally"></div>
    </div>`;
  };
  const plaque = `<div class="floor${artClass(ev.terrain)}"></div>
    <div class="plaque"><span class="pn">${ROMAN[ev.index]}</span><b>${esc(tdef.name)}</b><small>${esc(tdef.text)}${esc(site)}</small></div>`;
  el.innerHTML = shell(`${side(ME)}<div class="vs"><span>VS</span></div>${side(ME === 0 ? 1 : 0)}`, plaque);
  el.hidden = false;
  fitNames(el);
  el.style.setProperty('--k', String(S.k));
  // 닫을 때 붙인 'leave'(투명도 0으로 끝나는 애니메이션)를 떼야 다시 보인다
  el.classList.remove('leave');
  restart(el, 'enter');
  sfx.card();
}

function openLife(ev: Extract<GameEvent, { t: 'lifeHit' }>, v: GameView, prev: GameView | null): void {
  const el = host();
  if (!el) return;
  S.gen++;
  S.open = true;
  S.mode = 'life';
  S.ended = true;
  S.att = ev.ref.side;
  S.cards.clear();
  const c = snap(v.players[ev.ref.side].slots[ev.ref.slot] ? v : prev, ev.ref);
  S.cards.set(ev.ref.side, c);
  const target: Side = ev.ref.side === 0 ? 1 : 0;
  const before = ev.life + ev.damage;
  const heart = `<div class="side ${target === ME ? 'me' : 'opp'}" data-s="${target}">
      <div class="who">${mini(target)}${target === ME ? '나' : '상대'}</div>
      <div class="heart"><svg viewBox="0 0 100 90"><path d="M50 86 C20 64 4 46 4 26 C4 12 15 3 28 3 C38 3 46 9 50 17 C54 9 62 3 72 3 C85 3 96 12 96 26 C96 46 80 64 50 86Z"/><path d="M50 78 C24 58 11 43 11 27 C11 16 19 10 28 10 C37 10 44 16 50 26 C56 16 63 10 72 10 C81 10 89 16 89 27 C89 43 76 58 50 78Z" fill="none" stroke="#e7c27a" stroke-width="1.5" opacity=".7"/></svg><b>${Math.max(0, before)}</b></div>
      <div class="tally show">라이프</div>
    </div>`;
  // 카드 밑의 '공격력 N'은 뺐다 (2027-01-01 만든 사람: 카드의 수치와 아래 한 줄에 이미 있다). 하트 쪽 '라이프'와 높이를 맞추는 빈 줄만 남긴다
  const atk = `<div class="side ${ev.ref.side === ME ? 'me' : 'opp'}" data-s="${ev.ref.side}">
      <div class="who">${mini(ev.ref.side)}${ev.ref.side === ME ? '나' : '상대'} <span class="role att">공격</span></div>
      ${cardHtml(c)}<div class="tally" aria-hidden="true"></div>
    </div>`;
  const plaque = `<div class="plaque"><b>라이프 공격</b><small>${target === ME ? '내' : '상대'} 필드가 비었다 · 동전 없이 공격력만큼 한 번</small></div>`;
  el.innerHTML = shell(`${ev.ref.side === ME ? atk : heart}<div class="vs"><span>VS</span></div>${ev.ref.side === ME ? heart : atk}`, plaque, 'life');
  el.hidden = false;
  fitNames(el);
  el.style.setProperty('--k', String(S.k));
  // 닫을 때 붙인 'leave'(투명도 0으로 끝나는 애니메이션)를 떼야 다시 보인다
  el.classList.remove('leave');
  restart(el, 'enter');
  later(600, () => restart(cardEl(ev.ref.side), ev.ref.side === ME ? 'lunge-r' : 'lunge-l'));
  later(860, () => {
    const h = sideEl(target)?.querySelector('.heart');
    if (!h) return;
    restart(h, 'struck');
    sfx.life();
    shake();
    const b = h.querySelector('b');
    if (b) b.textContent = String(Math.max(0, ev.life));
    h.insertAdjacentHTML('beforeend', `<span class="fnum dmg">−${ev.damage}</span>`);
    // 마지막 일격 (2026-12-26): 때린 카드가 닿은 자세로 잠깐 멈추고(0.06초), 0.2초에 금이 가고, 0.48초에 깨진다
    if (ev.life <= 0) {
      const blow = cardEl(ev.ref.side)?.getAnimations() ?? [];
      blow.forEach((a) => a.pause());
      later(66, () => blow.forEach((a) => a.play()));
      later(220, () => {
        const { ms } = heartBreak(h.querySelector('svg'), FAC_OF(v.players[target].deckId), target === ME, S.k * 1.1);
        h.classList.add('gone');
        later(ms / S.k, shake);
      });
    }
  });
}

export function stageClose(): void {
  const el = host();
  S.open = false;
  S.gen++;
  if (!el) return;
  restart(el, 'leave');
  const g = S.gen;
  setTimeout(() => {
    if (g === S.gen && !S.open) {
      el.hidden = true;
      el.innerHTML = '';
    }
  }, 280 * S.k);
}

/** 이 사건이 열린 무대에 속하는가 (아니면 무대를 닫는다) */
export function stageKeeps(ev: GameEvent): boolean {
  if (!S.open || S.mode === 'life') return false;
  // exile = 칩 버그가 덱 맨 위를 지움: 무대를 닫지 않고 자막으로 보인다 (2026-12-03)
  // blast = 거신병 초호기가 터진다: 무대에서 노심 폭발을 보인 뒤 화면이 무대를 닫고 필드 전체 타격을 보인다 (2026-12-03)
  const during = ['reveal', 'spell', 'cancel', 'ability', 'coins', 'hit', 'heal', 'death', 'bounce', 'steal', 'noKill', 'duelEnd', 'summoned', 'debris', 'draw', 'capture', 'release', 'exile', 'blast'];
  const after = ['capture', 'release', 'draw', 'debris', 'death', 'ability', 'summoned', 'heal', 'exile', 'blast'];
  return (S.ended ? after : during).includes(ev.t);
}

/** 동전을 던진다. 눈부심 등으로 줄어든 동전은 보이지 않는다 (2026-12-16 만든 사람: 지워진 동전을 아예 안 보이게. 전에는 ×표를 친 동전으로 함께 던졌다) */
function tossCoins(side: Side, flips: boolean[], strikes: number): number {
  const s = sideEl(side);
  if (!s) return 600;
  const faces = flips.map((h) => ({ h }));
  let seed = 31 + faces.length * 7 + side * 17 + S.gen;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const row = s.querySelector('.coins')!;
  row.innerHTML = faces
    .map(
      (f, i) =>
        `<span class="coin ${f.h ? 'H' : 'T'}" style="--i:${i};--tilt:${((r() - 0.5) * 50).toFixed(0)}deg;--dx:${((r() - 0.5) * 60).toFixed(0)}px">
          <span class="cshadow"></span>
          <span class="cbody">
            <span class="cface fh"><i class="glint"></i></span>
            <span class="cedge" style="--z:-1.5px"></span><span class="cedge" style="--z:0px"></span><span class="cedge" style="--z:1.5px"></span>
            <span class="cface ft"></span>
          </span>
        </span>`,
    )
    .join('');
  row.setAttribute('aria-label', `동전 앞면 ${flips.filter(Boolean).length}, 뒷면 ${flips.filter((h) => !h).length}`);
  S.spent.set(side, 0);
  if (faces.length) sfx.toss();
  faces.forEach((f, i) => later(TOSS * LAND + i * STAGGER, () => sfx.clink(f.h, i === faces.length - 1)));
  const att = side === S.att;
  const tally = s.querySelector('.tally')!;
  tally.textContent = '';
  tally.classList.remove('show', 'zero');
  const land = TOSS + (faces.length - 1) * STAGGER;
  later(land + 80, () => {
    tally.textContent = strikes ? `${strikes}번 ${att ? '친다' : '반격'}` : att ? '치지 못한다' : '반격 없음';
    tally.classList.toggle('zero', !strikes);
    restart(tally, 'show');
  });
  // 공격 쪽 동전이 떨어지는 동안 방어 쪽도 던진다 (두 사건이 겹치게)
  return att ? 700 : land + 600;
}

/** 무대가 이 사건을 연출한다면 기다릴 시간(1배속 ms)을, 아니면 null을 돌려준다 */
export function stageEvent(ev: GameEvent, v: GameView, prev: GameView | null, text: string | null): number | null {
  if (ev.t === 'duelStart') {
    openDuel(ev, v);
    caption(text);
    return 1150;
  }
  if (ev.t === 'lifeHit') {
    openLife(ev, v, prev);
    caption(text);
    // 마지막 일격이면 깨지고 0.4초 뒤 탁자로 돌아간다: 조각은 탁자 위로 마저 떨어진다
    return ev.life <= 0 ? 1800 : 1900;
  }
  if (!S.open || !stageKeeps(ev)) return null;
  if (SHOWN_ON_STAGE.has(ev.t)) clearCaption();
  else caption(text);
  switch (ev.t) {
    case 'reveal': {
      // 숨어 있던 유닛(투명·홀로그램 기사의 위장)이 정체를 드러낸다: 뒤집었다가 진짜 모습으로
      if (!inStage(ev.ref)) return 300;
      const c = S.cards.get(ev.ref.side)!;
      const el = cardEl(ev.ref.side);
      const apply = () => {
        Object.assign(c, snap(v, ev.ref));
        refreshCard(ev.ref.side);
        el?.classList.remove('down');
        restart(el, 'reveal');
        sfx.flip();
      };
      if (!el || el.classList.contains('down')) apply();
      else {
        el.classList.add('down');
        later(340, apply);
      }
      return 1000;
    }
    case 'spell':
    case 'cancel': {
      // 전술 칸에서 뒷면 카드가 날아와 뒤집힌다
      const side = ev.t === 'spell' ? ev.ref.side : ev.side;
      const s = sideEl(side);
      if (!s) return 700;
      const d = getDef(ev.defId);
      const el = document.createElement('div');
      el.className = `spell ${side === ME ? 'from-me' : 'from-opp'}${ev.t === 'cancel' ? ' void' : ''}`;
      el.innerHTML = `<div class="sp-in"><div class="sp-back"></div><div class="sp-front"><div class="spart${artClass(d.id)}"></div><b>${esc(d.name)}</b><small>전술</small>${ev.t === 'cancel' ? '<em>무효</em>' : ''}</div></div>`;
      s.appendChild(el);
      later(400, () => sfx.flip());
      later(1800, () => el.remove());
      return ev.t === 'cancel' ? 1300 : 1600;
    }
    case 'ability':
      if (inStage(ev.ref)) {
        say(ev.ref.side, ev.text);
        // 효과 범주 연출 (2026-12-14): 판 위와 같은 범주의 빛·소리를 무대 카드에도
        if (ev.fx && ev.fx !== 'halt') {
          restart(cardEl(ev.ref.side), `sfx-${ev.fx}`);
          sfx[ev.fx]();
        }
        // 이 결투에서만 바뀌는 능력치 (미세플라스틱 방어 −n, 강철 타이탄 공격 +n): 카드의 수치를 바꿔 빨강·초록으로 보인다
        // (2026-12-03 만든 사람: 미세플라스틱이 깎은 방어가 카드에 보이지 않았다)
        const c = S.cards.get(ev.ref.side);
        if (ev.mod && c) {
          c.atk += ev.mod.atk ?? 0;
          c.def += ev.mod.def ?? 0;
          later(250, () => {
            refreshCard(ev.ref.side);
            const b = cardEl(ev.ref.side)?.querySelector('.srow .bdg');
            restart(b, 'tick');
            const parts = [ev.mod?.atk ? `공격 ${ev.mod.atk > 0 ? '+' : '−'}${Math.abs(ev.mod.atk)}` : '', ev.mod?.def ? `방어 ${ev.mod.def > 0 ? '+' : '−'}${Math.abs(ev.mod.def)}` : ''].filter(Boolean);
            const up = (ev.mod?.atk ?? 0) + (ev.mod?.def ?? 0) > 0;
            float(ev.ref.side, parts.join(' '), up ? 'buff' : 'debuff');
          });
        }
      }
      return 1150;
    case 'blast': {
      // 거신병 초호기 (데우스 엑스 마키나): 쓰러진 카드의 노심이 부풀어 오르다 무대 전체가 하얗게 터진다
      if (ev.kind !== 'colossus' || !ev.ref || !inStage(ev.ref)) return 0;
      const sd = sideEl(ev.ref.side);
      if (!sd) return 0;
      const core = document.createElement('div');
      core.className = 'core';
      core.innerHTML = '<i></i><b></b><b></b><b></b>';
      sd.appendChild(core);
      later(150, () => sfx.hit(true));
      later(900, () => {
        const nova = document.createElement('div');
        nova.className = 'nova';
        host()?.querySelector('.stg')?.appendChild(nova);
        shake();
        sfx.shatter();
      });
      return 1500;
    }
    case 'coins':
      if (!inStage(ev.ref)) return 600;
      return tossCoins(ev.ref.side, ev.flips, ev.strikes);
    case 'hit': {
      const toIn = inStage(ev.to);
      const fromIn = inStage(ev.from);
      if (!toIn) {
        if (fromIn) restart(cardEl(ev.from!.side), ev.from!.side === ME ? 'lunge-r' : 'lunge-l');
        ghost(v, ev.to, ev.damage ? `−${ev.damage}` : '막음', ev.damage ? 'dmg' : 'blk');
        // 같은 일은 무대 밖의 유닛에게 일어나도 같은 소리 (전에는 막혔을 때만 소리가 없었다)
        if (ev.damage > 0) sfx.hit(false);
        else sfx.block();
        return 900;
      }
      const to = ev.to.side;
      const impact = fromIn ? 260 : 60;
      if (fromIn) {
        const f = ev.from!.side;
        restart(cardEl(f), f === ME ? 'lunge-r' : 'lunge-l');
        // 대공포의 두 번째 타격은 같은 동전으로 이어 친다: 동전을 하나 더 쓰지 않는다
        if (!ev.extra) {
          const n = S.spent.get(f) ?? 0;
          sideEl(f)?.querySelectorAll('.coin.H')[n]?.classList.add('spent');
          S.spent.set(f, n + 1);
        }
      }
      later(impact, () => {
        const el = cardEl(to);
        restart(el, 'struck');
        restart(el?.querySelector('.flash'), 'on');
        setHp(to, ev.hp);
        if (ev.damage > 0) sfx.hit(ev.damage >= 4);
        else sfx.block();
        if (ev.damage >= 4) shake();
      });
      if (ev.damage > 0) {
        burst(to, 'hitb', impact);
        float(to, `−${ev.damage}`, 'dmg', impact);
      } else {
        burst(to, 'block', impact);
        float(to, '막음', 'blk', impact);
      }
      if (ev.shattered) {
        shatter(to, impact + 140);
        float(to, '깨짐', 'brk', impact + 320);
        return 1500;
      }
      return 900;
    }
    case 'heal':
      if (inStage(ev.ref)) {
        setHp(ev.ref.side, ev.hp);
        float(ev.ref.side, `+${ev.amount}`, 'heal');
        return 750;
      }
      // 무대 밖 유닛의 회복 (프리즘 사제, 2026-12-15 만든 사람: 관통처럼 대상의 작은 카드와 +n)
      ghost(v, ev.ref, `+${ev.amount}`, 'heal');
      sfx.restore();
      return 900;
    case 'death': {
      if (!inStage(ev.ref)) {
        ghost(prev, ev.ref, '쓰러짐', 'where');
        return 800;
      }
      const el = cardEl(ev.ref.side);
      const where = ev.to === 'hand' ? '손으로' : ev.to === 'deck' ? '덱 맨 뒤로' : ev.to === 'gone' ? '사라짐' : '매립지로';
      const broken = el?.classList.contains('broken');
      if (el && !broken) restart(el, 'dead');
      float(ev.ref.side, where, 'where', 200);
      return broken ? 650 : 1100;
    }
    case 'steal': {
      // 해킹: 결투 중인 유닛을 빼앗기면 무대에서 끌려 나간다
      if (inStage({ side: ev.side, slot: ev.slot })) {
        restart(cardEl(ev.side), 'bounced');
        float(ev.side, ev.to === null ? '해킹·쓰러짐' : '빼앗김', 'where', 150);
        sfx.warp();
        return 1100;
      }
      return 900;
    }
    case 'bounce': {
      // 반품: 놓인 카드가 주인의 손으로 날아간다
      if (ev.kind === 'unit' && inStage({ side: ev.side, slot: ev.slot })) {
        restart(cardEl(ev.side), 'bounced');
        float(ev.side, '손으로', 'where', 150);
        sfx.warp();
        return 1100;
      }
      return 900;
    }
    case 'noKill':
      for (const side of S.cards.keys()) {
        restart(cardEl(side), 'brace');
        float(side, '버팀', 'blk');
      }
      return 1050;
    case 'duelEnd': {
      S.ended = true;
      if (ev.winner !== null && S.cards.has(ev.winner) && cardEl(ev.winner)?.isConnected) {
        cardEl(ev.winner)?.classList.add('win');
        // 소리는 내지 않는다 (2026-12-29 만든 사람: 내 유닛이 져도 같은 밝은 화음이 나고 한 판에 여러 번이었다)
        sideEl(ev.winner)?.insertAdjacentHTML('beforeend', '<div class="ribbon"><span>승리</span></div>');
        return 1100;
      }
      return 500;
    }
    case 'release': {
      // 점거한 유닛이 결투에서 쓰러져 결투 땅의 점거가 풀렸다 (2026-12-16 서 있으면 점거)
      const p = host()?.querySelector('.plaque');
      if (p && ev.index === S.index) {
        p.classList.remove('me', 'opp');
        const sm = p.querySelector('small');
        if (sm) sm.textContent = '점거가 풀렸다';
        restart(p, 'stamp');
      }
      return 650;
    }
    case 'capture': {
      const p = host()?.querySelector('.plaque');
      if (p && ev.index === S.index) {
        p.classList.remove('me', 'opp');
        p.classList.add(ev.side === ME ? 'me' : 'opp');
        const sm = p.querySelector('small');
        if (sm) sm.textContent = ev.side === ME ? '내 땅이 됐다' : '상대 땅이 됐다';
        restart(p, 'stamp');
      }
      return 850;
    }
    default:
      return 650;
  }
}
