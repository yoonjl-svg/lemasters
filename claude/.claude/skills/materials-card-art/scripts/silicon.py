#!/usr/bin/env python3
"""실리콘 세력 카드 그림 생성기 (시안).

기법: 칩 속의 회로. 모든 카드는 한 개의 반도체 칩이다.
- 틀: 사방에 핀이 달린 검은 칩 패키지, 가운데 다이(die) 창. 금빛 밀봉 테두리와 본딩 와이어.
- 배경: 시드로 만드는 회로 배선(가로·세로·45도만), 비아, 메모리 블록.
- 선: 주제는 어두운 실리콘 판을 '신호 빛'(청록) 윤곽선이 감싼다. 곡선 없이 가로·세로·45도.
- 빛과 질감: 웨이퍼의 얇은 무지갯빛 막, 가장자리 어둡게.
- 서명: 빛나는 신호(청록)와 금빛 패드.

사용: python3 silicon.py <출력 폴더>
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glass import pts, shade  # noqa: E402

W, H = 300, 400
DIE = (28, 30, 272, 370)  # 다이 창 (x0, y0, x1, y1)
CH = 14  # 다이 모서리 깎기

SIGNAL = '#39e6ff'
SIGNAL_G = '#4dff9a'
HACK = '#ff4fd8'
GOLD = '#e0b04a'
COPPER = '#b9824a'
PLATE = '#1c2a3a'
PLATE_L = '#2c3e55'
PLATE_H = '#41597a'
INK = '#0a0f16'
WHITE = '#eaf6ff'

PAL = {
    'pcb': ('#0b3b2e', '#0f4a39', '#1f6b52'),     # 녹색 기판
    'die': ('#25173f', '#33205a', '#5a3d8f'),     # 보랏빛 다이
    'midnight': ('#0a1324', '#10203a', '#26406a'),  # 남색 다이
}


def die_path(inset=0):
    x0, y0, x1, y1 = DIE[0] + inset, DIE[1] + inset, DIE[2] - inset, DIE[3] - inset
    c = CH
    return f'M{x0 + c} {y0} H{x1 - c} L{x1} {y0 + c} V{y1 - c} L{x1 - c} {y1} H{x0 + c} L{x0} {y1 - c} V{y0 + c} Z'


class Chip:
    def __init__(self, cid, seed, palette):
        self.cid = cid
        self.rnd = random.Random(seed)
        self.pal = PAL[palette]
        self.parts = []
        self.sub_from = None
        self.sub_tf = None

    def add(self, s):
        self.parts.append(s)

    # ── 기본 도형 ──
    def plate(self, points, fill=PLATE, edge=SIGNAL, sw=3, glow=True):
        """신호 빛 윤곽선을 두른 실리콘 판"""
        if glow:
            self.add(f'<polygon points="{pts(points)}" fill="none" stroke="{edge}" stroke-width="{sw + 4}" stroke-opacity="0.35" filter="url(#{self.cid}-blur)"/>')
        self.add(f'<polygon points="{pts(points)}" fill="{fill}" stroke="{edge}" stroke-width="{sw}" stroke-linejoin="miter"/>')

    def trace(self, points, color=GOLD, sw=2, op=1.0, pads=True, dash=None):
        d = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in points)
        da = f' stroke-dasharray="{dash}"' if dash else ''
        self.add(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-opacity="{op}" stroke-linejoin="miter" stroke-linecap="square"{da}/>')
        if pads:
            for x, y in (points[0], points[-1]):
                self.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{sw + 1.6:.1f}" fill="{color}" fill-opacity="{op}"/>')

    def led(self, x, y, r=4, color=SIGNAL):
        self.add(f'<circle cx="{x}" cy="{y}" r="{r * 2.6:.1f}" fill="{color}" fill-opacity="0.35" filter="url(#{self.cid}-blur)"/>')
        self.add(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}"/><circle cx="{x - r * 0.3:.1f}" cy="{y - r * 0.3:.1f}" r="{r * 0.35:.1f}" fill="#ffffff"/>')

    def cable(self, points, w=22, edge=SIGNAL, core=PLATE, pulse=SIGNAL):
        """신호가 흐르는 굵은 배선 (목, 꼬리, 버스)"""
        d = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in points)
        self.add(f'<path d="{d}" fill="none" stroke="{edge}" stroke-width="{w + 8}" stroke-opacity="0.3" stroke-linejoin="miter" filter="url(#{self.cid}-blur)"/>')
        self.add(f'<path d="{d}" fill="none" stroke="{edge}" stroke-width="{w + 4}" stroke-linejoin="miter"/>')
        self.add(f'<path d="{d}" fill="none" stroke="{core}" stroke-width="{w}" stroke-linejoin="miter"/>')
        self.add(f'<path d="{d}" fill="none" stroke="{GOLD}" stroke-width="2" stroke-linejoin="miter"/>')
        self.add(f'<path d="{d}" fill="none" stroke="{pulse}" stroke-width="4" stroke-dasharray="3 13" stroke-linejoin="miter"/>')

    def packets(self, points, color=SIGNAL, n=5, size=5):
        for k in range(n):
            t = (k + 0.5) / n
            i = min(int(t * (len(points) - 1)), len(points) - 2)
            u = t * (len(points) - 1) - i
            x = points[i][0] + (points[i + 1][0] - points[i][0]) * u
            y = points[i][1] + (points[i + 1][1] - points[i][1]) * u
            self.add(f'<rect x="{x - size / 2:.1f}" y="{y - size / 2:.1f}" width="{size}" height="{size}" fill="{color}"/>')

    # ── 배경: 회로 ──
    def subject(self, scale=1.0, cx=150, cy=200, dx=0, dy=0):
        """이후에 그리는 것을 주제로 묶어 크기와 위치를 조정한다"""
        self.sub_from = len(self.parts)
        self.sub_tf = f'translate({cx + dx} {cy + dy}) scale({scale}) translate({-cx} {-cy})'

    def substrate(self, n_traces=26, blocks=3):
        dark, mid, light = self.pal
        c = self.cid
        self.add(f'<rect width="{W}" height="{H}" fill="url(#{c}-sub)"/>')
        x0, y0, x1, y1 = DIE
        # 메모리 블록: 촘촘한 격자
        for _ in range(blocks):
            bw, bh = self.rnd.randint(50, 90), self.rnd.randint(40, 70)
            bx, by = self.rnd.randint(x0 + 10, x1 - bw - 10), self.rnd.randint(y0 + 10, y1 - bh - 10)
            lines = ''.join(f'<path d="M{bx} {by + k * 5} H{bx + bw}"/>' for k in range(bh // 5 + 1))
            lines += ''.join(f'<path d="M{bx + k * 5} {by} V{by + bh}"/>' for k in range(bw // 5 + 1))
            self.add(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" fill="{mid}" stroke="{light}" stroke-width="1.5"/>'
                     f'<g stroke="{light}" stroke-width="0.6" opacity="0.55">{lines}</g>')
        # 배선: 가로·세로로 가다가 45도로 꺾인다
        for _ in range(n_traces):
            x = self.rnd.randrange(x0 + 8, x1 - 8, 6)
            y = self.rnd.randrange(y0 + 8, y1 - 8, 6)
            path = [(x, y)]
            horiz = self.rnd.random() < 0.5
            for _seg in range(self.rnd.randint(2, 4)):
                L = self.rnd.randint(18, 70)
                s = self.rnd.choice((-1, 1))
                if horiz:
                    x = max(x0 + 6, min(x1 - 6, x + s * L))
                else:
                    y = max(y0 + 6, min(y1 - 6, y + s * L))
                path.append((x, y))
                c45 = self.rnd.randint(6, 14)
                s2 = self.rnd.choice((-1, 1))
                x = max(x0 + 6, min(x1 - 6, x + (s * c45 if horiz else s2 * c45)))
                y = max(y0 + 6, min(y1 - 6, y + (s2 * c45 if horiz else s * c45)))
                path.append((x, y))
                horiz = not horiz
            col = self.rnd.choice((COPPER, light, light, GOLD))
            self.trace(path, col, sw=self.rnd.choice((1.5, 2, 2.5)), op=0.42)
        # 비아
        for _ in range(26):
            vx, vy = self.rnd.randint(x0 + 6, x1 - 6), self.rnd.randint(y0 + 6, y1 - 6)
            self.add(f'<circle cx="{vx}" cy="{vy}" r="2.6" fill="none" stroke="{GOLD}" stroke-width="1.2" opacity="0.6"/>')

    def svg(self):
        c = self.cid
        dark, mid, light = self.pal
        defs = f'''<defs>
<clipPath id="{c}-die"><path d="{die_path()}"/></clipPath>
<radialGradient id="{c}-sub" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="{mid}"/><stop offset="1" stop-color="{dark}"/></radialGradient>
<linearGradient id="{c}-film" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#ff4fd8" stop-opacity="0.16"/><stop offset="0.35" stop-color="#39e6ff" stop-opacity="0.08"/>
<stop offset="0.65" stop-color="#4dff9a" stop-opacity="0.07"/><stop offset="1" stop-color="#ffd36a" stop-opacity="0.14"/></linearGradient>
<radialGradient id="{c}-vig" cx="50%" cy="45%" r="70%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
<linearGradient id="{c}-pkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2027"/><stop offset="1" stop-color="#0b0c10"/></linearGradient>
<filter id="{c}-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
</defs>'''
        # 패키지와 핀
        pins = []
        for k in range(14):
            y = 40 + k * 24
            pins.append(f'<rect x="1" y="{y}" width="11" height="9" rx="1" fill="#b8c0cc" stroke="{INK}" stroke-width="1.5"/>')
            pins.append(f'<rect x="288" y="{y}" width="11" height="9" rx="1" fill="#b8c0cc" stroke="{INK}" stroke-width="1.5"/>')
        for k in range(10):
            x = 38 + k * 24
            pins.append(f'<rect x="{x}" y="0" width="9" height="10" rx="1" fill="#b8c0cc" stroke="{INK}" stroke-width="1.5"/>')
            pins.append(f'<rect x="{x}" y="390" width="9" height="10" rx="1" fill="#b8c0cc" stroke="{INK}" stroke-width="1.5"/>')
        pkg = (f'<rect x="8" y="7" width="284" height="386" rx="7" fill="url(#{c}-pkg)" stroke="{INK}" stroke-width="2"/>'
               f'<circle cx="19" cy="18" r="3.5" fill="#2a2e37"/>')
        wires = []
        for k in range(11):
            y = 58 + k * 30
            for side in (0, 1):
                xa = DIE[0] + 5 if side == 0 else DIE[2] - 5
                xb = 13 if side == 0 else 287
                wires.append(f'<path d="M{xa} {y} Q{(xa + xb) / 2} {y - 8} {xb} {y + 2}" fill="none" stroke="{GOLD}" stroke-width="1" opacity="0.8"/>')
        parts = list(self.parts)
        if self.sub_from is not None:
            parts = parts[:self.sub_from] + [f'<g transform="{self.sub_tf}">'] + parts[self.sub_from:] + ['</g>']
        body = '\n'.join(parts)
        seal = f'<path d="{die_path()}" fill="none" stroke="{GOLD}" stroke-width="3"/><path d="{die_path(5)}" fill="none" stroke="{GOLD}" stroke-width="1" opacity="0.6"/>'
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">{defs}{"".join(pins)}{pkg}'
                f'<g clip-path="url(#{c}-die)">{body}<rect width="{W}" height="{H}" fill="url(#{c}-film)"/>'
                f'<rect width="{W}" height="{H}" fill="url(#{c}-vig)"/></g>{seal}{"".join(wires)}</svg>\n')


def mirror(points):
    return [(W - x, y) for x, y in points]


# ── 시안 세 장 ──────────────────────────────────────

def circuit_hound(a):
    a.substrate()
    a.subject(scale=1.15, cx=158, cy=212, dx=-16, dy=-6)
    a.trace([(40, 298), (262, 298)], SIGNAL, sw=2, op=0.5, pads=False)
    a.plate([(96, 194), (72, 170), (64, 146), (76, 142), (86, 162), (104, 184)], PLATE)
    a.plate([(100, 232), (112, 234), (108, 262), (120, 288), (104, 292), (92, 264)], PLATE)
    a.plate([(188, 230), (198, 230), (196, 282), (186, 292), (178, 290), (184, 278)], PLATE)
    a.plate([(92, 190), (170, 178), (204, 186), (212, 214), (198, 238), (110, 242), (86, 222)], PLATE_L)
    a.plate([(120, 236), (130, 236), (132, 282), (124, 292), (114, 290), (120, 278)], PLATE_L)
    a.plate([(204, 226), (214, 226), (220, 280), (228, 292), (210, 294), (204, 278)], PLATE_L)
    a.plate([(194, 190), (208, 156), (228, 146), (238, 176), (212, 214)], PLATE_L)
    a.plate([(206, 156), (214, 128), (230, 116), (244, 120), (264, 134), (264, 148), (248, 156), (226, 166)], PLATE_H)
    a.plate([(216, 128), (220, 98), (234, 118)], PLATE_H)
    a.plate([(244, 148), (264, 148), (250, 158)], PLATE)
    a.trace([(100, 206), (146, 206), (156, 196), (190, 196)], GOLD, sw=2)
    a.trace([(106, 222), (172, 222), (184, 210)], GOLD, sw=2)
    a.trace([(204, 192), (216, 168), (230, 162)], GOLD, sw=1.6)
    for x in (122, 140, 158):
        a.add(f'<rect x="{x}" y="187" width="10" height="7" fill="{SIGNAL_G}" opacity="0.85"/>')
    a.led(236, 134, 4.2, SIGNAL)
    a.packets([(40, 210), (82, 210)], SIGNAL, n=3, size=5)


def multicore_hydra(a):
    a.substrate(n_traces=30)
    a.subject(scale=1.0, cx=150, cy=210, dy=4)
    necks = {
        'c': [(150, 284), (150, 238), (138, 226), (138, 176), (150, 164), (150, 120)],
        'l': [(128, 288), (128, 248), (108, 228), (108, 196), (86, 174), (86, 150)],
        'r': [(172, 288), (172, 248), (192, 228), (192, 196), (214, 174), (214, 150)],
    }
    for k in ('l', 'r', 'c'):
        a.cable(necks[k], w=24)
    a.plate([(100, 276), (200, 276), (212, 288), (212, 342), (200, 354), (100, 354), (88, 342), (88, 288)], PLATE_L)
    for k in range(6):
        y = 290 + k * 10
        a.add(f'<rect x="76" y="{y}" width="12" height="5" fill="#b8c0cc"/><rect x="212" y="{y}" width="12" height="5" fill="#b8c0cc"/>')
    a.add(f'<rect x="124" y="294" width="52" height="42" fill="{PLATE_H}" stroke="{SIGNAL_G}" stroke-width="2"/>')
    for k in range(5):
        a.add(f'<path d="M{129 + k * 10} 298 V332" stroke="{SIGNAL_G}" stroke-width="1.5" opacity="0.75"/>')
    center = [(150, 50), (178, 70), (176, 104), (150, 126), (124, 104), (122, 70)]
    a.plate(center, PLATE_H)
    a.plate([(132, 104), (168, 104), (150, 126)], PLATE)
    left = [(36, 140), (60, 116), (96, 118), (112, 138), (100, 160), (64, 162)]
    a.plate(left, PLATE_H)
    a.plate(mirror(left), PLATE_H)
    a.plate([(36, 140), (64, 162), (48, 160)], PLATE)
    a.plate(mirror([(36, 140), (64, 162), (48, 160)]), PLATE)
    for k in range(5):
        x = 134 + k * 7
        a.add(f'<rect x="{x}" y="38" width="5" height="12" fill="#b8c0cc" stroke="{INK}" stroke-width="1"/>')
    for (x, y) in [(140, 84), (160, 84), (70, 134), (230, 134)]:
        a.led(x, y, 4, SIGNAL)
    for side in (lambda p: p, mirror):
        for k in range(4):
            x, y = side([(46 + k * 9, 156)])[0]
            a.add(f'<path d="M{x} {y} l3 8 l3 -8" fill="#eaf6ff" stroke="{INK}" stroke-width="1"/>')
    for k in range(4):
        x = 138 + k * 7
        a.add(f'<path d="M{x} 118 l3 8 l3 -8" fill="#eaf6ff" stroke="{INK}" stroke-width="1"/>')


def hacking(a):
    a.substrate(n_traces=24)
    a.subject(scale=1.18, cx=150, cy=200, dy=-2)
    for path in ([(20, 120), (80, 120), (96, 136), (96, 196), (120, 220)],
                 [(150, 380), (150, 316), (138, 304), (138, 264)],
                 [(280, 150), (222, 150), (206, 166), (206, 204), (184, 226)]):
        a.add(f'<path d="M{path[0][0]} {path[0][1]} L' + ' L'.join(f'{x} {y}' for x, y in path[1:]) +
              f'" fill="none" stroke="{HACK}" stroke-width="9" stroke-opacity="0.35" filter="url(#{a.cid}-blur)"/>')
        a.trace(path, HACK, sw=3, pads=False)
        a.packets(path, '#ffd1f5', n=4, size=5)
    a.add(f'<path d="M124 172 V128 L134 118 H166 L176 128 V146" fill="none" stroke="{SIGNAL}" stroke-width="15" stroke-linejoin="miter"/>')
    a.add(f'<path d="M124 172 V128 L134 118 H166 L176 128 V146" fill="none" stroke="#8a97a8" stroke-width="9" stroke-linejoin="miter"/>')
    a.plate([(108, 168), (192, 168), (200, 176), (200, 248), (192, 256), (108, 256), (100, 248), (100, 176)], PLATE_L)
    a.led(150, 200, 7, HACK)
    a.add(f'<rect x="146" y="206" width="8" height="22" fill="{HACK}"/>')
    for x, y, w, h, col in [(92, 186, 40, 8, HACK), (170, 230, 46, 7, SIGNAL), (112, 150, 30, 6, SIGNAL), (166, 182, 38, 6, HACK), (84, 238, 26, 5, '#ffffff')]:
        a.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{col}" opacity="0.7"/>')
    a.add(f'<rect x="109" y="210" width="96" height="5" fill="{PLATE_L}" opacity="0.9"/>')


CARDS = {
    'circuit_hound': (circuit_hound, 12, 'pcb'),
    'multicore_hydra': (multicore_hydra, 18, 'die'),
    'hacking': (hacking, 31, 'midnight'),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, pal) in CARDS.items():
        a = Chip(cid, seed, pal)
        fn(a)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(a.svg())
    print(f'{len(CARDS)}장 생성 → {out}')


if __name__ == '__main__':
    main()
