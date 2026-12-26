# 머터리얼즈 효과음 1차 제작분

[연출 검토서](../effects-review/Materials_Effects_Review.md) 8절에 맞춰 편집한 효과음 10개다. 1절의 손패·셔플, 2절의 은화 수령, 4절의 카드 접지에 사용한다. 게임 코드는 포함하지 않는다.

**WAV · 48,000 Hz · 모노 · 16비트 선형 PCM**

총 2.16초, 103,680샘플이다. PCM 데이터는 207,360바이트, WAV 헤더를 합치면 207,800바이트다. 파일마다 한 번 재생하고 반복 재생은 끈다.

## 앱에 넣을 때

10개 모두 Kenney가 **CC0 1.0**으로 공개한 효과음을 잘라 겹치고, 재생 속도·주파수 대역·감쇠·음량을 조절해 만들었다. 음악, 음성, 원래 게임의 오디오, 별도의 유료 샘플은 들어 있지 않다.

- 원소스는 유료 앱과 인앱 결제가 있는 게임에 넣어 사용할 수 있다. 복제, 편집, 포맷 변환, 앱에 포함한 배포와 원소스의 재배포가 허용된다. 별도 이용료나 허락, 저작자 표기, 소스 코드 공개 의무가 없다.
- 원한다면 크레딧에 “Sound effects adapted from Kenney (CC0 1.0)”를 넣을 수 있다. Kenney가 게임을 공식 승인하거나 후원한 것처럼 표시하지 않는다.
- CC0는 원소스의 저작권과 저작인접권에 적용된다. 상표권이나 제3자의 권리는 별개이며, 배포자는 권리 관계를 보증하지 않는다. 이 안내는 게임 코드나 다른 에셋의 이용 조건을 바꾸지 않는다.
- [CC0 한국어 요약](https://creativecommons.org/publicdomain/zero/1.0/deed.ko) · [CC0 1.0 법률 원문](https://creativecommons.org/publicdomain/zero/1.0/legalcode.en)

## 파일과 재생 지점

수치는 파일 자체에서 잰 가장 큰 연속 100ms 구간의 RMS와 전체 샘플 피크다. 단위는 dBFS다. **기본 재생 배율은 1.0**이다. 파일마다 음량 차이를 이미 반영했으므로 아래 수치만큼 다시 감쇠하거나 일괄 정규화하지 않는다.

| 파일 | 용도 | 길이 | RMS | 피크 |
| --- | --- | ---: | ---: | ---: |
| [`paper-slide-01.wav`](./paper-slide-01.wav) | 첫 손패 1번째 출발 | 180ms | -36.0 | -17.4 |
| [`paper-slide-02.wav`](./paper-slide-02.wav) | 첫 손패 3번째 출발 | 180ms | -39.0 | -17.5 |
| [`paper-slide-03.wav`](./paper-slide-03.wav) | 첫 손패 6번째 출발 | 180ms | -37.0 | -17.8 |
| [`paper-gather.wav`](./paper-gather.wav) | 여러 장을 한데 모으기 | 450ms | -35.0 | -15.3 |
| [`coin-first.wav`](./coin-first.wav) | 첫 은화 | 250ms | -31.0 | -14.6 |
| [`coin-middle.wav`](./coin-middle.wav) | 중간 은화 | 250ms | -35.0 | -15.1 |
| [`coin-last.wav`](./coin-last.wav) | 마지막 은화 | 250ms | -30.0 | -11.7 |
| [`land-normal.wav`](./land-normal.wav) | 일반 카드 접지 | 160ms | -29.0 | -9.8 |
| [`land-heavy.wav`](./land-heavy.wav) | 비용 6 이상 접지 | 160ms | -25.0 | -5.5 |
| [`deck-square.wav`](./deck-square.wav) | 덱 모서리 정렬 | 100ms | -35.0 | -15.3 |

### 첫 손패와 셔플

- 일곱 장 중 1·3·6번째 출발에 각각 `paper-slide-01/02/03`을 한 번씩 재생한다. 기본 속도에서 0, 133, 346ms다. 배경에는 `paper-gather`를 한 번만 **−9dB**(배율 0.355)로 깐다. 마지막 장이 손에 닿을 때 `deck-square`를 한 번 낸다.
- 셔플 회수에서는 `paper-gather`를 원래 크기로 재생한다. 약 450ms에 `deck-square`를 넣고 약 505ms부터 새 손패를 나눈다. 기존 `deal`과 `riffle`의 같은 소리를 중복 재생하지 않는다.
- 빠른 설정에서는 출발 간격만 줄이고 WAV의 재생 속도는 유지한다. 정렬은 마지막 카드 도착 이벤트에 맞춘다.

### 은화 수령

- 한 닢만 들어오면 `coin-first` 한 번이면 된다. 여러 닢은 첫 충돌과 끝 충돌 사이에 `coin-middle`을 골라 넣는다. 숫자는 모든 도착에 갱신하되 85ms 안에 이어지는 중간 충돌은 묶는다.
- 직전 충돌과 마지막 도착이 55ms 이내라면 직전 중간음을 생략하고 `coin-last`만 낸다. 끝소리에는 약 42ms 뒤 약한 재충돌이 이미 들어 있다. 기존 합성의 두 번째 타격은 끈다.
- 정수 소리와 60ms 이내로 겹치면 중간 동전만 4dB 줄인다. 여러 편지에서 같은 지갑으로 들어오는 보상은 하나의 묶음으로 처리한다.

### 착지

카드와 탁자가 닿는 콜백에서 둘 중 하나만 재생한다. 일반은 종이 모서리가 나무를 치는 소리, 고비용은 넓은 면이 닿으며 나무가 짧게 울리는 소리다. 두 파일에 저음과 표면 소리가 모두 들어 있어 기존 `land` 저음을 겹치지 않는다. 실내 반사와 잔향은 따로 입히지 않았다.

## 출처 대조표

2026년 12월 26일에 Kenney의 세 배포 페이지에서 CC0 표시를 확인했다. 다음은 원 배포처와 파일명 구분이다.

- [Casino Audio](https://kenney.nl/assets/casino-audio) — `card-*`
- [RPG Audio](https://kenney.nl/assets/rpg-audio) — `book*`, `handleCoins*`
- [Impact Sounds](https://kenney.nl/assets/impact-sounds) — `impact*`

실제 편집에는 [Open Game SFX Index의 고정 버전](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/SOURCES.md)에 보관된 Kenney 음원을 사용했다. 표의 링크는 사용한 OGG 파일을 가리킨다. 같은 원본에서 여러 구간을 잘라 쓴 경우 한 번만 적었다.

| 결과 WAV | 사용한 원본 |
| --- | --- |
| `paper-slide-01.wav` | [`card-slide-4.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-slide-4.ogg) · [`bookFlip2.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/bookFlip2.ogg) |
| `paper-slide-02.wav` | [`card-slide-5.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-slide-5.ogg) · [`bookFlip3.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/bookFlip3.ogg) |
| `paper-slide-03.wav` | [`card-slide-8.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-slide-8.ogg) · [`bookFlip2.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/bookFlip2.ogg) |
| `paper-gather.wav` | [`card-shove-1.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-shove-1.ogg) · [`bookFlip2.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/bookFlip2.ogg) · [`card-shove-3.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-shove-3.ogg) · [`card-slide-5.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-slide-5.ogg) |
| `coin-first.wav` | [`handleCoins.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/handleCoins.ogg) · [`impactMetal_light_002.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/impact-sounds/impactMetal_light_002.ogg) · [`handleCoins2.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/handleCoins2.ogg) |
| `coin-middle.wav` | [`handleCoins2.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/handleCoins2.ogg) · [`impactMetal_light_001.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/impact-sounds/impactMetal_light_001.ogg) · [`handleCoins.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/handleCoins.ogg) |
| `coin-last.wav` | [`handleCoins2.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/handleCoins2.ogg) · [`impactMetal_light_000.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/impact-sounds/impactMetal_light_000.ogg) · [`handleCoins.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/handleCoins.ogg) |
| `land-normal.wav` | [`card-place-1.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-place-1.ogg) · [`impactWood_medium_002.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/impact-sounds/impactWood_medium_002.ogg) · [`card-place-4.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-place-4.ogg) |
| `land-heavy.wav` | [`card-place-4.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-place-4.ogg) · [`impactPlank_medium_000.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/impact-sounds/impactPlank_medium_000.ogg) · [`bookClose.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/bookClose.ogg) · [`impactWood_heavy_001.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/impact-sounds/impactWood_heavy_001.ogg) |
| `deck-square.wav` | [`card-place-2.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-place-2.ogg) · [`card-place-1.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/casino-audio/card-place-1.ogg) · [`impactWood_light_000.ogg`](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/impact-sounds/impactWood_light_000.ogg) |

## 오프라인 검수

16비트 출력물을 다시 읽어 아래 순서로 겹쳐 측정했다. 이 시험에는 게임의 다른 소리, 공간 효과, 압축기가 들어 있지 않다.

| 장면 | 시험 조건 | 최대 100ms RMS | 피크 |
| --- | --- | ---: | ---: |
| 손패 | 위 순서, 정렬 1,100ms | −35.0 | −15.3 |
| 손패 ×1.6 | 출발과 정렬 시점만 1.6으로 나눔 | −35.0 | −15.3 |
| 셔플 | 회수, 정렬, 새 손패를 0, 450, 505ms에 시작 | −33.9 | −15.3 |
| 은화 묶음 | 0, 89, 178, 264, 332ms에 첫음, 중간음 3회, 끝음 | −29.5 | −11.7 |

검토서와 같은 방식으로 300Hz 아래를 줄였을 때 일반 착지는 −31.1, 무거운 착지는 −26.7dBFS였다. 두 소리의 차이는 4.4dB다. 실제 iPhone 스피커 측정값은 아니다. 앱에서는 기존 소리와의 중복, 스킵·음소거 때의 중단, 동시 재생 시 최종 출력 피크를 확인한다.
