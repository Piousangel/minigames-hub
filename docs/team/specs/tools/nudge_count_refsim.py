# #583 후보 1 — 눈치 숫자(가칭 Nudge Count, 최저 유일 숫자형) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/nudge_count_refsim.py [--v1]   (364일 × 봇 전부, 로컬 약 20초)
# --v1 = 손잡이 1개 변형: 직전 라운드에 낸 숫자는 다시 못 낸다(나·친구 모두).
# 규칙 v0(측정용 가정): 나 + 정원 친구 4명, 5라운드. 라운드마다 1~9 중 하나를 동시에 고른다.
# '혼자 고른 가장 낮은 숫자'를 낸 쪽이 그 라운드 도토리 1개. 없으면 아무도 못 받는다.
# 판 성공 = 도토리 수 단독 1위. 친구 성격 4개는 날짜 시드로 정해지고 화면에 단서로 보인다(사람형 봇이 아는 정보).
# 친구의 실제 수 = 성격 분포에서 hash(날짜, 라운드, 친구, 지금까지의 모든 수)로 뽑는다 → 같은 입력이면 같은 판(결정적),
# 내가 다른 수를 내면 다음 라운드 친구 수가 다시 뽑힌다(정답표가 경로 밖에선 안 통함).
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import day_keys, h32, Rng, digest, pct, median

N = 9
ROUNDS = 5
FRIENDS = 4
PERS = ['bold', 'timid', 'wild', 'copycat', 'climber', 'shadow']
NO_REPEAT = '--v1' in sys.argv  # v1: 직전 라운드에 낸 숫자는 다시 못 낸다(모두)


def norm(w):
    s = sum(w)
    return [x / s for x in w]


def dist(p, r, hist, me_idx):
    w = _dist(p, r, hist, me_idx)
    if NO_REPEAT and hist:
        w = list(w)
        w[hist[-1][me_idx] - 1] = 0
        w = norm(w)
    return w


def _dist(p, r, hist, me_idx):
    """친구 me_idx(1..4)의 r라운드 분포(1..9 → 확률). hist = [(나, 친1..친4), ...]."""
    if p == 'bold':
        return norm([5, 4, 3, 2, 1, .6, .4, .3, .2])
    if p == 'timid':
        return norm([.3, .8, 2, 3, 3, 2.5, 1.5, .8, .4])
    if p == 'wild':
        return norm([1] * N)
    if p == 'copycat':  # 지난 라운드 이긴 숫자를 따라 한다
        if not hist:
            return norm([1, 1, 1, 1, 1, .3, .3, .3, .3])
        w = winner_num(hist[-1])
        if w is None:
            return norm([1] * N)
        base = [.4] * N
        base[w - 1] += 6
        return norm(base)
    if p == 'climber':  # 졌으면 +1, 이겼으면 그대로
        if not hist:
            return norm([.5, 3, 3, 1, .5, .2, .2, .2, .2])
        last = hist[-1][me_idx]
        won = winner_idx(hist[-1]) == me_idx
        tgt = last if won else (last % N) + 1
        base = [.3] * N
        base[tgt - 1] += 6
        return norm(base)
    if p == 'shadow':  # 내(플레이어) 지난 수 −1을 노린다
        if not hist:
            return norm([1, 2, 2, 2, 1, .3, .3, .3, .3])
        t = max(1, hist[-1][0] - 1)
        base = [.4] * N
        base[t - 1] += 5
        base[hist[-1][0] - 1] += 1.5
        return norm(base)
    raise ValueError(p)


def winner_idx(picks):
    cnt = {}
    for v in picks:
        cnt[v] = cnt.get(v, 0) + 1
    for v in range(1, N + 1):
        if cnt.get(v) == 1:
            return picks.index(v)
    return None


def winner_num(picks):
    i = winner_idx(picks)
    return None if i is None else picks[i]


def personalities(day):
    r = Rng(h32('nudge-pers', day))
    return [PERS[r.next() % len(PERS)] for _ in range(FRIENDS)]


def friend_picks(day, r, hist, pers):
    out = []
    for k in range(FRIENDS):
        d = dist(pers[k], r, hist, k + 1)
        rng = Rng(h32('nudge', day, r, k, tuple(hist)))
        out.append(rng.pick_w(d) + 1)
    return out


def win_probs(day, r, hist, pers, samples=240):
    """사람형이 보는 '내가 n을 내면 이길 확률'(성격 분포만 앎, 실제 뽑기는 모름)."""
    ds = [dist(pers[k], r, hist, k + 1) for k in range(FRIENDS)]
    rng = Rng(h32('nudge-mc', day, r, len(hist)))
    win = [0] * (N + 1)
    for _ in range(samples):
        c = [0] * (N + 2)
        for d in ds:
            c[rng.pick_w(d) + 1] += 1
        for n in range(1, N + 1):
            if NO_REPEAT and hist and n == hist[-1][0]:
                continue
            if c[n] == 0 and all(c[v] != 1 for v in range(1, n)):
                win[n] += 1
    return [w / samples for w in win]


def play(day, policy, seed='a', known=None):
    """한 판. policy(day, r, hist, pers, rng, known) → 내 수. 반환 (성공, 내 도토리, 기록 hist, 판단 시간 s)."""
    pers = personalities(day)
    hist = []
    acorns = [0] * (FRIENDS + 1)
    rng = Rng(h32('me', day, seed))
    secs = 4.0  # 첫 화면·친구 소개
    for r in range(ROUNDS):
        mine, think = policy(day, r, hist, pers, rng, known)
        if NO_REPEAT and hist and mine == hist[-1][0]:
            mine = mine + 1 if mine < N else mine - 1
        picks = [mine] + friend_picks(day, r, hist, pers)
        if known is not None:
            known[tuple(hist)] = picks[1:]
        w = winner_idx(picks)
        if w is not None:
            acorns[w] += 1
        hist.append(tuple(picks))
        secs += think + 2.5 + 1.5  # 고르기 + 동시 공개 연출 + 라운드 결과
    best_f = max(acorns[1:])
    return acorns[0] > best_f, acorns[0], hist, secs


# ---- 정책들 ----
def human(day, r, hist, pers, rng, known=None):
    p = win_probs(day, r, hist, pers)
    order = sorted(range(1, N + 1), key=lambda n: -p[n])
    x = rng.rand()
    pick = order[0] if x < .6 else order[1] if x < .85 else (rng.next() % N) + 1
    close = sum(1 for n in range(1, N + 1) if p[n] >= p[order[0]] - .1)
    return pick, 2.0 + 1.2 * close + 1.5 * rng.rand()


def const(v):
    return lambda day, r, hist, pers, rng, known=None: (v, 1.0)


def uniform(day, r, hist, pers, rng, known=None):
    return (rng.next() % N) + 1, 1.0


def ladder(day, r, hist, pers, rng, known=None):
    return r + 1, 1.0


def focus(day, r, hist, pers, rng, known=None):
    """한 친구 집중: 첫 친구 분포의 최빈값 −1만 본다(나머지 무시)."""
    d = dist(pers[0], r, hist, 1)
    mode = max(range(N), key=lambda i: d[i]) + 1
    return max(1, mode - 1), 1.0


def last_winner_minus(day, r, hist, pers, rng, known=None):
    if not hist:
        return 2, 1.0
    w = winner_num(hist[-1])
    return (max(1, w - 1) if w else 1), 1.0


def alt12(day, r, hist, pers, rng, known=None):
    return (1 if r % 2 == 0 else 2), 1.0


def table(day, r, hist, pers, rng, known):
    """정답표 봇: 같은 경로에서 본 친구 수를 기억. 아는 칸이면 이기는 수(경로 유지 우선), 모르면 사람형."""
    key = tuple(hist)
    if key in known:
        fp = known[key]
        winners = [n for n in range(1, N + 1) if winner_idx([n] + fp) == 0
                   and not (NO_REPEAT and hist and n == hist[-1][0])]
        if winners:
            # 다음 칸까지 아는 수(=이미 둔 적 있는 경로)를 먼저
            on_path = [n for n in winners if (key + (tuple([n] + fp),)) in known]
            return (on_path or winners)[0], 1.0
    return human(day, r, hist, pers, rng)


def run_all():
    days = day_keys()
    res = {}
    det = []
    times = []
    for name, pol in [('사람형', human), ('항상 1', const(1)), ('항상 2', const(2)), ('항상 3', const(3)),
                      ('무작위', uniform), ('고정 1-2-3-4-5', ladder), ('한 친구 집중', focus),
                      ('지난 승수−1', last_winner_minus), ('1·2 번갈아', alt12)]:
        ok = 0
        for d in days:
            s, a, hist, secs = play(d, pol)
            ok += s
            if name == '사람형':
                det.append((d, s, a, hist))
                times.append(secs)
        res[name] = ok / len(days)
    # 결정성: 사람형 364판을 다시 돌려 해시 비교
    det2 = []
    for d in days:
        s, a, hist, _ = play(d, human)
        det2.append((d, s, a, hist))
    # 정답표(같은 날 재시도): 1회차 사람형 → 2회차·4회차 table
    # 재시도 이득 정의(#603, D-1210-05 ④) = '같은 날 2판 중 최고(1판 ∨ 2판)' — dice_draft_refsim과 같은 정의.
    # 옛 정의 '2회차 단독'(1회차 성공 여부 무시)은 비교용으로만 함께 낸다.
    t2 = t4 = b2 = b4 = 0
    for d in days:
        known = {}
        s1, *_ = play(d, human, 'a', known)
        s2, *_ = play(d, table, 'b', known)
        t2 += s2
        b2 += s1 or s2
        s3, *_ = play(d, table, 'c', known)
        s4, *_ = play(d, table, 'd', known)
        t4 += s4
        b4 += s1 or s2 or s3 or s4
    res['정답표 2판 최고'] = b2 / len(days)
    res['정답표 4판 최고'] = b4 / len(days)
    res['정답표 2회차'] = t2 / len(days)
    res['정답표 4회차'] = t4 / len(days)
    return res, digest(det), digest(det2), times


if __name__ == '__main__':
    res, h1, h2, times = run_all()
    base = res['사람형']
    print('규칙', 'v1(직전 수 반복 금지)' if NO_REPEAT else 'v0')
    print(f'결정성: run1 {h1} · run2 {h2} → {"같음" if h1 == h2 else "다름(실패)"}')
    for k, v in res.items():
        print(f'{k:>14}: 단독 1위 {pct(v)}')
    degen = {k: v for k, v in res.items() if k not in ('사람형',) and not k.startswith('정답표')}
    worst = max(degen, key=degen.get)
    print(f'퇴화 최대: {worst} {pct(degen[worst])} (≤20% {"통과" if degen[worst] <= .20 else "실패"})')
    g = res['정답표 2판 최고'] / base if base else float('inf')
    print(f'재시도 이득: 정답표 2판 최고(1판 ∨ 2판) ÷ 사람형 첫 판 = {g:.2f}배 (≤1.3 {"통과" if g <= 1.3 else "실패"}) · 4판 최고 {res["정답표 4판 최고"] / base:.2f}배')
    print(f'  (옛 정의 비교용: 2회차 단독 {res["정답표 2회차"] / base:.2f}배 · 4회차 단독 {res["정답표 4회차"] / base:.2f}배)')
    m = median(times)
    print(f'사람형 한 판 중앙 {m:.1f}초(모형: 첫 화면 4 + 라운드×(판단 2+1.2×근접 후보+0~1.5 + 공개 2.5 + 결과 1.5)) (30~60 {"통과" if 30 <= m <= 60 else "실패"})')
