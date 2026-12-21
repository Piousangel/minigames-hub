# #627 신규 후보 4 — 바람 풍경(가칭 Chime Tune, 대나무 풍경 2축 + 바람 반작용형) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/chime_tune_refsim.py
# 규칙 v1(3줄):
#  1) 7라운드 동안 매 라운드 7가지 풍경 조율(유지 1 + 높이·울림 조합 6) 중 하나를 골라 화음 2축(음높이 P·울림 S)을 정원 화음 구간(±2)에 맞춘다.
#  2) 정원 바람은 내 직전 2라운드 이동 방향의 평균 편향 반대로 ±1 밀어내고, 경로 의존 미세 돌풍(±1)을 더한다(현재 바람 표시).
#  3) 7라운드 중 5라운드 이상 화음 구간(±2)을 울리면 성공.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, h32  # noqa: E402
from refsim_gate import format_report, run_gate  # noqa: E402

ROUNDS = 7
TOL = 2
MIN_HITS = 5

# 7가지 조율: (dp, ds) — 0번(첫 칸)은 유지
TUNES = [
    (0, 0),    # 0: 유지
    (2, 1),    # 1: 맑은 고음
    (-2, -1),  # 2: 깊은 저음
    (1, -2),   # 3: 좁고 높은 울림
    (-1, 2),   # 4: 넓고 낮은 울림
    (2, -2),   # 5: 엇갈린 올림
    (-2, 2),   # 6: 엇갈린 내림
]
N_TUNES = len(TUNES)


def daily_chord(day, r):
    """라운드별 정원 화음 목표 (tp, ts): 완만히 변하는 7라운드 선율."""
    rng = Rng(h32('chime-chord-v1', day, r))
    return (rng.next() % 7) - 3, (rng.next() % 7) - 3


def wind_push(day, r, hist):
    """바람 반작용: 직전 2수 편향의 반대 방향 + 경로 의존 미세 돌풍."""
    if not hist:
        return 0, 0
    recent = hist[-2:]
    avg_p = sum(TUNES[i][0] for i in recent)
    avg_s = sum(TUNES[i][1] for i in recent)
    wp = -1 if avg_p > 0 else (1 if avg_p < 0 else 0)
    ws = -1 if avg_s > 0 else (1 if avg_s < 0 else 0)
    rng = Rng(h32('chime-wind-v1', day, r, tuple(hist)))
    if rng.next() % 3 == 0:
        wp += 1 if rng.next() % 2 == 0 else -1
    if rng.next() % 3 == 0:
        ws += 1 if rng.next() % 2 == 0 else -1
    return wp, ws


def step_chime(p, s, idx, wp, ws):
    dp, ds = TUNES[idx]
    np = max(-6, min(6, p + dp + wp))
    ns = max(-6, min(6, s + ds + ws))
    return np, ns


def play(day, policy, seed='a', known=None):
    p, s = 0, 0
    hist = []
    rng = Rng(h32('chime-me-v1', day, seed))
    secs = 4.0
    hits = 0
    err_sum = 0

    for r in range(ROUNDS):
        tp, ts = daily_chord(day, r)
        wp, ws = wind_push(day, r, hist)
        # Medium 1 수정: policy() 호출 후에만 known 기록
        pick, think = policy(day, r, p, s, tp, ts, wp, ws, hist, rng, known)
        if known is not None:
            known[tuple(hist)] = (wp, ws)
        p, s = step_chime(p, s, pick, wp, ws)
        hist.append(pick)
        secs += think + 1.8
        err = abs(p - tp) + abs(s - ts)
        err_sum += err
        if abs(p - tp) <= TOL and abs(s - ts) <= TOL:
            hits += 1

    won = hits >= MIN_HITS
    sc = (1000 if won else 0) + hits * 100 - err_sum * 5
    return won, sc, tuple(hist), secs


# ---- 사람형 / 관찰 상한 (현재 바람 + 다음 화음과 반작용까지 고려) ----
def eval_tune(day, r, p, s, tp, ts, wp, ws, hist, idx):
    np, ns = step_chime(p, s, idx, wp, ws)
    hit0 = 1 if (abs(np - tp) <= TOL and abs(ns - ts) <= TOL) else 0
    s0 = hit0 * 100 - (abs(np - tp) + abs(ns - ts)) * 18
    if r == ROUNDS - 1:
        return s0
    # 다음 라운드 목표 + 내 이번 수로 생길 예상 반작용 반영
    ntp, nts = daily_chord(day, r + 1)
    nxt_recent = (hist + [idx])[-2:]
    avg_p = sum(TUNES[i][0] for i in nxt_recent)
    avg_s = sum(TUNES[i][1] for i in nxt_recent)
    ewp = -1 if avg_p > 0 else (1 if avg_p < 0 else 0)
    ews = -1 if avg_s > 0 else (1 if avg_s < 0 else 0)
    best_nxt = max(
        (80 if (abs(step_chime(np, ns, j, ewp, ews)[0] - ntp) <= TOL and abs(step_chime(np, ns, j, ewp, ews)[1] - nts) <= TOL) else 0)
        - (abs(step_chime(np, ns, j, ewp, ews)[0] - ntp) + abs(step_chime(np, ns, j, ewp, ews)[1] - nts)) * 12
        for j in range(N_TUNES)
    )
    return s0 + best_nxt


def make_human(noise=0.25):
    def pol(day, r, p, s, tp, ts, wp, ws, hist, rng, known=None):
        vals = [eval_tune(day, r, p, s, tp, ts, wp, ws, hist, i) for i in range(N_TUNES)]
        order = sorted(range(N_TUNES), key=lambda i: (-vals[i], i))
        pick = order[0] if (rng.rand() < (1.0 - noise) or len(order) == 1) else order[1]
        close = sum(1 for i in range(N_TUNES) if vals[i] >= vals[order[0]] - 20)
        return pick, 2.2 + 0.7 * close + 0.8 * rng.rand()
    return pol


human = make_human(0.25)
obs_upper = make_human(0.0)


def make_table(noise=0.25):
    base_human = make_human(noise)

    def pol(day, r, p, s, tp, ts, wp, ws, hist, rng, known):
        key = tuple(hist)
        if known and key in known:
            best_i = max(range(N_TUNES), key=lambda i: eval_tune(day, r, p, s, tp, ts, wp, ws, hist, i))
            return best_i, 1.4
        return base_human(day, r, p, s, tp, ts, wp, ws, hist, rng, known)

    return pol


table_bot = make_table(0.25)


# ---- 사전 등록 퇴화 봇 ----
def bot_fixed(day, r, p, s, tp, ts, wp, ws, hist, rng, known=None):
    return (1 if r % 2 == 0 else 2), 0.5


def bot_random(day, r, p, s, tp, ts, wp, ws, hist, rng, known=None):
    return rng.next() % N_TUNES, 0.5


def bot_first(day, r, p, s, tp, ts, wp, ws, hist, rng, known=None):
    return 0, 0.5


def bot_pitch_greedy(day, r, p, s, tp, ts, wp, ws, hist, rng, known=None):
    return min(range(N_TUNES), key=lambda i: (abs(step_chime(p, s, i, wp, ws)[0] - tp), i)), 0.5


def bot_spread_focus(day, r, p, s, tp, ts, wp, ws, hist, rng, known=None):
    return min(range(N_TUNES), key=lambda i: (abs(step_chime(p, s, i, wp, ws)[1] - ts), i)), 0.5


def bot_zero_noise_immediate(day, r, p, s, tp, ts, wp, ws, hist, rng, known=None):
    """잡음 0 단순 규칙 봇: 다음 라운드 선율과 바람 반작용을 무시하고 이번 화음 오차만 최소화."""
    def key(i):
        np, ns = step_chime(p, s, i, wp, ws)
        return (abs(np - tp) + abs(ns - ts), i)
    return min(range(N_TUNES), key=key), 0.5


DEGEN_BOTS = [
    ('고정(1·2 교대)', bot_fixed),
    ('무작위', bot_random),
    ('첫 칸(유지)', bot_first),
    ('한 특징 탐욕(음높이만)', bot_pitch_greedy),
    ('집중(울림폭만)', bot_spread_focus),
    ('잡음0 규칙(즉시화음)', bot_zero_noise_immediate),
]


def run_candidate(days=None):
    return run_gate(
        name='바람 풍경(Chime Tune v1)',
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
