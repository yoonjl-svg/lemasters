// 인트로 점검 (client/intro.ts): dist/webapp을 로컬 서버로 띄워
//  1) 처음 열면 60fps 영상이 한 번 나오고, 끝나면 정리되고 첫 화면이 온다. 영상 속 타이틀과 첫 화면 타이틀이 같은 자리에서 이어진다
//  2) 누르거나 Esc로 넘기면 바로 첫 화면. 그 뒤 단추가 눌린다
//  3) 다시 열면 저장한 영상을 튼다 (다시 받지 않는다), 인터넷이 없어도 나온다
//  4) 소리를 껐으면 소리 없이, 소리 있는 자동재생이 막혀도 소리 없이 나온다
//  5) 영상이 없거나 늦으면 첫 화면으로. 초대 링크 · 움직임 줄이기 · 새 판으로 다시 열림 · 파일로 연 게임에서는 나오지 않는다 (이어 하기는 webapp-check)
//  6) 세로로 켜면 돌린 뒤에 나온다. 네모난 화면(태블릿)에서도 타이틀이 잘리지 않는다
//  7) 앱(dist/ios-web): 늘 120fps 하나만, 앱 안의 파일로, 소리 있게
//  8) 영상 파일이 원본 그대로인지, 묶음(webapp)에 들어갔는지
// 사용: npm run build && npm run intro-check
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'dist', 'webapp');
const app = path.join(root, 'dist', 'ios-web');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.mp4': 'video/mp4' };
let hits = [];
let mode = 'ok';
const server = http.createServer((req, res) => {
  // /app/ 아래는 iOS 앱에 넣는 묶음
  const inApp = req.url.startsWith('/app/');
  const name = req.url.split('?')[0].replace(/^\/app/, '').replace(/\/$/, '/index.html');
  const p = path.join(inApp ? app : dir, decodeURIComponent(name));
  if (/\.mp4$/.test(name)) {
    hits.push(name.slice(1));
    if (mode === 'missing') return void res.writeHead(404).end();
    if (mode === 'slow') return;
  }
  if (!p.startsWith(inApp ? app : dir) || !fs.existsSync(p)) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
const problems = [];
const ok = (c, m) => (c ? 0 : problems.push(m));
const AUTO = '--autoplay-policy=no-user-gesture-required';
const state = (p) =>
  p.evaluate(() => {
    const v = document.querySelector('#intro video');
    return { on: !!document.getElementById('intro'), t: v?.currentTime ?? -1, playing: !!v && !v.paused, muted: v?.muted, home: !!document.querySelector('.home .hm-ops') };
  });

(async () => {
  require('child_process').execFileSync('node', [path.join(__dirname, 'ios-web.mjs')]);
  ok(fs.readdirSync(app).sort().join() === 'ember-120.mp4,index.html', `앱 묶음의 파일: ${fs.readdirSync(app).join()}`);
  for (const f of ['ember-60.mp4', 'ember-120.mp4']) ok(fs.existsSync(path.join(dir, f)) && fs.readFileSync(path.join(dir, f)).equals(fs.readFileSync(path.join(root, 'assets/intro', f))), `webapp에 ${f}가 없거나 다르다`);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://localhost:${server.address().port}/`;
  const auto = await chromium.launch({ args: [AUTO] });
  const errs = [];
  const open = async (b, o = {}, before) => {
    const c = await b.newContext({ viewport: { width: 844, height: 390 }, serviceWorkers: 'block', ...o });
    // 저장소 밖 주소(raw.githubusercontent)로는 나가지 않는다
    await c.route(/githubusercontent|api\.github/, (r) => r.abort());
    if (before) await c.addInitScript(before);
    const p = await c.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    return { c, p };
  };
  const playing = (p) => p.waitForFunction(() => (document.querySelector('#intro video')?.currentTime ?? 0) > 0.1, null, { timeout: 9000 }).then(() => true, () => false);
  const gone = (p, ms = 9000) => p.waitForFunction(() => !document.getElementById('intro') && !!document.querySelector('.home .hm-ops'), null, { timeout: ms }).then(() => true, () => false);

  // 1) 끝까지 본다. 끝나는 순간 두 타이틀의 자리를 견준다
  const full = async (vp, label) => {
    const { c, p } = await open(auto, { viewport: vp });
    const got = [];
    p.on('request', (r) => /\.mp4$/.test(r.url()) && got.push(r.url().split('/').pop()));
    await p.goto(url);
    ok(await playing(p), `${label}: 인트로가 나오지 않는다`);
    const s = await state(p);
    ok(!s.home && s.muted === false, `${label}: 나오는 동안의 상태가 이상하다 ${JSON.stringify(s)}`);
    ok(got.join() === 'ember-60.mp4', `${label}: 60fps 하나만 받아야 하는데 ${got.join()}`);
    const gap = await p.evaluate(async () => {
      const v = document.querySelector('#intro video');
      while (!document.querySelector('.hm-t .logo svg')) await new Promise((r) => requestAnimationFrame(r));
      const g = document.querySelector('.hm-t .logo svg').getBoundingClientRect();
      const r = v.getBoundingClientRect();
      const k = Math.max(r.width / 1920, r.height / 888);
      const w = 1371.6 * k;
      const left = r.left + (r.width - 1920 * k) / 2 + 274.4 * k;
      const top = r.top + (r.height - 888 * k) / 2 + 319 * k;
      return { x: g.left - left, y: g.top - top, w: g.width - w, cut: left < 0 || left + w > innerWidth };
    });
    ok(Math.abs(gap.x) < 2 && Math.abs(gap.y) < 2 && Math.abs(gap.w) < 2, `${label}: 타이틀 자리가 어긋난다 ${JSON.stringify(gap)}`);
    ok(!gap.cut, `${label}: 영상 속 타이틀이 화면 밖으로 잘린다`);
    ok(await gone(p), `${label}: 끝난 뒤 정리되지 않는다`);
    await p.waitForTimeout(900);
    const rest = await p.evaluate(() => document.querySelector('.hm-t .logo').getAnimations().filter((a) => a.playState === 'running').length);
    ok(!rest, `${label}: 타이틀이 계속 움직인다`);
    // 3) 다시 연다: 저장한 것으로, 인터넷 없이도
    if (label !== '휴대폰') return void (await c.close());
    hits = [];
    mode = 'missing';
    await p.reload();
    ok(await playing(p), '다시 열면 저장한 영상이 나오지 않는다');
    ok(!hits.length, '저장한 영상이 있는데 또 받는다');
    // 2) 누르면 넘어가고, 첫 화면의 단추가 눌린다
    const t0 = Date.now();
    await p.mouse.click(420, 200);
    ok(await gone(p, 1500), '눌러도 넘어가지 않는다');
    ok(Date.now() - t0 < 1200, `넘기는 데 ${Date.now() - t0}ms`);
    await p.waitForTimeout(600);
    await p.click('[data-act="play"]');
    ok(await p.waitForFunction(() => !!document.querySelector('.ov, .overlay, #ov > *'), null, { timeout: 2000 }).then(() => true, () => false), '넘긴 뒤 단추가 눌리지 않는다');
    // 새 판을 받아 저절로 다시 열리면 또 틀지 않는다
    await p.evaluate(() => sessionStorage.setItem('materials-reload', '1'));
    await p.reload();
    await p.waitForTimeout(400);
    ok(!(await state(p)).on, '새 판으로 다시 열렸는데 인트로가 또 나온다');
    mode = 'ok';
    await c.close();
  };
  await full({ width: 844, height: 390 }, '휴대폰');
  await Promise.all([full({ width: 1024, height: 768 }, '태블릿'), full({ width: 1280, height: 720 }, '노트북')]);

  await Promise.all([
    (async () => {
      const { c, p } = await open(auto, {}, () => (window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener() {}, getLaunchUrl: async () => ({}) } } }));
      const got = [];
      p.on('request', (r) => /\.mp4$/.test(r.url()) && got.push(r.url().replace(url, '')));
      await p.goto(url + 'app/');
      ok(await playing(p), '앱에서 인트로가 나오지 않는다');
      ok(got.join() === 'app/ember-120.mp4', `앱에서는 120fps 하나여야 하는데 ${got.join()}`);
      ok((await state(p)).muted === false, '앱에서 소리가 꺼져 있다');
      ok(await gone(p), '앱에서 끝난 뒤 정리되지 않는다');
      ok(await p.evaluate(() => localStorage.getItem('materials-intro-fps')) === null, '앱에서 60으로 내려간 기록이 남는다');
      await c.close();
    })(),
    (async () => {
      const { c, p } = await open(auto);
      await p.goto(url);
      await playing(p);
      await p.keyboard.press('Escape');
      ok(await gone(p, 1500), 'Esc로 넘어가지 않는다');
      await c.close();
    })(),
    (async () => {
      // 휴대폰 브라우저처럼: 소리 있는 재생은 거절한다
      const { c, p } = await open(auto, {}, () => {
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          return this.muted ? play.call(this) : Promise.reject(new DOMException('blocked', 'NotAllowedError'));
        };
      });
      await p.goto(url);
      ok(await playing(p), '소리 있는 자동재생이 막히면 나오지 않는다');
      ok((await state(p)).muted === true, '막혔는데 소리를 끄지 않았다');
      await c.close();
    })(),
    (async () => {
      const { c, p } = await open(auto, {}, () => localStorage.setItem('materials-sound', 'off'));
      await p.goto(url);
      ok(await playing(p), '소리를 껐을 때 나오지 않는다');
      const m = await state(p);
      ok(m.muted === true, '소리를 껐는데 소리가 난다');
      await c.close();
    })(),
    (async () => {
      const { c, p } = await open(auto, { viewport: { width: 390, height: 844 } });
      await p.goto(url);
      await p.waitForTimeout(900);
      ok(!(await state(p)).playing, '세로인데 인트로가 나온다');
      await p.setViewportSize({ width: 844, height: 390 });
      ok(await playing(p), '가로로 돌려도 인트로가 나오지 않는다');
      await c.close();
    })(),
    ...[
      ['초대 링크', url + '#m=1234', {}, null],
      ['움직임 줄이기', url, { reducedMotion: 'reduce' }, null],
      ['파일로 연 게임', 'file://' + path.join(root, 'dist', 'game.html'), {}, null],
    ].map(async ([label, to, o, before]) => {
      const { c, p } = await open(auto, o, before);
      await p.goto(to);
      await p.waitForTimeout(500);
      ok(!(await state(p)).on, `${label}: 인트로가 나온다`);
      await c.close();
    }),
  ]);
  // 5) 없거나 늦으면 첫 화면으로
  mode = 'missing';
  {
    const { c, p } = await open(auto);
    const t = Date.now();
    await p.goto(url);
    ok(await gone(p, 3000), `영상이 없을 때 첫 화면이 오지 않는다 (${Date.now() - t}ms)`);
    await c.close();
  }
  mode = 'slow';
  {
    const { c, p } = await open(auto);
    await p.goto(url);
    ok(await gone(p, 5500), '영상이 늦을 때 첫 화면으로 가지 않는다');
    await c.close();
  }
  problems.push(...errs.map((e) => '오류 ' + e));
  console.log(problems.length ? '인트로 점검 문제:\n- ' + problems.join('\n- ') : '인트로 점검 통과');
  await auto.close();
  server.close();
  process.exit(problems.length ? 1 : 0);
})();
