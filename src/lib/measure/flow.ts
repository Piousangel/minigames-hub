/**
 * Flow 측정(#493) — 실제 레벨 뱅크(flow/engine LEVELS) 전부를 전수 탐색해, 모든 칸을 채우는 해의 개수(상한 10,000)·
 * 끝점 배치를 센다. 무작위 없음. 로직은 scripts/content-sims/flow.ts와 같다.
 * 실행: npx tsx scripts/measure/flow.mts
 */
import { LEVELS, type Level } from '@/lib/games/flow/engine'

const CAP = 10_000

/** Count full-cover solutions (every pair linked, every cell filled), capped at CAP. */
function countSolutions(level: Level): { count: number; nodes: number } {
  const N = level.size
  const owner = new Array<number>(N * N).fill(-1)
  const idx = (r: number, c: number) => r * N + c
  const colors = level.pairs.map((p, k) => ({ k, a: idx(p.a[0], p.a[1]), b: idx(p.b[0], p.b[1]) }))
  for (const c of colors) {
    owner[c.a] = c.k
    owner[c.b] = c.k
  }
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]]
  let count = 0
  let nodes = 0
  function extend(cur: number, k: number, bk: number, nextK: number) {
    if (count >= CAP) return
    nodes++
    const r = Math.floor(cur / N)
    const c = cur % N
    for (const [dr, dc] of DIRS) {
      const nr = r + dr
      const nc = c + dc
      if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue
      const ni = idx(nr, nc)
      if (ni === bk) dfs(nextK)
      else if (owner[ni] === -1) {
        owner[ni] = k
        extend(ni, k, bk, nextK)
        owner[ni] = -1
      }
    }
  }
  function dfs(k: number) {
    if (k === colors.length) {
      for (let i = 0; i < N * N; i++) if (owner[i] === -1) return
      count++
      return
    }
    extend(colors[k].a, colors[k].k, colors[k].b, k + 1)
  }
  dfs(0)
  return { count, nodes }
}


/** Median of an ascending list: the middle value, or the mean of the two middle values when the count is even (카드 752). */
export function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function measureFlow() {
  const sols = LEVELS.map((lv) => countSolutions(lv).count).sort((a, b) => a - b)
  const sizes = new Map<number, number>()
  let ends = 0
  let border = 0
  let adjLevels = 0
  for (const lv of LEVELS) {
    sizes.set(lv.size, (sizes.get(lv.size) ?? 0) + 1)
    for (const p of lv.pairs)
      for (const [r, c] of [p.a, p.b]) {
        ends++
        if (r === 0 || c === 0 || r === lv.size - 1 || c === lv.size - 1) border++
      }
    if (lv.pairs.some((p) => Math.abs(p.a[0] - p.b[0]) + Math.abs(p.a[1] - p.b[1]) === 1)) adjLevels++
  }
  return {
    levels: LEVELS.length,
    bySize: Object.fromEntries([...sizes].sort((a, b) => a[0] - b[0]).map(([s, n]) => [`${s}x${s}`, n])),
    uniqueSolutionLevels: sols.filter((n) => n === 1).length,
    minSolutions: sols[0],
    medianSolutions: median(sols),
    maxSolutions: sols[sols.length - 1],
    borderEndpointPct: ((100 * border) / ends).toFixed(1),
    levelsWithTouchingPair: adjLevels,
  }
}
