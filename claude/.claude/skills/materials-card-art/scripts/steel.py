#!/usr/bin/env python3
"""강철 세력 카드 그림 생성기 (시안).

두 기법을 같은 주제(카드별 판 목록)로 그린다. 유리·실리콘·플라스틱처럼 어두운 바탕에서 빛이 주인공이다.

A. a (판금 부조): 주제가 두드려 솟은 강판 부조다.
   - 틀: 리벳을 줄지어 박은 강판 테두리. 창은 한 단 들어가 있다.
   - 배경: 결이 난 어두운 강판. 시드로 정한 판 이음매와 그 위의 리벳 줄.
   - 선: 리벳 줄, 용접 비드, 눌러 찍은 홈(위 왼쪽 벽은 그늘, 아래 오른쪽 벽은 빛).
   - 빛: 위 왼쪽에서 비스듬히 드는 빛. 판마다 모서리 밝은 면·어두운 면, 아래 오른쪽으로 떨어지는 그림자, 헤어라인 결.
   - 색: 차가운 회청색 강철. 서명 색은 담금질 색(밀짚 → 청동 → 보라 → 파랑)으로, 날·심장 같은 곳에만 쓴다.
B. b (달군 쇠): 쇠가 열로 스스로 빛난다.
   - 틀: 두드린 검은 쇠 테두리, 안쪽 가장자리에 희미한 불씨.
   - 배경: 거의 검은 대장간 어둠, 붉은 열기, 튀는 불티, 떠다니는 쇠 비늘(스케일).
   - 선: 판의 가장자리가 먼저 식어 검붉어진다. 이음매와 홈은 식은 선.
   - 빛: 카드마다 열의 중심(들)이 있고, 거기서 멀어질수록 흰빛 → 노랑 → 주황 → 검붉음 → 검은 쇠. 겉면에는 검은 쇠 비늘.
   - 색: 백열 · 노랑 · 주황 · 진홍 · 검은 쇠.

주제(카드별 모양)는 두 기법이 함께 쓴다. 판 하나 = 따로 두드린 강판 하나.
사용: python3 steel.py <출력 폴더> [a|b]
"""
import math
import os
import random
import re
import sys

W, H = 300, 400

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



def P(pts):
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)


def box_of(shapes, pad=2):
    xs = [x for s in shapes for x, _ in s.pts]
    ys = [y for s in shapes for _, y in s.pts]
    return min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad


def rivet_row(x0, y0, x1, y1, step):
    n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
    return [(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(n + 1)]


# ---- 장면: 주제를 판(layer) 목록으로 ----

STEEL_L, STEEL, STEEL_D, IRON = '#9aa3ae', '#7b8490', '#5b636e', '#454b54'


class Scene:
    def __init__(self, tint, fields):
        self.tint = tint        # A: 배경 강판 (밝은 쪽, 어두운 쪽)
        self.fields = fields    # B: 열의 중심들 [(cx, cy, 반지름)]
        self.layers = []
        self.water = None       # 담금질 물 높이
        self.steam = []         # 김 (x, y, 크기)

    def layer(self, shapes, tone=STEEL, details=(), dw=1.4, rivets=(), welds=(), temper=False, field=0, heat=1.0, tf=None):
        """temper = 담금질 색으로 칠한다(A). field·heat = 어느 열의 중심에서 얼마나 달궈졌나(B)."""
        self.layers.append(dict(shapes=[s if isinstance(s, Shp) else (Shp(s) if isinstance(s, list) else parse(s)) for s in shapes], tone=tone,
                                details=list(details), dw=dw, rivets=list(rivets), welds=list(welds),
                                temper=temper, field=field, heat=heat, tf=tf))


def tfa(l):
    if not l['tf']:
        return ''
    k, dx, dy = l['tf']
    return f' transform="translate({dx:.2f} {dy:.2f}) scale({k})"'


def paths(shapes, attrs):
    return ''.join(f'<path d="{d}" {attrs}/>' for d in shapes)


def lines(ds, attrs):
    return f'<g fill="none" stroke-linecap="round" stroke-linejoin="round" {attrs}>' + ''.join(f'<path d="{d}"/>' for d in ds) + '</g>'


MASK = 'maskUnits="userSpaceOnUse" x="-100" y="-100" width="500" height="600"'
BIG = '<rect x="-100" y="-100" width="500" height="600"'


# ---- A. 판금 부조 ----

TEMPER = [(0, '#f0e3b2'), (0.16, '#d9b257'), (0.34, '#b9793a'), (0.52, '#8e4b8c'), (0.7, '#4c62c2'), (0.86, '#5f8fd6'), (1, '#9bb8e0')]


def render_a(cid, seed, sc):
    rnd = random.Random(seed)
    bl, bd = sc.tint
    win = rrect(18, 18, 264, 364, 5)
    grain = []
    for _ in range(80):
        x, y, L = rnd.uniform(-30, 160), rnd.uniform(0, 48), rnd.uniform(20, 130)
        grain.append(f'<path d="M{x:.1f} {y:.1f} h{L:.1f}" stroke="{"#fff" if rnd.random() < 0.5 else "#000"}" '
                     f'stroke-opacity="{rnd.uniform(0.03, 0.1):.3f}" stroke-width="{rnd.uniform(0.4, 0.9):.2f}"/>')
    defs = [f'<filter id="{cid}-sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6"/></filter>',
            f'<filter id="{cid}-st" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>',
            f'<pattern id="{cid}-gr" width="160" height="48" patternUnits="userSpaceOnUse">{"".join(grain)}</pattern>',
            f'<linearGradient id="{cid}-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{bl}"/><stop offset="1" stop-color="{bd}"/></linearGradient>',
            f'<radialGradient id="{cid}-rake" cx="14%" cy="6%" r="95%"><stop offset="0" stop-color="#fff" stop-opacity="0.16"/>'
            f'<stop offset="0.55" stop-color="#fff" stop-opacity="0.03"/><stop offset="1" stop-color="#000" stop-opacity="0.3"/></radialGradient>',
            f'<radialGradient id="{cid}-rv" cx="34%" cy="30%" r="70%"><stop offset="0" stop-color="#eef2f6"/><stop offset="0.45" stop-color="#858e99"/>'
            f'<stop offset="1" stop-color="#2a2e35"/></radialGradient>',
            f'<linearGradient id="{cid}-tp" x1="0" y1="0" x2="0" y2="1">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in TEMPER) + '</linearGradient>',
            f'<linearGradient id="{cid}-tph" x1="0" y1="0" x2="1" y2="0">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in TEMPER) + '</linearGradient>',
            f'<clipPath id="{cid}-win"><path d="{win}"/></clipPath>']
    metal = {}

    def mg(tone):
        if tone not in metal:
            metal[tone] = f'{cid}-m{len(metal)}'
            defs.append(f'<linearGradient id="{metal[tone]}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{shade(tone, 0.45)}"/>'
                        f'<stop offset="0.45" stop-color="{tone}"/><stop offset="1" stop-color="{shade(tone, -0.5)}"/></linearGradient>')
        return metal[tone]

    def rivets(pts, r=2.7, op=1.0):
        return ''.join(f'<circle cx="{x + 1:.1f}" cy="{y + 1.3:.1f}" r="{r + 0.3:.1f}" fill="#000" fill-opacity="{0.5 * op:.2f}"/>'
                       f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="url(#{cid}-rv)" opacity="{op}"/>' for x, y in pts)

    # 배경: 결 난 강판 + 시드로 정한 판 이음매와 리벳 줄
    bg = [f'<rect width="{W}" height="{H}" fill="url(#{cid}-bg)"/><rect width="{W}" height="{H}" fill="url(#{cid}-gr)"/>']
    bg.append(f'<ellipse cx="150" cy="190" rx="130" ry="165" fill="#c8d2de" fill-opacity="0.09" filter="url(#{cid}-st)"/>')
    for _ in range(1):
        if rnd.random() < 0.5:
            y = rnd.uniform(70, 340)
            bg.append(f'<path d="M18 {y:.0f} H282" stroke="#07080a" stroke-opacity="0.7" stroke-width="1.6"/>'
                      f'<path d="M18 {y + 1.4:.0f} H282" stroke="#fff" stroke-opacity="0.08" stroke-width="1"/>')
            bg.append(rivets(rivet_row(28, y - 7, 272, y - 7, 20) + rivet_row(28, y + 8, 272, y + 8, 20), 1.6, 0.35))
        else:
            x = rnd.uniform(60, 240)
            bg.append(f'<path d="M{x:.0f} 18 V382" stroke="#07080a" stroke-opacity="0.7" stroke-width="1.6"/>'
                      f'<path d="M{x + 1.4:.0f} 18 V382" stroke="#fff" stroke-opacity="0.08" stroke-width="1"/>')
            bg.append(rivets(rivet_row(x - 7, 28, x - 7, 372, 20) + rivet_row(x + 8, 28, x + 8, 372, 20), 1.6, 0.35))

    body = []
    for k, l in enumerate(sc.layers):
        i = f'{cid}-L{k}'
        sh = l['shapes']
        defs.append(f'<mask id="{i}h" {MASK}>{paths(sh, "fill=\"#fff\"")}<g transform="translate(2.6 2.6)">{paths(sh, "fill=\"#000\"")}</g></mask>')
        defs.append(f'<mask id="{i}l" {MASK}>{paths(sh, "fill=\"#fff\"")}<g transform="translate(-2 -2)">{paths(sh, "fill=\"#000\"")}</g></mask>')
        defs.append(f'<clipPath id="{i}c">{paths(sh, "")}</clipPath>')
        fill = (f'url(#{cid}-tph)' if l['temper'] == 'h' else f'url(#{cid}-tp)') if l['temper'] else f'url(#{mg(l["tone"])})'
        s = (f'<g{tfa(l)}><g filter="url(#{cid}-sh)" opacity="0.75"><g transform="translate(4 5)">{paths(sh, "fill=\"#030405\"")}</g></g>'
             f'{paths(sh, f"fill=\"{fill}\"")}'
             f'<g clip-path="url(#{i}c)"><rect width="{W}" height="{H}" fill="url(#{cid}-gr)"/>'
             + (f'<rect width="{W}" height="{H}" fill="url(#{mg(l["tone"])})" opacity="0.28"/>' if l['temper'] else '') + '</g>'
             f'{BIG} fill="#f6f9fc" mask="url(#{i}h)" opacity="0.85"/>{BIG} fill="#050608" mask="url(#{i}l)" opacity="0.6"/>')
        if l['details']:
            s += lines(l['details'], f'stroke="#080a0d" stroke-opacity="0.7" stroke-width="{l["dw"]}"')
            s += f'<g transform="translate(0.9 0.9)">{lines(l["details"], f"stroke=\"#ffffff\" stroke-opacity=\"0.22\" stroke-width=\"{l["dw"] * 0.7:.2f}\"")}</g>'
        if l['welds']:
            s += lines(l['welds'], f'stroke="url(#{cid}-tph)" stroke-opacity="0.35" stroke-width="9"')
            s += lines(l['welds'], 'stroke="#16181c" stroke-width="4.4" stroke-opacity="0.85"')
            s += lines(l['welds'], 'stroke="#a49a8c" stroke-width="3" stroke-dasharray="1.3 1.3"')
        s += rivets(l['rivets'])
        body.append(s + '</g>')

    if sc.water:  # 담금질 물과 김
        wy = sc.water
        body.append(f'<rect x="0" y="{wy}" width="{W}" height="{H - wy}" fill="#0c1118" fill-opacity="0.86"/>'
                    f'<path d="M18 {wy} H282" stroke="#cfd8e3" stroke-opacity="0.5" stroke-width="1.2"/>'
                    + ''.join(f'<ellipse cx="150" cy="{wy + 3 + j * 4}" rx="{24 + j * 22}" ry="{2.5 + j * 1.6}" fill="none" stroke="#cfd8e3" '
                              f'stroke-opacity="{0.3 - j * 0.06:.2f}" stroke-width="0.9"/>' for j in range(4)))
        body.append(f'<g filter="url(#{cid}-st)">' + ''.join(
            f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 0.8:.1f}" fill="#e8eef5" fill-opacity="{0.1 + 0.18 * (1 - (wy - y) / 220):.2f}"/>'
            for x, y, r in sc.steam) + '</g>')

    frame_rivets = (rivet_row(9, 14, 9, 386, 24) + rivet_row(291, 14, 291, 386, 24) +
                    rivet_row(33, 9, 267, 9, 24) + rivet_row(33, 391, 267, 391, 24))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<g clip-path="url(#{cid}-win)">{"".join(bg)}{"".join(body)}<rect width="{W}" height="{H}" fill="url(#{cid}-rake)"/>'
            f'<g transform="translate(3 3)" filter="url(#{cid}-sh)"><path d="{win}" fill="none" stroke="#000" stroke-opacity="0.6" stroke-width="7"/></g></g>'
            f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="#2a2f37" fill-rule="evenodd"/>'
            f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="url(#{cid}-gr)" fill-rule="evenodd"/>'
            f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="url(#{cid}-rake)" fill-rule="evenodd"/>'
            f'<path d="M18 382 V23 Q18 18 23 18 H282" fill="none" stroke="#06070a" stroke-opacity="0.85" stroke-width="1.6"/>'
            f'<path d="M282 18 V377 Q282 382 277 382 H18" fill="none" stroke="#d9e0e8" stroke-opacity="0.35" stroke-width="1.2"/>'
            f'<rect x="0.6" y="0.6" width="298.8" height="398.8" fill="none" stroke="#c9d1db" stroke-opacity="0.18" stroke-width="1.2"/>'
            f'{rivets(frame_rivets, 2.3, 0.6)}</svg>\n')


# ---- B. 달군 쇠 ----

HEAT = [(0, '#fffbe6'), (0.14, '#fff0a6'), (0.3, '#ffc23a'), (0.48, '#ff7a1a'), (0.66, '#cf330c'), (0.82, '#5a1408'), (1, '#1a1310')]


def heat_color(u):
    u = max(0.0, min(1.0, u))
    for (o0, c0), (o1, c1) in zip(HEAT, HEAT[1:]):
        if u <= o1:
            return mix(c0, c1, (u - o0) / (o1 - o0))
    return HEAT[-1][1]


def render_b(cid, seed, sc):
    rnd = random.Random(seed)
    win = rrect(16, 16, 268, 368, 4)
    defs = [f'<filter id="{cid}-em" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="9"/></filter>',
            f'<filter id="{cid}-sm" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4"/></filter>',
            f'<filter id="{cid}-hz" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="32"/></filter>',
            f'<filter id="{cid}-st" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>',
            f'<filter id="{cid}-ham" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="{seed}"/>'
            f'<feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.4  0 0 0 0 0.35  0 0 0 0.22 -0.04"/>'
            f'<feComposite in2="SourceAlpha" operator="in"/></filter>',
            f'<clipPath id="{cid}-win"><path d="{win}"/></clipPath>']
    grads = {}

    def hg(field, heat):
        key = (field, round(heat, 2))
        if key not in grads:
            cx, cy, R = sc.fields[field]
            gid = f'{cid}-h{len(grads)}'
            grads[key] = gid
            stops = ''.join(f'<stop offset="{o}" stop-color="{heat_color(o + (1 - heat) * (1 - o) * 0.75)}"/>' for o in (0, 0.14, 0.3, 0.48, 0.66, 0.82, 1))
            defs.append(f'<radialGradient id="{gid}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{R}">{stops}</radialGradient>')
        return grads[key]

    hx, hy, hr = sc.fields[0]
    out = [f'<rect width="{W}" height="{H}" fill="#080605"/>',
           f'<ellipse cx="{hx}" cy="{hy}" rx="{hr * 0.9:.0f}" ry="{hr * 1.05:.0f}" fill="#ff4a10" fill-opacity="0.13" filter="url(#{cid}-hz)"/>']
    far = []
    for _ in range(34):  # 떠다니는 쇠 비늘
        x, y, r, a0, k = rnd.uniform(20, 280), rnd.uniform(20, 380), rnd.uniform(1.2, 3.4), rnd.uniform(0, 6.3), rnd.choice((3, 4, 5))
        pts = [(x + r * rnd.uniform(0.5, 1.2) * math.cos(a0 + 6.283 * j / k), y + r * rnd.uniform(0.5, 1.2) * math.sin(a0 + 6.283 * j / k)) for j in range(k)]
        far.append(f'<polygon points="{P(pts)}" fill="#2a1d18" fill-opacity="0.8" stroke="#ff7a1a" stroke-opacity="{rnd.uniform(0.1, 0.35):.2f}" stroke-width="0.5"/>')
    out.append(f'<g filter="url(#{cid}-sm)" opacity="0.8">{"".join(far)}</g>')
    # 열이 밖으로 번지는 빛
    out.append(f'<g filter="url(#{cid}-em)">' + ''.join(
        f'<g opacity="{0.55 * l["heat"]:.2f}"{tfa(l)}>{paths(l["shapes"], f"fill=\"{heat_color(0.42 + (1 - l["heat"]) * 0.4)}\"")}</g>'
        for l in sc.layers if l['heat'] > 0.35) + '</g>')
    for k, l in enumerate(sc.layers):
        i = f'{cid}-L{k}'
        sh = l['shapes']
        defs.append(f'<clipPath id="{i}c">{paths(sh, "")}</clipPath>')
        x0, y0, x1, y1 = box_of(sh, 0)
        flakes = []
        for _ in range(int((x1 - x0) * (y1 - y0) / 420)):
            x, y, r, a0, kk = rnd.uniform(x0, x1), rnd.uniform(y0, y1), rnd.uniform(1.0, 3.0), rnd.uniform(0, 6.3), rnd.choice((3, 4, 5))
            pts = [(x + r * rnd.uniform(0.5, 1.2) * math.cos(a0 + 6.283 * j / kk), y + r * rnd.uniform(0.5, 1.2) * math.sin(a0 + 6.283 * j / kk)) for j in range(kk)]
            flakes.append(f'<polygon points="{P(pts)}" fill="#120c0a" fill-opacity="{rnd.uniform(0.35, 0.8):.2f}"/>')
        s = (f'<g{tfa(l)}>{paths(sh, f"fill=\"url(#{hg(l["field"], l["heat"])})\"")}'
             f'<g clip-path="url(#{i}c)">{"".join(flakes)}'
             f'{paths(sh, "fill=\"none\" stroke=\"#5a1408\" stroke-opacity=\"0.45\" stroke-width=\"10\"")}'
             f'{paths(sh, "fill=\"none\" stroke=\"#140e0c\" stroke-opacity=\"0.85\" stroke-width=\"4.5\"")}</g>')
        if l['details']:
            s += lines(l['details'], f'stroke="#2a0b06" stroke-opacity="0.8" stroke-width="{l["dw"] + 0.4}"')
        if l['welds']:
            s += lines(l['welds'], 'stroke="#2a0b06" stroke-width="4"')
            s += lines(l['welds'], 'stroke="#ffd36a" stroke-opacity="0.75" stroke-width="1.6" stroke-dasharray="2 1.5"')
        s += ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.3" fill="#24120b" stroke="#ff8a3a" stroke-opacity="0.45" stroke-width="0.7"/>' for x, y in l['rivets'])
        out.append(s + '</g>')

    if sc.water:  # 담금질 물과 김
        wy = sc.water
        out.append(f'<rect x="0" y="{wy}" width="{W}" height="{H - wy}" fill="#06080b" fill-opacity="0.9"/>'
                   f'<ellipse cx="150" cy="{wy + 30}" rx="16" ry="34" fill="#ff7a1a" fill-opacity="0.35" filter="url(#{cid}-st)"/>'
                   f'<path d="M16 {wy} H284" stroke="#ff9a4a" stroke-opacity="0.35" stroke-width="1"/>'
                   + ''.join(f'<ellipse cx="150" cy="{wy + 3 + j * 4}" rx="{24 + j * 22}" ry="{2.5 + j * 1.6}" fill="none" stroke="#ffb27a" '
                             f'stroke-opacity="{0.3 - j * 0.06:.2f}" stroke-width="0.9"/>' for j in range(4)))
        out.append(f'<g filter="url(#{cid}-st)">' + ''.join(
            f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 0.8:.1f}" fill="{mix("#ffb27a", "#9aa0a8", min(1, (wy - y) / 200))}" '
            f'fill-opacity="{0.1 + 0.16 * (1 - (wy - y) / 220):.2f}"/>' for x, y, r in sc.steam) + '</g>')

    sparks = []
    for _ in range(30):  # 튀는 불티
        a = rnd.uniform(-math.pi * 0.95, -math.pi * 0.05) if rnd.random() < 0.8 else rnd.uniform(0, 6.283)
        d0 = rnd.uniform(0.6, 1.05) * hr
        sx, sy = hx + math.cos(a) * d0, hy + math.sin(a) * d0
        L = rnd.uniform(5, 22)
        ex, ey = sx + math.cos(a) * L, sy + math.sin(a) * L + L * 0.25
        sparks.append(f'<path d="M{sx:.1f} {sy:.1f} Q{(sx + ex) / 2:.1f} {(sy + ey) / 2 - L * 0.2:.1f} {ex:.1f} {ey:.1f}" stroke="#ffcf5a" '
                      f'stroke-opacity="{rnd.uniform(0.4, 0.9):.2f}" stroke-width="{rnd.uniform(0.6, 1.3):.1f}" fill="none" stroke-linecap="round"/>'
                      f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="{rnd.uniform(0.6, 1.2):.1f}" fill="#fff4cc"/>')
    embers = ''.join(f'<circle cx="{rnd.uniform(20, 280):.0f}" cy="{rnd.uniform(20, 380):.0f}" r="{rnd.uniform(0.8, 1.8):.1f}" fill="#ff7a1a" '
                     f'fill-opacity="{rnd.uniform(0.3, 0.7):.2f}"/>' for _ in range(22))
    out.append(''.join(sparks) + f'<g filter="url(#{cid}-sm)">{embers}</g>')
    bolts = ''.join(f'<circle cx="{x}" cy="{y}" r="4" fill="#1c1715" stroke="#000" stroke-width="1"/><circle cx="{x - 1}" cy="{y - 1}" r="1.2" fill="#6a5a50" fill-opacity="0.6"/>'
                    for x, y in ((8, 8), (292, 8), (8, 392), (292, 392)))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<g clip-path="url(#{cid}-win)">{"".join(out)}</g>'
            f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="#141010" fill-rule="evenodd"/>'
            f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="#000" filter="url(#{cid}-ham)" fill-rule="evenodd"/>'
            f'<path d="{win}" fill="none" stroke="#ff5a1a" stroke-opacity="0.18" stroke-width="5" filter="url(#{cid}-sm)"/>'
            f'<path d="{win}" fill="none" stroke="#ff6a2a" stroke-opacity="0.32" stroke-width="1"/>{bolts}</svg>\n')


# ---- 카드 ----

def rivet_soldier(sc):
    """리벳 병정 (1코스트): 판금을 리벳으로 이어 붙인 보병. 긴 창과 리벳 박은 방패."""
    sc.layer([capsule(86, 338, 86, 100, 4)], IRON, heat=0.45)
    sc.layer([blob([(86, 50), (99, 86), (86, 100), (73, 86)], t=0.5)], temper=True, field=1, details=['M86 58 V94'])
    sc.layer([band(75, 104, 97, 104, 6)], IRON, heat=0.5)
    sc.layer([rrect(123, 280, 22, 48, 6), rrect(155, 280, 22, 48, 6)], STEEL_D, heat=0.6)
    sc.layer([ell(134, 292, 12, 8)], STEEL, rivets=[(134, 292)], heat=0.6)
    sc.layer([ell(166, 292, 12, 8)], STEEL, rivets=[(166, 292)], heat=0.6)
    sc.layer([rrect(114, 322, 36, 18, 7)], STEEL_D, details=['M119 330 H145'], heat=0.5)
    sc.layer([rrect(150, 322, 36, 18, 7)], STEEL_D, details=['M155 330 H181'], heat=0.5)
    sc.layer([rrect(115, 262, 33, 24, 5)], STEEL, rivets=[(121, 268), (142, 268)], heat=0.75)
    sc.layer([rrect(152, 262, 33, 24, 5)], STEEL, rivets=[(158, 268), (179, 268)], heat=0.75)
    sc.layer([rrect(113, 244, 74, 20, 4)], STEEL_D, rivets=rivet_row(121, 254, 179, 254, 14), heat=0.85)
    sc.layer([capsule(103, 194, 95, 236, 10)], STEEL_D, details=['M93 214 H109'], heat=0.7)
    sc.layer([ell(91, 244, 12, 11)], STEEL, details=['M84 240 H98', 'M84 246 H98'], heat=0.6)
    sc.layer(['M112 170 L188 170 L184 236 Q150 254 116 236 Z'], STEEL_L, details=['M150 176 V244', 'M120 206 Q150 216 180 206'],
             rivets=rivet_row(120, 177, 180, 177, 12))
    sc.layer(['M84 190 Q86 168 108 166 Q126 168 128 186 Q118 196 100 198 Q88 198 84 190 Z'], STEEL,
             details=['M88 188 Q106 180 126 184', 'M90 194 Q106 188 122 192'], rivets=[(92, 182)], heat=0.85)
    sc.layer(['M216 190 Q214 168 192 166 Q174 168 172 186 Q182 196 200 198 Q212 198 216 190 Z'], STEEL,
             details=['M212 188 Q194 180 174 184', 'M210 194 Q194 188 178 192'], rivets=[(208, 182)], heat=0.85)
    sc.layer([rrect(132, 160, 36, 14, 4)], STEEL_D, heat=0.85)
    sc.layer([rrect(146, 78, 8, 50, 3)], STEEL, heat=0.8)
    sc.layer(['M116 130 C116 82 184 82 184 130 Z'], STEEL_L, details=['M126 112 Q150 100 174 112'], heat=0.8)
    sc.layer([rrect(146, 82, 8, 30, 3)], STEEL, heat=0.8)
    sc.layer([rrect(112, 122, 76, 12, 5)], STEEL_D, rivets=rivet_row(120, 128, 180, 128, 15), heat=0.8)
    sc.layer([rrect(124, 132, 52, 32, 8)], STEEL, details=['M132 143 H168', 'M138 155 h2 M145 155 h2 M152 155 h2 M159 155 h2'], heat=0.85)
    sc.layer([rrect(176, 188, 68, 98, 10)], STEEL_L, details=[rrect(184, 196, 52, 82, 6)],
             rivets=rivet_row(186, 193, 234, 193, 12) + rivet_row(186, 281, 234, 281, 12) + rivet_row(181, 205, 181, 271, 11) + rivet_row(239, 205, 239, 271, 11),
             welds=['M210 200 V222', 'M210 252 V276'], heat=0.9)
    sc.layer([ell(210, 237, 13, 13)], temper=True, field=0)


def steel_titan(sc):
    """강철 타이탄 (8코스트 최강): 다리 트러스와 마천루 골조를 리벳으로 엮어 세운 거인. 가슴에 담금질 색 심장."""
    truss = lambda xa, xb, y0, y1, n: ['M' + ' L'.join(f'{xa if k % 2 == 0 else xb} {y0 + (y1 - y0) * k / n:.0f}' for k in range(n + 1))]
    sc.layer([rrect(140, 108, 20, 18, 2)], STEEL_D, heat=0.8)
    # 다리: 아래로 좁아지는 트러스 기둥
    sc.layer(['M110 270 L146 270 L142 338 L114 338 Z'], STEEL_D, details=truss(118, 138, 276, 332, 4), rivets=[(116, 276), (140, 276), (118, 332), (138, 332)], heat=0.5)
    sc.layer(['M154 270 L190 270 L186 338 L158 338 Z'], STEEL_D, details=truss(162, 182, 276, 332, 4), rivets=[(160, 276), (184, 276), (162, 332), (182, 332)], heat=0.5)
    sc.layer([rrect(100, 334, 52, 18, 3)], IRON, details=['M106 343 H146'], heat=0.35)
    sc.layer([rrect(148, 334, 52, 18, 3)], IRON, details=['M154 343 H194'], heat=0.35)
    sc.layer(['M122 244 L178 244 L190 276 L110 276 Z'], STEEL_D, rivets=rivet_row(122, 262, 178, 262, 14), heat=0.75)
    # 팔: 바깥으로 벌어진 H빔, 큰 주먹
    sc.layer([band(74, 150, 62, 226, 28)], STEEL_D, details=['M66 160 L56 220', 'M84 162 L72 222'], rivets=rivet_row(70, 168, 64, 214, 12), heat=0.6)
    sc.layer([band(226, 150, 238, 226, 28)], STEEL_D, details=['M234 160 L244 220', 'M216 162 L228 222'], rivets=rivet_row(230, 168, 236, 214, 12), heat=0.6)
    sc.layer([band(62, 222, 58, 286, 36)], STEEL, details=['M42 236 H76', 'M41 274 H75'], rivets=[(48, 229), (68, 229), (47, 281), (67, 281)], heat=0.5)
    sc.layer([band(238, 222, 242, 286, 36)], STEEL, details=['M224 236 H258', 'M225 274 H259'], rivets=[(232, 229), (252, 229), (233, 281), (253, 281)], heat=0.5)
    sc.layer([blob([(36, 286), (80, 284), (84, 304), (74, 318), (44, 318), (34, 304)], t=0.6)], STEEL_L, details=['M40 300 H80'], heat=0.4)
    sc.layer([blob([(220, 284), (264, 286), (266, 304), (256, 318), (226, 318), (216, 304)], t=0.6)], STEEL_L, details=['M220 300 H260'], heat=0.4)
    # 몸통: 역삼각 골조와 X 가새
    sc.layer(['M96 126 L204 126 L190 206 L172 250 L128 250 L110 206 Z'], STEEL, welds=['M106 168 H194'], heat=1.0)
    sc.layer([band(112, 134, 168, 244, 11), band(188, 134, 132, 244, 11)], STEEL_L, rivets=[(114, 138), (186, 138), (164, 238), (136, 238)], heat=1.0)
    sc.layer([ell(150, 190, 25, 25)], STEEL_D, rivets=[(150 + 20 * math.cos(k * math.pi / 4), 190 + 20 * math.sin(k * math.pi / 4)) for k in range(8)])
    sc.layer([ell(150, 190, 14, 14)], temper=True)
    # 어깨: 리벳 줄 박은 큰 견갑 판
    sc.layer(['M36 158 L58 118 L118 116 L114 150 L50 168 Z'], STEEL_L, details=['M50 146 L112 136'], rivets=rivet_row(62, 126, 110, 124, 12), heat=0.85)
    sc.layer(['M264 158 L242 118 L182 116 L186 150 L250 168 Z'], STEEL_L, details=['M250 146 L188 136'], rivets=rivet_row(238, 126, 190, 124, 12), heat=0.85)
    # 머리: 각진 투구와 볏, T자 눈구멍
    sc.layer([rrect(146, 54, 8, 26, 2)], STEEL, heat=0.8)
    sc.layer(['M128 70 L172 70 L178 96 L166 114 L134 114 L122 96 Z'], STEEL_L, details=['M134 90 H166 M150 90 V108'], dw=2.4,
             rivets=[(132, 76), (168, 76)], heat=0.85)


def quenching(sc):
    """담금질 (1코스트 전략): 집게로 잡은 칼날을 물에 꽂는다. 날에 담금질 색 띠가 선다."""
    sc.water = 282
    sc.layer([capsule(152, 64, 246, 30, 4.5), capsule(152, 80, 250, 52, 4.5)], IRON, heat=0.25)
    sc.layer([ell(214, 46, 6, 6)], STEEL_D, rivets=[(214, 46)], heat=0.25)
    sc.layer([rrect(144, 44, 12, 52, 3)], IRON, heat=0.7)
    sc.layer([[(134, 92), (166, 92), (163, 300), (150, 336), (137, 300)]], temper=True, details=['M150 100 V292'], dw=1.6)
    rnd = random.Random(7)
    sc.steam = [(150 + rnd.uniform(-60, 60), 282 - rnd.uniform(0, 1) ** 1.6 * 200, rnd.uniform(10, 26)) for _ in range(22)]


CARDS = {
    'rivet_soldier': (rivet_soldier, 12, ('#2e333b', '#0f1115'), [(150, 205, 175), (86, 76, 46)]),
    'steel_titan': (steel_titan, 18, ('#2b3037', '#0e1013'), [(150, 190, 190)]),
    'quenching': (quenching, 31, ('#2f353e', '#0f1216'), [(150, 120, 175)]),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    style = sys.argv[2] if len(sys.argv) > 2 else 'a'
    render = {'a': render_a, 'b': render_b}[style]
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, tint, fields) in CARDS.items():
        sc = Scene(tint, fields)
        fn(sc)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(render(cid, seed, sc))
    print(f'{len(CARDS)}장 생성 ({style}) → {out}')


if __name__ == '__main__':
    main()
