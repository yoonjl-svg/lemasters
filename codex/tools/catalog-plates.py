"""Rebuild the playable card and portrait galleries, set list, and two index plates.

Usage: python codex/tools/catalog-plates.py /absolute/output/directory
       python codex/tools/catalog-plates.py --site-only
       python codex/tools/catalog-plates.py /absolute/output/directory --images-only
Needs Pillow, Node and the Noto Serif CJK fonts.
"""
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from html import escape as e
import argparse, json, re, subprocess

root = Path(__file__).resolve().parents[1]
data = json.loads(subprocess.check_output(["node","-p", "JSON.stringify(require(process.argv[1]))",str(root/"prototype/battle.js")]))
decks, cards = data["decks"], data["cards"]
# Card names, affiliation, order of costs, abilities and quantities all come from
# battle.js. The only release-specific metadata here describes artwork and edition.
new = {"piper", "colossus", "tinsoldier", "nemo", "talos"}
revised = {"piper", "attendant", "heir", "archivist", "count", "lancer", "emberpage", "knight",
           "falconer", "sentinel", "zarathustra", "breakwater"}
ART_EDITION = 10  # same cache edition as the gameplay UI
symbols = {"moon":"月", "fire":"火", "water":"水"}
order = {"유닛":0, "장비":1, "전술":2, "지형":3}

def ids_for(deck, units=False):
    return sorted((id_ for id_ in deck["counts"] if not units or cards[id_]["type"] == "유닛"),
                  key=lambda id_: (order[cards[id_]["type"]], cards[id_]["cost"]))

def validate():
    all_ids = [id_ for deck in decks.values() for id_ in deck["counts"]]
    assert len(all_ids) == len(set(all_ids)) == len(cards) == 39
    assert set(all_ids) == set(cards) and new | revised <= set(cards)
    for d in decks.values():
        assert len(d["counts"]) == 13
        units = ids_for(d, True)
        assert [cards[id_]["cost"] for id_ in units] == list(range(1,8))
        assert sum(d["counts"].values()) == 40
        assert all(cards[id_]["faction"] == d["name"] for id_ in d["counts"])

def picture_url(id_,base):
    return f"{base}/art/{id_}.webp?v={ART_EDITION}"

def information(c,d,id_):
    unit = f" · 공 {c['atk']} · 방 {c['def']} · 체 {c['hp']}" if c['type'] == '유닛' else ""
    return f"비용 {c['cost']}{unit} · {d['counts'][id_]}장"

def card_html(d,id_, eager):
    c=cards[id_]; name=e(c["name"]); kind=e(c["type"])
    art=picture_url(id_,".."); state=" data-revised" if id_ in revised else ""
    unique=f' data-id="{id_}"' if id_ in new else ""
    context=f' data-context="{e(c["sourceTitle"])}"' if c.get("sourceTitle") else ""
    return (f'<a class="card"{state} href="{art}" data-card="{id_}"{unique}{context} data-name="{name}" '
            f'data-group="{e(d["name"])}" data-kind="{kind}"><div class="plate"><img src="{art}" '
            f'alt="{name} 카드 일러스트" loading="{"eager" if eager else "lazy"}" decoding="async"></div>'
            f'<span>{kind} · {c["cost"]}코스트</span><b>{name}</b>'
            f'<small class="entry-info">{e(information(c,d,id_))}</small><small class="entry-ability">{e(c["text"])}</small></a>')

def replace_main(path,new_content,meta=None):
    # The existing styles and lightbox script form the checked-in template;
    # replace only semantic catalog content. Repeated runs are byte-stable.
    s=path.read_text()
    start=s.index("<header>"); end=s.index("</main>",start)+len("</main>")
    s=s[:start]+new_content+s[end:]
    if meta:
        s=re.sub(r'(<meta name="description" content=")[^"]*(")',lambda m:m[1]+e(meta)+m[2],s,count=1)
    path.write_text(s)

def web():
    total=len(cards);unit_count=sum(len(ids_for(d, True)) for d in decks.values())
    views=[('all','전체'),('new',f'신규 유닛 {len(new)}종'),('units',f'유닛 {unit_count}종'),('revised',f'이번에 고친 그림 {len(revised)}종')]
    buttons=''.join(f'<button type="button" data-view="{k}" aria-pressed="{"true" if k=="all" else "false"}">{v}</button>' for k,v in views)
    nav=''.join(f'<a href="#{key}">{symbols[key]} {d["name"]}</a>' for key,d in decks.items())
    summary=f'월·화·수 세력의 첫 세트 {total}종. 세력마다 1~7코스트 유닛 일곱 종과 지원 카드 여섯 종이 있습니다.'
    intro=(f'<header><a href="../">Le Masters</a><h1>카드 일러스트</h1><p>{summary} 그림을 누르면 크게 볼 수 있어요.</p>'
           f'<div class="switch" role="group" aria-label="도감 필터">{buttons}</div>'
           '<p class="folio-links"><a href="folio/">유닛 원화 보기</a><a href="folio/#reference">기준 원화 아리아드네</a></p>'
           '<p id="visible-count" role="status"></p></header>'
           f'<nav aria-label="세력 바로가기"><div>{nav}</div></nav>')
    sections=[];subsections=[];eager_left=4
    for key,d in decks.items():
        links=[];figs=[]
        for id_ in ids_for(d):
            links.append(card_html(d,id_,eager_left>0))
            eager_left-=1
        sections.append(f'<section id="{key}"><div class="section-title"><h2>{d["name"]} <span>{e(d["region"])}</span></h2><small>{len(links)}종</small></div><div class="cards">'+'\n'.join(links)+'</div></section>')
        for idx,id_ in enumerate(ids_for(d,True)):
            c=cards[id_];url=picture_url(id_,"../.."); name=e(c["name"])
            tag=' <span class="edition-tag">신규</span>' if id_ in new else (' <span class="edition-tag">기준 원화</span>' if id_=='ariadne' else '')
            reference=' id="reference"' if id_=='ariadne' else ''
            figs.append(f'<figure data-card="{id_}"{reference}><a href="{url}"><img loading="{"eager" if key=="moon" and idx<2 else "lazy"}" decoding="async" src="{url}" alt="{name} 원화"></a><figcaption><small>{d["name"]} · {c["cost"]}코스트{tag}</small><h3>{name}</h3></figcaption></figure>')
        subsections.append(f'<section id="{key}"><h2>{d["name"]} · {e(d["region"])}</h2><p class="sub">1~7코스트 · 유닛 {len(figs)}종</p><div class="grid">'+'\n'.join(figs)+'</div></section>')
    root_gallery=root/"prototype"/"illustrations"
    replace_main(root_gallery/"index.html",intro+"<main>"+'\n'.join(sections)+'</main>',summary)
    folio=(f'<header><a href="../">Le Masters · 도감</a><h1>유닛 원화</h1>'
           f'<p>세 세력의 유닛 {unit_count}종. 비용순으로 보거나 그림을 눌러 원화를 확대하세요.</p>'
           f'<nav id="regions" aria-label="유닛 바로가기">{nav}<a href="#reference">기준 원화</a><a href="../?view=new">신규 유닛 {len(new)}종</a></nav></header>'
           '<main>'+'\n'.join(subsections)+'<footer><a href="../">전체 카드 도감</a></footer></main>')
    replace_main(root_gallery/"folio"/"index.html",folio)
    for p in [root_gallery/"index.html",root_gallery/"folio"/"index.html"]:print(p)
    markdown()

def markdown():
    total=len(cards); u=sum(len(ids_for(d,True)) for d in decks.values())
    lines=["# 첫 세트 카드 목록","","대전 전에 월·화·수 중 한 세력을 고릅니다. 각 참가자는 자신이 고른 세력의 40장으로 대전합니다. 같은 세력끼리도 대전할 수 있습니다.",
           "",f"세력마다 13종입니다. 1~7코스트 유닛 일곱 종과 지형·장비·전술 각 두 종을 합쳐 전체 {total}종, 유닛 {u}종을 수록했습니다.",
           "","[전체 카드 도감](../prototype/illustrations/) · [유닛 원화](../prototype/illustrations/folio/)","",
           f"![첫 세트 월·화·수 카드 {total}종](set-01-illustrations.webp)",""]
    for d in decks.values():
        lines += [f"## {d['name']} · {d['region']} · {d['style']}","",f"기본 지형은 {cards[d['home']]['name']}, 선봉은 {cards[d['vanguard']]['name']}입니다.","",
                  "| 카드 | 종류 | 매수 | 비용 | 공격 / 방어 / 체력 | 효과 |","|---|---|---:|---:|---|---|"]
        for id_ in ids_for(d):
            c=cards[id_]; stat=f"{c['atk']} / {c['def']} / {c['hp']}" if c['type']=='유닛' else "—"
            lines.append("| "+" | ".join(str(x).replace('|',r'\|') for x in (c['name'],c['type'],d['counts'][id_],c['cost'],stat,c['text']))+" |")
        lines.append("")
    path=root/"cards"/"set-01.md"
    path.write_text("\n".join(lines)); print(path)

paper, ink, muted, rule = "#e6e1d6", "#302e2b", "#5d584e", "#aaa294"

@lru_cache(None)
def f(n,bold=False):
    file="NotoSerifCJK-"+("Bold" if bold else "Regular")+".ttc"
    return ImageFont.truetype(str(Path("/usr/share/fonts/opentype/noto")/file), n,index=1)

def render(units, out):
    cols = 4 if units else 5
    cellw = 340 if units else 210
    cellh = 420 if units else 287
    picw,pich = (240,320) if units else (147,196)
    margin = 40
    W = 2*margin+cols*cellw
    groups = []
    for deck in decks.values():
        ids=ids_for(deck, units)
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
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument("out",nargs="?",type=Path,default=root.parent/"output/mobile-illustrations")
    mode=args.add_mutually_exclusive_group()
    mode.add_argument("--site-only",action="store_true",help="Rebuild the two HTML pages and Markdown without image processing.")
    mode.add_argument("--images-only",action="store_true",help="Rebuild only the two combined plates and set-01-illustrations.webp.")
    opts=args.parse_args()
    validate()
    if not opts.images_only:
        web()
    if not opts.site_only:
        opts.out.mkdir(parents=True,exist_ok=True)
        print(render(False,opts.out))
        print(render(True,opts.out))
