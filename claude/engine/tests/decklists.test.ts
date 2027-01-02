// 직접 짠 덱 (2026-12-19 만든 사람: 기본 덱에서 카드 구성을 바꿔 저장하고 그 덱으로 둔다. 34장, 등급마다 장 수 제한, 덱 점수 120 이하)
import { describe, expect, it } from 'vitest';
import { applyAction, chooseAction, createGame, DECK_POINT_CAP, DECKS, getDeck, listPoints, listProblems, SIM, type CardList } from '../index';
import { redactState } from '../view';

SIM.frames = false;

const glass = (): CardList => getDeck('glass').cards.filter(([, n]) => n > 0).map(([id, n]) => [id, n]);

describe('직접 짠 덱', () => {
  it('기본 덱은 모두 규칙에 맞고 덱 점수가 상한 아래다', () => {
    for (const d of DECKS) {
      expect(listProblems(d.id, d.cards)).toEqual([]);
      expect(listPoints(d.cards)).toBeLessThanOrEqual(DECK_POINT_CAP);
    }
  });

  it('장 수, 등급 제한, 다른 세력 카드, 덱 점수를 잡아낸다', () => {
    const base = glass();
    // 33장
    const short = base.map(([id, n]) => [id, id === 'glass_butterfly' ? n - 1 : n] as [string, number]);
    expect(listProblems('glass', short).join()).toMatch(/33장/);
    // 같은 카드는 커먼 5장까지 (2027-01-02: 5 · 4 · 3 · 2). 5장은 되고 6장은 잡는다
    const five = base.map(([id, n]) => [id, id === 'glass_butterfly' ? 5 : id === 'glass_paladin' ? n - 2 : n] as [string, number]);
    expect(listProblems('glass', five)).toEqual([]);
    const over = base.map(([id, n]) => [id, id === 'glass_butterfly' ? 6 : id === 'glass_paladin' ? 0 : id === 'glass_tower_giant' ? n - 1 : n] as [string, number]);
    expect(over.reduce((a, [, n]) => a + n, 0)).toBe(34);
    expect(listProblems('glass', over).join()).toMatch(/유리 나비: 6장/);
    // 강철 카드
    const foreign: CardList = [...base.map(([id, n]) => [id, id === 'glass_paladin' ? n - 1 : n] as [string, number]), ['steel_hound', 1]];
    expect(listProblems('glass', foreign).join()).toMatch(/넣을 수 없는 카드/);
    // 숨은 덱과 없는 덱은 고쳐 쓸 수 없다
    expect(listProblems('dark', getDeck('dark').cards)).toEqual(['고쳐 쓸 수 없는 덱이다']);
    // 덱 점수: 지금 카드로는 덱마다 최대 106~114점이라 상한에 닿지 않는다. 레어만 34장이면 잡는다
    const rares: CardList = [['mirage', 34]];
    expect(listProblems('glass', rares).join()).toMatch(/덱 점수 136/);
  });

  it('짠 덱으로 판을 열면 그 카드로 덱을 채우고, 상대에게는 목록을 가린다', () => {
    const mine = glass().map(([id, n]) => [id, id === 'glass_butterfly' ? 4 : id === 'glass_paladin' ? n - 1 : n] as [string, number]);
    expect(listProblems('glass', mine)).toEqual([]);
    const s = createGame(['glass', 'steel'], 11, { lists: [mine, null] }).state;
    const all = [...s.players[0].deck, ...s.players[0].hand];
    expect(all.filter((c) => c.defId === 'glass_butterfly')).toHaveLength(4);
    expect(all).toHaveLength(34);
    expect(s.players[0].list).toEqual(mine);
    expect(s.players[1].list).toBeUndefined();
    // 대전: 상대(1)에게 보내는 상태에는 내 목록이 없다
    expect(redactState(s, 1).players[0].list).toBeUndefined();
    expect(redactState(s, 0).players[0].list).toEqual(mine);
    // AI끼리 끝까지 둔다
    let t = s;
    for (let k = 0; k < 4000 && t.phase === 'prep'; k++) t = applyAction(t, t.preparing, chooseAction(t, t.preparing)).state;
    expect(t.phase).toBe('over');
  });
});
