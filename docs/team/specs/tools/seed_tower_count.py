"""씨앗 탑 G1 측정 — 10칸 판에서 3칸 조합의 해 개수 분포.
사용: python3 -I docs/team/specs/tools/seed_tower_count.py [판수=20000] [seed=1]
칸 = (연산 + - * /, 숫자 1~9). 고른 3칸은 읽기 순서(위→아래, 왼→오)로 계산, 왼→오 차례(우선순위 없음),
÷는 나누어떨어질 때만. 세 규칙을 **같은 판 목록**으로 잰다(브리프 3·7장):
  A 삼각 1-2-3-4 · 아무 3칸 · 첫 칸 기호 무시(원작형 — 버림)
  B 삼각 1-2-3-4 · 이어진 3칸 · 첫 칸 기호 무시(v0 — 혹평 [상] 1·2로 버림)
  C 육각 화단 3-4-3 · 이어진 3칸 · 오늘의 시작 수 S(1~9)에서 세 칸 기호 모두 적용(v1 — 채택)
"""
import itertools, random, sys
from collections import Counter
from math import comb

def build(rows, adj_fn):
    cells = [(r, i) for r in range(len(rows)) for i in range(rows[r])]
    idx = {c: k for k, c in enumerate(cells)}
    adj = [set(idx[x] for x in adj_fn(c) if x in idx) for c in cells]
    return adj

def tri_adj(c):  # 1-2-3-4: (r,i)는 아래 (r+1,i),(r+1,i+1) 위에 놓임
    r, i = c
    return [(r, i - 1), (r, i + 1), (r - 1, i - 1), (r - 1, i), (r + 1, i), (r + 1, i + 1)]

def hex_adj(c):  # 3-4-3: 0·2줄 칸 i는 가운데 줄 i, i+1 사이에 놓임
    r, i = c
    out = [(r, i - 1), (r, i + 1)]
    if r in (0, 2): out += [(1, i), (1, i + 1)]
    else: out += [(0, i - 1), (0, i), (2, i - 1), (2, i)]
    return out

ALL = list(itertools.combinations(range(10), 3))
def vines(adj):
    return [t for t in ALL if (t[1] in adj[t[0]]) + (t[2] in adj[t[0]]) + (t[2] in adj[t[1]]) >= 2]

TRI, HEX = build([1, 2, 3, 4], tri_adj), build([3, 4, 3], hex_adj)

def ev(tiles, t, start):
    acc = tiles[t[0]][1] if start is None else start
    for k in (t[1:] if start is None else t):
        op, n = tiles[k]
        if op == '+': acc += n
        elif op == '-': acc -= n
        elif op == '*': acc *= n
        else:
            if acc % n: return None
            acc //= n
    return acc

def main():
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 20000
    rng = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
    boards = [([(rng.choice('+-*/'), rng.randint(1, 9)) for _ in range(10)], rng.randint(1, 9)) for _ in range(N)]
    rules = (('A 원작형', ALL, False), ('B 삼각 덩굴', vines(TRI), False), ('C 화단 덩굴+시작 수', vines(HEX), True))
    for name, pool, use_s in rules:
        first = Counter(t[0] for t in pool)
        unused = [k for k in range(10) if not any(k in t and (use_s or t[0] != k) for t in pool)]  # 기호가 계산에 한 번도 안 쓰이는 칸
        per_cell = [sum(1 for t in pool if k in t) for k in range(10)]
        exact = Counter(); spread = Counter()
        for tiles, s in boards:
            hits = {}
            for t in pool:
                v = ev(tiles, t, s if use_s else None)
                if v is not None and 10 <= v <= 99: hits.setdefault(v, []).append(t)
            for K in (2, 3, 4, 5):
                good = [v for v, sol in hits.items() if len(sol) == K]
                if good: exact[K] += 1
                if any(not set.intersection(*[set(t) for t in hits[v]]) for v in good): spread[K] += 1
        print(f'[{name}] 조합 {len(pool)} · 기호가 한 번도 안 쓰이는 칸 {len(unused)}개 · 칸당 조합 수 {min(per_cell)}~{max(per_cell)}')
        for K in (2, 3, 4, 5):
            print(f'  K={K}: 해가 정확히 K개인 목표가 있는 판 {exact[K]/N:5.1%} · 공통 칸 0까지 {spread[K]/N:5.1%}'
                  f' · 무작위로 K+2번 안에 다 찾을 확률 {comb(len(pool)-K,2)/comb(len(pool),K+2):.3%}')

if __name__ == '__main__':
    main()
