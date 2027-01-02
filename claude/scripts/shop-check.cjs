// 재료 상점 점검 (2027-01-02, client/shop.ts). 쓰는 법: npm run build && npm run shop-check
//  1) 첫 화면의 재료 상점을 누르면 상점 화면이 열린다. 칸은 다섯(유리 · 강철 · 실리콘 · 플라스틱 · 중립), 처음에는 출전 덱의 세력
//  2) 칸마다 진열된 카드: 커먼 · 언커먼 · 레어. 유니크는 없다 (레어 셋으로 만든다). 등급이 높은 것부터, 아직 열리지 않은 시즌의 카드는 맨 뒤에.
//     값은 등급대로 (커먼 10 · 언커먼 60 · 레어 300, 중립은 언커먼 100 · 레어 400). 값표에는 값만 적는다 (가진 장 수는 크게 보는 창에). '다 가짐'이라는 말은 어디에도 없다.
//     칸을 고르는 쪽지에는 세력의 도상이 있다
//  3) 생김새: 한 줄에 여덟 장, 서로 겹치지 않는다. 칸마다 스무 장 안팎이라 진열장을 위아래로 밀어 본다 (셋째 줄의 머리가 보인다).
//     칸을 바꿔도 진열장의 높이가 그대로다. 가리는 것 없이 눌린다
//  4) 사기: 카드를 누르면 크게 보는 창에 가진 장 수와 값, 「사기」. 사면 창이 닫히고 지갑의 은화가 내려가며(날아가는 동안은 옛 수)
//     카드가 내 것이 된다. 덱에 넣을 수 있는 장 수를 넘겨도 살 수 있다 (남는 카드는 가속기의 재료). 은화가 모자라면 값이 붉고
//     단추 대신 모자란 만큼을 알린다
//  5) 시즌의 카드는 그 시나리오를 완료하면 열린다. 기본 덱에 없던 카드를 사면 덱 틀의 선반에 새 카드로 놓인다
//  6) 움직임을 줄인 기기에서도 산다 (은화는 바로 내려간다)
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
(async () => {
  const b = await chromium.launch();
  const bad = [];
  const run = async (name, view, calm, store, fn) => {
    const ctx = await b.newContext({ viewport: view, deviceScaleFactor: 1, hasTouch: true, reducedMotion: calm ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    const say = (m) => bad.push(`${name}: ${m}`);
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    await pg.goto(URL);
    await pg.waitForSelector('.home');
    await pg.evaluate((s) => localStorage.setItem('materials-collection', JSON.stringify(s)), store);
    await pg.reload();
    await pg.waitForSelector('.home');
    const tap = async (sel) => {
      const ok = await pg.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
      if (!ok) say(`${sel}이 없다`);
      await pg.waitForTimeout(320);
    };
    const shelf = () => pg.evaluate(() => [...document.querySelectorAll('#board .sp-item')].map((e) => ({ id: e.dataset.id, state: ['open', 'locked'].find((s) => e.classList.contains(`s-${s}`)), poor: e.classList.contains('poor'), tag: e.querySelector('.sp-tag').textContent.trim(), price: e.querySelector('.sp-tag .money')?.textContent ?? '', rarity: [...e.classList].find((c) => c.startsWith('r-')).slice(2) })));
    const eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) say(`${what}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`); };
    try {
      await tap('.home [data-act="shop"]');
      await pg.waitForSelector('#board > .shop', { timeout: 5000 });
      await pg.waitForTimeout(400);
      await fn(pg, { say, tap, shelf, eq });
    } catch (e) {
      say(e.message.split('\n')[0]);
    }
    await ctx.close();
  };
  const PRICE = { C: 10, UC: 60, R: 300 };
  const fresh = { rv: 2, rewards: ['catchup-1220'], silver: 230, essence: 0 };

  await Promise.all([
    // 1) 2) 3) 진열과 생김새, 세 가지 화면에서
    ...[
      ['아이폰 가로', { width: 844, height: 390 }],
      ['16:9', { width: 667, height: 375 }],
      ['태블릿', { width: 1024, height: 768 }],
    ].map(([name, view]) =>
      run(name, view, false, fresh, async (pg, { say, tap, shelf, eq }) => {
        const head = await pg.evaluate(() => ({ title: document.querySelector('.sp-h')?.textContent, tabs: [...document.querySelectorAll('.sp-tab')].map((e) => e.textContent.trim()).join(' '), on: document.querySelector('.sp-tab[aria-pressed="true"]')?.dataset.id, purse: document.querySelector('#board .shop [data-purse="silver"]')?.textContent, back: !!document.querySelector('#board .shop > [data-act="home"]') }));
        eq('머리글과 칸', head, { title: '재료 상점', tabs: '유리 강철 실리콘 플라스틱 중립', on: 'glass', purse: '230', back: true });
        // 쪽지마다 세력의 도상: 다섯이 서로 다르게 생겼고, 이름의 글자 높이와 비슷하다
        const emb = await pg.evaluate(() => { const k = document.getElementById('table').getBoundingClientRect().height / (parseFloat(getComputedStyle(document.getElementById('table')).height) || 540); return [...document.querySelectorAll('.sp-tab')].map((t) => { const e = t.querySelector('svg.emb'); return e ? [e.innerHTML.length, Math.round(e.getBoundingClientRect().height / k), Math.round(e.getBoundingClientRect().width / k)] : null; }); });
        if (emb.some((e) => !e) || new Set(emb.map((e) => e[0])).size !== 5 || emb.some((e) => e[1] < 14 || e[1] > 22 || e[2] < 12 || e[2] > 30)) say(`쪽지의 도상 ${JSON.stringify(emb)}`);
        if (await pg.evaluate(() => [...document.querySelectorAll('#board .sp-tag')].some((e) => /장/.test(e.textContent)))) say('값표에 가진 장 수가 적혀 있다');
        // [살 수 있는 것, 잠긴 것]. 가진 장 수는 기본 덱의 장 수
        const want = { glass: [16, 3], steel: [17, 3], silicon: [18, 3], plastic: [17, 3], neutral: [0, 2] };
        if (await pg.evaluate(() => document.getElementById('board').textContent.includes('다 가짐'))) say("'다 가짐'이라는 말이 남아 있다");
        let caseH = 0;
        for (const [tab, [open, locked]] of Object.entries(want)) {
          await tap(`.sp-tab[data-id="${tab}"]`);
          const items = await shelf();
          const n = (s) => items.filter((x) => x.state === s).length;
          eq(`${tab} 칸의 진열`, [n('open'), n('locked')], [open, locked]);
          // 차례: 살 수 있는 것, 잠긴 것. 그 안에서는 등급이 높은 것부터
          const order = items.map((x) => ['open', 'locked'].indexOf(x.state));
          if (order.some((v, i) => i && v < order[i - 1])) say(`${tab} 칸의 차례가 어긋난다 ${order.join('')}`);
          const rk = { R: 0, UC: 1, C: 2 };
          const ranks = items.filter((x) => x.state === 'open').map((x) => rk[x.rarity]);
          if (ranks.some((v, i) => i && v < ranks[i - 1])) say(`${tab} 칸의 등급 차례가 어긋난다`);
          for (const x of items) {
            if (!(x.rarity in PRICE)) say(`${x.id}: 팔지 않는 등급(${x.rarity})이 진열돼 있다`);
            if (x.state === 'locked') { if (!/^시즌 1$/.test(x.tag)) say(`${x.id}: 잠긴 카드의 값표 '${x.tag}'`); continue; }
            if (x.tag !== String(PRICE[x.rarity])) say(`${x.id}: 값표 '${x.tag}' (기대 ${PRICE[x.rarity]}: 값만)`);
            if (x.id === 'glass_cathedral') say('유니크가 진열돼 있다');
            if (x.poor !== PRICE[x.rarity] > 230) say(`${x.id}: 은화가 ${x.poor ? '모자라다고' : '넉넉하다고'} 되어 있다`);
          }
          // 3) 생김새
          const g = await pg.evaluate(() => {
            const t = document.getElementById('table').getBoundingClientRect();
            const k = t.height / (parseFloat(getComputedStyle(document.getElementById('table')).height) || 540);
            const box = (e) => e.getBoundingClientRect();
            const its = [...document.querySelectorAll('#board .sp-item')];
            const hit = (a, b) => !(box(a).right <= box(b).left + 0.5 || box(b).right <= box(a).left + 0.5 || box(a).bottom <= box(b).top + 0.5 || box(b).bottom <= box(a).top + 0.5);
            const out = [...document.querySelectorAll('#board .sp-tab, #board .sp-case, #board .sp-hint')].filter((e) => { const q = box(e); return q.left < t.left - 1 || q.right > t.right + 1 || q.top < t.top - 1 || q.bottom > t.bottom + 1; }).map((e) => e.className);
            const cs = document.querySelector('#board .sp-case');
            const cb = box(cs);
            const top = its.length ? box(its[0]).top : 0;
            const card = its.length ? box(its[0].querySelector('.hcard')) : null;
            const slot = its.length ? box(its[0].querySelector('.sp-card')) : null;
            // 가리는 것 없이 눌리는가: 카드, 칸 쪽지, 첫 화면 단추
            const blocked = ['#board .sp-item', '#board .sp-tab:not([aria-pressed="true"])', '#board .shop > [data-act="home"]', '#board .shop > .menubtn'].filter((q) => { const e = document.querySelector(q); if (!e) return false; const r = box(e); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !at || !(e === at || e.contains(at)); });
            return {
              out: out.join(),
              clash: its.some((a, i) => its.slice(i + 1).some((x) => hit(a, x))),
              perRow: its.filter((e) => Math.abs(box(e).top - top) < 1).length,
              caseH: Math.round(cb.height / k),
              // 밀어 보기: 두 줄은 온전히 보이고 셋째 줄은 머리만 보인다. 끝까지 밀면 마지막 카드의 값표까지 보인다
              rows: new Set(its.map((e) => Math.round(box(e).top))).size,
              twoFull: its.length <= 8 || box(its[8].querySelector('.sp-tag')).bottom <= cb.bottom + 0.5,
              peek: its.length > 16 ? Math.round((cb.bottom - box(its[16]).top) / k) : -1,
              reach: (() => { cs.scrollTop = cs.scrollHeight; const last = its[its.length - 1]; const ok = !last || box(last.querySelector('.sp-tag')).bottom <= box(cs).bottom + 0.5; cs.scrollTop = 0; return ok; })(),
              cw: slot ? Math.round(slot.width / k) : 0,
              fits: card && slot ? Math.abs(card.width - slot.width) < 1.5 && Math.abs(card.height - slot.height) < 1.5 : true,
              tabH: Math.round(Math.min(...[...document.querySelectorAll('.sp-tab')].map((e) => box(e).height)) / k),
              gapTop: Math.round((box(document.querySelector('.sp-tabs')).top - box(document.querySelector('.sp-h')).bottom) / k),
              hintGap: Math.round((box(document.querySelector('.sp-hint')).top - box(document.querySelector('.sp-case')).bottom) / k),
              blocked: blocked.join(),
            };
          });
          if (g.out) say(`${tab} 칸: 화면 밖으로 나간 것 ${g.out}`);
          if (g.clash) say(`${tab} 칸: 카드끼리 겹친다`);
          if (open + locked >= 8 && g.perRow !== 8) say(`${tab} 칸: 한 줄에 ${g.perRow}장 (기대 8)`);
          if (g.cw < 60 || g.cw > 92) say(`${tab} 칸: 카드 너비 ${g.cw}`);
          if (!g.twoFull) say(`${tab} 칸: 둘째 줄이 다 보이지 않는다`);
          if (g.rows >= 3 && (g.peek < 24 || g.peek > 70)) say(`${tab} 칸: 셋째 줄의 머리가 ${g.peek}만큼 보인다 (기대 36 안팎)`);
          if (!g.reach) say(`${tab} 칸: 끝까지 밀어도 마지막 카드가 다 보이지 않는다`);
          if (!g.fits) say(`${tab} 칸: 카드 그림이 제 자리의 크기와 다르다`);
          if (g.tabH < 36) say(`칸 쪽지가 낮다 (${g.tabH})`);
          if (g.hintGap < 10) say(`진열장과 안내 줄 사이가 좁다 (${g.hintGap})`);
          if (g.blocked) say(`${tab} 칸: 가려져 눌리지 않는 것 ${g.blocked}`);
          if (caseH && g.caseH !== caseH) say(`${tab} 칸에서 진열장의 높이가 달라진다 (${caseH} → ${g.caseH})`);
          caseH = g.caseH;
        }
      }),
    ),
    // 4) 사기
    run('사기', { width: 844, height: 390 }, false, fresh, async (pg, { say, tap, shelf, eq }) => {
      const store = () => pg.evaluate(() => { const c = JSON.parse(localStorage.getItem('materials-collection')); return { silver: c.silver, spent: c.spentSilver ?? 0, extra: c.extra ?? {} }; });
      const sheet = () => pg.evaluate(() => { const s = document.querySelector('#ov .sheet'); return s ? { title: s.getAttribute('aria-label'), deal: s.querySelector('.sp-deal')?.textContent.replace(/\s+/g, ' ').trim() ?? '', why: s.querySelector('.sp-why')?.textContent ?? '', buy: !!s.querySelector('[data-act="shop-buy"]') } : null; });
      const purse = () => pg.evaluate(() => Number(document.querySelector('#board .shop [data-purse="silver"]').textContent));
      // 언커먼 한 장 (프리즘 사제: 기본 덱에 2장)
      await tap('.sp-item[data-id="prism_priest"]');
      eq('크게 보는 창', await sheet(), { title: '프리즘 사제', deal: '가진 장 수 2 값 60', why: '', buy: true });
      await pg.evaluate(() => document.querySelector('[data-act="shop-buy"]').click());
      await pg.waitForTimeout(120);
      if (await sheet()) say('산 뒤에 창이 닫히지 않았다');
      const mid = await purse();
      if (mid <= 170) say(`은화가 날아가기도 전에 지갑이 다 내려갔다 (${mid})`);
      await pg.waitForTimeout(1900);
      eq('산 뒤의 지갑', [await purse(), await store()], [170, { silver: 170, spent: 60, extra: { prism_priest: 1 } }]);
      let after = (await shelf()).find((x) => x.id === 'prism_priest');
      eq('산 뒤의 값표', [after.state, after.tag], ['open', '60']);
      const note = await pg.evaluate(() => document.querySelector('.sp-hint.note')?.textContent ?? '');
      if (!note.includes('프리즘 사제') || !note.includes('샀습니다')) say(`산 것을 알리는 줄: ${note}`);
      // 덱에 넣을 수 있는 장 수(언커먼 3장)를 채웠어도 또 살 수 있다: 남는 카드는 가속기의 재료
      await tap('.sp-item[data-id="prism_priest"]');
      eq('석 장을 가진 카드의 창', await sheet(), { title: '프리즘 사제', deal: '가진 장 수 3 값 60', why: '', buy: true });
      await tap('[data-act="shop-buy"]');
      await pg.waitForTimeout(1900);
      after = (await shelf()).find((x) => x.id === 'prism_priest');
      eq('넉 장째를 산 뒤', [await store(), after.tag], [{ silver: 110, spent: 120, extra: { prism_priest: 2 } }, '60']);
      await tap('.sp-item[data-id="prism_priest"]');
      eq('넉 장을 가진 카드의 창', (await sheet()).deal, '가진 장 수 4 값 60');
      await tap('#ov .xclose');
      if (await pg.evaluate(() => document.getElementById('table').textContent.includes('다 가짐'))) say("'다 가짐'이라는 말이 남아 있다");
      // 은화가 모자라다 (레어 300): 값이 붉고, 창에는 단추 대신 모자란 만큼
      const now = await shelf();
      if (now.some((x) => x.state === 'open' && x.poor !== (x.rarity === 'R'))) say('은화가 모자란 카드만 값이 붉어야 한다');
      await tap('.sp-item[data-id="observatory"]');
      eq('은화가 모자란 카드의 창', await sheet(), { title: '전망대', deal: '가진 장 수 1 값 300', why: '은화가 190 모자랍니다.', buy: false });
      await tap('#ov .xclose');
      // 커먼도 판다 (10). 셋째 줄에 있어 진열장을 밀어야 보인다: 산 뒤에도 밀어 둔 자리가 그대로다
      await pg.evaluate(() => { const c = document.querySelector('#board .sp-case'); c.scrollTop = c.scrollHeight; });
      const down = await pg.evaluate(() => document.querySelector('#board .sp-case').scrollTop);
      if (!(down > 20)) say(`진열장이 밀리지 않는다 (${down})`);
      await tap('.sp-item[data-id="glass_paladin"]');
      eq('커먼의 창', await sheet(), { title: '스테인드글라스 성기사', deal: '가진 장 수 2 값 10', why: '', buy: true });
      await tap('[data-act="shop-buy"]');
      await pg.waitForTimeout(1900);
      eq('커먼을 산 뒤', [(await store()).silver, (await store()).extra.glass_paladin, Math.abs((await pg.evaluate(() => document.querySelector('#board .sp-case').scrollTop)) - down) < 2], [100, 1, true]);
      // 잠긴 카드
      await tap('.sp-item[data-id="star_gatherer"]');
      eq('잠긴 카드의 창', await sheet(), { title: '별빛 수집가', deal: '가진 장 수 0', why: '시즌 1의 시나리오를 완료하면 살 수 있습니다.', buy: false });
      await tap('#ov .xclose');
      // 첫 화면으로 돌아간다
      await tap('#board .shop > [data-act="home"]');
      if (!(await pg.$('#board .home'))) say('첫 화면으로 돌아가지 않았다');
    }),
    // 5) 시즌을 완료하면 시즌의 카드가 열린다. 기본 덱에 없던 카드를 사면 덱 틀의 선반에 새 카드로 놓인다
    run('시즌 1 완료', { width: 844, height: 390 }, false, { rv: 2, rewards: ['catchup-1220', ...Array.from({ length: 9 }, (_, i) => `sc1-${i + 1}`)], silver: 1000 }, async (pg, { say, tap, shelf, eq }) => {
      const glass = await shelf();
      eq('유리 칸 (시즌 완료)', [glass.filter((x) => x.state === 'open').length, glass.filter((x) => x.state === 'locked').length, glass.find((x) => x.id === 'star_gatherer')?.tag], [19, 0, '300']);
      await tap('.sp-tab[data-id="neutral"]');
      eq('중립 칸 (시즌 완료)', (await shelf()).map((x) => [x.id, x.state, x.tag]), [['shooting_star', 'open', '400'], ['star_shard', 'open', '100']]);
      await tap('.sp-item[data-id="shooting_star"]');
      await tap('[data-act="shop-buy"]');
      await pg.waitForTimeout(1900);
      eq('별똥별을 산 뒤', await pg.evaluate(() => { const c = JSON.parse(localStorage.getItem('materials-collection')); return [c.silver, c.extra.shooting_star]; }), [600, 1]);
      // 덱 틀의 선반에 새 카드로
      await tap('#board .shop > [data-act="home"]');
      await tap('[data-act="deck-room"]');
      await tap('.rd-tile.rd-new');
      await pg.waitForSelector('.tr-ov', { timeout: 5000 });
      const onShelf = await pg.evaluate(() => { const e = document.querySelector('.tr-shelf .tc[data-id="shooting_star"]'); return e ? { here: true, fresh: /New/.test(e.closest('.tr-ht')?.textContent ?? '') } : { here: false, fresh: false }; });
      if (!onShelf.here) say('산 카드가 덱 틀의 선반에 없다');
      else if (!onShelf.fresh) say('산 카드에 새 카드 딱지가 없다');
    }),
    // 6) 움직임을 줄인 기기
    run('움직임 줄이기', { width: 844, height: 390 }, true, fresh, async (pg, { say, tap, eq }) => {
      await tap('.sp-item[data-id="mirror_shieldbearer"]');
      await tap('[data-act="shop-buy"]');
      eq('움직임을 줄인 기기에서 산 뒤', await pg.evaluate(() => [Number(document.querySelector('#board .shop [data-purse="silver"]').textContent), JSON.parse(localStorage.getItem('materials-collection')).extra?.mirror_shieldbearer, !!document.querySelector('#ov .sheet')]), [170, 1, false]);
    }),
  ]);
  await b.close();
  if (bad.length) {
    console.log('문제\n - ' + bad.join('\n - '));
    process.exit(1);
  }
  console.log('재료 상점 이상 없음');
})();
