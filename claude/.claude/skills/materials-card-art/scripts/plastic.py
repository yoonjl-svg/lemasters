#!/usr/bin/env python3
"""플라스틱 세력 카드 그림 생성기 (시안).

기법: 블리스터 포장 속 광택 장난감.
- 틀: 진한 색 받침 카드 + 걸이 구멍 + 투명한 플라스틱 거품(블리스터). 플라스틱은 '감싸는 재료'다.
- 배경: 연한 사탕색 배경지 + 시드로 정한 빛의 중심에서 멀어질수록 커지는 망점(팝아트).
- 선: 각 부품을 그 색의 짙은 색으로 두른 둥근 외곽선. 부품 사이의 틈이 조립 장난감의 이음매가 된다.
- 빛: 부품마다 왼쪽 위 밝은 그라데이션 + 흰 반사 한 점 + 오른쪽 아래 반사광. 거품 가장자리의 흰 반사.
- 색: 원색 장난감 색. 서명 색은 형광 분홍(봉인·포장).
틀과 배경은 주제보다 한 단계 낮게(어둡게·흐리게) 둔다.

사용: python3 plastic.py <출력 폴더>
"""
import math
import os
import random
import sys

W, H = 300, 400
BUBBLE = (20, 44, 280, 386)
BR = 26
PINK = '#ff3e9a'

RED, ORANGE, YELLOW = '#ff4d4d', '#ff9a3d', '#ffd23f'
GREEN, TEAL, BLUE, NAVY = '#35d07f', '#22c3b0', '#2f7bff', '#2a4aa8'
PURPLE, SKIN, WHITE, CHAR = '#9a5cff', '#ffd9b8', '#f7f9ff', '#2b3140'
SILVER, STEEL, STEEL_D = '#c9d3e0', '#7d89a3', '#5b6680'
SEA, SEA_L = '#2f7bff', '#5cb4ff'

PAL = {  # 배경 위, 배경 아래, 받침 카드
    'sky': ('#e6f3ff', '#a9cff5', '#1d477f'),
    'peach': ('#ffece0', '#ffc2a2', '#8e3637'),
    'mint': ('#dffff2', '#a2e5cc', '#1b5f53'),
    'lilac': ('#f3ebff', '#cbb7f8', '#433583'),
    'lemon': ('#fffad8', '#ffe07e', '#7d5c12'),
}


def shade(hex_color, f):
    h = hex_color.lstrip('#')
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    if f >= 0:
        r, g, b = (int(c + (255 - c) * f) for c in (r, g, b))
    else:
        r, g, b = (int(c * (1 + f)) for c in (r, g, b))
    return '#%02x%02x%02x' % (r, g, b)


# ---- 모양: (path d, 경계 상자) ----

def rrect(x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    d = (f'M{x + r:.1f} {y:.1f} H{x + w - r:.1f} A{r:.1f} {r:.1f} 0 0 1 {x + w:.1f} {y + r:.1f} '
         f'V{y + h - r:.1f} A{r:.1f} {r:.1f} 0 0 1 {x + w - r:.1f} {y + h:.1f} H{x + r:.1f} '
         f'A{r:.1f} {r:.1f} 0 0 1 {x:.1f} {y + h - r:.1f} V{y + r:.1f} A{r:.1f} {r:.1f} 0 0 1 {x + r:.1f} {y:.1f} Z')
    return d, (x, y, x + w, y + h)


def ell(cx, cy, rx, ry):
    d = f'M{cx - rx:.1f} {cy:.1f} A{rx} {ry} 0 1 0 {cx + rx:.1f} {cy:.1f} A{rx} {ry} 0 1 0 {cx - rx:.1f} {cy:.1f} Z'
    return d, (cx - rx, cy - ry, cx + rx, cy + ry)


def blob(points, t=1.0):
    """점들을 지나는 매끈한 닫힌 곡선 (캣멀-롬)."""
    n = len(points)
    d = f'M{points[0][0]:.1f} {points[0][1]:.1f}'
    for i in range(n):
        p0, p1, p2, p3 = points[(i - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) * t / 6, p1[1] + (p2[1] - p0[1]) * t / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) * t / 6, p2[1] - (p3[1] - p1[1]) * t / 6)
        d += f' C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return d + ' Z', (min(xs), min(ys), max(xs), max(ys))


def capsule(x1, y1, x2, y2, r):
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * r, dx / L * r
    d = (f'M{x1 + nx:.1f} {y1 + ny:.1f} L{x2 + nx:.1f} {y2 + ny:.1f} A{r} {r} 0 0 0 {x2 - nx:.1f} {y2 - ny:.1f} '
         f'L{x1 - nx:.1f} {y1 - ny:.1f} A{r} {r} 0 0 0 {x1 + nx:.1f} {y1 + ny:.1f} Z')
    return d, (min(x1, x2) - r, min(y1, y2) - r, max(x1, x2) + r, max(y1, y2) + r)


def raw(d, box):
    return d, box


def bez(p0, p1, p2, p3, t):
    u = 1 - t
    x = u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0]
    y = u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]
    dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0])
    dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1])
    L = math.hypot(dx, dy) or 1
    return (x, y), (dx / L, dy / L)


class Art:
    def __init__(self, cid, seed, pal):
        self.cid = cid
        self.rnd = random.Random(seed)
        self.pal = PAL[pal]
        self.parts = []
        self.defs = []
        self.grads = {}
        self.n = 0

    def add(self, s):
        self.parts.append(s)

    def uid(self):
        self.n += 1
        return f'{self.cid}-{self.n}'

    def grad(self, color):
        if color not in self.grads:
            gid = f'{self.cid}-g{len(self.grads)}'
            self.defs.append(f'<linearGradient id="{gid}" x1="0.2" y1="0" x2="0.8" y2="1">'
                             f'<stop offset="0" stop-color="{shade(color, 0.4)}"/><stop offset="0.45" stop-color="{color}"/>'
                             f'<stop offset="1" stop-color="{shade(color, -0.3)}"/></linearGradient>')
            self.grads[color] = gid
        return self.grads[color]

    def part(self, shape, color, hl=True, op=None, out=3, rim=True):
        """광택 있는 사출 부품 하나: 그라데이션 + 외곽선 + 반사 한 점 + 반사광."""
        d, (x0, y0, x1, y1) = shape
        w, h = x1 - x0, y1 - y0
        o = f' opacity="{op}"' if op is not None else ''
        s = (f'<g{o}><path d="{d}" fill="url(#{self.grad(color)})" stroke="{shade(color, -0.62)}" '
             f'stroke-width="{out}" stroke-linejoin="round"/>')
        if hl or rim:
            cl = self.uid()
            self.defs.append(f'<clipPath id="{cl}"><path d="{d}"/></clipPath>')
            s += f'<g clip-path="url(#{cl})">'
            if rim:
                s += (f'<path d="{d}" transform="translate(-3 -3)" fill="none" stroke="{shade(color, 0.3)}" '
                      f'stroke-opacity="0.55" stroke-width="3"/>')
            if hl:
                fx, fy, frx, fry = (0.32, 0.22, 0.2, 0.08) if hl is True else hl
                cx, cy = x0 + w * fx, y0 + h * fy
                s += (f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{max(2.5, w * frx):.1f}" ry="{max(1.6, h * fry):.1f}" '
                      f'transform="rotate(-24 {cx:.1f} {cy:.1f})" fill="#fff" fill-opacity="0.7"/>')
            s += '</g>'
        self.add(s + '</g>')

    def tube(self, d, w, color, seams=0, op=None):
        """굵은 관 (뱀 몸통, 호스): 선을 겹쳐 둥근 광택을 낸다. seams는 마디 간격."""
        m = self.uid()
        self.defs.append(f'<mask id="{m}" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">'
                         f'<path d="{d}" fill="none" stroke="#fff" stroke-width="{w}" stroke-linecap="round"/></mask>')
        o = f' opacity="{op}"' if op is not None else ''
        s = (f'<g{o}><path d="{d}" fill="none" stroke="{shade(color, -0.62)}" stroke-width="{w + 6}" stroke-linecap="round"/>'
             f'<g mask="url(#{m})"><path d="{d}" fill="none" stroke="{color}" stroke-width="{w + 2}"/>'
             f'<path d="{d}" transform="translate({w * 0.24:.1f} {w * 0.24:.1f})" fill="none" stroke="{shade(color, -0.3)}" stroke-width="{w * 0.7:.1f}"/>'
             f'<path d="{d}" transform="translate({-w * 0.2:.1f} {-w * 0.22:.1f})" fill="none" stroke="{shade(color, 0.35)}" stroke-width="{w * 0.4:.1f}"/>')
        if seams:
            s += (f'<path d="{d}" fill="none" stroke="{shade(color, -0.6)}" stroke-opacity="0.55" stroke-width="{w + 2}" '
                  f'stroke-dasharray="1.8 {seams}"/>')
        s += (f'<path d="{d}" transform="translate({-w * 0.25:.1f} {-w * 0.29:.1f})" fill="none" stroke="#fff" '
              f'stroke-opacity="0.7" stroke-width="{max(2, w * 0.09):.1f}" stroke-linecap="round"/></g></g>')
        self.add(s)

    def line(self, d, color, w, op=None):
        o = f' stroke-opacity="{op}"' if op is not None else ''
        self.add(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{o}/>')

    def fill(self, d, color, op=None, stroke=None, sw=0, sop=None):
        o = f' fill-opacity="{op}"' if op is not None else ''
        st = f' stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"' if stroke else ''
        so = f' stroke-opacity="{sop}"' if sop is not None else ''
        self.add(f'<path d="{d}" fill="{color}"{o}{st}{so}/>')

    def shadow(self, cx, cy, rx, ry, op=0.32):
        self.add(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{shade(self.pal[1], -0.6)}" '
                 f'fill-opacity="{op}" filter="url(#{self.cid}-blur)"/>')

    def halftone(self):
        """빛의 중심에서 멀어질수록 커지는 망점."""
        x0, y0, x1, y1 = BUBBLE
        cx, cy = self.rnd.uniform(90, 210), self.rnd.uniform(110, 190)
        col = shade(self.pal[1], -0.16)
        step, out = 11, []
        for j, y in enumerate(range(y0 + 4, y1, step)):
            for x in range(x0 + 4 + (step // 2 if j % 2 else 0), x1, step):
                r = 0.3 + 2.6 * min(1.0, math.hypot(x - cx, y - cy) / 230)
                if r > 0.6:
                    out.append(f'<circle cx="{x}" cy="{y}" r="{r:.1f}"/>')
        return f'<g fill="{col}" fill-opacity="0.55">{"".join(out)}</g>'

    def svg(self):
        c = self.cid
        top, base, back = self.pal
        x0, y0, x1, y1 = BUBBLE
        bub = rrect(x0, y0, x1 - x0, y1 - y0, BR)[0]
        dots = self.halftone()
        defs = (f'<clipPath id="{c}-bub"><path d="{bub}"/></clipPath>'
                f'<linearGradient id="{c}-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>'
                f'<stop offset="1" stop-color="{base}"/></linearGradient>'
                f'<radialGradient id="{c}-vig" cx="50%" cy="45%" r="70%"><stop offset="0.6" stop-color="{shade(base, -0.5)}" stop-opacity="0"/>'
                f'<stop offset="1" stop-color="{shade(base, -0.5)}" stop-opacity="0.3"/></radialGradient>'
                f'<pattern id="{c}-card" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="#fff" fill-opacity="0.09"/></pattern>'
                f'<filter id="{c}-blur" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="5"/></filter>'
                + ''.join(self.defs))
        # 받침 카드와 걸이 구멍
        frame = (f'<rect width="{W}" height="{H}" fill="{back}"/><rect width="{W}" height="{H}" fill="url(#{c}-card)"/>'
                 f'<path d="{rrect(126, 17, 48, 8, 4)[0]} {ell(150, 21, 7, 7)[0]}" fill="#0c0e13" stroke="{shade(back, -0.45)}" stroke-width="1.5"/>'
                 f'<path d="{rrect(13, 37, 274, 356, 32)[0]}" fill="#ffffff" fill-opacity="0.07" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.2"/>')
        inside = (f'<g clip-path="url(#{c}-bub)"><rect width="{W}" height="{H}" fill="url(#{c}-bg)"/>{dots}'
                  + '\n'.join(self.parts)
                  + f'<rect width="{W}" height="{H}" fill="url(#{c}-vig)"/>'
                  f'<polygon points="{x0},{y0} {x0 + 96},{y0} {x0},{y0 + 128}" fill="#fff" fill-opacity="0.07"/>'
                  f'<polygon points="{x0 + 108},{y0} {x0 + 122},{y0} {x0},{y0 + 164} {x0},{y0 + 146}" fill="#fff" fill-opacity="0.05"/></g>')
        # 거품 가장자리: 벽 두께와 반사
        edge = (f'<path d="{bub}" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.6"/>'
                f'<path d="{rrect(x0 + 5, y0 + 5, x1 - x0 - 10, y1 - y0 - 10, BR - 5)[0]}" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1"/>'
                f'<path d="M{x0 + 7} 300 V{y0 + 38} Q{x0 + 7} {y0 + 7} {x0 + 38} {y0 + 7} H140" fill="none" stroke="#fff" stroke-opacity="0.6" stroke-width="2.6" stroke-linecap="round"/>'
                f'<path d="M{x1 - 7} 112 V300" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="2" stroke-linecap="round"/>')
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{defs}</defs>'
                f'{frame}{inside}{edge}</svg>\n')


# ---- 카드 ----

def block_soldier(a):
    """블록 병정 (2코스트 유닛): 둥근 블록을 조립한 장난감 병정. 높은 군모, 창과 방패."""
    a.shadow(150, 334, 70, 9)
    a.part(capsule(86, 326, 86, 102, 5), ORANGE, hl=False)
    a.part(blob([(86, 62), (99, 96), (86, 106), (73, 96)]), SILVER)
    a.part(rrect(121, 262, 25, 58, 6), NAVY)
    a.part(rrect(154, 262, 25, 58, 6), NAVY)
    a.part(rrect(113, 312, 36, 21, 8), CHAR)
    a.part(rrect(151, 312, 36, 21, 8), CHAR)
    a.part(rrect(114, 244, 72, 28, 8), NAVY)
    a.part(capsule(98, 182, 88, 232, 13), BLUE)
    a.part(capsule(202, 182, 214, 224, 13), BLUE)
    a.part(rrect(106, 166, 88, 88, 18), BLUE)
    a.part(rrect(106, 236, 88, 14, 4), CHAR, hl=False)
    a.part(rrect(141, 233, 18, 20, 4), YELLOW, hl=False)
    a.part(ell(150, 198, 11, 11), YELLOW)
    a.part(ell(87, 238, 12, 11), SKIN)
    a.part(rrect(138, 156, 24, 16, 4), SKIN, hl=False)
    a.part(ell(150, 136, 27, 26), SKIN)
    a.part(ell(140, 138, 3.2, 4.4), CHAR, hl=False, rim=False, out=1)
    a.part(ell(160, 138, 3.2, 4.4), CHAR, hl=False, rim=False, out=1)
    a.line('M126 132 Q128 156 150 162 Q172 156 174 132', YELLOW, 3)
    a.part(capsule(150, 76, 150, 56, 7), WHITE)
    a.part(rrect(127, 70, 46, 50, 9), RED)
    a.part(rrect(127, 102, 46, 9, 2), YELLOW, hl=False)
    a.part(ell(150, 88, 6, 6), YELLOW)
    a.part(rrect(121, 114, 58, 10, 5), CHAR, hl=False)
    a.part(rrect(186, 188, 60, 76, 15), YELLOW)
    a.part(ell(216, 226, 14, 14), RED)


def plastic_leviathan(a):
    """플라스틱 리바이어던 (8코스트 최강): 마디로 이은 광택 바다뱀이 장난감 물결 위로 솟는다."""
    a.part(raw('M20 400 V316 ' + ' '.join(f'A20 20 0 0 1 {x + 40} 316' for x in range(20, 300, 40)) + ' V400 Z',
               (20, 296, 300, 400)), SEA_L, hl=False)
    a.tube('M178 356 C180 262 268 262 274 356', 30, GREEN, seams=20)
    # 등지느러미
    neck = [((76, 356), (62, 284), (92, 228), (128, 204)), ((128, 204), (158, 184), (170, 168), (166, 140))]
    for seg, ts in zip(neck, ([0.35, 0.55, 0.75, 0.95], [0.3, 0.7])):
        for t in ts:
            (x, y), (dx, dy) = bez(*seg, t)
            nx, ny = (dy, -dx) if dy - dx < 0 else (-dy, dx)
            if nx + ny > 0:
                nx, ny = -nx, -ny
            b = 19
            a.part(blob([(x + nx * b - dx * 8, y + ny * b - dy * 8), (x + nx * (b + 20) - dx * 4, y + ny * (b + 20) - dy * 4),
                         (x + nx * b + dx * 10, y + ny * b + dy * 10), (x, y)]), RED, hl=False)
    a.tube('M76 356 C62 284 92 228 128 204 C158 184 170 168 166 140', 38, GREEN, seams=22)
    # 머리 (오른쪽을 본다)
    a.add('<g transform="translate(166 140) scale(1.16) translate(-166 -140)">')
    a.part(blob([(140, 128), (124, 104), (150, 112)]), RED, hl=False)
    a.part(blob([(152, 116), (146, 82), (174, 102)]), RED, hl=False)
    a.part(blob([(174, 102), (180, 72), (198, 98)]), RED, hl=False)
    a.part(blob([(176, 128), (246, 122), (248, 152), (186, 152)]), '#8a1d3d', hl=False, rim=False)
    a.part(blob([(148, 162), (186, 148), (232, 147), (248, 154), (222, 170), (180, 176)]), shade(GREEN, -0.12))
    for x in (198, 211, 224, 237):
        a.part(blob([(x - 5, 150), (x + 5, 150), (x, 140)]), WHITE, hl=False, rim=False, out=1.5)
    a.part(blob([(138, 148), (140, 116), (168, 96), (208, 96), (242, 106), (256, 122), (242, 131), (200, 133), (170, 148)]), GREEN)
    for x in (206, 219, 232, 244):
        a.part(blob([(x - 5, 131), (x + 5, 131), (x, 141)]), WHITE, hl=False, rim=False, out=1.5)
    a.part(ell(197, 113, 10, 8.5), YELLOW, hl=False, out=2.5)
    a.part(ell(199, 113, 2.2, 7.5), CHAR, hl=False, rim=False, out=1)
    a.fill(ell(194, 109.5, 1.8, 1.8)[0], '#ffffff')
    a.part(blob([(180, 101), (214, 95), (213, 103), (184, 108)], t=0.5), shade(GREEN, -0.35), hl=False, rim=False)
    a.fill(ell(244, 113, 2.6, 2)[0], CHAR)
    a.add('</g>')
    # 앞 물결과 떠다니는 쓰레기
    a.part(raw('M0 400 V352 ' + ' '.join(f'A20 20 0 0 1 {x + 40} 352' for x in range(0, 300, 40)) + ' V400 Z',
               (0, 332, 300, 400)), SEA, hl=False)
    for x in range(0, 300, 40):
        a.line(f'M{x + 9} 347 A14 14 0 0 1 {x + 22} 337', '#ffffff', 2.6, op=0.55)
    a.part(capsule(198, 372, 236, 362, 9), '#bfe8ff', op=0.9)
    a.part(capsule(236, 362, 247, 359, 5), RED, hl=False)
    a.part(ell(126, 374, 9, 5), YELLOW, hl=False)
    for k in range(3):
        a.line(f'M{48 + k * 17} 368 a8 5 0 1 0 0.1 0', CHAR, 5.5)
    for k in range(3):
        a.line(f'M{48 + k * 17} 368 a8 5 0 1 0 0.1 0', '#f4f6fa', 3)


def wrapping(a):
    """포장 (1코스트 전략): 상대 유닛을 랩으로 칭칭 감아 분홍 테이프로 봉인한다."""
    a.shadow(150, 340, 70, 9)
    # 안에 갇힌 기사 (플라스틱이 아닌 상대: 무광 회색)
    a.part(rrect(124, 270, 22, 60, 6), STEEL_D, hl=False)
    a.part(rrect(154, 270, 22, 60, 6), STEEL_D, hl=False)
    a.part(capsule(106, 186, 102, 262, 12), STEEL, hl=False)
    a.part(capsule(194, 186, 198, 262, 12), STEEL, hl=False)
    a.part(rrect(112, 172, 76, 104, 18), STEEL, hl=False)
    a.part(rrect(145, 160, 10, 92, 4), SILVER, hl=False)
    a.part(rrect(128, 238, 44, 10, 4), STEEL_D, hl=False)
    a.part(capsule(150, 120, 150, 92, 7), RED, hl=False)
    a.part(rrect(118, 104, 64, 70, 22), STEEL, hl=False)
    a.part(rrect(130, 132, 40, 8, 4), CHAR, hl=False, rim=False)
    # 랩
    film = blob([(150, 100), (188, 112), (214, 150), (224, 214), (217, 288), (196, 330), (150, 344), (104, 330),
                 (83, 288), (76, 214), (86, 150), (112, 112)])[0]
    a.fill(film, 'none', stroke=shade(a.pal[1], -0.55), sw=4.5, sop=0.35)
    a.fill(film, '#ffffff', op=0.26, stroke='#ffffff', sw=2.2, sop=0.85)
    top = blob([(150, 102), (122, 60), (138, 72), (150, 54), (162, 72), (178, 60)])[0]
    a.fill(top, 'none', stroke=shade(a.pal[1], -0.55), sw=4, sop=0.35)
    a.fill(top, '#ffffff', op=0.35, stroke='#ffffff', sw=1.8, sop=0.85)
    a.line('M150 98 L142 70 M150 98 L158 70', shade(a.pal[1], -0.5), 1.4, op=0.3)
    for d in ('M100 160 Q122 192 104 232', 'M202 150 Q186 202 208 252', 'M118 304 Q150 288 184 306',
              'M114 118 Q132 142 152 132', 'M168 120 Q178 136 198 132'):
        a.line(d, shade(a.pal[1], -0.5), 1.6, op=0.22)
        a.line(d, '#ffffff', 1.4, op=0.55)
    a.line('M94 172 Q84 224 96 282', '#ffffff', 3.6, op=0.85)
    a.line('M206 128 Q216 160 214 192', '#ffffff', 2.6, op=0.6)
    # 봉인 테이프와 묶음 끈 (서명 색)
    a.part(blob([(80, 248), (221, 190), (224, 214), (84, 272)], t=0.4), PINK)
    a.part(ell(152, 231, 15, 15), shade(PINK, 0.25))
    a.part(capsule(133, 100, 167, 100, 5.5), PINK)


CARDS = {
    'block_soldier': (block_soldier, 12, 'sky'),
    'plastic_leviathan': (plastic_leviathan, 18, 'peach'),
    'wrapping': (wrapping, 31, 'lilac'),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, pal) in CARDS.items():
        a = Art(cid, seed, pal)
        fn(a)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(a.svg())
    print(f'{len(CARDS)}장 생성 → {out}')


if __name__ == '__main__':
    main()
