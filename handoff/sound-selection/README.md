# 머터리얼즈 효과음 선택본 · Claude 전달용

2026년 12월 27일 사용자가 비교 청취 후 선택한 **9개 WAV를 12개 효과에 연결**한다. B는 개선안, C는 공개음이다. **21은 20C, 26은 25C, 31은 30B**를 그대로 쓴다. 각 쌍은 재생 속도와 음높이, 기본 음량, 공간 처리도 같게 맞춘다. 사건이 발생하는 시점과 중복 재생 방지 조건은 각각 유지한다.

**최종 변경**　19번 이동·반품·해킹에는 C 공개음 `19-c-warp.wav`를 사용한다. 이전에 받아 둔 19번 개선안은 제외한다.

## 확정 목록

| 번호 | 효과 | 기존 키 | 사용자 선택 | 적용 파일 |
| ---: | --- | --- | --- | --- |
| 19 | 이동·반품·해킹 | `warp` | 19C | [`19-c-warp.wav`](./19-c-warp.wav) |
| 20 | 신기루 생성 | `mirage` | 20C | [`20-c-mirage.wav`](./20-c-mirage.wav) |
| 21 | 신기루 소멸 | `dispel` | 20C 공유 | [`20-c-mirage.wav`](./20-c-mirage.wav) |
| 22 | 헤일로 성장 | `grow` | 22C | [`22-c-grow.wav`](./22-c-grow.wav) |
| 25 | 사건의 지평선 | `halt` | 25C | [`25-c-halt.wav`](./25-c-halt.wav) |
| 26 | 블랙홀 흡수 | `suck` | 25C 공유 | [`25-c-halt.wav`](./25-c-halt.wav) |
| 29 | 잔해 쌓임·모임 | `rattle` | 29C | [`29-c-rattle.wav`](./29-c-rattle.wav) |
| 30 | 용광로 전용음 | `anvil` | 30B | [`30-b-anvil.wav`](./30-b-anvil.wav) |
| 31 | 담금질 전용음 | `sizzle` | 30B 공유 | [`30-b-anvil.wav`](./30-b-anvil.wav) |
| 33 | 건축물 붕괴 | `crumble` | 33C | [`33-c-crumble.wav`](./33-c-crumble.wav) |
| 35 | 덱 맨 위 카드 소멸 | `burn` | 35C | [`35-c-burn.wav`](./35-c-burn.wav) |
| 37 | 최종 승리 | `victory` | 37B | [`37-b-victory.wav`](./37-b-victory.wav) |

[sound-map.json](./sound-map.json)에 함수 키별 파일명(`byEvent`), 번호별 선택(`byNumber`), 길이·측정값·출처·SHA-256(`assets`)을 담았다. 48 kHz 모노 16비트 PCM WAV 9개, 합계 469,734바이트다. 청취 페이지의 WAV와 보관 ZIP의 `01_Compare` 파일을 대조했다. 음량을 다시 맞추거나 원본 OGG로 교체하지 않았다.

## Claude 적용 메모

아래는 [Claude 작업본 49be729](https://github.com/yoonjl-svg/lemasters/tree/49be729e57112b6ab77c5b0a1c775943db2c1f9d/claude/client)에서 확인한 연결 지점이다. 표의 선택과 공유 관계가 우선이다. 기존 종이·은화·접지 10개와 목록에 없는 효과음은 유지한다.

1. WAV 9개를 `claude/assets/foley/`에 추가하면 [기존 로더](https://github.com/yoonjl-svg/lemasters/blob/49be729e57112b6ab77c5b0a1c775943db2c1f9d/claude/client/sound.ts#L212)가 읽을 수 있다. `foley()`의 이름 인자에서는 확장자를 뺀다. 같은 파일은 하나의 버퍼로 공유하고 호출마다 재생 노드만 새로 만든다. 기존 합성음을 동시에 울리지 않는다.
2. **용광로와 담금질은 호출부까지 확인한다.** [fieldForge와 fieldQuench](https://github.com/yoonjl-svg/lemasters/blob/49be729e57112b6ab77c5b0a1c775943db2c1f9d/claude/client/main.ts#L1730)가 각각 `transform()`과 `buff()`를 직접 부른다. 용광로의 700 / pace() 시점과 담금질의 가열 시점에만 30B를 한 번씩 넣는다. 용광로 결과 카드가 놓이는 별도 `card()`와 다른 전술의 공용 효과는 그대로 둔다. `anvil`과 `sizzle`을 따로 유지한다면 둘 다 30B에 연결하고 `NEAR` 경로도 통일한다.
3. **기존 합성용 보정치를 재사용하기 전에 확인한다.** [LEVEL](https://github.com/yoonjl-svg/lemasters/blob/49be729e57112b6ab77c5b0a1c775943db2c1f9d/claude/client/sound.ts#L965)의 `rattle` +14 dB를 29C에 그대로 더하면 파일 피크 −2.70 dBFS가 공통 출력단 전에 +11.30 dBFS까지 올라간다. 이 보정은 빼고 비교한다. 37B도 이전 `victory` −4.8 dB를 자동 적용하지 말고 결과 화면에서 확인한다. 비교본의 레벨과 실제 게임 속 최종 믹스는 별도로 판단한다.
4. 신기루는 자연 소멸과 결투 중 소멸 양쪽을 20C로 확인한다. 22C는 헤일로 성장에만, 37B는 최종 승리에만 쓴다. 결투 승리 `win`과 최종 패배 `defeat`은 유지한다. 29C는 잔해 쌓임·모임에 적용하고 뽑기 전용 `accent`는 유지한다.

## 출처와 사용 조건

30B·37B는 이 프로젝트의 2026년 12월 19일 비교 청취용으로 직접 합성했던 개선안이다. 외부 음원 샘플을 사용하지 않았다. 37B는 당시 청취한 승리음 파일을 그대로 포함했다.

아래 7개 C 원소스는 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.ko)으로 공개되어 상업용 앱에 포함하고 편집·배포할 수 있다. 별도 저작자 표시 의무는 없다. 출처는 원 배포처와 사용한 버전의 파일을 함께 적었다. 이 표기는 해당 원소스에만 적용된다.

| 선택 | 제작자 | 배포처 | 원본 파일 |
| --- | --- | --- | --- |
| 19C | Ogrebane | [oga-battle](https://opengameart.org/content/battle-sound-effects) | [`swish_2.wav`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/oga-battle/battle_sound_effects/swish_2.wav) |
| 20C | Kenney | [interface-sounds](https://kenney.nl/assets/interface-sounds) | [`glass_004.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/interface-sounds/glass_004.ogg) |
| 22C | Kenney | [interface-sounds](https://kenney.nl/assets/interface-sounds) | [`drop_001.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/interface-sounds/drop_001.ogg) |
| 25C | Kenney | [sci-fi-sounds](https://kenney.nl/assets/sci-fi-sounds) | [`forceField_000.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/sci-fi-sounds/forceField_000.ogg) |
| 29C | artisticdude | [oga-rpg-pack](https://opengameart.org/content/rpg-sound-pack) | [`beads.wav`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/oga-rpg-pack/RPG%20Sound%20Pack/inventory/beads.wav) |
| 33C | TinyWorlds | [oga-footsteps](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) | [`gravel.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/oga-footsteps/gravel.ogg) |
| 35C | Kenney | [rpg-audio](https://kenney.nl/assets/rpg-audio) | [`bookFlip3.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/bookFlip3.ogg) |
