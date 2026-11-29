# claude/

이 저장소(`lemasters`)는 Claude와 GPT가 나눠 쓴다. 이 폴더는 **Claude와 작업하는 전용 공간**이다.

- Claude는 이 폴더 밖의 파일을 만들거나 고치지 않는다.
- 다른 쪽 작업을 참고할 때는 읽기만 한다.

## 구조

```
claude/
├── README.md          이 파일
└── docs/
    ├── design.md      기획 문서: 확정된 것, 잠정인 것, 열린 질문, 결정 기록
    ├── terrain.md     공유 지형 줄 (일부 확정)
    ├── combat.md      전투 (연전, 공수 교대)
    ├── cards.md       카드 아이디어 모음
    └── factions.md    세력 초안
```

개발이 시작되면 아래 폴더가 추가될 예정이다.

```
claude/
├── engine/    규칙 엔진 (화면·서버와 독립된 순수 코드)
├── client/    화면 (웹 → Capacitor로 iOS/안드로이드)
├── server/    대전 서버 (Node.js + WebSocket)
└── assets/    카드 그림 (카드 ID로 연결, 임시 → 나중에 전면 교체)
```
