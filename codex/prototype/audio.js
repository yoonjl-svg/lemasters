/* Le Masters · Short, locally synthesized tabletop sounds. */
(function (w, doc) {
  'use strict';
  if (w.DuelSound) return;

  const pref = 'lemasters.duel.sound.muted.v1';
  const masterLevel = 0.55, floor = 0.0001;
  const cooldown = {place: 0.08, shuffle: 0.28, roll: 0.34, land: 0.10,
    hit: 0.09, counter: 0.12, break: 0.20, win: 1, lose: 1};
  const groups = new Set(), last = Object.create(null);
  let muted = false, ctx, bus, grain, primed = false, seed = 721331;
  try { muted = w.localStorage.getItem(pref) === '1'; } catch (_) {}

  function rand() { // Independent of the dice and of any replay seed.
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function disconnect(n) { if (n) { try { n.disconnect(); } catch (_) {} } }
  function wake() {
    if (muted || doc.hidden) return Promise.resolve(false);
    if (ctx && ctx.state === 'running' && primed) return Promise.resolve(true);
    const Activation = w.navigator && w.navigator.userActivation;
    if (Activation && !Activation.isActive) return Promise.resolve(false);
    try {
      if (!ctx || ctx.state === 'closed') {
        const AC = w.AudioContext || w.webkitAudioContext;
        if (!AC) return Promise.resolve(false);
        ctx = new AC();
        ctx.addEventListener('statechange', () => {
          if (ctx.state !== 'running' && groups.size) silence(true);
        });
        bus = ctx.createGain();
        bus.gain.value = masterLevel;
        bus.connect(ctx.destination);
        const length = Math.ceil(ctx.sampleRate * 0.55);
        grain = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = grain.getChannelData(0);
        let prev = 0;
        for (let i = 0; i < length; i++) {
          const white = rand() * 2 - 1;
          prev += 0.30 * (white - prev);
          data[i] = white * 0.60 + prev * 0.40;
        }
        primed = false;
      }
      // Resume and start a silent buffer in the input handler itself for iOS.
      const resuming = ctx.state === 'running' ? undefined : ctx.resume();
      if (!primed || ctx.state !== 'running') {
        const silence = ctx.createBufferSource();
        silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silence.connect(bus);
        silence.onended = () => disconnect(silence);
        silence.start(0);
        primed = true;
      }
      // A fresh trusted touch may retry a resume that an earlier touch did not unlock.
      return Promise.resolve(resuming).then(() => ctx.state === 'running', () => false);
    } catch (_) { return Promise.resolve(false); }
  }

  function stopGroup(g, hard) {
    groups.delete(g);
    const t = ctx.currentTime;
    if (hard || ctx.state !== 'running') disconnect(g.output);
    else {
      g.output.gain.cancelScheduledValues(t);
      g.output.gain.setValueAtTime(g.output.gain.value, t);
      g.output.gain.linearRampToValueAtTime(0, t + 0.012);
    }
    for (const s of g.sources) {
      try { s.stop(hard ? t : t + 0.014); } catch (_) {}
    }
  }
  function silence(hard) {
    for (const g of groups) stopGroup(g, hard);
    for (const key in last) delete last[key];
  }
  function toggle() {
    muted = !muted;
    try { w.localStorage.setItem(pref, muted ? '1' : '0'); } catch (_) {}
    if (muted && ctx) silence(false);
    if (!muted) wake();
    return muted;
  }
  function voice(g, src, filter, when, duration, level, attack, offset) {
    const env = ctx.createGain(), t = g.start + when, end = t + duration;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + Math.min(attack, duration * 0.35));
    env.gain.exponentialRampToValueAtTime(floor, end);
    env.gain.linearRampToValueAtTime(0, end + 0.002);
    if (filter) { src.connect(filter); filter.connect(env); }
    else src.connect(env);
    env.connect(g.output);
    g.sources.add(src);
    src.onended = () => {
      disconnect(src); disconnect(filter); disconnect(env);
      g.sources.delete(src);
      if (!g.sources.size) { groups.delete(g); disconnect(g.output); }
    };
    if (offset === undefined) src.start(t);
    else src.start(t, offset);
    src.stop(end + 0.004);
  }
  function tone(g, t, f1, f2, dur, loud, type, attack) {
    const s = ctx.createOscillator();
    s.type = type || 'sine';
    s.frequency.setValueAtTime(f1, g.start + t);
    s.frequency.exponentialRampToValueAtTime(f2, g.start + t + dur);
    voice(g, s, null, t, dur, loud, attack || 0.005);
  }
  function paper(g, t, f1, f2, dur, loud, attack) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = grain; f.type = 'bandpass'; f.Q.value = 0.80;
    f.frequency.setValueAtTime(f1, g.start + t);
    f.frequency.exponentialRampToValueAtTime(f2, g.start + t + dur);
    voice(g, s, f, t, dur, loud, attack || 0.008, rand() * 0.22);
  }
  function knock(g, t, pitch, loud) {
    tone(g, t, pitch, pitch * 0.53, 0.055, loud, 'triangle', 0.003);
    paper(g, t, 1540, 750, 0.037, loud * 1.1, 0.003);
  }
  function note(g, t, pitch, loud, duration) {
    tone(g, t, pitch, pitch * 0.998, duration, loud, 'sine', 0.013);
    tone(g, t, pitch * 2, pitch * 1.995, duration * 0.55, loud * 0.17, 'sine', 0.009);
  }
  const cues = {
    place(g) {
      paper(g, 0, 1800, 720, 0.105, 0.26, 0.012);
      tone(g, 0.029, 205, 113, 0.095, 0.15, 'triangle');
    },
    shuffle(g) {
      [0, 0.062, 0.125, 0.20].forEach((t, i) => {
        paper(g, t, i % 2 ? 1250 : 1880, i % 2 ? 1800 : 850, 0.105, 0.27, 0.015);
      });
    },
    roll(g) {
      [0, 0.04, 0.095, 0.161, 0.241, 0.335].forEach((t, i) =>
        knock(g, t, 425 + rand() * 175, 0.14 - 0.009 * i));
    },
    land(g) {
      knock(g, 0, 450, 0.20); knock(g, 0.053, 355, 0.11);
      tone(g, 0.005, 200, 116, 0.135, 0.17);
    },
    hit(g) {
      paper(g, 0, 1430, 490, 0.125, 0.36, 0.004);
      tone(g, 0.008, 245, 88, 0.165, 0.23, 'triangle');
    },
    counter(g) {
      paper(g, 0, 760, 1790, 0.063, 0.26);
      tone(g, 0.042, 355, 180, 0.11, 0.20, 'triangle');
      paper(g, 0.047, 1970, 830, 0.093, 0.24);
    },
    break(g) {
      paper(g, 0, 1650, 600, 0.18, 0.36, 0.004);
      knock(g, 0.033, 480, 0.15); knock(g, 0.11, 315, 0.12);
      paper(g, 0.158, 1150, 400, 0.14, 0.19);
    },
    win(g) {
      note(g, 0, 293.66, 0.15, 0.24); note(g, 0.13, 369.99, 0.14, 0.27);
      note(g, 0.27, 440, 0.16, 0.42);
    },
    lose(g) {
      note(g, 0, 293.66, 0.14, 0.27); note(g, 0.16, 261.63, 0.12, 0.28);
      note(g, 0.32, 220, 0.13, 0.40);
    }
  };

  function play(key) {
    if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(cues, key) ||
        muted || doc.hidden || !ctx || !primed || ctx.state !== 'running') return false;
    const now = ctx.currentTime;
    if (last[key] !== undefined && now - last[key] < cooldown[key]) return false;
    let g;
    try {
      for (const old of groups) {
        if (key === 'win' || key === 'lose' || (key === 'land' && old.key === 'roll')) stopGroup(old, false);
      }
      while (groups.size >= 3) stopGroup(groups.values().next().value, false);
      g = {key, start: now + 0.004, output: ctx.createGain(), sources: new Set()};
      g.output.connect(bus); groups.add(g);
      cues[key](g); last[key] = now;
      return true;
    } catch (_) { if (g) stopGroup(g, true); return false; }
  }

  function onGesture(event) {
    if (event.isTrusted && (!ctx || !primed || ctx.state !== 'running')) wake();
  }
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
    doc.addEventListener(type, onGesture, {capture: true, passive: true});
  }
  doc.addEventListener('visibilitychange', () => { if (doc.hidden && ctx) silence(true); });
  w.addEventListener('pagehide', () => { if (ctx) silence(true); });
  w.DuelSound = Object.freeze({unlock: wake, play, toggle, muted: () => muted});
})(window, document);
