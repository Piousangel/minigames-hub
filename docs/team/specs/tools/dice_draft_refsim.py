# #583 후보 2 — 세 주사위 나눠 갖기(가칭 Pip Draft, 트리플 다이스형) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/dice_draft_refsim.py   (364일, 로컬 수 초)
# yahtzee(5개 굴려 묶고 13칸 채우기)와 다른 루프를 노린 규칙 v0(측정용 가정):
#  나 vs 정원 친구 1명, 6라운드. 라운드마다 주사위 3개가 굴러 나온다. 먼저 고르는 쪽은 라운드마다 번갈아(1라운드 나).
#  먼저 1개, 다음 1개를 가져가고 남은 1개는 연못(버림). 끝 점수 = 가진 주사위 합 + 같은 눈 한 쌍마다 +6.
#  판 성공 = 점수가 친구보다 높음(같으면 패). 친구 성격은 날짜 시드(큰 눈 / 짝 맞추기 / 훼방)로 정해지고 화면에 보인다.
#  굴림 = hash(날짜, 라운드, 지금까지 고른 기록) → 같은 입력이면 같은 판, 다르게 고르면 다음 굴림이 바뀐다.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import day_keys, h32, Rng, digest, pct, median

ROUNDS = 6
PAIR = 6
PERS = ['high', 'matcher', 'spoiler']


def score(dice):
    c = [0] * 7
    for d in dice:
        c[d] += 1
    return sum(dice) + PAIR * sum(x // 2 for x in c)


def gain(hand, d):
    return score(hand + [d]) - score(hand)


def roll(day, r, hist):
    rng = Rng(h32('pip', day, r, tuple(hist)))
    return [rng.next() % 6 + 1 for _ in range(3)]


def friend_pick(p, dice, mine, theirs):
    if p == 'high':
        return max(range(len(dice)), key=lambda i: (dice[i], -i))
    if p == 'matcher':
        return max(range(len(dice)), key=lambda i: (gain(theirs, dice[i]), dice[i], -i))
    if p == 'spoiler':  # 내게 짝이 되는 주사위를 먼저 뺏고, 없으면 자기 이득
        return max(range(len(dice)), key=lambda i: (gain(mine, dice[i]) - dice[i] >= PAIR, gain(theirs, dice[i]), -i))
    raise ValueError(p)


def play(day, policy, seed='a', known=None):
    p = PERS[h32('pip-pers', day) % 3]
    mine, theirs, hist = [], [], []
    rng = Rng(h32('me', day, seed))
    secs = 4.0
    for r in range(ROUNDS):
        dice = roll(day, r, hist)
        if known is not None:
            known[tuple(hist)] = dice
        if r % 2 == 0:  # 나 먼저
            i, t = policy(day, r, dice, mine, theirs, p, rng, hist, known)
            mine.append(dice[i])
            rest = [d for k, d in enumerate(dice) if k != i]
            j = friend_pick(p, rest, mine, theirs)
            theirs.append(rest[j])
            hist.append((i, j))
        else:
            j = friend_pick(p, dice, mine, theirs)
            theirs.append(dice[j])
            rest = [d for k, d in enumerate(dice) if k != j]
            i, t = policy(day, r, rest, mine, theirs, p, rng, hist, known)
            mine.append(rest[i])
            hist.append((j, i))
        secs += 1.5 + t + 1.2  # 굴림 + 내 판단 + 친구 고르기 연출
    return score(mine) > score(theirs), score(mine) - score(theirs), hist, secs


def human(day, r, dice, mine, theirs, p, rng, hist=None, known=None):
    # 내 이득 + 친구에게 남기는 최선 이득의 0.7배를 빼는 한 수 앞(남은 주사위가 2개 이상일 때)
    def val(i):
        rest = [d for k, d in enumerate(dice) if k != i]
        deny = max((gain(theirs, d) for d in rest), default=0) if len(dice) == 3 else 0
        return gain(mine, dice[i]) - .7 * deny
    order = sorted(range(len(dice)), key=lambda i: -val(i))
    x = rng.rand()
    pick = order[0] if x < .75 or len(order) == 1 else order[1]
    close = sum(1 for i in range(len(dice)) if val(i) >= val(order[0]) - 1)
    return pick, 1.5 + 1.0 * close + 1.0 * rng.rand()


def biggest(day, r, dice, *a):
    return max(range(len(dice)), key=lambda i: dice[i]), .5


def smallest(day, r, dice, *a):
    return min(range(len(dice)), key=lambda i: dice[i]), .5


def first(day, r, dice, *a):
    return 0, .3


def rand(day, r, dice, mine, theirs, p, rng, *a):
    return rng.next() % len(dice), .3


def pair_chase(day, r, dice, mine, theirs, *a):
    return max(range(len(dice)), key=lambda i: (gain(mine, dice[i]), dice[i])), .5


def deny_only(day, r, dice, mine, theirs, *a):
    """한 친구 집중(훼방만): 친구 이득이 가장 큰 주사위만 뺏는다."""
    return max(range(len(dice)), key=lambda i: (gain(theirs, dice[i]), dice[i])), .5


def replay(day, hist1, last_alt=None):
    """1회차 선택(hist1)을 그대로 되풀이. last_alt면 마지막 라운드(친구 먼저)의 내 선택만 바꾼다 — 굴림·친구 수가 다 알려진 유일한 갈림."""
    p = PERS[h32('pip-pers', day) % 3]
    mine, theirs, hist = [], [], []
    for r in range(ROUNDS):
        dice = roll(day, r, hist)
        a, b = hist1[r]
        if r % 2 == 0:
            mine.append(dice[a])
            rest = [d for k, d in enumerate(dice) if k != a]
            theirs.append(rest[b])
            hist.append((a, b))
        else:
            theirs.append(dice[a])
            rest = [d for k, d in enumerate(dice) if k != a]
            bb = last_alt if (r == ROUNDS - 1 and last_alt is not None) else b
            mine.append(rest[bb])
            hist.append((a, bb))
    return score(mine) > score(theirs)


def run_all():
    days = day_keys()
    res, det, det2, times = {}, [], [], []
    for name, pol in [('사람형', human), ('큰 눈만', biggest), ('작은 눈만', smallest), ('첫 칸만', first),
                      ('무작위', rand), ('짝만 쫓기', pair_chase), ('훼방만(친구 집중)', deny_only)]:
        ok = 0
        for d in days:
            s, diff, hist, secs = play(d, pol)
            ok += s
            if name == '사람형':
                det.append((d, s, diff, hist))
                times.append(secs)
        res[name] = ok / len(days)
    for d in days:
        s, diff, hist, _ = play(d, human)
        det2.append((d, s, diff, hist))
    # 정답표 2회차: 1회차가 이겼으면 같은 선택 되풀이(같은 굴림 → 같은 결과), 졌으면 아는 갈림(마지막 선택) → 아니면 새 판
    t2 = 0
    for d in days:
        known = {}
        s1, _, hist1, _ = play(d, human, 'a', known)
        if s1:
            t2 += 1
            continue
        # 정답표로 확실히 아는 갈림: 마지막 라운드 내 선택 바꾸기(굴림·친구 수가 모두 같다)
        if replay(d, hist1, 1 - hist1[-1][1]):
            t2 += 1
            continue
        s2, *_ = play(d, human, 'b')  # 그 밖은 기억이 안 통한다(다르게 고르면 다음 굴림이 바뀜) → 새로 한 판
        t2 += s2
    res['정답표 2회차'] = t2 / len(days)
    return res, digest(det), digest(det2), times


if __name__ == '__main__':
    res, h1, h2, times = run_all()
    base = res['사람형']
    print(f'결정성: run1 {h1} · run2 {h2} → {"같음" if h1 == h2 else "다름(실패)"}')
    for k, v in res.items():
        print(f'{k:>16}: 친구에게 이김 {pct(v)}')
    degen = {k: v for k, v in res.items() if k not in ('사람형', '정답표 2회차')}
    worst = max(degen, key=degen.get)
    print(f'퇴화 최대: {worst} {pct(degen[worst])} (≤20% {"통과" if degen[worst] <= .20 else "실패"})')
    g = res['정답표 2회차'] / base
    print(f'재시도 이득: 정답표 2회차 ÷ 사람형 첫 판 = {g:.2f}배 (≤1.3 {"통과" if g <= 1.3 else "실패"})')
    m = median(times)
    print(f'사람형 한 판 중앙 {m:.1f}초(모형: 첫 화면 4 + 라운드×(굴림 1.5 + 판단 1.5+1.0×근접+0~1 + 친구 1.2)) (30~60 {"통과" if 30 <= m <= 60 else "실패"})')
