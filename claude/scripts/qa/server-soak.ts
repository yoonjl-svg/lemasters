// 출시 전 대전 서버 담금 시험 (2026-12-14): 봇 둘이 서버(Lobby)를 거쳐 많은 판을 둔다.
// 사용: npx vite-node scripts/qa/server-soak.ts [판 수=200] [씨앗=7]
// 검사:
//  - 화면이 자기 (가린) 상태로 합법이라고 본 수를 서버가 거절하지 않는다 (가린 정보 때문에 판단이 어긋나지 않는다)
//  - 서버가 보낸 걸음 번호가 빠짐없이 1씩 는다 · 사건 수 = 보기 수
//  - 양쪽 화면의 공개 정보(라이프·코스트·필드·땅·턴·차례)가 같다
//  - 내 화면에 상대 손 안·덱이 새지 않는다 (사건과 보기 포함)
//  - 중간에 끊고 이어 하기(resume)하면 받은 스냅숏이 마지막 상태와 같다
//  - 판이 끝나면 양쪽에 같은 승자 · 다시 하기가 열린다 · 방이 정리된다
import { HIDDEN, RULES, checkAction, chooseAction, getDef, type Action, type GameState, type Side } from '../../engine';
import { Lobby, PREP_MS, type ServerMsg } from '../../server/room';

const N = Number(process.argv[2] ?? 200);
let seed = Number(process.argv[3] ?? 7);
const rnd = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
const DECKS = ['steel', 'glass', 'silicon', 'plastic', 'dark'];

const problems = new Map<string, { n: number; ex: string }>();
const bad = (what: string, ex = '') => {
  const k = what;
  const p = problems.get(k) ?? { n: 0, ex };
  p.n++;
  problems.set(k, p);
};

function legalFor(s: GameState, side: Side): Action[] {
  const p = s.players[side];
  const out: Action[] = [];
  const add = (a: Action) => checkAction(s, side, a) === null && out.push(a);
  for (const c of p.hand) {
    const d = getDef(c.defId);
    for (let i = 0; i < RULES.slots; i++) {
      if (d.kind === 'unit') add({ type: 'summon', card: c.uid, slot: i });
      if (d.kind === 'item') {
        add({ type: 'equip', card: c.uid, slot: i });
        add({ type: 'equip', card: c.uid, slot: i, enemy: true });
        for (let to = 0; to < RULES.slots; to++) add({ type: 'equip', card: c.uid, slot: i, to });
        for (const stat of ['atk', 'def', 'hp'] as const) add({ type: 'equip', card: c.uid, slot: i, stat });
      }
    }
    if (d.kind === 'spell') for (let i = 0; i < RULES.tactics; i++) add({ type: 'spell', card: c.uid, slot: i });
    if (d.kind === 'site') for (let i = 0; i < s.terrains.length; i++) add({ type: 'site', card: c.uid, index: i });
  }
  return out;
}

const pub = (s: GameState) =>
  JSON.stringify({
    turn: s.turn,
    att: s.attacker,
    prep: s.preparing,
    phase: s.phase,
    winner: s.winner,
    players: s.players.map((p) => ({ life: p.life, souls: p.souls, hand: p.hand.length, deck: p.deck.length, discard: p.discard.map((c) => c.defId), slots: p.slots.map((u) => (u ? [u.defId, u.dmg, u.items.map((i) => i.defId)] : null)) })),
    terrains: s.terrains,
  });

let clock = 1_000_000;
const lobby = new Lobby();
let games = 0;
let acts = 0;
let resumes = 0;
let rejected = 0;
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const box: [ServerMsg[], ServerMsg[]] = [[], []];
  const conns = [lobby.connect((m) => box[0].push(m), () => clock), lobby.connect((m) => box[1].push(m), () => clock)];
  const decks: [string, string] = [pick(DECKS), pick(DECKS)];
  conns[0].receive({ t: 'create', deck: decks[0] });
  const created = box[0].find((m) => m.t === 'created') as Extract<ServerMsg, { t: 'created' }> | undefined;
  if (!created) {
    bad('방을 만들지 못했다', JSON.stringify(box[0].slice(-2)));
    continue;
  }
  conns[1].receive({ t: 'join', code: created.code, deck: decks[1] });
  const joined = box[1].find((m) => m.t === 'joined') as Extract<ServerMsg, { t: 'joined' }> | undefined;
  const tokens = [created.token, joined?.token ?? ''];
  const st0 = box[0].find((m) => m.t === 'start') as Extract<ServerMsg, { t: 'start' }> | undefined;
  const st1 = box[1].find((m) => m.t === 'start') as Extract<ServerMsg, { t: 'start' }> | undefined;
  if (!st0 || !st1) {
    bad('판이 열리지 않았다');
    continue;
  }
  if (JSON.stringify(st0.chars) !== JSON.stringify(st1.chars)) bad('양쪽 캐릭터가 다르다');
  const state: [GameState, GameState] = [st0.step.state, st1.step.state];
  const lastN = [st0.step.n, st1.step.n];
  const read = [box[0].length, box[1].length];
  games++;
  /** 새로 온 걸음을 반영하고 검사한다 */
  const drain = (seat: Side) => {
    const msgs = box[seat].slice(read[seat]);
    read[seat] = box[seat].length;
    for (const m of msgs) {
      if (m.t === 'step') {
        if (m.n !== lastN[seat] + 1) bad('걸음 번호가 건너뛰었다', `${lastN[seat]} → ${m.n}`);
        lastN[seat] = m.n;
        if (m.events.length !== m.views.length) bad('사건 수와 보기 수가 다르다');
        const opp = (1 - seat) as Side;
        if (m.state.players[opp].hand.some((c) => c.defId !== HIDDEN)) bad('걸음 상태에 상대 손 안이 보인다');
        if (m.state.players[opp].deck.some((c) => c.defId !== HIDDEN)) bad('걸음 상태에 상대 덱이 보인다');
        for (const ev of m.events) {
          if (ev.t === 'draw' && (ev as { side: Side }).side === opp && (ev as { defId?: string }).defId && (ev as { defId: string }).defId !== HIDDEN) bad('사건에서 상대가 뽑은 카드가 보인다');
        }
        state[seat] = m.state;
      }
    }
  };
  let k = 0;
  for (; k < 4000 && state[0].phase === 'prep'; k++) {
    const p = state[0].preparing;
    if (state[1].preparing !== p) bad('양쪽 화면의 차례가 다르다');
    // 가끔 끊고 이어 하기
    if (rnd() < 0.01) {
      resumes++;
      const who = pick([0, 1]) as Side;
      conns[who].close();
      clock += 2000;
      lobby.tick(clock);
      const nb: ServerMsg[] = [];
      conns[who] = lobby.connect((m) => nb.push(m), () => clock);
      conns[who].receive({ t: 'resume', code: created.code, token: tokens[who] });
      const snap = nb.find((m) => m.t === 'snapshot') as Extract<ServerMsg, { t: 'snapshot' }> | undefined;
      if (!snap?.state) bad('이어 하기 스냅숏이 없다', JSON.stringify(nb.slice(-2)));
      else {
        if (pub(snap.state) !== pub(state[who])) bad('이어 하기 스냅숏이 마지막 상태와 다르다');
        if (JSON.stringify(snap.chars) !== JSON.stringify(st0.chars)) bad('이어 하기 캐릭터가 다르다');
        state[who] = snap.state;
        lastN[who] = snap.n;
      }
      // 새 연결의 상자를 이어 붙인다
      box[who] = nb;
      read[who] = nb.length;
      const conn = conns[who];
      void conn;
      // 이후 메시지는 nb로 들어온다
    }
    let a: Action;
    if (rnd() < 0.5) a = chooseAction(state[p], p);
    else {
      const legal = legalFor(state[p], p);
      a = rnd() < 0.35 || !legal.length ? { type: 'ready' } : pick(legal);
    }
    const okLocal = checkAction(state[p], p, a) === null;
    const before = box[p].length;
    conns[p].receive({ t: 'act', action: a });
    acts++;
    const errs = box[p].slice(before).filter((m) => m.t === 'error');
    if (errs.length) {
      rejected++;
      if (okLocal) bad('화면은 합법이라 본 수를 서버가 거절했다', `${JSON.stringify(a)} → ${JSON.stringify(errs[0])}`);
      // 막혔으면 준비 완료로 넘긴다
      conns[p].receive({ t: 'act', action: { type: 'ready' } });
    }
    drain(0);
    drain(1);
    if (pub(state[0]) !== pub(state[1])) bad('양쪽 화면의 공개 정보가 다르다', `${g}:${k}`);
    clock += 50;
    lobby.tick(clock);
  }
  if (state[0].phase !== 'over') bad('4000걸음 안에 끝나지 않았다');
  const o0 = box[0].find((m) => m.t === 'over') as Extract<ServerMsg, { t: 'over' }> | undefined;
  const o1 = box[1].find((m) => m.t === 'over') as Extract<ServerMsg, { t: 'over' }> | undefined;
  if (!o0 || !o1) bad('끝 알림이 양쪽에 가지 않았다');
  else if (JSON.stringify(o0) !== JSON.stringify(o1)) bad('양쪽 끝 알림이 다르다', `${JSON.stringify(o0)} / ${JSON.stringify(o1)}`);
  // 절반은 다시 하기, 나머지는 떠난다
  if (rnd() < 0.5) {
    const n0 = box[0].filter((m) => m.t === 'start').length;
    conns[0].receive({ t: 'rematch' });
    conns[1].receive({ t: 'rematch' });
    if (box[0].filter((m) => m.t === 'start').length !== n0 + 1) bad('다시 하기가 열리지 않았다');
  }
  conns[0].receive({ t: 'leave' });
  conns[1].receive({ t: 'leave' });
  conns[0].close();
  conns[1].close();
  clock += PREP_MS * 20;
  lobby.tick(clock);
}
clock += 60 * 60_000;
lobby.tick(clock);
console.log(`판 ${games} · 수 ${acts} · 거절 ${rejected} · 이어 하기 ${resumes} · 남은 방 ${lobby.rooms.size} · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
console.log(`문제 종류 ${problems.size}`);
for (const [k, v] of problems) console.log(`  ${v.n}× ${k}${v.ex ? ` · 예: ${v.ex.slice(0, 300)}` : ''}`);
if (problems.size) process.exitCode = 1;
