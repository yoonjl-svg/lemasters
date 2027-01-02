// 덱 틀과 출전 덱 화면 점검 (2027-01-01): npm run tray-check   (먼저 npm run build)
//  0) 덱 보관함: 세력의 묶음 없이 모든 덱(기본 덱, 내 덱)과 무작위가 같은 모양(끈으로 묶은 더미)으로 놓이고, 첫 줄 끝에 새 덱을 만드는
//     빈 묶음이 있다 (놓이는 차례는 11)). 끈은 덱마다 다르게 묶이고 (두르는 법 다섯 × 매듭 넷) 같은 덱은 언제나 같은 매듭이다. 누른 덱이 곧 출전 덱이 된다: '출전' 딱지가 하나만 찍히고
//     오른쪽에 그 덱이 짧게 나온다 (이름, Pow 수, 든 카드 서른넷 · 레어와 유니크 뒤에는 후광). 큰 대표 그림, 등급별 장 수, 계기, 비용 막대는 없다.
//     출전 표식은 글자가 아니라 초록 끈이다 (전등 빛은 넣었다가 뺐다: 다른 덱의 글자가 잘 안 보였다). 이름표에는 네 글자가 다 들어가고 (휴대폰 가로에서는 다섯 글자, 11)),
//     Pow는 지갑과 떨어져 든 카드 바로 위 오른쪽 끝에, 단추는 글자 길이만큼. 내 덱을 지울 때는 덱의 이름을 적은 창으로 묻는다.
//     오른쪽 단추: 기본 덱은 '이 덱으로 새 덱 만들기', 내 덱은 지우기 · 복사 · 고치기. 저장하면 그 덱이 출전 덱, 취소하면 출전 덱은 그대로
//  1) 새 덱을 만들면 덱 틀이 열린다: 34칸이 차 있고, 선반에는 가졌지만 넣지 않은 카드만 있다 (사는 카드는 없다)
//  2) 꽉 찬 틀에서 선반의 카드를 누르면 들어가지 않고 까닭을 적는다
//  3) 틀의 카드를 누르면 선반으로 빠지고(빈 칸이 하나 생기고 저장 못 함. 빈 칸의 수는 글로 적지 않는다), 선반의 카드를 누르면 빈 칸으로 올라간다
//  4) 등급 제한을 넘는 장은 들어가지 않는다
//  5) 길게 누르면 카드를 크게 보고, 돌아오면 틀이 그대로다 (길게 누른 것은 옮기지 않는다)
//  6) 이름을 고치고 저장하면 내 덱에 남는다. 새 덱을 만들다 취소하면 덱이 남지 않는다
//  7) 틀과 선반, 단추가 화면 안에 있고 카드는 손가락으로 누를 만큼 크다
//  8) 새 카드(기본 덱에 없던 것을 얻었다)에는 선반에서 'New' 딱지가 붙는다. 한 번 누르면 그 카드의 딱지가 사라지고, 덱 틀을 닫으면 남은 딱지도 모두 사라진다
//  9) 틀은 비용 차례이고 건축은 비용과 상관없이 맨 뒤에 모인다 ('건축' 쪽지 하나)
// 10) 덱의 표지: 기본은 가장 비싼 카드. 표지를 누르고 틀의 카드를 누르면 그 카드가 표지가 된다 (카드는 옮겨지지 않는다). 저장하면 덱에 남고,
//     표지로 삼은 카드를 덱에서 모두 빼면 가장 비싼 카드로 돌아간다
// 11) 한 줄에 여섯: 첫 줄은 기본 덱 넷 · 무작위 · 새 덱(늘 그 자리), 내 덱은 둘째 줄부터 만든 차례로 열둘까지 (다 차면 덱을 지워야 한다고 알린다).
//     무작위를 풀면 네 세력의 덱이 부채처럼 펴지고, 오른쪽의 상자에서 세력마다 쓸 덱을 고른다 (정해 두지 않으면 마지막으로 출전한 덱, 한번 고르면 그대로).
//     무작위로 둔 판은 뽑힌 세력에서 골라 둔 덱으로 열린다
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
const eq0 = (say, what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) say(`${what}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`); };
(async () => {
  const b = await chromium.launch();
  const bad = [];
  const run = async (name, vp) => {
    const ctx = await b.newContext(vp ? { viewport: vp, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { ...devices['iPhone 14 landscape'], deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    const say = (m) => bad.push(`${name}: ${m}`);
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    pg.on('console', (m) => /오류/.test(m.text()) && say(m.text().slice(0, 160)));
    const tap = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
    await pg.goto(URL);
    await pg.waitForSelector('.home');
    await pg.evaluate(() => { localStorage.setItem('materials-collection', JSON.stringify({ rv: 2, rewards: ['catchup-1220'], silver: 500, extra: { star_gatherer: 1, glass_owl: 2, shooting_star: 1, lens_archer: 2 } })); });
    await pg.reload();
    await pg.waitForSelector('.home');
    await tap('[data-act="deck-room"]');
    await pg.waitForSelector('.deckroom');
    // 0) 덱 보관함
    const BASES = ['유리', '강철', '실리콘', '플라스틱', '무작위', '새 덱'];
    const room = () => pg.evaluate((bases) => ({
      tiles: [...document.querySelectorAll('.rd-tile[data-id]')].map((e) => e.dataset.id).join(' '),
      names: [...document.querySelectorAll('.rd-tile .rd-nm')].map((e) => e.textContent).filter((t) => !bases.includes(t)).join(' | '),
      out: [...document.querySelectorAll('.rd-tile.out')].map((e) => e.dataset.id).join(' '),
      tags: document.querySelectorAll('.rd-tag').length,
      name: document.querySelector('.rd-out h2')?.textContent ?? '',
      btns: [...document.querySelectorAll('.rm-foot .btn')].map((e) => e.textContent).join(' '),
      mini: document.querySelectorAll('.rd-mini .rd-m').length,
      aura: document.querySelectorAll('.rd-mini .rd-m.r-R, .rd-mini .rd-m.r-U').length,
      pow: document.querySelector('.rd-powt b')?.textContent ?? '',
      uses: document.querySelectorAll('.rd-uses li').length,
      gone: !!document.querySelector('.rd-hero, .deckroom .dcard, .rd-rar, .rd-sw, .rd-curve, .deckroom .tr-dial'),
      blank: document.querySelectorAll('.rd-tile.rd-new').length,
    }), BASES);
    let r = await room();
    eq0(say, '처음 보관함', [r.tiles, r.names, r.out, r.tags, r.name, r.btns, r.mini, r.pow, r.gone, r.blank], ['glass: steel: silicon: plastic: random', '', 'glass:', 1, '유리 기본 덱', '이 덱으로 새 덱 만들기', 34, '98', false, 1]);
    if (r.aura < 1) say('든 카드 가운데 레어 · 유니크에 후광이 없다');
    await tap('.rd-tile[data-id="steel:"]');
    await pg.waitForTimeout(450);
    r = await room();
    eq0(say, '강철을 누른 뒤', [r.out, r.tags, r.name, r.mini], ['steel:', 1, '강철 기본 덱', 34]);
    await tap('.rd-tile[data-id="random"]');
    await pg.waitForTimeout(450);
    r = await room();
    eq0(say, '무작위를 누른 뒤', [r.out, r.tags, r.name, r.btns, r.mini, r.uses, r.pow], ['random', 1, '무작위', '', 0, 4, '']);
    // 덱은 화면 안에 있고, 서로 겹치지 않으며, 오른쪽 자리와도 겹치지 않는다. 끈은 덱마다 다르게 묶여 있다 (기본 덱 넷과 무작위는 두르는 법이 모두 다르다).
    // 든 카드는 알아볼 만큼 크고 한 줄에 일곱 장
    {
      await tap('.rd-tile[data-id="glass:"]');
      await pg.waitForTimeout(450);
      const g = await pg.evaluate(() => {
        const t = document.getElementById('table').getBoundingClientRect();
        const k = t.height / (parseFloat(getComputedStyle(document.getElementById('table')).height) || 540);
        const box = (e) => e.getBoundingClientRect();
        const tiles = [...document.querySelectorAll('.rd-tile')];
        const outside = [...document.querySelectorAll('.rd-tile, .rd-tile .dk-card, .rd-out h2, .rd-cap, .rd-hint, .rd-mini, .rd-m, .rm-foot .btn')].filter((e) => { const q = box(e); return q.left < t.left - 1 || q.right > t.right + 1 || q.top < t.top - 1 || q.bottom > t.bottom + 1; }).map((e) => e.className);
        const right = box(document.querySelector('.rd-out'));
        const hit = (a, b) => !(box(a).right <= box(b).left + 0.5 || box(b).right <= box(a).left + 0.5 || box(a).bottom <= box(b).top + 0.5 || box(b).bottom <= box(a).top + 0.5);
        const ties = [...document.querySelectorAll('.rd-tile[data-id] .dk-tie')];
        return { n: tiles.length, outside: outside.join(), w: Math.round(box(tiles[0]).width / k), over: tiles.some((e) => box(e).right > right.left + 1), clash: tiles.some((a, i) => tiles.slice(i + 1).some((b) => hit(a, b))), ties: ties.length, shapes: new Set(ties.map((e) => e.innerHTML)).size, wraps: new Set(ties.map((e) => e.dataset.tie[0])).size, knots: new Set(ties.map((e) => e.dataset.tie[1])).size, perRow: (() => { const ms = [...document.querySelectorAll('.rd-m')]; const top = box(ms[0]).top; return ms.filter((e) => Math.abs(box(e).top - top) < 1).length; })(), mw: Math.round(box(document.querySelector('.rd-m')).width / k), tied: ties.map((e) => e.innerHTML).join('|'), clip: box(document.querySelector('.rd-mini')).bottom > box(document.querySelector('.rm-foot')).top + 1 };
      });
      if (g.n !== 6) say(`보관함의 묶음이 ${g.n}개다 (기대 6: 덱 넷, 무작위, 빈 묶음)`);
      // 이름표, 초록 끈, 전등, Pow의 자리, 단추 너비
      const look = async () => pg.evaluate(() => {
        const t = document.getElementById('table').getBoundingClientRect();
        const k = t.height / (parseFloat(getComputedStyle(document.getElementById('table')).height) || 540);
        const box = (e) => e.getBoundingClientRect();
        const cut = [...document.querySelectorAll('.rd-tile[data-id] .dk-plate')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent).join();
        const tag = document.querySelector('.rd-tile.out .rd-tag');
        const card = box(document.querySelector('.rd-tile.out .dk-card'));
        const tb = tag && box(tag);
        const pow = document.querySelector('.rd-sub .rd-powt');
        const purse = box(document.querySelector('.deckroom > .wallet'));
        const mini = box(document.querySelector('.rd-mini'));
        const btn = document.querySelector('.rm-foot .btn.primary');
        const out = box(document.querySelector('.rd-out'));
        return {
          cut,
          tags: document.querySelectorAll('.rd-tag').length,
          tagText: tag?.textContent ?? '?',
          tagOn: !!tb && tb.left > card.left && tb.right < card.right && Math.abs(tb.top - card.top) < 3 * k && tb.height > 20 * k && tb.height < card.height * 0.5,
          tagColor: tag ? getComputedStyle(tag.firstElementChild).backgroundImage.includes('77, 125, 113') : false,
          // 고른 덱만 끈이 풀려 있다: 끈이 보이지 않고, 뒤의 카드 두 장이 더 벌어져 그림이 비친다. 나머지는 묶여 있다
          loose: [...document.querySelectorAll('.rd-tile[data-id]')].map((t) => { const tie = getComputedStyle(t.querySelector('.dk-tie')).opacity; const b = t.querySelector('.dk-back.b1'); const ang = Math.round(Math.atan2(new DOMMatrix(getComputedStyle(b).transform).b, new DOMMatrix(getComputedStyle(b).transform).a) * 180 / Math.PI); const veil = b.classList.contains('has') ? getComputedStyle(b, '::after').opacity : '-'; return `${t.classList.contains('out') ? 'O' : 'x'}${Number(tie) < 0.05 ? '풀림' : '묶임'}${t.classList.contains('out') ? '' : ang}${veil === '0' ? '그림' : ''}`; }).join(' '),
          // 풀린 덱의 뒤의 카드 두 장: 돈 각도 [b1, b2]. 한 장이 다른 한 장보다 조금 더 돈다, 서로 반대쪽으로
          fan: [...document.querySelectorAll('.rd-tile.out .dk-back')].map((b) => { const m = new DOMMatrix(getComputedStyle(b).transform); return Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI * 10) / 10; }),
          lamp: document.querySelectorAll('.rd-shade, .rd-pool').length,
          powGap: pow ? Math.round((box(pow).top - purse.bottom) / k) : -1,
          powRight: pow ? Math.round(Math.abs(box(pow).right - mini.right) / k) : 99,
          btnW: btn ? Math.round(box(btn).width / k) : 0,
          btnText: btn ? Math.round(btn.scrollWidth) : 0,
          btnRight: btn ? Math.round(Math.abs(box(btn).right - out.right) / k) : 99,
          outW: Math.round(out.width / k),
          // 머리글 줄의 단추와 덱은 눌려야 한다 (제목이나 전등의 겹이 가리면 안 된다)
          blocked: ['.deckroom > .hm-back', '.deckroom > .menubtn', '.rd-tile.rd-new', '.rd-tile[data-id="steel:"]', '.rm-foot .btn'].filter((q) => { const e = document.querySelector(q); const r = box(e); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !top || !(e === top || e.contains(top)); }).join(),
        };
      });
      let lk = await look();
      if (lk.cut) say(`이름표에 이름이 다 들어가지 않는다: ${lk.cut}`);
      if (lk.blocked) say(`가려져 눌리지 않는 것: ${lk.blocked}`);
      if (lk.tags !== 1 || lk.tagText !== '' || !lk.tagOn || !lk.tagColor) say(`출전 표식이 초록 끈이 아니다 ${JSON.stringify(lk)}`);
      if (lk.lamp) say('전등의 겹이 남아 있다');
      if (lk.loose.split(' ').filter((x) => x[0] === 'x').some((x) => !/^x묶임-[34]$/.test(x)) || lk.loose.split(' ').filter((x) => x[0] === 'O').join() !== 'O풀림그림') say(`고른 덱만 끈이 풀려 있어야 한다: ${lk.loose}`);
      const [f1, f2] = lk.fan.map(Math.abs).sort((a, b) => b - a);
      // 좌우가 똑같지도(차이 2 미만) 크게 다르지도(차이 8 넘게) 않다: 한 장은 10.5~13.5도, 다른 한 장은 반대쪽으로 6~8도
      if (lk.fan.length !== 2 || f1 < 10 || f1 > 14 || f2 < 5.5 || f2 > 8.5 || f1 - f2 < 2 || f1 - f2 > 8 || lk.fan[0] * lk.fan[1] > 0) say(`풀린 모습의 좌우 (뒤의 두 장이 돈 각도 ${lk.fan.join(' · ')}: 한 장이 조금 더, 서로 반대쪽이어야 한다)`);
      if (lk.powGap < 40 || lk.powRight > 2) say(`Pow의 자리 (지갑과의 사이 ${lk.powGap}, 든 카드 오른쪽 끝과 ${lk.powRight})`);
      if (lk.btnW > lk.outW * 0.72 || lk.btnW < 90 || lk.btnRight > 2) say(`단추의 너비와 자리 (너비 ${lk.btnW}, 자리 너비 ${lk.outW}, 오른쪽 끝과 ${lk.btnRight})`);
      // 다른 덱을 누르면 끈이 따라간다
      await tap('.rd-tile[data-id="plastic:"]');
      await pg.waitForTimeout(700);
      lk = await look();
      if (lk.tags !== 1 || !lk.tagOn) say(`덱을 바꾼 뒤 끈이 따라가지 않는다 ${JSON.stringify(lk)}`);
      // 플라스틱을 골랐으니 플라스틱만 풀려 있고, 앞서 고른 덱은 다시 묶였다
      if (lk.loose.split(' ').filter((x) => /풀림/.test(x)).length !== 1 || !/O풀림/.test(lk.loose)) say(`덱을 바꾼 뒤 풀린 덱이 하나가 아니다: ${lk.loose}`);
      await tap('.rd-tile[data-id="glass:"]');
      await pg.waitForTimeout(450);
      if (g.outside) say(`보관함 밖으로 나간 것: ${g.outside}`);
      if (g.w < 60) say(`덱이 작다 (${g.w})`);
      if (g.over) say('보관함이 오른쪽 출전 덱 자리와 겹친다');
      if (g.clash) say('덱끼리 겹친다');
      if (g.ties !== 5 || g.shapes !== 5) say(`끈이 덱마다 다르지 않다 (끈 ${g.ties}, 모양 ${g.shapes})`);
      if (g.mw < 31) say(`든 카드가 작다 (${g.mw}, 기대 33 안팎: 전의 1.5배)`);
      if (g.clip) say('든 카드가 아래 단추와 겹친다');
      if (g.wraps !== 5 || g.knots < 3) say(`끈을 묶는 법이 고르게 갈리지 않는다 (두르는 법 ${g.wraps}, 매듭 ${g.knots})`);
      if (g.perRow !== 7) say(`든 카드가 한 줄에 ${g.perRow}장이다 (기대 7)`);
      // 보관함을 나갔다 다시 열어도 같은 덱은 같은 매듭이다
      await tap('[data-act="home"]');
      await pg.waitForSelector('.home');
      await tap('[data-act="deck-room"]');
      await pg.waitForSelector('.deckroom');
      const again = await pg.evaluate(() => [...document.querySelectorAll('.rd-tile[data-id] .dk-tie')].map((e) => e.innerHTML).join('|'));
      if (again !== g.tied) say('다시 열었더니 끈이 다르게 묶여 있다');
    }
    // 맨 끝의 빈 묶음을 누르면 출전 덱을 복사한 새 덱의 덱 틀이 열린다
    await tap('.rd-tile.rd-new');
    await pg.waitForSelector('.tr-ov');
    await pg.waitForTimeout(500);
    const st = () => pg.evaluate(() => ({ tray: document.querySelectorAll('.tray .tc').length, holes: document.querySelectorAll('.tr-slot.empty').length, shelf: [...document.querySelectorAll('.tr-shelf .tc')].map((e) => e.dataset.id).join(), capt: document.querySelector('.tr-capt')?.innerText.replace(/\s+/g, ' ') ?? '', why: document.querySelector('.tr-why')?.textContent ?? '', powText: document.querySelector('.tr-ov .tr-pow')?.textContent ?? '', save: !document.querySelector('[data-act="deck-save"]')?.disabled, pow: Number(document.querySelector('.tr-ov .tr-dial')?.dataset.pow) }));
    const eq = (what, got, want) => eq0(say, what, got, want);
    // 1)
    let s = await st();
    eq('처음', [s.tray, s.holes, s.shelf, s.save, s.pow], [34, 0, 'lens_archer,star_gatherer,glass_owl,shooting_star', true, 98]);
    if (await pg.evaluate(() => !!document.querySelector('.tr-ov [data-act="deck-buy"], .tr-ov .price'))) say('사는 카드가 있다');
    const fresh = () => pg.evaluate(() => [...document.querySelectorAll('.tr-ht')].filter((e) => e.querySelector('.tr-new')).map((e) => e.querySelector('.tc').dataset.id).join());
    eq('새 카드 표시', await fresh(), 'star_gatherer,glass_owl,shooting_star');
    if ((await pg.evaluate(() => document.querySelector('.tr-new')?.textContent)) !== 'New') say('새 카드 딱지의 글이 New가 아니다');
    // 9)
    const lay = await pg.evaluate(() => ({ last: [...document.querySelectorAll('.tray .tc')].slice(-3).map((e) => e.dataset.id).sort().join(), tabs: [...document.querySelectorAll('.tr-tab:not(.cont)')].map((e) => e.textContent).join(' ') }));
    eq('건축은 맨 뒤', lay, { last: 'glass_cathedral,greenhouse,observatory', tabs: '1 2 3 4 5 6 7 8 건축' });
    // 7)
    const geo = await pg.evaluate(() => {
      const t = document.getElementById('table').getBoundingClientRect();
      const out = [];
      for (const e of document.querySelectorAll('.tray, .tr-bar .btn, .tr-dial, .tr-pow, .tr-capt, .tr-cover, .tr-shelf .tc')) {
        const r = e.getBoundingClientRect();
        if (r.left < t.left - 1 || r.right > t.right + 1 || r.top < t.top - 1 || r.bottom > t.bottom + 1) out.push(e.className);
      }
      const c = document.querySelector('.tray .tc').getBoundingClientRect();
      // 글자는 고를 수 없다 (길게 눌러 창이 떴을 때 영역 지정이 생기지 않게). 입력 칸은 고를 수 있다
      const sel = getComputedStyle(document.querySelector('.tr-capt')).userSelect || getComputedStyle(document.querySelector('.tr-capt')).webkitUserSelect;
      return { out, w: c.width, h: c.height, sel };
    });
    if (geo.out.length) say(`화면 밖: ${geo.out.join(', ')}`);
    if (geo.sel !== 'none') say(`글자를 고를 수 있다 (${geo.sel})`);
    // 가장 작은 화면(667×320)에서는 탁자 높이에 묶여 42px쯤 된다. 그보다 큰 화면에서는 44px 이상
    if (geo.w < (vp && vp.height < 340 ? 40 : 44)) say(`카드가 좁다 ${geo.w.toFixed(1)}px`);
    // 10) 표지
    const cover = () => pg.evaluate(() => document.querySelector('.tr-cover')?.dataset.cover ?? '');
    eq('처음 표지', await cover(), 'prism_dragon');
    eq('표지의 처음 이름', await pg.evaluate(() => document.querySelector('.tr-cover .dk-plate')?.textContent), '내 덱 1');
    await tap('.tr-cover');
    await pg.waitForTimeout(200);
    if (!(await pg.evaluate(() => document.querySelector('.tray').classList.contains('picking')))) say('표지를 눌러도 고르는 중이 되지 않는다');
    await tap('.tray .tc[data-id="glass_paladin"]');
    await pg.waitForTimeout(400);
    s = await st();
    eq('표지를 고른 뒤', [await cover(), s.tray, s.holes], ['glass_paladin', 34, 0]);
    // 2)
    await tap('.tr-shelf .tc[data-id="star_gatherer"]');
    await pg.waitForTimeout(350);
    s = await st();
    eq('꽉 찬 틀', [s.tray, s.holes], [34, 0]);
    if (!/빈 칸이 없습니다/.test(s.capt)) say(`꽉 찬 틀의 안내가 없다: ${s.capt}`);
    // 8) 눌러 본 카드의 딱지는 사라진다 (들어가지 못했어도)
    eq('누른 뒤의 새 카드 표시', await fresh(), 'glass_owl,shooting_star');
    // 3)
    await tap('.tray .tc[data-id="glass_butterfly"]');
    await pg.waitForTimeout(600);
    s = await st();
    eq('빼기', [s.tray, s.holes, s.why, s.save, s.pow, s.powText], [33, 1, '', false, 96, 'Pow 96/120']);
    if (!s.shelf.startsWith('glass_butterfly')) say(`뺀 카드가 선반에 없다: ${s.shelf}`);
    if (!/유리 나비/.test(s.capt)) say(`옮긴 카드의 글이 없다: ${s.capt}`);
    await tap('.tr-shelf .tc[data-id="star_gatherer"]');
    await pg.waitForTimeout(600);
    s = await st();
    eq('넣기', [s.tray, s.holes, s.why, s.save, s.pow], [34, 0, '', true, 100]);
    if (/star_gatherer/.test(s.shelf)) say('넣은 카드가 선반에 남았다');
    // 4)
    // 언커먼은 덱에 넉 장까지 (2027-01-02: 5 · 4 · 3 · 2). 렌즈 궁수는 기본 덱에 석 장: 넷째 장은 들어가고 다섯째 장은 막힌다
    await tap('.tray .tc[data-id="glare"]');
    await pg.waitForTimeout(500);
    await tap('.tr-shelf .tc[data-id="lens_archer"]');
    await pg.waitForTimeout(600);
    s = await st();
    eq('넷째 장까지 들어간다', [s.tray, s.holes], [34, 0]);
    await tap('.tray .tc[data-id="glare"]');
    await pg.waitForTimeout(500);
    await tap('.tr-shelf .tc[data-id="lens_archer"]');
    await pg.waitForTimeout(400);
    s = await st();
    eq('등급 제한', [s.tray, s.holes], [33, 1]);
    if (!/언커먼은 덱에 4장까지/.test(s.capt)) say(`등급 제한의 안내가 없다: ${s.capt}`);
    await tap('.tr-shelf .tc[data-id="glass_owl"]');
    await pg.waitForTimeout(600);
    // 5)
    const at = await pg.evaluate(() => { const r = document.querySelector('.tray .tc[data-id="prism_dragon"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await pg.mouse.move(at.x, at.y);
    await pg.mouse.down();
    await pg.waitForTimeout(650);
    await pg.mouse.up();
    await pg.waitForTimeout(400);
    if ((await pg.evaluate(() => document.querySelector('.dzname')?.textContent)) !== '프리즘 드래곤') say('길게 눌러도 크게 보이지 않는다');
    await tap('#ov [data-act="deck-back"]');
    await pg.waitForSelector('.tr-ov');
    s = await st();
    eq('크게 본 뒤', [s.tray, s.holes], [34, 0]);
    // 6)
    await tap('[data-act="tray-name"]');
    await pg.waitForSelector('#dk-name');
    await pg.fill('#dk-name', '별빛 덱');
    // 표지에 적힌 덱 이름도 쓰는 대로 따라 바뀐다
    eq('표지의 이름', await pg.evaluate(() => document.querySelector('.tr-cover .dk-plate')?.textContent), '별빛 덱');
    await tap('[data-act="deck-save"]');
    await pg.waitForSelector('.tr-ov', { state: 'detached' });
    await pg.waitForTimeout(250);
    // 0) 저장한 덱이 그 세력의 묶음에 놓이고 출전 덱이 된다. 으뜸 단추는 고치기
    r = await room();
    eq('저장한 뒤의 보관함', [r.names, r.tags, /^glass:./.test(r.out), r.name, r.btns, r.mini, r.pow, !!(await pg.$('#ov .sheet, .tr-ov'))], ['별빛 덱', 1, true, '유리 별빛 덱', '지우기 복사 고치기', 34, '99', false]);
    await tap('.rm-foot [data-act="deck-new"]');
    await pg.waitForSelector('.tr-ov');
    await tap('[data-act="deck-cancel"]');
    await pg.waitForSelector('.tr-ov', { state: 'detached' });
    r = await room();
    eq('복사하다 취소한 뒤', [r.names, r.name], ['별빛 덱', '유리 별빛 덱']);
    eq('취소한 뒤의 덱 수', await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).decks.length), 1);
    // 저장한 덱을 다시 고치다 취소하면 덱은 그대로 남는다
    await tap('.rm-foot [data-act="deck-edit"]');
    await pg.waitForSelector('.tr-ov');
    // 8) 덱 틀을 한 번 닫았으니 눌러 보지 않은 별똥별의 딱지도 없다
    eq('닫았다 연 뒤의 새 카드 표시', await fresh(), '');
    // 10) 저장한 표지가 다시 보이고, 그 카드를 덱에서 모두 빼면 가장 비싼 카드로 돌아간다
    eq('다시 연 표지', await cover(), 'glass_paladin');
    for (let k = 0; k < 2; k++) { await tap('.tray .tc[data-id="glass_paladin"]'); await pg.waitForTimeout(450); }
    eq('표지 카드를 다 뺀 뒤', await cover(), 'prism_dragon');
    await tap('.tray .tc[data-id="prism_dragon"]');
    await pg.waitForTimeout(400);
    await tap('[data-act="deck-cancel"]');
    await pg.waitForSelector('.tr-ov', { state: 'detached' });
    eq('고치다 취소', await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).decks.map((d) => d.cards.reduce((a, x) => a + x[1], 0))), [34]);
    // 0) 지우기를 누르면 덱의 이름을 적은 창이 묻는다. 취소하면 그대로, 지우면 그 세력의 기본 덱이 출전 덱이 된다
    const askNow = () => pg.evaluate(() => { const a = document.querySelector('#ov .sheet.ask'); return a ? [a.querySelector('.ask-msg').textContent, [...a.querySelectorAll('.btn')].map((x) => x.textContent).join(' ')] : null; });
    await tap('.rm-foot [data-act="deck-del"]');
    await pg.waitForTimeout(300);
    const asked = await askNow();
    if (!asked || !asked[0].includes('별빛 덱') || !asked[0].includes('되돌릴 수 없습니다') || asked[1] !== '취소 지우기') say(`지우기를 묻는 창 ${JSON.stringify(asked)}`);
    await tap('#ov .ask [data-act="ask-no"]');
    await pg.waitForTimeout(300);
    eq('지우기를 취소한 뒤', [await askNow(), await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).decks.length), await pg.evaluate(() => document.querySelector('.rm-foot [data-act="deck-del"]')?.textContent)], [null, 1, '지우기']);
    await tap('.rm-foot [data-act="deck-del"]');
    await pg.waitForTimeout(300);
    await tap('#ov .ask [data-act="ask-yes"]');
    await pg.waitForTimeout(300);
    r = await room();
    eq('지운 뒤', [r.names, r.out, r.name, r.tags, await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).decks.length)], ['', 'glass:', '유리 기본 덱', 1, 0]);
    // 0) 빈 묶음으로 새 덱을 만들다 취소하면 덱이 남지 않고 출전 덱은 그대로다 (덱 틀을 닫으면 새 카드 딱지가 지워지니 맨 끝에서 본다)
    await tap('.rd-tile[data-id="steel:"]');
    await pg.waitForTimeout(450);
    await tap('.rd-tile.rd-new');
    await pg.waitForSelector('.tr-ov');
    await tap('[data-act="deck-cancel"]');
    await pg.waitForSelector('.tr-ov', { state: 'detached' });
    r = await room();
    eq('새 덱을 취소한 뒤', [r.tiles, r.out, r.name], ['glass: steel: silicon: plastic: random', 'steel:', '강철 기본 덱']);
    // 11) 한 줄에 여섯: 첫 줄은 기본 덱 넷 · 무작위 · 새 덱(늘 그 자리), 내 덱은 둘째 줄부터 만든 차례로 열둘까지 (다 차면 덱을 지워야 한다고 알린다).
    //     무작위를 풀면 네 세력의 덱이 부채처럼 펴지고, 오른쪽에서 세력마다 쓸 덱을 고른다 (정해 두지 않으면 마지막으로 출전한 덱, 한번 고르면 그대로 남는다).
    //     무작위로 둔 판은 뽑힌 세력에서 골라 둔 덱으로 열린다
    {
      const fs = require('fs');
      const baseList = (id) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../data/decks/${id}.json`), 'utf8')).cards.filter((c) => c.count > 0).map((c) => [c.id, c.count]);
      // 세력마다 기본 덱과 한 장이 다른 덱: 커먼 하나를 한 장 빼고 다른 커먼을 한 장 더 (더 넣은 카드는 한 장 더 가졌다)
      const SWAP = { glass: ['glass_butterfly', 'glass_paladin'], steel: ['rivet_soldier', 'girder_shieldbearer'], silicon: ['chip_bug', 'drone_scout'], plastic: ['vinyl_doll', 'mannequin_knight'] };
      const alt = (id) => baseList(id).map(([c, n]) => [c, n + (c === SWAP[id][1] ? 1 : c === SWAP[id][0] ? -1 : 0)]);
      const extra = Object.fromEntries(Object.values(SWAP).map(([, add]) => [add, 1]));
      const seed = async (decks, more = {}) => {
        await pg.evaluate(([d, x, m]) => { localStorage.setItem('materials-collection', JSON.stringify({ rv: 2, rewards: ['catchup-1220'], silver: 500, extra: x, decks: d, ...m })); localStorage.removeItem('materials-save'); }, [decks, extra, more]);
        await pg.reload();
        await pg.waitForSelector('.home');
        await tap('[data-act="deck-room"]');
        await pg.waitForSelector('.deckroom');
        await pg.waitForTimeout(500);
      };
      const grid = () => pg.evaluate(() => {
        const t = [...document.querySelectorAll('.rd-grid > .rd-tile')];
        const all = document.querySelector('.rd-all').getBoundingClientRect();
        const out = document.querySelector('.rd-out').getBoundingClientRect();
        const box = t.map((e) => e.getBoundingClientRect());
        return {
          ids: t.map((e) => e.dataset.id ?? (e.classList.contains('rd-new') ? 'new' : '?')),
          rows: t.map((e) => e.offsetTop),
          cols: t.map((e) => e.offsetLeft),
          gap: t[1].offsetLeft - t[0].offsetLeft - t[0].offsetWidth,
          inside: box.every((q) => q.left >= all.left - 1 && q.right <= out.left && q.top >= 0 && q.bottom <= innerHeight),
          note: document.querySelector('.hm-note')?.textContent ?? '',
          hintOff: !!document.querySelector('.rd-hint.off'),
          tileW: t[0].offsetWidth,
          // 이름표에 다 들어가지 않은 이름
          cut: [...document.querySelectorAll('.rd-tile[data-id] .dk-plate')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent).join(),
          // 출전 덱의 테: 고른 것의 규칙대로 흰 테 (금빛이 아니다)
          ring: getComputedStyle(document.querySelector('.rd-tile.out .dk-card')).boxShadow,
          tray: !!document.querySelector('.tr-ov'),
          saved: JSON.parse(localStorage.getItem('materials-collection')).decks.length,
        };
      });
      const rowOf = (g) => { const tops = [...new Set(g.rows)].sort((a, b) => a - b); return g.rows.map((y) => tops.indexOf(y)); };
      // 가) 내 덱 열둘: 세 줄이 꽉 찬다. 새 덱은 여전히 첫 줄 끝에 있고, 누르면 만들지 않고 알린다
      const twelve = Array.from({ length: 12 }, (_, k) => { const f = ['steel', 'glass', 'steel', 'plastic', 'silicon', 'glass'][k % 6]; return { id: `${f}-x${k}`, base: f, name: k === 0 ? '다섯글자덱' : `내 덱 ${k + 1}`, cards: baseList(f) }; });
      await seed(twelve);
      let g = await grid();
      eq0(say, '열둘일 때 놓인 차례', g.ids, ['glass:', 'steel:', 'silicon:', 'plastic:', 'random', 'new', ...twelve.map((d) => `${d.base}:${d.id}`)]);
      eq0(say, '열둘일 때 줄', rowOf(g).join(''), '000000111111222222');
      if (g.cols[6] !== g.cols[0] || g.cols[12] !== g.cols[0] || g.cols[11] !== g.cols[5]) say(`내 덱의 칸이 첫 줄과 어긋난다 ${g.cols.join(' ')}`);
      if (g.gap < 20) say(`덱 사이가 좁다 (${g.gap})`);
      if (!g.inside) say('열둘일 때 덱이 제 자리(왼쪽, 화면 안)를 벗어난다');
      // 이름표에는 다섯 글자가 다 들어간다 (휴대폰 가로처럼 덱의 너비가 84 넘을 때. 좁은 화면에서는 네 글자)
      if (g.tileW >= 84 && g.cut) say(`이름표에 다섯 글자가 다 들어가지 않는다: ${g.cut} (덱 너비 ${g.tileW})`);
      if (!/rgb\(255, 255, 255\) 0px 0px 0px 4px/.test(g.ring) || /236, 212, 151/.test(g.ring)) say(`출전 덱의 테가 흰색이 아니다: ${g.ring}`);
      await tap('.rd-tile.rd-new');
      await pg.waitForTimeout(300);
      g = await grid();
      if (!/12개까지.*지워야/.test(g.note) || g.tray || g.saved !== 12 || !g.hintOff) say(`가득 찼을 때 새 덱: ${JSON.stringify([g.note, g.tray, g.saved, g.hintOff])}`);
      await tap('.rd-tile[data-id="glass:"]');
      await pg.waitForTimeout(300);
      if ((await grid()).note) say('다른 것을 눌렀는데 알림이 남아 있다');
      await tap('[data-act="deck-new"]');
      await pg.waitForTimeout(300);
      g = await grid();
      if (!/12개까지.*지워야/.test(g.note) || g.tray || g.saved !== 12) say(`가득 찼을 때 '이 덱으로 새 덱 만들기': ${JSON.stringify([g.note, g.tray, g.saved])}`);
      // 나) 내 덱 다섯 (세력마다 기본 덱과 한 장이 다른 덱, 강철은 둘). 강철은 S2로 마지막에 출전했다
      const five = [['steel', 'S1', true], ['glass', 'G1', true], ['steel', 'S2', false], ['silicon', 'I1', true], ['plastic', 'P1', true]].map(([f, name, changed], k) => ({ id: `${f}-y${k}`, base: f, name, cards: changed ? alt(f) : baseList(f) }));
      const idOf = (name) => five.find((d) => d.name === name).id;
      await seed(five, { active: { steel: idOf('S2') } });
      g = await grid();
      eq0(say, '다섯일 때 놓인 차례와 줄', [g.ids, rowOf(g).join('')], [['glass:', 'steel:', 'silicon:', 'plastic:', 'random', 'new', ...five.map((d) => `${d.base}:${d.id}`)], '00000011111']);
      if (!g.inside) say('다섯일 때 덱이 제 자리를 벗어난다');
      await tap('.rd-tile[data-id="random"]');
      await pg.waitForTimeout(700);
      const pick = () => pg.evaluate(() => {
        const ang = (e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.round(Math.atan2(m.b, m.a) * 1800 / Math.PI) / 10; };
        const backs = [...document.querySelectorAll('.rd-tile.out .dk-back')];
        const menu = document.querySelector('.rd-menu');
        const mb = menu?.getBoundingClientRect();
        const c = JSON.parse(localStorage.getItem('materials-collection'));
        return {
          out: document.querySelector('.rd-tile.out')?.dataset.id,
          fan: backs.map(ang),
          art: new Set(backs.map((e) => getComputedStyle(e).backgroundImage)).size,
          shown: backs.every((e) => e.classList.contains('has') && getComputedStyle(e, '::after').opacity === '0'),
          sel: [...document.querySelectorAll('.rd-sel span')].map((e) => e.textContent),
          selH: Math.min(...[...document.querySelectorAll('.rd-sel')].map((e) => e.offsetHeight)),
          opts: [...document.querySelectorAll('.rd-menu .rd-opt')].map((e) => e.textContent + (e.classList.contains('on') ? '*' : '')),
          optH: Math.min(99, ...[...document.querySelectorAll('.rd-menu .rd-opt')].map((e) => e.offsetHeight)),
          menuIn: mb ? mb.top >= 0 && mb.bottom <= innerHeight && mb.right <= innerWidth : null,
          rnd: c.rnd ?? {},
          active: c.active ?? {},
        };
      });
      let k = await pick();
      // 무작위를 풀면 뒤의 카드 넷이 부채처럼: 왼쪽 바깥 < 왼쪽 안 < 0 < 오른쪽 안 < 오른쪽 바깥 (b1 · b3 · b4 · b2), 넷의 그림이 서로 다르다
      if (k.out !== 'random' || k.fan.length !== 4 || !(k.fan[0] < k.fan[2] && k.fan[2] < 0 && 0 < k.fan[3] && k.fan[3] < k.fan[1]) || k.art !== 4 || !k.shown) say(`무작위의 풀린 모습: ${JSON.stringify([k.out, k.fan, k.art, k.shown])}`);
      // 정해 둔 적이 없으면 마지막으로 출전한 덱 (강철은 S2), 없으면 기본 덱
      eq0(say, '무작위의 덱 고르기 (처음)', [k.sel, k.opts, k.rnd], [['기본 덱', 'S2', '기본 덱', '기본 덱'], [], {}]);
      if (k.selH < 40) say(`덱을 고르는 상자가 낮다 (${k.selH})`);
      await tap('.rd-sel[data-id="steel"]');
      await pg.waitForTimeout(250);
      k = await pick();
      eq0(say, '강철의 덱 목록', [k.opts, k.menuIn], [['기본 덱', 'S1', 'S2*'], true]);
      if (k.optH < 40) say(`목록의 줄이 낮다 (${k.optH})`);
      await tap(`.rd-opt[data-id="steel:${idOf('S1')}"]`);
      await pg.waitForTimeout(250);
      k = await pick();
      eq0(say, '강철을 S1로 고른 뒤', [k.sel, k.opts, k.rnd], [['기본 덱', 'S1', '기본 덱', '기본 덱'], [], { steel: idOf('S1') }]);
      // 목록은 상자를 다시 누르거나 다른 곳(아무것도 없는 곳)을 누르면 접힌다. 아래쪽 세력의 목록도 화면 안에 펼쳐진다
      for (const f of ['glass', 'silicon', 'plastic']) {
        await tap(`.rd-sel[data-id="${f}"]`);
        await pg.waitForTimeout(250);
        k = await pick();
        if (k.opts.length !== 2 || !k.menuIn) say(`${f}의 덱 목록: ${JSON.stringify([k.opts, k.menuIn])}`);
        if (f === 'glass') {
          await tap(`.rd-sel[data-id="${f}"]`);
          await pg.waitForTimeout(200);
          if ((await pick()).opts.length) say('상자를 다시 눌렀는데 목록이 접히지 않는다');
          await tap(`.rd-sel[data-id="${f}"]`);
          await pg.waitForTimeout(200);
          await tap('.rm-h');
          await pg.waitForTimeout(200);
          if ((await pick()).opts.length) say('다른 곳을 눌렀는데 목록이 접히지 않는다');
          await tap(`.rd-sel[data-id="${f}"]`);
          await pg.waitForTimeout(200);
        }
        await tap(`.rd-opt[data-id="${f}:${five.find((d) => d.base === f).id}"]`);
        await pg.waitForTimeout(250);
      }
      k = await pick();
      eq0(say, '네 세력을 모두 고른 뒤', [k.sel, k.rnd], [['G1', 'S1', 'I1', 'P1'], { steel: idOf('S1'), glass: idOf('G1'), silicon: idOf('I1'), plastic: idOf('P1') }]);
      // 한번 고르면 출전 덱을 바꿔도 그대로다 (강철 기본 덱으로 출전했다가 다시 무작위)
      await tap('.rd-tile[data-id="steel:"]');
      await pg.waitForTimeout(400);
      await tap('.rd-tile[data-id="random"]');
      await pg.waitForTimeout(500);
      k = await pick();
      eq0(say, '출전 덱을 바꿨다 돌아온 뒤', [k.sel, k.active.steel ?? ''], [['G1', 'S1', 'I1', 'P1'], '']);
      // 다시 열어도 남아 있다
      await pg.reload();
      await pg.waitForSelector('.home');
      await tap('[data-act="deck-room"]');
      await pg.waitForSelector('.deckroom');
      await pg.waitForTimeout(400);
      k = await pick();
      eq0(say, '다시 연 뒤', [k.out, k.sel], ['random', ['G1', 'S1', 'I1', 'P1']]);
      // 무작위로 둔 판: 뽑힌 세력에서 골라 둔 덱(기본 덱과 한 장 다르다)으로 열린다
      await tap('[data-act="home"]');
      await pg.waitForSelector('.home');
      await tap('[data-act="play"]');
      await pg.waitForTimeout(300);
      await tap('[data-act="play-go"]');
      // 주사위 창을 넘기고 첫 턴이 열려야 판이 저장된다
      await pg.waitForSelector('[data-act="dice-go"]:not([disabled])', { timeout: 20000 }).catch(() => say('주사위 창이 뜨지 않았다'));
      await tap('[data-act="dice-go"]');
      await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 90000 }).catch(() => say('첫 턴이 열리지 않았다'));
      let me = null;
      for (let n = 0; n < 40 && !me; n++) {
        await pg.waitForTimeout(250);
        me = await pg.evaluate(() => { const p = JSON.parse(localStorage.getItem('materials-save') ?? '{}').state?.players?.[0]; return p ? { deck: p.deckId, list: p.list ?? null } : null; });
      }
      const norm = (l) => JSON.stringify([...(l ?? [])].filter(([, n]) => n > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
      if (!me) say('무작위로 둔 판이 열리지 않았다');
      else if (!SWAP[me.deck] || norm(me.list) !== norm(alt(me.deck))) say(`무작위로 둔 판이 골라 둔 덱으로 열리지 않았다 (${me.deck}, ${me.list ? '다른 목록' : '기본 덱'})`);
    }
    await ctx.close();
  };
  await Promise.all([run('844', null), run('667', { width: 667, height: 320 }), run('1024', { width: 1024, height: 700 })]);
  await b.close();
  if (bad.length) {
    console.log('문제\n - ' + bad.join('\n - '));
    process.exit(1);
  }
  console.log('덱 틀 이상 없음');
})();
