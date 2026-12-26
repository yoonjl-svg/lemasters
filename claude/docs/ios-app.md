# iOS 앱 (Capacitor + Codemagic → TestFlight)

2026-12-04 만든 사람: "웹이 아니라 앱을 자동으로 여는 건 필수 같아." → "개인으로 등록할게. codemagic.yaml은 맨 위에 둬도 돼."

## 무엇인가

- **같은 게임을 감싼 앱.** `dist/game.html` 하나를 `dist/ios-web/index.html`로 옮겨(`npm run ios:web`) Capacitor 8 iOS 프로젝트(`ios/`)에 넣는다 (`npx cap sync ios`). 게임 코드는 웹·웹앱과 같다. 인트로 영상은 `ember-120.mp4`(8.5MB) 하나를 함께 넣고 앱에서는 늘 그것을 튼다: 시작할 때 받는 것이 없다. 소리도 막히지 않는다(Capacitor가 누르지 않은 재생을 허락한다). `Info.plist`의 `CADisableMinimumFrameDurationOnPhone`은 아이폰의 120Hz 화면을 60에 묶지 않게 하는 값이다. 첫 TestFlight 판에서 볼 것: 인트로가 120으로 매끄러운지, 브레스 소리가 나는지, 카드 움직임이 60에 묶여 있는지(WebKit 버그 294338).
- **앱 정보:** 이름 Materials, 번들 ID `io.github.yoonjlsvg.materials` (`capacitor.config.json`), 가로 화면만, 상태 막대 숨김, 아이콘은 유리 덱 '굴절', 띄우는 화면은 어두운 호두나무에 제목 (`node scripts/app-icon.cjs`).
- **판 바꾸기:** 앱의 판은 TestFlight·앱스토어로만 바뀐다 (웹앱의 '새 판 받기'를 넣지 않는다).

## 링크로 앱 열기

- 초대 링크는 대전 서버의 안내 페이지 `https://materials-pvp.onrender.com/m/<코드>` (`server/links.ts`).
  - 앱이 나오기 전(지금): 페이지가 '코드 복사' → 홈 화면 웹앱의 '초대 코드' → '붙여넣기'를 안내한다 (웹에서 그냥 하기는 작은 링크로만). 메신저 미리보기용 제목·그림을 단다.
  - 앱이 나온 뒤: Render 환경 변수 `APP_LIVE=1` → 페이지에 '앱에서 열기'(`materials://join/<코드>`)와 '웹에서 하기' 두 단추. 카카오톡 안 브라우저에서도 단추 한 번으로 앱이 열린다.
  - 유니버설 링크: Render 환경 변수 `APPLE_TEAM_ID` → `/.well-known/apple-app-site-association`을 내준다. 앱에 Associated Domains(`applinks:materials-pvp.onrender.com`)를 켜면 아이메시지 등에서 링크를 누르면 페이지 없이 앱이 바로 열린다. (첫 빌드에는 넣지 않는다: 앱 ID에 그 기능을 먼저 켜야 서명이 깨지지 않는다.)
- 앱 안: `materials://join/<코드>`나 `…/m/<코드>`로 열리면(꺼져 있었든 켜져 있었든) 들어가기 화면으로 간다 (`client/main.ts`의 `NATIVE`, `inviteCodeOf`, `pvpOpenInvite`).

## 처음 한 번: 만든 사람이 할 일

애플 개발자 등록(개인)이 승인된 뒤. 컴퓨터 브라우저가 편하다.

1. **앱 ID 만들기** — developer.apple.com → Certificates, IDs & Profiles → Identifiers → **+** → App IDs → App.
   Description `Materials`, Bundle ID는 Explicit `io.github.yoonjlsvg.materials`. Capabilities에서 **Associated Domains**를 켜 둔다 (나중 유니버설 링크용).
2. **앱 자리 만들기** — App Store Connect → 앱 → **+** → 신규 앱. 플랫폼 iOS, 이름 `Materials`(이미 있으면 `Materials 카드 전투` 등), 기본 언어 한국어, 번들 ID는 위의 것, SKU `materials`.
3. **API 키 만들기** — App Store Connect → 사용자 및 액세스 → 통합 → App Store Connect API → 팀 키 **+**. 이름 `codemagic`, 권한 **App Manager**.
   만들면 **API 키 다운로드**(한 번만 받을 수 있다, `.p8` 파일), 표 위의 **Issuer ID**와 키의 **Key ID**를 적어 둔다.
4. **Codemagic 가입과 저장소 연결** — codemagic.io에서 GitHub로 가입. **Team은 만들지 않는다**: 개인 계정(Personal Account)은 매달 macOS M2 빌드 500분이 무료이고, Team은 유료라 무료 분이 없다. 한 번 Team으로 옮긴 앱은 개인 계정으로 되돌릴 수 없다 (2026-12-07 확인). Apps → **Add application** → GitHub → `lemasters` → 프로젝트 종류를 물으면 `codemagic.yaml` 사용(또는 Other).
5. **키 넣기** — **개인 계정 설정** → Integrations → Developer Portal → Manage keys → Add key.
   이름 **`materials-asc`** (codemagic.yaml이 이 이름을 찾는다), Issuer ID, Key ID, `.p8` 파일.
6. **배포 인증서** — 개인 계정 설정 → codemagic.yaml settings → Code signing identities → iOS certificates → **Generate certificate**.
   종류 Apple Distribution, 키 `materials-asc`. 받은 인증서 파일과 비밀번호는 보관한다 (목록에 안 보이면 같은 화면의 Upload로 올린다).
7. **배포 프로필** — developer.apple.com → Profiles → **+** → Distribution의 **App Store Connect** → 앱 ID `io.github.yoonjlsvg.materials` → 6의 인증서 → 이름 `Materials App Store`.
   그다음 Codemagic 개인 계정 설정의 Code signing identities → iOS provisioning profiles → **Fetch profiles**로 가져온다.
8. **빌드** — Codemagic에서 lemasters → Start new build → 브랜치 `claude/beautiful-turing-jn0gdb`, 워크플로 `iOS → TestFlight`. 15분쯤.
   끝나면 TestFlight에 올라간다 (처리에 10~30분).
   외부 테스터용 베타 심사 제출은 끈다 (`submit_to_testflight: false`). 2026-12-07 첫 빌드: 올리기·처리는 됐고, 테스트 정보(피드백 이메일·심사 연락처)가 비어 심사 제출에서만 실패했다. 내부 테스터에게는 필요 없다.
9. **설치** — iPhone에 TestFlight 앱 → 본인은 App Store Connect의 TestFlight → 내부 테스터에 자기 계정을 넣으면 바로 받는다.
   친구는 외부 테스터 그룹 + 공개 링크 (첫 판은 애플 베타 검토 하루쯤).

막히면 Codemagic 빌드 화면의 로그(또는 오류 문장)를 그대로 보여 주면 고친다.

## 다음

- 앱이 TestFlight에 올라가면: Render에 `APP_LIVE=1`, `APPLE_TEAM_ID=<팀 ID>`를 넣고(Render API로 할 수 있다), 앱에 Associated Domains를 넣어 다시 빌드.
- 안드로이드 앱 (같은 Capacitor, Play 콘솔 등록 25달러 한 번).
- 앱스토어 정식 출시 전: 저장소 비공개를 원하면 웹 게임을 githack 밖(Render 정적 호스팅이나 Cloudflare Pages)으로 옮기고 새 판 확인도 그쪽으로.
