'use strict';
// Exercise scheduling and lifecycle without a speaker or network connection.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const test = require('node:test'), assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../prototype/audio.js'), 'utf8');

function sandbox({storage = new Map(), apple = false, unavailable = false, noStore = false, interrupted = false} = {}) {
  let clock = 1, ctx;
  const sources = [], events = new Map(), stateEvents = {}, apiEvents = {};
  const doc = {hidden: false, addEventListener(k, fn) { events.set(k, fn); }};
  const w = {navigator: {userActivation: {isActive: false}}, addEventListener(k, fn) { apiEvents[k] = fn; }};
  Object.defineProperty(w, 'localStorage', {get() {
    if (noStore) throw Error('blocked');
    return {getItem(k) { return storage.get(k); }, setItem(k, v) { storage.set(k, v); }};
  }});
  const param = value => ({
    value, events: [],
    schedule(kind, v, t) { assert(Number.isFinite(v) && Number.isFinite(t) && t >= 0); this.events.push([kind, v, t]); },
    setValueAtTime(v, t) { this.schedule('set', v, t); },
    linearRampToValueAtTime(v, t) { this.schedule('linear', v, t); },
    exponentialRampToValueAtTime(v, t) { assert(v > 0); this.schedule('exp', v, t); },
    cancelScheduledValues() {}
  });
  const node = () => ({out: null, connect(other) { this.out = other; }, disconnect() { this.out = null; }});
  const src = type => {
    const s = Object.assign(node(), {type, frequency: param(440), started: null, stops: [],
      start(t, off) { assert.equal(this.started, null); this.started = t; this.off = off; },
      stop(t) { assert.notEqual(this.started, null); this.stops.push(t); }});
    sources.push(s); return s;
  };
  class AC {
    constructor() { ctx = this; this.state = interrupted ? 'interrupted' : 'suspended'; this.sampleRate = 44100; this.destination = node(); }
    get currentTime() { return clock; }
    addEventListener(k, fn) { stateEvents[k] = fn; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createBuffer(c, n, sr) { assert.equal(c, 1); assert.equal(sr, 44100); const data = new Float32Array(n); return {getChannelData() { return data; }}; }
    createGain() { return Object.assign(node(), {gain: param(1)}); }
    createBiquadFilter() { return Object.assign(node(), {Q: param(1), frequency: param(440)}); }
    createBufferSource() { return src('buffer'); }
    createOscillator() { return src('sine'); }
  }
  if (!unavailable) w[apple ? 'webkitAudioContext' : 'AudioContext'] = AC;
  vm.runInNewContext(source, {window: w, document: doc});
  function gesture(kind = 'pointerup') {
    w.navigator.userActivation.isActive = true;
    events.get(kind)({isTrusted:true});
    w.navigator.userActivation.isActive = false;
  }
  function tick(dt) {
    clock += dt;
    for(const s of sources) {
      const end = s.stops.at(-1) ?? (s.type === 'buffer' && !s.stops.length ? s.started + 1/44100 : Infinity);
      if (end <= clock && !s.done) { s.done = true; s.onended?.(); }
    }
  }
  return {s: w.DuelSound, sources, doc, w, events, stateEvents, apiEvents, gesture, tick, get ctx() {return ctx;}};
}

test('audio never queues before a gesture and falls back to webkitAudioContext', async () => {
  const a = sandbox({apple: true, interrupted: true});
  assert.equal(a.s.play('hit'), false);
  assert.equal(await a.s.unlock(), false);
  assert.equal(a.ctx, undefined);
  a.events.get('click')({isTrusted:false});
  assert.equal(a.ctx, undefined);
  a.gesture('touchend');
  assert.equal(await a.s.unlock(), true);
  assert.equal(a.sources.length, 1, 'only a single silent one-frame priming buffer');
  assert.equal(a.s.play('constructor'), false);
  assert.equal(a.s.play(null), false);
});

test('all nine cues have bounded finite attacks, releases, durations and per-cue rate limits', () => {
  const a = sandbox(); a.gesture();
  for (const name of ['place','shuffle','roll','land','hit','counter','break','win','lose']) {
    const n = a.sources.length, now = a.ctx.currentTime;
    assert(a.s.play(name), name);
    assert(!a.s.play(name), name + ' cooldown');
    const voices = a.sources.slice(n);
    assert(voices.length >= 2 && voices.length <= 12, name);
    for (const src of voices) {
      assert(src.started >= now && src.stops.at(-1) > src.started && src.stops.at(-1) < now + 1);
      const env = src.out.gain || src.out.out.gain;
      assert.deepEqual(env.events.map(e => e[0]), ['set','linear','exp','linear']);
      assert.equal(env.events[0][1], 0); assert.equal(env.events.at(-1)[1], 0);
      assert(env.events[1][1] < 0.4 && env.events[1][2] > env.events[0][2]);
    }
    a.tick(1.1);
    assert(voices.every(v => v.done && v.out === null), name);
  }
});

test('landing replaces a roll; when full, a new cue retires the oldest of three', () => {
  const a = sandbox(); a.gesture();
  const n = a.sources.length; a.s.play('roll');
  const rolling = a.sources.slice(n);
  a.s.play('land'); assert(rolling.every(x => x.stops.at(-1) < a.ctx.currentTime + .020));
  a.tick(1); const start = a.sources.length; a.s.play('place');
  const placed = a.sources.slice(start);
  a.s.play('shuffle'); a.s.play('hit'); a.s.play('counter');
  assert(placed.every(x => x.stops.at(-1) < a.ctx.currentTime + .020));
});

test('mute persists across reloads; mute, page hiding and interruptions discard prior cues', () => {
  const storage = new Map(), a = sandbox({storage}); a.gesture(); a.s.play('roll');
  assert(a.s.toggle()); assert(!a.s.play('land')); assert(sandbox({storage}).s.muted());
  const n = a.sources.length; assert(!a.s.toggle()); assert.equal(a.sources.length,n); a.tick(1);
  assert(!sandbox({storage}).s.muted());
  for (const method of ['hidden','pagehide','interrupted']) {
    const begin = a.sources.length; a.s.play('roll');
    if (method === 'hidden') { a.doc.hidden=true; a.events.get('visibilitychange')(); assert(!a.s.play('land')); a.doc.hidden=false; }
    if (method === 'pagehide') a.apiEvents.pagehide();
    if (method === 'interrupted') { a.ctx.state='interrupted'; a.stateEvents.statechange(); a.gesture(); }
    const samples = a.sources.slice(begin).filter(x => x.stops.length);
    assert(samples.every(x => x.stops.at(-1) <= a.ctx.currentTime));
    a.tick(1);
  }
});

test('missing Web Audio and forbidden storage leave the rest of the game operational', async () => {
  const a = sandbox({noStore:true,unavailable:true}); a.gesture();
  assert(!await a.s.unlock()); assert(!a.s.play('place')); assert(a.s.toggle()); assert(!a.s.toggle());
});
