# Materials · 프리즘 드래곤 착지 인트로

클로드 구현의 첫 화면에 붙이는 3.2초 애니메이션이다. `claude/client/title.svg`의 원자와 결합선으로 글자를 만들고, 마지막 약 0.8초에는 원래 타이틀만 남긴다. 용은 R의 윗획에 내려앉아 몸을 고정한 채 브레스를 쏜다. 이 브랜치에서는 게임과 배포본을 변경하지 않았다.

## 적용 위치

기준은 `690368a633b16f1c9ee1ec084e1865cacd6e1404`의 `claude/`와 웹앱 빌드 `12f4bd1baa`다. 작업 중인 브랜치에서 아래 세 파일만 `claude/client/`로 가져온다. 기존 작업은 유지한다.

- `prism-landing.js`는 투명 캔버스, 드래곤의 움직임, 글자 조립, 재생과 종료를 담당한다.
- `prism-landing.d.ts`는 위 모듈의 TypeScript 선언이다.
- `prism-chime.m4a`는 원래 착지형의 3.2초 스테레오 효과음이다. JS와 같은 폴더에 둔다.

저장소 루트에서 다음과 같이 가져올 수 있다. 동일한 이름의 파일이 이미 있다면 먼저 차이를 비교한다.

```sh
git fetch origin codex/prism-landing
git show FETCH_HEAD:handoff/prism-landing/README.md
git archive FETCH_HEAD:handoff/prism-landing prism-landing.js prism-landing.d.ts prism-chime.m4a | tar -x -C claude/client
```

`claude/client/main.ts`의 import에 다음 줄을 추가한다. 기존 `TITLE_SVG`와 `soundOn`을 사용한다.

```ts
import { playPrismLanding } from './prism-landing.js'
```

`boot(data)`의 마지막 일반 진입 경로에서 `showRewards(null)`과 `render()` 직후에 한 번만 호출한다. 저장판 복구나 초대 링크 진입 시에는 기존 경로를 유지한다. 재렌더링마다 호출하면 덱을 바꿀 때마다 인트로가 반복된다.

```ts
const table = document.getElementById('table')
if (table && ui.screen === 'select' && !ui.overlay && !ui.err) {
  playPrismLanding({ table, titleSvg: TITLE_SVG, soundOn })
}
```

## 배경과 동작

- 첫 화면의 `#table.table`이 계속 보인다. 덱 선택 UI인 `#board`만 일시적으로 투명하게 하고 입력을 막는다. `style.css`의 호두나무색, 조명, 나뭇결, 화면 맞춤을 그대로 쓴다. 캔버스나 상위 레이어에 배경색을 추가하지 않는다.
- `requestAnimationFrame`의 경과 시간으로 자세를 계산한다. 60Hz와 120Hz 모두 길이는 같다. 화면 주사율과 기기 성능에 따라 실제 프레임 수는 달라진다.
- 탭, 클릭, Esc, Enter, 스페이스, 창 크기 변경과 화면 이탈로 종료할 수 있다. 반환한 함수를 호출해도 즉시 정리된다. 시스템의 동작 줄이기 설정, 회전 안내, 다른 팝업이 열려 있으면 시작하지 않는다.
- 사운드 설정이 꺼져 있거나 브라우저가 자동재생을 차단하면 무음으로 진행한다. 이후 첫 입력에서 뒤늦게 재생하지 않는다.
- 현재 SVG의 `viewBox`와 요소 구조를 사용한다. 타이틀 구조가 바뀌어 파싱에 실패하면 첫 화면으로 복귀한다.

## 확인

현재 웹앱을 로컬 브라우저에서 실행해 960×444와 864×486에서 투명 배경, 타이틀 조립과 첫 화면 복귀를 확인했다. 탭·Esc 건너뛰기, 음소거, 동작 줄이기, 크기 변경, 손상된 SVG에서의 복귀와 음원 디코딩도 확인했다.

실제 게임 소스에 연결한 뒤 `claude/`에서 `npm run typecheck`와 `npm run build`를 실행한다. 최종 단일 HTML에서도 음원이 포함되고 새로 진입할 때만 한 번 재생되는지, 이어 하기와 초대 링크가 그대로 동작하는지 확인한다. 이 브랜치에는 빌드나 배포 변경이 없다.

