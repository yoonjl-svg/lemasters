// 결투 무대: 결투하는 두 카드를 화면 가운데로 불러내 동전을 던지고 치고받는 장면을 연출한다.
// 판타지 마스터즈처럼 두 카드가 마주 서고, 하스스톤처럼 치는 카드가 달려들어 부딪친다.
// 엔진 사건(GameEvent)을 받아 장면을 만들고, 다음 사건까지 기다릴 시간(ms, 1배속 기준)을 돌려준다.
import { getDef, type GameEvent, type GameView, type Side, type UnitDef, type UnitRef, type UnitView } from '../engine';
import { artClass } from './art';

const ME: Side = 0;
const CIRCLED = ['①', '②', '③', '④', '⑤'];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

interface SCard {
  ref: UnitRef;
  defId: string | null;
  hp: number;
  max: number;
  atk: number;
  def: number;
  items: number;
  spell: boolean;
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
};

export const stageIsOpen = () => S.open;

export function stageReset(): void {
  S.gen++;
  S.open = false;
  S.el = null;
  S.cards.clear();
}

export function stageSpeed(speed: number): void {
  S.k = 1 / speed;
  const el = host();
  if (!el) return;
  el.style.setProperty('--k', String(S.k));
  const b = el.querySelector('.spd');
  if (b) b.textContent = `×${speed}`;
}

function host(): HTMLElement | null {
  if (S.el && S.el.isConnected) return S.el;
  S.el = document.getElementById('stage');
  return S.el;
}

/** k배 빠르기로 잠시 뒤에 (무대가 바뀌었으면 하지 않는다) */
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
  return {
    ref: r,
    defId: u?.defId ?? null,
    hp: u?.hp ?? 0,
    max: u?.maxHp ?? 0,
    atk: u?.atk ?? 0,
    def: u?.def ?? 0,
    items: u?.items.length ?? 0,
    spell: !!u?.hasSpell,
  };
}

function frontHtml(c: SCard): string {
  if (!c.defId) return '';
  const d = getDef(c.defId) as UnitDef;
  const pct = c.max ? Math.max(0, Math.min(100, (c.hp / c.max) * 100)) : 0;
  const chips = `${c.items ? `<span class="chip it">특수 ${c.items}</span>` : ''}${c.spell ? '<span class="chip sp">전략</span>' : ''}`;
  return `<div class="sart${artClass(d.id)}"></div>
    <span class="scost">${d.cost}</span><span class="sform">${esc(d.form)}</span>
    <div class="schips">${chips}</div>
    <div class="sname">${esc(d.name)}</div>
    <div class="sbar"><i style="width:${pct}%"></i></div>
    <div class="sst"><b class="a">${c.atk}</b><b class="d">${c.def}</b><b class="h">${Math.max(0, c.hp)}</b></div>`;
}

function cardHtml(c: SCard): string {
  const fac = c.defId ? getDef(c.defId).faction : '';
  return `<div class="scard f-${fac}${c.defId ? '' : ' down'}">
    <div class="flip"><div class="face front">${frontHtml(c)}</div><div class="face back"><span>?</span></div></div>
    <div class="fxl"></div>
  </div>`;
}

function refreshCard(side: Side): void {
  const c = S.cards.get(side);
  const el = cardEl(side);
  if (!c || !el) return;
  const front = el.querySelector('.front');
  if (front) front.innerHTML = frontHtml(c);
  if (c.defId) {
    const fac = getDef(c.defId).faction;
    el.className = el.className.replace(/f-\S*/, `f-${fac}`);
  }
}

function setHp(side: Side, hp: number): void {
  const c = S.cards.get(side);
  const el = cardEl(side);
  if (!c || !el) return;
  c.hp = hp;
  if (hp > c.max) c.max = hp;
  const b = el.querySelector<HTMLElement>('.sbar i');
  if (b) b.style.width = `${c.max ? Math.max(0, Math.min(100, (hp / c.max) * 100)) : 0}%`;
  const h = el.querySelector('.sst .h');
  if (h) {
    h.textContent = String(Math.max(0, hp));
    restart(h, 'tick');
  }
}

/** 카드 위에 잠깐 떠오르는 글자 */
function float(side: Side, text: string, cls: string, delay = 0): void {
  later(delay, () => {
    const fxl = cardEl(side)?.querySelector('.fxl');
    if (!fxl) return;
    const el = document.createElement('div');
    el.className = `fnum ${cls}`;
    el.textContent = text;
    fxl.appendChild(el);
    later(1300, () => el.remove());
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
  later(1500, () => el.remove());
}

function caption(text: string | null): void {
  const c = host()?.querySelector('.cap');
  if (c && text) {
    c.textContent = text;
    restart(c, 'new');
  }
}

function burst(side: Side, cls: string, delay: number): void {
  later(delay, () => {
    const fxl = cardEl(side)?.querySelector('.fxl');
    if (!fxl) return;
    const el = document.createElement('div');
    el.className = `burst ${cls}`;
    el.innerHTML = Array.from({ length: 8 }, (_, i) => `<i style="--a:${i * 45 + 20}deg"></i>`).join('');
    fxl.appendChild(el);
    later(700, () => el.remove());
  });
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
    let seed = 7 + side * 13;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const shards = Array.from({ length: 14 }, () => {
      const dx = (r() - 0.5) * 260;
      const dy = (r() - 0.65) * 220;
      return `<i class="shard" style="left:${10 + r() * 80}%;top:${10 + r() * 80}%;--dx:${dx.toFixed(0)}px;--dy:${dy.toFixed(0)}px;--r:${((r() - 0.5) * 540).toFixed(0)}deg;--s:${(0.6 + r()).toFixed(2)}"></i>`;
    }).join('');
    later(260, () => {
      fxl.insertAdjacentHTML('beforeend', shards);
      el.classList.add('broken');
    });
  });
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
  const site = t.site ? ` · 지물 ${getDef(t.site.defId).name}` : '';
  const side = (s: Side) => {
    const role = s === S.att ? '<span class="role att">공격</span>' : '<span class="role dfd">방어</span>';
    return `<div class="side ${s === ME ? 'me' : 'opp'}" data-s="${s}">
      <div class="who">${s === ME ? '나' : '상대'} ${role}</div>
      ${cardHtml(S.cards.get(s)!)}
      <div class="coins"></div><div class="tally"></div>
    </div>`;
  };
  el.innerHTML = `<div class="stg">
    <div class="floor${artClass(ev.terrain)}"></div>
    <div class="plaque"><span class="pn">${CIRCLED[ev.index]}</span><b>${esc(tdef.name)}</b><small>${esc(tdef.text)}${esc(site)}</small></div>
    <div class="arena">${side(ME)}<div class="vs">VS</div>${side(ME === 0 ? 1 : 0)}</div>
    <p class="cap" aria-live="polite"></p>
    <button class="spd" data-act="speed" aria-label="재생 속도">×${Math.round(1 / S.k)}</button>
  </div>`;
  el.hidden = false;
  el.style.setProperty('--k', String(S.k));
  restart(el, 'enter');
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
      <div class="who">${target === ME ? '나' : '상대'}</div>
      <div class="heart"><svg viewBox="0 0 100 90"><path d="M50 86 C20 64 4 46 4 26 C4 12 15 3 28 3 C38 3 46 9 50 17 C54 9 62 3 72 3 C85 3 96 12 96 26 C96 46 80 64 50 86Z"/></svg><b>${Math.max(0, before)}</b></div>
      <div class="tally">라이프</div>
    </div>`;
  const atk = `<div class="side ${ev.ref.side === ME ? 'me' : 'opp'}" data-s="${ev.ref.side}">
      <div class="who">${ev.ref.side === ME ? '나' : '상대'} <span class="role att">공격</span></div>
      ${cardHtml(c)}<div class="tally">공격 ${ev.damage}</div>
    </div>`;
  el.innerHTML = `<div class="stg life">
    <div class="plaque"><b>라이프 공격</b><small>${target === ME ? '내' : '상대'} 필드가 비었다 · 동전 없이 공격력만큼 1회</small></div>
    <div class="arena">${ev.ref.side === ME ? atk : heart}<div class="vs">VS</div>${ev.ref.side === ME ? heart : atk}</div>
    <p class="cap" aria-live="polite"></p>
    <button class="spd" data-act="speed" aria-label="재생 속도">×${Math.round(1 / S.k)}</button>
  </div>`;
  el.hidden = false;
  el.style.setProperty('--k', String(S.k));
  restart(el, 'enter');
  later(550, () => {
    restart(cardEl(ev.ref.side), ev.ref.side === ME ? 'lunge-r' : 'lunge-l');
  });
  later(800, () => {
    const h = sideEl(target)?.querySelector('.heart');
    if (!h) return;
    restart(h, 'struck');
    const b = h.querySelector('b');
    if (b) b.textContent = String(Math.max(0, ev.life));
    h.insertAdjacentHTML('beforeend', `<span class="fnum dmg">−${ev.damage}</span>`);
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
  }, 260 * S.k);
}

/** 이 사건이 열린 무대에 속하는가 (아니면 무대를 닫는다) */
export function stageKeeps(ev: GameEvent): boolean {
  if (!S.open) return false;
  if (S.mode === 'life') return false;
  const during = ['reveal', 'spell', 'cancel', 'ability', 'coins', 'hit', 'heal', 'death', 'noKill', 'duelEnd', 'summoned', 'debris', 'draw', 'capture'];
  const after = ['capture', 'draw', 'debris', 'death', 'ability', 'summoned', 'heal'];
  return (S.ended ? after : during).includes(ev.t);
}

/** 무대가 이 사건을 연출한다면 기다릴 시간(1배속 ms)을, 아니면 null을 돌려준다 */
export function stageEvent(ev: GameEvent, v: GameView, prev: GameView | null, text: string | null): number | null {
  if (ev.t === 'duelStart') {
    openDuel(ev, v);
    caption(text);
    return 1100;
  }
  if (ev.t === 'lifeHit') {
    openLife(ev, v, prev);
    caption(text);
    return 1800;
  }
  if (!S.open || !stageKeeps(ev)) return null;
  caption(text);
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
      };
      if (!el || el.classList.contains('down')) apply();
      else {
        el.classList.add('down');
        later(320, apply);
      }
      return 1000;
    }
    case 'spell':
    case 'cancel': {
      const side = ev.ref.side;
      const s = inStage(ev.ref) ? sideEl(side) : null;
      if (!s) return 700;
      const d = getDef(ev.defId);
      const c = S.cards.get(side)!;
      c.spell = false;
      refreshCard(side);
      const el = document.createElement('div');
      el.className = `spell${ev.t === 'cancel' ? ' void' : ''}`;
      el.innerHTML = `<div class="spart${artClass(d.id)}"></div><b>${esc(d.name)}</b>${ev.t === 'cancel' ? '<em>무효</em>' : ''}`;
      s.appendChild(el);
      later(1500, () => el.remove());
      return ev.t === 'cancel' ? 1100 : 1400;
    }
    case 'ability':
      if (inStage(ev.ref)) say(ev.ref.side, ev.text);
      return 1100;
    case 'coins': {
      const s = inStage(ev.ref) ? sideEl(ev.ref.side) : null;
      if (!s) return 600;
      const faces = [...ev.flips.map((h) => ({ h, gone: false })), ...Array.from({ length: ev.erased }, (_, i) => ({ h: i % 2 === 0, gone: true }))];
      const row = s.querySelector('.coins')!;
      row.innerHTML = faces
        .map((f, i) => `<span class="coin ${f.h ? 'H' : 'T'}${f.gone ? ' gone' : ''}" style="--i:${i}"><span class="c3"><span class="fh"></span><span class="ft"></span></span></span>`)
        .join('');
      row.setAttribute('aria-label', `동전 앞면 ${ev.flips.filter(Boolean).length}, 뒷면 ${ev.flips.filter((h) => !h).length}${ev.erased ? `, 지워짐 ${ev.erased}` : ''}`);
      S.spent.set(ev.ref.side, 0);
      const att = ev.ref.side === S.att;
      const tally = s.querySelector('.tally')!;
      tally.textContent = '';
      tally.classList.remove('show');
      const land = 1050 + (faces.length - 1) * 110;
      later(land + 120, () => {
        tally.textContent = ev.strikes ? `${ev.strikes}번 ${att ? '친다' : '반격'}` : att ? '못 친다' : '반격 없음';
        tally.classList.toggle('zero', !ev.strikes);
        restart(tally, 'show');
      });
      // 공격 쪽 동전이 떨어지는 동안 방어 쪽도 던진다 (두 사건이 겹치게)
      return att ? 650 : land + 550;
    }
    case 'hit': {
      const toIn = inStage(ev.to);
      const fromIn = inStage(ev.from);
      if (!toIn) {
        // 무대 밖 유닛이 맞았다 (드래곤의 갈라진 빛 등)
        if (fromIn) restart(cardEl(ev.from!.side), ev.from!.side === ME ? 'lunge-r' : 'lunge-l');
        return 700;
      }
      const to = ev.to.side;
      const impact = fromIn ? 230 : 60;
      if (fromIn) {
        const f = ev.from!.side;
        restart(cardEl(f), f === ME ? 'lunge-r' : 'lunge-l');
        // 쓴 앞면 동전을 끈다
        const n = S.spent.get(f) ?? 0;
        const lit = sideEl(f)?.querySelectorAll('.coin.H:not(.gone)')[n];
        lit?.classList.add('spent');
        S.spent.set(f, n + 1);
      }
      later(impact, () => {
        restart(cardEl(to), 'struck');
        setHp(to, ev.hp);
      });
      if (ev.damage > 0) {
        burst(to, 'hitb', impact);
        float(to, `−${ev.damage}`, 'dmg', impact);
      } else {
        burst(to, 'block', impact);
        float(to, '막음', 'blk', impact);
      }
      if (ev.shattered) {
        shatter(to, impact + 120);
        float(to, '깨짐!', 'brk', impact + 300);
        return 1400;
      }
      return 820;
    }
    case 'heal':
      if (inStage(ev.ref)) {
        setHp(ev.ref.side, ev.hp);
        float(ev.ref.side, `+${ev.amount}`, 'heal');
      }
      return 700;
    case 'death': {
      if (!inStage(ev.ref)) return 500;
      const el = cardEl(ev.ref.side);
      const where = ev.to === 'hand' ? '손으로' : ev.to === 'gone' ? '사라짐' : '매립지로';
      if (el && !el.classList.contains('broken')) restart(el, 'dead');
      float(ev.ref.side, where, 'where', 150);
      return el?.classList.contains('broken') ? 600 : 1000;
    }
    case 'noKill':
      for (const side of S.cards.keys()) {
        restart(cardEl(side), 'brace');
        float(side, '버팀', 'blk');
      }
      return 1000;
    case 'duelEnd': {
      S.ended = true;
      if (ev.winner !== null && S.cards.has(ev.winner)) {
        const el = cardEl(ev.winner);
        el?.classList.add('win');
        sideEl(ev.winner)?.insertAdjacentHTML('beforeend', '<div class="ribbon">승리</div>');
        return 1000;
      }
      return 500;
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
      return 800;
    }
    default:
      return 600;
  }
}
