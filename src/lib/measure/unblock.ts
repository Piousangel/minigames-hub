/**
 * Unblock 측정(#493) — 실제 레벨 뱅크(LEVELS) 전부를 실제 엔진 slide/maxSlide로 너비 우선 탐색한다.
 * 한 수 = 블록 하나를 아무 거리나 민다(엔진·par 정의와 같음). 무작위 없음(전수 탐색).
 * 실행: npx tsx scripts/measure/unblock.mts
 */
import { LEVELS, LEVEL_PAR, fromLevel, isSolved, maxSlide, slide, type State } from '@/lib/games/unblock/engine'

const key = (s: State) => s.blocks.map((b) => (b.dir === 'h' ? b.col : b.row)).join(',')

function nexts(s: State): Array<{ id: string; next: State }> {
  const live: State = s.status === 'won' ? { ...s, status: 'playing' } : s
  const out: Array<{ id: string; next: State }> = []
  for (const b of live.blocks)
    for (const sign of [1, -1] as const) {
      const far = maxSlide(live, b.id, sign)
      for (let d = 1; d <= far; d++) {
        const next = slide(live, b.id, sign * d)
        if (next !== live) out.push({ id: b.id, next })
      }
    }
  return out
}

function analyseLevel(i: number) {
  const start = fromLevel(i)
  const states = new Map<string, State>([[key(start), start]])
  const adj = new Map<string, string[]>()
  const queue = [start]
  for (let h = 0; h < queue.length; h++) {
    const s = queue[h]
    const ks: string[] = []
    for (const m of nexts(s)) {
      const nk = key(m.next)
      ks.push(nk)
      if (!states.has(nk)) {
        states.set(nk, m.next)
        queue.push(m.next)
      }
    }
    adj.set(key(s), ks)
  }
  // 풀린 자리들에서 거꾸로 너비 우선(수는 되돌릴 수 있어 그래프가 대칭)
  const dist = new Map<string, number>()
  const q: string[] = []
  for (const [k, s] of states) if (isSolved(s)) (dist.set(k, 0), q.push(k))
  for (let h = 0; h < q.length; h++) for (const nk of adj.get(q[h])!) if (!dist.has(nk)) (dist.set(nk, dist.get(q[h])! + 1), q.push(nk))
  const par = dist.get(key(start))!
  const opens = nexts(start)
  const optimalOpens = opens.filter((m) => dist.get(key(m.next)) === par - 1).length
  let worst = 0
  for (const d of dist.values()) worst = Math.max(worst, d)
  return { par, positions: states.size, opens: opens.length, optimalOpens, worst, parMatches: par === LEVEL_PAR[i], blocks: start.blocks.length }
}

/** #395 대체 판 7개(index 35~41 = 36~42번) */
const NEWEST_FROM = 35

export function measureUnblock() {
  const rows = LEVELS.map((_, i) => analyseLevel(i))
  const pars = rows.map((r) => r.par).sort((a, b) => a - b)
  const opens = rows.reduce((a, r) => a + r.opens, 0)
  const optimal = rows.reduce((a, r) => a + r.optimalOpens, 0)
  const positions = rows.map((r) => r.positions)
  const newest = rows.slice(NEWEST_FROM)
  return {
    levels: rows.length,
    parMatchesPinned: rows.filter((r) => r.parMatches).length,
    parMin: pars[0],
    parMedian: pars[Math.floor(pars.length / 2)],
    parMax: pars[pars.length - 1],
    totalPositions: positions.reduce((a, b) => a + b, 0),
    maxPositions: Math.max(...positions),
    openingMoves: opens,
    optimalOpeningMoves: optimal,
    optimalOpeningPct: ((100 * optimal) / opens).toFixed(1),
    singleOptimalOpeningLevels: rows.filter((r) => r.optimalOpens === 1).length,
    worstDistance: Math.max(...rows.map((r) => r.worst)),
    worstOverTwicePar: rows.filter((r) => r.worst >= 2 * r.par).length,
    newestFrom: NEWEST_FROM + 1,
    newestPositions: newest.reduce((a, r) => a + r.positions, 0),
    newestOptimalOpeningPct: ((100 * newest.reduce((a, r) => a + r.optimalOpens, 0)) / newest.reduce((a, r) => a + r.opens, 0)).toFixed(1),
    newestWorstMax: Math.max(...newest.map((r) => r.worst)),
    newestBlocksMin: Math.min(...newest.map((r) => r.blocks)),
    newestBlocksMax: Math.max(...newest.map((r) => r.blocks)),
  }
}
