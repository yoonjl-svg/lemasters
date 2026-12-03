"""Render the two first-set index plates from the current playable deck lists.

Usage: python codex/tools/catalog-plates.py /absolute/output/directory
Needs Pillow, Node and the Noto Serif CJK fonts.
"""
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import json, subprocess, sys

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
data = json.loads(subprocess.check_output(["node","-p", "JSON.stringify(require(process.argv[1]))",str(root/"prototype/battle.js")]))
decks, cards = data["decks"], data["cards"]
new = {"ariadne","scheherazade","zarathustra","nike"}
paper, ink, muted, rule = "#e6e1d6", "#302e2b", "#5d584e", "#aaa294"

@lru_cache(None)
def f(n,bold=False):
    file="NotoSerifCJK-"+("Bold" if bold else "Regular")+".ttc"
    return ImageFont.truetype(str(Path("/usr/share/fonts/opentype/noto")/file), n,index=1)

def render(units):
    cols = 3 if units else 6
    cellw = 340 if units else 210
    cellh = 420 if units else 287
    picw,pich = (240,320) if units else (147,196)
    margin = 40
    W = 2*margin+cols*cellw
    groups = []
    for deck in decks.values():
        ids=[id for id in deck["counts"] if not units or cards[id]["type"]=="유닛"]
        if units:
            ids.sort(key=lambda id:(id not in new,cards[id]["cost"]))
        groups.append((deck,ids))
    n=sum(len(ids) for _,ids in groups)
    rows=[(len(ids)+cols-1)//cols for _,ids in groups]
    H=134+sum(80+row*cellh for row in rows)+45
    im=Image.new("RGB",(W,H),paper); dr=ImageDraw.Draw(im)
    def t(x,y,text,n,color=ink,b=False,anchor="lt"):
        dr.text((x,y),text,font=f(n,b),fill=color,anchor=anchor)
    t(margin,22,"LE MASTERS",23,b=True)
    t(W-margin,24,"첫 세트  /  월 · 화 · 수",21,muted,anchor="rt")
    t(margin,64,"유닛 도감" if units else "전체 카드 도감",42,b=True)
    t(W-margin,81,f"{n}종    ·    신규 유닛 {len(new)}종",21,anchor="rt")
    y=135
    for (deck,ids),rows_n in zip(groups,rows):
        dr.line((margin,y,W-margin,y),fill=rule,width=2)
        t(margin,y+19,deck["name"]+"     "+deck["region"],29,b=True)
        t(W-margin,y+26,f"{len(ids)}종   ·   {sum(deck['counts'][i] for i in ids)}장",20,muted,anchor="rt")
        for j,id in enumerate(ids):
            c=cards[id]; x=margin+(j%cols)*cellw; top=y+75+(j//cols)*cellh
            img=Image.open(root/"prototype/art"/(id+".webp")).convert("RGB")
            img=ImageOps.contain(img,(picw,pich),Image.Resampling.LANCZOS)
            left=x+(cellw-img.width)//2
            im.paste(img,(left,top+(pich-img.height)//2))
            center=x+cellw//2
            t(center,top+pich+11,c["name"],25 if units else 19,b=True,anchor="mt")
            t(center,top+pich+(46 if units else 38),("신규 · " if id in new else "") + ("" if units else c["type"]+" · ")+f"비용 {c['cost']} · {deck['counts'][id]}장",17 if units else 15,muted,anchor="mt")
            if units:t(center,top+pich+74,f"공 {c['atk']}  ·  방 {c['def']}  ·  체 {c['hp']}",18,anchor="mt")
        y+=80+rows_n*cellh
    kind="units" if units else "cards"
    dest=out/f"LeMasters-{n}-{kind}.jpg"
    im.save(dest,quality=91,optimize=True,progressive=True)
    if not units:im.save(root/"cards/set-01-illustrations.webp",quality=83,method=6)
    Image.open(dest).verify()
    return dest
if __name__=="__main__":
    print(render(False))
    print(render(True))
