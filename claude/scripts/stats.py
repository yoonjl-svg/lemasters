#!/usr/bin/env python3
"""유닛 능력치(공·방·체) 가안을 원칙에서 계산해 덱 데이터에 적는다.

원칙 (만든 사람, 2026-11-30)
1. 1코스트의 공·방·체 합 = 3, 코스트가 1 오를 때마다 합 +2. 단 6→7은 +3, 7→8은 +4 (합 3·5·7·9·11·13·16·20). 기준일 뿐 예외가 있다.
2. 덱 경향: 유리는 공격, 강철은 방어, 실리콘은 체력이 높다. 플라스틱은 가장 약하지만 판을 많이 차지할수록 연계 보너스.
3. 코스트 구간 저 1~2 / 중 3~6 / 고 7~8. 플라스틱은 저가 강하고 고가 약하다. 고코스트의 왕은 유리(최강 유닛 드래곤, 깨지지 않는다).
4. 강철은 특수 카드(장비)가 강하고, 실리콘은 전략 카드가 강하다. (처음엔 유리가 전략, 실리콘이 고코스트였는데 서로 바꿨다)

결투 규칙 (만든 사람)
- 공격하는 쪽이 동전 3개를 던져 앞면 수(0~3)만큼 공격한다. 방어하는 쪽도 동전 3개를 던져 앞면 수만큼 반격한다.
  공격 → 반격 → 공격 → 반격 순서로 번갈아, 각자 앞면 수가 다할 때까지. 쓰러지면 그 자리에서 끝.
- 둘 다 앞면 0이면 아무 일 없이 끝난다. 아무도 쓰러지지 않으면 깎인 체력은 다음 턴으로 이어진다.
- 피해 = 공격 − 방어 (최소 0).
- 공격 횟수가 적어(평균 1.5) 한 방이 커야 결판이 나므로, 방어 몫을 전체적으로 낮췄다. 그래도 강철이 방어가 가장 높다.

계산: 합 = 기준 합 × 세력 곡선 배율 × 카드 배율, 그 합을 카드의 공·방·체 비율로 나눈다. 공·체는 최소 1.

사용: python3 scripts/stats.py           표와 맞대결 시험
      python3 scripts/stats.py --write   덱 데이터(data/decks/*.json)에 atk/def/hp(유리는 shatter)를 적는다
"""
import json
import os
import random
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DECKS = ['glass', 'steel', 'silicon', 'plastic']
RULES = {'min_damage': 0, 'coins': 3, 'counter_coins': 3}


BASE = {1: 3, 2: 5, 3: 7, 4: 9, 5: 11, 6: 13, 7: 16, 8: 20}


def base_sum(cost):
    """1코스트 합 3, 6코스트까지 +2씩, 6→7은 +3, 7→8은 +4 (뒤로 갈수록 스탯 1의 영향력이 작아지므로)."""
    return BASE[cost]


def curve(low, mid, high):
    return {c: (low if c <= 2 else mid if c <= 6 else high) for c in range(1, 9)}


# 세력 곡선 배율 (저 1~2 / 중 3~6 / 고 7~8). 맞대결 시험으로 맞췄다.
CURVE = {
    'glass': curve(0.85, 0.95, 1.0),    # 고코스트의 왕 (드래곤은 깨지지 않는다)
    'steel': curve(0.95, 0.9, 0.8),     # 맨몸은 고코스트에서 약하고, 장비(특수 카드)로 강해진다
    'silicon': curve(1.1, 0.9, 0.9),    # 맨몸은 조금 약하고, 전략 카드로 강하다
    'plastic': curve(1.25, 0.9, 0.75),  # 저코스트가 강하고 고코스트가 약하다 (판 점유 연계로 보완)
}

# 세력 기본 비율 (공, 방, 체). 방어는 전체적으로 낮지만(결판이 나도록) 강철이 가장 높다.
SHAPE = {
    'glass': (0.55, 0.10, 0.35),
    'steel': (0.36, 0.30, 0.34),
    'silicon': (0.40, 0.10, 0.50),
    'plastic': (0.44, 0.14, 0.42),
}

# 카드별 예외: (비율 또는 None, 카드 배율, 메모)
CARD = {
    'lens_archer': ((0.60, 0.08, 0.32), 1.0, '선제 궁수라 공격을 더 몰았다'),
    'mirror_shieldbearer': ((0.40, 0.28, 0.32), 1.0, '예외: 유리인데 방어가 높다 (반사 방패)'),
    'prism_priest': ((0.46, 0.12, 0.42), 1.0, '회복 사제라 공격을 덜었다'),
    'chandelier_warden': ((0.42, 0.20, 0.38), 1.0, '수호자라 고르게'),
    'glass_tower_giant': ((0.58, 0.10, 0.32), 1.0, '강하지만 깨진다 (최강은 드래곤)'),
    'prism_dragon': ((0.58, 0.10, 0.32), 1.0, '최강 유닛. 깨지지 않는 유리. 다음 유닛까지 함께 친다'),
    'steel_hound': ((0.50, 0.20, 0.30), 1.0, '예외: 강철인데 공격 위주 (돌격 짐승)'),
    'girder_shieldbearer': ((0.28, 0.42, 0.30), 1.0, '방패병이라 방어를 더 몰았다'),
    'crane_giant': ((0.34, 0.28, 0.38), 1.0, '거인이라 체력을 더했다'),
    # 2026-12-02: 교각 수호자를 없애고 기관차 기병(6)이 그 능력치를, 강철 타이탄(7)이 옛 기관차 기병의 능력치와 연승을 이어받았다
    'steam_unicorn': ((0.30, 0.38, 0.32), 1.0, '옛 교각 수호자 자리 (2026-12-02 기관차 기병 → 증기 유니콘)'),
    'steel_titan': ((0.52, 0.20, 0.28), 1.0, '예외: 강철인데 공격 위주 (연승 돌격)'),
    'colossus_prototype': ((0.35, 0.18, 0.47), 1.06, '최강 유닛 (2026-12-02 만든 사람 6/3/8). 쓰러지면 양쪽 필드에 피해 4'),
    'chip_bug': ((0.34, 0.08, 0.58), 1.0, '정찰 벌레'),
    'circuit_hound': ((0.50, 0.08, 0.42), 1.0, '예외: 실리콘인데 공격 위주'),
    'drone_scout': ((0.38, 0.06, 0.56), 1.0, '정찰병이라 방어가 얇다'),
    'server_sentinel': ((0.28, 0.18, 0.54), 1.0, '전술이 열릴 때마다 체력이 자란다 (2026-12-02, 방어에서)'),
    'compute_giant': ((0.32, 0.10, 0.58), 1.0, '체력 거인'),
    'multicore_hydra': ((0.30, 0.10, 0.60), 1.0, '공격은 머리 하나당 값 (한 합에 세 번)'),
    'pet_bottle_archer': ((0.50, 0.10, 0.40), 1.0, '결투 시작 1 피해'),
    'balloon_giant': ((0.26, 0.06, 0.68), 1.0, '예외: 체력이 매우 크지만 관통에 바로 터진다'),
    'vinyl_crows': ((0.38, 0.16, 0.46), 1.0, '잔해 하나마다 공격 +1로 자란다 (2026-12-02 매립지 거인 → 비닐 까마귀 떼, 비행 짐승)'),
    'polymer_chimera': (None, 1.0, '쓰러지면 2코스트 둘로 갈라진다'),
    'plastic_leviathan': ((0.40, 0.12, 0.48), 1.0, '잔해를 삼켜 체력이 자란다'),
}


def stats_for(deck, card):
    cost = card['cost']
    shape, mult, note = CARD.get(card['id'], (None, 1.0, ''))
    shape = shape or SHAPE[deck]
    total = max(3, round(base_sum(cost) * CURVE[deck][cost] * mult))
    raw = [total * s for s in shape]
    vals = [int(v) for v in raw]
    for i in sorted(range(3), key=lambda i: raw[i] - vals[i], reverse=True)[:total - sum(vals)]:
        vals[i] += 1  # 나머지가 큰 순서로 1씩 (반올림 오차 없이 합을 맞춘다)
    for i in (0, 2):  # 공격과 체력은 최소 1. 모자라면 방어에서 가져온다
        if vals[i] < 1:
            vals[i] += 1
            vals[1] -= 1
    return vals, total, note


def shatter_for(card, hp):
    """유리의 대가 '깨짐': 한 번에 이 값 이상 맞으면 남은 체력과 상관없이 깨진다. 기본 = 체력의 절반 + 1.
    최강 유닛 프리즘 드래곤은 깨지지 않는다(None). 고코스트(7~8)는 +1."""
    if card['id'] == 'prism_dragon':
        return None
    return max(2, hp // 2 + 1 + (1 if card['cost'] >= 7 else 0))


def duel(A, B, rnd, rules=RULES):
    """A가 공격하는 쪽. A는 동전 3개의 앞면 수만큼 치고, B는 자기 동전 3개의 앞면 수만큼 반격한다. 번갈아 친다.
    반환: 1 A 승, -1 B 승, 0 아무도 쓰러지지 않음. A, B = (공, 방, 체, 깨짐 또는 None)."""
    flip = lambda n: sum(rnd.random() < 0.5 for _ in range(n))
    ka, kb = flip(rules['coins']), flip(rules['counter_coins'])
    ha, hb = A[2], B[2]
    for i in range(max(ka, kb)):
        if i < ka:
            dmg = max(rules['min_damage'], A[0] - B[1])
            hb = 0 if (B[3] and dmg >= B[3]) else hb - dmg
            if hb <= 0:
                return 1
        if i < kb:
            dmg = max(rules['min_damage'], B[0] - A[1])
            ha = 0 if (A[3] and dmg >= A[3]) else ha - dmg
            if ha <= 0:
                return -1
    return 0


def all_units():
    units = []
    for deck in DECKS:
        for c in json.load(open(os.path.join(ROOT, 'data', 'decks', f'{deck}.json')))['cards']:
            if c['category'] == '유닛':
                (a, d, h), total, note = stats_for(deck, c)
                units.append(dict(deck=deck, card=c, stat=(a, d, h, shatter_for(c, h) if deck == 'glass' else None),
                                  total=total, note=note))
    return units


def test(units, rules=RULES, trials=60, seed=7):
    """코스트 차이 1 이내의 다른 세력끼리, 공격·방어를 번갈아 맞대결. (무승부율, {세력: {구간: 승률}}, 먼저 친 쪽 승률)."""
    rnd = random.Random(seed)
    brackets = {'저': (1, 2), '중': (3, 6), '고': (7, 8), '전체': (1, 8)}
    tot = draws = first = decided = 0
    wins = {}
    for x in units:
        for y in units:
            if x['deck'] == y['deck'] or abs(x['card']['cost'] - y['card']['cost']) > 1:
                continue
            for _ in range(trials):
                for att, dfd in ((x, y), (y, x)):
                    r = duel(att['stat'], dfd['stat'], rnd, rules)
                    tot += 1
                    if r == 0:
                        draws += 1
                        continue
                    decided += 1
                    first += r == 1
                    won = (r == 1) == (att is x)
                    for b, (lo, hi) in brackets.items():
                        if lo <= x['card']['cost'] <= hi:
                            w, l = wins.get((x['deck'], b), (0, 0))
                            wins[(x['deck'], b)] = (w + won, l + (not won))
    rate = {d: {b: wins[(d, b)][0] / max(1, sum(wins[(d, b)])) for b in brackets} for d in DECKS}
    return draws / tot, rate, first / max(1, decided)


def main():
    units = all_units()
    if '--write' in sys.argv:
        for deck in DECKS:
            path = os.path.join(ROOT, 'data', 'decks', f'{deck}.json')
            d = json.load(open(path))
            for c in d['cards']:
                u = next((u for u in units if u['card']['id'] == c['id'] and u['deck'] == deck), None)
                if u:
                    c['atk'], c['def'], c['hp'] = u['stat'][:3]
                    if deck == 'glass':
                        if u['stat'][3]:
                            c['shatter'] = u['stat'][3]
                        else:
                            c.pop('shatter', None)
            json.dump(d, open(path, 'w'), ensure_ascii=False, indent=1)
    cur = None
    for u in units:
        if u['deck'] != cur:
            cur = u['deck']
            print(f'\n== {cur}')
        a, d, h, s = u['stat']
        c = u['card']
        print(f"  {c['cost']} {c['name']:12s} 공{a:>2} 방{d:>2} 체{h:>2}{f' 깨짐{s}' if s else '':7s} 합{u['total']:>3} (기준 {base_sum(c['cost'])})  {u['note']}")
    for rules in (RULES,):
        dr, rate, first = test(units, rules)
        print(f'\n아무도 안 쓰러짐 {dr:.0%}, 결판 난 판에서 공격 측 승률 {first:.0%}')
        for d in DECKS:
            print(f'  {d:8s} ' + '  '.join(f'{b} {v:.0%}' for b, v in rate[d].items()))


if __name__ == '__main__':
    main()
