// 실험용 판 읽기 모형을 engine/brain.ts의 VALUE_MODELS에 채운다 (docs/ai-tuning.md §3).
// 모형 파일은 scripts/brain-fit2.py --save가 쓴 JSON (덱마다 vocab·lr22·lr42·lrCards·mlp).
// 사용: EVAL_MODELS='{"이름":"모형.json#종류"}'  종류 = lr22 | lr42 | cards | mlp
//   그다음 VARIANTS의 ThinkOptions에 "model":"이름"을 넣는다. 예: scripts/ai/vs.ts의 n-<변형>
import { readFileSync } from 'node:fs';
import { VALUE_MODELS, cardCounts, features, featuresExt } from '../../engine/brain';
import type { GameState, Side } from '../../engine/types';

export interface DeckModel {
  vocab: Record<string, number>;
  lr22: number[];
  lr42: number[];
  lrCards: number[];
  mlp: [number[][], number[], number[], number[]];
}

const dot = (w: number[], x: number[]) => w.reduce((n, v, i) => n + v * x[i], 0);

/** 한 덱 모형으로 로짓 하나 (x = 기본 22 + 넓힌 20, cards = cardCounts) */
export function predict(m: DeckModel, kind: string, x: number[], cards: Record<string, number>, w1t?: number[][]): number {
  if (kind === 'lr22') return dot(m.lr22, x.slice(0, m.lr22.length));
  if (kind === 'lr42') return dot(m.lr42, x);
  const c = new Array<number>(Object.keys(m.vocab).length).fill(0);
  for (const [k, v] of Object.entries(cards)) {
    const j = m.vocab[k];
    if (j !== undefined) c[j] = v / 3;
  }
  const z = [...x, ...c];
  if (kind === 'cards') return dot(m.lrCards, z);
  const [W1, b1, W2, b2] = m.mlp;
  const cols = w1t ?? b1.map((_, j) => W1.map((row) => row[j]));
  let out = b2[0];
  cols.forEach((col, j) => (out += Math.tanh(b1[j] + dot(col, z)) * W2[j]));
  return out;
}

export function loadValueModel(path: string, kind: string): (s: GameState, side: Side) => number | null {
  const M = JSON.parse(readFileSync(path, 'utf8')) as Record<string, DeckModel>;
  // 신경망의 첫 층을 은닉 단위마다 한 줄로 (곱셈을 빨리)
  const W1T: Record<string, number[][]> = {};
  for (const [d, m] of Object.entries(M)) W1T[d] = m.mlp[1].map((_, j) => m.mlp[0].map((row) => row[j]));
  return (s, side) => {
    const deck = s.players[side].deckId;
    const m = M[deck];
    if (!m) return null;
    return predict(m, kind, [...features(s, side), ...featuresExt(s, side)], cardCounts(s, side), W1T[deck]);
  };
}

for (const [name, spec] of Object.entries(JSON.parse(process.env.EVAL_MODELS ?? '{}') as Record<string, string>)) {
  const [path, kind] = spec.split('#');
  VALUE_MODELS[name] = loadValueModel(path, kind ?? 'mlp');
}
