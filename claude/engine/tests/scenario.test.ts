// 시즌 1 시나리오의 단계 구성 (초안, 2026-12-31): 굳은 약속과 덱 짜기 규칙을 지키는가
import { describe, expect, it } from 'vitest';
import { DECKS, getDef, listProblems, listPoints } from '../cards';
import { NEUTRAL_CARDS, seasonCards } from '../cards';
import { CHARACTERS, charactersOf } from '../characters';
import { lendable, scenarioOf, stageList } from '../scenario';
import { applyAction, createGame, openWith, RULES, unitStats } from '../game';

const sc = scenarioOf(1)!;

describe('시즌 1 시나리오 (초안)', () => {
  it('단계는 아홉: 세력마다 두 번, 마지막은 암흑물질. 상대는 그 세력의 캐릭터가 한 번씩', () => {
    expect(sc.stages.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const d of DECKS) expect(sc.stages.filter((s) => s.deck === d.id).length, d.id).toBe(2);
    expect(sc.stages[8].deck).toBe('dark');
    const foes = sc.stages.map((s) => s.foe);
    expect(new Set(foes).size).toBe(9);
    for (const s of sc.stages) expect(charactersOf(s.deck).map((c) => c.id), `${s.n}단계 ${s.foe}`).toContain(s.foe);
    expect(foes.sort()).toEqual(CHARACTERS.map((c) => c.id).sort());
    // 첫 바퀴와 둘째 바퀴에 네 세력이 한 번씩
    expect(new Set(sc.stages.slice(0, 4).map((s) => s.deck)).size).toBe(4);
    expect(new Set(sc.stages.slice(4, 8).map((s) => s.deck)).size).toBe(4);
  });

  it('상대의 덱은 덱 짜기 규칙을 지킨다 (34장, 등급 제한, 덱 점수 120 이하)', () => {
    for (const s of sc.stages.slice(0, 8)) {
      const list = stageList(s)!;
      expect(listProblems(s.deck, list), `${s.n}단계`).toEqual([]);
      expect(list.every(([, n]) => n > 0), `${s.n}단계: 기본 덱에 든 것보다 많이 뺐다`).toBe(true);
      expect(listPoints(list)).toBeLessThanOrEqual(120);
      // 그 목록으로 판이 열린다
      expect(createGame(['glass', s.deck], 7, { lists: [null, list] }).state.players[1].deck.length).toBeGreaterThan(20);
    }
    expect(stageList(sc.stages[8])).toBeNull();
  });

  it('첫 바퀴는 세력의 새 카드 둘, 둘째 바퀴는 셋 모두와 중립 카드를 덱에 넣는다. 모든 시즌 카드가 한 번은 소개된다', () => {
    const season = (id: string) => getDef(id).season === 1;
    sc.stages.slice(0, 8).forEach((s, k) => {
      const added = Object.keys(s.in ?? {}).filter(season);
      const own = added.filter((id) => !NEUTRAL_CARDS.includes(id));
      const neutral = added.filter((id) => NEUTRAL_CARDS.includes(id));
      expect(own.length, `${s.n}단계`).toBe(k < 4 ? 2 : 3);
      expect(neutral.length, `${s.n}단계`).toBe(k < 4 ? 0 : 1);
      // 소개하는 카드는 그 덱에 들어 있다
      for (const id of s.shows) expect(added, `${s.n}단계 ${id}`).toContain(id);
      expect(s.shows.length).toBe(2);
    });
    const shown = new Set(sc.stages.flatMap((s) => s.shows));
    for (const id of seasonCards(1)) expect(shown.has(id), getDef(id).name).toBe(true);
  });

  it('시작 배치: 상대가 새 카드를 놓거나 쥔 채 시작한다. 장 수는 그대로 34, 처음 손도 그대로', () => {
    for (const s of sc.stages) {
      if (!s.open) continue;
      const list = stageList(s)!;
      for (const seed of [3, 4, 5, 6]) {
        const foe = (seed % 2) as 0 | 1;
        const lists = foe === 1 ? [null, list] : [list, null];
        const g0 = createGame(foe === 1 ? ['glass', s.deck] : [s.deck, 'glass'], seed, { lists: lists as [null, null] }).state;
        const g = openWith(g0, foe, s.open);
        const p = g.players[foe];
        const onField = p.slots.filter(Boolean);
        const items = onField.reduce((n, u) => n + u!.items.length, 0);
        expect(p.deck.length + p.hand.length + onField.length + items, `${s.n}단계`).toBe(34);
        expect(p.hand.length, `${s.n}단계 손`).toBe(g0.players[foe].hand.length);
        for (const f of s.open.field ?? []) {
          const u = p.slots[f.slot]!;
          expect(u.defId, `${s.n}단계`).toBe(f.id);
          expect(getDef(f.id).kind).toBe('unit');
          if (f.item) expect(u.items.map((i) => i.defId)).toEqual([f.item]);
        }
        for (const id of s.open.hand ?? []) expect(p.hand.map((c) => c.defId), `${s.n}단계 ${getDef(id).name}`).toContain(id);
        // 상대 쪽은 그대로다
        expect(g.players[1 - foe].hand.length).toBe(g0.players[1 - foe].hand.length);
        expect(g.players[1 - foe].slots.every((u) => !u)).toBe(true);
      }
      // 놓거나 쥔 것은 그 단계의 덱에 넣은 새 카드다
      for (const id of [...(s.open.field ?? []).flatMap((f) => [f.id, ...(f.item ? [f.item] : [])]), ...(s.open.hand ?? [])]) expect(Object.keys(s.in ?? {}), `${s.n}단계 ${id}`).toContain(id);
      expect((s.open.hand ?? []).length).toBeLessThanOrEqual(3);
      expect((s.open.field ?? []).length).toBeLessThanOrEqual(RULES.slots - 2);
    }
    // 놓인 채 시작하는 배치도 된다 (첫 초안: 운철 검을 든 파수꾼이 서 있다, 공격 +1. 재 보니 놓인 채 시작하는 판이 너무 어려워 손으로 옮겼다)
    const s3 = sc.stages[2];
    const g = openWith(createGame(['glass', 'steel'], 9, { lists: [null, stageList(s3)!] }).state, 1, { field: [{ slot: 1, id: 'meteor_sentinel', item: 'meteoric_sword' }] });
    const u = g.players[1].slots[1]!;
    expect(unitStats(g, u, null).atk).toBe((getDef('meteor_sentinel') as { atk: number }).atk + 1);
    expect(u.items.map((x) => x.defId)).toEqual(['meteoric_sword']);
    expect(g.players[1].deck.length + g.players[1].hand.length).toBe(32);
  });

  it('시나리오 판: 무작위 보너스 카드 없이, 빌린 카드 한 장을 손에 쥐고 시작한다. 덱을 섞어도 빌린 카드는 손에 남는다', () => {
    const s5 = sc.stages[4];
    const g = createGame(['glass', s5.deck], 21, { lists: [null, stageList(s5)], open: [null, s5.open], lend: ['star_gatherer', null] }).state;
    const me = g.players[0];
    const foe = g.players[1];
    // 보너스 카드가 없다: 내 덱은 34장 그대로이고 빌린 카드는 덱 밖에서 온 한 장
    expect(me.bonus).toBeNull();
    expect(foe.bonus).toBeNull();
    expect(me.hand.length).toBe(RULES.startHand + 1);
    expect(me.deck.length + me.hand.length).toBe(35);
    const lent = me.hand.filter((c) => c.lent);
    expect(lent.map((c) => [c.defId, c.token])).toEqual([['star_gatherer', true]]);
    // 상대는 단계의 새 카드를 쥐고 시작한다 (createGame의 open)
    expect(foe.hand.length).toBe(RULES.startHand);
    for (const id of s5.open!.hand ?? []) expect(foe.hand.map((c) => c.defId)).toContain(id);
    expect(foe.deck.length + foe.hand.length).toBe(34);
    // 덱 섞기: 손의 다른 카드는 덱으로 돌아가 다시 뽑고, 빌린 카드는 그대로 손에 있다
    let st = g;
    if (st.preparing !== 0) st = applyAction(st, 1, { type: 'ready' }).state;
    if (st.preparing === 0 && st.phase === 'prep') {
      const r = applyAction(st, 0, { type: 'shuffle' });
      const h = r.state.players[0].hand;
      expect(h.filter((c) => c.lent).map((c) => c.defId)).toEqual(['star_gatherer']);
      expect(h.length).toBe(RULES.shuffleRefill + 1);
      expect(r.state.players[0].deck.some((c) => c.lent)).toBe(false);
      expect(r.state.players[0].deck.length + h.length).toBe(35);
    }
    // 빌린 카드를 내면 필드에 놓이고, 쓰러지면 매립지로 가지 않고 사라진다
    const s2 = createGame(['glass', 'steel'], 22, { lend: ['star_gatherer', null] }).state;
    const side = s2.preparing;
    if (side === 0) {
      s2.players[0].souls = 9;
      const card = s2.players[0].hand.find((c) => c.lent)!;
      const r = applyAction(s2, 0, { type: 'summon', card: card.uid, slot: 0 });
      const u = r.state.players[0].slots[0]!;
      expect(u.defId).toBe('star_gatherer');
      expect(u.token).toBe(true);
    }
  });

  it('빌려주는 카드: 그 단계의 상대가 쓰는 시즌의 레어. 깬 단계의 것만, 제 세력과 중립만 빌린다', () => {
    const all = sc.stages.flatMap((st) => st.lend ?? []);
    expect(new Set(all).size).toBe(all.length);
    for (const st of sc.stages) {
      for (const id of st.lend ?? []) {
        const d = getDef(id);
        expect(d.rarity, id).toBe('R');
        expect(d.season, id).toBe(sc.season);
        expect(Object.keys(st.in ?? {}), `${st.n}단계 ${id}`).toContain(id);
      }
    }
    // 시즌의 레어는 모두 어느 단계에선가 빌려준다
    const rares = [...new Set(sc.stages.flatMap((st) => Object.keys(st.in ?? {})))].filter((id) => getDef(id).rarity === 'R');
    expect([...all].sort()).toEqual(rares.sort());
    expect(lendable(sc, [], 'glass')).toEqual([]);
    expect(lendable(sc, [1], 'glass')).toEqual([]);
    expect(lendable(sc, [1, 2], 'glass')).toEqual(['star_gatherer']);
    expect(lendable(sc, [1, 2, 3], 'glass')).toEqual(['star_gatherer']);
    expect(lendable(sc, [1, 2, 3], 'steel')).toEqual(['meteoric_sword']);
    expect(lendable(sc, [1, 2, 3, 4, 5], 'glass')).toEqual(['star_gatherer', 'shooting_star']);
    expect(lendable(sc, [1, 2, 3, 4, 5], 'plastic')).toEqual(['meteor_dino', 'shooting_star']);
    expect(lendable(sc, [1, 2, 3, 4, 5], 'silicon')).toEqual(['shooting_star']);
  });

  it('단계마다 인물들이 주고받는 말이 있다: 싸우기 전에 둘 이상(상대 말고 다른 인물도 말한다), 이긴 뒤에 하나 이상. 말하는 이는 모두 있는 인물 (2027-01-01)', async () => {
    const { characterById } = await import('../characters');
    for (const s of sc.stages) {
      const talk = s.talk ?? [];
      const after = s.after ?? [];
      expect(talk.length, `${s.n}단계 talk`).toBeGreaterThanOrEqual(2);
      expect(talk.length, `${s.n}단계 talk`).toBeLessThanOrEqual(5);
      expect(after.length, `${s.n}단계 after`).toBeGreaterThanOrEqual(1);
      expect(talk.some(([who]) => who !== s.foe), `${s.n}단계: 다른 인물`).toBe(true);
      for (const [who, text] of [...talk, ...after]) {
        expect(characterById(who), `${s.n}단계 ${who}`).toBeTruthy();
        // 대사 상자에 두 줄 안쪽으로 들어갈 길이
        expect(text.length, `${s.n}단계 "${text}"`).toBeLessThanOrEqual(46);
      }
    }
  });

  it('기승전결: 첫 단계의 첫마디가 물음이고, 마지막 단계 뒤에 맺는 장면이 있다 (보스와 다른 인물 둘 이상이 말한다)', async () => {
    const { characterById } = await import('../characters');
    expect(sc.stages[0].talk?.[0][1]).toMatch(/[?까]/);
    const end = sc.ending!;
    expect(end.title.length).toBeGreaterThan(3);
    expect(end.talk.length).toBeGreaterThanOrEqual(4);
    expect(end.talk.length).toBeLessThanOrEqual(8);
    const boss = sc.stages[sc.stages.length - 1].foe;
    expect(end.talk.some(([who]) => who === boss)).toBe(true);
    expect(new Set(end.talk.map(([who]) => who).filter((w) => w !== boss)).size).toBeGreaterThanOrEqual(2);
    for (const [who, text] of end.talk) {
      expect(characterById(who), who).toBeTruthy();
      expect(text.length, text).toBeLessThanOrEqual(46);
      expect(text).not.toMatch(/[()]/);
    }
    // 보스는 가운데 단계의 말에서 미리 비친다 (그림자 · 검은 것)
    const mid = sc.stages.slice(3, 8).flatMap((s) => [...(s.talk ?? []), ...(s.after ?? [])].map((t) => t[1])).join(' ');
    expect(mid).toMatch(/그림자/);
    expect(mid).toMatch(/검은 것/);
  });

  it('단계마다 제목, 한 줄, 상대의 말 둘이 있다 (괄호 없이)', () => {
    for (const s of sc.stages) {
      const st = s as unknown as { say: { start: string; end: string } };
      for (const text of [s.title, s.line, st.say.start, st.say.end, ...(s.talk ?? []).map((t) => t[1]), ...(s.after ?? []).map((t) => t[1])]) {
        expect(text.length, `${s.n}단계`).toBeGreaterThan(3);
        expect(text, `${s.n}단계`).not.toMatch(/[()]/);
      }
    }
  });

  it('보상: 단계에서는 그 단계의 덱에 든 커먼과 언커먼만. 커먼은 모두 합쳐 넉 장. 레어는 주지 않는다', () => {
    const total: Record<string, number> = {};
    for (const s of sc.stages) {
      for (const [id, n] of Object.entries(s.reward.cards ?? {})) {
        const d = getDef(id);
        expect(d.season, d.name).toBe(1);
        expect(['C', 'UC'], d.name).toContain(d.rarity);
        expect(Object.keys(s.in ?? {}), `${s.n}단계 ${d.name}`).toContain(id);
        total[id] = (total[id] ?? 0) + n;
      }
      expect((s.reward.silver ?? 0) + (s.reward.essence ?? 0), `${s.n}단계`).toBeGreaterThan(0);
    }
    for (const id of seasonCards(1)) {
      const d = getDef(id);
      if (d.rarity === 'C') expect(total[id], d.name).toBe(4);
      if (d.rarity === 'UC') expect(total[id] ?? 0, d.name).toBeGreaterThanOrEqual(1);
      if (d.rarity === 'R') expect(total[id], d.name).toBeUndefined();
    }
    expect(sc.stages[8].reward.unlock).toBe('s1');
  });
});
