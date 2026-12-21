# #627 신규 후보 2 — 구름 돛배(가칭 Cloud Sail, 관성 조타 + 구름 암초 섬 우회 + 2구간 예고) 참조 시뮬(문서 증거용, 제품 코드 아님).
# 실행: python3 docs/team/specs/tools/cloud_sail_refsim.py
# 규칙 v17(3줄):
#  1) 10구간 동안 매 라운드 5가지 조타(가속 a ∈ {0, -1, +1, -2, +2}: 키 방향 × 돛 세기 2축) 중 하나를 골라 횡위치 x·횡속도 v를 조절한다.
#  2) 배에는 관성(v' = clamp(v + a + 측풍, -4, +4), x' = x + v')이 있고, 이번·다음 2구간의 부표 문(±2)과 항로 중간 구름 암초 섬(폭 3칸, 접촉 시 즉시 난파)이 미리 보인다.
#  3) 외곽 암초(|x|≤11) 및 중간 구름 암초 섬에 부딪히지 않고 10구간 중 6개 이상의 부표 문을 통과하면 성공.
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

STEERS = [0, -1, +1, -2, +2]
N_STEERS = len(STEERS)


def daily_course(day):
    """날짜별 10구간 S자 항로(중심 x) + 중간 구름 암초 섬(reefs[r] = None 또는 (lo, hi)).
    암초 섬이 직선 코너 안쪽을 막아 1줄 직선 수식은 다음 구간 암초에 걸리거나 급선회로 부표를 놓친다.
    """
    rng = Rng(h32('sail-course-v17', day))
    sign = 1 if (rng.next() % 2 == 0) else -1
    p1 = sign * 6
    p2 = -sign * 6
    anchors = [0, sign * 3, p1, sign * 4, 0, -sign * 4, p2, -sign * 4, -sign * 1, sign * 2]
    centers = []
    for r, base in enumerate(anchors):
        jitter = (rng.next() % 3) - 1 if r in (1, 3, 4, 5, 7, 8) else 0
        centers.append(max(-8, min(8, base + jitter)))

    # 중간 암초 섬: 부표 문 밖(±3~±4 칸 떨어져 코너 안쪽을 막음) — 직진/과속 시 정면 충돌, 2구간 예고로 바깥쪽 우회 가능
    reefs = [None] * ROUNDS
    # r=2 정점(p1=±6) 직후 r=3의 안쪽(x=0..±2)에 암초가 놓이고, r=6 반대 정점 직후 r=7 안쪽에도 암초 배치
    for r in (2, 3, 6, 7):
        c = centers[r]
        # 부표 중심 c에서 원점 방향(안쪽)으로 4칸 떨어진 위치에 폭 3칸(±1) 암초(부표 구간 [c-2, c+2]과는 겹치지 않음)
        inward = -1 if c > 0 else 1
        rx = c + inward * 4
        reefs[r] = (rx - 1, rx + 1)
    # r=4(중앙 0 근처)에서는 직전 정점(p1) 쪽 과속 이탈 구역(c + sign*4)에 외곽 암초 배치
    reefs[4] = (centers[4] + sign * 4 - 1, centers[4] + sign * 4 + 1)
    reefs[8] = (centers[8] - sign * 4 - 1, centers[8] - sign * 4 + 1)
    return centers, reefs


def round_wind(day, r, hist):
    rng_b = Rng(h32('sail-wind-b-v17', day, r))
    t = rng_b.next() % 4
    w = 0 if t < 2 else (1 if t == 2 else -1)
    if r >= 2:
        rng_d = Rng(h32('sail-wind-d-v17', day, r, tuple(hist)))
        if rng_d.next() % 4 == 0:
            w += 1 if (rng_d.next() % 2 == 0) else -1
    return max(-1, min(1, w))


def hit_reef(nx, reef):
    return reef is not None and (reef[0] <= nx <= reef[1])


def step_boat(x, v, steer_idx, w, reef):
    a = STEERS[steer_idx]
    nv = max(-MAX_V, min(MAX_V, v + a + w))
    nx = x + nv
    alive = (abs(nx) <= REEF_LIMIT) and (not hit_reef(nx, reef))
    return nx, nv, alive


def play(day, policy, seed='a', known=None):
    course, reefs = daily_course(day)
    x, v = 0, 0
    hist = []
    rng = Rng(h32('sail-me-v17', day, seed))
    secs = 4.0
    alive = True
    gates_hit = 0
    dist_sum = 0
    survived = 0

    for r in range(ROUNDS):
        w = round_wind(day, r, hist)
        # Medium 1 수정: policy() 호출 후에만 known 기록
        pick, think = policy(day, r, x, v, course, reefs, w, hist, rng, known)
        if known is not None:
            known[tuple(hist)] = w
        x, v, alive = step_boat(x, v, pick, w, reefs[r])
        hist.append(pick)
        secs += think + 1.3
        if not alive:
            break
        survived += 1
        err = abs(x - course[r])
        dist_sum += err
        if err <= GATE_TOL:
            gates_hit += 1

    won = alive and (gates_hit >= MIN_GATES)
    sc = (1000 if won else 0) + gates_hit * 80 + survived * 25 - dist_sum * 5
    return won, sc, tuple(hist), secs


# ---- 사람형 / 관찰 상한 (2구간 예고 부표 + 암초 우회) ----
def eval_steer_lookahead(r, x, v, course, reefs, w, idx):
    nx, nv, alive = step_boat(x, v, idx, w, reefs[r])
    if not alive:
        return -10000 - abs(nx) * 50
    e0 = abs(nx - course[r])
    hit0 = 1 if e0 <= GATE_TOL else 0
    score0 = hit0 * 90 - e0 * 14 - max(0, abs(nx) - (REEF_LIMIT - 2)) * 20
    if r == ROUNDS - 1:
        return score0

    best_future = -10**9
    for j in range(N_STEERS):
        nx1, nv1, al1 = step_boat(nx, nv, j, 0, reefs[r + 1])
        if not al1:
            continue
        e1 = abs(nx1 - course[r + 1])
        s1 = (80 if e1 <= GATE_TOL else 0) - e1 * 12
        if r + 2 < ROUNDS:
            best2 = -10**9
            for k in range(N_STEERS):
                nx2, nv2, al2 = step_boat(nx1, nv1, k, 0, reefs[r + 2])
                if not al2:
                    continue
                e2 = abs(nx2 - course[r + 2])
                s2 = (60 if e2 <= GATE_TOL else 0) - e2 * 8 - abs(nv2) * 2
                if s2 > best2:
                    best2 = s2
            if best2 == -10**9:
                s1 = -8000
            else:
                s1 += best2
        if s1 > best_future:
            best_future = s1
    if best_future == -10**9:
        return -9000
    return score0 + best_future


def make_human(noise=0.25):
    def pol(day, r, x, v, course, reefs, w, hist, rng, known=None):
        vals = [eval_steer_lookahead(r, x, v, course, reefs, w, i) for i in range(N_STEERS)]
        order = sorted(range(N_STEERS), key=lambda i: (-vals[i], i))
        pick = order[0] if (rng.rand() < (1.0 - noise) or len(order) == 1) else order[1]
        close = sum(1 for i in range(N_STEERS) if vals[i] >= vals[order[0]] - 25)
        return pick, 2.0 + 0.7 * close + 0.8 * rng.rand()
    return pol


human = make_human(0.25)
obs_upper = make_human(0.0)


def make_table(noise=0.25):
    base_human = make_human(noise)

    def pol(day, r, x, v, course, reefs, w, hist, rng, known):
        key = tuple(hist)
        if known and key in known:
            best_i = None
            best_v = -10**9
            for i in range(N_STEERS):
                nx, nv, alive = step_boat(x, v, i, w, reefs[r])
                if not alive:
                    continue
                nxt_key = key + (i,)
                if r + 1 < ROUNDS and nxt_key in known:
                    nw = known[nxt_key]
                    e0 = abs(nx - course[r])
                    s0 = (90 if e0 <= GATE_TOL else 0) - e0 * 14
                    val = s0 + max(eval_steer_lookahead(r + 1, nx, nv, course, reefs, nw, j) for j in range(N_STEERS))
                else:
                    val = eval_steer_lookahead(r, x, v, course, reefs, w, i)
                if val > best_v:
                    best_v = val
                    best_i = i
            if best_i is not None:
                return best_i, 1.4
        return base_human(day, r, x, v, course, reefs, w, hist, rng, known)

    return pol


table_bot = make_table(0.25)


# ---- 사전 등록 퇴화 봇 (중복 제거 + 감사 제시 적대적 잡음 0 규칙 전부 추가) ----
def bot_fixed(day, r, x, v, course, reefs, w, hist, rng, known=None):
    return (1 if r % 2 == 0 else 2), 0.5


def bot_random(day, r, x, v, course, reefs, w, hist, rng, known=None):
    return rng.next() % N_STEERS, 0.5


def bot_first(day, r, x, v, course, reefs, w, hist, rng, known=None):
    return 0, 0.5


def bot_pos_greedy(day, r, x, v, course, reefs, w, hist, rng, known=None):
    c = course[r]
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w, reefs[r])
        return (0 if alive else 1, abs(nx - c), i)
    return min(range(N_STEERS), key=key), 0.5


def bot_brake_focus(day, r, x, v, course, reefs, w, hist, rng, known=None):
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w, reefs[r])
        return (0 if alive else 1, abs(nv), abs(nx), i)
    return min(range(N_STEERS), key=key), 0.5


def bot_zero_noise_sign_steer(day, r, x, v, course, reefs, w, hist, rng, known=None):
    diff = course[r] - x
    if diff >= 2:
        return 4, 0.5
    if diff <= -2:
        return 3, 0.5
    if diff == 1:
        return 2, 0.5
    if diff == -1:
        return 1, 0.5
    return 0, 0.5


def bot_hit_then_brake(day, r, x, v, course, reefs, w, hist, rng, known=None):
    """감사 제시 0-룩어헤드 1줄 규칙(hit_then_brake): 이번 문 ±2 진입 우선 후 |nv| 최소."""
    c0 = course[r]
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w, reefs[r])
        hit = 0 if abs(nx - c0) <= GATE_TOL else 1
        return (0 if alive else 1, hit, abs(nv), abs(nx - c0), i)
    return min(range(N_STEERS), key=key), 0.5


def bot_vis_1line(day, r, x, v, course, reefs, w, hist, rng, known=None):
    """감사 제시 가시 예고 1줄 수식: abs(nx - c0) + abs(nx + nv - c1) 최소(이번 구간 안전 우선)."""
    c0 = course[r]
    c1 = course[r + 1] if r + 1 < ROUNDS else c0
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w, reefs[r])
        return (0 if alive else 1, abs(nx - c0) + abs(nx + nv - c1), i)
    return min(range(N_STEERS), key=key), 0.5


def bot_vis_2line(day, r, x, v, course, reefs, w, hist, rng, known=None):
    """적대적 2구간 직선 1줄 수식: abs(nx-c0) + abs(nx+nv-c1) + abs(nx+2*nv-c2) 최소."""
    c0 = course[r]
    c1 = course[r + 1] if r + 1 < ROUNDS else c0
    c2 = course[r + 2] if r + 2 < ROUNDS else c1
    def key(i):
        nx, nv, alive = step_boat(x, v, i, w, reefs[r])
        return (0 if alive else 1, abs(nx - c0) + abs(nx + nv - c1) + abs(nx + 2 * nv - c2), i)
    return min(range(N_STEERS), key=key), 0.5


DEGEN_BOTS = [
    ('고정(좌우 약 교대)', bot_fixed),
    ('무작위', bot_random),
    ('첫 칸(돛 유지)', bot_first),
    ('한 특징 탐욕(위치만)', bot_pos_greedy),
    ('집중(속도 0 유지)', bot_brake_focus),
    ('잡음0 규칙A(부호조타)', bot_zero_noise_sign_steer),
    ('잡음0 규칙B(hit_then_brake)', bot_hit_then_brake),
    ('잡음0 규칙C(가시예고1줄)', bot_vis_1line),
    ('잡음0 규칙D(가시예고2줄)', bot_vis_2line),
]


def run_candidate(days=None):
    return run_gate(
        name='구름 돛배(Cloud Sail v17)',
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
