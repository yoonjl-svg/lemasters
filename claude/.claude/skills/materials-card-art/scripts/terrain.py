#!/usr/bin/env python3
"""중립 지형 카드 그림 생성기 (임시 그림).

지형은 어느 세력에도 속하지 않으므로 세력 기법(스테인드글라스 등)을 쓰지 않는다.
기법: 판화풍 풍경. 색 면을 겹쳐 쌓은 평평한 풍경, 종이 결, 얇은 테두리.

사용: python3 scripts/art/terrain.py assets/cards
"""
import os
import sys

W, H = 300, 400


def frame(cid, sky_top, sky_bottom, body):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><defs>
<linearGradient id="{cid}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{sky_top}"/><stop offset="1" stop-color="{sky_bottom}"/></linearGradient>
<filter id="{cid}-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0.1 0"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#{cid}-sky)"/>
{body}
<rect width="{W}" height="{H}" filter="url(#{cid}-grain)"/>
<rect x="5" y="5" width="{W - 10}" height="{H - 10}" fill="none" stroke="#2b261d" stroke-width="10"/>
<rect x="14" y="14" width="{W - 28}" height="{H - 28}" fill="none" stroke="#f3ead6" stroke-width="2" opacity="0.6"/>
</svg>
'''


def vacant_lot():
    b = ['<g fill="#cdb98e">' + ''.join(f'<rect x="{x}" y="{y}" width="{w}" height="{280 - y}"/>' for x, y, w in
                                        [(20, 222, 26), (48, 240, 18), (70, 210, 22), (196, 228, 24), (222, 204, 18), (244, 236, 30)]) + '</g>',
         '<path d="M0 270 H300 V400 H0 Z" fill="#c4a873"/>',
         '<path d="M0 320 C80 304 180 330 300 312 V400 H0 Z" fill="#b0935e"/>',
         '<path d="M0 362 C90 350 210 372 300 356 V400 H0 Z" fill="#a0814f"/>']
    for x in (30, 66, 102):
        b.append(f'<rect x="{x}" y="226" width="7" height="78" fill="#5e4e34"/>')
    b.append('<path d="M30 244 L109 252 M30 270 L109 276" stroke="#5e4e34" stroke-width="2"/>')
    b.append('<rect x="176" y="240" width="5" height="86" fill="#4b3e2a"/><path d="M181 242 L214 252 L181 262 Z" fill="#c8343b"/>')
    for x, y in [(60, 330), (130, 300), (220, 340), (250, 296), (96, 372), (190, 372)]:
        b.append(f'<path d="M{x} {y} l-6 -14 M{x} {y} l0 -18 M{x} {y} l6 -13" stroke="#6f7a43" stroke-width="2.5" stroke-linecap="round"/>')
    return frame('vacant_lot', '#efe4c8', '#e3cf9f', '\n'.join(b))


def hill():
    b = ['<circle cx="222" cy="92" r="26" fill="#f2d06a"/>',
         '<path d="M0 230 C70 170 150 160 220 196 C260 214 290 206 300 200 V400 H0 Z" fill="#a9bf8e"/>',
         '<path d="M0 280 C60 236 120 214 180 240 C230 262 270 250 300 240 V400 H0 Z" fill="#86a46f"/>',
         '<path d="M150 232 C170 262 120 290 160 320 C190 344 150 372 170 400 H196 C178 370 214 344 184 318 C148 290 196 262 168 236 Z" fill="#e3d2a4"/>',
         '<path d="M0 340 C80 314 170 330 300 300 V400 H0 Z" fill="#5f7d55"/>']
    for x, y, r in [(66, 228, 10), (86, 236, 8), (232, 262, 9), (40, 300, 12)]:
        b.append(f'<rect x="{x - 2}" y="{y}" width="4" height="{r + 6}" fill="#4d3e2a"/><circle cx="{x}" cy="{y}" r="{r}" fill="#4f6e46"/>')
    return frame('hill', '#e6ecd8', '#d7e2c4', '\n'.join(b))


def riverside():
    b = ['<path d="M0 214 C80 200 220 206 300 196 V260 H0 Z" fill="#9cb58a"/>',
         '<path d="M136 210 C150 210 160 210 168 210 C176 250 214 280 220 330 C224 360 236 380 250 400 H70 C96 370 110 340 116 300 C124 260 120 236 136 210 Z" fill="#6fa8bf"/>',
         '<path d="M0 230 C60 226 100 236 128 222 C116 270 108 330 70 400 H0 Z" fill="#7f9a6e"/>',
         '<path d="M300 226 C240 230 200 220 172 216 C196 270 226 330 252 400 H300 Z" fill="#7f9a6e"/>']
    for y, x0, x1 in [(250, 140, 170), (290, 132, 186), (330, 120, 200), (370, 100, 220)]:
        b.append(f'<path d="M{x0} {y} H{x1}" stroke="#a9d2df" stroke-width="3" stroke-linecap="round"/>')
    for x in (30, 40, 52, 250, 262, 272):
        b.append(f'<path d="M{x} 400 C{x - 4} 360 {x + 6} 340 {x + 2} 300" stroke="#3f5a3a" stroke-width="3" fill="none"/><ellipse cx="{x + 2}" cy="300" rx="3" ry="9" fill="#6b4a2a"/>')
    return frame('riverside', '#e3edf0', '#cfe0e4', '\n'.join(b))


def forest():
    b = []
    for color, base, xs, h in [('#a3bd99', 230, range(-10, 320, 34), 70), ('#6f9a72', 280, range(6, 320, 40), 100),
                               ('#3f6a4d', 350, range(-14, 320, 52), 150)]:
        b.append('<g fill="%s">' % color + ''.join(f'<path d="M{x} {base} L{x + 24} {base - h} L{x + 48} {base} Z"/>' for x in xs) + '</g>')
        b.append(f'<path d="M0 {base - 2} H300 V{base + 20} H0 Z" fill="{color}"/>')
    b.append('<path d="M0 368 C90 356 200 376 300 360 V400 H0 Z" fill="#2f4f38"/>')
    for x in (24, 120, 222):
        b.append(f'<rect x="{x + 20}" y="350" width="8" height="24" fill="#4b3a28"/>')
    return frame('forest', '#e8eedf', '#dbe5cf', '\n'.join(b))


def sandbank():
    b = ['<circle cx="86" cy="96" r="30" fill="#f2b84e"/>',
         '<path d="M0 240 C80 200 160 214 220 236 C250 246 280 240 300 232 V400 H0 Z" fill="#e6c88e"/>',
         '<path d="M0 300 C60 270 130 262 200 290 C240 306 270 300 300 290 V400 H0 Z" fill="#d4ad6c"/>',
         '<path d="M0 352 C90 330 190 346 300 330 V400 H0 Z" fill="#bf9357"/>']
    for y in (262, 276, 316, 330, 370, 384):
        b.append(f'<path d="M30 {y} C80 {y - 6} 140 {y + 4} 200 {y - 4}" stroke="#c9a46a" stroke-width="2.5" fill="none" stroke-linecap="round"/>')
    return frame('sandbank', '#f3e6c6', '#ecd3a0', '\n'.join(b))


def ruins():
    b = ['<path d="M0 300 H300 V400 H0 Z" fill="#a99a82"/>',
         '<path d="M0 340 C100 328 200 350 300 334 V400 H0 Z" fill="#978870"/>']
    for x, top, w in [(46, 150, 34), (130, 196, 34), (214, 120, 34)]:
        b.append(f'<path d="M{x} 300 V{top + 10} L{x + 10} {top} L{x + 18} {top + 12} L{x + w} {top + 4} V300 Z" fill="#bdb3a2"/>')
        b.append(f'<path d="M{x + w - 10} 300 V{top + 8} L{x + w} {top + 4} V300 Z" fill="#9a907f"/>')
        b.append(f'<rect x="{x - 6}" y="292" width="{w + 12}" height="10" fill="#8f8676"/>')
    b.append('<path d="M90 330 L150 318 L166 338 L104 350 Z" fill="#b2a896"/><path d="M104 350 L166 338 L168 346 L106 358 Z" fill="#8f8676"/>')
    for x, y in [(30, 320), (196, 326), (250, 344), (70, 360), (180, 370)]:
        b.append(f'<path d="M{x} {y} l10 -8 l12 4 l-4 10 Z" fill="#8f8676"/>')
    b.append('<path d="M226 300 C220 260 236 230 226 190 M232 260 q10 -6 14 -16 M222 222 q-10 -4 -12 -14" stroke="#6f8a5a" stroke-width="3" fill="none" stroke-linecap="round"/>')
    b.append('<path d="M60 300 C54 270 66 240 58 200" stroke="#6f8a5a" stroke-width="3" fill="none" stroke-linecap="round"/>')
    return frame('ruins', '#e2d6c9', '#cdbba8', '\n'.join(b))


CARDS = {'vacant_lot': vacant_lot, 'hill': hill, 'riverside': riverside, 'forest': forest, 'sandbank': sandbank, 'ruins': ruins}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/cards'
    os.makedirs(out, exist_ok=True)
    for cid, fn in CARDS.items():
        with open(os.path.join(out, f'{cid}.svg'), 'w', encoding='utf-8') as f:
            f.write(fn())
    print(f'{len(CARDS)}장 생성 → {out}')


if __name__ == '__main__':
    main()
