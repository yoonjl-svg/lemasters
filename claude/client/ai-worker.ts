// AI를 화면과 따로 돌리는 웹 워커 (2026-12-03, 2026-12-05 새 엔진으로).
// 마스터는 한 수를 고를 때 앞날을 여러 판 두어 보느라 휴대폰에서 1초 가까이 걸린다. 그동안 화면이 멈추지 않게 여기서 생각한다.
import { chooseAt } from '../engine/brain';
import { characterById } from '../engine/characters';
import { chooseAction } from '../engine/ai';
import type { Action, AiLevel, GameState, Side } from '../engine/index';

self.onmessage = (e: MessageEvent<{ id: number; level: AiLevel; state: GameState; side: Side; char?: string }>) => {
  const { id, level, state, side, char } = e.data;
  // 오류가 나도 답은 보낸다 (2026-12-14): 답이 없으면 화면이 30초를 기다렸다 같은 생각을 다시 해 같은 오류로 멈출 수 있었다
  let action: Action;
  try {
    // 마스터는 한 수에 6초까지만 (2026-12-14 출시 전 점검: 공격 턴에 이 서버에서도 9초, 휴대폰은 몇 배까지 걸렸다.
    // 처음 2초로 두었다가 느린 기기에서 실력이 5~10%p 떨어져 만든 사람이 6초로 늘렸다)
    action = chooseAt(level, state, side, char ? characterById(char)?.style : undefined, level === 'master' ? { budgetMs: 6000 } : {}).action;
  } catch {
    action = chooseAction(state, side);
  }
  (self as unknown as Worker).postMessage({ id, action });
};
