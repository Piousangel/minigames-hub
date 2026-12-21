# #627 신규 후보 3 — 이슬 수문(가칭 Dew Canal, 세잎 3연못 자원 보존 + 폭우/가뭄 선제 배수형) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/dew_canal_refsim.py
# 규칙 v8(3줄):
#  1) 9라운드 동안 매 라운드 7가지 수문 조작(닫힘 1 + 세잎 연못 A·B·C 간 방향별 2단위 이동 6: 보내는 못 × 받는 못 2축) 중 하나를 고른다.
#  2) 매 라운드 수문 이동과 이슬 유입(짝수 라운드 2·4·6·8R 큰 이슬 +8·가뭄 -8, 직전 라운드 구름 예고) 직후 안전 수위(2~12)를 판정한 뒤 자연 삼투(차 ≥4이면 1 이동)가 일어난다.
#  3) 9라운드 동안 안전 수위 이탈(균열)을 1회 이하로 버티고, 마지막 정리 라운드(9R) 끝에 세 연못 모두 꽃피는 수위(4~10)에 들면 성공.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, h32  # noqa: E402
from refsim_gate import format_report, run_gate  # noqa: E402

ROUNDS = 9
MIN_SAFE = 2
MAX_SAFE = 12
GOAL_LO = 4
GOAL_HI = 10
MAX_CRACKS = 1

# 7가지 수문 조작: (dA, dB, dC) — 세잎 고리 대칭, 한 라운드 어느 못도 최대 ±2 이동
# UI 자연 정렬: 0번(첫 칸) = 닫힘(0, 0, 0)
GATES = [
    (0, 0, 0),    # 0: 수문 닫힘
    (-2, +2, 0),  # 1: A→B (2)
    (+2, -2, 0),  # 2: B→A (2)
    (0, -2, +2),  # 3: B→C (2)
    (0, +2, -2),  # 4: C→B (2)
    (+2, 0, -2),  # 5: C→A (2)
    (-2, 0, +2),  # 6: A→C (2)
]
N_GATES = len(GATES)


def daily_schedule(day):
    """8라운드 이슬 예고표: 2·4·6·8라운드(짝수 라운드)에 큰 이슬(+8)·가뭄(-8)이 연못을 순환하며 찾아오고, 홀수 라운드는 완만한 이슬(+1/-1)."""
    rng = Rng(h32('dew-sched-v7', day))
    events = []
    prev_heavy = -1
    prev_dry = -1
    for r in range(ROUNDS):
        ev = [0, 0, 0]
        if r in (1, 3, 5, 7):
            cands = [(a, b) for a in range(3) for b in range(3) if a != b and a != prev_heavy and b != prev_dry]
            a, b = cands[rng.next() % len(cands)]
            ev[a] = 8
            ev[b] = -8
            prev_heavy, prev_dry = a, b
        else:
            a = rng.next() % 3
            b = (a + 1 + (rng.next() % 2)) % 3
            ev[a] = 1
            ev[b] = -1
        events.append(tuple(ev))
    return events


def round_inflow(day, r, base_sched, hist):
    """기본 예고 + 3라운드부터 경로 의존 미세 이슬(±1, 합 0)."""
    ev = list(base_sched[r])
    if r >= 2:
        rng = Rng(h32('dew-dep-v5', day, r, tuple(hist)))
        if rng.next() % 3 == 0:
            i = rng.next() % 3
            j = (i + 1 + (rng.next() % 2)) % 3
            ev[i] += 1
            ev[j] -= 1
    return tuple(ev)


def step_ponds(lv, gate_idx, inflow):
    a, b, c = lv
    da, db, dc = GATES[gate_idx]
    na = a + da + inflow[0]
    nb = b + db + inflow[1]
    nc = c + dc + inflow[2]
    # 수문 이동 + 이슬 유입 직후 범람/고갈 판정
    cracked = any(x < MIN_SAFE or x > MAX_SAFE for x in (na, nb, nc))
    na = max(MIN_SAFE, min(MAX_SAFE, na))
    nb = max(MIN_SAFE, min(MAX_SAFE, nb))
    nc = max(MIN_SAFE, min(MAX_SAFE, nc))
    # 세잎 고리 자연 삼투: 어느 두 못이든 차 ≥4이면 높은 못→낮은 못으로 1 이동(최고↔최저 1쌍)
    vals = [na, nb, nc]
    hi = max(range(3), key=lambda k: vals[k])
    lo = min(range(3), key=lambda k: vals[k])
    if vals[hi] - vals[lo] >= 4:
        vals[hi] -= 1
        vals[lo] += 1
    return (vals[0], vals[1], vals[2]), cracked


def play(day, policy, seed='a', known=None):
    sched = daily_schedule(day)
    lv = (7, 7, 7)
    hist = []
    rng = Rng(h32('dew-me-v5', day, seed))
    secs = 4.0
    cracks = 0

    for r in range(ROUNDS):
        inf = round_inflow(day, r, sched, hist)
        nxt = sched[r + 1] if r + 1 < ROUNDS else (0, 0, 0)
        if known is not None:
            known[tuple(hist)] = inf
        pick, think = policy(day, r, lv, inf, nxt, hist, rng, known)
        lv, cracked = step_ponds(lv, pick, inf)
        if cracked:
            cracks += 1
        hist.append(pick)
        secs += think + 1.4

    in_goal = (cracks <= MAX_CRACKS) and all(GOAL_LO <= x <= GOAL_HI for x in lv)
    goal_err = sum(max(0, GOAL_LO - x) + max(0, x - GOAL_HI) for x in lv)
    sc = (1000 if in_goal else 0) - cracks * 180 - goal_err * 25 - sum(abs(x - 7) for x in lv) * 4
    return in_goal, sc, tuple(hist), secs


# ---- 사람형 / 관찰 상한 (다음 라운드 폭우/가뭄 예고를 보고 선제 배수·저수) ----
def eval_gate_lookahead(r, lv, inf, nxt, idx):
    nlv, cracked = step_ponds(lv, idx, inf)
    s0 = (-450 if cracked else 0)
    if r == ROUNDS - 1:
        ok = all(GOAL_LO <= x <= GOAL_HI for x in nlv)
        err = sum(max(0, GOAL_LO - x) + max(0, x - GOAL_HI) for x in nlv)
        return s0 + (350 if ok else 0) - err * 40 - sum(abs(x - 7) for x in nlv) * 6

    best_next = -10**9
    for j in range(N_GATES):
        lv2, cr2 = step_ponds(nlv, j, nxt)
        margin = min(min(x - MIN_SAFE, MAX_SAFE - x) for x in lv2)
        if r == ROUNDS - 2:
            ok2 = all(GOAL_LO <= x <= GOAL_HI for x in lv2)
            err2 = sum(max(0, GOAL_LO - x) + max(0, x - GOAL_HI) for x in lv2)
            s2 = (-420 if cr2 else 0) + (200 if ok2 else 0) - err2 * 30 + margin * 10
        else:
            spread = max(lv2) - min(lv2)
            s2 = (-420 if cr2 else 0) + margin * 20 - spread * 8 - sum(abs(x - 7) for x in lv2) * 5
        if s2 > best_next:
            best_next = s2
    cur_margin = min(min(x - MIN_SAFE, MAX_SAFE - x) for x in nlv)
    return s0 + best_next + cur_margin * 8


def make_human(noise=0.25):
    def pol(day, r, lv, inf, nxt, hist, rng, known=None):
        vals = [eval_gate_lookahead(r, lv, inf, nxt, i) for i in range(N_GATES)]
        order = sorted(range(N_GATES), key=lambda i: (-vals[i], i))
        pick = order[0] if (rng.rand() < (1.0 - noise) or len(order) == 1) else order[1]
        close = sum(1 for i in range(N_GATES) if vals[i] >= vals[order[0]] - 25)
        return pick, 2.0 + 0.6 * close + 0.8 * rng.rand()
    return pol


human = make_human(0.25)
obs_upper = make_human(0.0)


def make_table(noise=0.25):
    base_human = make_human(noise)

    def pol(day, r, lv, inf, nxt, hist, rng, known):
        key = tuple(hist)
        if known and key in known:
            best_i = None
            best_v = -10**9
            for i in range(N_GATES):
                nxt_key = key + (i,)
                if r + 1 < ROUNDS and nxt_key in known:
                    v = eval_gate_lookahead(r, lv, inf, known[nxt_key], i)
                else:
                    v = eval_gate_lookahead(r, lv, inf, nxt, i)
                if v > best_v:
                    best_v = v
                    best_i = i
            if best_i is not None:
                return best_i, 1.4
        return base_human(day, r, lv, inf, nxt, hist, rng, known)

    return pol


table_bot = make_table(0.25)


# ---- 사전 등록 퇴화 봇 ----
def bot_fixed(day, r, lv, inf, nxt, hist, rng, known=None):
    # 고정: 닫힘·A→B·닫힘·B→A 4박자 순환
    return (0, 1, 0, 2)[r % 4], 0.5


def bot_random(day, r, lv, inf, nxt, hist, rng, known=None):
    return rng.next() % N_GATES, 0.5


def bot_first(day, r, lv, inf, nxt, hist, rng, known=None):
    return 0, 0.5


def bot_a_greedy(day, r, lv, inf, nxt, hist, rng, known=None):
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        return (1 if cr else 0, abs(nlv[0] - 7), i)
    return min(range(N_GATES), key=key), 0.5


def bot_b_focus(day, r, lv, inf, nxt, hist, rng, known=None):
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        return (1 if cr else 0, abs(nlv[1] - 7), i)
    return min(range(N_GATES), key=key), 0.5


def bot_zero_noise_equalize(day, r, lv, inf, nxt, hist, rng, known=None):
    """잡음 0 단순 규칙 봇 A: 다음 폭우/가뭄 예고 무시, 이번 라운드 세 못 수위 편차만 최소화."""
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        return (1 if cr else 0, max(nlv) - min(nlv), sum(abs(x - 7) for x in nlv), i)
    return min(range(N_GATES), key=key), 0.5


def bot_zero_noise_extreme(day, r, lv, inf, nxt, hist, rng, known=None):
    """잡음 0 단순 규칙 봇 B: 다음 예고 무시, 지금 중앙(7)에서 가장 먼 못만 교정."""
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        return (1 if cr else 0, max(abs(x - 7) for x in nlv), sum(abs(x - 7) for x in nlv), i)
    return min(range(N_GATES), key=key), 0.5


DEGEN_BOTS = [
    ('고정(0·1·0·2 순환)', bot_fixed),
    ('무작위', bot_random),
    ('첫 칸(수문 닫힘)', bot_first),
    ('한 특징 탐욕(A못만)', bot_a_greedy),
    ('집중(B못만)', bot_b_focus),
    ('잡음0 규칙A(즉시균등)', bot_zero_noise_equalize),
    ('잡음0 규칙B(극단못교정)', bot_zero_noise_extreme),
]


def run_candidate(days=None):
    return run_gate(
        name='이슬 수문(Dew Canal v8)',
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
