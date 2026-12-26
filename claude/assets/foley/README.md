# 녹음한 효과음

아스트라가 편집한 열 개 (2026-12-26). 원본 전달본은 `codex/prism-landing` 브랜치의 `handoff/effects-sounds/`. 48kHz 모노 16비트 WAV이고, 고치지 않고 그대로 쓴다. `client/sound.ts`의 `foley`가 낸다.

**이용 조건:** 모두 Kenney가 CC0 1.0으로 공개한 소리를 잘라 겹친 것이다. 유료 앱에 넣어도 되고 표기 의무도 없다. 넣고 싶으면 "Sound effects adapted from Kenney (CC0 1.0)"라고 적는다. 출처는 [고정된 음원 목록](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/SOURCES.md)에서 확인했다.

- 크기는 파일에 이미 맞춰져 있다. `LEVEL`로 다시 바꾸거나 한꺼번에 고르게 만들지 않는다.
- 낮은 울림까지 한 파일에 들어 있다. 만들어 낸 소리를 겹치지 않는다.
- 빠르게 볼 때도 소리의 빠르기는 그대로 두고, 내는 때만 당긴다.
- 새 파일은 같은 형식(머리 44바이트)이어야 한다.

| 파일 | 쓰는 곳 | Kenney 원본 |
|---|---|---|
| `paper-slide-01.wav` | 카드가 덱을 떠난다 (첫째 · 한 장 뽑기) | card-slide-4.ogg · bookFlip2.ogg |
| `paper-slide-02.wav` | 〃 (셋째 · 한 장 뽑기) | card-slide-5.ogg · bookFlip3.ogg |
| `paper-slide-03.wav` | 〃 (여섯째 · 한 장 뽑기) | card-slide-8.ogg · bookFlip2.ogg |
| `paper-gather.wav` | 셔플로 모으기, 여러 장 받을 때 밑에 깔기(−9dB) | card-shove-1.ogg · bookFlip2.ogg · card-shove-3.ogg · card-slide-5.ogg |
| `coin-first.wav` | 첫 은화 | handleCoins.ogg · impactMetal_light_002.ogg · handleCoins2.ogg |
| `coin-middle.wav` | 사이의 은화 | handleCoins2.ogg · impactMetal_light_001.ogg · handleCoins.ogg |
| `coin-last.wav` | 마지막 은화 | handleCoins2.ogg · impactMetal_light_000.ogg · handleCoins.ogg |
| `land-normal.wav` | 유닛 놓기 | card-place-1.ogg · impactWood_medium_002.ogg · card-place-4.ogg |
| `land-heavy.wav` | 비용 6 이상 놓기 | card-place-4.ogg · impactPlank_medium_000.ogg · bookClose.ogg · impactWood_heavy_001.ogg |
| `deck-square.wav` | 덱 맞추기, 마지막 장이 닿을 때 | card-place-2.ogg · card-place-1.ogg · impactWood_light_000.ogg |
