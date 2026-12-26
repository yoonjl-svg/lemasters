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
    if (stale) {
      stale = false;
      freshen();
    }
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
/** 화면을 오래 떠났다 돌아왔다: 아이폰은 소리 장치가 '실행 중'이라고 하면서도 소리를 내지 않을 때가 있어 다음 누름에 새로 만든다
 *  (2026-12-14 만든 사람: '아직도 갑자기 소리가 안 날 때가 있다') */
let stale = false;
let hiddenAt = 0;
function freshen(): void {
  if (!ac) return;
  try {
    void ac.close().catch(() => {});
  } catch {
    /* 이미 닫혔다 */
  }
  ac = null;
  noiseBuf = null;
  stuckSince = 0;
}
// 화면으로 돌아오면 미리 깨워 둔다 (누르지 않아도 되는 브라우저에서는 바로 소리가 난다)
try {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else {
      if (hiddenAt && Date.now() - hiddenAt > 3000) stale = true;
      if (ac && ac.state !== 'running') void ac.resume().catch(() => {});
    }
  });
  // 뒤로 가기 캐시에서 돌아온 페이지
  window.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) stale = true;
  });
  // 누름은 어디서든 소리를 깨운다 (판 밖의 창·설정에서 눌러도). 손가락을 대는 순간부터
  for (const t of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(t, () => unlockSound(), { capture: true, passive: true });
} catch {
  /* 문서가 없는 곳(시험) */
}

function ready(): AudioContext | null {
  if (!on || !ac) return null;
  // 소리가 멈춰 있으면 누르지 않아도 다시 켜 본다 (한 번이라도 누른 페이지는 대개 된다). 이번 소리는 건너뛰고 다음 소리부터 난다
  if (ac.state !== 'running') {
    void ac.resume().catch(() => {});
    return null;
  }
  return ac;
}
/** 같은 소리가 한꺼번에 여러 번 나지 않게 (헤일로 넷이 함께 자랄 때 등) */
const lastAt: Record<string, number> = {};
function once(name: string, gap = 90): AudioContext | null {
  const c = ready();
  if (!c) return null;
  const now = performance.now();
  if (now - (lastAt[name] ?? -1e9) < gap) return null;
  lastAt[name] = now;
  return c;
}

// ── 섞는 곳 (2026-12-26 아스트라의 검토: 소리마다 따로 정해 크기 차이가 35dB였고, 넘긴 장면의 소리가 뒤따라왔다) ──
// 모든 소리가 한 길로 모인다. 여기서 소리마다의 크기(LEVEL)를 맞추고, 나무 · 종이 · 쇠에는 가까운 탁자에서 되돌아오는
// 여린 반사 둘을 붙이고, 장면을 넘기면 울리던 것을 짧게 줄여 끊는다(soundCut).
interface Desk { c: AudioContext; bus: GainNode; dry: GainNode; near: GainNode }
let desk: Desk | null = null;
const db = (v: number) => 10 ** (v / 20);
function deskOf(c: AudioContext): Desk {
  if (desk?.c === c) return desk;
  const [bus, dry, near] = [c.createGain(), c.createGain(), c.createGain()];
  bus.connect(c.destination);
  dry.connect(bus);
  near.connect(bus);
  const low = c.createBiquadFilter();
  const high = c.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 380;
  high.type = 'lowpass';
  high.frequency.value = 4800;
  near.connect(low).connect(high);
  for (const [sec, level] of [[0.013, -24], [0.029, -29]] as const) {
    const d = c.createDelay(0.1);
    const g = c.createGain();
    d.delayTime.value = sec;
    g.gain.value = db(level);
    high.connect(d).connect(g).connect(bus);
  }
  return (desk = { c, bus, dry, near });
}
/** 지금 부르는 소리가 나갈 곳과 음높이의 변주 (맨 아래의 감싸기가 정한다) */
let out: AudioNode | null = null;
let bend = 1;
const send = (c: AudioContext): AudioNode => out ?? deskOf(c).dry;
/** 울리고 있는 소리와 예약된 소리를 ms 동안 줄여 끊는다. 다음 소리부터는 새 길로 난다 */
export function soundCut(ms = 25): void {
  const old = desk;
  desk = null;
  if (!old) return;
  const t = old.c.currentTime;
  old.bus.gain.setValueAtTime(1, t);
  old.bus.gain.linearRampToValueAtTime(0, t + ms / 1000);
  setTimeout(() => old.bus.disconnect(), ms + 80);
}

function tone(c: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number, dst: AudioNode = send(c)): void {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq * bend, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo * bend, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(dst);
  o.start(at);
  o.stop(at + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(c: AudioContext, at: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 1, sweepTo?: number, attack = 0.01): void {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq * bend, at);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo * bend, at + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(send(c));
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

// ── 결과 창 소리 (2026-12-16 만든 사람이 견본에서 고름) ──
// 이기면 큰북 한 번 뒤 부드러운 호른 두 음(솔 → 길게 도). 견본 H1을 1.25배 느리게 하고 긴 음 끝을 잘라 1.3초 안에 끝난다.
// 지면 천을 덮은 듯 먹먹한 스네어 두 번 (견본 L4).
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** 잡음 한 번 (북 가죽·스네어 줄): 소리가 바로 선다 */
function burst(c: AudioContext, dst: AudioNode, at: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 1): void {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(dst);
  src.start(at);
  src.stop(at + dur + 0.02);
}
/** 호른 한 음: 톱니파 두 겹(살짝 어긋남) + 삼각파를 낮게 열린 필터로 둥글게. 소리가 천천히 차오르고 입술 떨림처럼 살짝 떨린다. rel = 끝을 줄이는 시간 */
function horn(c: AudioContext, n: number, at: number, dur: number, gain: number, rel = 0.08): void {
  const f0 = midi(n);
  const att = 0.078;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 0.8;
  f.frequency.setValueAtTime(400, at);
  f.frequency.exponentialRampToValueAtTime(1100, at + att * 1.6);
  f.frequency.exponentialRampToValueAtTime(825, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + att);
  g.gain.setValueAtTime(gain, at + Math.max(att + 0.01, dur - rel));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  f.connect(g).connect(send(c));
  const lfo = c.createOscillator();
  const depth = c.createGain();
  lfo.frequency.value = 5.5;
  depth.gain.value = f0 * 0.004;
  lfo.connect(depth);
  const oscs: OscillatorNode[] = [lfo];
  for (const [type, mult, amp] of [['sawtooth', 1, 0.55], ['sawtooth', 1.004, 0.55], ['triangle', 1, 0.99]] as const) {
    const o = c.createOscillator();
    const og = c.createGain();
    o.type = type;
    o.frequency.value = f0 * mult;
    og.gain.value = amp;
    depth.connect(o.frequency);
    o.connect(og).connect(f);
    oscs.push(o);
  }
  for (const o of oscs) {
    o.start(at);
    o.stop(at + dur + 0.05);
  }
}
/** 유리 종 한 번: 배음이 살짝 어긋난 맑은 울림 (뽑기의 빛 · 등급 화음) */
function bell(c: AudioContext, n: number, at: number, dur: number, gain: number): void {
  const f = midi(n);
  for (const [m, a, d] of [[1, 1, 1], [2.01, 0.42, 0.7], [2.76, 0.26, 0.45], [5.4, 0.1, 0.22]] as const) tone(c, f * m, at, dur * d, gain * a);
}
/** 스네어 한 타: 줄 울림(띠 잡음) + 북 몸통(짧게 떨어지는 음). tight가 크면 길게 울린다 */
function snare(c: AudioContext, dst: AudioNode, at: number, gain: number, tight: number): void {
  burst(c, dst, at, 0.16 * tight, gain * 0.9, 'bandpass', 2400, 0.8);
  burst(c, dst, at, 0.08 * tight, gain * 0.5, 'highpass', 5000);
  tone(c, 210, at, 0.09 * tight, gain * 0.7, 'triangle', 150, dst);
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
  // ── 단추와 창 (2026-12-26). 자주 나는 소리라 작고 짧게 ──
  /** 보통 단추: 나무를 손끝으로 톡 */
  tap(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 340, t, 0.05, 0.07, 'triangle', 190);
    noise(c, t, 0.022, 0.05, 'lowpass', 2400, 1, undefined, 0.002);
  },
  /** 여럿 가운데 고르기, 숫자 하나: 더 가볍고 높은 톡 */
  tick(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 860, t, 0.032, 0.04, 'triangle', 610);
    noise(c, t, 0.014, 0.03, 'highpass', 3800, 1, undefined, 0.002);
  },
  /** 창이 열린다: 종이를 스윽 끌어 올린다 */
  open(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.16, 0.085, 'bandpass', 900, 0.7, 2700, 0.045);
    tone(c, 270, t + 0.12, 0.06, 0.035, 'triangle', 200);
  },
  /** 창이 닫힌다: 종이가 내려가 탁자에 닿는다 */
  shut(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.11, 0.075, 'bandpass', 2300, 0.7, 850, 0.015);
    tone(c, 205, t + 0.075, 0.06, 0.05, 'triangle', 125);
  },
  /** 쪽을 넘긴다: 종이가 휘었다 펴지며 두 번 스친다 */
  turn(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.1, 0.095, 'bandpass', 1400, 0.8, 3300, 0.03);
    noise(c, t + 0.075, 0.09, 0.07, 'bandpass', 2700, 0.8, 1300, 0.012);
  },
  /** 도장을 찍는다: 묵직하게 눌리고, 떼며 밀랍이 짧게 붙었다 떨어진다 (봉인 단추 · 확정) */
  stamp(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 150, t, 0.13, 0.13, 'sine', 62);
    tone(c, 620, t, 0.05, 0.05, 'triangle', 380);
    noise(c, t, 0.05, 0.13, 'bandpass', 980, 0.8, 620, 0.003);
    noise(c, t + 0.085, 0.035, 0.04, 'bandpass', 1900, 1.2, 2800, 0.006);
  },
  /** 할 수 없다: 무디게 두 번 */
  nope(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 176, t, 0.07, 0.12, 'triangle', 132);
    tone(c, 140, t + 0.1, 0.09, 0.12, 'triangle', 98);
    noise(c, t + 0.1, 0.03, 0.03, 'lowpass', 700);
  },
  /** 손에서 카드를 집어 든다 */
  pick(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.07, 0.07, 'bandpass', 1700, 0.8, 3000, 0.012);
    tone(c, 470, t + 0.01, 0.045, 0.022, 'triangle', 590);
  },
  /** 카드를 도로 내려놓는다 */
  put(): void {
    const c = once('ui', 30);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.06, 0.055, 'bandpass', 2300, 0.8, 1200);
    tone(c, 250, t + 0.035, 0.045, 0.045, 'triangle', 170);
  },
  // ── 판의 끝 (2026-12-26) ──
  /** 심장에 금이 간다: 마른 딱, 따닥 */
  crack(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    for (const [d, v] of [[0, 0.16], [0.11, 0.09], [0.15, 0.13], [0.24, 0.12], [0.27, 0.16]] as const) {
      noise(c, t + d, 0.025, v, 'highpass', 2600, 1, undefined, 0.001);
      tone(c, 900 + Math.random() * 700, t + d, 0.03, v * 0.35, 'triangle');
    }
  },
  /** 심장이 그 세력의 재료로 깨진다. mine = 내 것이면 낮고 먹먹하다 */
  heartbreak(fac: string, mine: boolean): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    // 넷이 함께 쓰는 낮은 울림이 너무 커서 재료가 그 밑에 묻혔다: 울림을 낮추고, 재료는 조금 뒤에 제 몸통으로 깨진다
    tone(c, mine ? 84 : 110, t, mine ? 0.8 : 0.55, 0.2, 'sine', mine ? 36 : 48);
    noise(c, t, 0.22, 0.11, 'lowpass', mine ? 900 : 1900, 0.7, 260, 0.002);
    const v = mine ? 0.6 : 1;
    const q = t + 0.022;
    if (fac === '강철') {
      // 휘었다가(짧은 쇳소리) 바닥에 떨어진다. 음정이 선명하면 보상 소리처럼 들려 배음을 어긋나게
      noise(c, q, 0.12, 0.3 * v, 'bandpass', 1300, 2.2, 700, 0.003);
      for (const [f, d, a] of [[611, 0, 0.09], [943, 0.004, 0.07], [1707, 0.008, 0.045]] as const) tone(c, f, q + d, 0.2, a * v, 'triangle', f * 0.94);
      for (const [f, d, a] of [[533, 0.19, 0.075], [1239, 0.194, 0.055], [2110, 0.2, 0.03], [571, 0.31, 0.04]] as const) tone(c, f, q + d, 0.16, a * v, 'triangle');
      noise(c, q + 0.19, 0.04, 0.22 * v, 'bandpass', 1900, 1.2, undefined, 0.002);
    } else if (fac === '실리콘') {
      for (let i = 0; i < 7; i++) tone(c, 1900 * 0.78 ** i, q + i * 0.045, 0.055, 0.06 * v, 'square', 1500 * 0.78 ** i);
      noise(c, q, 0.05, 0.22 * v, 'bandpass', 2100, 1.4, undefined, 0.001);
      noise(c, q, 0.4, 0.1 * v, 'bandpass', 5200, 3, 900);
    } else if (fac === '플라스틱') {
      // 뚝, 한 박 두고 반대쪽이 뚝. 그 뒤로 토막이 흩어진다
      for (const [d, f, a] of [[0, 1500, 0.62], [0.026, 1050, 0.5]] as const) {
        noise(c, q + d, 0.05, a * v, 'bandpass', f, 2.4, undefined, 0.001);
        tone(c, f * 0.42, q + d, 0.07, 0.14 * v, 'triangle', f * 0.3);
      }
      for (let i = 0; i < 7; i++) noise(c, q + 0.1 + i * 0.044 + Math.random() * 0.025, 0.045, 0.26 * v, 'bandpass', 1300 + Math.random() * 1700, 4);
    } else if (fac === '암흑물질') {
      noise(c, q, 0.9, 0.2 * v, 'bandpass', 2400, 1.2, 160);
      tone(c, 420, q, 0.9, 0.1 * v, 'sine', 60);
    } else {
      noise(c, q, 0.05, 0.3 * v, 'bandpass', 2600, 1, undefined, 0.001);
      for (let i = 0; i < 12; i++) tone(c, 1900 + Math.random() * 3400, q + Math.random() * 0.32, 0.16 + Math.random() * 0.2, 0.036 * v, 'sine');
      noise(c, q, 0.3, 0.13 * v, 'highpass', 3800, 1, undefined, 0.002);
    }
  },
  /** 카드가 쓰러진다: 나무에 툭 */
  topple(n: number): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 170 - n * 12, t, 0.09, 0.11, 'triangle', 84);
    noise(c, t, 0.05, 0.07, 'bandpass', 760, 1.2, undefined, 0.002);
  },
  /** 내 유닛이 튀어 오른다: 맑은 종이 하나씩 오른다. 이어지는 호른(솔 → 도)에 맞는 음 */
  cheer(n: number): void {
    const c = ready();
    if (!c) return;
    bell(c, [72, 76, 79, 84, 88][Math.min(n, 4)], c.currentTime, 0.55, 0.055);
  },
  /** 불빛이 꺼진다: 낮게 가라앉는 바람 */
  gloom(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 1, 0.13, 'lowpass', 850, 0.7, 110, 0.12);
    tone(c, 110, t, 1, 0.09, 'sine', 62);
  },
  // ── 보상 (2026-12-26) ──
  /** 은화 한 닢이 지갑에 떨어진다: 얇은 쇠판이 우는 높은 배음(1 : 1.73 : 2.33 : 3.91)이 길게 남고, 곧이어 옆 동전에 한 번 더 부딪는다. n번째일수록 조금씩 오른다
   *  (2026-12-26 만든 사람: 동전 같지 않고 둔탁하다. 전에는 0.06초 만에 끊기고 3.5kHz 위가 비어 있었다) */
  coin(part: 'first' | 'mid' | 'last' = 'last'): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    if (part === 'mid' && performance.now() - (lastAt.gift ?? -1e9) < 160) return;
    const f = 2550 * 2 ** ((Math.random() * 3.4 - 1.7 + (part === 'last' ? 1.4 : 0)) / 12);
    const long = { first: 0.55, mid: 0.36, last: 1 }[part];
    const hit = (at: number, k: number, g: number) => {
      for (const [m, a, d] of [[1, 0.024, 0.46], [1.006, 0.014, 0.4], [1.73, 0.024, 0.34], [2.33, 0.014, 0.24], [3.91, 0.006, 0.12]] as const) tone(c, f * k * m, at, d * long, a * g);
      noise(c, at, 0.014, 0.03 * g, 'highpass', 7000, 1, undefined, 0.001);
    };
    hit(t, 1, { first: 2.4, mid: 1.75, last: 1.95 }[part]);
    if (part === 'last') hit(t + 0.034 + Math.random() * 0.024, 1.09, 0.7);
  },
  /** 재화가 끌려갈 때 딸려 가는 여린 공기 */
  sip(dur: number): void {
    const c = once('sip', 200);
    if (!c) return;
    noise(c, c.currentTime, dur, 0.03, 'bandpass', 420, 0.8, 2100, dur * 0.7);
  },
  /** 카드 · 배지를 받았다: 맑은 종 셋이 오른다. small = 짧게 둘 (산 카드) */
  gift(small = false): void {
    const c = once('gift', 120);
    if (!c) return;
    const t = c.currentTime;
    (small ? [79, 84] : [72, 79, 84]).forEach((n, i) => bell(c, n, t + i * 0.085, small ? 0.6 : 1.0, 0.07));
  },
  /** 등급 돌멩이가 놓인다: 돌이 나무에 톡, 하나씩 높아진다 */
  ore(n: number): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 300 + n * 70, t, 0.09, 0.16, 'triangle', 170 + n * 40);
    tone(c, 1300 + n * 260, t, 0.12, 0.03, 'sine');
    noise(c, t, 0.03, 0.09, 'bandpass', 2100, 1.5, undefined, 0.002);
  },
  /** 펜으로 줄을 긋는다 */
  pen(): void {
    const c = once('pen', 80);
    if (!c) return;
    noise(c, c.currentTime, 0.24, 0.05, 'bandpass', 3200, 1.6, 4600, 0.03);
  },
  /** 판을 편다: 천을 쓸고, 조각들이 차례로 탁자에 놓인다 */
  spread(): void {
    const c = once('scene', 200);
    if (!c) return;
    const t = c.currentTime + 0.05;
    noise(c, t, 0.32, 0.1, 'lowpass', 520, 0.7, 1700, 0.12);
    for (const [d, f] of [[0.17, 230], [0.24, 270], [0.31, 200]] as const) {
      tone(c, f, t + d, 0.07, 0.09, 'triangle', f * 0.62);
      noise(c, t + d, 0.025, 0.04, 'lowpass', 1700, 1, undefined, 0.002);
    }
  },
  /** 판을 걷는다: 거꾸로 쓸어 낸다 */
  sweep(): void {
    const c = once('scene', 200);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.26, 0.09, 'lowpass', 1700, 0.7, 480, 0.05);
    tone(c, 190, t + 0.2, 0.08, 0.08, 'triangle', 120);
  },
  /** 덱에서 한 장이 떠난다: 종이가 공기를 스치는 여린 소리 (장마다 조금씩 다르다) */
  deal(n = 0): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const k = [1, 0.86, 1.12][n % 3] * (0.95 + Math.random() * 0.1);
    // 손끝이 종이를 미는 짧은 마찰. 결이 고르지 않게 두 번 겹친다
    const g = n % 3 === 1 ? 0.75 : 1;
    noise(c, t, 0.13, 0.105 * g, 'bandpass', 1500 * k, 0.8, 3000 * k, 0.014);
    noise(c, t + 0.034, 0.085, 0.06 * g, 'bandpass', 2900 * k, 1.1, 1900 * k, 0.01);
  },
  /** 여러 장이 잇달아 떠날 때 그 밑에 깔리는 한 번의 마찰 (장마다 내면 앞부분이 한꺼번에 몰린다) */
  fan(): void {
    const c = once('fan', 200);
    if (!c) return;
    noise(c, c.currentTime + 0.03, 0.5, 0.04, 'bandpass', 1250, 0.6, 2100, 0.1);
  },
  /** 마지막 장의 모서리가 탁자에 닿는다 */
  edge(): void {
    const c = once('edge', 60);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 560, t, 0.045, 0.06, 'triangle', 330);
    noise(c, t, 0.04, 0.09, 'bandpass', 2000, 0.9, 1200, 0.002);
  },
  /** 카드를 섞는다: 종이가 겹쳐 스치는 낮은 소리 (2026-12-26 만든 사람: 셔플이 공격적이다 → 톡톡 넘기는 소리를 줄였다) */
  riffle(k = 1): void {
    const c = once('riffle', 200);
    if (!c) return;
    const t = c.currentTime;
    // 한데 쓸어 모으고(0.36초), 덱을 탁 맞춘다(0.45초)
    noise(c, t, 0.38 * k, 0.12, 'bandpass', 950, 0.6, 2300, 0.12 * k);
    for (let i = 0; i < 6; i++) noise(c, t + (0.05 + i * 0.052 + Math.random() * 0.014) * k, 0.05, 0.05, 'bandpass', 1700 + Math.random() * 1100, 1, undefined, 0.006);
    tone(c, 330, t + 0.45 * k, 0.06, 0.12, 'triangle', 200);
    noise(c, t + 0.45 * k, 0.045, 0.16, 'bandpass', 1500, 0.9, 900, 0.002);
  },
  /** 유닛이 탁자에 선다: 나무에 닿는 묵직한 소리. heavy = 비용 6 이상 */
  land(heavy: boolean): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    if (heavy) {
      // 작은 스피커는 낮은 울림을 못 낸다: 그 위에 나무가 우는 소리와 모서리를 얹는다
      tone(c, 104, t, 0.3, 0.17, 'sine', 44);
      noise(c, t, 0.12, 0.09, 'lowpass', 700);
      tone(c, 430, t, 0.13, 0.085, 'triangle', 330);
      tone(c, 352, t + 0.004, 0.16, 0.05, 'sine', 318);
      noise(c, t, 0.034, 0.2, 'bandpass', 1450, 1.1, undefined, 0.002);
      return;
    }
    tone(c, 168, t, 0.14, 0.16, 'sine', 82);
    noise(c, t, 0.05, 0.08, 'lowpass', 1300);
    noise(c, t, 0.045, 0.16, 'bandpass', 1050, 0.9, 760, 0.002);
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
  // ── 효과 범주마다 하나씩 (2026-12-14: 강화·전술·능력에 소리가 거의 없었다. 비슷한 효과는 같은 소리) ──
  /** 강화 카드를 붙이거나 쓴다 (2026-12-15 만든 사람: 강화는 강화끼리 소리 통일. 착색만 처지는 소리가 나 어색했다): 딸깍 물리는 두 음 */
  equip(): void {
    const c = once('equip', 120);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.035, 0.07, 'bandpass', 3200, 2);
    tone(c, 587, t, 0.16, 0.05, 'triangle');
    tone(c, 880, t + 0.06, 0.22, 0.045, 'triangle');
    tone(c, 1175, t + 0.06, 0.18, 0.02);
  },
  /** 강해짐: 밝게 올라가는 두 음 */
  buff(): void {
    const c = once('buff');
    if (!c) return;
    const t = c.currentTime;
    tone(c, 660, t, 0.18, 0.05, 'triangle');
    tone(c, 990, t + 0.08, 0.26, 0.045, 'triangle');
    noise(c, t + 0.05, 0.2, 0.025, 'highpass', 6000);
  },
  /** 약해짐: 바람이 훅 빠지듯 높은 데서 낮게 쓸려 가는 소리 (2026-12-16 만든 사람이 견본 K5 '흩어지는 숨'으로 고름.
   *  전에는 톱니파가 330 → 196Hz로 미끄러지는 웅- 소리였다: '너무 별로'). 저격·서버 파수꾼·착색·전망대·미세플라스틱·눈부심·분리수거 등 */
  curse(): void {
    const c = once('curse');
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.3, 0.06, 'bandpass', 2200, 1.4, 450, 0.03);
  },
  /** 막음: 맑은 방패 소리 */
  ward(): void {
    const c = once('ward');
    if (!c) return;
    const t = c.currentTime;
    tone(c, 1760, t, 0.35, 0.05);
    tone(c, 2637, t, 0.25, 0.03);
    noise(c, t, 0.06, 0.04, 'bandpass', 4000, 3);
  },
  /** 튕겨냄(코팅·반사): 반짝이며 쓸고 지나가는 소리 */
  coat(): void {
    const c = once('coat');
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.4, 0.05, 'bandpass', 1800, 4, 8000);
    tone(c, 1320, t + 0.05, 0.3, 0.03);
    tone(c, 1980, t + 0.15, 0.3, 0.025);
  },
  /** 되돌림(회복·귀환·재부팅): 부드럽게 오르는 화음 */
  restore(): void {
    const c = once('restore');
    if (!c) return;
    const t = c.currentTime;
    [523, 659, 784].forEach((f, i) => tone(c, f, t + i * 0.07, 0.35, 0.04));
  },
  /** 바뀜(성형·업그레이드·대류·복제): 휘어 오르는 소리 */
  transform(): void {
    const c = once('transform');
    if (!c) return;
    const t = c.currentTime;
    tone(c, 300, t, 0.4, 0.05, 'sine', 620);
    tone(c, 304, t, 0.4, 0.04, 'triangle', 600);
    noise(c, t, 0.35, 0.025, 'bandpass', 900, 2, 2400);
  },
  /** 시간이 멈춤(사건의 지평선): 깊게 빨려 들어가는 소리 */
  halt(): void {
    const c = once('halt', 300);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 320, t, 1.1, 0.08, 'sine', 45);
    noise(c, t, 1.0, 0.08, 'lowpass', 2500, 0.7, 60);
  },
  /** 등장(찍어내기·되살리기·갈라지기): 솟아오르는 바람과 착지 */
  summon(): void {
    const c = once('summon');
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.3, 0.06, 'bandpass', 300, 1.2, 2200);
    tone(c, 140, t + 0.26, 0.18, 0.12, 'sine', 70);
  },
  /** 신기루가 떠오른다: 높은 유리 소리 셋이 살짝 흔들리며 겹친다 */
  mirage(): void {
    const c = once('mirage', 200);
    if (!c) return;
    const t = c.currentTime;
    [1568, 1976, 2349].forEach((f, i) => tone(c, f, t + i * 0.07, 0.55, 0.03, 'sine', f * 1.015));
    noise(c, t, 0.5, 0.02, 'bandpass', 3000, 2, 5200);
  },
  /** 신기루가 흩어진다: 높은 소리가 아래로 풀어진다 */
  dispel(): void {
    const c = once('dispel', 150);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 2349, t, 0.38, 0.035, 'sine', 1180);
    noise(c, t, 0.32, 0.03, 'highpass', 4200);
  },
  /** 옮김(성간 이동·해킹·반품): 휙 */
  warp(): void {
    const c = once('warp');
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.28, 0.07, 'bandpass', 2400, 1.5, 350);
  },
  /** 쓰러짐: 둔탁하게 무너진다 */
  death(): void {
    const c = once('death', 120);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 110, t, 0.3, 0.14, 'sine', 45);
    noise(c, t, 0.35, 0.1, 'lowpass', 500, 0.7, 120);
  },
  /** 큰 폭발(초신성·거신병 초호기) */
  boom(): void {
    const c = once('boom', 200);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 70, t, 0.9, 0.35, 'sine', 30);
    noise(c, t, 1.0, 0.3, 'lowpass', 1200, 0.6, 80);
  },
  /** 전기(과부하·연산 가속) */
  zap(): void {
    const c = once('zap', 200);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 1400, t, 0.25, 0.04, 'square', 180);
    noise(c, t, 0.3, 0.05, 'highpass', 3000);
  },
  /** 별의 죽음 카드가 생긴다: 모여드는 빛 */
  starForm(): void {
    const c = once('starForm', 200);
    if (!c) return;
    const t = c.currentTime;
    [784, 988, 1175, 1568].forEach((f, i) => tone(c, f, t + i * 0.06, 0.4, 0.03));
  },
  /** 중성자별: 맥동 */
  pulse(): void {
    const c = once('pulse', 200);
    if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 4; i++) tone(c, 220, t + i * 0.16, 0.12, 0.08, 'triangle');
    tone(c, 1760, t, 0.6, 0.02);
  },
  /** 블랙홀: 빨아들인다 */
  suck(): void {
    const c = once('suck', 200);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.9, 0.12, 'lowpass', 4000, 0.8, 60);
    tone(c, 240, t, 0.9, 0.1, 'sine', 35);
  },
  /** 헤일로가 자란다: 작은 종 */
  grow(): void {
    const c = once('grow', 150);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 1047, t, 0.4, 0.035);
    tone(c, 1568, t + 0.05, 0.35, 0.02);
  },
  /** 잔해(쌓임·모임·삼킴): 플라스틱 달그락 */
  rattle(): void {
    const c = once('rattle', 150);
    if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 5; i++) noise(c, t + i * 0.045 + Math.random() * 0.02, 0.04, 0.06, 'bandpass', 1500 + Math.random() * 1500, 5);
  },
  /** 쇠를 두드린다(용광로) */
  anvil(): void {
    const c = once('anvil', 120);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 1500, t, 0.5, 0.06, 'triangle');
    tone(c, 2250, t, 0.35, 0.04, 'triangle');
    noise(c, t, 0.04, 0.08, 'highpass', 4000);
  },
  /** 담금질: 치익 */
  sizzle(): void {
    const c = once('sizzle', 300);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.8, 0.07, 'highpass', 3500, 0.7, 6000);
  },
  /** 건축물이 선다 */
  build(): void {
    const c = once('build', 200);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 130, t, 0.2, 0.12, 'sine', 80);
    tone(c, 784, t + 0.12, 0.3, 0.035, 'triangle');
    tone(c, 1047, t + 0.2, 0.35, 0.03, 'triangle');
  },
  /** 건축물이 부서진다 */
  crumble(): void {
    const c = once('crumble', 200);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.7, 0.14, 'lowpass', 700, 0.6, 100);
    for (let i = 0; i < 4; i++) noise(c, t + 0.1 + i * 0.09, 0.06, 0.06, 'bandpass', 900 + Math.random() * 800, 4);
  },
  /** 땅을 점거했다 */
  capture(): void {
    const c = once('capture', 150);
    if (!c) return;
    const t = c.currentTime;
    tone(c, 880, t, 0.15, 0.035, 'triangle');
    tone(c, 1175, t + 0.07, 0.2, 0.03, 'triangle');
  },
  /** 덱 맨 위가 소멸(칩 버그) */
  burn(): void {
    const c = once('burn', 150);
    if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.45, 0.06, 'bandpass', 5000, 2, 1500);
    for (let i = 0; i < 4; i++) noise(c, t + Math.random() * 0.3, 0.02, 0.05, 'highpass', 6000);
  },
  /** 판에서 이겼다: 큰북 한 번 뒤 부드러운 호른 두 음 */
  victory(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + 0.03;
    const k = 1.25; // 견본 H1보다 1.25배 느리게
    // 큰북: 낮은 둥 + 위에 얹힌 울림 + 가죽 치는 소리
    const len = 0.6 * Math.sqrt(k);
    tone(c, 92, t, len, 0.45, 'sine', 77);
    tone(c, 138, t, len * 0.4, 0.081, 'sine', 120);
    burst(c, send(c), t, 0.05, 0.135, 'lowpass', 400);
    horn(c, 67, t + 0.13 * k, 0.16 * k, 0.144);
    // 긴 도는 1.25초에 닫는다 (끝 0.25초 동안 줄어든다)
    horn(c, 72, t + 0.31 * k, 1.25 - 0.31 * k, 0.162, 0.25);
  },
  /** 판에서 졌다: 천을 덮은 듯 낮게 스네어 두 번 */
  defeat(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + 0.03;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    f.connect(send(c));
    snare(c, f, t, 0.63, 1.2);
    snare(c, f, t + 0.42, 0.63, 1.4);
  },
  /** 라이프를 쳤다: 큰 북 */
  life(): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 90, t, 0.5, 0.4, 'sine', 40);
    noise(c, t, 0.3, 0.2, 'lowpass', 400);
  },

  // ── 뽑기 (연금술 가속기, 2026-12-26) ──
  /** 정수 결정 하나가 가속기로 빨려 든다. n번째마다 음이 오른다 */
  essIn(n: number): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    // 다섯 음계로 오르는 맑은 결정 소리 (전에는 0.08초 만에 끊겨 둔탁했다)
    const f = midi(83 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(n, 9)]) * (0.997 + Math.random() * 0.006);
    for (const [m, a, d] of [[1, 0.032, 0.5], [1.004, 0.016, 0.44], [2.76, 0.017, 0.3], [5.4, 0.006, 0.14]] as const) tone(c, f * m, t, d, a);
    noise(c, t, 0.02, 0.012, 'highpass', 6500, 1, undefined, 0.001);
  },
  /** 고리가 빨라진다: 낮은 웅 소리가 dur초 동안 높아진다. 터지기 직전에 soundCut으로 함께 접는다.
   *  52 → 230Hz로 미끄러지면 기계보다 경보음 같아 150Hz까지만 (아스트라) */
  charge(dur: number): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(160, t);
    f.frequency.exponentialRampToValueAtTime(1250, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.03, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.075, t + dur);
    f.connect(g).connect(send(c));
    for (const m of [1, 1.006, 2.003]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(52 * m, t);
      o.frequency.exponentialRampToValueAtTime(150 * m, t + dur);
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.2);
    }
  },
  /** 빛이 등급 한 칸 오른다: 0 언커먼 · 1 레어 · 2 유니크 */
  lift(n: number): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    bell(c, [74, 81, 86][n] ?? 74, t, 0.9 + n * 0.2, 0.085);
    if (n > 0) noise(c, t, 0.25, 0.03, 'highpass', 4000, 1, 9000);
  },
  /** 유니크를 예고하는 빛의 고동 */
  throb(n: number): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const k = n ? 1.41 : 1;
    tone(c, 75, t, 0.6, 0.12 * k, 'sine', 50);
    // 작은 스피커에서도 고동이 남게 가슴께의 울림을 얹는다
    tone(c, 360, t, 0.2, 0.034 * k, 'triangle', 300);
    bell(c, 86 + n * 2, t, 1.1, 0.03 * k);
  },
  /** 빛이 가운데로 모여 카드가 된다. 등급(0~2)이 낮으면 작게 */
  flare(n: number): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const k = [0.6, 0.8, 1][n] ?? 0.6;
    noise(c, t, 0.2 + n * 0.05, 0.2 * k, 'bandpass', 5200, 0.7, 700);
    tone(c, 96, t, 0.3, 0.16 * k, 'sine', 44);
  },
  /** 뽑은 카드의 재료가 한 번 닿는다: 네 세력이 같은 크기로 (전투의 소리를 빌려 쓰니 플라스틱은 강철보다 23dB 작았다) */
  accent(fac: string): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    if (fac === '강철') {
      for (const [f, a, d] of [[1500, 0.08, 0.2], [2260, 0.05, 0.15], [3140, 0.024, 0.1]] as const) tone(c, f, t, d, a, 'triangle');
      noise(c, t, 0.03, 0.12, 'bandpass', 2600, 1, undefined, 0.001);
    } else if (fac === '실리콘') {
      for (let i = 0; i < 4; i++) tone(c, 1900 * 0.8 ** i, t + i * 0.03, 0.045, 0.06, 'square', 1500 * 0.8 ** i);
      noise(c, t, 0.12, 0.08, 'bandpass', 4200, 2, 1500);
    } else if (fac === '플라스틱') {
      for (const [d, f] of [[0, 1700], [0.026, 1150], [0.075, 2100]] as const) {
        noise(c, t + d, 0.045, 0.4, 'bandpass', f, 3, undefined, 0.001);
        tone(c, f * 0.45, t + d, 0.05, 0.08, 'triangle', f * 0.32);
      }
    } else {
      for (let i = 0; i < 6; i++) tone(c, 2300 + Math.random() * 3000, t + i * 0.014 + Math.random() * 0.02, 0.13, 0.03);
      noise(c, t, 0.06, 0.105, 'highpass', 3600, 1, undefined, 0.001);
    }
  },
  /** 카드를 뒤집어 드러낸 순간의 화음. 등급이 오를수록 길고 넓다 */
  drawn(r: string): void {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + 0.01;
    if (r === 'U') {
      // 다른 소리를 덮지 않게 크기를 절반 남짓으로 (−14 → −20dB). 음은 그대로
      const k = 0.53;
      tone(c, 92, t, 0.8, 0.42 * k, 'sine', 62);
      burst(c, send(c), t, 0.06, 0.13 * k, 'lowpass', 420);
      horn(c, 60, t + 0.08, 0.3, 0.09 * k);
      horn(c, 67, t + 0.3, 0.3, 0.1 * k);
      horn(c, 72, t + 0.52, 1.3, 0.12 * k, 0.4);
      horn(c, 76, t + 0.52, 1.3, 0.07 * k, 0.4);
      [84, 88, 91, 96].forEach((n, i) => bell(c, n, t + 0.55 + i * 0.09, 1.3, 0.05 * k));
    } else if (r === 'R') [69, 74, 78, 81, 86].forEach((n, i) => bell(c, n, t + i * 0.075, 1.0, 0.075));
    else [74, 81].forEach((n, i) => bell(c, n, t + i * 0.09, 0.8, 0.08));
  },
};

// ── 소리마다의 크기 (dB) ──
// 가장 큰 0.1초의 크기로 맞춘 기준 (아스트라의 제안): 자주 누르는 것 −40, 손패 나눠 주기 −35, 놓기 −29 · 무거운 놓기 −25, 보상 −28,
// 심장 −21, 유니크와 승리 −19, 패배 −23. 결과 소리의 음과 박자는 만든 사람이 고른 그대로이고 크기만 맞춘다.
const LEVEL: Record<string, number> = {
  tap: 1.5, tick: 6.5, open: 2.5, shut: 2.5, turn: 2.5, pick: 6.5, put: 4.5, pen: 5.5,
  deal: 6, edge: 7.5, card: 5.5, land: 0, sip: 8.5, gift: -2,
  charge: -5.5, throb: -2, accent: 5, drawn: 0,
  life: -3, boom: -3, rattle: 14, victory: -4.8,
};
/** 탁자에 닿는 것: 가까운 반사를 붙인다. 단추에는 붙이지 않는다 */
const NEAR = new Set(['deal', 'fan', 'edge', 'riffle', 'land', 'card', 'coin', 'clink', 'ore', 'topple', 'spread', 'sweep', 'anvil', 'accent', 'crack', 'heartbreak', 'build', 'crumble', 'rattle']);
/** 하루에 수백 번 듣는 것: 부를 때마다 음높이 ±2%, 크기 ±0.8dB 다르게 */
const OFTEN = new Set(['tap', 'tick', 'open', 'shut', 'turn', 'pick', 'put', 'card', 'deal', 'edge']);
for (const [name, play] of Object.entries(sfx) as [string, (...a: unknown[]) => void][]) {
  (sfx as Record<string, unknown>)[name] = (...a: unknown[]) => {
    const c = ready();
    if (!c) return;
    const g = c.createGain();
    const vary = OFTEN.has(name);
    g.gain.value = db((LEVEL[name] ?? 0) + (vary ? Math.random() * 1.6 - 0.8 : 0));
    g.connect(NEAR.has(name) ? deskOf(c).near : deskOf(c).dry);
    out = g;
    bend = vary ? 0.98 + Math.random() * 0.04 : 1;
    try {
      play(...a);
    } finally {
      out = null;
      bend = 1;
    }
  };
}
