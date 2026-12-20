// 친구 대전 서버의 방 관리 (2026-12-04, 1단계: 초대 링크로 들어가는 실시간 대전).
// - 서버가 판을 쥔다: 행동을 받아 규칙 엔진으로 검사·적용하고, 각자에게는 볼 수 있는 것만 보낸다 (getView·eventFor·redactState).
// - 동전과 뽑기의 난수는 서버에만 있다.
// - 전송 방식과 상관없는 순수한 로직이다. Node(ws)는 server/main.ts가 붙이고, 다른 곳(Cloudflare 등)에도 같은 것을 붙일 수 있다.
// - 시계는 tick(now)로 돈다 (밖에서 1초마다 부른다).
import {
  ALL_DECKS,
  listProblems,
  type CardList,
  applyAction,
  checkAction,
  createGame,
  DICE_EDGE,
  eventFor,
  getView,
  other,
  redactState,
  type Action,
  type GameEvent,
  type GameState,
  type Side,
  type StepResult,
} from '../engine';
import { charactersOf } from '../engine/characters';

/** 한 번 준비할 때 주는 시간 (공격 쪽이 먼저 놓고, 방어 쪽이 보고 응수한다) */
export const PREP_MS = 65_000;
/** 상대의 수를 재생해 보는 동안 기다려 주는 최대 시간 (화면이 다 봤다고 알리면 그때부터 준비 시간이 간다) */
export const PLAYBACK_MS = 120_000;
/** 끊긴 채 이만큼 지나면 기권으로 본다 */
export const RECONNECT_MS = 120_000;
/** 초대 링크가 유효한 시간 */
export const JOIN_TTL_MS = 15 * 60_000;
/** 끝난 판을 다시 하기 위해 남겨 두는 시간 */
export const OVER_TTL_MS = 10 * 60_000;
/** 연달아 시간이 다 되면 기권 */
export const MAX_TIMEOUTS = 3;

/** 고른 난수 */
const rand = (n: number): number => {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] % n;
};
/** 방 코드: 숫자 4글자 (만든 사람 2026-12-04: 숫자 4글자로만 통일. 2026-12-13: 숫자 패드에 0이 없어 1~9로만 만든다) */
const makeCode = () => Array.from({ length: 4 }, () => 1 + rand(9)).join('');
/** 방 코드 다듬기: 숫자만 */
export const normCode = (s: unknown) => String(s ?? '').replace(/[^0-9]/g, '');
export const codeOk = (c: string) => /^[0-9]{4}$/.test(c);
const makeToken = () => Array.from({ length: 4 }, () => rand(2 ** 31).toString(36)).join('');
// 숨은 덱(암흑물질)은 '무작위'로 뽑혀 들어오므로 모든 덱을 받는다
const deckOk = (id: unknown): id is string => typeof id === 'string' && ALL_DECKS.some((d) => d.id === id);
/** 직접 짠 덱의 카드 목록 (2026-12-19): 없으면 기본 덱. 있으면 그 기본 덱으로 짠 규칙에 맞는 목록이어야 한다 */
function listOk(deck: string, list: unknown): list is CardList | undefined {
  if (list === undefined) return true;
  if (!Array.isArray(list) || list.length > 60) return false;
  if (!list.every((x) => Array.isArray(x) && x.length === 2 && typeof x[0] === 'string' && Number.isInteger(x[1]) && x[1] >= 0 && x[1] <= 9)) return false;
  return listProblems(deck, list as CardList).length === 0;
}

export type Send = (msg: ServerMsg) => void;

/** 화면 → 서버 */
export type ClientMsg =
  | { t: 'create'; deck: string; list?: CardList; code?: string; name?: string; luck?: boolean }
  | { t: 'join'; code: string; deck: string; list?: CardList; name?: string; luck?: boolean }
  | { t: 'resume'; code: string; token: string }
  | { t: 'act'; action: Action }
  | { t: 'idle'; n: number }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'ping' }
  /** 지휘관의 말 (감정 표현과 상황 대사): 대사 묶음 이름과 그 안의 몇 번째 줄. 말하는 쪽 화면이 정해 상대에게 그대로 보인다.
   *  re = 상대 감정 표현에 대한 자동 답 (받는 쪽은 이것에 다시 자동으로 답하지 않는다) */
  | { t: 'talk'; key: string; i: number; re?: boolean };

/** 한 사람에게 보내는 한 걸음: 사건과 사건마다의 화면, 그 사람이 볼 수 있게 가린 최종 상태 */
export interface StepMsg {
  t: 'step';
  n: number;
  by: Side | null;
  kind: Action['type'] | 'start' | 'forfeit';
  auto?: boolean;
  events: GameEvent[];
  views: ReturnType<typeof getView>[];
  state: GameState;
}

/** 서버 → 화면 */
export type ServerMsg =
  | { t: 'created'; code: string; token: string; seat: Side }
  | { t: 'joined'; code: string; token: string; seat: Side }
  | { t: 'start'; seat: Side; decks: [string, string]; chars?: [string, string]; names?: [string, string]; step: StepMsg }
  | StepMsg
  | { t: 'snapshot'; seat: Side; decks: [string, string] | null; chars?: [string, string] | null; names?: [string, string]; status: Room['status']; state: GameState | null; n: number; peer: boolean; rematch: [boolean, boolean]; reason: string | null }
  | { t: 'clock'; seat: Side; deadline: number | null; now: number }
  | { t: 'peer'; connected: boolean }
  | { t: 'over'; winner: Side; reason: OverReason }
  | { t: 'rematch'; want: [boolean, boolean] }
  | { t: 'error'; msg: string; code?: string }
  | { t: 'pong'; now: number }
  | { t: 'talk'; seat: Side; key: string; i: number; re?: boolean };

export type OverReason = 'life' | 'forfeit' | 'timeout' | 'left';
/** 받은 이름을 다듬는다 (화면의 이름 규칙과 같게: 공백 하나로, 10글자까지) */
const cleanName = (x: unknown): string => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 10) : '');

interface Seat {
  token: string;
  deck: string;
  /** 직접 짠 덱의 카드 목록 (없으면 기본 덱) */
  list?: CardList;
  /** 화면에 쓴 이름 (2026-12-20: 멀티플레이 상대별 전적). 옛 화면은 보내지 않는다 */
  name?: string;
  /** 첫 공격자 주사위의 운 (렌즈 궁수 배지, 2026-12-20). 옛 화면은 보내지 않는다 */
  luck?: boolean;
  send: Send | null;
  /** 끊긴 때 (이어져 있으면 0) */
  goneAt: number;
  timeouts: number;
  rematch: boolean;
}

export class Room {
  status: 'waiting' | 'playing' | 'over' = 'waiting';
  seats: [Seat, Seat | null];
  state: GameState | null = null;
  /** 보낸 걸음 수 (화면이 다 봤다고 알릴 때 쓴다) */
  n = 0;
  /** 지금 준비하는 쪽의 시계: 그 사람이 재생을 다 보면 deadline이 정해진다 */
  clock: { seat: Side; key: string; deadline: number | null; waitUntil: number } | null = null;
  createdAt: number;
  overAt = 0;
  reason: OverReason | null = null;
  /** 자리마다 캐릭터 (2026-12-14 만든 사람: 고를 필요 없이 그 덱의 캐릭터 중 무작위). 첫 판에 정하고 다시 하기에도 그대로 */
  chars: [string, string] | null = null;

  constructor(
    readonly code: string,
    deck: string,
    now: number,
    list?: CardList,
    name?: string,
    luck?: boolean,
  ) {
    this.seats = [{ token: makeToken(), deck, ...(list ? { list } : {}), ...(name ? { name } : {}), ...(luck ? { luck } : {}), send: null, goneAt: 0, timeouts: 0, rematch: false }, null];
    this.createdAt = now;
  }

  /** 두 자리의 이름 (모르면 빈 문자열) */
  private names(): [string, string] {
    return [this.seats[0].name ?? '', this.seats[1]?.name ?? ''];
  }

  private sendTo(seat: Side, msg: ServerMsg): void {
    this.seats[seat]?.send?.(msg);
  }

  private step(res: StepResult, by: Side | null, kind: StepMsg['kind'], seat: Side, auto = false): StepMsg {
    return {
      t: 'step',
      n: this.n,
      by,
      kind,
      ...(auto ? { auto } : {}),
      events: res.events.map((e) => eventFor(e, seat)),
      views: res.frames.map((f) => getView(f, seat)),
      state: redactState(res.state, seat),
    };
  }

  /** 두 번째 사람이 들어오면 판을 연다 (다시 하기도 여기로) */
  start(now: number): void {
    const s1 = this.seats[1]!;
    const decks: [string, string] = [this.seats[0].deck, s1.deck];
    const seed = rand(2 ** 31 - 1) + 1;
    const edge = (st: Seat) => (st.luck ? DICE_EDGE : 0);
    const res = createGame(decks, seed, { bonus: true, lists: [this.seats[0].list, s1.list], diceEdge: [edge(this.seats[0]), edge(s1)] });
    const pick = (deck: string) => {
      const pool = charactersOf(deck);
      return pool.length ? pool[rand(pool.length)].id : '';
    };
    if (!this.chars) this.chars = [pick(decks[0]), pick(decks[1])];
    this.state = res.state;
    this.status = 'playing';
    this.reason = null;
    this.n += 1;
    for (const s of this.seats) if (s) Object.assign(s, { timeouts: 0, rematch: false });
    for (const seat of [0, 1] as Side[]) this.sendTo(seat, { t: 'start', seat, decks, chars: this.chars!, names: this.names(), step: this.step(res, null, 'start', seat) });
    this.armClock(now);
  }

  /** 준비하는 쪽이 바뀌었으면 시계를 새로 건다. 재생을 다 볼 때까지는 시간이 가지 않는다 */
  private armClock(now: number): void {
    const s = this.state;
    if (!s || s.phase !== 'prep') {
      this.clock = null;
      return;
    }
    const key = `${s.turn}:${s.preparing}`;
    if (this.clock?.key === key) return;
    this.clock = { seat: s.preparing, key, deadline: null, waitUntil: now + PLAYBACK_MS };
    this.broadcastClock(now);
  }

  private broadcastClock(now: number): void {
    if (!this.clock) return;
    for (const seat of [0, 1] as Side[]) this.sendTo(seat, { t: 'clock', seat: this.clock.seat, deadline: this.clock.deadline, now });
  }

  /** 화면이 받은 걸음을 다 재생했다 */
  idle(seat: Side, n: number, now: number): void {
    const c = this.clock;
    if (!c || c.seat !== seat || c.deadline !== null || n < this.n) return;
    c.deadline = now + PREP_MS;
    this.broadcastClock(now);
  }

  act(seat: Side, a: Action, now: number, auto = false): string | null {
    const s = this.state;
    if (this.status !== 'playing' || !s) return '진행 중인 판이 아니다';
    if (s.preparing !== seat) return '내 차례가 아니다';
    const err = checkAction(s, seat, a);
    if (err) return err;
    const res = applyAction(s, seat, a);
    this.state = res.state;
    this.n += 1;
    if (!auto) this.seats[seat]!.timeouts = 0;
    for (const to of [0, 1] as Side[]) this.sendTo(to, this.step(res, seat, a.type, to, auto));
    if (res.state.phase === 'over') this.finish(res.state.winner ?? other(seat), 'life', now, false);
    else this.armClock(now);
    return null;
  }

  /** 판을 끝낸다. 기권·시간 초과로 끝나면 끝난 상태를 걸음으로도 보낸다 */
  private finish(winner: Side, reason: OverReason, now: number, announce: boolean): void {
    const s = this.state!;
    if (announce && s.phase !== 'over') {
      s.phase = 'over';
      s.winner = winner;
      this.n += 1;
      const ev: GameEvent = { t: 'gameOver', winner };
      for (const to of [0, 1] as Side[]) this.sendTo(to, { t: 'step', n: this.n, by: null, kind: 'forfeit', events: [ev], views: [getView(s, to)], state: redactState(s, to) });
    }
    this.status = 'over';
    this.reason = reason;
    this.overAt = now;
    this.clock = null;
    for (const to of [0, 1] as Side[]) this.sendTo(to, { t: 'over', winner, reason });
  }

  /** 지휘관의 말을 상대에게 그대로 건넨다 (2026-12-05: 내가 누른 감정 표현이 내 화면에만 보이던 것을 고침) */
  talk(seat: Side, key: string, i: number, re = false): boolean {
    if (this.status === 'waiting') return false;
    this.sendTo(other(seat), { t: 'talk', seat, key, i, ...(re ? { re } : {}) });
    return true;
  }

  forfeit(seat: Side, reason: OverReason, now: number): void {
    if (this.status !== 'playing') return;
    this.finish(other(seat), reason, now, true);
  }

  rematch(seat: Side, now: number): void {
    if (this.status !== 'over' || !this.seats[1]) return;
    this.seats[seat]!.rematch = true;
    const want: [boolean, boolean] = [this.seats[0].rematch, this.seats[1].rematch];
    for (const to of [0, 1] as Side[]) this.sendTo(to, { t: 'rematch', want });
    if (want[0] && want[1]) this.start(now);
  }

  snapshot(seat: Side): ServerMsg {
    const s1 = this.seats[1];
    return {
      t: 'snapshot',
      seat,
      decks: s1 ? [this.seats[0].deck, s1.deck] : null,
      chars: this.chars,
      names: this.names(),
      status: this.status,
      state: this.state ? redactState(this.state, seat) : null,
      n: this.n,
      peer: !!this.seats[other(seat)]?.send,
      rematch: [this.seats[0].rematch, !!s1?.rematch],
      reason: this.reason,
    };
  }

  attach(seat: Side, send: Send, now: number): void {
    const s = this.seats[seat]!;
    s.send = send;
    s.goneAt = 0;
    this.sendTo(other(seat), { t: 'peer', connected: true });
    if (this.clock) send({ t: 'clock', seat: this.clock.seat, deadline: this.clock.deadline, now });
  }

  detach(seat: Side, send: Send, now: number): void {
    const s = this.seats[seat];
    if (!s || s.send !== send) return;
    s.send = null;
    s.goneAt = now;
    this.sendTo(other(seat), { t: 'peer', connected: false });
  }

  /** 1초마다: 시간 초과면 대신 '준비 완료', 오래 끊기면 기권. 지울 방이면 true */
  tick(now: number): boolean {
    // 생성된 코드는 15분간 유지된다 (기다리는 화면 문구와 같게, 방장이 기다리고 있어도)
    if (this.status === 'waiting') {
      if (now - this.createdAt <= JOIN_TTL_MS) return false;
      this.sendTo(0, { t: 'error', msg: '코드가 만료되었습니다. 다시 생성해 주세요.', code: 'expired' });
      return true;
    }
    if (this.status === 'over') return now - this.overAt > OVER_TTL_MS || (!this.seats[0].send && !this.seats[1]?.send);
    for (const seat of [0, 1] as Side[]) {
      const s = this.seats[seat];
      if (s && s.goneAt && now - s.goneAt > RECONNECT_MS) {
        this.forfeit(seat, 'left', now);
        return false;
      }
    }
    const c = this.clock;
    if (!c) return false;
    if (c.deadline === null && now > c.waitUntil) {
      c.deadline = now + PREP_MS;
      this.broadcastClock(now);
    }
    if (c.deadline !== null && now > c.deadline) {
      const s = this.seats[c.seat]!;
      s.timeouts += 1;
      if (s.timeouts >= MAX_TIMEOUTS) this.forfeit(c.seat, 'timeout', now);
      else this.act(c.seat, { type: 'ready' }, now, true);
    }
    return false;
  }
}

/** 방 목록과 연결 하나하나 */
export class Lobby {
  rooms = new Map<string, Room>();

  connect(send: Send, now: () => number = Date.now): { receive: (m: unknown) => void; close: () => void } {
    let room: Room | null = null;
    let seat: Side = 0;
    /** 말을 너무 자주 보내지 못하게 (연결마다) */
    let lastTalk = -Infinity;
    const err = (msg: string, code?: string) => send({ t: 'error', msg, ...(code ? { code } : {}) });
    const enter = (r: Room, st: Side) => {
      if (room && room !== r) room.detach(seat, send, now());
      room = r;
      seat = st;
      r.attach(st, send, now());
    };
    const receive = (raw: unknown) => {
      const m = raw as ClientMsg;
      if (!m || typeof m !== 'object' || typeof (m as { t?: unknown }).t !== 'string') return;
      const t = now();
      switch (m.t) {
        case 'ping':
          send({ t: 'pong', now: t });
          return;
        case 'create': {
          if (!deckOk(m.deck)) return err('알 수 없는 덱');
          if (!listOk(m.deck, m.list)) return err('규칙에 맞지 않는 덱입니다.');
          let code: string;
          if (m.code !== undefined && m.code !== '') {
            // 방장이 정한 코드
            code = normCode(m.code);
            if (!codeOk(code)) return err('코드는 숫자 4글자입니다.', 'badcode');
            if (this.rooms.has(code)) return err('지금 다른 방이 쓰는 코드입니다. 다른 코드로 해 주세요.', 'taken');
          } else {
            code = makeCode();
            while (this.rooms.has(code)) code = makeCode();
          }
          const r = new Room(code, m.deck, t, m.list, cleanName(m.name), m.luck === true);
          this.rooms.set(code, r);
          enter(r, 0);
          send({ t: 'created', code, token: r.seats[0].token, seat: 0 });
          return;
        }
        case 'join': {
          const code = normCode(m.code);
          const r = this.rooms.get(code);
          if (!deckOk(m.deck)) return err('알 수 없는 덱');
          if (!listOk(m.deck, m.list)) return err('규칙에 맞지 않는 덱입니다.');
          if (!r) return err('없거나 만료된 초대입니다.', 'gone');
          if (r.seats[1]) return err('이미 시작된 판입니다.', 'full');
          const name = cleanName(m.name);
          r.seats[1] = { token: makeToken(), deck: m.deck, ...(m.list ? { list: m.list } : {}), ...(name ? { name } : {}), ...(m.luck === true ? { luck: true } : {}), send: null, goneAt: 0, timeouts: 0, rematch: false };
          enter(r, 1);
          send({ t: 'joined', code, token: r.seats[1].token, seat: 1 });
          r.start(t);
          return;
        }
        case 'resume': {
          const r = this.rooms.get(normCode(m.code));
          const st = r ? ([0, 1] as Side[]).find((i) => r.seats[i]?.token === m.token) : undefined;
          if (!r || st === undefined) return err('이어 할 판이 없습니다.', 'gone');
          enter(r, st);
          send(r.snapshot(st));
          return;
        }
        case 'act': {
          if (!room) return err('방에 들어가 있지 않다');
          const e = room.act(seat, m.action, t);
          if (e) err(e, 'act');
          return;
        }
        case 'idle':
          room?.idle(seat, Number(m.n), t);
          return;
        case 'talk':
          if (!room || typeof m.key !== 'string' || !/^[A-Za-z]{1,20}$/.test(m.key) || !Number.isInteger(m.i) || m.i < 0 || m.i > 31) return;
          if (t - lastTalk < 600) return;
          if (room.talk(seat, m.key, m.i, m.re === true)) lastTalk = t;
          return;
        case 'rematch':
          room?.rematch(seat, t);
          return;
        case 'leave':
          if (!room) return;
          if (room.status === 'playing') room.forfeit(seat, 'forfeit', t);
          else if (room.status === 'waiting') this.rooms.delete(room.code);
          room.detach(seat, send, t);
          room = null;
          return;
      }
    };
    return { receive, close: () => room?.detach(seat, send, now()) };
  }

  tick(now: number): void {
    for (const [code, r] of this.rooms) if (r.tick(now)) this.rooms.delete(code);
  }
}
