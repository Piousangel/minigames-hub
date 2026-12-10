/**
 * Sudoku 측정(#493) — 실제 생성기(sudoku/engine newGame)로 단계별 시드 고정 N판을 만들고, 사람 기법 순서
 * (naked single → hidden single → locked candidates → naked pair → hidden pair → naked triple)로 푸는 풀이기로
 * 판마다 꼭 필요했던 가장 어려운 기법을 센다. 로직은 scripts/content-sims/sudoku.ts와 같다.
 * 실행: npx tsx scripts/measure/sudoku.mts
 */
import { CLUE_TARGETS, countGivens, newGame, type Difficulty, type Grid } from '@/lib/games/sudoku/engine'
import { mulberry32, pct } from './rng'

export const N_SUDOKU = 300

// units: 27 lists of 9 cell indexes
const UNITS: number[][] = []
for (let r = 0; r < 9; r++) UNITS.push(Array.from({ length: 9 }, (_, c) => r * 9 + c))
for (let c = 0; c < 9; c++) UNITS.push(Array.from({ length: 9 }, (_, r) => r * 9 + c))
for (let b = 0; b < 9; b++)
  UNITS.push(Array.from({ length: 9 }, (_, i) => (Math.floor(b / 3) * 3 + Math.floor(i / 3)) * 9 + (b % 3) * 3 + (i % 3)))
const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => {
  const set = new Set<number>()
  for (const u of UNITS) if (u.includes(i)) u.forEach((c) => c !== i && set.add(c))
  return [...set]
})

const TECH = ['naked single', 'hidden single', 'locked candidates', 'naked pair', 'hidden pair', 'naked triple'] as const
type Tech = (typeof TECH)[number] | 'needs more'

function rate(puzzle: Grid): { hardest: Tech; counts: Record<string, number> } {
  const val = puzzle.flat()
  const cand: Set<number>[] = val.map((v) => (v ? new Set<number>() : new Set([1, 2, 3, 4, 5, 6, 7, 8, 9])))
  for (let i = 0; i < 81; i++) if (val[i]) PEERS[i].forEach((p) => cand[p].delete(val[i]))
  const place = (i: number, v: number) => {
    val[i] = v
    cand[i].clear()
    PEERS[i].forEach((p) => cand[p].delete(v))
  }
  const counts: Record<string, number> = {}
  let hardest = 0
  const used = (t: number) => {
    counts[TECH[t]] = (counts[TECH[t]] ?? 0) + 1
    hardest = Math.max(hardest, t)
  }
  for (;;) {
    if (val.every((v) => v)) return { hardest: TECH[hardest], counts }
    // 0 naked single
    const i = val.findIndex((v, k) => !v && cand[k].size === 1)
    if (i >= 0) {
      place(i, [...cand[i]][0])
      used(0)
      continue
    }
    // 1 hidden single
    let done = false
    for (const u of UNITS) {
      for (let d = 1; d <= 9 && !done; d++) {
        const spots = u.filter((c) => !val[c] && cand[c].has(d))
        if (spots.length === 1 && !u.some((c) => val[c] === d)) {
          place(spots[0], d)
          used(1)
          done = true
        }
      }
      if (done) break
    }
    if (done) continue
    // 2 locked candidates: digit confined to the intersection of two units
    for (const a of UNITS) {
      for (let d = 1; d <= 9 && !done; d++) {
        const spots = a.filter((c) => !val[c] && cand[c].has(d))
        if (spots.length < 2) continue
        for (const b of UNITS) {
          if (b === a || !spots.every((c) => b.includes(c))) continue
          let changed = false
          for (const c of b) if (!spots.includes(c) && cand[c].has(d)) {
            cand[c].delete(d)
            changed = true
          }
          if (changed) {
            used(2)
            done = true
            break
          }
        }
      }
      if (done) break
    }
    if (done) continue
    // 3 naked pair / 5 naked triple
    for (const size of [2, 3]) {
      for (const u of UNITS) {
        const open = u.filter((c) => !val[c] && cand[c].size >= 2 && cand[c].size <= size)
        const combos = (arr: number[], k: number): number[][] =>
          k === 0 ? [[]] : arr.flatMap((x, j) => combos(arr.slice(j + 1), k - 1).map((r) => [x, ...r]))
        for (const group of combos(open, size)) {
          const union = new Set<number>()
          group.forEach((c) => cand[c].forEach((d) => union.add(d)))
          if (union.size !== size) continue
          let changed = false
          for (const c of u) {
            if (val[c] || group.includes(c)) continue
            for (const d of union) if (cand[c].has(d)) {
            cand[c].delete(d)
            changed = true
          }
          }
          if (changed) {
            used(size === 2 ? 3 : 5)
            done = true
            break
          }
        }
        if (done) break
      }
      if (done) break
      if (size === 2) {
        // 4 hidden pair (checked before triples)
        for (const u of UNITS) {
          const where: Record<number, number[]> = {}
          for (let d = 1; d <= 9; d++) where[d] = u.filter((c) => !val[c] && cand[c].has(d))
          for (let d1 = 1; d1 <= 9 && !done; d1++)
            for (let d2 = d1 + 1; d2 <= 9 && !done; d2++) {
              const w1 = where[d1]
              const w2 = where[d2]
              if (w1.length !== 2 || w2.length !== 2 || w1[0] !== w2[0] || w1[1] !== w2[1]) continue
              let changed = false
              for (const c of w1) for (const d of [...cand[c]]) if (d !== d1 && d !== d2) {
            cand[c].delete(d)
            changed = true
          }
              if (changed) {
                used(4)
                done = true
              }
            }
          if (done) break
        }
        if (done) break
      }
    }
    if (done) continue
    return { hardest: 'needs more', counts }
  }
}


export function measureSudoku() {
  const out: Record<string, { givens: number; nakedSinglesOnlyPct: string; hiddenSinglePct: string; needsMorePct: string; meanHiddenSingles: string }> = {}
  for (const diff of ['easy', 'medium', 'hard'] as Difficulty[]) {
    const rng = mulberry32(diff === 'easy' ? 11 : diff === 'medium' ? 22 : 33)
    const hardest: Record<string, number> = {}
    let singles = 0
    const givens = new Set<number>()
    for (let i = 0; i < N_SUDOKU; i++) {
      const g = newGame(diff, rng)
      givens.add(countGivens(g.puzzle))
      const r = rate(g.puzzle)
      hardest[r.hardest] = (hardest[r.hardest] ?? 0) + 1
      singles += r.counts['hidden single'] ?? 0
    }
    if (givens.size !== 1 || !givens.has(CLUE_TARGETS[diff])) throw new Error(`${diff}: 단서 수가 목표와 다름`)
    out[diff] = {
      givens: CLUE_TARGETS[diff],
      nakedSinglesOnlyPct: pct(hardest['naked single'] ?? 0, N_SUDOKU),
      hiddenSinglePct: pct(hardest['hidden single'] ?? 0, N_SUDOKU),
      needsMorePct: pct(hardest['needs more'] ?? 0, N_SUDOKU),
      meanHiddenSingles: (singles / N_SUDOKU).toFixed(1),
    }
  }
  return { puzzlesPerLevel: N_SUDOKU, ...out }
}
