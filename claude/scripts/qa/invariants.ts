// 출시 전 검사의 불변 조건 (2026-12-14): 퍼저(fuzz.ts)와 자체 시험(fuzz-selftest.ts)이 함께 쓴다
import { HIDDEN, RULES, getView, maxHp, redactState, unitHp, unitStats } from '../../engine';
import type { GameState, Side } from '../../engine';

export function check(s: GameState): string[] {
  const bad: string[] = [];
  // 서 있으면 점거 (2026-12-16): 자리 잡은 유닛은 그 칸에 서 있고, 주인이 있으면 자리 잡은 쪽과 같다
  if (RULES.land === 'presence' && s.phase !== 'over')
    s.terrains.forEach((t, i) => {
      if (!t.claim) return;
      if (s.players[t.claim.side].slots[i]?.uid !== t.claim.uid) bad.push(`땅 ${i} 자리 잡은 유닛 ${t.claim.uid}이 칸에 없다`);
      if (t.controller !== null && t.controller !== t.claim.side) bad.push(`땅 ${i} 주인 ${t.controller} ≠ 자리 잡은 쪽 ${t.claim.side}`);
    });
  // 주인만 남은 땅(지키는 유닛 없음)에는 어느 쪽 유닛도 서 있지 않다 (주인 쪽이 서면 이어 점거, 상대가 서면 풀린다)
  if (RULES.land === 'presence' && s.phase !== 'over')
    s.terrains.forEach((t, i) => {
      if (t.controller !== null && !t.claim && (s.players[0].slots[i] || s.players[1].slots[i])) bad.push(`땅 ${i} 주인만 남았는데 칸에 유닛이 있다`);
    });
  const uids = new Map<number, string>();
  const note = (uid: number, where: string) => {
    if (uids.has(uid)) bad.push(`uid ${uid} 중복: ${uids.get(uid)} · ${where}`);
    else uids.set(uid, where);
  };
  s.players.forEach((p, sd) => {
    const fin = (v: number, what: string) => {
      if (!Number.isFinite(v)) bad.push(`${sd} ${what}가 유한하지 않다: ${v}`);
    };
    fin(p.life, '라이프');
    fin(p.souls, '코스트');
    if (p.souls < 0) bad.push(`${sd} 코스트 음수 ${p.souls}`);
    if (p.slots.length !== RULES.slots) bad.push(`${sd} 칸 수 ${p.slots.length}`);
    if (p.tactics.length !== RULES.tactics) bad.push(`${sd} 전술 칸 수 ${p.tactics.length}`);
    if (p.hand.length > RULES.handCap) bad.push(`${sd} 손 안 ${p.hand.length}장 > 한도 ${RULES.handCap}`);
    p.deck.forEach((c) => note(c.uid, `${sd}덱`));
    p.hand.forEach((c) => note(c.uid, `${sd}손`));
    p.discard.forEach((c) => note(c.uid, `${sd}매립지`));
    p.returning.forEach((c) => note(c.uid, `${sd}귀환`));
    p.tactics.forEach((c) => c && note(c.uid, `${sd}전술`));
    p.slots.forEach((u, i) => {
      if (!u) return;
      note(u.uid, `${sd}칸${i}`);
      u.items.forEach((it) => note(it.uid, `${sd}칸${i}강화`));
      if (u.owner !== sd) bad.push(`${sd}칸${i} ${u.defId} owner=${u.owner}`);
      if (s.phase === 'prep') {
        const hp = unitHp(s, u);
        if (!(hp > 0)) bad.push(`${sd}칸${i} ${u.defId} 체력 ${hp} (max ${maxHp(s, u)}, dmg ${u.dmg})가 필드에 남음`);
      }
      const st = unitStats(s, u, i);
      fin(st.atk, `칸${i} 공격`);
      fin(st.def, `칸${i} 방어`);
      fin(st.coins, `칸${i} 동전`);
    });
    (p.stars ?? []).forEach((x) => {
      if (p.slots[x.slot]) bad.push(`${sd} 별의 죽음 칸${x.slot}에 유닛이 있다`);
    });
  });
  s.terrains.forEach((t, i) => {
    if (!(t.debris >= 0)) bad.push(`땅${i} 잔해 ${t.debris}`);
  });
  if (s.phase === 'over' && s.winner === null) bad.push('끝났는데 승자가 없다');
  if (s.phase === 'prep' && s.turn > RULES.maxTurns + 1) bad.push(`턴 ${s.turn}이 상한을 넘었다`);
  // JSON 왕복
  try {
    const j = JSON.stringify(s);
    if (JSON.stringify(JSON.parse(j)) !== j) bad.push('JSON 왕복이 다르다');
  } catch (e) {
    bad.push(`JSON 실패: ${(e as Error).message}`);
  }
  // 보기와 가린 상태
  for (const viewer of [0, 1] as Side[]) {
    const opp = (1 - viewer) as Side;
    try {
      const v = getView(s, viewer);
      const oh = v.players[opp] as unknown as { hand?: unknown[]; handCount?: number };
      if (Array.isArray(oh.hand) && oh.hand.some((c) => (c as { defId?: string }).defId && (c as { defId: string }).defId !== HIDDEN))
        bad.push(`보기 ${viewer}에서 상대 손 안이 보인다`);
    } catch (e) {
      bad.push(`getView(${viewer}) 예외: ${(e as Error).message}`);
    }
    try {
      const r = redactState(s, viewer);
      if (r.players[opp].hand.some((c) => c.defId !== HIDDEN)) bad.push(`가린 상태 ${viewer}에서 상대 손 안이 보인다`);
      if (r.players[viewer].deck.some((c) => c.defId !== HIDDEN)) bad.push(`가린 상태 ${viewer}에서 내 덱 순서가 보인다`);
      if (r.players[opp].deck.some((c) => c.defId !== HIDDEN)) bad.push(`가린 상태 ${viewer}에서 상대 덱이 보인다`);
      if (r.rng !== 0) bad.push('가린 상태에 난수가 남았다');
    } catch (e) {
      bad.push(`redactState(${viewer}) 예외: ${(e as Error).message}`);
    }
  }
  return bad;
}

if (process.env.FUZZ_NO_MAIN) process.exit(0);
