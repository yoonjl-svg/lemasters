import { DECKS, applyAction, chooseAction, createGame, getDef } from '../engine/index';
import type { Side } from '../engine/index';
const ids = DECKS.map((d) => d.id);
const S: Record<string, any> = {};
for (const i of ids) S[i] = { kills: 0, deaths: 0, duelsA: 0, winA: 0, duelsD: 0, winD: 0, noKillA: 0, lifeDealt: 0, unspent: 0, readies: 0, units: 0, dmgDealt: 0, strikes: 0, zeroDmg: 0, unitsPlaced: 0, games: 0 };
for (const a of ids) for (const b of ids) { if (a === b) continue; for (let k = 0; k < 60; k++) {
  let { state } = createGame([a, b], 99991 * k + ids.indexOf(a) * 13 + ids.indexOf(b));
  const deck = (s: Side) => (s === 0 ? a : b);
  S[a].games++; S[b].games++;
  let curA: Side = 0;
  while (state.phase === 'prep') {
    const side = state.preparing;
    const act = chooseAction(state, side);
    if (act.type === 'ready') { S[deck(side)].unspent += state.players[side].souls; S[deck(side)].readies++; S[deck(side)].units += state.players[side].slots.filter(Boolean).length; }
    const r = applyAction(state, side, act);
    for (const e of r.events) {
      if (e.t === 'duelStart') { curA = e.att.side; S[deck(e.att.side)].duelsA++; S[deck(e.dfd.side)].duelsD++; }
      if (e.t === 'duelEnd' && e.winner !== null) { if (e.winner === curA) S[deck(curA)].winA++; else S[deck(e.winner)].winD++; }
      if (e.t === 'noKill') S[deck(curA)].noKillA++;
      if (e.t === 'death') { S[deck(e.ref.side)].deaths++; S[deck(e.ref.side === 0 ? 1 : 0)].kills++; }
      if (e.t === 'lifeHit') S[deck(e.ref.side)].lifeDealt += e.damage;
      if (e.t === 'hit' && e.from) { S[deck(e.from.side)].strikes++; S[deck(e.from.side)].dmgDealt += e.damage; if (e.damage === 0) S[deck(e.from.side)].zeroDmg++; }
      if (e.t === 'placed' && e.kind === 'unit') S[deck(e.side)].unitsPlaced++;
    }
    state = r.state;
  }
}}
const f = (x: number) => x.toFixed(2);
for (const i of ids) { const s = S[i]; console.log(i, `공격결투승 ${f(s.winA / s.duelsA)} 방어결투승 ${f(s.winD / s.duelsD)} 무승부(공격) ${f(s.noKillA / s.duelsA)} 킬/데스 ${f(s.kills / s.deaths)} 판당라이프피해 ${f(s.lifeDealt / s.games)} 남긴코스트 ${f(s.unspent / s.readies)} 판위유닛 ${f(s.units / s.readies)} 타당피해 ${f(s.dmgDealt / s.strikes)} 0피해타 ${f(s.zeroDmg / s.strikes)} 판당소환 ${f(s.unitsPlaced / s.games)}`); }
