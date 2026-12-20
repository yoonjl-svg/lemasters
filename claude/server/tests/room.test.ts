// 친구 대전 서버: 방 만들기 → 링크로 들어오기 → 한 판 → 다시 하기, 가림, 차례 검사, 시간 초과
import { describe, expect, it } from 'vitest';
import { DECKS, HIDDEN, chooseAction, type GameState, type Side } from '../../engine';
import { JOIN_TTL_MS, Lobby, PLAYBACK_MS, PREP_MS, type ServerMsg } from '../room';

function pair() {
  let clock = 1_000_000;
  const now = () => clock;
  const lobby = new Lobby();
  const box: [ServerMsg[], ServerMsg[]] = [[], []];
  const a = lobby.connect((m) => box[0].push(m), now);
  const b = lobby.connect((m) => box[1].push(m), now);
  return { lobby, a, b, box, now, advance: (ms: number) => { clock += ms; lobby.tick(clock); } };
}
const last = <T extends ServerMsg['t']>(box: ServerMsg[], t: T) => [...box].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;

describe('친구 대전 서버', () => {
  it('생성된 코드는 15분간 유지된다: 방장이 기다리고 있어도 지나면 만료를 알리고 지운다', () => {
    const { a, b, box, advance } = pair();
    a.receive({ t: 'create', deck: 'glass', code: '2468' });
    advance(JOIN_TTL_MS - 1000);
    expect(last(box[0], 'error')).toBeUndefined();
    advance(2000);
    expect(last(box[0], 'error')?.code).toBe('expired');
    b.receive({ t: 'join', code: '2468', deck: 'steel' });
    expect(last(box[1], 'error')?.code).toBe('gone');
  });
  it('방장이 정한 코드: 숫자 4글자, 숫자 밖의 글자는 무시, 쓰는 중인 코드는 거절', () => {
    const { lobby, a, b, box } = pair();
    a.receive({ t: 'create', deck: 'glass', code: ' 1004 ' });
    expect(last(box[0], 'created')!.code).toBe('1004');
    const other: ServerMsg[] = [];
    const c = lobby.connect((m) => other.push(m));
    c.receive({ t: 'create', deck: 'steel', code: '1004' });
    expect(last(other, 'error')?.code).toBe('taken');
    c.receive({ t: 'create', deck: 'steel', code: '12' });
    expect(last(other, 'error')?.code).toBe('badcode');
    c.receive({ t: 'create', deck: 'steel', code: 'LEMON' });
    expect(last(other, 'error')?.code).toBe('badcode');
    c.receive({ t: 'create', deck: 'steel', code: '7777' });
    expect(last(other, 'created')!.code).toBe('7777');
    b.receive({ t: 'join', code: '10-04', deck: 'plastic' });
    expect(last(box[1], 'start')!.decks).toEqual(['glass', 'plastic']);
  });
  it('직접 짠 덱으로 들어갈 수 있고, 규칙에 맞지 않는 덱은 거절하며, 상대에게는 목록을 가린다 (2026-12-19)', () => {
    const { a, b, box } = pair();
    const glass = DECKS.find((d) => d.id === 'glass')!.cards.filter(([, n]) => n > 0);
    const mine = glass.map(([id, n]) => [id, id === 'glass_butterfly' ? 4 : id === 'glass_paladin' ? n - 1 : n] as [string, number]);
    const bad = glass.map(([id, n]) => [id, id === 'glass_butterfly' ? 5 : n] as [string, number]);
    a.receive({ t: 'create', deck: 'glass', list: bad });
    expect(last(box[0], 'error')?.msg).toBe('규칙에 맞지 않는 덱입니다.');
    a.receive({ t: 'create', deck: 'glass', list: mine });
    const code = last(box[0], 'created')!.code;
    b.receive({ t: 'join', code, deck: 'steel' });
    const sa = last(box[0], 'start')!;
    const sb = last(box[1], 'start')!;
    const st = (m: typeof sa) => m.step.state as GameState;
    expect(st(sa).players[0].list).toEqual(mine);
    expect(st(sb).players[0].list).toBeUndefined();
  });
  it('주사위 운(렌즈 궁수 배지)을 보낸 자리는 먼저 공격할 확률이 높다 (한쪽만 보내면 55% 안팎) (2026-12-20)', () => {
    let first = 0;
    const N = 1500;
    for (let i = 0; i < N; i++) {
      const { a, b, box } = pair();
      a.receive({ t: 'create', deck: 'glass', luck: true });
      b.receive({ t: 'join', code: last(box[0], 'created')!.code, deck: 'steel' });
      if (last(box[0], 'start')!.step.state.attacker === 0) first++;
    }
    expect(first / N).toBeGreaterThan(0.51);
    expect(first / N).toBeLessThan(0.6);
  });

  it('이름을 보내면 판을 열 때와 다시 이어질 때 두 자리의 이름을 알린다 (다듬어서, 옛 화면은 빈 이름) (2026-12-20)', () => {
    const { a, b, box } = pair();
    a.receive({ t: 'create', deck: 'glass', name: '  손님   1234  ' });
    const { code, token } = last(box[0], 'created')!;
    b.receive({ t: 'join', code, deck: 'steel' });
    expect(last(box[0], 'start')!.names).toEqual(['손님 1234', '']);
    expect(last(box[1], 'start')!.names).toEqual(['손님 1234', '']);
    a.receive({ t: 'resume', code, token });
    expect(last(box[0], 'snapshot')!.names).toEqual(['손님 1234', '']);
  });

  it('방을 만들고 코드로 들어오면 판이 열리고, 각자 자기 것만 본다', () => {
    const { lobby, a, b, box } = pair();
    a.receive({ t: 'create', deck: 'glass' });
    const created = last(box[0], 'created')!;
    expect(created.code).toMatch(/^[1-9]{4}$/);
    b.receive({ t: 'join', code: created.code.toLowerCase(), deck: 'steel' });
    const sa = last(box[0], 'start')!;
    const sb = last(box[1], 'start')!;
    expect(sa.seat).toBe(0);
    expect(sb.seat).toBe(1);
    expect(sa.decks).toEqual(['glass', 'steel']);
    // 캐릭터는 서버가 그 덱의 캐릭터 중 무작위로 정해 양쪽에 같게 보낸다 (2026-12-14)
    expect(sa.chars).toEqual(sb.chars);
    expect(['iris', 'bella']).toContain(sa.chars![0]);
    expect(['volk', 'hagen']).toContain(sa.chars![1]);
    // 상대 손 안과 양쪽 덱은 가려져 있고, 내 손 안은 보인다. 난수는 0
    const st: GameState = sa.step.state;
    expect(st.rng).toBe(0);
    expect(st.players[1].hand.every((c) => c.defId === HIDDEN)).toBe(true);
    expect(st.players[0].hand.some((c) => c.defId !== HIDDEN)).toBe(true);
    expect(st.players[0].deck.every((c) => c.defId === HIDDEN)).toBe(true);
    expect(sa.step.views.length).toBe(sa.step.events.length);
    // 셋째 사람은 못 들어온다
    const third: ServerMsg[] = [];
    lobby.connect((m) => third.push(m)).receive({ t: 'join', code: created.code, deck: 'silicon' });
    expect(last(third, 'error')?.code).toBe('full');
  });

  it('숨은 덱 암흑물질은 무작위로 뽑혀 들어오므로 받는다, 모르는 덱은 거절', () => {
    const { a, b, box } = pair();
    a.receive({ t: 'create', deck: 'dark' });
    const created = last(box[0], 'created')!;
    b.receive({ t: 'join', code: created.code, deck: 'steel' });
    expect(last(box[0], 'start')!.decks).toEqual(['dark', 'steel']);
    const c = pair();
    c.a.receive({ t: 'create', deck: 'nothing' });
    expect(last(c.box[0], 'created')).toBeUndefined();
  });

  it('차례가 아닌 쪽의 행동은 거절하고, 한 판을 끝까지 두고, 다시 하기를 둘 다 누르면 새 판이 열린다', () => {
    const { a, b, box, advance } = pair();
    a.receive({ t: 'create', deck: 'plastic' });
    b.receive({ t: 'join', code: last(box[0], 'created')!.code, deck: 'silicon' });
    const conns = [a, b];
    let state: [GameState, GameState] = [last(box[0], 'start')!.step.state, last(box[1], 'start')!.step.state];
    const prep = () => state[0].preparing;
    // 차례가 아닌 쪽
    const wrong = (1 - prep()) as Side;
    conns[wrong].receive({ t: 'act', action: { type: 'ready' } });
    expect(last(box[wrong], 'error')?.msg).toBe('내 차례가 아니다');
    // 양쪽 모두 가린 상태만으로 입문 AI처럼 두게 한다 (서버가 판정)
    for (let k = 0; k < 4000 && state[0].phase === 'prep'; k++) {
      const p = prep();
      const a1 = chooseAction(state[p], p);
      conns[p].receive({ t: 'act', action: a1 });
      const sp = last(box[p], 'step')!;
      const so = last(box[(1 - p) as Side], 'step')!;
      state = p === 0 ? [sp.state, so.state] : [so.state, sp.state];
      advance(10);
    }
    expect(state[0].phase).toBe('over');
    expect(last(box[0], 'over')?.reason).toBe('life');
    a.receive({ t: 'rematch' });
    expect(last(box[1], 'rematch')?.want).toEqual([true, false]);
    const before = box[0].filter((m) => m.t === 'start').length;
    b.receive({ t: 'rematch' });
    expect(box[0].filter((m) => m.t === 'start').length).toBe(before + 1);
  });

  it('준비 시간이 다 되면 대신 준비 완료, 재생을 다 봤다고 알리면 그때부터 시간이 간다, 세 번이면 기권', () => {
    const { a, b, box, advance } = pair();
    a.receive({ t: 'create', deck: 'glass' });
    b.receive({ t: 'join', code: last(box[0], 'created')!.code, deck: 'steel' });
    const st = last(box[0], 'start')!;
    const p = st.step.state.preparing;
    const conns = [a, b];
    // 재생을 다 봤다고 알리면 시계가 걸린다
    conns[p].receive({ t: 'idle', n: st.step.n });
    expect(last(box[p], 'clock')?.deadline).not.toBeNull();
    advance(PREP_MS + 1500);
    const auto = last(box[p], 'step')!;
    expect(auto.auto).toBe(true);
    expect(auto.kind).toBe('ready');
    // 아무도 재생 완료를 알리지 않아도 일정 시간 뒤에는 시계가 간다. 연달아 세 번 시간 초과면 기권
    for (let k = 0; k < 12 && !last(box[0], 'over'); k++) advance(PLAYBACK_MS + PREP_MS + 1500);
    expect(last(box[0], 'over')?.reason).toBe('timeout');
  });

  it('지휘관의 말은 상대에게 그대로 간다: 대사 묶음과 줄 번호, 잘못된 말과 너무 잦은 말은 버린다', () => {
    const { a, b, box, advance } = pair();
    a.receive({ t: 'create', deck: 'glass', code: '5150' });
    a.receive({ t: 'talk', key: 'thanks', i: 0 });
    expect(last(box[1], 'talk')).toBeUndefined();
    b.receive({ t: 'join', code: '5150', deck: 'steel' });
    a.receive({ t: 'talk', key: 'thanks', i: 1 });
    expect(last(box[1], 'talk')).toEqual({ t: 'talk', seat: 0, key: 'thanks', i: 1 });
    expect(last(box[0], 'talk')).toBeUndefined();
    a.receive({ t: 'talk', key: 'oops', i: 0 });
    expect(last(box[1], 'talk')!.key).toBe('thanks');
    advance(1000);
    a.receive({ t: 'talk', key: '<b>', i: 0 });
    a.receive({ t: 'talk', key: 'oops', i: 99 });
    expect(last(box[1], 'talk')!.key).toBe('thanks');
    b.receive({ t: 'talk', key: 'greet', i: 2 });
    expect(last(box[0], 'talk')).toEqual({ t: 'talk', seat: 1, key: 'greet', i: 2 });
    // 자동 답 표시는 그대로 건넨다
    advance(1000);
    a.receive({ t: 'talk', key: 'greet', i: 0, re: true });
    expect(last(box[1], 'talk')).toEqual({ t: 'talk', seat: 0, key: 'greet', i: 0, re: true });
  });
  it('끊겼다가 같은 토큰으로 돌아오면 이어 하고, 오래 끊기면 기권', () => {
    const { lobby, a, b, box, now, advance } = pair();
    a.receive({ t: 'create', deck: 'glass' });
    const code = last(box[0], 'created')!.code;
    const token = last(box[0], 'created')!.token;
    b.receive({ t: 'join', code, deck: 'steel' });
    a.close();
    expect(last(box[1], 'peer')?.connected).toBe(false);
    const back: ServerMsg[] = [];
    const a2 = lobby.connect((m) => back.push(m), now);
    a2.receive({ t: 'resume', code, token: 'wrong' });
    expect(last(back, 'error')?.code).toBe('gone');
    a2.receive({ t: 'resume', code, token });
    const snap = last(back, 'snapshot')!;
    expect(snap.status).toBe('playing');
    expect(snap.state?.players[1].hand.every((c) => c.defId === HIDDEN)).toBe(true);
    expect(last(box[1], 'peer')?.connected).toBe(true);
    b.close();
    advance(130_000);
    expect(last(back, 'over')?.reason).toBe('left');
  });
});
