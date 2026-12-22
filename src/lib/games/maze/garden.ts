// Pure Garden Hedge-Labyrinth module for Maze remaster (Ha · Hb · Hc).
// Zero DOM / React dependencies — deterministic geometry, BFS solver, auto-run,
// lantern fog visibility, daily seeded RNG, star rating, and WCAG+CVD palette.

import {
  DIRS,
  SIZES,
  canMove,
  hasWall,
  idx,
  move,
  newGame,
  type Difficulty,
  type Direction,
  type MazeState,
  type Pos,
  type Rng,
} from './engine'

export type MazeMode = 'classic' | 'lantern' | 'daily'

export const GARDEN_DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard']
export const DEFAULT_DIFFICULTY: Difficulty = 'medium'

export const GARDEN_MODES: readonly MazeMode[] = ['classic', 'lantern', 'daily']
export const DEFAULT_MODE: MazeMode = 'classic'

export const OVERLAY_SHIELD_MS = 400
export const BUMP_DURATION_MS = 180
export const SWIPE_THRESHOLD_PX = 24
export const HINT_STEP_COUNT = 3
export const CELL_UNIT = 32
export const BOARD_PAD = 12
export const TRAIL_ACTIVE_OPACITY = 0.88
export const TRAIL_BACKTRACK_OPACITY = 0.86
export const FOG_SEEN_OPACITY = 0.3
export const FOG_HIDDEN_OPACITY = 1

export interface DifficultyConfig {
  id: Difficulty
  label: string
  shortLabel: string
  size: number
  lanternRadius: number
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: { id: 'easy', label: 'Easy', shortLabel: '8×8', size: SIZES.easy, lanternRadius: 2.35 },
  medium: { id: 'medium', label: 'Medium', shortLabel: '12×12', size: SIZES.medium, lanternRadius: 2.6 },
  hard: { id: 'hard', label: 'Hard', shortLabel: '16×16', size: SIZES.hard, lanternRadius: 2.85 },
}

export interface ModeConfig {
  id: MazeMode
  label: string
  shortLabel: string
  description: string
}

export const MODE_CONFIGS: Record<MazeMode, ModeConfig> = {
  classic: {
    id: 'classic',
    label: 'Classic',
    shortLabel: 'Classic',
    description: 'Full daylight view of the garden hedges.',
  },
  lantern: {
    id: 'lantern',
    label: 'Lantern',
    shortLabel: 'Lantern',
    description: 'Explore by lantern glow; visited lanes stay mapped.',
  },
  daily: {
    id: 'daily',
    label: 'Daily',
    shortLabel: 'Daily',
    description: 'Same seeded garden maze for everyone today.',
  },
}

/**
 * WCAG 2.1 + Machado (2009) CVD (Normal / Protan / Deutan / Tritan) verified palette.
 * Every text pair >= 4.5:1; player/exit/walls/trails/focus >= 4.5:1; player <-> exit gold >= 5.1:1.
 */
export const MAZE_COLORS = {
  // Paper & Frame
  paperBg: '#fbf5e8',
  panelBg: '#f6ecd7',
  panelBorder: '#8c6f4a',
  boardFrameBg: '#ede1c8',
  boardOuterBorder: '#634a2d',
  boardShadow: '#4a351f',
  floorLight: '#faf4e6',
  floorAlt: '#f2e8d3',
  floorAltHard: '#f5eedc',
  inkDeep: '#2e1f11',
  inkSoft: '#59422c',

  // Evergreen Boxwood Hedge Walls
  hedgeBody: '#1d4628',
  hedgeHighlight: '#2e633b',
  hedgeSunlit: '#427f4e',
  hedgeShadow: '#132e1a',

  // Player — Deep Royal Cobalt Compass Explorer
  playerFill: '#10348c',
  playerRing: '#ffffff',
  playerArrow: '#ffffff',

  // Exit — Terracotta Garden Archway + Luminous Gold Flag
  exitArch: '#8c2310',
  exitFlag: '#f5be2c',
  exitRing: '#b33814',
  exitHalo: '#f5be2c',

  // Start Stone Marker
  startFill: '#6c5234',
  startRing: '#faf4e6',

  // Path & Hint (alpha-composited WCAG 1.4.11 + Machado CVD >= 3.0:1)
  trailActive: '#15489c',
  trailBacktrack: '#5c4630',
  hintStroke: '#a84208',
  hintDotFill: '#fffaf0',
  optimalStroke: '#1f6a3a',

  // Lantern Fog (unseen is 100% opaque nocturnal foliage; seen tint keeps >= 3.6:1 across N/P/D/T)
  fogHidden: '#162a20',
  fogHiddenLeaf: '#1f3b2c',
  fogHiddenDot: '#102018',
  fogSeenTint: '#626654',
  lanternWarmth: '#f5be2c',

  // HUD & Controls
  pillBg: '#fffaf0',
  pillBorder: '#8c6f4a',
  segTrackBg: '#ede2cb',
  segTrackBorder: '#8c6f4a',
  btnBg: '#fffaf0',
  btnBorder: '#7a5d3b',
  btnInk: '#2e1f11',
  btnActiveBg: '#1f4d2e',
  btnActiveBorder: '#14331e',
  btnActiveInk: '#ffffff',
  btnDisabledBg: '#ede4d2',
  btnDisabledBorder: '#8c7455',
  btnDisabledInk: '#59422c',
  glideDotOn: '#f5c542',
  glideDotOff: '#6c5234',
  primaryBtnBg: '#1f4d2e',
  primaryBtnInk: '#ffffff',
  primaryBtnShadow: '#122e1b',
  accentBtnBg: '#9c3614',
  accentBtnInk: '#ffffff',
  accentBtnShadow: '#611f0a',

  // Badges & Overlays
  badgeGoldBg: '#fef3c7',
  badgeGoldBorder: '#9a5b08',
  badgeGoldInk: '#633704',
  starFilled: '#b36b00',
  starEmpty: '#785c3a',
  overlayBackdrop: 'rgba(30, 22, 13, 0.56)',
  overlayCardBg: '#fffaf0',
  overlayCardBorder: '#5b3a1e',
  overlayCardShadow: '#3a2410',
  overlayGoalInk: '#8c4410',
  overlayLinkInk: '#59422c',

  // Brand Dual Inset Focus Ring (Warm Garden Gold + Deep Evergreen Forest, >= 3.3:1 across N/P/D/T)
  focusRing: '#143d22',
  focusRingLight: '#f5c542',
  focusRingDark: '#143d22',
} as const

export const DIR_ORDER: readonly Direction[] = ['up', 'right', 'down', 'left']

export const OPPOSITE_DIR: Record<Direction, Direction> = {
  up: 'down',
  right: 'left',
  down: 'up',
  left: 'right',
}

export const DIR_ROTATION_DEG: Record<Direction, number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
}

export function nextDifficultyTier(diff: Difficulty): Difficulty | null {
  if (diff === 'easy') return 'medium'
  if (diff === 'medium') return 'hard'
  return null
}

/** Unified label clarifying projected stars before the first move vs during an active run. */
export function starRatingLabel(moves: number): 'Target' | 'Current' {
  return moves <= 0 ? 'Target' : 'Current'
}

/** Unified auto-glide label shared across mobile and desktop controls. */
export function glideStatusLabel(glide: boolean): string {
  return glide ? 'Glide: ON' : 'Glide: OFF'
}

/** Formats elapsed ms with 0.1s precision (`0:00.0`) so rapid runs never collapse to `0:00`. */
export function formatMazeTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms))
  const tenths = Math.floor(safe / 100)
  const totalSeconds = Math.floor(tenths / 10)
  const dec = tenths % 10
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${String(s).padStart(2, '0')}.${dec}`
}

/** Local YYYY-MM-DD key for Daily mode. */
export function getDailyDateKey(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Deterministic Mulberry32 PRNG. */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Hashes dateKey + difficulty into a stable 32-bit seed for Daily mode. */
export function dailySeedFor(dateKey: string, difficulty: Difficulty): number {
  const raw = `maze-garden:${dateKey}:${difficulty}`
  let h = 2166136261 >>> 0
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h || 1
}

export function createMazeForMode(
  difficulty: Difficulty,
  mode: MazeMode,
  dateKey: string = getDailyDateKey(),
  rng: Rng = Math.random,
): MazeState {
  const size = DIFFICULTY_CONFIGS[difficulty].size
  if (mode === 'daily') {
    return newGame(createSeededRng(dailySeedFor(dateKey, difficulty)), size)
  }
  return newGame(rng, size)
}

/** Resets player to start on the exact same carved maze (for Retry Same Maze). */
export function resetSameMaze(state: MazeState): MazeState {
  const visited = new Array<boolean>(state.size * state.size).fill(false)
  visited[idx(state.size, state.start.row, state.start.col)] = true
  return {
    ...state,
    player: { ...state.start },
    moves: 0,
    visited,
    solved: false,
  }
}

/**
 * BFS shortest path from `from` (default: state.start) to `to` (default: state.exit).
 * Always exists in a perfect maze; returns inclusive array `[from, ..., to]`.
 */
export function solveShortestPath(state: MazeState, from: Pos = state.start, to: Pos = state.exit): Pos[] {
  const { size } = state
  const total = size * size
  const startIdx = idx(size, from.row, from.col)
  const targetIdx = idx(size, to.row, to.col)
  if (startIdx === targetIdx) return [{ ...from }]

  const parent = new Int32Array(total).fill(-1)
  const seen = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  seen[startIdx] = 1
  queue[tail++] = startIdx

  while (head < tail) {
    const cur = queue[head++]
    if (cur === targetIdx) break
    const r = Math.floor(cur / size)
    const c = cur % size
    for (const dir of DIR_ORDER) {
      if (hasWall(state, r, c, dir)) continue
      const nr = r + DIRS[dir].dr
      const nc = c + DIRS[dir].dc
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue
      const ni = idx(size, nr, nc)
      if (!seen[ni]) {
        seen[ni] = 1
        parent[ni] = cur
        queue[tail++] = ni
      }
    }
  }

  if (!seen[targetIdx]) return []
  const rev: Pos[] = []
  let cur = targetIdx
  while (cur !== -1) {
    rev.push({ row: Math.floor(cur / size), col: cur % size })
    cur = parent[cur]
  }
  rev.reverse()
  return rev
}

/** Shortest number of steps from start to exit (Par). */
export function computePar(state: MazeState): number {
  const path = solveShortestPath(state, state.start, state.exit)
  return Math.max(1, path.length - 1)
}

/** Returns next `steps` cells along optimal route from player toward exit (including player at index 0). */
export function solveHintPath(state: MazeState, steps: number = HINT_STEP_COUNT): Pos[] {
  if (state.solved) return []
  const path = solveShortestPath(state, state.player, state.exit)
  if (path.length <= 1) return []
  return path.slice(0, Math.min(path.length, steps + 1))
}

/** Open passable directions from `(row, col)`. */
export function openDirectionsAt(state: MazeState, row: number, col: number): Direction[] {
  const { size } = state
  const dirs: Direction[] = []
  for (const dir of DIR_ORDER) {
    if (hasWall(state, row, col, dir)) continue
    const nr = row + DIRS[dir].dr
    const nc = col + DIRS[dir].dc
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      dirs.push(dir)
    }
  }
  return dirs
}

export interface AutoRunResult {
  nextState: MazeState
  steps: { pos: Pos; dir: Direction }[]
  lastDir: Direction
  moved: boolean
}

/**
 * Steps player in `dir`. When `autoRun` is true, smoothly glides through forced
 * 2-way corridors (including forced 90-degree bends) and stops cleanly at any
 * junction (>= 3 open ways), dead-end, or the exit.
 * Every cell stepped uses `engine.move`, preserving exact move counts and visited state.
 */
export function stepWithAutoRun(state: MazeState, dir: Direction, autoRun: boolean): AutoRunResult {
  if (state.solved || !canMove(state, dir)) {
    return { nextState: state, steps: [], lastDir: dir, moved: false }
  }

  let cur = move(state, dir)
  const steps: { pos: Pos; dir: Direction }[] = [{ pos: { ...cur.player }, dir }]
  let lastDir: Direction = dir

  if (!autoRun || cur.solved) {
    return { nextState: cur, steps, lastDir, moved: true }
  }

  // Safety cap: cannot exceed size * size steps in a perfect maze without reversing.
  const maxExtra = state.size * state.size
  for (let i = 0; i < maxExtra; i++) {
    if (cur.solved) break
    const cameFrom = OPPOSITE_DIR[lastDir]
    const onward = openDirectionsAt(cur, cur.player.row, cur.player.col).filter((d) => d !== cameFrom)
    // Stop at dead-ends (0 onward) or junctions (>= 2 onward choices).
    if (onward.length !== 1) break
    const nextDir = onward[0]
    cur = move(cur, nextDir)
    steps.push({ pos: { ...cur.player }, dir: nextDir })
    lastDir = nextDir
  }

  return { nextState: cur, steps, lastDir, moved: true }
}

/**
 * Direct adjacent direction from `from` to `to`, or null if not orthogonally adjacent.
 */
export function adjacentDirection(from: Pos, to: Pos): Direction | null {
  const dr = to.row - from.row
  const dc = to.col - from.col
  if (dr === -1 && dc === 0) return 'up'
  if (dr === 1 && dc === 0) return 'down'
  if (dr === 0 && dc === -1) return 'left'
  if (dr === 0 && dc === 1) return 'right'
  return null
}

/**
 * Updates the current simple active trail stack and backtracked dead-end edges.
 * Because every generated maze is a tree, popping when stepping back cleanly
 * separates active progress from backtracked dead-end branches.
 */
export interface TrailTracker {
  activePath: Pos[]
  backtrackEdges: string[]
}

export function edgePairKey(a: Pos, b: Pos): string {
  const aFirst = a.row < b.row || (a.row === b.row && a.col <= b.col)
  const p = aFirst ? a : b
  const q = aFirst ? b : a
  return `${p.row},${p.col}-${q.row},${q.col}`
}

export function createTrailTracker(start: Pos): TrailTracker {
  return {
    activePath: [{ ...start }],
    backtrackEdges: [],
  }
}

export function advanceTrail(tracker: TrailTracker, steps: readonly { pos: Pos }[]): TrailTracker {
  if (steps.length === 0) return tracker
  const active = tracker.activePath.slice()
  const backSet = new Set(tracker.backtrackEdges)

  for (const { pos } of steps) {
    const prev = active.length >= 2 ? active[active.length - 2] : null
    const tip = active[active.length - 1]
    if (prev && prev.row === pos.row && prev.col === pos.col) {
      // Stepping back along our own trail: mark the retreated edge as backtracked.
      backSet.add(edgePairKey(tip, prev))
      active.pop()
    } else if (!tip || tip.row !== pos.row || tip.col !== pos.col) {
      // Advancing forward: if re-entering a previously backtracked edge, clear its backtrack mark.
      if (tip) backSet.delete(edgePairKey(tip, pos))
      active.push({ ...pos })
    }
  }

  return {
    activePath: active,
    backtrackEdges: [...backSet],
  }
}

/** Parse an edgePairKey back into two cell positions for SVG rendering. */
export function parseEdgePairKey(key: string): [Pos, Pos] {
  const [a, b] = key.split('-')
  const [r1, c1] = a.split(',').map(Number)
  const [r2, c2] = b.split(',').map(Number)
  return [
    { row: r1, col: c1 },
    { row: r2, col: c2 },
  ]
}

/** SVG coordinate of a cell center. */
export function cellCenter(row: number, col: number): { x: number; y: number } {
  return {
    x: BOARD_PAD + col * CELL_UNIT + CELL_UNIT / 2,
    y: BOARD_PAD + row * CELL_UNIT + CELL_UNIT / 2,
  }
}

export function boardViewBoxSize(size: number): number {
  return size * CELL_UNIT + BOARD_PAD * 2
}

/**
 * Builds merged horizontal & vertical SVG wall path data (`d` string) with exact
 * vertex endpoints so `strokeLinecap="round"` + `strokeLinejoin="round"` yields
 * zero junction notches and a uniform outer perimeter.
 */
export function buildWallPathD(state: MazeState): string {
  const { size } = state
  const parts: string[] = []

  // Horizontal lines y = 0 .. size
  for (let r = 0; r <= size; r++) {
    let runStart: number | null = null
    for (let c = 0; c <= size; c++) {
      const walled =
        c < size &&
        (r === 0 || r === size || hasWall(state, r, c, 'up'))
      if (walled && runStart === null) {
        runStart = c
      } else if (!walled && runStart !== null) {
        const y = BOARD_PAD + r * CELL_UNIT
        const x1 = BOARD_PAD + runStart * CELL_UNIT
        const x2 = BOARD_PAD + c * CELL_UNIT
        parts.push(`M${x1} ${y}H${x2}`)
        runStart = null
      }
    }
  }

  // Vertical lines x = 0 .. size
  for (let c = 0; c <= size; c++) {
    let runStart: number | null = null
    for (let r = 0; r <= size; r++) {
      const walled =
        r < size &&
        (c === 0 || c === size || hasWall(state, r, c, 'left'))
      if (walled && runStart === null) {
        runStart = r
      } else if (!walled && runStart !== null) {
        const x = BOARD_PAD + c * CELL_UNIT
        const y1 = BOARD_PAD + runStart * CELL_UNIT
        const y2 = BOARD_PAD + r * CELL_UNIT
        parts.push(`M${x} ${y1}V${y2}`)
        runStart = null
      }
    }
  }

  return parts.join(' ')
}

/** Converts a list of positions into an SVG polyline points string. */
export function pathToSvgPoints(path: readonly Pos[]): string {
  return path
    .map((p) => {
      const { x, y } = cellCenter(p.row, p.col)
      return `${x},${y}`
    })
    .join(' ')
}

/** Computes initial or updated revealed-cell bitset for Lantern Fog mode. */
export function revealAroundPlayer(
  prev: readonly boolean[] | null,
  size: number,
  player: Pos,
  radius: number,
): boolean[] {
  const next = prev && prev.length === size * size ? prev.slice() : new Array<boolean>(size * size).fill(false)
  const r2 = radius * radius
  for (let r = 0; r < size; r++) {
    const dr = r - player.row
    for (let c = 0; c < size; c++) {
      const dc = c - player.col
      if (dr * dr + dc * dc <= r2) {
        next[idx(size, r, c)] = true
      }
    }
  }
  return next
}

export type CellFogStatus = 'lit' | 'seen' | 'hidden'

export function cellFogStatus(
  row: number,
  col: number,
  player: Pos,
  size: number,
  revealed: readonly boolean[],
  radius: number,
): CellFogStatus {
  const dr = row - player.row
  const dc = col - player.col
  if (dr * dr + dc * dc <= radius * radius) return 'lit'
  if (revealed[idx(size, row, col)]) return 'seen'
  return 'hidden'
}

export interface SolveRating {
  stars: 1 | 2 | 3
  label: string
  isOptimal: boolean
  extraMoves: number
}

export function rateSolve(moves: number, par: number): SolveRating {
  const safePar = Math.max(1, par)
  const extraMoves = Math.max(0, moves - safePar)
  if (moves <= safePar) {
    return { stars: 3, label: 'Optimal Route!', isOptimal: true, extraMoves: 0 }
  }
  if (moves <= Math.ceil(safePar * 1.12)) {
    return { stars: 3, label: 'Master Explorer', isOptimal: false, extraMoves }
  }
  if (moves <= Math.ceil(safePar * 1.45)) {
    return { stars: 2, label: 'Swift Finish', isOptimal: false, extraMoves }
  }
  return { stars: 1, label: 'Garden Cleared', isOptimal: false, extraMoves }
}

/** Maps a pointer client coordinate inside the SVG bounding rect to a maze grid cell. */
export function clientPointToCell(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  size: number,
): Pos | null {
  if (rect.width <= 0 || rect.height <= 0) return null
  const vb = boardViewBoxSize(size)
  const svgX = ((clientX - rect.left) / rect.width) * vb
  const svgY = ((clientY - rect.top) / rect.height) * vb
  const col = Math.floor((svgX - BOARD_PAD) / CELL_UNIT)
  const row = Math.floor((svgY - BOARD_PAD) / CELL_UNIT)
  if (row < 0 || row >= size || col < 0 || col >= size) return null
  return { row, col }
}
