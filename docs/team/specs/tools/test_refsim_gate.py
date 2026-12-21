# #627 공용 관문 하네스(refsim_gate.py) 단위 테스트(표준 라이브러리 unittest).
# 실행: python3 -m unittest docs/team/specs/tools/test_refsim_gate.py
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, h32  # noqa: E402
from refsim_gate import compare_vs_random, format_report, run_gate  # noqa: E402


class TestRefsimGate(unittest.TestCase):
    def _dummy_game(self, *, seed_type='dependent', human_win_mod=1, degen_win_mod=10,
                    obs_win_mod=1, sec=42.0):
        # 단순 결정적 토이 환경: 각 봇의 점수·성공률을 정밀 제어해 거름 순서와 판정을 검증
        def play(day, policy, seed='a', known=None):
            idx = int(day.replace('-', ''))
            tag = policy(day, idx, seed, known)
            if known is not None:
                known[day] = idx
            if tag == 'human':
                won = (idx % human_win_mod == 0) if human_win_mod > 0 else False
                return won, (100 if won else 60), (tag, seed), sec
            if tag == 'obs':
                won = (idx % obs_win_mod == 0) if obs_win_mod > 0 else False
                return won, (110 if won else 70), (tag, seed), sec
            if tag == 'table':
                won = True if (known and day in known) else (idx % human_win_mod == 0)
                return won, (105 if won else 60), (tag, seed), sec
            if tag == 'rand':
                return False, 10, (tag, seed), sec
            if tag == 'degen_strong':
                won = (idx % degen_win_mod == 0) if degen_win_mod > 0 else False
                return won, 40, (tag, seed), sec
            if tag == 'degen_straw':
                return False, 5, (tag, seed), sec
            raise ValueError(tag)

        return play

    def test_compare_vs_random(self):
        rate, w, t, l = compare_vs_random([10, 20, 30, 5], [5, 20, 10, 10])
        self.assertEqual((w, t, l), (2, 1, 1))
        self.assertAlmostEqual(rate, 2.5 / 4)

    def test_strawman_failure_detected(self):
        days = [f'2027-01-{i:02d}' for i in range(1, 21)]
        play = self._dummy_game(human_win_mod=1, degen_win_mod=0)
        res = run_gate(
            name='straw-check',
            seed_type='dependent',
            play_fn=play,
            human_fn=lambda *a: 'human',
            obs_fn=lambda *a: 'obs',
            table_fn=lambda *a: 'table',
            degen_bots=[
                ('무작위', lambda *a: 'rand'),
                ('허수아비 봇', lambda *a: 'degen_straw'),
            ],
            days=days,
            run_sensitivity=False,
        )
        self.assertFalse(res.strawman_ok)
        self.assertFalse(res.degen_ok)
        self.assertEqual(res.strawman_failures[0][0], '허수아비 봇')

    def test_early_stop_on_obs_prefilter(self):
        days = [f'2027-01-{i:02d}' for i in range(1, 21)]
        play = self._dummy_game(human_win_mod=2, obs_win_mod=2, degen_win_mod=2)
        res = run_gate(
            name='prefilter-stop',
            seed_type='dependent',
            play_fn=play,
            human_fn=lambda *a: 'human',
            obs_fn=lambda *a: 'obs',
            table_fn=lambda *a: 'table',
            degen_bots=[
                ('무작위', lambda *a: 'rand'),
                ('단순 규칙', lambda *a: 'degen_strong'),
            ],
            days=days,
            early_stop=True,
            run_sensitivity=False,
        )
        self.assertFalse(res.obs_prefilter_ok)
        self.assertIn('사전 거름', res.stopped_at)

    def test_independent_seed_lower_bound(self):
        days = [f'2027-01-{i:02d}' for i in range(1, 21)]
        play = self._dummy_game(seed_type='independent', human_win_mod=2, obs_win_mod=1, degen_win_mod=0)
        res = run_gate(
            name='indep-lb',
            seed_type='independent',
            play_fn=play,
            human_fn=lambda *a: 'human',
            obs_fn=lambda *a: 'obs',
            table_fn=lambda *a: 'table',
            degen_bots=[
                ('무작위', lambda *a: 'rand'),
                ('단순 규칙', lambda *a: 'degen_strong'),
            ],
            days=days,
            early_stop=True,
            run_sensitivity=False,
        )
        self.assertAlmostEqual(res.retry_lower_bound, 2.0)
        self.assertFalse(res.retry_lower_ok)
        self.assertIn('③ 하한', res.stopped_at)

    def test_full_pass_pipeline(self):
        days = [f'2027-01-{i:02d}' for i in range(1, 21)]
        play = self._dummy_game(human_win_mod=1, obs_win_mod=1, degen_win_mod=10, sec=42.0)
        res = run_gate(
            name='pass-case',
            seed_type='dependent',
            play_fn=play,
            human_fn=lambda *a: 'human',
            obs_fn=lambda *a: 'obs',
            table_fn=lambda *a: 'table',
            degen_bots=[
                ('무작위', lambda *a: 'rand'),
                ('단순 규칙', lambda *a: 'degen_strong'),
            ],
            days=days,
            run_sensitivity=False,
        )
        self.assertTrue(res.det_ok)
        self.assertTrue(res.strawman_ok)
        self.assertTrue(res.degen_ok)
        self.assertTrue(res.obs_prefilter_ok)
        self.assertTrue(res.retry_lower_ok)
        self.assertTrue(res.retry_ok)
        self.assertTrue(res.time_ok)
        self.assertTrue(res.all_sim_gates_ok)
        self.assertIn('시뮬 관문 ①~④ 종합: 통과', format_report(res))

    def test_unvisited_branch_triggers_base_human_fallback_and_eps_sensitivity(self):
        """Medium 1 회귀 검사: policy() 호출 후에만 known 기록 → 2회차 미방문 분기에서 base_human 폴백 실행 + eps 변화 반영."""
        days = [f'2027-02-{i:02d}' for i in range(1, 29)]
        fallback_calls = []

        # 2라운드 분기 게임: 1라운드는 항상 0 또는 1 선택, 2라운드는 1라운드와 다른 분기 진입 시 known에 없어야 함
        def play(day, policy, seed='a', known=None):
            rng = Rng(h32('branch-test', day, seed))
            hist = []
            for r in range(2):
                move = policy(day, r, hist, rng, known)
                # 반드시 policy() 호출 이후에 기록
                if known is not None:
                    known[tuple(hist)] = r + 1
                hist.append(move)
            # 정답은 (1, 1)
            won = (hist == [1, 1])
            return won, (100 if won else 10), tuple(hist), 40.0

        def make_human(eps):
            def pol(day, r, hist, rng, known=None):
                # eps 확률로 0(오답), 1-eps 확률로 1(정답)
                return 0 if rng.rand() < eps else 1
            return pol

        def make_table(eps):
            base = make_human(eps)

            def pol(day, r, hist, rng, known):
                key = tuple(hist)
                if known and key in known:
                    # 1라운드에서 0을 뒀던 판이라면 2회차 1라운드에 1로 분기
                    if r == 0:
                        return 1
                    return 1
                fallback_calls.append((day, r, key, eps))
                return base(day, r, hist, rng, known)

            return pol

        res = run_gate(
            name='fallback-check',
            seed_type='dependent',
            play_fn=play,
            human_fn=make_human(0.25),
            obs_fn=make_human(0.0),
            table_fn=make_table(0.25),
            degen_bots=[
                ('무작위', lambda d, r, h, rng, k=None: rng.next() % 2),
                ('항상1-오류', lambda d, r, h, rng, k=None: 0),
            ],
            human_noise_factory=make_human,
            table_noise_factory=make_table,
            days=days,
            run_sensitivity=True,
        )
        # 1회차에서 (0, ...) 경로를 탄 날은 2회차 r=0에서 1로 분기하므로 r=1에서 key=(1,)이 미방문 → fallback 반드시 호출!
        unvisited_r1 = [c for c in fallback_calls if c[1] == 1 and c[2] == (1,)]
        self.assertGreater(len(unvisited_r1), 0, '2회차 미방문 분기에서 base_human 폴백이 호출되어야 한다')
        # eps=0.10과 eps=0.35에서 2판 최고 성공률 또는 첫 판 성공률이 실제로 달라져야 함
        p_low, g_low = res.sensitivity[0.10]
        p_high, g_high = res.sensitivity[0.35]
        self.assertNotEqual((p_low, round(g_low, 4)), (p_high, round(g_high, 4)))

    def test_real_sims_record_known_after_policy_and_hit_fallback(self):
        """실제 4종 시뮬 모두 policy() 호출 후에만 known을 기록하고, 2회차 미방문 분기에서 폴백·eps 민감도가 작동함을 검증."""
        import chime_tune_refsim as ct
        import cloud_sail_refsim as cs
        import dew_canal_refsim as dc
        import tea_steep_refsim as ts

        sample_days = [f'2027-01-{i:02d}' for i in range(4, 24)]
        for mod_name, mod in [('tea_steep', ts), ('cloud_sail', cs), ('dew_canal', dc), ('chime_tune', ct)]:
            # 1) 1회차 policy() 호출 시점에 현재 hist가 known에 미리 들어있으면 안 됨
            pre_recorded = []

            def spy_policy(*args):
                # 모든 시뮬에서 hist는 끝에서 3번째, known은 마지막 인자
                hist = args[-3]
                known = args[-1]
                if known is not None and tuple(hist) in known:
                    pre_recorded.append((mod_name, tuple(hist)))
                return mod.human(*args)

            for d in sample_days[:5]:
                known = {}
                mod.play(d, spy_policy, 'a', known)
                self.assertGreater(len(known), 0, f'{mod_name}: 1회차 뒤 known 기록이 비어 있음')
            self.assertEqual(pre_recorded, [], f'{mod_name}: policy() 호출 전 known 선기록 검출')

            # 2) 2회차 table_bot이 미방문 분기에서 base_human 폴백을 실제로 호출하는지 검증
            fallback_hits = 0
            orig_make_human = mod.make_human

            def counting_make_human(eps):
                inner = orig_make_human(eps)

                def wrapped(*args):
                    nonlocal fallback_hits
                    fallback_hits += 1
                    return inner(*args)

                return wrapped

            try:
                mod.make_human = counting_make_human
                t_low = mod.make_table(0.10)
                t_high = mod.make_table(0.35)
            finally:
                mod.make_human = orig_make_human

            traces_low, traces_high = [], []
            for d in sample_days:
                k1 = {}
                mod.play(d, mod.human, 'a', k1)
                k2 = dict(k1)
                _, _, tr_l, _ = mod.play(d, t_low, 'b', k1)
                _, _, tr_h, _ = mod.play(d, t_high, 'b', k2)
                traces_low.append(tr_l)
                traces_high.append(tr_h)

            self.assertGreater(fallback_hits, 0, f'{mod_name}: 2회차 미방문 분기 base_human 폴백 미호출')
            self.assertNotEqual(traces_low, traces_high, f'{mod_name}: eps 변화(0.10 vs 0.35)가 2회차 결과에 반영 안 됨')


if __name__ == '__main__':
    unittest.main()
