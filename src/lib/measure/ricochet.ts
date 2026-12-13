/**
 * Ricochet 측정(#493) — 실제 엔진(ricochet/engine makeBoard·resolveChain·ignite)으로
 *  1) 시드 고정 새 판 N개에서 49칸 각각을 첫 탭으로 쏠 때 연쇄 길이(정확 계산),
 *  2) 같은 시드로 20탭 동안 '가장 긴 연쇄 칸' 탭 vs 무작위 탭 점수를 잰다.
 * 실행: npx tsx scripts/measure/ricochet.mts
 */
import { CELL_COUNT, ignite, makeBoard, mulberry32, newGame, resolveChain } from '@/lib/games/ricochet/engine'
import { pct } from './rng'

export const N_RICOCHET = 2000
export const N_RICOCHET_RUNS = 500
const RUN_TAPS = 20

export function measureRicochet() {
  let bestSum = 0
  let lens = 0
  let starts = 0
  let singles = 0
  let offboard = 0
  let best6 = 0
  for (let i = 0; i < N_RICOCHET; i++) {
    const b = makeBoard(mulberry32(1 + i), 0)
    let best = 0
    for (let k = 0; k < CELL_COUNT; k++) {
      const r = resolveChain(b, k)
      lens += r.length
      starts++
      if (r.length === 1) singles++
      if (r.terminator === 'offboard') offboard++
      best = Math.max(best, r.length)
    }
    bestSum += best
    if (best >= 6) best6++
  }
  // 난이도 시계(refill 40회 뒤) 판에서 같은 측정
  let late = 0
  let lateBest = 0
  for (let i = 0; i < N_RICOCHET; i++) {
    const b = makeBoard(mulberry32(1 + i), 40)
    let best = 0
    for (let k = 0; k < CELL_COUNT; k++) {
      const len = resolveChain(b, k).length
      late += len
      best = Math.max(best, len)
    }
    lateBest += best
  }
  const run = (greedy: boolean) => {
    let score = 0
    let longest = 0
    for (let i = 0; i < N_RICOCHET_RUNS; i++) {
      const rng = mulberry32(5000 + i)
      const pick = mulberry32(9000 + i)
      let s = newGame({ mode: 'endless', seed: 5000 + i, rng })
      for (let t = 0; t < RUN_TAPS; t++) {
        let at = Math.floor(pick() * CELL_COUNT)
        if (greedy) {
          let best = -1
          for (let k = 0; k < CELL_COUNT; k++) {
            const len = resolveChain(s.board, k).length
            if (len > best) {
              best = len
              at = k
            }
          }
        }
        s = ignite(s, at, rng).state
      }
      score += s.score
      longest += s.longestChain
    }
    return { meanScore: Math.round(score / N_RICOCHET_RUNS), meanLongest: (longest / N_RICOCHET_RUNS).toFixed(1) }
  }
  return {
    boards: N_RICOCHET,
    meanChain: (lens / starts).toFixed(2),
    singleHopPct: pct(singles, starts),
    offboardPct: pct(offboard, starts),
    meanBestChain: (bestSum / N_RICOCHET).toFixed(1),
    best6Pct: pct(best6, N_RICOCHET),
    lateMeanChain: (late / starts).toFixed(2),
    lateMeanBestChain: (lateBest / N_RICOCHET).toFixed(1),
    runs: N_RICOCHET_RUNS,
    runTaps: RUN_TAPS,
    longest: run(true),
    random: run(false),
  }
}
