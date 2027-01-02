// 화면 규칙 점검 (2027-01-02): npm run style-audit
// client/style.css에서 새 화면들의 글자 크기 · 줄 높이 · 간격 · 금빛 글자가 정해 둔 규칙 안에 있는지 본다.
// 규칙은 style.css의 :root 주석과 .claude/skills/materials-ui/SKILL.md에 있다. 새 화면을 만들면 SCREENS에 더한다.
//   글자 크기   26 · 20 · 16 · 14 · 13 (또는 var(--fs-*)). 물건 크기를 따라가는 글자(calc · max · min)는 괜찮다
//   줄 높이     제목 1.2 · 설명 1.5 · 대사 1.7, 한 줄짜리 수 · 딱지 · 단추는 1
//   간격        0 · 4 · 8 · 12 · 20 · 28 · 40 (또는 var(--gap-*)). 3 이하의 시각 보정, 음수(자리 잡기), 물건 크기를 따라가는 값은 괜찮다
//               한 물건의 치수에서 나오는 칸 나눔(아래 OBJECT)도 괜찮다
//   금빛 글자   없음. 아이콘과 기호(아래 ICONS)만
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.resolve(__dirname, '../client/style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const SCREENS = {
  '덱 보관함': /\.rd-|\.rm-|deckroom/,
  '덱 묶음': /\.dk\b|\.dk-/,
  '재료 상점': /\.sp-(?!in\b|back\b|front\b|art\b)|\.select\.shop/,
  '시나리오 지도': /\.mp-|\.scmap/,
  '시나리오 장면': /\.sn-|\.select\.scene/,
  '첫 화면 단추': /\.hm-back/,
  '덱 틀': /\.tr-|\.tc\b|\.tray\b/,
  '연금술 가속기': /#draw|\.dw-/,
  '지갑 · 돈 · 단추': /\.wallet\b|^\.money\b|^\.btn\b/,
};
const LATER = {};
// 한 물건의 치수에서 나오는 칸 나눔: 덱 틀(950 × 338)의 칸 사이와, 겹친 카드가 비어져 나온 만큼
const OBJECT = ['.tr-felt', '.tray', '.tr-ht.n2', '.tr-ht.n3'];
// 금빛을 써도 되는 것: 글자가 아니라 아이콘 · 기호
const ICONS = ['.rd-uses b .emb', '.sn-talk::after'];
const FONT = new Set(['26', '20', '16', '14', '13']);
const LH = new Set(['1', '1.2', '1.5', '1.7']);
const GAP = new Set([0, 4, 8, 12, 20, 28, 40]);
const rules = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const sel = m[1].trim().split('\n').pop().trim();
  if (!sel || sel.startsWith('@') || /^(from|to|[\d.%,\s]+)$/.test(sel)) continue;
  rules.push([sel, m[2]]);
}
function audit(pat) {
  const bad = [];
  for (const [sel, body] of rules) {
    if (!pat.test(sel)) continue;
    for (const m of body.matchAll(/(?<![-\w])font(-size)?:\s*([^;]+)/g)) {
      const v = m[2].split('var(--f-')[0];
      const follows = /calc\(|max\(|min\(/.test(v);
      for (const f of v.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px(?:\s*\/\s*([\d.]+))?/g)) {
        if (!follows && !FONT.has(f[1])) bad.push(`${sel}: 글자 크기 ${f[1]}`);
        if (f[2] && !LH.has(f[2])) bad.push(`${sel}: 줄 높이 ${f[2]}`);
      }
      for (const f of v.matchAll(/var\(--fs-[a-z]+\)\s*\/\s*([\d.]+)/g)) if (!LH.has(f[1])) bad.push(`${sel}: 줄 높이 ${f[1]}`);
    }
    for (const m of body.matchAll(/(?<![-\w])line-height:\s*([\d.]+)\s*(?:;|$)/g)) if (!LH.has(m[1])) bad.push(`${sel}: 줄 높이 ${m[1]}`);
    for (const m of body.matchAll(/(?<![-\w])((?:row-|column-)?gap|margin(?:-\w+)?|padding(?:-\w+)?):\s*([^;]+)/g)) {
      // 물건 크기를 따라가는 값(calc 안)은 보지 않는다
      const v = m[2].replace(/calc\((?:[^()]|\([^()]*\))*\)/g, '');
      for (const f of v.matchAll(/(?<![\w.])(-?\d+(?:\.\d+)?)px/g)) {
        const n = Number(f[1]);
        if (n < 0 || n <= 3 || GAP.has(n) || OBJECT.includes(sel)) continue;
        bad.push(`${sel}: 간격 ${n} (${m[1]}: ${m[2].trim()})`);
      }
    }
    if (/(?<![-\w])color:\s*var\(--gilt/.test(body) && !ICONS.includes(sel)) bad.push(`${sel}: 금빛 글자`);
  }
  return bad;
}
let fail = 0;
for (const [name, pat] of Object.entries(SCREENS)) {
  const bad = audit(pat);
  fail += bad.length;
  for (const b of bad) console.log(`${name} · ${b}`);
}
if (process.argv.includes('--all')) {
  for (const [name, pat] of Object.entries(LATER)) {
    const bad = audit(pat);
    console.log(`(아직 맞추지 않은 화면) ${name}: ${bad.length}곳`);
    for (const b of bad) console.log(`   ${b}`);
  }
}
if (fail) {
  console.log(`화면 규칙에서 벗어난 곳 ${fail}`);
  process.exit(1);
}
console.log('문제 없음');
