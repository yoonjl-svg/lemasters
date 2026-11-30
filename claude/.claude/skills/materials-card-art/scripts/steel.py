#!/usr/bin/env python3
"""강철 세력 카드 그림 생성기 (시안 2차).

1차 A(판금 부조)·B(달군 쇠)는 "둘 다 별로"라는 평으로 버렸다 (git 기록에 남아 있다).
인물이 판을 이어 붙인 로봇처럼 보였고, 기법이 '금속 그 자체', '불 그 자체'로 너무 직접적이었다.
2차는 강철을 다루는 장인의 기법 두 가지. 인물은 사람 비율의 판금 갑옷으로 그린다.

C. damascus (다마스쿠스 강): 강판을 겹쳐 접어 두드리면 생기는 물결 무늬. 강철의 '쌓는다'가 그대로 무늬가 된다.
   - 틀: 검은 테두리, 광낸 강철 모서리선과 가는 황동선.
   - 배경: 거의 검은 바탕에 위에서 떨어지는 부드러운 작업등 빛, 세로 결.
   - 주제: 판마다 시드로 만든 물결 층무늬(밝은 강철 줄과 어두운 강철 줄), 위 왼쪽이 밝은 음영, 광낸 모서리.
   - 서명: 담금질 색(밀짚 → 청동 → 보라 → 파랑)은 날·심장 같은 한두 곳에만.
D. engraving (각인과 금 상감): 푸르게 그을린 강판(블루드 스틸)에 은빛 선을 새기고 금을 박아 넣은 갑옷 장식.
   - 틀: 두 줄 새김선과 네 모서리의 덩굴무늬.
   - 주제: 은빛 윤곽선 + 빛 쪽이 촘촘한 평행 새김선(음영), 핵심 한두 곳은 금 상감.
E. deco (아르데코 크롬): 마천루·기관차·크레인의 시대, 머신 에이지의 크롬 장식.
   - 틀: 모서리를 계단처럼 물린 창(마천루의 셋백)과 가는 금선 두 줄.
   - 배경: 검은 칠 바탕, 주제 뒤에서 퍼지는 해살(sunburst)과 고리, 바닥의 계단식 마천루 띠.
   - 주제: 부품마다 지평선을 비춘 크롬 띠(밝음-어두움-밝음), 검은 칠 부품은 금 테두리, 강조는 금 크롬.
주제(카드별 판 목록)는 세 기법이 함께 쓴다.

B2. forge / forge_truss (달군 쇠 + 양감): 만든 사람이 "B가 제일 낫다"고 한 1차 B안을 다시 세운 것.
   - 열의 중심(sc.heat)에서 멀수록 식은 색. 판마다 가운데가 뜨겁고 가장자리가 식는 둥근 음영.
   - 양감: 아래 오른쪽으로 다섯 겹 쌓은 두께, 겹친 판의 그림자, 위 왼쪽 밝은 모서리, 쇠 비늘.
   - 틀: forge = 화덕 아궁이(낮은 아치, 쐐기돌, 문 경첩, 바닥의 숯불) / forge_truss = 철교 트러스 아치(반원, 격자).

F. plates / plates_fine (리벳 강판): 유리·실리콘처럼 최소 단위(3:2 강판)를 이어 붙여 그림을 짓는다. 입체 음영 없음.
   만든 사람의 말: "유리와 실리콘이 좋은 이유는 화면이 일정한 패턴으로 나뉘어 최소의 형태를 이어 붙여 전체를 약간 추상적으로 짓는다는 점.
   강철도 그런 방식이면 좋겠다. 입체감은 혼자 너무 튀니 취소."

사용: python3 steel.py <출력 폴더> [damascus|engraving|deco|forge|forge_truss|plates|plates_fine]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plastic import (Shp, rrect, ell, blob, capsule, band, parse, shade, mix, paths, MASK, BIG, box_of)  # noqa: E402

W, H = 300, 400
TEMPER = ['#e6c46a', '#c98a3c', '#9a5a2e', '#7a3f8f', '#3f5fc8', '#5aa0e0']


def rot_rect(cx, cy, w, h, deg, r=4):
    a = math.radians(deg)
    base = rrect(-w / 2, -h / 2, w, h, r).pts
    return Shp([(cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a)) for x, y in base])


class Scene:
    def __init__(self):
        self.layers = []
        self.sun = 150  # 아르데코 해살의 중심 높이
        self.heat = (150, 190)  # 달군 쇠: 열의 중심

    def layer(self, shapes, kind='steel', details=(), rivets=(), dim=0.0, angle=None, dw=1.2, tone=0):
        """kind: steel(강철) dark(검은 쇠·나무) temper(담금질 색) gold(황동·금) water(물) steam(김)."""
        self.layers.append(dict(shapes=[s if isinstance(s, Shp) else parse(s) for s in shapes], kind=kind,
                                details=list(details), rivets=list(rivets), dim=dim, angle=angle, dw=dw, tone=tone))


# ---- C. 다마스쿠스 ----

def damascus_lines(rnd, box, angle, spacing):
    """접어 두드린 강철의 물결 층무늬: 두 겹의 사인 물결이 층마다 조금씩 어긋난다."""
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    R = math.hypot(x1 - x0, y1 - y0) / 2 + 6
    f1, f2 = rnd.uniform(0.03, 0.055), rnd.uniform(0.08, 0.13)
    a1, a2 = rnd.uniform(5, 11), rnd.uniform(1.5, 3.5)
    p1, p2, p3 = rnd.uniform(0, 6.3), rnd.uniform(0, 6.3), rnd.uniform(0, 6.3)
    ca, sa = math.cos(angle), math.sin(angle)
    out, v = [], -R
    while v < R:
        pts = []
        u = -R
        while u <= R:
            w = v + a1 * math.sin(u * f1 + p1 + v * 0.045) + a2 * math.sin(u * f2 + p2 - v * 0.09) + 2.5 * math.sin((u + v) * 0.05 + p3)
            pts.append((cx + u * ca - w * sa, cy + u * sa + w * ca))
            u += 7
        out.append('M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts))
        v += spacing
    return out


def render_damascus(cid, seed, sc):
    rnd = random.Random(seed)
    win = rrect(14, 14, 272, 372, 8)
    defs = [f'<clipPath id="{cid}-win"><path d="{win}"/></clipPath>',
            f'<linearGradient id="{cid}-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1c22"/><stop offset="1" stop-color="#0a0b0e"/></linearGradient>',
            f'<radialGradient id="{cid}-lamp" cx="50%" cy="30%" r="60%"><stop offset="0" stop-color="#5b6577" stop-opacity="0.55"/>'
            f'<stop offset="1" stop-color="#5b6577" stop-opacity="0"/></radialGradient>',
            f'<pattern id="{cid}-grain" width="3" height="6" patternUnits="userSpaceOnUse"><path d="M1 0 V6" stroke="#fff" stroke-opacity="0.025" stroke-width="0.8"/></pattern>',
            f'<linearGradient id="{cid}-edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9d1dc"/><stop offset="0.5" stop-color="#5a616d"/>'
            f'<stop offset="1" stop-color="#16181d"/></linearGradient>',
            f'<linearGradient id="{cid}-temper" x1="0" y1="0" x2="0" y2="1">'
            + ''.join(f'<stop offset="{k / (len(TEMPER) - 1):.2f}" stop-color="{c}"/>' for k, c in enumerate(TEMPER)) + '</linearGradient>',
            f'<filter id="{cid}-sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter>',
            f'<filter id="{cid}-st" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>']
    body = []
    base = {'steel': ('#59616e', '#c7cfda', 0.5), 'dark': ('#24282f', '#4d5560', 0.55), 'gold': ('#a37a34', '#f1d58e', 0.45),
            'temper': (f'url(#{cid}-temper)', '#ffffff', 0.28)}
    for k, l in enumerate(sc.layers):
        i, kind, dim = f'{cid}-L{k}', l['kind'], l['dim']
        shapes = l['shapes']
        if kind == 'steam':
            body.append(f'<g filter="url(#{cid}-st)" opacity="{0.2 * (1 - dim):.2f}">{paths(shapes, "fill=\"#e8eef6\"")}</g>')
            continue
        if kind == 'water':
            body.append(f'<g opacity="0.82">{paths(shapes, "fill=\"#0c151d\"")}</g>'
                        + ''.join(f'<path d="{d}" fill="none" stroke="#8fa6bd" stroke-opacity="0.45" stroke-width="1.2"/>' for d in l['details']))
            continue
        fill, line, lop = base[kind]
        x0, y0, x1, y1 = box_of(shapes)
        angle = l['angle'] if l['angle'] is not None else rnd.uniform(-0.5, 0.5)
        lines = damascus_lines(rnd, (x0, y0, x1, y1), angle, 4.2)
        defs.append(f'<clipPath id="{i}c">{paths(shapes, "")}</clipPath>')
        defs.append(f'<mask id="{i}t" {MASK}>{paths(shapes, "fill=\"#fff\"")}<g transform="translate(2.6 2.6)">{paths(shapes, "fill=\"#000\"")}</g></mask>')
        defs.append(f'<mask id="{i}b" {MASK}>{paths(shapes, "fill=\"#fff\"")}<g transform="translate(-2.2 -2.2)">{paths(shapes, "fill=\"#000\"")}</g></mask>')
        defs.append(f'<linearGradient id="{i}g" gradientUnits="userSpaceOnUse" x1="{x0:.0f}" y1="{y0:.0f}" x2="{x1:.0f}" y2="{y1:.0f}">'
                    f'<stop offset="0" stop-color="#fff" stop-opacity="0.26"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/>'
                    f'<stop offset="1" stop-color="#000" stop-opacity="0.5"/></linearGradient>')
        s = (f'<g opacity="{1 - dim * 0.6:.2f}"><g filter="url(#{cid}-sh)" opacity="0.6"><g transform="translate(6 8)">{paths(shapes, "fill=\"#000\"")}</g></g>'
             f'{paths(shapes, f"fill=\"{fill}\"")}'
             f'<g clip-path="url(#{i}c)"><path d="{" ".join(lines)}" fill="none" stroke="{line}" stroke-opacity="{lop}" stroke-width="1.9"/>'
             f'<rect x="{x0:.0f}" y="{y0:.0f}" width="{x1 - x0:.0f}" height="{y1 - y0:.0f}" fill="url(#{i}g)"/></g>'
             f'{BIG} fill="#eef3fa" mask="url(#{i}t)" opacity="0.7"/>{BIG} fill="#000" mask="url(#{i}b)" opacity="0.5"/>'
             f'{paths(shapes, "fill=\"none\" stroke=\"#07080a\" stroke-width=\"1.1\" stroke-linejoin=\"round\"")}')
        if l['details']:
            ds = ''.join(f'<path d="{d}"/>' for d in l['details'])
            s += (f'<g fill="none" stroke-linecap="round"><g stroke="#08090b" stroke-opacity="0.75" stroke-width="{l["dw"] + 0.6}">{ds}</g>'
                  f'<g stroke="#e3e9f1" stroke-opacity="0.35" stroke-width="0.8" transform="translate(0.9 0.9)">{ds}</g></g>')
        for x, y in l['rivets']:
            s += (f'<circle cx="{x}" cy="{y}" r="2.6" fill="#3a4049" stroke="#07080a" stroke-width="0.8"/>'
                  f'<circle cx="{x - 0.8}" cy="{y - 0.8}" r="1.1" fill="#e9eef5" fill-opacity="0.8"/>')
        body.append(s + '</g>')
    frame = (f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="#0a0b0d" fill-rule="evenodd"/>'
             f'<path d="{win}" fill="none" stroke="url(#{cid}-edge)" stroke-width="3"/>'
             f'<path d="{rrect(20, 20, 260, 360, 5)}" fill="none" stroke="#a8834a" stroke-opacity="0.45" stroke-width="1"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<g clip-path="url(#{cid}-win)"><rect width="{W}" height="{H}" fill="url(#{cid}-bg)"/>'
            f'<rect width="{W}" height="{H}" fill="url(#{cid}-lamp)"/><rect width="{W}" height="{H}" fill="url(#{cid}-grain)"/>'
            f'{"".join(body)}</g>{frame}</svg>\n')


# ---- D. 각인과 금 상감 ----

def hatch(box, angle, spacing):
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    R = math.hypot(x1 - x0, y1 - y0) / 2 + 4
    ca, sa = math.cos(angle), math.sin(angle)
    out, v = [], -R
    while v <= R:
        out.append(f'M{cx - R * ca - v * sa:.1f} {cy - R * sa + v * ca:.1f} L{cx + R * ca - v * sa:.1f} {cy + R * sa + v * ca:.1f}')
        v += spacing
    return ' '.join(out)


def scroll(cx, cy, r0, turns, start, sign):
    pts = []
    n = int(turns * 28)
    for j in range(n + 1):
        t = j / n
        a = start + sign * t * turns * 6.283
        r = r0 * (1 - 0.82 * t)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts)


def render_engraving(cid, seed, sc):
    rnd = random.Random(seed)
    SILVER, GOLD = '#d6dee9', '#e8c46e'
    win = rrect(20, 20, 260, 360, 4)
    defs = [f'<clipPath id="{cid}-win"><path d="{win}"/></clipPath>',
            f'<radialGradient id="{cid}-blue" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#22324a"/><stop offset="0.6" stop-color="#121b2a"/>'
            f'<stop offset="1" stop-color="#070a10"/></radialGradient>',
            f'<linearGradient id="{cid}-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7a6"/><stop offset="0.5" stop-color="#d9a84a"/>'
            f'<stop offset="1" stop-color="#8a6320"/></linearGradient>',
            f'<pattern id="{cid}-pol" width="6" height="3" patternUnits="userSpaceOnUse"><path d="M0 1.5 H6" stroke="#9fb6d6" stroke-opacity="0.04" stroke-width="0.8"/></pattern>',
            f'<filter id="{cid}-st" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>']
    body = []
    for k, l in enumerate(sc.layers):
        i, kind, dim = f'{cid}-L{k}', l['kind'], l['dim']
        shapes = l['shapes']
        op = 1 - dim * 0.55
        if kind == 'steam':
            body.append(f'<g opacity="{0.45 * op:.2f}" fill="none" stroke="{SILVER}" stroke-width="0.9">'
                        + ''.join(f'<path d="{d}"/>' for d in l['details']) + f'</g>'
                        f'<g filter="url(#{cid}-st)" opacity="0.08">{paths(shapes, "fill=\"#dfe8f5\"")}</g>')
            continue
        x0, y0, x1, y1 = box_of(shapes)
        defs.append(f'<clipPath id="{i}c">{paths(shapes, "")}</clipPath>')
        defs.append(f'<linearGradient id="{i}g" gradientUnits="userSpaceOnUse" x1="{x0:.0f}" y1="{y0:.0f}" x2="{x1:.0f}" y2="{y1:.0f}">'
                    f'<stop offset="0" stop-color="#fff"/><stop offset="0.55" stop-color="#fff" stop-opacity="0.45"/>'
                    f'<stop offset="1" stop-color="#fff" stop-opacity="0.08"/></linearGradient>')
        defs.append(f'<mask id="{i}m" {MASK}><rect x="{x0:.0f}" y="{y0:.0f}" width="{x1 - x0:.0f}" height="{y1 - y0:.0f}" fill="url(#{i}g)"/></mask>')
        angle = l['angle'] if l['angle'] is not None else rnd.choice((0.6, -0.6, 0.95))
        if kind in ('gold', 'temper'):
            s = (f'<g opacity="{op:.2f}">{paths(shapes, f"fill=\"url(#{cid}-gold)\" stroke=\"#5a3f12\" stroke-width=\"1.2\" stroke-linejoin=\"round\"")}'
                 f'<g clip-path="url(#{i}c)"><path d="{hatch((x0, y0, x1, y1), angle, 2.4)}" stroke="#6b4a14" stroke-opacity="0.35" stroke-width="0.6"/></g>')
        elif kind == 'water':
            s = (f'<g opacity="{op:.2f}">{paths(shapes, "fill=\"#0a111b\"")}'
                 f'<g clip-path="url(#{i}c)"><path d="{hatch((x0, y0, x1, y1), 0, 4.5)}" stroke="{SILVER}" stroke-opacity="0.18" stroke-width="0.6"/></g>')
        else:
            fill = '#16202e' if kind == 'steel' else '#0c121b'
            hop = 0.85 if kind == 'steel' else 0.4
            s = f'<g opacity="{op:.2f}">'
            for d in shapes:
                s += f'<path d="{d}" fill="{fill}" stroke="{SILVER}" stroke-opacity="{0.95 if kind == "steel" else 0.55}" stroke-width="1.5" stroke-linejoin="round"/>'
            s += (f'<g clip-path="url(#{i}c)"><g mask="url(#{i}m)"><path d="{hatch((x0, y0, x1, y1), angle, 3.1)}" stroke="{SILVER}" '
                  f'stroke-opacity="{hop}" stroke-width="0.7"/></g></g>')
        if l['details']:
            s += (f'<g fill="none" stroke="{GOLD if kind in ("gold", "temper") else SILVER}" stroke-opacity="0.9" stroke-width="{l["dw"]}" '
                  f'stroke-linecap="round">' + ''.join(f'<path d="{d}"/>' for d in l['details']) + '</g>')
        for x, y in l['rivets']:
            s += f'<circle cx="{x}" cy="{y}" r="2.2" fill="url(#{cid}-gold)" stroke="#3a2a0c" stroke-width="0.6"/>'
        body.append(s + '</g>')
    orn = ''
    for cx, cy, s1, s2 in ((34, 34, 1, 0), (266, 34, -1, 3.14), (34, 366, -1, 0), (266, 366, 1, 3.14)):
        orn += (f'<path d="{scroll(cx, cy, 11, 1.4, s2, s1)}" fill="none" stroke="{SILVER}" stroke-opacity="0.5" stroke-width="1"/>'
                f'<circle cx="{cx}" cy="{cy}" r="1.8" fill="url(#{cid}-gold)"/>')
    frame = (f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="#06080c" fill-rule="evenodd"/>'
             f'<path d="{rrect(12, 12, 276, 376, 7)}" fill="none" stroke="{SILVER}" stroke-opacity="0.35" stroke-width="1"/>'
             f'<path d="{win}" fill="none" stroke="{SILVER}" stroke-opacity="0.55" stroke-width="1.2"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<g clip-path="url(#{cid}-win)"><rect width="{W}" height="{H}" fill="url(#{cid}-blue)"/>'
            f'<rect width="{W}" height="{H}" fill="url(#{cid}-pol)"/>{"".join(body)}{orn}</g>{frame}</svg>\n')


# ---- E. 아르데코 크롬 (머신 에이지) ----

def stepped(x0, y0, x1, y1, st):
    """모서리를 계단처럼 물린 창 (마천루의 셋백)."""
    a, b = st, st * 2
    pts = [(x0 + b, y0), (x1 - b, y0), (x1 - b, y0 + a), (x1 - a, y0 + a), (x1 - a, y0 + b), (x1, y0 + b),
           (x1, y1 - b), (x1 - a, y1 - b), (x1 - a, y1 - a), (x1 - b, y1 - a), (x1 - b, y1),
           (x0 + b, y1), (x0 + b, y1 - a), (x0 + a, y1 - a), (x0 + a, y1 - b), (x0, y1 - b),
           (x0, y0 + b), (x0 + a, y0 + b), (x0 + a, y0 + a), (x0 + b, y0 + a)]
    return Shp(pts)


def render_deco(cid, seed, sc):
    rnd = random.Random(seed)
    win = stepped(16, 16, 284, 384, 9)
    defs = [f'<clipPath id="{cid}-win"><path d="{win}"/></clipPath>',
            f'<linearGradient id="{cid}-chrome" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="#f3f5f8"/><stop offset="0.3" stop-color="#aab2bd"/><stop offset="0.47" stop-color="#3c424b"/>'
            f'<stop offset="0.53" stop-color="#e9edf2"/><stop offset="0.72" stop-color="#7d8692"/><stop offset="1" stop-color="#262a31"/></linearGradient>',
            f'<linearGradient id="{cid}-goldc" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="#fff1c2"/><stop offset="0.32" stop-color="#e2b35a"/><stop offset="0.48" stop-color="#6e4b17"/>'
            f'<stop offset="0.54" stop-color="#f7dc95"/><stop offset="0.75" stop-color="#b9862f"/><stop offset="1" stop-color="#4f3510"/></linearGradient>',
            f'<linearGradient id="{cid}-temper" x1="0" y1="0" x2="0" y2="1">'
            + ''.join(f'<stop offset="{k / (len(TEMPER) - 1):.2f}" stop-color="{c}"/>' for k, c in enumerate(TEMPER)) + '</linearGradient>',
            f'<radialGradient id="{cid}-bg" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#23242b"/><stop offset="1" stop-color="#0a0a0c"/></radialGradient>',
            f'<filter id="{cid}-sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>']
    # 해살 (sunburst): 주제 뒤에서 퍼지는 가는 부채꼴
    cx, cy = 150, sc.sun if hasattr(sc, 'sun') else 150
    rays = []
    n = 36
    for k in range(n):
        a0 = -math.pi + k * 2 * math.pi / n
        a1 = a0 + math.pi / n
        rays.append(f'<polygon points="{cx},{cy} {cx + 420 * math.cos(a0):.0f},{cy + 420 * math.sin(a0):.0f} '
                    f'{cx + 420 * math.cos(a1):.0f},{cy + 420 * math.sin(a1):.0f}"/>')
    sun = f'<g fill="#d9b565" fill-opacity="0.07">{"".join(rays)}</g>'
    rings = ''.join(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#d9b565" stroke-opacity="0.09" stroke-width="1"/>' for r in (46, 52, 120, 124))
    # 계단식 마천루 띠 (바닥)
    skyline = []
    x = 16
    while x < 284:
        w = rnd.choice((18, 22, 26, 30))
        h = rnd.uniform(30, 80)
        y = 384 - h
        skyline.append(f'<path d="M{x} 384 V{y + 12:.0f} H{x + 4} V{y + 6:.0f} H{x + 8} V{y:.0f} H{x + w - 8} V{y + 6:.0f} H{x + w - 4} V{y + 12:.0f} H{x + w} V384 Z"/>')
        x += w + 2
    sky = f'<g fill="#16171c" stroke="#d9b565" stroke-opacity="0.12" stroke-width="0.8">{"".join(skyline)}</g>'
    body = []
    for k, l in enumerate(sc.layers):
        i, kind, dim = f'{cid}-L{k}', l['kind'], l['dim']
        shapes = l['shapes']
        op = 1 - dim * 0.6
        if kind == 'steam':
            body.append(f'<g opacity="{0.55 * op:.2f}" fill="none" stroke="#e9edf2" stroke-width="1.4" stroke-linecap="round">'
                        + ''.join(f'<path d="{d}"/>' for d in l['details']) + '</g>')
            continue
        if kind == 'water':
            x0, y0, x1, y1 = box_of(shapes)
            lines = ''.join(f'<path d="M{x0:.0f} {y:.0f} H{x1:.0f}" stroke="#8fa0b4" stroke-opacity="{0.5 - (y - y0) / (y1 - y0) * 0.4:.2f}" stroke-width="1.2"/>'
                            for y in range(int(y0) + 4, int(y1), 7))
            defs.append(f'<clipPath id="{i}c">{paths(shapes, "")}</clipPath>')
            body.append(f'<g opacity="{op:.2f}">{paths(shapes, "fill=\"#0d1016\"")}<g clip-path="url(#{i}c)">{lines}</g></g>')
            continue
        fill = {'steel': f'url(#{cid}-chrome)', 'dark': '#121317', 'gold': f'url(#{cid}-goldc)', 'temper': f'url(#{cid}-temper)'}[kind]
        edge = '#d9b565' if kind == 'dark' else '#0a0a0c'
        s = (f'<g opacity="{op:.2f}"><g filter="url(#{cid}-sh)" opacity="0.7"><g transform="translate(4 6)">{paths(shapes, "fill=\"#000\"")}</g></g>'
             f'{paths(shapes, f"fill=\"{fill}\" stroke=\"{edge}\" stroke-width=\"1.2\" stroke-linejoin=\"round\"")}')
        if l['details']:
            col = '#d9b565' if kind == 'dark' else '#0b0c0f'
            s += (f'<g fill="none" stroke="{col}" stroke-opacity="0.8" stroke-width="{l["dw"]}" stroke-linecap="round">'
                  + ''.join(f'<path d="{d}"/>' for d in l['details']) + '</g>')
        for x, y in l['rivets']:
            s += f'<circle cx="{x}" cy="{y}" r="2.3" fill="url(#{cid}-goldc)" stroke="#2a1d08" stroke-width="0.6"/>'
        body.append(s + '</g>')
    frame = (f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="#08080a" fill-rule="evenodd"/>'
             f'<path d="{win}" fill="none" stroke="#d9b565" stroke-opacity="0.75" stroke-width="1.4"/>'
             f'<path d="{stepped(22, 22, 278, 378, 7)}" fill="none" stroke="#d9b565" stroke-opacity="0.3" stroke-width="0.8"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<g clip-path="url(#{cid}-win)"><rect width="{W}" height="{H}" fill="url(#{cid}-bg)"/>{sun}{rings}{sky}'
            f'{"".join(body)}</g>{frame}</svg>\n')


# ---- B2. 달군 쇠 + 양감 (1차 B안을 다시 세운 것) ----

HEAT = ['#fff6d8', '#ffd36b', '#ff9a2e', '#e0521c', '#8a1f0e', '#2a0a06', '#140605']


def heat(t):
    """0(가장 뜨거움) ~ 1(식은 쇠) 사이의 열 색."""
    t = max(0.0, min(1.0, t)) * (len(HEAT) - 1)
    k = min(int(t), len(HEAT) - 2)
    return mix(HEAT[k], HEAT[k + 1], t - k)


def forge_window(kind):
    """틀 모양. mouth = 화덕 아궁이(낮은 둥근 아치), truss = 철교 트러스 아치(반원)."""
    if kind == 'truss':
        return parse('M22 384 V152 Q22 24 150 22 Q278 24 278 152 V384 Z', n=16)
    return parse('M24 384 V96 Q60 44 150 38 Q240 44 276 96 V384 Z', n=16)


def render_forge(cid, seed, sc, frame='mouth'):
    rnd = random.Random(seed)
    hx, hy = sc.heat
    win = forge_window(frame)
    defs = [f'<clipPath id="{cid}-win"><path d="{win}"/></clipPath>',
            f'<radialGradient id="{cid}-haze" cx="{hx / W:.2f}" cy="{hy / H:.2f}" r="0.62"><stop offset="0" stop-color="#8a2a0c" stop-opacity="0.75"/>'
            f'<stop offset="0.5" stop-color="#3a0d06" stop-opacity="0.45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>',
            f'<linearGradient id="{cid}-iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3532"/><stop offset="0.5" stop-color="#1b1715"/>'
            f'<stop offset="1" stop-color="#0b0908"/></linearGradient>',
            f'<filter id="{cid}-sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>',
            f'<filter id="{cid}-gl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>',
            f'<filter id="{cid}-st" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>']
    bg = [f'<rect width="{W}" height="{H}" fill="#070403"/><rect width="{W}" height="{H}" fill="url(#{cid}-haze)"/>',
          f'<ellipse cx="150" cy="372" rx="140" ry="26" fill="#ff7a2a" fill-opacity="0.16" filter="url(#{cid}-gl)"/>']
    if frame == 'mouth':  # 바닥의 숯불
        for _ in range(40):
            x, r = rnd.uniform(18, 282), rnd.uniform(6, 13)
            y = 386 - rnd.uniform(0, 16)
            t = rnd.uniform(0.25, 0.85) if rnd.random() < 0.8 else rnd.uniform(0.05, 0.25)
            a0 = rnd.uniform(0, 6.3)
            pts = [(x + r * rnd.uniform(0.6, 1.15) * math.cos(a0 + 6.283 * j / 6), y + r * 0.62 * rnd.uniform(0.6, 1.15) * math.sin(a0 + 6.283 * j / 6)) for j in range(6)]
            bg.append(f'<polygon points="{" ".join(f"{px:.1f},{py:.1f}" for px, py in pts)}" fill="{heat(t)}" stroke="#140605" stroke-width="1.4" stroke-linejoin="round"/>')
    for _ in range(18):  # 떠다니는 쇠 비늘
        x, y, r = rnd.uniform(26, 274), rnd.uniform(40, 380), rnd.uniform(1.5, 3.5)
        bg.append(f'<polygon points="{x:.0f},{y:.0f} {x + r:.1f},{y + r * 0.4:.1f} {x + r * 0.3:.1f},{y + r:.1f}" fill="#2a1410" fill-opacity="0.8"/>')
    body = []
    for k, l in enumerate(sc.layers):
        i, kind, dim = f'{cid}-L{k}', l['kind'], l['dim']
        shapes = l['shapes']
        if kind == 'steam':
            body.append(f'<g filter="url(#{cid}-st)" opacity="0.32">{paths(shapes, "fill=\"#ffb27a\"")}</g>'
                        f'<g fill="none" stroke="#ffcf9a" stroke-opacity="0.35" stroke-width="1.2">' + ''.join(f'<path d="{d}"/>' for d in l['details']) + '</g>')
            continue
        if kind == 'water':
            x0, y0, x1, y1 = box_of(shapes)
            defs.append(f'<clipPath id="{i}c">{paths(shapes, "")}</clipPath>')
            refl = ''.join(f'<path d="M{x0 + rnd.uniform(0, 40):.0f} {y:.0f} H{x1 - rnd.uniform(0, 40):.0f}" stroke="#ff8a3a" stroke-opacity="{0.45 - (y - y0) / (y1 - y0) * 0.35:.2f}" stroke-width="1.4"/>'
                           for y in range(int(y0) + 5, int(y1), 8))
            body.append(f'{paths(shapes, "fill=\"#0b0605\"")}<g clip-path="url(#{i}c)">{refl}</g>')
            continue
        cool = {'steel': 0.0, 'temper': -0.25, 'gold': 0.05, 'dark': 0.45}[kind] + dim * 0.4
        defs.append(f'<mask id="{i}t" {MASK}>{paths(shapes, "fill=\"#fff\"")}<g transform="translate(2.4 2.4)">{paths(shapes, "fill=\"#000\"")}</g></mask>')
        defs.append(f'<mask id="{i}b" {MASK}>{paths(shapes, "fill=\"#fff\"")}<g transform="translate(-3 -3)">{paths(shapes, "fill=\"#000\"")}</g></mask>')
        defs.append(f'<clipPath id="{i}c">{paths(shapes, "")}</clipPath>')
        # 그림자와 두께 (양감)
        s = (f'<g filter="url(#{cid}-sh)" opacity="0.75"><g transform="translate(7 10)">{paths(shapes, "fill=\"#000\"")}</g></g>'
             + ''.join(f'<g transform="translate({d * 1.3:.1f} {d * 1.7:.1f})">{paths(shapes, f"fill=\"{c}\"")}</g>'
                       for d, c in ((5, '#090404'), (4, '#0f0605'), (3, '#170906'), (2, '#210d08'), (1, '#2e130b'))))
        fills = []
        for j, d in enumerate(shapes):
            xs = [x for x, _ in d.pts]
            ys = [y for _, y in d.pts]
            mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
            t = math.hypot(mx - hx, (my - hy) * 1.1) / 175 + cool
            g = f'{i}g{j}'
            defs.append(f'<radialGradient id="{g}" cx="0.42" cy="0.36" r="0.72"><stop offset="0" stop-color="{heat(t)}"/>'
                        f'<stop offset="0.55" stop-color="{heat(t + 0.22)}"/><stop offset="1" stop-color="{heat(t + 0.5)}"/></radialGradient>')
            fills.append(f'<path d="{d}" fill="url(#{g})" stroke="#0a0403" stroke-width="1" stroke-linejoin="round"/>')
        s += ''.join(fills)
        flakes = ''
        x0, y0, x1, y1 = box_of(shapes)
        for _ in range(int((x1 - x0) * (y1 - y0) / 900)):
            x, y, r = rnd.uniform(x0, x1), rnd.uniform(y0, y1), rnd.uniform(1.2, 3.2)
            flakes += f'<polygon points="{x:.0f},{y:.0f} {x + r:.1f},{y + r * 0.5:.1f} {x + r * 0.2:.1f},{y + r:.1f} {x - r * 0.6:.1f},{y + r * 0.6:.1f}"/>'
        s += f'<g clip-path="url(#{i}c)" fill="#1a0907" fill-opacity="0.45">{flakes}</g>'
        s += (f'{BIG} fill="#fff1c8" mask="url(#{i}t)" opacity="{0.55 * (1 - dim):.2f}"/>'
              f'{BIG} fill="#000" mask="url(#{i}b)" opacity="0.55"/>')
        if l['details']:
            ds = ''.join(f'<path d="{d}"/>' for d in l['details'])
            s += (f'<g fill="none" stroke-linecap="round"><g stroke="#1a0604" stroke-opacity="0.85" stroke-width="{l["dw"] + 0.8}">{ds}</g>'
                  f'<g stroke="#ffd59a" stroke-opacity="0.3" stroke-width="0.7" transform="translate(-0.8 -0.8)">{ds}</g></g>')
        for x, y in l['rivets']:
            s += (f'<circle cx="{x + 0.8}" cy="{y + 1}" r="2.8" fill="#0c0504"/><circle cx="{x}" cy="{y}" r="2.6" fill="{heat(0.62)}"/>'
                  f'<circle cx="{x - 0.8}" cy="{y - 0.8}" r="1" fill="#ffe2b0" fill-opacity="0.8"/>')
        body.append(f'<g opacity="{1 - dim * 0.45:.2f}">{s}</g>')
    sparks = []
    for _ in range(26):  # 불티: 위로 휘며 튄다
        x, y = rnd.uniform(40, 260), rnd.uniform(60, 330)
        dx, dy = rnd.uniform(-14, 14), -rnd.uniform(6, 20)
        sparks.append(f'<path d="M{x:.0f} {y:.0f} q{dx / 2:.1f} {dy:.1f} {dx:.1f} {dy * 1.4:.1f}" stroke="#ffd27a" stroke-opacity="{rnd.uniform(0.4, 0.9):.2f}" '
                      f'stroke-width="{rnd.uniform(0.6, 1.2):.1f}" fill="none" stroke-linecap="round"/>')
    for _ in range(30):
        sparks.append(f'<circle cx="{rnd.uniform(30, 270):.0f}" cy="{rnd.uniform(40, 370):.0f}" r="{rnd.uniform(0.5, 1.4):.1f}" fill="#ffb347" fill-opacity="{rnd.uniform(0.4, 0.9):.2f}"/>')
    # 틀: 두드린 검은 쇠
    if frame == 'truss':
        outer, inner = [], []
        for j in range(25):
            a = math.pi + math.pi * j / 24
            outer.append((150 + 150 * math.cos(a), 152 + 150 * math.sin(a)))
            inner.append((150 + 130 * math.cos(a), 152 + 130 * math.sin(a)))
        lattice = ' '.join(f'M{inner[j][0]:.1f} {inner[j][1]:.1f} L{outer[j + 1][0]:.1f} {outer[j + 1][1]:.1f} L{inner[j + 2][0]:.1f} {inner[j + 2][1]:.1f}'
                           for j in range(0, 23, 2))
        side = ''.join(f'M{x0} {y} L{x1} {y + 22} M{x1} {y} L{x0} {y + 22} ' for x0, x1 in ((2, 20), (280, 298)) for y in range(152, 384, 22))
        line = lambda pts: 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts)
        deco = (f'<g stroke-linecap="round" stroke-linejoin="round" fill="none">'
                f'<path d="{line(outer)} M2 152 V398 M298 152 V398" stroke="#0a0807" stroke-width="7"/>'
                f'<path d="{line(outer)} M2 152 V398 M298 152 V398" stroke="#6b615b" stroke-width="4"/>'
                f'<path d="{lattice} {side}" stroke="#0a0807" stroke-width="5"/>'
                f'<path d="{lattice} {side}" stroke="#5a514c" stroke-width="2.8"/>'
                f'<path d="{line(inner)} M20 152 V384 M280 152 V384" stroke="#0a0807" stroke-width="6"/>'
                f'<path d="{line(inner)} M20 152 V384 M280 152 V384" stroke="#7a6e67" stroke-width="3"/></g>'
                + ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3" fill="#8a7d75" stroke="#0a0807" stroke-width="1"/>' for x, y in outer[1::2])
                + ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.6" fill="#8a7d75" stroke="#0a0807" stroke-width="1"/>' for x, y in inner[::2]))
    else:
        blocks = []
        n = 11
        for j in range(n):  # 쐐기돌
            t0, t1 = j / n, (j + 1) / n
            a0, a1 = math.pi + math.pi * (0.02 + 0.96 * t0), math.pi + math.pi * (0.02 + 0.96 * t1)
            pts = [(150 + 138 * math.cos(a0), 100 + 66 * math.sin(a0)), (150 + 162 * math.cos(a0), 100 + 88 * math.sin(a0)),
                   (150 + 162 * math.cos(a1), 100 + 88 * math.sin(a1)), (150 + 138 * math.cos(a1), 100 + 66 * math.sin(a1))]
            big = j == n // 2
            if big:
                pts = [(pts[0][0], pts[0][1] + 6), (pts[1][0] - 3, pts[1][1] - 4), (pts[2][0] + 3, pts[2][1] - 4), (pts[3][0], pts[3][1] + 6)]
            col = '#3d3632' if j % 2 else '#332d2a'
            blocks.append(f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="{col}" stroke="#0a0807" stroke-width="1.6"/>')
        hinge = ''.join(f'<rect x="0" y="{y}" width="34" height="14" rx="3" fill="#2c2725" stroke="#0a0807" stroke-width="1.2"/>'
                        f'<circle cx="8" cy="{y + 7}" r="2.4" fill="#5a514c"/><circle cx="26" cy="{y + 7}" r="2.4" fill="#5a514c"/>' for y in (150, 320))
        deco = (''.join(blocks) + hinge
                + f'<rect x="8" y="384" width="284" height="16" fill="#2c2725" stroke="#0a0807" stroke-width="1.2"/>'
                + ''.join(f'<circle cx="{x}" cy="392" r="2.6" fill="#5a514c" stroke="#0a0807" stroke-width="0.8"/>' for x in range(30, 280, 30)))
    frame_svg = (f'<path d="M0 0 H{W} V{H} H0 Z {win}" fill="url(#{cid}-iron)" fill-rule="evenodd"/>{deco}'
                 f'<path d="{win}" fill="none" stroke="#ff6a2a" stroke-opacity="0.55" stroke-width="3" filter="url(#{cid}-gl)"/>'
                 f'<path d="{win}" fill="none" stroke="#0a0605" stroke-width="2.2"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{"".join(defs)}</defs>'
            f'<g clip-path="url(#{cid}-win)">{"".join(bg)}{"".join(body)}{"".join(sparks)}</g>{frame_svg}</svg>\n')


# ---- F. 리벳 강판 (확정 후보): 유리·실리콘처럼 최소 단위를 이어 붙여 짓는다 ----
# 그림 전체를 3:2 강판(48x32)을 벽돌처럼 엇갈려 깐 격자로 나누고, 주제의 경계에 걸린 판만
# 4등분해 잘게 쪼갠다(24x16 → 12x8 → 6x4). 판 사이 이음매가 유리의 납선 역할을 하고,
# 큰 판 모서리에는 리벳을 박는다. 입체 음영은 쓰지 않는다 (유리·실리콘과 같은 평면 구성).

STEEL_TONES = ['#c4ccd7', '#98a2b0', '#6f7988']  # 강철 판의 세 단계 (부위를 나눈다)
PLATE_COLORS = {'bg': '#1d2229', 'steel': '#a3adba', 'dark': '#454b55', 'gold': '#b8893a', 'water': '#22394b', 'steam': '#58636f'}


def portal_window():
    """철골 문(문형 프레임): 기둥 둘과 보 하나, 위 두 모서리에 삼각 보강판."""
    return Shp([(22, 66), (66, 22), (234, 22), (278, 66), (278, 384), (22, 384)])


def render_plates(cid, seed, sc, minw=6):
    from PIL import Image, ImageDraw
    rnd = random.Random(seed)
    S = 2
    img = Image.new('L', (W * S, H * S), 0)
    dr = ImageDraw.Draw(img)
    # 같은 재질·깊이의 판은 같은 부류로 본다 (안쪽 경계에서 쓸데없이 쪼개지지 않게)
    groups, cls_of = {}, []
    for l in sc.layers:
        key = (l['kind'], round(l['dim'], 2), l['tone'])
        groups.setdefault(key, len(groups) + 1)
        cls_of.append(groups[key])
    rep = {v: next(l for l, c in zip(sc.layers, cls_of) if c == v) for v in groups.values()}
    for l, c in zip(sc.layers, cls_of):
        for d in l['shapes']:
            dr.polygon([(x * S, y * S) for x, y in d.pts], fill=c)
    leaves = []

    def split(x, y, w, h):
        box = (max(0, int(x * S)), max(0, int(y * S)), min(W * S, int((x + w) * S)), min(H * S, int((y + h) * S)))
        if box[2] <= box[0] or box[3] <= box[1]:
            return
        cols = img.crop(box).getcolors(256)
        top = max(cols)
        share = top[0] / sum(n for n, _ in cols)
        if len(cols) == 1 or w <= minw or (w <= minw * 2 and share >= 0.78):
            leaves.append((x, y, w, h, top[1]))
            return
        for dx in (0, w / 2):
            for dy in (0, h / 2):
                split(x + dx, y + dy, w / 2, h / 2)
    PW, PH = 48, 32
    for r in range(-1, H // PH + 2):
        off = -PW / 2 if r % 2 else 0
        for c in range(-1, W // PW + 2):
            split(c * PW + off, r * PH + 6, PW, PH)

    win = portal_window()
    seam = '#0a0c0f'
    rects, rivets = [], []
    for x, y, w, h, cls in leaves:
        if cls == 0:
            col, riv = shade(PLATE_COLORS['bg'], rnd.uniform(-0.09, 0.09)), 0.22
        else:
            l = rep[cls]
            kind = l['kind']
            if kind == 'temper':
                col = TEMPER[min(len(TEMPER) - 1, max(0, int((y + h / 2 - 40) / 300 * len(TEMPER))))]
                col = shade(col, rnd.uniform(-0.08, 0.1))
            else:
                base_col = STEEL_TONES[l['tone']] if kind == 'steel' else PLATE_COLORS[kind]
                col = shade(base_col, rnd.uniform(-0.08, 0.07))
            if l['dim']:
                col = mix(col, PLATE_COLORS['bg'], l['dim'] * 0.6)
            riv = 0.75
        sw = 1.6 if w >= 12 else 1.0
        sc_col = seam if cls == 0 else shade(col, -0.45)
        rects.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{col}" stroke="{sc_col}" stroke-width="{sw}"/>')
        if w >= 24:
            for rx, ry in ((x + 4, y + 4), (x + w - 4, y + 4), (x + 4, y + h - 4), (x + w - 4, y + h - 4)):
                rivets.append(f'<circle cx="{rx:.1f}" cy="{ry:.1f}" r="1.3" fill="#dfe5ec" fill-opacity="{riv}"/>')
    details = ''
    for l in sc.layers:
        if l['details'] and l['kind'] not in ('steam', 'water'):
            details += ''.join(f'<path d="{d}" fill="none" stroke="{seam}" stroke-opacity="0.8" stroke-width="2" stroke-linecap="square"/>' for d in l['details'])
    defs = (f'<clipPath id="{cid}-win"><path d="{win}"/></clipPath>'
            f'<radialGradient id="{cid}-lt" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity="0.1"/>'
            f'<stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>')
    # 틀: 기둥·보·보강판 (조용하게)
    plate = '#2a3038'
    gus = ''.join(f'<polygon points="{pts}" fill="{plate}" stroke="{seam}" stroke-width="1.6"/>' for pts in ('22,22 66,22 22,66', '278,22 234,22 278,66'))
    gr = ''.join(f'<circle cx="{x}" cy="{y}" r="1.6" fill="#dfe5ec" fill-opacity="0.45"/>' for x, y in
                 ((30, 30), (44, 30), (30, 44), (270, 30), (256, 30), (270, 44)))
    beams = (f'<rect x="0" y="0" width="{W}" height="22" fill="{plate}"/><path d="M0 5 H{W} M0 17 H{W}" stroke="{seam}" stroke-width="1.4"/>'
             f'<rect x="0" y="22" width="22" height="{H - 22}" fill="{plate}"/><rect x="278" y="22" width="22" height="{H - 22}" fill="{plate}"/>'
             f'<path d="M5 22 V{H} M17 22 V{H} M283 22 V{H} M295 22 V{H}" stroke="{seam}" stroke-width="1.4"/>'
             f'<rect x="0" y="384" width="{W}" height="16" fill="#23282f"/><path d="M0 384 H{W}" stroke="{seam}" stroke-width="1.6"/>'
             + ''.join(f'<circle cx="11" cy="{y}" r="1.6" fill="#dfe5ec" fill-opacity="0.4"/><circle cx="289" cy="{y}" r="1.6" fill="#dfe5ec" fill-opacity="0.4"/>'
                       for y in range(40, 384, 24))
             + ''.join(f'<circle cx="{x}" cy="11" r="1.6" fill="#dfe5ec" fill-opacity="0.4"/>' for x in range(40, 270, 24)))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>{defs}</defs>'
            f'<g clip-path="url(#{cid}-win)">{"".join(rects)}{"".join(rivets)}{details}'
            f'<rect width="{W}" height="{H}" fill="url(#{cid}-lt)"/></g>{beams}{gus}{gr}'
            f'<path d="{win}" fill="none" stroke="{seam}" stroke-width="2.4"/></svg>\n')


# ---- 카드 ----

def rivet_soldier(sc):
    """리벳 병정 (1코스트): 머리가 작고 다리가 긴 판금 보병. 긴 창과 리벳을 박은 방패. 쓰러지면 장비를 옆 아군에게 넘긴다."""
    sc.sun = 120
    sc.heat = (150, 168)
    sc.layer([capsule(96, 348, 96, 98, 2.6)], 'dark', angle=1.57)
    sc.layer([blob([(96, 62), (105, 84), (99, 100), (93, 100), (87, 84)], t=0.7)], 'temper', angle=1.57, details=['M96 70 V96'])
    sc.layer([capsule(138, 236, 132, 290, 10), capsule(132, 290, 128, 334, 8), blob([(114, 330), (134, 330), (138, 347), (108, 347)], t=0.5),
              capsule(162, 236, 170, 290, 10), capsule(170, 290, 176, 334, 8), blob([(168, 330), (188, 330), (195, 347), (164, 347)], t=0.5)],
             'steel', angle=0.1, tone=1, details=['M128 292 h8 M166 292 h8'])
    sc.layer([Shp([(128, 196), (172, 196), (178, 222), (122, 222)]), Shp([(122, 220), (178, 220), (186, 246), (150, 254), (114, 246)])],
             'steel', angle=0.1, tone=2, details=['M118 232 L150 240 L182 232'])
    sc.layer([Shp([(112, 124), (188, 124), (183, 160), (171, 198), (129, 198), (117, 160)]), rrect(142, 108, 16, 18, 3)], 'steel', angle=-0.2,
             tone=0, details=['M150 128 V194', 'M122 136 L150 160 L178 136', 'M126 152 L150 174 L174 152'], rivets=[(124, 130), (176, 130)])
    sc.layer([capsule(112, 132, 102, 176, 8), capsule(102, 176, 98, 212, 7), ell(97, 216, 7, 8),
              capsule(188, 132, 198, 172, 8), capsule(198, 172, 206, 198, 7)], 'steel', angle=-0.2, tone=2)
    sc.layer([Shp([(104, 122), (134, 116), (138, 134), (120, 150), (100, 144)]), Shp([(196, 122), (166, 116), (162, 134), (180, 150), (200, 144)])],
             'steel', angle=0.6, tone=1, details=['M106 132 L134 126', 'M194 132 L166 126'])
    sc.layer([blob([(136, 80), (150, 72), (164, 80), (168, 100), (162, 113), (138, 113), (132, 100)], t=0.8),
              blob([(147, 76), (150, 50), (153, 76)], t=0.5)], 'steel', angle=1.2, tone=0, details=['M138 94 H162', 'M150 94 V108'])
    sc.layer([Shp([(186, 166), (234, 166), (238, 196), (212, 248), (184, 196)])], 'steel', angle=-0.9, tone=1,
             details=['M212 176 V236', 'M192 186 L212 204 L232 186'],
             rivets=[(194, 172), (212, 171), (228, 172), (233, 190), (189, 190), (199, 216), (225, 216), (212, 240)])
    sc.layer([Shp([(212, 186), (219, 196), (212, 206), (205, 196)])], 'temper')


def steel_titan(sc):
    """강철 타이탄 (8코스트 최강): 철골 들보를 어깨에 짊어진 거인. 넓은 어깨, 가는 허리, 넓게 벌린 다리. 장비를 쌓을수록 강해진다."""
    sc.sun = 132
    sc.heat = (150, 186)
    sc.layer([rrect(18, 114, 264, 34, 3)], 'steel', tone=1, angle=0.0, details=['M20 122 H280', 'M20 140 H280'],
             rivets=[(x, 131) for x in range(34, 280, 22)])
    sc.layer([capsule(134, 262, 112, 316, 15), capsule(112, 316, 100, 354, 12), blob([(78, 348), (108, 348), (114, 368), (70, 368)], t=0.5),
              capsule(166, 262, 188, 316, 15), capsule(188, 316, 200, 354, 12), blob([(192, 348), (222, 348), (230, 368), (186, 368)], t=0.5)],
             'steel', angle=0.1, tone=1, details=['M104 318 h16 M180 318 h16'])
    sc.layer([rrect(122, 234, 56, 18, 4), Shp([(116, 250), (184, 250), (192, 276), (150, 286), (108, 276)])], 'steel', angle=0.1, tone=2,
             details=['M112 264 L150 272 L188 264'], rivets=[(130, 243), (150, 243), (170, 243)])
    sc.layer([Shp([(96, 148), (204, 148), (196, 192), (178, 238), (122, 238), (104, 192)]), rrect(138, 140, 24, 16, 4)], 'steel', angle=-0.25,
             tone=0, details=['M150 154 V232', 'M110 164 L150 196 L190 164', 'M118 186 L150 214 L182 186'], rivets=[(112, 156), (188, 156)])
    sc.layer([capsule(98, 158, 70, 196, 14), capsule(70, 196, 64, 150, 12), ell(64, 140, 12, 11),
              capsule(202, 158, 230, 196, 14), capsule(230, 196, 236, 150, 12), ell(236, 140, 12, 11)], 'steel', angle=0.4, tone=2)
    sc.layer([Shp([(82, 146), (118, 138), (126, 158), (104, 176), (78, 168)]), Shp([(218, 146), (182, 138), (174, 158), (196, 176), (222, 168)])],
             'steel', angle=0.6, tone=1, details=['M86 156 L118 148', 'M214 156 L182 148'])
    sc.layer([blob([(136, 104), (150, 96), (164, 104), (167, 126), (159, 140), (141, 140), (133, 126)], t=0.8),
              blob([(147, 100), (150, 74), (153, 100)], t=0.5)], 'steel', angle=1.2, tone=0, details=['M139 118 H161', 'M150 118 V134'])
    sc.layer([Shp([(150, 166), (160, 178), (150, 190), (140, 178)])], 'temper')


def quenching(sc):
    """담금질 (전략 1): 집게에 물린 칼날이 물통에 잠기며 김이 솟는다. 날에 담금질 색이 번진다."""
    sc.sun = 200
    sc.heat = (150, 250)
    sc.layer([rrect(62, 302, 176, 72, 5)], 'dark', angle=0.0, rivets=[(72, 312), (228, 312), (72, 364), (228, 364)])
    sc.layer([Shp([(134, 104), (166, 104), (168, 300), (150, 338), (132, 300)])], 'temper', angle=1.57,
             details=['M150 112 V296'])
    sc.layer([rrect(70, 312, 160, 56, 3)], 'water', details=[])
    sc.layer([rrect(144, 62, 12, 44, 3), Shp([(116, 100), (184, 100), (176, 110), (124, 110)])], 'steel', angle=1.57)
    sc.layer([capsule(146, 72, 262, 26, 4), capsule(156, 82, 270, 42, 4)], 'dark', angle=-0.4, rivets=[(206, 52)])
    sc.layer([capsule(112, 296, 104, 214, 7), capsule(188, 296, 196, 204, 8), capsule(150, 260, 150, 236, 5)], 'steam',
             details=['M112 300 q-18 -26 4 -48 q20 -20 0 -44', 'M188 300 q18 -26 -4 -48 q-20 -20 0 -44',
                      'M92 296 q-10 -16 2 -30', 'M208 296 q10 -16 -2 -30'])


CARDS = {
    'rivet_soldier': (rivet_soldier, 11),
    'steel_titan': (steel_titan, 18),
    'quenching': (quenching, 31),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    style = sys.argv[2] if len(sys.argv) > 2 else 'damascus'
    render = {'damascus': render_damascus, 'engraving': render_engraving, 'deco': render_deco,
              'plates': render_plates, 'plates_fine': lambda c, sd, sc: render_plates(c, sd, sc, 3),
              'forge': render_forge, 'forge_truss': lambda c, sd, sc: render_forge(c, sd, sc, 'truss')}[style]
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed) in CARDS.items():
        sc = Scene()
        fn(sc)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(render(cid, seed, sc))
    print(f'{len(CARDS)}장 생성 ({style}) → {out}')


if __name__ == '__main__':
    main()
