#!/usr/bin/env python3
"""중립 지형 카드 그림 생성기 (시안 2): 지금의 풍경 구도를 그대로 두고, 최소 단위로 다시 짓는다.

등고선 지도 시안은 "어떤 지형인지 알아보기 어렵다"는 평. 그래서 알아보기 쉬운 지금 풍경(terrain.py)을
그대로 밑그림으로 쓰고, 그 색을 뽑아 최소 단위로 다시 짓는다. 하늘은 동트는 새벽처럼 밝다 (밤처럼 어두운 판은 기각).

- line (선판화): 가로로 고르게 그은 선 한 줄이 단위. 밝은 곳일수록 선이 굵다 (지폐·동판화의 선 기법).
- tile (모자이크): 작은 네모 돌 하나가 단위. 돌 사이 줄눈은 어둡고, 돌마다 크기와 각도가 조금씩 다르다.
지형은 세력이 아니므로 효과 계열 색을 쓰지 않고, 풍경의 자연색을 한 단계 낮춰 쓴다.

사용: python3 terrain_engrave.py <출력 폴더> [line|tile]
  밑그림: terrain.py로 SVG를 만들고 rasterize.cjs로 PNG로 구운 뒤 그 색을 뽑는다 (자동으로 한다).
"""
import os
import random
import subprocess
import sys
import tempfile

from PIL import Image

W, H = 300, 400
X0, Y0, X1, Y1 = 16, 16, 284, 384
HERE = os.path.dirname(os.path.abspath(__file__))
IDS = ['vacant_lot', 'hill', 'riverside', 'forest', 'sandbank', 'ruins']
GROUND = (16, 19, 23)
DAWN = [(0, '#4a5680'), (0.2, '#7f80a6'), (0.4, '#c49cab'), (0.56, '#efb894'), (0.72, '#f8d8ae')]


def base_images(tmp):
    svg, png = os.path.join(tmp, 'svg'), os.path.join(tmp, 'png')
    subprocess.run([sys.executable, os.path.join(HERE, 'terrain.py'), svg], check=True, capture_output=True)
    for cid in IDS:  # 하늘을 동트는 새벽으로 (위는 푸른 어둠, 지평선 쪽은 복숭앗빛), 종이 결은 뺀다
        f = os.path.join(svg, f'{cid}.svg')
        t = open(f, encoding='utf-8').read()
        dawn = (f'<linearGradient id="{cid}-dawn" x1="0" y1="0" x2="0" y2="1">'
                + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in DAWN) + '</linearGradient>')
        t = t.replace('<defs>', '<defs>' + dawn, 1)
        t = t.replace(f'fill="url(#{cid}-sky)"', f'fill="url(#{cid}-dawn)"').replace(f'filter="url(#{cid}-grain)"', 'fill="none"')
        if cid == 'ruins':  # 돌기둥이 지평선의 복숭앗빛과 밝기가 같아 묻히므로 한 단계 어둡게
            t = t.replace('#bdb3a2', '#968c7a').replace('#9a907f', '#71695c')
        open(f, 'w', encoding='utf-8').write(t)
    subprocess.run(['node', os.path.join(HERE, 'rasterize.cjs'), svg, png, '2', ','.join(IDS)], check=True)
    return {cid: Image.open(os.path.join(png, f'{cid}.png')).convert('RGB') for cid in IDS}


def mute(c, k=0.0):
    """풍경색을 한 단계 낮춘다 (어두운 바탕 위에서 세력 카드보다 조용하게)."""
    return tuple(int(v * (1 - k) + g * k) for v, g in zip(c, GROUND))


def hexc(c):
    return '#%02x%02x%02x' % c


def lum(c):
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255


def sample(im, x, y):
    return im.getpixel((min(599, max(0, int(x * 2))), min(799, max(0, int(y * 2)))))


def render_line(cid, im):
    out = []
    y = Y0 + 3
    while y < Y1 - 2:
        x, run = X0 + 2, None
        while x <= X1 - 2:
            c = mute(sample(im, x, y))
            q = tuple(v // 12 * 12 for v in c)
            w = round((0.7 + 2.9 * lum(c) ** 1.2) * 4) / 4
            key = (q, w)
            if run and run[0] == key:
                run[2] = x
            else:
                if run:
                    out.append(run)
                run = [key, x, x, y, c]
            x += 2
        out.append(run)
        y += 4.2
    lines = ''.join(f'<path d="M{a:.0f} {yy:.1f} H{b + 2:.0f}" stroke="{hexc(c)}" stroke-width="{w}"/>' for (q, w), a, b, yy, c in out)
    return f'<g stroke-linecap="butt">{lines}</g>'


def render_tile(cid, im, rnd):
    out = []
    s = 7.0
    y, row = Y0 + 1, 0
    while y < Y1:
        x = X0 + 1 + (s / 2 if row % 2 else 0)
        while x < X1:
            c = mute(sample(im, x + s / 2, y + s / 2))
            j = rnd.uniform(0.95, 1.04)
            c = tuple(max(0, min(255, int(v * j))) for v in c)
            w, h = s - rnd.uniform(1.2, 1.8), s - rnd.uniform(1.2, 1.8)
            cx, cy = x + s / 2 + rnd.uniform(-0.4, 0.4), y + s / 2 + rnd.uniform(-0.4, 0.4)
            out.append(f'<rect x="{cx - w / 2:.1f}" y="{cy - h / 2:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{hexc(c)}" '
                       f'transform="rotate({rnd.uniform(-4, 4):.0f} {cx:.1f} {cy:.1f})"/>')
            x += s
        y += s
        row += 1
    return ''.join(out)


def svg(cid, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>'
            f'<clipPath id="{cid}-w"><rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}"/></clipPath>'
            f'<radialGradient id="{cid}-v" cx="50%" cy="45%" r="70%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/>'
            f'<stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient></defs>'
            f'<rect width="{W}" height="{H}" fill="#0b0d10"/><rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="{hexc(GROUND)}"/>'
            f'<g clip-path="url(#{cid}-w)">{body}<rect width="{W}" height="{H}" fill="url(#{cid}-v)"/></g>'
            f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="none" stroke="#b9ad92" stroke-opacity="0.5" stroke-width="1.2"/>'
            f'<rect x="{X0 - 6}" y="{Y0 - 6}" width="{X1 - X0 + 12}" height="{Y1 - Y0 + 12}" fill="none" stroke="#b9ad92" stroke-opacity="0.25" stroke-width="0.8"/>'
            f'</svg>\n')


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    style = sys.argv[2] if len(sys.argv) > 2 else 'line'
    os.makedirs(out, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        ims = base_images(tmp)
        for k, cid in enumerate(IDS):
            body = render_line(cid, ims[cid]) if style == 'line' else render_tile(cid, ims[cid], random.Random(60 + k))
            with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
                f.write(svg(cid, body))
    print(f'{len(IDS)}장 생성 ({style}) → {out}')


if __name__ == '__main__':
    main()
