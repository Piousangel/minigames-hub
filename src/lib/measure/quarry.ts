/**
 * Quarry 측정(#493) — 실제 엔진(quarry/engine)의 probe·fleeFrom으로, 시작 칸 전부를 열거해 전략별 성적을 정확히 센다(표본 없음).
 * 로직은 scripts/content-sims/quarry.ts와 같다. 실행: npx tsx scripts/measure/quarry.mts
 */
import { budgetForLevel, chebyshev, fleeFrom, newLevel, parForLevel, probe, scoreLevel, sizeForLevel, type Pos, type QuarryState } from '@/lib/games/quarry/engine'

const key = (p: Pos) => p.row * 16 + p.col
function cells(size: number): Pos[] {
  const out: Pos[] = []
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) out.push({ row: r, col: c })
  return out
}

/** Split a belief set by the reading a probe at `at` would produce; return post-flee sets. */
function splitBelief(belief: Pos[], at: Pos, size: number): Map<number, Pos[]> {
  const out = new Map<number, Map<number, Pos>>()
  for (const c of belief) {
    const d = chebyshev(c, at)
    if (!out.has(d)) out.set(d, new Map())
    const nxt = d === 0 ? c : fleeFrom(c, at, size)
    out.get(d)!.set(key(nxt), nxt)
  }
  const res = new Map<number, Pos[]>()
  for (const [d, m] of out) res.set(d, [...m.values()])
  return res
}

type Strategy = (belief: Pos[], size: number, turn: number) => Pos

// A: "Hot-and-cold" naive — probe the centre first, then always probe a random-free
//    deterministic choice: the first remaining candidate cell (reading-order).
const naive: Strategy = (belief, size, turn) => (turn === 0 ? { row: (size - 1) / 2, col: (size - 1) / 2 } : belief[0])

// B: Greedy belief-splitter — choose the probe minimising the expected size of the
//    remaining belief (a catch counts as 0); ties broken toward probing a candidate cell.
const greedy: Strategy = (belief, size) => {
  let best: Pos = belief[0]
  let bestScore = Infinity
  const cand = new Set(belief.map(key))
  for (const at of cells(size)) {
    const parts = splitBelief(belief, at, size)
    let exp = 0
    for (const [d, set] of parts) {
      const weight = belief.filter((c) => chebyshev(c, at) === d).length
      exp += d === 0 ? 0 : weight * set.length
    }
    const score = exp - (cand.has(key(at)) ? 0.5 : 0)
    if (score < bestScore) {
      bestScore = score
      best = at
    }
  }
  return best
}

// C: Exact expected-probe-optimal policy (memoised search over belief sets).
function makeOptimal(size: number) {
  const memo = new Map<string, { exp: number; at: Pos }>()
  const all = cells(size)
  function solve(belief: Pos[], depth: number): { exp: number; at: Pos } {
    if (belief.length === 1) return { exp: 1, at: belief[0] }
    const k = belief.map(key).sort((a, b) => a - b).join(',')
    const hit = memo.get(k)
    if (hit) return hit
    let best = { exp: Infinity, at: belief[0] }
    if (depth > 12) return { exp: 99, at: belief[0] }
    for (const at of all) {
      const parts = splitBelief(belief, at, size)
      if (parts.size === 1 && !parts.has(0)) {
        // No information and no catch possible; only useful if it moves the set to a
        // smaller one. Skip if belief does not shrink.
        const only = [...parts.values()][0]
        if (only.length >= belief.length) continue
      }
      let exp = 1
      for (const [d, set] of parts) {
        if (d === 0) continue
        const weight = belief.filter((c) => chebyshev(c, at) === d).length / belief.length
        exp += weight * solve(set, depth + 1).exp
        if (exp >= best.exp) break
      }
      if (exp < best.exp) best = { exp, at }
    }
    memo.set(k, best)
    return best
  }
  const strat: Strategy = (belief) => solve(belief, 0).at
  return strat
}

/** Play one level with the REAL engine reducer, a strategy, and a fixed start cell. */
function playLevel(level: number, start: Pos, strat: Strategy): QuarryState {
  const size = sizeForLevel(level)
  let s = newLevel(level, () => 0)
  s = { ...s, quarry: start }
  let belief = cells(size)
  let turn = 0
  while (s.status === 'playing') {
    const at = strat(belief, size, turn++)
    const reading = chebyshev(s.quarry, at)
    s = probe(s, at)
    belief = splitBelief(belief, at, size).get(reading) ?? []
  }
  return s
}

function report(level: number, strat: Strategy) {
  const starts = cells(sizeForLevel(level))
  let lost = 0
  let total = 0
  let stars3 = 0
  for (const st of starts) {
    const s = playLevel(level, st, strat)
    if (s.status === 'lost') {
      lost++
      continue
    }
    total += s.history.length
    if (scoreLevel(level, s.history.length).stars === 3) stars3++
  }
  const n = starts.length
  return { lost, meanProbes: (total / Math.max(1, n - lost)).toFixed(2), threeStarPct: ((100 * stars3) / n).toFixed(1) }
}

function openingLeft(size: number, at: Pos) {
  const all = cells(size)
  let exp = 0
  for (const [d, set] of splitBelief(all, at, size)) if (d !== 0) exp += (set.length * set.length) / all.length
  return exp.toFixed(2)
}

export function measureQuarry() {
  const lv = (level: number) => {
    const size = sizeForLevel(level)
    const g = greedy(cells(size), size, 0)
    const mid = (size - 1) / 2
    return {
      size,
      par: parForLevel(level),
      budget: budgetForLevel(level),
      naive: report(level, naive),
      greedy: report(level, greedy),
      optimal: report(level, makeOptimal(size)),
      centreLeft: openingLeft(size, { row: mid, col: mid }),
      bestOpening: `${g.row},${g.col}`,
      bestOpeningLeft: openingLeft(size, g),
    }
  }
  return { level1: lv(1), level3: lv(3) }
}
