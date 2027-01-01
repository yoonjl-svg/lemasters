// 시나리오 (시즌의 새 카드를 보여 주는 단계들, docs/season-1.md). 2026-12-31 초안, 2027-01-01 게임에 넣음.
// 플레이어는 제 덱으로 싸우고(만든 사람: '상대 AI에게 컨셉 덱을 주고 파훼법을 연구하게'), 깬 단계의 레어를 한 장 빌려 손에 쥐고 시작한다
// 단계의 상대 덱은 그 세력의 기본 덱에서 몇 장을 빼고 시즌 카드를 넣은 컨셉 덱이다 (덱 짜기 규칙을 그대로 지킨다)
import season1 from '../data/scenario/season-1.json';
import { deckPool, getDeck, type CardList } from './cards';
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
  /** 상대가 시작할 때와 진 뒤에 하는 말 */
  say?: { start: string; end: string };
  /** 싸우기 전에 인물들이 주고받는 말 [인물 id, 말]. 그 뒤에 say.start가 이어진다 (2027-01-01 만든 사람: '등장인물들 사이에 대사를 통해서
   *  내용이 좀 진행되면서 그 서사를 엿볼 수 있다거나'). 설명글(지문)은 두지 않는다 */
  talk?: [string, string][];
  /** 이긴 뒤 say.end에 이어지는 말 [인물 id, 말]: 다음에 갈 곳을 넌지시 */
  after?: [string, string][];
  /** 깨면 빌려주는 레어: 시나리오 안에서만, 한 판에 한 장을 손에 쥐고 시작한다 (2027-01-01 만든 사람) */
  lend?: string[];
  /** 처음 깼을 때 받는 것 */
  reward: { cards?: Record<string, number>; silver?: number; essence?: number; unlock?: string };
}
export interface Scenario {
  season: number;
  name: string;
  story?: string;
  stages: Stage[];
  /** 마지막 단계를 깬 뒤의 맺는 장면: 제목과 인물들의 말 [인물 id, 말]. 처음에 던진 물음이 여기서 풀린다 (2027-01-01 만든 사람: '약간의 기승전결은
   *  있어야 될 거 아니야. 나중에 사일로가 나오고 초반부에 제기됐던 미스테리가 해결된다거나 어떤 결말이 주어진다거나') */
  ending?: { title: string; talk: [string, string][] };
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

/** 빌릴 수 있는 카드: 깬 단계(cleared: 단계 번호)가 빌려주는 레어 가운데 그 덱에 넣을 수 있는 것 (제 세력과 중립. 덱 짜기 규칙과 같다) */
export function lendable(sc: Scenario, cleared: readonly number[], deckId: string): string[] {
  const pool = new Set(deckPool(deckId));
  const out: string[] = [];
  for (const st of sc.stages) {
    if (!cleared.includes(st.n)) continue;
    for (const id of st.lend ?? []) if (pool.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}
