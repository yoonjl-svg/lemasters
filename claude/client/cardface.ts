// 카드 앞면 공용 부품: 이름 띠(길이와 상관없이 한 줄), 능력치 문장(紋章) 배지.
// 판 위 유닛, 손패, 결투 무대, 살펴보기 판이 같은 부품을 쓴다.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 이름 띠. 글자 크기와 장평은 fitNames()가 칸 너비에 맞춘다 */
export const nameStrip = (name: string, cls = 'cname') => `<span class="${cls}"><b class="nfit">${esc(name)}</b></span>`;

type Trend = '' | ' up' | ' down';
const trend = (now: number, base: number): Trend => (now > base ? ' up' : now < base ? ' down' : '');

/** 공격·방어·체력 배지. base를 주면 오르면 금빛, 깎이면 붉은 숫자 */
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

// ── 배지 그림: 쇠 원판 뒤의 칼, 백랍 방패, 포도주빛 심장. 금박 테두리 ──
const RIM = '#2a1a0b';
const GILT = '#d9b462';
const atkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
<defs><linearGradient id="b" x1="0" x2="1"><stop offset="0" stop-color="#fbf8f0"/><stop offset=".5" stop-color="#d9d4ca"/><stop offset="1" stop-color="#8a847a"/></linearGradient>
<radialGradient id="r" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#6a615a"/><stop offset=".55" stop-color="#36302b"/><stop offset="1" stop-color="#171310"/></radialGradient></defs>
<g transform="rotate(45 18 18)" stroke="${RIM}" stroke-width="1.2" stroke-linejoin="round">
<path d="M18 -4.5 L21.4 0 V24.5 H14.6 V0 Z" fill="url(#b)"/>
<path d="M18 -2 V23" stroke="#fff" stroke-opacity=".5" stroke-width=".6"/>
<path d="M6.5 24.2 Q18 22.6 29.5 24.2 L28.6 27.6 Q18 26.2 7.4 27.6 Z" fill="${GILT}"/>
<rect x="16.2" y="27.6" width="3.6" height="7.2" fill="#6b4a22"/>
<circle cx="18" cy="37" r="2.6" fill="${GILT}"/></g>
<circle cx="18" cy="18" r="10" fill="url(#r)" stroke="${RIM}" stroke-width="2.4"/>
<circle cx="18" cy="18" r="10" fill="none" stroke="${GILT}" stroke-width="1.2"/>
<circle cx="18" cy="18" r="7.9" fill="none" stroke="${GILT}" stroke-opacity=".35" stroke-width=".6"/>
<ellipse cx="14.8" cy="14" rx="4.6" ry="2.8" fill="#fff" fill-opacity=".1"/></svg>`;

const SHIELD = 'M5 4.5 H31 V16 C31 24.5 25.5 30.5 18 33.5 C10.5 30.5 5 24.5 5 16 Z';
const defSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a9198"/><stop offset=".5" stop-color="#555c63"/><stop offset="1" stop-color="#2c3136"/></linearGradient></defs>
<path d="${SHIELD}" fill="url(#g)" stroke="${RIM}" stroke-width="2.6" stroke-linejoin="round"/>
<path d="${SHIELD}" fill="none" stroke="${GILT}" stroke-width="1.2" stroke-linejoin="round"/>
<path d="${SHIELD}" transform="translate(18 18) scale(.78) translate(-18 -18)" fill="none" stroke="${GILT}" stroke-opacity=".35" stroke-width=".8"/>
<path d="M7 6.5 H18 V12 C13 12 9 14 7 17 Z" fill="#fff" fill-opacity=".1"/></svg>`;

const HEART = 'M18 33 C8.5 26.5 3 21 3 13.8 C3 8.6 6.9 5 11.4 5 C14.2 5 16.5 6.4 18 8.8 C19.5 6.4 21.8 5 24.6 5 C29.1 5 33 8.6 33 13.8 C33 21 27.5 26.5 18 33 Z';
const hpSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
<defs><radialGradient id="h" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#b3463a"/><stop offset=".55" stop-color="#7a2219"/><stop offset="1" stop-color="#43100b"/></radialGradient></defs>
<path d="${HEART}" fill="url(#h)" stroke="${RIM}" stroke-width="2.6" stroke-linejoin="round"/>
<path d="${HEART}" fill="none" stroke="${GILT}" stroke-width="1.2" stroke-linejoin="round"/>
<path d="${HEART}" transform="translate(18 18) scale(.76) translate(-18 -18)" fill="none" stroke="${GILT}" stroke-opacity=".3" stroke-width=".8"/>
<ellipse cx="11" cy="11" rx="4.5" ry="3" fill="#fff" fill-opacity=".14" transform="rotate(-30 11 11)"/></svg>`;

const svgUrl = (svg: string) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s+/g, ' '))}")`;
{
  const st = document.createElement('style');
  st.textContent = `.bdg .a{background-image:${svgUrl(atkSvg)}}.bdg .d{background-image:${svgUrl(defSvg)}}.bdg .h{background-image:${svgUrl(hpSvg)}}`;
  document.head.appendChild(st);
}
