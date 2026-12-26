// 화면과 창이 바뀔 때의 움직임 (2026-12-26 만든 사람: 효과 고치기 셋째. 전에는 모든 창과 화면이 뚝 바뀌었다).
//   창: 누른 자리에서 커지며 나오고, 닫으면 그 자리로 돌아간다. 창에서 창으로는 종이를 갈아 끼운다
//   화면: 첫 화면 ↔ 출전 덱은 옆으로 넘기고, 판이 열리고 닫힐 때는 같은 탁자 위의 물건을 치우고 새로 편다
//   살펴보기 쪽지: 왼쪽 가장자리에서 밀려 나온다
//
// 화면은 render()마다 통째로 다시 그려진다 (innerHTML). 나가는 것은 떼어 낸 옛 조각(허물)이 맡고,
// 들어오는 것은 시작한 때를 적어 두었다가 다시 그려져도 이어서 움직인다. 새 화면은 바로 누를 수 있다.

export type Shift = null | 'page' | 'lay' | 'clear';
interface Run { sel: string; frames: Keyframe[]; ms: number; delay: number; ease: string; t0: number; on: WeakSet<Element> }

const OUT = 'cubic-bezier(0.2, 0.85, 0.3, 1)';
const POP = 'cubic-bezier(0.22, 1.1, 0.36, 1.02)';
const DEPTH: Record<string, number> = { select: 0, decks: 1, pvp: 1, game: 2 };
const WIN = '#ov > .ov:not(.ask)';
const ASK = '#ov > .ov.ask';

let runs: Run[] = [];
let screen: string | null = null;
let win: string | null = null;
let page = '';
let asked = false;
let panel = '';
let coach = '';
let note = '';
/** 판을 새로 열며 화면을 통째로 비우기 전에 떼어 둔 옛 조각 */
let kept: { scene: Node[]; win: Element | null } | null = null;
/** 방금 누른 자리 (탁자 좌표, 가운데가 0) */
let press: { x: number; y: number; at: number } | null = null;
let origin = { x: 0, y: 0 };
let layUntil = 0;
/** 결과 창이 뜰 차례면 이겼는지 졌는지 */
let result: 'win' | 'lose' | null = null;

const table = () => document.getElementById('table');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 누른 자리를 적어 둔다: 창이 거기서 나온다 */
export function shiftPress(el: Element, e: MouseEvent, scale: number): void {
  const t = table();
  if (!t) return;
  const a = t.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  // 글쇠(Enter)로 누르면 좌표가 0이다: 단추의 가운데로
  const x = e.clientX || b.left + b.width / 2;
  const y = e.clientY || b.top + b.height / 2;
  press = { x: (x - a.left - a.width / 2) / scale, y: (y - a.top - a.height / 2) / scale, at: performance.now() };
}

/** 다시 그려져도 이어지는 움직임 */
function run(sel: string, frames: Keyframe[], ms: number, delay = 0, ease = OUT): void {
  runs = runs.filter((r) => r.sel !== sel);
  runs.push({ sel, frames, ms, delay, ease, t0: performance.now(), on: new WeakSet() });
}

export { run as shiftRun };
/** 화면을 펴는 중이면 남은 시간 (ms) */
export const shiftBusy = (): number => Math.max(0, layUntil - performance.now());

/** 떼어 낸 옛 조각을 탁자에 얹어 사라지게 한다. 누를 수 없고, 누르는 이름과 번호표도 뗀다 */
function husk(cls: string, nodes: Node[], ms: number, move: (el: HTMLElement) => void): void {
  const t = table();
  if (!t || !nodes.length) return;
  t.querySelectorAll(`:scope > .husk.${cls.split(' ')[0]}`).forEach((x) => x.remove());
  const g = document.createElement('div');
  g.className = `husk ${cls}`;
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.append(...nodes);
  for (const x of g.querySelectorAll('[data-act], [id], [role]')) for (const k of ['data-act', 'id', 'role', 'aria-label']) x.removeAttribute(k);
  t.appendChild(g);
  // 옮겨 붙이면 스크롤이 처음으로 돌아간다: 떼기 전의 자리로
  for (const x of g.querySelectorAll<HTMLElement>('[data-top]')) x.scrollTop = Number(x.dataset.top);
  move(g);
  setTimeout(() => g.remove(), ms + 20);
}
function markScroll(root: ParentNode | null): void {
  for (const x of root?.querySelectorAll<HTMLElement>('.sbody, .inspect, .hm-notes') ?? []) if (x.scrollTop) x.dataset.top = String(x.scrollTop);
}

/** 새 판을 열 때: 화면을 통째로 비운다. 옛 화면은 떼어 두었다가 다음 그리기에서 치운다 */
export function shiftWipe(app: HTMLElement): void {
  if (!calm() && screen) {
    markScroll(app);
    const b = document.getElementById('board');
    kept = { scene: b ? [...b.childNodes] : [], win: document.querySelector(WIN) };
    for (const n of kept.scene) n.parentNode?.removeChild(n);
    kept.win?.remove();
  }
  app.innerHTML = '';
}

/** 판을 다시 그리기 직전. 화면이 바뀌면 어떻게 바뀌는지 돌려준다 (소리는 부르는 쪽에서) */
export function shiftScene(next: string): Shift {
  const from = screen;
  const board = document.getElementById('board');
  screen = next;
  if (from === null || (from === next && !kept)) {
    kept = null;
    return null;
  }
  result = null;
  const kind: Shift = next === 'game' ? 'lay' : from === 'game' ? 'clear' : 'page';
  if (calm() || !board) {
    kept = null;
    return kind;
  }
  if (!kept) markScroll(board);
  const old = kept?.scene ?? [...board.childNodes];
  const oldWin = kept?.win ?? null;
  kept = null;
  const dir = (DEPTH[next] ?? 0) >= (DEPTH[from] ?? 0) ? 1 : -1;
  if (kind === 'page') {
    // 옛 화면이 먼저 비켜난 뒤에 들어온다: 둘이 겹쳐 비치면 지저분하다
    husk('scene', old, 110, (g) => g.animate([{ opacity: 1 }, { opacity: 0, translate: `${-64 * dir}px 0` }], { duration: 110, easing: 'cubic-bezier(0.4, 0.2, 0.8, 0.8)', fill: 'forwards' }));
    run('.select', [{ opacity: 0, translate: `${64 * dir}px 0` }, { opacity: 1, offset: 0.55 }, {}], 230, 85);
    if (next === 'decks') for (let i = 1; i <= 5; i++) run(`.decks > :nth-child(${i})`, [{ translate: `${36 + i * 14}px 0` }, {}], 240 + i * 34, 85);
  } else {
    husk('scene', old, 190, (g) => g.animate([{ opacity: 1 }, { opacity: 0, scale: kind === 'lay' ? 0.97 : 1.02 }], { duration: 190, easing: 'ease-in', fill: 'forwards' }));
    const parts: [string, string][] = kind === 'lay'
      ? [['.field', '0 -26px'], ['.rail.left', '-40px 0'], ['.rail.right', '40px 0'], ['.hand', '0 30px']]
      : [['.hm-t', '0 -18px'], ['.hm-ops', '0 26px'], ['.hm-me', '-40px 0'], ['.hm-side', '40px 0'], ['.home > .wallet', '0 -14px'], ['.home > .menubtn', '0 -14px'], ['.deckroom', '0 26px']];
    parts.forEach(([sel, d], i) => run(sel, [{ opacity: 0, translate: d }, {}], 300, 130 + Math.min(i, 4) * 45));
    layUntil = performance.now() + 330;
  }
  if (oldWin) closeWin(oldWin);
  return kind;
}

// 종이는 비치지 않는다: 뒤의 어둠(배경색)과 종이를 따로 움직인다
const DARK = 'rgba(8, 5, 2, 0)';
function closeWin(old: Element, swap = false, name = 'win'): void {
  const s = old.querySelector<HTMLElement>(':scope > *');
  const ms = swap ? 120 : 170;
  const opt: KeyframeAnimationOptions = { duration: ms, easing: 'ease-in', fill: 'forwards' };
  husk(swap ? 'win swap' : name, [old], ms, () => {
    if (!swap) old.animate([{}, { backgroundColor: DARK }], opt);
    s?.animate(swap ? [{ opacity: 1 }, { opacity: 0, translate: '0 -14px' }] : [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0, translate: `${(origin.x * 0.3).toFixed(1)}px ${(origin.y * 0.3).toFixed(1)}px`, scale: 0.74 }], opt);
  });
}
function openWin(sel: string): void {
  const now = performance.now();
  const near = press && now - press.at < 400 ? press : null;
  origin = near ? { x: near.x, y: near.y } : { x: 0, y: 60 };
  const late = Math.max(0, layUntil - now);
  run(sel, [{ backgroundColor: DARK }, {}], 170, late, 'ease-out');
  run(`${sel} > *`, [{ opacity: 0, translate: `${(origin.x * 0.36).toFixed(1)}px ${(origin.y * 0.36).toFixed(1)}px`, scale: near ? 0.66 : 0.9 }, { opacity: 1, offset: 0.22 }, {}], 240, late, POP);
}

/** 결과 창 (2026-12-26). 이기면 위에서 떨어져 탁 놓이고, 지면 천천히 떠오른다. 놓이는 때를 돌려준다 (ms) */
export function shiftResult(win: boolean): number {
  result = win ? 'win' : 'lose';
  return calm() ? 0 : win ? 250 : 320;
}
function openResult(kind: 'win' | 'lose'): void {
  origin = { x: 0, y: 60 };
  const w = kind === 'win';
  run(WIN, [{ backgroundColor: DARK }, {}], w ? 220 : 620, 0, 'ease-out');
  run(`${WIN} > .ov-light`, [{ opacity: 0 }, {}], w ? 420 : 700, w ? 200 : 0, 'ease-out');
  run(`${WIN} > .wallet`, [{ opacity: 0, translate: '0 -12px' }, {}], 260, w ? 260 : 420);
  if (w) run(`${WIN} > .sheet`, [{ opacity: 0, translate: '0 -120px', rotate: '-2.6deg', scale: 1.12, easing: 'cubic-bezier(0.5, 0, 0.9, 0.7)' }, { opacity: 1, offset: 0.14 }, { translate: '0 0', rotate: '0.5deg', scale: 0.985, offset: 0.56, easing: 'ease-out' }, { translate: '0 -5px', rotate: '0.15deg', scale: 1, offset: 0.76, easing: 'ease-in' }, {}], 450, 0, 'linear');
  else run(`${WIN} > .sheet`, [{ opacity: 0, translate: '0 46px' }, { opacity: 1, offset: 0.2 }, {}], 680, 0, 'cubic-bezier(0.2, 0.7, 0.3, 1)');
}

/** 창을 다시 그리기 직전. key = 지금 떠야 할 창, sub = 그 창 안의 쪽 (덱 창의 카드 크게 보기 따위), ask = 묻는 창 */
export function shiftWindow(key: string | null, sub: string, ask: boolean): void {
  const was = { win, page, asked };
  win = key;
  page = sub;
  asked = ask;
  if (calm()) return;
  const old = document.querySelector(WIN);
  const oldAsk = document.querySelector(ASK);
  if (was.win !== key) {
    markScroll(old);
    runs = runs.filter((r) => !r.sel.startsWith(WIN));
    if (old) closeWin(old, key !== null);
    if (key && old) run(`${WIN} > *`, [{ translate: '0 18px', scale: 0.97 }, {}], 190);
    else if (key === 'over' && result) openResult(result);
    else if (key) openWin(WIN);
    if (key === 'over') result = null;
  } else if (key && was.page !== sub) {
    const dir = sub.length >= was.page.length ? 1 : -1;
    // 종이는 그대로 두고 안의 내용만 옆으로 넘어온다
    run(`${WIN} > * > :not(.xclose)`, [{ opacity: 0, translate: `${26 * dir}px 0` }, {}], 180);
  }
  if (was.asked !== ask) {
    runs = runs.filter((r) => !r.sel.startsWith(ASK));
    if (ask) openWin(ASK);
    else if (oldAsk) closeWin(oldAsk, false, 'asked');
  }
}

/** 판을 다시 그리기 직전의 살펴보기 쪽지 */
let oldPanel: Element | null = null;
export function shiftPanel(): void {
  oldPanel = calm() ? null : document.querySelector('#board .inspect-wrap');
  if (oldPanel) markScroll(oldPanel.parentElement);
}

/** 모두 다시 그린 뒤 맨 끝에. key = 살펴보는 것 */
export function shiftAfter(key: string): void {
  const t = table();
  if (!t) return;
  const now = !!t.querySelector('#board .inspect-wrap');
  const open = now ? key : '';
  if (!calm() && screen === 'game') {
    if (open && !panel) run('.inspect-wrap', [{ translate: '-110% 0' }, {}], 200);
    else if (open && open !== panel) run('.inspect-wrap', [{ translate: '-10px 0' }, {}], 130);
    else if (!open && panel) {
      runs = runs.filter((r) => r.sel !== '.inspect-wrap');
      if (oldPanel) {
        const p = oldPanel;
        husk('panel rail left', [p], 150, () => p.animate([{}, { translate: '-110% 0' }], { duration: 150, easing: 'ease-in', fill: 'forwards' }));
      }
    }
  }
  panel = open;
  oldPanel = null;
  // 안내자의 말이 바뀌면 말풍선이 살짝 부푼다. 첫 화면의 알림 줄은 아래에서 떠오른다
  const say = t.querySelector('.coach-bubble .ctext p')?.textContent ?? '';
  if (say && say !== coach) run('.coach-bubble', [{ opacity: 0.2, scale: 0.95 }, {}], 170, 0, POP);
  coach = say;
  const msg = t.querySelector('.hm-note')?.textContent ?? '';
  if (msg && msg !== note) run('.hm-note', [{ opacity: 0, translate: '0 14px' }, {}], 220);
  note = msg;
  shiftApply();
}

/** 인트로 뒤의 첫 화면. from = 영상 속 타이틀의 자리: 거기 겹쳐 있다가 제자리로 올라간다. 나머지는 바깥에서 들어온다 */
export function shiftEnter(from: { left: number; top: number; width: number; height: number } | null, scale: number): void {
  if (calm()) return;
  const logo = table()?.querySelector('.hm-t .logo svg')?.getBoundingClientRect();
  const late = from && logo?.width ? 620 : 60;
  if (from && logo?.width) {
    const x = (from.left + from.width / 2 - logo.left - logo.width / 2) / scale;
    const y = (from.top + from.height / 2 - logo.top - logo.height / 2) / scale;
    const at = { translate: `${x.toFixed(1)}px ${y.toFixed(1)}px`, scale: (from.width / logo.width).toFixed(4) };
    // .hm-t에는 가운데로 옮기는 transform이 있어 배율이 그 값까지 키운다: 안쪽 .logo를 움직인다
    run('.hm-t .logo', [at, {}], 640, 190, 'cubic-bezier(0.45, 0, 0.15, 1)');
  } else run('.hm-t', [{ opacity: 0, translate: '0 -18px' }, {}], 300, late);
  const parts: [string, string][] = [['.hm-ops', '0 26px'], ['.hm-me', '-40px 0'], ['.hm-side', '40px 0'], ['.home > .wallet', '0 -14px'], ['.home > .menubtn', '0 -14px'], ['.hm-note', '0 14px']];
  parts.forEach(([sel, d], i) => run(sel, [{ opacity: 0, translate: d }, {}], 320, late + Math.min(i, 4) * 50));
  layUntil = performance.now() + late + 420;
  shiftApply();
}

/** 등록한 움직임을 지금 화면에 건다 (다시 그리지 않고 시작할 때는 직접 부른다) */
export function shiftApply(): void {
  const t = table();
  if (!t) return;
  if (calm()) runs = [];
  const at = performance.now();
  runs = runs.filter((r) => at < r.t0 + r.delay + r.ms);
  for (const r of runs)
    for (const el of t.querySelectorAll(r.sel)) {
      if (r.on.has(el) || el.closest('.husk')) continue;
      r.on.add(el);
      el.animate(r.frames, { duration: r.ms, delay: r.delay, easing: r.ease, fill: 'backwards' }).currentTime = at - r.t0;
    }
}

/** 누른 단추가 다시 그려진 뒤에도 눌렸다 돌아오게 한다 (휴대폰에서 짧게 누르면 :active가 거의 보이지 않는다) */
export function shiftRelease(el: HTMLElement): void {
  if (calm()) return;
  const same = el.isConnected && !el.closest('.husk') ? el : [...(table()?.querySelectorAll<HTMLElement>(`[data-act="${el.dataset.act}"]`) ?? [])].find((x) => x.dataset.id === el.dataset.id && x.dataset.k === el.dataset.k && x.dataset.n === el.dataset.n && x.dataset.side === el.dataset.side && x.dataset.i === el.dataset.i);
  same?.animate([{ scale: 0.94 }, { scale: 1.02, offset: 0.55 }, { scale: 1 }], { duration: 190, easing: 'ease-out' });
}
