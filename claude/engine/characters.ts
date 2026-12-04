// AI 캐릭터 (가안, 2026-12-04, docs/ai-characters.md §4). 덱마다 셋, 모두 입문·기본·마스터가 있다.
// 성향 축(공세·땅·아끼기·위험·정보, 0.5가 중립), 덱 자원을 보는 눈, 노림수. 판단 엔진은 모두 engine/brain.ts 하나.
import type { Style } from './brain';

export interface Character {
  id: string;
  deck: string;
  name: string;
  title: string;
  /** 덱을 이해하는 방식 · 흐름 (한 줄) */
  way: string;
  style: Style;
  /** 노림수를 사람 말로 */
  aim: string;
}

const C = (id: string, deck: string, name: string, title: string, way: string, axes: [number, number, number, number, number], eye: Style['eye'], goal: Style['goal'], aim: string, likes: Record<string, number>): Character => ({
  id,
  deck,
  name,
  title,
  way,
  style: { attack: axes[0], land: axes[1], thrift: axes[2], risk: axes[3], info: axes[4], eye, goal, likes },
  aim,
});

export const CHARACTERS: Character[] = [
  C('fio', 'glass', '피오', '유리 부는 이', '빛나는 유닛을 깨지지 않게 지키며 정면 승부', [0.6, 0.4, 0.3, 0.6, 0.3], { protected: 1 }, 'bigSafe', '깨지지 않는 큰 유닛이 필드에 서 있는 판', { tempered_glass: 1, prism_dragon: 0.6, greenhouse: 0.6, glass_cathedral: 0.6 }),
  C('iris', 'glass', '이리스', '채광사', '첫 결투를 이기면 흐름이 온다. 전술을 아꼈다 결정적인 결투에', [0.5, 0.6, 0.7, 0.3, 0.5], { heldTactics: 1 }, 'threeLands', '연승으로 땅 셋 이상을 쥔 판', { lens_archer: 0.8, glare: 0.5, observatory: 0.5 }),
  C('bella', 'glass', '벨라', '거울 세공사', '상대의 힘을 비추어 되돌린다. 받아치기와 반사', [0.3, 0.5, 0.6, 0.4, 0.8], { guard: 1 }, 'breakAttack', '상대 공세가 내 필드에서 깨지는 판', { mirror_shieldbearer: 1, chandelier_warden: 0.8, refraction: 0.6, prism_priest: 0.6 }),
  C('dam', 'steel', '담', '대장장이', '장비를 달고 우직하게 전진', [0.7, 0.3, 0.2, 0.5, 0.2], { equipped: 1 }, 'threeEquipped', '장비 단 유닛이 셋 이상 선 판', { hammer: 1, plate_armor: 1, bolt_joint: 0.8, rebar: 0.6, welder_knight: 0.8 }),
  C('volk', 'steel', '볼크', '제철장', '장비를 한 축에 몰아 무쇠 기둥으로 땅을 연속 점거', [0.6, 0.6, 0.5, 0.4, 0.4], { alloy: 1 }, 'alloyStreak', '합금을 단 기둥 하나가 연승하는 판', { blast_furnace: 1, alloy: 1, steel_titan: 0.8 }),
  C('hagen', 'steel', '하겐', '도시 설계자', '땅을 오래 지켜 도시를 세운다. 전투를 내주더라도 시간과 점거를 지킨다', [0.3, 0.9, 0.7, 0.2, 0.6], { holdProg: 1 }, 'skyscraper', '마천루가 서 있는 판', { skyscraper_frame: 1, crane_giant: 1, steelworks: 0.6, rebar: 0.4 }),
  C('ru', 'silicon', '루', '회로 땜장이', '전술을 몰아 한 턴에 터뜨린다', [0.6, 0.3, 0.2, 0.7, 0.3], { tacticsSet: 1 }, 'fullTactics', '전술 칸을 채우고 전투에 들어가는 판', { compute_boost: 1, patch: 0.8, overclock: 0.6, wafer_mage: 0.6 }),
  C('seo', 'silicon', '세오', '연산관', '상대 자원을 조여 숨 막히게 하는 소모전', [0.4, 0.5, 0.8, 0.2, 0.6], { squeeze: 1 }, 'starve', '상대 코스트가 바닥인 판', { server_sentinel: 1, chip_bug: 0.8, hacking: 0.8, data_center: 0.6 }),
  C('echo', 'silicon', '에코', '회로 마술사', '상대 계획을 읽고 그 계획으로 친다', [0.5, 0.4, 0.5, 0.6, 0.9], { oppTop: 1 }, 'topGone', '상대의 가장 비싼 유닛이 사라진 판', { hacking: 1, simulation: 1, overclock: 0.8, drone_scout: 0.6 }),
  C('pip', 'plastic', '핍', '장난감 공장장', '칸을 꽉 채우는 물량', [0.6, 0.4, 0.2, 0.5, 0.2], { wide: 1 }, 'fourWide', '네 칸이 모두 찬 판', { mass_production: 1, vinyl_doll: 0.6, injection_factory: 0.8 }),
  C('molly', 'plastic', '몰리', '주형사', '쓰러져도 다시 찍어낸다. 져도 잔해가 남게', [0.4, 0.5, 0.6, 0.3, 0.4], { regrow: 1 }, 'revive', '재활용으로 큰 유닛을 되살린 판', { recycling: 1, vinyl_greenhouse: 0.8, injection_factory: 0.6, molding: 0.5 }),
  C('mar', 'plastic', '마르', '쓰레기섬 주인', '결투를 내주며 잔해로 판을 무겁게', [0.4, 0.6, 0.6, 0.5, 0.6], { debris: 1 }, 'garbageKing', '잔해 여섯 이상 + 리바이어던', { garbage_island: 1, plastic_leviathan: 1, vinyl_crows: 0.8, microplastic: 0.6, return_goods: 0.5, sorting: 0.5 }),
];

export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id);
