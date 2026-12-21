# #627 신규 후보 1 — 찻잎 저울(가칭 Tea Steep, 2축 잔향 + 1회용 찻잎 쟁반 13종 중 8종 배분형) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/tea_steep_refsim.py [--unlimited]
#   기본(v13): 13가지 1회용 붓기 중 8라운드 배분(중복 사용 금지)
#   --unlimited(v12 비교): 9가지 붓기 무제한 반복 허용(적대적 net_safe·sign_net_safe 붕괴 재현용)
# 규칙 v13(3줄):
#  1) 8라운드 동안 쟁반에 놓인 13가지 찻잎 붓기(각 1회 한정 사용) 중 매 라운드 1가지를 골라 향기(A)·맑기(B)를 목표 구간(±1)에 맞춘다.
#  2) 각 붓기는 즉시 변화(da, db) 뒤 1박자 뒤 잔향(ea, eb)이 작용하며(8R 마지막 우림 포함), 3~8라운드는 경로 의존 미세 바람이 분다.
#  3) 어느 라운드든 즉시·우림 값이 안전선(|A|≤7, |B|≤7)을 넘지 않고, 8R 마지막 우림 뒤 향기·맑기 모두 목표 ±1 안에 들면 성공.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, h32  # noqa: E402
from refsim_gate import format_report, run_gate  # noqa: E402

ROUNDS = 8
SAFE_LIMIT = 7
TOL = 1
UNLIMITED = '--unlimited' in sys.argv

# v13 13가지 1회용 붓기: (이름, 즉시 da, 즉시 db, 우림 잔향 ea, 우림 잔향 eb)
POURS_V13 = [
    ('맑은 숨 고르기',  0, +2,  0, -2),  # 0: net ( 0,  0) — 첫 칸 완충
    ('진한 햇잎',      +5, -3, -2, +3),  # 1: net (+3,  0) — 초반용 대폭
    ('깊은 헹굼',      -5, +3, +2, -3),  # 2: net (-3,  0) — 초반용 대폭
    ('강한 덖음',      -3, +5, +3, -2),  # 3: net ( 0, +3) — 초반용 대폭
    ('찬 이슬',        +3, -5, -3, +2),  # 4: net ( 0, -3) — 초반용 대폭
    ('꽃잎 우리기',    +4, +4, -2, -2),  # 5: net (+2, +2)
    ('줄기 거르기',    -4, -4, +2, +2),  # 6: net (-2, -2)
    ('솔잎 한 방울',   -1, +2, +2, -3),  # 7: net (+1, -1) — 가장자리 안전 미세
    ('연꽃잎 얹기',    +1, -2, -2, +3),  # 8: net (-1, +1) — 가장자리 안전 미세
    ('이슬 뜸들이기',  -2, -2, +3, +3),  # 9: net (+1, +1) — 가장자리 안전(물러나며 오름)
    ('그늘 식히기',    +2, +2, -3, -3),  # 10: net (-1, -1) — 가장자리 안전(물러나며 내림)
    ('은빛 찻잎',      -2, +1, +3, -1),  # 11: net (+1,  0) — 가장자리 안전
    ('밤이슬 붓기',    +2, -1, -3, +1),  # 12: net (-1,  0) — 가장자리 안전
]
# v12 비교용 9가지 무제한 붓기
POURS_V12 = [
    ('맑은 숨 고르기',  0, +2,  0, -2),
    ('햇잎 띄움',      +4, -2, -2, +2),
    ('이슬 헹굼',      -4, +2, +2, -2),
    ('깊은 덖음',      -2, +4, +2, -2),
    ('그늘 식힘',      +2, -4, -2, +2),
    ('꽃잎 우리기',    +3, +3, -2, -2),
    ('줄기 거르기',    -3, -3, +2, +2),
    ('솔잎 한 방울',   -1, +2, +2, -3),
    ('연꽃잎 얹기',    +1, -2, -2, +3),
]
POURS = POURS_V12 if UNLIMITED else POURS_V13
N_POURS = len(POURS)


def daily_target(day):
    rng = Rng(h32('tea-target-v13', day))
    while True:
        ta = (rng.next() % 13) - 6  # -6..+6
        tb = (rng.next() % 13) - 6
        if min(abs(ta), abs(tb)) >= 4 and abs(ta) + abs(tb) >= 10:
            return ta, tb


def round_wind(day, r, hist):
    rng_base = Rng(h32('tea-wind-base-v13', day, r))
    wa = (rng_base.next() % 3) - 1
    wb = (rng_base.next() % 3) - 1
    if r >= 2:
        rng_dep = Rng(h32('tea-wind-dep-v13', day, r, tuple(hist)))
        if rng_dep.next() % 3 == 0:
            wa += 1 if (rng_dep.next() % 2 == 0) else -1
        if rng_dep.next() % 3 == 0:
            wb += 1 if (rng_dep.next() % 2 == 0) else -1
    return max(-2, min(2, wa)), max(-2, min(2, wb))


def step_state(a, b, pa, pb, pour_idx, wa, wb):
    _, da, db, ea, eb = POURS[pour_idx]
    na = a + pa + da + wa
    nb = b + pb + db + wb
    alive = (abs(na) <= SAFE_LIMIT) and (abs(nb) <= SAFE_LIMIT)
    return na, nb, ea, eb, alive


def final_score(alive, rounds_survived, fa, fb, ta, tb):
    err = abs(fa - ta) + abs(fb - tb)
    won = alive and (abs(fa - ta) <= TOL) and (abs(fb - tb) <= TOL)
    return (1000 if won else 0) + rounds_survived * 30 - err * 10


def play(day, policy, seed='a', known=None):
    ta, tb = daily_target(day)
    a, b = 0, 0
    pa, pb = 0, 0
    hist = []
    used = set()
    rng = Rng(h32('tea-me-v13', day, seed))
    secs = 4.0
    alive = True
    survived = 0

    for r in range(ROUNDS):
        wa, wb = round_wind(day, r, hist)
        legal = list(range(N_POURS)) if UNLIMITED else [i for i in range(N_POURS) if i not in used]
        # Medium 1 수정: policy() 호출 후에만 known 기록
        pick, think = policy(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known)
        if pick not in legal:
            pick = legal[0]
        if known is not None:
            known[tuple(hist)] = (wa, wb)
        if not UNLIMITED:
            used.add(pick)
        a, b, pa, pb, alive = step_state(a, b, pa, pb, pick, wa, wb)
        hist.append(pick)
        secs += think + 1.4
        if not alive:
            break
        survived += 1

    fa, fb = a + pa, b + pb
    if alive and (abs(fa) > SAFE_LIMIT or abs(fb) > SAFE_LIMIT):
        alive = False
    won = alive and (abs(fa - ta) <= TOL) and (abs(fb - tb) <= TOL)
    sc = final_score(alive, survived, fa, fb, ta, tb)
    return won, sc, tuple(hist), secs


def eval_pour_2step(r, a, b, pa, pb, ta, tb, wa, wb, legal, i):
    na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
    if not alive:
        return -10000 - (abs(na) + abs(nb)) * 50
    fa, fb = na + ea, nb + eb
    if abs(fa) > SAFE_LIMIT or abs(fb) > SAFE_LIMIT:
        return -8000 - (abs(fa) + abs(fb)) * 40
    if r == ROUNDS - 1:
        in_box = (abs(fa - ta) <= TOL) and (abs(fb - tb) <= TOL)
        return (700 if in_box else 0) - (abs(fa - ta) + abs(fb - tb)) * 30 - max(abs(fa - ta), abs(fb - tb)) * 12

    # 2수 앞 탐색: 남은 카드로 다음 턴 안전하게 목표에 더 가까워질 수 있는지(초반엔 대폭 카드 소모 유리)
    rem = [j for j in legal if j != i]
    best_nxt = -10**9
    for j in rem:
        na2, nb2, ea2, eb2, al2 = step_state(na, nb, ea, eb, j, 0, 0)
        if not al2:
            continue
        fa2, fb2 = na2 + ea2, nb2 + eb2
        if abs(fa2) > SAFE_LIMIT or abs(fb2) > SAFE_LIMIT:
            continue
        d2 = abs(fa2 - ta) + abs(fb2 - tb)
        in2 = (abs(fa2 - ta) <= TOL) and (abs(fb2 - tb) <= TOL)
        v2 = (220 if (r == ROUNDS - 2 and in2) else 0) - d2 * 18 - max(abs(fa2 - ta), abs(fb2 - tb)) * 7
        if v2 > best_nxt:
            best_nxt = v2
    if best_nxt == -10**9:
        return -6000
    # 후반부용 미세 카드 보존 가중(초반에 큰 폭 카드를 먼저 털고, 후반에 안전한 카드를 남김)
    spike = max(abs(POURS[i][1]), abs(POURS[i][2]))
    early_bonus = spike * (ROUNDS - 1 - r) * 3
    dist = abs(fa - ta) + abs(fb - tb)
    return best_nxt - dist * 8 + early_bonus


def make_human(noise=0.25):
    def pol(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
        vals = {i: eval_pour_2step(r, a, b, pa, pb, ta, tb, wa, wb, legal, i) for i in legal}
        order = sorted(legal, key=lambda i: (-vals[i], i))
        pick = order[0] if (rng.rand() < (1.0 - noise) or len(order) == 1) else order[1]
        close = sum(1 for i in legal if vals[i] >= vals[order[0]] - 25)
        return pick, 2.0 + 0.5 * close + 0.8 * rng.rand()
    return pol


human = make_human(0.25)
obs_upper = make_human(0.0)


def make_table(noise=0.25):
    base_human = make_human(noise)

    def pol(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known):
        key = tuple(hist)
        if known and key in known:
            best_i = None
            best_v = -10**9
            for i in legal:
                na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
                if not alive:
                    continue
                nxt_key = key + (i,)
                if r + 1 < ROUNDS and nxt_key in known:
                    nwa, nwb = known[nxt_key]
                    rem = [j for j in legal if j != i]
                    v = max(eval_pour_2step(r + 1, na, nb, ea, eb, ta, tb, nwa, nwb, rem, j) for j in rem)
                else:
                    v = eval_pour_2step(r, a, b, pa, pb, ta, tb, wa, wb, legal, i)
                if v > best_v:
                    best_v = v
                    best_i = i
            if best_i is not None:
                return best_i, 1.5
        return base_human(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known)

    return pol


table_bot = make_table(0.25)


# ---- 사전 등록 퇴화 봇 (감사 제시 적대적 봇 전부 포함: alive 포함 net_safe · sign_net_safe · big_first_net_safe) ----
def bot_fixed(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    if UNLIMITED:
        return (5 if r % 2 == 0 else 6), 0.5
    # 고정 순서: 0, 7, 8, 9, 10, 11, 12, 5 순(미사용 중 첫 번째)
    pref = (0, 7, 8, 9, 10, 11, 12, 5, 6, 1, 2, 3, 4)
    for i in pref:
        if i in legal:
            return i, 0.5
    return legal[0], 0.5


def bot_random(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    return legal[rng.next() % len(legal)], 0.5


def bot_first(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    return legal[0], 0.5


def bot_aroma_greedy(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    def key(i):
        na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        fa, fb = na + ea, nb + eb
        safe = alive and abs(fa) <= SAFE_LIMIT and abs(fb) <= SAFE_LIMIT
        return (0 if safe else 1, abs(fa - ta), i)
    return min(legal, key=key), 0.5


def bot_clarity_focus(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    def key(i):
        na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        fa, fb = na + ea, nb + eb
        safe = alive and abs(fa) <= SAFE_LIMIT and abs(fb) <= SAFE_LIMIT
        return (0 if safe else 1, abs(fb - tb), i)
    return min(legal, key=key), 0.5


def bot_zero_noise_immediate(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    def key(i):
        na, nb, _ea, _eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        return (0 if alive else 1, abs(na - ta) + abs(nb - tb), i)
    return min(legal, key=key), 0.5


def bot_zero_noise_major_axis(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    cur_a, cur_b = a + pa + wa, b + pb + wb
    ea_err, eb_err = ta - cur_a, tb - cur_b

    def key(i):
        na, nb, _ea, _eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        if abs(ea_err) >= abs(eb_err):
            return (0 if alive else 1, abs(na - ta), abs(nb - tb), i)
        return (0 if alive else 1, abs(nb - tb), abs(na - ta), i)

    return min(legal, key=key), 0.5


def bot_zero_noise_net_safe(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    """감사 제시 잡음 0 규칙 C(alive 복원 순변화 탐욕): 즉시·우림 안전선 준수 + 순변화 맨해튼 거리 최소."""
    def key(i):
        na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        fa, fb = na + ea, nb + eb
        safe = alive and abs(fa) <= SAFE_LIMIT and abs(fb) <= SAFE_LIMIT
        return (0 if safe else 1, abs(fa - ta) + abs(fb - tb), i)
    return min(legal, key=key), 0.5


def bot_zero_noise_sign_net_safe(day, r, a, b, pa, pb, ta, tb, wa, wb, legal, hist, rng, known=None):
    """감사 제시 잡음 0 규칙 D(sign_net_safe): 거리 계산 없이 현재 오차 부호와 같은 순변화 방향 선택(안전선 준수)."""
    cur_a, cur_b = a + pa + wa, b + pb + wb
    sa = 1 if ta > cur_a else (-1 if ta < cur_a else 0)
    sb = 1 if tb > cur_b else (-1 if tb < cur_b else 0)

    def key(i):
        na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        fa, fb = na + ea, nb + eb
        safe = alive and abs(fa) <= SAFE_LIMIT and abs(fb) <= SAFE_LIMIT
        net_a = POURS[i][1] + ea
        net_b = POURS[i][2] + eb
        match = (1 if (sa != 0 and net_a * sa > 0) or (sa == 0 and net_a == 0) else 0) + \
                (1 if (sb != 0 and net_b * sb > 0) or (sb == 0 and net_b == 0) else 0)
        return (0 if safe else 1, -match, i)

    return min(legal, key=key), 0.5


DEGEN_BOTS = [
    ('고정(안전순서)', bot_fixed),
    ('무작위', bot_random),
    ('첫 칸(앞 붓기)', bot_first),
    ('한 특징 탐욕(향기만)', bot_aroma_greedy),
    ('집중(맑기만)', bot_clarity_focus),
    ('잡음0 규칙A(즉시오차)', bot_zero_noise_immediate),
    ('잡음0 규칙B(큰축우선)', bot_zero_noise_major_axis),
    ('잡음0 규칙C(net_safe)', bot_zero_noise_net_safe),
    ('잡음0 규칙D(sign_net_safe)', bot_zero_noise_sign_net_safe),
]


def run_candidate(days=None):
    return run_gate(
        name='찻잎 저울(Tea Steep v12-무제한)' if UNLIMITED else '찻잎 저울(Tea Steep v13-1회용쟁반)',
        seed_type='dependent',
        play_fn=play,
        human_fn=human,
        obs_fn=obs_upper,
        table_fn=table_bot,
        degen_bots=DEGEN_BOTS,
        human_noise_factory=make_human,
        table_noise_factory=make_table,
        days=days,
    )


if __name__ == '__main__':
    print(format_report(run_candidate()))
