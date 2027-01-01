// 덱 틀 점검 (2027-01-01): npm run tray-check   (먼저 npm run build)
//  1) 새 덱을 만들면 덱 틀이 열린다: 34칸이 차 있고, 선반에는 가졌지만 넣지 않은 카드만 있다 (사는 카드는 없다)
//  2) 꽉 찬 틀에서 선반의 카드를 누르면 들어가지 않고 까닭을 적는다
//  3) 틀의 카드를 누르면 선반으로 빠지고(빈 칸이 하나 생기고 저장 못 함. 빈 칸의 수는 글로 적지 않는다), 선반의 카드를 누르면 빈 칸으로 올라간다
//  4) 등급 제한을 넘는 장은 들어가지 않는다
//  5) 길게 누르면 카드를 크게 보고, 돌아오면 틀이 그대로다 (길게 누른 것은 옮기지 않는다)
//  6) 이름을 고치고 저장하면 내 덱에 남는다. 새 덱을 만들다 취소하면 덱이 남지 않는다
//  7) 틀과 선반, 단추가 화면 안에 있고 카드는 손가락으로 누를 만큼 크다
//  8) 새 카드(기본 덱에 없던 것을 얻었다)에는 선반에서 'New' 딱지가 붙는다. 한 번 누르면 그 카드의 딱지가 사라지고, 덱 틀을 닫으면 남은 딱지도 모두 사라진다
//  9) 틀은 비용 차례이고 건축은 비용과 상관없이 맨 뒤에 모인다 ('건축' 쪽지 하나)
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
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
    await pg.evaluate(() => localStorage.setItem('materials-collection', JSON.stringify({ rv: 2, rewards: ['catchup-1220'], silver: 500, extra: { star_gatherer: 1, glass_owl: 2, shooting_star: 1, lens_archer: 1 } })));
    await pg.reload();
    await pg.waitForSelector('.home');
    await tap('[data-act="deck-room"]');
    await pg.waitForSelector('.deckroom');
    await tap('[data-act="deck-view"][data-id="glass"]');
    await pg.waitForSelector('#ov .sheet.deckview');
    await tap('#ov [data-act="deck-new"]');
    await pg.waitForSelector('.tr-ov');
    await pg.waitForTimeout(500);
    const st = () => pg.evaluate(() => ({ tray: document.querySelectorAll('.tray .tc').length, holes: document.querySelectorAll('.tr-slot.empty').length, shelf: [...document.querySelectorAll('.tr-shelf .tc')].map((e) => e.dataset.id).join(), capt: document.querySelector('.tr-capt')?.innerText.replace(/\s+/g, ' ') ?? '', why: document.querySelector('.tr-why')?.textContent ?? '', powText: document.querySelector('.tr-pow')?.textContent ?? '', save: !document.querySelector('[data-act="deck-save"]')?.disabled, pow: Number(document.querySelector('.tr-dial')?.dataset.pow) }));
    const eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) say(`${what}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`); };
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
      for (const e of document.querySelectorAll('.tray, .tr-bar .btn, .tr-dial, .tr-pow, .tr-capt, .tr-shelf .tc')) {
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
    await tap('.tray .tc[data-id="glare"]');
    await pg.waitForTimeout(500);
    await tap('.tr-shelf .tc[data-id="lens_archer"]');
    await pg.waitForTimeout(400);
    s = await st();
    eq('등급 제한', [s.tray, s.holes], [33, 1]);
    if (!/언커먼은 덱에 3장까지/.test(s.capt)) say(`등급 제한의 안내가 없다: ${s.capt}`);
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
    await tap('[data-act="deck-save"]');
    await pg.waitForSelector('#ov .sheet.deckview');
    const decks = await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).decks.map((d) => [d.name, d.cards.reduce((a, x) => a + x[1], 0), (d.cards.find((x) => x[0] === 'star_gatherer') || [0, 0])[1], (d.cards.find((x) => x[0] === 'glass_owl') || [0, 0])[1]]));
    eq('저장한 덱', decks, [['별빛 덱', 34, 1, 1]]);
    await tap('#ov [data-act="deck-new"]');
    await pg.waitForSelector('.tr-ov');
    await tap('[data-act="deck-cancel"]');
    await pg.waitForSelector('#ov .sheet.deckview');
    eq('취소한 뒤의 덱 수', await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).decks.length), 1);
    // 저장한 덱을 다시 고치다 취소하면 덱은 그대로 남는다
    await tap('#ov [data-act="deck-edit"]');
    await pg.waitForSelector('.tr-ov');
    // 8) 덱 틀을 한 번 닫았으니 눌러 보지 않은 별똥별의 딱지도 없다
    eq('닫았다 연 뒤의 새 카드 표시', await fresh(), '');
    await tap('.tray .tc[data-id="prism_dragon"]');
    await pg.waitForTimeout(400);
    await tap('[data-act="deck-cancel"]');
    await pg.waitForSelector('#ov .sheet.deckview');
    eq('고치다 취소', await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).decks.map((d) => d.cards.reduce((a, x) => a + x[1], 0))), [34]);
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
