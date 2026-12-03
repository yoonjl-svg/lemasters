// 마스터 AI를 화면과 따로 돌리는 웹 워커 (2026-12-03).
// 마스터는 한 수를 고를 때 앞날을 수백 판 두어 보느라 휴대폰에서 1초 가까이 걸린다. 그동안 화면이 멈추지 않게 여기서 생각한다.
import { chooseBy } from '../engine/index';
import type { AiLevel, GameState, Side } from '../engine/index';

self.onmessage = (e: MessageEvent<{ id: number; level: AiLevel; state: GameState; side: Side }>) => {
  const { id, level, state, side } = e.data;
  const action = chooseBy(level, state, side);
  (self as unknown as Worker).postMessage({ id, action });
};
