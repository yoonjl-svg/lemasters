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
사용: python3 plastic.py <출력 폴더> [acrylic|resin|film|pellet]
"""
import math
import os
import re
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


# ---- 모양: path d 문자열이면서 다각형 점(.pts)도 가진다 (알갱이 채우기·주름 그물에 쓴다) ----

class Shp(str):
    def __new__(cls, pts):
        o = super().__new__(cls, 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + ' Z')
        o.pts = pts
        return o


def bez(p0, p1, p2, p3, t):
    u = 1 - t
    x = u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0]
    y = u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]
    dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0])
    dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1])
    L = math.hypot(dx, dy) or 1
    return (x, y), (dx / L, dy / L)


def parse(d, n=10):
    """절대 좌표 M L H V Q C Z 로 된 닫힌 path를 다각형으로."""
    toks = re.findall(r'[A-Za-z]|-?\d*\.?\d+', d)
    pts, cur, i, cmd = [], (0.0, 0.0), 0, None

    def num():
        nonlocal i
        i += 1
        return float(toks[i - 1])
    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]
            i += 1
            if cmd == 'Z':
                continue
        if cmd in ('M', 'L'):
            cur = (num(), num())
            pts.append(cur)
        elif cmd == 'H':
            cur = (num(), cur[1])
            pts.append(cur)
        elif cmd == 'V':
            cur = (cur[0], num())
            pts.append(cur)
        elif cmd in ('Q', 'C'):
            if cmd == 'Q':
                c, e = (num(), num()), (num(), num())
                c1 = (cur[0] + 2 / 3 * (c[0] - cur[0]), cur[1] + 2 / 3 * (c[1] - cur[1]))
                c2 = (e[0] + 2 / 3 * (c[0] - e[0]), e[1] + 2 / 3 * (c[1] - e[1]))
            else:
                c1, c2, e = (num(), num()), (num(), num()), (num(), num())
            pts += [bez(cur, c1, c2, e, k / n)[0] for k in range(1, n + 1)]
            cur = e
        else:
            raise ValueError(cmd)
    return Shp(pts)


def rrect(x, y, w, h, r, n=None):
    r = min(r, w / 2, h / 2)
    n = n or max(4, int(r / 2.5))
    pts = []
    for cx, cy, a0 in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        pts += [(cx + r * math.cos(math.radians(a0 + 90 * k / n)), cy + r * math.sin(math.radians(a0 + 90 * k / n)))
                for k in range(n + 1)]
    return Shp(pts)


def ell(cx, cy, rx, ry, n=36):
    return Shp([(cx + rx * math.cos(6.2832 * k / n), cy + ry * math.sin(6.2832 * k / n)) for k in range(n)])


def blob(points, t=1.0, n=8):
    """점들을 지나는 매끈한 닫힌 곡선 (캣멀-롬)."""
    m, pts = len(points), []
    for i in range(m):
        p0, p1, p2, p3 = points[(i - 1) % m], points[i], points[(i + 1) % m], points[(i + 2) % m]
        c1 = (p1[0] + (p2[0] - p0[0]) * t / 6, p1[1] + (p2[1] - p0[1]) * t / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) * t / 6, p2[1] - (p3[1] - p1[1]) * t / 6)
        pts += [bez(p1, c1, c2, p2, k / n)[0] for k in range(n)]
    return Shp(pts)


def capsule(x1, y1, x2, y2, r, n=10):
    a = math.atan2(y2 - y1, x2 - x1)
    pts = [(x2 + r * math.cos(a - math.pi / 2 + math.pi * k / n), y2 + r * math.sin(a - math.pi / 2 + math.pi * k / n))
           for k in range(n + 1)]
    pts += [(x1 + r * math.cos(a + math.pi / 2 + math.pi * k / n), y1 + r * math.sin(a + math.pi / 2 + math.pi * k / n))
            for k in range(n + 1)]
    return Shp(pts)


def band(x1, y1, x2, y2, w):
    """끝을 반듯하게 자른 띠 (테이프)."""
    L = math.hypot(x2 - x1, y2 - y1) or 1
    nx, ny = -(y2 - y1) / L * w / 2, (x2 - x1) / L * w / 2
    return Shp([(x1 + nx, y1 + ny), (x2 + nx, y2 + ny), (x2 - nx, y2 - ny), (x1 - nx, y1 - ny)])


def star(cx, cy, r, inner=0.45, n=5):
    return Shp([(cx + (r if k % 2 == 0 else r * inner) * math.cos(-math.pi / 2 + math.pi * k / n),
                 cy + (r if k % 2 == 0 else r * inner) * math.sin(-math.pi / 2 + math.pi * k / n)) for k in range(2 * n)])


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
    return Shp(left + right[::-1])


def inside(px, py, pts):
    c, j = False, len(pts) - 1
    for i in range(len(pts)):
        (xi, yi), (xj, yj) = pts[i], pts[j]
        if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def mix(a, b, f):
    pa = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    pb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return '#%02x%02x%02x' % tuple(int(x + (y - x) * f) for x, y in zip(pa, pb))


# ---- 장면: 주제를 판(layer) 목록으로 ----

class Scene:
    def __init__(self, bg, resin):
        self.bg = bg          # 아크릴: 어두운 판의 색
        self.resin = resin    # 레진: 레진 색 이름
        self.layers = []
        self.floor = True     # 알갱이: 바닥에 알갱이 더미

    def layer(self, shapes, color, op=0.74, details=(), dw=1.6, tf=None, clear=False, dim=0.0, lit=False, solid=False):
        """tf = (배율, x 이동, y 이동). solid = 플라스틱이 아닌 상대(비닐·알갱이에서는 어두운 실루엣)."""
        self.layers.append(dict(shapes=[s if isinstance(s, Shp) else parse(s) for s in shapes], color=color, op=op,
                                details=list(details), dw=dw, tf=tf, clear=clear, dim=dim, lit=lit, solid=solid))


def tfa(l):
    if not l['tf']:
        return ''
    k, dx, dy = l['tf']
    return f' transform="translate({dx:.2f} {dy:.2f}) scale({k})"'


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
        tf = tfa(l)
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

    defs.append(f'<filter id="{cid}-far" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.9"/></filter>')
    MICRO = FLUO + ['#f4f1ea', '#f4f1ea', '#4d8dff', '#ffffff']

    def solid_at(x, y):
        """앞쪽 큰 조각이 주제의 얼굴·몸을 가리지 않게: 흐리지 않은 판 안이면 참."""
        for l in sc.layers:
            if l['dim'] > 0.3:
                continue
            k, dx, dy = l['tf'] or (1, 0, 0)
            if any(inside((x - dx) / k, (y - dy) / k, sh.pts) for sh in l['shapes']):
                return True
        return False

    def bubbles(n, front):
        out = []
        for _ in range(n):
            x, y = rnd.uniform(x0 + 6, x1 - 6), rnd.uniform(y0 + 6, y1 - 6)
            r = rnd.uniform(0.8, 3.4) if front else rnd.uniform(0.6, 2.0)
            out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="#fff" fill-opacity="0.07" stroke="#fff" '
                       f'stroke-opacity="{0.55 if front else 0.3}" stroke-width="0.7"/>'
                       f'<circle cx="{x - r * 0.35:.1f}" cy="{y - r * 0.35:.1f}" r="{max(0.4, r * 0.28):.1f}" fill="#fff" fill-opacity="0.8"/>')
        return ''.join(out)

    def fragment(x, y, size, front):
        """미세플라스틱 한 조각: 깨진 조각, 얇은 막, 실(섬유), 알갱이."""
        col = rnd.choice(MICRO)
        edge = f' stroke="{shade(col, 0.55)}" stroke-width="0.6" stroke-opacity="0.9"' if front else ''
        kind = rnd.random()
        if kind < 0.45:  # 깨진 조각
            a0, k = rnd.uniform(0, 6.3), rnd.choice((3, 4, 4, 5))
            pp = [(x + size * rnd.uniform(0.45, 1.15) * math.cos(a0 + 6.283 * j / k), y + size * rnd.uniform(0.45, 1.15) * math.sin(a0 + 6.283 * j / k))
                  for j in range(k)]
            sh = f'<polygon points="{P([(px + 1, py + 1.3) for px, py in pp])}" fill="#000" fill-opacity="0.35"/>' if front else ''
            return sh + f'<polygon points="{P(pp)}" fill="{col}" fill-opacity="{0.95 if front else 0.55}"{edge}/>'
        if kind < 0.65:  # 얇은 막 조각 (휘어진 띠)
            a, L = rnd.uniform(0, 6.3), size * rnd.uniform(1.6, 2.6)
            ux, uy, w = math.cos(a), math.sin(a), size * 0.45
            pp = [(x - ux * L / 2, y - uy * L / 2), (x + uy * w, y - ux * w), (x + ux * L / 2, y + uy * L / 2), (x - uy * w * 0.4, y + ux * w * 0.4)]
            return f'<polygon points="{P(pp)}" fill="{col}" fill-opacity="{0.6 if front else 0.35}"{edge}/>'
        if kind < 0.85:  # 섬유 (옷에서 나온 실)
            a, L = rnd.uniform(0, 6.3), size * rnd.uniform(2.5, 4.5)
            ux, uy, bend = math.cos(a), math.sin(a), rnd.uniform(-0.6, 0.6) * L
            d = (f'M{x - ux * L / 2:.1f} {y - uy * L / 2:.1f} Q{x - uy * bend:.1f} {y + ux * bend:.1f} '
                 f'{x + ux * L / 2:.1f} {y + uy * L / 2:.1f}')
            return f'<path d="{d}" fill="none" stroke="{col}" stroke-opacity="{0.95 if front else 0.5}" stroke-width="{1.3 if front else 0.9}" stroke-linecap="round"/>'
        r = size * 0.55  # 알갱이
        return (f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{col}" fill-opacity="{0.95 if front else 0.55}"{edge}/>'
                + (f'<circle cx="{x - r * 0.35:.1f}" cy="{y - r * 0.35:.1f}" r="{r * 0.3:.1f}" fill="#fff" fill-opacity="0.7"/>' if front else ''))

    pour_y = sorted(rnd.uniform(110, 340) for _ in range(3))
    pour = ''.join(f'<path d="M{x0} {y:.0f} C110 {y + rnd.uniform(-6, 6):.0f} 190 {y + rnd.uniform(-6, 6):.0f} {x1} {y + rnd.uniform(-4, 4):.0f}" '
                   f'fill="none" stroke="{light}" stroke-opacity="0.13" stroke-width="1.2"/>' for y in pour_y)
    far = [fragment(rnd.uniform(x0 + 6, x1 - 6), rnd.uniform(y0 + 6, y1 - 6), rnd.uniform(1.5, 3.2), False) for _ in range(55)]
    for y in pour_y:  # 붓는 층의 결을 따라 가라앉은 조각들
        far += [fragment(rnd.uniform(x0 + 8, x1 - 8), y + rnd.uniform(-5, 5), rnd.uniform(1.4, 2.8), False) for _ in range(14)]
    back = f'<g filter="url(#{cid}-far)">{"".join(far)}</g>' + bubbles(26, False)
    near = []
    while len(near) < 30:
        x, y = rnd.uniform(x0 + 10, x1 - 10), rnd.uniform(y0 + 10, y1 - 10)
        size = rnd.uniform(3.2, 7.5) if len(near) < 18 else rnd.uniform(2.2, 3.6)
        if size > 3.6 and solid_at(x, y):
            continue
        near.append(fragment(x, y, size, True))
    # 바닥에 가라앉아 쌓인 조각 (잔해)
    sediment = [fragment(rnd.uniform(x0 + 8, x1 - 8), y1 - 8 - abs(rnd.gauss(0, 9)), rnd.uniform(1.8, 4.2), rnd.random() < 0.5)
                for _ in range(46)]
    front_specks = ''.join(sediment) + ''.join(near) + bubbles(16, True)
    body = []
    for k, l in enumerate(sc.layers):
        i = f'{cid}-L{k}'
        c, dim = l['color'], l['dim']
        tf = tfa(l)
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
    front = front_specks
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


# ---- 공통: 어두운 실루엣 (비닐·알갱이에서 플라스틱이 아닌 상대) ----

def P(pts):
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)


def silhouette(i, l, rim, defs):
    defs.append(f'<mask id="{i}r" {MASK}>{paths(l["shapes"], "fill=\"#fff\"")}<g transform="translate(3 3)">'
                f'{paths(l["shapes"], "fill=\"#000\"")}</g></mask>')
    s = (f'<g opacity="0.96">{paths(l["shapes"], "fill=\"#0b0d12\"")}</g>'
         f'{BIG} fill="{rim}" mask="url(#{i}r)" opacity="0.8"/>')
    if l['details']:
        s += (f'<g fill="none" stroke="{rim}" stroke-opacity="0.25" stroke-width="{l["dw"]}" stroke-linecap="round">'
              f'{"".join(f"<path d=\"{d}\"/>" for d in l["details"])}</g>')
    return s


def edge_mask(i, l, w, defs):
    defs.append(f'<mask id="{i}e" {MASK}>{paths(l["shapes"], f"fill=\"none\" stroke=\"#fff\" stroke-width=\"{w}\" stroke-linejoin=\"round\"")}'
                f'{paths(l["shapes"], "fill=\"#000\"")}</mask>')


def box_of(shapes, pad=2):
    xs = [x for s in shapes for x, _ in s.pts]
    ys = [y for s in shapes for _, y in s.pts]
    return min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad


# ---- C. 비닐 (PE 필름) ----

def crumple(rnd, box, cell, wop, bop, crease):
    """구겨진 필름: 흔들린 삼각 그물의 면마다 다른 밝기 + 일부 모서리의 밝은 주름."""
    x0, y0, x1, y1 = box
    cols, rows = max(1, int((x1 - x0) / cell) + 1), max(1, int((y1 - y0) / cell) + 1)
    g = [[(x0 + i * cell + (rnd.uniform(-0.42, 0.42) * cell if 0 < i < cols else 0),
           y0 + j * cell + (rnd.uniform(-0.42, 0.42) * cell if 0 < j < rows else 0)) for i in range(cols + 1)]
         for j in range(rows + 1)]
    faces, lines = [], []
    for j in range(rows):
        for i in range(cols):
            a, b, c, d = g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]
            for t in (([a, b, c], [a, c, d]) if rnd.random() < 0.5 else ([a, b, d], [b, c, d])):
                if rnd.random() < 0.5:
                    faces.append(f'<polygon points="{P(t)}" fill="#fff" fill-opacity="{rnd.uniform(0, wop):.2f}"/>')
                else:
                    faces.append(f'<polygon points="{P(t)}" fill="#000" fill-opacity="{rnd.uniform(0, bop):.2f}"/>')
                if rnd.random() < crease:
                    p, q = rnd.sample(t, 2)
                    lines.append(f'M{p[0]:.1f} {p[1]:.1f} L{q[0]:.1f} {q[1]:.1f}')
    return ''.join(faces), ' '.join(lines)


def wrinkles(rnd, box, n, short):
    """비닐의 주름: 한쪽으로 쏠린 긴 접힘(밝은 선 + 옆의 흐린 그늘) + 짧게 구겨진 잔주름."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    soft, bright = [], []
    gathers = [(rnd.uniform(x0 + w * 0.2, x1 - w * 0.2), y0 + h * rnd.uniform(-0.05, 0.25)),
               (rnd.uniform(x0, x1), y0 + h * rnd.uniform(0.55, 0.95))]
    for k in range(n):  # 당겨지거나 모인 곳에서 퍼지는 접힘
        gx, gy = gathers[k % 2]
        a = rnd.uniform(0, 6.283)
        L = rnd.uniform(0.25, 0.6) * max(w, h)
        r0 = rnd.uniform(2, 10)
        sx, sy = gx + math.cos(a) * r0, gy + math.sin(a) * r0
        ex, ey = gx + math.cos(a) * L, gy + math.sin(a) * L
        bend = rnd.uniform(-0.18, 0.18) * L
        mx, my = (sx + ex) / 2 - math.sin(a) * bend, (sy + ey) / 2 + math.cos(a) * bend
        d = f'M{sx:.1f} {sy:.1f} Q{mx:.1f} {my:.1f} {ex:.1f} {ey:.1f}'
        soft.append(f'<path d="{d}" stroke-width="{rnd.uniform(4, 10):.1f}" stroke-opacity="{rnd.uniform(0.16, 0.32):.2f}"/>')
        bright.append(f'<path d="{d}" stroke-width="{rnd.uniform(0.7, 1.3):.1f}" stroke-opacity="{rnd.uniform(0.3, 0.6):.2f}"/>')
    for _ in range(short):
        x, y, a = rnd.uniform(x0, x1), rnd.uniform(y0, y1), rnd.uniform(0, 6.3)
        pts = [(x, y)]
        for j in range(rnd.choice((3, 4, 5))):
            a += rnd.uniform(-1.2, 1.2)
            st = rnd.uniform(4, 9)
            x, y = x + math.cos(a) * st, y + math.sin(a) * st
            pts.append((x, y))
        bright.append(f'<path d="M{" L".join(f"{px:.1f} {py:.1f}" for px, py in pts)}" stroke-width="0.7" '
                      f'stroke-opacity="{rnd.uniform(0.3, 0.55):.2f}"/>')
    blot = ''.join(f'<ellipse cx="{rnd.uniform(x0, x1):.0f}" cy="{rnd.uniform(y0, y1):.0f}" rx="{rnd.uniform(0.15, 0.35) * w:.0f}" '
                   f'ry="{rnd.uniform(0.1, 0.25) * h:.0f}" fill="{"#fff" if k % 2 else "#000"}" fill-opacity="{rnd.uniform(0.08, 0.16):.2f}"/>'
                   for k in range(5))
    return blot, ''.join(soft), ''.join(bright)


def render_film(cid, seed, sc):
    rnd = random.Random(seed)
    defs = [f'<filter id="{cid}-gl" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>',
            f'<filter id="{cid}-bg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="28"/></filter>',
            f'<filter id="{cid}-sf" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>',
            f'<filter id="{cid}-bl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>',
            f'<pattern id="{cid}-hatch" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M1.5 0 V3" stroke="#fff" '
            f'stroke-opacity="0.16" stroke-width="0.8"/></pattern>']
    bag = rrect(14, 14, 272, 372, 6)
    defs.append(f'<clipPath id="{cid}-bag"><path d="{bag}"/></clipPath>')
    out = [f'<rect width="{W}" height="{H}" fill="#05070b"/>',
           f'<ellipse cx="150" cy="210" rx="125" ry="160" fill="#a9c8ff" fill-opacity="0.16" filter="url(#{cid}-bg)"/>',
           f'<ellipse cx="150" cy="195" rx="62" ry="86" fill="#ffffff" fill-opacity="0.11" filter="url(#{cid}-bg)"/>']
    for _ in range(13):  # 떠다니는 비닐 조각
        x, y, r, k, a0 = rnd.uniform(30, 270), rnd.uniform(64, 370), rnd.uniform(5, 15), rnd.choice((4, 5, 6)), rnd.uniform(0, 6.3)
        pts = [(x + r * rnd.uniform(0.5, 1.1) * math.cos(a0 + 6.283 * j / k), y + r * rnd.uniform(0.5, 1.1) * math.sin(a0 + 6.283 * j / k))
               for j in range(k)]
        out.append(f'<polygon points="{P(pts)}" fill="#dfe9ff" fill-opacity="{rnd.uniform(0.04, 0.1):.2f}" stroke="#fff" '
                   f'stroke-opacity="{rnd.uniform(0.12, 0.28):.2f}" stroke-width="0.6"/>')
    for k, l in enumerate(sc.layers):
        i, dim = f'{cid}-L{k}', l['dim']
        if l['solid']:
            out.append(f'<g{tfa(l)}>{silhouette(i, l, "#dce8ff", defs)}</g>')
            continue
        defs.append(f'<clipPath id="{i}c">{paths(l["shapes"], "")}</clipPath>')
        edge_mask(i, l, 4, defs)
        tint = '#eef4ff' if l['clear'] else mix(l['color'], '#ffffff', 0.35)
        op = 0.12 if l['clear'] else 0.34
        bx = box_of(l['shapes'])
        blot, soft, bright = wrinkles(rnd, bx, max(4, int((bx[2] - bx[0]) * (bx[3] - bx[1]) / 2600)),
                                      max(3, int((bx[2] - bx[0]) * (bx[3] - bx[1]) / 1800)))
        s = (f'<g{tfa(l)} opacity="{1 - dim * 0.5:.2f}"><g opacity="{op}">{paths(l["shapes"], f"fill=\"{tint}\"")}</g>'
             f'<g clip-path="url(#{i}c)"><g filter="url(#{cid}-bl)">{blot}</g>'
             f'<g filter="url(#{cid}-sf)" fill="none" stroke="#000" transform="translate(2.5 2.5)">{soft}</g>'
             f'<g fill="none" stroke="#fff" stroke-linecap="round">{bright}</g></g>'
             f'<g filter="url(#{cid}-gl)">{BIG} fill="{tint}" mask="url(#{i}e)" opacity="0.75"/></g>'
             f'{BIG} fill="{mix(tint, "#ffffff", 0.6)}" mask="url(#{i}e)" opacity="0.85"/>')
        if l['details']:
            ds = ''.join(f'<path d="{d}"/>' for d in l['details'])
            s += (f'<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#000" stroke-opacity="0.4" '
                  f'stroke-width="{l["dw"] + 1}">{ds}</g><g stroke="#fff" stroke-opacity="0.5" stroke-width="0.8" '
                  f'transform="translate(-1 -1)">{ds}</g></g>')
        out.append(s + '</g>')
    bblot, bsoft, bbright = wrinkles(rnd, (14, 54, 286, 386), 6, 0)
    frame = (f'<path d="{bag}" fill="#dfe9ff" fill-opacity="0.03"/>'
             f'<g clip-path="url(#{cid}-bag)"><g filter="url(#{cid}-sf)" fill="none" stroke="#000" opacity="0.5" transform="translate(3 3)">{bsoft}</g>'
             f'<g fill="none" stroke="#fff" opacity="0.14">{bbright}</g>'
             f'<polygon points="14,14 130,14 14,180" fill="#fff" fill-opacity="0.045"/>'
             f'<polygon points="200,386 286,250 286,300 236,386" fill="#fff" fill-opacity="0.03"/></g>'
             f'<rect x="14" y="14" width="272" height="20" fill="#fff" fill-opacity="0.05"/>'
             f'<path d="M16 38 H284 M16 45 H284" stroke="#e8f0ff" stroke-opacity="0.38" stroke-width="2"/>'
             f'<path d="M16 41.5 H284" stroke="#fff" stroke-opacity="0.2" stroke-width="5" stroke-dasharray="0.8 2.2"/>'
             f'<path d="M16 51 H284" stroke="#ff3b47" stroke-opacity="0.85" stroke-width="2"/>'
             f'<rect x="14" y="54" width="8" height="332" fill="url(#{cid}-hatch)"/><rect x="278" y="54" width="8" height="332" fill="url(#{cid}-hatch)"/>'
             f'<rect x="22" y="377" width="256" height="9" fill="url(#{cid}-hatch)"/>'
             f'<path d="{bag}" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="1.2"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<rect width="{W}" height="{H}" fill="#05070b"/><g clip-path="url(#{cid}-bag)">{"".join(out)}</g>{frame}</svg>\n')


# ---- D. 알갱이 (인어의 눈물) ----

NATURAL = '#ece6d8'  # 색을 넣기 전의 우윳빛 PE·PP 알갱이


def render_pellet(cid, seed, sc):
    rnd = random.Random(seed)
    defs, grads = [], {}

    def g(c):
        if c not in grads:
            grads[c] = f'{cid}-p{len(grads)}'
            defs.append(f'<radialGradient id="{grads[c]}" cx="50%" cy="50%" r="55%" fx="34%" fy="30%">'
                        f'<stop offset="0" stop-color="{shade(c, 0.78)}"/><stop offset="0.42" stop-color="{c}"/>'
                        f'<stop offset="1" stop-color="{shade(c, -0.55)}"/></radialGradient>')
        return grads[c]

    def pellet(x, y, r, c, op=None):
        o = f' opacity="{op:.2f}"' if op is not None else ''
        return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="url(#{g(c)})"{o}/>'

    def grid(box, sp, test):
        x0, y0, x1, y1 = box
        pts, y, row = [], y0, 0
        while y <= y1:
            x = x0 + (sp / 2 if row % 2 else 0)
            while x <= x1:
                px, py = x + rnd.uniform(-0.2, 0.2) * sp, y + rnd.uniform(-0.2, 0.2) * sp
                if test(px, py):
                    pts.append((px, py))
                x += sp
            y += sp * 0.866
            row += 1
        return pts

    defs += [f'<filter id="{cid}-sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>',
             f'<filter id="{cid}-df" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.1"/></filter>',
             f'<radialGradient id="{cid}-spot" cx="50%" cy="36%" r="62%"><stop offset="0" stop-color="#3b4458" stop-opacity="0.75"/>'
             f'<stop offset="1" stop-color="#3b4458" stop-opacity="0"/></radialGradient>']
    cols = [l['color'] for l in sc.layers if not (l['solid'] or l['clear'])]
    out = [f'<rect width="{W}" height="{H}" fill="#060709"/><rect width="{W}" height="{H}" fill="url(#{cid}-spot)"/>']
    far = ''.join(pellet(rnd.uniform(16, 284), rnd.uniform(16, 384), rnd.uniform(1.2, 2.3),
                         NATURAL if rnd.random() < 0.6 else rnd.choice(cols), rnd.uniform(0.2, 0.45)) for _ in range(80))
    out.append(f'<g filter="url(#{cid}-df)">{far}</g>')
    for k, l in enumerate(sc.layers):
        i, dim = f'{cid}-L{k}', l['dim']
        if l['solid']:
            out.append(f'<g{tfa(l)}>{silhouette(i, l, NATURAL, defs)}</g>')
            continue
        shapes = l['shapes']
        if l['clear']:
            ring = []
            for s in shapes:
                pts = s.pts + s.pts[:1]
                for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                    n = max(1, int(math.hypot(bx - ax, by - ay) / 5.4))
                    ring += [pellet(ax + (bx - ax) * t / n, ay + (by - ay) * t / n, rnd.uniform(2.0, 2.5), NATURAL, 0.85) for t in range(n)]
            out.append(f'<g{tfa(l)}>{"".join(ring)}</g>')
            continue
        c = l['color']
        palette = [c] * 16 + [NATURAL] * 2 + [shade(c, -0.25)] * 2
        pts = grid(box_of(shapes, 0), 5.2, lambda x, y: any(inside(x, y, s.pts) for s in shapes))
        dots = ''.join(pellet(x, y, 2.55 * rnd.uniform(0.86, 1.1), rnd.choice(palette)) for x, y in pts)
        fx = f' filter="url(#{cid}-df)"' if dim > 0.3 else ''
        s = (f'<g{tfa(l)} opacity="{1 - dim * 0.5:.2f}"{fx}><g filter="url(#{cid}-sh)" opacity="0.6"><g transform="translate(3 4)">'
             f'{paths(shapes, "fill=\"#000\"")}</g></g>{dots}')
        if l['details']:
            s += (f'<g fill="none" stroke="#060709" stroke-opacity="0.8" stroke-width="{l["dw"] + 1.6}" stroke-linecap="round">'
                  f'{"".join(f"<path d=\"{d}\"/>" for d in l["details"])}</g>')
        out.append(s + '</g>')
    if sc.floor:  # 알갱이 더미
        heap = grid((14, 300, 286, 392), 5, lambda x, y: y > 352 - 22 * math.exp(-((x - 150) / 95) ** 2))
        out.append(''.join(pellet(x, y, rnd.uniform(2.1, 2.7), NATURAL if rnd.random() < 0.8 else rnd.choice(cols)) for x, y in heap))
    border = rrect(12, 12, 276, 376, 16)
    defs.append(f'<clipPath id="{cid}-in"><path d="{rrect(15, 15, 270, 370, 14)}"/></clipPath>')
    bp = border.pts + border.pts[:1]
    beads = []
    for (ax, ay), (bx, by) in zip(bp, bp[1:]):
        n = max(1, int(math.hypot(bx - ax, by - ay) / 6))
        beads += [pellet(ax + (bx - ax) * t / n, ay + (by - ay) * t / n, 2.1, NATURAL, 0.5) for t in range(n)]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<rect width="{W}" height="{H}" fill="#060709"/><g clip-path="url(#{cid}-in)">{"".join(out)}</g>{"".join(beads)}</svg>\n')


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
    for tf, col in (((0.82, -31.76, 10.8), ORANGE), ((0.82, 122.24, 10.8), YELLOW)):
        sc.layer(body + gear, col, details=bd + gd, tf=tf, dim=0.55)
    sc.layer(body, PINK, details=bd, op=0.78)
    sc.layer(gear, CYAN, details=gd, op=0.7)


def plastic_leviathan(sc):
    """플라스틱 리바이어던 (8코스트 최강): 물결을 가르고 솟는 거대한 바다뱀."""
    sc.floor = False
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
    sc.layer(knight, '#a4afcc', op=0.88, solid=True, details=['M132 128 H168 M132 136 H168', 'M150 170 V248', 'M116 228 H184', 'M206 76 V120'])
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
    render = {'acrylic': render_acrylic, 'resin': render_resin, 'film': render_film, 'pellet': render_pellet}[style]
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, bg, resin) in CARDS.items():
        sc = Scene(bg, resin)
        fn(sc)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(render(cid, seed, sc))
    print(f'{len(CARDS)}장 생성 ({style}) → {out}')


if __name__ == '__main__':
    main()
