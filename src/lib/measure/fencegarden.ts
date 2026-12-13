/**
 * Fence Garden 측정(#493) — 실제 12판 세트(gardenPuzzleAt)를 실제 솔버·봇(fencegarden/bots)으로 잰다.
 * 판마다: 최소 턴(solveHop 재계산), 무작위 봇·한 수 앞 탐욕 봇 클리어율(판당 N회, 시드 고정).
 * 실행: npx tsx scripts/measure/fence-garden.mts
 */
import { GARDEN_SET, gardenPuzzleAt } from '@/lib/games/fencegarden/garden'
import { botRate } from '@/lib/games/fencegarden/bots'
import { solveHop } from '@/lib/games/fencegarden/engine'
import { SOLVE_CAP } from '@/lib/games/fencegarden/generator'

export const N_FENCE_TRIALS = 400
export const SEED_FENCE = 11

export function measureFenceGarden() {
  const rows = GARDEN_SET.map((_, i) => {
    const p = gardenPuzzleAt(i)
    const sol = solveHop({ ...p, turns: SOLVE_CAP }, SOLVE_CAP)
    return {
      min: sol.min,
      random: botRate(p, 'random', N_FENCE_TRIALS, SEED_FENCE + i),
      greedy: botRate(p, 'greedy', N_FENCE_TRIALS, SEED_FENCE + 1000 + i),
    }
  })
  const mins = rows.map((r) => r.min ?? -1)
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const p1 = (x: number) => (100 * x).toFixed(1)
  return {
    gardens: rows.length,
    trials: N_FENCE_TRIALS,
    minTurnsLow: Math.min(...mins),
    minTurnsHigh: Math.max(...mins),
    pinnedMinMatches: rows.filter((r, i) => r.min === GARDEN_SET[i].min).length,
    randomMeanPct: p1(mean(rows.map((r) => r.random))),
    randomMaxPct: p1(Math.max(...rows.map((r) => r.random))),
    greedyMeanPct: p1(mean(rows.map((r) => r.greedy))),
    greedyMaxPct: p1(Math.max(...rows.map((r) => r.greedy))),
    gardensRandomUnder5: rows.filter((r) => r.random < 0.05).length,
  }
}
