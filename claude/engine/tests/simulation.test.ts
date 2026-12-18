// 시뮬레이션이 복제하는 전술 (2026-12-18, 외부 리뷰 MAT-04): 이번 전투에 상대가 연 전술, 없으면 상대가 지난 전투에서 마지막으로 연 전술.
// 손패가 넘쳐 매립지로 간, 한 번도 열지 않은 전술은 복제하지 않는다 (만든 사람: 예비 규칙은 유지, 카드 문구는 그대로)
import { describe, expect, it } from 'vitest';
import { SIM, applyAction, createGame, type GameState } from '../index';

SIM.frames = false;

/** 실리콘 대 강철, 시드 13 (리뷰의 재현): 1·2턴은 준비 완료만 → 3턴에 강철의 담금질이 손패 초과로 매립지에 있다 */
function turn3(): GameState {
  let s = createGame(['silicon', 'steel'], 13, { bonus: true }).state;
  for (let k = 0; k < 4; k++) s = applyAction(s, s.preparing, { type: 'ready' }).state;
  return s;
}
/** 실리콘이 시뮬레이션을 놓고 양쪽이 준비 완료할 때까지. 일어난 사건의 글 */
function playSimulation(s: GameState): string[] {
  const texts: string[] = [];
  let placed = false;
  for (let n = 0; n < 10 && s.phase === 'prep' && s.turn === 3; n++) {
    const sim = s.players[0].hand.find((c) => c.defId === 'simulation');
    const a = s.preparing === 0 && sim && !placed ? { type: 'spell' as const, card: sim.uid, slot: 0 } : { type: 'ready' as const };
    if (a.type === 'spell') placed = true;
    const r = applyAction(s, s.preparing, a);
    for (const e of r.events as { t: string; text?: string }[]) if (e.t === 'ability' && e.text) texts.push(e.text);
    s = r.state;
  }
  return texts;
}

describe('시뮬레이션의 복제 대상', () => {
  it('손패가 넘쳐 버려진 전술은 복제하지 않는다', () => {
    const s = turn3();
    expect(s.players[1].discard.map((c) => c.defId)).toContain('quenching');
    expect(s.players[1].lastTactic).toBeUndefined();
    const texts = playSimulation(s);
    expect(texts.some((t) => t.includes('복제할 상대 전술이 없다'))).toBe(true);
    expect(texts.some((t) => t.includes('담금질'))).toBe(false);
  });

  it('상대가 지난 전투에서 연 전술은 복제한다', () => {
    const s = turn3();
    s.players[1].lastTactic = 'quenching';
    const texts = playSimulation(s);
    expect(texts.some((t) => t.includes('담금질') && t.includes('복제'))).toBe(true);
  });
});
