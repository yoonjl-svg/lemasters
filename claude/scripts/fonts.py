# 웹폰트 준비: 후보 글꼴을 내려받아, 게임에 실제로 쓰이는 글자만 남겨(서브셋) woff2로 굽고,
# client/fonts.css(@font-face)를 만든다. 빌드가 이 파일들을 페이지 안에 넣으므로 외부 글꼴 서버 없이 돈다.
# 사용: python3 scripts/fonts.py   (fonttools, brotli 필요)
#
# 라이선스: OFL 글꼴(구글 폰트, 마루부리)만 저장소에 올린다. 눈누 등 '무료' 글꼴은 파일 재배포 조건이
# 글꼴마다 달라서 내려받은 원본과 서브셋을 저장소에 넣지 않는다(.gitignore). 출시 전 라이선스 재확인 필요.
import json, os, re, sys, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'fonts', 'src')
OUT = os.path.join(ROOT, 'assets', 'fonts')
os.makedirs(SRC, exist_ok=True)

GF = 'https://raw.githubusercontent.com/google/fonts/main/ofl'
NOON = 'https://cdn.jsdelivr.net/gh/projectnoonnu'
NAVER = 'https://hangeul.pstatic.net/hangeul_static/webfont/MaruBuri'
# (id, 화면에 보일 이름, CSS 글꼴 이름, 굵기, 원본 주소, OFL 여부)
FONTS = [
    ('sun-b', '순바탕', 'Sun Batang', 700, f'{NOON}/noonfonts_eight@1.0/SunBatang-Bold.woff', False),
    ('sun-m', '순바탕', 'Sun Batang', 500, f'{NOON}/noonfonts_eight@1.0/SunBatang-Medium.woff', False),
    ('maru-b', '마루부리', 'MaruBuri', 700, f'{NAVER}/MaruBuri-Bold.woff2', True),
    ('maru-r', '마루부리', 'MaruBuri', 400, f'{NAVER}/MaruBuri-Regular.woff2', True),
    ('chosun-km', '조선굵은명조', 'Chosun KM', 700, f'{NOON}/noonfonts_20-04@1.0/ChosunKm.woff', False),
    ('jeonju-b', '전주완판본 순체', 'Jeonju Sun', 700, f'{NOON}/noonfonts_2202@1.0/JeonjuSunB.woff', False),
    ('bookk-b', '부크크명조', 'Bookk Myungjo', 700, f'{NOON}/noonfonts_2302@1.0/BookkMyungjo-Bd.woff2', False),
    ('hahmlet', '함렛', 'Hahmlet', 800, f'{GF}/hahmlet/Hahmlet%5Bwght%5D.ttf', True),
    ('nanum-eb', '나눔명조', 'Nanum Myeongjo', 800, f'{GF}/nanummyeongjo/NanumMyeongjo-ExtraBold.ttf', True),
    ('gowun-r', '고운바탕', 'Gowun Batang', 400, f'{GF}/gowunbatang/GowunBatang-Regular.ttf', True),
    ('ridi', '리디바탕', 'RIDIBatang', 400, f'{NOON}/noonfonts_twelve@1.0/RIDIBatang.woff', False),
    ('ebg', 'EB Garamond', 'EB Garamond', 700, f'{GF}/ebgaramond/EBGaramond%5Bwght%5D.ttf', True),
    ('cinzel', 'Cinzel', 'Cinzel', 700, f'{GF}/cinzel/Cinzel%5Bwght%5D.ttf', True),
    ('marcellus', 'Marcellus', 'Marcellus', 400, f'{GF}/marcellus/Marcellus-Regular.ttf', True),
    ('caslon', 'Libre Caslon', 'Libre Caslon Display', 400, f'{GF}/librecaslondisplay/LibreCaslonDisplay-Regular.ttf', True),
]

def used_text() -> str:
    """게임에 나오는 모든 글자: 화면·엔진 코드, 덱 데이터"""
    chars = set()
    for d, exts in [('client', ('.ts',)), ('engine', ('.ts',)), (os.path.join('data', 'decks'), ('.json',))]:
        for dp, _, fs in os.walk(os.path.join(ROOT, d)):
            for f in fs:
                if f.endswith(exts):
                    chars |= set(open(os.path.join(dp, f), encoding='utf-8').read())
    chars |= set(''.join(chr(c) for c in range(0x20, 0x7F)))
    chars |= set('·—–…“”‘’×−→←↑↓●○◆◇ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ①②③④⑤')
    return ''.join(sorted(c for c in chars if c.isprintable() and not c.isspace() or c == ' '))

def fetch(fid: str, url: str) -> str:
    ext = url.rsplit('.', 1)[-1]
    p = os.path.join(SRC, f'{fid}.{ext}')
    if not os.path.exists(p) or os.path.getsize(p) < 10000:
        req = urllib.request.Request(url, headers={'User-Agent': 'font-subset-script'})
        with urllib.request.urlopen(req, timeout=60) as r, open(p, 'wb') as f:
            f.write(r.read())
    return p

def main() -> None:
    text = used_text()
    css = ['/* scripts/fonts.py가 만든 파일. 직접 고치지 않는다. */']
    for fid, label, family, weight, url, ofl in FONTS:
        try:
            src = fetch(fid, url)
        except Exception as e:  # 내려받기 실패: 그 글꼴은 빼고 계속
            print(f'건너뜀 {fid}: {e}')
            continue
        out = os.path.join(OUT, f'{fid}.woff2')
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['kern', 'liga', 'lnum', 'tnum', 'ccmp', 'locl']
        opts.name_IDs = ['*']
        opts.notdef_outline = True
        font = TTFont(src)
        if 'fvar' in font:  # 가변 글꼴은 한 굵기로 고정
            from fontTools.varLib import instancer
            font = instancer.instantiateVariableFont(font, {'wght': weight})
        sub = subset.Subsetter(opts)
        sub.populate(text=text)
        sub.subset(font)
        font.flavor = 'woff2'
        font.save(out)
        css.append(f"@font-face {{ font-family: '{family}'; src: url('../assets/fonts/{fid}.woff2') format('woff2'); font-weight: {weight}; font-display: swap; }}")
        print(f'{fid:10s} {label:12s} {os.path.getsize(out) // 1024:5d}KB {"OFL" if ofl else "무료(재배포 확인 필요)"}')
    open(os.path.join(ROOT, 'client', 'fonts.css'), 'w', encoding='utf-8').write('\n'.join(css) + '\n')

if __name__ == '__main__':
    main()
