#!/usr/bin/env python3
"""중립 카드 (시즌 1 '별이 지는 밤') 그림 생성기: 중립 지형과 같은 가로선 선판화.

중립 = 선판화. 지형이 아닌 중립 카드도 평평한 색 면으로 밑그림을 그리고 가로선으로 새긴다 (밝을수록 굵게, 어두운 바탕).
지형은 동튼 새벽이고, 이 두 장은 별이 지는 밤이라 하늘 위쪽이 어둡다. 지평선의 새벽 띠는 남긴다.

단계 (만든 사람: "선판화는 괜찮지만 너무 재현적이다. 선을 더 굵게 해서 추상화"):
  a  4.2px 선, 자세한 밑그림. 지형과 같은 굵기 (terrain_engrave.render_line 그대로). 첫 판, 기각
  b  8.4px 선, 큰 색 면 몇 개만 남긴 밑그림
  c  12.6px 선, 같은 밑그림. 막대 무늬가 먼저 보이고 장면이 그다음에 보인다. 작은 카드에서도 선이 보인다
등록된 단계는 LEVEL (바꾸려면 이 상수만 고치고 다시 생성). 선 굵기는 간격에 비례해 키운다 (지형의 굵기 규칙 × 간격/4.2).
terrain_engrave.py는 고치지 않는다: 굵은 선은 이 파일의 render_bars가 새긴다.

사용: python3 neutral.py <출력 폴더> [a|b|c] [base]
  단계를 안 주면 LEVEL. base를 붙이면 새기기 전 밑그림을 <ID>.svg로 쓴다 (확인용).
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
# 2026-12-31 밤 만든 사람: '선판화 굵기는 a와 b의 중간으로 하고 일러 자체는 원안 a가 더 나음.'
# → 원안(a)의 밑그림을 그대로 두고 선만 굵게: 'ab' 6.3px (a 4.2px와 b 8.4px의 가운데. 만든 사람이 확인: 'a와 b의 사이인 6.3px').
#   'a2' 8.4px는 원안에 b의 굵기를 준 것 (처음에 '중간'을 잘못 읽어 넣었던 값, 후보로만 남긴다). 굵은 띠용으로 줄인 밑그림(b · c)도 후보로 남긴다
LEVEL = 'ab'  # 등록된 단계 (assets/cards에 들어가는 것)
FINE = ('a', 'ab', 'a2')  # 원안의 밑그림을 쓰는 단계
STEPS = {'a': 4.2, 'ab': 6.3, 'a2': 8.4, 'b': 8.4, 'c': 12.6}  # 가로선 간격


def row(k):
    """a 단계에서 k번째 가로선의 y (terrain_engrave가 색을 뽑는 높이). 작은 사물은 여기에 맞춰야 선에 걸린다."""
    return te.Y0 + 3 + 4.2 * k


def frame(cid, stops, body):
    sky = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>'
            f'<linearGradient id="{cid}-sky" x1="0" y1="0" x2="0" y2="1">{sky}</linearGradient></defs>\n'
            f'<rect width="{W}" height="{H}" fill="url(#{cid}-sky)"/>\n' + '\n'.join(body) + '\n</svg>\n')


def poly(pts, fill, extra=''):
    return '<path d="M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + f' Z" fill="{fill}"{extra}/>'


def glint(x, k, r, c):
    """a 단계의 별 하나: 가로선 한 줄에 걸리는 마름모. r이 크면 위아래 줄에도 짧게 걸려 반짝임이 된다."""
    y = row(k)
    return poly([(x - r, y), (x, y - r), (x + r, y), (x, y + r)], c)


def rows(step):
    """굵은 선(b, c 단계)의 y들. 창 안에 위아래 여백을 같게 두고 고르게 놓는다."""
    n = int((te.Y1 - te.Y0) // step)
    top = te.Y0 + ((te.Y1 - te.Y0) - n * step) / 2 + step / 2
    return [top + step * i for i in range(n)]


def dash(x, y, step, c, ys):
    """별 하나: 가장 가까운 선 위에 놓은 짧은 막대."""
    y = min(ys, key=lambda v: abs(v - y))
    return f'<rect x="{x - step * 0.7:.1f}" y="{y - step * 0.3:.1f}" width="{step * 1.4:.1f}" height="{step * 0.6:.1f}" fill="{c}"/>'


def render_bars(im, step):
    """굵은 가로선으로 새긴다. 규칙은 지형의 render_line과 같고 (밝을수록 굵게) 간격과 굵기만 step/4.2배.
    같은 색은 한 막대로 잇고, 가장자리의 한 점짜리 부스러기(안티에일리어싱)는 이웃 막대에 붙인다."""
    k = step / 4.2
    out = []
    for y in rows(step):
        runs = []
        x = te.X0 + 3
        while x < te.X1 - 2:
            c = te.sample(im, x, y)
            if runs and max(abs(p - q) for p, q in zip(c, runs[-1][2])) <= 12:
                runs[-1][1] = x
            else:
                runs.append([x, x, c])
            x += 2
        clean = []
        for r in runs:
            if clean and r[0] == r[1]:  # 한 점짜리는 앞 막대에 붙인다
                clean[-1][1] = r[1]
            elif len(clean) == 1 and clean[0][0] == clean[0][1]:  # 줄 맨 앞의 한 점짜리는 다음 막대에 붙인다
                clean[0] = [clean[0][0], r[1], r[2]]
            else:
                clean.append(list(r))
        for a, b, c in clean:
            w = round(k * (0.7 + 2.9 * te.lum(c) ** 1.2) * 4) / 4
            out.append(f'<path d="M{a - 1:.0f} {y:.1f} H{b + 1:.0f}" stroke="{te.hexc(c)}" stroke-width="{w}"/>')
    return '<g stroke-linecap="butt">' + ''.join(out) + '</g>'


NIGHT = [(0, '#4a5486'), (0.2, '#5f6498'), (0.38, '#8a7fae'), (0.52, '#c095ac')]  # b, c 단계의 하늘 위쪽 (선이 굵어 a보다 한 단계 밝게)


def shooting_star_bold(step):
    """b, c 단계: 큰 면만. 대각선 별똥별 하나(금빛 몸, 흰 속), 떨어질 자리의 빛, 산등성이, 들판, 별 셋."""
    cid = 'shooting_star'
    ys = rows(step)
    b = [dash(x, y, step, '#e6e0f0', ys) for x, y in [(58, 62), (112, 122), (40, 186)]]
    hx, hy, tx, ty = 150.0, 200.0, 272.0, 46.0
    L = ((tx - hx) ** 2 + (ty - hy) ** 2) ** 0.5
    ux, uy = (tx - hx) / L, (ty - hy) / L
    nx, ny = -uy, ux
    # 떨어질 자리: 별똥별이 가는 길 끝, 지평선 위의 둥근 빛
    gx = hx + ux * (296 - hy) / uy
    b.append(f'<circle cx="{gx:.1f}" cy="296" r="48" fill="#f7cf7e"/>')
    b.append(f'<circle cx="{gx:.1f}" cy="296" r="27" fill="#fffdf0"/>')
    # 별똥별: 꼬리는 끝까지 굵기가 남는 사다리꼴 (세모로 가늘어지면 끝이 점으로 흩어진다)
    for w0, w1, k, c in [(60, 9, 1.0, '#f7cf7e'), (26, 5, 0.78, '#fffdf0')]:
        ex, ey = hx + ux * L * k, hy + uy * L * k
        b.append(poly([(hx + nx * w0 / 2, hy + ny * w0 / 2), (ex + nx * w1 / 2, ey + ny * w1 / 2),
                       (ex - nx * w1 / 2, ey - ny * w1 / 2), (hx - nx * w0 / 2, hy - ny * w0 / 2)], c))
    b.append(f'<circle cx="{hx}" cy="{hy}" r="35" fill="#f7cf7e"/>')
    b.append(f'<circle cx="{hx}" cy="{hy}" r="19" fill="#fffdf0"/>')
    # 땅: 곧은 지평선에 낮은 언덕 하나, 들판 하나
    b.append('<path d="M0 296 H150 C190 296 200 278 240 278 H300 V400 H0 Z" fill="#6a6288"/>')
    b.append('<path d="M0 322 H300 V400 H0 Z" fill="#86a07e"/>')
    return frame(cid, NIGHT + [(0.64, '#e3a892'), (0.74, '#f4cc9f')], b)


def star_shard_bold(step):
    """b, c 단계: 큰 면만. 땅에 박힌 각기둥 조각 하나: 세로 면 셋(그늘진 짙은 호박, 크림, 금)과 한쪽으로 치우친 흰 끝 면.
    그늘 면은 선이 가늘어 입체로 보인다 (보랏빛으로 하면 하늘에 묻힌다). 금빛 면의 위는 부러져 이가 하나 솟았다.
    둘레의 빛 두 겹, 구덩이의 빛. 별똥별(/)과 헷갈리지 않게 왼쪽(\\)으로 기운다.
    몸통은 기둥처럼 두 옆이 거의 나란하고 면의 경계는 세로다: 위로 좁아지는 세모나 가로로 나눈 면은 돛단배·산으로 보인다."""
    cid = 'star_shard'
    b = []
    for r, o in [(124, 0.12), (88, 0.16)]:
        b.append(f'<circle cx="146" cy="204" r="{r}" fill="{GOLD}" opacity="{o}"/>')
    b.append('<path d="M0 268 H300 V400 H0 Z" fill="#978680"/>')
    b.append('<ellipse cx="164" cy="322" rx="106" ry="22" fill="#d2b08a"/>')
    b.append('<ellipse cx="164" cy="322" rx="78" ry="13" fill="#ffe2a0"/>')
    A0, A1, CR, T = (96, 322), (76, 162), (92, 133), (100, 94)        # 왼쪽 좁은 면의 바깥 모서리, 끝
    C0, C1, G2 = (132, 326), (193, 322), (153, 142)                    # 가운데 면의 밑, 가운데 면과 금빛 면의 경계 위
    N, S2, G1, G0 = (162, 178), (186, 140), (208, 170), (234, 312)     # 골, 솟은 이, 금빛 면의 바깥 모서리
    b.append(poly([A0, A1, CR, C0], '#c8722f'))
    b.append(poly([C0, CR, G2, C1], '#ffecb0'))
    b.append(poly([CR, T, G2], '#fffdf0'))
    b.append(poly([C1, G2, N, S2, G1, G0], '#f0bb58'))
    return frame(cid, NIGHT + [(0.6, '#c99aa0'), (0.66, '#d8a898')], b)


def shooting_star():
    """a 단계 (자세한 밑그림)."""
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
    """a 단계 (자세한 밑그림)."""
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


CARDS = {'shooting_star': (shooting_star, shooting_star_bold), 'star_shard': (star_shard, star_shard_bold)}


def base(cid, level):
    fine, bold = CARDS[cid]
    return fine() if level in FINE else bold(STEPS[level])


def main():
    args = sys.argv[1:]
    out = args[0] if args else 'assets/cards'
    level = next((a for a in args[1:] if a in STEPS), LEVEL)
    os.makedirs(out, exist_ok=True)
    if 'base' in args[1:]:
        for cid in CARDS:
            open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8').write(base(cid, level))
        print(f'{len(CARDS)}장 밑그림 ({level}) → {out}')
        return
    with tempfile.TemporaryDirectory() as tmp:
        svg, png = os.path.join(tmp, 'svg'), os.path.join(tmp, 'png')
        os.makedirs(svg)
        for cid in CARDS:
            open(os.path.join(svg, f'{cid}.svg'), 'w', encoding='utf-8').write(base(cid, level))
        subprocess.run(['node', os.path.join(te.HERE, 'rasterize.cjs'), svg, png, '2', ','.join(CARDS)], check=True)
        for cid in CARDS:
            im = Image.open(os.path.join(png, f'{cid}.png')).convert('RGB')
            body = te.render_line(cid, im) if level == 'a' else render_bars(im, STEPS[level])
            with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
                f.write(te.svg(cid, body))
    print(f'{len(CARDS)}장 생성 (line {level}, {STEPS[level]}px) → {out}')


if __name__ == '__main__':
    main()
