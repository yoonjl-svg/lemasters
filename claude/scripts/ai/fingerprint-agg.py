# 캐릭터 행동 지문 모으기 (docs/ai-tuning.md §4). 사용: python3 scripts/ai/fingerprint-agg.py 결과폴더 단계...  (파일 이름: <단계>-<캐릭터 id|neutral:덱>-<갈래>.jsonl)
import json, glob, os, collections, sys
S=sys.argv[1] if len(sys.argv)>1 else '.'
NAME={'iris':'이리스','bella':'벨라','volk':'볼크','hagen':'하겐','seo':'세오','echo':'에코','molly':'몰리','pip':'핍'}
ORDER=[('glass',['neutral:glass','bella']),('steel',['neutral:steel','hagen']),('silicon',['neutral:silicon','echo']),('plastic',['neutral:plastic','pip'])]
LIKE={'bella':['mirror_shieldbearer','chandelier_warden','refraction','prism_priest'],'hagen':['skyscraper_frame','crane_giant','steelworks','rebar'],'echo':['hacking','simulation','overclock','drone_scout'],'pip':['mass_production','vinyl_doll','injection_factory']}
for lv in sys.argv[2:] or ['basic']:
  print(f'\n### {lv}\n')
  print('| 덱 | 캐릭터 | 판 | 승률 | 턴당 라이프 피해 | 판 길이 | 건축물/판 | 전술/판 | 강화/판 | 준비 때 손 | 남긴 코스트 | 필드 유닛 | 뒷면 전술 | 공격 턴 흘리기 | 흘린 뒤 두 턴 라이프 차 | 낸 뒤 | 즐겨 쓰는 카드/판 (정석) | 잦은 의도 |')
  print('|'+'---|'*18)
  for deck, ws in ORDER:
    base={}
    for w in ws:
      rows=[json.loads(l) for f in glob.glob(f'{S}/{lv}-{w}-*.jsonl') for l in open(f) if l.startswith('{')]
      if not rows: continue
      n=len(rows); rd=sum(r['readies'] for r in rows); at=sum(r['attackTurns'] for r in rows)
      ps=sum(r['passes'] for r in rows); pl=sum(r['plays'] for r in rows)
      it=collections.Counter()
      for r in rows: it.update(r['intents'])
      cards=collections.Counter()
      for r in rows: cards.update(r['cards'])
      if w.startswith('neutral'): base=cards; bn=n
      likes=LIKE.get(w,[])
      lk=f"{sum(cards[c] for c in likes)/n:.2f} ({sum(base[c] for c in likes)/bn:.2f})" if likes else ''
      print(f"| {deck if w.startswith('neutral') else ''} | {NAME.get(w,'정석')} | {n} | {100*sum(r['win'] for r in rows)/n:.0f}% | {sum(r['lifeDmg'] for r in rows)/max(1,rd):.2f} | {sum(r['turns'] for r in rows)/n:.1f} | {sum(r['sites'] for r in rows)/n:.2f} | {sum(r['spells'] for r in rows)/n:.1f} | {sum(r['equips'] for r in rows)/n:.1f} | {sum(r['held'] for r in rows)/rd:.1f} | {sum(r['unused'] for r in rows)/rd:.2f} | {sum(r['units'] for r in rows)/rd:.1f} | {sum(r['facedown'] for r in rows)/rd:.2f} | {100*ps/max(1,at):.0f}% | {sum(r['passSwing'] for r in rows)/max(1,ps):+.2f} | {sum(r['playSwing'] for r in rows)/max(1,pl):+.2f} | {lk} | {', '.join(k for k,_ in it.most_common(2))} |")
