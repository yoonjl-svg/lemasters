# 판 읽기 모델 견주기 (2026-12-04, docs/ai-tuning.md §3): scripts/brain-data2.ts 자료로
#   (1) 선형 22 (지금 엔진)  (2) 선형 42 (+넓힌 특징값)  (3) 선형 42 + 카드 장수  (4) 작은 신경망 (42 + 카드, 은닉 32)
# 를 덱마다 배우고, **판 단위로 나눈** 시험 자료에서 로그손실·맞힘을 견준다 (같은 판의 장면이 양쪽에 섞이지 않게).
# 사용: python3 scripts/brain-fit2.py --train 배울.csv... [--test 다른 시험.csv...] [--save 모델.json]
#   --test를 주면 그 자료 전체로도 시험한다 (예: 기본끼리 판으로 배우고 마스터끼리 판으로 시험).
import sys, json, argparse, numpy as np

N_BASE, N_EXT = 22, 20
DECKS = ['glass', 'steel', 'silicon', 'plastic']


def load(paths):
    rows = []
    for path in paths:
        for line in open(path):
            p = line.rstrip('\n').split(',')
            if len(p) < 6 + N_BASE + N_EXT + 1:
                continue
            f = [float(x) for x in p[6:6 + N_BASE + N_EXT]]
            cards = {}
            for kv in p[6 + N_BASE + N_EXT].split(';'):
                if '=' in kv:
                    k, v = kv.split('=')
                    cards[k] = float(v)
            rows.append({'g': int(p[0]), 'deck': p[1], 'win': int(p[3]), 'f': f, 'c': cards})
    return rows


def matrix(R, vocab):
    X = np.array([r['f'] for r in R])
    C = np.zeros((len(R), len(vocab)))
    for i, r in enumerate(R):
        for k, v in r['c'].items():
            j = vocab.get(k)
            if j is not None:
                C[i, j] = v / 3
    y = np.array([r['win'] for r in R], dtype=float)
    return X, C, y


def lr_fit(X, y, lam=1e-3, iters=2000, lr=0.5):
    w = np.zeros(X.shape[1])
    for _ in range(iters):
        p = 1 / (1 + np.exp(-(X @ w)))
        g = X.T @ (p - y) / len(y) + lam * np.r_[0, w[1:]]
        w -= lr * g
    return w


def mlp_fit(X, y, Xv, yv, h=32, lam=1e-4, epochs=60, lr=3e-3, seed=7):
    rng = np.random.default_rng(seed)
    d = X.shape[1]
    W1 = rng.normal(0, 1 / np.sqrt(d), (d, h)); b1 = np.zeros(h)
    W2 = rng.normal(0, 1 / np.sqrt(h), h); b2 = 0.0
    params = [W1, b1, W2, np.array([b2])]
    m = [np.zeros_like(q) for q in params]; v = [np.zeros_like(q) for q in params]
    best = (1e9, None); t = 0
    for ep in range(epochs):
        idx = rng.permutation(len(y))
        for s in range(0, len(y), 256):
            bi = idx[s:s + 256]; xb = X[bi]; yb = y[bi]
            a = np.tanh(xb @ params[0] + params[1])
            z = a @ params[2] + params[3][0]
            p = 1 / (1 + np.exp(-z))
            dz = (p - yb) / len(yb)
            gW2 = a.T @ dz + lam * params[2]; gb2 = np.array([dz.sum()])
            da = np.outer(dz, params[2]) * (1 - a * a)
            gW1 = xb.T @ da + lam * params[0]; gb1 = da.sum(0)
            t += 1
            for i, g in enumerate([gW1, gb1, gW2, gb2]):
                m[i] = 0.9 * m[i] + 0.1 * g; v[i] = 0.999 * v[i] + 0.001 * g * g
                params[i] -= lr * (m[i] / (1 - 0.9 ** t)) / (np.sqrt(v[i] / (1 - 0.999 ** t)) + 1e-8)
        ll = loss(mlp_pred(params, Xv), yv)[0]
        if ll < best[0]:
            best = (ll, [q.copy() for q in params])
    return best[1]


def mlp_pred(P, X):
    a = np.tanh(X @ P[0] + P[1])
    return 1 / (1 + np.exp(-(a @ P[2] + P[3][0])))


def loss(p, y):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))), float(np.mean((p > 0.5) == (y > 0.5)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--train', nargs='+', required=True)
    ap.add_argument('--test', nargs='*', default=[])
    ap.add_argument('--save')
    a = ap.parse_args()
    rows = load(a.train)
    other = load(a.test) if a.test else []
    print(f'배울 자료 {len(rows)} 장면 ({len(set(r["g"] for r in rows))}판)' + (f', 다른 시험 {len(other)} 장면' if other else ''))
    saved = {}
    print('| 덱 | 모델 | 판 단위 시험 로그손실 | 맞힘 |' + (' 다른 자료 로그손실 | 맞힘 |' if other else ''))
    print('|---|---|---|---|' + ('---|---|' if other else ''))
    for deck in DECKS:
        R = [r for r in rows if r['deck'] == deck]
        O = [r for r in other if r['deck'] == deck]
        vocab = {}
        for r in R:
            for k in r['c']:
                vocab.setdefault(k, len(vocab))
        games = sorted(set(r['g'] for r in R))
        rng = np.random.default_rng(11)
        test_g = set(rng.choice(games, size=len(games) // 5, replace=False).tolist())
        tr = [r for r in R if r['g'] not in test_g]; te = [r for r in R if r['g'] in test_g]
        Xtr, Ctr, ytr = matrix(tr, vocab); Xte, Cte, yte = matrix(te, vocab)
        Xo, Co, yo = matrix(O, vocab) if O else (None, None, None)
        res = {}
        w22 = lr_fit(Xtr[:, :N_BASE], ytr); res['선형 22'] = (lambda X, C, w=w22: 1 / (1 + np.exp(-(X[:, :N_BASE] @ w))))
        w42 = lr_fit(Xtr, ytr); res['선형 42'] = (lambda X, C, w=w42: 1 / (1 + np.exp(-(X @ w))))
        wc = lr_fit(np.hstack([Xtr, Ctr]), ytr); res['선형 42+카드'] = (lambda X, C, w=wc: 1 / (1 + np.exp(-(np.hstack([X, C]) @ w))))
        # 신경망: 배울 자료의 10%를 멈출 때 보는 자료로
        k = int(len(ytr) * 0.9)
        Ztr = np.hstack([Xtr, Ctr])
        P = mlp_fit(Ztr[:k], ytr[:k], Ztr[k:], ytr[k:])
        res['신경망 (42+카드, 은닉 32)'] = (lambda X, C, P=P: mlp_pred(P, np.hstack([X, C])))
        for name, f in res.items():
            ll, acc = loss(f(Xte, Cte), yte)
            line = f'| {deck} | {name} | {ll:.3f} | {acc:.1%} |'
            if O:
                llo, acco = loss(f(Xo, Co), yo)
                line += f' {llo:.3f} | {acco:.1%} |'
            print(line)
        saved[deck] = {'vocab': vocab, 'lr22': w22.tolist(), 'lr42': w42.tolist(), 'lrCards': wc.tolist(), 'mlp': [q.tolist() for q in P]}
    if a.save:
        json.dump(saved, open(a.save, 'w'))


if __name__ == '__main__':
    main()
