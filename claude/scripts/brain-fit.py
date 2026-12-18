# 판 읽기 무게 배우기 (2026-12-04, 2026-12-18 암흑물질 더함): 덱마다 로지스틱 회귀. 사용: python3 scripts/brain-fit.py 자료.csv... > engine/brain-weights.json
import sys, json, numpy as np
FEAT = ['bias','lifeDiff','meLow','opLow','powMe','powOp','unitsMe','unitsOp','landsMe','landsOp','holdMe','sitesMe','sitesOp','handMe','handOp','deckMe','tacMe','tacOp','debris','gearHand','atkNow','edge']
rows = []
for path in sys.argv[1:]:
    for line in open(path):
        p = line.strip().split(',')
        if len(p) < 4 + len(FEAT): continue
        rows.append((p[0], int(p[2]), [float(x) for x in p[4:4 + len(FEAT)]]))
def fit(X, y, lam=1e-3, iters=3000, lr=0.5):
    w = np.zeros(X.shape[1])
    for _ in range(iters):
        z = X @ w
        p = 1 / (1 + np.exp(-z))
        g = X.T @ (p - y) / len(y) + lam * np.r_[0, w[1:]]
        w -= lr * g
    return w
def logloss(X, y, w):
    p = np.clip(1 / (1 + np.exp(-(X @ w))), 1e-6, 1 - 1e-6)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))), float(np.mean((p > 0.5) == (y > 0.5)))
out = {}
rng = np.random.default_rng(7)
for deck in ['all', 'glass', 'steel', 'silicon', 'plastic', 'dark']:
    R = [r for r in rows if deck == 'all' or r[0] == deck]
    X = np.array([r[2] for r in R]); y = np.array([r[1] for r in R], dtype=float)
    idx = rng.permutation(len(y)); cut = int(len(y) * 0.8)
    tr, te = idx[:cut], idx[cut:]
    w = fit(X[tr], y[tr])
    ll, acc = logloss(X[te], y[te], w)
    print(f'{deck}: {len(y)}개, 시험 로그손실 {ll:.3f}, 맞힘 {acc:.1%}', file=sys.stderr)
    out[deck] = [round(float(v), 4) for v in fit(X, y)]
print(json.dumps(out))
print('특징별 무게 (덱별):', file=sys.stderr)
for i, f in enumerate(FEAT):
    print(f'  {f:9s} ' + ' '.join(f'{out[d][i]:+6.2f}' for d in ['all', 'glass', 'steel', 'silicon', 'plastic', 'dark']), file=sys.stderr)
