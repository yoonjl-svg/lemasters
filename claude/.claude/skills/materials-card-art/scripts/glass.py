#!/usr/bin/env python3
"""유리 세력 카드 그림 생성기 (임시 그림).

기법: 스테인드글라스. 어두운 납선(lead)으로 나뉜 유리 조각, 고딕 아치 창틀, 뒤에서 비치는 빛.
배경은 시드로 만드는 유리 조각 그물, 주제(인물·사물)는 카드마다 손으로 정한 다각형이다.
비율 3:4 (300x400). 작은 카드에서는 가운데 가로 띠만 보이므로 주제를 가운데에 둔다.

사용: python3 scripts/art/glass.py assets/cards
"""
import math
import os
import random
import sys

W, H = 300, 400
LEAD = '#14141c'

GOLD, GOLD_L, WHITE = '#f2c14e', '#f8e39a', '#f4f8ff'
SKIN, SILVER, SILVER_D = '#f2e3d3', '#c7d3de', '#9fb2c6'
RED, BLUE, BLUE_L = '#c8343b', '#2f5fa8', '#7cc4de'
CYAN, VIOLET, VIOLET_L = '#8fd8ea', '#a68ee8', '#c6b5f4'
GREEN, GREEN_D, TEAL = '#5fae7a', '#3e7d5a', '#4fb3c8'
RAINBOW = ['#ff4d6d', '#ff9f43', '#ffe066', '#5fd38d', '#4dabf7', '#9775fa']

PAL = {
    'night': ['#1b2d63', '#22357a', '#14234f', '#2a2f6e', '#1d2a5c'],
    'violet': ['#3b2f78', '#4b3a8f', '#2f2a66', '#5a46a8', '#352d70'],
    'teal': ['#14485a', '#1d5f73', '#123b4a', '#24708a', '#185466'],
    'dawn': ['#3a4fa0', '#5a6fc0', '#2f3f86', '#7486d0', '#43579f'],
    'amber': ['#7a4a10', '#9a6214', '#5a3610', '#b07a1e', '#86531a'],
    'emerald': ['#135a3e', '#1b7150', '#0e4531', '#238a60', '#176347'],
}

# 배경 = 효과 계열 (2026-11-30 확정). 색만 보고 그 카드가 건드리는 기제를 알게 한다.
#   남색 night     막기 (첫 피해 없앰)          대성당 창, 샹들리에 수호자, 굴절
#   청록 teal      되돌리기 (반사)              거울 방패병, 반사
#   에메랄드 emerald 버티기·회복 (깨짐·체력·되살림) 온실, 유리 대성당, 유리 성기사, 프리즘 사제, 유리탑 거인, 균열 메우기, 강화유리
#   보라 violet    속이기 (동전·정보·숨기·형태)  유리 나비, 전망대, 투명, 눈부심, 착색
#   호박 amber     빛 공격 (선공·관통·공격)      렌즈 궁수, 프리즘 드래곤, 연마
#   (dawn 밝은 파랑은 남색·보라와 구분이 약해 계열 색에서 뺐다)
FAMILY = {
    'cathedral_window': 'night', 'chandelier_warden': 'night', 'refraction': 'night',
    'mirror_shieldbearer': 'teal', 'reflection': 'teal',
    'greenhouse': 'emerald', 'glass_cathedral': 'emerald', 'glass_paladin': 'emerald', 'prism_priest': 'emerald',
    'glass_tower_giant': 'emerald', 'crack_mending': 'emerald', 'tempered_glass': 'emerald',
    'glass_butterfly': 'violet', 'observatory': 'violet', 'transparency': 'violet', 'glare': 'violet', 'staining': 'violet',
    'mirage': 'violet', 'mirage_image': 'violet',
    'lens_archer': 'amber', 'prism_dragon': 'amber', 'polishing': 'amber',
    # 시즌 1 '별이 지는 밤' (2026-12-31): 성장은 버티기·회복과 같은 에메랄드 (자라는 것 = 온실의 색)
    'star_gatherer': 'emerald', 'glass_owl': 'amber', 'meteor_shower': 'amber',
    'star_telescope': 'emerald',
}

WINDOW = 'M18 388 V150 C18 80 80 28 150 16 C220 28 282 80 282 150 V388 Z'


def shade(hex_color, f):
    h = hex_color.lstrip('#')
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    if f >= 0:
        r, g, b = (int(c + (255 - c) * f) for c in (r, g, b))
    else:
        r, g, b = (int(c * (1 + f)) for c in (r, g, b))
    return '#%02x%02x%02x' % (r, g, b)


def pts(points):
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in points)


class Art:
    def __init__(self, cid, seed):
        self.cid = cid
        self.rnd = random.Random(seed)
        self.parts = []

    def add(self, s):
        self.parts.append(s)

    def poly(self, points, fill, sw=4, op=None, stroke=LEAD):
        o = f' fill-opacity="{op}"' if op is not None else ''
        st = f' stroke="{stroke}" stroke-width="{sw}"' if sw else ''
        self.add(f'<polygon points="{pts(points)}" fill="{fill}"{o}{st} stroke-linejoin="round"/>')

    def circle(self, cx, cy, r, fill, sw=4, op=None, stroke=LEAD):
        o = f' fill-opacity="{op}"' if op is not None else ''
        st = f' stroke="{stroke}" stroke-width="{sw}"' if sw else ''
        self.add(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"{o}{st}/>')

    def ellipse(self, cx, cy, rx, ry, fill, sw=4, op=None):
        o = f' fill-opacity="{op}"' if op is not None else ''
        st = f' stroke="{LEAD}" stroke-width="{sw}"' if sw else ''
        self.add(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}"{o}{st}/>')

    def path(self, d, fill='none', stroke=LEAD, sw=4, op=None, extra=''):
        o = f' opacity="{op}"' if op is not None else ''
        self.add(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"{o}{extra}/>')

    def leaded_line(self, d, color, w):
        """납선 테두리가 있는 굵은 선 (활, 테두리 등)"""
        self.path(d, stroke=LEAD, sw=w + 5)
        self.path(d, stroke=color, sw=w)

    def fan(self, cx, cy, r, n, colors, a0=0.0, a1=2 * math.pi, op=None, sw=3):
        for k in range(n):
            t0 = a0 + (a1 - a0) * k / n
            t1 = a0 + (a1 - a0) * (k + 1) / n
            self.poly([(cx, cy), (cx + r * math.cos(t0), cy + r * math.sin(t0)), (cx + r * math.cos(t1), cy + r * math.sin(t1))],
                      colors[k % len(colors)], sw=sw, op=op)

    def star(self, cx, cy, r, fill, points=4, inner=0.28, rot=-math.pi / 2, sw=2):
        p = []
        for k in range(points * 2):
            rr = r if k % 2 == 0 else r * inner
            a = rot + math.pi * k / points
            p.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
        self.poly(p, fill, sw=sw)

    def mesh(self, palette, cols=6, rows=8, jitter=0.32):
        cw, rh = W / cols, H / rows
        grid = []
        for j in range(rows + 1):
            row = []
            for i in range(cols + 1):
                x, y = i * cw, j * rh
                if 0 < i < cols:
                    x += self.rnd.uniform(-jitter, jitter) * cw
                if 0 < j < rows:
                    y += self.rnd.uniform(-jitter, jitter) * rh
                row.append((x, y))
            grid.append(row)
        for j in range(rows):
            for i in range(cols):
                a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
                tris = [(a, b, c), (a, c, d)] if self.rnd.random() < 0.5 else [(a, b, d), (b, c, d)]
                for t in tris:
                    col = shade(self.rnd.choice(palette), self.rnd.uniform(-0.12, 0.12))
                    self.poly(list(t), col, sw=3)

    def glints(self, n=4, box=(40, 60, 260, 340)):
        for _ in range(n):
            x = self.rnd.uniform(box[0], box[2])
            y = self.rnd.uniform(box[1], box[3])
            s = self.rnd.uniform(10, 22)
            self.add(f'<polygon points="{pts([(x, y), (x + s, y + s * 0.3), (x + s * 0.2, y + s)])}" fill="#ffffff" fill-opacity="0.22"/>')

    def svg(self):
        c = self.cid
        defs = f'''<defs>
<clipPath id="{c}-win"><path d="{WINDOW}"/></clipPath>
<radialGradient id="{c}-light" cx="50%" cy="32%" r="75%">
<stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.32"/></radialGradient>
<linearGradient id="{c}-stone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262d3f"/><stop offset="1" stop-color="#151925"/></linearGradient>
<filter id="{c}-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.07 0"/></filter>
</defs>'''
        body = '\n'.join(self.parts)
        frame = (f'<path d="M0 0 H{W} V{H} H0 Z {WINDOW}" fill="url(#{c}-stone)" fill-rule="evenodd"/>'
                 f'<path d="{WINDOW}" fill="none" stroke="{LEAD}" stroke-width="8"/>'
                 f'<path d="M24 382 V151 C24 86 84 36 150 23 C216 36 276 86 276 151 V382 Z" fill="none" stroke="#3a4560" stroke-width="2"/>')
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">{defs}'
                f'<g clip-path="url(#{c}-win)">{body}'
                f'<rect width="{W}" height="{H}" fill="url(#{c}-light)"/>'
                f'<rect width="{W}" height="{H}" filter="url(#{c}-grain)"/></g>{frame}</svg>\n')


def mirror(points):
    return [(W - x, y) for x, y in points]


# ── 유닛 ──────────────────────────────────────────

def glass_butterfly(a):
    a.mesh(PAL[FAMILY['glass_butterfly']])
    a.fan(150, 205, 230, 28, [GOLD_L, '#fff7cf'], op=0.22, sw=0)
    up = [(112, 104), (66, 112), (38, 152), (44, 198), (90, 214)]
    lo = [(92, 216), (56, 248), (62, 290), (104, 296), (136, 262)]
    for side in (lambda p: p, mirror):
        hub = side([(146, 200)])[0]
        o = side(up)
        for k in range(len(o) - 1):
            a.poly([hub, o[k], o[k + 1]], [VIOLET_L, CYAN, TEAL, BLUE_L][k])
        hub2 = side([(146, 222)])[0]
        o = side(lo)
        for k in range(len(o) - 1):
            a.poly([hub2, o[k], o[k + 1]], [GOLD_L, CYAN, VIOLET_L, TEAL][k])
    for x, y, r, c in [(78, 160, 9, WHITE), (222, 160, 9, WHITE), (96, 262, 7, GOLD), (204, 262, 7, GOLD)]:
        a.circle(x, y, r, c, sw=3)
    a.ellipse(150, 214, 9, 54, '#3b2f78')
    a.circle(150, 152, 11, '#4b3a8f')
    for sx in (1, -1):
        a.path(f'M{150 - 4 * sx} 146 Q{150 - 18 * sx} 110 {150 - 34 * sx} 98', sw=3)
        a.circle(150 - 34 * sx, 98, 5, GOLD, sw=2)
    a.glints(3, (60, 120, 240, 280))


def lens_archer(a):
    a.mesh(PAL[FAMILY['lens_archer']])
    a.fan(214, 170, 120, 10, [GOLD_L, WHITE], a0=-0.5, a1=0.5, op=0.35, sw=0)
    a.poly([(108, 146), (64, 318), (102, 318)], '#2a7f8f')
    a.poly([(104, 236), (124, 236), (118, 330), (98, 330)], GREEN_D)
    a.poly([(126, 236), (146, 236), (154, 330), (134, 330)], '#356e50')
    a.poly([(94, 330), (120, 330), (122, 346), (88, 346)], '#6b4a2a')
    a.poly([(132, 330), (156, 330), (164, 346), (130, 346)], '#6b4a2a')
    a.poly([(104, 146), (122, 146), (124, 236), (98, 236)], GREEN)
    a.poly([(122, 146), (140, 146), (148, 236), (124, 236)], '#7cc49a')
    a.poly([(98, 226), (148, 226), (148, 236), (98, 236)], GOLD)
    a.poly([(132, 150), (152, 164), (148, 174), (126, 162)], GREEN)
    a.circle(152, 170, 6, SKIN, sw=3)
    a.leaded_line('M204 82 Q254 170 204 258', GOLD, 7)
    a.path('M204 82 L152 170 L204 258', stroke=WHITE, sw=2)
    a.poly([(152, 167), (268, 170), (152, 173)], WHITE, sw=2)
    a.poly([(138, 150), (206, 164), (204, 175), (136, 163)], GREEN)
    a.circle(208, 170, 7, SKIN, sw=3)
    a.circle(122, 124, 18, SKIN)
    a.poly([(104, 124), (88, 110), (106, 133)], SKIN, sw=3)
    a.poly([(104, 120), (110, 100), (128, 96), (142, 108), (140, 118), (122, 108), (108, 128)], '#d9b44a', sw=3)
    a.path('M128 124 h5 M127 133 q4 2 7 0', stroke='#5a4a3a', sw=1.8)
    a.circle(216, 170, 16, '#bfeaf5', sw=4)
    a.ellipse(211, 165, 5, 3, '#ffffff', sw=0)
    a.glints(3)


def mirror_shieldbearer(a):
    a.mesh(PAL[FAMILY['mirror_shieldbearer']])
    a.poly([(232, 70), (240, 70), (240, 352), (232, 352)], '#6b4a2a')
    a.poly([(236, 38), (224, 74), (248, 74)], SILVER)
    a.poly([(116, 140), (184, 140), (196, 300), (104, 300)], SILVER_D)
    a.poly([(118, 300), (140, 300), (138, 348), (114, 348)], '#7b95b2')
    a.poly([(160, 300), (182, 300), (186, 348), (162, 348)], '#7b95b2')
    a.poly([(150, 94), (140, 60), (170, 68), (160, 96)], RED)
    a.circle(150, 118, 25, SILVER)
    a.poly([(131, 113), (169, 113), (169, 122), (131, 122)], '#1b2433', sw=3)
    a.circle(236, 200, 9, SILVER, sw=3)
    a.fan(150, 224, 80, 14, ['#e3eef8', '#b8cde0'])
    a.circle(150, 224, 80, 'none', sw=12)
    a.circle(150, 224, 80, 'none', sw=6, stroke=GOLD)
    a.circle(150, 224, 26, '#fff7cf', sw=4)
    a.add('<polygon points="96,190 120,168 206,262 182,282" fill="#ffffff" fill-opacity="0.35"/>')
    a.glints(2, (40, 60, 120, 140))


def glass_paladin(a):
    a.mesh(PAL[FAMILY['glass_paladin']])
    a.circle(150, 112, 44, GOLD_L)
    a.fan(150, 112, 44, 12, [GOLD_L, '#fff7cf'], sw=2)
    a.poly([(104, 250), (118, 140), (150, 140), (150, 250)], '#dfe8f2')
    a.poly([(150, 140), (182, 140), (196, 250), (150, 250)], '#b9c8d8')
    a.poly([(144, 150), (156, 150), (156, 232), (144, 232)], RED, sw=3)
    a.poly([(126, 172), (174, 172), (174, 184), (126, 184)], RED, sw=3)
    a.poly([(104, 250), (150, 250), (150, 334), (92, 334)], '#8fa9c4')
    a.poly([(150, 250), (196, 250), (208, 334), (150, 334)], '#7b95b2')
    a.poly([(96, 334), (140, 334), (136, 360), (90, 360)], SILVER)
    a.poly([(160, 334), (204, 334), (210, 360), (164, 360)], SILVER)
    a.poly([(182, 146), (204, 184), (192, 194), (172, 164)], SILVER)
    a.poly([(196, 44), (208, 44), (208, 172), (196, 172)], WHITE)
    a.poly([(196, 44), (202, 24), (208, 44)], WHITE)
    a.poly([(184, 172), (220, 172), (220, 182), (184, 182)], GOLD, sw=3)
    a.poly([(198, 182), (206, 182), (206, 204), (198, 204)], '#6b4a2a', sw=3)
    a.circle(202, 196, 9, SILVER, sw=3)
    a.poly([(118, 146), (96, 176), (106, 186), (124, 162)], SILVER)
    a.poly([(62, 168), (124, 168), (124, 232), (104, 276), (72, 288), (52, 244), (58, 204)], '#2a7fb8')
    a.poly([(88, 178), (98, 178), (98, 270), (88, 270)], GOLD, sw=3)
    a.poly([(66, 206), (120, 206), (120, 216), (66, 216)], GOLD, sw=3)
    a.circle(150, 112, 22, SKIN)
    a.path('M142 114 h5 M153 114 h5 M146 123 q4 3 8 0', stroke='#5a4a3a', sw=1.8)
    a.poly([(128, 110), (132, 88), (150, 82), (168, 88), (172, 110)], SILVER)
    a.glints(3)


def prism_priest(a):
    a.mesh(PAL[FAMILY['prism_priest']])
    a.poly([(146, 0), (154, 0), (156, 40), (144, 40)], WHITE, sw=0, op=0.8)
    for k, col in enumerate(RAINBOW):
        y0 = 64 + k * 26
        a.poly([(172, 72), (284, y0), (284, y0 + 24)], col, sw=2, op=0.8)
    for k, col in enumerate(RAINBOW[::2]):
        y0 = 90 + k * 30
        a.poly([(128, 72), (16, y0), (16, y0 + 26)], col, sw=2, op=0.55)
    a.circle(150, 132, 42, GOLD_L)
    a.poly([(150, 150), (94, 348), (130, 348)], '#e8eef5')
    a.poly([(150, 150), (130, 348), (170, 348)], WHITE)
    a.poly([(150, 150), (170, 348), (206, 348)], '#c9d6e6')
    a.poly([(144, 164), (156, 164), (164, 348), (136, 348)], GOLD, sw=3)
    a.poly([(132, 162), (108, 100), (120, 94), (144, 156)], '#e8eef5')
    a.poly([(168, 162), (192, 100), (180, 94), (156, 156)], '#c9d6e6')
    a.circle(114, 94, 8, SKIN, sw=3)
    a.circle(186, 94, 8, SKIN, sw=3)
    a.poly([(122, 136), (128, 106), (150, 96), (172, 106), (178, 136), (168, 156), (132, 156)], '#6a5acd')
    a.circle(150, 130, 16, SKIN)
    a.path('M143 128 h4 M153 128 h4 M146 137 q4 3 8 0', stroke='#5a4a3a', sw=1.8)
    a.poly([(150, 34), (118, 88), (182, 88)], '#e6f7fc')
    a.poly([(150, 34), (150, 88), (182, 88)], '#bfeaf5')
    a.glints(2, (40, 200, 120, 300))


def chandelier_warden(a):
    a.mesh(PAL[FAMILY['chandelier_warden']])
    a.poly([(110, 124), (190, 124), (252, 380), (48, 380)], GOLD_L, sw=0, op=0.18)
    a.leaded_line('M150 14 V72', GOLD, 4)
    a.poly([(144, 70), (156, 70), (160, 116), (140, 116)], GOLD)
    a.add(f'<ellipse cx="150" cy="118" rx="88" ry="16" fill="none" stroke="{LEAD}" stroke-width="11"/>')
    a.add(f'<ellipse cx="150" cy="118" rx="88" ry="16" fill="none" stroke="{GOLD}" stroke-width="6"/>')
    for x in (78, 114, 150, 186, 222):
        a.poly([(x - 4, 96), (x + 4, 96), (x + 4, 110), (x - 4, 110)], WHITE, sw=2)
        a.poly([(x, 80), (x - 5, 92), (x, 97), (x + 5, 92)], '#ffb347', sw=2)
    for k, x in enumerate(range(70, 236, 20)):
        a.poly([(x, 128), (x - 6, 146), (x, 158), (x + 6, 146)], [CYAN, WHITE, VIOLET_L][k % 3], sw=2)
    a.poly([(118, 198), (182, 198), (198, 348), (102, 348)], SILVER_D)
    a.poly([(110, 198), (134, 198), (124, 220), (98, 216)], SILVER)
    a.poly(mirror([(110, 198), (134, 198), (124, 220), (98, 216)]), SILVER)
    a.circle(150, 182, 19, SILVER)
    a.poly([(136, 178), (164, 178), (164, 186), (136, 186)], '#1b2433', sw=3)
    a.poly([(108, 228), (192, 228), (188, 330), (150, 352), (112, 330)], BLUE)
    a.poly([(144, 238), (156, 238), (156, 340), (144, 340)], GOLD, sw=3)
    a.poly([(118, 272), (182, 272), (182, 284), (118, 284)], GOLD, sw=3)
    a.glints(2, (40, 200, 120, 320))


def glass_tower_giant(a):
    a.mesh(PAL[FAMILY['glass_tower_giant']])
    for x, y in [(40, 60), (90, 40), (240, 50), (262, 120), (36, 130), (200, 30)]:
        a.star(x, y, 5, WHITE, sw=0)
    a.poly([(16, 400), (16, 340), (46, 340), (46, 318), (70, 318), (70, 352), (92, 352), (92, 400)], '#0f1630', sw=2)
    a.poly(mirror([(16, 400), (16, 330), (40, 330), (40, 350), (66, 350), (66, 322), (90, 322), (90, 400)]), '#0f1630', sw=2)
    for side in (lambda p: p, mirror):
        a.poly(side([(104, 124), (76, 136), (54, 246), (76, 256), (96, 168)]), '#5f8fc4')
        a.poly(side([(48, 248), (82, 250), (84, 282), (46, 284)]), BLUE_L)
    tl, tr, br, bl = (104, 96), (196, 96), (214, 372), (86, 372)
    rows, cols = 9, 4
    colors = ['#7cc4de', '#5fa8d0', '#a6e3f0', '#4f86c0']
    for j in range(rows):
        for i in range(cols):
            def p(u, v):
                lx = tl[0] + (bl[0] - tl[0]) * v
                rx = tr[0] + (br[0] - tr[0]) * v
                y = tl[1] + (bl[1] - tl[1]) * v
                return (lx + (rx - lx) * u, y)
            q = [p(i / cols, j / rows), p((i + 1) / cols, j / rows), p((i + 1) / cols, (j + 1) / rows), p(i / cols, (j + 1) / rows)]
            a.poly(q, colors[(i + j) % 4], sw=3)
    a.poly([(150, 22), (118, 96), (150, 96)], '#a6e3f0')
    a.poly([(150, 22), (150, 96), (182, 96)], '#7cc4de')
    a.poly([(140, 70), (160, 70), (157, 82), (143, 82)], GOLD, sw=3)
    a.path('M182 118 L170 160 L188 192 L174 236 L186 262', stroke='#ffffff', sw=2.5)
    a.glints(2, (110, 120, 190, 300))


def triangulate(pp):
    """다각형을 삼각형으로: 네 점이면 짧은 대각선으로 둘, 볼록하면 무게중심에서 부채꼴, 오목하면 귀 자르기."""
    pp = [tuple(p) for p in pp]
    n = len(pp)
    if n <= 3:
        return [pp]
    area = sum(pp[i][0] * pp[(i + 1) % n][1] - pp[(i + 1) % n][0] * pp[i][1] for i in range(n))
    if area < 0:
        pp = pp[::-1]
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    convex = all(cross(pp[i - 1], pp[i], pp[(i + 1) % n]) >= 0 for i in range(n))
    if n == 4 and convex:
        d1 = math.dist(pp[0], pp[2]); d2 = math.dist(pp[1], pp[3])
        return [[pp[0], pp[1], pp[2]], [pp[0], pp[2], pp[3]]] if d1 <= d2 else [[pp[1], pp[2], pp[3]], [pp[1], pp[3], pp[0]]]
    if convex:
        cx = sum(p[0] for p in pp) / n; cy = sum(p[1] for p in pp) / n
        return [[pp[i], pp[(i + 1) % n], (cx, cy)] for i in range(n)]
    def inside(p, a_, b_, c_):
        return cross(a_, b_, p) >= 0 and cross(b_, c_, p) >= 0 and cross(c_, a_, p) >= 0
    idx, out = list(range(n)), []
    while len(idx) > 3:
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            a_, b_, c_ = pp[i0], pp[i1], pp[i2]
            if cross(a_, b_, c_) <= 0:
                continue
            if any(inside(pp[j], a_, b_, c_) for j in idx if j not in (i0, i1, i2)):
                continue
            out.append([a_, b_, c_])
            idx.pop(k)
            break
        else:
            out += [[pp[idx[0]], pp[idx[j]], pp[idx[j + 1]]] for j in range(1, len(idx) - 1)]
            return out
    out.append([pp[i] for i in idx])
    return out


def prism_dragon(a):
    """프리즘 드래곤 (8코스트 최강, 2026-12-02 다시 그림): 허리 위를 가까이, 45도쯤 비껴 본 드래곤.
    2026-12-02 마지막 손질(만든 사람): 애매한 사각형·사다리꼴 없이 최대한 삼각형으로, 조금 더 추상적으로 → 모든 조각을 삼각형으로 나누고
    (triangulate) 밝기를 번갈아 수정 결정처럼. 머리의 잔 비늘(콧등·이마)은 뺐다.
    만든 사람의 평: 첫 그림은 유니콘·페가수스 같고, 둘째는 머리가 너무 크고 눈이 이상해 유치했고, 셋째(전신)는
    8코스트 네 장의 덩어리감이 맞지 않았다. 그래서 네 장 모두 허리 위 클로즈업, 화면의 70~80%를 채우는 한 덩어리로 맞춘다.
    머리는 보이는 높이의 1/4쯤으로 우아하게: 가는 주둥이, 뒤로 곧게 젖힌 가는 뿔 둘, 눈은 눈두덩 밑의 금빛 가는 틈,
    턱은 살짝 벌려 가는 무지개 한 줄기를 왼쪽 아래로 쏜다(관통). 둥근 눈·눈동자 점·줄지은 이빨 없이 송곳니 하나뿐.
    가슴에서 길게 S자로 굽어 오르는 굵은 목(등 쪽에 작은 가시. '몸통 비중을 줄이고 목을 길게'로 몸을 내리고 목을 늘렸다), 금테 두른 프리즘 보석과 금빛 배 비늘판, 들어 올린 앞발 하나.
    박쥐 날개 둘이 뒤에서 솟아 위쪽 두 모서리를 채운다(가까운 쪽은 크고 밝게, 먼 쪽은 머리 뒤로 어둡게).
    이마의 외뿔·깃털 날개·말 머리는 쓰지 않는다. 허리 아래(뒷발·꼬리)는 화면 밖."""
    a.mesh(PAL[FAMILY['prism_dragon']])
    a.fan(150, 150, 240, 24, [GOLD_L, '#fff7cf'], op=0.12, sw=0)
    # 만든 사람: 애매한 사각형·사다리꼴 없이 최대한 삼각형으로 (유리의 뾰족한 느낌). 모든 조각을 삼각형으로 나누고 밝기를 번갈아
    flat_poly = a.poly
    tick = [0]

    def tri_poly(points, fill, sw=4, op=None, stroke=LEAD):
        for t in triangulate(points):
            f = fill
            if isinstance(fill, str) and fill.startswith('#') and len(fill) == 7:
                f = shade(fill, (0.14, -0.08, 0.05, -0.14)[tick[0] % 4])
            tick[0] += 1
            flat_poly(t, f, sw=sw, op=op, stroke=stroke)
    a.poly = tri_poly

    def bez(t, P):
        u = 1 - t
        return tuple(u ** 3 * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1))

    def ribbon(P, n, w0, w1, cols, spine=None, sw=4):
        """베지어 곡선을 따라 마디진 띠 (목). spine=+1/-1이면 그쪽 가장자리에 가시."""
        edge = []
        for k in range(n + 1):
            t = k / n
            x, y = bez(t, P)
            t2 = min(1.0, t + 0.01)
            t1 = t2 - 0.01
            (xa, ya), (xb, yb) = bez(t1, P), bez(t2, P)
            dx, dy = xb - xa, yb - ya
            L = math.hypot(dx, dy) or 1
            nx, ny = -dy / L, dx / L
            w = w0 + (w1 - w0) * t
            edge.append(((x + nx * w, y + ny * w), (x - nx * w, y - ny * w), (nx, ny)))
        for k in range(n):
            (a0, b0, nrm), (a1, b1, _) = edge[k], edge[k + 1]
            a.poly([a0, a1, b1, b0], cols[k % len(cols)], sw=sw)
            if spine and k < n - 1:
                s0, s1 = (a0, a1) if spine > 0 else (b0, b1)
                mx, my = (s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2
                h = 11 * (1 - 0.35 * k / n)
                a.poly([s0, (mx + nrm[0] * h * spine, my + nrm[1] * h * spine), s1], VIOLET, sw=2.5)

    def wing(root, wrist, tips, scal, cols, bone, bw, sw=3):
        """박쥐 날개: 손목에서 갈라진 손가락뼈 사이의 막을 두 조각씩 각진 유리로."""
        for k in range(len(tips) - 1):
            mid = scal[k]
            a.poly([wrist, tips[k], mid], cols[(2 * k) % len(cols)], sw=sw)
            a.poly([wrist, mid, tips[k + 1]], cols[(2 * k + 1) % len(cols)], sw=sw)
        a.leaded_line(f'M{root[0]} {root[1]} L{wrist[0]} {wrist[1]} ' + ' '.join(f'M{wrist[0]} {wrist[1]} L{x} {y}' for x, y in tips), bone, bw)

    BODY = ['#a6e3f0', '#e6f7fc', '#7fc9e0']

    # 먼 쪽 날개: 머리 뒤 왼쪽 위 모서리를 어둡게 채운다
    FR, FW = (150, 262), (112, 120)
    ftips = [(128, 26), (78, 34), (40, 74), (22, 150)]
    fscal = [(104, 62), (72, 76), (50, 126)]
    # 팔과 몸 사이의 막: 세 조각, 아래 가장자리는 물결처럼 파인다
    a.poly([FR, FW, (70, 172), (96, 250)], '#5a4aa4', sw=3)
    a.poly([FW, (22, 150), (44, 188), (70, 172)], '#4a6aa4', sw=3)
    a.poly([(70, 172), (44, 188), (36, 236), (62, 226), (96, 250)], '#6a58b8', sw=3)
    wing(FR, FW, ftips, fscal, ['#6a58b8', '#4a86a8', '#7a66c8', '#5a74b8', '#6a58b8', '#4a86a8'], '#b9c6e8', 4)

    # 가까운 쪽 날개: 오른쪽 위 모서리를 크고 밝게 채운다
    NR, NW = (234, 272), (250, 112)
    tips = [(198, 26), (244, 30), (278, 70), (290, 150), (288, 236)]
    scal = [(224, 64), (256, 70), (274, 118), (276, 190)]
    a.poly([NR, NW, (288, 236), (276, 300)], '#5d8fc4', sw=3)
    wing(NR, NW, tips, scal, [VIOLET, '#5aa0c4', '#8a72d8', '#6fb5cc', VIOLET, '#4f8fbf', '#8a72d8', '#6fb5cc'], '#e6f7fc', 5)
    a.poly([NW, (240, 92), (258, 98)], WHITE, sw=2)                                               # 손목 발톱

    # 몸: 가슴과 어깨가 화면 아래를 채운다 (허리에서 잘린다). 만든 사람: 몸통 비중을 줄이고 목을 길게 →
    # 몸을 40 내리고 가로로 조금 좁혔다 (BD)
    def BD(pp):
        return [(186 + (x - 186) * 0.9, y + 40) for x, y in pp]
    a.poly(BD([(96, 268), (150, 240), (138, 310), (148, 400), (86, 400), (80, 320)]), '#6fb5cc')      # 먼 쪽 어깨
    a.poly(BD([(150, 240), (204, 218), (218, 300), (236, 400), (148, 400), (138, 310)]), '#e6f7fc')   # 가슴 정면
    a.poly(BD([(204, 228), (258, 252), (286, 310), (290, 400), (236, 400), (218, 300)]), '#a6e3f0')   # 가까운 쪽 어깨
    a.poly(BD([(204, 228), (258, 252), (244, 266), (210, 250)]), '#e6f7fc', sw=3)                   # 어깨 능선
    for k in range(3):
        y = 316 + k * 20
        a.poly(BD([(150 + k * 4, y), (214 + k * 4, y - 4), (218 + k * 4, y + 10), (152 + k * 4, y + 14)]), GOLD_L if k % 2 == 0 else '#f6d77e', sw=2.5)
    # 가슴의 프리즘 보석 (금테)
    gem = BD([(180, 248), (164, 272), (180, 296), (196, 272)])
    a.poly([gem[0], gem[1], gem[2]], WHITE, sw=2)
    a.poly([gem[0], gem[3], gem[2]], CYAN, sw=2)
    a.poly([gem[1], gem[3], gem[2]], VIOLET_L, sw=2)
    a.leaded_line('M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in gem) + ' Z', GOLD, 3)


    # 굵은 목: 가슴에서 굽어 올라 머리를 든다 (등 쪽에 작은 가시)
    ribbon([(200, 292), (252, 226), (176, 176), (150, 112)], 8, 25, 16, BODY, spine=1, sw=3.5)

    # 가까운 쪽 앞발: 들어 올려 앞으로 내민다
    a.poly(BD([(216, 296), (244, 312), (212, 346), (190, 328)]), '#7fc9e0')
    a.poly(BD([(186, 314), (214, 346), (152, 314), (130, 288)]), '#bfeaf5')
    a.poly(BD([(130, 288), (152, 314), (126, 300), (114, 278)]), '#e6f7fc')
    for c in [((116, 274), (96, 262), (112, 282)), ((118, 284), (98, 286), (118, 292)), ((128, 292), (116, 306), (132, 298))]:
        a.poly(BD(list(c)), WHITE, sw=2)

    # 가는 무지개 한 줄기: 살짝 벌린 턱에서 왼쪽 아래로
    for k, col in enumerate(RAINBOW):
        flat_poly([(62 + k * 1.3, 146), (62 + (k + 1) * 1.3, 146), (4 + (k + 1) * 8, 390), (4 + k * 8, 390)], col, sw=1, op=0.9)

    # 뒤로 곧게 젖힌 가는 뿔 둘
    a.poly([(146, 84), (206, 46), (152, 96)], GOLD, sw=2.5)
    a.poly([(156, 98), (216, 72), (160, 108)], GOLD_L, sw=2.5)
    # 머리: 보이는 높이의 1/4쯤. 뭉툭한 주둥이, 콧등 비늘, 뒤로 뻗은 뺨 가시, 비스듬한 금빛 눈 틈. 턱은 살짝 벌린다
    def hd(pp):
        return [(160 + (x - 160) * 0.9, 112 + (y - 112) * 0.9) for x, y in pp]
    a.poly(hd([(166, 132), (196, 142), (170, 148)]), VIOLET, sw=2.5)                                                       # 뺨 가시
    a.poly(hd([(164, 118), (196, 114), (168, 128)]), VIOLET_L, sw=2.5)
    a.poly(hd([(166, 94), (152, 80), (126, 84), (96, 96), (66, 110), (50, 118), (46, 128), (48, 136), (92, 132), (132, 128), (168, 120)]), '#e6f7fc', sw=3.5)
    a.poly(hd([(168, 120), (132, 128), (92, 132), (48, 136), (52, 144), (94, 142), (136, 140), (166, 132)]), '#a6e3f0', sw=3)   # 윗턱 옆면
    a.poly(hd([(94, 142), (52, 144), (60, 152), (100, 150)]), '#3b1d4a', sw=2)                                              # 벌린 입
    a.poly(hd([(166, 132), (136, 140), (100, 150), (60, 152), (64, 160), (104, 158), (144, 152), (168, 144)]), '#7fc9e0', sw=3)  # 아래턱
    a.poly(hd([(158, 92), (128, 96), (106, 108), (136, 108), (162, 102)]), VIOLET, sw=2.5)                                  # 눈두덩
    a.poly(hd([(112, 112), (140, 104), (141, 108), (113, 116)]), GOLD, sw=1.4)                                              # 금빛 눈 틈
    a.poly(hd([(62, 146), (60, 155), (68, 148)]), WHITE, sw=1.2)                                                            # 송곳니 하나
    a.poly = flat_poly
    a.glints(3, (60, 60, 250, 320))


# ── 지물 ──────────────────────────────────────────

def greenhouse(a):
    a.mesh(PAL[FAMILY['greenhouse']])
    a.circle(238, 74, 24, GOLD_L)
    a.fan(238, 74, 60, 16, [GOLD_L, '#fff7cf'], op=0.3, sw=0)
    a.poly([(16, 332), (284, 332), (284, 400), (16, 400)], '#6b4a2a')
    for p_, c in [([(84, 332), (70, 268), (96, 246), (104, 300)], GREEN), ([(104, 332), (112, 262), (136, 250), (126, 300)], GREEN_D),
                  ([(146, 332), (154, 332), (152, 232), (148, 232)], '#8a6a3a'), ([(150, 236), (108, 214), (150, 224)], GREEN),
                  ([(150, 236), (192, 214), (150, 224)], GREEN), ([(150, 236), (126, 196), (152, 226)], '#7cc49a'),
                  ([(150, 236), (176, 196), (148, 226)], '#7cc49a'), ([(196, 332), (188, 270), (214, 250), (220, 300)], GREEN_D),
                  ([(220, 332), (232, 280), (246, 300), (236, 332)], GREEN)]:
        a.poly(p_, c, sw=3)
    arch = 'M50 332 V220 C50 150 100 118 150 118 C200 118 250 150 250 220 V332 Z'
    a.add(f'<path d="{arch}" fill="#bfeaf5" fill-opacity="0.45"/>')
    a.add(f'<clipPath id="{a.cid}-gh"><path d="{arch}"/></clipPath><g clip-path="url(#{a.cid}-gh)">'
          + ''.join(f'<path d="M{x} 100 V332" stroke="{LEAD}" stroke-width="3"/>' for x in (83, 116, 150, 184, 217))
          + ''.join(f'<path d="M40 {y} H260" stroke="{LEAD}" stroke-width="3"/>' for y in (180, 240, 290))
          + '</g>')
    a.path(arch, sw=6)
    a.poly([(134, 332), (166, 332), (166, 282), (134, 282)], '#5fa8d0', sw=4)
    a.glints(3, (60, 140, 240, 300))


def observatory(a):
    a.mesh(PAL[FAMILY['observatory']])
    for x, y, r in [(46, 70, 6), (92, 44, 4), (226, 40, 5), (262, 150, 4), (40, 200, 4), (250, 230, 5), (110, 110, 3)]:
        a.star(x, y, r, WHITE, sw=0)
    a.circle(70, 120, 22, GOLD_L)
    a.poly([(110, 350), (190, 350), (196, 388), (104, 388)], '#6b7f99')
    a.poly([(134, 350), (150, 350), (150, 170), (142, 170)], '#8fa9c4')
    a.poly([(150, 350), (166, 350), (158, 170), (150, 170)], '#7b95b2')
    a.poly([(140, 230), (160, 230), (161, 240), (139, 240)], GOLD, sw=3)
    a.poly([(156, 132), (232, 78), (242, 92), (166, 146)], GOLD)
    a.circle(238, 84, 9, WHITE, sw=3)
    a.add(f'<path d="M96 168 A54 54 0 0 1 204 168 Z" fill="{CYAN}" stroke="{LEAD}" stroke-width="4"/>')
    for k in range(1, 6):
        t = math.pi + math.pi * k / 6
        a.path(f'M150 168 L{150 + 54 * math.cos(t):.1f} {168 + 54 * math.sin(t):.1f}', sw=3)
    a.poly([(98, 164), (202, 164), (198, 178), (102, 178)], GOLD)
    a.glints(2, (100, 120, 200, 170))


def cathedral_window(a):
    a.mesh(PAL[FAMILY['cathedral_window']], cols=5, rows=7)
    cx, cy = 150, 206
    a.circle(cx, cy, 118, '#262d3f', sw=6)
    n = 16
    for k in range(n):
        t0, t1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        tm = (t0 + t1) / 2
        q = [(cx + 84 * math.cos(t0), cy + 84 * math.sin(t0)), (cx + 112 * math.cos(t0 + 0.04), cy + 112 * math.sin(t0 + 0.04)),
             (cx + 116 * math.cos(tm), cy + 116 * math.sin(tm)), (cx + 112 * math.cos(t1 - 0.04), cy + 112 * math.sin(t1 - 0.04)),
             (cx + 84 * math.cos(t1), cy + 84 * math.sin(t1))]
        a.poly(q, [RED, BLUE][k % 2], sw=3)
    m = 8
    cols = [GOLD_L, CYAN, VIOLET_L, GREEN]
    for k in range(m):
        t0, t1 = 2 * math.pi * k / m, 2 * math.pi * (k + 1) / m
        tm = (t0 + t1) / 2
        a.poly([(cx + 30 * math.cos(t0), cy + 30 * math.sin(t0)), (cx + 80 * math.cos(tm - 0.22), cy + 80 * math.sin(tm - 0.22)),
                (cx + 84 * math.cos(tm), cy + 84 * math.sin(tm)), (cx + 80 * math.cos(tm + 0.22), cy + 80 * math.sin(tm + 0.22)),
                (cx + 30 * math.cos(t1), cy + 30 * math.sin(t1))], cols[k % 4], sw=3)
        a.poly([(cx + 30 * math.cos(t1), cy + 30 * math.sin(t1)), (cx + 78 * math.cos(t1), cy + 78 * math.sin(t1)),
                (cx + 66 * math.cos(tm + 0.36), cy + 66 * math.sin(tm + 0.36))], '#4b3a8f', sw=3)
    a.circle(cx, cy, 30, GOLD)
    a.poly([(cx - 4, cy - 18), (cx + 4, cy - 18), (cx + 4, cy + 18), (cx - 4, cy + 18)], RED, sw=2)
    a.poly([(cx - 18, cy - 4), (cx + 18, cy - 4), (cx + 18, cy + 4), (cx - 18, cy + 4)], RED, sw=2)
    a.glints(3, (60, 110, 240, 300))


def glass_cathedral(a):
    a.mesh(PAL[FAMILY['glass_cathedral']])
    a.fan(150, 230, 260, 24, [GOLD_L, '#fff7cf'], a0=math.pi, a1=2 * math.pi, op=0.25, sw=0)
    for side in (lambda p: p, mirror):
        a.poly(side([(40, 150), (92, 150), (92, 360), (40, 360)]), '#7cc4de')
        a.poly(side([(40, 150), (66, 74), (92, 150)]), '#4f86c0')
        a.poly(side([(54, 180), (78, 180), (78, 224), (66, 236), (54, 224)]), GOLD_L, sw=3)
        a.poly(side([(54, 260), (78, 260), (78, 304), (66, 316), (54, 304)]), VIOLET_L, sw=3)
    a.poly([(98, 176), (202, 176), (202, 360), (98, 360)], '#a6e3f0')
    a.poly([(98, 176), (150, 92), (202, 176)], '#5fa8d0')
    a.poly([(144, 96), (150, 30), (156, 96)], GOLD)
    a.circle(150, 222, 34, '#262d3f')
    a.fan(150, 222, 30, 12, [RED, BLUE, GOLD_L, CYAN])
    a.circle(150, 222, 9, GOLD, sw=3)
    for x in (110, 178):
        a.poly([(x, 270), (x + 12, 270), (x + 12, 330), (x, 330)], VIOLET_L, sw=3)
    a.path('M128 360 V310 Q150 276 172 310 V360 Z', fill='#2f5fa8', sw=4)
    a.poly([(16, 360), (284, 360), (284, 400), (16, 400)], '#262d3f', sw=3)
    a.glints(3, (100, 180, 200, 340))


# ── 전략 ──────────────────────────────────────────

def refraction(a):
    a.mesh(PAL[FAMILY['refraction']])
    a.poly([(16, 116), (16, 138), (128, 196), (124, 184)], WHITE, sw=2, op=0.9)
    for k, col in enumerate(RAINBOW):
        a.poly([(178, 226), (284, 176 + k * 26), (284, 200 + k * 26)], col, sw=2, op=0.85)
    c = (150, 216)
    tri = [(150, 96), (84, 278), (216, 278)]
    for k, col in enumerate(['#e6f7fc', '#bfeaf5', '#9fdcee']):
        a.poly([c, tri[k], tri[(k + 1) % 3]], col)
    a.poly([(124, 188), (178, 222), (176, 232), (124, 198)], WHITE, sw=0, op=0.75)
    a.glints(3, (100, 120, 200, 260))


def reflection(a):
    a.mesh(PAL[FAMILY['reflection']])
    a.poly([(20, 318), (34, 338), (178, 224), (170, 212)], RED, sw=3)
    a.poly([(176, 70), (246, 92), (246, 340), (176, 362)], '#dbe7f2')
    a.poly([(176, 70), (211, 81), (211, 351), (176, 362)], '#c3d6e8', sw=3)
    a.add('<polygon points="186,100 236,116 236,150 186,134" fill="#ffffff" fill-opacity="0.5"/>')
    a.path('M176 70 L246 92 L246 340 L176 362 Z', stroke=GOLD, sw=5)
    a.poly([(176, 212), (20, 108), (20, 128), (176, 224)], WHITE, sw=3, op=0.9)
    a.star(176, 218, 30, '#fff7cf', points=8, inner=0.35, sw=3)
    a.glints(2, (40, 60, 160, 200))


def transparency(a):
    a.mesh(PAL[FAMILY['transparency']] + [VIOLET, TEAL])
    ghost = '#e8f6ff'
    for p_ in [[(104, 250), (118, 140), (182, 140), (196, 250)], [(104, 250), (196, 250), (208, 334), (92, 334)],
               [(196, 44), (208, 44), (208, 172), (196, 172)], [(62, 168), (124, 168), (124, 232), (104, 276), (72, 288), (52, 244)]]:
        a.poly(p_, WHITE, sw=3, op=0.16, stroke=ghost)
    a.circle(150, 112, 24, WHITE, sw=3, op=0.16, stroke=ghost)
    for x in (141, 159):
        a.circle(x, 112, 4, CYAN, sw=0)
    for x, y in [(60, 90), (240, 120), (230, 300), (70, 320), (150, 360)]:
        a.star(x, y, 7, WHITE, sw=0)


def glare(a):
    a.mesh(PAL[FAMILY['glare']])
    a.fan(150, 170, 300, 32, ['#fff7cf', '#f8e39a'], op=0.9, sw=2)
    a.add('<circle cx="150" cy="170" r="70" fill="#ffffff" fill-opacity="0.55"/>')
    a.star(150, 170, 150, '#ffffff', points=4, inner=0.08, sw=0)
    a.circle(150, 170, 44, '#ffffff', sw=4)
    a.poly([(16, 388), (16, 300), (60, 268), (104, 246), (124, 258), (98, 286), (76, 330), (90, 388)], '#2a1a0a', sw=3)
    a.poly([(104, 246), (128, 222), (136, 230), (118, 254)], '#2a1a0a', sw=3)
    a.poly([(112, 252), (142, 236), (146, 246), (120, 262)], '#2a1a0a', sw=3)


def crack_mending(a):
    a.mesh(PAL[FAMILY['crack_mending']])
    a.add(f'<defs><filter id="{a.cid}-glow"><feGaussianBlur stdDeviation="4"/></filter></defs>')
    a.add('<circle cx="150" cy="210" r="140" fill="#f8e39a" fill-opacity="0.18"/>')
    C = (150, 200)
    b = [(66, 96), (120, 96), (200, 96), (234, 96), (234, 170), (234, 230), (196, 280), (150, 340), (104, 280), (66, 230), (66, 140)]
    rays = [1, 4, 7, 10]
    cols = ['#cdeef7', '#a6dcec', '#bfe6f2', '#9fd3e6']
    for k in range(4):
        i0, i1 = rays[k], rays[(k + 1) % 4]
        seg = [b[i % len(b)] for i in range(i0, (i1 if i1 > i0 else i1 + len(b)) + 1)]
        a.poly([C] + seg, cols[k])
    seams = ['M150 200 L134 154 L120 96', 'M150 200 L196 186 L234 170', 'M150 200 L158 262 L150 340', 'M150 200 L104 168 L66 140']
    for d in seams:
        a.add(f'<path d="{d}" fill="none" stroke="#ffd36a" stroke-width="10" filter="url(#{a.cid}-glow)"/>')
        a.path(d, stroke=LEAD, sw=9)
        a.path(d, stroke=GOLD, sw=5)
    a.path('M66 96 L234 96 L234 230 L150 340 L66 230 Z', sw=7)
    a.glints(2, (90, 110, 210, 250))


# ── 특수 ──────────────────────────────────────────

def polishing(a):
    a.mesh(PAL[FAMILY['polishing']])
    cx, cy = 104, 272
    a.fan(cx, cy, 74, 12, ['#9aa0aa', '#7d828c'])
    a.circle(cx, cy, 74, 'none', sw=6)
    a.circle(cx, cy, 20, '#5a5f69')
    for r in (88, 96):
        a.path(f'M{cx - r * 0.7:.0f} {cy - r * 0.7:.0f} A{r} {r} 0 0 1 {cx + r * 0.2:.0f} {cy - r * 0.98:.0f}', stroke='#ffffff', sw=2, op=0.5)
    gem = [(186, 128), (222, 160), (214, 214), (176, 236), (146, 200), (152, 150)]
    gc = (184, 182)
    for k, col in enumerate([CYAN, '#bfeaf5', WHITE, VIOLET_L, '#a6e3f0', BLUE_L]):
        a.poly([gc, gem[k], gem[(k + 1) % 6]], col, sw=3)
    for x, y, r, c in [(166, 236, 9, GOLD_L), (186, 252, 6, WHITE), (204, 244, 5, GOLD_L), (176, 268, 5, WHITE), (214, 266, 4, GOLD_L)]:
        a.star(x, y, r, c, sw=0)
    a.star(196, 120, 18, WHITE, sw=2)


def tempered_glass(a):
    a.mesh(PAL[FAMILY['tempered_glass']])
    a.poly([(64, 96), (236, 96), (236, 340), (64, 340)], '#cdeef7', op=0.92)
    stress = ''.join(f'<path d="M{64 + k * 34} 96 L{64 + k * 34 - 120} 340" stroke="#b39cf0" stroke-width="2" opacity="0.35"/>'
                     f'<path d="M{64 + k * 34 - 120} 96 L{64 + k * 34} 340" stroke="#5fd38d" stroke-width="2" opacity="0.3"/>' for k in range(1, 9))
    a.add(f'<clipPath id="{a.cid}-pane"><rect x="64" y="96" width="172" height="244"/></clipPath><g clip-path="url(#{a.cid}-pane)">{stress}</g>')
    a.path('M64 96 H236 V340 H64 Z', sw=11)
    a.path('M64 96 H236 V340 H64 Z', stroke=SILVER, sw=4)
    a.poly([(226, 128), (236, 120), (266, 196), (256, 202)], '#6b4a2a', sw=3)
    a.poly([(196, 112), (240, 92), (252, 118), (208, 138)], SILVER_D)
    a.star(196, 150, 26, '#fff7cf', points=8, inner=0.35, sw=3)
    for r in (34, 48):
        a.path(f'M{196 - r} {150} A{r} {r} 0 0 1 {196} {150 - r}', stroke='#ffffff', sw=2, op=0.6)


def staining(a):
    a.mesh(PAL[FAMILY['staining']])
    a.poly([(56, 100), (244, 100), (56, 340)], '#e8f6fb', op=0.9)
    shards = [([(244, 100), (244, 180), (170, 160)], RED), ([(244, 100), (170, 160), (150, 100)], GOLD),
              ([(150, 100), (170, 160), (110, 220)], BLUE), ([(244, 180), (244, 260), (170, 160)], GREEN),
              ([(170, 160), (244, 260), (180, 280), (110, 220)], VIOLET), ([(244, 260), (244, 340), (180, 280)], TEAL),
              ([(180, 280), (244, 340), (56, 340), (110, 220)], '#ff9f43')]
    for p_, c in shards:
        a.poly(p_, c)
    a.path('M56 100 L244 340', stroke=LEAD, sw=3)
    a.path('M56 100 H244 V340 H56 Z', sw=9)
    a.poly([(250, 30), (264, 42), (198, 150), (186, 142)], '#6b4a2a', sw=3)
    a.poly([(186, 142), (198, 150), (186, 168), (172, 160)], SILVER, sw=3)
    a.poly([(172, 160), (186, 168), (164, 192)], RED, sw=3)
    for x, y, c in [(150, 214, RED), (124, 254, BLUE)]:
        a.poly([(x, y - 14), (x - 8, y + 2), (x, y + 10), (x + 8, y + 2)], c, sw=3)
    for k, c in enumerate([RED, GOLD, BLUE, GREEN, VIOLET, TEAL]):
        x = 46 + k * 36
        a.poly([(x, 380), (x + 16, 352), (x + 32, 380)], c, sw=3)


# ── 초상 (지휘관) ──────────────────────────────────
# 판 위 장부와 결투 무대의 둥근 초상으로 쓴다. 화면이 (150,170) 중심, 반지름 약 120의 원으로 자른다.
# 얼굴은 y 120~200, 핵심은 그 원 안에. 가슴 위 반신상.

def hero_glass(a):
    """채광사 이리스: 스테인드글라스 장인이자 성녀. 머리 뒤 장미창 후광, 가슴의 프리즘에서 무지개가 갈라진다."""
    a.mesh(PAL['night'])
    # 장미창 후광
    a.fan(150, 146, 92, 16, [GOLD_L, CYAN, VIOLET_L, '#f6e7b0'], op=0.9, sw=3)
    a.circle(150, 146, 92, 'none', sw=6)
    a.fan(150, 146, 56, 12, [GOLD, GOLD_L], sw=3)
    a.circle(150, 146, 56, 'none', sw=5)
    # 망토와 옷
    a.poly([(150, 208), (78, 238), (44, 330), (40, 400), (150, 400)], BLUE)
    a.poly([(150, 208), (222, 238), (256, 330), (260, 400), (150, 400)], shade(BLUE, 0.14))
    a.poly([(150, 206), (122, 222), (130, 300), (150, 318), (170, 300), (178, 222)], WHITE)
    a.poly([(122, 222), (96, 240), (110, 300), (130, 300)], '#e8eef5')
    a.poly([(178, 222), (204, 240), (190, 300), (170, 300)], '#c9d6e6')
    a.leaded_line('M122 222 L130 300 L150 318 L170 300 L178 222', GOLD, 5)
    # 너울(머릿수건)
    a.poly([(150, 104), (116, 120), (102, 160), (106, 214), (126, 222), (124, 156), (150, 122)], '#e8eef5')
    a.poly([(150, 104), (184, 120), (198, 160), (194, 214), (174, 222), (176, 156), (150, 122)], '#c9d6e6')
    # 얼굴
    a.circle(150, 160, 27, SKIN)
    a.path('M137 157 q5 3 10 0 M153 157 q5 3 10 0 M146 172 q4 2.5 8 0', stroke='#5a4a3a', sw=1.8)
    a.path('M150 160 v6', stroke='#5a4a3a', sw=1.4)
    # 이마의 머리띠와 루비
    a.leaded_line('M126 138 Q150 128 174 138', GOLD, 4)
    a.star(150, 132, 8, RED, points=4, inner=0.45, sw=2)
    # 가슴의 프리즘과 갈라지는 빛
    for k, col in enumerate(RAINBOW):
        y0 = 214 + k * 14
        a.poly([(166, 252), (258, y0), (258, y0 + 12)], col, sw=1.5, op=0.85)
    a.poly([(150, 228), (130, 262), (170, 262)], '#e6f7fc')
    a.poly([(150, 228), (150, 262), (170, 262)], '#bfeaf5')
    a.leaded_line('M126 222 Q150 236 174 222', GOLD_L, 2.5)
    a.glints(3, (60, 80, 240, 260))


def hero_bella(a):
    """거울 세공사 벨라: 상대의 힘을 그대로 되비춘다. 속을 보이지 않는다.
    성별을 짐작할 수 없게 (2026-12-04 만든 사람: 중립으로 보이려면 살짝 부드럽게). 머리카락은 관과 너울로 가린다 (유리 지휘관 규칙, 2026-12-05),
    입을 다문 담담한 일자 입, 목까지 여민 높은 깃의 보라 로브(가운데 흰 띠, 깃의 은빛 별 여밈). 턱 옆까지 서는 뾰족한 거울 조각 깃.
    얼굴 옆에 든 금테 손거울은 얼굴 대신 빛을 되비춘다: 거울 면의 별빛과 갈라져 나가는 무지개 빛줄기.
    배경은 되돌리기(반사) 계열 teal. 이리스(night, 둥근 장미창 후광, 흰 너울)와 갈리게: 둥근 후광 대신 뾰족한 은빛 조각 깃, 흰 너울 대신 연보라·은 거울 빛깔 너울.
    머리에는 거울 조각 아치 관과 루비 (2026-12-05). 장식의 양은 이리스(후광·너울·머리띠 루비·프리즘)를 넘지 않는다."""
    a.mesh(PAL['teal'])
    # 거울 조각 깃: 목 아래에서 부채처럼 서는 뾰족한 삼각 조각 (은·흰·하늘). 끝이 턱 옆까지 솟고, 머리 위로는 나오지 않는다
    nx, ny = 148, 240
    n = 16
    outer = []
    for k in range(n + 1):
        t = math.radians(194 + 152 * k / n)
        r = 104 if k % 2 == 0 else 66
        outer.append((nx + r * math.cos(t), ny + r * math.sin(t)))
    for k in range(n):
        a.poly([(nx, ny), outer[k], outer[k + 1]], [SILVER, WHITE, '#bfeaf5', SILVER_D][k % 4], sw=3)
    # 옷: 목까지 여민 높은 깃의 보라 로브, 가운데 흰 띠
    a.poly([(148, 206), (84, 230), (50, 320), (44, 400), (148, 400)], '#5a46a8')
    a.poly([(148, 206), (212, 230), (246, 320), (252, 400), (148, 400)], '#4b3a8f')
    a.poly([(138, 214), (158, 214), (164, 400), (132, 400)], '#e8eef5')
    # 옷의 무늬는 이리스처럼 유리 조각의 짜임으로 (2026-12-05 만든 사람: '아무거나 그려 넣지 말고 이리스처럼 패턴 이용'):
    # 흰 띠 양옆의 밝은 보라 조각, 흰 띠는 흰·하늘 삼각 조각이 번갈아 내려가는 지그재그 (거울 조각 깃과 같은 뾰족한 결), 띠 가장자리는 금 납선
    a.poly([(138, 214), (106, 236), (116, 330), (135, 330)], '#6e5ac0')
    a.poly([(158, 214), (190, 236), (180, 330), (161, 330)], '#5c4aa6')
    ys = list(range(214, 401, 62))
    def edge(y, right):
        return (158 + (y - 214) * 6 / 186, y) if right else (138 - (y - 214) * 6 / 186, y)
    for k in range(len(ys) - 1):
        top_r = k % 2 == 0
        a1, a2 = edge(ys[k], not top_r), edge(ys[k + 1], not top_r)
        b1, b2 = edge(ys[k], top_r), edge(ys[k + 1], top_r)
        a.poly([b1, a1, a2], '#e8eef5', sw=3)
        a.poly([b1, a2, b2], '#bfeaf5', sw=3)
    a.leaded_line('M138 214 L132 400 M158 214 L164 400', GOLD, 3)
    # 목과 얼굴
    a.poly([(138, 180), (158, 180), (160, 200), (136, 200)], SKIN, sw=3)
    # 머리카락은 보이지 않는다 (유리 지휘관 규칙, 2026-12-05 만든 사람: '머리 장식이나 후광으로 머리카락을 가린다'):
    # 관 아래로 드리운 너울이 머리와 얼굴 옆을 덮는다. 이리스의 흰 너울과 갈리게 연보라·은 거울 빛깔, 한쪽마다 두 조각
    a.poly([(148, 122), (120, 128), (106, 158), (106, 204), (148, 204)], '#9d8fd8')
    a.poly([(148, 122), (176, 128), (190, 158), (190, 204), (148, 204)], '#8576c4')
    a.poly([(126, 126), (112, 140), (104, 176), (108, 212), (130, 218), (126, 160), (134, 134)], VIOLET_L)
    a.poly([(170, 126), (184, 140), (192, 176), (188, 212), (166, 218), (170, 160), (162, 134)], VIOLET)
    # 얼굴은 너울 위에 온전한 원으로 (이리스처럼 둥글게. 너울이 얼굴 옆을 덮으면 각져 보인다, 2026-12-05)
    a.circle(148, 160, 27, SKIN)
    # 목까지 여민 높은 깃과 은빛 별 여밈
    a.poly([(128, 190), (168, 190), (172, 218), (124, 218)], '#6a56b8')
    a.leaded_line('M128 190 L124 218 M168 190 L172 218', SILVER, 3)
    a.star(148, 214, 9, WHITE, points=4, inner=0.4, sw=2)
    # 이국적인 큰 관 (2026-12-05 만든 사람: '머리 장식 추가해 이국적인 큰 왕관 모자 장신구 등'):
    # 거울 조각을 이어 붙인 뾰족한 아치 관(코코시니크처럼)과 가운데 큰 루비. 진주·구슬 장식은 '이리스에 비해 과해'로 뺐다 (2026-12-05).
    # 둥근 초상은 (150,170) 중심 반지름 약 120으로 자르니 관 끝은 y 56 아래로 둔다
    cx, cy = 148, 98
    arch = [(114, 128), (104, 108), (106, 88), (116, 72), (131, 61), (148, 56), (165, 61), (180, 72), (190, 88), (192, 108), (182, 128)]
    # 조각 빛깔은 거울(은·흰·하늘)에 보라 몇 장 — 이리스의 금·보라 장미창 후광과 갈리게
    panes = [SILVER, WHITE, '#bfeaf5', VIOLET_L, WHITE, SILVER, '#bfeaf5', VIOLET_L, WHITE, '#bfeaf5']
    for k in range(len(arch) - 1):
        a.poly([(cx, cy), arch[k], arch[k + 1]], panes[k], sw=3)
    a.poly([(cx, cy), arch[-1], (148, 120), arch[0]], GOLD, sw=3)
    a.leaded_line('M' + ' L'.join(f'{x} {y}' for x, y in arch), GOLD, 4)
    a.circle(cx, cy, 15, GOLD, sw=3)
    a.poly([(cx, cy - 11), (cx + 10, cy), (cx, cy + 11), (cx - 10, cy)], RED, sw=2.5)
    a.poly([(cx, cy - 11), (cx + 10, cy), (cx, cy)], '#e86a6f', sw=0)
    # 관의 띠
    a.leaded_line('M112 130 Q148 118 184 130', GOLD, 6)
    # 표정: 선만으로 (2026-12-05 만든 사람: '이리스처럼 선형으로만, 점은 빼고'). 이리스의 둥글게 감은 눈과 갈리게 ('눈매가 이리스랑 너무 비슷')
    # 눈 하나에 선 하나: 위로 둥근 선(이리스는 아래로 둥근 감은 눈. 2026-12-05 여섯 가안 가운데 2번). 입을 다문 담담한 일자 입
    a.path('M135 159 q5 -3 10 0 M151 159 q5 -3 10 0', stroke='#5a4a3a', sw=1.8)
    a.path('M143 176 q5 1 10 0', stroke='#5a4a3a', sw=1.8)
    # 손거울: 금테 타원. 얼굴을 비추지 않고 빛을 되비춘다 (2026-12-05 만든 사람: '얼굴 비추지 말고 빛이 반사되게, 이리스 무지개 빛 응용'):
    # 거울 면에 여덟 갈래 별빛, 거울에서 오른쪽 위로 무지개 빛줄기가 갈라져 나간다 (이리스의 프리즘 무지개를 받아치기로)
    mx, my = 218, 158
    a.poly([(211, 200), (225, 200), (224, 250), (212, 250)], GOLD, sw=3)
    a.ellipse(mx, my, 32, 42, '#cfe6ee')
    for k, col in enumerate(RAINBOW):
        y0 = 104 + k * 15
        a.poly([(mx + 6, my - 6), (292, y0), (292, y0 + 12)], col, sw=1.5, op=0.85)
    # 별빛은 가는 납선으로 (굵은 납선이면 검은 가시처럼 보인다), 뒤에 흰 빛무리
    a.add(f'<circle cx="{mx}" cy="{my - 4}" r="17" fill="#ffffff" fill-opacity="0.55"/>')
    a.star(mx, my - 4, 20, '#fff7cf', points=8, inner=0.35, sw=1.4)
    a.circle(mx, my - 4, 5, WHITE, sw=1.2)
    a.add(f'<polygon points="{pts([(mx - 22, my - 22), (mx - 8, my - 36), (mx + 20, my + 28), (mx + 6, my + 38)])}" fill="#ffffff" fill-opacity="0.28"/>')
    a.add(f'<ellipse cx="{mx}" cy="{my}" rx="32" ry="42" fill="none" stroke="{LEAD}" stroke-width="11"/>')
    a.add(f'<ellipse cx="{mx}" cy="{my}" rx="32" ry="42" fill="none" stroke="{GOLD}" stroke-width="6"/>')
    # 거울을 든 손과 소매
    a.poly([(246, 320), (214, 242), (232, 234), (262, 300)], '#5a46a8')
    a.poly([(208, 236), (228, 234), (232, 252), (212, 256)], SKIN, sw=3)
    a.glints(3, (40, 60, 250, 190))


# 신기루 (2026-12-16 만든 사람: 유리 신규 전술. 내 빈 칸마다 0/0/0 허상을 띄운다)
# 지평선에 선, 얼굴 없는 망토 차림 병사의 허상과 그 아래 아지랑이에 거꾸로 비친 모습(열기 신기루).
# 허상 조각은 옅은 색을 반쯤 비치게 칠해 뒤의 유리 그물이 비친다. 거꾸로 비친 모습은 더 옅게, 가로 띠마다 좌우로 어긋난다.
MIRAGE_FIG = [  # (조각, 색 번호) 발끝 (0, 0) 기준, 위로 음수
    ([(0, -188), (-21, -150), (21, -150)], 1),
    ([(-21, -150), (21, -150), (-36, -120)], 0),
    ([(21, -150), (36, -120), (-36, -120)], 2),
    ([(-36, -120), (0, -120), (-58, 0)], 2),
    ([(0, -120), (-58, 0), (0, 0)], 0),
    ([(0, -120), (0, 0), (58, 0)], 1),
    ([(0, -120), (36, -120), (58, 0)], 2),
]
MIRAGE_COL = ['#efeaff', '#cfc4ff', '#b8e6f2']
# 허상의 선 (2026-12-16 만든 사람: 최종안을 살리되 병사 선은 첫 시안처럼 흰색으로). 납선 대신 흰 선이라 빛으로 그린 듯 비친다
MIRAGE_LINE = '#f6f3ff'


def mirage_figure(a, cx, by, sc, op, flip=False, sw=2.5, line=MIRAGE_LINE):
    """허상 병사 하나 (flip: 지평선 아래 거꾸로 비친 모습). 얼굴 자리는 어둡게 비어 있다. 선은 흰색"""
    k = -1 if flip else 1
    tr = lambda pp: [(cx + x * sc, by + k * y * sc) for x, y in pp]
    # 창: 망토 오른쪽에 세운 긴 창
    a.poly(tr([(47, -214), (52, -214), (52, 0), (47, 0)]), MIRAGE_COL[0], sw=sw * 0.8, op=op, stroke=line)
    a.poly(tr([(49.5, -238), (42, -212), (57, -212)]), GOLD_L, sw=sw * 0.8, op=op, stroke=line)
    for pp, c in MIRAGE_FIG:
        a.poly(tr(pp), MIRAGE_COL[c], sw=sw, op=op, stroke=line)
    a.circle(cx, by + k * -150 * sc, 11 * sc, '#1a1440', sw=sw * 0.8, op=min(1, op + 0.25), stroke=line)


def mirage_scene(a, figs):
    """지평선 y=252. 위는 하늘(왼쪽 위에 옅은 해)과 허상, 아래는 아지랑이 띠에 끊겨 거꾸로 비친 허상"""
    hz = 252
    a.mesh(PAL['violet'])
    # 해: 옅은 원 하나와 가로로 번진 빛
    a.add('<ellipse cx="94" cy="98" rx="62" ry="14" fill="#fff3d6" fill-opacity="0.12"/>')
    a.circle(94, 98, 15, '#fff3d6', sw=3, op=0.75)
    # 땅: 지평선 아래를 한 단계 어둡게
    a.add(f'<rect x="0" y="{hz}" width="{W}" height="{H - hz}" fill="#0b0820" fill-opacity="0.3"/>')
    # 거꾸로 비친 모습: 굵은 가로 띠 넷, 띠마다 좌우로 어긋난다
    for j, dx in enumerate([0, -7, 6, -4]):
        y0 = hz + 4 + j * 22
        a.add(f'<clipPath id="{a.cid}-b{j}"><rect x="0" y="{y0}" width="{W}" height="18"/></clipPath><g clip-path="url(#{a.cid}-b{j})"><g transform="translate({dx} 0)" opacity="0.55">')
        for cx, sc, op in figs:
            mirage_figure(a, cx, hz, sc, op * 0.9, flip=True, sw=1.8)
        a.add('</g></g>')
    # 띠 사이의 납선 (물결처럼 살짝 굽는다)
    for j in range(4):
        y = hz + 2 + j * 22
        a.path(f'M16 {y} Q 80 {y - 3} 150 {y} T 284 {y}', stroke=LEAD, sw=3)
    # 아지랑이 띠: 지평선을 따라 옅은 금빛·연보라 가는 조각
    x, k = 16, 0
    while x < W - 16:
        w = a.rnd.uniform(24, 42)
        x1 = min(W - 16, x + w)
        a.poly([(x, hz - 6), (x1, hz - 4), (x1 - 4, hz + 3), (x - 4, hz + 2)], GOLD_L if k % 2 == 0 else VIOLET_L, sw=2, op=0.6)
        x, k = x1, k + 1
    # 서 있는 허상 (뒤의 것부터)
    for cx, sc, op in figs:
        mirage_figure(a, cx, hz - 3, sc, op)
    a.glints(3, (40, 110, 260, 240))


def mirage(a):
    """신기루 (전술): 지평선 위 세 병사의 허상 (가운데가 크고 둘은 뒤에, 더 옅게)"""
    mirage_scene(a, [(74, 0.58, 0.42), (226, 0.58, 0.42), (150, 0.8, 0.7)])


def mirage_image(a):
    """신기루 (허상, 판 위의 0/0/0): 병사 하나"""
    mirage_scene(a, [(146, 0.84, 0.7)])


# ── 시즌 1 '별이 지는 밤' (2026-12-31) ─────────────────────

def star_gatherer(a):
    """별빛 수집가: 두건 쓴 사람이 큰 유리병을 들어 올려 떨어지는 별을 받는다. 병 속에 모은 별이 빛난다 (성장: 턴마다 수치 +1)"""
    a.mesh(PAL[FAMILY['star_gatherer']])
    # 병에서 번지는 빛
    a.fan(204, 150, 170, 22, [GOLD_L, '#fff7cf'], op=0.22, sw=0)
    # 떨어지는 별의 꼬리 (오른쪽 위에서 병으로)
    a.poly([(262, 26), (272, 36), (212, 96)], WHITE, sw=0, op=0.75)
    a.poly([(226, 20), (234, 26), (204, 92)], GOLD_L, sw=0, op=0.6)
    # 망토 (세 조각)
    a.poly([(122, 196), (56, 356), (100, 356)], '#2f4a8f')
    a.poly([(122, 196), (100, 356), (150, 356), (144, 196)], '#3f5fae')
    a.poly([(144, 196), (150, 356), (198, 356), (166, 210)], '#5574c4')
    a.poly([(120, 246), (148, 246), (152, 356), (118, 356)], GOLD, sw=3)
    # 든 팔과 병
    a.poly([(148, 206), (182, 178), (196, 190), (166, 224)], '#5574c4')
    a.circle(192, 182, 8, SKIN, sw=3)
    a.poly([(170, 108), (204, 108), (204, 178), (160, 178)], '#bfeaf5')
    a.poly([(204, 108), (238, 108), (248, 178), (204, 178)], '#e6f7fc')
    a.poly([(166, 92), (242, 92), (242, 108), (166, 108)], GOLD, sw=3)
    a.star(186, 148, 15, GOLD, sw=2)
    a.star(222, 132, 11, WHITE, sw=2)
    a.star(218, 160, 8, GOLD_L, sw=1.5)
    # 내린 팔
    a.poly([(102, 208), (118, 200), (108, 270), (90, 266)], '#2f4a8f')
    a.circle(98, 272, 7, SKIN, sw=3)
    # 두건과 얼굴
    a.poly([(92, 184), (96, 148), (120, 128), (146, 140), (154, 176), (142, 200), (106, 202)], '#6a5acd')
    a.circle(124, 170, 16, SKIN)
    a.path('M118 168 h4 M129 168 h4 M121 177 q4 3 8 0', stroke='#5a4a3a', sw=1.8)
    # 병으로 떨어지는 별
    a.star(208, 66, 16, WHITE, sw=2)
    a.star(250, 48, 9, GOLD_L, sw=2)
    a.star(70, 104, 7, WHITE, sw=1.5)
    a.star(62, 236, 5, GOLD_L, sw=1.5)
    a.glints(2, (40, 220, 100, 330))


def meteor_shower(a):
    """유성우 (전술): 별 다섯이 비스듬히 떨어진다. 긴 빛 꼬리, 아래는 어두운 언덕 (별 다섯이 무작위 상대에게 피해 1씩)"""
    a.mesh(PAL[FAMILY['meteor_shower']])
    # 별 다섯: (머리 x, y, 크기, 꼬리 길이). 오른쪽 위에서 왼쪽 아래로
    for hx, hy, r, ln, col in [(96, 250, 17, 150, WHITE), (164, 196, 14, 130, GOLD_L), (70, 150, 11, 100, GOLD_L),
                               (212, 268, 12, 120, WHITE), (224, 138, 16, 120, WHITE)]:
        tx, ty = hx + ln * 0.62, hy - ln * 0.78
        a.poly([(tx - 2, ty), (tx + 2, ty + 2), (hx + r * 0.5, hy + r * 0.2), (hx - r * 0.3, hy - r * 0.5)], col, sw=0, op=0.55)
        a.poly([(tx, ty), (hx + r * 0.15, hy - r * 0.1), (hx - r * 0.1, hy - r * 0.25)], '#fff7cf', sw=0, op=0.8)
        a.star(hx, hy, r, col, sw=2)
    # 어두운 언덕
    a.poly([(0, 400), (0, 338), (60, 318), (118, 334), (150, 400)], '#3a2a14')
    a.poly([(150, 400), (118, 334), (186, 310), (250, 326), (300, 312), (300, 400)], '#2c200f')
    a.glints(2, (40, 60, 150, 120))


def glass_owl(a):
    """유리 올빼미: 날개를 편 올빼미를 앞에서 본다. 금빛 고리의 두 눈 (능력 없는 비행 유닛)"""
    a.mesh(PAL[FAMILY['glass_owl']])
    a.fan(150, 150, 220, 26, [GOLD_L, '#fff7cf'], op=0.2, sw=0)
    wing = [(118, 150), (70, 118), (30, 132), (22, 178), (40, 226), (78, 250), (116, 244)]
    cols = [WHITE, '#bfeaf5', CYAN, BLUE_L, SILVER, '#e3eef8']
    for side in (lambda p: p, mirror):
        hub = side([(124, 196)])[0]
        o = side(wing)
        for k in range(len(o) - 1):
            a.poly([hub, o[k], o[k + 1]], cols[k])
    # 꼬리
    a.poly([(150, 282), (124, 332), (150, 344)], SILVER_D)
    a.poly([(150, 282), (150, 344), (176, 332)], SILVER)
    # 몸통
    a.poly([(120, 176), (150, 176), (150, 302), (112, 252)], '#e3eef8')
    a.poly([(150, 176), (180, 176), (188, 252), (150, 302)], '#b8cde0')
    for k, (x, y) in enumerate([(132, 212), (150, 212), (168, 212), (141, 238), (159, 238), (150, 264)]):
        a.poly([(x - 9, y - 10), (x + 9, y - 10), (x, y + 8)], [GOLD_L, WHITE][k % 2], sw=2)
    # 머리 (귀깃 둘)
    a.poly([(108, 124), (122, 88), (150, 110), (150, 186), (116, 172)], WHITE)
    a.poly([(192, 124), (178, 88), (150, 110), (150, 186), (184, 172)], '#d6e4f2')
    for sx in (-1, 1):
        a.circle(150 + 19 * sx, 138, 17, GOLD, sw=4)
        a.circle(150 + 19 * sx, 138, 8, '#1b2433', sw=0)
        a.circle(150 + 19 * sx - 3, 135, 2.5, WHITE, sw=0)
    a.poly([(143, 152), (157, 152), (150, 170)], '#e09a2c', sw=3)
    a.glints(3, (50, 110, 250, 300))


def star_telescope(a):
    """천체 망원경 (건축, 성장: 이 땅의 유닛은 매 턴 무작위 스탯 +1): 옥상 난간 앞, 삼각대에 올린 큰 황동 굴절 망원경이
    왼쪽 위의 밝은 별 하나를 겨눈다. 별빛이 대물렌즈로 모인다. 전망대(가는 탑 + 둥근 지붕 + 작은 금빛 막대)와 갈리게
    경통 자체가 화면을 비스듬히 가로지르는 주제다: 굵은 경통, 적도의의 균형추, 벌린 세 다리."""
    a.mesh(PAL[FAMILY['star_telescope']])
    S = (66, 92)                                   # 겨눈 별
    ang = math.radians(45)
    d = (-math.cos(ang), -math.sin(ang))           # 경통 축: 접안부 → 대물렌즈 (왼쪽 위로)
    n = (-d[1], d[0])                              # 경통의 윗면 쪽 (오른쪽 위)
    E = (S[0] - 240 * d[0], S[1] - 240 * d[1])     # 경통 뒤끝. 축을 늘이면 별에 닿는다

    def T(u, v):
        return (E[0] + u * d[0] + v * n[0], E[1] + u * d[1] + v * n[1])

    # 별에서 번지는 빛, 대물렌즈로 모이는 빛줄기
    a.fan(S[0], S[1], 190, 22, [GOLD_L, '#fff7cf'], op=0.2, sw=0)
    a.poly([S, T(197, 24), T(197, -24)], '#fff7cf', sw=0, op=0.5)
    for x, y, r in [(206, 70, 5), (252, 138, 4), (44, 206, 4), (150, 44, 4), (116, 62, 3)]:
        a.star(x, y, r, WHITE, sw=0)

    # 옥상: 뒤쪽 난간과 바닥 (주제보다 어둡고 조용하게)
    a.poly([(16, 302), (284, 302), (284, 312), (16, 312)], '#3b4766', sw=3)
    for k in range(10):
        x = 33 + k * 26
        a.poly([(x - 6, 312), (x + 6, 312), (x + 4, 324), (x + 6, 338), (x - 6, 338), (x - 4, 324)], '#2f3a55', sw=2.5)
    a.poly([(16, 338), (284, 338), (284, 348), (16, 348)], '#3b4766', sw=3)
    tiles = [16, 84, 150, 216, 284]
    for k in range(4):
        x0, x1 = tiles[k], tiles[k + 1]
        b0, b1 = 150 + (x0 - 150) * 1.5, 150 + (x1 - 150) * 1.5
        a.poly([(x0, 348), (x1, 348), (b1, 400), (b0, 400)], ['#262d3f', '#1f2536'][k % 2], sw=3)

    # 삼각대: 뒤 다리, 앞의 두 다리 (나무), 다리를 잇는 받침
    hx, hy = T(84, -46)[0], T(84, -46)[1] + 20     # 가대 바로 아래의 삼각대 머리
    a.poly([(hx - 4, hy), (hx + 4, hy), (hx + 12, 356), (hx + 5, 356)], '#6b4a2a', sw=3)
    a.poly([(hx - 20, 284), (hx + 25, 284), (hx + 22, 292), (hx - 17, 292)], '#8a6a3a', sw=3)
    for sx in (-1, 1):
        fx = hx + sx * 62
        a.poly([(hx + sx * 2 - 6, hy), (hx + sx * 2 + 6, hy), (fx + 4, 368), (fx - 4, 368)], ['#a9793c', '#8a6a3a'][sx > 0], sw=3.5)
        a.poly([(fx - 8, 364), (fx + 8, 364), (fx + 10, 374), (fx - 10, 374)], GOLD, sw=2.5)

    # 적도의: 균형추 막대와 추, 경통을 받치는 가대
    cw = T(84, -98)
    a.leaded_line(f'M{T(84, -34)[0]:.1f} {T(84, -34)[1]:.1f} L{cw[0]:.1f} {cw[1]:.1f}', SILVER, 4)
    a.poly([T(71, -82), T(97, -82), T(97, -92), T(71, -92)], SILVER_D, sw=3)
    a.poly([T(71, -92), T(97, -92), T(97, -102), T(71, -102)], '#7b95b2', sw=3)
    a.poly([T(70, -46), T(98, -46), (hx - 8, hy + 6), (hx + 8, hy + 6)], SILVER_D, sw=3.5)
    a.poly([T(64, -19), T(104, -19), T(98, -46), T(70, -46)], SILVER, sw=3.5)
    a.circle(hx, hy - 4, 6, GOLD, sw=2.5)

    # 경통: 접안부 → 초점 조절부 → 황동 경통 (마디마다 위아래로 맞물린 삼각 조각) → 이슬 가리개 → 대물렌즈
    a.poly([T(-38, 10), T(-26, 10), T(-26, -10), T(-38, -10)], SILVER_D, sw=3)
    a.poly([T(-26, 7.5), T(0, 7.5), T(0, -7.5), T(-26, -7.5)], SILVER, sw=3)
    a.poly([T(-21, 7.5), T(-8, 7.5), T(-8, 26), T(-21, 26)], SILVER_D, sw=3)          # 천정 미러의 접안렌즈
    a.poly([T(-24, 26), T(-5, 26), T(-5, 33), T(-24, 33)], '#1b2433', sw=2.5)

    def body(u0, u1, h0, h1, top, bot, m):
        """경통 한 마디: 윗변이 넓은 밝은 삼각 조각과 아랫변이 넓은 짙은 삼각 조각이 번갈아 맞물린다"""
        L = (u1 - u0) / m
        hh = lambda u: h0 + (h1 - h0) * (u - u0) / (u1 - u0)
        up = lambda u: T(u, hh(u))
        dn = lambda u: T(u, -hh(u))
        a.poly([up(u0), dn(u0), dn(u0 + L / 2)], bot, sw=3.5)
        for k in range(m):
            ua = u0 + k * L
            a.poly([up(ua), up(ua + L), dn(ua + L / 2)], top, sw=3.5)
            if k < m - 1:
                a.poly([dn(ua + L / 2), dn(ua + 1.5 * L), up(ua + L)], bot, sw=3.5)
        a.poly([up(u1), dn(u1), dn(u1 - L / 2)], bot, sw=3.5)

    body(8, 70, 18, 19.5, GOLD_L, GOLD, 2)
    body(84, 146, 19.5, 21, GOLD_L, GOLD, 2)
    body(154, 197, 25, 26, '#fff7cf', GOLD_L, 1)
    for u0, u1, h in [(0, 8, 21), (70, 84, 23), (146, 154, 25.5)]:
        a.poly([T(u0, h), T(u1, h), T(u1, -h), T(u0, -h)], '#c98a2b', sw=3.5)
    # 파인더 (작은 길잡이 망원경)
    a.poly([T(92, 29), T(142, 29), T(142, 37), T(92, 37)], SILVER, sw=3)
    for u in (100, 132):
        a.poly([T(u - 3, 20), T(u + 3, 20), T(u + 3, 29), T(u - 3, 29)], SILVER_D, sw=2)
    # 대물렌즈
    lens = [(math.cos(2 * math.pi * k / 16) * 8, math.sin(2 * math.pi * k / 16) * 26) for k in range(16)]
    a.poly([T(197 + du, dv) for du, dv in lens], '#bfeaf5', sw=3.5)
    a.add(f'<polygon points="{pts([T(196, 17), T(201, 9), T(198, -3), T(193, 7)])}" fill="#ffffff" fill-opacity="0.7"/>')

    # 겨눈 별 하나
    a.star(S[0], S[1], 15, GOLD_L, rot=-math.pi / 4, inner=0.4, sw=2)
    a.star(S[0], S[1], 26, WHITE, sw=2)
    a.glints(2, (150, 60, 260, 130))


CARDS = {
    'glass_butterfly': (glass_butterfly, 11), 'lens_archer': (lens_archer, 12), 'mirror_shieldbearer': (mirror_shieldbearer, 13),
    'glass_paladin': (glass_paladin, 14), 'prism_priest': (prism_priest, 15), 'chandelier_warden': (chandelier_warden, 16),
    'glass_tower_giant': (glass_tower_giant, 17), 'prism_dragon': (prism_dragon, 18),
    'greenhouse': (greenhouse, 21), 'observatory': (observatory, 22), 'cathedral_window': (cathedral_window, 23),
    'glass_cathedral': (glass_cathedral, 24),
    'refraction': (refraction, 31), 'reflection': (reflection, 32), 'transparency': (transparency, 33),
    'glare': (glare, 34), 'crack_mending': (crack_mending, 35), 'mirage': (mirage, 36), 'mirage_image': (mirage_image, 19),
    'polishing': (polishing, 41), 'tempered_glass': (tempered_glass, 42), 'staining': (staining, 43),
    'hero_glass': (hero_glass, 91), 'hero_bella': (hero_bella, 92),
    # 시즌 1: 유닛 5x, 건축 6x, 전술 7x, 강화 8x
    'star_gatherer': (star_gatherer, 51), 'glass_owl': (glass_owl, 52), 'meteor_shower': (meteor_shower, 71),
}

# 보관한 그림 (2026-12-31 밤 만든 사람: 시즌 1에서 뺀 카드의 그림을 나중에 다시 쓸 수 있게 둔다).
# 게임에는 들어가지 않는다: `python3 <이 파일> assets/shelf/season-1 shelf`로만 그린다. 다시 쓸 때는 CARDS로 옮긴다
SHELF = {
    'star_telescope': (star_telescope, 61),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    cards = SHELF if 'shelf' in sys.argv[2:] else CARDS
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed) in cards.items():
        a = Art(cid, seed)
        fn(a)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(a.svg())
    print(f'{len(cards)}장 생성 → {out}')


if __name__ == '__main__':
    main()
