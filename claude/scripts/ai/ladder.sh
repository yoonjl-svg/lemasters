#!/bin/bash
# 단계 맞대결을 네 갈래로 (docs/ai-tuning.md §5). 사용: scripts/ai/ladder.sh A B 바퀴 결과폴더 [갈래 수=4]
# 예: scripts/ai/ladder.sh n-master master 4 /tmp/lv   → /tmp/lv/n-master-master-{0..3}.jsonl, 128판
# 끝나면: python3 scripts/ai/agg.py /tmp/lv
set -e
cd "$(dirname "$0")/../.."
A=$1; B=$2; R=$3; O=$4; K=${5:-4}
mkdir -p "$O"
t0=$(date +%s)
for ((i = 0; i < K; i++)); do npx vite-node scripts/ai/vs.ts "$A" "$B" "$R" $i $K > "$O/$A-$B-$i.jsonl" 2>/dev/null & done
wait
echo "$A:$B done in $(( $(date +%s) - t0 ))s" | tee -a "$O/progress.txt"
