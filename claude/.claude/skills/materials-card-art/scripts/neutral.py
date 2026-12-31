#!/usr/bin/env python3
"""중립 카드 (시즌 1 '별이 지는 밤') 그림 생성기: 중립 지형과 같은 선판화.

중립 = 선판화. 지형이 아닌 중립 카드도 평평한 색 면으로 밑그림을 그리고, terrain_engrave.py의
render_line(4.2px 가로선, 밝을수록 굵게, 어두운 바탕)을 그대로 불러 새긴다. 선판화의 상수는 건드리지 않는다.
지형은 동튼 새벽이고, 이 두 장은 별이 지는 밤이라 하늘 위쪽이 어둡다. 지평선의 새벽 띠는 남긴다.

사용: python3 neutral.py <출력 폴더> [base]   (base: 새기기 전 밑그림을 <ID>.svg로 쓴다. 확인용)
"""
import math
import os
import subprocess
import sys
import tempfile

from PIL import Image

import terrain_engrave as te

W, H = 300, 400
GOLD = '#ffe9b0'


def row(k):
    """k번째 가로선의 y (terrain_engrave가 색을 뽑는 높이). 작은 사물은 여기에 맞춰야 선에 걸린다."""
    return te.Y0 + 3 + 4.2 * k


def frame(cid, stops, body):
    sky = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>'
            f'<linearGradient id="{cid}-sky" x1="0" y1="0" x2="0" y2="1">{sky}</linearGradient></defs>\n'
            f'<rect width="{W}" height="{H}" fill="url(#{cid}-sky)"/>\n' + '\n'.join(body) + '\n</svg>\n')


def poly(pts, fill, extra=''):
    return '<path d="M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + f' Z" fill="{fill}"{extra}/>'


def glint(x, k, r, c):
    """별 하나: 가로선 한 줄에 걸리는 마름모. r이 크면 위아래 줄에도 짧게 걸려 반짝임이 된다."""
    y = row(k)
    return poly([(x - r, y), (x, y - r), (x + r, y), (x, y + r)], c)


def shooting_star():
    cid = 'shooting_star'
    b = []
    for x, k, r, c in [(40, 2, 3.2, '#c9c6e6'), (96, 5, 5.6, '#f3ecd2'), (170, 1, 3.0, '#b9b8dc'), (222, 4, 3.4, '#d8d3ea'),
                       (62, 11, 3.0, '#b9b8dc'), (128, 9, 3.4, '#d8d3ea'), (30, 19, 5.2, '#f3ecd2'), (196, 14, 3.0, '#c9c6e6'),
                       (262, 22, 3.4, '#d8d3ea'), (236, 31, 5.0, '#f3ecd2'), (44, 33, 3.0, '#c9c6e6'),
                       (190, 40, 3.2, '#d8d3ea'), (268, 44, 3.0, '#c9c6e6')]:
        b.append(glint(x, k, r, c))
    # 별똥별이 가는 방향 (오른쪽 위에서 왼쪽 아래로)
    hx, hy, tx, ty = 138.0, 198.0, 268.0, 50.0
    L = ((tx - hx) ** 2 + (ty - hy) ** 2) ** 0.5
    ux, uy = (tx - hx) / L, (ty - hy) / L
    nx, ny = -uy, ux

    def streak(x, y, n, layers):
        return [poly([(x + nx * w / 2, y + ny * w / 2), (x + ux * n * k, y + uy * n * k), (x - nx * w / 2, y - ny * w / 2)],
                     c, f' opacity="{o}"') for w, k, c, o in layers]

    # 멀리서 지는 작은 별 둘 (별이 지는 밤)
    for x, y, n in [(62, 112, 46), (222, 196, 38)]:
        b += streak(x, y, n, [(5, 1.0, '#d8d3ea', 0.9)])
    # 떨어질 자리: 산등성이 사이에서 번지는 빛 (계단식으로 밝아진다)
    gx, gy = 68, 281
    for rx, ry, o in [(94, 62, 0.15), (72, 47, 0.2), (52, 34, 0.3), (34, 22, 0.5)]:
        b.append(f'<ellipse cx="{gx}" cy="{gy}" rx="{rx}" ry="{ry}" fill="{GOLD}" opacity="{o}"/>')
    b.append(f'<ellipse cx="{gx}" cy="{gy}" rx="19" ry="12" fill="#fffbe8"/>')
    # 별똥별: 머리에서 오른쪽 위로 가늘어지는 꼬리
    b += streak(hx, hy, L, [(30, 1.0, '#f2c8a0', 0.4), (17, 0.88, '#ffdf9c', 0.85), (8, 0.64, '#fffbe8', 1)])
    for r, c, o in [(28, GOLD, 0.25), (19, GOLD, 0.5), (12.5, '#fff3cc', 1), (7, '#ffffff', 1)]:
        b.append(f'<circle cx="{hx}" cy="{hy}" r="{r}" fill="{c}" opacity="{o}"/>')
    # 땅: 먼 산등성이, 들판, 오른쪽 앞의 침엽수
    b.append('<path d="M0 276 C16 264 34 266 50 278 C62 284 78 284 92 278 C112 266 130 268 150 270 C186 272 204 286 236 278 C262 272 284 262 300 266 V400 H0 Z" fill="#6a6288"/>')
    b.append('<path d="M0 304 C60 290 130 300 190 306 C236 310 272 300 300 296 V400 H0 Z" fill="#8ba585"/>')
    b.append('<path d="M0 336 C80 322 170 340 300 326 V400 H0 Z" fill="#6c8c68"/>')
    b.append('<path d="M0 366 C90 356 200 374 300 360 V400 H0 Z" fill="#527250"/>')
    for x, base, h, w in [(206, 318, 78, 40), (238, 330, 104, 48), (268, 322, 70, 38)]:
        b.append(f'<path d="M{x - w / 2} {base} L{x} {base - h} L{x + w / 2} {base} Z" fill="#345a46"/>')
        b.append(f'<rect x="{x - 3}" y="{base}" width="6" height="14" fill="#4b3a28"/>')
    return frame(cid, [(0, '#3a426f'), (0.22, '#4b5585'), (0.42, '#7672a2'), (0.56, '#b48ea8'), (0.66, '#e3a892'), (0.74, '#f6d2a6')], b)


def star_shard():
    cid = 'star_shard'
    b = []
    for x, k, r, c in [(44, 3, 3.2, '#c9c6e6'), (238, 2, 5.0, '#f3ecd2'), (104, 7, 3.0, '#b9b8dc'), (262, 13, 3.0, '#c9c6e6'),
                       (36, 17, 4.8, '#f3ecd2'), (72, 28, 3.0, '#c9c6e6'), (250, 30, 3.2, '#d8d3ea')]:
        b.append(glint(x, k, r, c))
    # 조각 둘레에 번지는 빛
    for r, o in [(128, 0.1), (98, 0.12), (70, 0.16)]:
        b.append(f'<circle cx="160" cy="205" r="{r}" fill="{GOLD}" opacity="{o}"/>')
    # 땅: 오른쪽이 높은 먼 언덕(빛나는 면 뒤는 어둡게), 맨땅
    b.append('<path d="M0 252 C40 246 84 250 120 250 C160 250 196 214 236 212 C262 211 284 226 300 232 V400 H0 Z" fill="#6a6288"/>')
    b.append('<path d="M0 262 C70 254 200 262 300 254 V400 H0 Z" fill="#8f7d78"/>')
    b.append('<path d="M0 340 C80 330 190 350 300 336 V400 H0 Z" fill="#786866"/>')
    b.append('<path d="M0 372 C90 362 200 380 300 366 V400 H0 Z" fill="#615354"/>')
    # 구덩이: 빛이 번진 땅, 밝은 둔덕, 어두운 속, 조각 밑동의 불빛
    cx, cy = 150, 312
    b.append(f'<ellipse cx="{cx}" cy="{cy + 2}" rx="132" ry="36" fill="#a58c78"/>')

    def rim(deg, k=1.0):
        return cx + 100 * k * math.cos(math.radians(deg)), cy + 24 * k * math.sin(math.radians(deg))

    for a, k in [(203.5, 1.42), (162, 1.38), (123.5, 1.5), (61.5, 1.5), (20, 1.4), (-18.5, 1.42)]:  # 둔덕에서 튀어 나간 흙 자국
        b.append(poly([rim(a - 3.5), rim(a, k), rim(a + 3.5)], '#d2b08a'))
    b.append(f'<ellipse cx="{cx}" cy="{cy}" rx="100" ry="24" fill="#d2b08a"/>')
    b.append(f'<ellipse cx="{cx}" cy="{cy - 1}" rx="76" ry="15" fill="#3a2f36"/>')
    b.append(f'<ellipse cx="{cx}" cy="{cy}" rx="63" ry="11" fill="#f2b860"/>')
    b.append(f'<ellipse cx="{cx + 2}" cy="{cy + 1}" rx="38" ry="6" fill="#ffe6a8"/>')
    # 조각: 오른쪽으로 기운 긴 날과 왼쪽의 짧은 날. 가장자리는 길고 곧은 선, 오른쪽에 이 빠진 자리 하나.
    # 둘 다 위로 뾰족하고 밑동이 가장 넓다 (아래가 좁으면 배처럼, 가장자리가 둥글면 불꽃처럼 보인다).
    # 능선이 희고 바깥으로 갈수록 크림, 금, 호박색. 맨 왼쪽 면만 돌 껍질(밝은 보랏빛 회색)이다.
    # 껍질이 어둡거나 넓으면 선이 가늘어져 사물이 둘로 쪼개져 보이고, 전부 주황이면 모닥불처럼 보인다
    T, N1, N2, N3, R3, BR = (206, 94), (212, 146), (199, 160), (215, 180), (223, 248), (204, 305)
    BM, BL, L1, J, V1, S1 = (150, 316), (100, 305), (86, 270), (112, 172), (138, 208), (166, 162)
    P1, P2, Q, Vb = (184, 190), (166, 252), (122, 264), (144, 258)
    b.append(poly([T, S1, P1], '#ffeeb4'))
    b.append(poly([T, N1, N2, P1], '#fffdf0'))
    b.append(poly([S1, V1, Vb, P2, P1], '#f2c368'))
    b.append(poly([P1, N2, N3, R3], '#ffdf8a'))
    b.append(poly([P1, R3, BR, BM, P2], '#eea24a'))
    b.append(poly([J, V1, Vb, Q], '#d9a25a'))
    b.append(poly([J, L1, BL, BM, Q], '#8672a0'))
    b.append(poly([Q, Vb, P2, BM], '#b9824e'))
    b.append(poly([T, (181, 190), P2, (170, 252), (187, 191)], '#ffffff'))
    # 앞쪽 둔덕 (조각 밑동을 가린다)
    b.append(f'<path d="M{cx - 100} {cy} A100 24 0 0 0 {cx + 100} {cy} L{cx + 76} {cy - 1} A76 15 0 0 1 {cx - 76} {cy - 1} Z" fill="#d2b08a"/>')
    # 튄 돌
    for x, y, s in [(30, 330, 1.0), (252, 340, 1.1), (78, 362, 1.2), (206, 368, 1.0)]:
        b.append(poly([(x, y), (x + 9 * s, y - 9 * s), (x + 20 * s, y - 5 * s), (x + 17 * s, y + 4 * s), (x + 4 * s, y + 6 * s)], '#b89c84'))
    return frame(cid, [(0, '#3a426f'), (0.2, '#4d5686'), (0.38, '#77709c'), (0.5, '#a9869f'), (0.6, '#c99aa0'), (0.66, '#d8a898')], b)


CARDS = {'shooting_star': shooting_star, 'star_shard': star_shard}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    os.makedirs(out, exist_ok=True)
    if len(sys.argv) > 2 and sys.argv[2] == 'base':
        for cid, fn in CARDS.items():
            open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8').write(fn())
        print(f'{len(CARDS)}장 밑그림 → {out}')
        return
    with tempfile.TemporaryDirectory() as tmp:
        svg, png = os.path.join(tmp, 'svg'), os.path.join(tmp, 'png')
        os.makedirs(svg)
        for cid, fn in CARDS.items():
            open(os.path.join(svg, f'{cid}.svg'), 'w', encoding='utf-8').write(fn())
        subprocess.run(['node', os.path.join(te.HERE, 'rasterize.cjs'), svg, png, '2', ','.join(CARDS)], check=True)
        for cid in CARDS:
            im = Image.open(os.path.join(png, f'{cid}.png')).convert('RGB')
            with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
                f.write(te.svg(cid, te.render_line(cid, im)))
    print(f'{len(CARDS)}장 생성 (line) → {out}')


if __name__ == '__main__':
    main()
