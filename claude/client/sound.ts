// 효과음: 파일 없이 Web Audio로 합성한다. 첫 클릭 뒤에만 소리가 난다(브라우저 규칙).
let ac: AudioContext | null = null;
let on = true;
try {
  on = localStorage.getItem('materials-sound') !== 'off';
} catch {
  /* 저장소를 못 써도 기본값으로 */
}

export const soundOn = () => on;
export function setSound(v: boolean): void {
  on = v;
  try {
    localStorage.setItem('materials-sound', v ? 'on' : 'off');
  } catch {
    /* 무시 */
  }
}

/**
 * 소리 깨우기: 사용자가 화면을 누를 때마다 부른다.
 * - 아이폰은 무음 스위치를 켜 두면 Web Audio가 꺼진다. 오디오 세션을 'playback'으로 바꿔 게임 소리는 나게 한다 (사파리 16.4+).
 * - 아이폰은 앱을 내렸다 올리면 'interrupted' 상태가 된다. 'suspended'뿐 아니라 실행 중이 아니면 다시 켠다.
 * - 처음 깨울 때 무음 버퍼를 한 번 재생해 오디오 경로를 연다 (옛 iOS 요령).
 */
export function unlockSound(): void {
  try {
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
  } catch {
    /* 지원하지 않는 브라우저 */
  }
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    // 아이폰은 다른 앱(사파리 등)에 다녀오면 소리가 'interrupted'에 갇혀 resume()이 듣지 않을 때가 있다 (2026-12-05 만든 사람: '지금 소리가 안 나').
    // 한 번 깨워 보고, 다음에 누를 때도 그대로면 소리 장치를 버리고 새로 만든다
    if (ac && ac.state !== 'running') {
      const now = Date.now();
      if (stuckSince && now - stuckSince > 400) {
        try {
          void ac.close().catch(() => {});
        } catch {
          /* 이미 닫혔다 */
        }
        ac = null;
        noiseBuf = null;
        stuckSince = 0;
      } else {
        if (!stuckSince) stuckSince = now;
        const c = ac;
        void c.resume().then(() => {
          if (c.state === 'running') stuckSince = 0;
        }, () => {});
      }
    }
    if (!ac && AC) {
      ac = new AC();
      const b = ac.createBuffer(1, 1, 22050);
      const src = ac.createBufferSource();
      src.buffer = b;
      src.connect(ac.destination);
      src.start(0);
      if (ac.state !== 'running') void ac.resume().catch(() => {});
    }
    if (ac && ac.state === 'running') stuckSince = 0;
  } catch {
    ac = null;
  }
}
let stuckSince = 0;
// 화면으로 돌아오면 미리 깨워 둔다 (누르지 않아도 되는 브라우저에서는 바로 소리가 난다)
try {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ac && ac.state !== 'running') void ac.resume().catch(() => {});
  });
} catch {
  /* 문서가 없는 곳(시험) */
}

function ready(): AudioContext | null {
  return on && ac && ac.state === 'running' ? ac : null;
}

function tone(c: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number): void {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(c: AudioContext, at: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 1, sweepTo?: number): void {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, at);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

export const sfx = {
  /** 동전을 튕겨 올린다 */
  toss(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 3100, t, 0.06, 0.05, 'triangle');
    noise(c, t, 0.32, 0.05, 'bandpass', 700, 0.8, 2600);
  },
  /** 동전이 탁자에 떨어진다: 금속이 울리고 한 번 더 튄다 */
  clink(heads: boolean): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const base = heads ? 2480 : 2140;
    for (const [m, g, d] of [[1, 0.07, 0.32], [1.48, 0.045, 0.24], [2.12, 0.03, 0.16], [3.05, 0.018, 0.1]] as const) {
      tone(c, base * m, t, d, g);
      tone(c, base * m * 1.003, t + 0.09, d * 0.6, g * 0.45);
    }
    noise(c, t, 0.03, 0.05, 'highpass', 5000);
  },
  /** 카드가 부딪친다 */
  hit(big: boolean): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, big ? 0.22 : 0.14, big ? 0.32 : 0.22, 'lowpass', big ? 700 : 1100, 0.7);
    tone(c, big ? 120 : 160, t, big ? 0.26 : 0.16, big ? 0.32 : 0.2, 'sine', 50);
  },
  /** 방어에 막혔다: 쇠붙이 소리 */
  block(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 880, t, 0.22, 0.06, 'triangle');
    tone(c, 1320, t, 0.16, 0.04, 'triangle');
    noise(c, t, 0.05, 0.06, 'bandpass', 2500, 2);
  },
  /** 유리가 깨진다 */
  shatter(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 9; i++) {
      const at = t + Math.random() * 0.35;
      noise(c, at, 0.08 + Math.random() * 0.12, 0.08, 'bandpass', 3000 + Math.random() * 5000, 6);
      tone(c, 2500 + Math.random() * 4000, at, 0.12, 0.02);
    }
  },
  /** 카드를 내려놓거나 뒤집는다 */
  card(): void {
    const c = ready();
    if (!c) return;
    noise(c, c.currentTime, 0.09, 0.08, 'bandpass', 1800, 0.6, 900);
  },
  /** 결투에서 이겼다 */
  win(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 392, t, 0.5, 0.06, 'triangle');
    tone(c, 523, t + 0.12, 0.55, 0.06, 'triangle');
    tone(c, 784, t + 0.24, 0.7, 0.05, 'triangle');
  },
  /** 라이프를 쳤다: 큰 북 */
  life(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 90, t, 0.5, 0.4, 'sine', 40);
    noise(c, t, 0.3, 0.2, 'lowpass', 400);
  },
};
