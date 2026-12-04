#!/bin/bash
# 대전 서버(Render) 배포 (2026-12-04). 자동 배포는 꺼 두었다: 커밋마다 서버가 다시 켜져 두던 대전이 끊겼다.
# 서버는 판을 메모리에만 두므로, 지금 두는 판이 없을 때(playing = 0)까지 기다렸다가 배포한다.
# 사용: scripts/deploy-server.sh [최대 기다릴 분 = 60]
# Render API 키: 이 클라우드 환경에서는 네트워크 프록시가 넣어 준다. 다른 곳에서는 RENDER_API_KEY 환경 변수.
# 배포가 필요한 때: server/·engine/(규칙)·data/·webapp/(웹 게임 /play/)·package*.json이 바뀌었을 때.
set -e
SERVICE=srv-dc99ujc9v7es739n7ii0
HOST=https://materials-pvp.onrender.com
WAIT_MIN=${1:-60}
AUTH=()
[ -n "$RENDER_API_KEY" ] && AUTH=(-H "Authorization: Bearer $RENDER_API_KEY")
for ((i = 0; i < WAIT_MIN * 2; i++)); do
  playing=$(curl -s "$HOST/health" | python3 -c "import sys,json; print(json.load(sys.stdin).get('playing', 0))" 2>/dev/null || echo 0)
  [ "$playing" = "0" ] && break
  echo "두는 판 $playing개 — 끝나기를 기다린다 (30초)"
  sleep 30
done
[ "$playing" != "0" ] && { echo "아직 두는 판이 있어 배포하지 않았다"; exit 1; }
dep=$(curl -s "${AUTH[@]}" -X POST -H 'Content-Type: application/json' -d '{"clearCache":"do_not_clear"}' "https://api.render.com/v1/services/$SERVICE/deploys" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''), d.get('commit',{}).get('id','')[:7])")
echo "배포 시작: $dep"
