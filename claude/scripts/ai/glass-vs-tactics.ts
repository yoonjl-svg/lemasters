// 유리가 실리콘에게 지는 길 (2026-12-16 만든 사람의 세 개념 비교용): 유리 유닛이 받는 피해·쓰러짐을 출처별로 센다.
//   전투 시작~첫 결투 전의 피해(전술 피해) / 결투 중 피해 / 그 밖(턴 끝 오버클럭 등). 해킹으로 빼앗긴 수
// 사용: OPP=silicon N=40 npx vite-node scripts/ai/glass-vs-tactics.ts
import { applyAction, createGame, getDef, SIM, type GameState, type Side } from '../../engine/index';
import { chooseAt } from '../../engine/brain';
SIM.frames = false;
const N = Number(process.env.N ?? 40);
const OPP = process.env.OPP ?? 'silicon';
const st = { games: 0, wins: 0, deaths: { duel: 0, tactic: 0, other: 0, shatterDuel: 0, shatterTactic: 0 }, dmg: { duel: 0, tactic: 0, other: 0 }, steals: 0, byTactic: {} as Record<string, { dmg: number; kills: number; uses: number }> };
for (let g = 0; g < N; g++) {
  const seat: Side = (g % 2) as Side;
  const foe: Side = (1 - seat) as Side;
  const decks = seat === 0 ? ['glass', OPP] : [OPP, 'glass'];
  let s: GameState = createGame(decks as [string, string], 5000 + g).state;
  let steps = 0;
  while (s.phase !== 'over' && steps++ < 4000) {
    const side = s.preparing;
    const r = applyAction(s, side, chooseAt('basic', s, side).action);
    let lastTactic: string | null = null; // 이 전투에서 마지막으로 열린 상대 전술
    let phase: 'prep' | 'tactics' | 'duel' = 'prep'; // 전술은 전투가 시작될 때(첫 결투 전) 열린다. 전술 피해의 출처 칸은 기록용 대표 유닛이라 출처로는 가를 수 없다
    const lastSrc: Record<number, { src: 'duel' | 'tactic' | 'other'; shatter: boolean; tac: string | null }> = {};
    for (const e of r.events) {
      if (e.t === 'battleStart') phase = 'tactics';
      if (e.t === 'duelStart') phase = 'duel';
      if (e.t === 'spell' && e.ref.side === foe) { lastTactic = getDef(e.defId).name; (st.byTactic[lastTactic] ??= { dmg: 0, kills: 0, uses: 0 }).uses++; }
      if (e.t === 'steal') st.steals++;
      if (e.t === 'hit' && e.to.side === seat && e.damage > 0) {
        const src = phase === 'tactics' ? 'tactic' : phase === 'duel' ? 'duel' : 'other';
        st.dmg[src] += e.damage;
        if (src === 'tactic' && lastTactic) st.byTactic[lastTactic].dmg += e.damage;
        lastSrc[e.to.slot] = { src, shatter: e.shattered, tac: lastTactic };
      }
      if (e.t === 'death' && e.ref.side === seat) {
        const l = lastSrc[e.ref.slot];
        const src = l?.src ?? 'other';
        st.deaths[src]++;
        if (l?.shatter && src === 'duel') st.deaths.shatterDuel++;
        if (l?.shatter && src === 'tactic') st.deaths.shatterTactic++;
        if (src === 'tactic' && l?.tac && st.byTactic[l.tac]) st.byTactic[l.tac].kills++;
      }
    }
    s = r.state;
  }
  st.games++; if (s.winner === seat) st.wins++;
}
console.log(JSON.stringify({ opp: OPP, win: +(100 * st.wins / st.games).toFixed(1), perGame: { deaths: Object.fromEntries(Object.entries(st.deaths).map(([k, v]) => [k, +(v / st.games).toFixed(2)])), dmg: Object.fromEntries(Object.entries(st.dmg).map(([k, v]) => [k, +(v / st.games).toFixed(1)])), steals: +(st.steals / st.games).toFixed(2) }, byTactic: st.byTactic }));
