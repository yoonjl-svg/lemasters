# 첫 화면 오른쪽 물건 아이콘 (2026-12-20 만든 사람이 준 그림: 투명 바탕 위 아이콘 3열 × 4줄)을 하나씩 잘라 낸다.
# 줄: 책(배우기) · 잉크병(메시지) · 주머니(상점) · 결정(소환). 열: 시안 1~3.
# 칸을 똑같이 나누면 옆 줄 그림 끝이 걸려 들어오므로, 투명한 빈 줄·빈 칸을 찾아 물체 덩어리마다 자른다.
# 사용: python3 scripts/props-cut.py <원본 그림(투명 바탕)> → assets/props/<이름>-<열>.webp
import sys, os
from PIL import Image

src = Image.open(sys.argv[1]).convert('RGBA')
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', 'assets', 'props')
os.makedirs(out, exist_ok=True)
A = src.getchannel('A').point(lambda a: 255 if a > 6 else 0)
W, H = src.size

def runs(filled, gap):
    """채워진 줄(또는 칸)을 덩어리로 묶는다. 빈 틈이 gap보다 짧으면 한 덩어리"""
    out, start, last = [], None, None
    for i, f in enumerate(filled):
        if not f:
            continue
        if start is None:
            start = i
        elif i - last > gap:
            out.append((start, last + 1))
            start = i
        last = i
    if start is not None:
        out.append((start, last + 1))
    return out

rows = runs([A.crop((0, y, W, y + 1)).getbbox() is not None for y in range(H)], 14)
rows = sorted(rows, key=lambda r: r[1] - r[0], reverse=True)[:4]
rows.sort()
ROWS = ['book', 'ink', 'pouch', 'ore']
assert len(rows) == 4, rows
for (y0, y1), name in zip(rows, ROWS):
    band = A.crop((0, y0, W, y1))
    cols = runs([band.crop((x, 0, x + 1, y1 - y0)).getbbox() is not None for x in range(W)], 30)
    cols = sorted(sorted(cols, key=lambda c: c[1] - c[0], reverse=True)[:3])
    assert len(cols) == 3, (name, cols)
    for k, (x0, x1) in enumerate(cols):
        box = A.crop((x0, y0, x1, y1)).getbbox()
        l, t, r, b = box
        pad = 3
        piece = src.crop((x0 + l - pad, y0 + t - pad, x0 + r + pad, y0 + b + pad))
        piece.save(os.path.join(out, f'{name}-{k + 1}.webp'), quality=90, method=6)
        print(name, k + 1, piece.size)
