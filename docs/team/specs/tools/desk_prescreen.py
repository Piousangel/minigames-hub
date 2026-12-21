# #627 책상 6 중 사전 거름 탈락 후보 2종(후보 5·6)의 시드 유형·③ 하한·#603 사전 거름 실측 스크립트.
# 실행: python3 docs/team/specs/tools/desk_prescreen.py
#  - 후보 5: 별우물 소리 자물쇠 (independent 시드 — 링 0..7 × 깊이 1..3 = 24조합, 3회 확인 → ③ = 1/p, p ≥ 77% 미달 확인)
#  - 후보 6: 구름 우편 교환 (dependent 시드 — 2축 9칸 × 친구 4명 동시 배정 → #603 관찰 상한 사전 거름 및 ③ 하한 탈락 확인)
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refsim_common import Rng, day_keys, h32, pct  # noqa: E402


def screen_star_lock():
    """후보 5: 별우물 소리 자물쇠(링 0..7 × 깊이 1..3 = 24조합, 3회 확인, 단서=축별 거리 합만, independent 시드)."""
    days = day_keys()
    all_codes = [(a, b) for a in range(8) for b in range(3)]

    def clue(guess, secret):
        da = min((guess[0] - secret[0]) % 8, (secret[0] - guess[0]) % 8)
        db = abs(guess[1] - secret[1])
        return da + db

    def play_lock(day, noise, seed='a'):
        rng_s = Rng(h32('star-lock-sec-v2', day))
        secret = all_codes[rng_s.next() % len(all_codes)]
        rng = Rng(h32('star-lock-me-v2', day, seed))
        cands = list(all_codes)
        for _turn in range(3):
            scored = []
            for g in cands:
                buckets = {}
                for c in cands:
                    k = clue(g, c)
                    buckets[k] = buckets.get(k, 0) + 1
                scored.append((max(buckets.values()), g))
            scored.sort(key=lambda x: (x[0], x[1]))
            if len(scored) == 1 or rng.rand() < (1.0 - noise):
                pick = scored[0][1]
            else:
                pick = scored[1][1]
            if pick == secret:
                return True
            d = clue(pick, secret)
            cands = [c for c in cands if c != pick and clue(pick, c) == d]
            if not cands:
                return False
        return False

    p_human = sum(play_lock(d, 0.25) for d in days) / len(days)
    p_obs = sum(play_lock(d, 0.0) for d in days) / len(days)
    p_rand = sum(
        any(all_codes[Rng(h32('star-rand-v2', d, t)).next() % 24] == all_codes[Rng(h32('star-lock-sec-v2', d)).next() % 24] for t in range(3))
        for d in days
    ) / len(days)
    lb = 1.0 / p_human if p_human > 0 else float('inf')
    verdict = '탈락(③ 하한 > 1.30)' if lb > 1.30 else '통과'
    print(f'후보 5 별우물 소리 자물쇠 (independent): 사람형 첫 판 {pct(p_human)} · 관찰 상한 {pct(p_obs)} · 무작위 {pct(p_rand)} · ③ 하한(1/p) = {lb:.2f}배 → {verdict}')


def screen_cloud_post():
    """후보 6: 구름 우편 교환(2축 무게 1..3 × 거리 1..3 = 9칸, 친구 4명과 5라운드 동시 배정·유일 선택 득점, dependent 시드)."""
    days = day_keys()
    slots = [(w, d) for w in range(1, 4) for d in range(1, 4)]
    n_friends = 4

    def friend_weights(fidx):
        if fidx == 0:
            return [1 + (w + d) * 2 for (w, d) in slots]
        if fidx == 1:
            return [1 + w * 3 for (w, d) in slots]
        if fidx == 2:
            return [1 + d * 3 for (w, d) in slots]
        return [1 + (7 - w - d) * 2 for (w, d) in slots]

    f_ws = [friend_weights(k) for k in range(n_friends)]

    def friend_picks(day, r, hist):
        out = []
        for k in range(n_friends):
            rng = Rng(h32('cpost-f-v2', day, r, k, tuple(hist)))
            out.append(rng.pick_w(f_ws[k]))
        return out

    def eval_slot(day, r, hist, samples=80):
        rng = Rng(h32('cpost-mc-v2', day, r, len(hist)))
        ev = [0.0] * len(slots)
        for _ in range(samples):
            fps = [rng.pick_w(w) for w in f_ws]
            for i, (w, d) in enumerate(slots):
                if i not in fps:
                    ev[i] += (w + d)
        return [x / samples for x in ev]

    def play_post(day, mode, seed='a'):
        rng = Rng(h32('cpost-me-v2', day, seed))
        hist = []
        scores = [0] * (n_friends + 1)
        for r in range(5):
            if mode in ('human', 'obs'):
                ev = eval_slot(day, r, hist)
                order = sorted(range(len(slots)), key=lambda i: (-ev[i], i))
                pick = order[0] if (mode == 'obs' or rng.rand() < 0.75) else order[1]
            elif mode == 'rule_fixed':
                # 잡음 0 단순 규칙: 고보상 고정 칸(인덱스 8 = 무게3·거리3) 반복
                pick = 8
            else:
                pick = rng.next() % len(slots)
            fps = friend_picks(day, r, hist)
            picks = (pick,) + tuple(fps)
            for k, p in enumerate(picks):
                if picks.count(p) == 1:
                    scores[k] += slots[p][0] + slots[p][1]
            hist.append(picks)
        return scores[0] > max(scores[1:])

    p_human = sum(play_post(d, 'human', 'a') for d in days) / len(days)
    p_obs = sum(play_post(d, 'obs', 'a') for d in days) / len(days)
    p_rule = sum(play_post(d, 'rule_fixed', 'a') for d in days) / len(days)
    b2 = sum(play_post(d, 'human', 'a') or play_post(d, 'human', 'b') for d in days) / len(days)
    lb = b2 / p_human if p_human > 0 else float('inf')
    obs_gap = p_obs - p_rule
    reasons = []
    if obs_gap < 0.10:
        reasons.append('#603 상한 격차 <10%p')
    if lb > 1.30:
        reasons.append('③ 하한 >1.30')
    verdict = '탈락(' + ' · '.join(reasons) + ')' if reasons else '통과'
    print(f'후보 6 구름 우편 교환 (dependent): 사람형 첫 판 {pct(p_human)} · 관찰 상한 {pct(p_obs)} · 단순 규칙(고정8) {pct(p_rule)} · 상한 격차 {100 * obs_gap:+.1f}%p · ③ 하한 = {lb:.2f}배 → {verdict}')


if __name__ == '__main__':
    screen_star_lock()
    screen_cloud_post()
