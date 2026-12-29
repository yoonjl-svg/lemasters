# 효과음 파일

모노 16비트 WAV이고 `client/sound.ts`의 `foley`가 낸다. 두 묶음이다.

- **아스트라의 전달본** (`codex/prism-landing` 브랜치 8b04ad4의 `handoff/effects-sounds/`와 `handoff/sound-selection/`). 48kHz이고, 은화 다섯 개를 빼면 고치지 않고 그대로 쓴다.
- **2026-12-28 · 29에 만든 스무 개** (맨 아래 표). 만든 사람이 소리 전수조사의 견본을 듣고 고른 것을, 저작권이 풀린 녹음에서 잘라 겹쳐 만들었다. 길고 어두운 둘(`star-omen` · `charge`)은 24kHz다. 표본율은 파일 머리에서 읽는다.

**이용 조건:** 공개음은 모두 CC0 1.0이라 유료 앱에 넣어도 되고 표기 의무도 없다. 30B와 37B는 이 프로젝트에서 직접 합성했다. Kenney 음원을 적고 싶으면 "Sound effects adapted from Kenney (CC0 1.0)"라고 쓴다. 고정된 원본 목록은 [open-game-sfx-index](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/SOURCES.md).

- 새 파일은 같은 형식(머리 44바이트, 모노 16비트)이어야 한다. 표본율은 48kHz나 24kHz.
- 만들어 낸 소리를 겹치지 않는다. 빠르게 볼 때도 소리의 빠르기는 그대로 두고, 내는 때만 당긴다.
- 모으기는 첫 순간이 가장 커서 0.08초에 걸쳐 키운다. 종이 스침은 앞 0.04초를 건너뛴다. 놓기는 부를 때마다 음높이를 ±4% 바꾼다.
- **은화는 여기서 새로 만들었다** (전달본의 은화는 쇠구슬처럼 들려 쓰지 않는다). 동전 하나가 길게 울리는 녹음([handleCoins.ogg](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/handleCoins.ogg)의 0.149초부터, 900Hz 위만)에 동전들이 스치는 녹음([coin3.wav](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/oga-rpg-pack/RPG%20Sound%20Pack/inventory/coin3.wav)의 0.02초부터, 3kHz 위만)을 5dB 작게 얹었다. 사이의 셋은 거꾸로 스치는 녹음이 앞이고 울리는 녹음(3kHz 위만)을 9dB 작게 깔았다: 첫 닢과 마지막 닢만 쨍하고 그 사이는 찰랑이기만 한다 (만든 사람이 듣고 골랐다). 둘 다 CC0. 다섯 개의 음높이 차이는 ±0.7% 안이다: 크게 다르면 좌우로 튀는 것처럼 들린다.

## 종이 · 은화 · 놓기

크기는 파일에 이미 맞춰져 있다. `LEVEL`로 다시 바꾸지 않는다. 원본은 따로 적지 않으면 Kenney.

| 파일 | 쓰는 곳 | 원본 |
|---|---|---|
| `paper-slide-01.wav` | 카드가 덱을 떠난다 (첫째 · 한 장 뽑기) | card-slide-4.ogg · bookFlip2.ogg |
| `paper-slide-02.wav` | 〃 (셋째 · 한 장 뽑기) | card-slide-5.ogg · bookFlip3.ogg |
| `paper-slide-03.wav` | 〃 (여섯째 · 한 장 뽑기) | card-slide-8.ogg · bookFlip2.ogg |
| `paper-gather.wav` | 셔플로 모으기, 여러 장 받을 때 밑에 깔기(−9dB) | card-shove-1.ogg · bookFlip2.ogg · card-shove-3.ogg · card-slide-5.ogg |
| `deck-square.wav` | 덱 맞추기, 마지막 장이 닿을 때 | card-place-2.ogg · card-place-1.ogg · impactWood_light_000.ogg |
| `land-normal.wav` | 유닛 놓기 | card-place-1.ogg · impactWood_medium_002.ogg · card-place-4.ogg |
| `land-heavy.wav` | 비용 6 이상 놓기 | card-place-4.ogg · impactPlank_medium_000.ogg · bookClose.ogg · impactWood_heavy_001.ogg |
| `coin-first.wav` | 첫 은화, 한 닢만 받을 때 | handleCoins.ogg (Kenney) · coin3.wav (artisticdude) |
| `coin-middle.wav` | 사이의 은화 (셋을 섞어 하나씩) | handleCoins.ogg (Kenney) · coin3.wav (artisticdude) |
| `coin-middle-02.wav` | 〃 | handleCoins.ogg (Kenney) · coin3.wav (artisticdude) |
| `coin-middle-03.wav` | 〃 | handleCoins.ogg (Kenney) · coin3.wav (artisticdude) |
| `coin-last.wav` | 마지막 은화 | handleCoins.ogg (Kenney) · coin3.wav (artisticdude) |

## 전투의 동전 던지기

아스트라가 만든 2안의 3차(뒷면 음량 수정)이고, 고치지 않고 그대로 쓴다. 보상 은화와는 다른 소리다. 크기는 파일에 이미 맞춰져 있고 울림도 녹음 안에 있어, `LEVEL`과 가까운 반사(`NEAR`)를 쓰지 않는다. 한 닢에 두 파일을 겹치지 않는다.

| 파일 | 쓰는 곳 |
|---|---|
| `toss-flip.wav` | 던지는 순간. 몇 닢이든 한 번 |
| `toss-heads-short.wav` · `toss-tails-short.wav` | 마지막이 아닌 닢이 닿을 때 |
| `toss-heads.wav` · `toss-tails.wav` | 한 닢만 던질 때, 마지막 닢이 닿을 때 |

세 녹음에서 튕기는 순간, 닿는 순간, 구르다 멎는 순간을 잘라 겹쳤다. 모두 CC0 1.0: Raventhornn, [coin flip.wav](https://freesound.org/people/Raventhornn/sounds/181189/) · Diim_1, [Caida Moneda 1 - Coin Drop](https://freesound.org/people/Diim_1/sounds/854249/) · nicoproson, [Couple of coins on wood top](https://freesound.org/people/nicoproson/sounds/776504/). 셋 모두 원본 페이지에서 CC0를 확인했다 (셋째는 만든 사람이 확인, 2026-12-27).

## 만든 사람이 견본을 듣고 고른 아홉 개 (열두 효과)

이름 앞의 번호와 글자는 견본의 번호다. 같은 파일을 쓰는 두 효과는 크기와 반사도 같다. 게임 안의 크기는 `LEVEL`에서 맞춘다.

| 파일 | 쓰는 곳 | 만든 곳 |
|---|---|---|
| `19-c-warp.wav` | 이동 · 반품 · 해킹 | Ogrebane, [swish_2.wav](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/oga-battle/battle_sound_effects/swish_2.wav) |
| `20-c-mirage.wav` | 신기루 생성 · 소멸 | Kenney, [glass_004.ogg](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/interface-sounds/glass_004.ogg) |
| `22-c-grow.wav` | 헤일로 성장 | Kenney, [drop_001.ogg](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/interface-sounds/drop_001.ogg) |
| `25-c-halt.wav` | 사건의 지평선 · 블랙홀 흡수 | Kenney, [forceField_000.ogg](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/sci-fi-sounds/forceField_000.ogg) |
| `29-c-rattle.wav` | 잔해 쌓임 · 모임 | artisticdude, [beads.wav](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/oga-rpg-pack/RPG%20Sound%20Pack/inventory/beads.wav) |
| `30-b-anvil.wav` | 용광로 · 담금질 | 이 프로젝트에서 합성 |
| `33-c-crumble.wav` | 건축물 붕괴 | TinyWorlds, [gravel.ogg](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/oga-footsteps/gravel.ogg) |
| `35-c-burn.wav` | 덱 맨 위 카드 소멸 | Kenney, [bookFlip3.ogg](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/audio/rpg-audio/bookFlip3.ogg) |
| `37-b-victory.wav` | 최종 승리 | 이 프로젝트에서 합성 |

## 전수조사에서 고른 스무 개 (2026-12-28 · 29)

만든 사람이 지금 소리와 후보를 나란히 듣고 고른 것이다(쓰러짐 가 · 막음 가 · 라이프 타격 가 · 타격 가 · 전기 나 · 강화 가 · 막기 전술 나 · 등장 가 · 건축 가 · 점거 나 · 별의 죽음 예고 나 · 주사위 가 · 뒤집기 나 · 놓기 가 · 할 수 없다 나 · 가속기의 긴 음은 유리잔 녹음). 유니크를 뽑는 소리로 골랐던 징과 놋그릇(`unique.wav`)은 게임에서 들어 보고 별로라고 해 뺐다(2026-12-29). 크기는 파일에 이미 맞춰져 있어 `LEVEL`에 없다.

**한 벌로 다듬은 방법** (만든 사람: 톤과 크기가 균일하지 않다). ① 모두 70Hz 아래를 걷었다. ② 종이 계열(타격 다섯 · 등장 · 뒤집기 · 놓기)은 지금의 카드 소리(받기 · 닿기 · 셔플)의 대역별 세기에 맞춰 밝기를 고르게 했다(710Hz 위만, 띠마다 ±7dB 안. 타격 셋의 밝기가 4.5~6.2kHz로 달랐던 것이 3.0~3.5kHz로 모였다). ③ 크기는 층마다 같은 값으로 맞췄다. 재는 법: 450Hz 아래를 줄여 휴대폰 스피커를 흉내 내고, 귀의 민감도(A 가중)를 씌우고, 0.125초로 적분한 가장 큰 순간.

| 파일 | 쓰는 곳 | 휴대폰 크기 | 원본 |
|---|---|---|---|
| `hit-small-01` · `02` · `03` | 작은 타격 (돌려 쓴다) | −31 | BigSoundBank [Torn paper #6](https://bigsoundbank.com/torn-paper-6-s3243.html) · [#3](https://bigsoundbank.com/torn-paper-3-s3240.html) · [#8](https://bigsoundbank.com/torn-paper-8-s3245.html) |
| `hit-big-01` · `02` | 큰 타격 (피해 4 이상) | −28 | BigSoundBank [Torn paper #9](https://bigsoundbank.com/torn-paper-9-s3246.html) · #8, `land-normal.wav` |
| `fall` | 쓰러짐 | −37 | Kenney card-place-1.ogg, `land-normal.wav` |
| `block` | 막음 | −33 | BigSoundBank [Closed book #3](https://bigsoundbank.com/closed-book-3-s1412.html), Kenney dropLeather.ogg · cloth4.ogg |
| `life-hit` | 라이프 타격 | −28.5 | VCSL Bass Drum 1 (BDrumNew_hit_v7_rr1), Kenney impactPunch_heavy_001 · 002.ogg · dropLeather.ogg |
| `zap` | 전기 | −32 | BigSoundBank [Short welds](https://bigsoundbank.com/short-welds-s0952.html) |
| `equip` | 강화 카드를 붙인다 | −35.5 | Kenney metalLatch.ogg · card-place-2.ogg |
| `ward` | 막기 전술 | −34.5 | BigSoundBank [Cheers, champagne flute #2](https://bigsoundbank.com/cheers-champagne-flute-2-s1336.html) · [Finger Cymbals #1](https://bigsoundbank.com/finger-cymbals-1-s2274.html) |
| `summon` | 등장 | −34 | Kenney card-shove-1.ogg(거꾸로) · card-place-4.ogg, `land-normal.wav` |
| `build` | 건축물이 선다 | −32.5 | Kenney impactMining_001 · 003.ogg, BigSoundBank [Hammer fall on concrete](https://bigsoundbank.com/hammer-fall-on-concrete-s1108.html) |
| `capture` | 땅 점거 | −34.5 | BigSoundBank [Flag #1](https://bigsoundbank.com/flag-1-s1787.html), Kenney cloth1.ogg |
| `star-omen` | 별의 죽음 예고 | −32 | VCSL Wine Glasses, Sustains Slow (D5 · F#4) |
| `charge` | 연금술 가속기가 도는 소리 (무엇을 뽑든 같다, 3.28초) | −33.5 | VCSL Wine Glasses, Sustains Slow (D#4 · A#4 · D5) |
| `dice` | 시작 주사위 | −33.5 | BigSoundBank [Two dice on wooden table](https://bigsoundbank.com/two-dice-on-wooden-table-s0581.html) |
| `card-flip` | 전술이 펼쳐진다 · 정체를 드러낸다 | −38 | Kenney card-slide-7.ogg |
| `card-lay` | 전술을 뒷면으로 놓는다 | −40 | Kenney card-place-2.ogg |
| `nope` | 할 수 없다 | −41.5 | Kenney card-place-1.ogg |

**이용 조건:** 모두 CC0 1.0이라 유료 앱에 넣어도 되고 표기 의무도 없다. BigSoundBank(Joseph Sardin)는 소리마다의 쪽에 "License CC0 (public domain)"라고 적혀 있다(2026-12-28에 위 열두 쪽을 확인). Kenney는 위의 open-game-sfx-index에 고정된 꾸러미(casino-audio · rpg-audio · impact-sounds)다. VCSL은 [Versilian Community Sample Library](https://github.com/sgossner/VCSL)이고 README에 CC0라고 적혀 있다.

- `hit`은 부를 때마다 음높이를 ±3% 바꾸고, 같은 파일이 잇달아 나지 않는다.
- `dice`는 화면의 주사위가 탁자에 닿는 때에 맞춰 0.45초 뒤에 낸다.
- 탁자에 닿는 것(`hit` · `block` · `death` · `life` · `equip` · `summon` · `capture` · `dice` · `flip` · `lay`)에는 가까운 반사(`NEAR`)를 붙인다.
- `charge`는 유리잔 녹음 셋을 레 · 라 · 레로 맞춰 겹치고(낮은 레는 한 옥타브 내린 것), 차오르는 모양까지 파일에 담았다. 길이는 `client/drawfx.ts`의 `OMEN`에서 나오는 가속기가 도는 시간(3.28초, 어느 등급이든 같다)에 0.2초의 꼬리를 더한 것이라, 그 값을 바꾸면 파일도 다시 만든다(`client/tests/foley.test.ts`가 지킨다).
