// 연금술 가속기 (뽑기 무대, 2026-12-26 만든 사람: 효과가 가장 모자란 곳은 카드 뽑기).
// 글자 창에서 카드가 바로 튀어나오던 것을 한 편의 연출로: 정수가 놋쇠 가속기로 빨려 들고 → 고리가 빨라지며 빛 색이 등급을 예고하고
// → 번쩍, 카드 뒷면 → 눌러서 뒤집기 → 등급마다 다른 마무리(세력의 최소 단위가 튄다) → 봉랍 '획득' 또는 은화로 부서져 지갑으로.
// 누르면 건너뛴다. 뽑은 결과는 단추를 누른 순간 이미 저장되므로 언제 닫아도 잃지 않는다.
import { getDef, type CardDef, type UnitDef } from '../engine';
import { artClass } from './art';
import { badges, fitNames, nameStrip } from './cardface';
import { DRAW_COST, DRAW_ODDS, draw, owned, wallet } from './collection';
import { sfx } from './sound';
import ESSENCE from '../assets/props/essence.webp?url';
import SILVER from '../assets/props/silver.webp?url';

const RARITY: Record<string, string> = { UC: '언커먼', R: '레어', U: '유니크' };
const KIND: Record<string, string> = { unit: '유닛', item: '강화', spell: '전술', site: '건축' };
type RGB = [number, number, number];
/** 등급 빛: 게임의 등급 재질 그대로 (청자 · 밝힌 자수정 · 황금). 처음 도는 빛은 아직 등급을 모르는 은빛 */
const LIGHT: Record<string, RGB> = { '': [226, 230, 240], UC: [150, 224, 188], R: [186, 134, 246], U: [255, 204, 92] };
const STEPS = ['UC', 'R', 'U'];
/** 마무리의 크기: [튀는 조각 수, 세기, 부서질 때 은화 수] */
const FINISH: Record<string, [number, number, number]> = { UC: [22, 300, 8], R: [60, 420, 12], U: [120, 560, 20] };
const ACCENT: Record<string, () => void> = { 유리: sfx.shatter, 강철: sfx.anvil, 실리콘: sfx.zap, 플라스틱: sfx.rattle };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 가속기 그림 (고리 셋: 멈춘 바깥 고리에 네 재료의 문장, 도는 자석 고리, 거꾸로 도는 안쪽 고리) ──
/** 빛이 도는 길의 반지름 (자석 고리) */
const TRACK = 116;
const at = (r: number, deg: number): [number, number] => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
const DEFS = `<defs>
  <linearGradient id="dwB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6cb8c"/><stop offset=".22" stop-color="#a88241"/><stop offset=".45" stop-color="#5a411c"/><stop offset=".62" stop-color="#b8924f"/><stop offset=".82" stop-color="#74572a"/><stop offset="1" stop-color="#3a2912"/></linearGradient>
  <linearGradient id="dwC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d98d5a"/><stop offset=".5" stop-color="#9c5228"/><stop offset="1" stop-color="#532510"/></linearGradient>
  <radialGradient id="dwR" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fbeab9"/><stop offset=".45" stop-color="#b48d49"/><stop offset="1" stop-color="#4c3818"/></radialGradient>
  <radialGradient id="dwW" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#050302"/><stop offset=".72" stop-color="#120b06"/><stop offset="1" stop-color="#2a1b10"/></radialGradient></defs>`;
const svg = (cls: string, body: string) => `<svg class="${cls}" viewBox="-162 -162 324 324" aria-hidden="true">${body}</svg>`;
/** 네 재료의 문장 (창 제목 밑의 무늬와 같은 최소 단위): [세력, 자리 각도, 가운데 x·y, 선, 점] */
const MARKS: [string, number, number, number, string, number[][]][] = [
  ['유리', -90, 14.5, 11, 'M7 8L13 3L20 6L19 15L10 17Z M10 17L8 22 M20 6L23 3', [[7, 8], [13, 3], [20, 6], [19, 15], [10, 17]]],
  ['강철', 0, 46, 12, 'M38 4H54V20H38Z', [[38, 4], [54, 4], [54, 20], [38, 20], [46, 12]]],
  ['실리콘', 90, 78, 12, 'M78 3.5L85.4 7.8V16.2L78 20.5L70.6 16.2V7.8Z', [[78, 3.5], [85.4, 7.8], [85.4, 16.2], [78, 20.5], [70.6, 16.2], [70.6, 7.8]]],
  ['플라스틱', 180, 110.5, 12, 'M98 15L103 9L108 15L113 9L118 15L123 9', [[98, 15], [103, 9], [108, 15], [113, 9], [118, 15], [123, 9]]],
];
function machineHtml(): string {
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const [x1, y1] = at(137, i * 5);
    const [x2, y2] = at(i % 6 ? 141 : 144, i * 5);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
  }).join('');
  const rivets = Array.from({ length: 8 }, (_, i) => {
    const [x, y] = at(149, 22.5 + i * 45);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="url(#dwR)" stroke="#2e1f07" stroke-width=".8"/>`;
  }).join('');
  const marks = MARKS.map(([fac, deg, cx, cy, d, dots]) => {
    const [x, y] = at(144, deg);
    return `<g class="dw-mark" data-f="${fac}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="17" fill="url(#dwB)" stroke="#1a0f06" stroke-width="1.2"/><circle class="disc" r="13.5"/><g transform="scale(.82) translate(${-cx} ${-cy})"><path d="${d}"/>${dots.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.9"/>`).join('')}</g></g>`;
  }).join('');
  const coils = Array.from({ length: 24 }, (_, i) => `<g transform="rotate(${i * 15}) translate(0 ${-TRACK})"><rect x="-6.5" y="-9.5" width="13" height="19" rx="2.6" fill="url(#dwC)" stroke="#1a0f06" stroke-width="1"/><path d="M-6 -4.5H6M-6 0H6M-6 4.5H6" stroke="#3b1808" stroke-width="1" opacity=".7"/><path d="M-4.5 -8H4.5" stroke="#ffd9b8" stroke-width="1" opacity=".45"/></g>`).join('');
  const tri = (o: number) => `M${[0, 120, 240].map((k) => at(80, o + k).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
  const nodes = Array.from({ length: 6 }, (_, i) => { const [x, y] = at(80, 30 + i * 60); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="url(#dwR)" stroke="#2e1f07" stroke-width=".8"/>`; }).join('');
  return `<div class="dw-machine">
    ${svg('dw-r dw-well', `${DEFS}<circle r="102" fill="url(#dwW)"/>`)}
    ${svg('dw-r dw-mid', `<circle r="${TRACK}" fill="none" stroke="#1c110a" stroke-width="26"/><circle r="103" fill="none" stroke="url(#dwB)" stroke-width="2.4"/><circle r="129" fill="none" stroke="url(#dwB)" stroke-width="2.4"/>${coils}`)}
    ${svg('dw-r dw-inner', `<circle r="92" fill="none" stroke="url(#dwB)" stroke-width="4"/><g fill="none" stroke="#c9a453" stroke-width="1.1" opacity=".5"><path d="${tri(-90)}"/><path d="${tri(90)}"/><circle r="40"/></g>${nodes}`)}
    ${svg('dw-r dw-outer', `<circle r="147" fill="none" stroke="#120a05" stroke-width="27"/><circle r="147" fill="none" stroke="url(#dwB)" stroke-width="23"/><circle r="157" fill="none" stroke="#f6e2ae" stroke-width=".9" opacity=".55"/><circle r="136.4" fill="none" stroke="#1a0f06" stroke-width="1.4"/><g stroke="#2e1f07" stroke-width="1">${ticks}</g>${rivets}${marks}`)}
  </div>`;
}

// ── 입자 ──
interface Bit { k: 'shard' | 'rivet' | 'spark' | 'stick' | 'dust'; x: number; y: number; vx: number; vy: number; g: number; drag: number; t: number; life: number; s: number; a: number; va: number; c: string; v?: number[] }
interface Trace { pts: [number, number][]; dir: number; speed: number; run: number; t: number; life: number; c: string }
interface Wave { t: number; dur: number; r0: number; r1: number; w: number; c: RGB }
interface Flyer { img: HTMLImageElement; x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; t: number; dur: number; s0: number; s1: number; a: number; va: number; land: () => void }

let root: HTMLElement | null = null;
let back: CanvasRenderingContext2D | null = null;
let front: CanvasRenderingContext2D | null = null;
let W = 960;
let H = 540;
let raf = 0;
let last = 0;
/** 이번 뽑기의 번호: 닫거나 새로 뽑으면 앞의 연출은 스스로 멈춘다 */
let run = 0;
let phase: 'idle' | 'charge' | 'back' | 'show' = 'idle';
/** 기다리는 중인 걸음을 지금 끝낸다 (건너뛰기) */
let hurry: (() => void) | null = null;
let fast = false;
let onTap: (() => void) | null = null;
let hushCharge: (() => void) | null = null;
const fx = { spin: 0, spin2: 0, w: 0.12, wTo: 0.12, beam: 0, beamTo: 0, r: 1, rTo: 1, head: 0, col: [...LIGHT['']] as RGB, colTo: LIGHT[''], rays: 0, raysTo: 0, rayA: 0, flash: 0, bits: [] as Bit[], traces: [] as Trace[], waves: [] as Wave[], fly: [] as Flyer[], drawn: false };
const imgs: Record<string, HTMLImageElement> = {};
const img = (src: string): HTMLImageElement => (imgs[src] ??= Object.assign(new Image(), { src }));

const $ = <T extends HTMLElement>(sel: string): T | null => root?.querySelector<T>(sel) ?? null;
/** 화면 요소의 가운데를 무대 좌표로 (탁자는 화면 크기에 맞춰 줄어든다) */
function centre(el: Element | null): [number, number] {
  if (!root || !el) return [W / 2, H / 2];
  const a = root.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  const k = a.width / root.offsetWidth || 1;
  return [(b.left + b.width / 2 - a.left) / k, (b.top + b.height / 2 - a.top) / k];
}
/** 가속기의 가운데 (style.css .dw-machine과 같은 자리) */
const mid = (): [number, number] => [W / 2, H / 2 - 4];

function size(): void {
  if (!root) return;
  W = root.offsetWidth;
  H = root.offsetHeight;
  const k = root.getBoundingClientRect().width / W || 1;
  const d = Math.max(1, Math.min(2, (window.devicePixelRatio || 1) * k));
  for (const c of root.querySelectorAll('canvas')) {
    const w = Math.round(W * d);
    const h = Math.round(H * d);
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
    c.getContext('2d')!.setTransform(d, 0, 0, d, 0, 0);
  }
}

const GLASS = ['#9adcf0', '#c9b8ff', '#ffe6a3', '#f7b3c2', '#aeeacb', '#ffffff'];
/** 세력의 최소 단위가 카드에서 튄다: 유리 = 유리 조각, 강철 = 리벳과 불꽃, 실리콘 = 회로 선, 플라스틱 = 부러진 런너 */
function burst(fac: string, n: number, power: number): void {
  const [cx, cy] = mid();
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2);
    const sp = rnd(0.45, 1) * power;
    const x = cx + Math.cos(a) * rnd(40, 88);
    const y = cy + Math.sin(a) * rnd(60, 120);
    const base = { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - power * 0.18, t: 0, a: rnd(0, 6), va: rnd(-7, 7) };
    if (fac === '강철') {
      if (i % 5 < 2) fx.bits.push({ ...base, k: 'rivet', g: 620, drag: 0.6, life: rnd(0.9, 1.5), s: rnd(3, 6), c: pick(['#aab3bb', '#8a949d', '#c9a26a']) });
      else fx.bits.push({ ...base, k: 'spark', vx: base.vx * 1.5, vy: base.vy * 1.5, g: 420, drag: 2.2, life: rnd(0.35, 0.8), s: rnd(1.2, 2.4), c: pick(['#ffd27a', '#ff9d3c', '#fff1c4']) });
    } else if (fac === '실리콘') {
      if (i % 3) fx.traces.push({ pts: [[x, y]], dir: Math.round(a / (Math.PI / 4)), speed: rnd(0.7, 1.2) * power * 0.85, run: rnd(18, 54), t: 0, life: rnd(0.7, 1.25), c: pick(['#7ff3e2', '#7ff3e2', '#ff74d4', '#ffc46b']) });
      else fx.bits.push({ ...base, k: 'spark', g: 0, drag: 2.6, life: rnd(0.4, 0.9), s: rnd(1.2, 2.2), c: '#c9fff6' });
    } else if (fac === '플라스틱') fx.bits.push({ ...base, k: 'stick', g: 640, drag: 0.7, life: rnd(0.9, 1.5), s: rnd(9, 22), c: pick(['#e5795f', '#e5795f', '#f0c9a8', '#8f74d6', '#5fb8a8']) });
    else fx.bits.push({ ...base, k: 'shard', g: 460, drag: 0.8, life: rnd(0.9, 1.6), s: rnd(6, 17), c: pick(GLASS), v: [rnd(0.6, 1), rnd(0.4, 1), rnd(0.6, 1)] });
  }
}
function dust(n: number): void {
  const [cx, cy] = mid();
  for (let i = 0; i < n; i++) fx.bits.push({ k: 'dust', x: cx + rnd(-230, 230), y: cy - rnd(60, 250), vx: rnd(-14, 14), vy: rnd(16, 52), g: 0, drag: 0, t: -rnd(0, 1.1), life: rnd(1.4, 2.6), s: rnd(1, 2.5), a: rnd(0, 6), va: rnd(2, 5), c: '#ffdf92' });
}
function fly(src: string, from: [number, number], to: [number, number], bend: number, delay: number, dur: number, s0: number, s1: number, land: () => void): void {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  fx.fly.push({ img: img(src), x0: from[0], y0: from[1], cx: mx - dy * bend, cy: my + dx * bend, x1: to[0], y1: to[1], t: -delay, dur, s0, s1, a: rnd(-0.6, 0.6), va: rnd(-5, 5), land });
}

function frame(now: number): void {
  if (!root || !back || !front) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  const ease = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-k * dt));
  fx.w = ease(fx.w, fx.wTo, fx.wTo > fx.w ? 4.2 : 2.2);
  fx.spin += fx.w * dt;
  fx.spin2 -= fx.w * 0.62 * dt;
  fx.head += (0.6 + fx.w * 1.25) * dt;
  fx.beam = ease(fx.beam, fx.beamTo, 5);
  fx.r = ease(fx.r, fx.rTo, 14);
  fx.rays = ease(fx.rays, fx.raysTo, 3);
  fx.rayA += dt * 0.22;
  fx.flash = Math.max(0, fx.flash - dt * 2.9);
  for (let i = 0; i < 3; i++) fx.col[i] = ease(fx.col[i], fx.colTo[i], 9);
  const m = root.querySelector<HTMLElement>('.dw-mid');
  const n = root.querySelector<HTMLElement>('.dw-inner');
  if (m) m.style.transform = `rotate(${fx.spin.toFixed(4)}rad)`;
  if (n) n.style.transform = `rotate(${fx.spin2.toFixed(4)}rad)`;
  const alive = fx.beam > 0.01 || fx.rays > 0.01 || fx.flash > 0 || fx.bits.length || fx.traces.length || fx.waves.length || fx.fly.length;
  if (!alive && !fx.drawn) return; // 쉬는 동안에는 고리만 천천히 돈다
  back.clearRect(0, 0, W, H);
  front.clearRect(0, 0, W, H);
  fx.drawn = !!alive;
  if (!alive) return;
  const [cx, cy] = mid();

  // 뒤: 후광 · 빛줄기 · 물결
  back.globalCompositeOperation = 'lighter';
  if (fx.rays > 0.01) {
    const g = back.createRadialGradient(cx, cy, 30, cx, cy, 430);
    g.addColorStop(0, css(fx.col, 0.5 * fx.rays));
    g.addColorStop(0.5, css(fx.col, 0.16 * fx.rays));
    g.addColorStop(1, css(fx.col, 0));
    back.fillStyle = g;
    back.beginPath();
    for (let i = 0; i < 18; i++) {
      const a = fx.rayA + (i * Math.PI) / 9;
      const w = i % 2 ? 0.055 : 0.1;
      back.moveTo(cx, cy);
      back.lineTo(cx + Math.cos(a - w) * 440, cy + Math.sin(a - w) * 440);
      back.lineTo(cx + Math.cos(a + w) * 440, cy + Math.sin(a + w) * 440);
      back.closePath();
    }
    back.fill();
  }
  if (fx.beam > 0.01) {
    const e = Math.min(1, fx.w / 12);
    const R = TRACK * fx.r;
    const glow = 40 + 92 * e;
    const g = back.createRadialGradient(cx, cy, 0, cx, cy, glow);
    g.addColorStop(0, css([255, 255, 255], 0.75 * fx.beam * (0.35 + 0.65 * e)));
    g.addColorStop(0.35, css(fx.col, 0.5 * fx.beam * (0.4 + 0.6 * e)));
    g.addColorStop(1, css(fx.col, 0));
    back.fillStyle = g;
    back.fillRect(cx - glow, cy - glow, glow * 2, glow * 2);
    back.lineCap = 'butt';
    const len = 0.4 + e * 1.65;
    const M = 26;
    for (let h = 0; h < 3; h++) {
      const a0 = fx.head + (h * Math.PI * 2) / 3;
      for (let i = 0; i < M; i++) {
        const f = 1 - i / M;
        const z = a0 - (len * i) / M;
        const y = a0 - (len * (i + 1)) / M;
        // 번짐 · 빛 · 흰 심지
        for (const [w, al, c] of [[26 * (0.4 + e), 0.13, fx.col], [6 + 8 * e, 0.6, fx.col], [1.6 + 2.6 * e, 0.95, [255, 255, 255]]] as [number, number, RGB][]) {
          back.strokeStyle = css(c, al * f * f * fx.beam);
          back.lineWidth = w * (0.35 + 0.65 * f);
          back.beginPath();
          back.arc(cx, cy, R, y, z);
          back.stroke();
        }
      }
      const hx = cx + Math.cos(a0) * R;
      const hy = cy + Math.sin(a0) * R;
      const hr = 15 + 15 * e;
      const hg = back.createRadialGradient(hx, hy, 0, hx, hy, hr);
      hg.addColorStop(0, css([255, 255, 255], fx.beam));
      hg.addColorStop(0.3, css(fx.col, 0.7 * fx.beam));
      hg.addColorStop(1, css(fx.col, 0));
      back.fillStyle = hg;
      back.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
    }
  }
  fx.waves = fx.waves.filter((w) => (w.t += dt) < w.dur);
  for (const w of fx.waves) {
    if (w.t < 0) continue;
    const p = w.t / w.dur;
    const q = 1 - (1 - p) ** 3;
    back.strokeStyle = css(w.c, (1 - p) * 0.9);
    back.lineWidth = w.w * (1 - p) + 0.6;
    back.beginPath();
    back.arc(cx, cy, w.r0 + (w.r1 - w.r0) * q, 0, Math.PI * 2);
    back.stroke();
  }

  // 앞: 조각 · 회로 선 · 나는 결정과 은화 · 섬광
  front.globalCompositeOperation = 'source-over';
  fx.bits = fx.bits.filter((b) => (b.t += dt) < b.life);
  for (const b of fx.bits) {
    if (b.t < 0) continue;
    const dr = Math.exp(-b.drag * dt);
    b.vx *= dr;
    b.vy = b.vy * dr + b.g * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.a += b.va * dt;
    const p = b.t / b.life;
    front.globalAlpha = b.k === 'dust' ? Math.sin(Math.PI * p) * (0.5 + 0.5 * Math.sin(b.a * 3)) : p < 0.65 ? 1 : (1 - p) / 0.35;
    front.fillStyle = b.c;
    if (b.k === 'spark') {
      front.strokeStyle = b.c;
      front.lineWidth = b.s;
      front.lineCap = 'round';
      front.beginPath();
      front.moveTo(b.x, b.y);
      front.lineTo(b.x - b.vx * 0.045, b.y - b.vy * 0.045);
      front.stroke();
      continue;
    }
    if (b.k === 'dust') {
      front.beginPath();
      front.arc(b.x, b.y, b.s, 0, 7);
      front.fill();
      continue;
    }
    front.save();
    front.translate(b.x, b.y);
    front.rotate(b.a);
    if (b.k === 'shard') {
      const [q, r, u] = b.v!;
      front.beginPath();
      front.moveTo(-b.s * q, b.s * 0.45);
      front.lineTo(b.s * r, b.s * 0.55);
      front.lineTo(b.s * 0.1, -b.s * u);
      front.closePath();
      front.globalAlpha *= 0.82;
      front.fill();
      front.strokeStyle = 'rgba(255,255,255,.9)';
      front.lineWidth = 0.9;
      front.stroke();
    } else if (b.k === 'rivet') {
      front.beginPath();
      front.arc(0, 0, b.s, 0, 7);
      front.fill();
      front.strokeStyle = '#2b2f33';
      front.lineWidth = 1;
      front.stroke();
      front.rotate(-b.a);
      front.fillStyle = 'rgba(255,255,255,.75)';
      front.beginPath();
      front.arc(-b.s * 0.32, -b.s * 0.36, b.s * 0.3, 0, 7);
      front.fill();
    } else {
      // 부러진 런너: 가는 막대 끝에 게이트 토막
      front.fillRect(-b.s / 2, -1.6, b.s, 3.2);
      front.fillRect(-b.s / 2 - 2, -3.4, 4.6, 6.8);
      front.fillStyle = 'rgba(255,255,255,.4)';
      front.fillRect(-b.s / 2, -1.6, b.s, 1);
    }
    front.restore();
  }
  front.globalCompositeOperation = 'lighter';
  fx.traces = fx.traces.filter((q) => (q.t += dt) < q.life);
  for (const q of fx.traces) {
    const p = q.t / q.life;
    const step = q.speed * (1 - p) * dt;
    const head = q.pts[q.pts.length - 1];
    const a = (q.dir * Math.PI) / 4;
    q.run -= step;
    if (q.pts.length === 1 || q.run <= 0) {
      q.pts.push([head[0], head[1]]);
      if (q.run <= 0) {
        q.dir += pick([-1, 1]);
        q.run = rnd(16, 50);
      }
    } else {
      head[0] += Math.cos(a) * step;
      head[1] += Math.sin(a) * step;
    }
    front.globalAlpha = p < 0.55 ? 1 : (1 - p) / 0.45;
    front.strokeStyle = front.fillStyle = q.c;
    front.lineWidth = 1.7;
    front.lineJoin = 'round';
    front.beginPath();
    q.pts.forEach(([x, y], i) => (i ? front!.lineTo(x, y) : front!.moveTo(x, y)));
    front.stroke();
    const e = q.pts[q.pts.length - 1];
    front.beginPath();
    front.arc(e[0], e[1], 3, 0, 7);
    front.fill();
  }
  front.globalAlpha = 1;
  front.globalCompositeOperation = 'source-over';
  const landed: Flyer[] = [];
  fx.fly = fx.fly.filter((f) => {
    f.t += dt;
    if (f.t >= f.dur) landed.push(f);
    return f.t < f.dur;
  });
  for (const f of fx.fly) {
    if (f.t < 0) continue;
    const p = f.t / f.dur;
    const e = p * p * (1.6 - 0.6 * p);
    const u = 1 - e;
    const x = u * u * f.x0 + 2 * u * e * f.cx + e * e * f.x1;
    const y = u * u * f.y0 + 2 * u * e * f.cy + e * e * f.y1;
    const s = f.s0 + (f.s1 - f.s0) * e;
    front.save();
    front.translate(x, y);
    const gl = front.createRadialGradient(0, 0, 0, 0, 0, s * 1.1);
    gl.addColorStop(0, f.img.src === ESSENCE ? 'rgba(196,140,255,.55)' : 'rgba(235,240,250,.38)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    front.fillStyle = gl;
    front.fillRect(-s * 1.1, -s * 1.1, s * 2.2, s * 2.2);
    front.rotate(f.a + f.va * p);
    if (f.img.complete && f.img.naturalWidth) front.drawImage(f.img, -s / 2, -s / 2, s, s);
    front.restore();
  }
  for (const f of landed) f.land();
  if (fx.flash > 0) {
    const g = front.createRadialGradient(cx, cy, 0, cx, cy, 120 + 420 * fx.flash);
    g.addColorStop(0, `rgba(255,255,255,${Math.min(1, fx.flash * 1.2)})`);
    g.addColorStop(0.4, css(fx.col, fx.flash * 0.75));
    g.addColorStop(1, css(fx.col, 0));
    front.fillStyle = g;
    front.fillRect(0, 0, W, H);
  }
}

// ── 진행 ──
const wait = (ms: number) =>
  new Promise<void>((ok) => {
    if (fast) return ok();
    const id = setTimeout(done, ms);
    function done() {
      clearTimeout(id);
      if (hurry === done) hurry = null;
      ok();
    }
    hurry = done;
  });
const line = (text: string) => {
  const el = $('.dw-line');
  if (el) el.textContent = text;
};
const count = (kind: 'ess' | 'silver', v: number) => {
  const el = $(`.dw-wallet .${kind} b`);
  if (el) el.textContent = String(v);
};
function shake(big: boolean): void {
  const el = $('.dw-stage');
  if (!el || calm()) return;
  el.classList.remove('jolt', 'jolt2');
  void el.offsetWidth;
  el.classList.add(big ? 'jolt2' : 'jolt');
}
function button(): void {
  const b = $<HTMLButtonElement>('.dw-go');
  if (!b) return;
  const lack = wallet().essence < DRAW_COST;
  b.disabled = lack;
  b.textContent = `${root!.classList.contains('again') ? '한 번 더' : '뽑기'} · 정수 ${DRAW_COST}`;
  root!.classList.toggle('busy', phase !== 'idle');
}

function cardFront(d: CardDef): string {
  const unit = d.kind === 'unit' ? (d as UnitDef) : null;
  const sub = unit ? unit.form : `${KIND[d.kind] ?? ''}${d.short ? ` · ${d.short}` : ''}`;
  return `<div class="sart${artClass(d.id)}"></div><span class="tagc stag">${d.cost}</span>
    <span class="slip sslip"><i class="pin"></i>${nameStrip(d.name, 'snm')}<span class="srow"><small class="sform">${esc(sub)}</small>${unit ? `<span class="bdg">${badges({ atk: unit.atk, def: unit.def, hp: unit.hp })}</span>` : ''}</span></span>`;
}

/** 단추를 눌렀다: 한 장 뽑고 연출을 튼다 */
export async function drawGo(): Promise<void> {
  if (!root || phase !== 'idle') return;
  const was = wallet();
  const got = draw();
  if (!got) return;
  const d = getDef(got.id);
  const rar = d.rarity && FINISH[d.rarity] ? d.rarity : 'UC';
  const have = owned(d.id);
  const my = ++run;
  const dead = () => my !== run || !root;
  const holder = $('.dw-hold')!;
  fast = false;
  phase = 'charge';
  root.classList.add('again');
  root.classList.remove('lit', 'dim');
  root.querySelectorAll('.dw-mark.on').forEach((m) => m.classList.remove('on'));
  fx.raysTo = 0;
  button();
  line('');
  holder.classList.add('out');
  const still = calm();

  if (!still) {
    // 1. 정수 결정이 지갑에서 가속기로
    const from = centre($('.dw-wallet .ess i'));
    const to = mid();
    const N = 10;
    for (let i = 0; i < N; i++)
      fly(ESSENCE, from, to, rnd(-0.32, 0.05), i * 0.055, 0.56, 27, 15, () => {
        if (dead() || fast) return;
        sfx.essIn(i);
        count('ess', was.essence - Math.round(((i + 1) / N) * DRAW_COST));
        fx.beamTo = 0.35 + (i / N) * 0.65;
        fx.wTo = 0.6 + i * 0.22;
      });
    fx.colTo = LIGHT[''];
    fx.col = [...LIGHT['']] as RGB;
    fx.r = fx.rTo = 1;
    await wait(760);
    if (dead()) return;
    // 2. 고리가 빨라지고 빛이 등급까지 한 칸씩 오른다
    const top = Math.max(0, STEPS.indexOf(rar));
    const total = 0.62 + top * 0.62 + 0.5;
    if (!fast) hushCharge = sfx.charge(total + 0.1);
    fx.wTo = 7;
    await wait(620);
    for (let i = 0; i <= top; i++) {
      if (dead()) return;
      fx.colTo = LIGHT[STEPS[i]];
      fx.wTo = 8 + i * 3;
      if (!fast) {
        sfx.lift(i);
        fx.waves.push({ t: 0, dur: 0.55, r0: TRACK - 12, r1: TRACK + 58, w: 5 + i * 3, c: LIGHT[STEPS[i]] });
        if (i) shake(i === 2);
      }
      await wait(i < top ? 620 : 380);
    }
    if (dead()) return;
    // 3. 빛이 가운데로 모여 번쩍
    fx.rTo = 0.04;
    await wait(170);
    if (dead()) return;
  }
  hushCharge?.();
  hushCharge = null;
  fx.fly = [];
  count('ess', was.essence - DRAW_COST);
  fx.colTo = LIGHT[rar];
  fx.col = [...LIGHT[rar]] as RGB;
  fx.beam = fx.beamTo = 0;
  fx.wTo = 0.5;
  if (!still) {
    fx.flash = 1;
    fx.waves.push({ t: 0, dur: 0.7, r0: 20, r1: 260, w: 12, c: LIGHT[rar] });
    sfx.flare();
  }
  // 카드 뒷면
  holder.className = `dw-hold r-${rar}`;
  holder.innerHTML = `<div class="dw-float"><div class="scard down f-${d.faction}" role="button" tabindex="0" aria-label="뽑은 카드 뒤집기"><div class="flip"><div class="face front">${cardFront(d)}</div><div class="face back"><span>?</span></div></div></div></div>`;
  fitNames(holder);
  root.classList.add('lit');
  fast = false;
  phase = 'back';
  line('카드를 누르면 뒤집힙니다.');
  await new Promise<void>((ok) => (onTap = ok));
  onTap = null;
  if (dead()) return;

  // 4. 뒤집기와 등급 마무리
  phase = 'show';
  line('');
  const card = holder.querySelector<HTMLElement>('.scard')!;
  const uniq = rar === 'U' && !still;
  if (uniq) {
    root.classList.add('dim');
    await wait(420);
    if (dead()) return;
  }
  sfx.card();
  card.classList.remove('down');
  card.removeAttribute('role');
  card.removeAttribute('aria-label');
  await wait(still ? 0 : 330);
  if (dead()) return;
  holder.classList.add('up');
  sfx.drawn(rar);
  root.querySelector(`.dw-mark[data-f="${d.faction}"]`)?.classList.add('on');
  if (!still) {
    burst(d.faction, FINISH[rar][0], FINISH[rar][1]);
    const c = LIGHT[rar];
    for (let i = 0; i < STEPS.indexOf(rar) + 1; i++) fx.waves.push({ t: -i * 0.13, dur: 0.8, r0: 70, r1: 300 + i * 70, w: 6 + i * 3, c });
    if (rar !== 'UC') ACCENT[d.faction]?.();
    if (rar === 'R') { shake(false); fx.raysTo = 0.35; }
    if (uniq) {
      shake(true);
      fx.flash = 0.7;
      fx.raysTo = 1;
      dust(70);
    }
  }
  line(got.silver ? `${RARITY[rar]} · 이미 제한까지 가진 카드입니다.` : `${RARITY[rar]} · 가진 카드 ${have - 1}장 → ${have}장`);
  await wait(uniq ? 1500 : rar === 'R' ? 800 : 480);
  if (dead()) return;

  // 5. 봉랍 '획득', 또는 은화로 부서져 지갑으로
  if (!got.silver) {
    holder.insertAdjacentHTML('beforeend', '<b class="dw-seal">획득</b>');
    await wait(still ? 0 : 150);
    if (dead()) return;
    sfx.seal();
    if (!still) shake(false);
  } else {
    await wait(700);
    if (dead()) return;
    line(`${d.name} · 은화 +${got.silver}`);
    if (still) count('silver', was.silver + got.silver);
    else {
      crumble(holder, d);
      sfx.crumble();
      fx.raysTo = 0;
      const M = FINISH[rar][2];
      const [cx, cy] = mid();
      const to = centre($('.dw-wallet .silver i'));
      let n = 0;
      await new Promise<void>((ok) => {
        for (let i = 0; i < M; i++)
          fly(SILVER, [cx + rnd(-70, 70), cy + rnd(-100, 100)], to, rnd(0.08, 0.4), 0.12 + i * 0.045, 0.62, 26, 19, () => {
            n++;
            if (dead()) return ok();
            sfx.coin(n);
            count('silver', was.silver + Math.round((n / M) * got.silver));
            if (n === M) ok();
          });
      });
      if (dead()) return;
      holder.innerHTML = '';
      root.classList.remove('dim', 'lit');
    }
  }
  count('silver', wallet().silver);
  phase = 'idle';
  button();
}

/** 카드가 조각나 떨어진다: 앞면을 4×5칸으로 잘라 저마다 떨어뜨린다 */
function crumble(holder: HTMLElement, d: CardDef): void {
  const face = cardFront(d);
  const X = 4;
  const Y = 5;
  let out = '';
  for (let y = 0; y < Y; y++)
    for (let x = 0; x < X; x++) {
      const [l, t, r, b] = [(x * 100) / X, (y * 100) / Y, ((x + 1) * 100) / X, ((y + 1) * 100) / Y];
      out += `<div class="face front dw-bit" style="clip-path:polygon(${l}% ${t}%,${r}% ${t}%,${r}% ${b}%,${l}% ${b}%);transform-origin:${(l + r) / 2}% ${(t + b) / 2}%;--x:${rnd(-1, 1) * 46 + (x - 1.5) * 26}px;--y:${rnd(40, 130) + y * 8}px;--r:${rnd(-150, 150) | 0}deg;animation-delay:${((Y - y) * 45 + rnd(0, 70)) | 0}ms">${face}</div>`;
    }
  const card = holder.querySelector('.scard');
  if (!card) return;
  card.innerHTML = out;
  card.classList.add('gone');
  fitNames(card);
}

/** 무대를 눌렀다: 돌고 있으면 건너뛰고, 뒷면이면 뒤집는다 */
function tap(): void {
  if (phase === 'back') onTap?.();
  else if (phase === 'charge') {
    fast = true;
    hurry?.();
  } else if (phase === 'show') hurry?.();
}

function mount(table: HTMLElement, closeHtml: string): void {
  const w = wallet();
  root = document.createElement('div');
  root.id = 'draw';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '연금술 가속기');
  root.innerHTML = `<div class="dw-stage">${machineHtml()}<div class="dw-shade"></div><canvas class="dw-back"></canvas><div class="dw-hold"></div><canvas class="dw-front"></canvas></div>
    <header><h2>연금술 가속기</h2><p>정수 ${DRAW_COST}으로 카드 1장 · ${DRAW_ODDS.map(([r, p]) => `${RARITY[r]} ${p}%`).join(' · ')}</p></header>
    <div class="wallet dw-wallet"><span class="money silver"><i aria-hidden="true"></i><b aria-label="은화">${w.silver}</b></span><span class="money ess"><i aria-hidden="true"></i><b aria-label="정수">${w.essence}</b></span></div>
    ${closeHtml}<p class="dw-line" role="status"></p><button class="btn primary dw-go" data-act="draw-go"></button>`;
  table.appendChild(root);
  back = (root.querySelector('.dw-back') as HTMLCanvasElement).getContext('2d');
  front = (root.querySelector('.dw-front') as HTMLCanvasElement).getContext('2d');
  img(ESSENCE);
  img(SILVER);
  Object.assign(fx, { w: 0.12, wTo: 0.12, beam: 0, beamTo: 0, r: 1, rTo: 1, rays: 0, raysTo: 0, flash: 0, bits: [], traces: [], waves: [], fly: [], drawn: false });
  phase = 'idle';
  root.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('[data-act]')) tap();
  });
  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !(e.target as HTMLElement).closest('[data-act]')) {
      e.preventDefault();
      tap();
    }
  });
  size();
  button();
  if (w.essence < DRAW_COST) line('정수가 모자랍니다.');
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function unmount(): void {
  run++;
  cancelAnimationFrame(raf);
  hushCharge?.();
  hushCharge = null;
  hurry = onTap = null;
  phase = 'idle';
  const old = root;
  root = back = front = null;
  if (!old) return;
  old.classList.add('bye');
  setTimeout(() => old.remove(), 190);
}

/** 화면을 다시 그릴 때마다 부른다: 열려 있어야 하면 무대를 세우고, 아니면 걷는다 */
export function syncDraw(open: boolean, closeHtml: string): void {
  if (open && !root) {
    const t = document.getElementById('table');
    if (t) mount(t, closeHtml);
  } else if (!open && root) unmount();
  else if (root) size();
}
window.addEventListener('resize', () => setTimeout(size, 60));
