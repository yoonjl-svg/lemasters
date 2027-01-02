#!/bin/bash
# 전체 점검 (2027-01-02): npm run check-all        (먼저 npm run build)
# 화면 점검은 dist/game.html을 연다. 점검이 도는 동안에는 dist를 다시 짓지 않는다.
# 세 줄로 나란히 돌린다 (4코어 기준). 자동 대국 같은 무거운 일과 함께 돌리지 않는다: 시간을 재는 점검이 흔들린다.
# draw-check와 toss-check는 시간을 재는 점검이다. toss-check는 다른 점검이 끝난 뒤 혼자 돌린다.
# 함께 돌다 떨어진 점검은 혼자 한 번 더 돌려 본다 (draw-check와 webapp-check가 함께 돌 때만 떨어진 적이 있다). 혼자서도 떨어지면 진짜 문제다.
# 떨어진 점검의 출력은 끝에 적히는 폴더에 fail-<이름>.txt로 남는다.
cd "$(dirname "$0")/.." || exit 1
L=$(mktemp -d "${TMPDIR:-/tmp}/materials-checks.XXXXXX")
line() { printf "%-22s %s  %s\n" "$1" "$2" "$3"; }
one() { # 점검 이름, 줄
  local out code
  out=$(timeout 900 npm run -s "$1" 2>&1)
  code=$?
  line "$1" "$([ $code = 0 ] && echo 통과 || echo 실패)" "$(echo "$out" | grep -v '^\s*$' | tail -1 | cut -c1-150)" >> "$L/$2.log"
  [ $code = 0 ] || echo "$out" > "$L/fail-$1.txt"
}
unit() {
  local out code
  out=$(npx vitest run 2>&1)
  code=$?
  line vitest "$([ $code = 0 ] && echo 통과 || echo 실패)" "$(echo "$out" | grep -E '^\s*Tests ' | tail -1 | sed 's/^ *//')" >> "$L/a.log"
  [ $code = 0 ] || echo "$out" > "$L/fail-vitest.txt"
}
one typecheck 0
( unit; one style-audit a; one font-audit a; one draw-check a; one tutorial-check a ) &
( one intro-check b; one ui-check b; one motion-check b; one shift-check b; one scenario-check b ) &
( one viewport-check c; one tray-check c; one shop-check c; one webapp-check c; one reward-check c; one finale-check c; one webapp-update-check c ) &
wait
one toss-check d
# 함께 돌다 떨어진 점검은 혼자 한 번 더 돌려 본다 (시간을 재거나 기다리는 점검은 기계가 바쁘면 떨어진다). 혼자서도 떨어지면 진짜 문제다
for f in "$L"/fail-*.txt; do
  [ -f "$f" ] || continue
  name=$(basename "$f" .txt); name=${name#fail-}
  [ "$name" = vitest ] && continue
  [ "$name" = typecheck ] && continue
  mv "$f" "$L/first-$name.txt"
  one "$name" e
  [ -f "$L/fail-$name.txt" ] || echo "  ↑ $name: 함께 돌 때 떨어졌고 혼자서는 통과했다" >> "$L/e.log"
done
cat "$L"/0.log "$L"/a.log "$L"/b.log "$L"/c.log "$L"/d.log "$L"/e.log 2>/dev/null
bad=$(ls "$L" | grep -c '^fail-')
if [ "$bad" != "0" ]; then
  echo "떨어진 점검 $bad개: $L"
  exit 1
fi
echo "전체 점검 통과"
