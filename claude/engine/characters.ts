// AI 캐릭터 (2026-12-04, docs/ai-characters.md §4). 덱마다 둘: 정석(중립 레퍼런스) + 개성 하나. 모두 입문·기본·마스터가 있다.
// 정석 캐릭터는 덱마다 자동 대국에서 배운 판 읽기를 그대로 쓴다 (성향 없음 = 밸런스 측정의 기준이기도 하다).
// 개성 캐릭터는 성향 축(공세·땅·아끼기·위험·정보, 0.5가 중립), 덱 자원을 보는 눈, 노림수, 즐겨 쓰는 카드를 성향의 힘 2배로.
// (처음엔 덱마다 셋이었다: 피오·담·루·마르를 뺐다. 마르는 플라스틱 정석이 이미 잔해 판이라 개성이 되지 못했고, 루는 리코와 겹쳤다)
// 리코의 id는 처음 이름(에코)대로 'echo'로 둔다 (2026-12-04 만든 사람: "에코는 eco 같아서 이름만 리코로")
import type { Style } from './brain';

export interface Character {
  id: string;
  deck: string;
  name: string;
  title: string;
  /** 정석(중립 레퍼런스)인가 */
  reference: boolean;
  /** 덱을 이해하는 방식 · 흐름 (한 줄) */
  way: string;
  /** 성향 (정석은 없음) */
  style?: Style;
  /** 노림수를 사람 말로 */
  aim: string;
}

const REF = (id: string, deck: string, name: string, title: string, way: string): Character => ({ id, deck, name, title, reference: true, way, aim: '' });
const ONE = (id: string, deck: string, name: string, title: string, way: string, axes: [number, number, number, number, number], eye: Style['eye'], goal: Style['goal'], aim: string, likes: Record<string, number>): Character => ({
  id,
  deck,
  name,
  title,
  reference: false,
  way,
  style: { attack: axes[0], land: axes[1], thrift: axes[2], risk: axes[3], info: axes[4], eye, goal, likes, gain: 2 },
  aim,
});

export const CHARACTERS: Character[] = [
  REF('iris', 'glass', '이리스', '채광사', '유리의 정석: 자동 대국에서 배운 대로 땅을 중히 여기며 결투를 쌓아 간다'),
  ONE('bella', 'glass', '벨라', '거울 세공사', '상대의 힘을 비추어 되돌린다. 받아치기와 반사', [0.3, 0.5, 0.6, 0.4, 0.8], { guard: 1 }, 'breakAttack', '상대 공세가 내 필드에서 깨지는 판', { mirror_shieldbearer: 1, chandelier_warden: 0.8, refraction: 0.6, prism_priest: 0.6 }),
  REF('volk', 'steel', '볼크', '제철장', '강철의 정석: 필드 힘과 점거로 밀고 나간다'),
  ONE('hagen', 'steel', '하겐', '도시 설계자', '땅을 오래 지켜 도시를 세운다. 전투를 내주더라도 시간과 점거를 지킨다', [0.3, 0.9, 0.7, 0.2, 0.6], { holdProg: 1 }, 'skyscraper', '마천루가 서 있는 판', { skyscraper_frame: 1, crane_giant: 1, steelworks: 0.6, rebar: 0.4 }),
  REF('seo', 'silicon', '세오', '연산관', '실리콘의 정석: 필드 힘을 계산하며 전술을 효과가 날 때 쓴다'),
  ONE('echo', 'silicon', '리코', '회로 마술사', '상대 계획을 읽고 그 계획으로 친다', [0.5, 0.4, 0.5, 0.6, 0.9], { oppTop: 1 }, 'topGone', '상대의 가장 비싼 유닛이 사라진 판', { hacking: 1, simulation: 1, overclock: 0.8, drone_scout: 0.6 }),
  REF('molly', 'plastic', '몰리', '주형사', '플라스틱의 정석: 라이프와 물량으로 버티며 잔해를 쌓는다'),
  ONE('pip', 'plastic', '핍', '장난감 공장장', '칸을 꽉 채우는 물량', [0.6, 0.4, 0.2, 0.5, 0.2], { wide: 1 }, 'fourWide', '네 칸이 모두 찬 판', { mass_production: 1, vinyl_doll: 0.6, injection_factory: 0.8 }),
  // 숨은 덱 암흑물질 (2026-12-05): 지휘관 하나뿐이고 '무작위'로만 나온다. 배운 판 읽기가 없어 덱 공통 무게(all)로 둔다
  REF('silo', 'dark', '사일로', '관측자', '암흑물질의 정석: 헤일로를 키워 원하는 죽음으로 이끈다'),
];

/** 그 덱의 캐릭터들 (정석이 먼저) */
export const charactersOf = (deck: string) => CHARACTERS.filter((c) => c.deck === deck);

export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id);
