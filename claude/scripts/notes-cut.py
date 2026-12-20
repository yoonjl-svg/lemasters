# 첫 화면 왼쪽 쪽지 (2026-12-20 만든 사람이 준 그림, 투명 바탕): 의뢰 쪽지 둘(5:1)과 다음 등급 쪽지(3:1).
# 투명한 가장자리를 잘라 내고, 오른쪽 물건과 같은 '톤 맞춤'을 한 뒤 폭 640으로 줄여 저장한다
# (화면에서 쪽지 폭은 240 안팎이라 휴대폰 3배 화면에도 넉넉하다). 글은 화면이 그 위에 얹는다.
# 사용: python3 scripts/notes-cut.py  → assets/notes/src/{slip1,slip2,rank}.webp 를 읽어 assets/notes/<이름>.webp
import os
from PIL import Image
from tone import tone

here = os.path.dirname(os.path.abspath(__file__))
base = os.path.join(here, '..', 'assets', 'notes')
for name in ['slip1', 'slip2', 'rank']:
    src = Image.open(os.path.join(base, 'src', f'{name}.webp')).convert('RGBA')
    l, t, r, b = src.getchannel('A').point(lambda a: 255 if a > 6 else 0).getbbox()
    piece = tone(src.crop((l, t, r, b)))
    k = 640 / piece.size[0]
    piece = piece.resize((640, round(piece.size[1] * k)), Image.LANCZOS)
    piece.save(os.path.join(base, f'{name}.webp'), quality=88, method=6)
    print(name, piece.size, os.path.getsize(os.path.join(base, f'{name}.webp')))
