// 시나리오 점검 (2027-01-01): npm run scenario-check   (먼저 npm run build)
//  1) 지도: 단계가 차례로 열린다 (깬 단계 · 도전할 단계 · 잠긴 단계). 잠긴 단계는 눌러도 열리지 않는다
//  2) 장면: 상대의 말, 새 카드, 빌린 카드(깬 단계의 레어 가운데 출전 덱의 세력과 중립)가 화면 안에 들어온다
//  3) 판: 무작위 보너스 카드가 없고, 빌린 카드 한 장을 손에 쥐고 시작한다. 덱을 섞어도 빌린 카드는 손에 남는다
//  4) 이어 하기: 판을 닫았다 열어도 그 단계로 이어진다. 이기면 단계가 깨지고 보상이 메시지함으로 온다
//  5) 1-1을 처음 깨면 이리스의 의뢰(새 카드를 넣은 내 덱 저장)가 온다. 받은 카드는 장 수대로 들어온다
//  6) 지도의 단계 자리는 그림의 길 위에 있다 (시안은 가 '밤의 지도와 대사 상자'로 굳혔다, 2027-01-01)
// 10) 맺는 장면: 마지막 단계를 처음 깨면 지도보다 먼저 열린다 (보스와 다른 인물들의 말, Play와 카드는 없다). 시즌을 다 깬 지도에서 다시 볼 수 있다
//  8) 움직임: 지도는 늘 움직인다 (천천히 도는 별과 반짝이는 별, 흐르는 성운, 골짜기를 따라 흘러가는 안개 조각들, 밝기 · 빠르기가 저마다 다르게
//     떨어지는 별(꼬리 달린 별은 멈춰 있지 않다), 아주 조금씩 흐르는 언덕의 결, 길을 따라가는 빛. 움직이는 것은 자리와 투명도뿐이다). 단계를 누르면 당겨 들어간 뒤 장면이 열린다. 장면에는 단계에 맞는 배경
//     (6 유성우, 9 별을 거두는 어둠)이 깔린다. 마지막 단계를 처음 깨고 돌아온 지도에서는 떨어지는 별이 그치고 별들이 떠오른다
//  9) 간격: 장면의 머리글과 그 아래 카드 사이가 12, 덩어리 사이가 20 (간격의 눈금, style.css --gap-*). 새 카드와 빌린 카드는 같은 크기이고 보상 줄은 없다
//  7) 장면의 대사: 인물들이 주고받는 말을 눌러 넘긴다. 상대 말고 다른 인물도 말하고, 마지막은 상대가 건네는 말. 말하는 이가 밝다
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
(async () => {
  const b = await chromium.launch();
  const bad = [];
  const play = async (name, stage, deck, want) => {
    const ctx = await b.newContext({ ...devices['iPhone 14 landscape'], deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    const say = (m) => bad.push(`${name}: ${m}`);
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    pg.on('console', (m) => /오류/.test(m.text()) && say(m.text().slice(0, 160)));
    const tap = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
    await pg.goto(URL);
    await pg.waitForSelector('.home');
    await pg.evaluate(([n, d]) => {
      localStorage.setItem('materials-collection', JSON.stringify({ rv: 2, rewards: ['catchup-1220', ...Array.from({ length: n - 1 }, (_, i) => `sc1-${i + 1}`)] }));
      localStorage.setItem('materials-save', JSON.stringify({ v: 3, myDeck: d }));
    }, [stage, deck]);
    await pg.reload();
    await pg.waitForSelector('.home');
    // 1) 지도
    await tap('[data-act="scenario"]');
    await pg.waitForSelector('.scmap');
    const nodes = await pg.evaluate(() => [...document.querySelectorAll('.mp-node')].map((e) => (e.classList.contains('done') ? 'd' : e.classList.contains('now') ? 'n' : e.classList.contains('locked') ? 'l' : '?')).join(''));
    const expect = 'd'.repeat(stage - 1) + 'n' + 'l'.repeat(9 - stage);
    if (nodes !== expect) say(`지도의 단계 상태 ${nodes} (기대 ${expect})`);
    // 단계의 자리가 그림과 같은 눈금 위에 있다: 얼굴들이 화면 안에 있고, 양 끝 단계 사이의 거리가 탁자 눈금 그대로다
    const geo = await pg.evaluate(() => {
      const t = document.getElementById('table').getBoundingClientRect();
      const k = t.height / (parseFloat(getComputedStyle(document.getElementById('table')).height) || 540);
      const ns = [...document.querySelectorAll('.mp-node')].map((e) => e.getBoundingClientRect());
      const art = document.querySelector('.mp-art').getBoundingClientRect();
      return { out: ns.filter((r) => r.left < t.left + 10 || r.left > t.right - 10 || r.top < t.top + 10 || r.top > t.bottom - 10).length, scale: art.height / k };
    });
    if (geo.out) say(`지도의 단계 ${geo.out}개가 화면 밖이다`);
    // 8) 지도의 움직임
    const sky = await pg.evaluate(() => {
      const q = (s) => document.querySelectorAll(`#board > .scmap ${s}`).length;
      // 늘 움직이는 것들이 무엇을 움직이는지: 자리와 투명도만 (길이 그어지는 것은 들어설 때 한 번)
      const props = new Set();
      let running = 0;
      for (const a of document.getAnimations()) {
        if (!a.effect?.target?.closest('#board > .scmap') || a.effect.getTiming().iterations !== Infinity) continue;
        if (a.playState === 'running') running++;
        for (const k of a.effect.getKeyframes()) for (const key of Object.keys(k)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(key)) props.add(key);
      }
      const wheel = document.querySelector('#board > .scmap .mp-wheel');
      const turn = () => getComputedStyle(wheel).transform;
      const slows = [...document.querySelectorAll('#board > .scmap .mp-sky .fx-fall.slow')];
      const val = (k) => slows.map((e) => parseFloat(e.style.getPropertyValue(k)));
      const grain = [...document.querySelectorAll('#board > .scmap .mp-grain')];
      return { still: q('.mp-sky .fx-fall.still'), speeds: Math.max(...val('--t')) / Math.min(...val('--t')), lights: Math.max(...val('--o')) - Math.min(...val('--o')), tilts: new Set(val('--a')).size, ways: new Set(slows.map((e) => e.className)).size, grain: grain.length, grainAt: grain.map((g) => getComputedStyle(g).transform).join('|'), fall: q('.mp-sky .fx-fall:not(.rise)'), slow: q('.mp-sky .fx-fall.slow'), tw: q('.mp-wheel .fx-tw'), stars: q('.mp-wheel .mp-stars'), neb: q('.mp-neb i'), mist: q('.mp-mist .mp-fog'), fogWide: Math.round(Math.max(...[...document.querySelectorAll('#board > .scmap .mp-fog')].map((e) => e.offsetWidth))), fogAt: [...document.querySelectorAll('#board > .scmap .mp-fog')].map((e) => new DOMMatrix(getComputedStyle(e).transform).e), glow: q('.fx-glow'), land: q('.mp-land'), running, props: [...props].sort().join(' '), wheel: turn(), draw: !!document.querySelector('.scmap.enter') };
    });
    if (sky.fall < 14 || sky.slow < 12 || sky.tw < 30 || sky.stars !== 2 || sky.neb < 3 || sky.mist < 24 || sky.glow !== 1 || sky.land !== 1 || sky.grain !== 4) say(`지도의 움직이는 조각이 모자라다 ${JSON.stringify(sky)}`);
    // 안개는 조각마다 작은 겹이다 (큰 띠 하나를 통째로 밀면 휴대폰에서 깜박인다)
    if (sky.fogWide > 400) say(`안개 조각이 너무 넓다 (${sky.fogWide})`);
    // 꼬리 달린 별은 멈춰 있지 않다 (멈춘 별은 어색하다)
    if (sky.still) say(`멈춰 있는 꼬리 달린 별이 ${sky.still}개 있다`);
    // 떨어지는 별은 저마다 다르다: 빠르기(가장 느린 것이 가장 빠른 것의 두 배 넘게), 밝기, 기울기, 내려오는 동안의 밝기
    if (sky.speeds < 2 || sky.lights < 0.5 || sky.tilts < 5 || sky.ways < 3) say(`떨어지는 별이 고르다 (빠르기 ${sky.speeds.toFixed(1)}배, 밝기 차 ${sky.lights.toFixed(2)}, 기울기 ${sky.tilts}가지, 밝기 변화 ${sky.ways}가지)`);
    if (sky.running < 50) say(`지도에서 늘 움직이는 것이 적다 (${sky.running})`);
    if (sky.props.split(' ').some((k) => !['offsetDistance', 'opacity', 'transform', 'translate'].includes(k))) say(`지도에서 자리와 투명도 말고 다른 것이 움직인다: ${sky.props}`);
    // 하늘이 정말 도는지: 조금 뒤에 다시 잰다
    await pg.waitForTimeout(700);
    if ((await pg.evaluate(() => getComputedStyle(document.querySelector('#board > .scmap .mp-wheel')).transform)) === sky.wheel) say('하늘이 돌지 않는다');
    // 안개가 눈에 보이게 흘러간다: 조각마다 0.7초에 3 넘게 (가까운 골짜기일수록 빠르다). 왼쪽 밖으로 나간 조각은 오른쪽에서 다시 들어온다
    const fogNow = await pg.evaluate(() => [...document.querySelectorAll('#board > .scmap .mp-fog')].map((e) => new DOMMatrix(getComputedStyle(e).transform).e));
    const fogMove = fogNow.map((x, i) => { const d = Math.abs(x - sky.fogAt[i]); return Math.min(d, 1740 - d); });
    if (fogMove.some((d) => d < 3)) say(`안개가 흐르지 않는다 (0.7초에 ${fogMove.map((d) => d.toFixed(1)).join(' · ')})`);
    if (fogNow.some((x, i) => x > sky.fogAt[i] + 1 && sky.fogAt[i] > -300)) say('안개가 오른쪽으로 간다');
    // 언덕의 결도 아주 조금씩 흐른다 (1초에 여덟 번 옮긴다)
    if ((await pg.evaluate(() => [...document.querySelectorAll('#board > .scmap .mp-grain')].map((g) => getComputedStyle(g).transform).join('|'))) === sky.grainAt) say('언덕의 결이 흐르지 않는다');
    if (!sky.draw) say('지도에 들어설 때 길이 그어지지 않는다');
    if (Math.abs(geo.scale - 720) > 2) say(`지도 그림의 눈금이 단계의 자리와 다르다 (그림 높이 ${geo.scale.toFixed(0)}, 기대 720)`);
    if (stage < 9) {
      await tap(`[data-act="sc-stage"][data-i="${stage + 1}"]`);
      await pg.waitForTimeout(200);
      if (await pg.evaluate(() => !!document.querySelector('.select.scene'))) say('잠긴 단계가 열렸다');
    }
    // 2) 장면
    await tap(`[data-act="sc-stage"][data-i="${stage}"]`);
    // 8) 누른 단계로 당겨 들어간 뒤 장면이 열린다
    if (!(await pg.evaluate(() => !!document.querySelector('.scmap.dive .mp-node.picked')))) say('단계를 눌러도 당겨 들어가지 않는다');
    await pg.waitForSelector('.select.scene');
    const fx = await pg.evaluate(() => ({ any: document.querySelectorAll('.sn-fx > *').length, shower: document.querySelectorAll('.sn-fx .fx-fall.shower').length, hole: !!document.querySelector('.sn-fx .fx-void .fx-hole'), orbs: document.querySelectorAll('.sn-fx .fx-orb').length }));
    if (!fx.any) say('장면의 배경에 움직이는 것이 없다');
    if (stage === 6 && fx.shower < 10) say(`6단계에 유성우가 없다 (${fx.shower})`);
    if (stage === 9 && (!fx.hole || fx.orbs < 10)) say(`9단계에 별을 거두는 어둠이 없다 ${JSON.stringify(fx)}`);
    await pg.waitForTimeout(600);
    const sc = await pg.evaluate(() => {
      const t = document.getElementById('table').getBoundingClientRect();
      const out = [];
      for (const e of document.querySelectorAll('.scene [data-fit], .scene .sn-card')) {
        const r = e.getBoundingClientRect();
        if (r.left < t.left - 1 || r.right > t.right + 1 || r.top < t.top - 1 || r.bottom > t.bottom + 1) out.push(e.className);
      }
      return { out, line: document.querySelector('.sn-line')?.getAttribute('aria-label') ?? '', lend: [...document.querySelectorAll('[data-act="sc-lend"]')].map((e) => e.dataset.id), on: document.querySelector('[data-act="sc-lend"].on')?.dataset.id ?? null, shows: document.querySelectorAll('[data-act="sc-zoom"]').length };
    });
    if (sc.out.length) say(`장면이 화면 밖으로 나갔다 ${sc.out.join(', ')}`);
    // 9) 간격의 눈금
    const gaps = await pg.evaluate(() => {
      const k = document.getElementById('table').getBoundingClientRect().height / (parseFloat(getComputedStyle(document.getElementById('table')).height) || 540);
      const r = (e) => e.getBoundingClientRect();
      const secs = [...document.querySelectorAll('.sn-sec')];
      const label = secs.map((s) => Math.round((r(s.querySelector('.sn-cards')).top - r(s.querySelector('h4')).bottom) / k));
      const kids = [...document.querySelector('.sn-side').children];
      const blocks = kids.slice(1).map((e, i) => Math.round((r(e).top - r(kids[i]).bottom) / k));
      const hit = (a, b) => a && b && !(r(a).right <= r(b).left || r(b).right <= r(a).left || r(a).bottom <= r(b).top || r(b).bottom <= r(a).top);
      // 작은 카드는 한 가지 크기 (새 카드와 빌린 카드가 같다), 장면에 보상 줄은 없다
      const sizes = [...new Set([...document.querySelectorAll('.sn-side .sn-card')].map((e) => Math.round(r(e).width / k)))];
      const cards = [...document.querySelectorAll('.sn-side .sn-card')];
      return { label, blocks, sizes, rew: !!document.querySelector('.sn-rew'), clash: cards.some((e) => hit(e, document.querySelector('.sn-deck')) || hit(e, document.querySelector('.sn-play'))) };
    });
    if (gaps.label.some((g) => g < 11 || g > 14)) say(`머리글과 카드 사이 ${gaps.label.join()} (기대 12)`);
    if (gaps.blocks.some((g) => g < 19 || g > 22)) say(`장면의 덩어리 사이 ${gaps.blocks.join()} (기대 20)`);
    if (gaps.clash) say("카드가 '내 덱' 글이나 Play와 겹친다");
    if (gaps.sizes.length > 1) say(`장면의 작은 카드 크기가 여럿이다 ${gaps.sizes.join()}`);
    if (gaps.rew) say('장면에 보상 줄이 있다');
    if (!sc.line) say('상대의 말이 없다');
    // 7) 대사를 눌러 넘긴다
    const talk = () => pg.evaluate(() => ({ who: document.querySelector('.sn-name')?.firstChild?.textContent ?? '', line: document.querySelector('.sn-line')?.getAttribute('aria-label') ?? '', step: document.querySelector('.sn-step')?.textContent ?? '', lit: document.querySelector('.sn-char.on')?.getAttribute('aria-label') ?? '', foe: document.querySelector('.sn-char:not(.sn-char2)')?.getAttribute('aria-label') ?? '', last: document.querySelector('.sn-talk')?.classList.contains('last') }));
    const heard = [await talk()];
    for (let k = 0; k < 8 && !heard[heard.length - 1].last; k++) {
      await tap('.sn-talk');
      await pg.waitForTimeout(120);
      heard.push(await talk());
    }
    const end = heard[heard.length - 1];
    if (heard.length < 3) say(`대사가 ${heard.length}줄뿐이다`);
    if (!end.last || end.step !== `${heard.length} / ${heard.length}`) say(`대사의 끝이 맞지 않는다: ${end.step}`);
    if (end.who !== end.foe) say(`마지막 말을 상대가 하지 않는다: ${end.who}`);
    if (!heard.some((h) => h.who !== end.foe)) say('상대 말고 말하는 인물이 없다');
    if (heard.some((h) => h.lit !== h.who)) say(`말하는 이가 밝지 않다: ${heard.map((h) => `${h.who}/${h.lit}`).join(' ')}`);
    if (new Set(heard.map((h) => h.line)).size !== heard.length) say('같은 말이 두 번 나온다');
    await tap('.sn-talk');
    await pg.waitForTimeout(120);
    if ((await talk()).line !== end.line) say('마지막 말에서 더 넘어갔다');
    // 장면이 대사의 끝에서도 화면 안에 있다
    const fit2 = await pg.evaluate(() => { const t = document.getElementById('table').getBoundingClientRect(); return [...document.querySelectorAll('.scene [data-fit]')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < t.left - 1 || r.right > t.right + 1 || r.top < t.top - 1 || r.bottom > t.bottom + 1; }).map((e) => e.className).join(); });
    if (fit2) say(`대사의 끝에서 화면 밖으로 나갔다 ${fit2}`);
    // 출전 덱이 무작위면 장면에 들어설 때 세력이 뽑힌다: 뽑힌 세력이 적히고, 그 세력과 중립의 카드를 빌릴 수 있다
    let rolled = '';
    if (deck === 'random') {
      const label = await pg.evaluate(() => document.querySelector('.sn-deck')?.textContent ?? '');
      const by = { 유리: ['glass', ['star_gatherer', 'shooting_star']], 강철: ['steel', ['meteoric_sword', 'shooting_star']], 실리콘: ['silicon', ['shooting_star']], 플라스틱: ['plastic', ['meteor_dino', 'shooting_star']] };
      const got = /^무작위로 뽑은 덱 · (유리|강철|실리콘|플라스틱)$/.exec(label);
      if (!got) say(`무작위로 뽑은 덱이 적히지 않았다: ${label}`);
      else {
        rolled = by[got[1]][0];
        want = { ...want, lend: by[got[1]][1] };
      }
    } else if ((await pg.evaluate(() => document.querySelector('.sn-deck')?.textContent ?? '')).startsWith('무작위')) say('무작위가 아닌데 무작위로 적혔다');
    if (sc.lend.join() !== want.lend.join()) say(`빌릴 수 있는 카드 ${sc.lend.join()} (기대 ${want.lend.join()})`);
    if ((sc.on ?? '') !== (want.lend[0] ?? '')) say(`고른 빌린 카드 ${sc.on}`);
    // 3) 판
    await tap('[data-act="sc-go"]');
    await pg.waitForSelector('[data-act="dice-go"]:not([disabled])', { timeout: 20000 });
    const dice = await pg.evaluate(() => [...document.querySelectorAll('.dice-msg')].map((e) => e.textContent.trim()).join(' / '));
    if (/보너스/.test(dice)) say(`보너스 카드가 있다: ${dice}`);
    if (want.lend[0] && !/빌린 카드/.test(dice)) say(`주사위 창에 빌린 카드 알림이 없다: ${dice}`);
    await tap('[data-act="dice-go"]');
    await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 90000 });
    await pg.waitForTimeout(900);
    const hand = () => pg.evaluate(() => [...document.querySelectorAll('#table .hcard[data-act="hand"]')].map((e) => e.dataset.def + (e.classList.contains('lent') ? '*' : '')));
    // 무작위로 뽑힌 세력 그대로 판이 열린다
    if (rolled) {
      const mine = await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-save')).state?.players[0]?.deckId);
      if (mine !== rolled) say(`뽑힌 세력은 ${rolled}인데 판은 ${mine}으로 열렸다`);
    }
    const state = () => pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('materials-save')); const p = s.state?.players[0]; return p ? { sc: s.sc, bonus: p.bonus, cards: p.hand.length + p.deck.length + p.discard.length + p.slots.filter(Boolean).length, lent: p.hand.filter((c) => c.lent).map((c) => c.defId) } : null; });
    const h1 = await hand();
    const lentIn = (h) => h.filter((x) => x.endsWith('*')).join();
    if (lentIn(h1) !== (want.lend[0] ? `${want.lend[0]}*` : '')) say(`손의 빌린 카드 ${lentIn(h1)}`);
    const s1 = await state();
    if (!s1 || s1.sc?.n !== stage) say(`저장본에 단계가 없다 ${JSON.stringify(s1?.sc)}`);
    if (s1?.bonus) say(`보너스 카드 ${s1.bonus}`);
    await tap('[data-act="shuffle"]');
    await pg.waitForTimeout(300);
    await tap('[data-act="shuffle-go"]');
    await pg.waitForTimeout(2600);
    const h2 = await hand();
    if (lentIn(h2) !== lentIn(h1)) say(`섞은 뒤 손의 빌린 카드 ${lentIn(h2)}`);
    if (h2.length !== 6 + (want.lend[0] ? 1 : 0)) say(`섞은 뒤 손 ${h2.length}장`);
    // 4) 이어 하기: 저장본을 이기는 판으로 고쳐 다시 연다
    await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 30000 });
    await pg.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('materials-save'));
      const st = s.state;
      let uid = 9000;
      const unit = (id, owner) => ({ fought: false, uid: uid++, defId: id, cardId: id, owner, dmg: 0, bonusHp: 30, bonusAtk: 20, bonusDef: 0, placedTurn: 0, ward: 0, endured: false, swallowed: 0, lostHeads: 0, stained: false, items: [], revealed: true, streak: 0, firstNext: false, returned: false, overclock: 0 });
      const me = st.players[0], op = st.players[1];
      me.slots = [unit('glass_tower_giant', 0), unit('glass_tower_giant', 0), null, null];
      op.slots = [null, null, null, null];
      op.hand = [];
      op.deck = op.deck.slice(0, 3);
      op.life = 1;
      me.life = 40;
      localStorage.setItem('materials-save', JSON.stringify(s));
    });
    await pg.reload();
    await pg.waitForSelector('[data-act="ready"]', { timeout: 30000 });
    for (let i = 0; i < 6; i++) {
      if (await pg.evaluate(() => !!document.querySelector('.sheet.over'))) break;
      await pg.waitForSelector('[data-act="ready"]:not([disabled]), .sheet.over', { timeout: 120000 });
      await tap('[data-act="ready"]');
      await pg.waitForTimeout(1500);
      await pg.waitForSelector('[data-act="ready"]:not([disabled]), .sheet.over', { timeout: 120000 });
    }
    await pg.waitForSelector('.sheet.over', { timeout: 30000 });
    await pg.waitForTimeout(2400);
    const over = await pg.evaluate(() => document.querySelector('.sheet.over').innerText.replace(/\s+/g, ' '));
    if (!/승리/.test(over) || !/메시지함/.test(over) || !/지도로/.test(over)) say(`결과 창 ${over}`);
    // 7) 이긴 뒤: 상대의 마지막 말에 이어 다른 인물이 한마디 한다. 결과 창은 화면 안에 있다
    const said = await pg.evaluate(() => { const t = document.getElementById('table').getBoundingClientRect(); const sh = document.querySelector('.sheet.over').getBoundingClientRect(); return { who: [...document.querySelectorAll('.sheet.over .sc-say b')].map((e) => e.textContent), fit: sh.top >= t.top - 1 && sh.bottom <= t.bottom + 1 }; });
    if (said.who.length < 2 || new Set(said.who).size < 2) say(`이긴 뒤의 말 ${said.who.join()}`);
    if (!said.fit) say('결과 창이 화면 밖으로 나갔다');
    const got = await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')).rewards.filter((x) => x.startsWith('sc')).length);
    if (got !== stage) say(`깬 단계 ${got}개 (기대 ${stage})`);
    await tap('[data-act="sc-list"]');
    // 10) 마지막 단계를 처음 깨면 지도보다 먼저 맺는 장면이 열린다: 보스와 다른 인물들이 말하고, 끝에서 지도로 간다
    if (stage === 9) {
      await pg.waitForSelector('.select.scene.ending');
      const told = [await talk()];
      for (let k = 0; k < 10 && !told[told.length - 1].last; k++) {
        await tap('.sn-talk');
        await pg.waitForTimeout(120);
        told.push(await talk());
      }
      if (told.length < 4 || new Set(told.map((h) => h.who)).size < 3) say(`맺는 장면의 말 ${told.map((h) => h.who).join()}`);
      if (await pg.evaluate(() => !!document.querySelector('.scene [data-act="sc-go"], .scene .sn-cards'))) say('맺는 장면에 Play나 카드가 있다');
      if (!(await pg.evaluate(() => document.querySelectorAll('.sn-fx .fx-fall.ascend').length >= 8))) say('맺는 장면에 하늘로 돌아가는 별이 없다');
      await tap('.scene [data-act="sc-list"]');
    }
    await pg.waitForSelector('.scmap');
    // 8) 마지막 단계를 처음 깨고 돌아온 지도: 떨어지는 별이 그치고 별들이 떠오른다
    if (stage === 9) {
      const end = await pg.evaluate(() => ({ calm: !!document.querySelector('.scmap.calm'), rise: document.querySelectorAll('.mp-sky .fx-fall.rise').length, fall: document.querySelectorAll('.mp-sky .fx-fall:not(.rise)').length, glow: document.querySelectorAll('.scmap .fx-glow').length, tw: document.querySelectorAll('.mp-wheel .fx-tw').length }));
      if (!end.calm || end.rise < 8 || end.fall || end.glow || end.tw < 40) say(`시즌을 다 깬 지도 ${JSON.stringify(end)}`);
      if (!(await pg.evaluate(() => !!document.querySelector('.scmap [data-act="sc-end"]')))) say('시즌을 다 깬 지도에 맺는 장면을 다시 보는 단추가 없다');
    }
    const after = await pg.evaluate(() => [...document.querySelectorAll('.mp-node')].map((e) => (e.classList.contains('done') ? 'd' : e.classList.contains('now') ? 'n' : 'l')).join(''));
    const expect2 = 'd'.repeat(stage) + (stage < 9 ? 'n' + 'l'.repeat(8 - stage) : '');
    if (after !== expect2) say(`깬 뒤 지도 ${after} (기대 ${expect2})`);
    // 5) 메시지와 보상
    await tap('[data-act="home"]');
    await pg.waitForSelector('.home');
    await tap('[data-act="mail-open"]');
    await pg.waitForTimeout(400);
    const mail = await pg.evaluate(() => [...document.querySelectorAll('.mailbox li')].map((e) => e.innerText.replace(/\s+/g, ' ')));
    if (!mail.some((m) => m.includes(`시나리오 보상 · 1-${stage}`))) say('보상 편지가 없다');
    for (const w of want.mail ?? []) if (!mail.some((m) => m.includes(w))) say(`편지가 없다: ${w}`);
    if (mail[0] && !/시나리오|퀘스트 · 새 카드|빌린 카드|시즌/.test(mail[0])) say(`새 편지가 맨 위에 없다: ${mail[0].slice(0, 40)}`);
    await tap('[data-act="mail-all"]');
    await pg.waitForTimeout(3200);
    const c = await pg.evaluate(() => JSON.parse(localStorage.getItem('materials-collection')));
    for (const [id, n] of Object.entries(want.cards)) if ((c.extra?.[id] ?? 0) !== n) say(`받은 카드 ${id} ${c.extra?.[id] ?? 0}장 (기대 ${n})`);
    if (want.open !== undefined) {
      await tap('[data-act="close"]');
      await tap('[data-act="draw-open"]');
      await pg.waitForTimeout(600);
      const locked = await pg.evaluate(() => !!document.querySelector('.dw-pack.locked'));
      if (locked === want.open) say(`가속기의 시즌 1이 ${locked ? '잠겨 있다' : '열려 있다'}`);
    }
    await ctx.close();
  };
  await Promise.all([
    play('1-1 유리', 1, 'glass', { lend: [], cards: { star_balloon: 2, chondrule_doll: 1 }, mail: ['퀘스트 · 새 카드를 넣은 내 덱 저장'], open: false }),
    play('1-6 유리', 6, 'glass', { lend: ['star_gatherer', 'shooting_star'], cards: { glass_owl: 2, meteor_shower: 1, star_shard: 1 } }),
    play('1-9 강철', 9, 'steel', { lend: ['meteoric_sword', 'shooting_star'], cards: {}, mail: ['시즌 1의 카드가 열렸습니다'], open: true }),
    play('1-7 무작위', 7, 'random', { lend: [], cards: { meteor_sentinel: 2, flak_cannon: 1 } }),
  ]);
  await b.close();
  if (bad.length) {
    console.log('문제\n - ' + bad.join('\n - '));
    process.exit(1);
  }
  console.log('시나리오 이상 없음');
})();
