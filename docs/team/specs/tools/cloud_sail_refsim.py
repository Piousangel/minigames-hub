# #627 신규 후보 2 — 구름 돛배(가칭 Cloud Sail, 관성 조타 + 2구간 예고 항로형) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/cloud_sail_refsim.py
# 규칙 v16(3줄):
#  1) 10구간 동안 매 라운드 5가지 조타(가속 a ∈ {0, -1, +1, -2, +2}: 키 방향 × 돛 세기 2축) 중 하나를 골라 횡위치 x·횡속도 v를 조절한다.
#  2) 배에는 관성(v' = clamp(v + a + 측풍, -4, +4), x' = x + v')이 있어 꺾임 1~2구간 전에 미리 감속해야 하며, 이번·다음 2구간의 부표 문(허용 폭 ±2)과 측풍이 미리 보인다.
#  3) 암초 경계(|x|≤11)를 넘지 않고 10구간 중 6개 이상의 부표 문을 통과하면 성공.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, h32  # noqa: E402
from refsim_gate import format_report, run_gate  # noqa: E402

ROUNDS = 10
REEF_LIMIT = 11
MAX_V = 4
GATE_TOL = 2
MIN_GATES = 6

# UI 자연 정렬: 0번(첫 칸) = 돛 유지(0), 약한 좌/우(±1), 강한 좌/우(±2)
STEERS = [0, -1, +1, -2, +2]
N_STEERS = len(STEERS)


def daily_course(day):
    """날짜별 10구간 이중 S자 구름 부표 항로(중심 x 좌표 10개). 가속 상한 ±2 때문에 두 정점(±6/∓6) 전 제동이 필수."""
    rng = Rng(h32('sail-course-v15', day))
    centers = []
    sign = 1 if (rng.next() % 2 == 0) else -1
    p1 = sign * 6                              # 3구간 첫 정점: ±6
    p2 = -sign * 6                             # 7구간 반대 정점: ∓6
    anchors = [0, sign * 3, p1, sign * 4, 0, -sign * 4, p2, -sign * 4, -sign * 1, sign * 2]
    for r, base in enumerate(anchors):
        jitter = (rng.next() % 3) - 1 if r in (1, 3, 4, 5, 7, 8) else 0
        centers.append(max(-8, min(8, base + jitter)))
    return centers


def round_wind(day, r, hist):
    """측풍: 50%는 잔잔(0), 나머지는 ±1(3구간부터 경로 의존 미세 변화)."""
    rng_b = Rng(h32('sail-wind-b-v9', day, r))
    t = rng_b.next() % 4
    w = 0 if t < 2 else (1 if t == 2 else -1)
    if r >= 2:
        rng_d = Rng(h32('sail-wind-d-v9', day, r, tuple(hist)))
        if rng_d.next() % 4 == 0:
            w += 1 if (rng_d.next() % 2 == 0) else -1
    return max(-1, min(1, w))


def step_boat(x, v, steer_idx, w):
    a = STEERS[steer_idx]
    nv = max(-MAX_V, min(MAX_V, v + a + w))
    nx = x + nv
    alive = abs(nx) <= REEF_LIMIT
    return nx, nv, alive


def play(day, policy, seed='a', known=None):
    course = daily_course(day)
    x, v = 0, 0
    hist = []
    rng = Rng(h32('sail-me-v1', day, seed))
    secs = 4.0
    alive = True
    gates_hit = 0
    last_hit = False
    dist_sum = 0
    survived = 0

    for r in range(ROUNDS):
        w = round_wind(day, r, hist)
        if known is not None:
            known[tuple(hist)] = w
        pick, think = policy(day, r, x, v, course, w, hist, rng, known)
        x, v, alive = step_boat(x, v, pick, w)
        hist.append(pick)
        secs += think + 1.3
        if not alive:
            break
        survived += 1
        err = abs(x - course[r])
        dist_sum += err
        hit = err <= GATE_TOL
        if hit:
            gates_hit += 1
        if r == ROUNDS - 1:
            last_hit = hit

    won = alive and (gates_hit >= MIN_GATES)
    sc = (1000 if won else 0) + gates_hit * 80 + survived * 25 - dist_sum * 5
    return won, sc, tuple(hist), secs


# ---- 사람형 / 관찰 상한 (2구간 예고 + 관성 제동 고려) ----
def eval_steer_lookahead(r, x, v, course, w, idx):
    """이번 구간 + 다음 2구간 예고 부표를 보고 관성까지 고려해 평가."""
    nx, nv, alive = step_boat(x, v, idx, w)
    if not alive:
        return -10000 - abs(nx) * 50
    c0 = course[r]
    e0 = abs(nx - c0)
    hit0 = 1 if e0 <= GATE_TOL else 0
    score0 = hit0 * 90 - e0 * 14 - max(0, abs(nx) - (REEF_LIMIT - 2)) * 20
    if r == ROUNDS - 1:
        return score0 + (220 if hit0 else -e0 * 25)

    # 다음 1~2구간 최선 도달 가치(예고된 course[r+1], course[r+2] 기준, 미래 측풍은 0 가정)
    best_future = -10**9
    for j in range(N_STEERS):
        nx1, nv1, al1 = step_boat(nx, nv, j, 0)
        if not al1:
            continue
        e1 = abs(nx1 - course[r + 1])
        h1 = 1 if e1 <= GATE_TOL else 0
        s1 = h1 * 80 - e1 * 12
        if r + 2 < ROUNDS:
            # 2구간 뒤까지 최선 조타
            best2 = -10**9
            for k in range(N_STEERS):
                nx2, nv2, al2 = step_boat(nx1, nv1, k, 0)
                if not al2:
                    continue
                e2 = abs(nx2 - course[r + 2])
                h2 = 1 if e2 <= GATE_TOL else 0
                s2 = h2 * 60 - e2 * 8 - abs(nv2) * 2
                if s2 > best2:
                    best2 = s2
            s1 += best2
        else:
            s1 += (120 if h1 else -e1 * 15)
        if s1 > best_future:
            best_future = s1
    return score0 + best_future


def make_human(noise=0.25):
    def pol(day, r, x, v, course, w, hist, rng, known=None):
        vals = [eval_steer_lookahead(r, x, v, course, w, i) for i in range(N_STEERS)]
        order = sorted(range(N_STEERS), key=lambda i: (-vals[i], i))
        pick = order[0] if (rng.rand() < (1.0 - noise) or len(order) == 1) else order[1]
        close = sum(1 for i in range(N_STEERS) if vals[i] >= vals[order[0]] - 25)
        return pick, 2.0 + 0.7 * close + 0.8 * rng.rand()
    return pol


human = make_human(0.25)
obs_upper = make_human(0.0)


def make_table(noise=0.25):
    base_human = make_human(noise)

    def pol(day, r, x, v, course, w, hist, rng, known):
        key = tuple(hist)
        if known and key in known:
            best_i = None
            best_v = -10**9
            for i in range(N_STEERS):
                nx, nv, alive = step_boat(x, v, i, w)
                if not alive:
                    continue
                nxt_key = key + (i,)
                if r + 1 < ROUNDS and nxt_key in known:
                    nw = known[nxt_key]
                    c0 = course[r]
                    e0 = abs(nx - c0)
                    s0 = (90 if e0 <= GATE_TOL else 0) - e0 * 14
                    v_next = max(eval_steer_lookahead(r + 1, nx, nv, course, nw, j) for j in range(N_STEERS))
                    val = s0 + v_next
                else:
                    val = eval_steer_lookahead(r, x, v, course, w, i)
                if val > best_v:
                    best_v = val
                    best_i = i
            if best_i is not None:
                return best_i, 1.4
        return base_human(day, r, x, v, course, w, hist, rng, known)

    return pol


table_bot = make_table(0.25)


# ---- 사전 등록 퇴화 봇 ----
def bot_fixed(day, r, x, v, course, w, hist, rng, known=None):
    # 고정: 약한 좌/우 교대(-1/+1)
    return (1 if r % 2 == 0 else 2), 0.5


def bot_random(day, r, x, v, course, w, hist, rng, known=None):
    return rng.next() % N_STEERS, 0.5


def bot_first(day, r, x, v, course, w, hist, rng, known=None):
    # 첫 칸: 0번(돛 유지)
    return 0, 0.5


def bot_pos_greedy(day, r, x, v, course, w, hist, rng, known=None):
    """한 특징 탐욕: 현재 위치 x'만 이번 부표 중심에 최대한 맞춤(관성 속도·다음 문 무시)."""
    c = course[r]
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w)
        return (0 if alive else 1, abs(nx - c), i)
    return min(range(N_STEERS), key=key), 0.5


def bot_brake_focus(day, r, x, v, course, w, hist, rng, known=None):
    """집중: 속도 |v'|만 0에 가깝게 유지(항로 중심 추적 무시)."""
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w)
        return (0 if alive else 1, abs(nv), abs(nx), i)
    return min(range(N_STEERS), key=key), 0.5


def bot_zero_noise_sign_steer(day, r, x, v, course, w, hist, rng, known=None):
    """잡음 0 단순 규칙 봇 A: 이번 부표 방향 부호만 보고 중간 세기(±2)로 조타(관성 무시 반사 규칙)."""
    diff = course[r] - x
    if diff >= 2:
        return 4, 0.5  # +2
    if diff <= -2:
        return 3, 0.5  # -2
    if diff == 1:
        return 2, 0.5  # +1
    if diff == -1:
        return 1, 0.5  # -1
    return 0, 0.5


def bot_zero_noise_myopic_gate(day, r, x, v, course, w, hist, rng, known=None):
    """잡음 0 단순 규칙 봇 B: 다음 구간 예고를 무시하고 이번 부표 중심 근접 + 속도 안정(1수 앞)."""
    c = course[r]
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w)
        return (0 if alive else 1, abs(nx - c) * 3 + abs(nv), i)
    return min(range(N_STEERS), key=key), 0.5


DEGEN_BOTS = [
    ('고정(좌우 약 교대)', bot_fixed),
    ('무작위', bot_random),
    ('첫 칸(돛 유지)', bot_first),
    ('한 특징 탐욕(위치만)', bot_pos_greedy),
    ('집중(속도 0 유지)', bot_brake_focus),
    ('잡음0 규칙A(부호조타)', bot_zero_noise_sign_steer),
    ('잡음0 규칙B(1수앞문)', bot_zero_noise_myopic_gate),
]


def run_candidate(days=None):
    return run_gate(
        name='구름 돛배(Cloud Sail v16)',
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
