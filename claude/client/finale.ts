// 판의 끝 (2026-12-26 만든 사람: 효과 고치기 다섯째. 전에는 이기든 지든 결과 창의 글자만 달랐다).
//   라이프가 0이 되면 심장에 금이 가고, 진 쪽 세력의 재료로 깨진다 (유리 조각, 리벳과 불꽃, 회로 칩, 플라스틱 토막, 별 먼지).
//   절정은 심장이 갈라지는 순간이다. 그 뒤는 결과를 확인하는 시간이라 짧고 가볍다 (2026-12-26 아스트라의 검토).
//   이긴 판: 상대 카드가 쓰러지고, 탁자가 밝아지며 내 유닛이 차례로 살짝 튀어 오른다. 결과 창은 위에서 떨어져 탁, 재료가 튄다.
//   진 판:   내 카드와 손패가 쓰러지고 불빛이 꺼진다. 결과 창은 천천히 떠오르고 재가 내린다.
// '승리' · '패배' 글자는 키우거나 꾸미지 않는다 (만든 사람이 정함). 결과 소리도 만든 사람이 고른 그대로, 창이 놓이는 때에 난다.
//
// 쓰러진 모습은 화면(main.ts)이 그리는 표시(.fallen · .won · .out)라 다시 그려도 남는다. 여기서는 거기까지 가는 움직임만 맡는다.
import { shiftApply, shiftDrop, shiftRun } from './shift';
import { sfx, soundCut } from './sound';

type Shape = 'shard' | 'rivet' | 'spark' | 'chip' | 'block' | 'star' | 'ash';
interface Bit { k: Shape; x: number; y: number; vx: number; vy: number; g: number; drag: number; t: number; life: number; s: number; a: number; va: number; f: number; vf: number; c: string; v: number[]; dim: number }

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const table = () => document.getElementById('table');
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

let bits: Bit[] = [];
let raf = 0;
let last = 0;
let timers = new Set<number>();
/** 기다리는 중인 마무리를 지금 끝낸다 (누르면 건너뛴다) */
let hurry: (() => void) | null = null;
/** 깨지고 있는 심장을 거두는 함수들. 무대에서 깨진 것(client/stage.ts)도 넘기면 함께 거둔다 */
const hearts = new Set<() => void>();

function later(ms: number, fn: () => void): number {
  const id = window.setTimeout(() => {
    timers.delete(id);
    fn();
  }, ms);
  timers.add(id);
  return id;
}
function layer(): HTMLElement | null {
  const t = table();
  if (!t) return null;
  let l = document.getElementById('end');
  if (!l) {
    l = document.createElement('div');
    l.id = 'end';
    l.setAttribute('aria-hidden', 'true');
    t.appendChild(l);
  }
  return l;
}
interface Box { x: number; y: number; w: number; h: number }
function boxOf(el: Element | null | undefined): Box | null {
  const t = table();
  if (!t || !el) return null;
  const a = t.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  const k = a.width / t.offsetWidth || 1;
  return b.width ? { x: (b.left - a.left) / k, y: (b.top - a.top) / k, w: b.width / k, h: b.height / k } : null;
}

/** 화면이 바뀐다: 남은 것을 모두 거둔다 */
export function finaleStop(): void {
  timers.forEach((t) => clearTimeout(t));
  timers = new Set();
  bits = [];
  cancelAnimationFrame(raf);
  raf = 0;
  hurry = null;
  hearts.clear();
  document.getElementById('end')?.remove();
  document.querySelectorAll('.end-glow').forEach((x) => x.remove());
}

// ── 재료 조각 ──
/** 세력의 최소 단위 한 조각 (뽑기 무대와 같은 재료) */
function piece(fac: string, x: number, y: number, vx: number, vy: number, size: number): Bit {
  const b: Bit = { k: 'shard', x, y, vx, vy, g: 620, drag: 0.7, t: 0, life: rnd(1, 1.7), s: size, a: rnd(0, 6), va: rnd(-6, 6), f: rnd(0, 6), vf: rnd(3, 9), c: '', v: [rnd(0.6, 1), rnd(0.45, 1), rnd(0.6, 1), rnd(0.5, 1)], dim: 1 };
  if (fac === '강철') {
    if (Math.random() < 0.45) return { ...b, k: 'spark', vx: vx * 1.5, vy: vy * 1.4, g: 420, drag: 2, life: rnd(0.4, 0.9), s: rnd(1.6, 3), c: pick(['#ffd27a', '#ff9d3c', '#fff1c4']) };
    return { ...b, k: 'rivet', g: 760, s: size * 0.56, c: pick(['#aab3bb', '#8a949d', '#c9a26a']) };
  }
  if (fac === '실리콘') return { ...b, k: 'chip', g: 520, s: size * 0.62, c: pick(['#1f6b58', '#1f6b58', '#2b8a72', '#14463a']), dim: 1 };
  if (fac === '플라스틱') return { ...b, k: 'block', g: 680, s: size * 0.7, c: pick(['#e5795f', '#f0c04a', '#5fb8a8', '#8f74d6', '#f3e6d0']) };
  if (fac === '암흑물질') return { ...b, k: 'star', g: 0, drag: 1.5, life: rnd(1.2, 2.2), s: rnd(1.4, 3.4), c: pick(['#c9b8ff', '#ffffff', '#9a7bff', '#ffcf9a']) };
  return { ...b, c: pick(['#6fc3e6', '#b9a2ff', '#ffd46b', '#f08fa6', '#86d9ac', '#e9f6ff']) };
}
function draw(c: CanvasRenderingContext2D, b: Bit): void {
  const p = b.t / b.life;
  c.globalAlpha = (p < 0.7 ? 1 : (1 - p) / 0.3) * b.dim;
  if (b.k === 'spark') {
    c.strokeStyle = b.c;
    c.lineWidth = b.s;
    c.beginPath();
    c.moveTo(b.x, b.y);
    c.lineTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035);
    c.stroke();
    return;
  }
  if (b.k === 'star') {
    const s = b.s * (0.75 + 0.25 * Math.sin(b.f));
    c.fillStyle = b.c;
    c.globalAlpha *= 0.25;
    c.beginPath();
    c.arc(b.x, b.y, s * 3, 0, 7);
    c.fill();
    c.globalAlpha *= 4;
    c.beginPath();
    c.arc(b.x, b.y, s, 0, 7);
    c.fill();
    return;
  }
  if (b.k === 'rivet') {
    c.fillStyle = b.c;
    c.beginPath();
    c.arc(b.x, b.y, b.s, 0, 7);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath();
    c.arc(b.x - b.s * 0.3, b.y - b.s * 0.35, b.s * 0.34, 0, 7);
    c.fill();
    return;
  }
  // 납작한 조각은 뒤집히며 떨어진다: 세로로 눌렀다 편다. 바로 설 때 한 번 번쩍
  const flat = Math.cos(b.f);
  c.save();
  c.translate(b.x, b.y);
  c.rotate(b.a);
  c.scale(1, Math.max(0.12, Math.abs(flat)));
  const s = b.s;
  c.fillStyle = b.c;
  if (b.k === 'shard') {
    c.globalAlpha *= 0.88;
    c.beginPath();
    c.moveTo(-s * b.v[0], -s * 0.15);
    c.lineTo(s * 0.1, -s * b.v[1]);
    c.lineTo(s * b.v[2], s * 0.1);
    c.lineTo(-s * 0.15, s * b.v[3]);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(22,16,12,0.85)';
    c.lineWidth = 1.3;
    c.stroke();
  } else if (b.k === 'chip') {
    c.fillRect(-s, -s, s * 2, s * 2);
    c.fillStyle = '#7ff3e2';
    for (const i of [-0.55, 0, 0.55]) {
      c.fillRect(s * i - 0.7, -s - 2.4, 1.4, 2.4);
      c.fillRect(s * i - 0.7, s, 1.4, 2.4);
    }
    c.fillRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8);
  } else if (b.k === 'block') {
    c.beginPath();
    c.roundRect(-s * 1.2, -s * 0.8, s * 2.4, s * 1.6, s * 0.35);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.38)';
    c.fillRect(-s * 0.8, -s * 0.5, s * 1.1, s * 0.3);
  } else c.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
  if (b.k !== 'ash' && Math.abs(flat) > 0.95) {
    c.globalAlpha *= 0.4;
    c.fillStyle = '#fff';
    c.fillRect(-s * 0.7, -s * 0.5, s * 1.2, s * 0.35);
  }
  c.restore();
}
function start(): void {
  const l = layer();
  if (!l || raf) return;
  const t = table()!;
  const W = t.offsetWidth;
  const H = t.offsetHeight;
  const d = Math.max(1, Math.min(2, (window.devicePixelRatio || 1) * (t.getBoundingClientRect().width / W || 1)));
  const cv = document.createElement('canvas');
  Object.assign(cv, { width: Math.round(W * d), height: Math.round(H * d) });
  l.appendChild(cv);
  const c = cv.getContext('2d')!;
  c.setTransform(d, 0, 0, d, 0, 0);
  last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    c.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.t += dt;
      if (b.t < 0) continue;
      const drag = Math.exp(-b.drag * dt);
      b.vx *= drag;
      b.vy = b.vy * drag + b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.va * dt;
      b.f += b.vf * dt;
      if (b.t < b.life) draw(c, b);
    }
    bits = bits.filter((b) => b.t < b.life && b.y < H + 40);
    if (bits.length && cv.isConnected) raf = requestAnimationFrame(frame);
    else {
      raf = 0;
      cv.remove();
    }
  };
  raf = requestAnimationFrame(frame);
}

// ── 심장 ──
const PATH = 'M50 86 C20 64 4 46 4 26 C4 12 15 3 28 3 C38 3 46 9 50 17 C54 9 62 3 72 3 C85 3 96 12 96 26 C96 46 80 64 50 86Z';
/** 갈라지는 금 (심장 그림의 좌표) */
const CRACK: [number, number][] = [[50, 17], [43, 30], [57, 42], [42, 56], [53, 68], [50, 86]];
const line = CRACK.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
/** 깨진 뒤 탁자의 라이프 자리에 남는 빈 심장 */
export const HEART_OUT = `<svg viewBox="0 0 100 90" aria-hidden="true"><path d="${PATH}"/><path class="crk" d="${line}"/></svg>`;

/** 심장이 깨진다: 금이 가고(0.28초) 둘로 갈라져 떨어지며 재료가 튄다. 깨지는 데 걸리는 때(ms)를 돌려준다
 *  (전에는 진 판을 바로 넘기면 결과 창이 뜬 뒤에 심장이 뒤늦게 깨졌다. 2026-12-26 아스트라의 검토) */
export function heartBreak(target: Element | null | undefined, fac: string, mine: boolean, k: number): { ms: number } {
  const at = boxOf(target);
  const l = layer();
  if (!at || !l || calm()) return { ms: 0 };
  const big = at.w > 100;
  const cut = CRACK.map(([x, y]) => `${x}% ${(y / 0.9).toFixed(1)}%`);
  const half = (left: boolean) => `<div class="end-half" style="clip-path: polygon(${left ? '-6% -6%' : '106% -6%'}, 50% -6%, ${cut.join(', ')}, 50% 106%, ${left ? '-6% 106%' : '106% 106%'})"><svg viewBox="0 0 100 90"><path d="${PATH}"/></svg></div>`;
  const el = document.createElement('div');
  el.className = 'end-heart';
  Object.assign(el.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
  el.innerHTML = `${half(true)}${half(false)}<svg class="end-crack" viewBox="0 0 100 90"><path pathLength="1" d="${line}"/></svg>`;
  l.appendChild(el);
  const pop = 280 * k;
  const own: number[] = [];
  el.querySelector('.end-crack path')!.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0.55, offset: 0.35 }, { strokeDashoffset: 0.5, offset: 0.55 }, { strokeDashoffset: 0 }], { duration: pop, fill: 'both' });
  el.animate([{ translate: '0 0' }, { translate: '-2px 1px' }, { translate: '2px -1px' }, { translate: '-3px 0' }, { translate: '3px 1px' }, { translate: '0 0' }], { duration: pop, easing: 'linear' });
  sfx.crack();
  own.push(later(pop, () => {
    sfx.heartbreak(fac, mine);
    el.querySelector('.end-crack')?.remove();
    const d = at.h * (big ? 1 : 1.5);
    el.querySelectorAll<HTMLElement>('.end-half').forEach((h, i) => {
      const s = i ? 1 : -1;
      h.animate([{}, { translate: `${s * at.w * 0.16}px ${-at.h * 0.05}px`, rotate: `${s * 7}deg`, offset: 0.22, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, { translate: `${s * at.w * 0.42}px ${d}px`, rotate: `${s * 38}deg`, opacity: 0 }], { duration: 760 * k, easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)', fill: 'forwards' });
    });
    later(780 * k, stop);
    const cx = at.x + at.w / 2;
    const cy = at.y + at.h * 0.45;
    const n = big ? 46 : 22;
    const power = big ? 430 : 230;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const sp = rnd(0.3, 1) * power;
      const r = at.w * rnd(0.05, 0.36);
      const b = piece(fac, cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a) * sp, Math.sin(a) * sp - power * 0.3, big ? rnd(6, 16) : rnd(4, 9));
      // 셋에 하나는 심장의 붉은 유약
      if (i % 3 === 0) Object.assign(b, { k: 'shard', c: pick(['#8a2f1c', '#a8432c', '#c9a453']), g: 640, drag: 0.7, life: rnd(0.9, 1.5), s: big ? rnd(6, 14) : rnd(4, 8) });
      bits.push(b);
    }
    start();
  }));
  const stop = () => {
    for (const id of own) {
      clearTimeout(id);
      timers.delete(id);
    }
    el.remove();
    hearts.delete(stop);
  };
  hearts.add(stop);
  return { ms: pop };
}

// ── 탁자의 마무리 ──
export interface Finale {
  win: boolean;
  /** 진 쪽 자리 번호와 세력, 이긴 쪽 자리 번호 */
  loser: number;
  winner: number;
  facLose: string;
  /** 탁자의 라이프 자리에서 심장이 깨져야 하나 (무대에서 이미 깨졌거나 기권이면 아니다) */
  heart: boolean;
  /** 무대가 걷히는 중이면 그동안 기다린다 (ms). 그사이에도 카드는 아직 서 있는 모습이다 */
  wait: number;
  speed: number;
}
/** 결과 창이 뜰 때까지. 어디든 누르면 바로 끝난다 */
export function finalePlay(f: Finale): Promise<void> {
  if (calm()) return Promise.resolve();
  const k = 1 / f.speed;
  return new Promise((done) => {
    const l = layer();
    if (!l) return done();
    const tap = document.createElement('div');
    tap.className = 'end-tap';
    l.appendChild(tap);
    const mine = new Set<number>();
    // 넘기면 함께 그만둘 것: 아직 쓰러지지 않은 카드 (심장은 hearts)
    const moved = new Set<string>();
    const move: typeof shiftRun = (sel, ...rest) => {
      moved.add(sel);
      shiftRun(sel, ...rest);
    };
    const at = (ms: number, fn: () => void) => {
      mine.add(later(ms * k, fn));
    };
    const end = () => {
      if (hurry !== end) return;
      hurry = null;
      mine.forEach((t) => {
        clearTimeout(t);
        timers.delete(t);
      });
      tap.remove();
      document.querySelectorAll('.end-glow').forEach((x) => x.animate([{}, { opacity: 0 }], { duration: 400, delay: f.win ? 0 : 450, fill: 'forwards' }).finished.then(() => x.remove(), () => {}));
      done();
    };
    hurry = end;
    tap.addEventListener('click', () => {
      // 이 장면에 남은 것만 거둔다: 결과 창과 결과 소리는 이 뒤에 온다
      hearts.forEach((stop) => stop());
      shiftDrop(moved);
      bits = [];
      soundCut(25);
      end();
    });

    let t0 = f.wait;
    if (f.heart) {
      heartBreak(table()?.querySelector(`.ledger.${f.win ? 'opp' : 'me'} .life`), f.facLose, !f.win, k);
      t0 += 560;
    }
    // 어두워지는 때를 늦춘다: 쓰러진 표시(.fallen)는 이미 그려져 있다. 색은 서서히 바꾸지 않고 한 번에 (가벼운 휴대폰)
    const lit = (sel: string, ms: number) => move(`${sel}:not(._)`, [{ filter: 'none' }, {}], ms * k, 0, 'steps(1, end)');
    lit('.ledger.fallen .pimg', t0 + 40);
    const side = f.win ? -1 : 1;
    const ms = 420 * k;
    // 진 쪽의 유닛이 하나씩 쓰러진다 (쓰러진 모습은 .fallen)
    const down = [...(table()?.querySelectorAll<HTMLElement>(`.slot.unit[data-side="${f.loser}"]`) ?? [])];
    down.forEach((s, i) => {
      const wait = (t0 + i * 85) * k;
      move(`.slot.unit[data-side="${f.loser}"][data-slot="${s.dataset.slot}"]`, [{ rotate: '0deg', translate: '0 0', easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, { rotate: `${s.dataset.slot === '1' || s.dataset.slot === '3' ? -11 : 11}deg`, translate: `0 ${side * 15}px`, offset: 0.62 }, {}], ms, wait, 'linear');
      lit(`.slot.unit[data-side="${f.loser}"][data-slot="${s.dataset.slot}"]`, t0 + i * 85 + 250);
      at(t0 + i * 85 + 250, () => sfx.topple(i));
    });
    const glow = document.createElement('div');
    glow.className = `end-glow ${f.win ? 'warm' : 'cold'}`;
    // 불빛은 탁자에만 진다: 결과 창보다 아래에 둔다 (종이까지 어둡게 덮어 칙칙했다)
    table()!.appendChild(glow);
    if (f.win) {
      glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0.6 }], { duration: 900 * k, delay: (t0 + 60) * k, fill: 'both', easing: 'ease-out' });
      const up = [...(table()?.querySelectorAll<HTMLElement>(`.slot.unit[data-side="${f.winner}"]`) ?? [])];
      const t1 = t0 + 120;
      up.forEach((s, i) => {
        move(`.slot.unit[data-side="${f.winner}"][data-slot="${s.dataset.slot}"]`, [{ translate: '0 0', scale: 1 }, { translate: '0 -8px', scale: 1.025, offset: 0.4, easing: 'ease-in' }, { translate: '0 0', scale: 1 }], 320 * k, (t1 + i * 65) * k, 'ease-out');
        // 종은 처음 반응하는 유닛과 마지막 초상에만. 유닛이 하나면 한 번
        if (!i && up.length > 1) at(t1 + 40, () => sfx.cheer(0));
      });
      shiftRun('.ledger.me .portrait', [{ scale: 1 }, { scale: 1.06, offset: 0.4 }, { scale: 1 }], 420 * k, (t1 + up.length * 65) * k, 'ease-out');
      at(t1 + up.length * 65, () => sfx.cheer(2));
      at(t1 + up.length * 65 + 170, end);
    } else {
      const hand = table()?.querySelectorAll('.hand .hcard').length ?? 0;
      for (let i = 1; i <= hand; i++) {
        lit(`.hand .hcard:nth-child(${i})`, t0 + 380 + i * 40);
        move(`.hand .hcard:nth-child(${i})`, [{ translate: '0 0', rotate: '0deg' }, {}], 460 * k, (t0 + 200 + i * 40) * k, 'cubic-bezier(0.5, 0, 0.8, 0.7)');
      }
      if (hand) at(t0 + 420, () => sfx.sweep());
      glow.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000 * k, delay: t0 * k, fill: 'both', easing: 'ease-in' });
      at(t0 + 60, () => sfx.gloom());
      at(t0 + 820, end);
    }
    shiftApply();
  });
}

/** 결과 창이 탁자에 놓였다. 이겼으면 가장자리에서 내 재료가 튀고, 졌으면 재가 내린다 */
export function finaleLand(win: boolean, fac: string): void {
  const l = layer();
  const t = table();
  if (!l || !t || calm()) return;
  const s = boxOf(t.querySelector('#ov .sheet.over')) ?? boxOf(t.querySelector('.field'));
  if (!s) return;
  if (win) {
    for (let i = 0; i < 24; i++) {
      // 종이의 네 변에서 바깥으로: 옆변에서 많이
      const u = Math.random();
      const horiz = i % 3 === 0;
      const dir = Math.random() < 0.5 ? -1 : 1;
      const x = horiz ? s.x + s.w * u : dir < 0 ? s.x : s.x + s.w;
      const y = horiz ? s.y : s.y + s.h * u;
      bits.push(piece(fac, x, y, horiz ? rnd(-150, 150) : dir * rnd(90, 400), horiz ? -rnd(160, 420) : -rnd(60, 380), rnd(5, 13)));
    }
  } else {
    for (let i = 0; i < 26; i++) {
      // 글을 가리지 않게 창의 양옆으로만
      const left = i % 2 === 0;
      const x = left ? rnd(0, s.x) : rnd(s.x + s.w, t.offsetWidth);
      bits.push({ ...piece('유리', x, rnd(-60, 60), rnd(-10, 10), rnd(24, 60), rnd(1.6, 3.6)), k: 'ash', g: 6, drag: 0, t: -rnd(0, 1.4), life: rnd(3, 5), va: rnd(-1.5, 1.5), vf: rnd(1, 3), c: pick(['#8c8478', '#6d675f', '#a59a8a']), dim: 0.7 });
    }
  }
  start();
}
