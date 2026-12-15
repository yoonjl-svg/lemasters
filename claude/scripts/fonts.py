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
# (id, 화면에 보일 이름, CSS 글꼴 이름, 굵기, 원본 주소, OFL 여부, 글자 범위)
# 확정(만든 사람, 2026-12-01): 한글 제목·이름 = 디필레이아, 본문·단추·숫자 = 마루부리, 로마자 = IM Fell English.
# 'Fell Latin'은 라틴 글자(A–Z, a–z)에만 쓰이도록 범위를 좁혀, 글꼴 목록 맨 앞에 두면
# 한글·숫자·문장부호는 뒤의 한글 글꼴로, 로마자(VS, I·II·III)는 IM Fell로 섞어 짠다.
# 굵기는 범위로 선언해 가짜 굵게를 막는다.
LATIN = 'U+0041-005A, U+0061-007A'
# 'Body Digits'는 본문 글꼴의 숫자만 담은 작은 글꼴. 제목 글꼴(디필레이아) 목록 앞에 두면
# 제목·이름 안의 숫자도 본문 글꼴로 찍힌다 (숫자 = 본문 글꼴 규칙).
DIGITS = 'U+0030-0039'
FONTS = [
    ('diphylleia', '디필레이아', 'Diphylleia', '100 900', f'{GF}/diphylleia/Diphylleia-Regular.ttf', True, None),
    ('maru-b', '마루부리', 'MaruBuri', 700, f'{NAVER}/MaruBuri-Bold.woff2', True, None),
    ('maru-r', '마루부리', 'MaruBuri', 400, f'{NAVER}/MaruBuri-Regular.woff2', True, None),
    ('fell', 'IM Fell English', 'Fell Latin', '100 900', f'{GF}/imfellenglish/IMFeENrm28P.ttf', True, LATIN),
    ('digits-b', '마루부리 숫자', 'Body Digits', 700, f'{NAVER}/MaruBuri-Bold.woff2', True, DIGITS),
    ('digits-r', '마루부리 숫자', 'Body Digits', 400, f'{NAVER}/MaruBuri-Regular.woff2', True, DIGITS),
]
# 예전 후보(글꼴 시험에 썼던 것): 순바탕·조선굵은명조·전주완판본·부크크명조·리디바탕(눈누), 함렛·나눔명조·고운바탕,
# EB Garamond·Cinzel·Marcellus·Libre Caslon(구글). 다시 견주어 볼 때 위 목록에 되살린다.

def used_text() -> str:
    """게임에 나오는 모든 글자: 화면·엔진 코드, 덱 데이터"""
    chars = set()
    for d, exts in [('client', ('.ts',)), ('engine', ('.ts',)), (os.path.join('data', 'decks'), ('.json',))]:
        for dp, _, fs in os.walk(os.path.join(ROOT, d)):
            for f in fs:
                if f.endswith(exts):
                    chars |= set(open(os.path.join(dp, f), encoding='utf-8').read())
    chars |= set(''.join(chr(c) for c in range(0x20, 0x7F)))
    # 시안을 화면에 넣어 볼 때만: FONT_EXTRA='넣을 글자' python3 scripts/fonts.py
    chars |= set(os.environ.get('FONT_EXTRA', ''))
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
    for fid, label, family, weight, url, ofl, urange in FONTS:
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
        if urange == LATIN:
            text_ = ''.join(c for c in text if c.isascii() and c.isalpha())
        elif urange == DIGITS:
            text_ = '0123456789'
        else:
            text_ = text
        sub.populate(text=text_)
        sub.subset(font)
        font.flavor = 'woff2'
        font.save(out)
        rng = f' unicode-range: {urange};' if urange else ''
        css.append(f"@font-face {{ font-family: '{family}'; src: url('../assets/fonts/{fid}.woff2') format('woff2'); font-weight: {weight};{rng} font-display: swap; }}")
        print(f'{fid:10s} {label:12s} {os.path.getsize(out) // 1024:5d}KB {"OFL" if ofl else "무료(재배포 확인 필요)"}')
    open(os.path.join(ROOT, 'client', 'fonts.css'), 'w', encoding='utf-8').write('\n'.join(css) + '\n')

def check() -> int:
    """글꼴 묶음 점검 (2026-12-15: 캐릭터 대사를 고친 뒤 글꼴을 다시 굽지 않아 '앙' 등 40여 자가 시스템 글꼴로 찍혔다).
    게임에 쓰인 한글이 한글 글꼴 묶음에 모두 있는지 본다. 빠진 글자가 있으면 1을 돌려준다 (python3 scripts/fonts.py --check)"""
    need = set(c for c in used_text() if '\uac00' <= c <= '\ud7a3')
    bad = 0
    for fid, label, *_ in FONTS:
        p = os.path.join(OUT, f'{fid}.woff2')
        if not os.path.exists(p) or fid in ('fell', 'digits-b', 'digits-r'):
            continue
        have = set(chr(c) for c in TTFont(p).getBestCmap())
        miss = ''.join(sorted(need - have))
        if miss:
            bad = 1
            print(f'글꼴 묶음에 없는 글자 ({label} {fid}): {miss}  → python3 scripts/fonts.py 로 다시 굽는다')
    return bad

if __name__ == '__main__':
    if '--check' in sys.argv:
        sys.exit(check())
    main()
