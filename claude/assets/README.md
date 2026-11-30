# 카드 그림 (임시)

> **화풍 규정, 그림 생성기, 이미지 생성 프롬프트는 스킬 `claude/.claude/skills/materials-card-art/`에 있다.** 이 문서는 파일 규칙과 목록만 다룬다.

카드 그림은 **카드 ID로 연결**된다. 이 폴더에 파일만 넣으면 화면에 바로 나온다. 규칙 데이터나 덱은 고치지 않는다.

## 파일 규칙

- 위치와 이름: `claude/assets/cards/<카드ID>.<png|webp|jpg|svg>`
  - 예: `claude/assets/cards/iron_dragon.webp`
- 같은 ID에 래스터 그림(png·webp·jpg)과 SVG가 함께 있으면 **래스터를 먼저 쓴다.** 지금 있는 SVG는 지우지 않아도 된다.
- 비율 **3:4 세로.** 권장 768×1024 (최소 600×800). 용량은 한 장에 200KB 이하가 좋다 (webp 권장).
- **주제는 가운데에.** 판 위의 작은 카드에서는 그림의 가운데 가로 띠(위에서 약 25%~75%)만 보인다. 머리와 얼굴이 그 안에 오게 한다.
- 그림 안에 **글자, 숫자, 카드 테두리를 넣지 않는다.** 이름·비용·능력치는 화면이 따로 그린다.
- 임시 이미지를 생성 도구로 만들었다면, 출시 전까지 그 도구의 상업적 이용 조건을 확인한다.

## 세력별 그림 기법

| 세력 | 기법 | 색 |
|---|---|---|
| 쇠 | 단조한 금속, 리벳, 녹, 대장간 불꽃 | 강철 회색, 주황 불빛 |
| 유리 | 스테인드글라스, 굵은 납선, 빛이 비치는 유리 조각 | 하늘색, 보라, 금빛 |
| 플라스틱 | 조립식 프라모델: 불규칙한 런너에 게이트로 매달린 부품, 새틴 사출 질감 | 사출 색 = 효과 계열, 은색·투명 부품 |
| 실리콘 | 칩 패키지 속 다이, 가로·세로·45도 회로, 청록 신호 빛 윤곽 | 기판 색 = 효과 계열, 청록·자홍 신호 |
| 강철 | 3:2 강판을 엇갈려 깔고 경계만 4등분해 짓는 모자이크, 이음매와 리벳, 철골 문 틀 | 배경 판 색 = 효과 계열, 담금질 색 |
| 재 | 목탄 드로잉, 잿빛 연기, 갈라진 틈의 불씨 | 숯검정, 잿빛, 주황 불씨 |
| 먹 | 수묵화, 한지 질감, 번지는 먹, 붉은 낙관 하나 | 먹색, 한지 베이지, 붉은 점 하나 |

- **도깨비**는 일본 오니의 모습(뿔 달린 머리, 호피 옷, 가시 박힌 쇠몽둥이)을 피한다. 설화처럼 오래 쓴 물건이 변한 존재, 장난스럽고 도깨비불(푸른 불꽃)을 띤 모습으로.

## 지금 있는 그림

**유리 덱 전체 (26종, 2026-11-30)** — 스테인드글라스 기법. 스킬의 `scripts/glass.py`(유리 20종)와 `scripts/terrain_engrave.py`(중립 지형 6종)가 만든다.
- 유닛: glass_butterfly, lens_archer, mirror_shieldbearer, glass_paladin, prism_priest, chandelier_warden, glass_tower_giant, prism_dragon
- 지물: greenhouse, observatory, cathedral_window, glass_cathedral
- 전략: refraction, reflection, transparency, glare, crack_mending
- 특수: polishing, tempered_glass, staining
- 지형(중립, 판화풍 풍경): vacant_lot, hill, riverside, forest, sandbank, ruins

**플라스틱 덱 전체 (20종 + 중립 지형 6종, 2026-11-30)** — 조립식 프라모델 기법. 스킬의 `scripts/plastic.py`(기본 기법 kit)가 만든다.
- 유닛: vinyl_doll, block_soldier, pet_bottle_archer, mannequin_knight, balloon_giant, landfill_giant, polymer_chimera, plastic_leviathan
- 지물: vinyl_greenhouse, injection_factory, garbage_mountain, garbage_island
- 전략: wrapping, disposable, mass_production, microplastic, return_goods
- 특수: recycling, molding, coating

**실리콘 덱 전체 (21종 + 중립 지형 6종, 2026-11-30)** — 회로 칩 기법. 스킬의 `scripts/silicon.py`가 만든다.
- 유닛: chip_bug, circuit_hound, drone_scout, hologram_knight, server_sentinel, wafer_mage, compute_giant, multicore_hydra
- 지물: base_station, data_center, chip_fab, supercomputer_center
- 전략: hacking, simulation, decoy_signal, reboot, compute_boost
- 특수: upgrade, replicate, overclock, patch

**강철 덱 전체 (22종 + 중립 지형 6종, 2026-11-30)** — 리벳 강판 기법. 스킬의 `scripts/steel.py`(기본 plates)가 만든다.
- 유닛: rivet_soldier, steel_hound, girder_shieldbearer, welder_knight, crane_giant, bridge_guardian, locomotive_cavalry, steel_titan
- 지물: steel_tower, steelworks, skyscraper_frame, skyscraper
- 전략: quenching, rivet_lock, demolition, mobilization, blast_furnace
- 특수: hammer, plate_armor, rebar, forging, bolt_joint

유리 기법의 공통 요소: 고딕 아치 창틀, 납선으로 나뉜 유리 조각 배경(시드로 생성), 뒤에서 비치는 빛, 얼굴은 선 몇 개로만 그린다.
중립 지형은 세력 기법을 쓰지 않고 동트는 새벽의 풍경을 가로선으로 새긴 선판화로 그린다.

이전 시제품(쇠·재·먹)용 SVG: iron_dragon, hollow_armor, ash_wolf, ash_dragon, vampire_count, ink_dragon. 지금의 세력 구성(강철·플라스틱·유리·실리콘)에는 쓰지 않는다.

## 카드 ID 목록과 그림 메모

### 유닛

| ID | 이름 | 세력 · 종족 | 그림 메모 |
|---|---|---|---|
| iron_apprentice | 견습 대장장이 | 쇠 · 인간 | 앞치마와 큰 집게를 든 앳된 대장장이 |
| iron_shield | 쇠방패병 | 쇠 · 인간 | 리벳 박힌 커다란 사각 방패를 세운 병사 |
| hollow_armor | 빈 갑주 | 쇠 · 도깨비 | 속이 빈 낡은 갑옷, 투구 틈으로 푸른 도깨비불 |
| smith_knight | 대장장이 기사 | 쇠 · 인간 | 망치를 무기로 든 갑옷 기사, 뒤로 화로 |
| iron_dragon | 강철 드래곤 | 쇠 · 드래곤 | 판금을 이어 만든 용의 머리, 입 안의 용광로 불빛 |
| glass_archer | 유리 궁수 | 유리 · 엘프 | 빛으로 된 화살을 당기는 엘프 궁수 |
| spire_priest | 첨탑 사제 | 유리 · 엘프 | 첨탑 창 앞에서 두 손을 모은 사제 |
| light_warden | 빛의 수호자 | 유리 · 엘프 | 빛나는 원형 방패를 든 수호자 |
| glass_paladin | 유리 성기사 | 유리 · 인간 | 검을 든 성기사, 몸 일부에 금이 간 유리 |
| prism_dragon | 프리즘 드래곤 | 유리 · 드래곤 | 유리 조각 날개, 가슴에서 무지개빛이 갈라져 나옴 |
| ember_goblin | 불씨 도깨비 | 재 · 도깨비 | 타다 남은 부지깽이가 변한 작은 도깨비, 머리에 불씨 |
| ash_wolf | 잿빛 늑대인간 | 재 · 늑대인간 | 달을 향해 울부짖는 잿빛 늑대인간 |
| pilgrim | 순례 전사 | 재 · 인간 | 재가 묻은 망토, 불탄 깃발을 든 순례자 |
| berserker | 화염 광전사 | 재 · 인간 | 두 손 도끼, 온몸에 불씨가 튀는 전사 |
| ash_dragon | 잿불 드래곤 | 재 · 드래곤 | 숯처럼 검은 몸, 갈라진 틈으로 불씨가 빛남 |
| scribe | 서원 필경사 | 먹 · 인간 | 붓과 두루마리를 든 필경사 |
| ink_naga | 먹물 나가 | 먹 · 나가 | 먹물 속에서 몸을 반쯤 드러낸 나가 |
| thief | 그림자 강탈자 | 먹 · 인간 | 먹으로 번진 그림자 속 손, 빼앗은 장비를 쥠 |
| disarmer | 무장 해제사 | 먹 · 나가 | 꼬리로 상대 무기를 감아 빼는 나가 |
| vampire_count | 흡혈귀 백작 | 먹 · 흡혈귀 | 높은 깃의 망토, 붉은 눈, 달 앞 |
| ink_dragon | 먹구름 드래곤 | 먹 · 드래곤 | 먹구름 사이를 휘감는 용, 붉은 눈 |

### 장비 · 마법

| ID | 이름 | 세력 | 그림 메모 |
|---|---|---|---|
| hammer | 망치 | 쇠 | 모루 위의 대장간 망치 |
| plate | 판금 갑옷 | 쇠 | 거치대에 걸린 판금 갑옷 |
| runeblade | 룬 대검 | 쇠 | 룬이 새겨져 빛나는 대검 |
| temper | 담금질 | 쇠 | 달군 칼날을 물에 넣는 순간의 김 |
| glass_shield | 유리 방패 | 유리 | 빛이 투과하는 스테인드글라스 방패 |
| refract | 굴절 | 유리 | 유리 조각에 꺾여 흩어지는 빛줄기 |
| blessing | 축복 | 유리 | 위에서 내려오는 빛기둥 |
| torch | 횃불 | 재 | 불씨가 날리는 횃불 |
| frenzy | 광폭 | 재 | 불길 속에서 포효하는 얼굴 |
| burn | 불사르기 | 재 | 불타 녹아내리는 갑옷과 검 |
| decoy | 미끼 | 먹 | 먹으로 그린 가짜 그림자 |
| ambush | 기습 | 먹 | 먹물 속에서 튀어나오는 칼날 |

지형 카드(평지, 대장간, 성벽 등)는 지금은 색 타일로만 보인다. 지형 그림은 나중 단계.
