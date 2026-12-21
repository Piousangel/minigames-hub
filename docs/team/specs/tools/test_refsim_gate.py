# #627 공용 관문 하네스(refsim_gate.py) 단위 테스트(표준 라이브러리 unittest).
# 실행: python3 -m unittest docs/team/specs/tools/test_refsim_gate.py
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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
        # 사람형 50% → independent ③ 하한 = 1 / 0.5 = 2.0 > 1.3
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
        # 사람형 100%, 퇴화 10%(≤20%, 대 무작위 100%), ③ 1.00, ④ 42초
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


if __name__ == '__main__':
    unittest.main()
