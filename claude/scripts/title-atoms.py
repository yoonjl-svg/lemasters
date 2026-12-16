# 제목 MATERIALS: 원자로 지은 글자 (2026-12-16 만든 사람이 정함). 실행: python3 scripts/title-atoms.py  (scipy 필요: pip install scipy)
# 덱마다 그 재료의 실제 원자 구조로 글자를 짓는다. 색은 하나(유백), 덱 색으로 나누지 않는다 (만든 사람: 색 선정에 당위성이 없다).
#   MA 유리     = 비정질: 원자마다 이웃 셋인 연속 무작위 그물 (자카리아센 모형, 2차원 실리카 유리 사진과 같은 짜임)
#   TE 강철     = 체심입방(상온의 철): 단위 세포 테두리 + 가운데 원자 (선은 결합이 아니라 세포 테두리)
#   RI 실리콘   = 다이아몬드 구조의 (111) 원자층: 주름진 육각 고리 (손 넷 중 셋, 넷째는 위아래 층으로)
#   ALS 플라스틱 = 폴리에틸렌 사슬: 탄소-탄소-탄소 약 111°로 꺾이는 지그재그
# 글자 윤곽: 반투명 가는 선만 (옅은 면·빛 없음). 밑줄: 원래 제목의 가는 줄 + 가운데 상징 넷 자리에 네 구조의 가장 작은 조각, 줄 끝으로 작아지는 원자.
import math, os, random
from PIL import Image, ImageDraw, ImageFont

ROOT = '/home/user/lemasters/claude'
OUT = os.path.join(ROOT, 'client')
WORD = 'MATERIALS'
W, H, S = 1143, 250, 4
BASE = 0.42


def letter_paths():
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    f = TTFont(f'{ROOT}/assets/fonts/src/cinzel.ttf')
    if 'fvar' in f:
        f = instancer.instantiateVariableFont(f, {'wght': 900})
    gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    out = []
    for (c, x, sz, yb) in LAYOUT:
        sc = sz / upm
        pen = SVGPathPen(gs)
        tp = TransformPen(pen, (sc, 0, 0, -sc, x, yb))
        rec = DecomposingRecordingPen(gs); gs[cmap[ord(c)]].draw(rec); rec.replay(tp)
        out.append(pen.getCommands())
    return out


LAYOUT = []
GAP_RATIO = 0.8  # 글자 사이 (보이는 가장자리 사이) = 지난 판 평균의 이만큼
PAL = {
    'gold':   dict(hi='#fff6d2', mid='#ecc05a', lo='#8f5f16', bond='#c99a45', fill='#e7bd62'),
    'silver': dict(hi='#ffffff', mid='#cfd6de', lo='#5f6873', bond='#9aa4af', fill='#d7dde4', fo=.12, line='#cfd6de'),
    'twotone': dict(hi='#ffffff', mid='#cfd6de', lo='#5f6873', bond='#c99a45', fill='#d7dde4', fo=.12),
    'ivory':  dict(hi='#ffffff', mid='#efe6d2', lo='#9a8b70', bond='#b9aa8c', fill='#efe6d2', fo=.12),
    'ivory2': dict(hi='#ffffff', mid='#efe6d2', lo='#9a8b70', bond='#c8b994', fill='#efe6d2', fo=.12, line='#efe6d2', glow='#fff3dc'),
    'milk':   dict(hi='#ffffff', mid='#fbf5e8', lo='#b9a782', bond='#d9cba8', fill='#fbf5e8', fo=.12, line='#f6eedc', glow='#fff6e4'),
    'copper': dict(hi='#ffe2cf', mid='#d98a5c', lo='#6e3418', bond='#b36a42', fill='#e09a70', fo=.13),
}


def letter_masks():
    sz = 220
    while True:
        ft = ImageFont.truetype(f'{ROOT}/assets/fonts/src/cinzel.ttf', int(sz * S))
        try:
            ft.set_variation_by_axes([900])
        except Exception:
            pass
        widths = [ft.getlength(c) for c in WORD]
        track = 16 * S
        total = sum(widths) + track * (len(WORD) - 1)
        if total <= (W - 60) * S:
            break
        sz -= 2
    # 글자 사이: 글리프 상자(전진 폭)가 아니라 보이는 잉크 가장자리 사이를 같은 간격으로 (2026-12-16 만든 사람:
    # M과 A만 이어져 보여 어색하다, 글자 간격은 약간 좁혀). 지난 판의 평균 잉크 간격의 GAP_RATIO 배, 글자 크기는 그대로
    ink = [ft.getbbox(c, anchor='ls') for c in WORD]
    xs, x = [], 0.0
    for c, wv in zip(WORD, widths):
        xs.append(x); x += wv + track
    gaps = [(xs[i + 1] + ink[i + 1][0]) - (xs[i] + ink[i][2]) for i in range(len(WORD) - 1)]
    gap = sum(gaps) / len(gaps) * GAP_RATIO
    xs, x = [], 0.0
    for i, c in enumerate(WORD):
        if i:
            x = (xs[-1] + ink[i - 1][2]) + gap - ink[i][0]
        xs.append(x)
    left = xs[0] + ink[0][0]
    right = xs[-1] + ink[-1][2]
    shift = (W * S - (right - left)) / 2 - left
    masks = []
    LAYOUT.clear()
    for c, x0 in zip(WORD, xs):
        x = x0 + shift
        m = Image.new('L', (W * S, H * S), 0)
        ImageDraw.Draw(m).text((x, H * S * BASE), c, font=ft, fill=255, anchor='lm')
        masks.append(m)
        # 기준선: 'lm'과 'ls'의 차이
        bm = ft.getbbox(c, anchor='lm'); bs = ft.getbbox(c, anchor='ls')
        yb = (H * S * BASE + (bm[1] - bs[1])) / S
        LAYOUT.append((c, x / S, sz, yb))
    return masks


def inside(m, x, y):
    if x < 0 or y < 0 or x >= W or y >= H:
        return False
    return m.getpixel((int(x * S), int(y * S))) > 128


# ── 구조 생성기: (점들, 결합들) ──
def amorphous(seed=7, d=7.4):
    rnd = random.Random(seed)
    cell = d / math.sqrt(2)
    grid = {}
    pts = []
    active = []
    def far(p):
        gx, gy = int(p[0] / cell), int(p[1] / cell)
        for i in range(gx - 2, gx + 3):
            for j in range(gy - 2, gy + 3):
                q = grid.get((i, j))
                if q and (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 < d * d:
                    return False
        return True
    p0 = (W / 2, H * BASE)
    pts.append(p0); active.append(p0); grid[(int(p0[0] / cell), int(p0[1] / cell))] = p0
    while active:
        i = rnd.randrange(len(active))
        p = active[i]
        for _ in range(30):
            a = rnd.random() * 2 * math.pi
            rr = d * (1 + 0.35 * rnd.random())
            q = (p[0] + rr * math.cos(a), p[1] + rr * math.sin(a))
            if 0 <= q[0] < W and 0 <= q[1] < H * 0.8 and far(q):
                pts.append(q); active.append(q); grid[(int(q[0] / cell), int(q[1] / cell))] = q
                break
        else:
            active.pop(i)
    bonds = []
    for a in range(len(pts)):
        for b in range(a + 1, len(pts)):
            dx = pts[a][0] - pts[b][0]; dy = pts[a][1] - pts[b][1]
            if dx * dx + dy * dy < (d * 1.42) ** 2:
                bonds.append((a, b))
    return pts, bonds


def crn(seed=11, d=8.6):
    from scipy.spatial import Voronoi
    seeds, _ = amorphous(seed=seed, d=d)
    vor = Voronoi(seeds)
    pts = [tuple(p) for p in vor.vertices]
    bonds = [(a, b) for a, b in vor.ridge_vertices if a >= 0 and b >= 0]
    # 너무 짧은 결합(보로노이의 퇴화 꼭짓점)은 한 점으로 본다
    good = []
    for a, b in bonds:
        dx = pts[a][0] - pts[b][0]; dy = pts[a][1] - pts[b][1]
        if dx * dx + dy * dy > 9: good.append((a, b))
    return pts, good


def bcc(g=12.5):
    pts, idx = [], {}
    for j in range(int(H / g) + 2):
        for i in range(int(W / g) + 2):
            idx[('c', i, j)] = len(pts); pts.append((i * g, j * g))
            idx[('m', i, j)] = len(pts); pts.append(((i + .5) * g, (j + .5) * g))
    bonds = []
    for (k, i, j), n in idx.items():
        if k == 'c':
            for di, dj in ((1, 0), (0, 1)):
                m = idx.get(('c', i + di, j + dj))
                if m is not None:
                    bonds.append((n, m))
    return pts, bonds, {n for (k, i, j), n in idx.items() if k == 'm'}


def honeycomb(L=7.2):
    # 육각 고리: 두 겹 삼각 격자
    a = L * math.sqrt(3)
    pts, idx = [], {}
    rows = int(H / (1.5 * L)) + 3
    cols = int(W / a) + 3
    for j in range(rows):
        for i in range(cols):
            x = i * a + (a / 2 if j % 2 else 0)
            y = j * 1.5 * L
            idx[('A', i, j)] = len(pts); pts.append((x, y))
            idx[('B', i, j)] = len(pts); pts.append((x, y + L))
    bonds = []
    for (k, i, j), n in idx.items():
        if k == 'A':
            bonds.append((n, idx[('B', i, j)]))
            # 위쪽 B 둘과 (짝수·홀수 줄 엇갈림)
            if j > 0:
                if j % 2:
                    for ii in (i, i + 1):
                        m = idx.get(('B', ii, j - 1))
                        if m is not None: bonds.append((n, m))
                else:
                    for ii in (i - 1, i):
                        m = idx.get(('B', ii, j - 1))
                        if m is not None: bonds.append((n, m))
    return pts, bonds


def polymer(h=11.5, s=6.4, z=2.2):
    pts, bonds = [], []
    for k in range(int(H / h) + 2):
        y0 = k * h + 3
        prev = None
        ph = k * 1.7
        for i in range(int(W / s) + 2):
            x = i * s
            y = y0 + (z if i % 2 else -z)
            n = len(pts); pts.append((x, y))
            if prev is not None:
                bonds.append((prev, n))
            prev = n
    return pts, bonds


def rings(sp=11.0):
    pts = []
    row = 0; yy = 0.0
    while yy < H:
        off = sp / 2 if row % 2 else 0
        xx = off
        while xx < W:
            pts.append((xx, yy)); xx += sp
        yy += sp * math.sqrt(3) / 2; row += 1
    return pts, []


def build(name, s_mode='hollow', r_atom=2.9, bond_w=1.6, underline=True, outline=None, pal=None, emb=False, glow=None, gw=1.3):
    pal = pal or PAL['gold']
    masks = letter_masks()
    # 한 글자씩 유리 → 강철 → 실리콘 → 플라스틱 (2026-12-16 만든 사람: 두 글자씩 자르지 말고)
    zone = ['glass', 'steel', 'silicon', 'plastic', 'glass', 'steel', 'silicon', 'plastic', 'glass']
    gen = {
        'glass': crn(),
        'steel': bcc()[:2],
        'silicon': honeycomb(),
        'plastic': polymer(),
    }
    centers = bcc()[2]
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="MATERIALS" viewBox="0 0 {W} {H}">', '<defs>',
           f'<radialGradient id="au" cx=".34" cy=".3" r=".75"><stop offset="0" stop-color="{pal["hi"]}"/><stop offset=".45" stop-color="{pal["mid"]}"/><stop offset="1" stop-color="{pal["lo"]}"/></radialGradient>',
           '<filter id="ds" x="-5%" y="-20%" width="110%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="1.8" flood-color="#0b0602" flood-opacity=".85"/></filter>',
           f'<linearGradient id="ul" x1="0" x2="1"><stop offset="0" stop-color="{pal["bond"]}" stop-opacity="0"/><stop offset=".15" stop-color="{pal["bond"]}"/><stop offset=".85" stop-color="{pal["bond"]}"/><stop offset="1" stop-color="{pal["bond"]}" stop-opacity="0"/></linearGradient>',
           '</defs>']
    bonds_svg, atoms_svg = [], []
    for li, m in enumerate(masks):
        z = zone[li]
        if z == 's':
            if s_mode == 'hollow':
                pts, _ = rings()
                for (x, y) in pts:
                    if inside(m, x, y):
                        atoms_svg.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r_atom:.2f}" fill="none" stroke="url(#au)" stroke-width="1.3"/>')
                continue
            # 합금: 위에서 아래로 네 구조가 층
            ys = [y for y in range(H) for x in range(0, W, 4) if inside(m, x, y)]
            y0, y1 = min(ys), max(ys)
            for bi, k in enumerate(['glass', 'steel', 'silicon', 'plastic']):
                lo = y0 + (y1 - y0) * bi / 4; hi = y0 + (y1 - y0) * (bi + 1) / 4
                pts, bonds = gen[k]
                keep = {n for n, (x, y) in enumerate(pts) if lo <= y < hi and inside(m, x, y)}
                for a, b in bonds:
                    if a in keep and b in keep:
                        bonds_svg.append(f'<line x1="{pts[a][0]:.1f}" y1="{pts[a][1]:.1f}" x2="{pts[b][0]:.1f}" y2="{pts[b][1]:.1f}"/>')
                for n in keep:
                    atoms_svg.append(f'<circle cx="{pts[n][0]:.1f}" cy="{pts[n][1]:.1f}" r="{r_atom:.2f}" fill="url(#au)"/>')
            continue
        pts, bonds = gen[z]
        keep = {n for n, (x, y) in enumerate(pts) if inside(m, x, y)}
        for a, b in bonds:
            if a in keep and b in keep:
                bonds_svg.append(f'<line x1="{pts[a][0]:.1f}" y1="{pts[a][1]:.1f}" x2="{pts[b][0]:.1f}" y2="{pts[b][1]:.1f}"/>')
        for n in keep:
            rr = r_atom
            atoms_svg.append(f'<circle cx="{pts[n][0]:.1f}" cy="{pts[n][1]:.1f}" r="{rr:.2f}" fill="url(#au)"/>')
    if glow:
        gpaths = letter_paths()
        sw, bl, op = glow
        out.insert(out.index('</defs>'), f'<filter id="tl-gl" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="{bl}"/></filter>')
        out.append(f'<g filter="url(#tl-gl)" fill="none" stroke="{pal.get("glow", "#eef3f8")}" stroke-width="{sw}" stroke-linejoin="round" opacity="{op}">' + ''.join(f'<path d="{d}"/>' for d in gpaths) + '</g>')
    if outline:
        paths = letter_paths()
        if outline == 'line':
            out.append('<g fill="none" stroke="#d8ad57" stroke-width="1.3" opacity=".85">' + ''.join(f'<path d="{d}"/>' for d in paths) + '</g>')
        elif outline == 'fill':
            out.append(f'<g fill="{pal["fill"]}" opacity="{pal.get("fo", .14)}">' + ''.join(f'<path d="{d}"/>' for d in paths) + '</g>')
        elif outline == 'both':
            out.append(f'<g fill="{pal["fill"]}" fill-opacity="{pal.get("fo", .12)}" stroke="{pal["line"]}" stroke-opacity=".5" stroke-width="1">' + ''.join(f'<path d="{d}"/>' for d in paths) + '</g>')
        elif outline == 'lineSoft':
            out.append(f'<g fill="none" stroke="{pal["line"]}" stroke-opacity=".5" stroke-width="1">' + ''.join(f'<path d="{d}"/>' for d in paths) + '</g>')
    out.append('<g filter="url(#ds)">')
    out.append(f'<g stroke="{pal["bond"]}" stroke-width="{bond_w}" stroke-linecap="round">' + ''.join(bonds_svg) + '</g>')
    out.append('<g>' + ''.join(atoms_svg) + '</g>')
    out.append('</g>')
    if underline:
        # 밑줄: 원래의 가는 금줄 + 가운데 상징 넷 → 상징 자리에 네 구조의 가장 작은 조각
        y = H * 0.86; cx = W / 2; L = 430; gap = 92
        out.append('<g filter="url(#ds)">')
        out.append(f'<line x1="{cx - L}" y1="{y}" x2="{cx - gap}" y2="{y}" stroke="url(#ul)" stroke-width="1.8"/>')
        out.append(f'<line x1="{cx + gap}" y1="{y}" x2="{cx + L}" y2="{y}" stroke="url(#ul)" stroke-width="1.8"/>')
        dot = lambda x, yy, r=2.6, hollow=False: (f'<circle cx="{x:.1f}" cy="{yy:.1f}" r="{r}" fill="none" stroke="url(#au)" stroke-width="1.2"/>' if hollow else f'<circle cx="{x:.1f}" cy="{yy:.1f}" r="{r}" fill="url(#au)"/>')
        ln = lambda a, b: f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{pal["bond"]}" stroke-width="{gw}"/>'
        g = []
        # 유리: 다섯 원자 무작위 고리
        ox = cx - 54
        pg = [(ox - 8, y - 4), (ox - 1, y - 9), (ox + 8, y - 5), (ox + 6, y + 6), (ox - 5, y + 7)]
        for i in range(5): g.append(ln(pg[i], pg[(i + 1) % 5]))
        g += [dot(*p, r=2.3 * (gw / 1.3) ** .5) for p in pg]
        # 강철: 네모 칸 + 가운데
        ox = cx - 18
        sq = [(ox - 8, y - 8), (ox + 8, y - 8), (ox + 8, y + 8), (ox - 8, y + 8)]
        for i in range(4): g.append(ln(sq[i], sq[(i + 1) % 4]))
        g += [dot(*p, r=2.3 * (gw / 1.3) ** .5) for p in sq] + [dot(ox, y, r=2.3 * (gw / 1.3) ** .5)]
        # 실리콘: 육각 고리
        ox = cx + 18
        hx = [(ox + 9 * math.cos(math.pi / 6 + k * math.pi / 3), y + 9 * math.sin(math.pi / 6 + k * math.pi / 3)) for k in range(6)]
        for i in range(6): g.append(ln(hx[i], hx[(i + 1) % 6]))
        g += [dot(*p, r=2.2 * (gw / 1.3) ** .5) for p in hx]
        # 플라스틱: 지그재그 사슬
        ox = cx + 54
        ch = [(ox - 10 + k * 5, y + (-3.5 if k % 2 else 3.5)) for k in range(5)]
        for i in range(4): g.append(ln(ch[i], ch[i + 1]))
        g += [dot(*p, r=2.2 * (gw / 1.3) ** .5) for p in ch]
        if emb:
            e = open('/home/user/lemasters/claude/client/emblems.svg').read()
            inner = e[e.index('>') + 1:e.rindex('</svg>')]
            for a_, b_ in [('#c39140', '#9aa4af'), ('#e7c46e', '#cfd6de'), ('#fff2c4', '#ffffff'), ('#f3dc9a', '#e9edf1'), ('#3a2410', '#2a2f35')]:
                inner = inner.replace(a_, b_)
            # 원래 상징 묶음(124×24)을 가운데에
            sc = 1.25
            out.append(f'<g transform="translate({cx - 62 * sc} {y - 12 * sc}) scale({sc})">' + inner + '</g>')
        else:
            out.append(f'<g transform="translate({cx} {y}) scale(1.3) translate({-cx} {-y})">' + ''.join(g) + '</g>')
        # 줄 끝으로 갈수록 작아지는 원자
        for side in (-1, 1):
            for k in range(1, 6):
                out.append(dot(cx + side * (gap + k * 36), y, r=max(1.5, 3.4 - k * 0.4)))
        out.append('</g>')
    out.append('</svg>')
    svg = '\n'.join(out)
    # 다른 인라인 SVG와 id가 겹치지 않게
    for a, b in [('"au"', '"tl-au"'), ('#au)', '#tl-au)'), ('"ds"', '"tl-ds"'), ('#ds)', '#tl-ds)'), ('"ul"', '"tl-ul"'), ('#ul)', '#tl-ul)')]:
        svg = svg.replace(a, b)
    open(f'{OUT}/{name}.svg', 'w').write(svg)
    print(name, 'ok')



build('title', outline='lineSoft', pal=PAL['milk'], r_atom=3.3, bond_w=1.9)
