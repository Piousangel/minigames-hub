/**
 * Bisect 측정(#493) — 실제 엔진(bisect/engine)의 judge()로 탭 지연 d(START 뒤 틱)마다 가능한 구간 길이 전부를 채점(정확 계산)하고,
 * arm/step/tap으로 3목숨 판을 끝까지 둔다(고정 목표 지연 + 정규분포 타이밍 오차, 시드 고정). 로직은 scripts/content-sims/bisect.ts와 같다.
 * 실행: npx tsx scripts/measure/bisect.mts
 */
import { arm, judge, MAX_INTERVAL, MIN_INTERVAL, mulberry32, newGame, POINTS, step, tap, type Grade, type Rng } from '@/lib/games/bisect/engine'

/** 원 시뮬 20,000판 → 2,000판 */
export const N_BISECT = 2000
const TPS = 60

function gauss(r: Rng): number {
  const u = Math.max(r(), 1e-12)
  const v = r()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function playRun(target: number, cv: number, seed: number) {
  const roundRng = mulberry32(seed)
  const noise = mulberry32(seed ^ 0x9e3779b9)
  let s = arm(newGame(), roundRng)
  while (s.phase !== 'over') {
    // advance to START
    s = step(s, s.round!.startTick)
    const delay = Math.max(1, Math.round(target * (1 + cv * gauss(noise))))
    const tapAt = s.round!.startTick + delay
    if (tapAt >= s.round!.endTick + 60) {
      s = step(s, s.round!.endTick + 60) // timeout
    } else {
      s = tap(s, tapAt)
    }
    if (s.phase === 'resolved') s = arm(s, roundRng)
  }
  return { score: s.score, rounds: s.roundsPlayed, best: s.bestStreak }
}


function exactAt(d: number) {
  const n: Record<Grade, number> = { perfect: 0, good: 0, ok: 0, miss: 0 }
  let T = 0
  for (let L = MIN_INTERVAL; L <= MAX_INTERVAL; L++, T++) n[judge(0, L, d).grade]++
  return { hit: (T - n.miss) / T, pts: (n.perfect * POINTS.perfect + n.good * POINTS.good + n.ok * POINTS.ok) / T, T }
}

export function measureBisect() {
  let bestHit = { d: 0, p: 0 }
  let bestPts = { d: 0, e: 0 }
  for (let d = 10; d <= 100; d++) {
    const r = exactAt(d)
    if (r.hit > bestHit.p) bestHit = { d, p: r.hit }
    if (r.pts > bestPts.e) bestPts = { d, e: r.pts }
  }
  const early = exactAt(30)
  const runs = (target: number, cv: number) => {
    let sc = 0
    let rd = 0
    for (let i = 0; i < N_BISECT; i++) {
      const r = playRun(target, cv, 1000 + i)
      sc += r.score
      rd += r.rounds
    }
    return { meanScore: Math.round(sc / N_BISECT), meanRounds: (rd / N_BISECT).toFixed(2) }
  }
  return {
    intervals: early.T,
    minSec: (MIN_INTERVAL / TPS).toFixed(1),
    maxSec: (MAX_INTERVAL / TPS).toFixed(1),
    bestHitSec: (bestHit.d / TPS).toFixed(2),
    bestHitPct: (100 * bestHit.p).toFixed(1),
    bestPtsSec: (bestPts.d / TPS).toFixed(2),
    bestPts: bestPts.e.toFixed(1),
    halfSecondHitPct: (100 * early.hit).toFixed(1),
    runs: N_BISECT,
    steadyAtBest: runs(bestPts.d, 0),
    noisy10AtBest: runs(bestPts.d, 0.1),
    noisy10AtHalfSecond: runs(30, 0.1),
  }
}
