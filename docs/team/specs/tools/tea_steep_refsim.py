# #627 신규 후보 1 — 찻잎 저울(가칭 Tea Steep, 2축 직교 잔향 지연 조율형) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/tea_steep_refsim.py
# 규칙 v11(3줄):
#  1) 8라운드 동안 매 라운드 9가지 붓기(물량×우림결 조합) 중 하나를 골라 찻주전자의 향기(A)·맑기(B)를 목표 구간(±1)에 맞춘다.
#  2) 각 붓기는 즉시 변화(da, db) 뒤 우림 잔향(ea, eb, 크기 2~3)이 한 박자 뒤에 작용하며(8라운드 뒤 마지막 우림 포함, 예고 화살표 표시), 3~8라운드는 경로 의존 미세 바람이 분다.
#  3) 어느 라운드든 즉시·우림 값이 주전자 안전선(|A|≤7, |B|≤7)을 넘지 않고, 8라운드 마지막 우림 뒤 향기·맑기 모두 목표 ±1 안에 들면 성공.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, h32  # noqa: E402
from refsim_gate import format_report, run_gate  # noqa: E402

ROUNDS = 8
SAFE_LIMIT = 7
TOL = 1

# 9가지 붓기: (이름, 즉시 da, 즉시 db, 우림 잔향 ea, 우림 잔향 eb)
# 순변화(da+ea, db+eb)는 (0,0)·(±2,0)·(0,±2)·(±1,±1) 9점 격자로 1·2순위 차가 작다(사람형 실수는 쌈).
# 반면 즉시 폭이 크고(|da|,|db| 최대 4) 잔향(|ea|,|eb|=2~3)이 허용 폭(TOL=1)보다 커,
# 잔향 무시(규칙A·B) 또는 안전선 무시(규칙C) 단순 규칙 봇은 체계적 편향으로 탈락한다.
POURS = [
    ('맑은 숨 고르기',  0, +2,  0, -2),  # net ( 0,  0) — 0번(첫 칸): 안전 완충(제자리 복귀)
    ('햇잎 띄움',      +4, -2, -2, +2),  # net (+2,  0)
    ('이슬 헹굼',      -4, +2, +2, -2),  # net (-2,  0)
    ('깊은 덖음',      -2, +4, +2, -2),  # net ( 0, +2)
    ('그늘 식힘',      +2, -4, -2, +2),  # net ( 0, -2)
    ('꽃잎 우리기',    +3, +3, -2, -2),  # net (+1, +1)
    ('줄기 거르기',    -3, -3, +2, +2),  # net (-1, -1)
    ('솔잎 한 방울',   -1, +2, +2, -3),  # net (+1, -1)
    ('연꽃잎 얹기',    +1, -2, -2, +3),  # net (-1, +1)
]
N_POURS = len(POURS)


def daily_target(day):
    rng = Rng(h32('tea-target-v12', day))
    while True:
        ta = (rng.next() % 13) - 6  # -6..+6
        tb = (rng.next() % 13) - 6
        # 두 축 모두 4 이상이고 합이 10 이상(±5,±5 · ±6,±4..6 — 안전선 7 근접)
        if min(abs(ta), abs(tb)) >= 4 and abs(ta) + abs(tb) >= 10:
            return ta, tb


def round_wind(day, r, hist):
    rng_base = Rng(h32('tea-wind-base-v6', day, r))
    wa = (rng_base.next() % 3) - 1
    wb = (rng_base.next() % 3) - 1
    if r >= 2:
        rng_dep = Rng(h32('tea-wind-dep-v6', day, r, tuple(hist)))
        if rng_dep.next() % 3 == 0:
            wa += 1 if (rng_dep.next() % 2 == 0) else -1
        if rng_dep.next() % 3 == 0:
            wb += 1 if (rng_dep.next() % 2 == 0) else -1
    wa = max(-2, min(2, wa))
    wb = max(-2, min(2, wb))
    return wa, wb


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
    rng = Rng(h32('tea-me-v6', day, seed))
    secs = 4.0
    alive = True
    survived = 0

    for r in range(ROUNDS):
        wa, wb = round_wind(day, r, hist)
        if known is not None:
            known[tuple(hist)] = (wa, wb)
        pick, think = policy(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known)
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


# ---- 사람형 / 관찰 상한 ----
def eval_pour_coupled(r, a, b, pa, pb, ta, tb, wa, wb, i):
    na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
    if not alive:
        return -10000 - (abs(na) + abs(nb)) * 50
    fa = na + ea
    fb = nb + eb
    if abs(fa) > SAFE_LIMIT or abs(fb) > SAFE_LIMIT:
        return -8000 - (abs(fa) + abs(fb)) * 40
    if r == ROUNDS - 1:
        in_box = (abs(fa - ta) <= TOL) and (abs(fb - tb) <= TOL)
        err = abs(fa - ta) + abs(fb - tb)
        return (600 if in_box else 0) - err * 30 - max(abs(fa - ta), abs(fb - tb)) * 12
    risk = max(0, abs(fa) - (SAFE_LIMIT - 2)) * 22 + max(0, abs(fb) - (SAFE_LIMIT - 2)) * 22
    imm_risk = max(0, abs(na) - (SAFE_LIMIT - 1)) * 16 + max(0, abs(nb) - (SAFE_LIMIT - 1)) * 16
    dist = abs(fa - ta) + abs(fb - tb)
    return -dist * 15 - max(abs(fa - ta), abs(fb - tb)) * 6 - risk - imm_risk


def make_human(noise=0.25):
    def pol(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
        vals = [eval_pour_coupled(r, a, b, pa, pb, ta, tb, wa, wb, i) for i in range(N_POURS)]
        order = sorted(range(N_POURS), key=lambda i: (-vals[i], i))
        pick = order[0] if (rng.rand() < (1.0 - noise) or len(order) == 1) else order[1]
        close = sum(1 for i in range(N_POURS) if vals[i] >= vals[order[0]] - 25)
        return pick, 2.0 + 0.6 * close + 0.8 * rng.rand()
    return pol


human = make_human(0.25)
obs_upper = make_human(0.0)


def make_table(noise=0.25):
    base_human = make_human(noise)

    def pol(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known):
        key = tuple(hist)
        if known and key in known:
            best_i = None
            best_v = -10**9
            for i in range(N_POURS):
                na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
                if not alive:
                    continue
                if r == ROUNDS - 1:
                    v = eval_pour_coupled(r, a, b, pa, pb, ta, tb, wa, wb, i)
                else:
                    nxt_key = key + (i,)
                    if nxt_key in known:
                        nwa, nwb = known[nxt_key]
                        v = max(eval_pour_coupled(r + 1, na, nb, ea, eb, ta, tb, nwa, nwb, j) for j in range(N_POURS))
                    else:
                        v = eval_pour_coupled(r, a, b, pa, pb, ta, tb, wa, wb, i)
                if v > best_v:
                    best_v = v
                    best_i = i
            if best_i is not None:
                return best_i, 1.5
        return base_human(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known)

    return pol


table_bot = make_table(0.25)


# ---- 사전 등록 퇴화 봇 ----
def bot_fixed(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    return (5 if r % 2 == 0 else 6), 0.5


def bot_random(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    return rng.next() % N_POURS, 0.5


def bot_first(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    return 0, 0.5


def bot_aroma_greedy(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    def key(i):
        na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        fa = na + ea
        return (0 if alive else 1, abs(fa - ta), i)
    return min(range(N_POURS), key=key), 0.5


def bot_clarity_focus(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    def key(i):
        na, nb, ea, eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        fb = nb + eb
        return (0 if alive else 1, abs(fb - tb), i)
    return min(range(N_POURS), key=key), 0.5


def bot_zero_noise_immediate(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    """잡음 0 단순 규칙 봇 A: 잔향을 무시하고 즉시 2축 오차만 최소화."""
    def key(i):
        na, nb, _ea, _eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        return (0 if alive else 1, abs(na - ta) + abs(nb - tb), i)
    return min(range(N_POURS), key=key), 0.5


def bot_zero_noise_major_axis(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    """잡음 0 단순 규칙 봇 B: 현재 오차가 더 큰 축 1개의 즉시 오차만 최소화."""
    cur_a = a + pa + wa
    cur_b = b + pb + wb
    ea_err = ta - cur_a
    eb_err = tb - cur_b

    def key(i):
        na, nb, _ea, _eb, alive = step_state(a, b, pa, pb, i, wa, wb)
        if abs(ea_err) >= abs(eb_err):
            return (0 if alive else 1, abs(na - ta), abs(nb - tb), i)
        return (0 if alive else 1, abs(nb - tb), abs(na - ta), i)

    return min(range(N_POURS), key=key), 0.5


def bot_zero_noise_net_no_rim(day, r, a, b, pa, pb, ta, tb, wa, wb, hist, rng, known=None):
    """잡음 0 단순 규칙 봇 C: 순변화(잔향 포함) 2축 오차만 보고 중간 안전선(|na|,|nb|≤8)을 무시."""
    def key(i):
        na, nb, ea, eb, _alive = step_state(a, b, pa, pb, i, wa, wb)
        return (abs(na + ea - ta) + abs(nb + eb - tb), i)
    return min(range(N_POURS), key=key), 0.5


DEGEN_BOTS = [
    ('고정(5·6 대칭)', bot_fixed),
    ('무작위', bot_random),
    ('첫 칸(숨 고르기)', bot_first),
    ('한 특징 탐욕(향기만)', bot_aroma_greedy),
    ('집중(맑기만)', bot_clarity_focus),
    ('잡음0 규칙A(즉시오차)', bot_zero_noise_immediate),
    ('잡음0 규칙B(큰축우선)', bot_zero_noise_major_axis),
    ('잡음0 규칙C(안전선무시)', bot_zero_noise_net_no_rim),
]


def run_candidate(days=None):
    return run_gate(
        name='찻잎 저울(Tea Steep v12)',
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
