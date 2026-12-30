// 연금술 가속기 (뽑기 무대, 2026-12-26 만든 사람: 효과가 가장 모자란 곳은 카드 뽑기).
// 글자 창에서 카드가 바로 튀어나오던 것을 한 편의 연출로: 정수가 놋쇠 가속기로 빨려 들고 → 고리가 빨라지며 빛무리가 등급을 예고하고
// → 빛이 카드 모양으로 모였다가 걷히며 앞면이 드러난다 → 등급마다 다른 마무리(세력의 최소 단위가 튄다).
// 빛무리의 크기와 길이도 등급을 말한다: 언커먼은 작고 짧게, 레어는 중간, 유니크는 무대를 채우며 길게
// (2026-12-26 만든 사람: 뒷면을 눌러 뒤집는 것은 뜻이 없다. 충분히 예고한 뒤 저절로 앞면으로). 누르면 건너뛴다. 뽑은 결과는 단추를 누른 순간 이미 저장되므로 언제 닫아도 잃지 않는다.
import { RARITY_LIMIT, getDef, type CardDef, type UnitDef } from '../engine';
import { artClass } from './art';
import { badges, fitNames, nameStrip } from './cardface';
import { DRAW_COST, DRAW_ODDS, draw, forecast, owned, packs, spare, spares, wallet } from './collection';
import { SHARD, sipAt, sipTime, sips, type Sip } from './sip';
import { sfx, soundCut } from './sound';

const RARITY: Record<string, string> = { C: '커먼', UC: '언커먼', R: '레어', U: '유니크' };
const KIND: Record<string, string> = { unit: '유닛', item: '강화', spell: '전술', site: '건축' };
type RGB = [number, number, number];
/** 등급 빛: 게임의 등급 재질 그대로 (청자 · 밝힌 자수정 · 황금). 처음 도는 빛은 아직 등급을 모르는 은빛 */
const LIGHT: Record<string, RGB> = { '': [226, 230, 240], C: [200, 192, 176], UC: [150, 224, 188], R: [186, 134, 246], U: [255, 204, 92] };
const STEPS = ['UC', 'R', 'U'];
/** 마무리의 크기: [튀는 조각 수, 세기] */
const FINISH: Record<string, [number, number]> = { C: [12, 240], UC: [22, 300], R: [44, 420], U: [72, 560] };
/** 등급 예고 (ms): 도는 시간, 아래 등급 한 칸을 지나는 시간, 제 등급 빛에 머무는 시간.
 *  2026-12-29 만든 사람: 무엇을 뽑든 가속기는 같은 시간을 돈다 (도는 시간 + 지나는 시간 × 칸 수 + 머무는 시간 = 3280).
 *  등급이 낮으면 은빛으로 오래 돌다가 끝에서 제 빛으로 오른다. 가속기의 긴 음(assets/foley/charge.wav)도 이 길이라, 값을 바꾸면 파일도 다시 만든다. 빛무리의 반지름(무대 좌표)과 세기, 번쩍임, 빛이 카드로 모이고 걷히는 시간 */
interface Omen { spin: number; climb: number; hold: number; r: number; a: number; flash: number; form: number; clear: number }
const OMEN: Record<string, Omen> = {
  // 커먼은 재료를 넣었을 때만 나온다 (2026-12-31): 언커먼과 같은 박자에 빛만 작고 수수하다
  C: { spin: 2760, climb: 0, hold: 520, r: 150, a: 0.6, flash: 0.22, form: 240, clear: 180 },
  UC: { spin: 2760, climb: 0, hold: 520, r: 190, a: 0.72, flash: 0.3, form: 240, clear: 180 },
  R: { spin: 1820, climb: 360, hold: 1100, r: 340, a: 0.95, flash: 0.5, form: 300, clear: 260 },
  U: { spin: 520, climb: 400, hold: 1960, r: 640, a: 1, flash: 0.65, form: 240, clear: 300 },
};
/** 앞면이 드러난 뒤 (ms): 가진 장 수를 알리는 때, 다음 단추가 나오는 때. 카드를 먼저 읽고 나서 몇 장째인지 안다
 *  (2026-12-26 아스트라의 검토: 그림이 보이기도 전에 '1장 → 2장'이 떴다) */
const AFTER: Record<string, [number, number]> = { C: [120, 420], UC: [120, 420], R: [160, 740], U: [170, 1000] };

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
interface Flyer { sip: Sip; t: number; a: number; va: number; land: () => void }

let root: HTMLElement | null = null;
let back: CanvasRenderingContext2D | null = null;
let front: CanvasRenderingContext2D | null = null;
let W = 960;
let H = 540;
let raf = 0;
let last = 0;
/** 이번 뽑기의 번호: 닫거나 새로 뽑으면 앞의 연출은 스스로 멈춘다 */
let run = 0;
let phase: 'idle' | 'charge' | 'show' = 'idle';
/** 기다리는 중인 걸음을 지금 끝낸다 (건너뛰기) */
let hurry: (() => void) | null = null;
let fast = false;
/** 고른 포함 시즌(기본 팩 · 시즌, 여럿을 함께 고를 수 있다)과 재료 칸 셋에 넣은 카드 (2026-12-31: 가진 카드를 넣으면 닮은 카드가 나온다) */
let aim = new Set(['base']);
let mats: string[] = [];
let picking = false;
/** 빛줄기 18개: 길이 · 폭 · 밝기가 저마다 다르다. 뽑을 때마다 한 번만 정한다 (같은 부채꼴이 번갈아 나오면 금빛 원판으로 보였다) */
let rays: [number, number, number][] = [];
const fx = {
  /** 고동: 빛무리가 순간 부풀었다 돌아온다 [지난 시간, 부푸는 몫, 커지는 시간, 돌아오는 시간] (초) */
  beat: null as [number, number, number, number] | null,
  /** 빛이 가운데로 빨려 드는 정도 0~1 */
  sink: 0,
  sinking: false,
  spin: 0, spin2: 0, w: 0.12, wTo: 0.12, beam: 0, beamTo: 0, head: 0, col: [...LIGHT['']] as RGB, colTo: LIGHT[''], rays: 0, raysTo: 0, rayA: 0, halo: 0, haloTo: 0, haloR: 60, haloRTo: 60, haloK: 3, flash: 0, bits: [] as Bit[], traces: [] as Trace[], waves: [] as Wave[], fly: [] as Flyer[], drawn: false };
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
    // 카드의 옆 가장자리와 위 모서리에서 바깥으로: 카드의 그림과 이름을 가리지 않는다
    const side = Math.cos(a) < 0 ? -1 : 1;
    const x = cx + side * rnd(84, 100);
    const y = cy + rnd(-132, 96);
    const base = { x, y, vx: side * (0.35 + 0.65 * Math.abs(Math.cos(a))) * sp, vy: Math.sin(a) * sp * 0.8 - power * 0.18, t: 0, a: rnd(0, 6), va: rnd(-7, 7) };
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
function fly(sip: Sip, land: () => void): void {
  fx.fly.push({ sip, t: 0, a: rnd(-0.5, 0.5), va: rnd(-2.2, 2.2), land });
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
  if (fx.sinking) fx.sink = Math.min(1, fx.sink + dt / 0.17);
  // 천천히 끌리다 확 빨려 든다
  const pull = 1 - 0.96 * fx.sink ** 2.4;
  if (fx.beat && (fx.beat[0] += dt) > fx.beat[2] + fx.beat[3]) fx.beat = null;
  const swell = fx.beat ? fx.beat[1] * (fx.beat[0] < fx.beat[2] ? Math.sin((fx.beat[0] / fx.beat[2]) * (Math.PI / 2)) : (1 - (fx.beat[0] - fx.beat[2]) / fx.beat[3]) ** 2) : 0;
  fx.rays = ease(fx.rays, fx.raysTo, 3);
  fx.halo = ease(fx.halo, fx.haloTo, fx.haloTo > fx.halo ? fx.haloK : 2.6);
  fx.haloR = ease(fx.haloR, fx.haloRTo, fx.haloK);
  fx.rayA += dt * 0.22;
  fx.flash = Math.max(0, fx.flash - dt * 2.9);
  for (let i = 0; i < 3; i++) fx.col[i] = ease(fx.col[i], fx.colTo[i], 9);
  const m = root.querySelector<HTMLElement>('.dw-mid');
  const n = root.querySelector<HTMLElement>('.dw-inner');
  if (m) m.style.transform = `rotate(${fx.spin.toFixed(4)}rad)`;
  if (n) n.style.transform = `rotate(${fx.spin2.toFixed(4)}rad)`;
  const alive = fx.beam > 0.01 || fx.halo > 0.01 || fx.rays > 0.01 || fx.flash > 0 || fx.bits.length || fx.traces.length || fx.waves.length || fx.fly.length;
  if (!alive && !fx.drawn) return; // 쉬는 동안에는 고리만 천천히 돈다
  back.clearRect(0, 0, W, H);
  front.clearRect(0, 0, W, H);
  fx.drawn = !!alive;
  if (!alive) return;
  const [cx, cy] = mid();

  // 뒤: 후광 · 빛줄기 · 물결
  back.globalCompositeOperation = 'lighter';
  if (fx.halo > 0.01) {
    // 빛무리: 크기가 곧 등급이다. 숨 쉬듯 조금씩 커졌다 작아진다
    const R = fx.haloR * (1 + 0.02 * Math.sin(now / 260) + swell) * pull;
    const g = back.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, css(fx.col, 0.62 * fx.halo));
    g.addColorStop(0.3, css(fx.col, 0.4 * fx.halo));
    g.addColorStop(0.6, css(fx.col, 0.17 * fx.halo));
    g.addColorStop(0.82, css(fx.col, 0.05 * fx.halo));
    g.addColorStop(1, css(fx.col, 0));
    back.fillStyle = g;
    back.fillRect(cx - R, cy - R, R * 2, R * 2);
    // 고리를 따라 도는 가는 빛 셋: 둥근 빛 하나로만 보이지 않게
    if (fx.haloRTo > 200) {
      back.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const z = fx.spin * [0.5, -0.36, 0.27][i] + i * 2.1;
        back.strokeStyle = css(fx.col, 0.3 * fx.halo);
        back.lineWidth = 2.2 - i * 0.5;
        back.beginPath();
        back.arc(cx, cy, R * [0.42, 0.56, 0.7][i], z, z + 1.1 - i * 0.22);
        back.stroke();
      }
    }
  }
  if (fx.rays > 0.01) {
    const g = back.createRadialGradient(cx, cy, 30, cx, cy, 430);
    g.addColorStop(0, css(fx.col, 0.5 * fx.rays));
    g.addColorStop(0.5, css(fx.col, 0.16 * fx.rays));
    g.addColorStop(1, css(fx.col, 0));
    back.fillStyle = g;
    rays.forEach(([len, w, lit], i) => {
      const a = fx.rayA + (i * Math.PI) / 9;
      const R = 440 * len * pull;
      back!.globalAlpha = lit;
      back!.beginPath();
      back!.moveTo(cx, cy);
      back!.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R);
      back!.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R);
      back!.closePath();
      back!.fill();
    });
    back.globalAlpha = 1;
  }
  if (fx.beam > 0.01) {
    const e = Math.min(1, fx.w / 12);
    const R = TRACK * pull;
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

  // 앞: 조각 · 회로 선 · 나는 결정 · 섬광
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
  const shard = img(SHARD);
  fx.fly = fx.fly.filter((f) => {
    f.t += dt * 1000;
    if (f.t >= sipTime(f.sip)) landed.push(f);
    return f.t < sipTime(f.sip);
  });
  for (const f of fx.fly) {
    // 지나온 자리에 흐린 자국: 빨라질수록 길어진다
    for (const [ago, thick] of [[42, 0.12], [28, 0.2], [14, 0.34], [0, 1]] as const) {
      if (f.t < ago) continue;
      const c = sipAt(f.sip, f.t - ago);
      const s = 26 * c.size;
      front.save();
      front.globalAlpha = c.alpha * thick;
      front.translate(c.x, c.y);
      if (!ago) {
        const gl = front.createRadialGradient(0, 0, 0, 0, 0, s);
        gl.addColorStop(0, 'rgba(196,140,255,.26)');
        gl.addColorStop(1, 'rgba(196,140,255,0)');
        front.fillStyle = gl;
        front.fillRect(-s, -s, s * 2, s * 2);
      }
      front.rotate(c.dir);
      front.scale(1 + c.long, 1 - c.long * 0.45);
      front.rotate(f.a + (f.va * f.t) / 1000 - c.dir);
      if (shard.complete && shard.naturalWidth) front.drawImage(shard, -s / 2, -s / 2, s, s);
      front.restore();
    }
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
const count = (v: number) => {
  const el = $('.dw-wallet .ess b');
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
  b.disabled = lack || !forecast([...aim], mats).ok;
  b.textContent = `${mats.length ? '조합' : root!.classList.contains('again') ? '한 번 더' : '뽑기'} · 정수 ${DRAW_COST}`;
  root!.classList.toggle('busy', phase !== 'idle');
}

// ── 재료와 예측 (2026-12-31) ──
const artBox = (id: string) => `<span class="dw-art${artClass(id)}"></span>`;
function slotHtml(i: number): string {
  const id = mats[i];
  if (!id) return `<button type="button" class="dw-slot" data-dw="slot:${i}" aria-label="재료 칸 ${i + 1}: 비어 있음"><i aria-hidden="true"></i></button>`;
  const d = getDef(id);
  return `<button type="button" class="dw-slot has r-${d.rarity ?? 'C'}" data-dw="slot:${i}" aria-label="재료 칸 ${i + 1}: ${esc(d.name)}. 누르면 뺀다">${artBox(id)}<b>${esc(d.name)}</b></button>`;
}
/** 나올 카드: 등급, 세력, 후보마다의 확률 */
function foreHtml(): string {
  const f = forecast([...aim], mats);
  const name = packs().filter((p) => aim.has(p.id)).map((p) => p.name).join(' · ');
  if (!mats.length) return `<p class="dw-odds all">${DRAW_ODDS.map(([r, p]) => `<b class="r-${r}">${RARITY[r]}</b> ${p}%`).join(' · ')}</p><p class="dw-from">${esc(name)}의 카드 ${f.count}종 가운데 무작위</p>`;
  const out = f.odds[0]?.[0];
  const head = out ? `<p class="dw-odds"><b class="r-${out}">${RARITY[out]}</b> 확정${f.up ? ' · 한 등급 위' : ''}</p>` : '';
  if (!f.ok) return `${head}<p class="dw-from no">${esc(f.why)}</p>`;
  const rows = f.pool.slice(0, 6).map(([id, w]) => {
    const d = getDef(id);
    const full = owned(id) >= RARITY_LIMIT[d.rarity ?? 'C'];
    return `<li${full ? ' class="full"' : ''}><span>${esc(d.name)}${full ? '<small>다 가짐</small>' : ''}</span><i>${Math.max(1, Math.round(w))}%</i></li>`;
  });
  if (f.pool.length > 6) rows.push(`<li class="more"><span>그 밖에 ${f.pool.length - 6}종</span></li>`);
  // 두 장부터: 무엇으로 좁혀졌는지, 좁혀지지 않았으면 그 까닭
  const only = f.focus.tags.length ? f.focus.tags.join(' · ') : (KIND[f.focus.kind] ?? '');
  const loose = mats.length >= 2 && !only ? '<p class="dw-from no">넣은 카드의 공통점이 없어 좁혀지지 않습니다.</p>' : '';
  return `${head}<p class="dw-from">${esc(f.factions.join(' · '))}에서${only ? ` · <b>${esc(only)}</b>만` : ''}</p>${loose}<ul class="dw-cands">${rows.join('')}</ul>`;
}
function pickHtml(): string {
  const left = (id: string) => spare(id) - mats.filter((m) => m === id).length;
  const tiles = spares().map(([id]) => {
    const d = getDef(id);
    const n = left(id);
    return `<button type="button" class="dw-tile r-${d.rarity ?? 'C'}" data-dw="add:${id}"${n > 0 ? '' : ' disabled'}>${artBox(id)}<b>${esc(d.name)}</b><small>${esc(d.faction)} · ${RARITY[d.rarity ?? 'C'] ?? ''}</small><em>${n}장</em></button>`;
  });
  return `<div class="dw-pick" role="dialog" aria-label="재료 고르기"><div class="dw-pick-in"><header><h3>재료 고르기</h3><p>남는 카드만 넣을 수 있습니다. 기본 덱의 카드와 내 덱에 넣은 카드는 쓰지 않습니다.</p></header>
    ${tiles.length ? `<div class="dw-grid">${tiles.join('')}</div>` : '<p class="dw-empty">남는 카드가 없습니다. 카드는 재료상에서 사거나 가속기에서 얻습니다.</p>'}
    <button type="button" class="btn dw-done" data-dw="pick-close">닫기</button></div></div>`;
}
/** 옆 칸(팩 · 재료 · 나올 카드)과 고르는 창을 다시 그린다 */
function panels(): void {
  if (!root) return;
  const l = $('.dw-left');
  const r = $('.dw-right');
  if (l)
    l.innerHTML = `<h3>포함 시즌</h3><p class="dw-note">시나리오를 완료하면 추가 카드가 열립니다.</p>
      <div class="dw-packs">${packs().map((p) => `<button type="button" class="dw-pack${aim.has(p.id) ? ' on' : ''}${p.locked ? ' locked' : ''}" data-dw="pack:${p.id}" aria-pressed="${aim.has(p.id)}">${esc(p.name)}${p.locked ? '<small>잠김</small>' : ''}</button>`).join('')}</div>
      <h3>재료</h3><div class="dw-slots">${[0, 1, 2].map(slotHtml).join('')}</div>
      <p class="dw-hint">한 장을 넣으면 같은 등급의 닮은 카드가 나옵니다. 두 장부터는 넣은 카드의 공통점(괴수, 전술 등)을 가진 카드만 나옵니다. 같은 등급 세 장이면 한 등급 위가 나옵니다.</p>`;
  if (r) r.innerHTML = `<h3>나올 카드</h3>${foreHtml()}`;
  root.querySelector('.dw-pick')?.remove();
  if (picking) root.insertAdjacentHTML('beforeend', pickHtml());
  fitNames(root);
  button();
}
/** 옆 칸과 고르는 창의 단추. 소리는 계열대로 (docs/sound.md): 고르기 · 창 · 카드를 집고 내려놓기 · 할 수 없다 */
function onDw(key: string): void {
  if (phase !== 'idle') return;
  const [what, arg] = key.split(':');
  if (what === 'pack') {
    const p = packs().find((x) => x.id === arg);
    if (!p || p.locked) {
      sfx.nope();
      line(p?.locked ?? '');
      return;
    }
    // 여럿을 함께 고를 수 있다. 마지막 하나는 남겨야 한다
    if (aim.has(p.id) && aim.size === 1) {
      sfx.nope();
      line('포함 시즌을 하나는 골라야 합니다.');
      return;
    }
    sfx.tick();
    if (aim.has(p.id)) aim.delete(p.id);
    else aim.add(p.id);
  } else if (what === 'slot') {
    if (mats[Number(arg)]) {
      sfx.pick();
      mats.splice(Number(arg), 1);
    } else {
      sfx.open();
      picking = true;
    }
  } else if (what === 'add') {
    if (mats.length >= 3 || spare(arg) - mats.filter((m) => m === arg).length <= 0) return sfx.nope();
    sfx.put();
    mats.push(arg);
    if (mats.length >= 3) picking = false;
  } else if (what === 'pick-close') {
    sfx.shut();
    picking = false;
  }
  line(wallet().essence < DRAW_COST ? '정수가 모자랍니다.' : '');
  panels();
}
/** 넣은 카드가 가속기 가운데로 빨려 든다 (정수 결정과 함께) */
function feed(): void {
  if (!root || calm()) return;
  const k = root.getBoundingClientRect().width / root.offsetWidth || 1;
  const o = root.getBoundingClientRect();
  const m = $('.dw-machine')!.getBoundingClientRect();
  root.querySelectorAll<HTMLElement>('.dw-slot.has').forEach((el, i) => {
    const r = el.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = `dw-fly ${[...el.classList].find((c) => c.startsWith('r-')) ?? ''}`;
    f.innerHTML = el.querySelector('.dw-art')?.outerHTML ?? '';
    Object.assign(f.style, { left: `${(r.left - o.left) / k}px`, top: `${(r.top - o.top) / k}px`, width: `${r.width / k}px`, height: `${r.height / k}px` });
    root!.appendChild(f);
    const dx = (m.left + m.width / 2 - r.left - r.width / 2) / k;
    const dy = (m.top + m.height / 2 - r.top - r.height / 2) / k;
    const a = f.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 26}px) rotate(${i % 2 ? 14 : -14}deg) scale(0.8)`, opacity: 1, offset: 0.55 }, { transform: `translate(${dx}px, ${dy}px) rotate(${i % 2 ? 40 : -40}deg) scale(0.12)`, opacity: 0 }], { duration: 560, delay: i * 120, easing: 'cubic-bezier(0.4, 0, 0.8, 0.5)', fill: 'both' });
    window.setTimeout(() => root && sfx.card(), i * 120);
    a.onfinish = () => f.remove();
  });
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
  const id = draw([...aim], mats);
  if (!id) return;
  // 넣은 카드는 가속기로 빨려 들고 칸이 빈다
  if (mats.length) feed();
  mats = [];
  picking = false;
  panels();
  const d = getDef(id);
  const rar = d.rarity && FINISH[d.rarity] ? d.rarity : 'UC';
  const have = owned(d.id);
  const my = ++run;
  const dead = () => my !== run || !root;
  const holder = $('.dw-hold')!;
  fast = false;
  phase = 'charge';
  // 앞 카드의 여운은 여기서 접는다
  soundCut(80);
  root.classList.add('again');
  root.classList.remove('lit', 'dim');
  root.querySelectorAll('.dw-mark.on').forEach((m) => m.classList.remove('on'));
  fx.raysTo = fx.haloTo = fx.sink = 0;
  fx.sinking = false;
  rays = Array.from({ length: 18 }, () => [rnd(0.73, 1), rnd(0.025, 0.08), rnd(0.55, 1)]);
  button();
  line('');
  holder.classList.add('out');
  const still = calm();
  const o = OMEN[rar];
  const top = Math.max(0, STEPS.indexOf(rar));
  /** 빛이 오르는 칸의 색: 커먼은 제 빛 한 칸 */
  const tone = (i: number): RGB => LIGHT[rar === 'C' ? 'C' : STEPS[i]];

  if (!still) {
    // 1. 정수 결정이 지갑에서 가속기로
    const from = centre($('.dw-wallet .ess i'));
    const to = mid();
    const N = 10;
    let sunk = 0;
    window.setTimeout(() => !dead() && !fast && sfx.sip(0.75), 150);
    for (const s of sips(N, { x: from[0], y: from[1] }, () => ({ x: to[0], y: to[1] }), 62, 38, 0.8))
      fly(s, () => {
        if (dead() || fast) return;
        const i = sunk++;
        sfx.essIn(i);
        count(was.essence - Math.round(((i + 1) / N) * DRAW_COST));
        fx.beamTo = 0.35 + (i / N) * 0.65;
        fx.wTo = 0.6 + i * 0.22;
      });
    fx.colTo = LIGHT[''];
    fx.col = [...LIGHT['']] as RGB;
    await wait(760);
    if (dead()) return;
    // 2. 고리가 빨라지고, 빛무리가 제 등급까지 오른 뒤 거기 머물며 커진다. 도는 시간은 어느 등급이든 같고 빛의 크기가 다르다
    if (!fast) sfx.charge();
    fx.haloR = 40;
    // 고리는 도는 동안 내내 조금씩 빨라진다 (한 번에 빨라지면 오래 도는 등급에서 그 뒤가 심심하다)
    const w0 = fx.wTo;
    const laps = Math.max(1, Math.round(o.spin / 260));
    for (let k = 1; k <= laps; k++) {
      fx.wTo = w0 + ((7 - w0) * k) / laps;
      await wait(o.spin / laps);
      if (dead()) return;
    }
    for (let i = 0; i <= top; i++) {
      if (dead()) return;
      const end = i === top;
      fx.colTo = tone(i);
      fx.wTo = 8 + i * 3;
      fx.haloK = end ? 2600 / o.hold : 5;
      fx.haloTo = end ? o.a : 0.3;
      fx.haloRTo = end ? o.r : 120;
      if (!fast) {
        sfx.lift(i);
        fx.waves.push({ t: 0, dur: end ? 0.5 + i * 0.3 : 0.45, r0: TRACK - 12, r1: end ? o.r * 0.95 : TRACK + 40, w: 4 + i * 3, c: tone(i) });
      }
      if (!end) await wait(o.climb);
      else {
        if (rar === 'U') {
          // 유니크: 무대가 어두워지고 빛이 두 번 고동친다. 간격이 점점 좁아지고, 두 번째부터 고리가 느려지며 숨을 고른다
          root.classList.add('dim');
          for (const [k, before] of [740, 630].entries()) {
            await wait(before);
            if (dead()) return;
            if (fast) break;
            fx.raysTo = 0.25 + k * 0.25;
            fx.beat = k ? [0, 0.1, 0.08, 0.19] : [0, 0.06, 0.11, 0.26];
            if (k) fx.wTo = 5;
            sfx.throb(k);
            fx.waves.push({ t: 0, dur: 1.1, r0: TRACK, r1: 420 + k * 130, w: 9 + k * 4, c: LIGHT.U });
            dust(12);
          }
          await wait(590 - 120);
        } else await wait(o.hold - 120);
        // 터지기 직전에는 소리를 모두 접는다: 빛이 모이는 동안 조용하다
        if (!dead() && !fast) soundCut(160);
        await wait(120);
      }
    }
    if (dead()) return;
    // 3. 빛이 가운데로 모인다
    fx.sinking = !fast;
    await wait(170);
    if (dead()) return;
  }
  const skipped = fast;
  if (skipped) soundCut(40);
  fx.fly = [];
  count(was.essence - DRAW_COST);
  fx.colTo = LIGHT[rar];
  fx.col = [...LIGHT[rar]] as RGB;
  fx.beam = fx.beamTo = fx.sink = 0;
  fx.sinking = false;
  fx.beat = null;
  fx.wTo = 0.5;
  if (!still) {
    fx.flash = o.flash;
    fx.haloK = 3;
    fx.haloR = Math.max(fx.haloR, o.r * 0.7);
    fx.haloRTo = o.r;
    fx.halo = Math.max(fx.halo, o.a * 0.7);
    fx.haloTo = o.a * 0.8;
    fx.waves.push({ t: 0, dur: 0.5 + top * 0.15, r0: 20, r1: o.r * 0.9, w: 6 + top * 4, c: LIGHT[rar] });
    sfx.flare(top);
    // 흔들림은 터지는 순간에: 카드를 읽는 동안에는 흔들지 않는다
    if (top) shake(rar === 'U');
  }
  // 4. 카드 모양의 빛
  const form = still ? 0 : skipped ? 120 : o.form;
  const clear = still ? 0 : skipped ? 120 : o.clear;
  phase = 'show';
  fast = false;
  holder.className = `dw-hold r-${rar}`;
  holder.style.setProperty('--form', `${form}ms`);
  holder.style.setProperty('--clear', `${clear}ms`);
  holder.innerHTML = `<div class="dw-float"><div class="scard f-${d.faction}"><div class="flip"><div class="face front">${cardFront(d)}<i class="dw-veil"></i></div></div></div></div>`;
  fitNames(holder);
  root.classList.add('lit');
  if (rar === 'U' && !still) root.classList.add('dim');
  await wait(form);
  if (dead()) return;

  // 5. 빛이 걷히고, 걷히는 도중에 그 카드의 재료가 가장자리에서 튄다
  holder.classList.add('up');
  root.querySelector(`.dw-mark[data-f="${d.faction}"]`)?.classList.add('on');
  await wait(clear / 2);
  if (dead()) return;
  if (!still) {
    burst(d.faction, FINISH[rar][0], FINISH[rar][1]);
    if (top) sfx.accent(d.faction);
  }
  await wait(clear / 2);
  // 기기가 버거우면 빛이 늦게 걷히기 시작한다. 시계가 아니라 다 걷힌 것을 보고 넘어간다 (0.3초까지만 기다린다)
  const veil = holder.querySelector('.dw-veil');
  if (veil && !still) await Promise.race([Promise.allSettled(veil.getAnimations().map((a) => a.finished)), new Promise((ok) => setTimeout(ok, 300))]);
  if (dead()) return;
  // 6. 앞면이 선명해진 순간의 화음과 등급 마무리. 도중에 눌렀으면 남은 빛을 바로 걷는다
  if (fast) holder.classList.add('now');
  sfx.drawn(rar);
  if (!still) {
    fx.waves.push({ t: 0, dur: 0.6 + top * 0.2, r0: 70, r1: o.r, w: 5 + top * 3, c: LIGHT[rar] });
    fx.haloK = 1.4;
    fx.haloTo = [0, 0.3, 0.5][top];
    fx.raysTo = [0, 0.35, 1][top];
    if (rar === 'U') {
      fx.waves.push({ t: -0.2, dur: 1.1, r0: 70, r1: 560, w: 12, c: LIGHT.U });
      dust(44);
    }
  }
  // 7. 몇 장째인지, 그다음 단추
  const [tell, next] = AFTER[rar];
  await wait(tell);
  if (dead()) return;
  line(`${RARITY[rar]} · 가진 카드 ${have - 1}장 → ${have}장`);
  await wait(next - tell);
  if (dead()) return;
  phase = 'idle';
  button();
}

/** 무대를 눌렀다: 돌고 있으면 바로 카드로, 마무리 중이면 다음으로 */
function tap(): void {
  if (phase === 'charge') {
    fast = true;
    hurry?.();
  } else if (phase === 'show') {
    fast = true;
    hurry?.();
  }
}

function mount(table: HTMLElement, closeHtml: string): void {
  const w = wallet();
  root = document.createElement('div');
  root.id = 'draw';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '연금술 가속기');
  root.innerHTML = `<div class="dw-stage">${machineHtml()}<div class="dw-shade"></div><canvas class="dw-back"></canvas><div class="dw-hold"></div><canvas class="dw-front"></canvas></div>
    <header><h2>연금술 가속기</h2></header>
    <aside class="dw-left" aria-label="재료"></aside><aside class="dw-right" aria-label="나올 카드" aria-live="polite"></aside>
    <div class="wallet dw-wallet"><span class="money silver"><i aria-hidden="true"></i><b aria-label="은화">${w.silver}</b></span><span class="money ess"><i aria-hidden="true"></i><b aria-label="정수">${w.essence}</b></span></div>
    ${closeHtml}<p class="dw-line" role="status"></p><button class="btn primary dw-go" data-act="draw-go"></button>`;
  table.appendChild(root);
  back = (root.querySelector('.dw-back') as HTMLCanvasElement).getContext('2d');
  front = (root.querySelector('.dw-front') as HTMLCanvasElement).getContext('2d');
  img(SHARD);
  Object.assign(fx, { sink: 0, sinking: false, beat: null, w: 0.12, wTo: 0.12, beam: 0, beamTo: 0, rays: 0, raysTo: 0, halo: 0, haloTo: 0, haloR: 60, haloRTo: 60, flash: 0, bits: [], traces: [], waves: [], fly: [], drawn: false });
  phase = 'idle';
  root.addEventListener('click', (e) => {
    const dw = (e.target as HTMLElement).closest<HTMLElement>('[data-dw]');
    if (dw) return onDw(dw.dataset.dw ?? '');
    if (!(e.target as HTMLElement).closest('[data-act]')) tap();
  });
  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !(e.target as HTMLElement).closest('[data-act]')) {
      e.preventDefault();
      tap();
    }
  });
  size();
  aim = new Set(['base']);
  mats = [];
  picking = false;
  panels();
  if (w.essence < DRAW_COST) line('정수가 모자랍니다.');
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function unmount(): void {
  run++;
  cancelAnimationFrame(raf);
  soundCut(80);
  hurry = null;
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
