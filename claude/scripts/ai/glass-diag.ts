// 유리가 어디서 지는가 (2026-12-16, 새 카드 설계용): 상대 덱마다 n판, 유리 유닛이 어떻게 쓰러지는지·언제 무엇을 내는지
import { applyAction, createGame, getDef, SIM, type GameState, type Side } from '../../engine/index';
import { chooseAt } from '../../engine/brain';
SIM.frames = false;
const N = Number(process.env.N ?? 30);
const out: Record<string, unknown> = {};
for (const opp of ['steel', 'silicon', 'plastic']) {
  const st = { games: 0, wins: 0, deaths: 0, shatter: 0, byTactic: 0, endTurn: 0, firstUnitTurn: 0, firstUnitN: 0, lifeLost5: 0, unitsPlayed: 0, costPlayed: 0, emptyBattles: 0, battles: 0, stolen: 0 };
  for (let g = 0; g < N; g++) {
    const seat: Side = (g % 2) as Side;
    const decks = seat === 0 ? ['glass', opp] : [opp, 'glass'];
    let s: GameState = createGame(decks as [string, string], 1000 + g).state;
    let steps = 0, firstUnit = 0, life5 = -1;
    while (s.phase !== 'over' && steps++ < 4000) {
      const side = s.preparing;
      const a = chooseAt('basic', s, side).action;
      if (side === seat && a.type === 'summon') {
        const c = s.players[side].hand.find((h) => h.uid === a.card);
        if (c) { st.unitsPlayed++; st.costPlayed += getDef(c.defId).cost; if (!firstUnit) firstUnit = s.turn; }
      }
      const r = applyAction(s, side, a);
      for (const e of r.events) {
        if (e.t === 'hit' && e.to.side === seat && e.shattered) st.shatter++;
        if (e.t === 'death' && e.ref.side === seat) st.deaths++;
        if (e.t === 'steal') st.stolen++;
        if (e.t === 'battleStart' || e.t === 'battle') st.battles++;
      }
      s = r.state;
      if (s.turn === 6 && life5 < 0) life5 = s.players[seat].life;
    }
    st.games++; if (s.winner === seat) st.wins++;
    st.endTurn += s.turn; if (firstUnit) { st.firstUnitTurn += firstUnit; st.firstUnitN++; }
    st.lifeLost5 += 20 - (life5 < 0 ? s.players[seat].life : life5);
  }
  out[opp] = { win: +(100 * st.wins / st.games).toFixed(1), shatterShare: +(100 * st.shatter / Math.max(1, st.deaths)).toFixed(1), deathsPerGame: +(st.deaths / st.games).toFixed(1), avgEnd: +(st.endTurn / st.games).toFixed(1), firstUnitTurn: +(st.firstUnitTurn / Math.max(1, st.firstUnitN)).toFixed(1), lifeLostBy6: +(st.lifeLost5 / st.games).toFixed(1), avgUnitCost: +(st.costPlayed / Math.max(1, st.unitsPlayed)).toFixed(2), stolenPerGame: +(st.stolen / st.games).toFixed(2) };
  console.error(opp, JSON.stringify(out[opp]));
}
console.log(JSON.stringify(out));
