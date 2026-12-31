// 시나리오 (시즌의 새 카드를 보여 주는 단계들, docs/season-1.md). 2026-12-31 초안: 아직 게임 화면에는 쓰지 않는다.
// 단계의 상대 덱은 그 세력의 기본 덱에서 몇 장을 빼고 시즌 카드를 넣은 컨셉 덱이다 (덱 짜기 규칙을 그대로 지킨다)
import season1 from '../data/scenario/season-1.json';
import { getDeck, type CardList } from './cards';
import type { StageOpen } from './game';

export interface Stage {
  n: number;
  /** 상대 캐릭터 (characters.ts의 id) */
  foe: string;
  /** 상대의 기본 덱 */
  deck: string;
  /** 상대 AI의 단계 */
  level: 'intro' | 'basic' | 'master';
  title: string;
  /** 단계 목록의 한 줄: 이 판에서 볼 것 */
  line: string;
  /** 이 단계가 보여 주는 새 카드 */
  shows: string[];
  /** 기본 덱에서 빼는 카드와 넣는 카드 [카드 id]: 장 수 */
  out?: Record<string, number>;
  in?: Record<string, number>;
  /** 시작 배치: 상대가 놓거나 쥔 채 시작하는 새 카드 (game.ts openWith) */
  open?: StageOpen;
  /** 처음 깼을 때 받는 것 */
  reward: { cards?: Record<string, number>; silver?: number; essence?: number; unlock?: string };
}
export interface Scenario {
  season: number;
  name: string;
  stages: Stage[];
}
export const SCENARIOS: Scenario[] = [season1 as unknown as Scenario];
export const scenarioOf = (season: number): Scenario | undefined => SCENARIOS.find((x) => x.season === season);

/** 그 단계 상대의 카드 목록. 바꾸는 것이 없으면(보스) null = 기본 덱 그대로 */
export function stageList(st: Stage): CardList | null {
  if (!st.out && !st.in) return null;
  const cards: CardList = getDeck(st.deck).cards.map(([id, n]) => [id, n]);
  const at = (id: string): [string, number] => {
    let c = cards.find((x) => x[0] === id);
    if (!c) {
      c = [id, 0];
      cards.push(c);
    }
    return c;
  };
  for (const [id, n] of Object.entries(st.out ?? {})) at(id)[1] -= n;
  for (const [id, n] of Object.entries(st.in ?? {})) at(id)[1] += n;
  return cards.filter(([, n]) => n !== 0);
}
