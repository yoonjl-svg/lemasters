#!/usr/bin/env python3
"""중립 지형 카드 그림 생성기 (시안): 등고선 지도.

네 세력이 모두 '최소 단위를 이어 붙여 짓는다'(유리 조각·배선·강판·런너 부품)는 원칙을 따르게 되면서,
지금의 밝은 판화풍 풍경(terrain.py)만 혼자 동떨어졌다. 지형은 세력이 아니라 양쪽이 함께 쓰는 땅이므로
'지도'로 그린다. 최소 단위는 일정한 높이 간격의 등고선 한 줄이다.

- 바탕: 어두운 청회색 지도 (밤의 작전 지도). 세력 카드보다 한 단계 조용하다.
- 단위: 시드로 만든 높이 지형에서 일정 간격으로 뽑은 등고선. 다섯 줄마다 굵은 계곡선.
- 땅의 성격은 지도 기호로: 물(평행한 물결선과 짙은 물빛), 숲(일정한 격자에 놓인 나무 기호),
  모래(촘촘한 사구 등고선과 점), 폐허(무너진 건물 윤곽), 공터(측량 격자와 깃발 핀).
- 틀: 지도 테두리 두 줄과 가장자리 눈금(경위선 눈금). 글자·숫자 없음.
- 색: 지형마다 지도색 하나(초록·물빛·모래·돌·흙)와 공통 등고선 색. 세력의 효과 계열 색은 쓰지 않는다.

사용: python3 terrain_map.py <출력 폴더>
"""
import math
import os
import random
import sys

W, H = 300, 400
X0, Y0, X1, Y1 = 18, 18, 282, 382
GROUND = '#151a1f'
LINE = '#cfc7ad'


def gauss(x, y, cx, cy, sx, sy, a):
    return a * math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))


def contours(f, levels, step=4):
    """마칭 스퀘어: 높이 함수 f의 등고선을 선분 목록으로."""
    xs = list(range(X0, X1 + 1, step))
    ys = list(range(Y0, Y1 + 1, step))
    grid = [[f(x, y) for x in xs] for y in ys]
    out = {lv: [] for lv in levels}
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            x, y = xs[i], ys[j]
            for lv in levels:
                pts = []
                for (p, q, (px, py), (qx, qy)) in ((a, b, (x, y), (x + step, y)), (b, c, (x + step, y), (x + step, y + step)),
                                                    (c, d, (x + step, y + step), (x, y + step)), (d, a, (x, y + step), (x, y))):
                    if (p - lv) * (q - lv) < 0:
                        t = (lv - p) / (q - p)
                        pts.append((px + (qx - px) * t, py + (qy - py) * t))
                if len(pts) == 2:
                    out[lv].append(pts)
                elif len(pts) == 4:
                    out[lv] += [pts[:2], pts[2:]]
    return out


def segs_path(segs):
    return ' '.join(f'M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}' for a, b in segs)


class Map:
    def __init__(self, cid, seed, tint):
        self.cid = cid
        self.rnd = random.Random(seed)
        self.tint = tint
        self.parts = []

    def add(self, s):
        self.parts.append(s)

    def relief(self, f, lo, hi, n, index=5, op=0.5):
        levels = [lo + (hi - lo) * k / n for k in range(1, n)]
        cs = contours(f, levels)
        for k, lv in enumerate(levels):
            thick = (k + 1) % index == 0
            self.add(f'<path d="{segs_path(cs[lv])}" fill="none" stroke="{LINE}" stroke-opacity="{op * (1.5 if thick else 1):.2f}" '
                     f'stroke-width="{1.4 if thick else 0.8}" stroke-linecap="round"/>')

    def svg(self):
        c = self.cid
        ticks = ''.join(f'M{x} {Y0} v-5 M{x} {Y1} v5 ' for x in range(X0 + 22, X1, 22)) + \
                ''.join(f'M{X0} {y} h-5 M{X1} {y} h5 ' for y in range(Y0 + 22, Y1, 22))
        cross = ''.join(f'M{x - 4} {y} h8 M{x} {y - 4} v8 ' for x in (X0 + 66, X0 + 198) for y in (Y0 + 110, Y0 + 242))
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>'
                f'<clipPath id="{c}-map"><rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}"/></clipPath>'
                f'<radialGradient id="{c}-v" cx="50%" cy="45%" r="70%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/>'
                f'<stop offset="1" stop-color="#000" stop-opacity="0.4"/></radialGradient></defs>'
                f'<rect width="{W}" height="{H}" fill="#0c0f12"/>'
                f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="{GROUND}"/>'
                f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="{self.tint}" fill-opacity="0.12"/>'
                f'<g clip-path="url(#{c}-map)">{"".join(self.parts)}'
                f'<path d="{cross}" stroke="{LINE}" stroke-opacity="0.25" stroke-width="0.8"/>'
                f'<rect width="{W}" height="{H}" fill="url(#{c}-v)"/></g>'
                f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="none" stroke="{LINE}" stroke-opacity="0.55" stroke-width="1.2"/>'
                f'<rect x="{X0 - 7}" y="{Y0 - 7}" width="{X1 - X0 + 14}" height="{Y1 - Y0 + 14}" fill="none" stroke="{LINE}" stroke-opacity="0.3" stroke-width="0.8"/>'
                f'<path d="{ticks}" stroke="{LINE}" stroke-opacity="0.45" stroke-width="0.8"/></svg>\n')


# ---- 지형 여섯 ----

def hill(m):
    """언덕: 동심원처럼 겹친 등고선 두 봉우리. 꼭대기에 삼각점."""
    f = lambda x, y: gauss(x, y, 130, 190, 90, 80, 1.0) + gauss(x, y, 210, 270, 60, 55, 0.6) + 0.04 * math.sin(x / 23 + y / 31)
    m.relief(f, 0.0, 1.05, 22)
    m.add(f'<path d="M130 182 l7 12 h-14 Z" fill="{m.tint}" stroke="{LINE}" stroke-width="0.8"/><circle cx="130" cy="190" r="1.6" fill="{LINE}"/>')


def riverside(m):
    """강가: 가운데로 흐르는 강(짙은 물빛과 평행한 물결선), 양쪽 둑의 등고선, 둑의 갈대 기호."""
    path = lambda y: 150 + 34 * math.sin(y / 70) + 10 * math.sin(y / 23)
    f = lambda x, y: min(1.0, abs(x - path(y)) / 120) + 0.05 * math.sin(x / 19 + y / 27)
    m.relief(f, 0.0, 1.0, 16)
    left = [(path(y) - 26 - 6 * math.sin(y / 40), y) for y in range(10, 395, 6)]
    right = [(path(y) + 26 + 6 * math.cos(y / 45), y) for y in range(394, 9, -6)]
    m.add(f'<path d="M{" L".join(f"{x:.1f} {y:.1f}" for x, y in left + right)} Z" fill="#1f4458" stroke="#7fb2c9" stroke-opacity="0.8" stroke-width="1.2"/>')
    for off in (-14, -5, 4, 13):
        pts = [(path(y) + off + 2 * math.sin(y / 9 + off), y) for y in range(10, 395, 6)]
        m.add(f'<path d="M{" L".join(f"{x:.1f} {y:.1f}" for x, y in pts)}" fill="none" stroke="#7fb2c9" stroke-opacity="0.45" stroke-width="0.8" stroke-dasharray="10 6"/>')
    for y in range(40, 380, 30):  # 갈대 기호 (둑을 따라 같은 간격)
        for x in (path(y) - 40, path(y) + 40):
            m.add(f'<path d="M{x - 4:.1f} {y + 4} L{x - 4:.1f} {y - 3} M{x:.1f} {y + 4} L{x:.1f} {y - 6} M{x + 4:.1f} {y + 4} L{x + 4:.1f} {y - 3}" '
                  f'stroke="{m.tint}" stroke-width="1.1" stroke-linecap="round"/>')


def forest(m):
    """숲: 완만한 등고선 위에 일정한 격자로 놓인 나무 기호. 숲 경계는 점선."""
    f = lambda x, y: gauss(x, y, 170, 160, 140, 120, 0.8) + 0.05 * math.sin(x / 17) * math.cos(y / 23)
    m.relief(f, 0.0, 0.9, 12, op=0.35)
    edge = lambda x, y: (x - 150) ** 2 / 118 ** 2 + (y - 205) ** 2 / 150 ** 2 < 1 + 0.08 * math.sin(x / 13 + y / 17)
    for j, y in enumerate(range(44, 372, 16)):
        for x in range(36 + (8 if j % 2 else 0), 270, 16):
            if edge(x, y):
                m.add(f'<circle cx="{x}" cy="{y}" r="4.2" fill="none" stroke="{m.tint}" stroke-width="1.3"/>'
                      f'<path d="M{x} {y + 4} v4" stroke="{m.tint}" stroke-width="1.1"/>')
    pts = []
    for k in range(73):
        a = 2 * math.pi * k / 72
        r = 1 + 0.04 * math.sin(a * 7)
        pts.append((150 + 126 * r * math.cos(a), 205 + 158 * r * math.sin(a)))
    m.add(f'<path d="M{" L".join(f"{x:.1f} {y:.1f}" for x, y in pts)}" fill="none" stroke="{m.tint}" stroke-opacity="0.8" stroke-width="1" stroke-dasharray="3 4"/>')


def sandbank(m):
    """모래밭: 바람에 깎인 사구가 촘촘한 등고선으로 늘어서고, 고른 점이 모래를 나타낸다."""
    f = lambda x, y: 0.5 + 0.35 * math.sin(y / 26 + 0.8 * math.sin(x / 50)) + 0.15 * math.sin(x / 31 + y / 47)
    m.relief(f, 0.0, 1.0, 14, op=0.45)
    rnd = m.rnd
    dots = ''.join(f'<circle cx="{x + rnd.uniform(-1.5, 1.5):.1f}" cy="{y + rnd.uniform(-1.5, 1.5):.1f}" r="0.9"/>'
                   for y in range(24, 380, 9) for x in range(24 + (4 if (y // 9) % 2 else 0), 280, 9))
    m.add(f'<g fill="{m.tint}" fill-opacity="0.55">{dots}</g>')


def ruins(m):
    """폐허: 평평한 땅의 낮은 등고선 위에 무너진 건물 윤곽(끊긴 벽선)과 흩어진 돌."""
    f = lambda x, y: 0.3 + 0.25 * math.sin(x / 41 + y / 59) + gauss(x, y, 220, 120, 60, 50, 0.3)
    m.relief(f, 0.0, 1.0, 12, op=0.3)
    rnd = m.rnd
    for (x, y, w, h) in ((60, 110, 70, 56), (150, 150, 90, 64), (80, 230, 60, 80), (170, 260, 74, 52)):
        d = ''
        for (ax, ay, bx, by) in ((x, y, x + w, y), (x + w, y, x + w, y + h), (x + w, y + h, x, y + h), (x, y + h, x, y)):
            L = math.hypot(bx - ax, by - ay)
            t = 0.0
            while t < 1:
                t2 = min(1, t + rnd.uniform(0.2, 0.45))
                if rnd.random() < 0.72:
                    d += f'M{ax + (bx - ax) * t:.1f} {ay + (by - ay) * t:.1f} L{ax + (bx - ax) * t2:.1f} {ay + (by - ay) * t2:.1f} '
                t = t2 + rnd.uniform(0.04, 0.12)
        m.add(f'<path d="{d}" stroke="{m.tint}" stroke-width="3" stroke-linecap="square"/>')
    for _ in range(26):
        x, y, r = rnd.uniform(40, 260), rnd.uniform(60, 350), rnd.uniform(2, 4)
        m.add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{r * 1.6:.1f}" height="{r:.1f}" fill="{m.tint}" fill-opacity="0.7" transform="rotate({rnd.uniform(-30, 30):.0f} {x:.1f} {y:.1f})"/>')


def vacant_lot(m):
    """공터: 평평한 땅에 고른 측량 격자, 점선으로 그은 필지 경계, 붉은 깃발 핀 하나."""
    f = lambda x, y: 0.4 + 0.08 * math.sin(x / 37) + 0.08 * math.cos(y / 43)
    m.relief(f, 0.2, 0.6, 6, op=0.3)
    grid = ''.join(f'M{x} 18 V382 ' for x in range(40, 282, 22)) + ''.join(f'M18 {y} H282 ' for y in range(40, 382, 22))
    m.add(f'<path d="{grid}" stroke="{m.tint}" stroke-opacity="0.35" stroke-width="0.8"/>')
    m.add(f'<path d="M62 106 H238 V304 H62 Z" fill="{m.tint}" fill-opacity="0.08" stroke="{m.tint}" stroke-width="1.6" stroke-dasharray="8 5"/>')
    m.add('<path d="M150 210 V158" stroke="#cfc7ad" stroke-width="2"/><path d="M150 158 L176 168 L150 178 Z" fill="#c8553d"/>'
          '<circle cx="150" cy="212" r="4" fill="none" stroke="#c8553d" stroke-width="1.6"/>')


CARDS = {  # 카드 ID: (함수, 시드, 지도색)
    'vacant_lot': (vacant_lot, 51, '#a39a84'),
    'hill': (hill, 52, '#8fb07a'),
    'riverside': (riverside, 53, '#7fb2c9'),
    'forest': (forest, 54, '#79a777'),
    'sandbank': (sandbank, 55, '#d0ad6c'),
    'ruins': (ruins, 56, '#b3a898'),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, tint) in CARDS.items():
        m = Map(cid, seed, tint)
        fn(m)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(m.svg())
    print(f'{len(CARDS)}장 생성 → {out}')


if __name__ == '__main__':
    main()
