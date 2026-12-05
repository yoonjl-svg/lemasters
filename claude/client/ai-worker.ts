// AI를 화면과 따로 돌리는 웹 워커 (2026-12-03, 2026-12-05 새 엔진으로).
// 마스터는 한 수를 고를 때 앞날을 여러 판 두어 보느라 휴대폰에서 1초 가까이 걸린다. 그동안 화면이 멈추지 않게 여기서 생각한다.
import { chooseAt } from '../engine/brain';
import { characterById } from '../engine/characters';
import type { AiLevel, GameState, Side } from '../engine/index';

self.onmessage = (e: MessageEvent<{ id: number; level: AiLevel; state: GameState; side: Side; char?: string }>) => {
  const { id, level, state, side, char } = e.data;
  const action = chooseAt(level, state, side, char ? characterById(char)?.style : undefined).action;
  (self as unknown as Worker).postMessage({ id, action });
};
