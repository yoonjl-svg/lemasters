// 튜토리얼 자동 점검 (2026-12-18, 만든 사람: 튜토리얼을 만들거나 고칠 때만 돌린다).
// 레슨마다 단계를 차례로 따라가며 벨라가 시킨 수(demo)를 두고, 상대는 대본대로 둔다. 모든 단계를 지나 끝나는지 본다.
// 사용: npm run -s tutorial-check
import { LESSONS, TUT_ME, TUT_OPP, type TutCtx } from '../client/tutorial';
import { SIM, applyAction, checkAction, chooseAction, type GameState } from '../engine/index';

SIM.frames = false;
let bad = 0;
for (const L of LESSONS) {
  if (L.free) continue;
  let s: GameState = L.setup();
  let step = 0;
  let sel: number | null = null;
  let t0 = s.turn;
  const log: string[] = [];
  for (let k = 0; k < 400 && step < L.steps.length; k++) {
    // 화면처럼: 저절로 넘어가는 단계를 먼저 넘기고 (상대가 한 수 둘 때마다 화면이 다시 그려지며 넘어간다)
    const c0: TutCtx = { s, sel, t0, busy: false };
    if (!L.steps[step].button && L.steps[step].until?.(c0)) {
      step++;
      t0 = s.turn;
      sel = null;
      continue;
    }
    if (s.phase === 'prep' && s.preparing === TUT_OPP) {
      let a = L.opp ? L.opp(s) : chooseAction(s, TUT_OPP);
      if (checkAction(s, TUT_OPP, a) !== null) a = { type: 'ready' };
      // 설명하는 단계(hold) 동안 상대는 준비 완료를 미룬다
      if (!(a.type === 'ready' && L.steps[step].hold)) {
        s = applyAction(s, TUT_OPP, a).state;
        continue;
      }
    }
    const st = L.steps[step];
    const c: TutCtx = { s, sel, t0, busy: false };
    if (st.button) {
      step++;
      t0 = s.turn;
      continue;
    }
    const d = st.demo?.(c);
    if (!d) {
      log.push(`단계 ${step + 1}에서 둘 수가 없다: ${st.say.slice(0, 30)}`);
      break;
    }
    if ('select' in d) {
      sel = d.select;
      continue;
    }
    const allowed = st.allow === 'free' || !st.allow || st.allow(d, c);
    const err = checkAction(s, TUT_ME, d);
    if (!allowed || err) {
      log.push(`단계 ${step + 1}: ${d.type} ${allowed ? '' : '(허용 안 됨)'} ${err ?? ''}`);
      break;
    }
    s = applyAction(s, TUT_ME, d).state;
    sel = null;
  }
  const ok = step >= L.steps.length;
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : '실패'} ${L.title} (${step}/${L.steps.length} 단계, 턴 ${s.turn}, 라이프 ${s.players[TUT_ME].life}:${s.players[TUT_OPP].life})${log.length ? ' · ' + log.join(' / ') : ''}`);
}
console.log(bad ? `튜토리얼 문제 ${bad}` : '튜토리얼 문제 없음');
if (bad) process.exitCode = 1;
