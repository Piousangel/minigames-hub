/**
 * Sprout Sums 측정(#493) — 실제 데일리 풀(DAILY_POOL 364판)을 실제 풀이기(solve)·봇 보고(groupReport)로 전수 계산한다.
 * 무작위 클리어는 정확 확률, 나머지는 판마다 봇을 그대로 돌린 값(표본 없음). 요일 K(찾을 덩굴 수)별로 묶는다.
 * 실행: npx tsx scripts/measure/sprout-sums.mts
 */
import { DAILY_POOL, POOL_SIZE, kAt } from '@/lib/games/sproutsums/daily'
import { VINES } from '@/lib/games/sproutsums/engine'
import { groupReport } from '@/lib/games/sproutsums/report'

const p1 = (x: number) => (100 * x).toFixed(1)
const p3 = (x: number) => (100 * x).toFixed(3)

export function measureSproutSums() {
  const byK = (k: number) => {
    const idx = Array.from({ length: POOL_SIZE }, (_, i) => i).filter((i) => kAt(i) === k)
    const r = groupReport(idx.map((i) => DAILY_POOL[i]), idx.map(kAt))
    return {
      boards: r.boards,
      randomClearPct: p3(r.randomClear),
      greedyMedianChecks: r.greedy[1],
      greedyP90Checks: r.greedy[2],
      blindTapPct: p1(r.blindTap),
      jumpSolutionPct: p1(r.jumpSolutionShare),
    }
  }
  return { poolSize: POOL_SIZE, vines: VINES.length, k2: byK(2), k3: byK(3), k4: byK(4) }
}
