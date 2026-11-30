#!/usr/bin/env python3
"""유닛 능력치(공·방·체) 가안을 원칙에서 계산해 덱 데이터에 적는다.

원칙 (만든 사람, 2026-11-30)
1. 공·방·체 세 값의 평균 = 코스트 1에서 3, 코스트가 1 오를 때마다 +2 (합계 = 3 × (2 × 코스트 + 1)). 기준일 뿐 예외가 있다.
2. 덱마다 경향: 유리는 공격, 강철은 방어, 실리콘은 체력이 높다. 플라스틱은 가장 약하지만 판을 많이 차지할수록 연계 보너스.
3. 코스트 구간: 플라스틱은 저(1~2)가 강하고 고(7~8)가 약하다. 실리콘은 저가 약하고 고가 강하다.
4. 강철은 특수 카드(장비)가 강하고, 유리는 전략 카드가 강하다.

계산: 합계 = 기준 합계 × 세력 곡선 배율 × 카드 배율, 그 합계를 카드의 공·방·체 비율로 나눈다.
실리콘 곡선에는 '체력 보정'이 들어 있다: 피해 = 공격 − 방어 공식에서는 체력 1점이 공격·방어 1점보다 가볍기 때문
(시험: 같은 합계면 체력 위주 유닛이 진다. 아래 duel_check 참고).

사용: python3 scripts/stats.py          표를 보여 준다
      python3 scripts/stats.py --write  덱 데이터(data/decks/*.json)에 atk/def/hp를 적는다
"""
import json
import os
import random
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def base_sum(cost):
    return 3 * (2 * cost + 1)


# 세력 곡선 배율 (코스트 → 배율)
CURVE = {
    'glass': {c: 1.0 for c in range(1, 9)},
    'steel': {c: 0.95 for c in range(1, 9)},  # 맨몸은 조금 약하고, 장비(특수 카드)로 강해진다
    'silicon': {1: 0.85, 2: 0.85, 3: 1.05, 4: 1.05, 5: 1.05, 6: 1.15, 7: 1.25, 8: 1.25},
    'plastic': {1: 1.2, 2: 1.2, 3: 0.95, 4: 0.95, 5: 0.95, 6: 0.85, 7: 0.75, 8: 0.75},
}

# 세력 기본 비율 (공, 방, 체)
SHAPE = {
    'glass': (0.46, 0.22, 0.32),
    'steel': (0.30, 0.42, 0.28),
    'silicon': (0.30, 0.22, 0.48),
    'plastic': (0.36, 0.28, 0.36),
}

# 카드별 예외: (비율 또는 None, 카드 배율, 메모)
CARD = {
    # 유리: 공격 위주. 대신 '깨짐'으로 큰 일격에 약하다
    'lens_archer': ((0.50, 0.18, 0.32), 1.0, '선제 궁수라 공격을 더 몰았다'),
    'mirror_shieldbearer': ((0.30, 0.40, 0.30), 1.0, '예외: 유리인데 방어 위주 (반사 방패)'),
    'prism_priest': ((0.36, 0.26, 0.38), 1.0, '회복 사제라 공격을 덜었다'),
    'chandelier_warden': ((0.32, 0.34, 0.34), 1.0, '수호자라 고르게'),
    'glass_tower_giant': ((0.48, 0.20, 0.32), 1.15, '매우 강하지만 깨짐 조건이 낮다 (배율로 강함, 깨짐으로 대가)'),
    'prism_dragon': ((0.48, 0.20, 0.32), 1.0, '다음 유닛까지 함께 친다'),
    # 강철: 방어 위주. 맨몸은 조금 약하다
    'steel_hound': ((0.42, 0.30, 0.28), 1.0, '예외: 강철인데 공격 위주 (돌격 짐승)'),
    'girder_shieldbearer': ((0.24, 0.50, 0.26), 1.0, '방패병이라 방어를 더 몰았다'),
    'crane_giant': ((0.30, 0.34, 0.36), 1.0, '거인이라 체력을 더했다'),
    'bridge_guardian': ((0.24, 0.46, 0.30), 1.0, '수호자'),
    'locomotive_cavalry': ((0.46, 0.28, 0.26), 1.0, '예외: 강철인데 공격 위주 (연승 돌격)'),
    'steel_titan': ((0.34, 0.38, 0.28), 0.9, '장비 하나마다 +1/+1로 자라므로 맨몸은 낮게'),
    # 실리콘: 체력 위주. 저코스트 약함, 고코스트 강함
    'chip_bug': ((0.30, 0.18, 0.52), 1.0, '정찰 벌레'),
    'circuit_hound': ((0.42, 0.20, 0.38), 1.0, '예외: 실리콘인데 공격 위주'),
    'drone_scout': ((0.32, 0.16, 0.52), 1.0, '정찰병이라 방어가 얇다'),
    'server_sentinel': ((0.22, 0.30, 0.48), 1.0, '전략이 열릴 때마다 방어가 자란다'),
    'compute_giant': ((0.28, 0.20, 0.52), 1.0, '체력 거인'),
    'multicore_hydra': ((0.26, 0.20, 0.54), 1.0, '공격은 머리 하나당 값 (한 합에 세 번)'),
    # 플라스틱: 고르게, 가장 약하다. 저코스트 강함, 고코스트 약함
    'pet_bottle_archer': ((0.42, 0.22, 0.36), 1.0, '결투 시작 1 피해'),
    'balloon_giant': ((0.20, 0.14, 0.66), 1.0, '예외: 체력이 매우 크지만 관통에 바로 터진다'),
    'landfill_giant': ((0.30, 0.30, 0.40), 1.0, '잔해 하나마다 공격 +1로 자란다'),
    'polymer_chimera': (None, 1.0, '쓰러지면 2코스트 둘로 갈라진다'),
    'plastic_leviathan': ((0.34, 0.24, 0.42), 1.0, '잔해를 삼켜 체력이 자란다'),
}

DECKS = ['glass', 'steel', 'silicon', 'plastic']

# 유리의 대가 '깨짐': 한 번에 이 값 이상 맞으면 남은 체력과 상관없이 깨진다. 기준 = 체력의 절반.
# 유리탑 거인은 '깨짐 조건이 낮다'라서 체력의 1/3. 성기사는 마침 효과 문구의 '4 이상'과 같다.
SHATTER = {'glass_tower_giant': 0.34}


def shatter_for(card, hp):
    return max(2, round(hp * SHATTER.get(card['id'], 0.5)))


def stats_for(deck, card):
    cost = card['cost']
    shape, mult, note = CARD.get(card['id'], (None, 1.0, ''))
    shape = shape or SHAPE[deck]
    total = round(base_sum(cost) * CURVE[deck][cost] * mult)
    raw = [total * s for s in shape]
    vals = [max(1, round(v)) for v in raw]
    diff = total - sum(vals)
    vals[max(range(3), key=lambda i: shape[i])] += diff  # 반올림 오차는 가장 큰 값에서 맞춘다
    return vals, total, note


def duel(a, b, rounds=99):
    """피해 = 공격 − 방어(최소 1), 동시 타격. 반환: 1 a 승, -1 b 승, 0 무승부.
    지금 엔진은 최대 3합이지만, 이 스탯 크기에서는 무승부가 44%라 끝장 결투(rounds=99)를 제안한다."""
    ha, hb = a[2], b[2]
    for _ in range(rounds):
        hb -= max(1, a[0] - b[1])
        ha -= max(1, b[0] - a[1])
        if ha <= 0 or hb <= 0:
            return 0 if ha <= 0 and hb <= 0 else (1 if hb <= 0 else -1)
    return 0


def duel_check():
    """같은 합계(27, 코스트 4)에서 공·방·체 몰기의 가치 비교."""
    shapes = {'공격 위주': (12, 6, 9), '방어 위주': (8, 12, 7), '체력 위주': (8, 6, 13), '고르게': (9, 9, 9)}
    print('\n같은 합계 27(코스트 4)끼리 맞대결 (행이 이기면 +, 지면 −, 무승부 0)')
    names = list(shapes)
    print('            ' + ''.join(f'{n:>8}' for n in names))
    for n in names:
        print(f'{n:>10}  ' + ''.join(f'{duel(shapes[n], shapes[m]):>8}' for m in names))


def main():
    write = '--write' in sys.argv
    table = []
    for deck in DECKS:
        path = os.path.join(ROOT, 'data', 'decks', f'{deck}.json')
        d = json.load(open(path))
        for c in d['cards']:
            if c['category'] != '유닛':
                continue
            (a, df, h), total, note = stats_for(deck, c)
            c['atk'], c['def'], c['hp'] = a, df, h
            if deck == 'glass':
                c['shatter'] = shatter_for(c, h)
            table.append((deck, c['cost'], c['name'], a, df, h, total, base_sum(c['cost']), note))
        if write:
            json.dump(d, open(path, 'w'), ensure_ascii=False, indent=1)
    cur = None
    for deck, cost, name, a, df, h, total, base, note in table:
        if deck != cur:
            print(f'\n== {deck}')
            cur = deck
        print(f'  {cost} {name:12s} 공{a:>3} 방{df:>3} 체{h:>3}  합{total:>3} (기준 {base:>2}, 평균 {total / 3:4.1f})  {note}')
    duel_check()
    # 같은 코스트 세력 맞대결 (기본 비율만, 효과·동전 없음)
    print('\n같은 코스트 세력 맞대결 (효과·동전 없이 맨몸, 행 기준 승/패/무)')
    for cost in (1, 2, 4, 6, 8):
        row = {}
        for deck in DECKS:
            card = {'id': '', 'cost': cost}
            row[deck] = stats_for(deck, card)[0]
        res = []
        for x in DECKS:
            for y in DECKS:
                if x < y:
                    r = duel(row[x], row[y])
                    res.append(f'{x[:2]}vs{y[:2]}:{"승" if r > 0 else "패" if r < 0 else "무"}')
        print(f'  코스트 {cost}: ' + '  '.join(f'{k}={v}' for k, v in row.items()) + '  |  ' + ' '.join(res))


if __name__ == '__main__':
    main()
