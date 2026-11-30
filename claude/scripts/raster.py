# 카드 그림(assets/cards/*.svg)을 화면용 비트맵(assets/raster/*.webp)으로 굽는다.
# 복잡한 SVG를 애니메이션 중에 다시 그리면 휴대폰에서 끊기므로, 시험판은 비트맵을 쓴다.
# 사용: python3 scripts/raster.py   (Playwright 필요, 360×480 WebP 품질 80)
import os, subprocess, sys, tempfile
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
src = os.path.join(root, 'assets', 'cards')
dst = os.path.join(root, 'assets', 'raster')
os.makedirs(dst, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(['node', os.path.join(root, '.claude/skills/materials-card-art/scripts/rasterize.cjs'), src, tmp, '1.2'] + sys.argv[1:2], check=True)
    total = 0
    for f in sorted(os.listdir(tmp)):
        if not f.endswith('.png'):
            continue
        out = os.path.join(dst, f[:-4] + '.webp')
        Image.open(os.path.join(tmp, f)).convert('RGB').save(out, 'WEBP', quality=80, method=6)
        total += os.path.getsize(out)
print(f'{len(os.listdir(dst))}장, {total // 1024}KB')
