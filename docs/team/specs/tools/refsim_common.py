# #583 대체 후보 사전 측정 공용 도구(문서 증거용, 제품 코드 아님). 표준 라이브러리만.
import datetime, hashlib, statistics

EPOCH = datetime.date(2027, 1, 4)  # #421 go였다면 출시일(D-1203-10) — 대체작 첫 칸 기준
DAYS = 364


def day_keys(start=EPOCH, n=DAYS):
    return [(start + datetime.timedelta(days=i)).isoformat() for i in range(n)]


def h32(*parts):
    """결정적 32비트 해시(파이썬 hash()는 실행마다 달라 쓰지 않는다)."""
    s = '|'.join(str(p) for p in parts).encode()
    return int.from_bytes(hashlib.sha256(s).digest()[:4], 'big')


class Rng:
    """xorshift32 — 같은 씨앗이면 같은 수열."""

    def __init__(self, seed):
        self.s = (seed or 0x9E3779B9) & 0xFFFFFFFF

    def next(self):
        x = self.s
        x ^= (x << 13) & 0xFFFFFFFF
        x ^= x >> 17
        x ^= (x << 5) & 0xFFFFFFFF
        self.s = x & 0xFFFFFFFF
        return self.s

    def rand(self):
        return self.next() / 4294967296.0

    def pick_w(self, weights):
        t = self.rand() * sum(weights)
        for i, w in enumerate(weights):
            t -= w
            if t < 0:
                return i
        return len(weights) - 1


def digest(rows):
    return hashlib.sha256(repr(rows).encode()).hexdigest()[:12]


def pct(x):
    return f'{100 * x:.1f}%'


def median(xs):
    return statistics.median(xs)
