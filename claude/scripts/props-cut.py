# 첫 화면 오른쪽 물건 아이콘 (2026-12-20 만든 사람이 준 그림, 투명 바탕)을 하나씩 잘라 낸다.
# 그림판의 배치(줄·칸 수)와 상관없이, 투명한 빈 줄·빈 칸으로 물체 덩어리를 찾아 읽는 순서(왼쪽 위 → 오른쪽 아래)로 이름을 붙인다.
# 화면에서는 71×59로 보이므로 긴 변을 240으로 줄여 저장한다 (휴대폰 3배 화면에도 넉넉하다).
# 톤 맞춤 (2026-12-20 만든 사람이 고른 시안 1): 검은 외곽선을 게임의 먹색으로, 채도 25% 낮추고 따뜻하게, 대비를 조금 줄인다.
# 모바일 캐주얼처럼 떠 보이던 아이콘을 호두나무 탁자와 금박 화면에 스며들게 한다.
# 사용: python3 scripts/props-cut.py <원본 그림> [이름 ...]  (기본 이름: book ink pouch ore) → assets/props/<이름>.webp
#      원본은 assets/props/src/icons.webp
import sys, os
import numpy as np
from PIL import Image

def tone(img):
    a = np.array(img).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:]
    lum = lambda x: x[..., 0:1] * .299 + x[..., 1:2] * .587 + x[..., 2:3] * .114
    ink = np.array([0x2a, 0x1d, 0x12]) / 255
    dark = np.clip((0.22 - lum(rgb)) / 0.12, 0, 1)
    rgb = rgb * (1 - dark) + ink * dark
    g = lum(rgb)
    rgb = g + (rgb - g) * 0.72
    rgb = 0.06 + rgb * np.array([1.04, 0.97, 0.86]) * 0.9
    return Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), al], -1) * 255).astype(np.uint8))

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
    tone(piece).save(os.path.join(out, f'{name}.webp'), quality=90, method=6)
    print(name, piece.size)
