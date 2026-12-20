# 첫 화면 왼쪽 쪽지 (2026-12-20 만든 사람이 준 그림, 투명 바탕): 의뢰 쪽지 둘(5:1)과 다음 등급 쪽지(3:1),
# 쪽지를 꽂는 놋쇠 압정과 놋쇠 집게. 투명한 가장자리를 잘라 내고, 오른쪽 물건과 같은 '톤 맞춤'을 한 뒤 줄여 저장한다
# (쪽지는 폭 640: 화면에서 250 안팎. 압정·집게는 긴 변 128: 화면에서 25 안팎. 휴대폰 3배 화면에도 넉넉하다). 글은 화면이 그 위에 얹는다.
# 같이 온 경험치 유리관 그림은 쓰지 않기로 했다 (만든 사람).
# 압정은 못처럼 (만든 사람: 머리는 훨씬 작게, 핀은 길게): 그림의 머리는 그대로 두고 짧은 원뿔 바늘을 떼어 낸 뒤,
# 머리 밑에서 길고 가는 몸통(끝 22%는 뾰족)을 같은 화풍(먹색 외곽선, 놋쇠 세 가지 빛)으로 새로 그린다. 화면에서 머리를 작게 보인다.
# 다음 등급 쪽지 오른쪽 위의 찻잔 자국은 지운다 (만든 사람: 뭔지 모르겠고 별로다): 종이 결을 어림한 배경보다 어두운 자국만 골라 메운다.
# 사용: python3 scripts/notes-cut.py  → assets/notes/src/<이름>.webp 를 읽어 assets/notes/<이름>.webp  (opencv-python-headless 필요)
import math
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw
from tone import tone


def unstain(src, box, diff=8):
    """box 안의 얼룩(둘레 종이보다 diff 넘게 어두운 자국)을 둘레 종이로 메운다. 외곽선과 그을린 가장자리는 그대로"""
    a = np.array(src)
    x0, y0, x1, y1 = box
    reg = a[y0:y1, x0:x1, :3].copy()
    dark = (reg.astype(np.float32).mean(2) < 130) | (a[y0:y1, x0:x1, 3] < 250)
    # 외곽선 자리는 둘레 빛(그을린 가장자리)으로 메워 둔다: 배경을 어림할 때 가장자리가 어두운 채로 남게
    clean = cv2.inpaint(np.ascontiguousarray(reg[..., ::-1]), dark.astype(np.uint8) * 255, 7, cv2.INPAINT_TELEA)[..., ::-1]
    bg = cv2.medianBlur(clean, 41).astype(np.float32).mean(2)
    mask = ((bg - clean.astype(np.float32).mean(2)) > diff) & ~dark
    mask = cv2.dilate(mask.astype(np.uint8) * 255, np.ones((5, 5), np.uint8))
    mask[dark] = 0
    fixed = cv2.inpaint(np.ascontiguousarray(clean[..., ::-1]), mask, 9, cv2.INPAINT_TELEA)[..., ::-1]
    reg[mask > 0] = fixed[mask > 0]
    a[y0:y1, x0:x1, :3] = reg
    return Image.fromarray(a)


def nail(src, shaft=1.4):
    """압정 그림 → 못처럼 긴 핀. shaft: 머리 테 밖으로 보이는 몸통 길이 (머리 폭에 대한 배수)"""
    a = np.array(src)
    m = (a[..., 3] > 100).astype(np.uint8)
    cnts, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnts, key=cv2.contourArea)[:, 0, :].astype(np.float32)
    cx, cy = c.mean(0)
    # 바늘 끝은 가운데에서 가장 먼 점, 그쪽이 바늘 방향. 그 방향 ±40°를 뺀 윤곽으로 머리 타원을 맞춘다
    far = c[np.argmax(((c - [cx, cy]) ** 2).sum(1))]
    d = (far - [cx, cy]) / np.linalg.norm(far - [cx, cy])
    ang = (np.arctan2(c[:, 1] - cy, c[:, 0] - cx) - math.atan2(d[1], d[0]) + np.pi) % (2 * np.pi) - np.pi
    (ex, ey), (w, h), rot = cv2.fitEllipse(c[np.abs(ang) > np.radians(40)])
    mask = np.zeros(m.shape, np.uint8)
    cv2.ellipse(mask, ((ex, ey), (w + 6, h + 6), rot), 255, -1)
    head = a.copy()
    head[..., 3] = (head[..., 3].astype(np.float32) * cv2.GaussianBlur(mask, (5, 5), 0) / 255).astype(np.uint8)
    hw = max(w, h)
    r = math.radians(rot)
    u = np.array([d @ [math.cos(r), math.sin(r)], d @ [-math.sin(r), math.cos(r)]]) / (np.array([w, h]) / 2)
    L = 1 / math.sqrt((u ** 2).sum()) + hw * shaft
    n = np.array([-d[1], d[0]])
    w0, ow, taper = hw * 0.085, hw * 0.018, 0.78

    def band(o0, o1, grow=0.0):
        # 몸통 폭의 o0..o1 띠 (−0.5 ~ 0.5). grow만큼 바깥으로 넓힌 것이 외곽선
        side = []
        for o in (o0, o1):
            line = []
            for t in np.linspace(0, 1, 40):
                k = 1 if t < taper else 1 - (t - taper) / (1 - taper)
                line.append(tuple(np.array([ex, ey]) + d * (L * t) + n * (o * w0 * 2 * k + math.copysign(grow, o) * max(k, 0.25))))
            side.append(line)
        return side[0] + side[1][::-1] + [tuple(np.array([ex, ey]) + d * (L + grow * 1.6))]

    size = (int(max(a.shape[1], ex + d[0] * L + 200)), int(max(a.shape[0], ey + d[1] * L + 200)))
    canvas = Image.new('RGBA', size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(canvas)
    dr.polygon(band(-0.5, 0.5, ow), fill=(46, 28, 8, 255))
    dr.polygon(band(-0.5, 0.5), fill=(176, 128, 48, 255))
    dr.polygon(band(0.18, 0.5), fill=(118, 82, 28, 255))
    dr.polygon(band(-0.32, -0.12), fill=(240, 206, 122, 255))
    canvas.alpha_composite(Image.fromarray(head))
    return canvas.crop(canvas.getbbox())


here = os.path.dirname(os.path.abspath(__file__))
base = os.path.join(here, '..', 'assets', 'notes')
for name, long in [('slip1', 640), ('slip2', 640), ('rank', 640), ('pin', 128), ('clip', 128)]:
    src = Image.open(os.path.join(base, 'src', f'{name}.webp')).convert('RGBA')
    if name == 'pin':
        src = nail(src)
    if name == 'rank':
        src = unstain(src, (1200, 10, 1510, 230))
    l, t, r, b = src.getchannel('A').point(lambda a: 255 if a > 6 else 0).getbbox()
    piece = tone(src.crop((l, t, r, b)))
    k = long / max(piece.size)
    piece = piece.resize((round(piece.size[0] * k), round(piece.size[1] * k)), Image.LANCZOS)
    piece.save(os.path.join(base, f'{name}.webp'), quality=88, method=6)
    print(name, piece.size, os.path.getsize(os.path.join(base, f'{name}.webp')))
