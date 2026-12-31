#!/usr/bin/env python3
"""강철 세력 카드 그림 생성기. 확정 화풍: F 리벳 강판 (plates, 기본값). 규정은 references/steel.md.

아래는 확정까지 거친 시안들의 기록이다. 덱 그림은 plates만 쓴다.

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
import re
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
        self.family = None  # 리벳 강판: 효과 계열 (배경 판 색)

    def layer(self, shapes, kind='steel', details=(), rivets=(), dim=0.0, angle=None, dw=1.2, tone=0, hot=False):
        """kind: steel(강철) dark(검은 쇠·나무) temper(담금질 색) gold(황동·금) water(물) steam(김)."""
        self.layers.append(dict(shapes=[s if isinstance(s, Shp) else parse(s) for s in shapes], kind=kind,
                                details=list(details), rivets=list(rivets), dim=dim, angle=angle, dw=dw, tone=tone, hot=hot))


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
PLATE_COLORS = {'bg': '#1d2229', 'steel': '#a3adba', 'dark': '#454b55', 'gold': '#b8893a', 'water': '#22394b', 'steam': '#8b97a6'}

# 배경 판 색 = 효과 계열 (2026-11-30). 실제 강철 마감에서 고른 조용한 어두운 색. 주제의 강철 세 단계와 담금질 색은 그대로 둔다.
FAMILY = {
    '쌓기': ('장비 쌓기·결합', '청동', '#2f2818'),
    '옮기기': ('장비 넘기기·옮기기·고정', '아연도금 회색', '#1f282b'),
    '돌격': ('연승·돌격', '녹', '#3a2518'),
    '방어': ('지킴·방어', '블루드 스틸', '#162038'),
    '공격': ('공격·파괴', '방청 페인트(적갈)', '#3a171b'),
}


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
        key = (l['kind'], round(l['dim'], 2), l['tone'], l['hot'])
        groups.setdefault(key, len(groups) + 1)
        cls_of.append(groups[key])
    rep = {v: next(l for l, c in zip(sc.layers, cls_of) if c == v) for v in groups.values()}
    cbox = {v: box_of([sh for l, c in zip(sc.layers, cls_of) if c == v for sh in l['shapes']], 0) for v in groups.values()}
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
    bg = FAMILY[sc.family][2] if sc.family else PLATE_COLORS['bg']
    rects, rivets = [], []
    for x, y, w, h, cls in leaves:
        if cls == 0:
            col, riv = shade(bg, rnd.uniform(-0.09, 0.09)), 0.22
        else:
            l = rep[cls]
            kind = l['kind']
            if kind == 'temper':
                # 담금질 색: 그 부류의 높이 안에서 위(밀짚)→아래(파랑). 달군 것(hot)은 밀짚·청동·주황까지만.
                bx0, by0, bx1, by1 = cbox[cls]
                t = min(0.999, max(0.0, (y + h / 2 - by0) / max(1.0, by1 - by0)))
                ramp = TEMPER[:3] if l['hot'] else TEMPER
                col = shade(ramp[int(t * len(ramp))], rnd.uniform(-0.08, 0.1))
            else:
                base_col = STEEL_TONES[l['tone']] if kind == 'steel' else PLATE_COLORS[kind]
                col = shade(base_col, rnd.uniform(-0.08, 0.07))
            if l['dim']:
                col = mix(col, bg, l['dim'] * 0.6)
            riv = 0.75
        sw = '' if w >= 12 else ' stroke-width="1"'
        sc_col = seam if cls == 0 else shade(col, -0.45)
        rects.append(f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" fill="{col}" stroke="{sc_col}"{sw}/>')
        if w >= 24:
            for rx, ry in ((x + 4, y + 4), (x + w - 4, y + 4), (x + 4, y + h - 4), (x + w - 4, y + h - 4)):
                rivets.append(f'<circle cx="{rx:g}" cy="{ry:g}" r="1.3" fill-opacity="{riv}"/>')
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
            f'<g clip-path="url(#{cid}-win)"><g stroke-width="1.6">{"".join(rects)}</g><g fill="#dfe5ec">{"".join(rivets)}</g>{details}'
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


def colossus_prototype(sc):
    """거신병 초호기 (8코스트 최강, 2026-12-02): 첫 번째로 만든 강철 거신병을 45도쯤 비껴, 허리 위로 가까이 본 모습.
    8코스트 넷의 구도를 맞춘다 (만든 사람: 전신 말고 허리 높이 위로 클로즈업, 덱마다 덩어리감을 맞춘다).
    머리 y≈60~175, 어깨 y≈150~260, 가슴과 노심 y≈200~320, 허리에서 화면 아래로 잘린다. 어깨와 추진기가 창 너비 대부분을 채운다. 팔은 굵게(위팔 반지름 28, 넓은 팔뚝 장갑; '팔이 너무 얇다'는 평).
    건담·에반게리온 같은 로봇 느낌: 각진 투구, 정면에서 옆면으로 치켜 올라가는 달군 눈 가리개(두 눈으로 바꿔 봤다가 '원래가 낫다'로 되돌림),
    턱 가리개의 환기구, 옆머리 감지 날개, 등 뒤 추진기 둘, 크게 겹친 어깨 장갑, 가슴의 달아오른 노심(쓰러지면 터진다: 데우스 엑스 마키나).
    특정 작품 기체의 표지(V자 뿔, 이마의 긴 외뿔, 사람 얼굴 같은 두 눈)는 쓰지 않는다.
    입체는 판 단계로: 가까운 어깨·투구 정면·윗가슴 0(밝음), 몸통 정면·턱·가까운 팔 1, 옆면·먼 쪽·허리 2, 추진기는 검은 쇠."""
    sc.sun = 110
    sc.heat = (128, 290)
    # 등 뒤 추진기 둘 (가까운 쪽은 크게, 먼 쪽은 작게 흐리게)
    sc.layer([Shp([(76, 190), (62, 104), (86, 98), (100, 186)])], 'dark', dim=0.25)
    sc.layer([Shp([(58, 94), (88, 88), (88, 100), (60, 106)])], 'steel', tone=2, dim=0.25)
    sc.layer([Shp([(200, 170), (222, 56), (256, 64), (244, 172)])], 'dark')
    sc.layer([Shp([(218, 44), (260, 52), (256, 66), (216, 58)])], 'steel', tone=1)
    # 먼 쪽 팔과 어깨 (뒤로, 어둡게)
    sc.layer([capsule(68, 248, 56, 330, 22), capsule(56, 330, 58, 400, 21)], 'steel', angle=1.5, tone=2, dim=0.2, details=['M36 318 h40'])
    sc.layer([Shp([(30, 190), (92, 174), (106, 214), (84, 254), (30, 244)])], 'steel', angle=0.5, tone=2, dim=0.2, details=['M36 208 L96 194'])
    # 허리 (화면 아래에서 잘린다)와 허리 장갑의 윗단
    sc.layer([Shp([(100, 330), (196, 324), (200, 400), (96, 400)])], 'steel', tone=2)
    sc.layer([Shp([(84, 360), (150, 354), (212, 350), (222, 400), (78, 400)])], 'steel', angle=0.2, tone=1,
             details=['M92 374 L214 366'], rivets=[(94, 366), (206, 360)])
    # 몸통 옆면(어둡게)과 정면(중간)
    sc.layer([Shp([(182, 196), (240, 210), (244, 280), (226, 336), (196, 336), (190, 280)])], 'steel', angle=0.3, tone=2,
             details=['M194 296 L238 302'])
    sc.layer([Shp([(66, 204), (182, 196), (190, 280), (196, 336), (98, 340), (62, 280)])], 'steel', angle=-0.2, tone=1,
             details=['M90 316 L186 312'])
    # 윗가슴 장갑판 (밝게, 환기 홈)
    sc.layer([Shp([(74, 210), (178, 202), (184, 248), (128, 258), (72, 250)])], 'steel', angle=-0.2, tone=0,
             details=['M84 224 L116 221', 'M84 236 L114 234', 'M142 220 L172 217', 'M142 232 L172 230'], rivets=[(82, 214), (172, 206)])
    # 노심
    sc.layer([ell(128, 290, 25, 25)], 'dark')
    sc.layer([hexagon(128, 290, 16, 0.52)], 'temper', hot=True)
    # 목과 깃 장갑
    sc.layer([rrect(120, 160, 44, 40, 4)], 'dark')
    sc.layer([Shp([(88, 194), (148, 184), (204, 190), (208, 206), (148, 202), (84, 210)])], 'dark')
    # 옆머리 감지 날개
    sc.layer([Shp([(188, 92), (232, 58), (242, 68), (198, 114)])], 'steel', angle=0.8, tone=1)
    # 투구: 정면(밝음) + 옆면(어둡게), 이마의 낮은 능선
    sc.layer([Shp([(104, 84), (148, 68), (156, 88), (156, 156), (136, 176), (112, 166), (100, 130)])], 'steel', angle=1.2, tone=0)
    sc.layer([Shp([(148, 68), (190, 80), (200, 120), (190, 160), (156, 156), (156, 88)])], 'steel', angle=0.9, tone=2)
    sc.layer([Shp([(130, 64), (142, 52), (152, 66), (148, 84), (132, 86)])], 'steel', angle=1.2, tone=1)
    # 턱 가리개의 환기구, 옆뺨
    sc.layer([Shp([(108, 136), (156, 132), (156, 156), (136, 176), (114, 166)])], 'steel', tone=1,
             details=['M116 146 h32', 'M118 156 h28', 'M122 165 h20'])
    sc.layer([Shp([(156, 132), (194, 136), (188, 160), (156, 156)])], 'dark')
    # 달군 눈 가리개: 정면에서 옆면으로 치켜 올라간다
    sc.layer([Shp([(98, 112), (156, 106), (202, 98), (200, 110), (158, 120), (100, 126)])], 'temper', hot=True)
    # 가까운 쪽 어깨 장갑: 큰 판(밝게) 위에 능선 판 한 겹
    sc.layer([Shp([(182, 160), (256, 148), (284, 196), (274, 258), (212, 256), (192, 216)])], 'steel', angle=0.55, tone=0,
             details=['M196 188 L266 178', 'M202 208 L274 200', 'M206 230 L272 224'], rivets=[(198, 170), (254, 160), (266, 250)])
    sc.layer([Shp([(186, 156), (250, 144), (260, 162), (196, 176)])], 'steel', angle=0.55, tone=1)
    # 가까운 쪽 팔: 굵은 위팔과 팔꿈치 아래 넓은 팔뚝 장갑 (만든 사람: 팔이 너무 얇다)
    sc.layer([capsule(242, 262, 250, 336, 28)], 'steel', angle=1.5, tone=1, details=['M222 300 h52'])
    sc.layer([Shp([(214, 330), (286, 322), (288, 400), (212, 400)])], 'steel', angle=1.5, tone=2,
             details=['M218 352 L286 346', 'M218 376 L286 372'], rivets=[(222, 336), (278, 330)])


def T(shapes, k=1.0, dx=0.0, dy=0.0):
    """모양 목록을 배율 k로 줄이고 옮긴다."""
    return [Shp([(x * k + dx, y * k + dy) for x, y in sh.pts]) for sh in shapes]


def hexagon(cx, cy, r, rot=0.0):
    return Shp([(cx + r * math.cos(rot + k * math.pi / 3), cy + r * math.sin(rot + k * math.pi / 3)) for k in range(6)])


def soldier_parts():
    """행진하는 보병 한 명 (가운데 x=150, 땅 y=340): (모양, 종류, 단계) 목록."""
    return [([capsule(96, 340, 96, 96, 4.5)], 'dark', 0),
            ([capsule(138, 236, 132, 290, 11), capsule(132, 290, 128, 334, 9), blob([(112, 328), (136, 328), (140, 346), (106, 346)], t=0.5),
              capsule(162, 236, 170, 290, 11), capsule(170, 290, 176, 334, 9), blob([(166, 328), (190, 328), (197, 346), (162, 346)], t=0.5)], 'steel', 1),
            ([Shp([(122, 196), (178, 196), (186, 246), (150, 254), (114, 246)])], 'steel', 2),
            ([Shp([(110, 124), (190, 124), (184, 160), (172, 200), (128, 200), (116, 160)])], 'steel', 0),
            ([capsule(112, 132, 100, 178, 10), capsule(100, 178, 96, 212, 9), capsule(188, 132, 200, 176, 10), capsule(200, 176, 196, 212, 9)], 'steel', 2),
            ([blob([(134, 78), (150, 70), (166, 78), (170, 100), (163, 116), (137, 116), (130, 100)], t=0.8),
              blob([(146, 74), (150, 48), (154, 74)], t=0.5)], 'steel', 1)]


def quenching(sc):
    """담금질 (전략 1): 집게에 물린 칼날이 물통에 잠긴다. 물가에서 김이 가늘어지며 흔들리듯 솟고, 날에 담금질 색이 번진다."""
    sc.sun = 200
    sc.heat = (150, 250)
    sc.layer([rrect(52, 304, 196, 74, 4)], 'dark')
    sc.layer([Shp([(132, 100), (168, 100), (170, 300), (150, 336), (130, 300)])], 'temper', details=['M150 110 V296'])
    sc.layer([rrect(60, 312, 180, 58, 2)], 'water')
    sc.layer([rrect(142, 50, 16, 48, 3)], 'steel', tone=1)
    sc.layer([Shp([(108, 92), (192, 92), (184, 106), (116, 106)])], 'steel', tone=0)
    sc.layer([band(148, 64, 262, 28, 9), band(160, 78, 270, 46, 9)], 'steel', tone=2)
    steam = []
    for x0, ph in ((80, 0), (104, 2), (196, 1), (220, 3)):
        y, w = 300, 12.0
        for j in range(5):
            h = 16 - j * 1.5
            x = x0 + 5 * math.sin(j * 1.3 + ph)
            steam.append(rrect(x - w / 2, y - h, w, h, 2))
            y -= h + 6 + j * 2
            w -= 1.4
    sc.layer(steam, 'steam', dim=0.1)


def steel_hound(sc):
    """강철 사냥개 (2코스트): 몸이 길고 가슴이 깊은 강철 사냥개가 오른쪽으로 내달린다. 이기면 다음 결투에서 먼저 친다."""
    sc.layer([capsule(98, 214, 58, 186, 5)], 'steel', tone=2)
    sc.layer([capsule(114, 240, 96, 292, 6), capsule(198, 240, 228, 286, 6)], 'steel', tone=2)
    sc.layer([blob([(90, 214), (130, 198), (190, 196), (226, 210), (216, 242), (160, 246), (108, 242)], t=0.8)], 'steel', tone=0,
             details=['M142 204 L136 238', 'M162 200 L158 242'])
    sc.layer([capsule(208, 214, 226, 180, 12), blob([(212, 164), (238, 158), (270, 168), (268, 182), (238, 190), (214, 186)], t=0.7),
              blob([(218, 166), (226, 144), (236, 164)], t=0.6)], 'steel', tone=1, details=['M244 176 H262'])
    sc.layer([capsule(120, 226, 100, 268, 12), capsule(100, 268, 122, 300, 8), ell(128, 302, 11, 6),
              capsule(202, 230, 238, 266, 8), ell(244, 268, 11, 6)], 'steel', tone=1)
    sc.layer([Shp([(200, 206), (222, 194), (228, 206), (206, 218)])], 'temper')


def girder_shieldbearer(sc):
    """철골 방패병 (3코스트): H형강 플랜지와 X자 버팀대로 짠 큰 방패를 앞세운 병사. 장비가 둘 이상이면 더 단단해진다."""
    sc.layer([capsule(196, 128, 230, 76, 4.5)], 'dark')
    sc.layer([blob([(232, 52), (240, 74), (234, 86), (226, 86), (222, 74)], t=0.7)], 'temper')
    sc.layer([capsule(150, 300, 146, 344, 11), capsule(186, 300, 192, 344, 11),
              blob([(128, 338), (154, 338), (158, 354), (122, 354)], t=0.5), blob([(184, 338), (208, 338), (214, 354), (180, 354)], t=0.5)],
             'steel', tone=2)
    sc.layer([blob([(150, 120), (210, 120), (216, 150), (206, 240), (160, 240), (150, 150)], t=0.6)], 'steel', tone=0,
             details=['M182 128 V232'])
    sc.layer([capsule(208, 132, 222, 180, 10), capsule(222, 180, 214, 220, 9), capsule(166, 132, 150, 170, 10)], 'steel', tone=2)
    sc.layer([blob([(160, 78), (178, 70), (196, 78), (200, 100), (192, 116), (164, 116), (156, 100)], t=0.8),
              blob([(175, 74), (178, 50), (181, 74)], t=0.5)], 'steel', tone=1, details=['M162 94 H194'])
    sc.layer([Shp([(64, 140), (176, 140), (176, 262), (120, 318), (64, 262)])], 'steel', tone=1)
    sc.layer([band(72, 150, 168, 262, 13), band(168, 150, 72, 262, 13), band(72, 262, 120, 308, 11), band(168, 262, 120, 308, 11)],
             'steel', tone=2)
    sc.layer([rrect(56, 132, 128, 16, 3), rrect(64, 254, 112, 12, 2)], 'steel', tone=0)
    sc.layer([hexagon(120, 206, 12, 0.52)], 'temper')


def welder_knight(sc):
    """용접공 기사 (4코스트): 토치로 두 동강 난 대검을 하나로 이어 붙이는 기사. 이음매가 달아올라 불꽃이 튄다."""
    sc.layer([capsule(116, 236, 110, 290, 11), capsule(110, 290, 106, 334, 9), blob([(90, 328), (114, 328), (118, 346), (84, 346)], t=0.5),
              capsule(140, 236, 146, 290, 11), capsule(146, 290, 150, 334, 9), blob([(142, 328), (166, 328), (172, 346), (138, 346)], t=0.5)],
             'steel', tone=1)
    sc.layer([Shp([(102, 198), (154, 198), (162, 238), (96, 238)])], 'steel', tone=2, details=['M100 218 H158'])
    sc.layer([Shp([(94, 120), (162, 120), (158, 156), (148, 200), (108, 200), (98, 156)])], 'steel', tone=0,
             details=['M128 126 V196', 'M104 134 L128 152 L152 134'])
    sc.layer([capsule(98, 132, 86, 172, 10), capsule(86, 172, 90, 206, 9), capsule(158, 132, 178, 166, 10), capsule(178, 166, 196, 176, 9)],
             'steel', tone=2)
    sc.layer([blob([(112, 78), (128, 70), (144, 78), (148, 100), (140, 114), (116, 114), (108, 100)], t=0.8)], 'steel', tone=1,
             details=['M115 94 H141'])
    sc.layer([band(194, 176, 212, 184, 9)], 'dark')
    sc.layer([rrect(220, 38, 16, 30, 3)], 'dark')
    sc.layer([Shp([(200, 66), (256, 66), (250, 78), (206, 78)])], 'steel', tone=2)
    sc.layer([Shp([(216, 78), (240, 78), (240, 176), (216, 176)])], 'steel', tone=0)
    sc.layer([Shp([(216, 192), (240, 192), (240, 296), (228, 324), (216, 296)])], 'steel', tone=1)
    sc.layer([rrect(212, 176, 32, 18, 2)] + [rrect(x, y, 7, 5, 1) for x, y in ((196, 160), (200, 198), (188, 190), (204, 146), (248, 168), (250, 200))],
             'temper', hot=True)


def crane_giant(sc):
    """크레인 거인 (5코스트): 한쪽 팔이 격자 붐인 거인. 갈고리에 매단 방패(장비)를 옆 칸으로 넘겨 준다."""
    sc.layer([capsule(122, 262, 104, 312, 13), capsule(104, 312, 96, 350, 10), blob([(76, 344), (102, 344), (108, 362), (70, 362)], t=0.5),
              capsule(154, 262, 168, 312, 13), capsule(168, 312, 174, 350, 10), blob([(164, 344), (190, 344), (196, 362), (160, 362)], t=0.5)],
             'steel', tone=2)
    sc.layer([rrect(110, 234, 56, 30, 6)], 'steel', tone=1)
    sc.layer([Shp([(88, 150), (182, 150), (176, 192), (162, 240), (114, 240), (100, 192)])], 'steel', tone=0,
             details=['M135 156 V236', 'M102 166 L135 190 L168 166'])
    sc.layer([capsule(92, 160, 72, 214, 11), capsule(72, 214, 70, 254, 9), ell(70, 262, 10, 9)], 'steel', tone=2)
    sc.layer([band(176, 170, 236, 70, 24)], 'steel', tone=1,
             details=['M178 156 L196 154 L190 134 L208 130 L204 110 L222 106 L218 86 L234 82'])
    sc.layer([ell(178, 160, 14, 14), blob([(122, 110), (136, 102), (150, 110), (152, 130), (144, 144), (128, 144), (120, 130)], t=0.8)],
             'steel', tone=1, details=['M126 124 H146'])
    sc.layer([rrect(226, 56, 30, 18, 3), capsule(244, 74, 244, 168, 4.5)], 'steel', tone=2)
    sc.layer([Shp([(214, 172), (274, 172), (272, 208), (244, 246), (216, 208)])], 'steel', tone=0, details=['M244 178 V240'])
    sc.layer([hexagon(244, 202, 9, 0.52)], 'temper')


def bridge_guardian(sc):
    """교각 수호자 (6코스트): 두 팔로 다리 상판을 떠받친 거인. 벌린 다리가 아치가 되어 그 아래 아군을 지킨다."""
    for shapes, kind, tone in soldier_parts():
        sc.layer(T(shapes, 0.34, 150 - 0.34 * 150, 352 - 0.34 * 340), kind, tone=tone, dim=0.45)
    sc.layer([rrect(24, 62, 252, 28, 3)], 'steel', tone=1, details=['M24 70 H276', 'M24 82 H276'])
    sc.layer([capsule(112, 152, 100, 100, 11), capsule(100, 100, 98, 92, 10), capsule(188, 152, 200, 100, 11), capsule(200, 100, 202, 92, 10)],
             'steel', tone=2)
    sc.layer([ell(98, 92, 12, 10), ell(202, 92, 12, 10)], 'steel', tone=1)
    sc.layer([Shp([(102, 142), (198, 142), (192, 186), (176, 228), (124, 228), (108, 186)])], 'steel', tone=0,
             details=['M150 148 V222', 'M112 158 L150 186 L188 158'])
    sc.layer([blob([(134, 108), (150, 100), (166, 108), (168, 128), (160, 140), (140, 140), (132, 128)], t=0.8)], 'steel', tone=1,
             details=['M138 120 H162'])
    sc.layer([rrect(122, 224, 56, 22, 5)], 'steel', tone=2)
    sc.layer([capsule(132, 244, 98, 300, 14), capsule(98, 300, 86, 352, 12), blob([(64, 346), (96, 346), (100, 366), (58, 366)], t=0.5),
              capsule(168, 244, 202, 300, 14), capsule(202, 300, 214, 352, 12), blob([(204, 346), (236, 346), (242, 366), (200, 366)], t=0.5)],
             'steel', tone=1)
    sc.layer([Shp([(150, 152), (158, 162), (150, 172), (142, 162)])], 'temper')


def steel_tower(sc):
    """철탑 (지물 2): 송전 철탑. 두 다리가 위로 좁아지고 층마다 X자 버팀대, 팔 끝에 애자가 달린다."""
    lx = lambda y: 64 + (140 - 64) * (372 - y) / 282
    rx = lambda y: 236 - (236 - 160) * (372 - y) / 282
    levels = [372, 304, 244, 192, 146, 108]
    braces = []
    for y0, y1 in zip(levels, levels[1:]):
        braces += [band(lx(y0), y0, rx(y1), y1, 8), band(rx(y0), y0, lx(y1), y1, 8)]
    sc.layer(braces, 'steel', tone=2)
    sc.layer([band(64, 376, 140, 94, 11), band(236, 376, 160, 94, 11), rrect(138, 52, 24, 48, 3)], 'steel', tone=1)
    sc.layer([rrect(78, 116, 144, 10, 2), rrect(56, 168, 188, 10, 2)] + [rrect(lx(y) - 2, y - 5, rx(y) - lx(y) + 4, 10, 2) for y in (244, 304)],
             'steel', tone=0)
    sc.layer([capsule(x, y + 10, x, y + 30, 4.5) for x, y in ((84, 116), (216, 116), (62, 168), (238, 168))], 'dark')
    sc.layer([rrect(22, 370, 256, 14, 0)], 'dark')
    sc.layer([rrect(144, 40, 12, 12, 2)], 'temper')


def steelworks(sc):
    """제철소 (지물 3): 테를 두른 용광로 탑과 굵은 배관, 출선구에서 쇳물이 쏟아져 레이들에 담긴다."""
    sc.layer([rrect(36, 92, 22, 214, 2), rrect(242, 74, 22, 232, 2), rrect(64, 140, 16, 166, 2)], 'steel', tone=2, dim=0.45)
    sc.layer([band(174, 124, 222, 150, 14), capsule(222, 150, 222, 300, 9), band(40, 300, 118, 96, 12)], 'steel', tone=2,
             details=['M52 268 L66 274 M62 240 L76 246 M72 212 L86 218 M82 184 L96 190 M92 156 L106 162 M102 128 L116 134'])
    sc.layer([Shp([(104, 120), (176, 120), (190, 300), (90, 300)])], 'steel', tone=1)
    sc.layer([rrect(94, 150, 92, 12, 2), rrect(90, 206, 100, 12, 2), rrect(88, 262, 104, 12, 2), Shp([(108, 120), (172, 120), (160, 84), (120, 84)]),
              rrect(126, 58, 28, 28, 3)], 'steel', tone=0)
    sc.layer([Shp([(106, 326), (176, 326), (166, 366), (116, 366)])], 'steel', tone=0)
    sc.layer([rrect(22, 366, 256, 18, 0)], 'dark')
    sc.layer([band(140, 296, 140, 330, 12), rrect(110, 322, 62, 8, 3)], 'temper', hot=True)


def skyscraper_frame(sc):
    """마천루 골조 (지물 5): 기둥과 보로 층층이 쌓아 올린 철골, 가운데가 가장 높다. 꼭대기에서 타워크레인이 보를 올린다."""
    cols = [(70, 210), (110, 160), (150, 112), (190, 160), (230, 210)]
    sc.layer([rrect(x - 5, top, 10, 384 - top, 1) for x, top in cols], 'steel', tone=0)
    beams, xb = [], []
    for (xa, ta), (xb_, tb) in zip(cols, cols[1:]):
        top = max(ta, tb)
        for y in range(372, int(top), -36):
            beams.append(rrect(xa, y - 4, xb_ - xa, 9, 1))
        xb += [band(xa, 372, xb_, 336, 7), band(xb_, 372, xa, 336, 7)]
    sc.layer(beams, 'steel', tone=1)
    sc.layer(xb, 'steel', tone=2, dim=0.25)
    sc.layer([rrect(146, 54, 8, 60, 1), rrect(86, 54, 172, 9, 1), rrect(86, 50, 22, 18, 2), capsule(226, 62, 226, 112, 4)], 'dark')
    sc.layer([rrect(200, 112, 52, 10, 1)], 'steel', tone=1)
    sc.layer([rrect(144, 104, 12, 10, 2)], 'temper')


def skyscraper(sc):
    """마천루 (지물 6, 랜드마크): 계단처럼 물러나며 솟는 강철 마천루와 첨탑. 창은 세로 띠로 줄지어 선다."""
    sc.layer([rrect(26, 250, 44, 134, 1), rrect(230, 270, 44, 114, 1)], 'steel', tone=2, dim=0.35)
    blocks = [(68, 232, 196, 384), (90, 210, 146, 196), (110, 190, 104, 146), (126, 174, 80, 104)]
    sc.layer([Shp([(x0, y1), (x0, y0), (x1, y0), (x1, y1)]) for x0, x1, y0, y1 in blocks], 'steel', tone=0)
    wins = []
    for x0, x1, y0, y1 in blocks:
        for x in range(int(x0) + 10, int(x1) - 8, 16):
            wins.append(rrect(x, y0 + 10, 8, (y1 - y0) - 20, 1))
    sc.layer(wins, 'steel', tone=2)
    sc.layer([rrect(144, 40, 12, 44, 2), Shp([(138, 82), (162, 82), (156, 70), (144, 70)])], 'steel', tone=1)
    sc.layer([rrect(145, 28, 10, 14, 2)], 'temper')


def rivet_lock(sc):
    """리벳 고정 (전략 1): 방패를 팔에 묶는 띠쇠에 큰 리벳을 박는다. 가운데 리벳이 달아오른 채 망치를 맞는다."""
    sc.layer([Shp([(80, 116), (204, 116), (202, 220), (142, 300), (82, 220)])], 'steel', tone=1, details=['M142 124 V288'])
    sc.layer([rrect(68, 164, 148, 30, 3)], 'steel', tone=2)
    sc.layer([ell(x, 179, 9, 9) for x in (92, 117, 167, 192)], 'steel', tone=0)
    sc.layer([ell(142, 179, 10, 10)], 'temper', hot=True)
    sc.layer([band(190, 120, 258, 52, 11)], 'steel', tone=2)
    sc.layer([rot_rect(176, 132, 56, 28, 45, 3)], 'steel', tone=0)


def demolition(sc):
    """철거 (전략 2): 사슬에 매달린 철구가 철골 건물을 들이받는다. 보가 기울고 판이 떨어진다."""
    sc.layer([rrect(166, 136, 12, 248, 1), rrect(226, 112, 12, 272, 1)], 'steel', tone=0)
    sc.layer([rrect(178, 300, 48, 10, 1), rrect(178, 236, 48, 10, 1), band(150, 150, 250, 118, 10)], 'steel', tone=1)
    sc.layer([rot_rect(x, y, 14, 9, a, 1) for x, y, a in ((150, 214, 20), (134, 252, 60), (160, 284, -30), (120, 300, 10), (200, 352, 0),
                                                         (148, 360, 35))], 'steel', tone=2, dim=0.2)
    sc.layer([band(86, 22, 100, 150, 9)], 'steel', tone=2)
    sc.layer([ell(104, 192, 38, 38)], 'steel', tone=1, details=['M76 192 H132', 'M104 164 V220'])
    sc.layer([rrect(x, y, 7, 5, 1) for x, y in ((146, 178), (152, 196), (146, 210), (156, 186))], 'temper', hot=True)


def blast_furnace(sc):
    """용광로 (전략 2): 사슬에 매달린 도가니에 검과 방패가 녹아들고, 쏟아진 쇳물이 거푸집에서 한 자루의 대검으로 굳는다."""
    sc.layer([band(150, 22, 150, 82, 8)], 'steel', tone=2)
    sc.layer([band(124, 104, 104, 46, 9), rrect(92, 52, 36, 9, 2)], 'steel', tone=0)
    sc.layer([blob([(156, 96), (168, 60), (198, 58), (204, 96)], t=0.6)], 'steel', tone=1)
    sc.layer([Shp([(90, 92), (210, 92), (198, 172), (102, 172)])], 'steel', tone=2)
    sc.layer([rrect(82, 84, 136, 14, 3)], 'steel', tone=1)
    sc.layer([rrect(54, 266, 216, 46, 4)], 'dark')
    sc.layer([band(204, 160, 206, 270, 12)], 'temper', hot=True)
    sc.layer([Shp([(84, 280), (226, 280), (248, 289), (226, 298), (84, 298)]), rrect(70, 272, 12, 34, 2)], 'temper', hot=True, tone=1)


def hammer(sc):
    """망치 (특수 1): 모루 위로 치켜든 큰 망치. 때리는 면이 달아올라 있다."""
    sc.layer([Shp([(80, 300), (226, 300), (210, 318), (202, 348), (224, 372), (82, 372), (104, 348), (96, 318)]),
              blob([(80, 300), (40, 302), (80, 318)], t=0.5)], 'steel', tone=2)
    sc.layer([band(76, 256, 196, 112, 11)], 'steel', tone=2)
    sc.layer([band(70, 262, 98, 230, 13)], 'steel', tone=1)
    sc.layer([rot_rect(204, 100, 80, 40, 40, 4)], 'steel', tone=0, details=['M186 80 L218 118'])
    sc.layer([rot_rect(232, 124, 12, 40, 40, 2)] + [rrect(x, y, 7, 5, 1) for x, y in ((140, 286), (160, 280), (124, 280), (176, 288))],
             'temper', hot=True)


def plate_armor(sc):
    """판금 갑옷 (특수 2): 갑옷걸이에 걸린 투구, 흉갑, 어깨받이, 허리 판."""
    sc.layer([capsule(150, 250, 150, 362, 7), rrect(100, 360, 100, 16, 3)], 'dark')
    sc.layer([Shp([(116, 198), (184, 198), (194, 232), (150, 242), (106, 232)])], 'steel', tone=2)
    sc.layer([Shp([(110, 232), (190, 232), (198, 258), (150, 268), (102, 258)])], 'steel', tone=1)
    sc.layer([Shp([(104, 110), (196, 110), (192, 150), (180, 200), (120, 200), (108, 150)])], 'steel', tone=0,
             details=['M150 116 V196', 'M112 126 L150 154 L188 126', 'M116 150 L150 176 L184 150'])
    sc.layer([Shp([(82, 108), (122, 100), (128, 124), (106, 148), (78, 140)]), Shp([(218, 108), (178, 100), (172, 124), (194, 148), (222, 140)])],
             'steel', tone=1, details=['M84 120 L122 112', 'M216 120 L178 112'])
    sc.layer([rrect(130, 92, 40, 20, 6)], 'steel', tone=2)
    sc.layer([blob([(134, 58), (150, 50), (166, 58), (170, 80), (162, 94), (138, 94), (130, 80)], t=0.8), blob([(146, 54), (150, 32), (154, 54)], t=0.5)],
             'steel', tone=1, details=['M136 72 H164'])
    sc.layer([Shp([(150, 138), (158, 148), (150, 158), (142, 148)])], 'temper')


def rebar(sc):
    """철근 (특수 2): 콘크리트 속의 철근 격자. 위에서 내려온 금이 철근에 막혀 멈춘다."""
    sc.layer([rrect(36, 84, 228, 284, 2)], 'dark', dim=0.1, details=['M36 120 L60 126 L70 112 L84 132'])
    sc.layer([rrect(x - 5, 64, 10, 316, 2) for x in (84, 128, 172, 216)], 'steel', tone=0,
             details=[f'M{x - 4} {y} l8 -4' for x in (84, 128, 172, 216) for y in range(80, 370, 18)])
    sc.layer([rrect(46, y - 5, 208, 10, 2) for y in (132, 200, 268, 336)], 'steel', tone=1)
    sc.layer([rrect(x - 7, y - 7, 14, 14, 2) for x, y in ((84, 132), (172, 200), (128, 268), (216, 336))], 'temper')


def forging(sc):
    """단조 (특수 1): 집게로 잡은 달군 쇳덩이를 모루 위에서 망치로 두드린다. 불꽃이 튄다."""
    sc.layer([Shp([(84, 296), (224, 296), (208, 314), (200, 346), (220, 370), (88, 370), (108, 346), (100, 314)]),
              blob([(84, 296), (44, 298), (84, 314)], t=0.5)], 'steel', tone=2)
    sc.layer([band(36, 246, 116, 278, 9), band(36, 270, 116, 288, 9)], 'steel', tone=1)
    sc.layer([rrect(108, 270, 88, 22, 6)] + [rrect(x, y, 7, 5, 1) for x, y in ((92, 252), (106, 236), (204, 252), (214, 270), (120, 222), (196, 236))],
             'temper', hot=True)
    sc.layer([band(196, 200, 262, 124, 10)], 'steel', tone=2)
    sc.layer([rot_rect(176, 214, 66, 32, -48, 4)], 'steel', tone=0)


# ---- 2차로 고친 카드 (2026-11-30): 약했던 다섯 장 중 만든 사람이 고친 판을 고른 셋.
#      강철 사냥개와 제철소는 원래 그림이 낫다고 해서 그대로 두었다. ----

def steam_unicorn(sc):
    """증기 유니콘 (6코스트, 2026-12-02 기관차 기병을 바꿈): 옆에서 본 질주. 보일러 몸통·큰 동륜 둘·배장기를 단 강철 말에
    이마의 달군 드릴 뿔, 등의 굴뚝에서 피어오르는 김. 기수는 없다. 기관차 기병 그림에서 기수와 창을 빼고 뿔과 김, 강판 갈기를 더했다."""
    K, DX, DY = 1.0, -16, -12

    def tp(d):
        """각인 선 경로(M L H V h)를 같은 배율·이동으로."""
        out, toks, i = [], re.findall(r'[MLHVhv]|-?\d+(?:\.\d+)?', d), 0
        while i < len(toks):
            c = toks[i]
            if c in 'ML':
                out += [c, f'{float(toks[i + 1]) * K + DX:.1f}', f'{float(toks[i + 2]) * K + DY:.1f}']; i += 3
            elif c == 'H':
                out += [c, f'{float(toks[i + 1]) * K + DX:.1f}']; i += 2
            elif c == 'V':
                out += [c, f'{float(toks[i + 1]) * K + DY:.1f}']; i += 2
            else:
                out += [c, f'{float(toks[i + 1]) * K:.1f}']; i += 2
        return ' '.join(out)

    def L(shapes, kind, **kw):
        if 'details' in kw:
            kw['details'] = [tp(x) for x in kw['details']]
        sc.layer(T(shapes, K, DX, DY), kind, **kw)

    L([capsule(100, 246, 70, 292, 8), capsule(70, 292, 54, 304, 6)], 'steel', tone=2, dim=0.35)       # 뒷다리 (먼 쪽)
    L([capsule(210, 246, 230, 300, 8)], 'steel', tone=2, dim=0.35)                                     # 앞다리 (먼 쪽)
    # 굴뚝에서 피어오르는 김
    steam = []
    for k, (x, y, w, h) in enumerate([(84, 150, 26, 14), (78, 128, 30, 16), (86, 104, 34, 18), (76, 80, 38, 18)]):
        steam.append(rrect(x + 3 * math.sin(k * 1.7), y, w, h, 6))
    L(steam, 'steam', dim=0.1)
    L([rrect(88, 160, 22, 36, 2)], 'dark')                                                             # 굴뚝
    L([capsule(86, 222, 200, 222, 30)], 'steel', tone=2, details=['M118 194 V250', 'M150 192 V252', 'M182 194 V250'])
    L([ell(118, 252, 25, 25), ell(176, 252, 25, 25)], 'steel', tone=0, details=['M118 230 V274 M96 252 H140', 'M176 230 V274 M154 252 H198'])
    L([ell(118, 252, 7, 7), ell(176, 252, 7, 7), band(118, 252, 176, 252, 5)], 'dark')                 # 동륜과 연결봉
    L([Shp([(224, 226), (258, 272), (216, 272)])], 'steel', tone=1, details=['M228 238 L232 270 M240 250 L244 270'])
    L([capsule(206, 212, 228, 168, 14)], 'steel', tone=2)                                              # 목
    # 강판 갈기: 목 뒤를 따라 비스듬히 겹친 판
    L([Shp([(196, 206), (204, 182), (216, 186)]), Shp([(204, 186), (212, 162), (224, 168)]), Shp([(212, 166), (222, 146), (232, 154)])],
             'steel', tone=0)
    L([blob([(220, 154), (246, 144), (274, 152), (284, 166), (262, 178), (230, 176)], t=0.7),
              blob([(224, 156), (222, 132), (238, 150)], t=0.6)], 'steel', tone=1, details=['M250 160 h14'])
    # 이마의 드릴 뿔 (달군 쇠)
    L([Shp([(242, 152), (268, 140), (290, 80)])], 'temper', hot=True, details=['M250 140 L268 132', 'M258 122 L274 114', 'M266 104 L280 98'])
    L([capsule(100, 248, 82, 296, 8), capsule(82, 296, 92, 316, 6), capsule(204, 248, 250, 276, 8), capsule(250, 276, 262, 270, 6)],
             'steel', tone=1)                                                                                 # 가까운 다리

def mobilization(sc):
    """총동원 (전략 2): 앞 병정이 창 대신 큰 깃발을 들고, 뒤로 갈수록 작고 흐린 병정 둘이 겹치지 않게 따라선다."""
    for k, cx, ground, dim in ((0.46, 64, 270, 0.5), (0.6, 130, 306, 0.25)):
        for shapes, kind, tone in soldier_parts():
            sc.layer(T(shapes, k, cx - k * 150, ground - k * 340), kind, tone=tone, dim=dim)
    k, cx, g = 0.78, 206, 360
    dx, dy = cx - k * 150, g - k * 340
    for shapes, kind, tone in soldier_parts():
        sc.layer(T(shapes, k, dx, dy), kind, tone=tone)
    sc.layer(T([capsule(96, -40, 96, 96, 4.5)], k, dx, dy), 'dark')                                        # 깃대를 투구 위로 높이 늘인다
    sc.layer(T([Shp([(100, -36), (184, -30), (168, -6), (184, 18), (100, 16)])], k, dx, dy), 'steel', tone=0)  # 깃발 (투구보다 위)
    sc.layer(T([Shp([(126, -20), (144, -8), (126, 4), (108, -8)])], k, dx, dy), 'temper')


def bolt_joint(sc):
    """가시 방패 (강화 2, 옛 볼트 결합): 강판을 이어 붙인 연 모양 방패. 가장자리에 쇠가시가 돋고,
    가운데 돌기에서 달군 큰 가시가 앞으로 솟는다. 방패라서 방어, 가시라서 공격.
    (크게 키운 판보다 이 작은 판이 낫다고 만든 사람이 골랐다, 2026-12-02)"""
    # 방패 몸: 위 두 판(밝음·중간)과 아래 판(어두움)으로 나눠 이어 붙인 강판처럼
    sc.layer([Shp([(92, 100), (150, 100), (150, 190), (86, 190)])], 'steel', tone=1)
    sc.layer([Shp([(150, 100), (208, 100), (214, 190), (150, 190)])], 'steel', tone=2)
    sc.layer([Shp([(86, 190), (214, 190), (150, 312)])], 'steel', tone=0, details=['M150 196 V300'])
    # 가장자리 쇠가시
    spikes = []
    for (x, y, dx, dy) in ((104, 100, 0, -1), (150, 100, 0, -1), (196, 100, 0, -1), (88, 146, -1, 0), (212, 146, 1, 0),
                           (100, 230, -0.8, 0.6), (200, 230, 0.8, 0.6), (150, 312, 0, 1)):
        px, py = -dy, dx
        spikes.append(Shp([(x + px * 9, y + py * 9), (x + dx * 26, y + dy * 26), (x - px * 9, y - py * 9)]))
    sc.layer(spikes, 'steel', tone=0)
    # 가운데 돌기와 달군 큰 가시
    sc.layer([ell(150, 182, 26, 26)], 'steel', tone=2)
    sc.layer([Shp([(138, 182), (150, 132), (162, 182)]), ell(150, 182, 10, 10)], 'temper', hot=True)


# ---- 초상 (지휘관) ----
# 판 위 장부와 결투 무대의 둥근 초상. 화면이 (150,170) 중심, 반지름 약 120의 원으로 자른다. 얼굴은 y 120~200.

def hero_steel(sc):
    """제철장 볼크: 대장간의 장군. 리벳 박은 투구의 눈구멍에서 달군 눈빛, 짙은 수염, 큰 어깨받이, 어깨에 걸친 망치."""
    # 어깨 너머 망치 자루와 머리
    sc.layer([band(196, 300, 226, 120, 10)], 'dark')
    sc.layer([rot_rect(228, 106, 60, 34, -12, 4)], 'steel', tone=2, details=['M212 92 L218 122', 'M240 88 L246 118'],
             rivets=[(208, 98), (250, 92)])
    sc.layer([rot_rect(259, 100, 12, 28, -12, 2)], 'temper', hot=True)
    # 가슴과 어깨받이
    sc.layer([Shp([(84, 246), (216, 246), (240, 300), (244, 400), (56, 400), (60, 300)])], 'steel', tone=0,
             details=['M150 252 V396', 'M92 290 L150 330 L208 290', 'M78 340 L150 380 L222 340'], rivets=[(98, 262), (202, 262), (120, 300), (180, 300)])
    sc.layer([Shp([(30, 252), (72, 220), (122, 222), (130, 252), (112, 300), (40, 312)]),
              Shp([(270, 252), (228, 220), (178, 222), (170, 252), (188, 300), (260, 312)])], 'steel', tone=1,
             details=['M40 270 L118 250', 'M46 292 L112 274', 'M260 270 L182 250', 'M254 292 L188 274'],
             rivets=[(58, 240), (100, 230), (242, 240), (200, 230)])
    sc.layer([rrect(124, 206, 52, 30, 4)], 'steel', tone=2, details=['M126 220 H174'])
    # 수염
    sc.layer([blob([(110, 168), (190, 168), (196, 198), (182, 232), (164, 252), (150, 258), (136, 252), (118, 232), (104, 198)], t=0.7)], 'gold',
             details=['M128 194 L138 236', 'M150 198 V250', 'M172 194 L162 236', 'M136 180 Q150 188 164 180'])
    # 투구
    sc.layer([blob([(112, 112), (150, 88), (188, 112), (196, 148), (192, 172), (108, 172), (104, 148)], t=0.8)], 'steel', tone=0,
             details=['M108 128 Q150 112 192 128'], rivets=[(116, 120), (184, 120), (110, 160), (190, 160)])
    sc.layer([band(150, 84, 150, 128, 10)], 'steel', tone=2)
    sc.layer([rrect(118, 140, 64, 14, 3)], 'dark')
    sc.layer([rrect(124, 142, 14, 9, 2), rrect(162, 142, 14, 9, 2)], 'temper', hot=True)
    sc.layer([band(150, 136, 150, 172, 9)], 'steel', tone=1)


def hero_hagen(sc):
    """도시 설계자 하겐: 여러 턴에 걸쳐 마천루를 올리는 느리고 계산적인 설계자. 메마르고 냉소적이다.
    성별을 짐작할 수 없게 (2026-12-04 만든 사람: 중립으로 보이려면 살짝 부드럽게): 턱까지 내려와 얼굴을 감싸는 강판 머리와 옆으로 넘긴 앞머리,
    턱이 짧고 둥근 한 장의 얼굴판, 한쪽 눈은 가는 틈, 다른 눈은 계기처럼 바늘이 든 외알 렌즈(놋쇠 테, 담금질 렌즈), 담담한 짧은 일자 입, 넥타이 없이 여민 높은 깃.
    왼쪽 어깨 앞에 다리를 벌린 큰 제도용 컴퍼스를 세우고, 오른쪽 어깨 뒤로 계단처럼 물러나는 마천루가 선다.
    볼크(둥근 투구, 달군 두 눈, 놋쇠 수염, 큰 어깨받이, 오른쪽 어깨의 망치)와 갈리게 어깨받이 없이 반듯한 코트 어깨.
    2026-12-05 만든 사람: '어깨 좀더 넓히고 머리 길이 약간 줄여' → 어깨를 볼크만큼(30~270) 넓히고 머리 끝을 턱 중간까지 올렸다."""
    # 오른쪽 어깨 뒤의 마천루들 (셋백과 첨탑, 흐리게)
    sc.layer([Shp([(278, 400), (278, 132), (266, 132), (266, 100), (254, 100), (254, 74), (240, 74), (240, 100), (226, 100), (226, 132), (212, 132), (212, 400)]),
              Shp([(212, 400), (212, 178), (196, 178), (196, 400)])],
             'steel', tone=2, dim=0.7, details=['M224 146 V250 M240 114 V250 M254 114 V250 M268 146 V250'])
    sc.layer([rrect(244, 46, 8, 30, 1)], 'steel', tone=2, dim=0.7)
    # 왼쪽 어깨 앞에 세운 제도용 컴퍼스: 놋쇠 손잡이와 경첩, 넓게 벌린 두 다리 (아래는 코트에 가린다)
    sc.layer([band(78, 104, 38, 290, 10), band(78, 104, 120, 290, 10)], 'steel', tone=0)
    sc.layer([rrect(74, 72, 8, 22, 2), ell(78, 102, 11, 11)], 'gold')
    # 코트: 넓고 반듯한 어깨 (볼크의 어깨받이 폭만큼)
    sc.layer([Shp([(28, 400), (30, 292), (52, 266), (96, 252), (128, 248), (172, 248), (204, 252), (248, 266), (270, 292), (272, 400)])], 'steel', tone=1,
             details=['M76 330 L58 400', 'M224 330 L242 400', 'M52 268 L96 254', 'M248 268 L204 254'])
    # 셔츠 앞섶 (넥타이 없이 여민다), 넓은 옷깃
    sc.layer([Shp([(126, 250), (174, 250), (150, 316)])], 'steel', tone=0, details=['M150 254 V306'])
    sc.layer([Shp([(86, 258), (128, 248), (150, 316), (132, 360), (100, 300)]), Shp([(214, 258), (172, 248), (150, 316), (168, 360), (200, 300)])],
             'steel', tone=2, details=['M128 252 L150 316', 'M172 252 L150 316'])
    # 높은 깃 (커진 턱 옆으로 보이게 넓게). 머리칼(tone 2)과 이어져 두건처럼 보이지 않게 코트와 같은 tone 1
    sc.layer([Shp([(100, 198), (124, 226), (150, 240), (176, 226), (200, 198), (208, 252), (150, 260), (92, 252)])], 'steel', tone=1,
             details=['M100 198 L124 226 L150 240 L176 226 L200 198'])
    # 목 (가늘게)
    sc.layer([rrect(139, 196, 22, 36, 3)], 'dark')
    # 머리 묶음: 볼크의 머리(투구+수염 너비 92)와 크기를 맞추려고 눈높이 (150,150)을 중심으로 키운다.
    # 1.3배(2026-12-04) → 1.22배 (2026-12-05 만든 사람: '하겐 머리 약간만 작게'. 머리 너비 93으로 볼크와 같아진다)
    k = 1.22

    def hd(x, y):
        return (150 + (x - 150) * k, 150 + (y - 150) * k)

    def H(pp):
        return Shp([hd(x, y) for x, y in (pp.pts if isinstance(pp, Shp) else pp)])

    def Hd(d):
        """M L H V 절대 좌표로 된 각인 선을 같은 배율로."""
        toks, out, i, cmd = re.findall(r'[MLHV]|-?\d+\.?\d*', d), [], 0, None
        while i < len(toks):
            t = toks[i]
            if t in ('M', 'L', 'H', 'V'):
                cmd = t
                out.append(t)
                i += 1
            elif cmd in ('M', 'L'):
                out.append('%.1f %.1f' % hd(float(t), float(toks[i + 1])))
                i += 2
            else:
                x, y = hd(float(t), float(t))
                out.append('%.1f' % (x if cmd == 'H' else y))
                i += 1
        return ' '.join(out)
    # 턱 중간까지 내려와 얼굴을 감싸는 강판 머리 (뒤쪽 판)
    sc.layer([H(blob([(115, 180), (112, 140), (118, 104), (134, 86), (150, 82), (166, 86), (182, 104), (188, 140), (185, 180), (168, 186), (150, 182),
                      (132, 186)], t=0.6))], 'steel', tone=2)
    # 턱이 짧고 둥근 한 장의 얼굴판
    sc.layer([H(blob([(122, 124), (150, 116), (178, 124), (181, 156), (176, 180), (164, 196), (150, 201), (136, 196), (124, 180), (119, 156)], t=0.7))],
             'steel', tone=0, details=[Hd('M150 160 V169'), Hd('M143 184 H157')])
    # 옆으로 넘긴 앞머리 (오른쪽 가르마에서 왼쪽 관자놀이로)
    sc.layer([H([(116, 140), (118, 110), (132, 94), (150, 88), (170, 92), (184, 106), (184, 124), (172, 116), (154, 116), (136, 124), (124, 138)])],
             'steel', tone=2, details=[Hd('M166 96 L150 118')])
    # 왼눈: 가는 틈
    sc.layer([H(rrect(128, 148, 20, 5, 2))], 'dark')
    # 오른눈: 계기 같은 외알 렌즈 (놋쇠 테, 담금질 렌즈, 바늘)
    mx, my = hd(165, 149)
    sc.layer([ell(mx, my, 19 * k, 19 * k)], 'gold')
    sc.layer([ell(mx, my, 12 * k, 12 * k)], 'temper', details=[Hd('M165 149 L174 139')])


# ── 시즌 1 '별이 지는 밤' (2026-12-31) ─────────────────────

def flak_cannon(sc):
    """대공포 (3코스트, 기계): 하늘을 겨눈 쌍열 포. 세 발 받침 위의 포탑에서 굵은 포신 둘이 오른쪽 위로 뻗고, 포구만 달아 있다.
    효과(비행 유닛을 칠 때는 두 번 때린다): 포신이 둘."""
    sc.layer([ell(250, 60, 13, 11), ell(214, 44, 8, 7)], 'steam', dim=0.35)
    sc.layer([band(112, 318, 66, 364, 11), band(188, 318, 234, 364, 11), rrect(60, 358, 30, 10, 3), rrect(210, 358, 30, 10, 3)], 'steel', tone=2)
    sc.layer([Shp([(126, 256), (174, 256), (188, 324), (112, 324)])], 'steel', tone=1, details=['M150 262 V318'])
    sc.layer([band(142, 240, 222, 104, 13)], 'steel', tone=0)
    sc.layer([band(166, 252, 246, 116, 13)], 'steel', tone=1)
    sc.layer([band(140, 246, 186, 168, 30)], 'steel', tone=2, details=['M150 216 L182 234', 'M164 192 L196 210'])
    sc.layer([ell(146, 244, 30, 28)], 'steel', tone=0, details=['M128 244 H164'])
    sc.layer([rrect(86, 228, 36, 24, 5), capsule(104, 252, 104, 284, 5)], 'steel', tone=2)
    sc.layer([hexagon(146, 244, 9, 0.52)], 'temper')
    sc.layer([band(219, 109, 228, 94, 13), band(243, 121, 252, 106, 13)], 'temper', hot=True)
    sc.layer([rrect(22, 366, 256, 18, 0)], 'dark')


def air_raid_shelter(sc):
    """방공호 (건축 2): 흙에 반쯤 묻힌 둥근 강판 지붕. 겹겹의 아치 갈비와 두꺼운 문, 환기통 하나. 떨어지는 불덩이가 지붕 위에서 멎는다.
    효과(이 땅의 내 유닛은 전술로 체력이 줄지 않는다)."""
    sc.layer([parse('M44 334 V252 Q44 146 150 146 Q256 146 256 252 V334 Z')], 'steel', tone=1,
             details=['M70 334 V254 Q70 172 150 172 Q230 172 230 254 V334'])
    sc.layer([parse('M92 334 V258 Q92 196 150 196 Q208 196 208 258 V334 Z')], 'steel', tone=0,
             details=['M110 334 V262 Q110 214 150 214 Q190 214 190 262 V334'])
    sc.layer([parse('M118 334 V266 Q118 224 150 224 Q182 224 182 266 V334 Z')], 'steel', tone=2)
    sc.layer([rrect(130, 256, 40, 78, 4)], 'dark')
    sc.layer([capsule(214, 170, 214, 118, 8), rrect(200, 104, 28, 14, 3)], 'steel', tone=2)
    sc.layer([hexagon(150, 292, 9, 0.52)], 'temper')
    sc.layer([band(96, 44, 128, 108, 9), hexagon(132, 122, 10, 0.2)], 'temper', hot=True)
    sc.layer([rrect(22, 334, 256, 50, 0)], 'dark')


def meteoric_sword_a(sc):
    """운철 검의 첫 그림 (비교용, CARDS에 등록하지 않는다). 칼몸이 길이의 1/4쯤으로 넓고 칼끝이 뭉툭해 식칼처럼 보이고,
    무게가 왼쪽 위로 쏠려 다른 장비 그림보다 무겁다는 평으로 아래 meteoric_sword로 다시 그렸다 (2026-12-31).
    운철(철질 운석)을 벼린 넓은 검 한 자루가 칼끝을 왼쪽 위로 비스듬히 선다.
    칼몸에는 운철을 자르면 드러나는 엇갈린 띠 무늬(비트만슈테텐)를 어두운 강판 띠로 엮는다. 띠는 화면의 가로·세로로 놓아
    강판 격자에 반듯하게 떨어지고, 비스듬한 칼몸에서는 서로 엇갈린 빗금이 된다. 하늘 쪽 날만 달아 있다 (칼끝이 가장 뜨겁다).
    효과(공격 +1, 매 턴 무작위 스탯 +1): 식지 않는 날. 오른쪽 위 구석에 별똥별 하나.
    칼의 축은 기울기 4:3, 코등이는 2:3이라 6x4 판의 계단이 고르게 떨어진다."""
    gx, gy, ax, ay = 196.5, 260.0, -0.6, -0.8  # 코등이 중심, 칼끝 쪽 단위 벡터

    def P(pts):  # 칼의 축 좌표 (u: 코등이 → 칼끝, v: 축에서 오른쪽 위로) → 화면
        return Shp([(gx + u * ax - v * ay, gy + u * ay + v * ax) for u, v in pts])

    def clip(poly, core):  # 볼록 다각형 core 안쪽만 남긴다
        out = poly
        for i in range(len(core)):
            (x1, y1), (x2, y2) = core[i], core[(i + 1) % len(core)]
            src, out = out, []
            for j in range(len(src)):
                p, q = src[j], src[(j + 1) % len(src)]
                sp = (x2 - x1) * (p[1] - y1) - (y2 - y1) * (p[0] - x1)
                sq = (x2 - x1) * (q[1] - y1) - (y2 - y1) * (q[0] - x1)
                if sp >= 0:
                    out.append(p)
                if (sp >= 0) != (sq >= 0):
                    t = sp / (sp - sq)
                    out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
            if not out:
                break
        return out

    core = [(22, -19.2), (175, -19.2), (217, -2), (183, 14.4), (22, 14.4)]  # 띠 무늬가 드는 칼몸 속 (가장자리는 민날로 남긴다)

    def lath(x0, y0, x1, y1):  # 화면의 반듯한 네모 띠를 칼몸 속으로 잘라 낸다
        loc = [((x - gx) * ax + (y - gy) * ay, -(x - gx) * ay + (y - gy) * ax) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        return P(clip(loc, core))

    sc.layer([P([(0, -28.8), (178, -28.8), (240, 0), (178, 28.8), (0, 28.8)])], 'steel', tone=0)
    # 세로 띠와 가로 띠가 칼의 축 위에서 만난다. 굵기와 간격은 고르지 않게
    sc.layer([lath(x, 0, x + w, 400) for x, w in ((168, 12), (144, 6), (108, 12), (90, 6))]
             + [lath(0, y, 300, y + h) for y, h in ((226, 8), (194, 4), (170, 4), (146, 8), (122, 4))], 'steel', tone=2)
    sc.layer([P([(0, 14.4), (183, 14.4), (219, 0), (240, 0), (178, 28.8), (0, 28.8)])], 'temper', hot=True)
    sc.layer([band(gx - 50.5, gy + 34.7, gx + 51.5, gy - 33.3, 20)], 'steel', tone=2)
    sc.layer([P([(-8, -9), (-62, -8), (-62, 8), (-8, 9)])], 'steel', tone=1,
             details=[P([(u, -8), (u, 8)])[:-2] for u in (-22, -34, -46)])
    sc.layer([ell(243, 320, 15, 15)], 'steel', tone=0)
    sc.layer([band(254, 62, 232, 96, 9), hexagon(228, 104, 8, 0.2)], 'temper', hot=True, tone=1)


def meteoric_sword(sc):
    """운철 검 (강화, 시즌 1; 2026-12-31 비례를 고쳐 다시 그림): 운철(철질 운석)을 벼린 검 한 자루가 창 가운데에 칼끝을 왼쪽 위로 비스듬히 선다.
    검의 비례: 칼몸 너비 38에 길이 247(1:6.4), 절반쯤부터 좁아져 뾰족한 칼끝으로 모인다. 코등이는 칼몸 너비의 2.7배,
    손잡이는 칼몸 길이의 1/4~1/5, 끝에 둥근 칼자루 머리. 전체 무게는 망치(머리 + 자루)쯤으로.
    칼몸에는 운철을 자르면 드러나는 엇갈린 띠 무늬(비트만슈테텐)를 어두운 강판 띠로 엮는다: 화면의 가로 띠와 세로 띠가
    네 곳에서 만나고, 비스듬한 칼몸에서는 엇갈린 빗금이 된다 (좁은 칼몸이라 적게, 굵게). 하늘 쪽 날과 칼끝만 달군 색.
    효과(공격 +1, 매 턴 마주 본 유닛의 무작위 스탯 -1). 오른쪽 위 구석에 별똥별 하나.
    6x4 판의 계단이 고르게 떨어지도록: 칼의 축은 화면 기울기 4:3, 코등이 2:3, 칼끝으로 모이는 두 날은 2와 1."""
    gx, gy, ax, ay = 198.0, 262.0, -0.6, -0.8  # 코등이 중심, 칼끝 쪽 단위 벡터

    def P(pts):  # 칼의 축 좌표 (u: 코등이 → 칼끝, v: 축에서 오른쪽 위로) → 화면
        return Shp([(gx + u * ax - v * ay, gy + u * ay + v * ax) for u, v in pts])

    def clip(poly, core):  # 볼록 다각형 core 안쪽만 남긴다
        out = poly
        for i in range(len(core)):
            (x1, y1), (x2, y2) = core[i], core[(i + 1) % len(core)]
            src, out = out, []
            for j in range(len(src)):
                p, q = src[j], src[(j + 1) % len(src)]
                sp = (x2 - x1) * (p[1] - y1) - (y2 - y1) * (p[0] - x1)
                sq = (x2 - x1) * (q[1] - y1) - (y2 - y1) * (q[0] - x1)
                if sp >= 0:
                    out.append(p)
                if (sp >= 0) != (sq >= 0):
                    t = sp / (sp - sq)
                    out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
            if not out:
                break
        return out

    w, h = 19.2, 9.6  # 칼몸 반폭, 달군 날의 너비
    tu, tv = 247.2, 0.4  # 칼끝 (화면의 (50, 64))
    tl, tr = 2 / 11, 1 / 7  # 칼끝으로 모이는 왼쪽 날·오른쪽 날이 축과 이루는 기울기 (화면 기울기 2와 1)
    ul, ur = tu - (tv + w) / tl, tu - (w - tv) / tr  # 두 날이 좁아지기 시작하는 곳
    # 달군 날의 안쪽 금: 좁아지는 구간에서는 오른쪽 날과 나란히 6만큼 안쪽, 왼쪽 날과 만난 뒤로는 칼끝 전부가 달군 색
    us = (2 * w - 6.06 + tr * ur + tl * ul) / (tr + tl)
    vs = -w + tl * (us - ul)
    hot = [(0, w - h), (ur - 24, w - h), (ur, w - 6.06), (us, vs), (tu, tv), (ur, w), (0, w)]
    core = [(20, -w), (ul, -w), (us - 6, vs - 1), (ur - 24, w - h), (20, w - h)]  # 띠 무늬가 드는 칼몸 (달군 날 안쪽, 코등이 바로 위는 비운다)

    def lath(x0, y0, x1, y1):  # 화면의 반듯한 네모 띠를 칼몸 속으로 잘라 낸다
        loc = [((x - gx) * ax + (y - gy) * ay, -(x - gx) * ay + (y - gy) * ax) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        return P(clip(loc, core))

    sc.layer([P([(0, -w), (ul, -w), (tu, tv), (ur, w), (0, w)])], 'steel', tone=0)
    # 굵은 가로 띠(판 두 줄)와 가는 세로 띠(판 한 칸)가 칼몸 한가운데에서 네 번 만난다
    sc.layer([lath(x, 0, x + 6, 400) for x in (162, 132, 102, 78)] + [lath(0, y, 300, y + 8) for y in (222, 182, 142, 110)], 'steel', tone=2)
    sc.layer([P(hot)], 'temper', hot=True)
    sc.layer([band(gx - 43.3, gy + 28.9, gx + 43.3, gy - 28.9, 16.6)], 'steel', tone=2)
    sc.layer([P([(-7, -9.6), (-61, -9.6), (-61, 9.6), (-7, 9.6)])], 'steel', tone=1,
             details=[P([(u, -8.6), (u, 8.6)])[:-2] for u in (-20.5, -34, -47.5)])
    sc.layer([ell(243, 320, 15, 15)], 'steel', tone=0)
    sc.layer([band(254, 62, 232, 96, 9), hexagon(228, 104, 8, 0.2)], 'temper', hot=True, tone=1)


def meteor_sentinel(sc):
    """운석 파수꾼 (2코스트, 인간, 시즌 1): 미늘창을 짚고 선 파수꾼이 고개를 젖혀 왼쪽 위 밤하늘의 별똥별을 지켜본다.
    챙 넓은 철모(앞 챙이 들린다), 왼팔에 작고 둥근 방패, 발치에는 속이 아직 달아 있는 운석 조각.
    능력 없는 유닛이라 자세와 소품으로만 말한다. 철골 방패병과 겹치지 않게: 방패는 작고 둥글게 옆구리에, 무기는 도끼날 달린 미늘창."""
    sc.layer([band(50, 52, 72, 76, 9), hexagon(77, 82, 8, 0.2)], 'temper', hot=True)  # 별똥별
    sc.layer([rrect(22, 352, 256, 32, 0), blob([(38, 353), (36, 336), (48, 322), (68, 316), (86, 324), (96, 338), (94, 353)], t=0.5)], 'dark')
    # 미늘창: 자루, 뒤 갈고리, 도끼날, 물미
    sc.layer([capsule(226, 352, 226, 70, 4.5)], 'dark')
    sc.layer([Shp([(222, 94), (198, 106), (222, 118)]), Shp([(228, 96), (256, 74), (266, 104), (258, 140), (228, 118)])], 'steel', tone=0)
    sc.layer([rrect(219, 82, 14, 46, 2)], 'steel', tone=1)
    sc.layer([blob([(226, 40), (234, 64), (229, 84), (223, 84), (218, 64)], t=0.7)], 'temper')
    # 다리, 허리
    sc.layer([capsule(136, 240, 128, 294, 10), capsule(128, 294, 122, 338, 8), blob([(104, 334), (128, 334), (132, 352), (98, 352)], t=0.5),
              capsule(162, 240, 172, 294, 10), capsule(172, 294, 178, 338, 8), blob([(170, 334), (194, 334), (200, 352), (166, 352)], t=0.5)],
             'steel', tone=1, details=['M122 296 h10 M168 296 h10'])
    sc.layer([Shp([(124, 194), (176, 194), (186, 244), (150, 254), (114, 244)])], 'steel', tone=2, details=['M137 237 L150 240 L182 232'])
    # 몸통, 팔 (오른팔은 팔꿈치를 굽혀 가슴 높이에서 자루를 쥔다)
    sc.layer([Shp([(114, 126), (186, 126), (182, 162), (170, 198), (130, 198), (118, 162)])], 'steel', tone=0,
             details=['M122 140 L150 162 L178 140'])
    sc.layer([capsule(112, 136, 100, 176, 9), capsule(100, 176, 110, 204, 8),
              capsule(188, 136, 198, 180, 9), capsule(198, 180, 224, 164, 8)], 'steel', tone=2)
    sc.layer([ell(227, 162, 9, 9)], 'steel', tone=0)
    # 목가리개와 어깨받이: 머리와 몸통을 잇는다
    sc.layer([Shp([(132, 106), (170, 104), (176, 130), (126, 130)]),
              Shp([(104, 124), (134, 118), (138, 136), (120, 152), (100, 146)]), Shp([(196, 124), (166, 118), (162, 136), (180, 152), (200, 146)])],
             'steel', tone=1)
    # 머리: 왼쪽 위 하늘을 보도록 젖혔다. 챙은 앞(왼쪽)이 들린 기울기 1:3의 띠, 그 위에 둥근 정수리, 챙 앞쪽 아래에 그늘진 얼굴과 턱 가리개
    sc.layer([Shp([(134, 108), (150, 96), (178, 104), (174, 120), (138, 120)])], 'steel', tone=2)
    sc.layer([Shp([(128, 86), (150, 93), (150, 104), (140, 110), (128, 100)])], 'dark')
    sc.layer([Shp([(155 + 19 * math.cos(t) + 7.6 * math.sin(t), 87 + 6.3 * math.cos(t) - 22.8 * math.sin(t))
                   for t in [math.pi * k / 16 for k in range(17)]])], 'steel', tone=1)
    sc.layer([Shp([(118, 73), (182, 94.3), (182, 106.3), (118, 85)])], 'steel', tone=0)
    # 둥근 방패: 검은 테, 가운데 돌기
    sc.layer([ell(106, 216, 33, 33)], 'dark')
    sc.layer([ell(106, 216, 26, 26)], 'steel', tone=1)
    sc.layer([ell(106, 216, 13, 13)], 'steel', tone=0)
    sc.layer([hexagon(106, 216, 7, 0.52)], 'temper')
    # 발치의 운석 조각: 검은 돌덩이 속이 아직 달아 있다
    sc.layer([Shp([(52, 346), (50, 334), (60, 326), (74, 328), (82, 340), (76, 348)])], 'temper', hot=True, tone=1)


CARDS = {  # 카드 ID: (함수, 시드, 효과 계열)
    'rivet_soldier': (rivet_soldier, 11, '옮기기'),
    'steel_hound': (steel_hound, 12, '돌격'),
    'girder_shieldbearer': (girder_shieldbearer, 13, '방어'),
    'welder_knight': (welder_knight, 14, '쌓기'),
    'crane_giant': (crane_giant, 15, '옮기기'),
    'bridge_guardian': (bridge_guardian, 16, '방어'),
    'steam_unicorn': (steam_unicorn, 17, '돌격'),
    'steel_titan': (steel_titan, 18, '쌓기'),
    'colossus_prototype': (colossus_prototype, 19, '공격'),
    'steel_tower': (steel_tower, 21, '방어'),
    'steelworks': (steelworks, 22, '쌓기'),
    'skyscraper_frame': (skyscraper_frame, 23, '공격'),
    'skyscraper': (skyscraper, 24, '공격'),
    'quenching': (quenching, 31, '공격'),
    'rivet_lock': (rivet_lock, 32, '옮기기'),
    'demolition': (demolition, 33, '공격'),
    'mobilization': (mobilization, 34, '돌격'),
    'blast_furnace': (blast_furnace, 35, '쌓기'),
    'hammer': (hammer, 41, '공격'),
    'plate_armor': (plate_armor, 42, '방어'),
    'rebar': (rebar, 43, '방어'),
    'forging': (forging, 44, '쌓기'),
    'bolt_joint': (bolt_joint, 45, '방어'),
    'hero_steel': (hero_steel, 91, '쌓기'),
    'hero_hagen': (hero_hagen, 92, '공격'),
    # 시즌 1: 유닛 5x, 건축 6x, 전술 7x, 강화 8x
    'flak_cannon': (flak_cannon, 51, '공격'),
    'meteor_sentinel': (meteor_sentinel, 52, '방어'),
    # 2026-12-31 밤 만든 사람: 든 유닛의 성장에서 '매 턴 마주 본 유닛의 무작위 스탯 −1'로 → 계열이 쌓기(청동)에서 공격(적갈)으로
    'meteoric_sword': (meteoric_sword, 81, '공격'),
}

# 보관한 그림 (2026-12-31 밤 만든 사람: 시즌 1에서 뺀 카드의 그림을 나중에 다시 쓸 수 있게 둔다).
# 게임에는 들어가지 않는다: `python3 <이 파일> assets/shelf/season-1 shelf`로만 그린다. 다시 쓸 때는 CARDS로 옮긴다
SHELF = {
    'air_raid_shelter': (air_raid_shelter, 61, '방어'),
}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    cards = SHELF if 'shelf' in sys.argv[2:] else CARDS
    rest = [a for a in sys.argv[2:] if a != 'shelf']
    style = rest[0] if rest else 'plates'
    render = {'damascus': render_damascus, 'engraving': render_engraving, 'deco': render_deco,
              'plates': render_plates, 'plates_fine': lambda c, sd, sc: render_plates(c, sd, sc, 3),
              'forge': render_forge, 'forge_truss': lambda c, sd, sc: render_forge(c, sd, sc, 'truss')}[style]
    os.makedirs(out, exist_ok=True)
    for cid, (fn, seed, family) in cards.items():
        sc = Scene()
        sc.family = family
        fn(sc)
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(render(cid, seed, sc))
    print(f'{len(cards)}장 생성 ({style}) → {out}')


if __name__ == '__main__':
    main()
