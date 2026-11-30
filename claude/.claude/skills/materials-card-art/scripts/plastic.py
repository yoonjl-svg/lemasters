#!/usr/bin/env python3
"""플라스틱 세력 카드 그림 생성기 (시안 2차).

1차(블리스터 포장 속 광택 장난감)는 '시시한 동화 일러스트 같다'는 평으로 버렸다 (git 기록에 남아 있다).
2차는 플라스틱으로 만드는 미술 기법 두 가지. 유리·실리콘처럼 어두운 바탕에서 빛이 주인공이다.

A. acrylic (형광 아크릴): 레이저로 자른 형광 아크릴 판을 겹쳐 세운다.
   - 틀: 모서리를 볼트로 고정한 투명 아크릴 판. 빛나는 판 가장자리.
   - 배경: 어두운 유리판 뒤로 번지는 형광 빛 몇 덩이 (시드).
   - 선: 선 대신 잘린 단면이 빛난다. 세부는 흰 각인(레이저 각인은 젖빛 흰색).
   - 빛: 판마다 그림자로 층의 깊이, 위 왼쪽의 얇은 광택.
   - 색: 형광 분홍·주황·연두·노랑·하늘. 서명 색은 형광 분홍.
B. resin (레진 봉인): 투명 레진 덩어리 속에 봉인된 표본. 플라스틱은 썩지 않고, 상대를 감싸 봉인한다.
   - 틀: 모서리를 깎은 레진 덩어리. 빛을 모으는 가장자리.
   - 배경: 안에서 빛나는 레진, 갇힌 기포, 떠 있는 미세플라스틱 조각, 붓는 층 사이의 결 (시드).
   - 선: 어두운 실루엣의 윤곽만 레진 빛으로 빛난다.
   - 색: 카드마다 레진 색 하나 (호박·청록·분홍) + 형광 조각.

주제(카드별 모양)는 두 기법이 함께 쓴다. 판 하나 = 한 번에 잘린 조각 하나(같은 색).
사용: python3 plastic.py <출력 폴더> [acrylic|resin]
"""
import math
import os
import random
import sys

W, H = 300, 400

PINK, ORANGE, LIME = '#ff3ea5', '#ff7a1a', '#a8ff2e'
YELLOW, CYAN, BLUE = '#ffe53d', '#25d9ff', '#3d5cff'
SMOKE, CLEAR = '#7c86a3', '#e8f4ff'
FLUO = [PINK, ORANGE, LIME, YELLOW, CYAN]

RESIN = {  # 레진 색, 빛
    'amber': ('#ff9f1c', '#ffd98a'),
    'teal': ('#14c8b8', '#a6fff4'),
    'pink': ('#ff3e9a', '#ffc2e0'),
}


def shade(hex_color, f):
    h = hex_color.lstrip('#')
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    if f >= 0:
        r, g, b = (int(c + (255 - c) * f) for c in (r, g, b))
    else:
        r, g, b = (int(c * (1 + f)) for c in (r, g, b))
    return '#%02x%02x%02x' % (r, g, b)


# ---- 모양 (path d) ----

def rrect(x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    return (f'M{x + r:.1f} {y:.1f} H{x + w - r:.1f} A{r:.1f} {r:.1f} 0 0 1 {x + w:.1f} {y + r:.1f} '
            f'V{y + h - r:.1f} A{r:.1f} {r:.1f} 0 0 1 {x + w - r:.1f} {y + h:.1f} H{x + r:.1f} '
            f'A{r:.1f} {r:.1f} 0 0 1 {x:.1f} {y + h - r:.1f} V{y + r:.1f} A{r:.1f} {r:.1f} 0 0 1 {x + r:.1f} {y:.1f} Z')


def ell(cx, cy, rx, ry):
    return f'M{cx - rx:.1f} {cy:.1f} A{rx} {ry} 0 1 1 {cx + rx:.1f} {cy:.1f} A{rx} {ry} 0 1 1 {cx - rx:.1f} {cy:.1f} Z'


def blob(points, t=1.0):
    """점들을 지나는 매끈한 닫힌 곡선 (레이저로 둥글게 자른 모양)."""
    n = len(points)
    d = f'M{points[0][0]:.1f} {points[0][1]:.1f}'
    for i in range(n):
        p0, p1, p2, p3 = points[(i - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) * t / 6, p1[1] + (p2[1] - p0[1]) * t / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) * t / 6, p2[1] - (p3[1] - p1[1]) * t / 6)
        d += f' C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return d + ' Z'


def capsule(x1, y1, x2, y2, r):
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * r, dx / L * r
    return (f'M{x1 + nx:.1f} {y1 + ny:.1f} L{x2 + nx:.1f} {y2 + ny:.1f} A{r} {r} 0 0 0 {x2 - nx:.1f} {y2 - ny:.1f} '
            f'L{x1 - nx:.1f} {y1 - ny:.1f} A{r} {r} 0 0 0 {x1 + nx:.1f} {y1 + ny:.1f} Z')


def band(x1, y1, x2, y2, w):
    """끝을 반듯하게 자른 띠 (테이프)."""
    L = math.hypot(x2 - x1, y2 - y1) or 1
    nx, ny = -(y2 - y1) / L * w / 2, (x2 - x1) / L * w / 2
    return (f'M{x1 + nx:.1f} {y1 + ny:.1f} L{x2 + nx:.1f} {y2 + ny:.1f} L{x2 - nx:.1f} {y2 - ny:.1f} '
            f'L{x1 - nx:.1f} {y1 - ny:.1f} Z')


def star(cx, cy, r, inner=0.45, n=5):
    p = [(cx + (r if k % 2 == 0 else r * inner) * math.cos(-math.pi / 2 + math.pi * k / n),
          cy + (r if k % 2 == 0 else r * inner) * math.sin(-math.pi / 2 + math.pi * k / n)) for k in range(2 * n)]
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + ' Z'


def bez(p0, p1, p2, p3, t):
    u = 1 - t
    x = u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0]
    y = u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]
    dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0])
    dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1])
    L = math.hypot(dx, dy) or 1
    return (x, y), (dx / L, dy / L)


def ribbon_pts(segs, w0, w1, n=24):
    """곡선을 따라 굵기가 w0→w1로 변하는 띠의 (중심, 방향, 반폭) 표본."""
    out, total = [], len(segs) * n
    for si, seg in enumerate(segs):
        for i in range(n + (1 if si == len(segs) - 1 else 0)):
            (x, y), (dx, dy) = bez(*seg, i / n)
            f = (si * n + i) / total
            out.append(((x, y), (dx, dy), (w0 + (w1 - w0) * f) / 2))
    return out


def ribbon(segs, w0, w1, n=24):
    s = ribbon_pts(segs, w0, w1, n)
    left = [(x - dy * w, y + dx * w) for (x, y), (dx, dy), w in s]
    right = [(x + dy * w, y - dx * w) for (x, y), (dx, dy), w in s]
    p = left + right[::-1]
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + ' Z'


# ---- 장면: 주제를 판(layer) 목록으로 ----

class Scene:
    def __init__(self, bg, resin):
        self.bg = bg          # 아크릴: 어두운 판의 색
        self.resin = resin    # 레진: 레진 색 이름
        self.layers = []

    def layer(self, shapes, color, op=0.74, details=(), dw=1.6, tf='', clear=False, dim=0.0, lit=False):
        self.layers.append(dict(shapes=list(shapes), color=color, op=op, details=list(details), dw=dw,
                                tf=tf, clear=clear, dim=dim, lit=lit))


def paths(shapes, attrs):
    return ''.join(f'<path d="{d}" {attrs}/>' for d in shapes)


MASK = 'maskUnits="userSpaceOnUse" x="-100" y="-100" width="500" height="600"'
BIG = '<rect x="-100" y="-100" width="500" height="600"'


# ---- A. 형광 아크릴 ----

def render_acrylic(cid, seed, sc):
    rnd = random.Random(seed)
    defs = [f'<filter id="{cid}-sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter>',
            f'<filter id="{cid}-gl" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter>',
            f'<filter id="{cid}-bk" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>',
            f'<linearGradient id="{cid}-sheen" gradientUnits="userSpaceOnUse" x1="40" y1="40" x2="200" y2="260">'
            f'<stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.04"/>'
            f'<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
            f'<clipPath id="{cid}-panel"><path d="{rrect(10, 10, 280, 380, 18)}"/></clipPath>']
    body = []
    # 판 뒤로 번지는 형광 빛
    cols = [l['color'] for l in sc.layers if not l['clear']] or FLUO
    for _ in range(4):
        body.append(f'<circle cx="{rnd.uniform(40, 260):.0f}" cy="{rnd.uniform(60, 340):.0f}" r="{rnd.uniform(45, 85):.0f}" '
                    f'fill="{rnd.choice(cols)}" fill-opacity="{rnd.uniform(0.10, 0.17):.2f}" filter="url(#{cid}-bk)"/>')
    for k, l in enumerate(sc.layers):
        i = f'{cid}-L{k}'
        c, dim = l['color'], l['dim']
        edge = shade(c, 0.6 * (1 - dim))
        defs.append(f'<mask id="{i}e" {MASK}>{paths(l["shapes"], "fill=\"none\" stroke=\"#fff\" stroke-width=\"5\" stroke-linejoin=\"round\"")}'
                    f'{paths(l["shapes"], "fill=\"#000\"")}</mask>')
        defs.append(f'<mask id="{i}f" {MASK}>{paths(l["shapes"], "fill=\"#fff\"")}</mask>')
        tf = f' transform="{l["tf"]}"' if l['tf'] else ''
        op = l['op'] * (1 - dim * 0.55)
        s = (f'<g{tf}><g filter="url(#{cid}-sh)" opacity="{0.6 * (1 - dim * 0.4):.2f}"><g transform="translate(5 8)">'
             f'{paths(l["shapes"], "fill=\"#000\"")}</g></g>'
             f'<g opacity="{op:.2f}">{paths(l["shapes"], f"fill=\"{shade(c, -dim * 0.45)}\"")}</g>'
             f'{BIG} fill="url(#{cid}-sheen)" mask="url(#{i}f)"/>'
             f'<g filter="url(#{cid}-gl)" opacity="{0.9 * (1 - dim * 0.5):.2f}">{BIG} fill="{edge}" mask="url(#{i}e)"/></g>'
             f'{BIG} fill="{edge}" mask="url(#{i}e)" opacity="{0.95 * (1 - dim * 0.5):.2f}"/>')
        if l['details']:
            s += (f'<g fill="none" stroke="#ffffff" stroke-opacity="{0.62 * (1 - dim * 0.5):.2f}" stroke-width="{l["dw"]}" '
                  f'stroke-linecap="round" stroke-linejoin="round">{"".join(f"<path d=\"{d}\"/>" for d in l["details"])}</g>')
        body.append(s + '</g>')
    bolts = ''.join(f'<circle cx="{x}" cy="{y}" r="6.5" fill="url(#{cid}-bolt)" stroke="#20242e" stroke-width="1"/>'
                    f'<circle cx="{x - 1.6}" cy="{y - 1.6}" r="1.3" fill="#fff" fill-opacity="0.35"/>'
                    for x, y in ((27, 27), (273, 27), (27, 373), (273, 373)))
    defs.append(f'<radialGradient id="{cid}-bolt" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#8d94a3"/>'
                f'<stop offset="1" stop-color="#2f3440"/></radialGradient>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<rect width="{W}" height="{H}" fill="#06070a"/>'
            f'<path d="{rrect(10, 10, 280, 380, 18)}" fill="{sc.bg}"/>'
            f'<g clip-path="url(#{cid}-panel)">{"".join(body)}'
            f'<polygon points="10,10 130,10 10,170" fill="#fff" fill-opacity="0.04"/></g>'
            f'<path d="{rrect(10, 10, 280, 380, 18)}" fill="none" stroke="#d8ecff" stroke-opacity="0.38" stroke-width="1.5"/>'
            f'<path d="{rrect(14, 14, 272, 372, 15)}" fill="none" stroke="#d8ecff" stroke-opacity="0.1" stroke-width="1"/>'
            f'{bolts}</svg>\n')


# ---- B. 레진 봉인 ----

def render_resin(cid, seed, sc):
    rnd = random.Random(seed)
    main, light = RESIN[sc.resin]
    x0, y0, x1, y1 = 22, 22, 278, 384
    blk = rrect(x0, y0, x1 - x0, y1 - y0, 12)
    inner = rrect(x0 + 7, y0 + 7, x1 - x0 - 14, y1 - y0 - 14, 7)
    defs = [f'<clipPath id="{cid}-blk"><path d="{blk}"/></clipPath>',
            f'<radialGradient id="{cid}-rs" cx="50%" cy="44%" r="68%"><stop offset="0" stop-color="{light}" stop-opacity="0.95"/>'
            f'<stop offset="0.42" stop-color="{main}" stop-opacity="0.85"/><stop offset="1" stop-color="{shade(main, -0.72)}"/></radialGradient>',
            f'<radialGradient id="{cid}-vg" cx="50%" cy="46%" r="62%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/>'
            f'<stop offset="1" stop-color="#000" stop-opacity="0.5"/></radialGradient>',
            f'<filter id="{cid}-sp" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>',
            f'<filter id="{cid}-fog" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>']

    def specks(n, front):
        out = []
        for _ in range(n):
            x, y = rnd.uniform(x0 + 6, x1 - 6), rnd.uniform(y0 + 6, y1 - 6)
            if rnd.random() < 0.55:  # 기포
                r = rnd.uniform(0.8, 3.6) if front else rnd.uniform(0.6, 2.2)
                out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="#fff" fill-opacity="0.07" stroke="#fff" '
                           f'stroke-opacity="{0.55 if front else 0.3}" stroke-width="0.7"/>'
                           f'<circle cx="{x - r * 0.35:.1f}" cy="{y - r * 0.35:.1f}" r="{max(0.4, r * 0.28):.1f}" fill="#fff" fill-opacity="0.8"/>')
            else:  # 미세플라스틱 조각
                r, a0 = rnd.uniform(1.4, 3.4), rnd.uniform(0, 6.3)
                k = rnd.choice((3, 4, 5))
                pts = ' '.join(f'{x + r * rnd.uniform(0.6, 1.2) * math.cos(a0 + 6.283 * j / k):.1f},'
                               f'{y + r * rnd.uniform(0.6, 1.2) * math.sin(a0 + 6.283 * j / k):.1f}' for j in range(k))
                out.append(f'<polygon points="{pts}" fill="{rnd.choice(FLUO)}" fill-opacity="{0.85 if front else 0.5}"/>')
        return ''.join(out)

    pour = ''.join(f'<path d="M{x0} {y:.0f} C110 {y + rnd.uniform(-6, 6):.0f} 190 {y + rnd.uniform(-6, 6):.0f} {x1} {y + rnd.uniform(-4, 4):.0f}" '
                   f'fill="none" stroke="{light}" stroke-opacity="0.13" stroke-width="1.2"/>'
                   for y in sorted(rnd.uniform(90, 340) for _ in range(3)))
    back = specks(46, False)
    body = []
    for k, l in enumerate(sc.layers):
        i = f'{cid}-L{k}'
        c, dim = l['color'], l['dim']
        tf = f' transform="{l["tf"]}"' if l['tf'] else ''
        defs.append(f'<mask id="{i}r" {MASK}>{paths(l["shapes"], "fill=\"#fff\"")}<g transform="translate(3.5 3.5)">'
                    f'{paths(l["shapes"], "fill=\"#000\"")}</g></mask>')
        defs.append(f'<mask id="{i}b" {MASK}>{paths(l["shapes"], "fill=\"#fff\"")}<g transform="translate(-2 -2)">'
                    f'{paths(l["shapes"], "fill=\"#000\"")}</g></mask>')
        fog = f' filter="url(#{cid}-fog)"' if dim > 0.3 else ''
        if l['clear'] or l['lit']:
            s = (f'<g{tf}><g opacity="{0.85 if l["lit"] else 0.3}">{paths(l["shapes"], f"fill=\"{light}\"")}</g>'
                 f'{paths(l["shapes"], f"fill=\"none\" stroke=\"{light}\" stroke-opacity=\"0.7\" stroke-width=\"1.4\"")}')
        else:
            op = 0.93 * (1 - dim * 0.6)
            s = (f'<g{tf}{fog}><g opacity="{op:.2f}">{paths(l["shapes"], f"fill=\"{shade(c, -0.84)}\"")}</g>'
                 f'{BIG} fill="{light}" mask="url(#{i}r)" opacity="{0.95 * (1 - dim * 0.55):.2f}"/>'
                 f'{BIG} fill="{main}" mask="url(#{i}b)" opacity="{0.55 * (1 - dim * 0.55):.2f}"/>')
        if l['details']:
            s += (f'<g fill="none" stroke="{light}" stroke-opacity="{0.4 * (1 - dim * 0.5):.2f}" stroke-width="{l["dw"]}" '
                  f'stroke-linecap="round" stroke-linejoin="round">{"".join(f"<path d=\"{d}\"/>" for d in l["details"])}</g>')
        body.append(s + '</g>')
    front = specks(22, True)
    trail = ''
    for _ in range(2):
        tx, ty = rnd.uniform(50, 250), rnd.uniform(250, 360)
        for j in range(6):
            r = 2.8 - j * 0.38
            trail += (f'<circle cx="{tx + rnd.uniform(-2, 2):.1f}" cy="{ty - j * 13:.1f}" r="{r:.1f}" fill="#fff" fill-opacity="0.08" '
                      f'stroke="#fff" stroke-opacity="0.5" stroke-width="0.7"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<rect width="{W}" height="{H}" fill="#07080b"/>'
            f'<path d="{blk}" fill="{main}" fill-opacity="0.35" filter="url(#{cid}-sp)"/>'
            f'<path d="{blk}" fill="url(#{cid}-rs)"/>'
            f'<g clip-path="url(#{cid}-blk)">{pour}{back}{"".join(body)}{front}{trail}'
            f'<rect width="{W}" height="{H}" fill="url(#{cid}-vg)"/>'
            f'<polygon points="{x0},{y0} {x0 + 120},{y0} {x0},{y0 + 170}" fill="#fff" fill-opacity="0.06"/>'
            f'<polygon points="{x0 + 132},{y0} {x0 + 142},{y0} {x0},{y0 + 196} {x0},{y0 + 182}" fill="#fff" fill-opacity="0.05"/></g>'
            f'<path d="{blk} {inner}" fill="{light}" fill-opacity="0.1" fill-rule="evenodd"/>'
            f'<path d="{inner}" fill="none" stroke="{light}" stroke-opacity="0.3" stroke-width="1"/>'
            f'<path d="{blk}" fill="none" stroke="{shade(main, -0.55)}" stroke-width="2"/>'
            f'<path d="M{x0 + 14} {y0 + 3} H{x1 - 14}" stroke="#fff" stroke-opacity="0.75" stroke-width="1.6" stroke-linecap="round"/>'
            f'<path d="M{x0 + 3} {y0 + 16} V{y0 + 230}" stroke="#fff" stroke-opacity="0.4" stroke-width="1.4" stroke-linecap="round"/>'
            f'<path d="M{x1 - 3} {y0 + 40} V{y1 - 14} M{x1 - 14} {y1 - 3} H{x0 + 20}" stroke="#000" stroke-opacity="0.35" '
            f'stroke-width="2.5" stroke-linecap="round"/></svg>\n')


# ---- 카드 ----

def soldier_parts():
    """병정 한 개의 판: (몸, 장비, 몸 각인, 장비 각인). 땅 y≈338, 가운데 x=150."""
    body = ['M124 98 Q146 50 186 88 Q156 76 124 98 Z', 'M116 124 C116 82 184 82 184 124 Z', rrect(110, 116, 80, 12, 6),
            rrect(126, 120, 48, 42, 12), rrect(140, 156, 20, 12, 3), rrect(112, 164, 76, 84, 16),
            ell(110, 178, 19, 15), ell(190, 178, 19, 15), capsule(103, 190, 98, 238, 11), capsule(197, 190, 202, 232, 11),
            rrect(122, 244, 24, 82, 8), rrect(154, 244, 24, 82, 8), rrect(115, 316, 35, 20, 8), rrect(150, 316, 35, 20, 8)]
    gear = [capsule(92, 100, 92, 334, 4.5), blob([(92, 56), (104, 92), (92, 102), (80, 92)]), rrect(182, 192, 58, 76, 16)]
    bd = ['M134 136 H166 M150 136 V152', 'M116 172 L150 202 L184 172', 'M114 226 H186', 'M126 100 Q150 92 174 100',
          'M134 290 H140 M160 290 H166']
    gd = [star(211, 230, 14), 'M88 112 H96']
    return body, gear, bd, gd


def block_soldier(sc):
    """블록 병정 (2코스트): 같은 틀에서 찍어낸 병정 셋. 플라스틱은 '찍어낸다'."""
    body, gear, bd, gd = soldier_parts()
    for tf, col in (('translate(-58 -22) scale(0.82) translate(32 40)', ORANGE),
                    ('translate(96 -22) scale(0.82) translate(32 40)', YELLOW)):
        sc.layer(body + gear, col, details=bd + gd, tf=tf, dim=0.55)
    sc.layer(body, PINK, details=bd, op=0.78)
    sc.layer(gear, CYAN, details=gd, op=0.7)


def plastic_leviathan(sc):
    """플라스틱 리바이어던 (8코스트 최강): 물결을 가르고 솟는 거대한 바다뱀."""
    back = ('M10 400 V318 Q40 312 58 298 Q66 312 82 316 Q118 310 136 294 Q144 310 160 314 Q196 308 214 292 '
            'Q222 308 238 312 Q270 306 290 290 V400 Z')
    sc.layer([back], BLUE, op=0.6, details=['M40 336 Q70 330 96 336', 'M170 330 Q200 324 226 330'], dim=0.3)
    sc.layer([ribbon([((186, 392), (186, 300), (262, 262), (300, 318))], 40, 30)], LIME, op=0.7,
             details=['M206 300 Q214 292 224 296', 'M232 282 Q242 276 250 282', 'M258 278 Q268 276 274 284'], dim=0.35)
    neck = [((66, 392), (50, 300), (82, 240), (120, 214)), ((120, 214), (152, 192), (180, 174), (176, 140))]
    fins, scales = [], []
    for (x, y), (dx, dy), w in ribbon_pts(neck, 54, 30, 10)[3:-2:2]:
        nx, ny = (dy, -dx)
        if nx + ny > 0:
            nx, ny = -nx, -ny
        fins.append(blob([(x + nx * (w - 2) - dx * 9, y + ny * (w - 2) - dy * 9), (x + nx * (w + 20) - dx * 2, y + ny * (w + 20) - dy * 2),
                          (x + nx * (w - 2) + dx * 9, y + ny * (w - 2) + dy * 9), (x, y)], t=0.7))
    for (x, y), (dx, dy), w in ribbon_pts(neck, 54, 30, 10)[1:-3]:
        lx, ly, rx, ry = x - dy * w * 0.7, y + dx * w * 0.7, x + dy * w * 0.7, y - dx * w * 0.7
        scales.append(f'M{lx:.1f} {ly:.1f} Q{x + dx * 9:.1f} {y + dy * 9:.1f} {rx:.1f} {ry:.1f}')
    crest = [blob([(156, 118), (146, 78), (180, 102)], t=0.7), blob([(180, 102), (192, 68), (208, 98)], t=0.7),
             blob([(142, 142), (112, 132), (150, 128)], t=0.7)]
    sc.layer(fins + crest, PINK, op=0.8)
    head = [blob([(150, 152), (150, 118), (172, 98), (214, 96), (248, 106), (264, 122), (248, 131), (206, 133), (176, 150)]),
            blob([(160, 162), (196, 148), (238, 150), (254, 160), (228, 174), (184, 180)])]
    teeth = [blob([(x - 5, 129), (x + 5, 129), (x, 141)], t=0.3) for x in (210, 222, 234, 246)]
    teeth += [blob([(x - 5, 152), (x + 5, 152), (x, 141)], t=0.3) for x in (204, 216, 228, 240)]
    sc.layer([ribbon(neck, 54, 30)] + head + teeth, LIME, op=0.76,
             details=scales + ['M178 150 Q204 140 236 140', 'M246 114 l4 1', 'M168 112 Q190 102 214 108'])
    sc.layer([ell(205, 113, 7, 5)], PINK, op=0.95, details=['M205 109 V117'], dw=2)
    front = ('M10 400 V352 Q44 348 64 332 Q72 348 90 350 Q128 346 150 328 Q158 346 176 348 Q214 344 236 326 '
             'Q244 344 262 346 Q280 344 290 338 V400 Z')
    sc.layer([front], CYAN, op=0.62, details=['M26 368 Q56 362 86 368', 'M120 372 Q150 366 180 372', 'M210 366 Q240 360 266 366'])


def wrapping(sc):
    """포장 (1코스트 전략): 칼을 치켜든 상대가 투명 캡슐 속에 갇히고 분홍 끈으로 묶여 봉인된다."""
    knight = [capsule(150, 104, 150, 80, 6), rrect(122, 100, 56, 62, 20), rrect(114, 166, 72, 90, 16),
              ell(114, 180, 15, 13), ell(186, 180, 15, 13), capsule(108, 190, 100, 250, 11), capsule(192, 184, 204, 142, 11),
              rrect(124, 254, 22, 70, 7), rrect(154, 254, 22, 70, 7), rrect(118, 316, 32, 18, 7), rrect(150, 316, 32, 18, 7),
              capsule(206, 128, 206, 66, 5), rrect(194, 124, 24, 8, 3)]
    sc.layer(knight, '#a4afcc', op=0.88, details=['M132 128 H168 M132 136 H168', 'M150 170 V248', 'M116 228 H184', 'M206 76 V120'])
    sc.layer([rrect(78, 54, 144, 300, 72)], CLEAR, op=0.16, clear=True,
             details=['M98 96 Q92 200 100 300', 'M200 100 Q210 150 204 200', 'M120 334 Q150 342 180 334'], dw=2)
    sc.layer([band(70, 204, 230, 190, 22), band(70, 292, 230, 280, 22), ell(150, 197, 16, 16)], PINK, op=0.82, lit=True,
             details=[ell(150, 197, 9, 9)])


CARDS = {
    'block_soldier': (block_soldier, 12, '#141022', 'amber'),
    'plastic_leviathan': (plastic_leviathan, 18, '#0c1420', 'teal'),
    'wrapping': (wrapping, 31, '#130f1e', 'pink'),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    style = sys.argv[2] if len(sys.argv) > 2 else 'acrylic'
    render = {'acrylic': render_acrylic, 'resin': render_resin}[style]
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, bg, resin) in CARDS.items():
        sc = Scene(bg, resin)
        fn(sc)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(render(cid, seed, sc))
    print(f'{len(CARDS)}장 생성 ({style}) → {out}')


if __name__ == '__main__':
    main()
