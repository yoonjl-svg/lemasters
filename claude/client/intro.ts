// 인트로 (2026-12-26 만든 사람): 프리즘 드래곤이 R 위에 내려앉아 브레스로 타이틀을 새기고 날아오른다. 3.2초, 브레스 소리가 들어 있다.
// 영상은 다른 작업자가 만들었다 (저장소 codex/prism-landing 브랜치의 handoff/prism-landing/ember, 원본 그대로 assets/intro/).
//
// - 영상은 게임 파일(index.html)에 넣지 않고 옆에 둔다: 넣으면 새 판을 받을 때마다 6MB를 더 받는다. 처음 한 번 받아 기기에 저장하고
//   다음부터는 저장한 것을 튼다. 처음에 3.5초 안에 못 받으면 첫 화면으로 가고, 받기는 뒤에서 마쳐 다음에 튼다.
// - 앱(Capacitor)에서는 늘 120fps: 영상이 앱에 들어 있어 받을 것이 없다. 앱 속 웹 화면은 1초에 60번만 그리게 묶여 있어 재 보고 고르면 120이
//   뽑히지 않는다 (2026-12-26 만든 사람: 최종품은 앱이다). 아래 고르기 · 받기 · 저장은 브라우저에서만.
// - 60fps가 기본. 화면이 실제로 1초에 100번 넘게 바뀌고 기기가 매끄럽게 풀 수 있다고 할 때만 120fps. 그래도 끊기면 다음부터 60.
// - 통째로 받아 blob으로 튼다: 사파리는 나눠 받기(Range)를 못 하는 서버의 영상을 틀지 않는다.
// - 소리는 게임의 소리 설정을 따르고, 소리 있는 자동재생이 막히면 소리 없이 튼다. 끝나거나, 누르거나, 틀지 못하면 정리하고 첫 화면으로.
// - 이어 하기 · 초대 링크 · 움직임 줄이기 · 파일로 바로 연 게임(영상이 옆에 없다)에서는 나오지 않는다. 세로로 켜면 가로로 돌린 뒤에 튼다.

const BOX = 'intro-ember-1'; // 'materials'로 시작하면 서비스 워커가 지난 판의 저장본으로 알고 지운다
const FAR = 'https://raw.githubusercontent.com/yoonjl-svg/lemasters/claude/beautiful-turing-jn0gdb/claude/webapp/';
const FPS_KEY = 'materials-intro-fps';
const WAIT = 3500;
/** 영상(1920×888) 안에서 타이틀 그림(client/title.svg)이 놓인 자리 */
const TITLE = { x: 274.4 / 1920, y: 319 / 888, w: 1371.6 / 1920, h: 300 / 888 };
/** 타이틀이 다 새겨진 때 (초): 이 뒤에 넘어가면 그 자리의 타이틀이 첫 화면으로 이어진다 */
const DONE = 1.75;

export interface Landing { left: number; top: number; width: number; height: number }
let stop: ((why: string) => void) | null = null;

/** 인트로가 화면을 덮고 있나 */
export const introOn = (): boolean => !!stop;
/** 그만두고 첫 화면으로 (초대 링크로 열렸을 때 등) */
export const introStop = (): void => stop?.('stop');

const store = {
  get: (k: string): string | null => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string): void => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 저장소를 못 쓰면 다음에 다시 잰다 */
    }
  },
};
/** iOS 앱 안에서 도는가 */
const inApp = (): boolean => !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
const asked = (): string | null => /[?&]intro=(60|120|0)\b/.exec(location.search)?.[1] ?? null;

/** 이번에 틀 것인가. 새 판을 받아 저절로 다시 열린 것이면 다시 틀지 않는다 */
export function introWanted(): boolean {
  let again = false;
  try {
    again = sessionStorage.getItem('materials-reload') === '1' && sessionStorage.getItem('materials-intro') === '1';
    sessionStorage.removeItem('materials-reload');
  } catch {
    /* 저장소를 못 쓰면 튼다 */
  }
  return !again && asked() !== '0' && location.protocol !== 'file:' && !matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
}

/** 화면이 1초에 몇 번 바뀌나 (가운데 값) */
const refresh = (): Promise<number> =>
  new Promise((done) => {
    const t: number[] = [];
    const tick = (now: number) => {
      t.push(now);
      if (t.length < 18) return void requestAnimationFrame(tick);
      const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
      done(1000 / d[8]);
    };
    requestAnimationFrame(tick);
    setTimeout(() => done(60), 700);
  });
async function choose(): Promise<'60' | '120'> {
  const a = asked();
  if (inApp()) return '120';
  if (a === '60' || a === '120') return a;
  const old = store.get(FPS_KEY);
  if (old === '60' || old === '120') return old;
  let fps: '60' | '120' = '60';
  try {
    if ((await refresh()) > 100) {
      const r = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: 'video/mp4; codecs="avc1.42E033"', width: 1920, height: 888, bitrate: 21_000_000, framerate: 120 } });
      if (r.supported && r.smooth) fps = '120';
    }
  } catch {
    /* 모르면 60 */
  }
  store.set(FPS_KEY, fps);
  return fps;
}

async function load(fps: string): Promise<Blob | null> {
  const name = `ember-${fps}.mp4`;
  let box: Cache | null = null;
  if (inApp()) {
    try {
      return new Blob([await (await fetch(`./${name}`)).arrayBuffer()], { type: 'video/mp4' });
    } catch {
      return null;
    }
  }
  try {
    box = await caches.open(BOX);
    const hit = await box.match(name);
    if (hit) return await hit.blob();
  } catch {
    box = null;
  }
  for (const base of ['./', FAR]) {
    try {
      const r = await fetch(base + name);
      if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) continue;
      const b = new Blob([await r.arrayBuffer()], { type: 'video/mp4' });
      void box?.put(name, new Response(b, { headers: { 'content-type': 'video/mp4' } })).catch(() => {});
      return b;
    } catch {
      /* 다음 자리에서 */
    }
  }
  return null;
}

/** 인트로를 튼다. 첫 화면은 home이 그린다: 타이틀이 다 새겨졌으면 그 자리를 넘겨준다 */
export function introPlay(o: { soundOn: () => boolean; upright: () => boolean; home: (from: Landing | null) => void }): void {
  const el = document.createElement('div');
  el.id = 'intro';
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', '인트로 건너뛰기');
  const v = document.createElement('video');
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.setAttribute('webkit-playsinline', '');
  v.disablePictureInPicture = true;
  v.preload = 'auto';
  el.appendChild(v);
  document.body.appendChild(el);
  let url = '';
  let timer = 0;
  let fps = '';
  let free!: () => void;
  // 새 판 확인(scripts/pwa.mjs)은 인트로가 끝난 뒤에 다시 연다
  (window as unknown as { materialsHold?: Promise<void> }).materialsHold = new Promise<void>((r) => (free = r));

  const finish = (why: string) => {
    if (stop !== finish) return;
    stop = null;
    clearTimeout(timer);
    removeEventListener('keydown', key, true);
    document.removeEventListener('visibilitychange', away);
    const at = v.currentTime;
    let from: Landing | null = null;
    if (v.videoWidth && at >= DONE) {
      // 화면에 꽉 차게(cover) 놓인 영상에서 타이틀의 자리
      const r = v.getBoundingClientRect();
      const k = Math.max(r.width / v.videoWidth, r.height / v.videoHeight);
      const w = v.videoWidth * k;
      const h = v.videoHeight * k;
      from = { left: r.left + (r.width - w) / 2 + TITLE.x * w, top: r.top + (r.height - h) / 2 + TITLE.y * h, width: TITLE.w * w, height: TITLE.h * h };
    }
    const q = v.getVideoPlaybackQuality?.();
    if (fps === '120' && !inApp() && q && q.totalVideoFrames > 60 && q.droppedVideoFrames / q.totalVideoFrames > 0.12) store.set(FPS_KEY, '60');
    try {
      if (at > 0) sessionStorage.setItem('materials-intro', '1');
    } catch {
      /* 저장소를 못 쓰면 그대로 */
    }
    o.home(from);
    v.pause();
    el.style.pointerEvents = 'none';
    const gone = () => {
      v.removeAttribute('src');
      v.load();
      if (url) URL.revokeObjectURL(url);
      el.remove();
    };
    if (why === 'stop') gone();
    else el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: from ? 200 : 260, easing: 'ease-out', fill: 'forwards' }).finished.then(gone, gone);
    free();
  };
  const key = (e: KeyboardEvent) => {
    if (['Escape', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      finish('skip');
    }
  };
  const away = () => {
    if (document.hidden && !v.paused) finish('away');
  };
  stop = finish;
  el.addEventListener('click', () => finish('skip'));
  addEventListener('keydown', key, true);
  document.addEventListener('visibilitychange', away);
  v.addEventListener('ended', () => finish('end'));
  v.addEventListener('error', () => v.src && finish('error'));

  void (async () => {
    const got = choose().then((f) => load((fps = f)));
    await null; // 탁자가 그려진 뒤에 화면이 섰는지 본다
    // 세로로 켰으면 돌릴 때까지 기다린다 (그동안 받아 둔다)
    let turned = false;
    while (!o.upright()) {
      turned = true;
      el.hidden = true;
      await new Promise((r) => setTimeout(r, 150));
      if (stop !== finish) return;
    }
    el.hidden = false;
    if (turned) await new Promise((r) => setTimeout(r, 350));
    const b = await Promise.race([got, new Promise<null>((r) => setTimeout(() => r(null), WAIT))]);
    if (stop !== finish) return;
    if (!b) return finish('none');
    url = URL.createObjectURL(b);
    v.src = url;
    v.muted = !o.soundOn();
    timer = window.setTimeout(() => finish('slow'), 7000);
    try {
      await v.play();
    } catch {
      if (stop !== finish) return;
      v.muted = true;
      try {
        await v.play();
      } catch {
        finish('blocked');
      }
    }
  })();
}
