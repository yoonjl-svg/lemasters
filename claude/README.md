# claude/

이 저장소(`lemasters`)는 Claude와 GPT가 나눠 쓴다. 이 폴더는 **Claude와 작업하는 전용 공간**이다.

- Claude는 이 폴더 밖의 파일을 만들거나 고치지 않는다.
- 다른 쪽 작업을 참고할 때는 읽기만 한다.

## 구조

```
claude/
├── README.md          이 파일
├── docs/
│   ├── design.md      기획 문서: 확정된 것, 잠정인 것, 열린 질문, 결정 기록
│   ├── terrain.md     공유 지형 줄 (일부 확정)
│   ├── combat.md      전투 (연전, 공수 교대)
│   ├── cards.md       카드 아이디어 모음
│   ├── factions.md    세력과 종족 초안
│   ├── prototype.md   시제품 0.1: 실행 방법, 임시 규칙, 자동 대국 결과
│   └── stats.md       유닛 능력치 원칙과 가안 (scripts/stats.py)
├── engine/            규칙 엔진 (화면·서버와 독립된 순수 TypeScript)
├── client/            휴대폰 세로 화면 (웹 → 나중에 Capacitor로 iOS/안드로이드)
├── assets/cards/     카드 그림 (카드 ID로 연결, 규격은 assets/README.md)
├── data/decks/       덱 데이터 (구글 시트 구성표에서 옮긴 것)
├── gallery/          덱 펼쳐보기 페이지 틀
├── scripts/          빌드 도우미
└── .claude/skills/materials-card-art/   카드 그림 스킬: 화풍 규정, 그림 생성기, 이미지 생성 프롬프트
```

나중에 추가될 폴더: `server/`(대전 서버).

## 실행

```
cd claude
npm install
npm run dev     # 개발 서버
npm test        # 규칙 엔진 시험 + AI끼리 자동 대국
npm run build   # dist/game.html 한 파일로 빌드
npm run art     # 네 세력과 지형 그림 다시 생성 (assets/cards)
npm run gallery # dist/gallery-<덱>.html 덱 펼쳐보기 (유리·플라스틱·실리콘·강철)
```
