# 첫 화면 오른쪽 물건 넷 (2026-12-20 만든 사람: 사람이 오래 공들인 만화풍 일러스트): 생성기 (viewBox 120x100, 빛은 왼쪽 위)
# 사용: python3 scripts/props.py → client/props-art.ts 를 다시 쓴다
# 층: 탁자 그림자(접촉 그림자) → 기본색 → 그늘 → 깊은 그늘 → 반사광(탁자에서 올라오는 따뜻한 빛) → 하이라이트 → 반짝임 → 먹선
import math, random

INK = '#24130a'
def O(w=2.4):
    return f'stroke="{INK}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"'
def f(x):
    return f'{x:.1f}'
def P(pts, close=True):
    return 'M' + ' L'.join(f'{f(x)} {f(y)}' for x, y in pts) + (' Z' if close else '')
def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
def sparkle(x, y, r, fill='#fffbe0', w=1.2):
    pts = []
    for k in range(8):
        a = -math.pi / 2 + k * math.pi / 4
        rr = r if k % 2 == 0 else r * 0.28
        pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    return f'<path d="{P(pts)}" fill="{fill}" stroke="{INK}" stroke-width="{w}" stroke-linejoin="round"/>'

def contact(cx, cy, rx, ry, dx=6, op=.42):
    # 접촉 그림자: 넓고 옅은 그림자(빛 반대쪽으로 밀림) + 닿은 자리의 진한 그림자
    return (f'<ellipse cx="{f(cx + dx)}" cy="{f(cy + 1)}" rx="{f(rx * 1.05)}" ry="{f(ry * 1.15)}" fill="#000" opacity="{op * .55}"/>'
            f'<ellipse cx="{f(cx + dx * .4)}" cy="{f(cy)}" rx="{f(rx * .92)}" ry="{f(ry * .7)}" fill="#000" opacity="{op}"/>')

# ───────────────────────── 책 (배우기) ─────────────────────────
def book():
    A, B, C, D = (10, 47), (60, 30), (110, 45), (58, 63)
    dn = lambda p, h: (p[0], p[1] + h)
    t, H = 3.2, 18  # 표지 두께, 책 전체 높이
    s = ['<svg viewBox="0 0 120 100" aria-hidden="true"><defs>',
         '<linearGradient id="bk-cov" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d4503a"/><stop offset=".45" stop-color="#b13a2b"/><stop offset="1" stop-color="#8a2a22"/></linearGradient>',
         '<linearGradient id="bk-sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b94434"/><stop offset=".5" stop-color="#93302a"/><stop offset="1" stop-color="#5e1a22"/></linearGradient>',
         '<linearGradient id="bk-pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7e9c8"/><stop offset="1" stop-color="#d7b886"/></linearGradient>',
         '<linearGradient id="bk-au" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".45" stop-color="#e8b443"/><stop offset="1" stop-color="#a26a19"/></linearGradient>',
         '<linearGradient id="bk-gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8f6ff"/><stop offset=".5" stop-color="#3fb4e8"/><stop offset="1" stop-color="#16588f"/></linearGradient>',
         '</defs>']
    # 탁자 그림자: 책 바닥을 오른쪽 아래로 민 모양
    s.append(f'<path d="{P([dn(A, H + 1), dn(D, H + 1), dn(C, H + 1), (C[0] + 6, C[1] + H + 4), (D[0] + 8, D[1] + H + 6), (A[0] + 6, A[1] + H + 5)])}" fill="#000" opacity=".28"/>')
    s.append(f'<path d="{P([dn(A, H), dn(D, H), dn(C, H), (C[0] + 2, C[1] + H + 1.6), (D[0] + 2, D[1] + H + 2.4), (A[0] + 1, A[1] + H + 2)])}" fill="#000" opacity=".55"/>')
    # 아래 표지 (앞오른쪽 테두리)
    s.append(f'<path d="{P([dn(D, H - t), dn(C, H - t), dn(C, H), dn(D, H)])}" fill="#6e2220" {O(2)}/>')
    # 책장 덩어리: 앞오른쪽 면 (가운데가 살짝 불룩), 그늘 쪽이라 어둡다
    p0, p1 = dn(D, t), dn(C, t)
    q0, q1 = dn(D, H - t), dn(C, H - t)
    m_top, m_bot = lerp(p0, p1, .5), lerp(q0, q1, .5)
    s.append(f'<path d="M{f(p0[0])} {f(p0[1])} Q{f(m_top[0] + 1.2)} {f(m_top[1] + 1.4)} {f(p1[0])} {f(p1[1])} L{f(q1[0])} {f(q1[1])} Q{f(m_bot[0] + 1.2)} {f(m_bot[1] + 1.4)} {f(q0[0])} {f(q0[1])} Z" fill="url(#bk-pg)" {O(2)}/>')
    for k in range(1, 7):
        tt = k / 7
        a, b = lerp(p0, q0, tt), lerp(p1, q1, tt)
        m = lerp(a, b, .5)
        s.append(f'<path d="M{f(a[0] + 1)} {f(a[1])} Q{f(m[0] + 1.2)} {f(m[1] + 1.4)} {f(b[0] - 1)} {f(b[1])}" stroke="#b8925a" stroke-width=".7" fill="none" opacity="{.45 + .08 * (k % 2)}"/>')
    # 책장 면 그늘 (오른쪽 끝이 더 어둡다)
    s.append(f'<path d="{P([lerp(p0, p1, .62), p1, q1, lerp(q0, q1, .62)])}" fill="#7a4a1c" opacity=".18"/>')
    # 등 (앞왼쪽 면): 둥근 등 느낌의 위아래 그라데이션 + 솟은 띠 셋
    s.append(f'<path d="{P([A, D, dn(D, H), dn(A, H)])}" fill="url(#bk-sp)" {O(2.2)}/>')
    for tt in (.2, .8):
        a, b = lerp(A, dn(A, H), tt), lerp(D, dn(D, H), tt)
        s.append(f'<path d="{P([(a[0], a[1] - 1), (b[0], b[1] - 1), (b[0], b[1] + 1), (a[0], a[1] + 1)])}" fill="url(#bk-au)" {O(1.1)}/>')
        s.append(f'<path d="M{f(a[0] + 1)} {f(a[1] - .4)} L{f(b[0] - 1)} {f(b[1] - .4)}" stroke="#fff4c0" stroke-width=".6" opacity=".9"/>')
    # 등의 이름판 (금테 두른 검은 가죽판, 새긴 줄 둘)
    a, b = lerp(A, dn(A, H), .36), lerp(D, dn(D, H), .36)
    c, d = lerp(A, dn(A, H), .64), lerp(D, dn(D, H), .64)
    pa, pb, pc, pd = lerp(a, b, .22), lerp(a, b, .78), lerp(c, d, .78), lerp(c, d, .22)
    s.append(f'<path d="{P([pa, pb, pc, pd])}" fill="#3b1210" stroke="#e8b443" stroke-width="1"/>')
    for tt in (.4, .62):
        u, v = lerp(pa, pd, tt), lerp(pb, pc, tt)
        s.append(f'<path d="M{f(lerp(u, v, .15)[0])} {f(lerp(u, v, .15)[1])} L{f(lerp(u, v, .85)[0])} {f(lerp(u, v, .85)[1])}" stroke="#e8b443" stroke-width=".7" opacity=".85"/>')
    s.append(f'<path d="{P([pa, pb, pc, pd])}" fill="none" stroke="{INK}" stroke-width=".8"/>')
    # 등 반사광 (탁자의 따뜻한 빛이 아래쪽에 비친다)
    s.append(f'<path d="M{f(A[0] + 1)} {f(A[1] + H - 2)} L{f(D[0] - 1)} {f(D[1] + H - 2)}" stroke="#ff9f6a" stroke-width="1.4" opacity=".5"/>')
    # 위 표지 두께 (앞오른쪽 가장자리)
    s.append(f'<path d="{P([D, C, dn(C, t), dn(D, t)])}" fill="#7d2622" {O(2)}/>')
    # 위 표지 윗면
    s.append(f'<path d="{P([A, B, C, D])}" fill="url(#bk-cov)" {O(2.4)}/>')
    # 윗면 그늘 띠 (앞오른쪽 가장자리 쪽) · 하이라이트 (뒤왼쪽)
    s.append(f'<path d="{P([lerp(D, A, .08), D, C, lerp(C, B, .1), lerp(lerp(C, B, .1), lerp(D, A, .08), .5)])}" fill="#7a2121" opacity=".35"/>')
    s.append(f'<path d="{P([lerp(A, B, .1), lerp(A, B, .75), lerp(lerp(A, B, .75), lerp(D, C, .2), .18), lerp(lerp(A, B, .1), lerp(D, C, .05), .22)])}" fill="#ff8f6c" opacity=".35"/>')
    # 겹줄 금박 테두리 (안쪽으로 들어간 네모 둘)
    def inset(k):
        cx, cy = (A[0] + B[0] + C[0] + D[0]) / 4, (A[1] + B[1] + C[1] + D[1]) / 4
        return [lerp(p, (cx, cy), k) for p in (A, B, C, D)]
    s.append(f'<path d="{P(inset(.16))}" fill="none" stroke="#3b1210" stroke-width="2.2" opacity=".55"/>')
    s.append(f'<path d="{P(inset(.16))}" fill="none" stroke="url(#bk-au)" stroke-width="1.2"/>')
    s.append(f'<path d="{P(inset(.22))}" fill="none" stroke="#e8b443" stroke-width=".6" opacity=".8" stroke-dasharray="3 1.6"/>')
    # 모서리 쇠붙이 넷 + 징
    for p, q, r in ((A, B, D), (B, C, A), (C, D, B), (D, A, C)):
        a1, a2 = lerp(p, q, .16), lerp(p, r, .2)
        mid = lerp(lerp(a1, a2, .5), p, .25)
        s.append(f'<path d="M{f(p[0])} {f(p[1])} L{f(a1[0])} {f(a1[1])} Q{f(mid[0])} {f(mid[1])} {f(a2[0])} {f(a2[1])} Z" fill="url(#bk-au)" {O(1.5)}/>')
        rv = lerp(p, lerp(a1, a2, .5), .45)
        s.append(f'<circle cx="{f(rv[0])}" cy="{f(rv[1])}" r="1.1" fill="#fff4c0" stroke="{INK}" stroke-width=".7"/>')
    # 가운데 메달: 금 고리와 면이 나뉜 푸른 보석
    cx, cy = 59.5, 46.6
    s.append(f'<ellipse cx="{cx}" cy="{cy + .8}" rx="12" ry="6.2" transform="rotate(-5 {cx} {cy})" fill="#3b1210" opacity=".45"/>')
    s.append(f'<ellipse cx="{cx}" cy="{cy}" rx="11.5" ry="5.8" transform="rotate(-5 {cx} {cy})" fill="url(#bk-au)" {O(1.6)}/>')
    s.append(f'<ellipse cx="{cx}" cy="{cy}" rx="8.4" ry="4.1" transform="rotate(-5 {cx} {cy})" fill="#7a3d0f" {O(1)}/>')
    g = [(cx, cy - 4.6), (cx + 7, cy - .3), (cx, cy + 3.6), (cx - 7, cy + .3)]
    s.append(f'<path d="{P(g)}" fill="url(#bk-gem)" {O(1.3)}/>')
    s.append(f'<path d="{P([g[0], g[1], (cx, cy - .4)])}" fill="#bff0ff"/><path d="{P([g[0], g[3], (cx, cy - .4)])}" fill="#ffffff" opacity=".85"/><path d="{P([g[2], g[1], (cx, cy - .4)])}" fill="#1d6aa8"/>')
    s.append(f'<path d="{P(g)}" fill="none" {O(1.3)}/>')
    s.append(sparkle(cx - 3.2, cy - 3, 2.6, '#fff', .7))
    # 닳은 자리 (가장자리의 밝은 긁힘)
    for (p, q, tt) in ((A, B, .4), (B, C, .55), (A, D, .5)):
        a = lerp(p, q, tt); b = lerp(p, q, tt + .1)
        s.append(f'<path d="M{f(a[0])} {f(a[1] + 1)} L{f(b[0])} {f(b[1] + 1)}" stroke="#ffb59a" stroke-width="1" opacity=".55" stroke-linecap="round"/>')
    # 가름끈: 책장 사이에서 나와 탁자로 늘어진다 (접힌 데 그늘, 가운데 밝은 줄, 제비 꼬리)
    r0 = lerp(p0, p1, .58)
    s.append(f'<path d="M{f(r0[0] - 2)} {f(r0[1] + 3)} C{f(r0[0] - 1)} {f(r0[1] + 12)} {f(r0[0] + 3)} {f(r0[1] + 18)} {f(r0[0] + 1)} {f(r0[1] + 27)} L{f(r0[0] - 2)} {f(r0[1] + 24)} L{f(r0[0] - 5)} {f(r0[1] + 27.5)} C{f(r0[0] - 3)} {f(r0[1] + 18)} {f(r0[0] - 6)} {f(r0[1] + 11)} {f(r0[0] - 5.5)} {f(r0[1] + 4)} Z" fill="#d93a32" {O(1.6)}/>')
    s.append(f'<path d="M{f(r0[0] - 3.6)} {f(r0[1] + 5)} C{f(r0[0] - 3)} {f(r0[1] + 12)} {f(r0[0] - 1)} {f(r0[1] + 17)} {f(r0[0] - 1.6)} {f(r0[1] + 23)}" stroke="#ff8a7a" stroke-width="1" fill="none"/>')
    s.append(f'<path d="{P([(r0[0] - 5.5, r0[1] + 4), (r0[0] - 2, r0[1] + 3), (r0[0] - 1.4, r0[1] + 7), (r0[0] - 5, r0[1] + 7.6)])}" fill="#8f1d1d" opacity=".7"/>')
    s.append('</svg>')
    return ''.join(s)

# ───────────────────────── 잉크병과 깃털펜 (메시지) ─────────────────────────
def ink():
    s = ['<svg viewBox="0 0 120 100" aria-hidden="true"><defs>',
         '<radialGradient id="ik-ink" cx=".42" cy=".55" r=".7"><stop offset="0" stop-color="#3d63c9"/><stop offset=".55" stop-color="#20368a"/><stop offset="1" stop-color="#0e1745"/></radialGradient>',
         '<linearGradient id="ik-gl" x1="0" x2="1"><stop offset="0" stop-color="#cfe6f2" stop-opacity=".55"/><stop offset=".5" stop-color="#9ec3d8" stop-opacity=".18"/><stop offset="1" stop-color="#5d8fb3" stop-opacity=".5"/></linearGradient>',
         '<linearGradient id="ik-au" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".5" stop-color="#e2ab3e"/><stop offset="1" stop-color="#8f5c15"/></linearGradient>',
         '<linearGradient id="ik-va" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#e9dcc0"/><stop offset=".45" stop-color="#fffaf0"/><stop offset=".85" stop-color="#efe3c9"/><stop offset="1" stop-color="#8a6a48"/></linearGradient>',
         '<radialGradient id="ik-cau" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#7fb6ff" stop-opacity=".55"/><stop offset="1" stop-color="#7fb6ff" stop-opacity="0"/></radialGradient>',
         '</defs>']
    s.append(contact(52, 86, 30, 5.6, 7))
    # 빛이 잉크병을 지나 탁자에 맺힌 푸른 반점
    s.append('<ellipse cx="72" cy="88" rx="13" ry="3.4" fill="url(#ik-cau)"/>')
    # 탁자의 잉크 방울
    s.append(f'<ellipse cx="86" cy="90" rx="3.2" ry="1.2" fill="#1b2a6b" {O(1)}/><circle cx="91" cy="88.6" r=".9" fill="#1b2a6b"/><circle cx="81" cy="91.2" r=".7" fill="#1b2a6b"/>')
    # 깃털: 깃가지를 하나하나 (아래쪽 큰 깃판, 위쪽 좁은 깃판), 끝은 갈색, 두 군데 갈라짐, 밑동은 솜깃
    sh = lambda t: ((1 - t) ** 2 * 54 + 2 * (1 - t) * t * 74 + t * t * 111, (1 - t) ** 2 * 47 + 2 * (1 - t) * t * 22 + t * t * 3)
    def norm(t):
        a, b = sh(max(0, t - .01)), sh(min(1, t + .01))
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        return (dy / l, -dx / l)  # 오른쪽 아래 방향
    lower, upper = [], []
    for k in range(0, 41):
        t = .22 + .78 * k / 40
        w1 = 13 * math.sin(math.pi * min(1, (t - .2) / .82)) ** .8
        w2 = 7 * math.sin(math.pi * min(1, (t - .2) / .82)) ** .8
        p, n = sh(t), norm(t)
        lower.append((p[0] + n[0] * w1 - 2 * (1 - t), p[1] + n[1] * w1))
        upper.append((p[0] - n[0] * w2, p[1] - n[1] * w2))
    vane = 'M' + ' L'.join(f'{f(x)} {f(y)}' for x, y in [sh(.22)] + lower + list(reversed(upper))) + ' Z'
    s.append(f'<path d="{vane}" fill="url(#ik-va)" {O(1.8)}/>')
    # 아래 깃판의 그늘 (깃대 가까이)
    shade = [sh(.24)] + [lerp(sh(.24 + .76 * k / 30), lower[min(40, int(k * 40 / 30))], .4) for k in range(31)] + [sh(1 - .76 * k / 30) for k in range(31)]
    s.append(f'<path d="{P(shade)}" fill="#cdbb98" opacity=".55"/>')
    # 깃가지 줄
    for k in range(3, 40, 2):
        t = .22 + .78 * k / 40
        p, n = sh(t), norm(t)
        e = lower[k]
        s.append(f'<path d="M{f(p[0])} {f(p[1])} Q{f(lerp(p, e, .5)[0] - 1.5)} {f(lerp(p, e, .5)[1] + .5)} {f(e[0] - 1.5)} {f(e[1] - .3)}" stroke="#b9a27c" stroke-width=".55" fill="none" opacity=".8"/>')
        u = upper[k]
        s.append(f'<path d="M{f(p[0])} {f(p[1])} L{f(u[0] - 1)} {f(u[1] - .2)}" stroke="#c8b38c" stroke-width=".45" opacity=".7"/>')
    # 갈라진 자리 둘
    for k in (14, 27):
        e = lower[k]; p = sh(.22 + .78 * k / 40)
        m = lerp(p, e, .45)
        s.append(f'<path d="M{f(e[0] + .5)} {f(e[1] + .5)} L{f(m[0])} {f(m[1])} L{f(e[0] + 3)} {f(e[1] - 1.6)}" fill="#3a2414" stroke="{INK}" stroke-width="1" stroke-linejoin="round"/>')
    # 깃판 하이라이트
    hl = [lerp(sh(.35 + .5 * k / 20), upper[min(40, int((.35 + .5 * k / 20 - .22) / .78 * 40))], .45) for k in range(21)]
    s.append(f'<path d="M{f(hl[0][0])} {f(hl[0][1])} ' + ' '.join(f'L{f(x)} {f(y)}' for x, y in hl[1:]) + '" stroke="#ffffff" stroke-width="1.6" fill="none" opacity=".75" stroke-linecap="round"/>')
    # 깃대
    s.append(f'<path d="M54 47 Q74 22 111 3" stroke="{INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>')
    s.append(f'<path d="M54 47 Q74 22 111 3" stroke="#e7d2a2" stroke-width="1.3" fill="none" stroke-linecap="round"/>')
    # 솜깃 (밑동의 보드라운 털)
    for k in range(5):
        p = sh(.2 + k * .018)
        s.append(f'<path d="M{f(p[0])} {f(p[1])} q{f(3 + k)} {f(2 + k * .4)} {f(5 + k * 1.2)} {f(-1 + k)}" stroke="#f3ead8" stroke-width="1.1" fill="none" opacity=".9" stroke-linecap="round"/>')
    # 병 (몸통)
    body = 'M28 85 C18 81 18 62 33 56 C40 53.5 64 53.5 71 56 C86 62 86 81 76 85 C64 89 40 89 28 85 Z'
    s.append(f'<path d="{body}" fill="url(#ik-ink)"/>')
    # 잉크 위 빈 유리 (잉크 높이 위), 잉크 면
    s.append('<path d="M33 56 C40 53.5 64 53.5 71 56 C76 58.4 79.5 61.5 81.5 65 C70 62.2 34 62.2 22.6 65 C24.6 61 28 58 33 56 Z" fill="#a9cbe0" opacity=".38"/>')
    s.append('<path d="M22.6 65 C34 62.2 70 62.2 81.5 65 C70 67.4 34 67.4 22.6 65 Z" fill="#4a72d8"/>')
    s.append('<path d="M27 65.2 C40 63.4 64 63.4 77 65.2" stroke="#9fc0ff" stroke-width=".9" fill="none" opacity=".9"/>')
    # 유리 두께 (안쪽 테), 바닥의 두꺼운 유리
    s.append('<path d="M30.5 83 C22 79.5 22 64 34 58.4" stroke="#cfe6f2" stroke-width="1" fill="none" opacity=".35"/>')
    s.append('<path d="M31 84.4 C42 87.4 62 87.4 73 84.4 C62 86 42 86 31 84.4 Z" fill="#9ec3ff" opacity=".55"/>')
    # 그늘 (오른쪽), 반사광 (아래)
    s.append('<path d="M70 57 C86 63 86 81 76 85 C70 87 64 88 58 88.4 C74 81 79 68 70 57 Z" fill="#07102f" opacity=".45"/>')
    s.append('<path d="M34 86 C44 88.4 60 88.4 70 86" stroke="#ffb07a" stroke-width="1.2" fill="none" opacity=".45"/>')
    # 하이라이트: 긴 세로 줄, 창문 반사, 작은 점, 오른쪽 가장자리 빛
    s.append('<path d="M26.5 68 C25.4 74 26.4 79 29.5 82.6" stroke="#ffffff" stroke-width="3.2" fill="none" stroke-linecap="round" opacity=".9"/>')
    s.append('<path d="M33 60.5 l4.6 -1.3 .6 3.6 -4.6 1.3 z M38.8 59 l4.6 -1 .5 3.4 -4.5 1.1 z" fill="#ffffff" opacity=".8"/>')
    s.append('<circle cx="30.5" cy="64" r="1.3" fill="#fff"/>')
    s.append('<path d="M79.5 68 C81 72 80.6 77 78.6 80.6" stroke="#bfe2ff" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".7"/>')
    s.append(f'<path d="{body}" fill="none" {O(2.4)}/>')
    # 종이 딱지 (병의 굴곡을 따라 휜다) + 깃털 무늬
    s.append(f'<path d="M37 69 Q52 66.6 67 69 L66.2 79.4 Q52 81.6 37.8 79.4 Z" fill="#f4e4bf" {O(1.6)}/>')
    s.append('<path d="M38.4 70.6 Q52 68.4 65.6 70.6" stroke="#c9a46a" stroke-width=".7" fill="none"/><path d="M39 78 Q52 80 65 78" stroke="#c9a46a" stroke-width=".7" fill="none"/>')
    s.append(f'<path d="M45 77 Q52 70 60 71.4 Q55 74 52 76.6 Z" fill="#2f4ea3" stroke="{INK}" stroke-width=".7" stroke-linejoin="round"/><path d="M45 77 L57 72" stroke="#fff" stroke-width=".5"/>')
    s.append('<path d="M60.5 69.6 L66.4 70.4 L65.9 78.9 L60.3 79.6 Z" fill="#8a6a3a" opacity=".18"/>')
    # 목과 놋쇠 테
    s.append(f'<path d="M43.5 55 L43.5 49 L60.5 49 L60.5 55 Z" fill="#20368a" {O(2)}/>')
    s.append('<path d="M45 54 L45 50" stroke="#cfe6f2" stroke-width="1.4" opacity=".6"/>')
    s.append(f'<rect x="38.5" y="42.5" width="27" height="8" rx="3" fill="url(#ik-au)" {O(2)}/>')
    s.append('<path d="M41.5 44.6 H58" stroke="#fff6c8" stroke-width="1.6" stroke-linecap="round"/><path d="M40 48.6 H64" stroke="#8f5c15" stroke-width=".8"/>')
    for x in (43, 52, 61):
        s.append(f'<circle cx="{x}" cy="46.6" r=".9" fill="#fff4c0" stroke="{INK}" stroke-width=".5"/>')
    s.append(f'<ellipse cx="52" cy="42.6" rx="11.4" ry="2.4" fill="#0b0805" {O(1.4)}/>')
    # 흘러내린 잉크 한 줄기
    s.append(f'<path d="M63 50.5 C63.6 53 64.6 55 64.4 58.6 C64.2 61 61.6 61 61.8 58.4 C62 55.6 62.4 53 63 50.5 Z" fill="#20368a" {O(1.2)}/><circle cx="63.4" cy="57.6" r=".6" fill="#9fc0ff"/>')
    s.append('</svg>')
    return ''.join(s)

# ───────────────────────── 가죽 주머니 (상점) ─────────────────────────
def pouch():
    random.seed(5)
    s = ['<svg viewBox="0 0 120 100" aria-hidden="true"><defs>',
         '<radialGradient id="pc-le" cx=".36" cy=".38" r=".75"><stop offset="0" stop-color="#e7a45c"/><stop offset=".55" stop-color="#c27a39"/><stop offset="1" stop-color="#8a4c1f"/></radialGradient>',
         '<radialGradient id="pc-ag" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#e3eaf0"/><stop offset="1" stop-color="#97a5b2"/></radialGradient>',
         '<linearGradient id="pc-cord" x1="0" x2="1"><stop offset="0" stop-color="#f6dda0"/><stop offset="1" stop-color="#c79d52"/></linearGradient>',
         '<radialGradient id="pc-hole" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#2a1206"/><stop offset="1" stop-color="#5a2c10"/></radialGradient>',
         '</defs>']
    s.append(contact(56, 86, 38, 6, 7))
    body = 'M30 86 C9 80 12 53 36 45.5 L72 45.5 C96 53 99 80 78 86 C64 90.5 44 90.5 30 86 Z'
    s.append(f'<path d="{body}" fill="url(#pc-le)"/>')
    # 가죽 결 (작은 점과 짧은 긁힘)
    for _ in range(40):
        x, y = random.uniform(22, 88), random.uniform(52, 84)
        s.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(random.uniform(.3, .7))}" fill="#7a3e14" opacity="{f(random.uniform(.15, .35))}"/>')
    # 그늘 (오른쪽 아래 둥근 그늘), 깊은 그늘 (바닥)
    s.append('<path d="M70 47 C94 55 97 79 78 86 C70 88.4 62 89.4 54 89.6 C76 81 82 62 70 47 Z" fill="#8a4318" opacity=".55"/>')
    s.append('<path d="M30 86 C44 90.5 64 90.5 78 86 C70 87 40 87.6 26 83 Z" fill="#4a1f08" opacity=".55"/>')
    # 주름 (어두운 골과 밝은 등성이)
    for (x0, y0, x1, y1, x2, y2) in ((44, 47, 38, 60, 34, 76), (60, 47, 66, 60, 70, 78), (52, 47, 50, 62, 52, 80)):
        s.append(f'<path d="M{x0} {y0} Q{x1} {y1} {x2} {y2}" stroke="#6a3010" stroke-width="1.6" fill="none" opacity=".55" stroke-linecap="round"/>')
        s.append(f'<path d="M{x0 - 1.6} {y0 + 1} Q{x1 - 1.6} {y1} {x2 - 1.4} {y2}" stroke="#ffd7a0" stroke-width=".9" fill="none" opacity=".45" stroke-linecap="round"/>')
    # 하이라이트 (왼쪽 위 볼록한 데), 가장자리 반사광 (오른쪽)
    s.append('<ellipse cx="32" cy="61" rx="6" ry="11" transform="rotate(-20 32 61)" fill="#fff" opacity=".42"/>')
    s.append('<ellipse cx="29.6" cy="58" rx="2.2" ry="4.4" transform="rotate(-20 29.6 58)" fill="#fff" opacity=".7"/>')
    s.append('<path d="M90 64 C92.6 70 92 77 87.6 81.6" stroke="#ffcf96" stroke-width="1.4" fill="none" opacity=".55" stroke-linecap="round"/>')
    # 바늘땀 솔기 (한 땀씩)
    seam = lambda t: ((1 - t) ** 2 * 21 + 2 * (1 - t) * t * 54 + t * t * 89, (1 - t) ** 2 * 71 + 2 * (1 - t) * t * 90 + t * t * 69)
    for k in range(15):
        a, b = seam(k / 15 + .01), seam(k / 15 + .045)
        s.append(f'<path d="M{f(a[0])} {f(a[1])} L{f(b[0])} {f(b[1])}" stroke="#f6dda0" stroke-width="1.2" stroke-linecap="round"/>')
    # 덧댄 조각 (바늘땀)
    s.append(f'<path d="M48 63 L65 61 L66.6 74.4 L49.4 76.6 Z" fill="#d99a58" {O(1.6)}/>')
    s.append('<path d="M49 64.4 L64 62.6 L65.4 73.4 L50.4 75.2 Z" fill="none" stroke="#5e2a0c" stroke-width="1" stroke-dasharray="1.8 1.6"/>')
    s.append('<path d="M60 62 L65 61 L66.6 74.4 L61.6 75 Z" fill="#8a4318" opacity=".3"/>')
    s.append(f'<path d="{body}" fill="none" {O(2.4)}/>')
    # 목 (모아 묶은 데)과 위로 벌어진 주둥이 (안이 어둡고 재료가 보인다)
    s.append(f'<path d="M42 47 L40 37 L68 37 L66 47 Z" fill="#a8622a" {O(2)}/>')
    s.append('<path d="M44 46 L43 38 M50 46 L49.4 38 M57 46 L57 38 M63 46 L64 38" stroke="#6a3010" stroke-width="1" opacity=".6"/>')
    # 주둥이: 뒤쪽 주름 → 안(어둠)과 재료 → 앞 입술 (안에 든 은 주괴와 보랏빛 결정이 보인다)
    back = 'M35 31 Q37 22.6 42 26.4 Q45.6 19.6 50.6 24.6 Q54.4 18.8 58.6 24.2 Q63.6 19.2 66.6 25.8 Q71.6 22.6 73 31 Z'
    s.append(f'<path d="{back}" fill="#c98744" {O(1.8)}/>')
    s.append('<path d="M40 25.6 Q41.6 23.6 43.4 24.4 M49 23.2 Q50.6 21.4 52.4 22.4 M57.4 22.6 Q59 20.8 61 21.8" stroke="#ffe2b4" stroke-width="1" fill="none" stroke-linecap="round"/>')
    s.append('<ellipse cx="54" cy="31" rx="18.4" ry="5" fill="url(#pc-hole)"/>')
    s.append(f'<path d="M43.4 32 L49.6 26.6 L60.4 28.6 L54 34 Z" fill="#cfd8e0" {O(1.2)}/><path d="M49.6 26.6 L60.4 28.6 L58.8 29.8 L49.2 28 Z" fill="#fff"/>')
    s.append(f'<path d="M60 32 L63 21 L67 31.4 Z" fill="#a66bf0" {O(1.2)}/><path d="M63 21 L64.4 31.8 L67 31.4 Z" fill="#6b3bbd"/><path d="M61.6 30 L63 23.6" stroke="#f3e6ff" stroke-width=".9"/>')
    s.append(f'<ellipse cx="47" cy="33.2" rx="3.8" ry="1.4" fill="#e3eaf0" {O(1)}/>')
    s.append(sparkle(63.4, 19.6, 2.2, '#fff', .6))
    lip = 'M35 31 Q44 35.6 54 35.6 Q64 35.6 73 31 Q74 34.4 70.6 36.2 Q62 39 54 39 Q46 39 37.4 36.2 Q34 34.4 35 31 Z'
    s.append(f'<path d="{lip}" fill="#e3a35e" {O(1.8)}/>')
    s.append('<path d="M38.6 34.4 Q46 37 54 37 Q62 37 69.6 34.4" stroke="#ffe2b4" stroke-width=".9" fill="none" opacity=".8"/>')
    # 끈: 꼬인 줄 무늬, 매듭, 흘러내린 두 끝 (올이 풀린 끝)
    s.append(f'<path d="M38.6 42 Q54 47.6 69.4 42" stroke="{INK}" stroke-width="5.6" fill="none" stroke-linecap="round"/>')
    s.append('<path d="M38.6 42 Q54 47.6 69.4 42" stroke="url(#pc-cord)" stroke-width="3.2" fill="none" stroke-linecap="round"/>')
    for k in range(1, 9):
        t = k / 9
        x = (1 - t) ** 2 * 38.6 + 2 * (1 - t) * t * 54 + t * t * 69.4
        y = (1 - t) ** 2 * 42 + 2 * (1 - t) * t * 47.6 + t * t * 42
        s.append(f'<path d="M{f(x - 1)} {f(y - 1.4)} L{f(x + 1)} {f(y + 1.4)}" stroke="#a0763a" stroke-width=".8"/>')
    for d in ('M68 43 C74 49 72 56 77.6 62.4', 'M68 43 C78 45 82.6 51 89 53'):
        s.append(f'<path d="{d}" stroke="{INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="{d}" stroke="url(#pc-cord)" stroke-width="2.6" fill="none" stroke-linecap="round"/>')
    s.append('<path d="M77.6 62.4 l-1.2 2.6 M77.6 62.4 l.6 2.8 M77.6 62.4 l1.8 2" stroke="#e8c98a" stroke-width=".8" stroke-linecap="round"/><path d="M89 53 l2.6 .6 M89 53 l2.2 1.8 M89 53 l1 2.6" stroke="#e8c98a" stroke-width=".8" stroke-linecap="round"/>')
    s.append(f'<ellipse cx="68" cy="43" rx="4" ry="3.4" fill="url(#pc-cord)" {O(1.8)}/><path d="M66.4 41.8 Q68 40.8 69.6 41.8" stroke="#fff4d0" stroke-width="1" fill="none"/>')
    # 은화: 쌓인 둘 + 세운 하나 (테 두께, 새김, 반짝임)
    for (cx, cy) in ((95, 87), (95, 83.6)):
        s.append(f'<ellipse cx="{cx}" cy="{cy + 1.6}" rx="11" ry="4.4" fill="#7c8a97" {O(1.8)}/>')
        s.append(f'<ellipse cx="{cx}" cy="{cy}" rx="11" ry="4.4" fill="url(#pc-ag)" {O(1.8)}/>')
        s.append(f'<ellipse cx="{cx}" cy="{cy}" rx="7" ry="2.6" fill="none" stroke="#9aa7b3" stroke-width=".9"/>')
    s.append(f'<ellipse cx="104" cy="74.4" rx="8" ry="9" fill="#7c8a97" {O(1.8)}/><ellipse cx="102.6" cy="74.4" rx="7.4" ry="9" fill="url(#pc-ag)" {O(1.8)}/>')
    s.append('<ellipse cx="102.6" cy="74.4" rx="4.4" ry="5.6" fill="none" stroke="#9aa7b3" stroke-width="1"/><path d="M102.6 70.6 L104.4 74.4 L102.6 78.2 L100.8 74.4 Z" fill="#b5c1cc"/>')
    s.append('<path d="M98.4 69.6 Q99.8 67.6 102 67.6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>')
    s.append(sparkle(108, 66, 3.4, '#fff', .8))
    s.append('</svg>')
    return ''.join(s)

# ───────────────────────── 광석 (소환) ─────────────────────────
def ore():
    s = ['<svg viewBox="0 0 120 100" aria-hidden="true"><defs>',
         '<filter id="or-gw" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>',
         '<linearGradient id="or-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1e2ff"/><stop offset=".5" stop-color="#c79cff"/><stop offset="1" stop-color="#9a64ea"/></linearGradient>',
         '<linearGradient id="or-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b585ff"/><stop offset="1" stop-color="#7440cf"/></linearGradient>',
         '<linearGradient id="or-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c3ac4"/><stop offset="1" stop-color="#341672"/></linearGradient>',
         '<linearGradient id="or-rk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8afa3"/><stop offset=".6" stop-color="#8d8378"/><stop offset="1" stop-color="#5e554c"/></linearGradient>',
         '</defs>']
    s.append(contact(58, 86, 40, 6, 7))
    s.append('<ellipse cx="57" cy="40" rx="30" ry="24" fill="#b98cff" opacity=".5" filter="url(#or-gw)"/>')
    # 결정 하나: 육각기둥의 세 면(밝은 면 · 가운데 면 · 그늘 면) + 뾰족한 머리(면 셋) + 속빛 + 가장자리 빛
    def crystal(bx, by, h, w, ang, sc=1.0):
        h *= sc; w *= sc
        ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        T = lambda x, y: (bx + x * ca - y * sa, by + x * sa + y * ca)
        L, M1, M2, R = -w, -w * .25, w * .35, w
        tip = -h - w * 1.1
        faces = [
            ([T(L, 0), T(L, -h), T(M1, -h - w * .3), T(M1, 0)], 'url(#or-l)'),
            ([T(M1, 0), T(M1, -h - w * .3), T(M2, -h - w * .3), T(M2, 0)], 'url(#or-m)'),
            ([T(M2, 0), T(M2, -h - w * .3), T(R, -h), T(R, 0)], 'url(#or-d)'),
        ]
        out = []
        for pts, fill in faces:
            out.append(f'<path d="{P(pts)}" fill="{fill}"/>')
        out.append(f'<path d="{P([T(L, -h), T(0, tip), T(M1, -h - w * .3)])}" fill="#fbf2ff"/>')
        out.append(f'<path d="{P([T(M1, -h - w * .3), T(0, tip), T(M2, -h - w * .3)])}" fill="#d9b8ff"/>')
        out.append(f'<path d="{P([T(M2, -h - w * .3), T(0, tip), T(R, -h)])}" fill="#8f58e0"/>')
        # 속빛 (가운데 면에 세로 빛줄), 밝은 면의 하이라이트
        a, b = T((M1 + M2) / 2, -h * .2), T((M1 + M2) / 2, -h * .85)
        out.append(f'<path d="M{f(a[0])} {f(a[1])} L{f(b[0])} {f(b[1])}" stroke="#ecdcff" stroke-width="{f(1.4 * sc)}" opacity=".7" stroke-linecap="round"/>')
        a, b = T(L + w * .35, -h * .15), T(L + w * .35, -h * .9)
        out.append(f'<path d="M{f(a[0])} {f(a[1])} L{f(b[0])} {f(b[1])}" stroke="#ffffff" stroke-width="{f(2.2 * sc)}" stroke-linecap="round"/>')
        # 모서리 선 (면 경계는 가늘게, 바깥은 굵게)
        for x in (M1, M2):
            a, b = T(x, 0), T(x, -h - w * .3)
            out.append(f'<path d="M{f(a[0])} {f(a[1])} L{f(b[0])} {f(b[1])}" stroke="{INK}" stroke-width="{f(.9 * sc)}" opacity=".55"/>')
        outline = [T(L, 0), T(L, -h), T(0, tip), T(R, -h), T(R, 0)]
        out.append(f'<path d="{P(outline)}" fill="none" stroke="{INK}" stroke-width="{f(2.2 * max(.7, sc))}" stroke-linejoin="round"/>')
        return ''.join(out)
    # 뒤쪽 결정들
    s.append(crystal(40, 62, 22, 6.5, -28, .9))
    s.append(crystal(80, 63, 18, 6, 30, .85))
    # 바위: 면을 나눠 칠한다 (윗면 밝게, 오른쪽 아래 어둡게), 균열, 반짝이는 알갱이
    rock = [(18, 81), (16, 72), (24, 61), (38, 55), (58, 52), (80, 55), (95, 64), (98, 76), (92, 84), (60, 89), (32, 87)]
    s.append(f'<path d="{P(rock)}" fill="url(#or-rk)"/>')
    s.append(f'<path d="{P([(24, 61), (38, 55), (58, 52), (54, 62), (36, 68)])}" fill="#cfc6ba"/>')
    s.append(f'<path d="{P([(58, 52), (80, 55), (95, 64), (74, 66), (54, 62)])}" fill="#a39a8e"/>')
    s.append(f'<path d="{P([(95, 64), (98, 76), (92, 84), (76, 80), (74, 66)])}" fill="#6c6258"/>')
    s.append(f'<path d="{P([(16, 72), (24, 61), (36, 68), (30, 80), (18, 81)])}" fill="#9a9084"/>')
    s.append(f'<path d="{P([(30, 80), (36, 68), (54, 62), (74, 66), (76, 80), (60, 89), (32, 87)])}" fill="#857b70"/>')
    s.append(f'<path d="{P([(32, 87), (60, 89), (92, 84), (76, 80), (60, 84.6), (30, 80)])}" fill="#4f473f"/>')
    # 면 경계 (가는 먹선)
    for a, b in (((24, 61), (36, 68)), ((36, 68), (54, 62)), ((54, 62), (58, 52)), ((54, 62), (74, 66)), ((74, 66), (95, 64)), ((74, 66), (76, 80)), ((36, 68), (30, 80)), ((76, 80), (92, 84))):
        s.append(f'<path d="M{a[0]} {a[1]} L{b[0]} {b[1]}" stroke="{INK}" stroke-width=".9" opacity=".55"/>')
    # 균열 (어두운 선 + 밝은 가장자리)
    s.append(f'<path d="M44 70 L48 74 L46 79 L50 83" stroke="{INK}" stroke-width="1.1" fill="none" stroke-linejoin="round"/><path d="M45 69.4 L49 73.4 L47 78.6" stroke="#d8cfc3" stroke-width=".6" fill="none" opacity=".7"/>')
    s.append(f'<path d="M84 70 L88 73 L87 77" stroke="{INK}" stroke-width="1" fill="none" stroke-linejoin="round"/>')
    # 윗면 하이라이트, 반사광 (아래), 알갱이
    s.append('<path d="M27 61.6 Q38 56 52 54.6" stroke="#f1ebe2" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".85"/>')
    s.append('<path d="M34 86 Q60 89.4 88 84" stroke="#c98a5a" stroke-width="1.2" fill="none" opacity=".5"/>')
    for (x, y, r) in ((40, 76, .9), (66, 74, .8), (56, 82, .7), (28, 74, .7), (86, 72, .6)):
        s.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#f6f0e6"/>')
    s.append(f'<path d="{P(rock)}" fill="none" {O(2.4)}/>')
    # 앞쪽 큰 결정과 바위 틈의 작은 결정들
    s.append(crystal(58, 60, 30, 8.5, 2, 1.0))
    s.append(crystal(30, 70, 8, 4, -40, .8))
    s.append(crystal(87, 71, 7, 3.6, 38, .8))
    # 결정 뿌리의 빛 번짐, 반짝임, 떠다니는 빛가루
    s.append('<ellipse cx="58" cy="60" rx="10" ry="2.6" fill="#e7d2ff" opacity=".55"/>')
    s.append(sparkle(84, 20, 5, '#fff8d0', 1.2))
    s.append(sparkle(34, 36, 3.2, '#ffffff', 1))
    s.append(sparkle(70, 9, 2.4, '#ffffff', .8))
    for (x, y, r, o) in ((92, 34, 1.2, .9), (26, 50, 1, .8), (48, 18, .9, .8), (100, 48, .8, .7)):
        s.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#efe2ff" opacity="{o}"/>')
    s.append('</svg>')
    return ''.join(s)

props = {'BOOK': book(), 'INK': ink(), 'POUCH': pouch(), 'ORE': ore()}
NAMES = {'BOOK': '배우기: 금 모서리와 보석이 박힌 가죽 마법서', 'INK': '메시지: 유리 잉크병과 깃털펜', 'POUCH': '상점: 재료가 든 가죽 주머니와 은화', 'ORE': '소환: 보랏빛 결정이 솟은 광석'}
import os
here = os.path.dirname(os.path.abspath(__file__))
out = ['// 자동 생성 (scripts/props.py): 첫 화면 오른쪽 물건 넷. 그림을 고칠 때는 scripts/props.py를 고치고 다시 돌린다', '']
for k, v in props.items():
    out.append(f'/** {NAMES[k]} */')
    out.append(f'export const PROP_{k} = `{v}`;')
open(os.path.join(here, '..', 'client', 'props-art.ts'), 'w').write('\n'.join(out) + '\n')
print({k: len(v) for k, v in props.items()})
