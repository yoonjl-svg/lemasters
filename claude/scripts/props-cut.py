# 첫 화면 오른쪽 물건 아이콘 (2026-12-20 만든 사람이 준 그림, 투명 바탕)을 하나씩 잘라 낸다.
# 그림판의 배치(줄·칸 수)와 상관없이, 투명한 빈 줄·빈 칸으로 물체 덩어리를 찾아 읽는 순서(왼쪽 위 → 오른쪽 아래)로 이름을 붙인다.
# 화면에서는 71×59로 보이므로 긴 변을 240으로 줄여 저장한다 (휴대폰 3배 화면에도 넉넉하다).
# 톤 맞춤 (2026-12-20 만든 사람이 고른 시안 1): 검은 외곽선을 게임의 먹색으로, 채도 25% 낮추고 따뜻하게, 대비를 조금 줄인다.
# 모바일 캐주얼처럼 떠 보이던 아이콘을 호두나무 탁자와 금박 화면에 스며들게 한다.
# 사용: python3 scripts/props-cut.py <원본 그림> [이름 ...]  (기본 이름: book ink pouch ore) → assets/props/<이름>.webp
#      원본은 assets/props/src/icons.webp
import sys, os
from PIL import Image
from tone import tone

src = Image.open(sys.argv[1]).convert('RGBA')
names = sys.argv[2:] or ['book', 'ink', 'pouch', 'ore']
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', 'assets', 'props')
os.makedirs(out, exist_ok=True)
A = src.getchannel('A').point(lambda a: 255 if a > 6 else 0)
W, H = src.size

def runs(filled, gap):
    """채워진 줄(또는 칸)을 덩어리로 묶는다. 빈 틈이 gap보다 짧으면 한 덩어리"""
    res, start, last = [], None, None
    for i, f in enumerate(filled):
        if not f:
            continue
        if start is None:
            start = i
        elif i - last > gap:
            res.append((start, last + 1))
            start = i
        last = i
    if start is not None:
        res.append((start, last + 1))
    return res

# 아주 작은 덩어리(가루)는 버린다
big = lambda span, n: span[1] - span[0] >= n
pieces = []
for y0, y1 in [r for r in runs([A.crop((0, y, W, y + 1)).getbbox() is not None for y in range(H)], 14) if big(r, 40)]:
    band = A.crop((0, y0, W, y1))
    for x0, x1 in [c for c in runs([band.crop((x, 0, x + 1, y1 - y0)).getbbox() is not None for x in range(W)], 30) if big(c, 40)]:
        l, t, r, b = A.crop((x0, y0, x1, y1)).getbbox()
        pieces.append((x0 + l, y0 + t, x0 + r, y0 + b))
assert len(pieces) == len(names), (len(pieces), names)
for (l, t, r, b), name in zip(pieces, names):
    pad = 4
    piece = src.crop((l - pad, t - pad, r + pad, b + pad))
    k = 240 / max(piece.size)
    if k < 1:
        piece = piece.resize((round(piece.width * k), round(piece.height * k)), Image.LANCZOS)
    toned = tone(piece)
    toned.save(os.path.join(out, f'{name}.webp'), quality=90, method=6)
    print(name, piece.size)
    if name == 'pouch':
        # 은화 아이콘 (2026-12-20 만든 사람: 상점 아이콘을 고쳐 정수와 같은 톤으로): 주머니 옆 은화 두 닢만 떼어 낸다.
        # 톤을 입히기 전 그림에서 채도가 낮은(은빛) 덩어리와 그 둘레의 외곽선만 남기고 갈색 주머니는 지운다 → assets/props/silver.webp (64×64)
        import numpy as np, cv2
        w, h = piece.size
        c = piece.crop((round(w * 0.55), round(h * 0.66), w, h))
        a = np.array(c).astype(np.float32)
        rgb, al = a[..., :3] / 255, a[..., 3]
        mx, mn = rgb.max(2), rgb.min(2)
        sat, lum = (mx - mn) / (mx + 1e-6), rgb.mean(2)
        # 동전 두 닢의 모양(윗면 타원을 두께만큼 아래로 늘인 것)을 이 그림에 맞춰 그리고, 그 안은 원래 그림을 그대로 살린다.
        # 색만으로 고르면 테·옆면이 군데군데 비었다 (2026-12-20 만든 사람). 좌표는 잘라 낸 조각(108×78) 기준의 비율
        H_, W_ = al.shape
        mask = np.zeros((H_, W_), np.uint8)
        for cx, cy, rx, ry, depth in ((0.43, 0.60, 0.315, 0.205, 0.165), (0.715, 0.405, 0.27, 0.19, 0.17)):
            ccx, ccy, rrx, rry, dd = cx * W_, cy * H_, rx * W_, ry * H_, depth * H_
            for k in np.linspace(0, 1, 12):
                cv2.ellipse(mask, ((ccx, ccy + dd * k), (2 * rrx, 2 * rry), 0), 1, -1)
        mask = (mask > 0) & (al > 0)
        # 가장자리에 걸린 갈색 주머니는 뺀다
        mask &= ~((sat > 0.32) & (lum > 0.25))
        # 동전 안에 갇힌 작은 구멍은 메운다 (바깥과 이어지지 않은 빈자리)
        inv = (~mask).astype(np.uint8)
        n, lab = cv2.connectedComponents(inv, connectivity=4)
        edge = set(lab[0, :]) | set(lab[-1, :]) | set(lab[:, 0]) | set(lab[:, -1])
        for i in range(1, n):
            if i not in edge:
                mask |= lab == i
        a[..., 3] = np.where(mask, al, 0)
        coins = Image.fromarray(a.astype(np.uint8))
        coins = coins.crop(coins.getbbox())
        s_ = max(coins.size)
        sq = Image.new('RGBA', (s_, s_), (0, 0, 0, 0))
        sq.alpha_composite(coins, ((s_ - coins.width) // 2, (s_ - coins.height) // 2))
        tone(sq.resize((64, 64), Image.LANCZOS)).save(os.path.join(out, 'silver.webp'), quality=90, method=6)
        print('silver', (64, 64))
    if name == 'ore':
        # 정수 아이콘 (2026-12-20 만든 사람: 연금술 가속기의 보석 덩어리를 그대로 정수 아이콘으로): 작은 크기에서도 결정이 보이게
        # 결정 쪽으로 잘라 정사각에 담고, 아래 바위는 투명하게 사라지게 한다 → assets/props/essence.webp (64×64)
        w, h = toned.size
        c = toned.crop((round(w * 0.11), 0, round(w * 0.92), round(h * 0.77)))
        a = c.getchannel('A')
        fade = round(c.height * 0.16)
        for y in range(c.height - fade, c.height):
            k = (c.height - y) / fade
            row = a.crop((0, y, c.width, y + 1)).point(lambda v, k=k: round(v * k))
            a.paste(row, (0, y))
        c.putalpha(a)
        s_ = max(c.size)
        sq = Image.new('RGBA', (s_, s_), (0, 0, 0, 0))
        sq.alpha_composite(c, ((s_ - c.width) // 2, s_ - c.height))
        sq.resize((64, 64), Image.LANCZOS).save(os.path.join(out, 'essence.webp'), quality=90, method=6)
        print('essence', (64, 64))
