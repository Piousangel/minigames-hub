/**
 * Bloom Cascade — Pure deterministic 8×8 Botanical Swap Match-3 engine.
 * Zero browser APIs, zero storage keys, 100% pure TypeScript.
 *
 * Progression:
 *   - 100 Botanical Campaign gardens: 5 colors (L1–24) -> 6 colors (L25–100),
 *     cycling Clear Frost (6 frost patterns, 2-layer thick frost L34+),
 *     Collect Petals (2 target emblems), and Target Score, 20–26 moves.
 *   - 1,000+ Daily UTC boards: date-hashed (FNV-1a + Mulberry32) 8×8 gardens
 *     with zero modulo aliasing, 5–6 colors, 20–23 moves.
 *   - Full Special Booster & 6-pair Special+Special combo matrix, bounded cascades,
 *     guaranteed-playable opening boards, and deterministic anti-deadlock shuffle.
 */

export type BloomGlyph = 'rose' | 'sun' | 'leaf' | 'bell' | 'star' | 'acorn'

export interface BloomPalette {
  readonly name: string
  readonly hex: string
  readonly hi: string
  readonly deep: string
  readonly rim: string
  readonly glyph: BloomGlyph
}

export const BLOOM_PALETTES: readonly BloomPalette[] = [
  { name: 'Rose', hex: '#c93852', hi: '#ff8ea2', deep: '#7a1529', rim: '#ffe0e6', glyph: 'rose' },
  { name: 'Sunburst', hex: '#d4860f', hi: '#fde078', deep: '#7d4804', rim: '#fff5cc', glyph: 'sun' },
  { name: 'Fern', hex: '#1e7c4a', hi: '#6ae09e', deep: '#0e4829', rim: '#d8fae6', glyph: 'leaf' },
  { name: 'Bluebell', hex: '#1c6db2', hi: '#74c4ff', deep: '#0c3e6b', rim: '#dbf0ff', glyph: 'bell' },
  { name: 'Lavender', hex: '#7642a8', hi: '#c79cf6', deep: '#421d69', rim: '#efe0ff', glyph: 'star' },
  { name: 'Acorn', hex: '#b65018', hi: '#ffa069', deep: '#6c2806', rim: '#ffe5d6', glyph: 'acorn' },
]

export const GRID_SIZE = 8
export const MAX_CASCADE_WAVES = 40
export const MAX_SHUFFLE_TRIES = 40
export const MAX_CAMPAIGN_LEVEL = 100
export const MAX_UNDO_HISTORY = 10

export const SPECIAL = {
  NONE: 0,
  STRIPED_H: 1,
  STRIPED_V: 2,
  BOMB: 3,
  SUNBURST: 4,
} as const

export type SpecialKind = (typeof SPECIAL)[keyof typeof SPECIAL]

export type FrostPatternId = 'bed' | 'diamond' | 'corners' | 'cross' | 'frame' | 'lattice'

export interface FrostPattern {
  readonly id: FrostPatternId
  readonly label: string
}

export const FROST_PATTERNS: readonly FrostPattern[] = [
  { id: 'bed', label: 'Frost Bed' },
  { id: 'diamond', label: 'Crystal Diamond' },
  { id: 'corners', label: 'Corner Glass' },
  { id: 'cross', label: 'Garden Cross' },
  { id: 'frame', label: 'Greenhouse Frame' },
  { id: 'lattice', label: 'Royal Lattice' },
]

export const GARDEN_TITLES: readonly string[] = [
  'Sunlit Terrace',
  'Rose Pergola',
  'Fern Conservatory',
  'Bluebell Arch',
  'Lavender Walk',
  'Amber Orchard',
]

export type BloomMode = 'daily' | 'campaign'
export type BloomGoalType = 'frost' | 'petals' | 'score'

export interface PetalTarget {
  readonly color: number
  readonly target: number
}

export interface BloomConfig {
  readonly mode: BloomMode
  readonly level: number
  readonly dayKey: string | null
  readonly dayNumber: number | null
  readonly seed: number
  readonly colorCount: number
  readonly goalType: BloomGoalType
  readonly title: string
  readonly moves: number
  readonly frostGrid: number[][]
  readonly frostTotal: number
  readonly petalTargets: readonly PetalTarget[] | null
  readonly scoreTarget: number
}

export interface BloomTile {
  color: number
  special: SpecialKind
  id: number
}

export type BloomGrid = (BloomTile | null)[][]

export interface MatchRun {
  readonly color: number
  readonly cells: [number, number][]
  readonly len: number
  readonly dir: 'h' | 'v'
}

export interface ValidMove {
  readonly r1: number
  readonly c1: number
  readonly r2: number
  readonly c2: number
  readonly priority: number
  readonly kind: 'combo' | 'match'
}

export interface ClearedCell {
  readonly r: number
  readonly c: number
  readonly color: number
  readonly special: SpecialKind
}

export interface DropStep {
  readonly r: number
  readonly c: number
  readonly fromR: number
  readonly id: number
}

export interface CreatedSpecial {
  readonly r: number
  readonly c: number
  readonly special: SpecialKind
}

export type WaveFx =
  | { readonly type: 'beamH'; readonly r: number; readonly c: number; readonly color: number }
  | { readonly type: 'beamV'; readonly r: number; readonly c: number; readonly color: number }
  | {
      readonly type: 'bomb'
      readonly r: number
      readonly c: number
      readonly rad: 1 | 2
      readonly color: number
    }
  | { readonly type: 'sunburst'; readonly r: number; readonly c: number; readonly color: number }
  | { readonly type: 'fullSweep'; readonly r: number; readonly c: number }

export interface UndoSnapshot {
  readonly grid: BloomGrid
  readonly frost: number[][]
  readonly frostLeft: number
  readonly collected: number[]
  readonly movesLeft: number
  readonly movesUsed: number
  readonly score: number
  readonly bestCascade: number
  readonly shuffles: number
  readonly rngSeq: number
  readonly nextTileId: number
}

export interface BloomState {
  readonly config: BloomConfig
  readonly mode: BloomMode
  readonly level: number
  readonly dayKey: string | null
  readonly dayNumber: number | null
  readonly colorCount: number
  grid: BloomGrid
  frost: number[][]
  frostLeft: number
  collected: number[]
  movesLeft: number
  movesUsed: number
  score: number
  bestCascade: number
  shuffles: number
  rngSeq: number
  nextTileId: number
  rescueUsed: boolean
  won: boolean
  outOfMoves: boolean
  undoStack: UndoSnapshot[]
}

export interface GoalProgress {
  readonly done: number
  readonly total: number
  readonly pct: number
}

export interface SwapResult {
  readonly swapped: boolean
  readonly invalid?: boolean
  readonly reason?: 'ended' | 'not_adjacent' | 'empty' | 'no_match'
  readonly r1?: number
  readonly c1?: number
  readonly r2?: number
  readonly c2?: number
  readonly points?: number
  readonly clearedCount?: number
  readonly frostCleared?: number
  readonly cascadeWaves?: number
  readonly comboLabel?: string
  readonly createdSpecials?: CreatedSpecial[]
  readonly cleared?: ClearedCell[]
  readonly fx?: WaveFx[]
  readonly drops?: DropStep[]
  readonly shuffled?: boolean
  readonly won?: boolean
  readonly outOfMoves?: boolean
}

export interface UndoResult {
  readonly undone: true
  readonly rescueUsed: boolean
}

export interface RescueResult {
  readonly rescued: true
  readonly addedMoves: number
  readonly bombPos: { readonly r: number; readonly c: number; readonly color: number }
  readonly movesLeft: number
  readonly rescueUsed: true
}

export interface RunTimer {
  elapsedMs: number
  lastMs: number
  running: boolean
}

export interface RatingInfo {
  readonly stars: 1 | 2 | 3
  readonly score: number
  readonly moveBonus: number
}

interface IdAllocator {
  next(): number
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

export function hashStr(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

export function rngOf(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getUtcDayKey(d?: Date): string {
  const t = d || new Date()
  return (
    t.getUTCFullYear() +
    '-' +
    String(t.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(t.getUTCDate()).padStart(2, '0')
  )
}

export function getDailyNumber(dayKey?: string): number {
  const parts = String(dayKey || getUtcDayKey())
    .split('-')
    .map(Number)
  const y = parts[0] || 2026
  const m = parts[1] || 1
  const d = parts[2] || 1
  return Math.max(1, Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 86_400_000) + 1)
}

export function makeTile(color: number, special: SpecialKind = SPECIAL.NONE, id = 1): BloomTile {
  return {
    color: special === SPECIAL.SUNBURST ? -1 : color,
    special,
    id,
  }
}

function cloneTile(t: BloomTile | null): BloomTile | null {
  return t ? { color: t.color, special: t.special, id: t.id } : null
}

function cloneGrid(g: BloomGrid): BloomGrid {
  return g.map((row) => row.map(cloneTile))
}

function cloneFrost(f: readonly (readonly number[])[]): number[][] {
  return f.map((row) => row.slice())
}

function makeMatrix<T>(val: T): T[][] {
  return Array.from({ length: GRID_SIZE }, () => new Array<T>(GRID_SIZE).fill(val))
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE
}

export function isAdjacent(r1: number, c1: number, r2: number, c2: number): boolean {
  return inBounds(r1, c1) && inBounds(r2, c2) && Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1
}

function forGrid(fn: (r: number, c: number) => void): void {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      fn(r, c)
    }
  }
}

export function buildFrostGrid(id: FrostPatternId, thick: boolean): number[][] {
  const f = makeMatrix(0)
  forGrid((r, c) => {
    const on =
      id === 'bed'
        ? r >= 2 && r <= 5 && c >= 2 && c <= 5
        : id === 'diamond'
          ? Math.abs(r - 3.5) + Math.abs(c - 3.5) <= 2.6
          : id === 'corners'
            ? (r <= 1 || r >= 6) && (c <= 1 || c >= 6)
            : id === 'cross'
              ? (r === 3 || r === 4 || c === 3 || c === 4) && r >= 1 && r <= 6 && c >= 1 && c <= 6
              : id === 'frame'
                ? (r === 1 || r === 6 || c === 1 || c === 6) && r >= 1 && r <= 6 && c >= 1 && c <= 6
                : ((r + c) & 1) === 0 && r >= 1 && r <= 6 && c >= 1 && c <= 6

    if (on) {
      const isThickCell =
        thick &&
        ((r >= 3 && r <= 4 && c >= 3 && c <= 4) ||
          ((id === 'corners' || id === 'frame') && (r === 1 || r === 6) && (c === 1 || c === 6)))
      f[r][c] = isThickCell ? 2 : 1
    }
  })
  return f
}

export function countFrostLayers(f: readonly (readonly number[])[]): number {
  let n = 0
  forGrid((r, c) => {
    n += f[r][c]
  })
  return n
}

function buildConfig(opts: {
  mode: BloomMode
  level: number
  dayKey: string | null
  dayNumber: number | null
  idx: number
  seed: number
  colorCount: number
  goalType: BloomGoalType
  thickFrost: boolean
  moves: number
  petalCount: number
  scoreTarget: number
}): BloomConfig {
  const rng = rngOf(opts.seed)
  const grp = Math.floor(opts.idx / 3)
  const pat = FROST_PATTERNS[grp % FROST_PATTERNS.length]
  let frostGrid = makeMatrix(0)
  let petalTargets: PetalTarget[] | null = null
  let scoreTarget = 0
  let title = GARDEN_TITLES[(grp * 2 + (opts.idx % 3 === 2 ? 1 : 0)) % GARDEN_TITLES.length]

  if (opts.goalType === 'frost') {
    frostGrid = buildFrostGrid(pat.id, opts.thickFrost)
    title = pat.label
  } else if (opts.goalType === 'petals') {
    const c1 = Math.floor(rng() * opts.colorCount)
    const c2 = (c1 + 1 + Math.floor(rng() * (opts.colorCount - 1))) % opts.colorCount
    petalTargets = [
      { color: c1, target: opts.petalCount },
      { color: c2, target: opts.petalCount },
    ]
  } else {
    scoreTarget = opts.scoreTarget
  }

  return {
    mode: opts.mode,
    level: opts.level,
    dayKey: opts.dayKey,
    dayNumber: opts.dayNumber,
    seed: opts.seed,
    colorCount: opts.colorCount,
    goalType: opts.goalType,
    title,
    moves: opts.moves,
    frostGrid,
    frostTotal: countFrostLayers(frostGrid),
    petalTargets,
    scoreTarget,
  }
}

export function getCampaignConfig(levelInput: number): BloomConfig {
  const level = clamp(Math.floor(levelInput || 1), 1, MAX_CAMPAIGN_LEVEL)
  const goalCycle: readonly BloomGoalType[] = ['frost', 'petals', 'score']
  const goalType = goalCycle[(level - 1) % 3]
  const thickFrost = level >= 34
  return buildConfig({
    mode: 'campaign',
    level,
    dayKey: null,
    dayNumber: null,
    idx: level - 1,
    seed: hashStr('bloom_campaign_v1_' + level),
    colorCount: level <= 24 ? 5 : 6,
    goalType,
    thickFrost,
    moves: clamp(20 + Math.floor(level / 18) + (goalType === 'frost' && thickFrost ? 2 : 0), 18, 26),
    petalCount: Math.min(34, 14 + Math.floor(level * 0.2)),
    scoreTarget: 1800 + level * 45,
  })
}

export function getDailyConfig(dayKeyInput?: string): BloomConfig {
  const dayKey = dayKeyInput || getUtcDayKey()
  const dayNumber = getDailyNumber(dayKey)
  const goalCycle: readonly BloomGoalType[] = ['frost', 'petals', 'score']
  const goalType = goalCycle[(dayNumber - 1) % 3]
  const thickFrost = (Math.floor((dayNumber - 1) / 3) & 1) === 1
  return buildConfig({
    mode: 'daily',
    level: 1,
    dayKey,
    dayNumber,
    idx: dayNumber - 1,
    seed: hashStr('bloom_daily_v1_' + dayKey),
    colorCount: dayNumber % 2 === 1 ? 5 : 6,
    goalType,
    thickFrost,
    moves: goalType === 'frost' ? (thickFrost ? 23 : 21) : 20,
    petalCount: 18 + (dayNumber % 5) * 2,
    scoreTarget: 3000 + (dayNumber % 7) * 250,
  })
}

export function findMatchRuns(g: BloomGrid): { hRuns: MatchRun[]; vRuns: MatchRun[] } {
  const hRuns: MatchRun[] = []
  const vRuns: MatchRun[] = []

  for (let i = 0; i < GRID_SIZE; i++) {
    for (let ax = 0; ax < 2; ax++) {
      let k = 0
      while (k < GRID_SIZE) {
        const t = ax ? g[k][i] : g[i][k]
        if (!t || t.color < 0) {
          k++
          continue
        }
        let end = k + 1
        while (end < GRID_SIZE) {
          const next = ax ? g[end][i] : g[i][end]
          if (!next || next.color !== t.color) break
          end++
        }
        if (end - k >= 3) {
          const cells: [number, number][] = []
          for (let j = k; j < end; j++) {
            cells.push(ax ? [j, i] : [i, j])
          }
          const run: MatchRun = {
            color: t.color,
            cells,
            len: end - k,
            dir: ax ? 'v' : 'h',
          }
          if (ax) vRuns.push(run)
          else hRuns.push(run)
        }
        k = end
      }
    }
  }
  return { hRuns, vRuns }
}

export function hasAnyMatch(g: BloomGrid): boolean {
  const m = findMatchRuns(g)
  return m.hRuns.length > 0 || m.vRuns.length > 0
}

export function isSpecialPairSwap(a: BloomTile | null, b: BloomTile | null): boolean {
  return Boolean(
    a &&
      b &&
      (a.special === SPECIAL.SUNBURST ||
        b.special === SPECIAL.SUNBURST ||
        (a.special !== SPECIAL.NONE && b.special !== SPECIAL.NONE)),
  )
}

export function findValidMoves(g: BloomGrid): ValidMove[] {
  const moves: ValidMove[] = []
  forGrid((r, c) => {
    const a = g[r][c]
    if (!a) return
    const dirs: readonly [number, number][] = [
      [0, 1],
      [1, 0],
    ]
    for (const [dr, dc] of dirs) {
      const nr = r + dr
      const nc = c + dc
      if (!inBounds(nr, nc)) continue
      const b = g[nr][nc]
      if (!b) continue
      if (isSpecialPairSwap(a, b)) {
        moves.push({
          r1: r,
          c1: c,
          r2: nr,
          c2: nc,
          priority: a.special === SPECIAL.SUNBURST || b.special === SPECIAL.SUNBURST ? 100 : 80,
          kind: 'combo',
        })
        continue
      }
      if (a.color === b.color) continue
      g[r][c] = b
      g[nr][nc] = a
      const { hRuns, vRuns } = findMatchRuns(g)
      g[r][c] = a
      g[nr][nc] = b
      if (hRuns.length > 0 || vRuns.length > 0) {
        let maxLen = 3
        for (const x of hRuns) if (x.len > maxLen) maxLen = x.len
        for (const x of vRuns) if (x.len > maxLen) maxLen = x.len
        moves.push({
          r1: r,
          c1: c,
          r2: nr,
          c2: nc,
          priority: maxLen * 10 + (hRuns.length + vRuns.length) * 4,
          kind: 'match',
        })
      }
    }
  })
  return moves.sort((a, b) => b.priority - a.priority)
}

function fillNoMatch(
  rng: () => number,
  colorCount: number,
  preservedSpecials: BloomGrid | null,
  ids: IdAllocator,
): BloomGrid {
  const g: BloomGrid = makeMatrix<BloomTile | null>(null)
  forGrid((r, c) => {
    if (preservedSpecials && preservedSpecials[r][c]) {
      g[r][c] = cloneTile(preservedSpecials[r][c])
      return
    }
    const bad = new Set<number>()
    if (
      c >= 2 &&
      g[r][c - 1] &&
      g[r][c - 2] &&
      g[r][c - 1]!.color >= 0 &&
      g[r][c - 1]!.color === g[r][c - 2]!.color
    ) {
      bad.add(g[r][c - 1]!.color)
    }
    if (
      r >= 2 &&
      g[r - 1][c] &&
      g[r - 2][c] &&
      g[r - 1][c]!.color >= 0 &&
      g[r - 1][c]!.color === g[r - 2][c]!.color
    ) {
      bad.add(g[r - 1][c]!.color)
    }
    const choices: number[] = []
    for (let i = 0; i < colorCount; i++) {
      if (!bad.has(i)) choices.push(i)
    }
    let pick = choices[Math.floor(rng() * choices.length)]
    if (preservedSpecials) {
      const offset = Math.floor(rng() * choices.length)
      for (let k = 0; k < choices.length; k++) {
        const candidate = choices[(k + offset) % choices.length]
        g[r][c] = makeTile(candidate, SPECIAL.NONE, ids.next())
        if (!hasAnyMatch(g)) {
          pick = candidate
          break
        }
      }
    }
    g[r][c] = makeTile(pick, SPECIAL.NONE, ids.next())
  })
  return g
}

function plantSwap(g: BloomGrid, colorCount: number): boolean {
  for (let r = 0; r < GRID_SIZE - 1; r++) {
    for (let c = 0; c < GRID_SIZE - 2; c++) {
      const pts: [number, number][] = [
        [r, c],
        [r, c + 1],
        [r, c + 2],
        [r + 1, c + 2],
      ]
      if (pts.some(([x, y]) => !g[x][y] || g[x][y]!.special !== SPECIAL.NONE)) continue
      for (let a = 0; a < colorCount; a++) {
        for (let b = 0; b < colorCount; b++) {
          if (a === b) continue
          const saved = pts.map(([x, y]) => g[x][y]!.color)
          g[r][c]!.color = a
          g[r][c + 1]!.color = a
          g[r + 1][c + 2]!.color = a
          g[r][c + 2]!.color = b
          if (!hasAnyMatch(g) && findValidMoves(g).length > 0) return true
          pts.forEach(([x, y], i) => {
            g[x][y]!.color = saved[i]
          })
        }
      }
    }
  }
  return false
}

export function generateValidBoard(
  seed: number,
  colorCount: number,
  preservedSpecials: BloomGrid | null = null,
  ids?: IdAllocator,
): BloomGrid {
  let localId = 1
  const alloc: IdAllocator = ids ?? { next: () => localId++ }

  for (let i = 0; i < MAX_SHUFFLE_TRIES; i++) {
    const g = fillNoMatch(
      rngOf((seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0),
      colorCount,
      preservedSpecials,
      alloc,
    )
    if (!hasAnyMatch(g) && findValidMoves(g).length > 0) return g
  }
  const fallback = fillNoMatch(
    rngOf((seed ^ 0x51f15e1d) >>> 0),
    colorCount,
    preservedSpecials,
    alloc,
  )
  plantSwap(fallback, colorCount)
  return fallback
}

export function createGameState(cfg: BloomConfig): BloomState {
  const frost = cloneFrost(cfg.frostGrid)
  let idCursor = 1
  const alloc: IdAllocator = { next: () => idCursor++ }
  const grid = generateValidBoard(cfg.seed, cfg.colorCount, null, alloc)
  return {
    config: cfg,
    mode: cfg.mode,
    level: cfg.level,
    dayKey: cfg.dayKey,
    dayNumber: cfg.dayNumber,
    colorCount: cfg.colorCount,
    grid,
    frost,
    frostLeft: countFrostLayers(frost),
    collected: [0, 0, 0, 0, 0, 0],
    movesLeft: cfg.moves,
    movesUsed: 0,
    score: 0,
    bestCascade: 1,
    shuffles: 0,
    rngSeq: 1,
    nextTileId: idCursor,
    rescueUsed: false,
    won: false,
    outOfMoves: false,
    undoStack: [],
  }
}

function nextStateRng(s: BloomState): () => number {
  s.rngSeq++
  return rngOf((s.config.seed ^ Math.imul(s.rngSeq, 0x85ebca6b)) >>> 0)
}

function allocStateId(s: BloomState): number {
  return s.nextTileId++
}

function snapshotUndo(s: BloomState): UndoSnapshot {
  return {
    grid: cloneGrid(s.grid),
    frost: cloneFrost(s.frost),
    frostLeft: s.frostLeft,
    collected: s.collected.slice(),
    movesLeft: s.movesLeft,
    movesUsed: s.movesUsed,
    score: s.score,
    bestCascade: s.bestCascade,
    shuffles: s.shuffles,
    rngSeq: s.rngSeq,
    nextTileId: s.nextTileId,
  }
}

export function isGoalComplete(s: BloomState): boolean {
  const c = s.config
  if (c.goalType === 'frost') return s.frostLeft === 0
  if (c.goalType === 'petals' && c.petalTargets) {
    return c.petalTargets.every((p) => (s.collected[p.color] || 0) >= p.target)
  }
  return s.score >= c.scoreTarget
}

export function getGoalProgress(s: BloomState): GoalProgress {
  const c = s.config
  if (c.goalType === 'frost') {
    const done = c.frostTotal - s.frostLeft
    const total = Math.max(1, c.frostTotal)
    return { done, total, pct: Math.min(1, done / total) }
  }
  if (c.goalType === 'petals' && c.petalTargets) {
    let done = 0
    let total = 0
    for (const p of c.petalTargets) {
      done += Math.min(p.target, s.collected[p.color] || 0)
      total += p.target
    }
    const safeTotal = Math.max(1, total)
    return { done, total: safeTotal, pct: Math.min(1, done / safeTotal) }
  }
  const total = Math.max(1, c.scoreTarget)
  return { done: Math.min(total, s.score), total, pct: Math.min(1, s.score / total) }
}

function topColor(g: BloomGrid, colorCount: number): number {
  const cnt = new Array<number>(colorCount).fill(0)
  forGrid((r, c) => {
    const t = g[r][c]
    if (t && t.color >= 0 && t.color < colorCount) cnt[t.color]++
  })
  let best = 0
  for (let i = 1; i < colorCount; i++) {
    if (cnt[i] > cnt[best]) best = i
  }
  return best
}

interface MergedGroup {
  readonly color: number
  readonly cells: [number, number][]
  readonly maxH: number
  readonly maxV: number
  readonly hasH: boolean
  readonly hasV: boolean
}

function mergeGroups(hRuns: readonly MatchRun[], vRuns: readonly MatchRun[]): MergedGroup[] {
  const all = hRuns.concat(vRuns)
  const used = new Array<boolean>(all.length).fill(false)
  const out: MergedGroup[] = []

  for (let i = 0; i < all.length; i++) {
    if (used[i]) continue
    used[i] = true
    const col = all[i].color
    const cellMap = new Map<number, [number, number]>()
    const queue: MatchRun[] = [all[i]]
    let maxH = all[i].dir === 'h' ? all[i].len : 0
    let maxV = all[i].dir === 'v' ? all[i].len : 0
    let hasH = all[i].dir === 'h'
    let hasV = all[i].dir === 'v'

    for (const [r, c] of all[i].cells) cellMap.set(r * GRID_SIZE + c, [r, c])

    while (queue.length > 0) {
      queue.shift()
      for (let j = 0; j < all.length; j++) {
        if (used[j] || all[j].color !== col) continue
        if (all[j].cells.some(([r, c]) => cellMap.has(r * GRID_SIZE + c))) {
          used[j] = true
          queue.push(all[j])
          if (all[j].dir === 'h') {
            hasH = true
            if (all[j].len > maxH) maxH = all[j].len
          } else {
            hasV = true
            if (all[j].len > maxV) maxV = all[j].len
          }
          for (const [r, c] of all[j].cells) cellMap.set(r * GRID_SIZE + c, [r, c])
        }
      }
    }
    out.push({ color: col, cells: Array.from(cellMap.values()), maxH, maxV, hasH, hasV })
  }
  return out
}

interface PendingSpawn {
  readonly r: number
  readonly c: number
  readonly color: number
  readonly special: SpecialKind
}

function resolveWave(
  s: BloomState,
  initSet: Set<number>,
  spawns: readonly PendingSpawn[],
  mult: number,
  fx: WaveFx[],
): { cells: ClearedCell[]; pts: number; fr: number } {
  const g = s.grid
  const clearSet = new Set<number>(initSet)
  const triggered = new Set<number>()
  const queue = Array.from(initSet)

  const enqueue = (r: number, c: number) => {
    if (!inBounds(r, c)) return
    const key = r * GRID_SIZE + c
    if (!clearSet.has(key)) {
      clearSet.add(key)
      queue.push(key)
    }
  }

  while (queue.length > 0) {
    const key = queue.shift()!
    if (triggered.has(key)) continue
    const r = key >> 3
    const c = key & 7
    const t = g[r][c]
    if (!t || t.special === SPECIAL.NONE) continue
    triggered.add(key)

    if (t.special === SPECIAL.STRIPED_H) {
      fx.push({ type: 'beamH', r, c, color: t.color })
      for (let x = 0; x < GRID_SIZE; x++) enqueue(r, x)
    } else if (t.special === SPECIAL.STRIPED_V) {
      fx.push({ type: 'beamV', r, c, color: t.color })
      for (let y = 0; y < GRID_SIZE; y++) enqueue(y, c)
    } else if (t.special === SPECIAL.BOMB) {
      fx.push({ type: 'bomb', r, c, rad: 1, color: t.color })
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          enqueue(r + dr, c + dc)
        }
      }
    } else {
      const tc = topColor(g, s.colorCount)
      fx.push({ type: 'sunburst', r, c, color: tc })
      forGrid((rr, cc) => {
        if (g[rr][cc] && g[rr][cc]!.color === tc) enqueue(rr, cc)
      })
    }
  }

  const spawnMap = new Map<number, PendingSpawn>(spawns.map((x) => [x.r * GRID_SIZE + x.c, x]))
  const cells: ClearedCell[] = []
  let pts = 0
  let fr = 0

  for (const key of clearSet) {
    const r = key >> 3
    const c = key & 7
    const t = g[r][c]
    if (t) {
      cells.push({ r, c, color: t.color, special: t.special })
      if (t.color >= 0 && t.color < 6) s.collected[t.color]++
      pts += 20 * mult
    }
    if (s.frost[r][c] > 0) {
      s.frost[r][c]--
      s.frostLeft--
      fr++
      pts += 60 * mult
    }
    const spawn = spawnMap.get(key)
    if (spawn) {
      g[r][c] = makeTile(spawn.color, spawn.special, allocStateId(s))
      pts += spawn.special === SPECIAL.SUNBURST ? 300 : spawn.special === SPECIAL.BOMB ? 180 : 120
    } else {
      g[r][c] = null
    }
  }

  return { cells, pts, fr }
}

function applyGravity(s: BloomState): DropStep[] {
  const rng = nextStateRng(s)
  const drops: DropStep[] = []

  for (let c = 0; c < GRID_SIZE; c++) {
    let writeRow = GRID_SIZE - 1
    for (let r = GRID_SIZE - 1; r >= 0; r--) {
      const t = s.grid[r][c]
      if (t) {
        s.grid[r][c] = null
        s.grid[writeRow][c] = t
        if (writeRow !== r) {
          drops.push({ r: writeRow, c, fromR: r, id: t.id })
        }
        writeRow--
      }
    }
    for (let r = writeRow, off = -1; r >= 0; r--) {
      const t = makeTile(Math.floor(rng() * s.colorCount), SPECIAL.NONE, allocStateId(s))
      s.grid[r][c] = t
      drops.push({ r, c, fromR: off--, id: t.id })
    }
  }
  return drops
}

export function shuffleBoard(s: BloomState): boolean {
  const preserved: BloomGrid = makeMatrix<BloomTile | null>(null)
  forGrid((r, c) => {
    const t = s.grid[r][c]
    if (t && t.special !== SPECIAL.NONE) preserved[r][c] = cloneTile(t)
  })
  s.shuffles++
  const alloc: IdAllocator = { next: () => allocStateId(s) }
  s.grid = generateValidBoard(
    (s.config.seed ^ Math.imul(s.shuffles + s.movesUsed + 31, 0x27d4eb2d)) >>> 0,
    s.colorCount,
    preserved,
    alloc,
  )
  return true
}

export function stateSwap(
  s: BloomState,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): SwapResult {
  if (!s || s.won || s.outOfMoves || s.movesLeft <= 0) {
    return { swapped: false, reason: 'ended' }
  }
  if (!isAdjacent(r1, c1, r2, c2)) {
    return { swapped: false, reason: 'not_adjacent' }
  }
  const t1 = s.grid[r1][c1]
  const t2 = s.grid[r2][c2]
  if (!t1 || !t2) {
    return { swapped: false, reason: 'empty' }
  }

  const spCombo = isSpecialPairSwap(t1, t2)
  const swapHorizontal = r1 === r2

  if (!spCombo) {
    if (t1.color === t2.color) {
      return { swapped: false, invalid: true, reason: 'no_match' }
    }
    s.grid[r1][c1] = t2
    s.grid[r2][c2] = t1
    const valid = hasAnyMatch(s.grid)
    s.grid[r1][c1] = t1
    s.grid[r2][c2] = t2
    if (!valid) {
      return { swapped: false, invalid: true, reason: 'no_match' }
    }
  }

  s.undoStack.push(snapshotUndo(s))
  if (s.undoStack.length > MAX_UNDO_HISTORY) s.undoStack.shift()

  s.grid[r1][c1] = t2
  s.grid[r2][c2] = t1
  s.movesLeft--
  s.movesUsed++

  let points = 0
  let clearedCount = 0
  let frostCleared = 0
  let waves = 0
  let comboLabel = ''
  let drops: DropStep[] = []
  const allCleared: ClearedCell[] = []
  const allFx: WaveFx[] = []
  const createdSpecials: CreatedSpecial[] = []

  const isStriped = (sp: SpecialKind): boolean =>
    sp === SPECIAL.STRIPED_H || sp === SPECIAL.STRIPED_V

  if (spCombo) {
    waves = 1
    const a = s.grid[r1][c1]!
    const b = s.grid[r2][c2]!
    const sA = a.special
    const sB = b.special
    const clearSet = new Set<number>([r1 * GRID_SIZE + c1, r2 * GRID_SIZE + c2])
    let bonus = 0

    if (sA === SPECIAL.SUNBURST && sB === SPECIAL.SUNBURST) {
      comboLabel = 'SOLAR SWEEP!'
      bonus = 800
      allFx.push({ type: 'fullSweep', r: r2, c: c2 })
      forGrid((rr, cc) => clearSet.add(rr * GRID_SIZE + cc))
      a.special = SPECIAL.NONE
      b.special = SPECIAL.NONE
    } else if (sA === SPECIAL.SUNBURST || sB === SPECIAL.SUNBURST) {
      const sun = sA === SPECIAL.SUNBURST ? a : b
      const other = sA === SPECIAL.SUNBURST ? b : a
      const targetColor = other.color >= 0 ? other.color : topColor(s.grid, s.colorCount)
      sun.special = SPECIAL.NONE
      const kind = isStriped(other.special) ? 's' : other.special === SPECIAL.BOMB ? 'b' : 'n'
      comboLabel =
        kind === 's'
          ? 'SUNBURST STRIPES!'
          : kind === 'b'
            ? 'SUNBURST BOMBS!'
            : 'RAINBOW SUNBURST!'
      bonus = kind === 's' ? 600 : kind === 'b' ? 650 : 300
      let alt = 0
      forGrid((rr, cc) => {
        const tl = s.grid[rr][cc]
        if (tl && tl.color === targetColor) {
          if (kind === 's') {
            tl.special = (alt++ & 1) === 1 ? SPECIAL.STRIPED_V : SPECIAL.STRIPED_H
          } else if (kind === 'b') {
            tl.special = SPECIAL.BOMB
          }
          clearSet.add(rr * GRID_SIZE + cc)
        }
      })
      allFx.push({ type: 'sunburst', r: r2, c: c2, color: targetColor })
    } else if (isStriped(sA) && isStriped(sB)) {
      comboLabel = 'PETAL CROSS!'
      bonus = 320
      a.special = SPECIAL.NONE
      b.special = SPECIAL.NONE
      allFx.push(
        { type: 'beamH', r: r2, c: c2, color: b.color },
        { type: 'beamV', r: r2, c: c2, color: a.color },
      )
      for (let k = 0; k < GRID_SIZE; k++) {
        clearSet.add(r2 * GRID_SIZE + k)
        clearSet.add(k * GRID_SIZE + c2)
      }
    } else if ((isStriped(sA) && sB === SPECIAL.BOMB) || (sA === SPECIAL.BOMB && isStriped(sB))) {
      comboLabel = 'MEGA CROSS!'
      bonus = 480
      a.special = SPECIAL.NONE
      b.special = SPECIAL.NONE
      for (let d = -1; d <= 1; d++) {
        if (inBounds(r2 + d, c2)) {
          allFx.push({ type: 'beamH', r: r2 + d, c: c2, color: b.color })
          for (let x = 0; x < GRID_SIZE; x++) clearSet.add((r2 + d) * GRID_SIZE + x)
        }
        if (inBounds(r2, c2 + d)) {
          allFx.push({ type: 'beamV', r: r2, c: c2 + d, color: a.color })
          for (let y = 0; y < GRID_SIZE; y++) clearSet.add(y * GRID_SIZE + c2 + d)
        }
      }
    } else if (sA === SPECIAL.BOMB && sB === SPECIAL.BOMB) {
      comboLabel = 'SUPER BLOSSOM 5×5!'
      bonus = 520
      a.special = SPECIAL.NONE
      b.special = SPECIAL.NONE
      allFx.push({ type: 'bomb', r: r2, c: c2, rad: 2, color: b.color })
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (inBounds(r2 + dr, c2 + dc)) clearSet.add((r2 + dr) * GRID_SIZE + c2 + dc)
        }
      }
    }

    const wave = resolveWave(s, clearSet, [], 1, allFx)
    points += wave.pts + bonus
    clearedCount += wave.cells.length
    frostCleared += wave.fr
    allCleared.push(...wave.cells)
    drops = applyGravity(s)
  }

  let anchors: [number, number][] = spCombo
    ? []
    : [
        [r2, c2],
        [r1, c1],
      ]

  while (waves < MAX_CASCADE_WAVES) {
    const { hRuns, vRuns } = findMatchRuns(s.grid)
    if (hRuns.length === 0 && vRuns.length === 0) break
    waves++
    const groups = mergeGroups(hRuns, vRuns)
    const clearSet = new Set<number>()
    const spawns: PendingSpawn[] = []

    for (const gp of groups) {
      for (const [r, c] of gp.cells) clearSet.add(r * GRID_SIZE + c)
      let spType: SpecialKind = SPECIAL.NONE
      if (gp.maxH >= 5 || gp.maxV >= 5) {
        spType = SPECIAL.SUNBURST
      } else if (gp.hasH && gp.hasV) {
        spType = SPECIAL.BOMB
      } else if (gp.maxH === 4 || gp.maxV === 4) {
        spType =
          anchors.length > 0
            ? swapHorizontal
              ? SPECIAL.STRIPED_H
              : SPECIAL.STRIPED_V
            : gp.maxH === 4
              ? SPECIAL.STRIPED_H
              : SPECIAL.STRIPED_V
      }
      if (spType !== SPECIAL.NONE) {
        let pos = gp.cells[gp.cells.length >> 1]
        for (const [ar, ac] of anchors) {
          if (gp.cells.some(([gr, gc]) => gr === ar && gc === ac)) {
            pos = [ar, ac]
            break
          }
        }
        spawns.push({
          r: pos[0],
          c: pos[1],
          color: spType === SPECIAL.SUNBURST ? -1 : gp.color,
          special: spType,
        })
        createdSpecials.push({ r: pos[0], c: pos[1], special: spType })
      }
    }

    anchors = []
    const wave = resolveWave(s, clearSet, spawns, Math.min(6, waves), allFx)
    points += wave.pts
    clearedCount += wave.cells.length
    frostCleared += wave.fr
    allCleared.push(...wave.cells)
    drops = applyGravity(s)
  }

  s.score += points
  if (waves > s.bestCascade) s.bestCascade = waves
  s.won = isGoalComplete(s)
  s.outOfMoves = !s.won && s.movesLeft <= 0

  let shuffled = false
  if (!s.won && !s.outOfMoves && findValidMoves(s.grid).length === 0) {
    shuffled = shuffleBoard(s)
  }

  return {
    swapped: true,
    r1,
    c1,
    r2,
    c2,
    points,
    clearedCount,
    frostCleared,
    cascadeWaves: waves,
    comboLabel,
    createdSpecials,
    cleared: allCleared,
    fx: allFx,
    drops,
    shuffled,
    won: s.won,
    outOfMoves: s.outOfMoves,
  }
}

export function stateUndo(s: BloomState): UndoResult | null {
  if (!s || s.won || s.undoStack.length === 0) return null
  const prev = s.undoStack.pop()!
  s.grid = cloneGrid(prev.grid)
  s.frost = cloneFrost(prev.frost)
  s.frostLeft = prev.frostLeft
  s.collected = prev.collected.slice()
  s.movesLeft = prev.movesLeft
  s.movesUsed = prev.movesUsed
  s.score = prev.score
  s.bestCascade = prev.bestCascade
  s.shuffles = prev.shuffles
  s.rngSeq = prev.rngSeq
  s.nextTileId = prev.nextTileId
  s.outOfMoves = s.movesLeft <= 0 && !isGoalComplete(s)
  return { undone: true, rescueUsed: s.rescueUsed }
}

export function stateApplyRescue(s: BloomState): RescueResult | null {
  if (!s || s.won || s.rescueUsed) return null
  s.movesLeft += 5
  s.rescueUsed = true
  s.outOfMoves = false
  // Intentionally clear pre-rescue undo stack so rewinding cannot revert +5 moves or recharge 1× rescue.
  s.undoStack = []

  let best: [number, number] = [3, 3]
  let bestScore = -999
  forGrid((r, c) => {
    const t = s.grid[r][c]
    if (!t || t.special !== SPECIAL.NONE) return
    const sc = s.frost[r][c] * 20 - (Math.abs(r - 3.5) + Math.abs(c - 3.5))
    if (sc > bestScore) {
      bestScore = sc
      best = [r, c]
    }
  })

  const [br, bc] = best
  const col = s.grid[br][bc] && s.grid[br][bc]!.color >= 0 ? s.grid[br][bc]!.color : 0
  s.grid[br][bc] = makeTile(col, SPECIAL.BOMB, allocStateId(s))

  if (findValidMoves(s.grid).length === 0) {
    shuffleBoard(s)
  }

  return {
    rescued: true,
    addedMoves: 5,
    bombPos: { r: br, c: bc, color: col },
    movesLeft: s.movesLeft,
    rescueUsed: true,
  }
}

export function createRunTimer(nowMs: number): RunTimer {
  return { elapsedMs: 0, lastMs: nowMs || 0, running: false }
}

export function updateRunTimer(timer: RunTimer, nowMs: number, active: boolean): number {
  if (!timer) return 0
  if (timer.running && nowMs > timer.lastMs) {
    timer.elapsedMs += Math.min(nowMs - timer.lastMs, 60_000)
  }
  timer.running = Boolean(active)
  timer.lastMs = nowMs
  return Math.floor(timer.elapsedMs / 1000)
}

export function formatTime(sec: number): string {
  const n = Math.max(0, Math.floor(sec))
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
}

export function computeRating(s: BloomState): RatingInfo {
  const moveBonus = s.movesLeft * 150
  const score = s.score + moveBonus + (s.rescueUsed ? 0 : 250)
  const stars: 1 | 2 | 3 =
    !s.rescueUsed && (s.movesLeft >= 5 || score >= 3200)
      ? 3
      : s.movesLeft >= 2 || s.bestCascade >= 3
        ? 2
        : 1
  return { stars, score, moveBonus }
}

export function buildShareText(s: BloomState, elapsedSec: number, rating: RatingInfo): string {
  const header =
    s.mode === 'daily'
      ? `Bloom Cascade · Daily #${s.dayNumber} (${s.config.title})`
      : `Bloom Cascade · Level ${s.level} "${s.config.title}"`
  const stars = '★'.repeat(rating.stars) + '☆'.repeat(3 - rating.stars)
  const blooms = '🌸'.repeat(clamp(s.bestCascade, 1, 5))
  const tag = s.rescueUsed ? '💣' : '🌿'
  return [
    header,
    `${stars} · ${s.movesLeft} moves left · ${formatTime(elapsedSec)}`,
    `${blooms} ${tag} ${rating.score.toLocaleString('en-US')} pts (Max ×${Math.max(1, s.bestCascade)})`,
    'quickminigames.site/bloom-cascade',
  ].join('\n')
}
