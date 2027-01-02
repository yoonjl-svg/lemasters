// 센 내 덱 (2027-01-02): 기본 덱에서 등급 한도(커먼 5 · 언커먼 4 · 레어 3 · 유니크 2)와 덱 점수 120을 채운 덱을 정해진 규칙으로 만든다.
// 덱 제한이 4 · 3 · 2 · 1에서 늘고 재료 상점이 생긴 뒤, 플레이어가 짤 수 있는 덱이 시나리오 단계를 얼마나 쉽게 만드는지 재려고 만들었다
// (만든 사람: '시나리오 난이도 재봐'). 사람이 공들여 짠 덱이 아니라 '등급 높은 카드를 가득 넣은 덱'의 눈금이다.
// 규칙:
//   · 종류(유닛 · 전술 · 강화 · 건축)마다 장 수는 기본 덱 그대로. 기본 덱에 든 카드만 쓴다(시즌의 카드는 시나리오를 끝내야 열린다)
//   · 유니크부터, 그다음 레어를 비용이 높은 것부터 한 장씩 늘린다. 늘릴 때마다 같은 종류에서 등급이 가장 낮고 비용이 가장 가까운 카드를 한 장 뺀다
//   · 어느 카드도 한 장 밑으로는 빼지 않는다. 덱 점수가 120을 넘게 되는 바꿈은 건너뛴다
// 사용: BOOST_SHOW=1 npx vite-node scripts/ai/boost.ts   (또는 BOOST_SHOW=glass,steel)  →  덱마다 바꾼 것, 덱 점수, card-check의 SET에 넣을 글
import { DECK_POINT_CAP, DECKS, RARITY_LIMIT, RARITY_POINTS, getDeck, getDef, listPoints, listProblems, type CardList } from '../../engine/index';

const RANK: Record<string, number> = { C: 0, UC: 1, R: 2, U: 3 };

export function boostList(deckId: string): { list: CardList; swaps: string[] } {
  const list: [string, number][] = getDeck(deckId)
    .cards.filter(([, n]) => n > 0)
    .map(([id, n]) => [id, n]);
  const count = (id: string): number => list.find(([x]) => x === id)![1];
  const bump = (id: string, d: number): void => {
    list.find(([x]) => x === id)![1] += d;
  };
  const swaps: string[] = [];
  const ups = list
    .map(([id]) => getDef(id))
    .filter((d) => d.rarity === 'U' || d.rarity === 'R')
    .sort((a, b) => RANK[b.rarity!] - RANK[a.rarity!] || b.cost - a.cost || a.id.localeCompare(b.id));
  // 한 바퀴에 한 장씩: 한 카드만 먼저 가득 채우지 않는다
  for (let round = 0; round < 2; round++) {
    for (const up of ups) {
      if (count(up.id) >= RARITY_LIMIT[up.rarity!]) continue;
      const out = list
        .map(([id]) => getDef(id))
        .filter((d) => d.kind === up.kind && d.id !== up.id && count(d.id) > 1 && RANK[d.rarity!] < RANK[up.rarity!])
        .sort((a, b) => RANK[a.rarity!] - RANK[b.rarity!] || Math.abs(a.cost - up.cost) - Math.abs(b.cost - up.cost) || b.cost - a.cost || a.id.localeCompare(b.id))[0];
      if (!out) continue;
      if (listPoints(list) + RARITY_POINTS[up.rarity!] - RARITY_POINTS[out.rarity!] > DECK_POINT_CAP) continue;
      bump(up.id, 1);
      bump(out.id, -1);
      swaps.push(`${out.name} → ${up.name}`);
    }
  }
  const bad = listProblems(deckId, list);
  if (bad.length) throw new Error(`${deckId}: ${bad.join(', ')}`);
  return { list, swaps };
}

if (process.env.BOOST_SHOW) {
  const want = process.env.BOOST_SHOW === '1' ? DECKS.map((d) => d.id) : process.env.BOOST_SHOW.split(',');
  for (const id of want) {
    const { list, swaps } = boostList(id);
    const base = new Map(getDeck(id).cards);
    console.log(JSON.stringify({ deck: id, pow: [listPoints(getDeck(id).cards.filter(([, n]) => n > 0)), listPoints(list)], swaps, set: list.filter(([c, n]) => base.get(c) !== n).map(([c, n]) => `${c}=${n}`).join(',') }));
  }
}
