// 퍼저가 진짜 버그를 잡는지 확인: 일부러 망가뜨린 상태를 넣으면 검사가 걸려야 한다
import { check } from './invariants';
import { createGame, chooseAction, applyAction } from '../../engine';
import type { GameState } from '../../engine';
let s: GameState = createGame(['steel', 'glass'], 3, { bonus: true }).state;
for (let i = 0; i < 14 && s.phase === 'prep'; i++) s = applyAction(s, s.preparing, chooseAction(s, s.preparing)).state;
const cases: [string, (t: GameState) => void][] = [
  ['깨끗한 상태', () => {}],
  ['uid 중복', (t) => t.players[0].hand.push({ ...t.players[0].deck[0] })],
  ['라이프 NaN', (t) => (t.players[1].life = NaN)],
  ['코스트 음수', (t) => (t.players[0].souls = -1)],
  ['죽은 유닛이 남음', (t) => {
    const p = t.players.find((p) => p.slots.some(Boolean))!;
    const u = p.slots.find(Boolean)!;
    u.dmg = 999;
  }],
  ['손 안 한도 초과', (t) => { while (t.players[0].hand.length < 12) t.players[0].hand.push({ uid: 90000 + t.players[0].hand.length, defId: 'hammer' }); }],
  ['끝났는데 승자 없음', (t) => { t.phase = 'over'; t.winner = null; }],
];
console.log('phase', s.phase, 'units', s.players.map((p) => p.slots.filter(Boolean).length));
for (const [name, f] of cases) {
  const t = structuredClone(s);
  f(t);
  const r = check(t);
  console.log(`${name}: ${r.length ? '걸림 ✓ ' + r.join(' | ') : '안 걸림'}`);
}
