import { describe, expect, it } from 'vitest'
import { SUDOKU_PALETTE } from './meadowSudokuCanvas'
import {
  MAX_CAMPAIGN_LEVEL,
  PEERS,
  buildShareText,
  computeRating,
  countSolutions,
  createGameState,
  createRunTimer,
  findNextLogicStep,
  formatTime,
  getCampaignConfig,
  getConflicts,
  getDailyConfig,
  getDigitCounts,
  getUtcDayKey,
  hasEffectiveUndo,
  isBoardSolved,
  stateApplySunbeamReveal,
  stateEraseCell,
  statePlaceDigit,
  stateToggleNote,
  stateUndo,
  updateRunTimer,
} from './meadowSudoku'

/* --- Independent Verifiers (do not rely on engine's own solver alone) --- */
const IND_UNITS: number[][] = []
for (let r = 0; r < 9; r++) {
  const u: number[] = []
  for (let c = 0; c < 9; c++) u.push(r * 9 + c)
  IND_UNITS.push(u)
}
for (let c = 0; c < 9; c++) {
  const u: number[] = []
  for (let r = 0; r < 9; r++) u.push(r * 9 + c)
  IND_UNITS.push(u)
}
for (let br = 0; br < 3; br++) {
  for (let bc = 0; bc < 3; bc++) {
    const u: number[] = []
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) u.push((br * 3 + r) * 9 + bc * 3 + c)
    }
    IND_UNITS.push(u)
  }
}

const IND_PEERS: number[][] = Array.from({ length: 81 }, (_, i) => {
  const r = (i / 9) | 0
  const c = i % 9
  const br = ((r / 3) | 0) * 3
  const bc = ((c / 3) | 0) * 3
  const s = new Set<number>()
  for (let k = 0; k < 9; k++) {
    s.add(r * 9 + k)
    s.add(k * 9 + c)
    s.add((br + ((k / 3) | 0)) * 9 + bc + (k % 3))
  }
  s.delete(i)
  return Array.from(s)
})

const IND_POP = new Uint8Array(512)
const IND_BIT2D = new Uint8Array(512)
for (let m = 1; m < 512; m++) {
  IND_POP[m] = IND_POP[m >> 1] + (m & 1)
  for (let d = 1; d <= 9; d++) if (m === 1 << (d - 1)) IND_BIT2D[m] = d
}
const indBox = (i: number) => ((((i / 9) | 0) / 3) | 0) * 3 + (((i % 9) / 3) | 0)

function verifyValidCompletedGrid(grid: Uint8Array, label: string) {
  expect(grid.length, `${label}: length`).toBe(81)
  for (let u = 0; u < 27; u++) {
    let mask = 0
    for (const ci of IND_UNITS[u]) {
      const d = grid[ci]
      expect(d, `${label}: valid digit at ${ci}`).toBeGreaterThanOrEqual(1)
      expect(d, `${label}: valid digit at ${ci}`).toBeLessThanOrEqual(9)
      mask |= 1 << (d - 1)
    }
    expect(mask, `${label}: unit ${u}`).toBe(511)
  }
}

function independentCountSolutions(givens: Uint8Array): number {
  const g = new Uint8Array(givens)
  const rm = new Uint16Array(9)
  const cm = new Uint16Array(9)
  const bm = new Uint16Array(9)
  for (let i = 0; i < 81; i++) {
    const d = g[i]
    if (!d) continue
    const bit = 1 << (d - 1)
    const r = (i / 9) | 0
    const c = i % 9
    const b = indBox(i)
    if ((rm[r] | cm[c] | bm[b]) & bit) return 0
    rm[r] |= bit
    cm[c] |= bit
    bm[b] |= bit
  }
  let sols = 0
  function dfs() {
    let best = -1
    let bestCnt = 10
    let bestMask = 0
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue
      const r = (i / 9) | 0
      const c = i % 9
      const b = indBox(i)
      const m = 511 & ~(rm[r] | cm[c] | bm[b])
      const cnt = IND_POP[m]
      if (cnt === 0) return
      if (cnt < bestCnt) {
        best = i
        bestCnt = cnt
        bestMask = m
        if (cnt === 1) break
      }
    }
    if (best === -1) {
      sols++
      return
    }
    const r = (best / 9) | 0
    const c = best % 9
    const b = indBox(best)
    let m = bestMask
    while (m) {
      const bit = m & -m
      m ^= bit
      g[best] = IND_BIT2D[bit]
      rm[r] |= bit
      cm[c] |= bit
      bm[b] |= bit
      dfs()
      g[best] = 0
      rm[r] ^= bit
      cm[c] ^= bit
      bm[b] ^= bit
      if (sols >= 2) return
    }
  }
  dfs()
  return sols
}

function independentHumanLogicSolve(givens: Uint8Array): { solved: boolean; grid: Uint8Array } {
  const g = new Uint8Array(givens)
  const cand = new Uint16Array(81)
  let empty = 0
  for (let i = 0; i < 81; i++) {
    if (g[i]) cand[i] = 0
    else {
      cand[i] = 511
      empty++
    }
  }
  for (let i = 0; i < 81; i++) {
    if (!g[i]) continue
    const bit = 1 << (g[i] - 1)
    for (const p of IND_PEERS[i]) cand[p] &= ~bit
  }
  const place = (i: number, d: number) => {
    const bit = 1 << (d - 1)
    g[i] = d
    cand[i] = 0
    empty--
    for (const p of IND_PEERS[i]) cand[p] &= ~bit
  }

  while (empty > 0) {
    let prog = false
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue
      if (!cand[i]) return { solved: false, grid: g }
      const d = IND_BIT2D[cand[i]]
      if (d) {
        place(i, d)
        prog = true
      }
    }
    if (prog) continue

    for (let u = 0; u < 27; u++) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        let pos = -1
        let cnt = 0
        for (const ci of IND_UNITS[u]) {
          if (cand[ci] & bit) {
            pos = ci
            cnt++
            if (cnt > 1) break
          }
        }
        if (cnt === 1) {
          place(pos, d)
          prog = true
        }
      }
    }
    if (prog) continue

    for (let b = 0; b < 9; b++) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        let rM = 0
        let cM = 0
        let cnt = 0
        for (const ci of IND_UNITS[18 + b]) {
          if (cand[ci] & bit) {
            rM |= 1 << ((ci / 9) | 0)
            cM |= 1 << (ci % 9)
            cnt++
          }
        }
        if (cnt < 2) continue
        if (IND_POP[rM] === 1) {
          const row = IND_BIT2D[rM] - 1
          for (const ci of IND_UNITS[row]) {
            if (indBox(ci) !== b && cand[ci] & bit) {
              cand[ci] &= ~bit
              prog = true
            }
          }
        }
        if (IND_POP[cM] === 1) {
          const col = IND_BIT2D[cM] - 1
          for (const ci of IND_UNITS[9 + col]) {
            if (indBox(ci) !== b && cand[ci] & bit) {
              cand[ci] &= ~bit
              prog = true
            }
          }
        }
      }
    }

    for (let u = 0; u < 18; u++) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        let bM = 0
        let cnt = 0
        for (const ci of IND_UNITS[u]) {
          if (cand[ci] & bit) {
            bM |= 1 << indBox(ci)
            cnt++
          }
        }
        if (cnt >= 2 && IND_POP[bM] === 1) {
          const b = IND_BIT2D[bM] - 1
          for (const ci of IND_UNITS[18 + b]) {
            const inU = u < 9 ? ((ci / 9) | 0) === u : ci % 9 === u - 9
            if (!inU && cand[ci] & bit) {
              cand[ci] &= ~bit
              prog = true
            }
          }
        }
      }
    }
    if (prog) continue

    for (let u = 0; u < 27; u++) {
      const pairs = IND_UNITS[u].filter((ci) => IND_POP[cand[ci]] === 2)
      for (let a = 0; a < pairs.length; a++) {
        for (let b = a + 1; b < pairs.length; b++) {
          const m = cand[pairs[a]]
          if (m === cand[pairs[b]]) {
            for (const ci of IND_UNITS[u]) {
              if (ci !== pairs[a] && ci !== pairs[b] && cand[ci] & m) {
                cand[ci] &= ~m
                prog = true
              }
            }
          }
        }
      }
    }
    if (!prog) break
  }

  return { solved: empty === 0, grid: g }
}

describe('Meadow Sudoku Engine — 100 Campaign Gardens & 1,000 Daily UTC Boards', () => {
  it('ALL 100 Campaign Gardens: exact unique solution === 1, 100% pure human-logic solvable, tier givens in range, 0 duplicates, 0 modulo aliasing', () => {
    const sigs = new Set<string>()
    const tierCounts = new Map<string, number>()
    const titleCounts = new Map<string, number>()
    const parCounts = new Map<number, number>()
    const comboSet = new Set<string>()

    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      tierCounts.set(cfg.tierId, (tierCounts.get(cfg.tierId) ?? 0) + 1)
      titleCounts.set(cfg.title, (titleCounts.get(cfg.title) ?? 0) + 1)
      parCounts.set(cfg.parSec, (parCounts.get(cfg.parSec) ?? 0) + 1)
      comboSet.add(`${cfg.tierId}|${cfg.title}`)

      const st = createGameState(cfg)
      verifyValidCompletedGrid(st.solution, `Campaign L${lvl}`)

      let givens = 0
      for (let i = 0; i < 81; i++) {
        if (st.givens[i]) {
          expect(st.givens[i], `Campaign L${lvl} given matches solution`).toBe(st.solution[i])
          givens++
        }
      }
      expect(givens).toBe(st.givensCount)
      expect(givens).toBeGreaterThanOrEqual(cfg.tier.minGivens)
      expect(givens).toBeLessThanOrEqual(cfg.tier.maxGivens)

      const sig = Array.from(st.givens).join('')
      expect(sigs.has(sig), `Duplicate campaign board at L${lvl}`).toBe(false)
      sigs.add(sig)

      expect(countSolutions(st.givens, 2), `Engine countSolutions L${lvl}`).toBe(1)
      expect(independentCountSolutions(st.givens), `Independent countSolutions L${lvl}`).toBe(1)

      const human = independentHumanLogicSolve(st.givens)
      expect(human.solved, `Campaign L${lvl} zero-guessing solvable`).toBe(true)
      expect(Array.from(human.grid)).toEqual(Array.from(st.solution))
    }

    expect(sigs.size).toBe(100)
    expect(tierCounts.get('gentle')).toBe(25)
    expect(tierCounts.get('meadow')).toBe(30)
    expect(tierCounts.get('canopy')).toBe(30)
    expect(tierCounts.get('master')).toBe(15)
    expect(titleCounts.size).toBe(7)
    expect(parCounts.size).toBe(4)
    expect(comboSet.size).toBe(28)

    for (const lvl of [1, 26, 56, 86, 100]) {
      const a = createGameState(getCampaignConfig(lvl))
      const b = createGameState(getCampaignConfig(lvl))
      expect(Array.from(a.givens)).toEqual(Array.from(b.givens))
      expect(Array.from(a.solution)).toEqual(Array.from(b.solution))
    }
  })

  it('ALL 1,000 consecutive Daily UTC boards: exact unique solution === 1, 100% pure human-logic solvable, 0 duplicates, 0 modulo aliasing', () => {
    const startUtc = Date.UTC(2026, 0, 1)
    const sigs = new Set<string>()
    const tierCounts = new Map<string, number>()
    const titleCounts = new Map<string, number>()
    const parCounts = new Map<number, number>()
    const comboSet = new Set<string>()
    let prevSig = ''
    let prevSeed = -1

    for (let i = 0; i < 1000; i++) {
      const dt = new Date(startUtc + i * 86_400_000)
      const key = getUtcDayKey(dt)
      const cfg = getDailyConfig(key)
      expect(cfg.dayNumber).toBe(i + 1)
      expect(cfg.seed).not.toBe(prevSeed)
      prevSeed = cfg.seed

      tierCounts.set(cfg.tierId, (tierCounts.get(cfg.tierId) ?? 0) + 1)
      titleCounts.set(cfg.title, (titleCounts.get(cfg.title) ?? 0) + 1)
      parCounts.set(cfg.parSec, (parCounts.get(cfg.parSec) ?? 0) + 1)
      comboSet.add(`${cfg.tierId}|${cfg.title}`)

      const st = createGameState(cfg)
      verifyValidCompletedGrid(st.solution, `Daily #${i + 1} ${key}`)
      expect(st.givensCount).toBeGreaterThanOrEqual(cfg.tier.minGivens)
      expect(st.givensCount).toBeLessThanOrEqual(cfg.tier.maxGivens)

      const sig = Array.from(st.givens).join('')
      expect(sig).not.toBe(prevSig)
      expect(sigs.has(sig), `Duplicate daily board at ${key}`).toBe(false)
      sigs.add(sig)
      prevSig = sig

      expect(independentCountSolutions(st.givens), `Daily #${i + 1} unique`).toBe(1)
      const human = independentHumanLogicSolve(st.givens)
      expect(human.solved, `Daily #${i + 1} zero-guessing`).toBe(true)
      expect(Array.from(human.grid)).toEqual(Array.from(st.solution))
    }

    expect(sigs.size).toBe(1000)
    expect(tierCounts.size).toBe(4)
    for (const v of tierCounts.values()) expect(v).toBe(250)
    expect(titleCounts.size).toBe(7)
    for (const v of titleCounts.values()) {
      expect(v).toBeGreaterThanOrEqual(142)
      expect(v).toBeLessThanOrEqual(143)
    }
    expect(parCounts.size).toBe(4)
    expect(comboSet.size).toBe(28)
  }, 60_000)
})

describe('Meadow Sudoku Gameplay — Notes Pruning, 9-of-9 Counts, Undo + Sunbeam Reveal, Smart Hint & Pause-Safe Timer', () => {
  it('Notes toggle, automatic peer note-pruning on digit placement, Undo restoration & mistake tracking', () => {
    const st = createGameState(getCampaignConfig(1))
    let idx = -1
    let peerIdx = -1
    for (let i = 0; i < 81; i++) {
      if (st.locked[i]) continue
      const p = PEERS[i].find((x) => !st.locked[x])
      if (p !== undefined) {
        idx = i
        peerIdx = p
        break
      }
    }
    expect(idx).toBeGreaterThanOrEqual(0)
    expect(peerIdx).toBeGreaterThanOrEqual(0)

    const solDigit = st.solution[idx]
    const otherDigit = (solDigit % 9) + 1

    expect(stateToggleNote(st, peerIdx, solDigit).added).toBe(true)
    expect(stateToggleNote(st, peerIdx, otherDigit).added).toBe(true)
    expect(Boolean(st.notes[peerIdx] & (1 << (solDigit - 1)))).toBe(true)
    expect(Boolean(st.notes[peerIdx] & (1 << (otherDigit - 1)))).toBe(true)

    const placed = statePlaceDigit(st, idx, solDigit)
    expect(placed.changed).toBe(true)
    expect(placed.mistake).toBe(false)
    expect(placed.pruned).toBeGreaterThanOrEqual(1)
    expect(Boolean(st.notes[peerIdx] & (1 << (solDigit - 1)))).toBe(false)
    expect(Boolean(st.notes[peerIdx] & (1 << (otherDigit - 1)))).toBe(true)
    expect(st.score).toBeGreaterThanOrEqual(50)

    const undone = stateUndo(st)
    expect(undone?.undone).toBe(true)
    expect(st.board[idx]).toBe(0)
    expect(Boolean(st.notes[peerIdx] & (1 << (solDigit - 1)))).toBe(true)

    const wrong = statePlaceDigit(st, idx, otherDigit)
    expect(wrong.changed).toBe(true)
    expect(wrong.mistake).toBe(true)
    expect(st.mistakes).toBe(1)
    expect(getConflicts(st)[idx]).toBe(1)

    stateUndo(st)
    expect(st.board[idx]).toBe(0)
    expect(st.mistakes).toBe(1)

    const lenBefore = st.undoStack.length
    const givenIdx = Array.from(st.givens).findIndex((v) => v > 0)
    expect(statePlaceDigit(st, givenIdx, 1).changed).toBe(false)
    expect(stateEraseCell(st, givenIdx).changed).toBe(false)
    expect(stateEraseCell(st, idx).changed).toBe(false)
    expect(st.undoStack.length).toBe(lenBefore)
  })

  it('9-of-9 digit completion tracking only reaches 9 on true solution placements and wins when all 81 match', () => {
    const st = createGameState(getCampaignConfig(1))
    const targetDigit = 5
    const before = getDigitCounts(st)[targetDigit]
    expect(before).toBeLessThan(9)

    for (let i = 0; i < 81; i++) {
      if (st.solution[i] === targetDigit && !st.locked[i]) {
        const res = statePlaceDigit(st, i, targetDigit)
        expect(res.changed).toBe(true)
        expect(res.mistake).toBe(false)
      }
    }
    expect(getDigitCounts(st)[targetDigit]).toBe(9)

    // Complete remaining cells to test full solve + rating + share card
    for (let i = 0; i < 81; i++) {
      if (st.board[i] === 0) {
        statePlaceDigit(st, i, st.solution[i])
      }
    }
    expect(isBoardSolved(st)).toBe(true)
    expect(st.won).toBe(true)

    const rating = computeRating(st, 120)
    expect(rating.stars).toBe(3)
    expect(rating.pureBonus).toBe(400)
    expect(rating.cleanBonus).toBe(350)
    const share = buildShareText(st, 120, rating)
    expect(share).toContain('Meadow Sudoku · Level 1 (Gentle)')
    expect(share).toContain('★★★')
    expect(share).toContain('Pure Logic')
  })

  it('Sunbeam Reveal (1x/board) stays strictly monotonic across Undo while preserving prior valid user steps', () => {
    const st = createGameState(getCampaignConfig(2))
    const emptyCells: number[] = []
    for (let i = 0; i < 81; i++) if (!st.locked[i]) emptyCells.push(i)
    expect(emptyCells.length).toBeGreaterThanOrEqual(10)

    const step = findNextLogicStep(st)
    expect(step).not.toBeNull()
    const cellB = step!.cell
    const cellA = emptyCells.find((i) => i !== cellB && !PEERS[cellB].includes(i))!
    const cellC = emptyCells.find((i) => i !== cellB && i !== cellA)!
    const peerOfB = PEERS[cellB].find((i) => !st.locked[i] && i !== cellA && i !== cellC)!

    expect(statePlaceDigit(st, cellA, st.solution[cellA]).changed).toBe(true)
    expect(stateToggleNote(st, peerOfB, st.solution[cellB]).changed).toBe(true)
    expect(stateToggleNote(st, cellB, st.solution[cellB]).changed).toBe(true)

    const rev = stateApplySunbeamReveal(st, cellB)
    expect(rev).not.toBeNull()
    expect(rev!.rescued).toBe(true)
    expect(rev!.idx).toBe(cellB)
    expect(st.rescueUsed).toBe(true)
    expect(st.locked[cellB]).toBe(1)
    expect(st.revealed[cellB]).toBe(1)
    expect(st.board[cellB]).toBe(st.solution[cellB])
    expect(Boolean(st.notes[peerOfB] & (1 << (st.solution[cellB] - 1)))).toBe(false)
    expect(stateApplySunbeamReveal(st, cellC)).toBeNull()

    expect(statePlaceDigit(st, cellC, st.solution[cellC]).changed).toBe(true)
    const u1 = stateUndo(st)
    expect(u1?.undone).toBe(true)
    expect(st.board[cellC]).toBe(0)
    expect(st.board[cellB]).toBe(st.solution[cellB])
    expect(st.locked[cellB]).toBe(1)
    expect(st.revealed[cellB]).toBe(1)

    let undoneCellA = false
    let guard = 0
    while (hasEffectiveUndo(st) && guard++ < 10) {
      const u = stateUndo(st)
      expect(u?.undone).toBe(true)
      expect(st.board[cellB]).toBe(st.solution[cellB])
      expect(st.locked[cellB]).toBe(1)
      expect(st.revealed[cellB]).toBe(1)
      expect(st.rescueUsed).toBe(true)
      if (st.board[cellA] === 0) undoneCellA = true
    }
    expect(undoneCellA).toBe(true)
    expect(hasEffectiveUndo(st)).toBe(false)
    expect(stateUndo(st)).toBeNull()
  })

  it('Smart Logic Hint explains exact human deduction without mutating board', () => {
    const st = createGameState(getCampaignConfig(1))
    const before = Array.from(st.board)
    const hint = findNextLogicStep(st)
    expect(hint).not.toBeNull()
    expect(hint!.message).toMatch(/Naked Single|Hidden Single|Pointing Pair|Box-Line|Naked Pair/)
    expect(Array.from(st.board)).toEqual(before)
  })

  it('Pause-safe timer accumulates only active play time with 0s jump across pauses', () => {
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 4500, true)).toBe(3)
    expect(updateRunTimer(tm, 4500, false)).toBe(3)
    expect(updateRunTimer(tm, 19500, false)).toBe(3)
    expect(updateRunTimer(tm, 19500, true)).toBe(3)
    expect(updateRunTimer(tm, 21500, true)).toBe(5)
    expect(formatTime(125)).toBe('2:05')
  })

  it('WCAG AAA numeral & pencil-mark contrast strictly exceeds 7.0:1 across all 25 cell states', () => {
    const hexToRgb = (h: string): [number, number, number] => {
      const n = parseInt(h.slice(1), 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    const lum = ([r, g, b]: [number, number, number]) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const ratio = (a: [number, number, number], b: [number, number, number]) => {
      const x = lum(a)
      const y = lum(b)
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    const pairs: [string, string, string][] = [
      ['given normal', SUDOKU_PALETTE.givenInk, '#f0ecdc'],
      ['given peer', SUDOKU_PALETTE.givenInk, '#e2e9da'],
      ['given same-digit', SUDOKU_PALETTE.givenInk, '#d0e7d4'],
      ['given hint-unit', SUDOKU_PALETTE.givenInk, '#f6efd1'],
      ['given selected', SUDOKU_PALETTE.givenInk, '#c5e3cb'],
      ['player normal', SUDOKU_PALETTE.playerInk, '#fffef9'],
      ['player peer', SUDOKU_PALETTE.playerInk, '#e7f1e6'],
      ['player same-digit', SUDOKU_PALETTE.playerInk, '#d0e7d4'],
      ['player hint-unit', SUDOKU_PALETTE.playerInk, '#f6efd1'],
      ['player selected', SUDOKU_PALETTE.playerInk, '#c5e3cb'],
      ['revealed normal', SUDOKU_PALETTE.revealedInk, '#fdf2cf'],
      ['revealed peer', SUDOKU_PALETTE.revealedInk, '#f7e8b4'],
      ['revealed same-digit', SUDOKU_PALETTE.revealedInk, '#f5de96'],
      ['revealed hint-unit', SUDOKU_PALETTE.revealedInk, '#f6efd1'],
      ['revealed selected', SUDOKU_PALETTE.revealedInk, '#f8df8c'],
      ['conflict normal', SUDOKU_PALETTE.conflictInk, '#fde2e6'],
      ['conflict selected', SUDOKU_PALETTE.conflictInk, '#f9c8d0'],
      ['note normal', SUDOKU_PALETTE.noteInk, '#fffef9'],
      ['note peer', SUDOKU_PALETTE.noteInk, '#e7f1e6'],
      ['note hint-unit', SUDOKU_PALETTE.noteInk, '#f6efd1'],
      ['note selected', SUDOKU_PALETTE.noteInk, '#c5e3cb'],
    ]
    for (const [label, fg, bg] of pairs) {
      expect(ratio(hexToRgb(fg), hexToRgb(bg)), label).toBeGreaterThan(7.0)
    }
    const haloFg = hexToRgb('#1d5939')
    for (const bg of ['#fffef9', '#e7f1e6', '#f6efd1', '#c5e3cb']) {
      const b = hexToRgb(bg)
      const comp: [number, number, number] = [
        haloFg[0] * 0.16 + b[0] * 0.84,
        haloFg[1] * 0.16 + b[1] * 0.84,
        haloFg[2] * 0.16 + b[2] * 0.84,
      ]
      expect(ratio(hexToRgb(SUDOKU_PALETTE.noteHiInk), comp), `note-hi ${bg}`).toBeGreaterThan(7.0)
    }
  })
})
