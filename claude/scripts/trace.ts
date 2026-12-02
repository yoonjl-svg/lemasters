import { applyAction, chooseAction, createGame, getDef, unitHp } from '../engine/index';
import type { GameEvent, GameState } from '../engine/index';
const [a, b, seedS] = process.argv.slice(2);
let { state, events } = createGame([a ?? 'glass', b ?? 'steel'], Number(seedS ?? 5));
const nm = (id: string | null) => (id ? getDef(id).name : '?');
const board = (s: GameState) => s.players.map((p, i) => `P${i} ♥${p.life} 코스트${p.souls} 손${p.hand.length} 덱${p.deck.length} 매${p.discard.length} | ` + p.slots.map((u) => (u ? `${nm(u.defId)}(${unitHp(s, u)})${u.items.length ? '+' + u.items.length : ''}${u.spell ? '*' : ''}` : '__')).join(' ')).join('\n');
const fmt = (e: GameEvent) => {
  switch (e.t) {
    case 'placed': return `  P${e.side} 놓음 ${e.kind} ${nm(e.defId)} → ${e.target}`;
    case 'duelStart': return `  결투 @${e.index}(${nm(e.terrain)}) P${e.att.side}#${e.att.slot} vs P${e.dfd.side}#${e.dfd.slot}`;
    case 'coins': return `    동전 P${e.ref.side}#${e.ref.slot} ${e.flips.map((f) => (f ? 'H' : 'T')).join('')} → ${e.strikes}타${e.erased ? ' (지움 ' + e.erased + ')' : ''}`;
    case 'hit': return `    타격 → P${e.to.side}#${e.to.slot} ${e.damage} (남은 ${e.hp})${e.shattered ? ' 깨짐' : ''}`;
    case 'death': return `    쓰러짐 P${e.ref.side}#${e.ref.slot} ${nm(e.defId)} → ${e.to}`;
    case 'lifeHit': return `  라이프 공격 P${e.ref.side}#${e.ref.slot} ${e.damage} → ${e.life}`;
    case 'capture': return `    점거 @${e.index} P${e.side}`;
    case 'spell': return `    전술 열림 ${nm(e.defId)}`;
    case 'ability': return `    능력: ${e.text}`;
    case 'turnStart': return `== 턴 ${e.turn} 공격 P${e.attacker}`;
    case 'noKill': return `    (아무도 안 쓰러짐)`;
    case 'gameOver': return `** 승자 P${e.winner}`;
    case 'used': return `    사용: ${e.text}`;
    case 'site': return `    건축물 ${nm(e.defId)}: ${e.text}`;
    default: return null;
  }
};
for (const e of events) { const l = fmt(e); if (l) console.log(l); }
while (state.phase === 'prep') {
  const side = state.preparing;
  const act = chooseAction(state, side);
  if (act.type === "ready") console.log(`  [P${side} 손: ${state.players[side].hand.map((c) => nm(c.defId) + getDef(c.defId).cost).join(", ")}]`);
  if (act.type === "ready" && side !== state.attacker) console.log(board(state));
  const r = applyAction(state, side, act);
  for (const e of r.events) { const l = fmt(e); if (l) console.log(l); }
  state = r.state;
}
