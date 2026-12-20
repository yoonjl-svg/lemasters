# 만든 사람이 준 그림의 '톤 맞춤' (2026-12-20 만든 사람이 고른 시안 1): 검은 외곽선을 게임의 먹색으로,
# 채도 25% 낮추고 따뜻하게, 대비를 조금 줄인다. 오른쪽 물건 아이콘(props-cut.py)과 쪽지(notes-cut.py)가 함께 쓴다.
import numpy as np
from PIL import Image

def tone(img):
    a = np.array(img).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:]
    lum = lambda x: x[..., 0:1] * .299 + x[..., 1:2] * .587 + x[..., 2:3] * .114
    ink = np.array([0x2a, 0x1d, 0x12]) / 255
    dark = np.clip((0.22 - lum(rgb)) / 0.12, 0, 1)
    rgb = rgb * (1 - dark) + ink * dark
    g = lum(rgb)
    rgb = g + (rgb - g) * 0.72
    rgb = 0.06 + rgb * np.array([1.04, 0.97, 0.86]) * 0.9
    return Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), al], -1) * 255).astype(np.uint8))
