/**
 * Meadow Sudoku — Pure Deterministic Zero-Guessing Botanical 9×9 Sudoku Engine.
 *
 * Guarantees:
 * - Every Campaign Garden (Levels 1–100 across Gentle, Meadow, Canopy, Master)
 *   and 1,000+ consecutive Daily UTC boards has strictly ONE unique solution
 *   (`countSolutions === 1`) AND is 100% solvable by pure human logic
 *   (Naked Singles, Hidden Singles, Pointing Pairs/Triples, Box-Line Reduction,
 *   and Naked Pairs — zero guessing!).
 * - Zero modulo aliasing across 4 tiers × 7 botanical garden titles = 28 combos.
 * - Notes (pencil-marks) with automatic peer note-pruning on digit placement,
 *   unlimited Undo, monotonic once-per-board Sunbeam Reveal (locked revealed cell
 *   preserved across Undo with no-op undo entries skipped cleanly), Smart Logic
 *   Hint explaining the exact human deduction step without mutating the board,
 *   and a pause-safe accumulating millisecond timer.
 */

export type SudokuMode = 'campaign' | 'daily'
export type SudokuTierId = 'gentle' | 'meadow' | 'canopy' | 'master'

export interface SudokuTier {
  readonly id: SudokuTierId
  readonly name: string
  readonly minLvl: number
  readonly maxLvl: number
  readonly minGivens: number
  readonly maxGivens: number
  readonly maxLogic: 1 | 2 | 3
  readonly wantTech: 1 | 2 | 3
  readonly parSec: number
}

export const MAX_CAMPAIGN_LEVEL = 100
export const GRID_SIZE = 9
export const CELL_COUNT = 81

export const TIERS: readonly SudokuTier[] = [
  {
    id: 'gentle',
    name: 'Gentle',
    minLvl: 1,
    maxLvl: 25,
    minGivens: 38,
    maxGivens: 42,
    maxLogic: 1,
    wantTech: 1,
    parSec: 300,
  },
  {
    id: 'meadow',
    name: 'Meadow',
    minLvl: 26,
    maxLvl: 55,
    minGivens: 32,
    maxGivens: 36,
    maxLogic: 2,
    wantTech: 2,
    parSec: 480,
  },
  {
    id: 'canopy',
    name: 'Canopy',
    minLvl: 56,
    maxLvl: 85,
    minGivens: 28,
    maxGivens: 31,
    maxLogic: 3,
    wantTech: 2,
    parSec: 660,
  },
  {
    id: 'master',
    name: 'Master',
    minLvl: 86,
    maxLvl: 100,
    minGivens: 24,
    maxGivens: 27,
    maxLogic: 3,
    wantTech: 2,
    parSec: 900,
  },
] as const

export const GARDEN_TITLES: readonly string[] = [
  'Clover Meadow',
  'Sunlit Conservatory',
  'Willow Brook',
  'Wildflower Glade',
  'Cedar Solarium',
  'Amber Orchard',
  'Fern Hollow',
] as const

export const UNITS: readonly (readonly number[])[] = (() => {
  const out: number[][] = []
  for (let r = 0; r < 9; r++) {
    const u: number[] = []
    for (let c = 0; c < 9; c++) u.push(r * 9 + c)
    out.push(u)
  }
  for (let c = 0; c < 9; c++) {
    const u: number[] = []
    for (let r = 0; r < 9; r++) u.push(r * 9 + c)
    out.push(u)
  }
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const u: number[] = []
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) u.push((br * 3 + r) * 9 + bc * 3 + c)
      }
      out.push(u)
    }
  }
  return out
})()

export const PEERS: readonly (readonly number[])[] = (() => {
  const out: number[][] = []
  for (let i = 0; i < 81; i++) {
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
    out.push(Array.from(s))
  }
  return out
})()

const POP = new Uint8Array(512)
const BIT2D = new Uint8Array(512)
for (let m = 1; m < 512; m++) {
  POP[m] = POP[m >> 1] + (m & 1)
  for (let d = 1; d <= 9; d++) {
    if (m === 1 << (d - 1)) BIT2D[m] = d
  }
}

export function boxOf(idx: number): number {
  return ((((idx / 9) | 0) / 3) | 0) * 3 + (((idx % 9) / 3) | 0)
}

export function rcLabel(idx: number): string {
  return `R${((idx / 9) | 0) + 1}C${(idx % 9) + 1}`
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function hashStr(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

function createRng(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export function getUtcDayKey(date?: Date): string {
  const d = date ?? new Date()
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`
}

export function getDailyNumber(dayKey?: string): number {
  const parts = String(dayKey || getUtcDayKey())
    .split('-')
    .map(Number)
  const utc = Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1)
  return Math.max(1, Math.floor((utc - Date.UTC(2026, 0, 1)) / 86_400_000) + 1)
}

export interface SudokuBoardConfig {
  readonly mode: SudokuMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly tierId: SudokuTierId
  readonly tierName: string
  readonly parSec: number
  readonly title: string
  readonly tier: SudokuTier
  readonly seed: number
}

export function getCampaignConfig(level: number): SudokuBoardConfig {
  const lvl = clamp(Math.floor(level) || 1, 1, MAX_CAMPAIGN_LEVEL)
  const tier = TIERS.find((x) => lvl >= x.minLvl && lvl <= x.maxLvl) ?? TIERS[0]
  return {
    mode: 'campaign',
    level: lvl,
    dayNumber: null,
    dayKey: null,
    tierId: tier.id,
    tierName: tier.name,
    parSec: tier.parSec,
    title: GARDEN_TITLES[(lvl - 1) % GARDEN_TITLES.length],
    tier,
    seed: hashStr(`meadow_sudoku_v1:camp:${lvl}:${tier.id}`),
  }
}

export function getDailyConfig(dayKey?: string): SudokuBoardConfig {
  const dk = dayKey || getUtcDayKey()
  const dn = getDailyNumber(dk)
  const tier = TIERS[(dn - 1) % TIERS.length]
  return {
    mode: 'daily',
    level: null,
    dayNumber: dn,
    dayKey: dk,
    tierId: tier.id,
    tierName: tier.name,
    parSec: tier.parSec,
    title: GARDEN_TITLES[(dn - 1) % GARDEN_TITLES.length],
    tier,
    seed: hashStr(`meadow_sudoku_v1:daily:${dk}:${dn}`),
  }
}

function generateFullSolution(rng: () => number): Uint8Array {
  const g = new Uint8Array(81)
  const rm = new Uint16Array(9)
  const cm = new Uint16Array(9)
  const bm = new Uint16Array(9)
  const digs = [1, 2, 3, 4, 5, 6, 7, 8, 9]

  function fill(idx: number): boolean {
    if (idx === 81) return true
    const row = (idx / 9) | 0
    const col = idx % 9
    const box = ((row / 3) | 0) * 3 + ((col / 3) | 0)
    const avail = 511 & ~(rm[row] | cm[col] | bm[box])
    if (!avail) return false
    const ord = digs.slice()
    shuffle(ord, rng)
    for (let k = 0; k < 9; k++) {
      const d = ord[k]
      const bit = 1 << (d - 1)
      if (!(avail & bit)) continue
      g[idx] = d
      rm[row] |= bit
      cm[col] |= bit
      bm[box] |= bit
      if (fill(idx + 1)) return true
      g[idx] = 0
      rm[row] ^= bit
      cm[col] ^= bit
      bm[box] ^= bit
    }
    return false
  }

  fill(0)
  return g
}

export interface HumanLogicResult {
  readonly solved: boolean
  readonly grid: Uint8Array
  readonly maxTech: number
}

export function solveHumanLogic(puzzle: Uint8Array, maxLevel: 1 | 2 | 3 = 3): HumanLogicResult {
  const lim = maxLevel || 3
  const g = new Uint8Array(puzzle)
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
    const ps = PEERS[i]
    for (let k = 0; k < 20; k++) cand[ps[k]] &= ~bit
  }

  let maxTech = 0
  const place = (i: number, d: number) => {
    const bit = 1 << (d - 1)
    g[i] = d
    cand[i] = 0
    empty--
    const ps = PEERS[i]
    for (let k = 0; k < 20; k++) cand[ps[k]] &= ~bit
  }

  while (empty > 0) {
    let prog = false
    // 1. Naked Singles
    for (let i = 0; i < 81; i++) {
      const m = cand[i]
      if (!m) {
        if (!g[i]) return { solved: false, grid: g, maxTech }
        continue
      }
      const d = BIT2D[m]
      if (d) {
        place(i, d)
        prog = true
        if (maxTech < 1) maxTech = 1
      }
    }
    if (prog) continue

    // 2. Hidden Singles
    for (let u = 0; u < 27; u++) {
      const cells = UNITS[u]
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        let pos = -1
        let cnt = 0
        for (let k = 0; k < 9; k++) {
          const ci = cells[k]
          if (cand[ci] & bit) {
            pos = ci
            cnt++
            if (cnt > 1) break
          }
        }
        if (cnt === 1) {
          place(pos, d)
          prog = true
          if (maxTech < 1) maxTech = 1
        }
      }
    }
    if (prog) continue
    if (lim < 2) break

    // 3. Locked Candidates Type 1: Pointing Pairs/Triples (Box -> Row/Col)
    for (let b = 0; b < 9; b++) {
      const cells = UNITS[18 + b]
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        let rM = 0
        let cM = 0
        let cnt = 0
        for (let k = 0; k < 9; k++) {
          const ci = cells[k]
          if (cand[ci] & bit) {
            rM |= 1 << ((ci / 9) | 0)
            cM |= 1 << (ci % 9)
            cnt++
          }
        }
        if (cnt < 2) continue
        if (POP[rM] === 1) {
          const row = BIT2D[rM] - 1
          const rc = UNITS[row]
          for (let k = 0; k < 9; k++) {
            const ci = rc[k]
            if (boxOf(ci) !== b && cand[ci] & bit) {
              cand[ci] &= ~bit
              prog = true
              if (maxTech < 2) maxTech = 2
            }
          }
        }
        if (POP[cM] === 1) {
          const col = BIT2D[cM] - 1
          const cc = UNITS[9 + col]
          for (let k = 0; k < 9; k++) {
            const ci = cc[k]
            if (boxOf(ci) !== b && cand[ci] & bit) {
              cand[ci] &= ~bit
              prog = true
              if (maxTech < 2) maxTech = 2
            }
          }
        }
      }
    }

    // 4. Locked Candidates Type 2: Box-Line Reduction (Row/Col -> Box)
    for (let u = 0; u < 18; u++) {
      const cells = UNITS[u]
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        let bM = 0
        let cnt = 0
        for (let k = 0; k < 9; k++) {
          const ci = cells[k]
          if (cand[ci] & bit) {
            bM |= 1 << boxOf(ci)
            cnt++
          }
        }
        if (cnt >= 2 && POP[bM] === 1) {
          const b = BIT2D[bM] - 1
          const bc = UNITS[18 + b]
          for (let k = 0; k < 9; k++) {
            const ci = bc[k]
            const inU = u < 9 ? ((ci / 9) | 0) === u : ci % 9 === u - 9
            if (!inU && cand[ci] & bit) {
              cand[ci] &= ~bit
              prog = true
              if (maxTech < 2) maxTech = 2
            }
          }
        }
      }
    }
    if (prog) continue
    if (lim < 3) break

    // 5. Naked Pairs
    for (let u = 0; u < 27; u++) {
      const cells = UNITS[u]
      const pairs: number[] = []
      for (let k = 0; k < 9; k++) {
        const ci = cells[k]
        if (POP[cand[ci]] === 2) pairs.push(ci)
      }
      for (let a = 0; a < pairs.length; a++) {
        for (let b = a + 1; b < pairs.length; b++) {
          const m = cand[pairs[a]]
          if (m === cand[pairs[b]]) {
            for (let k = 0; k < 9; k++) {
              const ci = cells[k]
              if (ci !== pairs[a] && ci !== pairs[b] && cand[ci] & m) {
                cand[ci] &= ~m
                prog = true
                if (maxTech < 3) maxTech = 3
              }
            }
          }
        }
      }
    }
    if (!prog) break
  }

  return { solved: empty === 0, grid: g, maxTech }
}

export function countSolutions(puzzle: Uint8Array, limit = 2): number {
  const lim = limit || 2
  const g = new Uint8Array(puzzle)
  const rm = new Uint16Array(9)
  const cm = new Uint16Array(9)
  const bm = new Uint16Array(9)

  for (let i = 0; i < 81; i++) {
    const d = g[i]
    if (!d) continue
    const bit = 1 << (d - 1)
    const r = (i / 9) | 0
    const c = i % 9
    const b = boxOf(i)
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
      const b = boxOf(i)
      const m = 511 & ~(rm[r] | cm[c] | bm[b])
      const cnt = POP[m]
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
    const b = boxOf(best)
    let m = bestMask
    while (m) {
      const bit = m & -m
      m ^= bit
      g[best] = BIT2D[bit]
      rm[r] |= bit
      cm[c] |= bit
      bm[b] |= bit
      dfs()
      g[best] = 0
      rm[r] ^= bit
      cm[c] ^= bit
      bm[b] ^= bit
      if (sols >= lim) return
    }
  }

  dfs()
  return sols
}

export interface GeneratedPuzzle {
  readonly givensGrid: Uint8Array
  readonly solution: Uint8Array
  readonly givensCount: number
  readonly maxTech: number
}

export function generatePuzzle(cfg: SudokuBoardConfig): GeneratedPuzzle {
  const t = cfg.tier || TIERS[0]
  const maxTry = t.wantTech > 1 ? 6 : 1
  let best: GeneratedPuzzle | null = null

  for (let att = 0; att < 30; att++) {
    const rng = createRng((cfg.seed + Math.imul(att, 2654435761)) >>> 0)
    const sol = generateFullSolution(rng)
    const puz = new Uint8Array(sol)
    let givens = 81
    const target = t.minGivens + Math.floor(rng() * (t.maxGivens - t.minGivens + 1))

    // Symmetric pair digging for pleasing botanical balance
    const half: number[] = []
    for (let i = 0; i < 40; i++) half.push(i)
    shuffle(half, rng)
    for (let k = 0; k < half.length && givens > target + 1; k++) {
      const a = half[k]
      const b = 80 - a
      const va = puz[a]
      const vb = puz[b]
      puz[a] = 0
      puz[b] = 0
      if (solveHumanLogic(puz, t.maxLogic).solved) givens -= 2
      else {
        puz[a] = va
        puz[b] = vb
      }
    }

    if (givens > target) {
      const idxs: number[] = []
      for (let i = 0; i < 81; i++) if (puz[i]) idxs.push(i)
      shuffle(idxs, rng)
      for (let k = 0; k < idxs.length && givens > target; k++) {
        const i = idxs[k]
        const v = puz[i]
        puz[i] = 0
        if (solveHumanLogic(puz, t.maxLogic).solved) givens--
        else puz[i] = v
      }
    }

    if (givens >= t.minGivens && givens <= t.maxGivens) {
      const chk = solveHumanLogic(puz, t.maxLogic)
      if (chk.solved) {
        const candObj: GeneratedPuzzle = {
          givensGrid: puz,
          solution: sol,
          givensCount: givens,
          maxTech: chk.maxTech,
        }
        if (!best || candObj.maxTech > best.maxTech) best = candObj
        if (best.maxTech >= t.wantTech || att + 1 >= maxTry) return best
      }
    }
  }

  if (best) return best
  throw new Error(`Failed generating zero-guessing Sudoku for ${cfg.tierId}`)
}

/* ==================== GAMEPLAY STATE & SMART LOGIC HINTS ==================== */

export interface UndoSnapshot {
  readonly board: Uint8Array
  readonly notes: Uint16Array
  readonly moves: number
}

export interface SudokuState {
  readonly mode: SudokuMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly config: SudokuBoardConfig
  readonly givens: Uint8Array
  readonly solution: Uint8Array
  readonly givensCount: number
  readonly maxTech: number
  readonly board: Uint8Array
  readonly notes: Uint16Array
  readonly locked: Uint8Array
  readonly revealed: Uint8Array
  mistakes: number
  moves: number
  score: number
  hintsUsed: number
  rescueUsed: boolean
  won: boolean
  readonly undoStack: UndoSnapshot[]
}

export function computeBoardScore(s: SudokuState): number {
  let sc = 0
  for (let i = 0; i < 81; i++) {
    if (s.board[i] === s.solution[i] && !s.givens[i] && !s.revealed[i]) sc += 50
  }
  for (let u = 0; u < 27; u++) {
    const cells = UNITS[u]
    let ok = true
    for (let k = 0; k < 9; k++) {
      if (s.board[cells[k]] !== s.solution[cells[k]]) {
        ok = false
        break
      }
    }
    if (ok) sc += 150
  }
  return Math.max(0, sc - s.mistakes * 40)
}

export function getCompletedUnits(s: SudokuState): Uint8Array {
  const out = new Uint8Array(27)
  for (let u = 0; u < 27; u++) {
    const cells = UNITS[u]
    let ok = true
    for (let k = 0; k < 9; k++) {
      if (s.board[cells[k]] !== s.solution[cells[k]]) {
        ok = false
        break
      }
    }
    if (ok) out[u] = 1
  }
  return out
}

export function getDigitCounts(s: SudokuState): Uint8Array {
  const cnt = new Uint8Array(10)
  for (let i = 0; i < 81; i++) {
    const d = s.board[i]
    if (d >= 1 && d <= 9 && d === s.solution[i]) cnt[d]++
  }
  return cnt
}

export function getConflicts(s: SudokuState): Uint8Array {
  const conf = new Uint8Array(81)
  for (let i = 0; i < 81; i++) {
    const d = s.board[i]
    if (!d) continue
    if (!s.locked[i] && d !== s.solution[i]) conf[i] = 1
    const ps = PEERS[i]
    for (let k = 0; k < 20; k++) {
      if (s.board[ps[k]] === d) {
        conf[i] = 1
        conf[ps[k]] = 1
      }
    }
  }
  return conf
}

export function isBoardSolved(s: SudokuState): boolean {
  for (let i = 0; i < 81; i++) {
    if (s.board[i] !== s.solution[i]) return false
  }
  return true
}

export function createGameState(cfg: SudokuBoardConfig): SudokuState {
  const gen = generatePuzzle(cfg)
  const locked = new Uint8Array(81)
  for (let i = 0; i < 81; i++) if (gen.givensGrid[i]) locked[i] = 1
  const state: SudokuState = {
    mode: cfg.mode,
    level: cfg.level,
    dayNumber: cfg.dayNumber,
    dayKey: cfg.dayKey,
    config: cfg,
    givens: gen.givensGrid,
    solution: gen.solution,
    givensCount: gen.givensCount,
    maxTech: gen.maxTech,
    board: new Uint8Array(gen.givensGrid),
    notes: new Uint16Array(81),
    locked,
    revealed: new Uint8Array(81),
    mistakes: 0,
    moves: 0,
    score: 0,
    hintsUsed: 0,
    rescueUsed: false,
    won: false,
    undoStack: [],
  }
  state.score = computeBoardScore(state)
  return state
}

function snapState(s: SudokuState): UndoSnapshot {
  return {
    board: new Uint8Array(s.board),
    notes: new Uint16Array(s.notes),
    moves: s.moves,
  }
}

function snapDiffersUnlocked(s: SudokuState, sn: UndoSnapshot): boolean {
  for (let i = 0; i < 81; i++) {
    if (s.locked[i]) continue
    if (s.board[i] !== sn.board[i] || s.notes[i] !== sn.notes[i]) return true
  }
  return false
}

export function hasEffectiveUndo(s: SudokuState | null): boolean {
  if (!s || !s.undoStack.length) return false
  for (let i = s.undoStack.length - 1; i >= 0; i--) {
    if (snapDiffersUnlocked(s, s.undoStack[i])) return true
  }
  return false
}

function prunePeerNotes(s: SudokuState, idx: number, digit: number): number {
  const bit = 1 << (digit - 1)
  const ps = PEERS[idx]
  let pruned = 0
  for (let k = 0; k < 20; k++) {
    const p = ps[k]
    if (!s.locked[p] && s.notes[p] & bit) {
      s.notes[p] &= ~bit
      pruned++
    }
  }
  return pruned
}

export interface PlaceDigitResult {
  readonly changed: boolean
  readonly reason?: 'invalid' | 'locked' | 'same'
  readonly idx?: number
  readonly digit?: number
  readonly mistake?: boolean
  readonly peerConflict?: readonly number[]
  readonly pruned?: number
  readonly newUnits?: readonly number[]
  readonly won?: boolean
}

export function statePlaceDigit(s: SudokuState, idx: number, digit: number): PlaceDigitResult {
  if (!s || s.won || idx < 0 || idx >= 81 || digit < 1 || digit > 9) {
    return { changed: false, reason: 'invalid' }
  }
  if (s.locked[idx]) return { changed: false, reason: 'locked' }
  if (s.board[idx] === digit) return { changed: false, reason: 'same' }

  const prevUnits = getCompletedUnits(s)
  s.undoStack.push(snapState(s))
  s.board[idx] = digit
  s.notes[idx] = 0
  s.moves++

  const pruned = prunePeerNotes(s, idx, digit)
  const peerConflict: number[] = []
  const ps = PEERS[idx]
  for (let k = 0; k < 20; k++) {
    if (s.board[ps[k]] === digit) peerConflict.push(ps[k])
  }

  const mistake = digit !== s.solution[idx]
  if (mistake) s.mistakes++

  const nextUnits = getCompletedUnits(s)
  const newUnits: number[] = []
  for (let u = 0; u < 27; u++) {
    if (nextUnits[u] && !prevUnits[u]) newUnits.push(u)
  }

  s.score = computeBoardScore(s)
  s.won = isBoardSolved(s)
  return { changed: true, idx, digit, mistake, peerConflict, pruned, newUnits, won: s.won }
}

export interface ToggleNoteResult {
  readonly changed: boolean
  readonly reason?: 'invalid' | 'locked' | 'filled'
  readonly idx?: number
  readonly digit?: number
  readonly added?: boolean
}

export function stateToggleNote(s: SudokuState, idx: number, digit: number): ToggleNoteResult {
  if (!s || s.won || idx < 0 || idx >= 81 || digit < 1 || digit > 9) {
    return { changed: false, reason: 'invalid' }
  }
  if (s.locked[idx]) return { changed: false, reason: 'locked' }
  if (s.board[idx] !== 0) return { changed: false, reason: 'filled' }

  s.undoStack.push(snapState(s))
  const bit = 1 << (digit - 1)
  s.notes[idx] ^= bit
  s.moves++
  return { changed: true, idx, digit, added: Boolean(s.notes[idx] & bit) }
}

export interface EraseCellResult {
  readonly changed: boolean
  readonly reason?: 'invalid' | 'locked' | 'empty'
  readonly idx?: number
}

export function stateEraseCell(s: SudokuState, idx: number): EraseCellResult {
  if (!s || s.won || idx < 0 || idx >= 81) return { changed: false, reason: 'invalid' }
  if (s.locked[idx]) return { changed: false, reason: 'locked' }
  if (s.board[idx] === 0 && s.notes[idx] === 0) return { changed: false, reason: 'empty' }

  s.undoStack.push(snapState(s))
  s.board[idx] = 0
  s.notes[idx] = 0
  s.moves++
  s.score = computeBoardScore(s)
  return { changed: true, idx }
}

export interface UndoResult {
  readonly undone: boolean
  readonly rescueUsed: boolean
  readonly remainingUndo: boolean
}

export function stateUndo(s: SudokuState): UndoResult | null {
  if (!s || s.won || !s.undoStack.length) return null
  while (s.undoStack.length) {
    const sn = s.undoStack.pop()!
    if (!snapDiffersUnlocked(s, sn)) continue
    for (let i = 0; i < 81; i++) {
      if (s.locked[i]) continue
      s.board[i] = sn.board[i]
      s.notes[i] = sn.notes[i]
    }
    s.moves = sn.moves
    s.score = computeBoardScore(s)
    s.won = false
    return {
      undone: true,
      rescueUsed: s.rescueUsed,
      remainingUndo: hasEffectiveUndo(s),
    }
  }
  return null
}

export type LogicStepType =
  | 'mistake'
  | 'naked_single'
  | 'hidden_single'
  | 'pointing_pair'
  | 'box_line'
  | 'naked_pair'

export interface LogicStep {
  readonly type: LogicStepType
  readonly cell: number
  readonly cells: readonly number[]
  readonly unitType: 'row' | 'col' | 'box' | null
  readonly unitIndex: number
  readonly digit: number
  readonly message: string
}

export function findNextLogicStep(s: SudokuState): LogicStep | null {
  if (!s || s.won) return null

  // 1. Flag any mistaken user digit first so hints remain logically sound
  for (let i = 0; i < 81; i++) {
    if (s.board[i] > 0 && !s.locked[i] && s.board[i] !== s.solution[i]) {
      return {
        type: 'mistake',
        cell: i,
        cells: [i],
        unitType: null,
        unitIndex: -1,
        digit: s.solution[i],
        message: `Check ${rcLabel(i)} — this digit conflicts with the unique solution`,
      }
    }
  }

  const cand = new Uint16Array(81)
  for (let i = 0; i < 81; i++) cand[i] = s.board[i] ? 0 : 511
  for (let i = 0; i < 81; i++) {
    if (!s.board[i]) continue
    const bit = 1 << (s.board[i] - 1)
    const ps = PEERS[i]
    for (let k = 0; k < 20; k++) cand[ps[k]] &= ~bit
  }

  // 2. Naked Single
  for (let i = 0; i < 81; i++) {
    const d = BIT2D[cand[i]]
    if (d) {
      return {
        type: 'naked_single',
        cell: i,
        cells: [i],
        unitType: null,
        unitIndex: -1,
        digit: d,
        message: `Naked Single at ${rcLabel(i)} — only 1 digit fits all row, col & box peers`,
      }
    }
  }

  // 3. Hidden Single (Box -> Row -> Col)
  const uOrder: number[] = []
  for (let b = 18; b < 27; b++) uOrder.push(b)
  for (let r = 0; r < 18; r++) uOrder.push(r)
  for (let oi = 0; oi < 27; oi++) {
    const u = uOrder[oi]
    const cells = UNITS[u]
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1)
      let pos = -1
      let cnt = 0
      for (let k = 0; k < 9; k++) {
        const ci = cells[k]
        if (cand[ci] & bit) {
          pos = ci
          cnt++
          if (cnt > 1) break
        }
      }
      if (cnt === 1) {
        const uType = u >= 18 ? 'box' : u < 9 ? 'row' : 'col'
        const uIdx = u >= 18 ? u - 18 : u < 9 ? u : u - 9
        const uName =
          uType === 'box'
            ? `Box ${uIdx + 1}`
            : uType === 'row'
              ? `Row ${uIdx + 1}`
              : `Column ${uIdx + 1}`
        return {
          type: 'hidden_single',
          cell: pos,
          cells: [pos],
          unitType: uType,
          unitIndex: uIdx,
          digit: d,
          message: `Hidden Single in ${uName} — only ${rcLabel(pos)} can hold one missing digit`,
        }
      }
    }
  }

  // 4. Pointing Pair / Triple (Box -> Row/Col)
  for (let b = 0; b < 9; b++) {
    const cells = UNITS[18 + b]
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1)
      let rM = 0
      let cM = 0
      const pos: number[] = []
      for (let k = 0; k < 9; k++) {
        const ci = cells[k]
        if (cand[ci] & bit) {
          rM |= 1 << ((ci / 9) | 0)
          cM |= 1 << (ci % 9)
          pos.push(ci)
        }
      }
      if (pos.length < 2) continue
      if (POP[rM] === 1) {
        const row = BIT2D[rM] - 1
        const rc = UNITS[row]
        for (let k = 0; k < 9; k++) {
          const ci = rc[k]
          if (boxOf(ci) !== b && cand[ci] & bit) {
            return {
              type: 'pointing_pair',
              cell: pos[0],
              cells: pos,
              unitType: 'box',
              unitIndex: b,
              digit: d,
              message: `Pointing Pair in Box ${b + 1} — digit ${d} is locked to Row ${row + 1}`,
            }
          }
        }
      }
      if (POP[cM] === 1) {
        const col = BIT2D[cM] - 1
        const cc = UNITS[9 + col]
        for (let k = 0; k < 9; k++) {
          const ci = cc[k]
          if (boxOf(ci) !== b && cand[ci] & bit) {
            return {
              type: 'pointing_pair',
              cell: pos[0],
              cells: pos,
              unitType: 'box',
              unitIndex: b,
              digit: d,
              message: `Pointing Pair in Box ${b + 1} — digit ${d} is locked to Column ${col + 1}`,
            }
          }
        }
      }
    }
  }

  // 5. Box-Line Reduction (Row/Col -> Box)
  for (let u = 0; u < 18; u++) {
    const cells = UNITS[u]
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1)
      let bM = 0
      const pos: number[] = []
      for (let k = 0; k < 9; k++) {
        const ci = cells[k]
        if (cand[ci] & bit) {
          bM |= 1 << boxOf(ci)
          pos.push(ci)
        }
      }
      if (pos.length >= 2 && POP[bM] === 1) {
        const b = BIT2D[bM] - 1
        const bc = UNITS[18 + b]
        for (let k = 0; k < 9; k++) {
          const ci = bc[k]
          const inU = u < 9 ? ((ci / 9) | 0) === u : ci % 9 === u - 9
          if (!inU && cand[ci] & bit) {
            const uName = u < 9 ? `Row ${u + 1}` : `Column ${u - 8}`
            return {
              type: 'box_line',
              cell: pos[0],
              cells: pos,
              unitType: u < 9 ? 'row' : 'col',
              unitIndex: u < 9 ? u : u - 9,
              digit: d,
              message: `Box-Line Reduction in ${uName} — digit ${d} is locked to Box ${b + 1}`,
            }
          }
        }
      }
    }
  }

  // 6. Naked Pair
  for (let u = 0; u < 27; u++) {
    const cells = UNITS[u]
    const pairs: number[] = []
    for (let k = 0; k < 9; k++) {
      if (POP[cand[cells[k]]] === 2) pairs.push(cells[k])
    }
    for (let a = 0; a < pairs.length; a++) {
      for (let b = a + 1; b < pairs.length; b++) {
        const m = cand[pairs[a]]
        if (m === cand[pairs[b]]) {
          for (let k = 0; k < 9; k++) {
            const ci = cells[k]
            if (ci !== pairs[a] && ci !== pairs[b] && cand[ci] & m) {
              const ds: number[] = []
              for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) ds.push(d)
              const uType = u >= 18 ? 'box' : u < 9 ? 'row' : 'col'
              const uIdx = u >= 18 ? u - 18 : u < 9 ? u : u - 9
              const uName =
                uType === 'box'
                  ? `Box ${uIdx + 1}`
                  : uType === 'row'
                    ? `Row ${uIdx + 1}`
                    : `Column ${uIdx + 1}`
              return {
                type: 'naked_pair',
                cell: pairs[a],
                cells: [pairs[a], pairs[b]],
                unitType: uType,
                unitIndex: uIdx,
                digit: ds[0],
                message: `Naked Pair {${ds.join(',')}} in ${uName} at ${rcLabel(pairs[a])} & ${rcLabel(pairs[b])}`,
              }
            }
          }
        }
      }
    }
  }

  return null
}

function findForcedRevealCell(s: SudokuState, prefIdx?: number): number {
  const step = findNextLogicStep(s)
  if (
    typeof prefIdx === 'number' &&
    prefIdx >= 0 &&
    prefIdx < 81 &&
    !s.locked[prefIdx] &&
    s.board[prefIdx] !== s.solution[prefIdx]
  ) {
    if (!step || step.cell === prefIdx) return prefIdx
  }
  if (
    step &&
    (step.type === 'naked_single' || step.type === 'hidden_single' || step.type === 'mistake') &&
    !s.locked[step.cell]
  ) {
    return step.cell
  }
  let best = -1
  let bestCnt = 10
  for (let i = 0; i < 81; i++) {
    if (s.locked[i] || s.board[i] === s.solution[i]) continue
    let m = 511
    const ps = PEERS[i]
    for (let k = 0; k < 20; k++) {
      const d = s.board[ps[k]]
      if (d) m &= ~(1 << (d - 1))
    }
    const cnt = POP[m]
    if (cnt < bestCnt) {
      best = i
      bestCnt = cnt
    }
  }
  return best
}

export interface SunbeamRevealResult {
  readonly rescued: boolean
  readonly idx: number
  readonly digit: number
  readonly pruned: number
  readonly newUnits: readonly number[]
  readonly won: boolean
  readonly rescueUsed: true
}

export function stateApplySunbeamReveal(
  s: SudokuState,
  prefIdx?: number,
): SunbeamRevealResult | null {
  if (!s || s.won || s.rescueUsed) return null
  const idx = findForcedRevealCell(s, prefIdx)
  if (idx < 0) return null

  const prevUnits = getCompletedUnits(s)
  const d = s.solution[idx]
  s.board[idx] = d
  s.notes[idx] = 0
  s.locked[idx] = 1
  s.revealed[idx] = 1
  s.rescueUsed = true

  const pruned = prunePeerNotes(s, idx, d)
  while (s.undoStack.length && !snapDiffersUnlocked(s, s.undoStack[s.undoStack.length - 1])) {
    s.undoStack.pop()
  }

  const nextUnits = getCompletedUnits(s)
  const newUnits: number[] = []
  for (let u = 0; u < 27; u++) {
    if (nextUnits[u] && !prevUnits[u]) newUnits.push(u)
  }

  s.score = computeBoardScore(s)
  s.won = isBoardSolved(s)
  return { rescued: true, idx, digit: d, pruned, newUnits, won: s.won, rescueUsed: true }
}

/* ==================== PAUSE-SAFE TIMER, RATING & SHARE ==================== */

export interface RunTimer {
  elapsedMs: number
  running: boolean
  lastMs: number
}

export function createRunTimer(nowMs: number): RunTimer {
  return { elapsedMs: 0, running: false, lastMs: nowMs }
}

export function updateRunTimer(timer: RunTimer, nowMs: number, running: boolean): number {
  if (timer.running) {
    timer.elapsedMs += Math.max(0, nowMs - timer.lastMs)
  }
  timer.lastMs = nowMs
  timer.running = Boolean(running)
  return Math.floor(timer.elapsedMs / 1000)
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export interface RatingInfo {
  readonly score: number
  readonly pureBonus: number
  readonly cleanBonus: number
  readonly speedBonus: number
  readonly stars: 1 | 2 | 3
}

export function computeRating(s: SudokuState, elapsedSec: number): RatingInfo {
  const pureBonus = s.rescueUsed ? 0 : 400
  const cleanBonus = s.mistakes === 0 ? 350 : Math.max(0, 200 - s.mistakes * 60)
  const speedBonus = Math.max(0, Math.round((s.config.parSec - elapsedSec) * 2))
  const stars: 1 | 2 | 3 = !s.rescueUsed && s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1
  return {
    score: s.score + pureBonus + cleanBonus + speedBonus,
    pureBonus,
    cleanBonus,
    speedBonus,
    stars,
  }
}

export function buildShareText(s: SudokuState, elapsedSec: number, rating: RatingInfo): string {
  const header =
    s.mode === 'daily'
      ? `Meadow Sudoku · Daily #${s.dayNumber} (${s.config.tierName})`
      : `Meadow Sudoku · Level ${s.level} (${s.config.tierName})`
  return [
    header,
    `${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)} · ${formatTime(elapsedSec)} · ${s.mistakes} mistake${s.mistakes === 1 ? '' : 's'}`,
    `🌿 ${s.rescueUsed ? '☀Sunbeam ' : 'Pure Logic '}${rating.score.toLocaleString('en-US')} pts`,
    'quickminigames.site/meadow-sudoku',
  ].join('\n')
}
