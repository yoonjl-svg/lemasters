// 전투 동전 던지기 소리 점검 (2026-12-27): npm run toss-check   (먼저 npm run build)
//  실제 결투에서 던질 때마다: 던지는 소리는 몇 닢이든 한 번, 닢마다 앞면 · 뒷면에 맞는 소리가 닿는 때에 한 번,
//  마지막 닢(한 닢이면 그 닢)만 긴 소리. 겹치거나 남는 소리가 없다. ×1과 ×1.6 모두
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/game.html');
// 파일마다 길이가 달라 길이로 알아본다
const NAMES = ['toss-flip', 'toss-heads', 'toss-heads-short', 'toss-tails', 'toss-tails-short'];
const BY_LEN = Object.fromEntries(NAMES.map((n) => [(fs.statSync(path.resolve(__dirname, `../assets/foley/${n}.wav`)).size - 44) >> 1, n]));
const TEMPO = Number(/const TEMPO = ([\d.]+);/.exec(fs.readFileSync(path.resolve(__dirname, '../client/main.ts'), 'utf8'))[1]);
(async () => {
  if (Object.keys(BY_LEN).length !== NAMES.length) throw new Error('길이가 같은 파일이 있다');
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const bad = [];
  let seen = 0;
  const run = async (speed) => {
    const say = (m) => bad.push(`×${speed}: ${m}`);
    const ctx = await b.newContext({ ...devices['iPhone 14 landscape'], deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => say(`오류 ${e.message}`));
    await pg.addInitScript((byLen) => {
      window.__snd = [];
      window.__toss = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) {
        const n = byLen[this.buffer?.length];
        if (n) window.__snd.push({ n, t: performance.now(), rate: this.playbackRate.value });
        return start.apply(this, a);
      };
      new MutationObserver((l) => {
        for (const m of l) if (m.target.classList?.contains('coins') && m.addedNodes.length) window.__toss.push({ t: performance.now(), x: Number(document.querySelector('.stg-tools .spd')?.textContent.slice(1)), f: [...m.target.querySelectorAll('.coin')].map((e) => e.classList.contains('H')) });
      }).observe(document, { childList: true, subtree: true });
    }, BY_LEN);
    const tap = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel);
    await pg.goto(URL);
    await pg.waitForSelector('.home');
    await tap('[data-act="play"]');
    await tap('[data-act="play-go"]');
    await pg.waitForSelector('[data-act="dice-go"]:not([disabled])', { timeout: 20000 });
    await tap('[data-act="dice-go"]');
    await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 30000 });
    await pg.waitForTimeout(600);
    // 싼 유닛이 없으면 라이프만 맞다가 끝나 결투를 못 보기도 한다: 둘 다 싼 유닛을 쥐고 다시 연다
    await pg.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('materials-save'));
      for (const p of s.state.players) for (const c of [...p.hand, ...p.deck]) c.defId = 'glass_butterfly';
      const t = JSON.stringify(s);
      window.addEventListener('pagehide', () => localStorage.setItem('materials-save', t));
    });
    await pg.reload();
    await pg.waitForSelector('[data-act="ready"]:not([disabled])', { timeout: 9000 });
    const end = Date.now() + 40000;
    const count = () => pg.evaluate((want) => window.__toss.filter((x) => x.f.length && x.x === want && performance.now() - x.t > 2400).length, speed);
    while (Date.now() < end && (await count()) < 4) {
      if (await pg.$('.result')) break;
      // 배속 단추는 결투 화면에만 있다
      await pg.evaluate((want) => { const e = document.querySelector('.stg-tools .spd'); if (e && e.textContent !== `×${want}`) e.click(); }, speed);
      if (await pg.$('[data-act="ready"]:not([disabled])')) {
        if (await tap('.hcard.ok.k-unit')) await tap('.slot.target');
        await tap('[data-act="ready"]:not([disabled])');
      }
      await pg.waitForTimeout(80);
    }
    const { toss, snd } = await pg.evaluate(() => ({ toss: window.__toss.filter((x) => performance.now() - x.t > 2400), snd: window.__snd }));
    const left = [...snd];
    const take = (n, t, what) => {
      const i = left.findIndex((s) => s.n === n && Math.abs(s.t - t) < 90);
      if (i < 0) return say(`${what}: ${n}가 나지 않았다 (가까운 소리 ${snd.filter((s) => Math.abs(s.t - t) < 90).map((s) => s.n).join(', ') || '없음'})`);
      if (Math.abs(left[i].rate - 1) > 0.001) say(`${what}: 빠르기가 ${left[i].rate}`);
      left.splice(i, 1);
    };
    for (const { t, f, x } of toss) {
      if (!f.length) continue;
      const pace = x * TEMPO;
      seen++;
      const face = f.map((h) => (h ? '앞' : '뒤')).join('');
      take('toss-flip', t, face);
      f.forEach((h, i) => take(`toss-${h ? 'heads' : 'tails'}${i === f.length - 1 ? '' : '-short'}`, t + (1000 + i * 140) / pace, `${face} ${i + 1}째`));
    }
    const last = toss.length ? toss[toss.length - 1].t + 1900 : 0;
    const extra = left.filter((s) => s.t < last);
    if (toss.length && extra.length) say(`남는 소리: ${extra.map((s) => s.n).join(', ')}`);
    if (toss.filter((x) => x.f.length && x.x === speed).length < 2) say('결투를 두 번도 보지 못했다');
    console.log(`×${speed}: ${toss.map((x) => x.f.map((h) => (h ? '앞' : '뒤')).join('') || '없음').join(' · ')}`);
    await ctx.close();
  };
  await Promise.all([run(1), run(1.6)].map((p) => p.catch((e) => bad.push(e.message.split('\n')[0]))));
  await b.close();
  console.log(bad.length ? `문제 ${bad.length}: ${bad.slice(0, 8).join(' / ')}` : `던지기 소리 이상 없음 (${seen}번)`);
  process.exit(bad.length ? 1 : 0);
})();
