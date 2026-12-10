/**
 * Countcircle 측정(#493) — 실제 엔진(countcircle/engine createGame·reduce)으로 시드 고정 N판:
 *  - still: 한 번도 자리를 옮기지 않는 플레이어 — 몇 번의 소거를 버티나.
 *  - escape: 표적이 되면 왼쪽으로 한 칸 옮기는 플레이어 — ROUNDS 라운드 동안 표적이 된 비율·점수.
 * 엔진은 처음에 K 일정만 시드로 뽑고 reduce는 무작위를 쓰지 않는다. 윈도우 길이는 computeWindowTicks.
 * 실행: npx tsx scripts/measure/countcircle.mts
 */
import { START_SEATS, WINDOW_MIN, WINDOW_START, computeWindowTicks, createGame, nextSeatCount, reduce, type CountcircleState } from '@/lib/games/countcircle/engine'
import { pct } from './rng'

export const N_COUNT = 2000
const ROUNDS = 10

function still(seed: number) {
  let s: CountcircleState = reduce(createGame(seed), { type: 'start' })
  while (s.phase === 'playing' && s.roundsCleared < 50) s = reduce(s, { type: 'tick' })
  return { survived: s.eliminations - (s.phase === 'over' ? 1 : 0), rounds: s.roundsCleared }
}

function escape(seed: number) {
  let s: CountcircleState = reduce(createGame(seed), { type: 'start' })
  let windows = 0
  let danger = 0
  let w1 = 0
  let d1 = 0
  while (s.phase === 'playing' && s.roundsCleared < ROUNDS) {
    windows++
    if (s.round === 1) w1++
    if (s.target === s.playerIdx) {
      danger++
      if (s.round === 1) d1++
      s = reduce(s, { type: 'move', dir: 'left' })
    }
    const before = s.eliminations
    while (s.phase === 'playing' && s.eliminations === before) s = reduce(s, { type: 'tick' })
  }
  return { windows, danger, w1, d1, score: s.score, died: s.phase === 'over' }
}

export function measureCountcircle() {
  const st = Array.from({ length: N_COUNT }, (_, i) => still(1 + i))
  const sv = st.map((r) => r.survived).sort((a, b) => a - b)
  const es = Array.from({ length: N_COUNT }, (_, i) => escape(1 + i))
  let minAt = 0
  while (computeWindowTicks(minAt) > WINDOW_MIN) minAt++
  return {
    games: N_COUNT,
    startSeats: START_SEATS,
    stillMedianSurvived: sv[Math.floor(N_COUNT / 2)],
    stillMeanSurvived: (sv.reduce((a, b) => a + b, 0) / N_COUNT).toFixed(1),
    stillClearRound1Pct: pct(st.filter((r) => r.rounds >= 1).length, N_COUNT),
    escapeRounds: ROUNDS,
    escapeDiedPct: pct(es.filter((r) => r.died).length, N_COUNT),
    escapeDangerPct: pct(es.reduce((a, r) => a + r.danger, 0), es.reduce((a, r) => a + r.windows, 0)),
    escapeDangerRound1Pct: pct(es.reduce((a, r) => a + r.d1, 0), es.reduce((a, r) => a + r.w1, 0)),
    seatsRound10: nextSeatCount(ROUNDS),
    escapeMeanScore: Math.round(es.reduce((a, r) => a + r.score, 0) / N_COUNT),
    windowStart: WINDOW_START,
    windowMin: WINDOW_MIN,
    windowMinAfter: minAt,
  }
}
