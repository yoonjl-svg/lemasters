#!/usr/bin/env python3
"""비용 대비 스탯 (docs/stats.md의 규칙으로 유닛을 견준다).

만든 사람 (2026-12-31): '새 유닛이 센지 알맞은지는 비용 대비 스탯을 견줘 봐야 안다. 우리가 세운 규칙이 있지 않나.'
규칙: 기준 합(공+방+체) 3·5·7·9·11·13·16·20에 세력 곡선 배율(저 1~2 / 중 3~6 / 고 7~8)을 곱한 것이 그 세력의 그 비용 유닛이 가질 합이다.
견줄 때는 가중 합 = 공 + 방어×1.5 + 체, 능력이 있으면 +0.5, 깨짐이 있으면 −0.5. 성장하는 카드는 맨몸을 낮춘다.

사용: python3 scripts/stat-rule.py [season]      시즌 카드(없으면 1)를 같은 비용의 기존 유닛과 견준 표
      python3 scripts/stat-rule.py --try 세력 비용 공/방/체 [능력] [깨짐]   아직 없는 유닛을 견줘 본다 (예: --try steel 2 2/2/1)
      --json 을 붙이면 JSON으로
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stats import BASE, CURVE, DECKS, ROOT  # noqa: E402

KO = {'glass': '유리', 'steel': '강철', 'silicon': '실리콘', 'plastic': '플라스틱'}


def weighted(c):
    return c['atk'] + c['def'] * 1.5 + c['hp'] + (0.5 if c.get('ability') or c.get('short') else 0) - (0.5 if c.get('shatter') else 0)


def units():
    out = []
    for deck in DECKS:
        for c in json.load(open(os.path.join(ROOT, 'data', 'decks', f'{deck}.json'), encoding='utf-8'))['cards']:
            if c.get('category') == '유닛' and 'atk' in c:
                out.append(dict(c, deck=deck))
    return out


def row(c, rivals):
    target = BASE[c['cost']] * CURVE[c['deck']][c['cost']]
    total = c['atk'] + c['def'] + c['hp']
    same = [r for r in rivals if r['cost'] == c['cost']]
    ws = [weighted(r) for r in same]
    return {
        'name': c['name'], 'deck': KO[c['deck']], 'cost': c['cost'], 'stats': f"{c['atk']}/{c['def']}/{c['hp']}",
        'sum': total, 'target': round(target, 1), 'over': round(total - target, 1),
        'weighted': weighted(c), 'low': min(ws), 'high': max(ws), 'mean': round(sum(ws) / len(ws), 1),
        'rivals': [{'name': r['name'], 'deck': KO[r['deck']], 'stats': f"{r['atk']}/{r['def']}/{r['hp']}", 'weighted': weighted(r)} for r in same],
        'grow': bool(c.get('grow')),
    }


def main():
    args = [a for a in sys.argv[1:] if a != '--json']
    us = units()
    base = [u for u in us if u.get('count', 0) > 0]
    if args and args[0] == '--try':
        deck, cost, st = args[1], int(args[2]), args[3]
        atk, de, hp = (int(x) for x in st.split('/'))
        c = {'name': '(시험)', 'deck': deck, 'cost': cost, 'atk': atk, 'def': de, 'hp': hp, 'ability': '능력' in args[4:], 'shatter': 2 if '깨짐' in args[4:] else None}
        rows = [row(c, base)]
    else:
        season = int(args[0]) if args else 1
        rows = [row(u, base) for u in us if u.get('season') == season]
    if '--json' in sys.argv:
        print(json.dumps(rows, ensure_ascii=False))
        return
    for r in rows:
        mark = '성장 ' if r['grow'] else ''
        print(f"{r['name']} ({r['deck']} {r['cost']}코) {r['stats']}: 합 {r['sum']} / 기준 {r['target']} ({r['over']:+}) · 가중 합 {r['weighted']} (같은 비용 {r['low']}~{r['high']}, 평균 {r['mean']}) {mark}")
        print('    ' + ' · '.join(f"{x['name']} {x['stats']} = {x['weighted']}" for x in r['rivals']))


if __name__ == '__main__':
    main()
