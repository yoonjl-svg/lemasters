# 암흑물질 세력 화풍: 중력 렌즈 별 지도 (2026-12-05).
# 보이지 않는 형체는 그리지 않는다. 뒤의 별과 격자가 그 둘레로 휘는 것으로만 드러난다.
# 최소 단위는 별(점). 틀은 눈금 있는 별 지도. 규정: references/dark.md
#
# 사용 (claude/ 폴더에서):
#   python3 .claude/skills/materials-card-art/scripts/dark.py assets/cards            # 모두
#   python3 .claude/skills/materials-card-art/scripts/dark.py assets/cards dm_sgra,hero_dark
import math
import os
import sys

import numpy as np

W, H = 300, 400
CX, CY = 150, 190

# 배경 = 효과 계열 (다른 세력과 같은 규칙). 모두 깊은 우주색이고 가운데만 살짝 물든다
BG = {
    'unit': ('#141935', '#04050b'),  # 헤일로 (유닛)
    '자람': ('#0f2a33', '#03080b'),  # 자람: 대류, 핵융합, 베텔게우스
    '공격': ('#2c1222', '#080309'),  # 공격: 중력 붕괴, 카시오페이아 A, 궁수자리 A*
    '방어': ('#10204a', '#03050e'),  # 방어: 사건의 지평선, 창조의 기둥
    '옮기기': ('#22153f', '#06040d'),  # 옮기기: 성간 이동
}
GRID = '#7d8be0'  # 격자 (서명 1)
RIM = '#b48cff'  # 렌즈 고리의 별빛 (서명 2, 보이지 않는 것의 윤곽)


def sp(x):
    return np.log1p(np.exp(np.clip(x, -50, 50)))


# ── 렌즈: 점들을 옮기는 함수. (옮긴 점, 안쪽인가) 를 돌려준다 ──
def hole(cx, cy, R, A=8.0, B=8.0, L=40.0):
    """원 R 안의 점은 둘레로 밀어낸다 (아인슈타인 고리). 바깥 점도 조금 바깥으로"""
    c = np.array([cx, cy], float)

    def f(P):
        d = P - c
        r = np.sqrt((d ** 2).sum(1)) + 1e-6
        n = d / r[:, None]
        s = r - R
        r2 = R + A * sp(s / A) + B * L / (np.maximum(s, 0) + L)
        return c + n * r2[:, None], r < R

    return f


def mass(cx, cy, K):
    """보이지 않는 질량 K: 둘레의 점을 바깥으로 민다 (구멍은 없다)"""
    c = np.array([cx, cy], float)

    def f(P):
        d = P - c
        r = np.sqrt((d ** 2).sum(1)) + 1e-6
        n = d / r[:, None]
        return c + n * (r + K / (r + 12) * 40)[:, None], np.zeros(len(P), bool)

    return f


def pinch(cx, cy, k, sig):
    """가운데로 끌어당겨 격자가 오므라든다 (핵융합)"""
    c = np.array([cx, cy], float)

    def f(P):
        d = P - c
        r = np.sqrt((d ** 2).sum(1)) + 1e-6
        return c + d * (1 - k * np.exp(-((r / sig) ** 2)))[:, None], np.zeros(len(P), bool)

    return f


def shape(sdf, A=6.0, B=9.0, L=30.0):
    """모양 sdf(안쪽이 음수) 안의 점을 윤곽 밖으로 밀어낸다: 보이지 않는 인물의 실루엣"""

    def f(P):
        s = sdf(P)
        e = 0.6
        gx = (sdf(P + [e, 0]) - sdf(P - [e, 0])) / (2 * e)
        gy = (sdf(P + [0, e]) - sdf(P - [0, e])) / (2 * e)
        g = np.column_stack([gx, gy])
        g /= np.sqrt((g ** 2).sum(1))[:, None] + 1e-9
        s2 = A * sp(s / A) + B * L / (np.maximum(s, 0) + L)
        return P + g * (s2 - s)[:, None], s < 0

    return f


def chain(*fs):
    def f(P):
        ins = np.zeros(len(P), bool)
        for g in fs:
            P, i = g(P)
            ins |= i
        return P, ins

    return f


class Sky:
    """카드 한 장. 별과 격자를 렌즈로 휜 바탕 위에 주제를 얹고 별 지도 틀로 닫는다"""

    def __init__(self, cid, seed, family='unit', prefix=True):
        self.id = cid
        self.p = f'{cid}-' if prefix else ''
        self.rng = np.random.default_rng(seed)
        c0, c1 = BG[family]
        p = self.p
        self.o = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">',
            f'<defs><radialGradient id="{p}bg" cx="50%" cy="46%" r="80%"><stop offset="0" stop-color="{c0}"/><stop offset="1" stop-color="{c1}"/></radialGradient>',
            f'<filter id="{p}b2"><feGaussianBlur stdDeviation="2"/></filter><filter id="{p}b5"><feGaussianBlur stdDeviation="5"/></filter><filter id="{p}b10"><feGaussianBlur stdDeviation="10"/></filter></defs>',
            f'<rect width="{W}" height="{H}" fill="url(#{p}bg)"/>',
        ]

    def u(self, name):
        return f'url(#{self.p}{name})'

    def add(self, s):
        self.o.append(s)

    # 바탕: 격자 → 별 → (구멍이 있으면) 둘레 고리
    def grid(self, field, op=0.22, color=GRID, step=20):
        for vertical in (True, False):
            for g in range(-20, (W if vertical else H) + 21, step):
                if vertical:
                    P = np.array([(g, y) for y in range(-30, H + 31, 3)], float)
                else:
                    P = np.array([(x, g) for x in range(-30, W + 31, 3)], float)
                Q, ins = field(P)
                segs, cur = [], []
                for (x, y), i in zip(Q, ins):
                    if i:
                        if len(cur) > 1:
                            segs.append(cur)
                        cur = []
                    else:
                        cur.append((x, y))
                if len(cur) > 1:
                    segs.append(cur)
                for s in segs:
                    self.add(f'<polyline fill="none" stroke="{color}" stroke-opacity="{op}" stroke-width="0.7" points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in s) + '"/>')

    def stars(self, field, n=1800, rim=True, rim_color=RIM, keep=None):
        """별 n개. keep(x, y) → False면 그리지 않는다 (주제가 덮는 자리). 안쪽에서 밀려난 별은 둘레 고리로"""
        rng = self.rng
        S = np.column_stack([rng.uniform(-20, W + 20, n), rng.uniform(-20, H + 20, n)])
        T, ins = field(S)
        ring = []
        for (x, y), i in zip(T, ins):
            if i:
                ring.append((x, y))
            else:
                a = 0.35 + 0.4 * rng.random()
                if keep is None or keep(x, y):
                    self.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="0.6" fill="#e9ecff" fill-opacity="{a:.2f}"/>')
        if ring and rim:
            self.add(f'<g filter="{self.u("b2")}" opacity="0.8">' + ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="1.6" fill="{rim_color}"/>' for x, y in ring) + '</g>')
            self.add(''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="0.8" fill="#fff" fill-opacity="0.9"/>' for x, y in ring))
        return ring

    def glow(self, r, c, op=0.6, f='b10', cx=CX, cy=CY):
        self.add(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{c}" opacity="{op}" filter="{self.u(f)}"/>')

    def ball(self, r, c0, c1, gid, cx=CX, cy=CY):
        self.add(f'<defs><radialGradient id="{self.p}{gid}" cx="45%" cy="40%" r="60%"><stop offset="0" stop-color="{c0}"/><stop offset="1" stop-color="{c1}"/></radialGradient></defs>')
        self.add(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{self.u(gid)}"/>')

    def blobs(self, n, rmax, rr, cols, op, cx=CX, cy=CY, f='b5'):
        rng = self.rng
        for _ in range(n):
            a = rng.uniform(0, 2 * math.pi)
            d = rng.uniform(0, rmax)
            x, y = cx + d * math.cos(a), cy + d * math.sin(a)
            self.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rng.uniform(*rr):.1f}" fill="{rng.choice(cols)}" opacity="{op}" filter="{self.u(f)}"/>')

    def dots(self, pts, r=0.9, c='#ffffff', op=0.85, glow=None):
        """점 묶음: 별로 지은 형체 (glow가 있으면 흐린 빛을 아래에 한 겹)"""
        if glow:
            gc, gr, gop = glow
            self.add(f'<g filter="{self.u("b2")}" opacity="{gop}">' + ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{gr}" fill="{gc}"/>' for x, y in pts) + '</g>')
        rs = r if hasattr(r, '__len__') else [r] * len(pts)
        cs = c if isinstance(c, list) else [c] * len(pts)
        ops = op if hasattr(op, '__len__') else [op] * len(pts)
        self.add(''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rr:.2f}" fill="{cc}" fill-opacity="{oo:.2f}"/>' for (x, y), rr, cc, oo in zip(pts, rs, cs, ops)))

    def frame(self):
        # 별 지도 틀: 가는 은선과 눈금
        o = self.o
        o.append('<rect x="10" y="10" width="280" height="380" fill="none" stroke="#c9cfe8" stroke-opacity="0.55" stroke-width="1.2"/>')
        o.append('<rect x="16" y="16" width="268" height="368" fill="none" stroke="#c9cfe8" stroke-opacity="0.25" stroke-width="0.7"/>')
        ticks = []
        for x in range(30, 281, 20):
            ticks.append(f'M{x} 10 v{6 if x % 60 == 30 else 3} M{x} 390 v-{6 if x % 60 == 30 else 3}')
        for y in range(30, 381, 20):
            ticks.append(f'M10 {y} h{6 if y % 60 == 30 else 3} M290 {y} h-{6 if y % 60 == 30 else 3}')
        o.append(f'<path d="{" ".join(ticks)}" stroke="#c9cfe8" stroke-opacity="0.5" stroke-width="0.8"/>')
        o.append('</svg>')
        return '\n'.join(o)


def base(cid, seed, R=0.0, K=0.0, grid_op=0.22, A=8.0, family='unit', prefix=True):
    """헤일로 단계 그림의 바탕 (처음 시안 그대로: 가운데 구멍 R 또는 질량 K 하나)"""
    s = Sky(cid, seed, family, prefix)
    f = hole(CX, CY, R, A=A) if R > 0 else mass(CX, CY, K)
    s.grid(f, grid_op)
    s.stars(f)
    return s


def ellipse_pts(cx, cy, rx, ry, rot, ts):
    c, si = math.cos(rot), math.sin(rot)
    return [(cx + rx * math.cos(t) * c - ry * math.sin(t) * si, cy + rx * math.cos(t) * si + ry * math.sin(t) * c) for t in ts]


def bez(p0, p1, p2, p3, t):
    t = np.asarray(t)[:, None]
    p0, p1, p2, p3 = (np.array(p, float) for p in (p0, p1, p2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3


# ── 헤일로 일곱 단계 (유닛) ──
def dm_halo(cid, seed, prefix=True):
    # 0 암흑 헤일로: 비어 있음, 둘레의 별 고리만
    return base(cid, seed, R=58, prefix=prefix)


def dm_cloud(cid, seed, prefix=True):
    # 1 분자운: 빈 자리에 어두운 가스
    s = base(cid, seed, R=46, grid_op=0.2, prefix=prefix)
    s.blobs(26, 46, (8, 18), ['#4a2440', '#3a2a55', '#5c2c34'], 0.55)
    rng = s.rng
    for _ in range(10):
        a = rng.uniform(0, 6.28)
        d = rng.uniform(0, 40)
        s.add(f'<circle cx="{CX + d * math.cos(a):.1f}" cy="{CY + d * math.sin(a):.1f}" r="0.9" fill="#ffd2c2" fill-opacity="0.6"/>')
    return s


def dm_protostar(cid, seed, prefix=True):
    # 2 원시별: 붉은 씨앗, 원반과 제트
    s = base(cid, seed, K=6, prefix=prefix)
    s.blobs(14, 40, (8, 16), ['#4a2440', '#5c2c34'], 0.45)
    s.glow(34, '#ff6a3d', 0.5)
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="44" ry="7" fill="#ffb27a" opacity="0.35" filter="{s.u("b2")}" transform="rotate(-18 {CX} {CY})"/>')
    s.add(f'<path d="M{CX} {CY} L{CX - 6} {CY - 80} L{CX + 6} {CY - 80} Z M{CX} {CY} L{CX - 6} {CY + 80} L{CX + 6} {CY + 80} Z" fill="#bfe6ff" opacity="0.28" filter="{s.u("b2")}" transform="rotate(-18 {CX} {CY})"/>')
    s.ball(8, '#fff0d0', '#ff7a4a', 'g2')
    return s


def dm_mainseq(cid, seed, prefix=True):
    # 3 주계열성
    s = base(cid, seed, K=10, prefix=prefix)
    s.glow(70, '#ffe29a', 0.45)
    s.ball(20, '#ffffff', '#ffd36a', 'g3')
    s.add(f'<path d="M{CX - 70} {CY} H{CX + 70} M{CX} {CY - 70} V{CY + 70}" stroke="#fff6d0" stroke-opacity="0.55" stroke-width="1.2"/>')
    return s


def dm_giant(cid, seed, prefix=True):
    # 4 거성
    s = base(cid, seed, K=16, prefix=prefix)
    s.glow(80, '#ffb36a', 0.45)
    s.ball(34, '#ffe0b0', '#ff8a3d', 'g4')
    s.blobs(6, 22, (4, 7), ['#e06a2a'], 0.4)
    return s


def dm_supergiant(cid, seed, prefix=True):
    # 5 초거성
    s = base(cid, seed, K=24, prefix=prefix)
    s.glow(92, '#ff7a4a', 0.45)
    s.ball(50, '#ffb07a', '#d9442e', 'g5')
    s.blobs(14, 38, (5, 10), ['#b83426', '#ff9a5a'], 0.45)
    return s


def dm_hypergiant(cid, seed, prefix=True):
    # 6 극대거성: 불안정한 테두리와 뿜어낸 껍질
    s = base(cid, seed, K=32, prefix=prefix)
    rng = s.rng
    s.glow(108, '#e0452e', 0.45)
    for k, rr in enumerate((92, 104)):
        pts = [(CX + (rr + rng.uniform(-6, 6)) * math.cos(t), CY + (rr + rng.uniform(-6, 6)) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
        s.add('<polygon points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts) + f'" fill="none" stroke="#ff8a5a" stroke-opacity="{0.35 - k * 0.12:.2f}" stroke-width="3" filter="{s.u("b2")}"/>')
    pts = [(CX + (66 + rng.uniform(-4, 4)) * math.cos(t), CY + (66 + rng.uniform(-4, 4)) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 48, endpoint=False)]
    s.add(f'<defs><radialGradient id="{s.p}g6" cx="45%" cy="40%" r="60%"><stop offset="0" stop-color="#ff9a6a"/><stop offset="1" stop-color="#9a1f24"/></radialGradient></defs>')
    s.add('<polygon points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts) + f'" fill="{s.u("g6")}"/>')
    s.blobs(20, 52, (6, 12), ['#7a1a1e', '#ff8a5a'], 0.4)
    return s


def dm_dwarf(cid, seed, prefix=True):
    # 백색왜성 (2026-12-06): 거성까지 자란 별이 겉껍질을 벗고 남긴 작고 뜨거운 심. 둘레에 벗어 던진 껍질(행성상 성운, 고리 성운처럼).
    # 3·4·5코스트(원시별·주계열성·거성에서 남은 것)는 껍질이 클수록 큰 별이었다.
    # 2026-12-17 만든 사람: 백색왜성은 한 종류 (dm_dwarf, 가운데 크기의 껍질 = 지난 판 dm_dwarf4와 같은 그림)
    k = {'dm_dwarf3': 0, 'dm_dwarf4': 1, 'dm_dwarf5': 2, 'dm_dwarf': 1}.get(cid, 0)
    s = base(cid, seed, K=4 + 2 * k, prefix=prefix)
    rng = s.rng
    rx, ry = 52 + 14 * k, (52 + 14 * k) * 0.8
    s.glow(rx + 18, '#3fb8b0', 0.16)
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="{rx:.0f}" ry="{ry:.0f}" fill="none" stroke="#7fe3d6" stroke-opacity="0.38" stroke-width="12" filter="{s.u("b5")}" transform="rotate(-24 {CX} {CY})"/>')
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="{rx + 9:.0f}" ry="{ry + 8:.0f}" fill="none" stroke="#ff8fae" stroke-opacity="0.22" stroke-width="5" filter="{s.u("b5")}" transform="rotate(-24 {CX} {CY})"/>')
    ts = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    pts = [(x + rng.uniform(-5, 5), y + rng.uniform(-5, 5)) for x, y in ellipse_pts(CX, CY, rx, ry, math.radians(-24), ts)]
    s.dots(pts, r=[rng.uniform(0.5, 1.1) for _ in pts], c='#dff8ff', op=[rng.uniform(0.4, 0.9) for _ in pts])
    # 작은 원에 흐림 필터를 걸면 필터 영역이 네모로 잘린다: 빛무리는 방사형 그라데이션으로
    s.add(f'<defs><radialGradient id="{s.p}gwh"><stop offset="0" stop-color="#e6f4ff" stop-opacity="0.85"/><stop offset="0.35" stop-color="#bfe0ff" stop-opacity="0.35"/><stop offset="1" stop-color="#bfe0ff" stop-opacity="0"/></radialGradient></defs>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="30" fill="{s.u("gwh")}"/>')
    s.ball(5, '#ffffff', '#bfe0ff', 'gw')
    return s


def _halo_glow(s, r, c, op, gid):
    """작은 빛무리: 흐림 필터는 작은 원에서 네모로 잘리니 방사형 그라데이션으로"""
    s.add(f'<defs><radialGradient id="{s.p}{gid}"><stop offset="0" stop-color="{c}" stop-opacity="{op}"/><stop offset="0.4" stop-color="{c}" stop-opacity="{op * 0.4:.2f}"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient></defs>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="{r}" fill="{s.u(gid)}"/>')


def dm_nova(cid, seed, prefix=True):
    # 초신성 (2026-12-06, 처음 시안 '죽음 넷'에서): 하얗게 터져 나가는 빛줄기. 다음 페이스에 상대 유닛 모두를 친다
    s = base(cid, seed, K=20, prefix=prefix)
    rng = s.rng
    s.glow(120, '#bfe6ff', 0.4)
    for _ in range(70):
        a = rng.uniform(0, 6.28)
        l1, l2 = rng.uniform(10, 30), rng.uniform(70, 140)
        c = rng.choice(['#ffffff', '#bfe6ff', '#ffe29a'])
        s.add(f'<path d="M{CX + l1 * math.cos(a):.1f} {CY + l1 * math.sin(a):.1f} L{CX + l2 * math.cos(a):.1f} {CY + l2 * math.sin(a):.1f}" stroke="{c}" stroke-opacity="{rng.uniform(0.25, 0.7):.2f}" stroke-width="{rng.uniform(0.6, 1.8):.1f}"/>')
    _halo_glow(s, 44, '#ffffff', 0.95, 'gn')
    return s


def dm_neutron(cid, seed, prefix=True):
    # 중성자별: 아주 작은 별, 두 줄기 빛(펄서)과 자기장
    s = base(cid, seed, R=10, A=4, prefix=prefix)
    for k in (1, -1):
        s.add(f'<ellipse cx="{CX + k * 30}" cy="{CY}" rx="30" ry="18" fill="none" stroke="#8fd1ff" stroke-opacity="0.3" stroke-width="1"/>')
        s.add(f'<ellipse cx="{CX + k * 50}" cy="{CY}" rx="50" ry="30" fill="none" stroke="#8fd1ff" stroke-opacity="0.18" stroke-width="1"/>')
    s.add(f'<path d="M{CX} {CY} L{CX - 9} {CY - 170} L{CX + 9} {CY - 170} Z M{CX} {CY} L{CX - 9} {CY + 170} L{CX + 9} {CY + 170} Z" fill="#cfefff" opacity="0.45" filter="{s.u("b2")}" transform="rotate(24 {CX} {CY})"/>')
    _halo_glow(s, 26, '#cfefff', 0.95, 'gq')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="3.5" fill="#fff"/>')
    return s


def dm_hole(cid, seed, prefix=True):
    # 블랙홀: 검은 원, 빛의 고리, 강착 원반 (앞쪽 원반이 검은 원을 가로지른다)
    s = base(cid, seed, R=40, A=6, prefix=prefix)
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="96" ry="16" fill="none" stroke="#ffb36a" stroke-opacity="0.5" stroke-width="10" filter="{s.u("b2")}"/>')
    s.add(f'<path d="M{CX - 46} {CY - 4} A46 40 0 0 1 {CX + 46} {CY - 4}" fill="none" stroke="#ffd29a" stroke-opacity="0.75" stroke-width="7" filter="{s.u("b2")}"/>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="34" fill="#000"/>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="36" fill="none" stroke="#ffe2b0" stroke-width="1.6" stroke-opacity="0.9"/>')
    s.add(f'<path d="M{CX - 96} {CY} A96 16 0 0 0 {CX + 96} {CY}" fill="none" stroke="#ffcf8a" stroke-opacity="0.85" stroke-width="7" filter="{s.u("b2")}"/>')
    return s


# ── 전술 (강화처럼 바로 쓰는 카드) ──
def dm_transit(cid, seed, prefix=True):
    # 성간 이동: 렌즈 우물 둘을 별의 띠(웜홀)가 잇는다. 떠난 쪽은 흐리고 도착한 쪽이 밝다
    s = Sky(cid, seed, '옮기기', prefix)
    A, B = (92, 138), (208, 244)
    f = chain(hole(*A, 24, A=6, B=7), hole(*B, 24, A=6, B=7))
    s.grid(f, 0.22)
    s.stars(f, 1500)
    rng = s.rng
    P0, P1, P2, P3 = A, (215, 92), (85, 290), B
    ts = np.linspace(0.06, 0.94, 400)
    C = bez(P0, P1, P2, P3, ts)
    s.add(f'<path d="M{P0[0]} {P0[1]} C{P1[0]} {P1[1]} {P2[0]} {P2[1]} {P3[0]} {P3[1]}" fill="none" stroke="#9a7cff" stroke-opacity="0.28" stroke-width="16" filter="{s.u("b5")}"/>')
    # 띠의 별: 곡선 둘레로 흩어 놓고 도착 쪽으로 갈수록 크고 밝게
    pts, rs, ops = [], [], []
    for k in range(520):
        t = rng.uniform(0.04, 0.96)
        p = bez(P0, P1, P2, P3, [t])[0]
        q = bez(P0, P1, P2, P3, [min(t + 0.01, 1)])[0]
        tg = q - p
        nrm = np.array([-tg[1], tg[0]]) / (np.hypot(*tg) + 1e-9)
        w = 9 * math.sin(math.pi * t) + 2
        p = p + nrm * rng.normal(0, w * 0.45)
        if min(np.hypot(*(p - A)), np.hypot(*(p - B))) < 30:
            continue
        pts.append(p)
        rs.append(0.5 + 1.0 * t * rng.random())
        ops.append(0.35 + 0.6 * t)
    s.dots(pts, rs, '#f0eaff', ops, glow=('#b48cff', 1.6, 0.35))
    # 두 우물: 떠난 쪽 고리는 흐리고, 도착한 쪽은 밝게 다시 한 번
    for (x, y), op in ((A, 0.35), (B, 0.9)):
        s.add(f'<circle cx="{x}" cy="{y}" r="22" fill="#03030a"/>')
        s.add(f'<circle cx="{x}" cy="{y}" r="31" fill="none" stroke="#d9ccff" stroke-opacity="{op}" stroke-width="1.2"/>')
    s.add(f'<circle cx="{B[0]}" cy="{B[1]}" r="31" fill="none" stroke="#b48cff" stroke-opacity="0.7" stroke-width="5" filter="{s.u("b2")}"/>')
    return s


def dm_convection(cid, seed, prefix=True):
    # 대류: 별 원반 안에서 별빛 고리 둘이 맞돌며 아래의 것을 위로 퍼 올린다
    s = Sky(cid, seed, '자람', prefix)
    f = mass(CX, CY, 12)
    s.grid(f, 0.2)
    s.stars(f, 1500, keep=lambda x, y: (x - CX) ** 2 + (y - CY) ** 2 > 86 ** 2)
    rng = s.rng
    R = 84
    s.glow(104, '#ffb04a', 0.3)
    s.add(f'<defs><radialGradient id="{s.p}disk" cx="50%" cy="46%" r="55%"><stop offset="0" stop-color="#4a1610"/><stop offset="0.62" stop-color="#9c3418"/><stop offset="0.92" stop-color="#f08a34"/><stop offset="1" stop-color="#ffd27a"/></radialGradient>'
          f'<clipPath id="{s.p}clip"><circle cx="{CX}" cy="{CY}" r="{R}"/></clipPath></defs>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="{s.u("disk")}"/>')
    # 쌀알 무늬 (대류 세포의 윗면)
    g = []
    for _ in range(90):
        a = rng.uniform(0, 2 * math.pi)
        d = R * math.sqrt(rng.random())
        g.append(f'<circle cx="{CX + d * math.cos(a):.1f}" cy="{CY + d * math.sin(a):.1f}" r="{rng.uniform(4, 9):.1f}" fill="{rng.choice(["#d0602a", "#3a100c"])}" opacity="0.35"/>')
    s.add(f'<g clip-path="{s.u("clip")}" filter="{s.u("b2")}">' + ''.join(g) + '</g>')
    # 맞도는 고리 둘: 가운데로 오르고 가장자리로 내린다. 흐름 방향으로 점이 커진다
    for sx in (-1, 1):
        cx = CX + sx * 33
        ts = np.linspace(0, 2 * math.pi, 70, endpoint=False)
        pts, rs, ops = [], [], []
        for k, t in enumerate(ts):
            ang = -t if sx < 0 else t  # 왼쪽 고리는 시계 반대, 오른쪽은 시계 방향 → 가운데에서 위로
            x = cx + 26 * math.cos(ang + math.pi / 2 * sx)
            y = CY + 56 * math.sin(ang + math.pi / 2 * sx)
            ph = (k % 14) / 14
            pts.append((x, y))
            rs.append(0.7 + 1.6 * ph)
            ops.append(0.45 + 0.5 * ph)
        s.dots(pts, rs, '#fff8e4', ops, glow=('#ffd27a', 2.6, 0.6))
        # 맨 위의 갈매기표: 가운데 쪽에서 바깥으로 넘어간다
        x0 = cx - sx * 2
        s.add(f'<path d="M{x0 - sx * 6:.1f} {CY - 62} L{x0 + sx * 3:.1f} {CY - 56} L{x0 - sx * 6:.1f} {CY - 50}" fill="none" stroke="#fff6dc" stroke-opacity="0.85" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="#ffd9a0" stroke-opacity="0.5" stroke-width="1"/>')
    return s


def dm_fusion(cid, seed, prefix=True):
    # 핵융합: 두 별이 나선을 그리며 하나로 합쳐지는 순간의 섬광. 격자가 가운데로 오므라든다
    s = Sky(cid, seed, '자람', prefix)
    f = pinch(CX, CY, 0.42, 70)
    s.grid(f, 0.26)
    s.stars(f, 1500)
    pts, rs, ops = [], [], []
    for arm in (0, math.pi):
        for th in np.linspace(0, 1.7 * math.pi, 110):
            r = 96 * math.exp(-th / 2.05)
            if r < 15:
                continue
            a = th + arm + 0.4
            pts.append((CX + r * math.cos(a), CY + r * 0.86 * math.sin(a)))
            k = th / (1.7 * math.pi)
            rs.append(0.7 + 1.9 * k)
            ops.append(0.35 + 0.65 * k)
    s.glow(70, '#5fd0ff', 0.28)
    s.dots(pts, rs, '#eafcff', ops, glow=('#7fe0ff', 2.4, 0.5))
    s.glow(20, '#fff3c4', 0.85, 'b5')
    # 마주 다가온 두 별과 둘을 잇는 빛
    a = 0.4 + 1.7 * math.pi
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="22" ry="5" fill="#ffffff" opacity="0.85" filter="{s.u("b2")}" transform="rotate({math.degrees(a):.1f} {CX} {CY})"/>')
    for arm in (0, math.pi):
        x, y = CX + 17 * math.cos(a + arm), CY + 17 * 0.86 * math.sin(a + arm)
        s.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="9" fill="#9fe8ff" opacity="0.7" filter="{s.u("b2")}"/><circle cx="{x:.1f}" cy="{y:.1f}" r="4.4" fill="#ffffff"/>')
    s.add(f'<path d="M{CX - 44} {CY} H{CX + 44} M{CX} {CY - 44} V{CY + 44}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1"/>')
    return s


def dm_collapse(cid, seed, prefix=True):
    # 중력 붕괴: 시공간 격자가 깔때기로 꺼져 들고, 별들이 줄을 그으며 쏟아져 내린다
    s = Sky(cid, seed, '공격', prefix)
    rng = s.rng
    D, R0, TILT, TOP = 170.0, 46.0, 0.42, 150.0

    def proj(u, v):
        r = np.hypot(u, v)
        z = D / np.sqrt(1 + (r / R0) ** 2)
        return CX + u, TOP + v * TILT + z - D * 0.25

    # 배경의 먼 별 (깔때기 위 하늘)
    for _ in range(500):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        s.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="0.6" fill="#e9ecff" fill-opacity="{0.2 + 0.35 * rng.random():.2f}"/>')
    lines = []
    U = np.arange(-420, 421, 3.0)
    V = np.arange(-360, 700, 3.0)
    for horiz, gs in ((True, range(-360, 700, 20)), (False, range(-300, 301, 20))):
        for g in gs:
            u, v = (U, np.full(len(U), float(g))) if horiz else (np.full(len(V), float(g)), V)
            r = np.hypot(u, v)
            X, Y = proj(u, v)
            near = np.clip(1 - r / 160, 0, 1)
            op = 0.2 + 0.5 * float(near.max())
            seg = [(x, y) for x, y, rr in zip(X, Y, r) if rr > 7 and -30 < x < W + 30 and -30 < y < H + 30]
            if len(seg) > 1:
                lines.append(f'<polyline fill="none" stroke="#9aa6ff" stroke-opacity="{op:.2f}" stroke-width="0.8" points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in seg) + '"/>')
    s.add(''.join(lines))
    # 깔때기 둘레의 고리 (높이선)
    for rr in (30, 48, 72, 104, 150):
        th = np.linspace(0, 2 * math.pi, 120)
        X, Y = proj(rr * np.cos(th), rr * np.sin(th))
        s.add('<polyline fill="none" stroke="#c7b0ff" stroke-opacity="0.32" stroke-width="0.9" points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in zip(X, Y)) + '"/>')
    # 쏟아져 내리는 별: 깔때기 면 위를 안쪽으로 긋는 줄, 깊을수록 밝다
    heads = []
    for _ in range(120):
        a = rng.uniform(0, 2 * math.pi)
        r1 = rng.uniform(16, 160)
        r0 = r1 * rng.uniform(0.6, 0.82)
        X1, Y1 = proj(r1 * math.cos(a), r1 * math.sin(a))
        X0, Y0 = proj(r0 * math.cos(a), r0 * math.sin(a))
        k = 1 - r1 / 160
        s.add(f'<path d="M{float(X1):.1f} {float(Y1):.1f} L{float(X0):.1f} {float(Y0):.1f}" stroke="#ffd9b8" stroke-opacity="{0.2 + 0.5 * k:.2f}" stroke-width="{0.5 + 0.7 * k:.1f}" stroke-linecap="round"/>')
        heads.append((float(X0), float(Y0), k))
    s.dots([(x, y) for x, y, _ in heads], [0.8 + 1.2 * k for *_, k in heads], '#fff4e6', [0.5 + 0.5 * k for *_, k in heads], glow=('#ffb08a', 1.8, 0.4))
    bx, by = proj(np.array([0.0]), np.array([0.0]))
    bx, by = float(bx[0]), float(by[0])
    s.add(f'<ellipse cx="{bx}" cy="{by - 6}" rx="22" ry="9" fill="#ff6a5a" opacity="0.6" filter="{s.u("b5")}"/>')
    s.add(f'<ellipse cx="{bx}" cy="{by - 6}" rx="9" ry="4" fill="#000"/>')
    s.add(f'<ellipse cx="{bx}" cy="{by - 6}" rx="10" ry="4.6" fill="none" stroke="#ffd2b0" stroke-opacity="0.8" stroke-width="0.9"/>')
    return s


def dm_dilation(cid, seed, prefix=True):
    # 사건의 지평선: 검은 원과 가는 빛의 고리. 둘레의 별은 늘어진 채 멈추고, 시계 눈금이 고리를 두른다
    s = Sky(cid, seed, '방어', prefix)
    R = 40
    f = hole(CX, CY, R, A=6, B=6)
    s.grid(f, 0.2)
    rng = s.rng
    S = np.column_stack([rng.uniform(-20, W + 20, 1700), rng.uniform(-20, H + 20, 1700)])
    T, ins = f(S)
    arcs = []
    for (x, y), i in zip(T, ins):
        if i:
            continue
        d = math.hypot(x - CX, y - CY)
        a = math.atan2(y - CY, x - CX)
        op = 0.35 + 0.4 * rng.random()
        if d < 128:
            k = (1 - (d - R) / (128 - R)) ** 1.6
            da = (0.04 + 0.5 * k) * (0.6 + 0.8 * rng.random())
            x0, y0 = CX + d * math.cos(a - da), CY + d * math.sin(a - da)
            x1, y1 = CX + d * math.cos(a + da), CY + d * math.sin(a + da)
            arcs.append(f'<path d="M{x0:.1f} {y0:.1f} A{d:.1f} {d:.1f} 0 0 1 {x1:.1f} {y1:.1f}" fill="none" stroke="#e9ecff" stroke-opacity="{min(1, op + 0.25 * k):.2f}" stroke-width="{0.6 + 0.5 * k:.1f}" stroke-linecap="round"/>')
        else:
            s.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="0.6" fill="#e9ecff" fill-opacity="{op:.2f}"/>')
    s.add(''.join(arcs))
    # 멈춘 시계: 고리를 두른 눈금 열둘 (맨 위만 길게)
    t = []
    for k in range(12):
        a = -math.pi / 2 + k * math.pi / 6
        r0, r1 = (62, 76) if k == 0 else (66, 72)
        t.append(f'M{CX + r0 * math.cos(a):.1f} {CY + r0 * math.sin(a):.1f} L{CX + r1 * math.cos(a):.1f} {CY + r1 * math.sin(a):.1f}')
    s.add(f'<path d="{" ".join(t)}" stroke="#d6defc" stroke-opacity="0.55" stroke-width="1.4" stroke-linecap="round"/>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="{R + 4}" fill="none" stroke="#ffb36a" stroke-opacity="0.65" stroke-width="6" filter="{s.u("b2")}"/>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="#000"/>')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="{R + 3}" fill="none" stroke="#fff1d6" stroke-opacity="0.95" stroke-width="1.5"/>')
    return s


# ── 건축물 (천체) ──
def dm_eta(cid, seed, prefix=True):
    # 에타 카리나이: 대분출로 뿜은 두 엽의 성운(호문쿨루스)과 가운데 밝은 별
    s = Sky(cid, seed, '방어', prefix)
    f = mass(CX, CY, 8)
    s.grid(f, 0.2)
    s.stars(f, 1500)
    rng = s.rng
    rot = math.radians(-32)
    ax = np.array([math.sin(-rot), math.cos(-rot)])  # 엽의 축 (아래위로 기운)
    ax = np.array([math.cos(rot + math.pi / 2), math.sin(rot + math.pi / 2)])
    s.glow(96, '#ff9a7a', 0.18)
    for sgn in (-1, 1):
        cx, cy = CX + sgn * 54 * ax[0], CY + sgn * 54 * ax[1]
        s.add(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="42" ry="50" fill="#ffc9a0" opacity="0.28" filter="{s.u("b10")}" transform="rotate({math.degrees(rot):.1f} {cx:.1f} {cy:.1f})"/>')
        pts, rs, ops, cs = [], [], [], []
        for _ in range(520):
            t = rng.uniform(0, 2 * math.pi)
            q = math.sqrt(rng.random()) ** 0.35  # 껍질 쪽으로 몰린다
            px, py = 42 * q * math.cos(t), 50 * q * math.sin(t)
            c, si = math.cos(rot), math.sin(rot)
            x, y = cx + px * c - py * si, cy + px * si + py * c
            # 가운데 별 쪽(허리)은 좁게
            if math.hypot(x - CX, y - CY) < 12:
                continue
            pts.append((x, y))
            rs.append(0.4 + 0.9 * rng.random())
            ops.append(0.35 + 0.55 * q)
            cs.append(rng.choice(['#ffe6cc', '#ffd0b0', '#ffb6a0', '#fff4e6']))
        s.dots(pts, rs, cs, ops)
    # 적도의 치마: 축에 수직인 얇은 원반
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="70" ry="7" fill="#ffd9b8" opacity="0.4" filter="{s.u("b2")}" transform="rotate({math.degrees(rot):.1f} {CX} {CY})"/>')
    s.glow(18, '#ffffff', 0.9, 'b5')
    s.add(f'<circle cx="{CX}" cy="{CY}" r="4" fill="#fff"/>')
    s.add(f'<path d="M{CX - 22} {CY} H{CX + 22} M{CX} {CY - 22} V{CY + 22}" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1"/>')
    return s


def dm_pillars(cid, seed, prefix=True):
    # 창조의 기둥 (2026-12-07, 에타 카리나이에서 바꿈): 독수리 성운의 짙은 가스 기둥 셋. 뒤에서 비친 테두리가 빛나고,
    # 기둥 끝에서 갓 태어난 별(원시별)이 반짝인다. 기둥도 점(먼지)으로 짓는다
    s = Sky(cid, seed, '방어', prefix)
    f = mass(CX, CY + 30, 6)
    s.grid(f, 0.18)
    s.stars(f, 1300)
    rng = s.rng
    # 뒤를 비추는 성운 빛 (청록과 금빛)
    s.add(f'<ellipse cx="{CX + 10}" cy="{CY - 40}" rx="120" ry="90" fill="#3fa79a" opacity="0.22" filter="{s.u("b10")}"/>')
    s.add(f'<ellipse cx="{CX - 30}" cy="{CY + 10}" rx="80" ry="70" fill="#e0b070" opacity="0.14" filter="{s.u("b10")}"/>')
    # 기둥: (밑 x, 밑 너비, 끝 y, 기울기, 머리 너비). 끝으로 갈수록 가늘다가 머리가 둥글게 부푼다
    cols = [(CX - 50, 50, 58, 22, 30), (CX + 22, 40, 124, 10, 24), (CX + 76, 30, 196, -6, 18)]
    base_y = H - 40
    # 기둥이 솟는 밑의 먼지 언덕
    s.add(f'<ellipse cx="{CX}" cy="{base_y + 10}" rx="160" ry="34" fill="#22150f" fill-opacity="0.8" filter="{s.u("b5")}"/>')
    for bx, bw, ty, lean, hw in cols:
        n = 40
        ph1, ph2 = rng.uniform(0, 6.3), rng.uniform(0, 6.3)
        left, right = [], []
        for k in range(n + 1):
            t = k / n  # 0 밑 → 1 끝
            y = base_y + (ty - base_y) * t
            w = bw * (1 - 0.5 * t) + hw * 0.55 * math.exp(-(((t - 0.9) / 0.09) ** 2))
            cx = bx + lean * t * t + 3 * math.sin(t * 5 + bx)
            left.append((cx - w / 2 + 2.2 * math.sin(t * 23 + ph1), y))
            right.append((cx + w / 2 + 2.2 * math.sin(t * 19 + ph2), y))
        tip = (bx + lean + 3 * math.sin(5 + bx), ty - hw * 0.35)
        poly = left + [tip] + right[::-1]
        d = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in poly) + ' Z'
        # 빛나는 테두리 (뒤에서 비친 가장자리)
        s.add(f'<path d="{d}" fill="none" stroke="#ffd9a0" stroke-opacity="0.5" stroke-width="6" filter="{s.u("b5")}"/>')
        s.add(f'<path d="{d}" fill="#22150f" fill-opacity="0.85" filter="{s.u("b2")}"/>')
        s.add(f'<path d="{d}" fill="none" stroke="#ffe7c2" stroke-opacity="0.45" stroke-width="0.8"/>')
        # 먼지 점: 기둥 안쪽, 가장자리일수록 밝다
        pts, rs, cs, ops = [], [], [], []
        for _ in range(int(260 * bw / 40)):
            t = rng.random() ** 0.8
            y = base_y + (ty - base_y) * t
            w = bw * (1 - 0.5 * t) + hw * 0.55 * math.exp(-(((t - 0.9) / 0.09) ** 2))
            cx = bx + lean * t * t + 3 * math.sin(t * 5 + bx)
            u = rng.uniform(-0.5, 0.5)
            edge = abs(u) * 2
            pts.append((cx + u * w, y))
            rs.append(0.4 + 0.7 * rng.random())
            cs.append(rng.choice(['#8a5a3a', '#a06a44', '#6a4430']) if edge < 0.75 else rng.choice(['#ffd9a0', '#ffe9c8', '#ffcf9a']))
            ops.append(0.2 + 0.55 * edge)
        s.dots(pts, rs, cs, ops)
        # 머리에서 갓 태어난 별 (원시별)
        sx, sy = tip[0] + rng.uniform(-3, 3), tip[1] + hw * 0.3
        s.add(f'<defs><radialGradient id="{s.p}tip{int(bx)}"><stop offset="0" stop-color="#fff4e6" stop-opacity="0.8"/><stop offset="0.4" stop-color="#fff4e6" stop-opacity="0.3"/><stop offset="1" stop-color="#fff4e6" stop-opacity="0"/></radialGradient></defs>')
        s.add(f'<circle cx="{sx:.1f}" cy="{sy:.1f}" r="13" fill="{s.u("tip" + str(int(bx)))}"/>')
        s.add(f'<circle cx="{sx:.1f}" cy="{sy:.1f}" r="1.8" fill="#ffffff"/>')
        s.add(f'<path d="M{sx - 8:.1f} {sy:.1f} H{sx + 8:.1f} M{sx:.1f} {sy - 8:.1f} V{sy + 8:.1f}" stroke="#ffffff" stroke-opacity="0.6" stroke-width="0.8"/>')
    return s


def dm_casa(cid, seed, prefix=True):
    # 카시오페이아 A (2026-12-07, 안드로메다 자리): 초신성이 찢어 놓은 잔해. 고른 고리(백색왜성의 행성상 성운, 암흑 헤일로의 별 고리)와
    # 갈리게 일그러지고 한쪽이 터진 껍질을, 바깥으로 뻗는 불꽃 같은 가닥(짧은 선)으로 짓는다. 양쪽으로 뿜은 줄기와 비낀 중성자별
    s = Sky(cid, seed, '공격', prefix)
    f = mass(CX, CY, 7)
    s.grid(f, 0.18)
    s.stars(f, 1200)
    rng = s.rng
    s.add(f'<ellipse cx="{CX - 6}" cy="{CY + 4}" rx="112" ry="98" fill="#ff7a4a" opacity="0.16" filter="{s.u("b10")}"/>')
    s.add(f'<ellipse cx="{CX + 10}" cy="{CY - 8}" rx="70" ry="64" fill="#9a5cff" opacity="0.12" filter="{s.u("b10")}"/>')
    # 일그러진 껍질의 반지름: 방향마다 다르고, 남서쪽은 찢어져 비었다
    def rad(a):
        return 74 + 14 * math.sin(2 * a + 0.7) + 9 * math.sin(3 * a + 2.1) + 6 * math.sin(5 * a)
    gap = math.radians(135)
    lines, cols, ws, ops = [], [], [], []
    for _ in range(260):
        a = rng.uniform(0, 2 * math.pi)
        da = (a - gap + math.pi) % (2 * math.pi) - math.pi
        if abs(da) < 0.35 and rng.random() < 0.85:
            continue
        r0 = rad(a) + rng.normal(0, 7)
        ln = rng.uniform(6, 22)  # 바깥으로 뻗는 가닥
        a2 = a + rng.normal(0, 0.05)
        x1, y1 = CX + r0 * math.cos(a), CY + r0 * math.sin(a)
        x2, y2 = CX + (r0 + ln) * math.cos(a2), CY + (r0 + ln) * math.sin(a2)
        lines.append((x1, y1, x2, y2))
        cols.append(rng.choice(['#ffb36a', '#ff8a5a', '#ffd29a', '#9fe6c8', '#ff9ac8', '#fff1d6']))
        ws.append(0.6 + 1.2 * rng.random())
        ops.append(0.35 + 0.5 * rng.random())
    s.add('<g stroke-linecap="round">' + ''.join(f'<path d="M{x1:.1f} {y1:.1f} L{x2:.1f} {y2:.1f}" stroke="{c}" stroke-width="{w:.2f}" stroke-opacity="{o:.2f}"/>' for (x1, y1, x2, y2), c, w, o in zip(lines, cols, ws, ops)) + '</g>')
    # 안쪽의 엷은 잔해 점
    pts, rs, cs, po = [], [], [], []
    for _ in range(500):
        a = rng.uniform(0, 2 * math.pi)
        r = rad(a) * math.sqrt(rng.random()) * 0.95
        pts.append((CX + r * math.cos(a), CY + r * math.sin(a)))
        rs.append(0.35 + 0.5 * rng.random())
        cs.append(rng.choice(['#ffcf9a', '#c8a0ff', '#ffb0a0']))
        po.append(0.15 + 0.3 * rng.random())
    # 양쪽으로 뿜은 줄기 (북동쪽이 길고 남서쪽이 짧다)
    for ja, L in ((math.radians(-48), 78), (math.radians(132), 40)):
        for _ in range(int(L * 3)):
            t = rng.random()
            r = rad(ja) - 4 + t * L
            a = ja + rng.normal(0, 0.05 * (1 - 0.5 * t))
            pts.append((CX + r * math.cos(a), CY + r * math.sin(a)))
            rs.append(0.4 + 0.6 * rng.random())
            cs.append(rng.choice(['#ffe9c2', '#ffb36a']))
            po.append(0.25 + 0.55 * (1 - t))
    s.dots(pts, rs, cs, po)
    # 중성자별: 가운데서 조금 비낀 작은 푸른빛 점과 가는 십자
    nx, ny = CX + 10, CY + 8
    s.add(f'<defs><radialGradient id="{s.p}nsg"><stop offset="0" stop-color="#bfe8ff" stop-opacity="0.8"/><stop offset="0.4" stop-color="#bfe8ff" stop-opacity="0.3"/><stop offset="1" stop-color="#bfe8ff" stop-opacity="0"/></radialGradient></defs>')
    s.add(f'<circle cx="{nx}" cy="{ny}" r="14" fill="{s.u("nsg")}"/>')
    s.add(f'<circle cx="{nx}" cy="{ny}" r="2" fill="#ffffff"/>')
    s.add(f'<path d="M{nx - 10} {ny} H{nx + 10} M{nx} {ny - 10} V{ny + 10}" stroke="#bfe8ff" stroke-opacity="0.7" stroke-width="0.8"/>')
    return s


def dm_andromeda(cid, seed, prefix=True):
    # 안드로메다: 기운 나선 은하. 노란 팽대부와 푸른 팔, 곁의 작은 은하 둘
    s = Sky(cid, seed, '공격', prefix)  # 2026-12-07 밤 효과: 초신성·중성자별 효과 +2 (공격 계열)
    f = mass(CX, CY, 8)
    s.grid(f, 0.2)
    s.stars(f, 1400)
    rng = s.rng
    rot = math.radians(-34)
    inc = 0.4
    c, si = math.cos(rot), math.sin(rot)

    def tf(x, y):
        y = y * inc
        return CX + x * c - y * si, CY + x * si + y * c

    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="128" ry="{128 * inc:.0f}" fill="#9fb4ff" opacity="0.22" filter="{s.u("b10")}" transform="rotate({math.degrees(rot):.1f} {CX} {CY})"/>')
    pts, rs, ops, cs = [], [], [], []
    for arm in (0, math.pi):
        for _ in range(620):
            th = rng.uniform(0.4, 3.4 * math.pi)
            r = 9 * math.exp(0.235 * th)
            if r > 124:
                continue
            a = th + arm + rng.normal(0, 0.16)
            rr = r + rng.normal(0, 3 + r * 0.06)
            x, y = tf(rr * math.cos(a), rr * math.sin(a))
            pts.append((x, y))
            rs.append(0.4 + 0.9 * rng.random())
            ops.append(0.45 + 0.5 * rng.random())
            cs.append('#ffb3cf' if rng.random() < 0.06 else rng.choice(['#cfe0ff', '#bcd4ff', '#e8f0ff']))
    for _ in range(700):  # 원반의 고른 별
        r = rng.exponential(34)
        if r > 128:
            continue
        a = rng.uniform(0, 2 * math.pi)
        x, y = tf(r * math.cos(a), r * math.sin(a))
        pts.append((x, y))
        rs.append(0.4 + 0.5 * rng.random())
        ops.append(0.25 + 0.45 * rng.random())
        cs.append('#dfe6ff')
    s.dots(pts, rs, cs, ops)
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="30" ry="18" fill="#ffe2a8" opacity="0.75" filter="{s.u("b5")}" transform="rotate({math.degrees(rot):.1f} {CX} {CY})"/>')
    s.add(f'<ellipse cx="{CX}" cy="{CY}" rx="10" ry="6" fill="#fff6dc" transform="rotate({math.degrees(rot):.1f} {CX} {CY})"/>')
    for x, y, r in ((96, 132, 5), (212, 262, 7)):
        s.add(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 0.7:.1f}" fill="#fff0d0" opacity="0.6" filter="{s.u("b2")}"/>')
        s.add(f'<circle cx="{x}" cy="{y}" r="1.4" fill="#fff"/>')
    return s


def dm_betelgeuse(cid, seed, prefix=True):
    # 베텔게우스: 오리온의 어깨. 별자리 선 끝의 거대한 붉은 초거성, 큰 대류 얼룩과 아래를 가린 먼지(대감광)
    s = Sky(cid, seed, '자람', prefix)  # 2026-12-06 효과를 안드로메다와 바꿈: 이 땅의 헤일로 성장 +1
    R = 76
    bx, by = 124, 162
    f = mass(bx, by, 22)
    s.grid(f, 0.18)
    s.stars(f, 1500, keep=lambda x, y: (x - bx) ** 2 + (y - by) ** 2 > (R + 2) ** 2)
    rng = s.rng
    # 오리온 별자리 (거울에 비친 하늘 지도처럼): 어깨 둘, 허리띠 셋, 발 둘
    bel, belt, saiph, rigel = (232, 146), [(162, 254), (184, 247), (206, 240)], (140, 334), (238, 326)
    edge = lambda p: (bx + (R + 6) * (p[0] - bx) / math.hypot(p[0] - bx, p[1] - by), by + (R + 6) * (p[1] - by) / math.hypot(p[0] - bx, p[1] - by))
    segs = [(edge(belt[0]), belt[0]), (edge(bel), bel), (bel, belt[2]), (belt[0], belt[1]), (belt[1], belt[2]), (belt[0], saiph), (belt[2], rigel)]
    s.add('<path d="' + ' '.join(f'M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}' for a, b in segs) + '" stroke="#d6defc" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="3 3"/>')
    for (x, y), r in [(bel, 2.6)] + [(p, 2.2) for p in belt] + [(saiph, 2.2), (rigel, 3)]:
        s.add(f'<circle cx="{x}" cy="{y}" r="{r * 2.6:.1f}" fill="#bcd8ff" opacity="0.55" filter="{s.u("b2")}"/><circle cx="{x}" cy="{y}" r="{r}" fill="#f4f8ff"/>')
    s.glow(102, '#ff5a3a', 0.3, cx=bx, cy=by - 4)
    s.add(f'<defs><radialGradient id="{s.p}disk" cx="42%" cy="38%" r="66%"><stop offset="0" stop-color="#ffb070"/><stop offset="0.6" stop-color="#d2442a"/><stop offset="1" stop-color="#6e161a"/></radialGradient>'
          f'<clipPath id="{s.p}clip"><circle cx="{bx}" cy="{by}" r="{R}"/></clipPath></defs>')
    s.add(f'<circle cx="{bx}" cy="{by}" r="{R}" fill="{s.u("disk")}"/>')
    g = []
    for dx, dy, r, col, op in ((-22, -24, 24, '#ffd29a', 0.55), (30, -2, 19, '#ffbf80', 0.45), (2, 34, 26, '#9a2a20', 0.5), (34, 40, 17, '#ffb070', 0.35), (-34, 14, 14, '#ff9a5a', 0.4)):
        g.append(f'<circle cx="{bx + dx}" cy="{by + dy}" r="{r}" fill="{col}" opacity="{op}"/>')
    for _ in range(32):
        a = rng.uniform(0, 2 * math.pi)
        d = R * math.sqrt(rng.random())
        g.append(f'<circle cx="{bx + d * math.cos(a):.1f}" cy="{by + d * math.sin(a):.1f}" r="{rng.uniform(5, 10):.1f}" fill="{rng.choice(["#ffb070", "#8a2420"])}" opacity="0.28"/>')
    s.add(f'<g clip-path="{s.u("clip")}" filter="{s.u("b5")}">' + ''.join(g) + '</g>')
    # 대감광: 아래쪽을 덮은 먼지 구름
    s.add(f'<g clip-path="{s.u("clip")}"><ellipse cx="{bx - 6}" cy="{by + 54}" rx="82" ry="40" fill="#1e0a10" opacity="0.6" filter="{s.u("b10")}"/></g>')
    s.add(f'<circle cx="{bx}" cy="{by}" r="{R}" fill="none" stroke="#ffb27a" stroke-opacity="0.35" stroke-width="1"/>')
    return s


def dm_sgra(cid, seed, prefix=True):
    # 궁수자리 A*: 은하 한가운데의 검은 구멍과 빛의 고리, 그 둘레를 길쭉하게 도는 S 별들의 궤도
    s = Sky(cid, seed, '공격', prefix)
    R = 20
    cy = CY - 4
    f = hole(CX, cy, R, A=5, B=6)
    s.grid(f, 0.2)
    s.stars(f, 1500, rim=False)
    rng = s.rng
    # 궤도: 초점 하나를 구멍에 둔 타원 (a, 이심률, 기울기)
    orbits = [(70, 0.86, 20), (60, 0.62, 128), (74, 0.74, 236), (52, 0.8, 300), (66, 0.55, 74), (46, 0.7, 176)]
    for k, (a, e, ang) in enumerate(orbits):
        b = a * math.sqrt(1 - e * e)
        th = math.radians(ang)
        ox, oy = CX - a * e * math.cos(th), cy - a * e * math.sin(th)  # 타원 가운데 (초점이 구멍)
        dash = '' if k % 2 == 0 else ' stroke-dasharray="2 3"'
        s.add(f'<ellipse cx="{ox:.1f}" cy="{oy:.1f}" rx="{a}" ry="{b:.1f}" fill="none" stroke="#ecdccd" stroke-opacity="0.6" stroke-width="1.1"{dash} transform="rotate({ang} {ox:.1f} {oy:.1f})"/>')
        # 궤도 위의 별과 꼬리
        t0 = rng.uniform(0, 2 * math.pi)
        pts = ellipse_pts(ox, oy, a, b, th, [t0 - 0.05 * j for j in range(9)])
        s.dots(pts[1:], [1.2 - 0.1 * j for j in range(8)], '#fff3e0', [0.7 - 0.07 * j for j in range(8)])
        x, y = pts[0]
        s.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="6" fill="#bfe0ff" opacity="0.7" filter="{s.u("b2")}"/><circle cx="{x:.1f}" cy="{y:.1f}" r="2.6" fill="#fff"/>')
    # 빛의 고리: 아래가 더 밝다
    s.add(f'<circle cx="{CX}" cy="{cy}" r="{R + 7}" fill="none" stroke="#ff9a4a" stroke-opacity="0.75" stroke-width="9" filter="{s.u("b2")}"/>')
    s.add(f'<path d="M{CX - R - 7} {cy + 2} A{R + 7} {R + 7} 0 0 0 {CX + R + 7} {cy + 2}" fill="none" stroke="#ffe0a8" stroke-opacity="0.9" stroke-width="6" filter="{s.u("b2")}"/>')
    s.add(f'<circle cx="{CX}" cy="{cy}" r="{R}" fill="#000"/>')
    s.add(f'<circle cx="{CX}" cy="{cy}" r="{R + 3}" fill="none" stroke="#fff0d6" stroke-opacity="0.9" stroke-width="1.2"/>')
    return s


# ── 지휘관 초상: 사일로 ──
def smin(a, b, k):
    return -k * np.log(np.exp(-a / k) + np.exp(-b / k))


def ell_sdf(P, cx, cy, rx, ry):
    q = np.column_stack([(P[:, 0] - cx) / rx, (P[:, 1] - cy) / ry])
    return (np.sqrt((q ** 2).sum(1)) - 1) * min(rx, ry)


# 실루엣 조각: (cx, cy, rx, ry). 두건, 목(망토 깃), 어깨 둘, 몸통
BUST = {'hood': (150, 142, 58, 72), 'neck': (150, 228, 44, 26), 'sl': (88, 292, 62, 40), 'sr': (212, 292, 62, 40), 'torso': (150, 380, 116, 130)}


def bust_sdf(P):
    e = {k: ell_sdf(P, *v) for k, v in BUST.items()}
    body = smin(smin(e['sl'], e['sr'], 18), e['torso'], 20)
    return smin(smin(e['hood'], e['neck'], 14), body, 26)


def contour(sdf, x0=-20, x1=W + 20, y0=-20, y1=H + 140, step=2.0):
    """sdf = 0 인 윤곽선을 칸 나누기(marching squares)로 따서 닫힌 꺾은선들로 돌려준다"""
    xs = np.arange(x0, x1 + step, step)
    ys = np.arange(y0, y1 + step, step)
    GX, GY = np.meshgrid(xs, ys)
    V = sdf(np.column_stack([GX.ravel(), GY.ravel()])).reshape(GX.shape)
    segs = []

    def cut(pa, pb, va, vb):
        t = va / (va - vb)
        return (round(pa[0] + (pb[0] - pa[0]) * t, 3), round(pa[1] + (pb[1] - pa[1]) * t, 3))

    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            c = [(xs[i], ys[j]), (xs[i + 1], ys[j]), (xs[i + 1], ys[j + 1]), (xs[i], ys[j + 1])]
            v = [V[j, i], V[j, i + 1], V[j + 1, i + 1], V[j + 1, i]]
            pts = []
            for k in range(4):
                a, b = k, (k + 1) % 4
                if (v[a] < 0) != (v[b] < 0):
                    pts.append(cut(c[a], c[b], v[a], v[b]))
            if len(pts) == 2:
                segs.append((pts[0], pts[1]))
            elif len(pts) == 4:
                segs.append((pts[0], pts[1]))
                segs.append((pts[2], pts[3]))
    # 끝점이 같은 조각을 이어 꺾은선으로
    nxt = {}
    for a, b in segs:
        nxt.setdefault(a, []).append(b)
        nxt.setdefault(b, []).append(a)
    seen, lines = set(), []
    for start in list(nxt):
        if start in seen:
            continue
        line, cur, prev = [start], start, None
        seen.add(start)
        while True:
            cand = [q for q in nxt[cur] if q != prev and q not in seen]
            if not cand:
                break
            prev, cur = cur, cand[0]
            seen.add(cur)
            line.append(cur)
        if len(line) > 8:
            lines.append(line)
    return lines


def hero_dark(cid, seed, prefix=True):
    # 사일로: 보이지 않는 두건 쓴 인물. 별과 격자가 그 둘레로 휘어 실루엣만 드러나고, 두건 속 어둠에 차가운 눈빛 둘
    s = Sky(cid, seed, 'unit', prefix)
    f = shape(bust_sdf, A=5, B=7, L=24)
    s.grid(f, 0.24)
    ring = s.stars(f, 2600, rim=False)
    # 둘레 고리: 밀려난 별을 솎아 고리처럼 (너무 빽빽하지 않게)
    rng = s.rng
    lines = contour(bust_sdf)
    # 실루엣 안: 아주 어두운 공허 (윤곽선 그대로 채운다)
    s.add('<path fill="#020309" fill-opacity="0.7" d="' + ' '.join('M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in ln) + ' Z' for ln in lines) + '"/>')
    # 둘레 고리: 렌즈로 밀려난 별 (솎아서) + 윤곽을 따라 고르게 쌓인 별빛 (아인슈타인 고리)
    keep = [p for p in ring if rng.random() < 0.4 and bust_sdf(np.array([p]))[0] > 1]
    for ln in lines:
        L = np.array(ln)
        seg = np.hypot(*np.diff(L, axis=0).T)
        acc = np.concatenate([[0], np.cumsum(seg)])
        for d in np.arange(rng.uniform(0, 4), acc[-1], 4.2):
            k = min(np.searchsorted(acc, d), len(L) - 1)
            x, y = L[k]
            if not (8 < x < W - 8 and 8 < y < H - 8):
                continue
            g = L[min(k + 1, len(L) - 1)] - L[max(k - 1, 0)]
            nrm = np.array([g[1], -g[0]]) / (np.hypot(*g) + 1e-9)
            q = np.array([x, y]) + nrm * rng.uniform(-1.5, 1.5)
            q2 = q + nrm * 6
            if bust_sdf(np.array([q2]))[0] < bust_sdf(np.array([q]))[0]:
                nrm = -nrm
            keep.append(tuple(q + nrm * (5 + rng.exponential(2.5))))
    s.add(f'<g filter="{s.u("b2")}" opacity="0.75">' + ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="1.7" fill="{RIM}"/>' for x, y in keep) + '</g>')
    s.add(''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="0.8" fill="#fff" fill-opacity="0.9"/>' for x, y in keep))
    # 두건의 얼굴 자리는 더 검게
    s.add(f'<defs><radialGradient id="{s.p}face" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#000000"/><stop offset="1" stop-color="#05060f"/></radialGradient></defs>')
    s.add(f'<ellipse cx="150" cy="156" rx="35" ry="44" fill="{s.u("face")}"/>')
    s.add(f'<ellipse cx="150" cy="156" rx="37" ry="46" fill="none" stroke="#6f68b8" stroke-opacity="0.45" stroke-width="1.2"/>')
    # 눈빛: 가늘고 차가운 두 점
    for x in (135, 165):
        s.add(f'<ellipse cx="{x}" cy="152" rx="8" ry="3.4" fill="#9fc4ff" opacity="0.7" filter="{s.u("b2")}"/>')
        s.add(f'<ellipse cx="{x}" cy="152" rx="4.6" ry="1.4" fill="#eef5ff"/>')
    # 가슴의 브로치: 작은 아인슈타인 고리
    s.add(f'<circle cx="150" cy="250" r="9" fill="none" stroke="{RIM}" stroke-opacity="0.8" stroke-width="3" filter="{s.u("b2")}"/>')
    s.add(f'<circle cx="150" cy="250" r="8" fill="none" stroke="#f2ecff" stroke-width="1"/>')
    s.add(f'<circle cx="150" cy="250" r="5" fill="#000"/>')
    return s


CARDS = {
    # 헤일로 (유닛, 시드 1~7: 처음 시안과 같은 그림)
    'dm_halo': (dm_halo, 1),
    'dm_cloud': (dm_cloud, 2),
    'dm_protostar': (dm_protostar, 3),
    'dm_mainseq': (dm_mainseq, 4),
    'dm_giant': (dm_giant, 5),
    'dm_supergiant': (dm_supergiant, 6),
    'dm_hypergiant': (dm_hypergiant, 7),
    # 백색왜성 (쓰러진 주계열성·거성이 남긴다, 2026-12-06. 2026-12-17 한 종류로)
    'dm_dwarf': (dm_dwarf, 9),
    # 별의 죽음 (다 자란 헤일로가 남기고 한 페이스 뒤에 터진다, 2026-12-06. 처음 시안의 시드 8·9·11)
    'dm_nova': (dm_nova, 8),
    # 초신성 폭발 (2026-12-17: 초거성이 터지며 손에 남기는 전술) — 초신성과 같은 그림
    'dm_burst': (dm_nova, 8),
    'dm_neutron': (dm_neutron, 9),
    'dm_hole': (dm_hole, 11),
    # 건축물 2x
    'dm_eta': (dm_pillars, 21),  # 2026-12-07 에타 카리나이 → 창조의 기둥 (id는 그대로)
    'dm_andromeda': (dm_casa, 22),  # 2026-12-07 안드로메다 → 카시오페이아 A (id는 그대로)
    'dm_betelgeuse': (dm_betelgeuse, 23),
    'dm_sgra': (dm_sgra, 24),
    # 전술 3x
    'dm_transit': (dm_transit, 31),
    'dm_convection': (dm_convection, 32),
    'dm_fusion': (dm_fusion, 33),
    'dm_collapse': (dm_collapse, 34),
    'dm_dilation': (dm_dilation, 35),
    # 지휘관
    'hero_dark': (hero_dark, 51),
}


def render(cid, prefix=True):
    fn, seed = CARDS[cid]
    return fn(cid, seed, prefix).frame()


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(CARDS)
    os.makedirs(out, exist_ok=True)
    for cid in only:
        with open(os.path.join(out, f'{cid}.svg'), 'w') as fh:
            fh.write(render(cid))
    print(f'{len(only)}장 → {out}')
