/**
 * Clusters 측정(#493) — 실제 엔진(clusters/engine)의 묶음 은행(BANK)·판 생성(createGame)·데일리 시드·채점(reduce)으로
 * 판 구성(시드 고정 N판), 365일 데일리 판의 묶음 반복, 첫 추측 1,820가지 전부의 결과를 센다. 특정 날의 답은 내지 않는다.
 * 로직은 scripts/content-sims/clusters.ts와 같다. 실행: npx tsx scripts/measure/clusters.mts
 */
import { BANK, createGame, dailySeed, reduce, type ClustersState } from '@/lib/games/clusters/engine'

/** 원 시뮬 100,000판 → 20,000판 */
export const N_CLUSTERS = 20_000
const DAYS = 365

export function measureClusters() {
  const byTier = [0, 1, 2, 3].map((t) => BANK.filter((g) => g.tier === t).length)
  let onePerTier = 0
  for (let s = 1; s <= N_CLUSTERS; s++) if (createGame(s).groups.map((x) => x.tier).join('') === '0123') onePerTier++
  const days: string[][] = []
  const d = new Date(Date.UTC(2026, 9, 9))
  for (let i = 0; i < DAYS; i++) {
    days.push(createGame(dailySeed(d.toISOString().slice(0, 10))).groups.map((g) => g.name))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  let repeatYesterday = 0
  let repeatWeek = 0
  const appear = new Map<string, number>()
  for (let i = 0; i < DAYS; i++) {
    for (const n of days[i]) appear.set(n, (appear.get(n) ?? 0) + 1)
    if (i > 0 && days[i].some((n) => days[i - 1].includes(n))) repeatYesterday++
    if (i >= 7) {
      const prev = new Set(days.slice(i - 7, i).flat())
      if (days[i].some((n) => prev.has(n))) repeatWeek++
    }
  }
  const counts = [...appear.values()].sort((a, b) => a - b)
  let hits = 0
  let oneAway = 0
  let total = 0
  const g0: ClustersState = createGame(12345)
  const tiles = g0.tiles
  for (let a = 0; a < 16; a++)
    for (let b = a + 1; b < 16; b++)
      for (let c = b + 1; c < 16; c++)
        for (let e = c + 1; e < 16; e++) {
          let s = g0
          for (const i of [a, b, c, e]) s = reduce(s, { type: 'select', item: tiles[i] })
          s = reduce(s, { type: 'submit' })
          total++
          if (s.lastResult === 'correct') hits++
          if (s.lastResult === 'one-away') oneAway++
        }
  return {
    groups: BANK.length,
    perTier: byTier,
    combos: byTier.reduce((x, y) => x * y, 1),
    boards: N_CLUSTERS,
    onePerTierPct: ((100 * onePerTier) / N_CLUSTERS).toFixed(2),
    days: DAYS,
    repeatYesterdayPct: ((100 * repeatYesterday) / (DAYS - 1)).toFixed(1),
    repeatWeekPct: ((100 * repeatWeek) / (DAYS - 7)).toFixed(1),
    groupsUsed: appear.size,
    appearMin: counts[0],
    appearMedian: counts[Math.floor(counts.length / 2)],
    appearMax: counts[counts.length - 1],
    firstGuesses: total,
    firstCorrect: hits,
    firstOneAwayPct: ((100 * oneAway) / total).toFixed(1),
  }
}
