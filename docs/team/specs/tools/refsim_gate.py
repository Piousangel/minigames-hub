# #627(D-1211-02) 신규 후보 v2 사전 측정 공용 관문 하네스(문서 증거용, 제품 코드 아님). 표준 라이브러리만.
# 거름 순서: ② 퇴화 봇(≤20% + 허수아비 검사) → 사람형 p·격차(#603 관찰 상한 사전 거름) → ③ 하한(시드 유형) → 정답표 2회차(≤1.3) → ④ 모형(30~60초)
# 실행(선례 재현 검증): python3 docs/team/specs/tools/refsim_gate.py --verify-precedents
from __future__ import annotations

import os
import sys
from dataclasses import dataclass, field

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import day_keys, digest, median, pct  # noqa: E402

DEGEN_MAX = 0.20
OBS_GAP_MIN = 0.10
RETRY_MAX = 1.30
TIME_MIN = 30.0
TIME_MAX = 60.0
STRAWMAN_MIN = 0.50
NOISE_GRID = (0.10, 0.15, 0.20, 0.25, 0.30, 0.35)


@dataclass
class GateResult:
    name: str
    seed_type: str  # 'independent' | 'dependent'
    hash1: str
    hash2: str
    det_ok: bool
    degen_rates: dict = field(default_factory=dict)
    degen_vs_rand: dict = field(default_factory=dict)
    strawman_ok: bool = True
    strawman_failures: list = field(default_factory=list)
    worst_degen_name: str = ''
    worst_degen_rate: float = 0.0
    degen_ok: bool = False
    human_p: float = 0.0
    obs_upper: float = 0.0
    human_gap: float = 0.0
    obs_gap: float = 0.0
    obs_prefilter_ok: bool = False
    retry_lower_bound: float = float('inf')
    retry_lower_ok: bool = False
    retry_best2_rate: float = 0.0
    retry_gain: float = float('inf')
    retry_ok: bool = False
    retry_best4_gain: float = float('inf')
    median_secs: float = 0.0
    time_ok: bool = False
    stopped_at: str = ''
    sensitivity: dict = field(default_factory=dict)
    boundary_noise: float | None = None
    all_sim_gates_ok: bool = False


def compare_vs_random(scores, rand_scores):
    """같은 364일 시드에서 봇 점수(또는 마진)가 무작위보다 나은 비율(승 + 0.5×무)."""
    n = len(scores)
    wins = sum(1 for a, b in zip(scores, rand_scores) if a > b)
    ties = sum(1 for a, b in zip(scores, rand_scores) if a == b)
    return (wins + 0.5 * ties) / n, wins, ties, n - wins - ties


def run_gate(
    *,
    name,
    seed_type,
    play_fn,
    human_fn,
    obs_fn,
    table_fn,
    degen_bots,
    random_bot_name='무작위',
    human_noise_factory=None,
    table_noise_factory=None,
    days=None,
    early_stop=False,
    run_sensitivity=True,
    strawman_exempt=None,
):
    """
    표준 거름 순서(② → 사람형 p·격차 → ③ 하한 → 정답표 2회차 → ④ 모형) + ① 결정성 2회.
    play_fn(day, policy, seed='a', known=None) -> (won: bool, score: int|float, trace, secs: float)
    """
    if days is None:
        days = day_keys()
    n = len(days)
    exempt = set(strawman_exempt or ()) | {random_bot_name}

    # --- 1단계: ② 퇴화 봇 (사전 등록 전체) ---
    degen_rates = {}
    degen_scores = {}
    for bname, pol in degen_bots:
        wins = 0
        scores = []
        for d in days:
            won, sc, _trace, _secs = play_fn(d, pol, 'a', None)
            wins += int(bool(won))
            scores.append(sc)
        degen_rates[bname] = wins / n
        degen_scores[bname] = scores

    degen_vs_rand = {}
    strawman_failures = []
    rand_scores = degen_scores.get(random_bot_name)
    if rand_scores is not None:
        for bname, scores in degen_scores.items():
            if bname == random_bot_name:
                degen_vs_rand[bname] = (0.5, 0, n, 0)
                continue
            rate, w, t, l = compare_vs_random(scores, rand_scores)
            degen_vs_rand[bname] = (rate, w, t, l)
            if bname not in exempt and rate <= STRAWMAN_MIN:
                strawman_failures.append((bname, rate))
    strawman_ok = len(strawman_failures) == 0

    worst_name = max(degen_rates, key=degen_rates.get)
    worst_rate = degen_rates[worst_name]
    degen_ok = (worst_rate <= DEGEN_MAX) and strawman_ok

    # --- 2단계: 사람형 p · 격차 · #603 관찰 상한 사전 거름 + ① 결정성 2회 ---
    det1, det2, times = [], [], []
    h_wins = 0
    for d in days:
        won, sc, trace, secs = play_fn(d, human_fn, 'a', None)
        h_wins += int(bool(won))
        det1.append((d, bool(won), sc, trace))
        times.append(secs)
    for d in days:
        won, sc, trace, _ = play_fn(d, human_fn, 'a', None)
        det2.append((d, bool(won), sc, trace))
    h1, h2 = digest(det1), digest(det2)
    det_ok = h1 == h2
    human_p = h_wins / n

    obs_wins = 0
    for d in days:
        won, *_ = play_fn(d, obs_fn, 'a', None)
        obs_wins += int(bool(won))
    obs_upper = obs_wins / n
    human_gap = human_p - worst_rate
    obs_gap = obs_upper - worst_rate
    obs_prefilter_ok = obs_gap >= OBS_GAP_MIN

    res = GateResult(
        name=name,
        seed_type=seed_type,
        hash1=h1,
        hash2=h2,
        det_ok=det_ok,
        degen_rates=degen_rates,
        degen_vs_rand=degen_vs_rand,
        strawman_ok=strawman_ok,
        strawman_failures=strawman_failures,
        worst_degen_name=worst_name,
        worst_degen_rate=worst_rate,
        degen_ok=degen_ok,
        human_p=human_p,
        obs_upper=obs_upper,
        human_gap=human_gap,
        obs_gap=obs_gap,
        obs_prefilter_ok=obs_prefilter_ok,
        median_secs=median(times),
        time_ok=(TIME_MIN <= median(times) <= TIME_MAX),
    )

    if early_stop and not obs_prefilter_ok:
        res.stopped_at = '사전 거름(관찰 상한−최고 퇴화 <10%p)'
        return res

    # --- 3단계: ③ 하한 (시드 유형 거름) ---
    if seed_type == 'independent':
        # 시드가 입력과 무관하면 2판 정답표는 이론상 100% → ③ = 1/p (p ≥ 77% 필요)
        res.retry_lower_bound = (1.0 / human_p) if human_p > 0 else float('inf')
    elif seed_type == 'dependent':
        # 시드가 입력에 의존하면 정답표 없이 사람형 2판 최고 ÷ 첫 판이 하한
        b2_no_table = 0
        for d in days:
            s1, *_ = play_fn(d, human_fn, 'a', None)
            s2, *_ = play_fn(d, human_fn, 'b', None)
            b2_no_table += int(bool(s1 or s2))
        res.retry_lower_bound = (b2_no_table / n) / human_p if human_p > 0 else float('inf')
    else:
        raise ValueError(f'unknown seed_type: {seed_type}')

    res.retry_lower_ok = res.retry_lower_bound <= RETRY_MAX
    if early_stop and not res.retry_lower_ok:
        res.stopped_at = '③ 하한(>1.30)'
        return res

    # --- 4단계: 정답표 2회차 (③ 본 측정) ---
    b2 = 0
    b4 = 0
    for d in days:
        known = {}
        s1, *_ = play_fn(d, human_fn, 'a', known)
        s2, *_ = play_fn(d, table_fn, 'b', known)
        b2 += int(bool(s1 or s2))
        s3, *_ = play_fn(d, table_fn, 'c', known)
        s4, *_ = play_fn(d, table_fn, 'd', known)
        b4 += int(bool(s1 or s2 or s3 or s4))
    res.retry_best2_rate = b2 / n
    res.retry_gain = res.retry_best2_rate / human_p if human_p > 0 else float('inf')
    res.retry_best4_gain = (b4 / n) / human_p if human_p > 0 else float('inf')
    res.retry_ok = res.retry_gain <= RETRY_MAX

    # --- 기록 전용: 사람형 잡음 0.10~0.35 민감도 · ③ 경계 잡음 ---
    if run_sensitivity and human_noise_factory is not None:
        boundary = None
        for eps in NOISE_GRID:
            h_pol = human_noise_factory(eps)
            t_pol = table_noise_factory(eps) if table_noise_factory is not None else table_fn
            w1 = 0
            wb2 = 0
            for d in days:
                known = {}
                s1, *_ = play_fn(d, h_pol, 'a', known)
                s2, *_ = play_fn(d, t_pol, 'b', known)
                w1 += int(bool(s1))
                wb2 += int(bool(s1 or s2))
            p_eps = w1 / n
            g_eps = (wb2 / n) / p_eps if p_eps > 0 else float('inf')
            res.sensitivity[eps] = (p_eps, g_eps)
            if g_eps <= RETRY_MAX:
                boundary = eps
        res.boundary_noise = boundary

    res.all_sim_gates_ok = res.det_ok and res.degen_ok and res.obs_prefilter_ok and res.retry_ok and res.time_ok
    return res


def format_report(res: GateResult):
    lines = [
        f'=== {res.name} (시드: {res.seed_type}) ===',
        f'① 결정성: run1 {res.hash1} · run2 {res.hash2} → {"같음(통과)" if res.det_ok else "다름(실패)"}',
        '② 퇴화 봇 (≤20% · 허수아비 검사 대 무작위 >50%):',
    ]
    for bname, rate in res.degen_rates.items():
        vr = res.degen_vs_rand.get(bname)
        vr_txt = f' · 대 무작위 {pct(vr[0])} ({vr[1]}승 {vr[2]}무 {vr[3]}패)' if vr else ''
        lines.append(f'   - {bname:>18}: {pct(rate)}{vr_txt}')
    lines.append(
        f'   퇴화 최대: {res.worst_degen_name} {pct(res.worst_degen_rate)} '
        f'(≤20% {"통과" if res.worst_degen_rate <= DEGEN_MAX else "실패"}) · '
        f'허수아비 검사 {"통과" if res.strawman_ok else "실패 " + str(res.strawman_failures)}'
    )
    lines.append(
        f'사람형(1순위 0.75): {pct(res.human_p)} · 관찰 상한(잡음 0): {pct(res.obs_upper)} · '
        f'사람형 격차 {100 * res.human_gap:+.1f}%p · 상한 격차 {100 * res.obs_gap:+.1f}%p '
        f'(#603 사전 거름 ≥10%p {"통과" if res.obs_prefilter_ok else "실패"})'
    )
    if res.stopped_at:
        lines.append(f'조기 중단: {res.stopped_at}')
        return '\n'.join(lines)
    lines.append(
        f'③ 하한({res.seed_type}): {res.retry_lower_bound:.2f}배 '
        f'(≤1.30 {"통과" if res.retry_lower_ok else "실패"})'
    )
    lines.append(
        f'③ 정답표 2판 최고 ÷ 첫 판: {res.retry_gain:.2f}배 '
        f'(2판 최고 {pct(res.retry_best2_rate)}, ≤1.30 {"통과" if res.retry_ok else "실패"}) · '
        f'4판 최고 {res.retry_best4_gain:.2f}배'
    )
    lines.append(
        f'④ 한 판 중앙(모형): {res.median_secs:.1f}초 '
        f'(30~60 {"통과" if res.time_ok else "실패"})'
    )
    if res.sensitivity:
        sens_parts = [f'{eps:.2f}:{pct(p)}/{g:.2f}x' for eps, (p, g) in res.sensitivity.items()]
        bnd = f'{res.boundary_noise:.2f}' if res.boundary_noise is not None else '없음(<0.10)'
        lines.append(f'민감도(잡음:첫판/③): ' + ' · '.join(sens_parts) + f' | ③ 경계 잡음: {bnd}')
    lines.append(f'시뮬 관문 ①~④ 종합: {"통과" if res.all_sim_gates_ok else "미통과"}')
    return '\n'.join(lines)


def verify_precedents():
    """#602/#603 선례 해시 3개(34b4649040ca · ab43d8ecbf56 · 8e44e5fe16fa)와 ③ 1.48·1.52 재현 검증."""
    import dice_draft_refsim as dd
    import nudge_count_refsim as nc

    expected = {
        'nudge_v0': ('34b4649040ca', 1.48),
        'nudge_v1': ('ab43d8ecbf56', 1.36),
        'dice_v0': ('8e44e5fe16fa', 1.52),
    }

    checks = []

    # 1) nudge_count v0
    nc.NO_REPEAT = False
    r0, h0a, h0b, t0 = nc.run_all()
    g0 = r0['정답표 2판 최고'] / r0['사람형']
    # 하네스 ③ 하한(정답표 없이 사람형 2판 최고 ÷ 첫 판)도 함께 산출
    days = day_keys()
    lb0 = sum(int(nc.play(d, nc.human, 'a')[0] or nc.play(d, nc.human, 'b')[0]) for d in days) / len(days) / r0['사람형']
    checks.append(('nudge_v0', h0a, h0b, g0, lb0, max(v for k, v in r0.items() if k != '사람형' and not k.startswith('정답표')), median(t0)))

    # 2) nudge_count v1
    nc.NO_REPEAT = True
    r1, h1a, h1b, t1 = nc.run_all()
    g1 = r1['정답표 2판 최고'] / r1['사람형']
    lb1 = sum(int(nc.play(d, nc.human, 'a')[0] or nc.play(d, nc.human, 'b')[0]) for d in days) / len(days) / r1['사람형']
    checks.append(('nudge_v1', h1a, h1b, g1, lb1, max(v for k, v in r1.items() if k != '사람형' and not k.startswith('정답표')), median(t1)))

    # 3) dice_draft v0
    rd, hda, hdb, td = dd.run_all()
    gd = rd['정답표 2회차'] / rd['사람형']
    lbd = sum(int(dd.play(d, dd.human, 'a')[0] or dd.play(d, dd.human, 'b')[0]) for d in days) / len(days) / rd['사람형']
    checks.append(('dice_v0', hda, hdb, gd, lbd, max(v for k, v in rd.items() if k not in ('사람형', '정답표 2회차')), median(td)))

    ok_all = True
    print('#602/#603 선례 재현 검증 (refsim_gate.py)')
    for key, ha, hb, g, lb, degen_max, m_sec in checks:
        exp_h, exp_g = expected[key]
        h_ok = (ha == hb == exp_h)
        g_ok = (round(g, 2) == exp_g)
        ok = h_ok and g_ok
        ok_all = ok_all and ok
        print(
            f'- {key:>8}: 해시 {ha}=={hb} (기대 {exp_h} {"✓" if h_ok else "✗"}) · '
            f'② 최대 {pct(degen_max)} · ③ 하한 {lb:.2f}배 · '
            f'③ 정답표 {g:.2f}배 (기대 {exp_g:.2f} {"✓" if g_ok else "✗"}) · ④ {m_sec:.1f}초'
        )
    print('결과:', '전부 재현 성공' if ok_all else '재현 실패')
    return ok_all


if __name__ == '__main__':
    if '--verify-precedents' in sys.argv:
        sys.exit(0 if verify_precedents() else 1)
    print('사용법: python3 docs/team/specs/tools/refsim_gate.py --verify-precedents')
