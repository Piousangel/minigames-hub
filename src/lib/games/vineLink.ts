/**
 * VINE LINK — Pure TypeScript Full-Cover Botanical Numberlink & Flow Connect Engine.
 *
 * Faithfully ported from our verified flagship botanical studio reference:
 * - Deterministic Hamiltonian path backbite + chordless DP partitioning.
 * - 100 progressive Campaign Gardens:
 *   - Gardens 1–20:   5×5, 5 pairs, par 0:35
 *   - Gardens 21–45:  6×6, 5–6 pairs, par 0:55
 *   - Gardens 46–75:  7×7, 6–8 pairs, par 1:25
 *   - Gardens 76–100: 8×8, 7–9 pairs, par 2:00
 * - 1,000+ Daily UTC 7×7 Gardens (6–8 pairs, par 1:30, epoch 2026-01-01).
 * - Guaranteed 100% full-cover (0 unused cells), zero 2×2 self-loops,
 *   strictly chordless segments (length >= 3), zero adjacent endpoints (Manhattan >= 2).
 * - 12 colorblind-safe botanical palettes with unique vector emblem glyphs.
 * - Smooth drag / backtrack / 2-cell fast swipe interpolation / clean cross-cut /
 *   tap-to-clear / 1× Reveal Vine gold-clasp lock with Undo-after-Hint safety /
 *   pause-safe accumulating run timer.
 * - Zero browser storage keys, zero external dependencies.
 */

export type VineLinkMode = 'daily' | 'campaign'
export type VineGridSize = 5 | 6 | 7 | 8

export type BotanicalGlyph =
  | 'leaf'
  | 'sun'
  | 'flower'
  | 'drop'
  | 'diamond'
  | 'berries'
  | 'moon'
  | 'pine'
  | 'plus'
  | 'heart'
  | 'ring'
  | 'square'

export interface VinePalette {
  readonly name: string
  readonly hex: string
  readonly hi: string
  readonly dark: string
  readonly tint: string
  readonly glyph: BotanicalGlyph
}

export interface VinePair {
  readonly id: number
  readonly colorIdx: number
  readonly a: number
  readonly b: number
}

export interface VinePuzzle {
  readonly mode: VineLinkMode
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  readonly size: VineGridSize
  readonly name: string
  readonly parSec: number
  readonly pairs: readonly VinePair[]
  readonly solution: readonly (readonly number[])[]
  readonly endpointMap: Int8Array
}

export interface VineVerifyResult {
  readonly ok: boolean
  readonly reason?: string
  readonly pairs?: number
  readonly cells?: number
}

export interface VineLinkState {
  readonly puzzle: VinePuzzle
  readonly mode: VineLinkMode
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  readonly size: VineGridSize
  readonly pairCount: number
  paths: number[][]
  lockedPairs: Uint8Array
  connectedPairs: Uint8Array
  connectedCount: number
  filledCells: number
  coveragePct: number
  moves: number
  hintUsed: boolean
  undoStack: number[][][]
  won: boolean
}

export type BeginStrokeResult =
  | { readonly blocked: 'locked'; readonly pairIdx: number }
  | {
      readonly active: true
      readonly pairIdx: number
      readonly before: number[][]
      readonly startedOnEndpoint: boolean
      readonly hadPath: boolean
    }

export interface StepStrokeResult {
  readonly moved: boolean
  readonly reason?: string
  readonly backtracked?: boolean
  readonly cell?: number
  readonly cutPair?: number
  readonly blockedPair?: number
  readonly justConnected?: boolean
  readonly won?: boolean
}

export interface CommitStrokeResult {
  readonly changed: boolean
  readonly won: boolean
  readonly conn: number
  readonly coveragePct: number
}

export interface HintResult {
  readonly applied: true
  readonly pairIdx: number
  readonly path: number[]
  readonly won: boolean
}

export interface UndoResult {
  readonly undone: true
  readonly hintUsed: boolean
}

export interface RunTimer {
  elapsedMs: number
  lastMs: number
  running: boolean
}

export interface RatingInfo {
  readonly stars: 1 | 2 | 3
  readonly score: number
}

export const MAX_CAMPAIGN_LEVEL = 100

/** 12 colorblind-safe botanical palettes — every color paired with a unique white emblem. */
export const VINE_PALETTES: readonly VinePalette[] = [
  { name: 'Fern', hex: '#247848', hi: '#55b97d', dark: '#154b2c', tint: 'rgba(36,120,72,0.16)', glyph: 'leaf' },
  { name: 'Marigold', hex: '#d28414', hi: '#f4bc4c', dark: '#855008', tint: 'rgba(210,132,20,0.17)', glyph: 'sun' },
  { name: 'Camellia', hex: '#c93c53', hi: '#f07185', dark: '#7c1e2e', tint: 'rgba(201,60,83,0.16)', glyph: 'flower' },
  { name: 'Bluebell', hex: '#226fab', hi: '#5aa6e2', dark: '#13446c', tint: 'rgba(34,111,171,0.16)', glyph: 'drop' },
  { name: 'Lavender', hex: '#7846a6', hi: '#ae7ed9', dark: '#482469', tint: 'rgba(120,70,166,0.16)', glyph: 'diamond' },
  { name: 'Berry', hex: '#cb5622', hi: '#f08956', dark: '#7d300f', tint: 'rgba(203,86,34,0.16)', glyph: 'berries' },
  { name: 'Lotus', hex: '#127e78', hi: '#49b5ae', dark: '#094e4a', tint: 'rgba(18,126,120,0.16)', glyph: 'moon' },
  { name: 'Olive', hex: '#69811b', hi: '#9cb646', dark: '#40500d', tint: 'rgba(105,129,27,0.16)', glyph: 'pine' },
  { name: 'Orchid', hex: '#3a4c9e', hi: '#7084d9', dark: '#212d66', tint: 'rgba(58,76,158,0.16)', glyph: 'plus' },
  { name: 'Poppy', hex: '#cf4884', hi: '#f282b4', dark: '#80234d', tint: 'rgba(207,72,132,0.16)', glyph: 'heart' },
  { name: 'Ochre', hex: '#9a6818', hi: '#cc9b46', dark: '#5e3d0a', tint: 'rgba(154,104,24,0.16)', glyph: 'ring' },
  { name: 'Cedar', hex: '#36584c', hi: '#648f80', dark: '#1d362d', tint: 'rgba(54,88,76,0.16)', glyph: 'square' },
]

export const GARDEN_NAMES: readonly string[] = [
  'Sunlit Trellis',
  'Dewdrop Arbor',
  'Fern Pergola',
  'Clover Walk',
  'Moss Terrarium',
  'Orchid Arch',
  'Willow Bower',
  'Camellia Court',
  'Cedar Path',
  'Marigold Bed',
  'Bluebell Glade',
  'Herbarium Row',
  'Lotus Basin',
  'Sage Courtyard',
  'Ivy Alcove',
  'Poppy Meadow',
  'Acorn Terrace',
  'Bonsai Niche',
  'Solstice Vine',
  'Botanical Maze',
]

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return value < min ? min : value > max ? max : value
}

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
  const utc = Date.UTC(p[0] || 2026, (p[1] || 1) - 1, p[2] || 1)
  const epoch = Date.UTC(2026, 0, 1)
  return Math.max(1, Math.floor((utc - epoch) / 86400000) + 1)
}

/**
 * Generates a randomized Hamiltonian path on an n×n grid via backbite Markov moves.
 */
export function backbiteHamiltonian(n: number, rng: () => number, steps: number): Int16Array {
  const N = n * n
  const path = new Int16Array(N)
  const pos = new Int16Array(N)
  let k = 0
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cell = r * n + (r % 2 === 0 ? c : n - 1 - c)
      path[k] = cell
      pos[cell] = k++
    }
  }
  const nbs = new Int16Array(4)
  for (let s = 0; s < steps; s++) {
    const useStart = rng() < 0.5
    const endCell = useStart ? path[0] : path[N - 1]
    const er = (endCell / n) | 0
    const ec = endCell % n
    let cnt = 0
    if (er > 0) nbs[cnt++] = endCell - n
    if (er < n - 1) nbs[cnt++] = endCell + n
    if (ec > 0) nbs[cnt++] = endCell - 1
    if (ec < n - 1) nbs[cnt++] = endCell + 1
    const pIdx = pos[nbs[(rng() * cnt) | 0]]
    if (useStart) {
      if (pIdx <= 1) continue
      for (let l = 0, r = pIdx - 1; l < r; l++, r--) {
        const tmp = path[l]
        path[l] = path[r]
        path[r] = tmp
        pos[path[l]] = l
        pos[path[r]] = r
      }
    } else {
      if (pIdx >= N - 2) continue
      for (let l = pIdx + 1, r = N - 1; l < r; l++, r--) {
        const tmp = path[l]
        path[l] = path[r]
        path[r] = tmp
        pos[path[l]] = l
        pos[path[r]] = r
      }
    }
  }
  return path
}

function isChordlessSegment(path: Int16Array, start: number, end: number, n: number): boolean {
  if (end - start < 3) return false
  const a = path[start]
  const b = path[end - 1]
  const manh = Math.abs(((a / n) | 0) - ((b / n) | 0)) + Math.abs((a % n) - (b % n))
  if (manh < 2) return false
  for (let i = start; i < end; i++) {
    const ci = path[i]
    const ri = (ci / n) | 0
    const xi = ci % n
    for (let j = i + 2; j < end; j++) {
      const cj = path[j]
      if (Math.abs(ri - ((cj / n) | 0)) + Math.abs(xi - (cj % n)) === 1) return false
    }
  }
  return true
}

function segmentHasBend(seg: readonly number[], n: number): boolean {
  let hasH = false
  let hasV = false
  for (let i = 1; i < seg.length; i++) {
    if (((seg[i] / n) | 0) === ((seg[i - 1] / n) | 0)) hasH = true
    else hasV = true
  }
  return hasH && hasV
}

function generateFullCoverBoard(
  n: VineGridSize,
  minPairs: number,
  maxPairs: number,
  seedStr: string,
  mode: VineLinkMode,
  level: number,
  dayKey: string,
  dayNumber: number,
  name: string,
  parSec: number,
): VinePuzzle {
  const N = n * n
  const maxLen = Math.min(N, Math.floor(N * 0.42) + 4)
  const baseSeed = hashStr(seedStr)

  for (let attempt = 0; attempt < 260; attempt++) {
    const rng = mulberry32((baseSeed + Math.imul(attempt, 2654435761)) >>> 0)
    const path = backbiteHamiltonian(n, rng, N * 20)
    const validNext: number[][] = new Array(N)
    for (let i = 0; i < N; i++) {
      const arr: number[] = []
      const lim = Math.min(N, i + maxLen)
      for (let j = i + 3; j <= lim; j++) {
        if (isChordlessSegment(path, i, j, n)) arr.push(j)
      }
      validNext[i] = arr
    }

    const canReach: Uint8Array[] = new Array(N + 1)
    for (let i = 0; i <= N; i++) canReach[i] = new Uint8Array(maxPairs + 1)
    canReach[N][0] = 1
    for (let i = N - 1; i >= 0; i--) {
      const nexts = validNext[i]
      for (let m = 0; m < nexts.length; m++) {
        const j = nexts[m]
        for (let k = 1; k <= maxPairs; k++) {
          if (canReach[j][k - 1]) canReach[i][k] = 1
        }
      }
    }

    const availK: number[] = []
    for (let k = minPairs; k <= maxPairs; k++) {
      if (canReach[0][k]) availK.push(k)
    }
    if (availK.length === 0) continue

    const targetK = availK[(rng() * availK.length) | 0]
    const cuts = [0]
    let cur = 0
    let rem = targetK
    while (rem > 0) {
      const nexts = validNext[cur]
      const opts: number[] = []
      for (let m = 0; m < nexts.length; m++) {
        if (canReach[nexts[m]][rem - 1]) opts.push(nexts[m])
      }
      const pick = opts[(rng() * opts.length) | 0]
      cuts.push(pick)
      cur = pick
      rem--
    }

    const solution: number[][] = []
    let bends = 0
    for (let i = 0; i < targetK; i++) {
      const seg: number[] = []
      for (let p = cuts[i]; p < cuts[i + 1]; p++) seg.push(path[p])
      if (segmentHasBend(seg, n)) bends++
      solution.push(seg)
    }
    if (bends < Math.ceil(targetK * 0.55)) continue

    const colorOffset = mode === 'daily' ? (dayNumber - 1) % 4 : (level - 1) % 4
    const pairs: VinePair[] = []
    const endpointMap = new Int8Array(N).fill(-1)
    for (let i = 0; i < targetK; i++) {
      const seg = solution[i]
      const a = seg[0]
      const b = seg[seg.length - 1]
      pairs.push({ id: i, colorIdx: (i + colorOffset) % VINE_PALETTES.length, a, b })
      endpointMap[a] = i
      endpointMap[b] = i
    }

    return {
      mode,
      level: mode === 'campaign' ? level : 0,
      dayKey: mode === 'daily' ? dayKey : '',
      dayNumber: mode === 'daily' ? dayNumber : 0,
      size: n,
      name,
      parSec,
      pairs,
      solution,
      endpointMap,
    }
  }
  throw new Error('Failed to generate full-cover board for ' + seedStr)
}

export function generateCampaignPuzzle(level: number): VinePuzzle {
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(level || 1)))
  let n: VineGridSize
  let minP: number
  let maxP: number
  let parSec: number
  if (lvl <= 20) {
    n = 5
    minP = 5
    maxP = 5
    parSec = 35
  } else if (lvl <= 45) {
    n = 6
    minP = 5
    maxP = 6
    parSec = 55
  } else if (lvl <= 75) {
    n = 7
    minP = 6
    maxP = 8
    parSec = 85
  } else {
    n = 8
    minP = 7
    maxP = 9
    parSec = 120
  }
  const name = GARDEN_NAMES[(lvl - 1) % GARDEN_NAMES.length]
  return generateFullCoverBoard(
    n,
    minP,
    maxP,
    'vine_link_campaign_v1_' + lvl,
    'campaign',
    lvl,
    '',
    0,
    name,
    parSec,
  )
}

export function generateDailyPuzzle(dayKey?: string): VinePuzzle {
  const key = dayKey || getUtcDayKey()
  const num = getDailyNumber(key)
  const name = GARDEN_NAMES[(num - 1) % GARDEN_NAMES.length]
  return generateFullCoverBoard(7, 6, 8, 'vine_link_daily_v1_' + key, 'daily', 0, key, num, name, 90)
}

export function verifyPuzzleFullCover(puzzle: VinePuzzle): VineVerifyResult {
  const n = puzzle.size
  const N = n * n
  const k = puzzle.pairs.length
  if (k < 5 || k > 9) return { ok: false, reason: 'pair_count_out_of_range' }
  const owner = new Int8Array(N).fill(-1)
  for (let i = 0; i < k; i++) {
    const p = puzzle.pairs[i]
    const seg = puzzle.solution[i]
    if (!seg || seg.length < 3) return { ok: false, reason: 'path_too_short' }
    if (seg[0] !== p.a || seg[seg.length - 1] !== p.b) return { ok: false, reason: 'endpoint_mismatch' }
    const manh = Math.abs(((p.a / n) | 0) - ((p.b / n) | 0)) + Math.abs((p.a % n) - (p.b % n))
    if (manh < 2) return { ok: false, reason: 'adjacent_endpoints' }
    for (let j = 0; j < seg.length; j++) {
      const c = seg[j]
      if (c < 0 || c >= N || owner[c] !== -1) return { ok: false, reason: 'overlap_or_oob' }
      owner[c] = i
      if (j > 0) {
        const prev = seg[j - 1]
        const d = Math.abs(((c / n) | 0) - ((prev / n) | 0)) + Math.abs((c % n) - (prev % n))
        if (d !== 1) return { ok: false, reason: 'non_orthogonal_step' }
      }
      for (let m = j + 2; m < seg.length; m++) {
        const cm = seg[m]
        if (Math.abs(((c / n) | 0) - ((cm / n) | 0)) + Math.abs((c % n) - (cm % n)) === 1) {
          return { ok: false, reason: 'self_chord_or_loop' }
        }
      }
    }
  }
  for (let c = 0; c < N; c++) {
    if (owner[c] === -1) return { ok: false, reason: 'not_full_cover' }
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const o = owner[r * n + c]
      if (
        o === owner[r * n + c + 1] &&
        o === owner[(r + 1) * n + c] &&
        o === owner[(r + 1) * n + c + 1]
      ) {
        return { ok: false, reason: '2x2_self_loop' }
      }
    }
  }
  return { ok: true, pairs: k, cells: N }
}

function clonePaths(paths: readonly (readonly number[])[]): number[][] {
  const out: number[][] = new Array(paths.length)
  for (let i = 0; i < paths.length; i++) out[i] = paths[i].slice()
  return out
}

function pathsEqual(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return false
    for (let j = 0; j < a[i].length; j++) {
      if (a[i][j] !== b[i][j]) return false
    }
  }
  return true
}

export function isPairConnected(puzzle: VinePuzzle, pairIdx: number, path: readonly number[]): boolean {
  if (!path || path.length < 2) return false
  const p = puzzle.pairs[pairIdx]
  if (!p) return false
  const first = path[0]
  const last = path[path.length - 1]
  return (first === p.a && last === p.b) || (first === p.b && last === p.a)
}

export function createPuzzleState(puzzle: VinePuzzle): VineLinkState {
  const k = puzzle.pairs.length
  const paths: number[][] = new Array(k)
  for (let i = 0; i < k; i++) paths[i] = []
  return {
    puzzle,
    mode: puzzle.mode,
    level: puzzle.level,
    dayKey: puzzle.dayKey,
    dayNumber: puzzle.dayNumber,
    size: puzzle.size,
    pairCount: k,
    paths,
    lockedPairs: new Uint8Array(k),
    connectedPairs: new Uint8Array(k),
    connectedCount: 0,
    filledCells: 0,
    coveragePct: 0,
    moves: 0,
    hintUsed: false,
    undoStack: [],
    won: false,
  }
}

export function recomputeBoardMetrics(st: VineLinkState): {
  readonly conn: number
  readonly filled: number
  readonly coveragePct: number
  readonly won: boolean
} {
  const N = st.size * st.size
  let conn = 0
  let filled = 0
  for (let i = 0; i < st.pairCount; i++) {
    const path = st.paths[i]
    const ok = isPairConnected(st.puzzle, i, path)
    st.connectedPairs[i] = ok ? 1 : 0
    if (ok) conn++
    if (path.length >= 2) filled += path.length
  }
  st.connectedCount = conn
  st.filledCells = filled
  st.coveragePct = filled >= N ? 100 : Math.floor((filled * 100) / N)
  st.won = conn === st.pairCount && filled === N
  return { conn, filled, coveragePct: st.coveragePct, won: st.won }
}

export function findCellOwner(
  st: VineLinkState,
  cellIdx: number,
): { readonly pairIdx: number; readonly pos: number } | null {
  for (let i = 0; i < st.pairCount; i++) {
    const idx = st.paths[i].indexOf(cellIdx)
    if (idx !== -1) return { pairIdx: i, pos: idx }
  }
  return null
}

export function stateBeginStroke(st: VineLinkState, cellIdx: number): BeginStrokeResult | null {
  if (!st || st.won) return null
  const n = st.size
  if (cellIdx < 0 || cellIdx >= n * n) return null

  const epPair = st.puzzle.endpointMap[cellIdx]
  if (epPair !== -1) {
    if (st.lockedPairs[epPair]) return { blocked: 'locked', pairIdx: epPair }
    const before = clonePaths(st.paths)
    const hadPath = st.paths[epPair].length >= 2
    st.paths[epPair] = [cellIdx]
    recomputeBoardMetrics(st)
    return { active: true, pairIdx: epPair, before, startedOnEndpoint: true, hadPath }
  }

  const own = findCellOwner(st, cellIdx)
  if (own) {
    if (st.lockedPairs[own.pairIdx]) return { blocked: 'locked', pairIdx: own.pairIdx }
    const before = clonePaths(st.paths)
    st.paths[own.pairIdx] = st.paths[own.pairIdx].slice(0, own.pos + 1)
    recomputeBoardMetrics(st)
    return { active: true, pairIdx: own.pairIdx, before, startedOnEndpoint: false, hadPath: true }
  }
  return null
}

export function stateStepStroke(
  st: VineLinkState,
  pairIdx: number,
  targetCell: number,
): StepStrokeResult {
  if (!st || st.won || st.lockedPairs[pairIdx]) {
    return { moved: false, reason: 'locked_or_ended' }
  }
  const n = st.size
  const N = n * n
  if (targetCell < 0 || targetCell >= N) return { moved: false, reason: 'oob' }
  const path = st.paths[pairIdx]
  if (!path || path.length === 0) return { moved: false, reason: 'empty' }
  const head = path[path.length - 1]
  if (head === targetCell) return { moved: false, reason: 'same' }

  const hr = (head / n) | 0
  const hc = head % n
  const tr = (targetCell / n) | 0
  const tc = targetCell % n
  const dist = Math.abs(hr - tr) + Math.abs(hc - tc)
  if (dist !== 1) return { moved: false, reason: 'not_adjacent' }

  // 1. Smooth backtrack if stepping onto an earlier cell of our own vine
  const selfIdx = path.indexOf(targetCell)
  if (selfIdx !== -1) {
    st.paths[pairIdx] = path.slice(0, selfIdx + 1)
    recomputeBoardMetrics(st)
    return { moved: true, backtracked: true, cell: targetCell }
  }

  // 2. If already connected at our other endpoint, don't grow past it
  if (isPairConnected(st.puzzle, pairIdx, path)) {
    return { moved: false, reason: 'already_connected' }
  }

  // 3. Cannot enter another pair's endpoint
  const epOwner = st.puzzle.endpointMap[targetCell]
  if (epOwner !== -1 && epOwner !== pairIdx) {
    return { moved: false, reason: 'other_endpoint' }
  }

  // 4. Check collision with existing vine
  let cutPair = -1
  const own = findCellOwner(st, targetCell)
  if (own && own.pairIdx !== pairIdx) {
    if (st.lockedPairs[own.pairIdx]) {
      return { moved: false, reason: 'locked_vine', blockedPair: own.pairIdx }
    }
    cutPair = own.pairIdx
    const trimmed = st.paths[cutPair].slice(0, own.pos)
    st.paths[cutPair] = trimmed.length >= 2 ? trimmed : []
  }

  path.push(targetCell)
  const metrics = recomputeBoardMetrics(st)
  const justConnected = isPairConnected(st.puzzle, pairIdx, path)
  return { moved: true, cell: targetCell, cutPair, justConnected, won: metrics.won }
}

export function stateMoveTowardCell(
  st: VineLinkState,
  pairIdx: number,
  targetCell: number,
): StepStrokeResult[] {
  const path = st.paths[pairIdx]
  if (!path || path.length === 0) return []
  const n = st.size
  const head = path[path.length - 1]
  if (head === targetCell) return []
  const hr = (head / n) | 0
  const hc = head % n
  const tr = (targetCell / n) | 0
  const tc = targetCell % n
  const dist = Math.abs(hr - tr) + Math.abs(hc - tc)
  const results: StepStrokeResult[] = []
  if (dist === 1) {
    results.push(stateStepStroke(st, pairIdx, targetCell))
    return results
  }
  // Interpolate straight 2-cell fast swipe (same row or same col)
  if (dist === 2 && (hr === tr || hc === tc)) {
    const mid = ((hr + tr) >> 1) * n + ((hc + tc) >> 1)
    const r1 = stateStepStroke(st, pairIdx, mid)
    results.push(r1)
    if (r1.moved) results.push(stateStepStroke(st, pairIdx, targetCell))
    return results
  }
  return results
}

export function stateCommitStroke(
  st: VineLinkState,
  stroke: Extract<BeginStrokeResult, { active: true }>,
): CommitStrokeResult {
  const p = stroke.pairIdx
  if (!st.lockedPairs[p] && st.paths[p].length < 2) {
    st.paths[p] = []
  }
  const metrics = recomputeBoardMetrics(st)
  const changed = !pathsEqual(stroke.before, st.paths)
  if (changed) {
    st.undoStack.push(stroke.before)
    st.moves++
  }
  return { changed, won: metrics.won, conn: metrics.conn, coveragePct: metrics.coveragePct }
}

function getLockedCellSet(st: VineLinkState): Uint8Array {
  const set = new Uint8Array(st.size * st.size)
  for (let i = 0; i < st.pairCount; i++) {
    if (!st.lockedPairs[i]) continue
    const p = st.paths[i]
    for (let j = 0; j < p.length; j++) set[p[j]] = 1
  }
  return set
}

function sanitizeUndoStackForLocked(st: VineLinkState): void {
  if (st.undoStack.length === 0) return
  const lockedCells = getLockedCellSet(st)
  const cleaned: number[][][] = []
  for (let s = 0; s < st.undoStack.length; s++) {
    const snap = st.undoStack[s]
    const nextSnap: number[][] = new Array(st.pairCount)
    for (let i = 0; i < st.pairCount; i++) {
      if (st.lockedPairs[i]) {
        nextSnap[i] = st.paths[i].slice()
        continue
      }
      const p = snap[i]
      let hit = -1
      for (let j = 0; j < p.length; j++) {
        if (lockedCells[p[j]]) {
          hit = j
          break
        }
      }
      nextSnap[i] = hit === -1 ? p.slice() : hit >= 2 ? p.slice(0, hit) : []
    }
    if (cleaned.length > 0 && pathsEqual(cleaned[cleaned.length - 1], nextSnap)) continue
    cleaned.push(nextSnap)
  }
  while (cleaned.length > 0 && pathsEqual(cleaned[cleaned.length - 1], st.paths)) {
    cleaned.pop()
  }
  st.undoStack = cleaned
}

export function stateApplyHint(st: VineLinkState): HintResult | null {
  if (!st || st.won || st.hintUsed) return null
  let pick = -1
  let bestScore = -1
  for (let i = 0; i < st.pairCount; i++) {
    if (st.lockedPairs[i]) continue
    const sol = st.puzzle.solution[i]
    const cur = st.paths[i]
    const matchesSol =
      cur.length === sol.length &&
      (cur.every((v, idx) => v === sol[idx]) ||
        cur.every((v, idx) => v === sol[sol.length - 1 - idx]))
    if (matchesSol) continue
    const score = (st.connectedPairs[i] === 0 ? 1000 : 100) + sol.length
    if (score > bestScore) {
      bestScore = score
      pick = i
    }
  }
  if (pick === -1) return null

  const solPath = st.puzzle.solution[pick]
  const solSet = new Uint8Array(st.size * st.size)
  for (let j = 0; j < solPath.length; j++) solSet[solPath[j]] = 1

  for (let i = 0; i < st.pairCount; i++) {
    if (i === pick || st.lockedPairs[i]) continue
    const cur = st.paths[i]
    let hit = -1
    for (let j = 0; j < cur.length; j++) {
      if (solSet[cur[j]]) {
        hit = j
        break
      }
    }
    if (hit !== -1) st.paths[i] = hit >= 2 ? cur.slice(0, hit) : []
  }

  st.paths[pick] = solPath.slice()
  st.lockedPairs[pick] = 1
  st.hintUsed = true
  sanitizeUndoStackForLocked(st)
  const metrics = recomputeBoardMetrics(st)
  return {
    applied: true,
    pairIdx: pick,
    path: solPath.slice(),
    won: metrics.won,
  }
}

export function stateUndo(st: VineLinkState): UndoResult | null {
  if (!st || st.won || st.undoStack.length === 0) return null
  const lockedCells = getLockedCellSet(st)
  let restored = false
  while (st.undoStack.length > 0 && !restored) {
    const snap = st.undoStack.pop()!
    const candidate = clonePaths(st.paths)
    for (let i = 0; i < st.pairCount; i++) {
      if (st.lockedPairs[i]) continue // NEVER alter hint-locked vine!
      const p = snap[i]
      let hit = -1
      for (let j = 0; j < p.length; j++) {
        if (lockedCells[p[j]]) {
          hit = j
          break
        }
      }
      candidate[i] = hit === -1 ? p.slice() : hit >= 2 ? p.slice(0, hit) : []
    }
    if (!pathsEqual(candidate, st.paths)) {
      st.paths = candidate
      restored = true
    }
  }
  if (!restored) return null
  recomputeBoardMetrics(st)
  return { undone: true, hintUsed: st.hintUsed }
}

export function stateRestart(st: VineLinkState): void {
  for (let i = 0; i < st.pairCount; i++) {
    st.paths[i] = []
    st.lockedPairs[i] = 0
    st.connectedPairs[i] = 0
  }
  st.connectedCount = 0
  st.filledCells = 0
  st.coveragePct = 0
  st.moves = 0
  st.hintUsed = false
  st.undoStack = []
  st.won = false
}

export function createRunTimer(nowMs?: number): RunTimer {
  return { elapsedMs: 0, lastMs: nowMs ?? 0, running: false }
}

export function updateRunTimer(tm: RunTimer, nowMs: number, active: boolean): number {
  if (tm.running && nowMs > tm.lastMs) {
    tm.elapsedMs += Math.min(nowMs - tm.lastMs, 60000)
  }
  tm.running = Boolean(active)
  tm.lastMs = nowMs
  return Math.floor(tm.elapsedMs / 1000)
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

export function computeStarsAndScore(st: VineLinkState, elapsedSec: number): RatingInfo {
  const base = st.size === 5 ? 700 : st.size === 6 ? 1100 : st.size === 7 ? 1600 : 2200
  const parBonus =
    elapsedSec <= st.puzzle.parSec
      ? 400
      : Math.max(0, 400 - Math.floor((elapsedSec - st.puzzle.parSec) * 4))
  const effBonus = Math.max(0, 300 - Math.max(0, st.moves - st.pairCount) * 20)
  const pureBonus = st.hintUsed ? 0 : 250
  const score = base + parBonus + effBonus + pureBonus
  let stars: 1 | 2 | 3 = 1
  if (
    !st.hintUsed &&
    st.moves <= st.pairCount + 2 &&
    elapsedSec <= Math.round(st.puzzle.parSec * 1.3)
  ) {
    stars = 3
  } else if (st.moves <= st.pairCount * 2 + 2) {
    stars = 2
  }
  return { stars, score }
}

export function buildShareText(
  st: VineLinkState,
  elapsedSec: number,
  rating: RatingInfo,
): string {
  const head =
    st.mode === 'daily'
      ? `VINE LINK · Daily #${st.dayNumber} (${st.size}×${st.size})`
      : `VINE LINK · Garden ${st.level} "${st.puzzle.name}" (${st.size}×${st.size})`
  const starsStr = '★'.repeat(rating.stars) + '☆'.repeat(3 - rating.stars)
  const vineBar = Array.from({ length: st.pairCount }, (_, i) =>
    st.lockedPairs[i] ? '🌼' : '🌿',
  ).join('')
  const line2 = `${starsStr} · ${formatTime(elapsedSec)} · ${st.moves} moves · 100% cover`
  const line3 = `${vineBar} ${rating.score.toLocaleString('en-US')} pts`
  return [head, line2, line3, 'quickminigames.site/vine-link'].join('\n')
}
