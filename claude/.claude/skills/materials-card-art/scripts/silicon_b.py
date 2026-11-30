#!/usr/bin/env python3
"""실리콘 세력 카드 그림 생성기 B안 (시안): 화면 속 픽셀 그림.

실리콘 칩이 만들어 내는 것은 결국 화면의 픽셀이다.
- 틀: 조용한 기기 화면 베젤(둥근 모서리, 작은 전원 LED). 화면에는 옅은 주사선.
- 그림: 42 x 58 칸의 큰 픽셀. 한정된 16색. 부품마다 위는 밝게, 아래는 어둡게 자동 음영.
- 윤곽: 주제 전체에 1픽셀 짙은 윤곽선을 자동으로 두른다. 배경에는 윤곽이 없다.
- 배경: 디더링(점 섞기)으로 단계를 나눈 하늘, 별 픽셀, 바닥 띠.
- 서명: 빛나는 청록 픽셀(눈, 신호)과 디더링.

사용: python3 silicon_b.py <출력 폴더> [screen|chip]
  chip = 혼합안: 같은 픽셀 그림을 A안의 칩 틀(아주 얇게) 안에 넣는다.
"""
import os
import random
import sys

W, H = 300, 400
P = 6                      # 픽셀 한 칸 크기
COLS, ROWS = 42, 58        # 화면 칸 수
OX, OY = 24, 26            # 화면 왼쪽 위

C = {
    'void': '#0b0e1a', 'ink': '#151a2e', 'navy': '#1f2a4d', 'indigo': '#2f3f78', 'violet': '#5a3d8f',
    'plum': '#3b2760', 'blue': '#3f6fd1', 'cyan': '#39e6ff', 'mint': '#7dffd0', 'lime': '#9dff5a',
    'yellow': '#ffd34d', 'orange': '#ff8a3d', 'red': '#ff4f5e', 'magenta': '#ff4fd8', 'white': '#f4f8ff',
    'grey': '#a3b0cc', 'steel': '#5d6c94', 'teal': '#1f5f6b',
}

BAYER = [[0, 2], [3, 1]]


class Screen:
    def __init__(self, cid, seed):
        self.cid = cid
        self.rnd = random.Random(seed)
        self.bg = {}
        self.sub = {}
        self.glows = []

    # ── 배경 ──
    def sky(self, bands, ground=None, ground_row=46, stars=18):
        """bands: 위에서 아래로 색 이름 목록. 띠 사이는 디더링으로 섞는다."""
        n = len(bands)
        for y in range(ROWS):
            t = y / (ground_row if ground else ROWS) * (n - 1)
            i = min(int(t), n - 2)
            frac = t - i
            for x in range(COLS):
                th = (BAYER[y % 2][x % 2] + 0.5) / 4
                self.bg[(x, y)] = C[bands[i + 1] if frac > th else bands[i]]
        for _ in range(stars):
            x, y = self.rnd.randrange(COLS), self.rnd.randrange(int(ROWS * 0.5))
            self.bg[(x, y)] = C[self.rnd.choice(('white', 'grey', 'cyan'))]
        if ground:
            top, body, speck = ground
            for y in range(ground_row, ROWS):
                for x in range(COLS):
                    self.bg[(x, y)] = C[top] if y == ground_row else C[body]
            for _ in range(28):
                x, y = self.rnd.randrange(COLS), self.rnd.randrange(ground_row + 2, ROWS)
                self.bg[(x, y)] = C[speck]

    def bars(self, x0, y0, rows, color, maxlen=14):
        """글자 없는 '코드 줄' 무늬"""
        for r in range(rows):
            L = self.rnd.randint(3, maxlen)
            off = self.rnd.choice((0, 0, 2, 4))
            for x in range(x0 + off, min(COLS, x0 + off + L)):
                self.bg[(x, y0 + r * 2)] = C[color]

    # ── 주제 ──
    def _fill(self, cells, base, light=None, dark=None):
        cells = set(cells)
        for (x, y) in cells:
            if not (0 <= x < COLS and 0 <= y < ROWS):
                continue
            col = base
            if light and (x, y - 1) not in cells:
                col = light
            elif dark and (x, y + 1) not in cells:
                col = dark
            self.sub[(x, y)] = C[col]

    def poly(self, pts, base, light=None, dark=None):
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        cells = []
        for y in range(int(min(ys)), int(max(ys)) + 1):
            for x in range(int(min(xs)), int(max(xs)) + 1):
                if self._inside(x + 0.5, y + 0.5, pts):
                    cells.append((x, y))
        self._fill(cells, base, light, dark)

    def rect(self, x, y, w, h, base, light=None, dark=None):
        self._fill([(i, j) for i in range(x, x + w) for j in range(y, y + h)], base, light, dark)

    def line(self, pts, width, base, light=None, dark=None):
        cells = set()
        r = width / 2
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
            for s in range(steps + 1):
                cx = x0 + (x1 - x0) * s / steps
                cy = y0 + (y1 - y0) * s / steps
                for i in range(int(cx - r) - 1, int(cx + r) + 2):
                    for j in range(int(cy - r) - 1, int(cy + r) + 2):
                        if (i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= r * r:
                            cells.add((i, j))
        self._fill(cells, base, light, dark)

    def px(self, x, y, color, glow=False):
        self.sub[(x, y)] = C[color]
        if glow:
            self.glows.append((x, y, C[color]))

    @staticmethod
    def _inside(x, y, pts):
        inside = False
        j = len(pts) - 1
        for i in range(len(pts)):
            xi, yi = pts[i]
            xj, yj = pts[j]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                inside = not inside
            j = i
        return inside

    def outline(self, color='void'):
        add = {}
        for (x, y) in self.sub:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (x + dx, y + dy)
                if n not in self.sub and 0 <= n[0] < COLS and 0 <= n[1] < ROWS:
                    add[n] = C[color]
        self.sub.update(add)

    # ── 출력 ──
    @staticmethod
    def _runs(grid):
        out = []
        for y in range(ROWS):
            x = 0
            while x < COLS:
                col = grid.get((x, y))
                if col is None:
                    x += 1
                    continue
                x2 = x
                while x2 + 1 < COLS and grid.get((x2 + 1, y)) == col:
                    x2 += 1
                out.append(f'<rect x="{OX + x * P}" y="{OY + y * P}" width="{(x2 - x + 1) * P}" height="{P}" fill="{col}"/>')
                x = x2 + 1
        return ''.join(out)

    def svg(self, frame='screen'):
        c = self.cid
        sw, sh = COLS * P, ROWS * P
        if frame == 'chip':
            return self.svg_chip()
        glows = ''.join(f'<circle cx="{OX + (x + 0.5) * P}" cy="{OY + (y + 0.5) * P}" r="{P * 2.2}" fill="{col}" fill-opacity="0.45" filter="url(#{c}-blur)"/>' for x, y, col in self.glows)
        scan = f'<pattern id="{c}-scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" fill-opacity="0.07"/></pattern>'
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" shape-rendering="crispEdges"><defs>'
                f'<filter id="{c}-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>{scan}'
                f'<linearGradient id="{c}-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.07"/><stop offset="0.4" stop-color="#fff" stop-opacity="0"/></linearGradient>'
                f'<clipPath id="{c}-scr"><rect x="{OX}" y="{OY}" width="{sw}" height="{sh}" rx="4"/></clipPath></defs>'
                f'<rect x="4" y="4" width="292" height="392" rx="16" fill="#181b23" shape-rendering="geometricPrecision"/>'
                f'<rect x="{OX - 4}" y="{OY - 4}" width="{sw + 8}" height="{sh + 8}" rx="7" fill="#0c0e14" shape-rendering="geometricPrecision"/>'
                f'<g clip-path="url(#{c}-scr)">{self._runs(self.bg)}<g shape-rendering="geometricPrecision">{glows}</g>{self._runs(self.sub)}'
                f'<rect x="{OX}" y="{OY}" width="{sw}" height="{sh}" fill="url(#{c}-scan)"/>'
                f'<rect x="{OX}" y="{OY}" width="{sw}" height="{sh}" fill="url(#{c}-glass)"/></g>'
                f'<circle cx="150" cy="389" r="2.2" fill="#39e6ff" fill-opacity="0.55" shape-rendering="geometricPrecision"/></svg>\n')


    def svg_chip(self):
        """혼합안: 같은 픽셀 그림을 A안의 칩 틀(아주 얇게) 안에 넣는다.
        칩 설계자가 다이 구석에 몰래 새기던 작은 그림(칩 아트)처럼, 그림이 칩의 다이 위에 새겨져 있다."""
        c = self.cid
        sw, sh = COLS * P, ROWS * P
        x0, y0, x1, y1 = OX, OY, OX + sw, OY + sh

        def cham(i, k):
            a, b, cc, d = x0 - i, y0 - i, x1 + i, y1 + i
            return f'M{a + k} {b} H{cc - k} L{cc} {b + k} V{d - k} L{cc - k} {d} H{a + k} L{a} {d - k} V{b + k} Z'
        glows = ''.join(f'<circle cx="{OX + (x + 0.5) * P}" cy="{OY + (y + 0.5) * P}" r="{P * 2.2}" fill="{col}" fill-opacity="0.45" filter="url(#{c}-blur)"/>' for x, y, col in self.glows)
        pins = ''.join(f'<rect x="1" y="{30 + k * 22}" width="6" height="7" rx="1" fill="#3f4552"/>'
                       f'<rect x="293" y="{30 + k * 22}" width="6" height="7" rx="1" fill="#3f4552"/>' for k in range(16))
        pads = ''.join(f'<rect x="{x}" y="{y0 - 9}" width="3" height="3" fill="#c9a24e" fill-opacity="0.55"/>'
                       f'<rect x="{x}" y="{y1 + 6}" width="3" height="3" fill="#c9a24e" fill-opacity="0.55"/>' for x in range(46, 256, 21))
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" shape-rendering="crispEdges"><defs>'
                f'<filter id="{c}-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>'
                f'<linearGradient id="{c}-pkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1e25"/><stop offset="1" stop-color="#0b0c10"/></linearGradient>'
                f'<linearGradient id="{c}-film" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4fd8" stop-opacity="0.08"/>'
                f'<stop offset="0.35" stop-color="#39e6ff" stop-opacity="0.03"/><stop offset="0.65" stop-color="#4dff9a" stop-opacity="0.03"/>'
                f'<stop offset="1" stop-color="#ffd36a" stop-opacity="0.07"/></linearGradient>'
                f'<clipPath id="{c}-die"><path d="{cham(0, 8)}"/></clipPath></defs>'
                f'<g shape-rendering="geometricPrecision">{pins}<rect x="5" y="4" width="290" height="392" rx="6" fill="url(#{c}-pkg)"/>'
                f'<circle cx="15" cy="14" r="2.6" fill="#2a2e37"/><path d="{cham(5, 11)}" fill="#0c0e14"/>{pads}</g>'
                f'<g clip-path="url(#{c}-die)">{self._runs(self.bg)}<g shape-rendering="geometricPrecision">{glows}</g>{self._runs(self.sub)}'
                f'<rect x="{x0}" y="{y0}" width="{sw}" height="{sh}" fill="url(#{c}-film)"/></g>'
                f'<path d="{cham(1, 9)}" fill="none" stroke="#8a6a32" stroke-width="1.4" shape-rendering="geometricPrecision"/></svg>\n')


def flip(pts):
    return [(COLS - x, y) for x, y in pts]


# ── 시안 세 장 ──────────────────────────────────────

def circuit_hound(s):
    s.sky(['navy', 'indigo', 'violet', 'plum'], ground=('teal', 'ink', 'navy'), ground_row=44)
    s.line([(11, 28), (6, 21), (6, 18)], 2.4, 'steel', 'grey', 'indigo')
    for x in (11, 15, 27, 31):
        s.rect(x, 34, 3, 9, 'steel', 'grey', 'indigo')
        s.rect(x - (1 if x < 20 else 0), 42, 4, 2, 'indigo')
    s.poly([(9, 26), (30, 24), (34, 27), (34, 33), (30, 36), (11, 36), (8, 33)], 'steel', 'grey', 'indigo')
    s.poly([(28, 25), (31, 19), (35, 17), (39, 18), (41, 21), (41, 24), (37, 26), (32, 28)], 'grey', 'white', 'steel')
    s.poly([(31, 19), (32, 12), (35, 18)], 'steel', 'grey', 'indigo')
    for x in range(12, 29):
        s.px(x, 31, 'cyan')
    for x in (14, 17, 20):
        s.px(x, 28, 'lime')
        s.px(x + 1, 28, 'lime')
    s.outline()
    s.px(37, 20, 'cyan', glow=True)
    s.px(38, 20, 'cyan')
    for x in (39, 40):
        s.px(x, 24, 'void')


def multicore_hydra(s):
    s.sky(['ink', 'navy', 'plum', 'violet'], ground=('violet', 'ink', 'plum'), ground_row=50, stars=24)
    for pts in ([(16, 46), (12, 40), (9, 35), (8, 32)], [(21, 46), (21, 34), (21, 24), (21, 15)], [(26, 46), (30, 40), (33, 35), (34, 32)]):
        s.line(pts, 4.2, 'indigo', 'blue', 'navy')
    s.poly([(9, 44), (33, 44), (37, 48), (37, 54), (5, 54), (5, 48)], 'steel', 'grey', 'indigo')
    s.rect(16, 47, 10, 5, 'teal', 'mint')
    # 가운데 머리 (정면): 뿔 둘, 넓은 머리, 아래턱
    s.line([(16, 7), (14, 2)], 1.8, 'steel', 'grey')
    s.line([(26, 7), (28, 2)], 1.8, 'steel', 'grey')
    s.poly([(15, 6), (27, 6), (29, 9), (28, 13), (24, 15), (18, 15), (14, 13), (13, 9)], 'steel', 'grey', 'indigo')
    s.poly([(17, 15), (25, 15), (24, 18), (18, 18)], 'indigo', 'steel')
    # 양옆 머리 (옆모습): 주둥이, 벌린 입, 아래턱, 뿔
    left_skull = [(1, 27), (6, 25), (11, 24), (14, 27), (13, 30), (8, 30), (1, 29)]
    left_jaw = [(2, 31), (9, 31), (12, 31), (11, 34), (4, 33)]
    for side in (lambda p: p, flip):
        s.line(side([(10, 25), (12, 20)]), 1.8, 'steel', 'grey')
        s.poly(side(left_skull), 'steel', 'grey', 'indigo')
        s.poly(side(left_jaw), 'indigo', 'steel')
    s.outline()
    for x in range(18, 25):
        s.px(x, 15, 'void')
    for x in (18, 20, 22, 24):
        s.px(x, 16, 'white')
    for x in range(2, 10):
        s.px(x, 30, 'void')
        s.px(COLS - 1 - x, 30, 'void')
    for x in (2, 4, 6, 8):
        s.px(x, 31, 'white')
        s.px(COLS - 1 - x, 31, 'white')
    for x, y in ((18, 10), (19, 10), (23, 10), (24, 10), (5, 27), (6, 27), (35, 27), (36, 27)):
        s.px(x, y, 'cyan', glow=(x in (18, 24, 5, 36)))
    for y in range(24, 44, 4):
        s.px(21, y, 'cyan')


def hacking(s):
    s.sky(['void', 'ink', 'navy', 'navy'], stars=6)
    s.bars(2, 4, 12, 'teal')
    s.bars(24, 34, 10, 'teal', maxlen=12)
    for pts in ([(0, 21), (11, 21), (11, 28)], [(21, 57), (21, 40)], [(41, 16), (31, 16), (31, 28)]):
        s.line(pts, 1.6, 'magenta')
    s.line([(16, 25), (16, 14), (18, 12), (24, 12), (26, 14), (26, 19)], 3.2, 'grey', 'white', 'steel')
    s.poly([(12, 24), (30, 24), (31, 25), (31, 38), (30, 39), (12, 39), (11, 38), (11, 25)], 'steel', 'grey', 'indigo')
    s.rect(20, 29, 3, 3, 'magenta')
    s.rect(21, 32, 1, 4, 'magenta')
    s.outline()
    s.px(21, 30, 'magenta', glow=True)
    for x, y, w, col in ((9, 27, 7, 'magenta'), (27, 34, 8, 'cyan'), (13, 21, 5, 'cyan'), (26, 26, 6, 'magenta'), (6, 36, 4, 'white')):
        for i in range(w):
            s.px(x + i, y, col)
    for x, y in ((11, 28), (21, 40), (31, 28)):
        s.px(x, y, 'magenta', glow=True)


CARDS = {
    'circuit_hound': (circuit_hound, 12),
    'multicore_hydra': (multicore_hydra, 18),
    'hacking': (hacking, 31),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    frame = sys.argv[2] if len(sys.argv) > 2 else 'screen'
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed) in CARDS.items():
        s = Screen(cid, seed)
        fn(s)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(s.svg(frame))
    print(f'{len(CARDS)}장 생성 → {out}')


if __name__ == '__main__':
    main()
