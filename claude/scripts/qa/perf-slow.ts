// 마스터가 오래 생각하는 상태의 특징 (2026-12-14)
import { applyAction, chooseAction, createGame, type GameState } from '../../engine';
import { chooseAt } from '../../engine/brain';
import { candidateActions } from '../../engine/master';
const decks = ['steel', 'glass', 'silicon', 'plastic', 'dark'];
const states: GameState[] = [];
let k = 0;
while (states.length < 60) {
  const pair: [string, string] = [decks[k % 5], decks[(k * 3 + 1) % 5]];
  let s = createGame(pair, 1000 + k++, { bonus: true }).state;
  for (let i = 0; i < 400 && s.phase === 'prep'; i++) {
    if (i % 9 === 4 && states.length < 60) states.push(s);
    s = applyAction(s, s.preparing, chooseAction(s, s.preparing)).state;
  }
}
const rows = states.map((s) => {
  const side = s.preparing;
  const t0 = performance.now();
  chooseAt('master', s, side);
  const ms = performance.now() - t0;
  const p = s.players[side];
  const o = s.players[1 - side];
  return { ms: Math.round(ms), deck: p.deckId, opp: o.deckId, turn: s.turn, att: s.attacker === side, hand: p.hand.length, souls: p.souls, cands: candidateActions(s, side).length, mine: p.slots.filter(Boolean).length, theirs: o.slots.filter(Boolean).length };
});
rows.sort((a, b) => b.ms - a.ms);
for (const r of rows.slice(0, 12)) console.log(JSON.stringify(r));
console.log('…빠른 쪽');
for (const r of rows.slice(-5)) console.log(JSON.stringify(r));
