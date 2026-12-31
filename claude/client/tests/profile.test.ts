// 내 정보 (2026-12-20): 기록, 등급 조건과 오르기, 메시지와 선물, 퀘스트. 시험에서는 localStorage 없이 메모리로 돈다
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
});

const win = (deck = 'glass', more: Partial<{ win: boolean; base: boolean; pow: number; level: string; char: string }> = {}) => ({ win: true, deck, base: true, pow: 98, level: 'basic', char: 'pip', ...more });

describe('내 정보', () => {
  it('처음: 손님 이름, 렌즈 궁수 그림, 비기너 1단계', async () => {
    const p = await import('../profile');
    expect(p.myName()).toMatch(/^손님 \d{4}$/);
    expect(p.myFace()).toBe('lens_archer');
    expect(p.myRank()).toBe(0);
    expect(p.rankOf(0)).toEqual({ tier: 'beginner', name: '비기너', step: 1 });
    expect(p.rankOf(4)).toEqual({ tier: 'expert', name: '익스퍼트', step: 2 });
    p.setName('   지휘관   하나  ');
    expect(p.myName()).toBe('지휘관 하나');
  });

  it('같은 판은 한 번만 센다', async () => {
    const p = await import('../profile');
    p.recordSingle('g1', win());
    p.recordSingle('g1', win());
    p.recordMulti('m1', false);
    expect(p.stats().single).toEqual({ played: 1, won: 1, lost: 0 });
    expect(p.stats().multi).toEqual({ played: 1, won: 0, lost: 1 });
  });

  it('비기너 2: 튜토리얼 완료와 싱글플레이 3승을 모두 채워야 오른다', async () => {
    const p = await import('../profile');
    for (let k = 0; k < 3; k++) p.recordSingle(`g${k}`, win());
    expect(p.checkRank({ tutorialDone: false })).toEqual([]);
    expect(p.nextRank({ tutorialDone: false })!.reqs).toEqual([
      { label: '튜토리얼 완료', have: 0, need: 1 },
      { label: '싱글플레이 3승', have: 3, need: 3 },
    ]);
    expect(p.checkRank({ tutorialDone: true })).toEqual([1]);
    expect(p.myRank()).toBe(1);
  });

  it('비기너 3: 네 세력 기본 덱으로 각 3승 (내 덱 승리는 세지 않는다)과 내 덱 만들기', async () => {
    const p = await import('../profile');
    const c = await import('../collection');
    let n = 0;
    for (const d of ['glass', 'steel', 'silicon', 'plastic']) for (let k = 0; k < 3; k++) p.recordSingle(`g${n++}`, win(d));
    p.recordSingle('mine', win('glass', { base: false }));
    expect(p.stats().baseWins.glass).toBe(3);
    expect(p.checkRank({ tutorialDone: true })).toEqual([1]);
    expect(p.nextRank({ tutorialDone: true })!.reqs[0]).toEqual({ label: '네 세력 기본 덱으로 각 3승', have: 12, need: 12 });
    c.newDeck('glass');
    expect(p.checkRank({ tutorialDone: true })).toEqual([2]);
  });

  it('조건을 이미 채웠으면 여러 단계를 한꺼번에 오르고, 정하지 않은 단계에서 멈춘다', async () => {
    mem.set('materials-collection', JSON.stringify({ spentSilver: 1000, spentEssence: 500, made: true }));
    mem.set('materials-profile', JSON.stringify({ name: '시험', rank: 2, stats: { single: { played: 60, won: 40, lost: 20 }, multi: { played: 12, won: 10, lost: 2 }, baseWins: {}, darkWins: 0, powWins: 10, masterGames: 50 } }));
    const p = await import('../profile');
    expect(p.checkRank({ tutorialDone: true })).toEqual([3, 4, 5, 6]);
    // 마스터 2는 시나리오 시즌 1을 마쳐야 한다 (아직 없다)
    expect(p.nextRank({ tutorialDone: true })!.reqs[0]).toEqual({ label: '시나리오: 시즌 1 완료', have: 0, need: 1 });
  });

  it('은화로 사고 정수로 뽑은 만큼 쓴 재화로 센다', async () => {
    const c = await import('../collection');
    c.give({ silver: 100, essence: 20 });
    expect(c.buy('mirror_shieldbearer')).toBe(true);
    c.draw();
    c.draw();
    expect(c.spentSoFar()).toEqual({ silver: 60, essence: 20, madeDeck: false, seasonSaves: 0 });
  });

  it('전령: 등급 편지의 프로필 그림을 받으면 고를 수 있고, 두 번 받지 않는다', async () => {
    const p = await import('../profile');
    for (let k = 0; k < 3; k++) p.recordSingle(`g${k}`, win());
    p.checkRank({ tutorialDone: true });
    const m = p.mails();
    expect(m[0].id).toBe('rank-1b');
    expect(m[0].prize).toEqual({ face: 'circuit_hound' });
    expect(p.mailBadge()).toBe(m.length);
    p.readAll();
    // 받지 않은 배지 하나와 수락·거절을 정하지 않은 퀘스트 편지들 (때가 되어야 오는 퀘스트는 아직 없다)
    expect(p.mailBadge()).toBe(1 + p.QUESTS.filter((q) => !q.later).length);
    for (const q of p.QUESTS) p.declineQuest(q.id);
    expect(p.mailBadge()).toBe(1);
    p.setFace('circuit_hound');
    expect(p.myFace()).toBe('lens_archer');
    expect(p.claim('rank-1b')).toEqual({ face: 'circuit_hound' });
    expect(p.claim('rank-1b')).toBeNull();
    expect(p.mailBadge()).toBe(0);
    p.setFace('circuit_hound');
    expect(p.myFace()).toBe('circuit_hound');
  });

  it('배지 표: 등급마다 다른 카드, 처음 배지 · 시험 II 배지와 겹치지 않고, 단계마다 세력을 따른다', async () => {
    const p = await import('../profile');
    const { getDef } = await import('../../engine');
    const ids = Object.values(p.RANK_FACE);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('lens_archer');
    expect(ids).not.toContain('rivet_soldier');
    const fac = (i: number) => getDef(p.RANK_FACE[i]).faction;
    expect([2].map(fac)).toEqual(['유리']);
    expect([3, 4, 5].map(fac)).toEqual(['강철', '강철', '강철']);
    expect([6, 7, 8].map(fac)).toEqual(['실리콘', '실리콘', '실리콘']);
    expect([9, 10, 11].map(fac)).toEqual(['플라스틱', '플라스틱', '플라스틱']);
  });

  it('등급 이름은 로마 숫자로', async () => {
    const p = await import('../profile');
    expect(p.rankName(0)).toBe('비기너 I');
    expect(p.rankName(5)).toBe('익스퍼트 III');
  });

  it('퀘스트: 수락한 뒤로 센다, 다 채우면 보상을 받는다. 거절하거나 취소하면 다시 받을 수 없다 (2026-12-20)', async () => {
    const p = await import('../profile');
    const c = await import('../collection');
    p.recordSingle('before', win());
    expect(p.questState('q-single-1')).toBe('new');
    expect(p.acceptQuest('q-single-1')).toBeNull();
    expect(p.activeQuests()).toEqual([{ quest: p.QUESTS[0], have: 0 }]);
    expect(p.finishQuest('q-single-1')).toBeNull();
    p.recordSingle('after', win());
    expect(p.activeQuests()[0].have).toBe(1);
    expect(p.finishQuest('q-single-1')).toEqual({ silver: 50 });
    expect(p.questState('q-single-1')).toBe('finished');
    expect(c.wallet().silver).toBe(50);
    expect(p.acceptQuest('q-single-1')).toBe('받을 수 없는 퀘스트입니다.');
  });
  it('퀘스트: 거절하면 거절함, 취소하면 취소함으로 남고 다시 받을 수 없다', async () => {
    const p = await import('../profile');
    p.declineQuest('q-single-1');
    expect(p.questState('q-single-1')).toBe('declined');
    expect(p.acceptQuest('q-single-1')).toBe('받을 수 없는 퀘스트입니다.');
    expect(p.acceptQuest('q-multi-1')).toBeNull();
    p.cancelQuest('q-multi-1');
    expect(p.questState('q-multi-1')).toBe('cancelled');
    expect(p.activeQuests()).toEqual([]);
    expect(p.acceptQuest('q-multi-1')).toBe('받을 수 없는 퀘스트입니다.');
  });
  it('내 기록: 덱마다, AI 캐릭터마다, 멀티플레이 상대 이름마다 센다 (이름을 모르면 ?)', async () => {
    const p = await import('../profile');
    p.recordSingle('g1', win('glass'));
    p.recordSingle('g2', win('glass', { win: false, char: 'hagen' }));
    p.recordSingle('g3', win('steel'));
    p.recordMulti('m1', true, '짝꿍');
    p.recordMulti('m2', false);
    const t = p.stats();
    expect(t.byDeck).toEqual({ glass: { won: 1, lost: 1 }, steel: { won: 1, lost: 0 } });
    expect(t.byChar).toEqual({ pip: { won: 2, lost: 0 }, hagen: { won: 0, lost: 1 } });
    expect(t.vs).toEqual({ 짝꿍: { won: 1, lost: 0 }, '?': { won: 0, lost: 1 } });
  });

  it('배지 부가 효과: 처음부터 렌즈 궁수(주사위 운), 리벳 병정을 얻으면 판 은화 +5% (2026-12-20)', async () => {
    const p = await import('../profile');
    expect(p.hasDiceLuck()).toBe(true);
    expect(p.silverMul()).toBe(1);
    expect(p.gainFace('rivet_soldier')).toBe(true);
    expect(p.gainFace('rivet_soldier')).toBe(false);
    expect(p.silverMul()).toBe(1.05);
    expect(p.FACE_PERK.lens_archer).toBe('주사위 +5%');
    expect(p.FACE_PERK.rivet_soldier).toBe('은화 +5%');
  });
});
