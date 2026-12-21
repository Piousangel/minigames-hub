# #627 신규 후보 3 — 이슬 수문(가칭 Dew Canal, 세잎 3연못 2턴 누적/반전 폭우 + 수문 채널 1턴 쿨다운) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/dew_canal_refsim.py [--strict]
#   기본(v12): 균열 1회 허용(MAX_CRACKS=1) · --strict(v12-엄격): 균열 0회 허용(MAX_CRACKS=0)
# 규칙 v12(3줄):
#  1) 9라운드 동안 세잎 연못(A·B·C) 사이의 수문 1개(방향 6 × 세기 약2/강3 = 12 + 닫힘 1)를 열어 물을 옮긴다(직전에 쓴 두 연못 사이 수문은 다음 1라운드 잠금).
#  2) 화면에 다음 2라운드 이슬 예고(지연 폭우 +1→+9 · 반전 폭우 +9→-9)가 보이며, 수문·유입 직후 안전 수위(2~12) 판정 뒤 자연 삼투(차 ≥4이면 1 이동)가 일어난다.
#  3) 9라운드 동안 안전 수위 이탈(균열)을 허용 한도(기본 1회, --strict 0회) 이하로 버티고, 끝에 세 연못 모두 꽃피는 수위(3~11)에 들면 성공.
import os
import sys
from functools import lru_cache

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, h32  # noqa: E402
from refsim_gate import format_report, run_gate  # noqa: E402

ROUNDS = 9
MIN_SAFE = 2
MAX_SAFE = 12
GOAL_LO = 3
GOAL_HI = 11
STRICT = '--strict' in sys.argv
MAX_CRACKS = 0 if STRICT else 1

# 13가지 수문 조작: (dA, dB, dC, channel_id)
# channel_id: 0=없음(닫힘), 1=A↔B, 2=B↔C, 3=C↔A — 직전 라운드에 쓴 수문 채널은 1라운드 휴식(잠금).
# 각 방향에 약(2)·강(3) 두 단계가 있어 사람형 1·2순위 차가 작다(실수는 쌈).
GATES = [
    (0, 0, 0, 0),    # 0: 수문 닫힘 (잠금 없음)
    (-2, +2, 0, 1),  # 1: A→B 약(2)
    (-3, +3, 0, 1),  # 2: A→B 강(3)
    (+2, -2, 0, 1),  # 3: B→A 약(2)
    (+3, -3, 0, 1),  # 4: B→A 강(3)
    (0, -2, +2, 2),  # 5: B→C 약(2)
    (0, -3, +3, 2),  # 6: B→C 강(3)
    (0, +2, -2, 2),  # 7: C→B 약(2)
    (0, +3, -3, 2),  # 8: C→B 강(3)
    (+2, 0, -2, 3),  # 9: C→A 약(2)
    (+3, 0, -3, 3),  # 10: C→A 강(3)
    (-2, 0, +2, 3),  # 11: A→C 약(2)
    (-3, 0, +3, 3),  # 12: A→C 강(3)
]
N_GATES = len(GATES)


# 채널별 합법 수문 사전 계산 (속도 최적화 — 수학적 결과 100% 동일)
LEGAL_BY_CH = {
    ch: tuple(i for i in range(N_GATES) if GATES[i][3] == 0 or GATES[i][3] != ch)
    for ch in range(4)
}


def legal_gates(locked_ch):
    """직전 라운드에 쓴 수문 채널(locked_ch != 0)은 1라운드 잠금."""
    return LEGAL_BY_CH[locked_ch]


def daily_schedule(day):
    """9라운드 이슬 예고표:
    - R1-R2: 지연 폭우 (+1/-1 → +9/-9) — 1턴 규칙은 R0 무대비 후 R1에 채널 잠금 유발
    - R4-R5, R7-R8: 반전 폭우 2쌍 (+9/-9 → -9/+9) — 2턴 합산 규칙은 (+9-9=0) 상쇄로 2회 이상 균열,
      쿨다운 무시 1줄 규칙은 직전 턴에 정면 수문을 써서 폭우 턴에 채널이 잠겨 균열.
    """
    rng = Rng(h32('dew-sched-v12', day))
    events = [(0, 0, 0)] * ROUNDS

    def pick_pair():
        a = rng.next() % 3
        b = (a + 1 + (rng.next() % 2)) % 3
        return a, b

    # 쌍 1 (R1-R2): 지연 폭우
    events[0] = (0, 0, 0)
    a1, b1 = pick_pair()
    e1 = [0, 0, 0]; e1[a1] = 1; e1[b1] = -1; events[1] = tuple(e1)
    e2 = [0, 0, 0]; e2[a1] = 9; e2[b1] = -9; events[2] = tuple(e2)

    # 쌍 2 (R4-R5): 반전 폭우 1
    events[3] = (0, 0, 0)
    cands2 = [(a, b) for a in range(3) for b in range(3) if a != b and a != a1 and b != b1]
    a2, b2 = cands2[rng.next() % len(cands2)]
    e4 = [0, 0, 0]; e4[a2] = 9; e4[b2] = -9; events[4] = tuple(e4)
    e5 = [0, 0, 0]; e5[a2] = -9; e5[b2] = 9; events[5] = tuple(e5)

    # 쌍 3 (R7-R8): 반전 폭우 2 (R6 평온에서 2수 우회 필요)
    events[6] = (0, 0, 0)
    cands3 = [(a, b) for a in range(3) for b in range(3) if a != b and a != b2 and b != a2]
    a3, b3 = cands3[rng.next() % len(cands3)]
    e7 = [0, 0, 0]; e7[a3] = 9; e7[b3] = -9; events[7] = tuple(e7)
    e8 = [0, 0, 0]; e8[a3] = -9; e8[b3] = 9; events[8] = tuple(e8)

    return events


def round_inflow(day, r, base_sched, hist):
    """기본 예고 + 3라운드부터 경로 의존 미세 이슬(±1, 합 0)."""
    ev = list(base_sched[r])
    if r >= 2:
        rng = Rng(h32('dew-dep-v12', day, r, tuple(hist)))
        if rng.next() % 5 == 0:
            i = rng.next() % 3
            j = (i + 1 + (rng.next() % 2)) % 3
            ev[i] += 1
            ev[j] -= 1
    return tuple(ev)


def step_ponds(lv, gate_idx, inflow):
    a, b, c = lv
    da, db, dc, _ch = GATES[gate_idx]
    na = a + da + inflow[0]
    nb = b + db + inflow[1]
    nc = c + dc + inflow[2]
    cracked = (na < MIN_SAFE or na > MAX_SAFE or nb < MIN_SAFE or nb > MAX_SAFE or nc < MIN_SAFE or nc > MAX_SAFE)
    if na < MIN_SAFE:
        na = MIN_SAFE
    elif na > MAX_SAFE:
        na = MAX_SAFE
    if nb < MIN_SAFE:
        nb = MIN_SAFE
    elif nb > MAX_SAFE:
        nb = MAX_SAFE
    if nc < MIN_SAFE:
        nc = MIN_SAFE
    elif nc > MAX_SAFE:
        nc = MAX_SAFE
    # 최고·최저 못 차 ≥4이면 1 이동(동점 시 낮은 인덱스 우선 — 기존 max/min(range(3))와 동일)
    if na >= nb and na >= nc:
        hi, hv = 0, na
    elif nb >= nc:
        hi, hv = 1, nb
    else:
        hi, hv = 2, nc
    if na <= nb and na <= nc:
        lo, lv_ = 0, na
    elif nb <= nc:
        lo, lv_ = 1, nb
    else:
        lo, lv_ = 2, nc
    if hv - lv_ >= 4:
        if hi == 0:
            na -= 1
        elif hi == 1:
            nb -= 1
        else:
            nc -= 1
        if lo == 0:
            na += 1
        elif lo == 1:
            nb += 1
        else:
            nc += 1
    return (na, nb, nc), cracked


def play(day, policy, seed='a', known=None):
    sched = daily_schedule(day)
    lv = (7, 7, 7)
    hist = []
    locked_ch = 0
    rng = Rng(h32('dew-me-v12', day, seed))
    secs = 4.0
    cracks = 0

    for r in range(ROUNDS):
        inf = round_inflow(day, r, sched, hist)
        nxt1 = sched[r + 1] if r + 1 < ROUNDS else (0, 0, 0)
        nxt2 = sched[r + 2] if r + 2 < ROUNDS else (0, 0, 0)
        legal = legal_gates(locked_ch)
        # Medium 1 수정: policy() 호출 후에만 known 기록
        pick, think = policy(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known)
        if pick not in legal:
            pick = 0
        if known is not None:
            known[tuple(hist)] = inf
        lv, cracked = step_ponds(lv, pick, inf)
        if cracked:
            cracks += 1
        locked_ch = GATES[pick][3]
        hist.append(pick)
        secs += think + 1.4

    in_goal = (cracks <= MAX_CRACKS) and all(GOAL_LO <= x <= GOAL_HI for x in lv)
    goal_err = sum(max(0, GOAL_LO - x) + max(0, x - GOAL_HI) for x in lv)
    sc = (1000 if in_goal else 0) - cracks * 180 - goal_err * 25 - sum(abs(x - 7) for x in lv) * 4
    return in_goal, sc, tuple(hist), secs


# ---- 사람형 / 관찰 상한 (2턴 순차 탐색 + 쿨다운 고려; 순수 함수 메모이제이션으로 364일 수 초 실행) ----
@lru_cache(maxsize=65536)
def _best_step2(lv1, ch1, nxt2):
    best2 = -10**9
    for k in LEGAL_BY_CH[ch1]:
        (a2, b2, c2), cr2 = step_ponds(lv1, k, nxt2)
        m2 = min(a2 - MIN_SAFE, MAX_SAFE - a2, b2 - MIN_SAFE, MAX_SAFE - b2, c2 - MIN_SAFE, MAX_SAFE - c2)
        sp2 = max(a2, b2, c2) - min(a2, b2, c2)
        s2 = (-440 if cr2 else 0) + m2 * 16 - sp2 * 6 - (abs(a2 - 7) + abs(b2 - 7) + abs(c2 - 7)) * 3
        if s2 > best2:
            best2 = s2
    return best2


@lru_cache(maxsize=65536)
def eval_gate_2step(r, lv, inf, nxt1, nxt2, idx):
    nlv, cr0 = step_ponds(lv, idx, inf)
    s0 = -520 if cr0 else 0
    if r == ROUNDS - 1:
        a0, b0, c0 = nlv
        ok = (GOAL_LO <= a0 <= GOAL_HI and GOAL_LO <= b0 <= GOAL_HI and GOAL_LO <= c0 <= GOAL_HI)
        err = (max(0, GOAL_LO - a0) + max(0, a0 - GOAL_HI)
               + max(0, GOAL_LO - b0) + max(0, b0 - GOAL_HI)
               + max(0, GOAL_LO - c0) + max(0, c0 - GOAL_HI))
        return s0 + (350 if ok else 0) - err * 40 - (abs(a0 - 7) + abs(b0 - 7) + abs(c0 - 7)) * 5

    ch0 = GATES[idx][3]
    best1 = -10**9
    for j in LEGAL_BY_CH[ch0]:
        lv1, cr1 = step_ponds(nlv, j, nxt1)
        s1 = -480 if cr1 else 0
        if r + 1 == ROUNDS - 1:
            a1, b1, c1 = lv1
            ok1 = (GOAL_LO <= a1 <= GOAL_HI and GOAL_LO <= b1 <= GOAL_HI and GOAL_LO <= c1 <= GOAL_HI)
            err1 = (max(0, GOAL_LO - a1) + max(0, a1 - GOAL_HI)
                    + max(0, GOAL_LO - b1) + max(0, b1 - GOAL_HI)
                    + max(0, GOAL_LO - c1) + max(0, c1 - GOAL_HI))
            val = s1 + (280 if ok1 else 0) - err1 * 30 - (abs(a1 - 7) + abs(b1 - 7) + abs(c1 - 7)) * 4
        else:
            val = s1 + _best_step2(lv1, GATES[j][3], nxt2)
        if val > best1:
            best1 = val
    a0, b0, c0 = nlv
    cur_margin = min(a0 - MIN_SAFE, MAX_SAFE - a0, b0 - MIN_SAFE, MAX_SAFE - b0, c0 - MIN_SAFE, MAX_SAFE - c0)
    return s0 + best1 + cur_margin * 5


def make_human(noise=0.25):
    def pol(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
        vals = {i: eval_gate_2step(r, lv, inf, nxt1, nxt2, i) for i in legal}
        order = sorted(legal, key=lambda i: (-vals[i], i))
        pick = order[0] if (rng.rand() < (1.0 - noise) or len(order) == 1) else order[1]
        close = sum(1 for i in legal if vals[i] >= vals[order[0]] - 30)
        return pick, 2.0 + 0.4 * close + 0.8 * rng.rand()
    return pol


human = make_human(0.25)
obs_upper = make_human(0.0)


def make_table(noise=0.25):
    base_human = make_human(noise)

    def pol(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known):
        key = tuple(hist)
        if known and key in known:
            best_i = None
            best_v = -10**9
            for i in legal:
                nxt_key = key + (i,)
                real_nxt1 = known[nxt_key] if (r + 1 < ROUNDS and nxt_key in known) else nxt1
                v = eval_gate_2step(r, lv, inf, real_nxt1, nxt2, i)
                if v > best_v:
                    best_v = v
                    best_i = i
            if best_i is not None:
                return best_i, 1.4
        return base_human(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known)

    return pol


table_bot = make_table(0.25)


# ---- 사전 등록 퇴화 봇 (12종: 기존 7 + 감사 적대적 5종, 약화 0) ----
def bot_fixed(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    want = (0, 1, 0, 3)[r % 4]
    return (want if want in legal else 0), 0.5


def bot_random(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    return legal[rng.next() % len(legal)], 0.5


def bot_first(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    return 0, 0.5


def bot_a_greedy(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    return min(legal, key=lambda i: (1 if step_ponds(lv, i, inf)[1] else 0, abs(step_ponds(lv, i, inf)[0][0] - 7), i)), 0.5


def bot_b_focus(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    return min(legal, key=lambda i: (1 if step_ponds(lv, i, inf)[1] else 0, abs(step_ponds(lv, i, inf)[0][1] - 7), i)), 0.5


def bot_zero_noise_equalize(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        return (1 if cr else 0, max(nlv) - min(nlv), sum(abs(x - 7) for x in nlv), i)
    return min(legal, key=key), 0.5


def bot_zero_noise_extreme(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        return (1 if cr else 0, max(abs(x - 7) for x in nlv), sum(abs(x - 7) for x in nlv), i)
    return min(legal, key=key), 0.5


def bot_stateless_cloud(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    target = inf if max(inf) >= 4 else (nxt1 if max(nxt1) >= 4 else None)
    if target is not None:
        hi = max(range(3), key=lambda k: target[k])
        lo = min(range(3), key=lambda k: target[k])
        # 강(3) 우선
        cands = [i for i in legal if GATES[i][hi] < 0 and GATES[i][lo] > 0]
        if cands:
            return max(cands, key=lambda i: -GATES[i][hi]), 0.5
        cands2 = [i for i in legal if GATES[i][hi] < 0]
        if cands2:
            return max(cands2, key=lambda i: -GATES[i][hi]), 0.5
    return 0, 0.5


def bot_preempt_cloud_1line(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        hi = max(range(3), key=lambda k: nxt1[k])
        lo = min(range(3), key=lambda k: nxt1[k])
        if max(nxt1) >= 4:
            return (1 if cr else 0, nlv[hi] - nlv[lo], sum(abs(x - 7) for x in nlv), i)
        return (1 if cr else 0, max(nlv) - min(nlv), sum(abs(x - 7) for x in nlv), i)
    return min(legal, key=key), 0.5


def bot_1line_nlv_plus_nxt1(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        proj = [nlv[k] + nxt1[k] for k in range(3)]
        return (1 if cr else 0, max(proj) - min(proj), sum(abs(x - 7) for x in proj), i)
    return min(legal, key=key), 0.5


def bot_1line_nlv_plus_nxt12(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        proj = [nlv[k] + nxt1[k] + nxt2[k] for k in range(3)]
        return (1 if cr else 0, max(proj) - min(proj), sum(abs(x - 7) for x in proj), i)
    return min(legal, key=key), 0.5


def bot_1line_worst2_no_cd(day, r, lv, inf, nxt1, nxt2, legal, hist, rng, known=None):
    """적대적 잡음 0 규칙 G: 1턴·2턴 최악 이탈을 함께 보되 채널 쿨다운은 무시하는 1줄 수식."""
    def key(i):
        nlv, cr = step_ponds(lv, i, inf)
        p1 = [nlv[k] + nxt1[k] for k in range(3)]
        p2 = [nlv[k] + nxt1[k] + nxt2[k] for k in range(3)]
        w1 = max(abs(x - 7) for x in p1)
        w2 = max(abs(x - 7) for x in p2)
        return (1 if cr else 0, max(w1, w2), w1 + w2, i)
    return min(legal, key=key), 0.5


DEGEN_BOTS = [
    ('고정(0·1·0·3 순환)', bot_fixed),
    ('무작위', bot_random),
    ('첫 칸(수문 닫힘)', bot_first),
    ('한 특징 탐욕(A못만)', bot_a_greedy),
    ('집중(B못만)', bot_b_focus),
    ('잡음0 규칙A(즉시균등)', bot_zero_noise_equalize),
    ('잡음0 규칙B(극단못교정)', bot_zero_noise_extreme),
    ('잡음0 규칙C(구름반응2줄)', bot_stateless_cloud),
    ('잡음0 규칙D(선제구름1줄)', bot_preempt_cloud_1line),
    ('잡음0 규칙E(nlv+nxt1)', bot_1line_nlv_plus_nxt1),
    ('잡음0 규칙F(nlv+nxt12)', bot_1line_nlv_plus_nxt12),
    ('잡음0 규칙G(2턴최악1줄)', bot_1line_worst2_no_cd),
]


def run_candidate(days=None):
    return run_gate(
        name='이슬 수문(Dew Canal v12-균열0)' if STRICT else '이슬 수문(Dew Canal v12)',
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
