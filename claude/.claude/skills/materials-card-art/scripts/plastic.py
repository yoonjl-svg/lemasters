#!/usr/bin/env python3
"""플라스틱 세력 카드 그림 생성기. 확정 화풍: kit (조립식 프라모델, 2026-11-30). 아래는 그 전까지의 탐색 기록.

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
RED, TEAL, PURPLE = '#ff4a3d', '#14c8b8', '#9a5cff'
FLUO = [PINK, ORANGE, LIME, YELLOW, CYAN]

# 레진 색 = 효과 계열 (2026-11-30 확정). 색만 보고 그 카드가 건드리는 기제를 알게 한다.
#   빨강 red    찍어내기·물량      (블록 병정, 사출 공장, 대량생산)
#   호박 amber  잔해              (비닐 까마귀 떼, 매립지, 쓰레기섬, 미세플라스틱, 리바이어던)
#   분홍 pink   봉인·되돌리기      (포장, 반품, 코팅)
#   연두 lime   되살림·재활용      (아크릴 인형, 비닐하우스, 재활용)
#   보라 violet 변형·흉내         (마네킹 기사, 성형, 폴리머 키메라)
#   파랑 blue   그 밖(직접 공격·버리기) (페트병 궁수, 풍선 거인, 분리수거)
#   청록 teal   성장 (시즌 1, 2026-12-31. 그 전에는 예비 색: 비용 0 아크릴 인형과 지휘관 몰리에도 썼다)
RESIN = {  # 레진 색, 빛
    'amber': ('#ff9f1c', '#ffd98a'),
    'teal': ('#14c8b8', '#a6fff4'),
    'pink': ('#ff3e9a', '#ffc2e0'),
    'lime': ('#6fd12a', '#d8ffa8'),
    'violet': ('#8b5cf6', '#ddd0ff'),
    'red': ('#ff4a3d', '#ffc4b8'),
    'blue': ('#2f8bff', '#bfe0ff'),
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


# ---- 시안: 레진 속 육각 단위체 (고분자 = 단위체의 반복) + 낮춘 밝기 + 알약 캡슐 틀 ----
# 유리(삼각 조각)·실리콘(배선)·강철(강판)처럼 최소 단위를 이어 붙여 짓는 방식을 플라스틱에 적용해 본 것.
# 레진 덩어리는 그대로 두고, 그 안의 그림을 육각 칸(벌집)으로 짓는다. 칸 사이 틈으로 레진 빛이 샌다.

def render_hexresin(cid, seed, sc, R=4.4):
    from PIL import Image, ImageDraw
    rnd = random.Random(seed)
    main, light = RESIN[sc.resin]
    main, light = mix(main, '#55556a', 0.2), mix(light, '#a4a4b4', 0.22)  # 2. 채도와 밝기를 낮춘다
    x0, y0, x1, y1 = 26, 14, 274, 386
    blk = rrect(x0, y0, x1 - x0, y1 - y0, (x1 - x0) / 2, n=28)  # 3. 알약 캡슐 틀
    inner = rrect(x0 + 7, y0 + 7, x1 - x0 - 14, y1 - y0 - 14, (x1 - x0) / 2 - 7, n=28)
    S = 2
    img = Image.new('L', (W * S, H * S), 0)
    dr = ImageDraw.Draw(img)
    order = sorted(range(len(sc.layers)), key=lambda k: (not sc.layers[k]['clear'], k))  # 투명한 판은 뒤로
    for k in order:
        l = sc.layers[k]
        for d in l['shapes']:
            k_, dx, dy = l['tf'] or (1, 0, 0)
            dr.polygon([((x * k_ + dx) * S, (y * k_ + dy) * S) for x, y in d.pts], fill=k + 1)
    px = img.load()

    def sample(cx, cy):
        votes = {}
        for a, b in [(cx, cy)] + [(cx + R * 0.55 * math.cos(math.pi / 3 * j), cy + R * 0.55 * math.sin(math.pi / 3 * j)) for j in range(6)]:
            ix, iy = int(a * S), int(b * S)
            v = px[ix, iy] if 0 <= ix < W * S and 0 <= iy < H * S else 0
            votes[v] = votes.get(v, 0) + 1
        return max(votes.items(), key=lambda kv: (kv[1], kv[0]))[0]
    hexes, back = [], []
    hw, hh = 1.5 * R, math.sqrt(3) * R
    col_i = 0
    x = x0 - R
    while x < x1 + R:
        y = y0 - hh + (hh / 2 if col_i % 2 else 0)
        while y < y1 + hh:
            pts = [(x + R * math.cos(math.pi / 3 * j), y + R * math.sin(math.pi / 3 * j)) for j in range(6)]
            cls = sample(x, y)
            poly = ' '.join(f'{a:.1f},{b:.1f}' for a, b in pts)
            if cls == 0:
                back.append(f'<polygon points="{poly}" fill="#fff" fill-opacity="{rnd.uniform(0, 0.07):.2f}"/>')
            else:
                l = sc.layers[cls - 1]
                if l['lit']:
                    hexes.append(f'<polygon points="{poly}" fill="{light}" fill-opacity="0.9"/>')
                elif l['clear']:
                    hexes.append(f'<polygon points="{poly}" fill="{light}" fill-opacity="0.18"/>')
                else:
                    op = 0.93 * (1 - l['dim'] * 0.55)
                    hexes.append(f'<polygon points="{poly}" fill="{shade(l["color"], -0.84)}" fill-opacity="{op:.2f}"/>')
            y += hh
        x += hw
        col_i += 1
    grid = f'<g fill="none">{"".join(back)}</g>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>'
            f'<clipPath id="{cid}-blk"><path d="{blk}"/></clipPath>'
            f'<radialGradient id="{cid}-rs" cx="50%" cy="46%" r="56%"><stop offset="0" stop-color="{light}" stop-opacity="0.8"/>'
            f'<stop offset="0.38" stop-color="{main}" stop-opacity="0.72"/><stop offset="1" stop-color="{shade(main, -0.82)}"/></radialGradient>'
            f'<radialGradient id="{cid}-vg" cx="50%" cy="46%" r="62%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/>'
            f'<stop offset="1" stop-color="#000" stop-opacity="0.5"/></radialGradient>'
            f'<filter id="{cid}-sp" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter></defs>'
            f'<rect width="{W}" height="{H}" fill="#07080b"/>'
            f'<path d="{blk}" fill="{main}" fill-opacity="0.16" filter="url(#{cid}-sp)"/><path d="{blk}" fill="url(#{cid}-rs)"/>'
            f'<g clip-path="url(#{cid}-blk)">{grid}<g stroke="{light}" stroke-opacity="0.35" stroke-width="1.1" stroke-linejoin="round">{"".join(hexes)}</g>'
            f'<rect width="{W}" height="{H}" fill="url(#{cid}-vg)"/>'
            f'<path d="M{x0 + 30} {y0 + 140} Q{x0 + 36} {y0 + 50} {x0 + 110} {y0 + 30}" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="3" stroke-linecap="round"/></g>'
            f'<path d="{blk} {inner}" fill="{light}" fill-opacity="0.1" fill-rule="evenodd"/>'
            f'<path d="{inner}" fill="none" stroke="{light}" stroke-opacity="0.3" stroke-width="1"/>'
            f'<path d="{blk}" fill="none" stroke="{shade(main, -0.55)}" stroke-width="2"/>'
            f'</svg>\n')


# ---- 시안: 조립식 프라모델 (kit) ----
# 유리의 납선 자리에 런너(사출 틀의 막대 격자)를 둔다. 그림은 런너에 매달린 부품들로 짓는다.
# - 고정된 패턴: 48px 칸의 런너 격자(막대 4.5px, 교차점의 둥근 마디) + 카드 둘레의 굵은 런너 틀과 빈 태그.
# - 부품: 판(layer)의 모양 하나하나가 부품 하나. 가운데에서 몇 px씩 벌어지고 어두운 절단선으로 나뉜다.
#   가장 가까운 런너 막대에 게이트(가는 연결부와 꼭지)로 붙어 있다. 각인선(details)은 어두운 홈.
# - 색: 한 카드 = 한 사출 색 = 효과 계열 색 (빨강 찍어내기, 호박 잔해, 분홍 봉인, 연두 되살림, 보라 변형, 파랑 그 밖).
#   광택 없는 새틴 플라스틱. lit 판은 은색 런너 부품, clear 판은 투명 부품, dim 판은 어둡고 흐린 부품.
# - 입체 음영은 아주 약하게 (위 왼쪽이 조금 밝은 정도).

KIT = {'red': '#b0463f', 'amber': '#c08a35', 'pink': '#b9587f', 'lime': '#7c9f3d', 'violet': '#7659a8',
       'blue': '#3f6fae', 'teal': '#2f9089'}
KIT_SILVER = '#c3c8cf'


def render_kit(cid, seed, sc):
    rnd = random.Random(seed)
    base = KIT[sc.resin]
    run = mix(shade(base, -0.42), '#2a2c31', 0.35)      # 런너는 부품보다 한 단계 어둡고 조용하게
    frame_col = mix(shade(base, -0.3), '#33363c', 0.3)
    cut = '#0d0f12'
    # 런너: 실제 사출 틀처럼 불규칙하게 갈라진다 (고른 격자는 창살처럼 보이고 강철의 판 격자와 겹쳐서 버렸다).
    # 세로 막대 둘(시드로 위치), 가로 막대 셋(틀이나 세로 막대에서 시작해 일부만 가로지른다), 짧은 가지 몇 개.
    xa, xb = rnd.uniform(44, 104), rnd.uniform(196, 256)
    segs = [('v', xa, 13, 387), ('v', xb, 13, 387)]
    for y in (rnd.uniform(64, 118), rnd.uniform(176, 236), rnd.uniform(288, 346)):
        segs.append(('h', y, *rnd.choice(((13, xb), (xa, 287), (xa, xb), (13, 287)))))
    for _ in range(5):  # 가지
        kind, a, b0, b1 = rnd.choice(segs)
        t = rnd.uniform(b0 + 20, b1 - 20)
        L = rnd.uniform(18, 38) * rnd.choice((-1, 1))
        segs.append(('h', t, *sorted((a, a + L))) if kind == 'v' else ('v', t, *sorted((a, a + L))))

    def seg_path(sg):
        kind, a, b0, b1 = sg
        return f'M{a:.1f} {b0:.1f} V{b1:.1f}' if kind == 'v' else f'M{b0:.1f} {a:.1f} H{b1:.1f}'

    def proj(sg, x, y):
        kind, a, b0, b1 = sg
        return (a, min(max(y, b0), b1)) if kind == 'v' else (min(max(x, b0), b1), a)
    defs = [f'<clipPath id="{cid}-in"><path d="{rrect(18, 18, 264, 364, 14)}"/></clipPath>',
            f'<pattern id="{cid}-mat" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0 H0 V10" fill="none" stroke="#fff" stroke-opacity="0.035" stroke-width="0.6"/></pattern>']
    grads = {}

    def satin(c):
        if c not in grads:
            g = f'{cid}-s{len(grads)}'
            grads[c] = g
            defs.append(f'<linearGradient id="{g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{shade(c, 0.14)}"/>'
                        f'<stop offset="1" stop-color="{shade(c, -0.12)}"/></linearGradient>')
        return grads[c]

    # 주제의 가운데 (흐린 판은 빼고)
    pts_all = [p for l in sc.layers if l['dim'] < 0.3 for d in l['shapes'] for p in tf_pts(l, d)]
    cx = sum(x for x, _ in pts_all) / len(pts_all)
    cy = sum(y for _, y in pts_all) / len(pts_all)

    lattice = ''.join(f'<path d="{seg_path(sg)}"/>' for sg in segs)
    node_pts = set()
    for sg in segs:  # 막대끼리 만나는 곳과 가지 끝에 마디
        kind, a, b0, b1 = sg
        for sh in segs:
            if sh[0] != kind:
                x, y = (a, sh[1]) if kind == 'v' else (sh[1], a)
                if b0 - 0.5 <= (y if kind == 'v' else x) <= b1 + 0.5 and sh[2] - 0.5 <= (x if kind == 'v' else y) <= sh[3] + 0.5:
                    node_pts.add((round(x, 1), round(y, 1)))
        if 13 < b0 and b1 < (387 if kind == 'v' else 287):
            node_pts.add((a, b1) if kind == 'v' else (b1, a))
    nodes = ''.join(f'<circle cx="{x}" cy="{y}" r="4.2"/>' for x, y in node_pts)
    tabs = ''
    for _ in range(3):  # 빈 부품 번호 탭 (글자 없음)
        kind, a, b0, b1 = rnd.choice(segs[:5])
        t = rnd.uniform(b0 + 16, b1 - 16)
        tabs += (f'<rect x="{a + 4:.1f}" y="{t - 5:.1f}" width="12" height="10" rx="2"/>' if kind == 'v'
                 else f'<rect x="{t - 5:.1f}" y="{a + 4:.1f}" width="10" height="12" rx="2"/>')

    def explode(l, d):
        P = tf_pts(l, d)
        mx, my = sum(x for x, _ in P) / len(P), sum(y for _, y in P) / len(P)
        dx, dy = mx - cx, my - cy
        L = math.hypot(dx, dy) or 1
        k = 0 if l['dim'] >= 0.3 else min(4.0, 1.5 + L / 60)
        return [(x + dx / L * k, y + dy / L * k) for x, y in P]
    solid_polys = [explode(l, d) for l in sc.layers if l['dim'] < 0.3 for d in l['shapes']]

    def free(x, y):
        return not any(inside(x, y, q) for q in solid_polys)

    gates, parts = [], []
    for l in sc.layers:
        kind_c = KIT_SILVER if l['lit'] else ('#cfe0ea' if l['clear'] else ('#7e838c' if l['solid'] else base))
        if l['dim'] >= 0.3:
            kind_c = mix(shade(base, -0.35), '#2a2c31', 0.3)
        for d in l['shapes']:
            Q = explode(l, d)
            dpath = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in Q) + ' Z'
            area = abs(sum(Q[i][0] * Q[i - 1][1] - Q[i - 1][0] * Q[i][1] for i in range(len(Q)))) / 2
            if l['dim'] < 0.3 and area > 60:
                # 가장 가까운 런너 막대로 게이트
                best = None
                for x, y in Q[::max(1, len(Q) // 24)]:
                    for (ex, ey) in (proj(sg, x, y) for sg in segs):
                        dd = math.hypot(ex - x, ey - y)
                        if 4 < dd < 40 and (best is None or dd < best[0]) and free((x + ex) / 2, (y + ey) / 2) and free(ex, ey) \
                                and free(x + (ex - x) * 0.25, y + (ey - y) * 0.25):
                            best = (dd, x, y, ex, ey)
                if best:
                    _, x, y, ex, ey = best
                    gates.append(f'<path d="M{x:.1f} {y:.1f} L{ex:.1f} {ey:.1f}" stroke="{cut}" stroke-width="3.6" stroke-linecap="round"/>'
                                 f'<path d="M{x:.1f} {y:.1f} L{ex:.1f} {ey:.1f}" stroke="{shade(kind_c, -0.15)}" stroke-width="2" stroke-linecap="round"/>'
                                 f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.3" fill="{shade(kind_c, -0.25)}" stroke="{cut}" stroke-width="0.8"/>')
            if l['clear']:
                parts.append(f'<path d="{dpath}" fill="{kind_c}" fill-opacity="0.28" stroke="#e6f0f6" stroke-opacity="0.7" stroke-width="1.3" stroke-linejoin="round"/>')
            else:
                op = '0.4' if l['dim'] >= 0.3 else '1'
                bw = min(max(x for x, _ in Q) - min(x for x, _ in Q), max(y for _, y in Q) - min(y for _, y in Q))
                if bw < 7:  # 가는 부품(시위, 화살, 창대)은 굵혀서 부품으로 읽히게
                    parts.append(f'<g opacity="{op}"><path d="{dpath}" fill="none" stroke="{cut}" stroke-width="5" stroke-linejoin="round"/>'
                                 f'<path d="{dpath}" fill="{kind_c}" stroke="{kind_c}" stroke-width="2.6" stroke-linejoin="round"/></g>')
                else:
                    parts.append(f'<g opacity="{op}"><path d="{dpath}" transform="translate(1.6 2)" fill="#000" fill-opacity="0.35"/>'
                                 f'<path d="{dpath}" fill="url(#{satin(kind_c)})" stroke="{cut}" stroke-width="1.6" stroke-linejoin="round"/></g>')
        if l['details'] and l['dim'] < 0.3:
            k_, tx, ty = l['tf'] or (1, 0, 0)
            tfs = f' transform="translate({tx:.1f} {ty:.1f}) scale({k_})"' if l['tf'] else ''
            ds = ''.join(f'<path d="{d}"/>' for d in l['details'])
            parts.append(f'<g{tfs} fill="none" stroke-linecap="round"><g stroke="{cut}" stroke-opacity="0.55" stroke-width="{l["dw"] + 0.2}">{ds}</g>'
                         f'<g stroke="#fff" stroke-opacity="0.18" stroke-width="0.7" transform="translate(0.8 0.8)">{ds}</g></g>')
    tag = rrect(124, 2, 52, 18, 4)
    frame = (f'<path d="M0 0 H{W} V{H} H0 Z" fill="none"/>'
             f'<path d="{rrect(13, 13, 274, 374, 18)}" fill="none" stroke="{cut}" stroke-width="11"/>'
             f'<path d="{rrect(13, 13, 274, 374, 18)}" fill="none" stroke="{frame_col}" stroke-width="8"/>'
             f'<path d="{tag}" fill="{frame_col}" stroke="{cut}" stroke-width="1.4"/>'
             f'<path d="M150 20 V13" stroke="{frame_col}" stroke-width="5"/>'
             + ''.join(f'<circle cx="{x}" cy="{y}" r="5.5" fill="{frame_col}" stroke="{cut}" stroke-width="1.2"/>'
                       for x, y in ((13, 13), (287, 13), (13, 387), (287, 387))))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<rect width="{W}" height="{H}" fill="#121419"/><rect width="{W}" height="{H}" fill="url(#{cid}-mat)"/>'
            f'<g clip-path="url(#{cid}-in)"><g fill="none" stroke="{cut}" stroke-width="6.6">{lattice}</g>'
            f'<g fill="none" stroke="{run}" stroke-width="4.5">{lattice}</g>'
            f'<g fill="{run}" stroke="{cut}" stroke-width="1.2">{nodes}{tabs}</g>'
            f'{"".join(parts)}{"".join(gates)}</g>{frame}</svg>\n')


def tf_pts(l, d):
    k, dx, dy = l['tf'] or (1, 0, 0)
    return [(x * k + dx, y * k + dy) for x, y in d.pts]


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
    """플라스틱 리바이어던 (8코스트 최강, 2026-12-02 다시 그림): 고래처럼 가로로 넓은 바다 괴물이 수면에서 아가리를 벌린다.
    만든 사람: 히드라·드래곤과 너무 비슷해 보인다 → 고래처럼 가로로 넓은 괴물로. 드래곤은 날개(V자), 히드라는 세 갈래(세로선),
    리바이어던은 가로로 넓은 덩어리와 벌린 아가리로 실루엣을 가른다.
    머리와 앞몸은 수면 위로, 몸통은 오른쪽으로 물에 잠기고 등 혹과 등지느러미만 수면을 가른다. 큰 가슴지느러미 하나.
    아가리가 주인공: 머리의 절반을 차지하는 벌린 턱, 윗턱과 아래턱에 빗처럼 늘어선 은색 수염판(프라모델 부품, 만화 같은 흰 삼각 이빨 없음),
    아래턱의 주름 홈, 눈두덩(눈은 뺐다). 효과(필드의 잔해를 삼켜 하나마다 체력 +2): 병·캔·비닐이 물살을 타고 아가리로 빨려 든다.
    8코스트 덩어리감: 창 너비 거의 전부(x≈24~282), 머리와 턱은 y≈100~300."""
    sc.floor = False

    def comb(p0, p1, n, L, w, side, base=5):
        """턱 가장자리를 따라 빗처럼 늘어선 수염판 한 부품 (끝이 뭉툭하게 좁아지는 살)."""
        (x0, y0), (x1, y1) = p0, p1
        D = math.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / D, (y1 - y0) / D
        nx, ny = -uy * side, ux * side
        at = lambda t, o: (x0 + ux * t + nx * o, y0 + uy * t + ny * o)
        pts = [at(0, -base), at(D, -base), at(D, 1)]
        for i in range(n):
            t = D * (n - i - 0.5) / n
            pts += [at(t + w / 2, 1), at(t + w * 0.32, L), at(t - w * 0.32, L), at(t - w / 2, 1)]
        pts.append(at(0, 1))
        return Shp(pts)

    # 뒤 물결 (어둡게)
    back = ('M10 400 V262 Q40 256 62 246 Q72 258 92 262 Q130 256 150 244 Q160 258 180 262 Q218 256 238 242 '
            'Q248 256 266 260 Q282 256 290 250 V400 Z')
    sc.layer([back], BLUE, op=0.6, details=['M30 282 Q62 276 92 282', 'M168 286 Q200 280 230 286'], dim=0.35)
    # 몸통: 오른쪽으로 물에 잠긴다. 등 혹 둘과 등지느러미가 수면을 가른다
    body = [blob([(186, 120), (238, 112), (276, 128), (290, 170), (290, 262), (188, 268), (200, 200)], t=0.6)]
    humps = [blob([(226, 118), (252, 92), (272, 102), (282, 124), (262, 126)], t=0.7),
             blob([(250, 100), (264, 66), (276, 64), (272, 96)], t=0.6)]
    sc.layer(body + humps, LIME, details=['M206 150 Q240 140 284 150', 'M204 186 Q244 176 286 186', 'M206 222 Q246 214 286 222'])
    # 큰 가슴지느러미 (턱 아래에서 오른쪽 아래로)
    sc.layer([blob([(168, 252), (214, 262), (262, 292), (282, 318), (262, 322), (212, 300), (168, 278)], t=0.7)], LIME,
             details=['M186 270 Q226 284 262 308', 'M184 282 Q220 294 252 314'])
    # 목구멍 (어두운 부품)
    throat = Shp([(30, 168), (178, 194), (190, 206), (178, 216), (42, 266), (28, 220)])
    sc.layer([throat], BLUE, dim=0.45)
    # 빨려 드는 잔해: 페트병(투명), 캔(회색), 비닐(투명)
    sc.layer([capsule(46, 222, 82, 210, 8), rrect(84, 202, 10, 10, 3)], CLEAR, clear=True, details=['M52 222 L78 213'])
    sc.layer([band(98, 220, 120, 211, 16)], SMOKE, solid=True, details=['M102 212 L106 226', 'M114 208 L118 222'])
    sc.layer([blob([(128, 204), (150, 196), (160, 208), (146, 220), (130, 214)], t=0.8)], CLEAR, clear=True)
    # 아래턱: 두툼하게 처진 턱과 고래의 주름 홈
    jaw = blob([(40, 262), (80, 254), (132, 236), (178, 214), (196, 226), (184, 262), (140, 292), (84, 304), (42, 292)], t=0.5)
    sc.layer([jaw], LIME, details=['M56 282 Q112 270 172 240', 'M64 294 Q120 282 178 254', 'M88 302 Q138 288 182 266'])
    # 윗머리: 주둥이와 정수리를 따로 찍은 부품 둘, 눈두덩
    snout = blob([(26, 168), (40, 136), (82, 114), (120, 112), (124, 150), (104, 182), (60, 178)], t=0.6)
    crown = blob([(112, 110), (164, 96), (210, 106), (232, 136), (220, 176), (186, 196), (128, 184), (122, 148)], t=0.6)
    brow = blob([(166, 146), (196, 136), (214, 146), (194, 156), (170, 158)], t=0.7)
    sc.layer([snout, crown, brow], LIME, details=['M44 150 Q84 128 122 126', 'M130 118 Q176 106 214 118', 'M126 170 Q170 178 206 168'])
    # 빗처럼 늘어선 은색 수염판 (윗턱은 아래로, 아래턱은 위로)
    sc.layer([comb((34, 172), (176, 197), 13, 14, 7, 1), comb((48, 260), (176, 213), 11, 9, 7, -1)], LIME, lit=True)
    # 눈: 만든 사람이 '작은 흰 눈동자는 별로'라 뺐다. 눈두덩만 남긴다 (2026-12-02)
    # 앞 물결: 물살이 아가리로 빨려 든다
    front = ('M10 400 V326 Q40 320 60 306 Q70 320 88 324 Q126 318 148 302 Q158 318 176 322 Q214 316 236 300 '
             'Q244 318 262 320 Q280 318 290 312 V400 Z')
    sc.layer([front], CYAN, op=0.62, details=['M20 346 Q48 330 60 312', 'M24 366 Q70 344 96 318', 'M120 352 Q150 344 180 350',
                                                 'M206 352 Q236 344 262 350'])
    # 물살을 타고 아가리로 떠 가는 병 하나 (물 위)
    sc.layer([capsule(32, 340, 64, 328, 7), rrect(66, 320, 9, 9, 3)], CLEAR, clear=True, details=['M38 339 L60 331'])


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


def tf_at(k, cx, ground, sx=150, sg=338):
    """병정 모양(가운데 x=150, 땅 y=338)을 배율 k로 줄여 (cx, ground)에 세우는 tf."""
    return (k, cx - k * sx, ground - k * sg)


def vinyl_doll(sc):
    """아크릴 인형 (1코스트): 큰 머리의 말랑한 인형. 한 손을 들고, 눈만 빛난다. 쓰러져도 손으로 돌아온다."""
    sc.layer([ell(150, 138, 40, 38), capsule(114, 122, 98, 168, 10), capsule(186, 122, 202, 168, 10),
              rrect(142, 172, 16, 12, 4), blob([(126, 182), (174, 182), (198, 264), (102, 264)], t=0.5),
              capsule(128, 192, 104, 238, 9), capsule(172, 192, 200, 158, 9), ell(102, 242, 10, 10), ell(203, 152, 10, 10),
              capsule(136, 262, 134, 318, 10), capsule(164, 262, 166, 318, 10), ell(130, 324, 15, 8), ell(170, 324, 15, 8)],
             PINK, details=['M142 160 Q150 165 158 160', 'M110 252 Q150 262 190 252', 'M136 186 L150 198 L164 186',
                            'M150 101 V106 M150 170 V176'])
    sc.layer([ell(135, 140, 7.5, 8.5), ell(165, 140, 7.5, 8.5)], PINK, lit=True)


def pet_bottle_archer(sc):
    """페트병 궁수 (3코스트): 몸통이 투명한 페트병인 궁수. 결투 전에 먼저 쏜다."""
    sc.layer([capsule(132, 272, 124, 328, 9), capsule(160, 272, 172, 328, 9), ell(120, 332, 14, 7), ell(176, 332, 14, 7),
              rrect(132, 124, 28, 24, 5), rrect(130, 146, 32, 7, 3),
              capsule(126, 198, 146, 186, 8), capsule(168, 196, 222, 190, 8),
              ribbon([((214, 110), (256, 146), (256, 234), (214, 270))], 9, 9),
              capsule(140, 190, 256, 190, 2.4), rrect(100, 168, 14, 62, 6)],
             BLUE, details=['M134 136 H158', 'M104 172 L96 156 M110 172 L112 154'])
    sc.layer([blob([(136, 152), (156, 152), (158, 166), (176, 182), (180, 200), (178, 262), (172, 274), (120, 274),
                    (114, 262), (112, 200), (116, 182), (134, 166)], t=0.6)],
             CLEAR, clear=True, details=['M114 214 H178', 'M114 236 H178', 'M116 256 H176'])
    sc.layer([band(214, 110, 150, 189, 2.2), band(150, 191, 214, 270, 2.2), blob([(254, 182), (276, 190), (254, 198)], t=0.3)],
             CYAN, lit=True)


def mannequin_knight(sc):
    """마네킹 기사 (4코스트): 얼굴 없는 마네킹. 쓰러진 아군의 그림자를 흉내 낸다."""
    body, gear, bd, gd = soldier_parts()
    sc.layer(body + gear, ORANGE, details=bd, tf=(0.9, 52, 22), dim=0.6)
    sc.layer([ell(140, 122, 23, 29), capsule(140, 148, 140, 162, 6),
              blob([(110, 166), (170, 166), (168, 212), (158, 240), (122, 240), (112, 212)], t=0.6),
              ell(106, 172, 9, 9), ell(174, 172, 9, 9), capsule(104, 178, 94, 214, 7), capsule(94, 216, 102, 248, 6),
              capsule(176, 178, 196, 150, 7), capsule(196, 150, 206, 120, 6), capsule(206, 122, 234, 42, 4),
              band(194, 126, 220, 114, 7), rrect(120, 236, 40, 22, 8),
              capsule(130, 256, 126, 294, 9), capsule(126, 302, 128, 334, 8), ell(126, 298, 8, 8),
              capsule(152, 256, 158, 294, 9), capsule(158, 302, 156, 334, 8), ell(158, 298, 8, 8),
              ell(122, 338, 13, 6), ell(160, 338, 13, 6),
              blob([(80, 198), (126, 198), (124, 242), (104, 274), (84, 242)], t=0.5)],
             RED, details=['M140 96 V150', 'M112 190 Q140 200 168 190', 'M104 226 L124 226', 'M103 214 a3 3 0 1 0 0.1 0'])
    sc.layer([band(208, 116, 232, 48, 1.6)], RED, lit=True)


def balloon_giant(sc):
    """풍선 거인 (5코스트): 길쭉한 풍선을 비틀어 만든 거인. 바늘 하나에 터진다."""
    sc.layer([ell(150, 202, 46, 56), ell(150, 124, 28, 26), capsule(108, 170, 74, 236, 14), capsule(192, 170, 226, 236, 14),
              capsule(130, 252, 122, 324, 15), capsule(170, 252, 178, 324, 15), ell(72, 246, 13, 13), ell(228, 246, 13, 13),
              ell(150, 150, 5, 4), ell(108, 170, 5, 4), ell(192, 170, 5, 4), ell(150, 256, 5, 4)],
             LIME, details=['M150 154 Q144 172 150 190'])
    sc.layer([capsule(122, 172, 134, 160, 4), capsule(136, 112, 142, 106, 3), capsule(86, 196, 92, 186, 3), capsule(208, 186, 214, 196, 3),
              capsule(124, 272, 126, 262, 3), capsule(166, 272, 168, 262, 3), ell(68, 240, 2.5, 2.5), ell(224, 240, 2.5, 2.5)],
             LIME, lit=True)
    sc.layer([ell(140, 124, 3.5, 5), ell(160, 124, 3.5, 5), capsule(258, 60, 212, 110, 2), ell(260, 58, 3.5, 2.5)], LIME)
    sc.layer([blob([(207, 110), (216, 102), (212, 116)], t=0.3), ell(206, 114, 2.6, 2.6)], LIME, lit=True)


def vinyl_crows(sc):
    """비닐 까마귀 떼 (6코스트, 2026-12-02 매립지 거인을 바꿈): 플라스틱의 첫 비행 유닛. 쓰레기 더미로 내리꽂는 까마귀 떼.
    앞의 큰 까마귀가 날개를 활짝 펴고 머리를 아래로 내리꽂아, 날카로운 부리로 더미의 비닐을 쪼아 찢는다. 깃털은 찢어진 비닐봉지
    띠(사출 부품과 투명 부품을 섞어)로 짓는다. 뒤에 작은 까마귀 셋이 흐리게 맴돈다. 눈은 부리와 같은 색의 쌀알 모양(각 없는 긴 타원), 눈썹 홈 없음 (2026-12-02 만든 사람. 둥근 눈·흰 눈동자 금지).
    효과(필드의 잔해 하나마다 공격 +1): 잔해 더미를 뜯어먹는다."""

    def crow(cx, cy, k, flip=1.0):
        """뒤에서 맴도는 작은 까마귀 (옆모습): (모양 목록, 각인)."""
        X = lambda x: cx + (x - cx) * k * flip  # noqa: E731
        Y = lambda y: cy + (y - cy) * k  # noqa: E731
        P = lambda pts: [(X(x), Y(y)) for x, y in pts]  # noqa: E731
        return [blob(P([(cx - 26, cy + 2), (cx - 6, cy - 8), (cx + 18, cy - 4), (cx + 24, cy + 6), (cx - 4, cy + 10)]), t=0.7),
                blob(P([(cx + 16, cy - 10), (cx + 30, cy - 12), (cx + 34, cy - 2), (cx + 22, cy + 2)]), t=0.7),
                blob(P([(cx + 32, cy - 8), (cx + 46, cy - 4), (cx + 32, cy - 1)]), t=0.3),
                blob(P([(cx - 8, cy - 6), (cx - 30, cy - 38), (cx - 2, cy - 30), (cx + 10, cy - 8)]), t=0.6),
                blob(P([(cx - 24, cy + 2), (cx - 44, cy - 6), (cx - 42, cy + 8)]), t=0.5)]

    # 쓰레기 더미 (어두운 잔해 언덕) 위로 병·캔·비닐
    sc.layer([parse('M22 392 V336 Q52 314 92 322 Q128 300 170 312 Q214 298 248 316 Q266 322 278 334 V392 Z')], ORANGE, dim=0.55,
             details=['M44 352 Q80 340 110 350', 'M180 340 Q214 330 246 342'])
    sc.layer([capsule(46, 356, 92, 342, 9), rrect(94, 334, 11, 11, 3)], CLEAR, clear=True, details=['M54 355 L86 345'])
    sc.layer([band(206, 344, 240, 334, 20)], SMOKE, solid=True, details=['M212 334 L216 352', 'M228 330 L232 348'])
    # 뒤에서 맴도는 작은 까마귀 셋 (흐리게)
    back = crow(64, 96, 0.9) + crow(236, 78, 0.8, -1.0) + crow(250, 196, 0.62, -1.0)
    sc.layer(back, ORANGE, dim=0.45)
    # 큰 까마귀: 활짝 편 두 날개. 팔뼈(부품)에서 찢긴 비닐 깃털 띠가 늘어진다
    arms = [capsule(136, 186, 92, 138, 10), capsule(92, 138, 46, 118, 8), capsule(164, 186, 208, 138, 10), capsule(208, 138, 254, 118, 8)]
    feathers, clear_f = [], []
    for side in (-1, 1):
        for i in range(6):
            t = i / 5
            bx = 150 + side * (22 + 96 * t)
            by = 182 - 62 * t + (8 if i == 5 else 0)
            tipx = bx + side * (10 + 14 * t)
            tipy = by + 70 - 26 * t
            w = 9 - 2.4 * t
            strip = [(bx - side * w, by), (bx + side * w, by - 4), (tipx + side * w * 0.6, tipy - 6),
                     (tipx + side * 2, tipy + 4), (tipx - side * 3, tipy - 2), (tipx - side * w * 0.8, tipy + 6)]
            (clear_f if i % 2 else feathers).append(blob(strip, t=0.45))
    sc.layer(arms + feathers, ORANGE, details=['M60 130 L120 162', 'M240 130 L180 162'])
    sc.layer(clear_f, CLEAR, clear=True, op=0.5)
    # 꽁지: 위로 부채처럼 (내리꽂으니 꽁지가 위)
    tail = [blob([(144, 176), (132, 120), (146, 112), (152, 172)], t=0.5), blob([(150, 174), (150, 106), (162, 112), (158, 174)], t=0.5),
            blob([(156, 176), (172, 116), (182, 124), (162, 178)], t=0.5)]
    sc.layer(tail, ORANGE, details=['M142 160 L138 128', 'M156 160 L156 120', 'M166 162 L174 130'])
    # 몸통과 목: 아래로 내리꽂는다
    sc.layer([blob([(128, 178), (172, 178), (180, 214), (166, 246), (134, 246), (120, 214)], t=0.8)], ORANGE,
             details=['M136 196 Q150 204 164 196', 'M138 216 Q150 224 162 216'])
    # 발톱: 몸 양옆에서 뻗어 더미를 움켜쥔다 (머리를 가리지 않게 머리보다 먼저)
    sc.layer([capsule(124, 230, 98, 300, 4.5), capsule(176, 230, 202, 300, 4.5),
              blob([(86, 300), (102, 294), (106, 310)], t=0.3), blob([(196, 294), (214, 300), (198, 310)], t=0.3)], SMOKE, solid=True)
    # 머리: 무거운 정수리 판 (눈썹 홈은 만든 사람이 빼라고 했다, 2026-12-02)
    # 뒤통수(내리꽂으니 위쪽)를 둥글게 부풀린다 (만든 사람: 뒤통수가 너무 납작하다)
    sc.layer([blob([(120, 250), (130, 232), (150, 224), (170, 232), (180, 250), (182, 266), (168, 288), (132, 288), (118, 266)], t=0.85)], ORANGE)
    # 눈: 부리와 같은 색의 쌀알 모양 (각 없이 매끈하게 긴 타원, 부리 쪽으로 살짝 기운다)
    def grain(cx, cy, rx, ry, deg):
        a = math.radians(deg)
        return blob([(cx + rx * math.cos(t) * math.cos(a) - ry * math.sin(t) * math.sin(a),
                      cy + rx * math.cos(t) * math.sin(a) + ry * math.sin(t) * math.cos(a)) for t in [k * math.pi / 6 for k in range(12)]], t=1.0)
    sc.layer([grain(137, 265, 9, 4.6, 24), grain(163, 265, 9, 4.6, -24)], LIME, lit=True)
    # 날카로운 부리: 위·아래로 갈라져 비닐을 문다
    sc.layer([blob([(138, 282), (162, 282), (151, 322)], t=0.25), blob([(145, 296), (157, 296), (150, 328)], t=0.25)], LIME, lit=True)
    # 부리에 물려 찢기는 비닐봉지
    sc.layer([blob([(120, 314), (146, 306), (160, 318), (182, 312), (176, 334), (150, 340), (126, 332)], t=0.6)], CLEAR, clear=True, op=0.55,
             details=['M132 320 L144 330', 'M162 322 L170 332'])


def polymer_chimera(sc):
    """폴리머 키메라 (7코스트): 사자 몸, 등의 염소 머리, 뱀 꼬리. 등뼈는 빛나는 고분자 사슬이고, 쓰러지면 둘로 갈라진다."""
    sc.layer([blob([(96, 196), (150, 184), (212, 190), (232, 214), (222, 248), (170, 252), (118, 250), (92, 232)], t=0.7),
              blob([(54, 150), (92, 134), (118, 160), (120, 206), (96, 230), (60, 224), (42, 190)], t=0.8),
              blob([(36, 184), (62, 176), (70, 204), (42, 210)], t=0.6),
              capsule(104, 240, 98, 322, 10), capsule(126, 244, 130, 322, 10), capsule(196, 244, 206, 322, 11),
              capsule(220, 236, 232, 318, 10), ell(96, 326, 13, 6), ell(132, 326, 13, 6), ell(208, 326, 13, 6), ell(234, 322, 13, 6),
              capsule(176, 192, 186, 142, 9), blob([(170, 132), (196, 124), (210, 140), (198, 154), (176, 150)], t=0.7),
              ribbon([((184, 130), (172, 102), (196, 88), (208, 104))], 8, 2),
              ribbon([((194, 128), (196, 100), (222, 96), (226, 114))], 7, 2),
              ribbon([((228, 222), (262, 210), (268, 170), (252, 144))], 16, 9),
              blob([(236, 132), (262, 128), (274, 140), (256, 152), (238, 148)], t=0.7)],
             PURPLE,
             details=['M62 158 Q50 186 64 214', 'M78 146 Q66 186 82 222', 'M48 196 L60 198'])
    mane = []
    for deg in (-165, -128, -92, -56, -20, 16, 52):
        a0 = math.radians(deg)
        mane.append(blob([(82 + 30 * math.cos(a0 - 0.34), 182 + 32 * math.sin(a0 - 0.34)), (82 + 50 * math.cos(a0 - 0.08), 182 + 52 * math.sin(a0 - 0.08)),
                          (82 + 48 * math.cos(a0 + 0.14), 182 + 50 * math.sin(a0 + 0.14)), (82 + 30 * math.cos(a0 + 0.34), 182 + 32 * math.sin(a0 + 0.34))], t=1.0))
    sc.layer(mane, PURPLE)
    chain = [bez((70, 168), (130, 176), (196, 180), (244, 214), t / 11)[0] for t in range(12)]
    sc.layer([ell(x, y, 4.2, 4.2) for x, y in chain] + [band(*chain[i], *chain[i + 1], 2) for i in range(11)]
             + [ell(56, 182, 3, 3), ell(196, 136, 2.5, 2.5), ell(262, 136, 2.5, 2.5)], PURPLE, lit=True)


def chimera_spawn(sc):
    """키메라 (폴리머 키메라가 쓰러지며 갈라진 것, 2026-12-16 만든 사람: 블록 병정 대신 키메라 둘로.
    '하나의 온전한 생물이되 완전체가 아니라 절반이나 2/3 정도'): 어미의 셋 가운데 사자를 뺀 염소와 뱀.
    등에 있던 염소 머리가 앞으로 나와 주인이 되고, 몸은 가늘고 작다. 갈기가 없어 어미와 실루엣이 갈린다.
    같은 보라 수지, 등의 고분자 사슬은 짧게 이어진다."""
    sc.layer([blob([(98, 214), (150, 204), (196, 208), (212, 230), (202, 256), (150, 262), (108, 258), (90, 238)], t=0.7),
              capsule(198, 218, 214, 166, 12),
              blob([(200, 156), (226, 140), (250, 150), (258, 166), (240, 176), (214, 172)], t=0.7),
              blob([(236, 174), (244, 194), (230, 184)], t=0.6),
              blob([(204, 152), (190, 142), (200, 162)], t=0.6),
              capsule(114, 252, 108, 322, 9), capsule(134, 256, 138, 322, 9), capsule(182, 254, 178, 322, 9), capsule(200, 248, 210, 318, 9),
              ell(108, 326, 11, 5), ell(140, 326, 11, 5), ell(178, 326, 11, 5), ell(212, 322, 11, 5),
              ribbon([((94, 236), (60, 230), (48, 192), (68, 164))], 14, 8),
              blob([(56, 150), (80, 144), (92, 156), (78, 168), (60, 166)], t=0.7)],
             PURPLE,
             details=['M120 222 Q150 232 188 224', 'M226 160 L246 162'])
    # 뿔: 뒤로 휘는 두 가닥 (어미의 염소 뿔을 키워서)
    sc.layer([ribbon([((214, 148), (204, 116), (226, 96), (240, 112))], 9, 2),
              ribbon([((226, 144), (224, 114), (248, 102), (256, 118))], 8, 2)], PURPLE)
    chain = [bez((104, 208), (136, 196), (172, 196), (202, 212), t / 7)[0] for t in range(8)]
    sc.layer([ell(x, y, 4, 4) for x, y in chain] + [band(*chain[i], *chain[i + 1], 2) for i in range(7)]
             + [ell(232, 156, 3, 3), ell(70, 154, 2.5, 2.5)], PURPLE, lit=True)

def vinyl_greenhouse(sc):
    """비닐하우스 (지물 2): 비닐을 씌운 둥근 하우스. 안에서 쓰러진 유닛이 다시 싹튼다."""
    sc.layer([parse('M70 300 V222 Q70 150 160 146 Q250 150 250 222 V300 Z')], LIME, dim=0.55, tf=(0.86, 40, 30))
    sc.layer([parse('M22 390 V300 H278 V390 Z')], LIME, details=['M40 330 H120 M170 344 H262'])
    plants = []
    for x in (86, 120, 180, 214):
        plants += [capsule(x, 300, x, 262, 2.5), blob([(x, 266), (x - 16, 254), (x - 4, 250)], t=0.6),
                   blob([(x, 276), (x + 16, 262), (x + 4, 260)], t=0.6)]
    sc.layer(plants + [ell(150, 292, 14, 9), blob([(136, 296), (164, 296), (160, 270), (140, 270)], t=0.6)], LIME)
    sc.layer([capsule(150, 270, 150, 246, 2), blob([(150, 250), (138, 238), (148, 236)], t=0.6),
              blob([(150, 254), (162, 242), (154, 240)], t=0.6)], LIME, lit=True)
    sc.layer([parse('M48 300 V214 Q48 128 150 122 Q252 128 252 214 V300 Z')], CLEAR, clear=True,
             details=['M80 300 V218 Q80 150 150 146 Q220 150 220 218 V300', 'M114 300 V220 Q114 170 150 168 Q186 170 186 220 V300',
                      'M150 122 V300', 'M64 170 Q74 200 70 250', 'M232 176 Q224 210 230 256'])
    sc.layer([ribbon([((48, 300), (48, 160), (100, 124), (150, 122))], 4, 4), ribbon([((150, 122), (200, 124), (252, 160), (252, 300))], 4, 4)],
             LIME)


def injection_factory(sc):
    """사출 공장 (지물 3): 톱니 지붕 공장. 컨베이어 위로 같은 병정이 하나씩 찍혀 나온다."""
    sc.layer([parse('M30 300 V196 L72 160 V196 L114 160 V196 L156 160 V196 L198 160 V196 L240 160 V196 L270 196 V300 Z'),
              rrect(204, 96, 18, 80, 2), rrect(232, 118, 14, 60, 2), rrect(24, 306, 252, 14, 7)],
             RED, details=['M30 252 H270'])
    sc.layer([ell(212, 82, 16, 12), ell(226, 64, 20, 14), ell(240, 104, 12, 9)], CLEAR, clear=True)
    sc.layer([rrect(x, 214, 22, 16, 2) for x in (46, 88, 130, 172, 214)], RED, lit=True)
    body, gear, bd, gd = soldier_parts()
    for k, cx in enumerate((58, 112, 166)):
        sc.layer(body + gear, RED, tf=tf_at(0.3, cx, 306), dim=0.15 * (2 - k))
    sc.layer(body + gear, RED, tf=tf_at(0.3, 220, 306), lit=True)
    sc.layer([ell(x, 313, 4, 4) for x in range(40, 270, 24)], RED, lit=True)


def landfill(sc):
    """쓰레기 산 (지물 4, 이름이 '매립지'였다. 매립지는 무덤의 이름이 되었다): 쓰레기를 층층이 묻은 언덕. 단면에 묻힌 병과 봉지가 빛난다. 위에는 불도저와 갈매기."""
    sc.layer([parse('M22 330 Q80 268 150 260 Q220 266 278 312 V390 H22 Z')], ORANGE, dim=0.5, tf=(1, 0, -40))
    sc.layer([parse('M22 390 V300 Q70 230 150 216 Q230 222 278 282 V390 Z')], ORANGE,
             details=['M22 318 Q150 280 278 304', 'M22 346 Q150 312 278 334', 'M22 372 Q150 344 278 362'])
    sc.layer([capsule(70, 330, 100, 322, 5), blob([(170, 300), (190, 294), (196, 310), (176, 314)], t=0.8),
              rrect(220, 336, 22, 12, 3), capsule(120, 360, 136, 352, 4), ell(60, 362, 6, 4), blob([(232, 306), (250, 300), (246, 316)], t=0.7),
              capsule(150, 336, 158, 330, 3)], ORANGE, lit=True)
    sc.layer([rrect(150, 190, 52, 22, 4), rrect(170, 168, 26, 24, 3), rrect(144, 208, 64, 13, 6),
              band(140, 182, 140, 214, 6), band(150, 196, 140, 196, 4)], ORANGE)
    gull = 'M{x} {y} Q{a} {b} {c} {y} Q{d} {b} {e} {y} Q{d} {f} {c} {g} Q{a} {f} {x} {y} Z'
    sc.layer([parse(gull.format(x=x, y=y, a=x + 8, b=y - 9, c=x + 16, d=x + 24, e=x + 32, f=y - 4, g=y + 3))
              for x, y in ((70, 120), (110, 96), (214, 132))], ORANGE)


def garbage_island(sc):
    """쓰레기섬 (지물 6, 랜드마크): 바다 위에 모인 쓰레기 더미와 그 둘레를 도는 소용돌이. 리바이어던의 꼬리가 솟는다."""
    sc.floor = False
    rng = random.Random(24)
    sc.layer([parse('M10 400 V286 Q60 276 110 290 Q160 280 210 292 Q250 282 290 290 V400 Z')], TEAL, dim=0.4)
    sc.layer([ribbon([((246, 340), (250, 270), (272, 236), (290, 220))], 24, 6), blob([(256, 262), (284, 246), (270, 276)], t=0.6)],
             CYAN)
    spiral = []
    for k in range(70):
        t = k / 70
        ang = 7.5 * t * math.pi
        r = 40 + 120 * t
        x, y = 150 + r * math.cos(ang), 300 + 0.34 * r * math.sin(ang)
        if 26 < x < 274 and y < 384:
            sz = rng.uniform(2, 4.5)
            a0 = rng.uniform(0, 6.3)
            spiral.append(Shp([(x + sz * math.cos(a0 + 2.1 * j), y + sz * 0.8 * math.sin(a0 + 2.1 * j)) for j in range(3)]))
    sc.layer(spiral, CYAN, lit=True)
    sc.layer([blob([(56, 290), (96, 240), (150, 220), (206, 234), (246, 284), (228, 302), (76, 302)], t=0.8),
              capsule(110, 236, 132, 200, 8), rrect(150, 206, 36, 30, 4), capsule(190, 232, 214, 214, 7),
              ell(84, 270, 18, 8), blob([(160, 196), (190, 188), (196, 210)], t=0.8), capsule(136, 220, 140, 176, 2.5),
              blob([(140, 176), (164, 182), (140, 192)], t=0.3)],
             CYAN, details=['M154 214 H182 M154 224 H182', 'M70 270 H98'])
    sc.layer([parse('M10 400 V346 Q44 342 64 330 Q72 344 90 346 Q128 342 150 328 Q158 342 176 344 Q214 340 236 326 '
                    'Q244 342 262 344 Q280 342 290 336 V400 Z')], CYAN)


def sorting(sc):
    """분리수거 (전술 1, 2026-12-03 일회용 자리를 이어받음, 그림은 일회용 것 그대로): 찌그러진 일회용 컵과 빨대가 수거함으로 떨어진다."""
    sc.layer([parse('M104 300 L196 300 L188 376 L112 376 Z'), rrect(96, 292, 108, 12, 4)], BLUE, dim=0.45,
             details=['M130 312 V366 M150 312 V366 M170 312 V366'])
    sc.layer([capsule(168, 150, 196, 74, 3.5), capsule(196, 74, 214, 66, 3.5)], BLUE)
    sc.layer([blob([(112, 168), (198, 150), (206, 178), (190, 222), (194, 250), (146, 270), (126, 246), (130, 214)], t=0.45),
              blob([(106, 162), (204, 142), (208, 156), (110, 176)], t=0.3)],
             CLEAR, clear=True, details=['M134 190 L150 214 L140 236', 'M176 180 L168 206 L184 230', 'M120 172 L196 156'])
    sc.layer([ell(160, 284, 3, 4), ell(140, 298, 2.4, 3), ell(176, 300, 2, 2.6), ell(126, 120, 2, 2), ell(220, 120, 2.4, 2.4)],
             BLUE, lit=True)


def mass_production(sc):
    """대량생산 (전략 2): 플라스틱 모형 틀(런너)에 매달린 똑같은 병정 둘."""
    sc.layer([capsule(54, 86, 246, 86, 5), capsule(54, 326, 246, 326, 5), capsule(54, 86, 54, 326, 5), capsule(246, 86, 246, 326, 5),
              capsule(150, 86, 150, 326, 4), capsule(100, 88, 100, 144, 2.5), capsule(196, 88, 196, 144, 2.5),
              capsule(56, 230, 66, 230, 2.5), capsule(244, 236, 238, 236, 2.5)], PINK)
    body, gear, bd, gd = soldier_parts()
    for cx in (100, 196):
        sc.layer(body + gear, PINK, details=bd + gd, tf=tf_at(0.55, cx, 300))
    sc.layer([ell(100, 144, 3.4, 3.4), ell(196, 144, 3.4, 3.4), ell(66, 230, 3, 3), ell(238, 236, 3, 3),
              ell(150, 206, 3, 3), ell(54, 86, 4, 4), ell(246, 326, 4, 4)], PINK, lit=True)


def microplastic(sc):
    """미세플라스틱 (전략 1): 잘게 부서진 조각의 소용돌이가 상대의 방패를 갉아 금이 간다."""
    rng = random.Random(34)
    sc.layer([blob([(98, 118), (202, 118), (208, 196), (150, 292), (92, 196)], t=0.5), ell(150, 180, 17, 17)], SMOKE,
             details=['M150 126 V280', 'M100 170 H200'])
    sc.layer([Shp([(150, 140), (140, 166), (156, 178), (138, 206), (150, 226), (144, 228), (130, 206), (148, 178), (132, 166), (146, 140)]),
              Shp([(186, 150), (176, 172), (190, 182), (178, 200), (174, 198), (184, 182), (170, 172), (182, 150)])], PURPLE, lit=True)
    frags, far = [], []
    for k in range(110):
        t = k / 110
        ang = 5 * math.pi * t
        r = 150 - 70 * t + rng.uniform(-14, 14)
        x, y = 150 + r * math.cos(ang), 200 + r * 1.1 * math.sin(ang)
        if not (30 < x < 270 and 34 < y < 372):
            continue
        sz = rng.uniform(1.8, 4.8)
        a0, n = rng.uniform(0, 6.3), rng.choice((3, 4))
        sh = Shp([(x + sz * rng.uniform(0.6, 1.2) * math.cos(a0 + 6.283 * j / n), y + sz * rng.uniform(0.6, 1.2) * math.sin(a0 + 6.283 * j / n))
                  for j in range(n)])
        (frags if k % 3 else far).append(sh)
    sc.layer(far, PURPLE, dim=0.5)
    sc.layer(frags, PURPLE, lit=True)


def return_goods(sc):
    """반품 (전략 1): 상자 위로 크게 휘어 돌아오는 화살표. 놓은 카드가 주인의 손으로 돌아간다."""
    sc.layer([parse('M204 196 L236 172 V270 L204 296 Z')], RED, dim=0.25)
    sc.layer([rrect(96, 196, 108, 100, 3), parse('M96 196 L128 172 H236 L204 196 Z')], RED,
             details=['M150 196 V296', 'M112 184 L220 184'])
    sc.layer([ribbon([((128, 160), (112, 70), (206, 58), (206, 128))], 15, 15), blob([(186, 124), (226, 124), (206, 158)], t=0.25)],
             RED, lit=True)


def recycling(sc):
    """재활용 (특수 1): 서로를 뒤쫓는 세 화살표. 가운데에서 잔해 더미를 딛고 병정이 다시 일어선다."""
    pts = [(150, 86), (250, 262), (50, 262)]
    arrows = []
    for i in range(3):
        (ax, ay), (bx, by) = pts[i], pts[(i + 1) % 3]
        sx, sy = ax + (bx - ax) * 0.16, ay + (by - ay) * 0.16
        ex, ey = ax + (bx - ax) * 0.74, ay + (by - ay) * 0.74
        mx, my = (sx + ex) / 2, (sy + ey) / 2
        cx, cy = mx + (mx - 150) * 0.12, my + (my - 204) * 0.12
        arrows.append(ribbon([((sx, sy), (cx, cy), (cx, cy), (ex, ey))], 18, 18))
        L = math.hypot(bx - ax, by - ay)
        ux, uy = (bx - ax) / L, (by - ay) / L
        tip = (ex + ux * 26, ey + uy * 26)
        arrows.append(Shp([(ex - uy * 20, ey + ux * 20), tip, (ex + uy * 20, ey - ux * 20)]))
    sc.layer(arrows, LIME, lit=True)
    rng = random.Random(41)
    pile = [Shp([(x + 4 * math.cos(a), y + 3 * math.sin(a)) for a in (0, 2.2, 4.1)]) for x, y in
            ((rng.uniform(116, 184), rng.uniform(242, 256)) for _ in range(26))]
    body, gear, bd, gd = soldier_parts()
    sc.layer(body + gear, LIME, tf=tf_at(0.4, 150, 246))
    sc.layer(pile + [blob([(112, 258), (150, 238), (188, 258)], t=0.6)], LIME)


def molding(sc):
    """성형 (특수 2): 열린 금형 사이로 녹은 플라스틱이 흘러들어 새 형태가 굳어 간다."""
    sc.layer([rrect(30, 156, 78, 176, 6), rrect(192, 156, 78, 176, 6)], ORANGE,
             details=['M88 180 Q66 214 88 250 Q70 280 88 312', 'M212 180 Q234 214 212 250 Q230 280 212 312', 'M30 200 H60 M240 200 H270'])
    sc.layer([rrect(124, 22, 52, 60, 6), parse('M130 80 H170 L158 114 H142 Z')], ORANGE,
             details=['M124 38 H176 M124 54 H176 M124 70 H176'])
    body, gear, bd, gd = soldier_parts()
    sc.layer(body, ORANGE, tf=tf_at(0.62, 150, 330), lit=True)
    sc.layer([capsule(150, 118, 150, 160, 4), ell(150, 334, 30, 5)], ORANGE, lit=True)


def coating(sc):
    """코팅 (특수 1): 금 간 병정을 투명한 막이 감싼다. 위에서 코팅액이 떨어진다."""
    body, gear, bd, gd = soldier_parts()
    sc.layer(body + gear, BLUE, details=bd + gd, tf=tf_at(0.8, 150, 330))
    sc.layer([Shp([(150, 196), (142, 214), (154, 224), (140, 248), (136, 246), (150, 224), (138, 214), (146, 196)])], BLUE, lit=True,
             tf=None)
    sc.layer([blob([(150, 76), (196, 96), (214, 170), (216, 260), (200, 330), (150, 344), (100, 330), (84, 260), (86, 170), (104, 96)], t=0.8)],
             CLEAR, clear=True, details=['M98 150 Q92 210 98 270'])
    sc.layer([rrect(126, 16, 48, 24, 6), parse('M136 40 H164 L155 56 H145 Z')], BLUE, details=['M126 28 H174'])
    sc.layer([blob([(150, 60), (158, 72), (150, 80), (142, 72)], t=0.8)], CLEAR, clear=True)
    sc.layer([blob([(204, 330), (210, 346), (204, 352), (198, 346)], t=0.8), blob([(104, 336), (108, 348), (104, 352), (100, 348)], t=0.8)],
             CLEAR, clear=True)


# ---- 초상 (지휘관) ----
# 판 위 장부와 결투 무대의 둥근 초상. 화면이 (150,170) 중심, 반지름 약 120의 원으로 자른다. 얼굴은 y 120~200.

def hero_plastic(sc):
    """주형사 몰리: 금형을 깎는 떠돌이 기술자. 이마에 올린 고글(투명 부품), 삐친 머리, 한쪽 눈을 찡긋하는 넉살, 어깨에 매단 런너 부품 장식."""
    # 몸과 작업복
    sc.layer([blob([(84, 238), (216, 238), (246, 290), (252, 384), (48, 384), (54, 290)], t=0.6),
              Shp([(118, 226), (150, 262), (182, 226), (196, 244), (150, 292), (104, 244)])], TEAL,
             details=['M150 292 V380', 'M90 300 L120 330 M210 300 L180 330', 'M70 352 H118 M182 352 H230'])
    sc.layer([capsule(150, 196, 150, 226, 13)], TEAL)
    # 머리, 귀, 머리칼
    sc.layer([ell(150, 164, 33, 38), ell(116, 168, 8, 11), ell(184, 168, 8, 11)], TEAL,
             details=['M134 160 q6 -5 12 0', 'M156 162 h12', 'M150 166 l-3 10 h6', 'M138 186 q12 8 24 -4'])
    sc.layer([blob([(112, 150), (114, 118), (132, 98), (158, 94), (182, 104), (192, 126), (190, 152), (178, 136), (164, 128), (148, 130), (130, 138)], t=0.7),
              blob([(132, 102), (140, 76), (154, 98)], t=0.6), blob([(154, 96), (172, 74), (176, 102)], t=0.6), blob([(174, 104), (198, 92), (188, 116)], t=0.6)], TEAL,
             details=['M130 112 Q146 104 160 112', 'M150 104 Q168 108 178 122'])
    # 이마에 올린 고글
    sc.layer([band(108, 128, 192, 128, 7)], TEAL, lit=True)
    sc.layer([ell(132, 126, 15, 12), ell(168, 126, 15, 12)], TEAL, clear=True)
    sc.layer([ell(132, 126, 9, 7), ell(168, 126, 9, 7)], TEAL, lit=True)
    # 어깨의 런너 부품 장식: 별, 톱니, 작은 병정 머리
    sc.layer([star(222, 262, 14), star(78, 266, 13, inner=0.7, n=8), capsule(200, 292, 214, 322, 4.5),
              blob([(196, 280), (208, 278), (212, 290), (204, 296), (194, 290)], t=0.5)], TEAL, lit=True)


def hero_pip(sc):
    """장난감 공장장 핍: 엉뚱하고 쉴 새 없는 공장장. 똑같은 장난감을 끝없이 찍어낸다.
    톱니 배지를 단 프로펠러 모자, 얼굴 안의 은색 초승달 웃음(크게 하면 마스크·턱끈처럼 보인다), 치켜 올린 눈썹과 동그랗게 뜬 눈(각인선), 큰 단추의 코트.
    어깨에 멍에처럼 걸친 런너에 똑같은 병정 넷이 아직 매달려 있다(대량생산, soldier_parts를 줄여 다시 쓴다).
    사출 색은 찍어내기·물량 계열 red. 몰리(teal, 위로 삐친 머리, 이마의 고글, 찡긋, 작업복의 은색 장식)와 갈리게."""
    # 몸: 넓은 옷깃의 공장장 코트
    sc.layer([blob([(84, 226), (216, 226), (248, 282), (254, 384), (46, 384), (52, 282)], t=0.6)], RED,
             details=['M150 252 V384', 'M66 330 H110 M190 330 H234'])
    sc.layer([Shp([(114, 218), (150, 258), (186, 218), (204, 240), (150, 304), (96, 240)])], RED,
             details=['M116 232 L150 270 L184 232'])
    sc.layer([capsule(150, 200, 150, 222, 14)], RED)
    sc.layer([ell(150, 316, 8, 8), ell(150, 348, 8, 8)], RED)
    # 어깨에 멍에처럼 걸친 런너와 매달린 똑같은 병정 넷
    body, gear, bd, gd = soldier_parts()
    sc.layer([capsule(42, 226, 258, 226, 4.5)], RED)
    for cx in (60, 94, 206, 240):
        sc.layer(body, RED, tf=tf_at(0.15, cx, 218))
        sc.layer([capsule(cx, 218, cx, 226, 2)], RED)
    # 머리, 귀: 몰리와 같은 크기로 (2026-12-04 만든 사람: 얼굴을 조금 더 크게)
    sc.layer([ell(150, 166, 36, 40), ell(113, 170, 8, 11), ell(187, 170, 8, 11)], RED,
             details=['M126 148 q10 -10 20 -2', 'M154 146 q10 -8 20 2', ell(135, 160, 5.5, 5.5), ell(165, 160, 5.5, 5.5), 'M150 166 l-3 10 h7'])
    # 활짝 벌린 웃음 (은색 부품)
    sc.layer([blob([(124, 176), (137, 183), (150, 185), (163, 183), (176, 176), (170, 189), (150, 198), (130, 189)], t=0.5)], RED, lit=True,
             details=['M132 187 Q150 193 168 187'])
    # 프로펠러 모자: 둥근 모자, 띠, 톱니 배지, 꼭지와 프로펠러 (프로펠러 크기는 그대로)
    sc.layer([parse('M112 134 C112 86 188 86 188 134 Z')], RED, details=['M150 96 V130', 'M124 112 Q150 100 176 112'])
    sc.layer([rrect(108, 128, 84, 12, 6)], RED)
    sc.layer([star(150, 116, 11, inner=0.7, n=8), capsule(150, 96, 150, 78, 2.6),
              blob([(150, 76), (118, 68), (112, 76), (150, 80)], t=0.4), blob([(150, 76), (182, 84), (188, 76), (150, 72)], t=0.4)], RED, lit=True)


# ── 시즌 1 '별이 지는 밤' (2026-12-31) ─────────────────────

def star_balloon(sc):
    """별 풍선 (1코스트, 성장): 별 모양으로 부푼 풍선 인형. 눈만 빛나고, 매듭 아래로 끈이 늘어진다. 턴마다 조금씩 부푼다.
    둘레의 작은 별 셋은 같은 틀에서 찍힌 부품(다음에 부풀 크기)."""
    body = blob(star(150, 178, 96, inner=0.56).pts, t=0.5)
    sc.layer([body, ell(150, 244, 7, 6), blob([(143, 250), (157, 250), (150, 262)], t=0.3),
              capsule(150, 262, 140, 300, 2.6), capsule(140, 300, 158, 336, 2.6), capsule(158, 336, 148, 366, 2.6)],
             CYAN, details=['M150 92 V120', 'M62 152 L92 162', 'M238 152 L208 162', 'M96 256 L112 232', 'M204 256 L188 232',
                            'M136 204 Q150 216 164 204'])
    sc.layer([ell(132, 178, 7.5, 9.5), ell(168, 178, 7.5, 9.5), capsule(104, 150, 118, 136, 4), ell(98, 160, 3, 3)], CYAN, lit=True)
    sc.layer([star(58, 92, 17, inner=0.5), star(244, 104, 12, inner=0.5), star(240, 290, 14, inner=0.5), star(66, 300, 9, inner=0.5)], CYAN)


def chondrule_doll(sc):
    """콘드룰 인형 (3코스트): 자른 운석을 두 팔로 끌어안은 인형. 운석의 자른 면에 둥근 알갱이(콘드룰, 은색)가 박혀 있고, 발치에 알갱이가 흩어진다.
    효과(놓을 때 이 땅의 잔해 +1): 흩어진 알갱이가 잔해.
    만든 사람 (2026-12-31)의 말을 따라 네 번 그렸다: ① 알갱이를 눈사람처럼 이은 인형 '너무 못생겼다' ② 큰 운석을 안은 인형(후보 나)을 고르며
    '목이 너무 떠 있어서 공포스럽다, 너무 뚱뚱해 보인다' ③ 목·어깨·몸통을 잇고 운석을 줄였더니 '너무 홀쭉하고 특색이 없어졌다, 아까와의 중간으로'
    ④ 지금: 운석은 어깨보다 조금 넓게 품에 가득, 그 위로 목과 어깨가 보이고, 넓은 치마로 몸에 부피를 준다."""
    tf = (1.1, -15.0, -21.0)
    # 다리와 신
    sc.layer([capsule(136, 288, 134, 326, 8), blob([(118, 326), (144, 326), (146, 341), (114, 341)], t=0.4),
              capsule(164, 288, 166, 326, 8), blob([(156, 326), (182, 326), (186, 341), (154, 341)], t=0.4)], ORANGE, tf=tf)
    # 넓은 주름치마
    sc.layer([blob([(116, 224), (184, 224), (206, 292), (94, 292)], t=0.35)], ORANGE, tf=tf,
             details=['M150 250 V288', 'M132 250 L118 288', 'M168 250 L182 288'])
    # 목, 어깨, 몸통
    sc.layer([rrect(142, 128, 16, 16, 3), blob([(106, 148), (194, 148), (186, 228), (114, 228)], t=0.4)], ORANGE, tf=tf)
    # 머리와 단발머리
    sc.layer([ell(150, 102, 29, 29)], ORANGE, tf=tf, details=['M143 117 Q150 122 157 117'])
    sc.layer([blob([(116, 116), (118, 82), (150, 66), (182, 82), (184, 116), (176, 92), (150, 84), (124, 92)], t=0.7)], ORANGE, tf=tf)
    # 품에 가득 안은 자른 운석 (어깨보다 조금 넓게)
    sc.layer([blob([(102, 198), (120, 168), (180, 166), (200, 196), (198, 228), (176, 248), (124, 248), (102, 228)], t=0.7)], ORANGE, tf=tf)
    # 운석을 감싼 두 팔
    sc.layer([capsule(110, 156, 95, 202, 8), capsule(95, 202, 112, 236, 7.5), ell(119, 240, 7.5, 7.5),
              capsule(190, 156, 205, 202, 8), capsule(205, 202, 188, 236, 7.5), ell(181, 240, 7.5, 7.5)], ORANGE, tf=tf)
    # 자른 면의 알갱이와 눈 (은색), 발치에 흩어진 알갱이
    sc.layer([ell(128, 198, 9, 9), ell(153, 186, 7, 7), ell(176, 204, 9.5, 9.5), ell(147, 218, 8, 8), ell(167, 230, 6, 6), ell(124, 224, 5.5, 5.5),
              ell(140, 102, 5, 6), ell(160, 102, 5, 6)], ORANGE, lit=True, tf=tf)
    sc.layer([ell(78, 334, 6.5, 6.5), ell(226, 332, 5.5, 5.5), ell(94, 344, 4, 4), ell(212, 344, 4, 4)], ORANGE, lit=True, tf=tf)


def chondrule_doll_a(sc):
    """콘드룰 인형 후보 가 (만든 사람이 나를 골랐다, 2026-12-31): 구체관절 인형. 어깨·팔꿈치·무릎의 둥근 관절 구슬이 은색 알갱이(콘드룰)다. 단발머리에 주름치마, 발치에 구슬이 흩어진다.
    효과(놓일 때 이 땅에 잔해 +1): 흩어진 구슬이 잔해. (2026-12-31 만든 사람: 알갱이를 눈사람처럼 이어 붙인 첫 그림은 '너무 못생겼다' → 다시 그림)"""
    # 처음 그린 크기가 작아 가운데(150, 212)를 붙들고 1.15배 키운다
    tf = (1.15, -22.5, -31.8)
    # 다리
    sc.layer([capsule(140, 262, 138, 290, 7), capsule(138, 304, 136, 332, 6), blob([(124, 334), (144, 334), (146, 346), (120, 346)], t=0.4),
              capsule(162, 262, 164, 290, 7), capsule(164, 304, 166, 332, 6), blob([(158, 334), (178, 334), (182, 346), (156, 346)], t=0.4)], ORANGE, tf=tf)
    # 팔 (왼팔은 내리고 오른팔은 조금 든다)
    sc.layer([capsule(120, 162, 108, 188, 6), capsule(105, 200, 98, 224, 5), ell(96, 232, 6.5, 6.5),
              capsule(180, 162, 194, 184, 6), capsule(198, 180, 212, 158, 5), ell(215, 151, 6.5, 6.5)], ORANGE, tf=tf)
    # 몸통과 주름치마
    sc.layer([rrect(144, 138, 12, 12, 3), blob([(128, 150), (172, 150), (166, 198), (134, 198)], t=0.4)], ORANGE, tf=tf,
             details=['M138 166 L150 176 L162 166'])
    sc.layer([blob([(132, 196), (168, 196), (194, 262), (106, 262)], t=0.35)], ORANGE, tf=tf,
             details=['M150 202 V258', 'M140 202 L126 258', 'M160 202 L174 258'])
    # 머리와 단발머리
    sc.layer([ell(150, 114, 25, 27)], ORANGE, tf=tf, details=['M144 128 Q150 132 156 128'])
    sc.layer([blob([(120, 126), (122, 96), (150, 80), (178, 96), (180, 126), (172, 104), (150, 96), (128, 104)], t=0.7)], ORANGE, tf=tf)
    # 관절 구슬과 눈 (은색), 발치에 흩어진 구슬
    sc.layer([ell(122, 156, 8, 8), ell(178, 156, 8, 8), ell(106, 194, 6.5, 6.5), ell(196, 188, 6.5, 6.5),
              ell(139, 297, 7, 7), ell(163, 297, 7, 7), ell(142, 114, 4, 5), ell(158, 114, 4, 5)], ORANGE, tf=tf, lit=True)
    sc.layer([ell(84, 340, 7, 7), ell(224, 338, 6, 6), ell(102, 348, 4.5, 4.5), ell(206, 348, 4, 4), ell(66, 346, 4, 4)], ORANGE, tf=tf, lit=True)


def meteor_dino(sc):
    """이리듐 공룡 (4코스트, 괴수): 옆에서 본 두 발 공룡 모형. 머리·아래턱·목·몸통·꼬리·다리가 저마다 부품이다. 왼쪽 위에서 운석 하나가 떨어진다.
    효과(턴마다 30%로 운석이 이 칸에 떨어진다): 공룡은 운석을 부른다."""
    sc.layer([blob([(118, 198), (72, 184), (36, 154), (30, 166), (70, 210), (114, 226)], t=0.6)], ORANGE,
             details=['M52 172 L60 184', 'M78 190 L82 204'])
    sc.layer([capsule(134, 228, 124, 272, 9), capsule(124, 272, 118, 304, 7), blob([(104, 302), (138, 302), (142, 318), (102, 318)], t=0.4)], ORANGE)
    sc.layer([blob([(108, 192), (150, 166), (198, 170), (216, 196), (202, 228), (150, 238), (110, 224)], t=0.8)], ORANGE,
             details=['M128 198 Q160 186 198 198'])
    sc.layer([blob([(196, 178), (212, 142), (230, 126), (242, 144), (228, 170), (216, 198)], t=0.6)], ORANGE)
    sc.layer([blob([(222, 110), (262, 102), (282, 114), (278, 128), (236, 134), (220, 128)], t=0.5)], ORANGE)
    sc.layer([blob([(232, 138), (274, 134), (270, 148), (236, 152)], t=0.4)], ORANGE,
             details=['M240 138 L244 144 L248 138 L252 144 L256 138 L260 144 L264 138'])
    sc.layer([blob([(150, 214), (186, 212), (192, 256), (170, 270), (148, 252)], t=0.6), capsule(172, 264, 162, 304, 8),
              blob([(150, 302), (188, 302), (192, 318), (148, 318)], t=0.4)], ORANGE, details=['M158 228 Q170 238 184 228'])
    sc.layer([capsule(206, 206, 222, 222, 4.5), ell(225, 225, 4.5, 4.5)], ORANGE)
    # 등줄기의 은색 돌기 (이리듐: 공룡을 끝낸 운석이 남긴 금속), 눈, 운석
    sc.layer([blob([(124, 184), (134, 164), (144, 176)], t=0.3), blob([(148, 172), (160, 150), (172, 166)], t=0.3), blob([(176, 166), (188, 148), (198, 166)], t=0.3),
              blob([(92, 186), (98, 172), (108, 186)], t=0.3)], ORANGE, lit=True)
    sc.layer([ell(246, 114, 3.6, 3.6), blob([(88, 78), (106, 80), (110, 96), (96, 104), (82, 94)], t=0.5)], ORANGE, lit=True)
    sc.layer([capsule(52, 40, 86, 84, 3), capsule(66, 36, 96, 76, 2.4), capsule(44, 56, 80, 96, 2.4)], ORANGE)


def planetarium(sc):
    """플라네타륨 (건축, 잔해: 매 턴 이 땅의 잔해 하나를 써서 코스트 +1): 앞을 잘라 속을 본 둥근 지붕 건물. 벽과 지붕 껍데기는 여덟 조각으로 나뉜 부품이고,
    안에는 아령 모양 별 투영기가 비스듬히 서 있다. 양옆에 뒤로 젖힌 객석. 둥근 천장에 비친 별은 쓰레기섬의 소용돌이와 같은 은색 잔해 조각이다
    (잔해를 태워 별을 띄운다). 비닐하우스(투명 덮개와 가는 살)와 갈리게 두꺼운 불투명 껍데기와 어두운 속."""
    rng = random.Random(61)
    cx, cy, R, r, fl = 150, 214, 122, 106, 292

    def arc(rad, a0, a1, n=10):
        return [(cx + rad * math.cos(math.radians(a0 + (a1 - a0) * k / n)), cy + rad * math.sin(math.radians(a0 + (a1 - a0) * k / n)))
                for k in range(n + 1)]

    def arc_d(rad, a0, a1):
        return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in arc(rad, a0, a1))

    # 속 (어두운 스크린): 둥근 천장과 객석 칸
    sc.layer([Shp(arc(r + 3, 180, 360, 30) + [(cx + r + 3, fl), (cx - r - 3, fl)])], ORANGE, dim=0.5)
    # 껍데기: 지붕 여섯 조각, 벽 둘, 꼭대기 마개
    shell = [Shp(arc(R, 180 + 30 * k + 0.6, 210 + 30 * k - 0.6) + arc(r, 210 + 30 * k - 0.6, 180 + 30 * k + 0.6)) for k in range(6)]
    shell += [Shp([(cx - R, cy + 3), (cx - r, cy + 3), (cx - r, fl - 2), (cx - R, fl - 2)]),
              Shp([(cx + r, cy + 3), (cx + R, cy + 3), (cx + R, fl - 2), (cx + r, fl - 2)])]
    sc.layer(shell, ORANGE, details=[arc_d(R - 6, 180 + 30 * k + 3, 210 + 30 * k - 3) for k in range(6)]
             + [f'M{cx - R + 6} {cy + 8} V{fl - 8}', f'M{cx + R - 6} {cy + 8} V{fl - 8}'])
    sc.layer([rrect(138, 82, 24, 9, 4)], ORANGE)
    # 바닥과 기단
    sc.layer([rrect(20, fl, 260, 15, 6), rrect(34, fl + 17, 232, 11, 5)], ORANGE, details=[f'M40 {fl + 8} H118 M182 {fl + 8} H260'])

    # 뒤로 젖힌 객석 (옆에서 본 의자, 가운데를 향한다)
    def seat(x, s):
        return Shp([(x + s * dx, fl + dy) for dx, dy in ((-13, -30), (-7, -31), (1, -13), (13, -13), (13, -7), (5, -7), (5, -1), (-3, -1), (-3, -7), (-6, -9))])
    sc.layer([seat(x, 1) for x in (64, 88)] + [seat(x, -1) for x in (236, 212)], ORANGE)

    # 별 투영기: 두 다리 받침, 비스듬한 아령 (별 공 둘, 허리, 가운데 마디)
    px, py, tilt, half, br = 150, 216, math.radians(-36), 38, 21
    ux, uy = math.cos(tilt), math.sin(tilt)
    A = (px + half * ux, py + half * uy)
    B = (px - half * ux, py - half * uy)
    sc.layer([capsule(146, 220, 130, fl - 8, 3.6), capsule(154, 220, 170, fl - 8, 3.6), band(137, 262, 163, 262, 5),
              rrect(118, fl - 10, 64, 9, 4)], ORANGE)
    sc.layer([band(B[0], B[1], A[0], A[1], 11)], ORANGE)
    stubs = []
    for (bx, by), out in ((A, tilt), (B, tilt + math.pi)):
        for da in (-80, -40, 0, 40, 80):
            t = out + math.radians(da)
            stubs.append(capsule(bx + (br - 1) * math.cos(t), by + (br - 1) * math.sin(t), bx + (br + 4.5) * math.cos(t), by + (br + 4.5) * math.sin(t), 2.5))
    sc.layer(stubs, ORANGE)
    sc.layer([ell(A[0], A[1], br, br), ell(B[0], B[1], br, br)], ORANGE,
             details=[ell(A[0] + 7, A[1] - 6, 3.4, 3.4), ell(A[0] - 7, A[1] + 2, 2.8, 2.8), ell(A[0] + 4, A[1] + 9, 2.6, 2.6),
                      ell(B[0] - 7, B[1] + 6, 3.4, 3.4), ell(B[0] + 7, B[1] - 2, 2.8, 2.8), ell(B[0] - 4, B[1] - 9, 2.6, 2.6)])
    sc.layer([band(px - 10 * ux, py - 10 * uy, px + 10 * ux, py + 10 * uy, 21)], ORANGE,
             details=[f'M{px - 9 * uy:.1f} {py + 9 * ux:.1f} L{px + 9 * uy:.1f} {py - 9 * ux:.1f}'])

    # 투영하는 빛 (투명 부품): 위쪽 별 공의 렌즈 하나에서 천장으로
    t = tilt + math.radians(-40)
    tip = (A[0] + (br + 5) * math.cos(t), A[1] + (br + 5) * math.sin(t))
    sc.layer([Shp([(tip[0] + 2.5 * math.sin(t), tip[1] - 2.5 * math.cos(t))] + arc(r - 5, 282, 312, 6)
                  + [(tip[0] - 2.5 * math.sin(t), tip[1] + 2.5 * math.cos(t))])], CLEAR, clear=True)

    # 천장에 비친 별: 잔해 조각 (은색). 천장 가까이 동심원을 따라 흩어진다
    shards = []
    for rad, a0, a1, m in ((78, 196, 344, 7), (94, 186, 354, 12)):
        for k in range(m):
            t = math.radians(a0 + (a1 - a0) * (k + rng.uniform(0.25, 0.75)) / m)
            x, y = cx + (rad + rng.uniform(-3, 3)) * math.cos(t), cy + (rad + rng.uniform(-3, 3)) * math.sin(t)
            if min(math.hypot(x - A[0], y - A[1]), math.hypot(x - B[0], y - B[1])) < br + 14:
                continue
            sz, a_ = rng.uniform(1.6, 2.8), rng.uniform(0, 6.3)
            shards.append(Shp([(x + sz * math.cos(a_ + 2.1 * j), y + sz * math.sin(a_ + 2.1 * j)) for j in range(3)]))
    sc.layer(shards, ORANGE, lit=True)
    sc.layer([star(98, 158, 12, inner=0.34, n=4), star(226, 178, 9, inner=0.34, n=4), star(146, 134, 7.5, inner=0.34, n=4),
              star(68, 226, 7, inner=0.34, n=4), star(196, 138, 6, inner=0.34, n=4), star(232, 236, 5, inner=0.34, n=4)], ORANGE, lit=True)
    # 받침 곁의 잔해 (땔감)
    sc.layer([Shp([(x + sz * math.cos(a_ + 2.1 * j), fl - 2 - h - sz * 0.5 + sz * math.sin(a_ + 2.1 * j)) for j in range(3)])
              for x, h, sz, a_ in ((131, 0, 4.2, 0.4), (142, 0, 3.6, 2.0), (153, 0, 4.4, 1.1), (164, 0, 3.4, 3.0), (172, 0, 3.0, 5.0),
                                   (137, 6, 3.4, 4.1), (148, 7, 3.8, 0.9), (159, 6, 3.2, 2.6))], ORANGE, lit=True)


CARDS = {
    'vinyl_doll': (vinyl_doll, 11, '#141022', 'lime'),
    # 사출 공장이 찍어낸 비용 0 아크릴 인형 (2026-12-18 만든 사람: 일러는 같고 색만 달리, 재미 요소로). 청록 (빨강 시안에서 만든 사람이 고름)
    'vinyl_doll_free': (vinyl_doll, 11, '#141022', 'teal'),
    'block_soldier': (block_soldier, 12, '#141022', 'red'),
    'pet_bottle_archer': (pet_bottle_archer, 13, '#0c1420', 'blue'),
    'mannequin_knight': (mannequin_knight, 14, '#141022', 'violet'),
    'balloon_giant': (balloon_giant, 15, '#0c1420', 'blue'),
    'vinyl_crows': (vinyl_crows, 16, '#141022', 'amber'),
    'polymer_chimera': (polymer_chimera, 17, '#130f1e', 'violet'),
    'chimera_spawn': (chimera_spawn, 19, '#130f1e', 'violet'),
    'plastic_leviathan': (plastic_leviathan, 18, '#0c1420', 'amber'),
    'vinyl_greenhouse': (vinyl_greenhouse, 21, '#0c1420', 'lime'),
    'injection_factory': (injection_factory, 22, '#141022', 'red'),
    'garbage_mountain': (landfill, 23, '#141022', 'amber'),
    'garbage_island': (garbage_island, 24, '#0c1420', 'amber'),
    'wrapping': (wrapping, 31, '#130f1e', 'pink'),
    'sorting': (sorting, 32, '#0c1420', 'blue'),
    'mass_production': (mass_production, 33, '#130f1e', 'red'),
    'microplastic': (microplastic, 34, '#130f1e', 'amber'),
    'return_goods': (return_goods, 35, '#141022', 'pink'),
    'recycling': (recycling, 41, '#0c1420', 'lime'),
    'molding': (molding, 42, '#141022', 'violet'),
    'coating': (coating, 43, '#0c1420', 'pink'),
    'hero_plastic': (hero_plastic, 91, '#0c1420', 'teal'),
    'hero_pip': (hero_pip, 92, '#141022', 'red'),
    # 시즌 1: 유닛 5x, 건축 6x, 전술 7x, 강화 8x. 성장 계열은 예비 색이던 청록
    'star_balloon': (star_balloon, 51, '#0c1420', 'teal'),
    'chondrule_doll': (chondrule_doll, 52, '#141022', 'amber'),
    # 2026-12-31 만든 사람: 잔해가 쌓이는 효과를 없앴다 → 계열이 잔해(호박)에서 그 밖 · 직접 공격(파랑)으로
    'meteor_dino': (meteor_dino, 53, '#0c1420', 'blue'),
}

# 보관한 그림 (2026-12-31 밤 만든 사람: 시즌 1에서 뺀 카드의 그림을 나중에 다시 쓸 수 있게 둔다).
# 게임에는 들어가지 않는다: `python3 <이 파일> assets/shelf/season-1 shelf`로만 그린다. 다시 쓸 때는 CARDS로 옮긴다
SHELF = {
    'planetarium': (planetarium, 61, '#0c1420', 'amber'),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    cards = SHELF if 'shelf' in sys.argv[2:] else CARDS
    rest = [a for a in sys.argv[2:] if a != 'shelf']
    style = rest[0] if rest else 'kit'
    render = {'acrylic': render_acrylic, 'resin': render_resin, 'film': render_film, 'pellet': render_pellet,
              'hexresin': render_hexresin, 'kit': render_kit}[style]
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, bg, resin) in cards.items():
        sc = Scene(bg, resin)
        fn(sc)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(render(cid, seed, sc))
    print(f'{len(cards)}장 생성 ({style}) → {out}')


if __name__ == '__main__':
    main()
