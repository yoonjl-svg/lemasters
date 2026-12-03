#!/usr/bin/env python3
"""Build the mobile Le Masters print catalog from the playable data and original plates.

From the repository root: python codex/tools/illustration-folio.py
Optional: --output PATH, --game PATH_TO_PROTOTYPE. Default: output/mobile-illustrations/LeMasters-full-catalog.pdf.
Requires Node.js, Pillow, fonttools, reportlab, pypdf and the Noto CJK KR fonts.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from collections import Counter
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageStat
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont as SourceFont
from pypdf import PdfReader
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont as PdfFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "prototype"
DEFAULT = ROOT.parent / "output/mobile-illustrations/LeMasters-full-catalog.pdf"
SPECS = (
    ("moon", "월", "月", "#5C505B"),
    ("fire", "화", "火", "#805243"),
    ("water", "수", "水", "#4B656A"),
)
PAPER, INK, LIGHT_INK, RULE = "#F4F0E8", "#302D29", "#524E47", "#CAC2B6"
W, H = 390, 652
M, GAP = 18, 12
CELL = (W - 2 * M - GAP) / 2
SORT = {"유닛": 0, "장비": 1, "전술": 2, "지형": 3}
ROSTER_SIZE = 13
UNIT_COSTS = tuple(range(1, 8))


@dataclass(frozen=True)
class Card:
    id: str
    name: str
    faction: str
    kind: str
    cost: int
    image: Path

    def meta(self) -> str:
        return f"{self.kind} · {self.cost}코스트"


@dataclass(frozen=True)
class Spread:
    title: str
    mark: str
    accent: str
    footer: str
    cards: tuple[Card, ...]
    topic: str
    bookmark: str = ""  # first page in a section


def load_spreads(game_dir=GAME):
    source = json.loads(subprocess.check_output([
        "node", "-e",
        "const d=require(process.argv[1]);process.stdout.write(JSON.stringify({cards:d.cards,decks:d.decks}));",
        str(game_dir / "battle.js"),
    ]))
    decks, info = source["decks"], source["cards"]
    if len(decks) != len(SPECS):
        raise ValueError("카탈로그의 세력 수와 덱 데이터가 다릅니다.")
    pages, active = [], set()
    for key, faction, mark, color in SPECS:
        d = decks[key]
        ids = list(d["counts"])
        if d["name"] != faction or len(ids) != ROSTER_SIZE or active.intersection(ids):
            raise ValueError(f"{faction} 세력 카드 구성이나 중복을 확인하세요.")
        active.update(ids)
        rows = []
        for id_ in ids:
            c = info[id_]
            if d["counts"][id_] <= 0 or c["faction"] != faction:
                raise ValueError(f"덱에 실제로 속하지 않는 카드: {id_}")
            rows.append(Card(id_, c["name"], faction, c["type"], c["cost"], game_dir / "art" / (id_ + ".webp")))
        rows.sort(key=lambda c: (SORT[c.kind], c.cost))  # stable within the deck's listed order
        units = tuple(c for c in rows if c.kind == "유닛")
        support = tuple(c for c in rows if c.kind != "유닛")
        if tuple(c.cost for c in units) != UNIT_COSTS or len(support) != 6:
            raise ValueError(f"{faction}의 비용 1~7 유닛 일곱 종과 지원 카드 여섯 종을 확인하세요.")
        # End the unit spread on a larger seventh-cost portrait. The last
        # pair of support plates has its own rows instead of a solitary tail.
        slices = (units[:4], units[4:], support[:4], support[4:])
        for n, group in enumerate(slices):
            topic = (f"{group[0].cost}~{group[-1].cost}코스트 유닛" if n < 2 else
                     " · ".join(dict.fromkeys(c.kind for c in group)))
            pages.append(Spread(d["region"], mark, color, f"{faction} 세력  ·  {ROSTER_SIZE}종", group,
                                topic, (f"{faction} · {d['region']}" if n == 0 else "")))
    unused = set(info) - active
    if unused:
        raise ValueError(f"데이터에 덱 미수록 카드가 있습니다. 어느 섹션에 넣을지 확인하세요: {unused}")
    newly_playable = {"piper", "colossus", "tinsoldier", "nemo", "talos"}
    if not newly_playable.issubset(active):
        raise ValueError(f"정규 덱의 카드가 누락되었습니다: {newly_playable - active}")
    flat = [c for p in pages for c in p.cards]
    if len({c.name for c in flat}) != len(flat) or len({c.id for c in flat}) != len(flat):
        raise ValueError("도감에 중복된 카드가 있습니다.")
    pixels = {}
    for c in flat:
        with Image.open(c.image) as img:
            rgb = img.convert("RGB")
            digest = hashlib.sha256(str(img.size).encode() + rgb.tobytes()).digest()
        if digest in pixels:
            raise ValueError(f"다른 카드에 동일한 원화가 쓰였습니다: {pixels[digest]} / {c.id}")
        pixels[digest] = c.id
    return pages


def register_korean(tag, family, chars):
    """Embed a small TrueType font using Korean CFF outlines. ReportLab supplies the final ToUnicode map."""
    name = f"Noto {family} CJK KR"
    matched = subprocess.check_output(["fc-match", "-f", "%{file}\n%{index}\n", name], text=True).splitlines()
    file, index = Path(matched[0]), int(matched[1])
    # Standalone Noto fonts also work, in addition to the standard TTC package.
    src = SourceFont(file, fontNumber=index if file.suffix.lower() in (".ttc", ".otc") else -1)
    cmap, units = src.getBestCmap(), src["head"].unitsPerEm
    try:
        mapping = {ord(ch): cmap[ord(ch)] for ch in set(chars)}
    except KeyError as e:
        raise ValueError(f"한글 글꼴에서 문자를 찾을 수 없습니다: {e}") from e
    order = [".notdef"] + sorted(set(mapping.values()) - {".notdef"})
    outlines = src.getGlyphSet()
    built, metrics = {}, {}
    for g in order:
        pen = TTGlyphPen(None)
        outlines[g].draw(Cu2QuPen(pen, max_err=units / 1200, reverse_direction=True))
        built[g] = pen.glyph()
        metrics[g] = src["hmtx"].metrics[g]
    fb = FontBuilder(units, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(mapping)
    fb.setupGlyf(built)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=src["hhea"].ascent, descent=src["hhea"].descent)
    fb.setupNameTable({"familyName": tag, "styleName": "Regular", "fullName": tag, "psName": tag})
    fb.setupOS2(sTypoAscender=src["OS/2"].sTypoAscender, sTypoDescender=src["OS/2"].sTypoDescender,
                usWinAscent=src["OS/2"].usWinAscent, usWinDescent=src["OS/2"].usWinDescent)
    fb.setupPost()
    fb.setupMaxp()
    output = BytesIO()
    fb.save(output)
    src.close()
    output.seek(0)
    pdfmetrics.registerFont(PdfFont(tag, output))


def picture(pdf, src, x, top, w, h):
    # The plate must remain whole, including the four edges of its in-image frame.
    with Image.open(src) as original:
        rgb = original.convert("RGB")
        scale = min(w / rgb.width, h / rgb.height)
        pw, ph = rgb.width * scale, rgb.height * scale
        jpg = BytesIO()
        rgb.save(jpg, "JPEG", quality=93, optimize=True, subsampling=0)
        jpg.seek(0)
        left = x + (w - pw) / 2
        pdf.drawImage(ImageReader(jpg), left, H - top - ph - (h - ph) / 2, pw, ph)
        return left, pw


def text(pdf, x, top_baseline, s, font, size, color=INK, align="left", max_width=None):
    if max_width:
        while size > 8 and pdfmetrics.stringWidth(s, font, size) > max_width:
            size -= 0.25
    pdf.setFillColor(HexColor(color))
    pdf.setFont(font, size)
    {"left": pdf.drawString, "right": pdf.drawRightString}[align](x, H-top_baseline, s)


def rule(pdf, x1, x2, top, color=RULE):
    pdf.setStrokeColor(HexColor(color))
    pdf.setLineWidth(.55)
    pdf.line(x1, H-top, x2, H-top)


def draw(pdf, p, number, n):
    pdf.setFillColor(HexColor(PAPER))
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    if p.bookmark:
        key = "section-" + str(number)
        pdf.bookmarkPage(key)
        pdf.addOutlineEntry(p.bookmark, key, level=0, closed=False)
    text(pdf, M, 26, "Le Masters", "Times-Italic", 17)
    text(pdf, W-M, 25, "카드 원화 도감", "FolioSans", 10.4, LIGHT_INK, "right")
    rule(pdf, M, W-M, 38)
    accent = p.accent
    if p.mark:
        pdf.setFillColor(HexColor(accent))
        pdf.circle(M+10.5, H-60.6, 10.5, fill=1, stroke=0)
        text(pdf, M+4.9, 65, p.mark, "FolioSerif", 11.3, PAPER)
    text(pdf, M+(31 if p.mark else 0), 69.4, p.title, "FolioSerif", 23)
    text(pdf, W-M, 66, p.topic, "FolioSans", 10.7, LIGHT_INK, "right")

    def normal(j, c):
        row, col = divmod(j, 2)
        x, top = M + col * (CELL+GAP), 83 + row * 272
        label_x, label_w = picture(pdf, c.image, x, top, CELL, 228)
        text(pdf, label_x, top+247.5, c.name, "FolioSerif", 15.8, max_width=label_w)
        text(pdf, label_x, top+263, c.meta(), "FolioSans", 11.6, LIGHT_INK, max_width=label_w)

    def wide(c, top):
        pic_w, pic_h = 202, 264
        picture(pdf, c.image, M, top, pic_w, pic_h)
        x = M + pic_w + 14
        rule(pdf, x, W-M, top+109, accent)
        text(pdf, x, top+133, c.name, "FolioSerif", 15.9, max_width=W-M-x)
        text(pdf, x, top+152, c.meta(), "FolioSans", 11.4, LIGHT_INK, max_width=W-M-x)

    if len(p.cards) == 4:
        for j, c in enumerate(p.cards):
            normal(j, c)
    elif len(p.cards) == 3:
        # Two portraits above; the full-width lower row is devoted to the
        # faction's seven-cost unit. Keep the natural plate ratio everywhere.
        normal(0, p.cards[0])
        normal(1, p.cards[1])
        wide(p.cards[2], 355)
    elif len(p.cards) == 2:
        for row, c in enumerate(p.cards):
            wide(c, 83 + row * 274)
    else:
        raise ValueError("원화 수와 페이지 조판이 맞지 않습니다.")
    rule(pdf, M, W-M, 626)
    text(pdf, M, 642, p.footer, "FolioSans", 10, LIGHT_INK)
    text(pdf, W-M, 642, f"{number:02d} / {n:02d}", "Helvetica", 10, LIGHT_INK, "right")
    pdf.showPage()


def verify(path, pages):
    reader = PdfReader(path)
    if len(reader.pages) != len(pages) or len(pages) != 12:
        raise AssertionError("도감 페이지 수가 잘못되었습니다.")
    for no, (page, spec) in enumerate(zip(reader.pages, pages), 1):
        extracted = page.extract_text()
        for c in spec.cards:
            if c.name not in extracted or c.meta() not in extracted:
                raise AssertionError(f"{no}쪽 카드 표기가 PDF 텍스트와 다릅니다: {c.name}")
        images = list(page.images)
        if len(images) != len(spec.cards):
            raise AssertionError(f"{no}쪽 원화 개수가 잘못되었습니다.")
        # Independent image signature comparison, read from the written PDF.
        # Each PDF XObject must match one and only one current raw painting.
        def thumb(im):
            return im.convert("L").resize((40, 40), Image.Resampling.LANCZOS)
        signatures = {c.id: thumb(Image.open(c.image)) for c in spec.cards}
        matches = []
        for obj in images:
            little = thumb(obj.image)
            best, score = min(((id_, ImageStat.Stat(ImageChops.difference(sig, little)).mean[0])
                              for id_, sig in signatures.items()), key=lambda p: p[1])
            if score > 2.0:
                raise AssertionError(f"{no}쪽 원화 불일치: {obj.name} / {score}")
            matches.append(best)
        if Counter(matches) != Counter(signatures.keys()):
            raise AssertionError(f"{no}쪽에 같은 원화가 두 번 들어갔거나 누락되었습니다.")
    return sum(len(p.cards) for p in pages)


def main():
    par = argparse.ArgumentParser(description=__doc__)
    par.add_argument("--output", type=Path, default=DEFAULT)
    par.add_argument("--game", type=Path, default=GAME, help="battle.js와 art/가 있는 게임 디렉터리")
    args = par.parse_args()
    path = args.output.resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    pages = load_spreads(args.game.resolve())
    strings = ["Le Masters", "카드 원화 도감", "0123456789/"]
    for p in pages:
        strings += [p.title, p.mark, p.footer, p.topic, p.bookmark]
        for c in p.cards:
            strings += [c.name, c.meta()]
    text_all = "".join(strings)
    register_korean("FolioSerif", "Serif", text_all)
    register_korean("FolioSans", "Sans", text_all)
    temp = path.with_suffix(".partial.pdf")
    try:
        pdf = canvas.Canvas(str(temp), pagesize=(W, H), pageCompression=1, invariant=True)
        pdf.setTitle("Le Masters · 카드 원화 도감")
        pdf.setSubject("월·화·수 단일 세력 덱의 원화 39종. 각 세력에 1~7코스트 유닛 일곱 종과 지원 카드 여섯 종을 수록했다.")
        pdf.setAuthor("Le Masters")
        for i, spec in enumerate(pages, 1):
            draw(pdf, spec, i, len(pages))
        pdf.save()
        n = verify(temp, pages)
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)
    print(f"{path}   {len(pages)}쪽 · 원화 {n}점 (세력별 13종). 명칭·종류·비용·이미지 중복/누락 검사 통과.")


if __name__ == "__main__":
    main()
