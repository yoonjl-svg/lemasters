// 캐릭터의 행동 지문 (docs/ai-tuning.md §4): 단계별 캐릭터 대 같은 단계 정석(중립). 승률·행동 지문·심리전 지표. 사용: LV=intro|basic|master npx vite-node scripts/ai/fingerprint.ts <캐릭터 id|neutral:덱> 바퀴 shard shards
// 한 바퀴 = 상대 덱 넷 × 자리 둘 × 시드 둘 = 16판. 상대는 같은 단계의 중립(새 엔진).
import { SIM, applyAction, createGame, getDef, type GameState, type Side } from '../../engine/index';
import { chooseAt } from '../../engine/brain';
import { characterById } from '../../engine/characters';
SIM.frames = false;
const LV = (process.env.LV ?? 'basic') as 'intro' | 'basic' | 'master';
const [who, R, shard, shards] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4]), Number(process.argv[5])];
const ch = who.startsWith('neutral:') ? null : characterById(who)!;
const deck = ch ? ch.deck : who.slice(who.indexOf(':') + 1);
const D = ['glass', 'steel', 'silicon', 'plastic'];
let gi = 0;
for (let r = 0; r < R; r++) for (const od of D) for (const mySide of [0, 1] as Side[]) for (let k = 0; k < 2; k++) {
  if (gi++ % shards !== shard) continue;
  const decks: [string, string] = mySide === 0 ? [deck, od] : [od, deck];
  let s: GameState = createGame(decks, 66000 + gi * 101).state;
  const m = { lifeDmg: 0, readies: 0, held: 0, unused: 0, units: 0, sites: 0, spells: 0, equips: 0, maxDebris: 0,
    attackTurns: 0, passes: 0, passSwing: 0, playSwing: 0, plays: 0, facedown: 0, intents: {} as Record<string, number>, cards: {} as Record<string, number> };
  let placed = 0, turnKey = -1;
  const pending: { turn: number; swing0: number; pass: boolean }[] = [];
  const swing = (t: GameState) => t.players[mySide].life - t.players[1 - mySide as Side].life;
  for (let n = 0; s.phase === 'prep' && n < 5000; n++) {
    const side = s.preparing;
    let a;
    if (side === mySide) {
      if (turnKey !== s.turn) { turnKey = s.turn; placed = 0; }
      const th = chooseAt(LV, s, side, ch?.style);
      a = th.action;
      if (a.type !== 'ready' && a.type !== 'shuffle') {
        placed++; m.intents[th.intent] = (m.intents[th.intent] ?? 0) + 1;
        const id = s.players[side].hand.find((h: any) => h.uid === (a as any).card)?.defId ?? '?';
        const k2 = id.startsWith('alloy:') ? 'alloy' : id; m.cards[k2] = (m.cards[k2] ?? 0) + 1;
      }
      if (a.type === 'spell') m.spells++;
      if (a.type === 'equip') m.equips++;
      if (a.type === 'site') m.sites++;
      if (a.type === 'ready') {
        const p = s.players[side];
        m.readies++; m.held += p.hand.length; m.unused += p.souls; m.units += p.slots.filter(Boolean).length;
        m.facedown += p.tactics.filter(Boolean).length;
        if (s.attacker === side) {
          m.attackTurns++;
          // 낼 수 있는 카드가 있는데도 공격 턴에 아무것도 안 냈나
          const could = p.hand.some((h) => (getDef(h.defId) as any).cost <= p.souls);
          const pass = placed === 0 && could;
          if (pass) m.passes++;
          pending.push({ turn: s.turn, swing0: swing(s), pass });
        }
      }
    } else a = chooseAt(LV, s, side).action;
    const res = applyAction(s, side, a);
    for (const e of res.events as any[]) if (e.t === 'lifeHit' && e.ref.side === mySide) m.lifeDmg += e.damage;
    s = res.state;
    m.maxDebris = Math.max(m.maxDebris, s.terrains.reduce((x, t) => x + t.debris, 0));
    // 공격 턴에서 두 턴 뒤(내 방어 턴의 전투까지)의 라이프 차 변화
    while (pending.length && (s.turn >= pending[0].turn + 2 || s.phase !== 'prep')) {
      const q = pending.shift()!;
      const d = swing(s) - q.swing0;
      if (q.pass) m.passSwing += d; else { m.playSwing += d; m.plays++; }
    }
  }
  console.log(JSON.stringify({ who, lv: LV, deck, od, win: s.winner === mySide ? 1 : 0, turns: s.turn, ...m }));
}
