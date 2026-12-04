# 맞대결 결과 모으기 (docs/ai-tuning.md §5): A 승률, 95% 윌슨 범위, Elo 차, 덱별 A 승률. 사용: python3 scripts/ai/agg.py 결과폴더...
import json, glob, math, collections, sys
def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return 100 * (c - h), 100 * (c + h)
def elo(p):
    p = min(max(p, 0.001), 0.999); return -400 * math.log10(1 / p - 1)
pairs = collections.OrderedDict()
for d in sys.argv[1:] or ['.']:
    for f in sorted(glob.glob(f'{d}/*.jsonl')):
        for l in open(f):
            if l.startswith('{'):
                r = json.loads(l); pairs.setdefault((r['A'], r['B']), []).append(r)
print('| A | B | 판 | A 승률 | 95% 범위 | Elo 차 | 평균 턴 | 판당 초 |')
print('|---|---|---|---|---|---|---|---|')
for (A, B), rows in pairs.items():
    n = len(rows); k = sum(r['aWin'] for r in rows); lo, hi = wilson(k, n)
    print(f"| {A} | {B} | {n} | {100*k/n:.0f}% | {lo:.0f}~{hi:.0f}% | {elo(k/n):+.0f} | {sum(r['turns'] for r in rows)/n:.1f} | {sum(r['ms'] for r in rows)/n/1000:.1f} |")
print('\nA가 든 덱별 A 승률')
for (A, B), rows in pairs.items():
    c = collections.defaultdict(lambda: [0, 0])
    for r in rows: c[r['aDeck']][0] += r['aWin']; c[r['aDeck']][1] += 1
    print(f"- {A} : {B} — " + ', '.join(f"{d} {100*w/m:.0f}% ({m})" for d, (w, m) in c.items()))
