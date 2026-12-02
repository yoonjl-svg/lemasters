// 카드 앞면 공용 부품: 이름 띠(길이와 상관없이 한 줄), 공격·방어·체력 이름표.
// 판 위 유닛, 손 안, 결투 무대, 살펴보기 판이 같은 부품을 쓴다.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 이름 띠. 글자 크기와 장평은 fitNames()가 칸 너비에 맞춘다 */
export const nameStrip = (name: string, cls = 'cname') => `<span class="${cls}"><b class="nfit">${esc(name)}</b></span>`;

type Trend = '' | ' up' | ' down';
const trend = (now: number, base: number): Trend => (now > base ? ' up' : now < base ? ' down' : '');

/** 공격/방어/체력 숫자 (모양은 style.css .bdg, 사이의 '/'는 CSS가 넣는다). base를 주면 오른 값·깎인 값을 표시한다 */
export function badges(s: { atk: number; def: number; hp: number }, base?: { atk: number; def: number; hp: number; maxHp?: number }): string {
  const a = base ? trend(s.atk, base.atk) : '';
  const d = base ? trend(s.def, base.def) : '';
  let h: Trend = '';
  if (base) h = base.maxHp !== undefined && s.hp < base.maxHp ? ' down' : trend(s.hp, base.hp);
  const n = (v: number) => (Math.abs(v) >= 10 ? ' n2' : '');
  const hp = Math.max(0, s.hp);
  return `<i class="a${a}${n(s.atk)}" title="공격">${s.atk}</i><i class="d${d}${n(s.def)}" title="방어">${s.def}</i><i class="h${h}${n(hp)}" title="체력">${hp}</i>`;
}

/**
 * 이름이 칸보다 길면 먼저 글자를 줄이고(최소 78%), 그래도 길면 장평을 줄인다(최소 60%).
 * 읽기를 모두 마친 뒤 쓰기를 한 번에 해서 레이아웃 계산을 한 번만 한다.
 */
export function fitNames(root: ParentNode = document): void {
  const els = Array.from(root.querySelectorAll<HTMLElement>('.nfit'));
  if (!els.length) return;
  for (const el of els) {
    el.style.fontSize = '';
    el.style.transform = '';
  }
  const plan = els.map((el) => {
    const box = el.parentElement!;
    const cs = getComputedStyle(box);
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return { el, avail, need: el.offsetWidth, base: parseFloat(getComputedStyle(el).fontSize) };
  });
  for (const { el, avail, need, base } of plan) {
    if (avail <= 0 || need <= avail) continue;
    const fs = Math.max(base * 0.78, (base * avail) / need);
    el.style.fontSize = `${fs.toFixed(2)}px`;
    const need2 = (need * fs) / base;
    if (need2 > avail) el.style.transform = `scaleX(${Math.max(0.6, avail / need2).toFixed(3)})`;
  }
}
