/**
 * Sprout Sums 풀 봇 보고(#383) — 요일별 탐욕 검사 수 p10·중앙·p90, 무작위 정확 확률, 부분집합·전부 대입 봇 클리어율.
 * 실행: pnpm dlx tsx scripts/sprout-pool-report.mts
 */
import { DAILY_POOL, POOL_SIZE, kAt, weekdayAt } from '../src/lib/games/sproutsums/daily'
import { groupReport } from '../src/lib/games/sproutsums/report'

const NAMES = ['일', '월', '화', '수', '목', '금', '토']
const pct = (x: number) => `${(x * 100).toFixed(x < 0.01 ? 3 : 1)}%`
console.log('| 요일 | K | 판 | 탐욕 p10·중앙·p90 | 아래부터 탐욕 p90 | 마지막 한 개 p90 | 무작위 깸(정확) | 실수 3 소진 | × 칸만 | 일자만 | 삼각만 | 차례로 긋기 | 점프 정답 | 31~40번 정답 |')
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
for (const wd of [1, 2, 3, 4, 5, 6, 0]) {
  const idx = Array.from({ length: POOL_SIZE }, (_, i) => i).filter((i) => weekdayAt(i) === wd)
  const r = groupReport(idx.map((i) => DAILY_POOL[i]), idx.map(kAt))
  console.log(
    `| ${NAMES[wd]} | ${r.k} | ${r.boards} | ${r.greedy.join('·')} | ${r.greedyReverse[2]} | ${r.lastGap[2]} | ${pct(r.randomClear)} | ${pct(r.randomWiltOut)} | ${pct(r.xOnly)} | ${pct(r.straightOnly)} | ${pct(r.triangleOnly)} | ${pct(r.blindTap)} | ${pct(r.jumpSolutionShare)} | ${pct(r.lowerTenShare)} |`,
  )
}
