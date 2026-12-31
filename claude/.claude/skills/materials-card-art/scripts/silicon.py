#!/usr/bin/env python3
"""실리콘 세력 카드 그림 생성기 (확정: A안 회로 칩, 2026-11-30).

기법: 칩 속의 회로. 모든 카드는 한 개의 반도체 칩이다.
- 틀: 사방에 핀이 달린 검은 칩 패키지, 가운데 다이(die) 창. 금빛 밀봉 테두리와 본딩 와이어.
- 배경: 시드로 만드는 회로 배선(가로·세로·45도만), 비아, 메모리 블록.
- 선: 주제는 어두운 실리콘 판을 '신호 빛'(청록) 윤곽선이 감싼다. 곡선 없이 가로·세로·45도.
- 빛과 질감: 웨이퍼의 얇은 무지갯빛 막, 가장자리 어둡게.
- 서명: 빛나는 신호(청록)와 금빛 패드.
- 색 규칙: 배경 묶음(기판 색) = 효과 계열. 엿보기·공개 pcb, 복제 die, 연산·순서 wafer, 무효·위장 midnight, 강화·초기화 heat.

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
PLATE = '#25384f'
PLATE_L = '#36536f'
PLATE_H = '#4d7399'
INK = '#0a0f16'
WHITE = '#eaf6ff'

PAL = {
    'pcb': ('#0b3b2e', '#0f4a39', '#1f6b52'),     # 녹색 기판
    'die': ('#25173f', '#33205a', '#5a3d8f'),     # 보랏빛 다이
    'midnight': ('#0a1324', '#10203a', '#26406a'),  # 남색 다이
    'wafer': ('#1f1608', '#2e210c', '#6b5023'),    # 청동빛 웨이퍼
    'heat': ('#220b0f', '#321218', '#6e2a33'),     # 달아오른 다이
}

# 효과 계열 → 배경 묶음 (색만 보고 기제를 알게 한다)
FAMILY = {
    'pcb': '엿보기·공개',
    'die': '복제',
    'wafer': '연산·순서 조작',
    'midnight': '무효·위장·기만',
    'heat': '강화·초기화',
}
HEAT = '#ff6a3d'
SILVER = '#b8c0cc'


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
    def plate(self, points, fill=PLATE, edge=SIGNAL, sw=3.5, glow=True):
        """신호 빛 윤곽선을 두른 실리콘 판"""
        if glow:
            self.add(f'<polygon points="{pts(points)}" fill="none" stroke="{edge}" stroke-width="{sw + 6}" stroke-opacity="0.55" filter="url(#{self.cid}-blur)"/>')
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

    def outline(self, points, color=SIGNAL, sw=2, op=0.9, dash=None, glow=False, fill='none', fop=0):
        """채우지 않은 윤곽 (홀로그램, 예측, 복제 중인 형태)"""
        da = f' stroke-dasharray="{dash}"' if dash else ''
        if glow:
            self.add(f'<polygon points="{pts(points)}" fill="none" stroke="{color}" stroke-width="{sw + 5}" stroke-opacity="{op * 0.45:.2f}" filter="url(#{self.cid}-blur)"/>')
        self.add(f'<polygon points="{pts(points)}" fill="{fill}" fill-opacity="{fop}" stroke="{color}" stroke-width="{sw}" stroke-opacity="{op}" stroke-linejoin="miter"{da}/>')

    def card_back(self, x, y, w, h, peek=True):
        """뒷면으로 놓인 카드. peek면 한 모서리가 들려 신호 빛이 새어 나온다."""
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#141b2a" stroke="{SILVER}" stroke-width="2"/>')
        lines = ''.join(f'<path d="M{x + k} {y} L{x} {y + k}"/>' for k in range(6, w + h, 7))
        self.add(f'<g clip-path="none"><svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="{x} {y} {w} {h}" overflow="hidden">'
                 f'<g stroke="{SILVER}" stroke-width="1" opacity="0.28">{lines}</g></svg></g>')
        self.add(f'<rect x="{x + 6}" y="{y + 6}" width="{w - 12}" height="{h - 12}" fill="none" stroke="{SILVER}" stroke-width="1" opacity="0.5"/>')
        if peek:
            c = min(w, h) * 0.42
            self.add(f'<polygon points="{pts([(x + w - c, y), (x + w, y), (x + w, y + c)])}" fill="{SIGNAL}" opacity="0.4" filter="url(#{self.cid}-blur)"/>')
            self.add(f'<polygon points="{pts([(x + w - c, y), (x + w, y + c), (x + w - c * 0.35, y + c * 0.35)])}" fill="{SIGNAL}"/>')

    # ── 배경: 회로 ──
    def subject(self, scale=1.0, cx=150, cy=200, dx=0, dy=0):
        """이후에 그리는 것을 주제로 묶어 크기와 위치를 조정한다. 주제 뒤의 배선은 가라앉힌다."""
        self.add(f'<rect width="{W}" height="{H}" fill="url(#{self.cid}-spot)"/>')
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
            self.add(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" fill="{mid}" stroke="{light}" stroke-width="1" stroke-opacity="0.5"/>'
                     f'<g stroke="{light}" stroke-width="0.6" opacity="0.3">{lines}</g>')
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
            col = self.rnd.choice((light, light, light, COPPER))
            self.trace(path, col, sw=self.rnd.choice((1.5, 2)), op=0.3)
        # 비아
        for _ in range(12):
            vx, vy = self.rnd.randint(x0 + 6, x1 - 6), self.rnd.randint(y0 + 6, y1 - 6)
            self.add(f'<circle cx="{vx}" cy="{vy}" r="2.4" fill="none" stroke="{light}" stroke-width="1.2" opacity="0.4"/>')

    def svg(self):
        c = self.cid
        dark, mid, light = self.pal
        defs = f'''<defs>
<clipPath id="{c}-die"><path d="{die_path()}"/></clipPath>
<radialGradient id="{c}-sub" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="{mid}"/><stop offset="1" stop-color="{dark}"/></radialGradient>
<radialGradient id="{c}-spot" cx="50%" cy="50%" r="46%"><stop offset="0" stop-color="{dark}" stop-opacity="0.82"/><stop offset="0.65" stop-color="{dark}" stop-opacity="0.5"/><stop offset="1" stop-color="{dark}" stop-opacity="0"/></radialGradient>
<linearGradient id="{c}-film" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#ff4fd8" stop-opacity="0.09"/><stop offset="0.35" stop-color="#39e6ff" stop-opacity="0.04"/>
<stop offset="0.65" stop-color="#4dff9a" stop-opacity="0.04"/><stop offset="1" stop-color="#ffd36a" stop-opacity="0.08"/></linearGradient>
<radialGradient id="{c}-vig" cx="50%" cy="45%" r="70%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
<linearGradient id="{c}-pkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2027"/><stop offset="1" stop-color="#0b0c10"/></linearGradient>
<filter id="{c}-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
</defs>'''
        # 패키지와 핀
        pins = []
        for k in range(15):
            y = 36 + k * 23
            pins.append(f'<rect x="2" y="{y}" width="8" height="8" rx="1" fill="#4a505c"/>')
            pins.append(f'<rect x="290" y="{y}" width="8" height="8" rx="1" fill="#4a505c"/>')
        pkg = (f'<rect x="8" y="6" width="284" height="388" rx="8" fill="url(#{c}-pkg)"/>'
               f'<circle cx="19" cy="17" r="3" fill="#2a2e37"/>')
        wires = []
        parts = list(self.parts)
        if self.sub_from is not None:
            parts = parts[:self.sub_from] + [f'<g transform="{self.sub_tf}">'] + parts[self.sub_from:] + ['</g>']
        body = '\n'.join(parts)
        seal = f'<path d="{die_path()}" fill="none" stroke="#8a6a32" stroke-width="2"/>'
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
    """멀티코어 히드라 (8코스트 최강, 2026-12-02 네 번째): 허리 위로 바짝 당긴 클로즈업 (만든 사람: 8코스트는 전신 말고
    허리 높이 이상으로, 네 덱의 덩어리감을 맞춘다). 몸통과 칩은 없고, 굵은 버스 배선 목 셋이 아래 가장자리 밖에서 솟아
    45도로 꺾이며 화면을 채운다. 머리 셋은 높이와 방향을 달리한다: 가운데 머리가 가장 높이서 왼쪽 아래로 내리꽂고,
    왼쪽 머리는 왼쪽 위를, 오른쪽 머리는 오른쪽 위를 노린다.
    머리는 모서리를 깎은 무거운 판으로 짓는다: 깊은 뒷머리, 두툼한 아래턱, 내리깐 눈두덩 아래 가는 LED 눈,
    뒤로 젖힌 칼날 볏, 살짝 벌린 턱과 송곳니 하나. 만화 같은 이빨 줄과 둥근 눈, 칩 상자는 쓰지 않는다.
    2026-12-02 손질(만든 사람): 칩 머리·세 갈래 새 안 대신 이 그림으로 돌아가되, 머리를 조금 더 작게(가운데 0.74, 앞 양옆 0.62)
    하고 뒤쪽에 목과 작은 머리 둘(0.56)을 더해 머리 다섯."""
    a.substrate(n_traces=30)
    a.subject(scale=1.0, cx=150, cy=200)

    def tf(points, ox, oy, sc, flip, ang):
        c, sn = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        out = []
        for x, y in points:
            x, y = x * sc * (-1 if flip else 1), y * sc
            out.append((ox + x * c - y * sn, oy + x * sn + y * c))
        return out

    def head(ox, oy, sc, flip=False, ang=0.0, spine=True):
        """원점 = 머리 뒤(목이 붙는 곳). 주둥이는 -x 쪽 (flip이면 +x)."""
        T = lambda p: tf(p, ox, oy, sc, flip, ang)  # noqa: E731
        # 뒤로 길게 젖힌 칼날 볏 둘과 턱 가시
        blades = [[(-4, -26), (70, -44), (6, -16)], [(-34, -38), (52, -68), (-12, -36)]] + ([[(-4, 32), (46, 50), (2, 42)]] if spine else [])
        for blade in blades:
            a.plate(T(blade), PLATE, sw=2.4)
        # 살짝 벌린 입 속 (어둡게)
        a.add(f'<polygon points="{pts(T([(-22, 13), (-70, 12), (-112, 10), (-104, 23), (-64, 25), (-24, 26)]))}" fill="{INK}"/>')
        # 아래턱: 뒤가 깊고 두툼하다
        a.plate(T([(-2, 16), (-26, 20), (-70, 21), (-110, 20), (-115, 25), (-104, 35), (-64, 43), (-22, 47), (2, 39)]), PLATE, sw=2.8)
        # 위 머리: 깊은 뒷머리에서 뭉툭하게 깎인 주둥이까지
        a.plate(T([(12, -6), (6, -28), (-14, -42), (-50, -42), (-80, -29), (-112, -17), (-125, -7), (-125, 4), (-114, 10), (-70, 13),
                   (-26, 16), (6, 12)]), PLATE_L, sw=3.2)
        # 뺨 판 (어둡게, 머리의 덩어리를 가른다)
        a.plate(T([(8, -14), (-12, -32), (-36, -32), (-34, 8), (-6, 12)]), PLATE, sw=2, glow=False)
        # 무거운 눈두덩
        a.plate(T([(-40, -42), (-96, -24), (-92, -14), (-46, -28)]), PLATE_H, sw=2.2)
        # 콧등 능선
        a.plate(T([(-92, -18), (-122, -8), (-112, -4), (-90, -12)]), PLATE_H, sw=1.6, glow=False)
        # 송곳니 하나
        a.add(f'<polygon points="{pts(T([(-100, 10), (-95, 24), (-90, 10)]))}" fill="{SILVER}"/>')
        # 가는 LED 눈 (빛 번짐 + 심)
        eye = T([(-58, -23), (-86, -16), (-86, -12), (-60, -18)])
        a.add(f'<polygon points="{pts(eye)}" fill="{SIGNAL}" stroke="{SIGNAL}" stroke-width="6" stroke-opacity="0.45" filter="url(#{a.cid}-blur)"/>')
        a.add(f'<polygon points="{pts(eye)}" fill="{WHITE}" stroke="{SIGNAL}" stroke-width="1.2"/>')
        # 뺨을 지나는 금빛 배선
        a.trace(T([(-2, -4), (-22, -4), (-30, -14)]), GOLD, sw=1.8, op=0.9)

    def clamp(x, y, w):
        a.add(f'<rect x="{x - w / 2:.1f}" y="{y - 3.5:.1f}" width="{w}" height="7" fill="{SILVER}" stroke="{INK}" stroke-width="1"/>')

    # 뒤쪽 목 둘과 작은 머리 둘 (만든 사람: 머리 하나를 조금 더 작게, 목과 머리를 한두 개 더). 가장 뒤라 먼저 그린다
    back_l = [(30, 410), (30, 300), (54, 276), (54, 214), (90, 180)]
    back_r = [(270, 410), (270, 312), (248, 290), (248, 226), (204, 192)]
    a.cable(back_l, w=26)
    clamp(30, 350, 34)
    head(90, 180, 0.56, flip=False, ang=-24, spine=False)
    a.cable(back_r, w=26)
    clamp(270, 356, 34)
    head(204, 192, 0.56, flip=True, ang=24, spine=False)
    # 앞쪽 목 셋 (뒤에서부터): 오른쪽 → 왼쪽 → 가운데. 아래 가장자리 밖에서 솟아 45도로 꺾인다
    right = [(236, 410), (236, 340), (214, 318), (214, 288), (178, 252)]
    left = [(70, 410), (70, 334), (92, 312), (92, 278), (124, 246)]
    centre = [(150, 410), (150, 352), (176, 326), (176, 232), (196, 212), (196, 124)]
    a.cable(right, w=32)
    clamp(236, 366, 40)
    head(178, 252, 0.62, flip=True, ang=-18)
    a.cable(left, w=32)
    clamp(70, 362, 40)
    head(124, 246, 0.62, flip=False, ang=18)
    a.cable(centre, w=38)
    clamp(150, 386, 46)
    clamp(176, 282, 46)
    for vx, vy in ((112, 276), (254, 290), (118, 360), (200, 372), (48, 300)):
        a.add(f'<circle cx="{vx}" cy="{vy}" r="3.6" fill="{GOLD}"/><circle cx="{vx}" cy="{vy}" r="1.5" fill="{INK}"/>')
    head(198, 120, 0.74, flip=False, ang=-14)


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


def oct_pts(cx, cy, r, ry=None):
    ry = ry or r
    return [(cx + r * math.cos(math.radians(22.5 + 45 * k)), cy + ry * math.sin(math.radians(22.5 + 45 * k))) for k in range(8)]


def bracket(cx, cy, r, side=1):
    """옆으로 퍼지는 신호의 한 겹 (팔각형의 한쪽 세 변)"""
    k = 0.414
    return [(cx + side * r * 0.72, cy - r * 0.72), (cx + side * r, cy - r * k), (cx + side * r, cy + r * k), (cx + side * r * 0.72, cy + r * 0.72)]


# ── 유닛 ──────────────────────────────────────────

def chip_bug(a):
    """칩 벌레 (1): 핀이 다리가 된 작은 칩. 더듬이 끝의 신호가 뒷면 카드의 모서리를 들춘다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.12, cx=150, cy=214, dx=-6, dy=4)
    a.card_back(204, 70, 44, 60)
    for k in range(5):
        a.trace([(186, 118), (204 + k * 2.2, 80 + k * 10)], SIGNAL, sw=1.2, op=0.55, pads=False, dash='3 4')
    for y in (198, 226, 254):
        for side in (1, -1):
            x0 = 150 + side * 40
            a.trace([(x0, y), (x0 + side * 26, y), (x0 + side * 38, y + 12), (x0 + side * 38, y + 22)], SILVER, sw=5, pads=False)
    a.plate([(118, 182), (182, 182), (190, 190), (190, 264), (182, 272), (118, 272), (110, 264), (110, 190)], PLATE_L)
    a.add(f'<rect x="132" y="200" width="36" height="52" fill="{PLATE_H}" stroke="{SIGNAL_G}" stroke-width="1.5"/>')
    for k in range(1, 6):
        a.add(f'<path d="M132 {200 + k * 8.6:.1f} H168" stroke="{SIGNAL_G}" stroke-width="0.8" opacity="0.6"/>')
    a.add(f'<path d="M150 200 V252" stroke="{SIGNAL_G}" stroke-width="0.8" opacity="0.6"/>')
    a.plate([(130, 146), (140, 146), (134, 134), (124, 132), (120, 140)], PLATE_H, sw=2.5)
    a.plate([(170, 146), (160, 146), (166, 134), (176, 132), (180, 140)], PLATE_H, sw=2.5)
    a.plate([(126, 160), (138, 150), (162, 150), (174, 160), (174, 176), (164, 182), (136, 182), (126, 176)], PLATE_H)
    a.trace([(140, 152), (132, 128), (116, 112)], GOLD, sw=2)
    a.trace([(160, 152), (168, 128), (186, 118)], GOLD, sw=2)
    a.led(134, 168, 4.2)
    a.led(166, 168, 4.2)


def drone_scout(a):
    """드론 정찰병 (3): 프로펠러 넷의 드론이 아래로 탐지 빛을 내려 상대의 다음 유닛을 드러낸다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.1, cx=150, cy=206, dy=-4)
    a.add(f'<polygon points="{pts([(140, 206), (160, 206), (226, 334), (74, 334)])}" fill="{SIGNAL}" fill-opacity="0.09"/>')
    a.trace([(140, 206), (74, 334)], SIGNAL, sw=1.4, op=0.6, pads=False, dash='5 4')
    a.trace([(160, 206), (226, 334)], SIGNAL, sw=1.4, op=0.6, pads=False, dash='5 4')
    enemy = [(140, 252), (160, 252), (166, 258), (166, 274), (180, 278), (186, 300), (176, 300), (172, 286), (168, 286), (170, 330),
             (156, 330), (150, 306), (144, 330), (130, 330), (132, 286), (128, 286), (124, 300), (114, 300), (120, 278), (134, 274), (134, 258)]
    a.outline(enemy, SIGNAL, sw=2, op=0.95, glow=True, fill=SIGNAL, fop=0.12)
    for k in range(5):
        a.add(f'<path d="M110 {262 + k * 14} H190" stroke="{SIGNAL}" stroke-width="1" opacity="0.35"/>')
    for side in (1, -1):
        hub = 150 + side * 64
        back = 150 + side * 42
        a.plate([(back - 22, 132), (back + 22, 132), (back + 28, 137), (back + 22, 142), (back - 22, 142), (back - 28, 137)], PLATE, sw=2, glow=False)
        a.plate([(150 + side * 32, 166), (150 + side * 34, 176), (hub + side * 2, 158), (hub - side * 2, 150)], PLATE_L, sw=2.5)
        a.plate([(hub - 36, 144), (hub + 36, 144), (hub + 44, 151), (hub + 36, 158), (hub - 36, 158), (hub - 44, 151)], PLATE_H, sw=2.5)
        a.add(f'<path d="M{hub - 40} 151 H{hub + 40}" stroke="#ffffff" stroke-width="1.5" opacity="0.55"/>')
    a.plate([(124, 160), (176, 160), (188, 172), (188, 186), (176, 196), (124, 196), (112, 186), (112, 172)], PLATE_L)
    a.plate([(138, 196), (162, 196), (166, 204), (150, 212), (134, 204)], PLATE_H, sw=2.5)
    a.led(150, 203, 4.2)
    a.trace([(126, 178), (174, 178)], GOLD, sw=1.6, pads=True)


def knight_shapes():
    """홀로그램 기사의 판들 (가로·세로·45도)"""
    return [
        [(136, 112), (164, 112), (172, 120), (172, 146), (164, 154), (136, 154), (128, 146), (128, 120)],
        [(104, 160), (196, 160), (196, 180), (186, 180), (182, 226), (166, 238), (134, 238), (118, 226), (114, 180), (104, 180)],
        [(104, 180), (116, 180), (116, 228), (104, 228)],
        [(186, 180), (198, 180), (206, 214), (194, 216)],
        [(197, 96), (203, 88), (209, 96), (209, 204), (197, 204)],
        [(186, 204), (220, 204), (220, 212), (186, 212)],
        [(78, 184), (114, 184), (114, 238), (96, 258), (78, 238)],
        [(126, 238), (146, 238), (146, 304), (124, 304)],
        [(154, 238), (174, 238), (176, 304), (154, 304)],
        [(118, 304), (148, 304), (148, 314), (116, 314)],
        [(152, 304), (182, 304), (184, 314), (152, 314)],
    ]


def hologram_knight(a):
    """홀로그램 기사 (4): 바닥의 투사기가 띄운 빛의 기사. 줄무늬 사이로 조각이 어긋나, 다른 무언가로 보이게 꾸민다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.06, cx=150, cy=210, dy=-2)
    a.add(f'<polygon points="{pts([(132, 322), (168, 322), (236, 84), (64, 84)])}" fill="{SIGNAL}" fill-opacity="0.07"/>')
    shapes = knight_shapes()
    clip = f'{a.cid}-holo'
    a.add(f'<defs><clipPath id="{clip}">' + ''.join(f'<polygon points="{pts(p)}"/>' for p in shapes) + '</clipPath></defs>')
    for p in shapes:
        a.outline(p, SIGNAL, sw=2, op=0.9, glow=True, fill=SIGNAL, fop=0.13)
    lines = ''.join(f'<path d="M60 {y} H240"/>' for y in range(86, 320, 4))
    a.add(f'<g clip-path="url(#{clip})" stroke="{SIGNAL}" stroke-width="1.2" opacity="0.4">{lines}</g>')
    a.add(f'<path d="M134 128 H166" stroke="{WHITE}" stroke-width="4"/>')
    for y0, h, dx in ((138, 10, 12), (196, 8, -14), (262, 12, 10)):
        band = f'{a.cid}-b{y0}'
        a.add(f'<defs><clipPath id="{band}"><rect x="40" y="{y0}" width="220" height="{h}"/></clipPath></defs>')
        a.add(f'<g clip-path="url(#{band})"><g transform="translate({dx} 0)">' +
              ''.join(f'<polygon points="{pts(p)}" fill="{HACK}" fill-opacity="0.35" stroke="{HACK}" stroke-width="2"/>' for p in shapes) + '</g></g>')
    a.plate([(116, 318), (184, 318), (194, 332), (106, 332)], PLATE_L, sw=2.5)
    a.led(150, 320, 4.4)


def server_sentinel(a):
    """서버 파수꾼 (5): 서버 랙으로 된 파수꾼. 전략 카드가 열릴 때마다 방패가 한 겹씩 늘어난다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.04, cx=150, cy=214, dx=6)
    a.plate([(120, 312), (146, 312), (146, 338), (116, 338)], PLATE)
    a.plate([(154, 312), (180, 312), (184, 338), (154, 338)], PLATE)
    a.plate([(196, 150), (214, 150), (230, 226), (214, 230)], PLATE_L)
    a.plate([(208, 226), (236, 226), (240, 252), (212, 254)], PLATE_H, sw=2.5)
    a.plate([(110, 128), (190, 128), (198, 136), (198, 304), (190, 312), (110, 312), (102, 304), (102, 136)], PLATE_L)
    for k in range(8):
        y = 140 + k * 21
        a.add(f'<rect x="114" y="{y}" width="72" height="15" fill="{PLATE}" stroke="{PLATE_H}" stroke-width="1"/>')
        for j in range(4):
            a.add(f'<path d="M{120 + j * 6} {y + 4} V{y + 11}" stroke="{PLATE_H}" stroke-width="1.5"/>')
        col = (SIGNAL, SIGNAL_G, SIGNAL, GOLD)[k % 4]
        a.add(f'<rect x="170" y="{y + 5}" width="4" height="4" fill="{col}"/><rect x="177" y="{y + 5}" width="4" height="4" fill="{col}" opacity="0.5"/>')
    a.plate([(128, 98), (172, 98), (180, 106), (180, 128), (120, 128), (120, 106)], PLATE_H)
    a.add(f'<rect x="130" y="110" width="40" height="6" fill="{SIGNAL}"/>')
    shield = [(48, 170), (106, 170), (114, 178), (114, 262), (82, 292), (48, 262)]
    for k, op in ((2, 0.3), (1, 0.55)):
        a.outline([(x - k * 7, y - k * 7) for x, y in shield], SIGNAL, sw=2, op=op, glow=False)
    a.plate(shield, PLATE_H)
    a.outline(oct_pts(81, 222, 20), SIGNAL_G, sw=2.5, op=0.95, glow=True)
    a.led(81, 222, 5, SIGNAL_G)


def wafer(a, cx, cy, r, cid_suffix='w'):
    """무지갯빛 실리콘 웨이퍼 (둥근 판에 다이 격자, 아래쪽 평평한 노치)"""
    wid = f'{a.cid}-{cid_suffix}'
    a.add(f'<defs><linearGradient id="{wid}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a6f9a"/>'
          f'<stop offset="0.3" stop-color="#7a5fa8"/><stop offset="0.55" stop-color="#3f8f9a"/><stop offset="0.8" stop-color="#a08a4a"/>'
          f'<stop offset="1" stop-color="#5a4a7a"/></linearGradient>'
          f'<clipPath id="{wid}c"><path d="M{cx - r * 0.42:.1f} {cy + r * 0.9:.1f} A{r} {r} 0 1 1 {cx + r * 0.42:.1f} {cy + r * 0.9:.1f} Z"/></clipPath></defs>')
    a.add(f'<path d="M{cx - r * 0.42:.1f} {cy + r * 0.9:.1f} A{r} {r} 0 1 1 {cx + r * 0.42:.1f} {cy + r * 0.9:.1f} Z" fill="none" stroke="{SIGNAL}" '
          f'stroke-width="9" stroke-opacity="0.35" filter="url(#{a.cid}-blur)"/>')
    cell = max(6, r / 5)
    grid = ''.join(f'<rect x="{x:.1f}" y="{y:.1f}" width="{cell - 1.5:.1f}" height="{cell - 1.5:.1f}"/>'
                   for x in [cx - r + i * cell for i in range(int(2 * r / cell) + 1)]
                   for y in [cy - r + j * cell for j in range(int(2 * r / cell) + 1)])
    a.add(f'<g clip-path="url(#{wid}c)"><rect x="{cx - r}" y="{cy - r}" width="{2 * r}" height="{2 * r}" fill="url(#{wid}g)"/>'
          f'<g fill="#ffffff" fill-opacity="0.13" stroke="#0a0f16" stroke-width="0.6" stroke-opacity="0.5">{grid}</g>'
          f'<path d="M{cx - r} {cy - r * 0.2} L{cx + r * 0.2} {cy - r}" stroke="#ffffff" stroke-width="{r * 0.25:.1f}" opacity="0.12"/></g>')
    a.add(f'<path d="M{cx - r * 0.42:.1f} {cy + r * 0.9:.1f} A{r} {r} 0 1 1 {cx + r * 0.42:.1f} {cy + r * 0.9:.1f} Z" fill="none" stroke="{SIGNAL}" stroke-width="2.5"/>')


def wafer_mage(a):
    """웨이퍼 마도사 (6): 무지갯빛 웨이퍼를 치켜든 마도사. 웨이퍼의 빛이 상대의 검을 읽어 같은 검을 손에 짓는다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.04, cx=150, cy=214, dx=-4)
    a.plate([(132, 160), (168, 160), (204, 320), (96, 320)], PLATE_L)
    a.trace([(150, 176), (150, 300)], GOLD, sw=2)
    a.trace([(122, 300), (178, 300)], GOLD, sw=1.6)
    a.plate([(168, 176), (182, 170), (210, 136), (198, 128)], PLATE_L, sw=3)
    a.plate([(134, 112), (166, 112), (178, 128), (176, 160), (124, 160), (122, 128)], PLATE_H)
    a.add(f'<polygon points="{pts([(138, 130), (162, 130), (164, 154), (136, 154)])}" fill="{INK}"/>')
    a.led(144, 142, 2.8)
    a.led(156, 142, 2.8)
    wafer(a, 222, 104, 40)
    a.add(f'<polygon points="{pts([(196, 120), (206, 132), (102, 196), (94, 186)])}" fill="{SIGNAL}" fill-opacity="0.12"/>')
    a.plate([(112, 186), (124, 186), (112, 234), (100, 232)], PLATE_L, sw=3)
    blade = [(84, 226), (84, 132), (91, 118), (98, 132), (98, 226)]
    a.outline(blade, SIGNAL, sw=2, op=0.95, dash='5 3', glow=True, fill=SIGNAL, fop=0.1)
    a.plate([(84, 226), (84, 184), (98, 184), (98, 226)], '#8a97a8', sw=2.5)
    a.add(f'<rect x="80" y="182" width="22" height="3" fill="{SIGNAL}"/><rect x="76" y="176" width="30" height="14" fill="{SIGNAL}" opacity="0.3" filter="url(#{a.cid}-blur)"/>')
    for k in range(4):
        a.add(f'<path d="M80 {140 + k * 11} H102" stroke="{SIGNAL}" stroke-width="1" opacity="0.5"/>')
    a.plate([(70, 226), (112, 226), (112, 234), (70, 234)], PLATE_H, sw=2.5)
    a.plate([(87, 234), (95, 234), (95, 256), (87, 256)], PLATE_L, sw=2)
    a.plate(oct_pts(91, 262, 6), GOLD, edge='#fff2c4', sw=1.5, glow=False)


def compute_giant(a):
    """연산 거인 (7): 연산 코어를 품은 거인. 치켜든 손끝에서 동전이 한 번 더 돈다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.0, cx=150, cy=214, dy=6)
    a.plate([(104, 282), (140, 282), (140, 340), (100, 340)], PLATE)
    a.plate([(160, 282), (196, 282), (200, 340), (160, 340)], PLATE)
    a.plate([(66, 170), (88, 170), (84, 264), (60, 264)], PLATE_L)
    a.plate([(50, 262), (88, 262), (88, 292), (50, 292)], PLATE_H)
    a.plate([(212, 170), (234, 170), (244, 126), (226, 118)], PLATE_L)
    a.plate([(218, 98), (248, 98), (252, 122), (222, 128)], PLATE_H, sw=3)
    a.plate([(86, 150), (214, 150), (234, 170), (226, 262), (198, 284), (102, 284), (74, 262), (66, 170)], PLATE_L)
    a.add(f'<rect x="114" y="172" width="72" height="72" fill="{PLATE_H}" stroke="{SIGNAL_G}" stroke-width="2"/>')
    rr = random.Random(17)
    for i in range(4):
        for j in range(4):
            lit = rr.random() < 0.55
            a.add(f'<rect x="{118 + i * 17}" y="{176 + j * 17}" width="13" height="13" fill="{SIGNAL_G if lit else PLATE}" opacity="{0.85 if lit else 1}"/>')
    a.plate([(124, 126), (176, 126), (186, 136), (186, 154), (114, 154), (114, 136)], PLATE_H)
    for k in range(9):
        a.add(f'<path d="M{122 + k * 7} 116 V128" stroke="{SILVER}" stroke-width="3" opacity="0.75"/>')
    a.add(f'<rect x="120" y="113" width="60" height="4" fill="{SILVER}" opacity="0.6"/>')
    a.add(f'<rect x="126" y="140" width="48" height="5" fill="{SIGNAL}"/>')
    a.outline(oct_pts(204, 64, 14), GOLD, sw=2, op=0.5, dash='3 3')
    a.plate(oct_pts(234, 72, 18), GOLD, edge='#fff2c4', sw=2.5)
    a.outline(oct_pts(234, 72, 10), '#8a6a32', sw=2, op=1)
    a.trace([(198, 84), (206, 92), (216, 92)], SIGNAL, sw=2, pads=False)
    a.add(f'<polygon points="{pts([(214, 86), (222, 92), (214, 98)])}" fill="{SIGNAL}"/>')
    a.trace([(256, 60), (248, 48), (236, 46)], SIGNAL, sw=2, pads=False)


# ── 지물 ──────────────────────────────────────────

def base_station(a):
    """기지국 (지물 2): 격자 철탑 꼭대기의 안테나가 퍼뜨린 신호가 뒷면 카드의 모서리를 들춘다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.0, cx=150, cy=210)
    a.trace([(48, 334), (252, 334)], SILVER, sw=2, op=0.6, pads=False)
    a.trace([(118, 334), (142, 132)], SILVER, sw=4, pads=False)
    a.trace([(182, 334), (158, 132)], SILVER, sw=4, pads=False)
    ys = [334, 290, 250, 214, 182, 154]
    for i in range(len(ys) - 1):
        y0, y1 = ys[i], ys[i + 1]
        xl0 = 118 + (y0 - 334) / -202 * 24
        xl1 = 118 + (y1 - 334) / -202 * 24
        a.trace([(xl0, y0), (300 - xl1, y1)], SILVER, sw=1.6, op=0.8, pads=False)
        a.trace([(300 - xl0, y0), (xl1, y1)], SILVER, sw=1.6, op=0.8, pads=False)
        a.trace([(xl1, y1), (300 - xl1, y1)], SILVER, sw=2, pads=False)
    a.plate([(128, 122), (172, 122), (172, 132), (128, 132)], PLATE_H, sw=2.5)
    for x in (128, 144, 160):
        a.plate([(x, 82), (x + 12, 82), (x + 12, 122), (x, 122)], PLATE_L, sw=2.5)
    a.led(150, 74, 4, HACK)
    for k, r in enumerate((44, 68, 92)):
        for side in (1, -1):
            a.trace(bracket(150, 100, r, side), SIGNAL, sw=3 - k * 0.6, op=0.85 - k * 0.22, pads=False)
    a.card_back(214, 210, 40, 54)


def data_center(a):
    """데이터센터 (지물 3): 줄지어 선 서버 랙과 천장의 케이블 다발. 전략 카드를 더 싸게 계산한다."""
    a.substrate(n_traces=20)
    a.subject(scale=1.0, cx=150, cy=214)
    a.trace([(40, 336), (260, 336)], SILVER, sw=2, op=0.5, pads=False)
    for k in range(6):
        a.add(f'<path d="M{40 + k * 44} 336 L{20 + k * 52} 368" stroke="{SILVER}" stroke-width="1" opacity="0.35"/>')
    a.cable([(36, 110), (264, 110)], w=12)
    for x in (78, 150, 222):
        a.trace([(x, 116), (x, 140)], GOLD, sw=2, pads=False)
    rr = random.Random(22)
    for x0, y0, w, col in ((48, 160, 60, PLATE), (192, 160, 60, PLATE), (112, 140, 76, PLATE_L)):
        a.plate([(x0, y0), (x0 + w, y0), (x0 + w, 334), (x0, 334)], col, sw=2.5 if col == PLATE else 3.5)
        for j in range((334 - y0 - 14) // 13):
            y = y0 + 8 + j * 13
            a.add(f'<rect x="{x0 + 6}" y="{y}" width="{w - 12}" height="9" fill="{INK}" opacity="0.55"/>')
            for i in range(3):
                if rr.random() < 0.7:
                    col2 = rr.choice((SIGNAL, SIGNAL, SIGNAL_G, GOLD))
                    a.add(f'<rect x="{x0 + w - 12 - i * 6}" y="{y + 3}" width="3" height="3" fill="{col2}"/>')


def chip_fab(a):
    """반도체 공장 (지물 5): 노광 빛이 웨이퍼에 회로를 새기고, 똑같은 칩이 줄지어 나온다."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=210)
    a.plate([(118, 62), (182, 62), (182, 82), (172, 96), (128, 96), (118, 82)], PLATE_H)
    a.add(f'<polygon points="{pts([(132, 96), (168, 96), (214, 180), (86, 180)])}" fill="{SIGNAL}" fill-opacity="0.14"/>')
    a.trace([(132, 96), (86, 180)], SIGNAL, sw=1.4, op=0.7, pads=False, dash='4 3')
    a.trace([(168, 96), (214, 180)], SIGNAL, sw=1.4, op=0.7, pads=False, dash='4 3')
    a.plate([(78, 238), (222, 238), (232, 252), (68, 252)], PLATE, sw=2.5)
    wafer(a, 150, 196, 64)
    for k, (x, y) in enumerate(((62, 300), (110, 300), (158, 300), (206, 300))):
        a.plate([(x, y), (x + 38, y), (x + 38, y + 30), (x, y + 30)], PLATE_L if k < 3 else PLATE, sw=2.5)
        a.add(f'<rect x="{x + 11}" y="{y + 7}" width="16" height="16" fill="{PLATE_H}" stroke="{SIGNAL_G}" stroke-width="1.2"/>')
        for j in range(4):
            a.add(f'<rect x="{x + 4 + j * 9}" y="{y + 30}" width="4" height="5" fill="{SILVER}"/><rect x="{x + 4 + j * 9}" y="{y - 5}" width="4" height="5" fill="{SILVER}"/>')
    a.outline([(206, 300), (244, 300), (244, 330), (206, 330)], SIGNAL, sw=2, op=0.9, dash='4 3', glow=True)
    a.packets([(52, 288), (250, 288)], SIGNAL, n=6, size=4)


def supercomputer_center(a):
    """양자 연구소 (지물 6, 랜드마크, 2026-12-18까지 슈퍼컴퓨터 센터): 계단처럼 쌓인 연산 블록 꼭대기의 세 코어가 상대 덱 맨 위를 비춘다.
    2026-12-18 이름과 효과를 바꾸며 냉각 장치 그림을 그려 봤으나 만든 사람이 '원래 그림이 낫다'고 해 이 그림을 그대로 쓴다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.0, cx=150, cy=214)
    tiers = [(56, 300, 244, 338), (76, 262, 224, 300), (98, 226, 202, 262), (120, 192, 180, 226)]
    for i, (x0, y0, x1, y1) in enumerate(tiers):
        a.plate([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], (PLATE, PLATE_L, PLATE_L, PLATE_H)[i], sw=2.5)
        for x in range(x0 + 8, x1 - 6, 10):
            a.add(f'<rect x="{x}" y="{y0 + 8}" width="5" height="{y1 - y0 - 16}" fill="{INK}" opacity="0.5"/>')
            if (x // 10 + i) % 3 == 0:
                a.add(f'<rect x="{x + 1}" y="{y0 + 10}" width="3" height="3" fill="{SIGNAL}"/>')
    for cx, top in ((124, 150), (150, 136), (176, 150)):
        a.cable([(cx, 192), (cx, top + 12)], w=8)
        a.plate(oct_pts(cx, top, 12), PLATE_H, sw=2.5)
        a.led(cx, top, 3.6)
    a.add(f'<polygon points="{pts([(138, 128), (162, 128), (186, 98), (114, 98)])}" fill="{SIGNAL}" fill-opacity="0.12"/>')
    a.card_back(124, 46, 52, 50)


# ── 전략 ──────────────────────────────────────────

def figure_outline(cx, base, s=1.0, face=1):
    """예측 화면 속 유닛의 윤곽 (가로·세로·45도)"""
    p = [(-10, -84), (10, -84), (16, -78), (16, -62), (30, -58), (36, -36), (26, -36), (22, -48), (18, -48), (20, 0),
         (6, 0), (0, -24), (-6, 0), (-20, 0), (-18, -48), (-22, -48), (-26, -36), (-36, -36), (-30, -58), (-16, -62), (-16, -78)]
    return [(cx + face * x * s, base + y * s) for x, y in p]


def simulation(a):
    """시뮬레이션 (전략 1): 격자 바닥 위에서 다음 결투를 미리 계산한다. 두 윤곽과 떨어질 동전의 궤적."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=214)
    for k in range(7):
        y = 262 + k * 12
        a.add(f'<path d="M40 {y} H260" stroke="{SIGNAL}" stroke-width="1" opacity="{0.15 + k * 0.05:.2f}"/>')
    for k in range(-5, 6):
        a.add(f'<path d="M{150 + k * 14} 262 L{150 + k * 40} 340" stroke="{SIGNAL}" stroke-width="1" opacity="0.3"/>')
    a.outline(figure_outline(96, 300, 1.05), SIGNAL, sw=2, op=0.95, dash='5 3', glow=True, fill=SIGNAL, fop=0.08)
    a.outline(figure_outline(204, 300, 1.05, -1), HACK, sw=2, op=0.85, dash='5 3', glow=True, fill=HACK, fop=0.06)
    a.trace([(118, 216), (132, 150), (150, 120), (168, 150), (182, 216)], GOLD, sw=1.6, op=0.8, pads=False, dash='3 4')
    a.plate(oct_pts(150, 112, 16), GOLD, edge='#fff2c4', sw=2.5)
    a.outline(oct_pts(150, 112, 9), '#8a6a32', sw=2, op=1)
    for k, h in enumerate((34, 20, 46)):
        a.add(f'<rect x="{56 + k * 14}" y="{96 - h}" width="9" height="{h}" fill="{SIGNAL}" opacity="0.75"/>')
    a.add(f'<path d="M52 98 H100" stroke="{SIGNAL}" stroke-width="1.5" opacity="0.6"/>')


def decoy_signal(a):
    """미끼 신호 (전략 0): 레이더 화면 가득 반짝이는 점들. 모두 속이 빈 가짜 신호다."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=210)
    a.plate(oct_pts(150, 206, 108), '#0d1a2a', edge=SIGNAL, sw=3)
    for r in (80, 54, 28):
        a.outline(oct_pts(150, 206, r), SIGNAL, sw=1.2, op=0.35)
    a.add(f'<polygon points="{pts([(150, 206), (250, 166), (250, 206)])}" fill="{SIGNAL}" fill-opacity="0.22"/>')
    a.trace([(150, 206), (250, 166)], SIGNAL, sw=2.5, op=0.95, pads=False)
    rr = random.Random(33)
    for _ in range(9):
        x, y = rr.uniform(78, 222), rr.uniform(134, 278)
        sz = rr.uniform(9, 16)
        col = rr.choice((SIGNAL, SIGNAL, HACK, SIGNAL_G))
        a.outline([(x - sz / 2, y - sz / 2), (x + sz / 2, y - sz / 2), (x + sz / 2, y + sz / 2), (x - sz / 2, y + sz / 2)], col, sw=2,
                  op=0.95, dash='3 2', glow=True)
    a.led(150, 206, 3.4)


def reboot(a):
    """재부팅 (전략 1): 커다란 전원 표시와 차오르는 부팅 막대. 유닛을 처음 상태로 되돌린다."""
    a.substrate(n_traces=20)
    a.subject(scale=1.0, cx=150, cy=206)
    ring = oct_pts(150, 194, 70)
    arc = [ring[k % 8] for k in (6, 7, 0, 1, 2, 3, 4, 5)]
    gap_l = ((ring[5][0] + ring[6][0]) / 2 - 8, (ring[5][1] + ring[6][1]) / 2 + 3)
    gap_r = ((ring[6][0] + ring[7][0]) / 2 + 8, (ring[6][1] + ring[7][1]) / 2 + 3)
    arc = [gap_r] + [ring[k] for k in (7, 0, 1, 2, 3, 4, 5)] + [gap_l]
    a.cable(arc, w=14)
    a.cable([(150, 110), (150, 196)], w=14)
    for k in range(8):
        lit = k < 5
        a.add(f'<rect x="{78 + k * 18.5:.1f}" y="300" width="14" height="18" fill="{SIGNAL_G if lit else PLATE}" '
              f'stroke="{SIGNAL_G}" stroke-width="1.2" opacity="{0.9 if lit else 0.6}"/>')
    a.add(f'<rect x="72" y="294" width="156" height="30" fill="none" stroke="{SILVER}" stroke-width="2" opacity="0.7"/>')


def compute_boost(a):
    """연산 가속 (전략 1): 점점 빨라지는 시계 신호. 내 신호 묶음이 상대 것보다 먼저 도착한다."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=210)
    x, hi, ptsw, period = 40, True, [(40, 176)], 64
    while x < 262:
        y = 124 if hi else 176
        ptsw.append((x, y))
        x = min(262, x + period / 2)
        ptsw.append((x, y))
        hi = not hi
        period = max(10, period * 0.78)
    a.add('<path d="M' + ' L'.join(f'{px:.1f} {py:.1f}' for px, py in ptsw) + f'" fill="none" stroke="{SIGNAL}" stroke-width="9" stroke-opacity="0.35" filter="url(#{a.cid}-blur)"/>')
    a.trace(ptsw, SIGNAL, sw=3, pads=False)
    a.trace([(40, 236), (262, 236)], SILVER, sw=1.5, op=0.5, pads=False)
    a.trace([(40, 292), (262, 292)], SILVER, sw=1.5, op=0.5, pads=False)
    for k in range(3):
        x0 = 186 + k * 16
        a.add(f'<polygon points="{pts([(x0, 224), (x0 + 12, 236), (x0, 248), (x0 + 6, 236)])}" fill="{SIGNAL_G}" opacity="{0.5 + k * 0.25:.2f}"/>')
    a.plate([(230, 226), (252, 226), (258, 236), (252, 246), (230, 246)], SIGNAL_G, edge='#d8ffe8', sw=2)
    a.plate([(112, 282), (134, 282), (140, 292), (134, 302), (112, 302)], '#6b4a62', edge=HACK, sw=2, glow=False)
    a.packets([(60, 236), (176, 236)], SIGNAL_G, n=4, size=4)
    a.packets([(60, 292), (104, 292)], HACK, n=2, size=4)


# ── 특수 ──────────────────────────────────────────

def chip_body(a, x, y, w, h, col=PLATE_L, pins=6):
    a.plate([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], col)
    step = w / (pins + 1)
    for k in range(1, pins + 1):
        px = x + k * step - 3
        a.add(f'<rect x="{px:.1f}" y="{y - 8}" width="6" height="8" fill="{SILVER}"/><rect x="{px:.1f}" y="{y + h}" width="6" height="8" fill="{SILVER}"/>')


def upgrade(a):
    """업그레이드 (특수 2): 칩 위로 겹겹이 솟는 화살 꺾쇠. 한 단계 큰 칩의 윤곽이 뒤에서 기다린다."""
    a.substrate(n_traces=20)
    a.subject(scale=1.0, cx=150, cy=214)
    a.outline([(78, 196), (222, 196), (222, 318), (78, 318)], SIGNAL, sw=2, op=0.6, dash='6 4')
    chip_body(a, 100, 232, 100, 70)
    a.add(f'<rect x="128" y="246" width="44" height="42" fill="{PLATE_H}" stroke="{SIGNAL_G}" stroke-width="1.5"/>')
    for k, (y, w) in enumerate(((210, 40), (176, 54), (140, 68))):
        a.add(f'<polygon points="{pts([(150 - w, y + 16), (150, y - 16), (150 + w, y + 16), (150 + w, y + 30), (150, y), (150 - w, y + 30)])}" '
              f'fill="{SIGNAL_G}" opacity="{0.45 + k * 0.25:.2f}" filter="url(#{a.cid}-blur)"/>')
        a.add(f'<polygon points="{pts([(150 - w, y + 16), (150, y - 16), (150 + w, y + 16), (150 + w, y + 30), (150, y), (150 - w, y + 30)])}" '
              f'fill="{SIGNAL_G}" opacity="{0.45 + k * 0.25:.2f}"/>')


def bug_figure(a, ox, oy, s, ghost=False):
    """복제 카드의 대상: 작은 칩 벌레 (ghost면 윤곽만)"""
    def T(p):
        return [(ox + (x - 150) * s, oy + (y - 220) * s) for x, y in p]
    body = [(118, 182), (182, 182), (190, 190), (190, 264), (182, 272), (118, 272), (110, 264), (110, 190)]
    head = [(128, 150), (172, 150), (180, 158), (180, 180), (120, 180), (120, 158)]
    for y in (198, 226, 254):
        for side in (1, -1):
            x0 = 150 + side * 40
            a.trace(T([(x0, y), (x0 + side * 26, y), (x0 + side * 38, y + 12)]), SIGNAL if ghost else SILVER, sw=5 * s,
                    op=0.6 if ghost else 1, pads=False, dash='4 3' if ghost else None)
    if ghost:
        a.outline(T(body), SIGNAL, sw=2, op=0.95, dash='5 3', glow=True, fill=SIGNAL, fop=0.08)
        a.outline(T(head), SIGNAL, sw=2, op=0.95, dash='5 3', glow=True, fill=SIGNAL, fop=0.08)
    else:
        a.plate(T(body), PLATE_L, sw=3)
        a.plate(T(head), PLATE_H, sw=3)
        a.add(f'<rect x="{ox - 18 * s:.1f}" y="{oy - 20 * s:.1f}" width="{36 * s:.1f}" height="{52 * s:.1f}" fill="{PLATE_H}" stroke="{SIGNAL_G}" stroke-width="1.2"/>')
        a.led(ox - 12 * s, oy - 54 * s, 3.2 * s)
        a.led(ox + 12 * s, oy - 54 * s, 3.2 * s)


def replicate(a):
    """복제 (특수 2): 왼쪽의 유닛을 훑은 빛이 오른쪽에 똑같은 유닛을 아래에서부터 쌓아 올린다."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=214)
    bug_figure(a, 82, 226, 0.7)
    bug_figure(a, 218, 226, 0.7, ghost=True)
    clip = f'{a.cid}-built'
    a.add(f'<defs><clipPath id="{clip}"><rect x="152" y="232" width="130" height="130"/></clipPath></defs><g clip-path="url(#{clip})">')
    bug_figure(a, 218, 226, 0.7)
    a.add('</g>')
    a.add(f'<rect x="150" y="229" width="128" height="4" fill="{SIGNAL}"/>')
    a.add(f'<rect x="150" y="223" width="128" height="16" fill="{SIGNAL}" opacity="0.35" filter="url(#{a.cid}-blur)"/>')
    a.add(f'<polygon points="{pts([(130, 150), (130, 300), (156, 284), (156, 166)])}" fill="{SIGNAL}" fill-opacity="0.1"/>')
    a.packets([(120, 126), (180, 126)], SIGNAL, n=4, size=5)


def overclock(a):
    """오버클럭 (특수 1): 바늘이 붉은 끝까지 넘어간 계기판 아래, 열기를 뿜는 칩."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=214)
    a.add(f'<circle cx="150" cy="252" r="70" fill="{HEAT}" opacity="0.35" filter="url(#{a.cid}-blur)"/>')
    chip_body(a, 96, 210, 108, 84, PLATE_L, pins=7)
    a.add(f'<rect x="124" y="230" width="52" height="44" fill="{PLATE_H}" stroke="{HEAT}" stroke-width="2"/>')
    for k in range(4):
        x = 104 + k * 30
        a.trace([(x, 196), (x + 8, 188), (x, 180), (x + 8, 172)], HEAT, sw=2.5, op=0.8 - k * 0.05, pads=False)
    g = oct_pts(150, 132, 66, 66)
    arc = [g[k] for k in (4, 5, 6, 7, 0)]
    cols = (SIGNAL_G, SIGNAL_G, GOLD, HEAT)
    for k in range(4):
        a.trace([arc[k], arc[k + 1]], cols[k], sw=8, pads=False)
    a.trace([(150, 132), (206, 120)], WHITE, sw=4, pads=False)
    a.add(f'<circle cx="150" cy="132" r="7" fill="{PLATE_H}" stroke="{WHITE}" stroke-width="2"/>')


def patch(a):
    """과부하 (특수 1, 옛 패치): 아래의 달아오른 칩이 위에 나란히 선 상대 칩 넷(판의 네 칸)으로
    번개 배선을 한꺼번에 쏜다. 상대 유닛 모두 체력 −1. 상대는 자홍 테두리, 맞은 자리에 불꽃."""
    a.substrate(n_traces=16)
    a.subject(scale=1.0, cx=150, cy=200)
    a.add(f'<circle cx="150" cy="262" r="64" fill="{HEAT}" opacity="0.38" filter="url(#{a.cid}-blur)"/>')
    chip_body(a, 104, 228, 92, 70, PLATE_L, pins=6)
    a.add(f'<rect x="128" y="246" width="44" height="34" fill="{PLATE_H}" stroke="{HEAT}" stroke-width="2.4"/>')
    a.led(150, 263, 4.2, HEAT)
    xs = (66, 122, 178, 234)
    for x in xs:
        a.plate([(x - 22, 96), (x + 22, 96), (x + 22, 132), (x - 22, 132)], PLATE, edge=HACK, sw=2.6, glow=False)
    # 번개 배선: 칩 위쪽에서 각 칸으로, 가로·세로·45도 지그재그
    paths = [
        [(126, 222), (126, 204), (110, 188), (96, 188), (80, 172), (80, 158), (66, 144), (66, 136)],
        [(140, 222), (140, 200), (130, 190), (130, 172), (122, 164), (122, 136)],
        [(160, 222), (160, 200), (170, 190), (170, 172), (178, 164), (178, 136)],
        [(174, 222), (174, 204), (190, 188), (204, 188), (220, 172), (220, 158), (234, 144), (234, 136)],
    ]
    for pts in paths:
        a.trace(pts, HEAT, sw=9, op=0.5, pads=False)
        a.trace(pts, WHITE, sw=3, pads=False)
    for x in xs:
        for dx, dy in ((-9, -9), (9, -9), (-11, 0), (11, 0), (0, -12)):
            a.trace([(x, 114), (x + dx, 114 + dy)], WHITE, sw=1.6, op=0.85, pads=False)
        a.led(x, 114, 4, HACK)


# ── 초상 (지휘관) ──────────────────────────────────
# 판 위 장부와 결투 무대의 둥근 초상. 화면이 (150,170) 중심, 반지름 약 120의 원으로 자른다. 얼굴은 y 120~200.

def hero_silicon(a):
    """연산관 세오: 두건을 쓴 예언자이자 기록관. 그늘진 얼굴에 차가운 신호 눈, 이마에 박힌 칩(제3의 눈)에서 배선이 두건을 타고 오른다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.0, cx=150, cy=176)
    # 망토
    a.plate([(96, 222), (204, 222), (250, 268), (260, 380), (40, 380), (50, 268)], PLATE)
    a.trace([(150, 236), (150, 300), (126, 324), (126, 370)], GOLD, sw=2)
    a.trace([(150, 300), (174, 324), (174, 370)], GOLD, sw=2)
    a.trace([(80, 270), (106, 296), (106, 352)], COPPER, sw=1.6, op=0.8)
    a.trace([(220, 270), (194, 296), (194, 352)], COPPER, sw=1.6, op=0.8)
    a.led(150, 300, 3.6, SIGNAL_G)
    # 두건
    a.plate([(122, 76), (178, 76), (214, 112), (214, 196), (236, 236), (64, 236), (86, 196), (86, 112)], PLATE_L)
    a.add(f'<polygon points="{pts([(124, 112), (176, 112), (192, 128), (192, 200), (170, 222), (130, 222), (108, 200), (108, 128)])}" fill="{INK}"/>')
    # 얼굴: 가면 판과 신호 눈
    a.plate([(132, 142), (168, 142), (178, 152), (178, 182), (162, 204), (138, 204), (122, 182), (122, 152)], PLATE_H, sw=2.5)
    for ex in (128, 158):
        a.add(f'<rect x="{ex - 2}" y="157" width="18" height="9" fill="{SIGNAL}" fill-opacity="0.35" filter="url(#{a.cid}-blur)"/>'
              f'<polygon points="{pts([(ex, 160), (ex + 14, 160), (ex + 12, 164), (ex + 2, 164)])}" fill="{SIGNAL}"/>')
    a.add(f'<path d="M150 168 V182 L145 186 M142 194 H158" fill="none" stroke="{INK}" stroke-width="2.2" stroke-linejoin="miter"/>')
    a.add(f'<path d="M128 172 L134 178 M172 172 L166 178" stroke="{PLATE}" stroke-width="2"/>')
    # 이마의 칩 (제3의 눈)과 두건을 타고 오르는 배선
    chip_body(a, 138, 124, 24, 16, PLATE_H, pins=3)
    a.led(150, 132, 3.6, HACK)
    a.trace([(150, 116), (150, 96), (170, 76)], GOLD, sw=2)
    a.trace([(138, 120), (118, 100), (104, 100)], GOLD, sw=1.6)
    a.trace([(162, 120), (182, 100), (196, 100)], GOLD, sw=1.6)
    a.packets([(150, 116), (150, 96), (170, 76)], SIGNAL, n=2, size=4)


def hero_rico(a):
    """회로 마술사 리코: 장난스럽지만 차가운 사기꾼. 상대의 수를 읽고 그 카드를 '빌려' 쓴다(해킹).
    반은 신호 청록, 반은 해킹 자홍인 두 빛깔 얼굴, 검은 눈가리개 사이로 어긋난 두 눈, 한쪽으로 치켜 올라간 비뚤어진 웃음,
    한쪽으로 날카롭게 넘긴 머리. 위로 편 손바닥 위에 상대의 카드(자홍 테)가 떠 있다. 높은 깃의 망토와 자홍 테의 긴 넥타이 (2026-12-05 만든 사람: '나비넥타이 말고 긴 넥타이로').
    기판은 복제 계열 die. 세오(두건, 갸름한 가면, 이마의 칩, midnight)와 갈리게: 두건 대신 넘긴 머리와 눈가리개, 두 빛깔 얼굴, 손의 카드."""
    a.substrate(n_traces=22)
    a.subject(scale=1.0, cx=150, cy=176)
    # 망토와 높은 깃
    a.plate([(96, 228), (204, 228), (250, 272), (260, 380), (40, 380), (50, 272)], PLATE)
    a.plate([(98, 232), (70, 170), (124, 208), (134, 236)], PLATE_L)
    a.plate(mirror([(98, 232), (70, 170), (124, 208), (134, 236)]), PLATE_L)
    # 셔츠 앞섶 (긴 넥타이가 들어가게 깊은 V), 회로는 V 끝에서 갈라진다
    a.plate([(126, 230), (174, 230), (150, 318)], PLATE_H, sw=2.5)
    a.trace([(150, 318), (130, 338), (130, 370)], GOLD, sw=2)
    a.trace([(150, 318), (170, 338), (170, 370)], GOLD, sw=2)
    # 긴 넥타이 (자홍 테): 작은 매듭, 아래로 넓어지다 뾰족하게 끝나는 날, 비스듬한 신호 줄무늬
    a.plate([(143, 228), (157, 228), (154, 242), (146, 242)], PLATE_L, edge=HACK, sw=2.5)
    a.plate([(146, 242), (154, 242), (163, 302), (150, 318), (137, 302)], PLATE_L, edge=HACK, sw=2.5)
    for y in (258, 276, 294):
        a.trace([(142 + (y - 242) * 0.12, y + 6), (158 - (242 - y) * -0.12, y - 6)], HACK, sw=1.4, op=0.7, pads=False)
    a.led(150, 235, 2.6, HACK)
    # 목
    a.plate([(140, 200), (160, 200), (160, 228), (140, 228)], PLATE, sw=2.5, glow=False)
    # 두 빛깔 얼굴: 왼쪽 반은 신호 청록, 오른쪽 반은 해킹 자홍. 턱으로 좁아진다
    a.plate([(150, 124), (126, 124), (116, 134), (116, 170), (142, 208), (150, 208)], PLATE_H, edge=SIGNAL, sw=2.5)
    a.plate([(150, 124), (174, 124), (184, 134), (184, 170), (158, 208), (150, 208)], PLATE_L, edge=HACK, sw=2.5)
    # 한쪽으로 날카롭게 넘긴 머리 (45도 날 하나)
    a.plate([(110, 146), (110, 112), (128, 94), (168, 94), (214, 70), (196, 112), (190, 132), (178, 120), (150, 118), (126, 126), (118, 146)], PLATE_L)
    a.trace([(124, 110), (166, 104), (196, 88)], SIGNAL, sw=1.4, op=0.6, pads=False)
    # 눈가리개와 어긋난 두 눈 (바깥 끝이 치켜 올라간다)
    a.add(f'<polygon points="{pts([(108, 150), (130, 146), (150, 152), (170, 146), (192, 140), (196, 152), (186, 166), (150, 166), (114, 166), (104, 158)])}" fill="{INK}"/>')
    for (x0, x1), col in (((124, 142), SIGNAL), ((158, 176), HACK)):
        a.add(f'<rect x="{x0 - 2}" y="152" width="{x1 - x0 + 4}" height="10" fill="{col}" fill-opacity="0.4" filter="url(#{a.cid}-blur)"/>')
    a.add(f'<polygon points="{pts([(124, 158), (138, 158), (142, 154), (142, 160), (126, 162)])}" fill="{SIGNAL}"/>')
    a.add(f'<polygon points="{pts([(158, 154), (170, 154), (178, 148), (176, 156), (160, 160)])}" fill="{HACK}"/>')
    # 비뚤어진 웃음: 한쪽으로 치켜 올라간 신호 선
    a.add(f'<path d="M134 186 H156 L168 174" fill="none" stroke="{SIGNAL}" stroke-width="7" stroke-opacity="0.45" filter="url(#{a.cid}-blur)"/>')
    a.add(f'<path d="M134 186 H156 L168 174" fill="none" stroke="{SIGNAL}" stroke-width="2.6" stroke-linejoin="miter"/>')
    # 위로 편 손바닥 위에 상대의 카드가 떠 있다 (V자 두 손가락은 '이상하다'는 평으로 바꿈, 2026-12-04)
    cx0, cy0, cw, ch = 204, 92, 38, 50
    a.add(f'<rect x="{cx0 - 6}" y="{cy0 - 6}" width="{cw + 12}" height="{ch + 12}" fill="{HACK}" opacity="0.35" filter="url(#{a.cid}-blur)"/>')
    a.plate([(cx0, cy0), (cx0 + cw, cy0), (cx0 + cw, cy0 + ch), (cx0, cy0 + ch)], '#141b2a', edge=HACK, sw=2.5, glow=False)
    a.outline([(cx0 + 6, cy0 + 6), (cx0 + cw - 6, cy0 + 6), (cx0 + cw - 6, cy0 + ch - 6), (cx0 + 6, cy0 + ch - 6)], HACK, sw=1, op=0.6)
    a.plate(oct_pts(cx0 + cw / 2, cy0 + ch / 2 - 4, 9), PLATE_H, edge=HACK, sw=2, glow=False)
    a.led(cx0 + cw / 2, cy0 + ch / 2 - 4, 3.2, HACK)
    for k, x in enumerate((210, 223, 236)):
        a.trace([(x, 164), (x, 148)], HACK, sw=1.4, op=0.75 - k * 0.1, pads=False, dash='3 3')
    a.packets([(206, 156), (242, 156)], '#ffd1f5', n=3, size=3)
    a.plate([(236, 300), (214, 194), (232, 188), (254, 290)], PLATE_L)
    a.plate([(196, 176), (204, 168), (244, 168), (250, 174), (242, 186), (204, 186)], PLATE_H, sw=2.5)
    a.plate([(186, 166), (198, 166), (204, 176), (196, 184), (188, 178)], PLATE_H, sw=2.2)
    a.plate([(242, 154), (250, 154), (252, 170), (244, 174)], PLATE_H, sw=2.2)


# ── 시즌 1 '별이 지는 밤': 탐사선, 궤도 계산, 예측 ──────────

def turn45(points, cx, cy, k=1):
    """원점 기준으로 지은 판을 45도의 k배만큼 돌려 (cx, cy)로 옮긴다. 가로·세로·45도 규칙은 그대로 남는다."""
    c, s = math.cos(math.radians(45 * k)), math.sin(math.radians(45 * k))
    return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in points]


def orbit_pts(cx, cy, hw, hh, c):
    """궤도: 모서리를 45도로 깎은 납작한 팔각 고리 (반너비 hw, 반높이 hh, 깎기 c)"""
    return [(cx - hw + c, cy - hh), (cx + hw - c, cy - hh), (cx + hw, cy - hh + c), (cx + hw, cy + hh - c),
            (cx + hw - c, cy + hh), (cx - hw + c, cy + hh), (cx - hw, cy + hh - c), (cx - hw, cy - hh + c)]


def cap(cx, cy, r):
    """위로 퍼지는 신호의 한 겹 (팔각형의 위쪽 세 변)"""
    return [(cx - r * 0.714, cy - r * 0.7), (cx - r * 0.414, cy - r), (cx + r * 0.414, cy - r), (cx + r * 0.714, cy - r * 0.7)]


def space_probe(a):
    """궤도 요격기 (7, 비행. 카드 ID는 탐사선이던 때 그대로): 위에서 내려다본 삼각 날개 전투기가 오른쪽 위로 비스듬히 난다.
    화살촉 같은 기수와 그 끝의 포, 겹겹의 장갑판과 두꺼운 날개 뿌리, 밝은 조종석, 날개 끝과 날개 앞의 포 넷, 쌍발 엔진과 분사 자국.
    (2026-12-31 만든 사람: 탐사선이 생물처럼 싸우는 게 어색하다, 전투기나 우주선 느낌으로)"""
    a.substrate(n_traces=22)
    a.subject(scale=1.0, cx=150, cy=200)
    ox, oy = 150, 200

    def T(p):
        return turn45(p, ox, oy, 1)

    # 분사 자국
    for s in (1, -1):
        a.trace(T([(s * 24, 84), (s * 24, 122)]), SIGNAL, sw=3, op=0.7, pads=False, dash='7 6')
        a.add(f'<polygon points="{pts(T([(s * 10, 66), (s * 38, 66), (s * 38, 76), (s * 24, 90), (s * 10, 76)]))}" fill="{SIGNAL}" opacity="0.5" filter="url(#{a.cid}-blur)"/>')
        a.add(f'<polygon points="{pts(T([(s * 17, 66), (s * 31, 66), (s * 31, 71), (s * 24, 78), (s * 17, 71)]))}" fill="{WHITE}" opacity="0.9"/>')
    # 포신: 기수 끝, 날개 끝, 날개 앞
    a.trace(T([(0, -118), (0, -136)]), SILVER, sw=5, pads=False)
    a.trace(T([(0, -136), (0, -142)]), GOLD, sw=5, pads=False)
    for s in (1, -1):
        a.trace(T([(s * 104.5, -12), (s * 104.5, -38)]), SILVER, sw=5, pads=False)
        a.trace(T([(s * 104.5, -38), (s * 104.5, -44)]), GOLD, sw=5, pads=False)
        a.trace(T([(s * 60, -52), (s * 60, -80)]), SILVER, sw=4, pads=False)
        a.trace(T([(s * 60, -80), (s * 60, -85)]), GOLD, sw=4, pads=False)
    # 삼각 날개: 바깥 장갑 테, 한 겹 올라온 안쪽 장갑, 두꺼운 날개 뿌리
    a.plate(T([(0, -120), (112, -8), (112, 28), (-112, 28), (-112, -8)]), PLATE_L)
    a.plate(T([(0, -92), (80, -12), (80, 28), (-80, 28), (-80, -12)]), PLATE_H, sw=2.5, glow=False)
    for s in (1, -1):
        a.plate(T([(s * 16, -76), (s * 46, -46), (s * 46, 28), (s * 16, 28)]), PLATE_L, sw=2.5, glow=False)
        a.plate(T([(s * 97, -14), (s * 112, -14), (s * 112, 38), (s * 97, 38)]), PLATE_H, sw=2.5)
        a.plate(T([(s * 53, -56), (s * 67, -56), (s * 67, -30), (s * 53, -30)]), PLATE_H, sw=2, glow=False)
        a.trace(T([(s * 50, 6), (s * 93, 6)]), SIGNAL, sw=1.2, op=0.6, pads=False)
    # 쌍발 엔진
    for s in (1, -1):
        a.plate(T([(s * 8, 16), (s * 40, 16), (s * 40, 66), (s * 8, 66)]), PLATE_L, sw=3)
        a.add(f'<polygon points="{pts(T([(s * 14, 59), (s * 34, 59), (s * 34, 66), (s * 14, 66)]))}" fill="{SILVER}"/>')
    # 등뼈 장갑과 조종석
    a.plate(T([(0, -106), (18, -88), (18, 38), (-18, 38), (-18, -88)]), PLATE_H)
    a.trace(T([(0, -24), (0, 28)]), GOLD, sw=2)
    a.plate(T([(0, -84), (10, -74), (10, -48), (0, -38), (-10, -48), (-10, -74)]), SIGNAL_G, edge='#d8ffe8', sw=2)
    a.trace(T([(-3, -70), (-3, -52)]), WHITE, sw=1.6, op=0.9, pads=False)


def space_probe_b(a):
    """궤도 요격기 B안 (쓰지 않는 후보): 옆에서 비껴 본 건십이 오른쪽 위로 솟는다. 쐐기 기수의 두꺼운 선체에 겹친 장갑 띠,
    등의 포탑과 긴 포신, 기수 비탈의 조종석, 가까운 쪽 날개와 그 아래 포, 꼬리날개, 위아래로 쌓인 엔진 둘과 분사 자국."""
    a.substrate(n_traces=22)
    a.subject(scale=1.0, cx=150, cy=200)
    ox, oy = 150, 184

    def T(p):
        return turn45(p, ox, oy, -1)

    # 분사 자국
    for v in (-11, 15):
        a.trace(T([(-128, v), (-142, v)]), SIGNAL, sw=3, op=0.7, pads=False, dash='7 6')
        a.add(f'<polygon points="{pts(T([(-120, v - 9), (-126, v - 9), (-135, v), (-126, v + 9), (-120, v + 9)]))}" fill="{SIGNAL}" opacity="0.5" filter="url(#{a.cid}-blur)"/>')
        a.add(f'<polygon points="{pts(T([(-122, v - 5), (-125, v - 5), (-130, v), (-125, v + 5), (-122, v + 5)]))}" fill="{WHITE}" opacity="0.9"/>')
    # 꼬리날개, 엔진 둘
    a.plate(T([(-92, -26), (-92, -56), (-76, -56), (-46, -26)]), PLATE)
    for v in (-11, 15):
        a.plate(T([(-122, v - 11), (-98, v - 11), (-98, v + 11), (-122, v + 11)]), PLATE_L, sw=3)
        a.add(f'<polygon points="{pts(T([(-122, v - 8), (-116, v - 8), (-116, v + 8), (-122, v + 8)]))}" fill="{SILVER}"/>')
    # 선체(쐐기 기수)와 아래쪽 장갑 띠
    a.plate(T([(-100, -26), (76, -26), (128, 26), (-88, 26), (-100, 14)]), PLATE_L)
    a.plate(T([(-88, 6), (108, 6), (128, 26), (-88, 26)]), PLATE_H, sw=2.5, glow=False)
    for u in (-60, -20, 20):
        a.trace(T([(u, -26), (u, 6)]), SIGNAL, sw=1.2, op=0.6, pads=False)
    a.trace(T([(-84, -10), (-32, -10)]), GOLD, sw=1.6)
    # 윗갑판, 등의 포탑과 포신
    a.plate(T([(-60, -26), (-48, -38), (26, -38), (38, -26)]), PLATE_H, sw=2.5)
    a.trace(T([(-8, -44), (50, -44)]), SILVER, sw=5, pads=False)
    a.trace(T([(50, -44), (56, -44)]), GOLD, sw=5, pads=False)
    a.plate(T([(-34, -50), (-8, -50), (-8, -38), (-34, -38)]), PLATE_L, sw=2.5)
    # 조종석: 기수 비탈의 앞유리
    a.plate(T([(48, -26), (76, -26), (96, -6), (68, -6)]), SIGNAL_G, edge='#d8ffe8', sw=2)
    # 가까운 쪽 날개와 그 아래 포
    a.plate(T([(52, 8), (0, 60), (-58, 60), (-58, 44), (-22, 8)]), PLATE_H)
    a.trace(T([(16, 60), (50, 60)]), SILVER, sw=5, pads=False)
    a.trace(T([(50, 60), (56, 60)]), GOLD, sw=5, pads=False)
    a.plate(T([(-62, 52), (8, 52), (16, 60), (8, 68), (-62, 68)]), PLATE_L, sw=3)


def probe_rover(a):
    """탐사 로버 (1): 바퀴 여섯의 작은 행성 탐사차. 카메라 돛대로 앞을 보고, 등의 작은 접시로 위(고향)에 신호를 올려 보낸다.
    쓰러지면 그 신호를 받고 다음 유닛이 온다."""
    a.substrate(n_traces=22)
    a.subject(scale=1.1, cx=150, cy=206, dx=-3, dy=-20)
    a.trace([(56, 300), (250, 300)], SILVER, sw=2, op=0.5, pads=False)
    # 위로 올라가는 신호
    for k, r in enumerate((22, 37, 52)):
        a.trace(cap(110, 166, r), SIGNAL, sw=3.2 - k * 0.6, op=0.95 - k * 0.2, pads=False)
    # 뒤쪽 바퀴 셋
    for x in (92, 150, 208):
        a.plate(oct_pts(x + 9, 274, 15), PLATE, sw=2, glow=False)
    # 서스펜션
    a.trace([(92, 281), (104, 269), (138, 269), (150, 281)], SILVER, sw=4, pads=False)
    a.trace([(121, 269), (133, 257), (190, 257), (208, 275), (208, 281)], SILVER, sw=4, pads=False)
    a.trace([(133, 257), (133, 246)], SILVER, sw=4, pads=False)
    # 앞쪽 바퀴 셋
    for x in (92, 150, 208):
        a.plate(oct_pts(x, 281, 17), PLATE_H, sw=3)
        a.add(f'<circle cx="{x}" cy="281" r="3.4" fill="{GOLD}"/>')
    # 카메라 돛대: 가는 목 위의 카메라 상자, 앞쪽에 렌즈 하나
    a.plate([(183, 216), (191, 216), (191, 172), (183, 172)], PLATE, sw=2.5)
    a.plate([(168, 148), (204, 148), (204, 152), (214, 152), (214, 168), (204, 168), (204, 172), (168, 172)], PLATE_H, sw=3)
    a.add(f'<rect x="174" y="154" width="14" height="4" fill="{SIGNAL}" opacity="0.8"/>')
    a.led(206, 160, 4.4)
    # 접시
    a.trace([(110, 216), (110, 198)], SILVER, sw=4, pads=False)
    a.trace([(96, 180), (110, 166), (124, 180)], SILVER, sw=2, pads=False)
    a.plate([(84, 180), (136, 180), (136, 186), (124, 198), (96, 198), (84, 186)], PLATE_H, sw=3)
    a.led(110, 165, 3.2)
    # 차체
    a.plate([(84, 216), (198, 216), (212, 230), (212, 240), (204, 248), (92, 248), (84, 240)], PLATE_L)
    a.trace([(96, 236), (160, 236), (170, 226), (196, 226)], GOLD, sw=2)
    for x in (100, 116, 132):
        a.add(f'<rect x="{x}" y="223" width="10" height="6" fill="{SIGNAL_G}" opacity="0.85"/>')


def ring_walk(points):
    """닫힌 꺾은선을 길이로 걷는 도구: at(d) → (점, 방향), cut(d0, d1) → 그 구간의 꺾은선"""
    n = len(points)
    lens = [math.hypot(points[(i + 1) % n][0] - points[i][0], points[(i + 1) % n][1] - points[i][1]) for i in range(n)]
    total = sum(lens)

    def at(d):
        d %= total
        for i in range(n):
            if d <= lens[i]:
                (x0, y0), (x1, y1) = points[i], points[(i + 1) % n]
                t = d / lens[i]
                return (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t), ((x1 - x0) / lens[i], (y1 - y0) / lens[i])
            d -= lens[i]
        return points[0], (1, 0)

    def cut(d0, d1):
        out = [at(d0)[0]]
        start = d0 - d0 % total
        for lap in range(3):
            acc = start + lap * total
            for i in range(n):
                if d0 < acc < d1:
                    out.append(points[i])
                acc += lens[i]
        out.append(at(d1)[0])
        return out

    return total, at, cut


def orbit_calc_a(a):
    """궤도 계산 A안 (쓰지 않는 후보, 비교용으로 남김): 연산 코어를 한 초점에 두고 도는 세 겹의 기울어진 궤도.
    천체마다 지나온 길은 밝은 신호 선, 셈해 낸 앞길은 눈금 찍힌 초록 점선, 그 끝에 다음 자리의 점선 윤곽.
    작은 그림에서 고리가 서로 어긋나 소용돌이·클립처럼 읽히고, 눈금이 더하기 표로 보인다는 평."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=204)
    cx, cy = 136, 218

    def T(p):
        return turn45(p, cx, cy, -1)

    # 장축과 단축 (작도선)
    a.trace(T([(-96, 0), (154, 0)]), SILVER, sw=1, op=0.45, pads=False, dash='2 4')
    a.trace(T([(0, -84), (0, 84)]), SILVER, sw=1, op=0.45, pads=False, dash='2 4')
    # (반너비, 반높이, 깎기, 장축 쪽으로 밀린 거리), 천체의 자리(둘레의 몇 분의 몇), 눈금 간격
    rings = [((40, 28, 16, 0), 0.60, 10), ((72, 48, 28, 14), 0.26, 13), ((108, 70, 41, 30), 0.859, 14)]
    for (hw, hh, c, off), frac, step in rings:
        ring = T(orbit_pts(off, 0, hw, hh, c))
        total, at, cut = ring_walk(ring)
        d, back, ahead = frac * total, total * 0.34, total * 0.2
        a.trace(cut(d + ahead, d + total - back), SIGNAL, sw=2.2, op=0.75, pads=False)
        trail = cut(d - back, d)
        a.add('<path d="M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in trail) + f'" fill="none" stroke="{SIGNAL}" stroke-width="9" stroke-opacity="0.35" filter="url(#{a.cid}-blur)"/>')
        a.trace(trail, SIGNAL, sw=3.5, pads=False)
        a.trace(cut(d, d + ahead), SIGNAL_G, sw=2, op=0.95, pads=False, dash='4 3')
        k = float(step)
        while k < ahead - 6:
            (px, py), (ux, uy) = at(d + k)
            a.trace([(px - uy * 5, py + ux * 5), (px + uy * 5, py - ux * 5)], SIGNAL_G, sw=1.4, op=0.9, pads=False)
            k += step
        (gx, gy), _ = at(d + ahead)
        a.outline(oct_pts(gx, gy, 8), SIGNAL_G, sw=1.8, op=0.95, dash='3 2', glow=True)
        (bx, by), _ = at(d)
        a.plate(oct_pts(bx, by, 9), PLATE_H, sw=2.5)
        a.led(round(bx, 1), round(by, 1), 3.4, WHITE)
    a.plate(oct_pts(cx, cy, 14), PLATE_H)
    a.led(cx, cy, 5, SIGNAL_G)


def orbit_calc(a):
    """궤도 계산 (전술): 비껴 본 행성계. 가장 밝은 별 하나를 정확히 한가운데 두고, 같은 기울기의 궤도 셋이 고르게 벌어져 돈다.
    궤도마다 작은 천체 하나. 셈한 것은 하나뿐: 맨 바깥 천체의 앞길(초록 점선)과 그 끝의 다음 자리(점선 윤곽)."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=200)
    cx, cy = 150, 200

    def T(p):
        return turn45(p, cx, cy, -1)

    # (반너비, 반높이, 깎기)는 같은 비율로 고르게 커진다. 천체의 자리는 둘레의 몇 분의 몇
    rings = [((54, 34, 20), 0.769), ((84, 52.5, 31), 0.4537), ((114, 71, 42), 0.09)]
    for k, ((hw, hh, c), frac) in enumerate(rings):
        ring = T(orbit_pts(0, 0, hw, hh, c))
        total, at, cut = ring_walk(ring)
        d = frac * total
        if k < 2:
            a.outline(ring, SIGNAL, sw=2.2, op=0.85, glow=True)
        else:
            ahead = total * 0.18
            rest = cut(d + ahead, d + total)
            a.add('<path d="M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in rest) + f'" fill="none" stroke="{SIGNAL}" stroke-width="7.2" stroke-opacity="0.38" filter="url(#{a.cid}-blur)"/>')
            a.trace(rest, SIGNAL, sw=2.2, op=0.85, pads=False)
            a.trace(cut(d, d + ahead), SIGNAL_G, sw=2.2, op=0.95, pads=False, dash='5 4')
            (gx, gy), _ = at(d + ahead)
            a.outline(oct_pts(gx, gy, 8), SIGNAL_G, sw=1.8, op=0.95, dash='3 2', glow=True)
        (bx, by), _ = at(d)
        a.plate(oct_pts(bx, by, 8), PLATE_H, sw=2.5)
        a.led(round(bx, 1), round(by, 1), 3, WHITE)
    # 별: 그림에서 가장 밝은 것. 흰 심, 금빛 빛무리, 여덟 갈래 빛살
    a.add(f'<circle cx="{cx}" cy="{cy}" r="30" fill="{GOLD}" opacity="0.5" filter="url(#{a.cid}-blur)"/>')
    for k in range(8):
        ux, uy = round(math.cos(math.radians(45 * k))), round(math.sin(math.radians(45 * k)))
        r0, r1 = (19, 27) if k % 2 == 0 else (14, 19)
        a.trace([(cx + ux * r0, cy + uy * r0), (cx + ux * r1, cy + uy * r1)], '#fff2c4', sw=2.2, pads=False)
    a.plate(oct_pts(cx, cy, 13), WHITE, edge='#fff2c4', sw=2.5)


def forecast_model(a):
    """예측 모델 (전술): 위(상대)와 아래(나)에서 갈라지는 수많은 가능성의 가지가 한가운데 동전 하나로 모인다.
    흐린 점선 가지는 일어나지 않을 결과, 밝은 한 줄이 정해진 결과. 양쪽 모두 앞면 하나."""
    a.substrate(n_traces=18)
    a.subject(scale=1.0, cx=150, cy=200)
    cx, cy = 150, 200
    spread, stub = (48, 24, 12), 6

    def tree(sign, col, pick):
        segs, bright, tips = [], [], []

        def grow(x, y, lv, on):
            if lv == len(spread):
                end = (x, y - sign * 8)
                (bright if on else segs).append([(x, y), end])
                tips.append((end, on))
                return
            s = spread[lv]
            for i, d in enumerate((-1, 1)):
                hit = on and pick[lv] == i
                p = [(x, y), (x + d * s, y - sign * s), (x + d * s, y - sign * (s + stub))]
                (bright if hit else segs).append(p)
                grow(p[-1][0], p[-1][1], lv + 1, hit)

        root = [(cx, cy - sign * 20), (cx, cy - sign * 30)]
        bright.append(root)
        grow(cx, cy - sign * 30, 0, True)
        for p in segs:
            a.trace(p, col, sw=1.8, op=0.6, pads=False, dash='3 4')
        for (x, y), on in tips:
            if not on:
                a.outline(oct_pts(x, y - sign * 7, 5.5), GOLD, sw=1.4, op=0.6, dash='2 2')
        for p in bright:
            a.add('<path d="M' + ' L'.join(f'{x} {y}' for x, y in p) + f'" fill="none" stroke="{col}" stroke-width="9" stroke-opacity="0.35" filter="url(#{a.cid}-blur)"/>')
        for p in bright:
            a.trace(p, col, sw=3, pads=False)
        for (x, y), on in tips:
            if on:
                a.led(x, y - sign * 3, 3.4, col)

    tree(1, HACK, (0, 1, 0))
    tree(-1, SIGNAL, (1, 0, 1))
    for side in (1, -1):
        a.trace(bracket(cx, cy, 38, side), GOLD, sw=2, op=0.8, pads=False)
    a.add(f'<circle cx="{cx}" cy="{cy}" r="34" fill="{GOLD}" opacity="0.3" filter="url(#{a.cid}-blur)"/>')
    a.plate(oct_pts(cx, cy, 22), GOLD, edge='#fff2c4', sw=2.5)
    a.outline(oct_pts(cx, cy, 13), '#8a6a32', sw=2, op=1)
    a.add(f'<polygon points="{pts([(cx, cy - 5), (cx + 5, cy), (cx, cy + 5), (cx - 5, cy)])}" fill="#fff2c4"/>')


CARDS = {
    'chip_bug': (chip_bug, 11, 'pcb'),
    'circuit_hound': (circuit_hound, 12, 'pcb'),
    'drone_scout': (drone_scout, 13, 'pcb'),
    'hologram_knight': (hologram_knight, 14, 'midnight'),
    'server_sentinel': (server_sentinel, 15, 'heat'),
    'wafer_mage': (wafer_mage, 16, 'die'),
    'compute_giant': (compute_giant, 17, 'wafer'),
    'multicore_hydra': (multicore_hydra, 18, 'die'),
    'base_station': (base_station, 21, 'pcb'),
    'data_center': (data_center, 22, 'wafer'),
    'chip_fab': (chip_fab, 23, 'die'),
    'supercomputer_center': (supercomputer_center, 24, 'pcb'),
    'hacking': (hacking, 31, 'midnight'),
    'simulation': (simulation, 32, 'wafer'),
    'decoy_signal': (decoy_signal, 33, 'midnight'),
    'reboot': (reboot, 34, 'heat'),
    'compute_boost': (compute_boost, 35, 'wafer'),
    'upgrade': (upgrade, 41, 'heat'),
    'replicate': (replicate, 42, 'die'),
    'overclock': (overclock, 43, 'heat'),
    'patch': (patch, 44, 'heat'),
    'space_probe': (space_probe, 51, 'midnight'),
    'probe_rover': (probe_rover, 52, 'pcb'),
    'forecast_model': (forecast_model, 72, 'wafer'),
    'hero_silicon': (hero_silicon, 91, 'midnight'),
    'hero_rico': (hero_rico, 92, 'die'),
}

# 보관한 그림 (2026-12-31 밤 만든 사람: 시즌 1에서 뺀 카드의 그림을 나중에 다시 쓸 수 있게 둔다).
# 게임에는 들어가지 않는다: `python3 <이 파일> assets/shelf/season-1 shelf`로만 그린다. 다시 쓸 때는 CARDS로 옮긴다
SHELF = {
    'orbit_calc': (orbit_calc, 71, 'wafer'),
}

# 같은 그림의 다른 색 (2026-12-18 만든 사람: 재미 요소로): 새 카드 ID → (원래 카드, 배경 묶음, 바꿀 색).
# 업그레이드로 2세대 이상이 된 멀티코어 히드라는 배경만 달아오른 다이(heat, 강화 계열), 몸은 그대로 (2·3·4세대 같은 그림).
# 처음엔 신호 빛을 금색으로 했다가 '너무 튄다'(만든 사람)
RECOLOR = {
    'multicore_hydra_gen': ('multicore_hydra', 'heat', {}),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    shelf = 'shelf' in sys.argv[2:]
    cards = SHELF if shelf else CARDS
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, pal) in cards.items():
        a = Chip(cid, seed, pal)
        fn(a)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(a.svg())
    for cid, (src, pal, swap) in ({} if shelf else RECOLOR).items():
        fn, seed, _ = CARDS[src]
        a = Chip(cid, seed, pal)
        fn(a)
        svg = a.svg()
        for old, new in swap.items():
            svg = svg.replace(old, new)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(svg)
    print(f'{len(cards) + (0 if shelf else len(RECOLOR))}장 생성 → {out}')


if __name__ == '__main__':
    main()
