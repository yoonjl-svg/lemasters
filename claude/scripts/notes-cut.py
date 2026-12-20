# 첫 화면 왼쪽 쪽지 (2026-12-20 만든 사람이 준 그림, 투명 바탕): 의뢰 쪽지 둘(5:1)과 다음 등급 쪽지(3:1),
# 쪽지를 꽂는 놋쇠 압정과 놋쇠 집게. 투명한 가장자리를 잘라 내고, 오른쪽 물건과 같은 '톤 맞춤'을 한 뒤 줄여 저장한다
# (쪽지는 폭 640: 화면에서 250 안팎. 압정·집게는 긴 변 128: 화면에서 25 안팎. 휴대폰 3배 화면에도 넉넉하다). 글은 화면이 그 위에 얹는다.
# 같이 온 경험치 유리관 그림은 쓰지 않기로 했다 (만든 사람).
# 사용: python3 scripts/notes-cut.py  → assets/notes/src/<이름>.webp 를 읽어 assets/notes/<이름>.webp
import os
from PIL import Image
from tone import tone

here = os.path.dirname(os.path.abspath(__file__))
base = os.path.join(here, '..', 'assets', 'notes')
for name, long in [('slip1', 640), ('slip2', 640), ('rank', 640), ('pin', 128), ('clip', 128)]:
    src = Image.open(os.path.join(base, 'src', f'{name}.webp')).convert('RGBA')
    l, t, r, b = src.getchannel('A').point(lambda a: 255 if a > 6 else 0).getbbox()
    piece = tone(src.crop((l, t, r, b)))
    k = long / max(piece.size)
    piece = piece.resize((round(piece.size[0] * k), round(piece.size[1] * k)), Image.LANCZOS)
    piece.save(os.path.join(base, f'{name}.webp'), quality=88, method=6)
    print(name, piece.size, os.path.getsize(os.path.join(base, f'{name}.webp')))
