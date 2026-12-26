/**
 * Pure deterministic Botanical Picross / Nonogram engine for NONOGRAM BLOOM.
 *
 * Zero DOM dependencies, zero browser storage dependencies.
 * Faithfully implements:
 * - 100 progressive Campaign Blooms:
 *     Levels 1-20:   5x5 handcrafted botanical motifs
 *     Levels 21-35:  7x7 handcrafted botanical motifs
 *     Levels 36-50:  7x7 procedural zero-guessing motifs
 *     Levels 51-62: 10x10 handcrafted botanical motifs
 *     Levels 63-100: 10x10 procedural zero-guessing motifs
 * - 1,000+ consecutive Daily UTC 10x10 botanical puzzles (date-seeded)
 * - Pure line-logic solver guaranteeing 100% unique solvability with zero guessing
 * - Hint-locked Undo safety (hint-locked cells never create no-op undo entries or break prior valid undo steps)
 * - Pause-safe accumulating run timer (modal pauses & tab switches never jump wall-clock time)
 * - Axis-locked single-gesture drag helper
 */

export type NonogramBloomMode = 'daily' | 'campaign'
export type NonogramTool = 'fill' | 'mark'
export type CellAction = 'fill' | 'mark' | 'erase_mark'
export type BotanicalColorKey = 'g' | 'p' | 'r' | 'y' | 't' | 'b'

export const MAX_CAMPAIGN_LEVEL = 100
export const MAX_HEARTS = 3

export const COLOR_MAP: Readonly<Record<BotanicalColorKey, string>> = {
  g: '#3f7f52', // botanical leaf green
  p: '#d6687c', // blossom rose pink
  r: '#c84a3d', // woodland crimson
  y: '#e0a52c', // sunlit marigold
  t: '#b0643d', // warm terracotta
  b: '#4c84a6', // porcelain / dew blue
} as const

const PROC_NAMES_7 = [
  'Fern Frond',
  'Moss Stone',
  'Clover Crest',
  'Woodland Cap',
  'Dew Petal',
  'Sage Sprig',
  'Meadow Lamp',
  'Ivy Arch',
  'Cedar Cone',
  'Willow Bud',
  'Briar Rose',
  'Thistle Crown',
  'Amber Acorn',
  'Garden Gate',
  'Lichen Bloom',
] as const

const PROC_NAMES_10 = [
  'Conservatory Arch',
  'Orchid Canopy',
  'Willow Lantern',
  'Autumn Canopy',
  'Herbarium Seal',
  'Moonflower Crest',
  'Terrace Planter',
  'Meadow Pavilion',
  'Pressed Fern',
  'Botanical Sundial',
  'Camellia Crown',
  'Bamboo Trellis',
  'Woodland Shrine',
  'Alpine Spruce',
  'Lotus Pond',
  'Saffron Blossom',
  'Wild Thyme',
  'Cypress Grove',
  'Veranda Trellis',
  'Solstice Bloom',
] as const

type HandEntry = readonly [name: string, flat: string]

function unpackRle(packed: string): readonly HandEntry[] {
  return packed.split(';').map((item) => {
    const sep = item.indexOf('|')
    const name = item.slice(0, sep)
    const body = item.slice(sep + 1)
    let out = ''
    let num = ''
    for (let i = 0; i < body.length; i++) {
      const ch = body[i]
      if (ch >= '0' && ch <= '9') num += ch
      else {
        out += ch.repeat(num ? Number(num) : 1)
        num = ''
      }
    }
    return [name, out] as const
  })
}

export const HAND_5: readonly HandEntry[] = unpackRle(
  'Sprout|2.g2.g.g.6g2.g2.5t;Tulip|p.p.6p.3p3.g3.3g.;Leaf|2.3g.4g.8g.g4.;Mushroom|.3r.10r2.t3.3t.;Acorn|.3t.5t.3y2.3y3.y2.;Sun|y.y.y.3y.5y.3y.y.y.y;Teacup|4b.9b2.3b.5t;Daisy|.p.p.5p.pyp.5p.p.p.;Pine|2.g3.3g.5g2.t3.3t.;Berry|.3g3.g3.3p.5p.3p.;Moon|.7y2.2y3.3y3.4y;Lantern|2.t3.3y.5y.3y3.t2.;Clover|.g.g.5g.3g3.g3.2g2.;Cactus|2.g2.g.g.6g2.g3.3t.;Butterfly|p3.3p.9p.3p3.p;Planter|5t.3t2.3t2.3t3.t2.;Heartleaf|.g.g.10g.3g3.g2.;Dewdrop|2.b3.3b.10b.3b.;Crown|y.y.11y.3y.5t;Bellflower|2.g3.3b.11b.y.b',
)

export const HAND_7: readonly HandEntry[] = unpackRle(
  'Lotus|3.p5.3p2.p.3p.8p.5p3.3g3.5g.;Bonsai|2.3g3.5g.7g2.3t5.t4.5t.7t;Sunflower|.y.y.y.9y3t.3y3t4y3t9y.y.y.y.;Toadstool|2.3r3.5r.14r2.3t4.3t3.5t.;Watering Can|3.2g4.g2.g.b.4b.7b.5b2.5b3.3b2.;Apple|3.g5.2g4.5r.14r.5r3.3r2.;Maple Leaf|3.r3.r.3r.8r.5r.7r3.t6.t3.;Terrarium|2.3t3.5b.2b3g3b5g2b5g2b5tb.5t.;Honeybee|2.b.b3.5b.8yt.y.t8y.5y4.y3.;Rosebud|2.p.p3.5p.7p.5p3.3g2.g.3g.g.5g.;Oak Tree|2.3g3.5g.14g.5g3.3t3.5t.;Butterfly|2p3.5p.10p.5p.3p.5p3.3p5.p;Teapot|2.3t3.5b.13b.7b.5b3.3t2.;Lantern|2.3t3.5y.9ytyt9y.5y3.3t2.;Succulent|3.g3.g2.g2.3g.g.9g.5g2.5t3.3t2.',
)

export const HAND_10: readonly HandEntry[] = unpackRle(
  'Sakura|4.2p7.4p3.2p.4p.12p.3p2y3p3.2p2y2p3.8p.4p2.4p.2p4.2p5.2g4.;Monstera|3.4g5.6g3.3g2.3g.13g.2g.13g.8g3.6g6.2g8.2g4.;Toadstool|3.4r5.6r3.8r.30r3.4t6.4t5.6t3.8t.;Bonsai|3.4g5.6g3.8g.10g.8g5.2t7.3t6.5t4.8t.10t;Greenhouse|4.2t7.4t5.2t2b2t3.2t4b2t.2t2b2g2b4tb4gb4tb4gb4tb4tb22t;Sunburst|4.2y7.4y4.y.4y.y3.6y2.20y2.6y3.y.4y.y4.4y7.2y4.;Teapot|3.4t5.6b3.8b.18b.9b.11b.8b3.6b4.6t2.;Botanical Moth|2p6.5p4.7p2.18p2y4p.3p2y3p3.6p3.8p.2p2.2p2.2p4.2p4.;Cedar Tree|4.2g7.4g5.6g3.8g3.6g3.8g.10g4.2t7.4t5.6t2.;Garden Lantern|3.4t5.6t3.t6yt.t8y3t2yb2yb2yt8y3t7yt.t6yt3.6t5.4t3.;Tulip Bouquet|p.p4.p.4p.2p.6p.2p.3p.2p.2p.2p2.g2.2g2.g3.g.2g.g4.6g4.6t4.6t5.4t3.;Terrarium Jar|3.4t5.6t3.8b.2b.4g.3b.6g.2b.6g.2b.2g2t2g.3b6t2b.8t3.6t2.',
)

export interface NonogramPuzzle {
  readonly mode: NonogramBloomMode
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  readonly size: 5 | 7 | 10
  readonly name: string
  readonly solution: Uint8Array
  readonly colors: readonly string[]
  readonly rowClues: readonly (readonly number[])[]
  readonly colClues: readonly (readonly number[])[]
  readonly targetFill: number
  readonly parSec: number
}

export interface CellChange {
  readonly idx: number
  readonly prev: -1 | 0 | 1
  readonly next: -1 | 0 | 1
}

export interface UndoEntry {
  readonly changes: readonly CellChange[]
}

export interface CompletedLine {
  readonly kind: 'row' | 'col'
  readonly index: number
}

export interface NonogramBloomState {
  readonly puzzle: NonogramPuzzle
  readonly mode: NonogramBloomMode
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  readonly size: 5 | 7 | 10
  cells: Int8Array // 0 = blank, 1 = filled, -1 = marked X
  lockedCells: Uint8Array // 1 = permanently locked by Botanical Hint
  rowSatisfied: Uint8Array
  colSatisfied: Uint8Array
  filledCount: number
  hearts: number
  readonly maxHearts: number
  mistakes: number
  moves: number
  hintUsed: boolean
  hintLines: CompletedLine[]
  undoStack: UndoEntry[]
  won: boolean
  lost: boolean
}

export interface ApplyCellResult {
  readonly changed: boolean
  readonly reason?: string
  readonly filled?: boolean
  readonly marked?: boolean
  readonly erasedMark?: boolean
  readonly mistake?: boolean
  readonly idx?: number
  readonly r?: number
  readonly c?: number
  readonly hearts?: number
  readonly completedLines?: readonly CompletedLine[]
  readonly won?: boolean
  readonly lost?: boolean
}

export interface HintRevealedCell {
  readonly idx: number
  readonly r: number
  readonly c: number
  readonly val: -1 | 1
}

export interface ApplyHintResult {
  readonly applied: true
  readonly kind: 'row' | 'col'
  readonly index: number
  readonly revealed: readonly HintRevealedCell[]
  readonly rescuedHeart: boolean
  readonly completedLines: readonly CompletedLine[]
  readonly won: boolean
}

export interface UndoResult {
  readonly undone: true
  readonly restoredCount: number
  readonly hintUsed: boolean
}

export interface RunTimer {
  elapsedMs: number
  lastMs: number
  running: boolean
}

export interface DragSession {
  active: boolean
  readonly startR: number
  readonly startC: number
  lastR: number
  lastC: number
  axis: 'row' | 'col' | null
  readonly action: CellAction
  bucket: CellChange[]
}

export interface SolveLineLogicResult {
  readonly solved: boolean
  readonly contradiction: boolean
  readonly passes: number
  readonly unknown: number
  readonly grid: Uint8Array | null
}

export interface VerifyPuzzleResult {
  readonly ok: boolean
  readonly reason?: string
  readonly passes?: number
  readonly fill?: number
}

export interface RatingInfo {
  readonly stars: 1 | 2 | 3
  readonly score: number
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return value < min ? min : value > max ? max : value
}

/* ==================== DETERMINISTIC PRNG & UTC DAILY ==================== */

export function hashStr(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getUtcDayKey(d?: Date): string {
  const dt = d ?? new Date()
  return (
    dt.getUTCFullYear() +
    '-' +
    String(dt.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(dt.getUTCDate()).padStart(2, '0')
  )
}

export function getDailyNumber(dayKey: string): number {
  const p = String(dayKey).split('-').map(Number)
  const y = p[0] || 2026
  const m = p[1] || 1
  const d = p[2] || 1
  const utc = Date.UTC(y, m - 1, d)
  const epoch = Date.UTC(2026, 0, 1)
  return Math.max(1, Math.floor((utc - epoch) / 86400000) + 1)
}

/* ==================== PURE LINE-LOGIC NONOGRAM SOLVER ==================== */

export function computeLineClues(bits: number, n: number): number[] {
  const out: number[] = []
  let run = 0
  for (let i = 0; i < n; i++) {
    if ((bits >>> i) & 1) run++
    else if (run > 0) {
      out.push(run)
      run = 0
    }
  }
  if (run > 0) out.push(run)
  return out.length ? out : [0]
}

export function deriveClues(
  grid: Uint8Array,
  n: number,
): { readonly rowClues: number[][]; readonly colClues: number[][] } {
  const rowClues: number[][] = []
  const colClues: number[][] = []
  for (let r = 0; r < n; r++) {
    let bits = 0
    for (let c = 0; c < n; c++) if (grid[r * n + c]) bits |= 1 << c
    rowClues.push(computeLineClues(bits, n))
  }
  for (let c = 0; c < n; c++) {
    let bits = 0
    for (let r = 0; r < n; r++) if (grid[r * n + c]) bits |= 1 << r
    colClues.push(computeLineClues(bits, n))
  }
  return { rowClues, colClues }
}

function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export function deduceLine(
  clues: readonly number[],
  n: number,
  knownFill: number,
  knownEmpty: number,
): { readonly valid: boolean; readonly mustFill: number; readonly mustEmpty: number } {
  const fullMask = (1 << n) - 1
  if (clues.length === 1 && clues[0] === 0) {
    if (knownFill !== 0) return { valid: false, mustFill: 0, mustEmpty: 0 }
    return { valid: true, mustFill: 0, mustEmpty: fullMask }
  }
  const k = clues.length
  const minRem = new Int8Array(k + 1)
  for (let i = k - 1; i >= 0; i--) {
    minRem[i] = clues[i] + (i === k - 1 ? 0 : 1 + minRem[i + 1])
  }
  let andFill = fullMask
  let andEmpty = fullMask
  let count = 0

  function place(idx: number, start: number, curMask: number) {
    if (idx === k) {
      const tailMask = start < n ? fullMask ^ ((1 << start) - 1) : 0
      if ((knownFill & tailMask) !== 0) return
      count++
      andFill &= curMask
      andEmpty &= ~curMask & fullMask
      return
    }
    const len = clues[idx]
    const maxStart = n - minRem[idx]
    const runBits = (1 << len) - 1
    for (let p = start; p <= maxStart; p++) {
      if (p > start) {
        const gapBit = 1 << (p - 1)
        if ((knownFill & gapBit) !== 0) break
      }
      const shifted = runBits << p
      if ((shifted & knownEmpty) !== 0) continue
      if (idx < k - 1) {
        const sepBit = 1 << (p + len)
        if ((knownFill & sepBit) !== 0) continue
        place(idx + 1, p + len + 1, curMask | shifted)
      } else {
        place(idx + 1, p + len, curMask | shifted)
      }
    }
  }

  place(0, 0, 0)
  if (count === 0) return { valid: false, mustFill: 0, mustEmpty: 0 }
  return { valid: true, mustFill: andFill, mustEmpty: andEmpty }
}

export function solveLineLogic(
  rowClues: readonly (readonly number[])[],
  colClues: readonly (readonly number[])[],
  n: number,
): SolveLineLogicResult {
  const rowFill = new Int32Array(n)
  const rowEmpty = new Int32Array(n)
  const colFill = new Int32Array(n)
  const colEmpty = new Int32Array(n)
  const rowDirty = new Uint8Array(n).fill(1)
  const colDirty = new Uint8Array(n).fill(1)
  let passes = 0
  let changed = true

  while (changed) {
    changed = false
    passes++
    for (let r = 0; r < n; r++) {
      if (!rowDirty[r]) continue
      rowDirty[r] = 0
      const d = deduceLine(rowClues[r], n, rowFill[r], rowEmpty[r])
      if (!d.valid) return { solved: false, contradiction: true, passes, unknown: n * n, grid: null }
      const newFill = d.mustFill & ~rowFill[r]
      const newEmpty = d.mustEmpty & ~rowEmpty[r]
      if (newFill || newEmpty) {
        rowFill[r] |= newFill
        rowEmpty[r] |= newEmpty
        const diff = newFill | newEmpty
        for (let c = 0; c < n; c++) {
          if ((diff >>> c) & 1) {
            if ((newFill >>> c) & 1) colFill[c] |= 1 << r
            if ((newEmpty >>> c) & 1) colEmpty[c] |= 1 << r
            colDirty[c] = 1
          }
        }
        changed = true
      }
    }
    for (let c = 0; c < n; c++) {
      if (!colDirty[c]) continue
      colDirty[c] = 0
      const d = deduceLine(colClues[c], n, colFill[c], colEmpty[c])
      if (!d.valid) return { solved: false, contradiction: true, passes, unknown: n * n, grid: null }
      const newFill = d.mustFill & ~colFill[c]
      const newEmpty = d.mustEmpty & ~colEmpty[c]
      if (newFill || newEmpty) {
        colFill[c] |= newFill
        colEmpty[c] |= newEmpty
        const diff = newFill | newEmpty
        for (let r = 0; r < n; r++) {
          if ((diff >>> r) & 1) {
            if ((newFill >>> r) & 1) rowFill[r] |= 1 << c
            if ((newEmpty >>> r) & 1) rowEmpty[r] |= 1 << c
            rowDirty[r] = 1
          }
        }
        changed = true
      }
    }
  }

  const fullMask = (1 << n) - 1
  let unknown = 0
  const grid = new Uint8Array(n * n)
  for (let r = 0; r < n; r++) {
    const known = rowFill[r] | rowEmpty[r]
    if (known !== fullMask) {
      for (let c = 0; c < n; c++) if (!((known >>> c) & 1)) unknown++
    }
    for (let c = 0; c < n; c++) if ((rowFill[r] >>> c) & 1) grid[r * n + c] = 1
  }
  return { solved: unknown === 0, contradiction: false, passes, unknown, grid }
}

/* ==================== PUZZLE BUILDERS (100% ZERO-GUESSING) ==================== */

function colorizeProcedural(grid: Uint8Array, n: number, seed: number): string[] {
  const themes = [
    { top: 'p', mid: 'y', body: 'g', base: 't' },
    { top: 'y', mid: 'r', body: 'g', base: 't' },
    { top: 'b', mid: 'y', body: 'g', base: 't' },
    { top: 'r', mid: 'p', body: 'g', base: 't' },
  ] as const
  const th = themes[seed % themes.length]
  const colors = new Array<string>(n * n)
  const midC = (n - 1) / 2
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const idx = r * n + c
      if (!grid[idx]) {
        colors[idx] = '.'
        continue
      }
      if (r >= n - 2) colors[idx] = th.base
      else if (r <= Math.floor(n * 0.34)) colors[idx] = Math.abs(c - midC) < 1.3 ? th.mid : th.top
      else colors[idx] = th.body
    }
  }
  return colors
}

function buildPuzzleFromHand(
  entry: HandEntry,
  mode: NonogramBloomMode,
  level: number,
  n: 5 | 7 | 10,
): NonogramPuzzle {
  const [name, flat] = entry
  const solution = new Uint8Array(n * n)
  const colors = new Array<string>(n * n)
  let targetFill = 0
  for (let i = 0; i < n * n; i++) {
    const ch = flat[i]
    if (ch !== '.') {
      solution[i] = 1
      colors[i] = ch
      targetFill++
    } else {
      solution[i] = 0
      colors[i] = '.'
    }
  }
  const { rowClues, colClues } = deriveClues(solution, n)
  const parSec = n === 5 ? 45 : n === 7 ? 105 : 210
  return {
    mode,
    level,
    dayKey: '',
    dayNumber: 0,
    size: n,
    name,
    solution,
    colors,
    rowClues,
    colClues,
    targetFill,
    parSec,
  }
}

function generateProceduralPuzzle(
  n: 7 | 10,
  mode: NonogramBloomMode,
  level: number,
  dayKey: string,
  dayNumber: number,
  seedStr: string,
  name: string,
): NonogramPuzzle {
  const baseSeed = hashStr(seedStr)
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = mulberry32((baseSeed + Math.imul(attempt, 2654435761)) >>> 0)
    const g = new Uint8Array(n * n)
    const st = attempt % 4

    if (st === 0) {
      const h = Math.ceil(n / 2)
      const cr = n - Math.max(1, Math.floor(n * 0.25))
      for (let r = 0; r < n; r++) {
        if (r < cr) {
          const dc = Math.abs(r - (cr - 1) * 0.5) / Math.max(1, cr * 0.5)
          for (let c = 0; c < h; c++) {
            const xd = (h - 1 - c) / Math.max(1, h - 1)
            if (0.86 - 0.34 * dc - 0.34 * xd + (rng() - 0.5) * 0.45 > 0.42) {
              g[r * n + c] = g[r * n + (n - 1 - c)] = 1
            }
          }
        } else {
          const sw =
            r === n - 1
              ? Math.min(h, 1 + Math.floor(rng() * (h - 1)))
              : rng() < 0.65
                ? 1
                : 2
          for (let k = 0; k < sw; k++) {
            if (h - 1 - k >= 0) g[r * n + h - 1 - k] = g[r * n + n - h + k] = 1
          }
        }
      }
      if (attempt % 2 === 1) g[Math.floor(rng() * n) * n + Math.floor(rng() * n)] ^= 1
    } else if (st === 1) {
      const tgt = Math.floor(n * n * (0.54 + rng() * 0.16))
      let fl = 1
      const cx = Math.floor(n * (0.35 + rng() * 0.3))
      const cy = Math.floor(n * (0.35 + rng() * 0.3))
      const fr: [number, number][] = [[cy, cx]]
      const dirs: readonly [number, number][] = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]
      g[cy * n + cx] = 1
      while (fl < tgt && fr.length) {
        const fi = Math.floor(rng() * fr.length)
        const cur = fr[fi]
        let add = false
        for (let t = 0; t < 4; t++) {
          const d = dirs[Math.floor(rng() * 4)]
          const nr = cur[0] + d[0]
          const nc = cur[1] + d[1]
          if (nr >= 0 && nr < n && nc >= 0 && nc < n && !g[nr * n + nc]) {
            g[nr * n + nc] = 1
            fr.push([nr, nc])
            fl++
            add = true
            break
          }
        }
        if (!add) fr.splice(fi, 1)
      }
    } else if (st === 2) {
      const mid = (n - 1) / 2
      const rad = n * (0.36 + rng() * 0.14)
      const pet = 3 + Math.floor(rng() * 4)
      const ph = rng() * Math.PI * 2
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const dx = c - mid
          const dy = r - mid
          if (Math.hypot(dx, dy) <= rad + Math.cos(Math.atan2(dy, dx) * pet + ph) * (n * 0.12) + (rng() - 0.5) * 0.9) {
            g[r * n + c] = 1
          }
        }
      }
    } else {
      for (let r = 0; r < n; r++) {
        if (rng() < 0.55) {
          const l = Math.max(2, Math.floor(n * (0.45 + rng() * 0.45)))
          const s = Math.floor(rng() * (n - l + 1))
          for (let c = s; c < s + l; c++) g[r * n + c] = 1
        } else {
          const l1 = Math.max(1, Math.floor(n * (0.2 + rng() * 0.25)))
          const l2 = Math.max(1, Math.floor(n * (0.2 + rng() * 0.25)))
          const gap = 1 + Math.floor(rng() * Math.max(1, n - l1 - l2 - 1))
          const ms = n - l1 - gap - l2
          const s1 = ms > 0 ? Math.floor(rng() * (ms + 1)) : 0
          for (let c = s1; c < s1 + l1 && c < n; c++) g[r * n + c] = 1
          for (let c = s1 + l1 + gap; c < s1 + l1 + gap + l2 && c < n; c++) g[r * n + c] = 1
        }
      }
    }

    let sum = 0
    for (let i = 0; i < n * n; i++) sum += g[i]
    if (sum < Math.floor(n * n * 0.42) || sum > Math.floor(n * n * 0.76)) continue

    const { rowClues, colClues } = deriveClues(g, n)
    let rej = false
    for (let i = 0; i < n; i++) {
      if (rowClues[i][0] === 0 || colClues[i][0] === 0 || rowClues[i].length > 4 || colClues[i].length > 4) {
        rej = true
        break
      }
    }
    if (rej) continue

    const solved = solveLineLogic(rowClues, colClues, n)
    if (solved.solved && solved.passes >= 2) {
      return {
        mode,
        level: mode === 'campaign' ? level : 0,
        dayKey: mode === 'daily' ? dayKey : '',
        dayNumber: mode === 'daily' ? dayNumber : 0,
        size: n,
        name,
        solution: g,
        colors: colorizeProcedural(g, n, baseSeed + attempt),
        rowClues,
        colClues,
        targetFill: sum,
        parSec: n === 7 ? 110 : 210,
      }
    }
  }
  throw new Error(`Failed to generate zero-guessing puzzle for ${seedStr}`)
}

export function generateCampaignPuzzle(level: number): NonogramPuzzle {
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(level || 1)))
  if (lvl <= 20) return buildPuzzleFromHand(HAND_5[lvl - 1], 'campaign', lvl, 5)
  if (lvl <= 35) return buildPuzzleFromHand(HAND_7[lvl - 21], 'campaign', lvl, 7)
  if (lvl <= 50) {
    const name = PROC_NAMES_7[(lvl - 36) % PROC_NAMES_7.length]
    return generateProceduralPuzzle(7, 'campaign', lvl, '', 0, `nonogram_bloom_campaign_v1_${lvl}`, name)
  }
  if (lvl <= 62) return buildPuzzleFromHand(HAND_10[lvl - 51], 'campaign', lvl, 10)
  const name = PROC_NAMES_10[(lvl - 63) % PROC_NAMES_10.length]
  return generateProceduralPuzzle(10, 'campaign', lvl, '', 0, `nonogram_bloom_campaign_v1_${lvl}`, name)
}

export function generateDailyPuzzle(dayKey?: string): NonogramPuzzle {
  const key = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : getUtcDayKey()
  const num = getDailyNumber(key)
  const name = PROC_NAMES_10[(num - 1) % PROC_NAMES_10.length]
  return generateProceduralPuzzle(10, 'daily', 0, key, num, `nonogram_bloom_daily_v1_${key}`, name)
}

export function verifyPuzzleLineLogic(puzzle: NonogramPuzzle): VerifyPuzzleResult {
  const n = puzzle.size
  if (n !== 5 && n !== 7 && n !== 10) return { ok: false, reason: 'invalid_size' }
  if (!puzzle.solution || puzzle.solution.length !== n * n) return { ok: false, reason: 'invalid_grid_len' }
  let sum = 0
  for (let i = 0; i < n * n; i++) sum += puzzle.solution[i]
  if (sum <= 0 || sum !== puzzle.targetFill) return { ok: false, reason: 'invalid_fill_count' }
  const derived = deriveClues(puzzle.solution, n)
  for (let i = 0; i < n; i++) {
    if (!arraysEqual(derived.rowClues[i], puzzle.rowClues[i])) return { ok: false, reason: 'row_clue_mismatch' }
    if (!arraysEqual(derived.colClues[i], puzzle.colClues[i])) return { ok: false, reason: 'col_clue_mismatch' }
  }
  const res = solveLineLogic(puzzle.rowClues, puzzle.colClues, n)
  if (!res.solved || res.contradiction || !res.grid) return { ok: false, reason: 'not_line_logic_solvable' }
  for (let i = 0; i < n * n; i++) {
    if (res.grid[i] !== puzzle.solution[i]) return { ok: false, reason: 'solution_mismatch' }
  }
  return { ok: true, passes: res.passes, fill: sum }
}

/* ==================== GAMEPLAY STATE MACHINE ==================== */

export function isRowSatisfied(st: NonogramBloomState, r: number): boolean {
  const n = st.size
  let bits = 0
  for (let c = 0; c < n; c++) if (st.cells[r * n + c] === 1) bits |= 1 << c
  return arraysEqual(computeLineClues(bits, n), st.puzzle.rowClues[r])
}

export function isColSatisfied(st: NonogramBloomState, c: number): boolean {
  const n = st.size
  let bits = 0
  for (let r = 0; r < n; r++) if (st.cells[r * n + c] === 1) bits |= 1 << r
  return arraysEqual(computeLineClues(bits, n), st.puzzle.colClues[c])
}

function recomputeLineSatisfaction(
  st: NonogramBloomState,
  changesLog: CellChange[] | null,
): CompletedLine[] {
  const n = st.size
  const newlyCompletedLines: CompletedLine[] = []
  for (let r = 0; r < n; r++) {
    const sat = isRowSatisfied(st, r)
    const was = st.rowSatisfied[r] === 1
    st.rowSatisfied[r] = sat ? 1 : 0
    if (sat) {
      if (!was) newlyCompletedLines.push({ kind: 'row', index: r })
      for (let c = 0; c < n; c++) {
        const idx = r * n + c
        if (st.cells[idx] === 0) {
          if (changesLog) changesLog.push({ idx, prev: 0, next: -1 })
          st.cells[idx] = -1
        }
      }
    }
  }
  for (let c = 0; c < n; c++) {
    const sat = isColSatisfied(st, c)
    const was = st.colSatisfied[c] === 1
    st.colSatisfied[c] = sat ? 1 : 0
    if (sat) {
      if (!was) newlyCompletedLines.push({ kind: 'col', index: c })
      for (let r = 0; r < n; r++) {
        const idx = r * n + c
        if (st.cells[idx] === 0) {
          if (changesLog) changesLog.push({ idx, prev: 0, next: -1 })
          st.cells[idx] = -1
        }
      }
    }
  }
  return newlyCompletedLines
}

function recountFilled(st: NonogramBloomState): number {
  let cnt = 0
  for (let i = 0; i < st.cells.length; i++) if (st.cells[i] === 1) cnt++
  st.filledCount = cnt
  return cnt
}

export function createPuzzleState(puzzle: NonogramPuzzle): NonogramBloomState {
  const n = puzzle.size
  const st: NonogramBloomState = {
    puzzle,
    mode: puzzle.mode,
    level: puzzle.level,
    dayKey: puzzle.dayKey,
    dayNumber: puzzle.dayNumber,
    size: n,
    cells: new Int8Array(n * n),
    lockedCells: new Uint8Array(n * n),
    rowSatisfied: new Uint8Array(n),
    colSatisfied: new Uint8Array(n),
    filledCount: 0,
    hearts: MAX_HEARTS,
    maxHearts: MAX_HEARTS,
    mistakes: 0,
    moves: 0,
    hintUsed: false,
    hintLines: [],
    undoStack: [],
    won: false,
    lost: false,
  }
  recomputeLineSatisfaction(st, null)
  return st
}

export function stateRestart(st: NonogramBloomState): void {
  const fresh = createPuzzleState(st.puzzle)
  st.cells = fresh.cells
  st.lockedCells = fresh.lockedCells
  st.rowSatisfied = fresh.rowSatisfied
  st.colSatisfied = fresh.colSatisfied
  st.filledCount = fresh.filledCount
  st.hearts = fresh.hearts
  st.mistakes = 0
  st.moves = 0
  st.hintUsed = false
  st.hintLines = []
  st.undoStack = []
  st.won = false
  st.lost = false
}

export function stateApplyCell(
  st: NonogramBloomState,
  r: number,
  c: number,
  action: CellAction,
  strokeBucket: CellChange[] | null = null,
): ApplyCellResult {
  if (!st || st.won || st.lost) return { changed: false, reason: 'ended' }
  const n = st.size
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= n || c < 0 || c >= n) {
    return { changed: false, reason: 'oob' }
  }
  const idx = r * n + c
  if (st.lockedCells[idx]) return { changed: false, reason: 'locked' }
  const cur = st.cells[idx]

  if (action === 'fill') {
    if (cur === 1) return { changed: false, reason: 'already_filled' }
    if (cur === -1) return { changed: false, reason: 'protected_mark' }
    if (st.puzzle.solution[idx] === 1) {
      const changes: CellChange[] = [{ idx, prev: 0, next: 1 }]
      st.cells[idx] = 1
      recountFilled(st)
      const completedLines = recomputeLineSatisfaction(st, changes)
      st.moves++
      if (strokeBucket) {
        for (let i = 0; i < changes.length; i++) strokeBucket.push(changes[i])
      } else {
        st.undoStack.push({ changes })
      }
      if (st.filledCount >= st.puzzle.targetFill) {
        st.won = true
        st.lost = false
      }
      return { changed: true, filled: true, mistake: false, idx, r, c, completedLines, won: st.won }
    }
    // Mistake: auto-mark X, decrement 1 heart (mistakes are NOT undoable to preserve fairness)
    st.cells[idx] = -1
    st.mistakes++
    st.hearts = Math.max(0, st.hearts - 1)
    st.moves++
    if (st.hearts === 0) st.lost = true
    return { changed: true, filled: false, mistake: true, idx, r, c, hearts: st.hearts, lost: st.lost }
  }

  if (action === 'mark') {
    if (cur !== 0) return { changed: false, reason: 'not_empty' }
    const ch: CellChange = { idx, prev: 0, next: -1 }
    st.cells[idx] = -1
    st.moves++
    if (strokeBucket) strokeBucket.push(ch)
    else st.undoStack.push({ changes: [ch] })
    return { changed: true, marked: true, idx, r, c }
  }

  if (action === 'erase_mark') {
    if (cur !== -1) return { changed: false, reason: 'not_mark' }
    const ch: CellChange = { idx, prev: -1, next: 0 }
    st.cells[idx] = 0
    st.moves++
    if (strokeBucket) strokeBucket.push(ch)
    else st.undoStack.push({ changes: [ch] })
    return { changed: true, erasedMark: true, idx, r, c }
  }

  return { changed: false, reason: 'unknown_action' }
}

/**
 * Commits a multi-cell drag stroke into undoStack, stripping any hint-locked indices
 * so hint-locked cells can never create no-op undo entries.
 */
export function stateCommitStroke(st: NonogramBloomState, strokeBucket: readonly CellChange[]): boolean {
  if (!st || !strokeBucket || strokeBucket.length === 0) return false
  const kept: CellChange[] = []
  for (let i = 0; i < strokeBucket.length; i++) {
    if (!st.lockedCells[strokeBucket[i].idx]) kept.push(strokeBucket[i])
  }
  if (kept.length === 0) return false
  st.undoStack.push({ changes: kept })
  return true
}

function pruneLockedUndo(st: NonogramBloomState): void {
  if (!st || !st.undoStack.length) return
  const next: UndoEntry[] = []
  for (let i = 0; i < st.undoStack.length; i++) {
    const chs = st.undoStack[i].changes
    const kept: CellChange[] = []
    for (let j = 0; j < chs.length; j++) {
      if (!st.lockedCells[chs[j].idx]) kept.push(chs[j])
    }
    if (kept.length > 0) next.push({ changes: kept })
  }
  st.undoStack = next
}

/**
 * Reveals 1 complete unsolved line (row or column with most remaining unfilled true cells),
 * locks every cell on that line across Undo, rescues +1 heart if at 0 hearts,
 * and prunes locked indices from undoStack so prior valid undo steps stay intact with zero no-ops.
 */
export function stateApplyHint(st: NonogramBloomState): ApplyHintResult | null {
  if (!st || st.won || st.hintUsed) return null
  const n = st.size
  let best: { kind: 'row' | 'col'; index: number; rem: number; unk: number } | null = null

  for (let r = 0; r < n; r++) {
    let rem = 0
    let unk = 0
    for (let c = 0; c < n; c++) {
      const idx = r * n + c
      if (st.puzzle.solution[idx] === 1 && st.cells[idx] !== 1) rem++
      if (st.cells[idx] === 0) unk++
    }
    if (rem > 0 && (!best || rem > best.rem || (rem === best.rem && unk > best.unk))) {
      best = { kind: 'row', index: r, rem, unk }
    }
  }
  for (let c = 0; c < n; c++) {
    let rem = 0
    let unk = 0
    for (let r = 0; r < n; r++) {
      const idx = r * n + c
      if (st.puzzle.solution[idx] === 1 && st.cells[idx] !== 1) rem++
      if (st.cells[idx] === 0) unk++
    }
    if (rem > 0 && (!best || rem > best.rem || (rem === best.rem && unk > best.unk))) {
      best = { kind: 'col', index: c, rem, unk }
    }
  }
  if (!best) return null

  const revealed: HintRevealedCell[] = []
  for (let k = 0; k < n; k++) {
    const r = best.kind === 'row' ? best.index : k
    const c = best.kind === 'row' ? k : best.index
    const idx = r * n + c
    const val: -1 | 1 = st.puzzle.solution[idx] === 1 ? 1 : -1
    st.cells[idx] = val
    st.lockedCells[idx] = 1
    revealed.push({ idx, r, c, val })
  }

  let rescuedHeart = false
  if (st.hearts === 0) {
    st.hearts = 1
    st.lost = false
    rescuedHeart = true
  }

  st.hintUsed = true
  st.hintLines.push({ kind: best.kind, index: best.index })
  pruneLockedUndo(st)
  recountFilled(st)
  const completedLines = recomputeLineSatisfaction(st, null)
  if (st.filledCount >= st.puzzle.targetFill) {
    st.won = true
    st.lost = false
  }

  return {
    applied: true,
    kind: best.kind,
    index: best.index,
    revealed,
    rescuedHeart,
    completedLines,
    won: st.won,
  }
}

export function stateUndo(st: NonogramBloomState): UndoResult | null {
  if (!st || st.won || st.lost || st.undoStack.length === 0) return null
  let restoredCount = 0
  while (st.undoStack.length > 0 && restoredCount === 0) {
    const entry = st.undoStack.pop()!
    for (let i = entry.changes.length - 1; i >= 0; i--) {
      const ch = entry.changes[i]
      if (st.lockedCells[ch.idx]) continue
      st.cells[ch.idx] = ch.prev
      restoredCount++
    }
  }
  if (restoredCount === 0) return null
  recountFilled(st)
  const n = st.size
  for (let r = 0; r < n; r++) st.rowSatisfied[r] = isRowSatisfied(st, r) ? 1 : 0
  for (let c = 0; c < n; c++) st.colSatisfied[c] = isColSatisfied(st, c) ? 1 : 0
  return { undone: true, restoredCount, hintUsed: st.hintUsed }
}

/* ==================== PAUSE-SAFE ACCUMULATING RUN TIMER ==================== */

export function createRunTimer(nowMs: number): RunTimer {
  const safeNow = Number.isFinite(nowMs) ? nowMs : 0
  return { elapsedMs: 0, lastMs: safeNow, running: false }
}

/**
 * Pause-safe accumulating run timer.
 * - While `active === true` and previously running, accumulates bounded positive delta (`<= 60_000 ms`).
 * - Calling with `active === false` immediately snapshots elapsed time and stops accumulation so
 *   opening/closing modals or switching browser tabs never jumps wall-clock time.
 */
export function updateRunTimer(tm: RunTimer, nowMs: number, active: boolean): number {
  if (!tm) return 0
  if (!Number.isFinite(nowMs)) return Math.floor(tm.elapsedMs / 1000)
  if (tm.running && nowMs > tm.lastMs) {
    tm.elapsedMs += Math.min(nowMs - tm.lastMs, 60000)
  }
  tm.running = Boolean(active)
  tm.lastMs = nowMs
  return Math.floor(tm.elapsedMs / 1000)
}

/* ==================== AXIS-LOCKED DRAG HELPER (PURE) ==================== */

export function createDragSession(r: number, c: number, action: CellAction): DragSession {
  return {
    active: true,
    startR: r,
    startC: c,
    lastR: r,
    lastC: c,
    axis: null,
    action,
    bucket: [],
  }
}

export function computeAxisLockedSteps(drag: DragSession | null, r: number, c: number): [number, number][] {
  if (!drag || !drag.active) return []
  if (drag.axis === null && (r !== drag.startR || c !== drag.startC)) {
    drag.axis = Math.abs(c - drag.startC) >= Math.abs(r - drag.startR) ? 'row' : 'col'
  }
  const targetR = drag.axis === 'row' ? drag.startR : r
  const targetC = drag.axis === 'col' ? drag.startC : c
  if (targetR === drag.lastR && targetC === drag.lastC) return []

  const steps: [number, number][] = []
  if (drag.axis === 'row') {
    const step = targetC > drag.lastC ? 1 : -1
    for (let cc = drag.lastC + step; cc !== targetC + step; cc += step) {
      steps.push([drag.startR, cc])
    }
    drag.lastR = drag.startR
    drag.lastC = targetC
  } else if (drag.axis === 'col') {
    const step = targetR > drag.lastR ? 1 : -1
    for (let rr = drag.lastR + step; rr !== targetR + step; rr += step) {
      steps.push([rr, drag.startC])
    }
    drag.lastR = targetR
    drag.lastC = drag.startC
  }
  return steps
}

/* ==================== SCORING, STARS & SHARE TEXT ==================== */

export function formatTime(sec: number): string {
  const s = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

export function computeStarsAndScore(st: NonogramBloomState, elapsedSec: number): RatingInfo {
  const safeSec = Number.isFinite(elapsedSec) ? Math.max(0, Math.floor(elapsedSec)) : 0
  const base = st.size === 5 ? 600 : st.size === 7 ? 1200 : 2400
  const heartBonus = st.hearts * 200
  const parBonus =
    safeSec <= st.puzzle.parSec
      ? 400
      : Math.max(0, 400 - Math.floor((safeSec - st.puzzle.parSec) * 3))
  const pureBonus = !st.hintUsed && st.mistakes === 0 ? 300 : 0
  const score = base + heartBonus + parBonus + pureBonus
  let stars: 1 | 2 | 3 = 1
  if (st.hearts === MAX_HEARTS && !st.hintUsed && safeSec <= Math.round(st.puzzle.parSec * 1.35)) {
    stars = 3
  } else if (st.hearts >= 2) {
    stars = 2
  }
  return { stars, score }
}

export function buildShareText(
  st: NonogramBloomState,
  elapsedSec: number,
  rating: RatingInfo,
): string {
  const head =
    st.mode === 'daily'
      ? `NONOGRAM BLOOM · Daily #${st.dayNumber} (${st.size}×${st.size})`
      : `NONOGRAM BLOOM · Bloom ${st.level} "${st.puzzle.name}" (${st.size}×${st.size})`
  const starsStr = '★'.repeat(rating.stars) + '☆'.repeat(3 - rating.stars)
  const heartsStr = '♥'.repeat(st.hearts) + '♡'.repeat(st.maxHearts - st.hearts)
  const pureStr = st.hintUsed ? 'Botanical Hint' : 'Pure Logic'
  const n = st.size
  const emojiCols = 5
  let bar = ''
  for (let b = 0; b < emojiCols; b++) {
    const r0 = Math.floor((b * n) / emojiCols)
    let hasHint = false
    for (let c = 0; c < n; c++) if (st.lockedCells[r0 * n + c]) hasHint = true
    bar += hasHint ? '🌼' : '🌿'
  }
  const line2 = `${starsStr} · ${formatTime(elapsedSec)} (Par ${formatTime(st.puzzle.parSec)}) · ${heartsStr}`
  const line3 = `${bar} ${rating.score.toLocaleString('en-US')} pts · ${pureStr}`
  return [head, line2, line3, 'https://quickminigames.site/nonogram-bloom'].join('\n')
}
