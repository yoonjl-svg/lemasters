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

def silver_icon(full):
    """은화 아이콘 (2026-12-20 만든 사람: 재료 상점 아이콘을 고쳐 정수와 같은 톤으로): 주머니 옆 은화 두 닢만 떼어 낸다.
    줄이기 전 원본 크기에서 은빛(채도 낮은) 면·테·옆면으로 동전 모양을 잡아 빈틈을 메우고, 굵은 외곽선 두께만큼 넓힌 뒤
    그 안은 원래 그림을 그대로 살린다. 갈색 주머니만 뺀다 (만든 사람: 군데군데 비거나 흐릿하거나 위쪽이 잘렸다) → 128×128"""
    import numpy as np, cv2
    w, h = full.size
    c = full.crop((round(w * 0.55), round(h * 0.66), w, h))
    a = np.array(c).astype(np.float32)
    rgb, al = a[..., :3] / 255, a[..., 3]
    mx, mn = rgb.max(2), rgb.min(2)
    sat, lum = (mx - mn) / (mx + 1e-6), rgb.mean(2)
    silver = ((sat < 0.25) & (lum > 0.25) & (al > 40)).astype(np.uint8)
    # 면 안의 검은 테 줄과 테·옆면 사이를 메워 동전 모양 하나로
    body = cv2.morphologyEx(silver, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    inv = (1 - body).astype(np.uint8)
    n, lab = cv2.connectedComponents(inv, connectivity=4)
    edge = set(lab[0, :]) | set(lab[-1, :]) | set(lab[:, 0]) | set(lab[:, -1])
    for i in range(1, n):
        if i not in edge:
            body[lab == i] = 1
    # 굵은 외곽선 두께만큼 넓힌다 (원본 크기에서 7px: 더 넓히면 주머니 외곽선 꼬투리가 붙는다). 동전 안(면의 검은 테 줄 포함)은 모두 살리고,
    # 넓힌 띠에서만 갈색 주머니(어두운 그늘 포함)를 뺀다. 동전 외곽선은 아주 어둡다
    ring = cv2.dilate(body, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))) & (1 - body)
    brown = (sat > 0.35) & (lum > 0.14)
    mask = ((body > 0) | ((ring > 0) & ~brown)) & (al > 0)
    # 떨어져 남은 부스러기는 버린다 (가장 큰 덩어리만)
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
    if n > 1:
        mask = lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    # 뺀 자리 경계를 살짝 부드럽게
    soft = cv2.GaussianBlur(mask.astype(np.float32), (3, 3), 0)
    a[..., 3] = al * soft
    coins = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    coins = coins.crop(coins.getbbox())
    s_ = max(coins.size) + 6
    sq = Image.new('RGBA', (s_, s_), (0, 0, 0, 0))
    sq.alpha_composite(coins, ((s_ - coins.width) // 2, (s_ - coins.height) // 2))
    return tone(sq.resize((128, 128), Image.LANCZOS))


def essence_icon(full):
    """정수 아이콘 (2026-12-20 만든 사람: 연금술 가속기의 보석 덩어리를 정수 아이콘으로, 검토 뒤 안 C).
    줄이기 전 원본 크기(484×521)에서 결정과 바위 윗부분만 남기고, 아래는 둥근 타원으로 잘라 자른 자리에 원래 외곽선 색으로 선을 덧그린다
    (예전 64px 판은 흐리고, 아래가 외곽선 없이 사라지고, 옆이 곧게 잘리고, 결정 끝이 위에 닿았다) → 128×128, 둘레 6% 여백"""
    import numpy as np, cv2
    a = np.array(full).astype(np.float32)
    al = a[..., 3]
    H, W = al.shape
    ink = np.array([19.0, 8.0, 11.0])
    # 떨어진 조약돌 · 부스러기는 버리고 큰 덩어리만
    m = (al > 100).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    main = lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    main = cv2.dilate(main.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    # 위쪽 결정은 그대로, 아래 바위는 둥근 받침 모양(타원)으로
    E = np.zeros((H, W), np.uint8)
    cv2.ellipse(E, ((round(W * 0.496), round(H * 0.633)), (round(W * 0.826), round(H * 0.326)), 0), 1, -1)
    E[: round(H * 0.514), :] = 1
    mask = (E > 0) & (al > 0) & main
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
    mask = lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    cut = (al > 0) & ~mask
    outline = (cv2.dilate(cut.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))) > 0) & mask
    a[..., 3] = np.where(mask, al, 0)
    a[..., :3][outline] = ink
    img = Image.fromarray(a.astype(np.uint8))
    img = img.crop(img.getbbox())
    s_ = round(max(img.size) * 1.12)
    sq = Image.new('RGBA', (s_, s_), (0, 0, 0, 0))
    sq.alpha_composite(img, ((s_ - img.width) // 2, (s_ - img.height) // 2))
    return tone(sq.resize((128, 128), Image.LANCZOS))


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
    full = piece
    k = 240 / max(piece.size)
    if k < 1:
        piece = piece.resize((round(piece.width * k), round(piece.height * k)), Image.LANCZOS)
    toned = tone(piece)
    toned.save(os.path.join(out, f'{name}.webp'), quality=90, method=6)
    print(name, piece.size)
    if name == 'pouch':
        silver_icon(full).save(os.path.join(out, 'silver.webp'), quality=92, method=6)
        print('silver', (128, 128))
    if name == 'ore':
        essence_icon(full).save(os.path.join(out, 'essence.webp'), quality=92, method=6)
        print('essence', (128, 128))
