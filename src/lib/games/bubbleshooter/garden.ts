/**
 * Garden Dewdrop Bubble Shooter — Single Source of Truth (SSOT)
 *
 * - Warm orchard paper-board & deep twilight conservatory palette (WCAG 2.1 + Machado N/P/D/T verified)
 * - 5-color CVD-safe dewdrop bubbles with distinct high-contrast internal geometric symbols (>= 4.8:1 across N/P/D/T)
 * - 11-row hex grid with parity-preserving ceiling descent, separated danger line (70px above shooter), and 6-row strategic play space
 * - Full-length multi-bounce wall-rebound raycast + exact hex landing ghost snap preview
 * - Miss-counter ceiling descent gauge, chain combo multipliers (x1..x4), 2x avalanche drop bonus, bubble swap, clear bonus
 * - Pure Canvas 2D renderer (greenhouse wood/brass walls, rotating turret, pop rings, tumbling drops, opaque-pill score popups)
 *
 * Note: Core `engine.ts` exports remain 100% untouched for `engine.test.ts` and `measure:check` compatibility.
 */

import { DROP_SCORE, MIN_MATCH, NUM_COLORS, POP_SCORE, type Cell, type ColoredCell, type Rng } from './engine'

export { DROP_SCORE, MIN_MATCH, NUM_COLORS, POP_SCORE }
export type { Cell, ColoredCell, Rng }

/** Post-match overlay shield duration (ms) to block accidental tap-through restarts. */
export const OVERLAY_SHIELD_MS = 400

/** Compat-click guard window (ms) after board pointer interactions. */
export const POINTER_COMPAT_CLICK_MS = 500

/** Logical board dimensions (480 × 524, slightly taller than square for 11-row depth + turret bay). */
export const GARDEN_FIELD_W = 480
export const GARDEN_FIELD_H = 524

/** Left/right greenhouse cedar bounce wall inset and top trellis beam height. */
export const WALL_INSET = 18
export const TOP_RAIL_H = 14
export const PLAYFIELD_LEFT = WALL_INSET
export const PLAYFIELD_RIGHT = GARDEN_FIELD_W - WALL_INSET // 462
export const PLAYFIELD_W = PLAYFIELD_RIGHT - PLAYFIELD_LEFT // 444

/** 10-column even / 9-column odd hex grid inside the greenhouse rails. */
export const GARDEN_COLS = 10
export const GARDEN_BUBBLE_D = PLAYFIELD_W / GARDEN_COLS // 44.4
export const GARDEN_BUBBLE_R = GARDEN_BUBBLE_D / 2 // 22.2
export const GARDEN_ROW_H = GARDEN_BUBBLE_D * (Math.sqrt(3) / 2) // ≈ 38.4515
export const GARDEN_TOP_Y = TOP_RAIL_H + GARDEN_BUBBLE_R // 36.2

/** 11 rows total (0..10): 4 starting filled rows + 6 open strategic rows + row 10 death boundary. */
export const GARDEN_MAX_ROWS = 11
export const GARDEN_DEATH_ROW = 10
export const GARDEN_FILL_ROWS = 4
export const DANGER_WARN_ROW = GARDEN_DEATH_ROW - 2 // row 8 (within 2 rows of danger)

/**
 * Danger line sits cleanly below row 9 (bottom edge ≈ 404.5) and well above the shooter turret (y = 476).
 * Separation = 70 logical px (~46px CSS even at 360px viewport width — zero shooter overlap!).
 */
export const DANGER_LINE_Y = 406
export const GARDEN_SHOOTER = { x: GARDEN_FIELD_W / 2, y: 476 } as const

/** Aim constraints: ±78° from straight up so shots always climb cleanly; dragging below shooter cancels aim. */
export const MAX_AIM_ANGLE = (78 * Math.PI) / 180
export const AIM_CANCEL_Y = GARDEN_SHOOTER.y + 18 // 494
export const KEY_AIM_STEP = (3.5 * Math.PI) / 180

/** Commercial puzzle mechanics: miss-counter ceiling descent, chain combo multiplier, clear bonus. */
export const MISSES_PER_DROP = 6
export const MAX_COMBO_MULT = 4
export const CLEAR_BONUS = 500
export const SHOT_STEP_PX = 2
export const SHOT_SPEED_STEPS = 10 // ~20px per 60fps frame

export type DewdropSymbol = 'heart' | 'star' | 'leaf' | 'drop' | 'diamond'

export interface DewdropSpec {
  id: number
  name: string
  shortName: string
  symbol: DewdropSymbol
  fill: string
  fillLight: string
  fillDark: string
  rim: string
  symbolInk: string
  guideColor: string
  particleColor: string
}

/**
 * 5-Color Garden Dewdrop Palette — every symbol/fill pair (including radial gradient fillLight
 * and worst-case symbol bbox pixels) verified >= 4.57:1 across Normal, Protanopia, Deuteranopia,
 * and Tritanopia (Machado 2009 severity=1.0).
 */
export const DEWDROP_PALETTE: readonly DewdropSpec[] = [
  {
    id: 0,
    name: 'Berry Crimson',
    shortName: 'Berry',
    symbol: 'heart',
    fill: '#b41a33',
    fillLight: '#c42840',
    fillDark: '#780d1f',
    rim: '#ffe4e8',
    symbolInk: '#ffffff',
    guideColor: '#ff99a8',
    particleColor: '#ff7a8f',
  },
  {
    id: 1,
    name: 'Sunflower Gold',
    shortName: 'Gold',
    symbol: 'star',
    fill: '#f2b722',
    fillLight: '#ffe078',
    fillDark: '#c88d0e',
    rim: '#fff8d6',
    symbolInk: '#231404',
    guideColor: '#fff0a8',
    particleColor: '#ffd859',
  },
  {
    id: 2,
    name: 'Sage Emerald',
    shortName: 'Sage',
    symbol: 'leaf',
    fill: '#0e6e48',
    fillLight: '#168058',
    fillDark: '#07422a',
    rim: '#dff7ec',
    symbolInk: '#ffffff',
    guideColor: '#7ee8bc',
    particleColor: '#56d9a2',
  },
  {
    id: 3,
    name: 'Cobalt Dew',
    shortName: 'Cobalt',
    symbol: 'drop',
    fill: '#1856b5',
    fillLight: '#2468cc',
    fillDark: '#0c316e',
    rim: '#e3f0ff',
    symbolInk: '#ffffff',
    guideColor: '#94c7ff',
    particleColor: '#74b5ff',
  },
  {
    id: 4,
    name: 'Plum Violet',
    shortName: 'Plum',
    symbol: 'diamond',
    fill: '#7b34bd',
    fillLight: '#924ad6',
    fillDark: '#4a1b78',
    rim: '#f2e6ff',
    symbolInk: '#ffffff',
    guideColor: '#d9b5ff',
    particleColor: '#c796ff',
  },
] as const

/**
 * Garden Paper Board & Twilight Conservatory UI color tokens (WCAG 2.1 + Machado CVD verified).
 * Zero hardcoded hex/rgba in GameBubbleShooter.tsx — all styles pull from this SSOT.
 */
export const BUBBLE_COLORS = {
  /** Paper board & warm cedar frame */
  paperBg: '#fffaf0',
  boardFrameBg: '#dfc59c',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',
  panelBg: '#fbf3e2',
  panelBorder: '#5b3a1e',
  panelRule: '#d8c096',
  statBoxBg: '#fffdf7',
  statBoxBorder: '#c9ad80',

  /** Ink & 44px 1-row HUD pills */
  inkDeep: '#3a2410',
  inkSoft: '#5e3b1c',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',
  dangerPillBg: '#fde8e4',
  dangerPillBorder: '#9e1c1c',
  dangerPillInk: '#7d1814',

  /** Buttons & focus rings */
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnActiveBg: '#0f5c52',
  btnActiveBorder: '#083831',
  btnActiveInk: '#fffdf7',
  btnDisabledBg: '#efe5d2',
  btnDisabledBorder: '#b69d78',
  btnDisabledInk: '#6d4c2c',
  primaryBtnBg: '#a83b18',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#66210c',
  tealBtnBg: '#0f5c52',
  focusRing: '#0c544b',
  focusRingLight: '#fff5d6',
  focusRingDark: '#102320',

  /** Modals, badges & cozy overlays */
  modalBg: '#fff3dc',
  modalBorder: '#5b3a1e',
  modalShadow: '#3a2410',
  overlayBackdrop: 'rgba(20, 18, 42, 0.72)',
  overlayGoalInk: '#7c3d12',
  newBestBg: '#ffd966',
  newBestBorder: '#6b4423',
  newBestInk: '#3a2410',
  warnPillBg: '#fef0c7',
  warnPillBorder: '#9a5a08',
  warnPillInk: '#5c3100',
  lightOrbFilled: '#9a5a08',
  lightOrbWarn: '#b45309',
  lightOrbDanger: '#9e1c1c',
  lightOrbEmptyBg: '#f3e7cf',
  lightOrbEmptyStroke: '#7c5b36',

  /** Canvas twilight conservatory backdrop & greenhouse architecture */
  canvasBgTop: '#0d1e1b',
  canvasBgMid: '#122623',
  canvasBgBot: '#132724',
  glassSkylight: 'rgba(154, 224, 198, 0.075)',
  glassVignette: 'rgba(4, 12, 10, 0.36)',
  dangerVignette: 'rgba(196, 36, 32, 0.28)',
  dangerVignetteEdge: 'rgba(220, 48, 42, 0.42)',
  wallWoodOuter: '#4a2e16',
  wallWoodMid: '#6b4423',
  wallWoodHighlight: '#8f6036',
  wallBrassTrim: '#d8b26e',
  wallBrassDark: '#8a6830',
  ceilingWarnGlow: '#f2b722',
  ceilingRivet: '#e8cfa0',

  /** Danger line, aim trajectory, bounce markers & shooter turret */
  dangerSafeLine: 'rgba(255, 184, 170, 0.68)',
  dangerHotLine: '#ff8a7a',
  dangerBadgeBg: '#9e1c1c',
  dangerBadgeBorder: '#ffd4cc',
  dangerBadgeInk: '#fffaf0',
  aimHalo: 'rgba(13, 30, 27, 0.82)',
  aimNeutral: '#fff5d6',
  ghostFill: 'rgba(255, 245, 214, 0.16)',
  ghostRing: '#fff5d6',
  bounceSpark: '#ffd966',
  turretBase: '#3f2814',
  turretWood: '#7a512b',
  turretBrass: '#d8b26e',
  turretBrassHighlight: '#f7e1a8',
  turretShadow: '#081412',

  /** In-stage shooter bay widgets (Swap Tray) */
  bayBg: '#19312d',
  bayBorder: '#e8cfa0',
  bayInk: '#fffdf7',
  baySubInk: '#d2e6df',
  bayDisabledBg: '#162a26',
  bayDisabledBorder: '#5c7b73',
  bayDisabledInk: '#adc4bd',
  missOrbFilled: '#ffd966',
  missOrbWarn: '#ff8a7a',
  missOrbEmptyStroke: '#b8cfc9',
  missOrbEmptyFill: '#0e1f1c',

  /** Floating canvas popups (opaque high-contrast pills) */
  popupBg: '#1c1208',
  popupBorder: '#e8cfa0',
  popupText: '#fffaf0',
  popupGold: '#ffd966',
} as const

export type BubbleUiPhase = 'ready' | 'playing' | 'paused' | 'won' | 'over'

export interface GardenShotEvents {
  landed: ColoredCell | null
  popped: ColoredCell[]
  dropped: ColoredCell[]
  comboMult: number
  pointsEarned: number
  clearBonus: number
  ceilingDropped: boolean
}

export interface GardenBubbleState {
  grid: (number | null)[][]
  /** 0 = even rows have 10 cols; 1 = even rows have 9 cols. Flips on each ceiling drop so existing rows keep exact X! */
  rowOffsetParity: 0 | 1
  current: number
  next: number
  score: number
  combo: number
  bestCombo: number
  poppedTotal: number
  droppedTotal: number
  shotsFired: number
  missesLeft: number
  ceilingDrops: number
  over: boolean
  cleared: boolean
  events: GardenShotEvents
}

export interface TraceResult {
  path: { x: number; y: number }[]
  bounces: { x: number; y: number }[]
  cell: Cell | null
  clampedAngle: number
}

export interface PopRing {
  x: number
  y: number
  color: string
  life: number // 1 -> 0
}

export interface DewParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number // 1 -> 0
}

export interface FallingBubble {
  x: number
  y: number
  vx: number
  vy: number
  color: number
  life: number // 1 -> 0
}

export interface CanvasScorePopup {
  x: number
  y: number
  vy: number
  text: string
  subtext?: string
  gold: boolean
  life: number // 1 -> 0
}

export interface ActiveShot {
  path: { x: number; y: number }[]
  color: number
  index: number
  angle: number
  trail: { x: number; y: number }[]
}

export interface BoardRenderContext {
  aimAngle: number
  aimCancelled: boolean
  trace: TraceResult | null
  activeShot: ActiveShot | null
  popRings: readonly PopRing[]
  particles: readonly DewParticle[]
  falling: readonly FallingBubble[]
  popups: readonly CanvasScorePopup[]
  recoil: number // 0..1
  shakeX: number
  shakeY: number
  reducedMotion: boolean
  paused: boolean
}

const NO_EVENTS: GardenShotEvents = {
  landed: null,
  popped: [],
  dropped: [],
  comboMult: 1,
  pointsEarned: 0,
  clearBonus: 0,
  ceilingDropped: false,
}

const ALL_COLORS = Array.from({ length: NUM_COLORS }, (_, i) => i)

// ---------- Parity-Aware Hex Grid Geometry ----------

export function isRowWide(row: number, rowOffsetParity: 0 | 1): boolean {
  return (row + rowOffsetParity) % 2 === 0
}

export function gardenColsInRow(row: number, rowOffsetParity: 0 | 1): number {
  return isRowWide(row, rowOffsetParity) ? GARDEN_COLS : GARDEN_COLS - 1
}

export function gardenCellX(row: number, col: number, rowOffsetParity: 0 | 1): number {
  const offset = isRowWide(row, rowOffsetParity) ? 0 : GARDEN_BUBBLE_R
  return PLAYFIELD_LEFT + GARDEN_BUBBLE_R + col * GARDEN_BUBBLE_D + offset
}

export function gardenCellY(row: number): number {
  return GARDEN_TOP_Y + row * GARDEN_ROW_H
}

export function gardenCellCenter(row: number, col: number, rowOffsetParity: 0 | 1): { x: number; y: number } {
  return { x: gardenCellX(row, col, rowOffsetParity), y: gardenCellY(row) }
}

function inGardenBounds(row: number, col: number, rowOffsetParity: 0 | 1): boolean {
  return row >= 0 && row < GARDEN_MAX_ROWS && col >= 0 && col < gardenColsInRow(row, rowOffsetParity)
}

export function gardenNeighbors(row: number, col: number, rowOffsetParity: 0 | 1): Cell[] {
  const wide = isRowWide(row, rowOffsetParity)
  const raw: [number, number][] = wide
    ? [
        [row, col - 1],
        [row, col + 1],
        [row - 1, col - 1],
        [row - 1, col],
        [row + 1, col - 1],
        [row + 1, col],
      ]
    : [
        [row, col - 1],
        [row, col + 1],
        [row - 1, col],
        [row - 1, col + 1],
        [row + 1, col],
        [row + 1, col + 1],
      ]
  const out: Cell[] = []
  for (const [r, c] of raw) {
    if (inGardenBounds(r, c, rowOffsetParity)) out.push({ row: r, col: c })
  }
  return out
}

export function emptyGardenGrid(rowOffsetParity: 0 | 1 = 0): (number | null)[][] {
  const g: (number | null)[][] = []
  for (let r = 0; r < GARDEN_MAX_ROWS; r++) {
    g.push(new Array<number | null>(gardenColsInRow(r, rowOffsetParity)).fill(null))
  }
  return g
}

function cloneGrid(grid: (number | null)[][]): (number | null)[][] {
  return grid.map((row) => row.slice())
}

export function remainingBubbles(state: Pick<GardenBubbleState, 'grid'>): number {
  let n = 0
  for (const row of state.grid) {
    for (const c of row) if (c !== null) n++
  }
  return n
}

export function lowestOccupiedRow(state: Pick<GardenBubbleState, 'grid'>): number {
  for (let r = state.grid.length - 1; r >= 0; r--) {
    for (const c of state.grid[r]) {
      if (c !== null) return r
    }
  }
  return -1
}

export function isDangerActive(state: Pick<GardenBubbleState, 'grid' | 'over' | 'cleared'>): boolean {
  if (state.over || state.cleared) return false
  return lowestOccupiedRow(state) >= DANGER_WARN_ROW
}

function isGridEmpty(grid: (number | null)[][]): boolean {
  for (const row of grid) {
    for (const c of row) if (c !== null) return false
  }
  return true
}

function gridHasDeath(grid: (number | null)[][]): boolean {
  for (let r = GARDEN_DEATH_ROW; r < grid.length; r++) {
    for (const c of grid[r]) if (c !== null) return true
  }
  return false
}

function colorsPresent(grid: (number | null)[][]): number[] {
  const set = new Set<number>()
  for (const row of grid) {
    for (const c of row) if (c !== null) set.add(c)
  }
  return [...set].sort((a, b) => a - b)
}

function pickColor(rng: Rng, pool: number[]): number {
  const arr = pool.length ? pool : ALL_COLORS
  const idx = Math.floor(rng() * arr.length)
  return arr[Math.min(arr.length - 1, Math.max(0, idx))]
}

// ---------- Cluster Matching & Disconnected Drop Detection ----------

const cellKey = (r: number, c: number) => r * 100 + c

export function gardenSameColorCluster(
  grid: (number | null)[][],
  row: number,
  col: number,
  rowOffsetParity: 0 | 1,
): Cell[] {
  const color = grid[row]?.[col] ?? null
  if (color === null) return []
  const seen = new Set<number>()
  const stack: Cell[] = [{ row, col }]
  const out: Cell[] = []
  while (stack.length) {
    const cur = stack.pop() as Cell
    const k = cellKey(cur.row, cur.col)
    if (seen.has(k)) continue
    seen.add(k)
    if (grid[cur.row][cur.col] !== color) continue
    out.push(cur)
    for (const n of gardenNeighbors(cur.row, cur.col, rowOffsetParity)) {
      if (!seen.has(cellKey(n.row, n.col)) && grid[n.row][n.col] === color) stack.push(n)
    }
  }
  return out
}

function findGardenFloating(grid: (number | null)[][], rowOffsetParity: 0 | 1): Cell[] {
  const connected = new Set<number>()
  const stack: Cell[] = []
  const topCols = gardenColsInRow(0, rowOffsetParity)
  for (let c = 0; c < topCols; c++) {
    if (grid[0][c] !== null) stack.push({ row: 0, col: c })
  }
  while (stack.length) {
    const cur = stack.pop() as Cell
    const k = cellKey(cur.row, cur.col)
    if (connected.has(k)) continue
    connected.add(k)
    for (const n of gardenNeighbors(cur.row, cur.col, rowOffsetParity)) {
      if (grid[n.row][n.col] !== null && !connected.has(cellKey(n.row, n.col))) {
        stack.push(n)
      }
    }
  }
  const floating: Cell[] = []
  for (let r = 0; r < GARDEN_MAX_ROWS; r++) {
    const cols = gardenColsInRow(r, rowOffsetParity)
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== null && !connected.has(cellKey(r, c))) {
        floating.push({ row: r, col: c })
      }
    }
  }
  return floating
}

// ---------- Aiming, Wall-Bounce Raycast & Snap ----------

export function clampAimAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0
  return angle < -MAX_AIM_ANGLE ? -MAX_AIM_ANGLE : angle > MAX_AIM_ANGLE ? MAX_AIM_ANGLE : angle
}

/**
 * Computes aim angle from logical board coordinates.
 * Dragging significantly below the shooter turret enters `cancelled: true` so mobile users
 * can pull down to cancel without misfiring wildly to ±78°.
 */
export function aimAngleFromPoint(x: number, y: number): { angle: number; cancelled: boolean } {
  if (y > AIM_CANCEL_Y) {
    return { angle: 0, cancelled: true }
  }
  const dx = x - GARDEN_SHOOTER.x
  const dy = Math.min(-14, y - GARDEN_SHOOTER.y)
  return { angle: clampAimAngle(Math.atan2(dx, -dy)), cancelled: false }
}

function hitsGardenBubble(grid: (number | null)[][], rowOffsetParity: 0 | 1, x: number, y: number): boolean {
  // Slightly tighter collision radius (0.94 * D) lets skilled players thread tight gaps smoothly
  const hitR = GARDEN_BUBBLE_D * 0.94
  const hitR2 = hitR * hitR
  for (let r = 0; r < GARDEN_MAX_ROWS; r++) {
    const cy = gardenCellY(r)
    if (Math.abs(y - cy) > hitR) continue
    const cols = gardenColsInRow(r, rowOffsetParity)
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === null) continue
      const dx = x - gardenCellX(r, c, rowOffsetParity)
      const dy = y - cy
      if (dx * dx + dy * dy < hitR2) return true
    }
  }
  return false
}

function nearestAttachableCell(grid: (number | null)[][], rowOffsetParity: 0 | 1, x: number, y: number): Cell | null {
  let best: Cell | null = null
  let bestD = Infinity
  for (let r = 0; r < GARDEN_MAX_ROWS; r++) {
    const cols = gardenColsInRow(r, rowOffsetParity)
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== null) continue
      const attachable =
        r === 0 || gardenNeighbors(r, c, rowOffsetParity).some((n) => grid[n.row][n.col] !== null)
      if (!attachable) continue
      const dx = gardenCellX(r, c, rowOffsetParity) - x
      const dy = gardenCellY(r) - y
      const d = dx * dx + dy * dy
      if (d < bestD) {
        bestD = d
        best = { row: r, col: c }
      }
    }
  }
  return best
}

/**
 * Full-length wall-bounce raycast from the shooter to impact + exact landing hex cell.
 * Pure & deterministic — powers both live bank-shot aiming and projectile flight.
 */
export function traceGardenShot(
  state: Pick<GardenBubbleState, 'grid' | 'rowOffsetParity'>,
  angle: number,
): TraceResult {
  const clampedAngle = clampAimAngle(angle)
  const minX = PLAYFIELD_LEFT + GARDEN_BUBBLE_R
  const maxX = PLAYFIELD_RIGHT - GARDEN_BUBBLE_R
  let x: number = GARDEN_SHOOTER.x
  let y: number = GARDEN_SHOOTER.y
  let vx = Math.sin(clampedAngle)
  const vy = -Math.cos(clampedAngle)

  const path: { x: number; y: number }[] = [{ x, y }]
  const bounces: { x: number; y: number }[] = []

  for (let iter = 0; iter < 5000; iter++) {
    x += vx * SHOT_STEP_PX
    y += vy * SHOT_STEP_PX

    if (x < minX) {
      x = minX + (minX - x)
      vx = Math.abs(vx)
      bounces.push({ x: minX, y })
    } else if (x > maxX) {
      x = maxX - (x - maxX)
      vx = -Math.abs(vx)
      bounces.push({ x: maxX, y })
    }

    path.push({ x, y })

    if (y <= GARDEN_TOP_Y) {
      y = GARDEN_TOP_Y
      path[path.length - 1] = { x, y }
      break
    }
    if (hitsGardenBubble(state.grid, state.rowOffsetParity, x, y)) {
      break
    }
  }

  const end = path[path.length - 1]
  const cell = nearestAttachableCell(state.grid, state.rowOffsetParity, end.x, end.y)
  return { path, bounces, cell, clampedAngle }
}

// ---------- Game Lifecycle & Transitions ----------

/** Creates a fresh Garden Dewdrop board with friendly clusters for instant combo readability. */
export function createGardenBubbleGame(rng: Rng): GardenBubbleState {
  const rowOffsetParity: 0 | 1 = 0
  const grid = emptyGardenGrid(rowOffsetParity)
  for (let r = 0; r < GARDEN_FILL_ROWS; r++) {
    const cols = gardenColsInRow(r, rowOffsetParity)
    for (let c = 0; c < cols; c++) {
      // Gentle clump bias (32% chance to echo left or upper neighbor) gives satisfying readable clusters
      const left = c > 0 ? grid[r][c - 1] : null
      const up = r > 0 && c < gardenColsInRow(r - 1, rowOffsetParity) ? grid[r - 1][c] : null
      const roll = rng()
      if (left !== null && roll < 0.22) {
        grid[r][c] = left
      } else if (up !== null && roll < 0.34) {
        grid[r][c] = up
      } else {
        grid[r][c] = Math.floor(rng() * NUM_COLORS) % NUM_COLORS
      }
    }
  }
  const pool = colorsPresent(grid)
  const current = pickColor(rng, pool)
  let next = pickColor(rng, pool)
  // Avoid duplicate start pair when multiple colors exist so Swap is immediately meaningful
  if (pool.length > 1 && next === current) {
    next = pool[(pool.indexOf(current) + 1) % pool.length]
  }
  return {
    grid,
    rowOffsetParity,
    current,
    next,
    score: 0,
    combo: 0,
    bestCombo: 0,
    poppedTotal: 0,
    droppedTotal: 0,
    shotsFired: 0,
    missesLeft: MISSES_PER_DROP,
    ceilingDrops: 0,
    over: false,
    cleared: false,
    events: NO_EVENTS,
  }
}

/** Builds a state from a custom grid (for deterministic tests). */
export function gardenStateFromGrid(
  grid: (number | null)[][],
  current: number,
  next: number,
  options?: {
    rowOffsetParity?: 0 | 1
    score?: number
    combo?: number
    missesLeft?: number
    shotsFired?: number
  },
): GardenBubbleState {
  const rowOffsetParity = options?.rowOffsetParity ?? 0
  const cleared = isGridEmpty(grid)
  const over = !cleared && gridHasDeath(grid)
  return {
    grid: cloneGrid(grid),
    rowOffsetParity,
    current,
    next,
    score: options?.score ?? 0,
    combo: options?.combo ?? 0,
    bestCombo: options?.combo ?? 0,
    poppedTotal: 0,
    droppedTotal: 0,
    shotsFired: options?.shotsFired ?? 0,
    missesLeft: options?.missesLeft ?? MISSES_PER_DROP,
    ceilingDrops: 0,
    over,
    cleared,
    events: NO_EVENTS,
  }
}

/** Swaps current and next bubble colors when the game is active. */
export function swapGardenBubbles(state: GardenBubbleState): GardenBubbleState {
  if (state.over || state.cleared || state.current === state.next) return state
  return {
    ...state,
    current: state.next,
    next: state.current,
    events: NO_EVENTS,
  }
}

/** Pushes a new row at the top while flipping rowOffsetParity so every existing bubble keeps its exact X coordinate. */
function pushCeilingRow(
  grid: (number | null)[][],
  rowOffsetParity: 0 | 1,
  rng: Rng,
): { grid: (number | null)[][]; rowOffsetParity: 0 | 1; overflowed: boolean } {
  // Check if the bottommost row (GARDEN_MAX_ROWS - 1) already had anything before shifting
  const overflowed = grid[GARDEN_MAX_ROWS - 1].some((c) => c !== null)
  const nextParity = (rowOffsetParity ^ 1) as 0 | 1
  const nextGrid = emptyGardenGrid(nextParity)

  // Generate fresh top row using colors still in play (or full palette if sparse)
  const present = colorsPresent(grid)
  const pool = present.length >= 2 ? present : ALL_COLORS
  const topCols = gardenColsInRow(0, nextParity)
  for (let c = 0; c < topCols; c++) {
    const left = c > 0 ? nextGrid[0][c - 1] : null
    if (left !== null && rng() < 0.25) {
      nextGrid[0][c] = left
    } else {
      nextGrid[0][c] = pickColor(rng, pool)
    }
  }

  // Shift every prior row r -> r + 1 (exact same column count because parity flipped!)
  for (let r = 0; r < GARDEN_MAX_ROWS - 1; r++) {
    const srcRow = grid[r]
    const dstRow = nextGrid[r + 1]
    const len = Math.min(srcRow.length, dstRow.length)
    for (let c = 0; c < len; c++) {
      dstRow[c] = srcRow[c]
    }
  }

  return { grid: nextGrid, rowOffsetParity: nextParity, overflowed }
}

/**
 * Fires the loaded bubble along `angle`:
 * 1. Traces wall-bounce path & attaches to nearest hex cell
 * 2. Pops >= 3 same-color clusters, increments chain combo multiplier (1..4)
 * 3. Drops disconnected clusters for 2x avalanche points
 * 4. On non-matching shot, decrements miss counter; when 0, descends ceiling by 1 parity-preserved row
 * 5. Checks clear (+500 bonus) or death-row crossing, refreshes next/current from active board colors
 */
export function shootGardenBubble(state: GardenBubbleState, angle: number, rng: Rng): GardenBubbleState {
  if (state.over || state.cleared) return state

  let grid = cloneGrid(state.grid)
  let rowOffsetParity: 0 | 1 = state.rowOffsetParity
  const trace = traceGardenShot(state, angle)
  const cell = trace.cell
  const color = state.current

  if (!cell) {
    return {
      ...state,
      over: true,
      events: NO_EVENTS,
    }
  }

  grid[cell.row][cell.col] = color
  const landed: ColoredCell = { row: cell.row, col: cell.col, color }

  let popped: ColoredCell[] = []
  let dropped: ColoredCell[] = []
  let combo = state.combo
  let missesLeft = state.missesLeft
  let ceilingDrops = state.ceilingDrops
  let ceilingDropped = false
  let overflowed = false

  const cluster = gardenSameColorCluster(grid, cell.row, cell.col, rowOffsetParity)
  if (cluster.length >= MIN_MATCH) {
    popped = cluster.map((c) => ({ row: c.row, col: c.col, color }))
    for (const c of cluster) grid[c.row][c.col] = null
    const floating = findGardenFloating(grid, rowOffsetParity)
    dropped = floating.map((c) => ({ row: c.row, col: c.col, color: grid[c.row][c.col] as number }))
    for (const c of floating) grid[c.row][c.col] = null
    combo = state.combo + 1
  } else {
    combo = 0
    missesLeft = state.missesLeft - 1
    if (missesLeft <= 0 && !gridHasDeath(grid)) {
      const pushed = pushCeilingRow(grid, rowOffsetParity, rng)
      grid = pushed.grid
      rowOffsetParity = pushed.rowOffsetParity
      overflowed = pushed.overflowed
      ceilingDropped = true
      ceilingDrops = state.ceilingDrops + 1
      missesLeft = MISSES_PER_DROP
    }
  }

  const comboMult = combo > 0 ? Math.min(MAX_COMBO_MULT, combo) : 1
  const basePoints = popped.length * POP_SCORE * comboMult + dropped.length * DROP_SCORE * comboMult
  const cleared = isGridEmpty(grid)
  const clearBonus = cleared ? CLEAR_BONUS : 0
  const pointsEarned = basePoints + clearBonus
  const score = state.score + pointsEarned
  const bestCombo = Math.max(state.bestCombo, combo)
  const over = !cleared && (overflowed || gridHasDeath(grid))

  const pool = colorsPresent(grid)
  // Keep queued next bubble valid if that color still exists on board; otherwise refresh cleanly
  const current = pool.length === 0 || pool.includes(state.next) ? state.next : pickColor(rng, pool)
  const next = pickColor(rng, pool)

  return {
    grid,
    rowOffsetParity,
    current,
    next,
    score,
    combo,
    bestCombo,
    poppedTotal: state.poppedTotal + popped.length,
    droppedTotal: state.droppedTotal + dropped.length,
    shotsFired: state.shotsFired + 1,
    missesLeft,
    ceilingDrops,
    over,
    cleared,
    events: {
      landed,
      popped,
      dropped,
      comboMult,
      pointsEarned,
      clearBonus,
      ceilingDropped,
    },
  }
}

export function statusHintCopy(
  phase: BubbleUiPhase,
  aimCancelled: boolean,
): { mobile: string; desktop: string } {
  if (phase === 'won') {
    const endCopy = 'Greenhouse cleared — play again or view board.'
    return {
      mobile: endCopy,
      desktop: endCopy,
    }
  }
  if (phase === 'over') {
    const endCopy = 'Danger line crossed — try again or view board.'
    return {
      mobile: endCopy,
      desktop: endCopy,
    }
  }
  if (phase === 'paused') {
    return {
      mobile: 'Game paused. Tap Resume to continue.',
      desktop: 'Game paused. Press P, Esc, or Resume to continue.',
    }
  }
  if (aimCancelled) {
    return {
      mobile: 'Shot cancelled — lift finger or drag upward to aim.',
      desktop: 'Shot cancelled — move cursor above the turret to aim.',
    }
  }
  return {
    mobile: 'Drag to aim bank shots · lift to fire · drag down to cancel.',
    desktop: 'Aim & click (or ←/→ + Space) · S swaps · bank off wood rails.',
  }
}

/**
 * Builds the visual aim polyline so the final leg enters the exact landing ghost center
 * `(snapX, snapY)` without rim offset on vertical or angled hex rows.
 */
export function buildAlignedAimGuide(
  trace: TraceResult,
  rowOffsetParity: 0 | 1,
): { x: number; y: number }[] {
  if (!trace.path.length) return []
  const start = trace.path[0]
  if (!trace.cell) {
    return [start, ...trace.bounces, trace.path[trace.path.length - 1]]
  }
  const snap = gardenCellCenter(trace.cell.row, trace.cell.col, rowOffsetParity)
  return [start, ...trace.bounces, snap]
}

// ---------- Canvas 2D Dewdrop & Greenhouse Renderer ----------

export function drawDewdropSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: DewdropSymbol,
  x: number,
  y: number,
  r: number,
  ink: string,
): void {
  const s = r * 0.48
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = ink
  ctx.beginPath()

  if (symbol === 'heart') {
    ctx.moveTo(0, s * 0.85)
    ctx.bezierCurveTo(-s * 1.15, s * 0.15, -s * 1.1, -s * 0.85, -s * 0.45, -s * 0.85)
    ctx.bezierCurveTo(-s * 0.12, -s * 0.85, 0, -s * 0.48, 0, -s * 0.35)
    ctx.bezierCurveTo(0, -s * 0.48, s * 0.12, -s * 0.85, s * 0.45, -s * 0.85)
    ctx.bezierCurveTo(s * 1.1, -s * 0.85, s * 1.15, s * 0.15, 0, s * 0.85)
    ctx.closePath()
    ctx.fill()
  } else if (symbol === 'star') {
    const spikes = 5
    const outer = s * 1.02
    const inner = s * 0.45
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? outer : inner
      const a = -Math.PI / 2 + (i * Math.PI) / spikes
      const px = Math.cos(a) * rad
      const py = Math.sin(a) * rad
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
  } else if (symbol === 'leaf') {
    // Three-leaf botanical clover (trefoil + stem) — distinct from digit "0", heart, drop, star, and diamond at 390px
    const lobeR = s * 0.43
    ctx.arc(0, -s * 0.46, lobeR, 0, Math.PI * 2)
    ctx.moveTo(-s * 0.48 + lobeR, s * 0.14)
    ctx.arc(-s * 0.48, s * 0.14, lobeR, 0, Math.PI * 2)
    ctx.moveTo(s * 0.48 + lobeR, s * 0.14)
    ctx.arc(s * 0.48, s * 0.14, lobeR, 0, Math.PI * 2)
    ctx.fill()
    // Solid center join + curved botanical stem
    ctx.beginPath()
    ctx.arc(0, -s * 0.02, s * 0.24, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(1.7, r * 0.115)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(0, s * 0.14)
    ctx.bezierCurveTo(0, s * 0.56, s * 0.14, s * 0.78, s * 0.28, s * 0.92)
    ctx.stroke()
  } else if (symbol === 'drop') {
    ctx.moveTo(0, -s * 1.02)
    ctx.bezierCurveTo(s * 0.78, -s * 0.15, s * 0.92, s * 0.78, 0, s * 0.94)
    ctx.bezierCurveTo(-s * 0.92, s * 0.78, -s * 0.78, -s * 0.15, 0, -s * 1.02)
    ctx.closePath()
    ctx.fill()
  } else {
    // diamond
    ctx.moveTo(0, -s * 1.02)
    ctx.lineTo(s * 0.88, 0)
    ctx.lineTo(0, s * 1.02)
    ctx.lineTo(-s * 0.88, 0)
    ctx.closePath()
    ctx.fill()
  }

  ctx.restore()
}

export function drawDewdropBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorIndex: number,
  radius: number = GARDEN_BUBBLE_R,
  alpha = 1,
): void {
  const spec = DEWDROP_PALETTE[((colorIndex % NUM_COLORS) + NUM_COLORS) % NUM_COLORS]
  const r = Math.max(4, radius - 1.2)

  ctx.save()
  ctx.globalAlpha = alpha

  // 1. Solid dewdrop sphere with rich depth shading (focal highlight kept on outer upper-left shoulder
  //    so every pixel across the centered symbol bounding box maintains >= 4.57:1 across N/P/D/T!)
  const grad = ctx.createRadialGradient(x - r * 0.46, y - r * 0.48, r * 0.08, x, y, r)
  grad.addColorStop(0, spec.fillLight)
  grad.addColorStop(0.45, spec.fill)
  grad.addColorStop(1, spec.fillDark)
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()

  // 2. Curved 3D glass dewdrop shading in outer rim (inner edge >= 0.75r, strictly outside [-0.48r, +0.48r] symbol bbox!)
  //    a) Lower-right internal caustic / refracted glass glow
  ctx.save()
  ctx.globalAlpha = alpha * 0.34
  ctx.strokeStyle = spec.rim
  ctx.lineWidth = Math.max(1.6, r * 0.12)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(x, y, r * 0.81, Math.PI * 0.12, Math.PI * 0.46)
  ctx.stroke()
  ctx.restore()

  //    b) Upper-left curved glass specular crescent + micro glint dot
  ctx.save()
  ctx.globalAlpha = alpha * 0.54
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = Math.max(1.5, r * 0.11)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(x, y, r * 0.81, Math.PI * 1.1, Math.PI * 1.42)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(x - r * 0.42, y - r * 0.68, Math.max(1.1, r * 0.065), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // 3. Crisp luminous inner bevel rim + dark outer contour (guarantees separation on dark backdrop)
  ctx.strokeStyle = spec.rim
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.arc(x, y, r - 0.8, 0, Math.PI * 2)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(8, 20, 18, 0.78)'
  ctx.lineWidth = 1.15
  ctx.beginPath()
  ctx.arc(x, y, r + 0.2, 0, Math.PI * 2)
  ctx.stroke()

  // 4. High-contrast centered CVD geometric symbol (>= 4.57:1 across entire bbox & N/P/D/T)
  drawDewdropSymbol(ctx, spec.symbol, x, y + r * 0.04, r, spec.symbolInk)

  ctx.restore()
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.arcTo(x + w, y, x + w, y + rad, rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad)
  ctx.lineTo(x + rad, y + h)
  ctx.arcTo(x, y + h, x, y + h - rad, rad)
  ctx.lineTo(x, y + rad)
  ctx.arcTo(x, y, x + rad, y, rad)
  ctx.closePath()
}

function drawGreenhouseArchitecture(
  ctx: CanvasRenderingContext2D,
  missesLeft: number,
  ceilingDrops: number,
  danger: boolean,
): void {
  // 1. Deep twilight conservatory backdrop (no orthogonal grid clashing with hex bubble packing)
  const bg = ctx.createLinearGradient(0, 0, 0, GARDEN_FIELD_H)
  bg.addColorStop(0, BUBBLE_COLORS.canvasBgTop)
  bg.addColorStop(0.55, BUBBLE_COLORS.canvasBgMid)
  bg.addColorStop(1, BUBBLE_COLORS.canvasBgBot)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, GARDEN_FIELD_W, GARDEN_FIELD_H)

  // Soft conservatory glass skylight + smooth greenhouse vignette
  const skylight = ctx.createRadialGradient(
    GARDEN_FIELD_W * 0.5,
    TOP_RAIL_H + 56,
    18,
    GARDEN_FIELD_W * 0.5,
    TOP_RAIL_H + 170,
    PLAYFIELD_W * 0.68,
  )
  skylight.addColorStop(0, BUBBLE_COLORS.glassSkylight)
  skylight.addColorStop(1, 'rgba(13, 30, 27, 0)')
  ctx.fillStyle = skylight
  ctx.fillRect(PLAYFIELD_LEFT, TOP_RAIL_H, PLAYFIELD_W, DANGER_LINE_Y - TOP_RAIL_H)

  const vignette = ctx.createRadialGradient(
    GARDEN_FIELD_W * 0.5,
    DANGER_LINE_Y * 0.52,
    PLAYFIELD_W * 0.24,
    GARDEN_FIELD_W * 0.5,
    DANGER_LINE_Y * 0.52,
    PLAYFIELD_W * 0.72,
  )
  vignette.addColorStop(0, 'rgba(4, 12, 10, 0)')
  vignette.addColorStop(1, BUBBLE_COLORS.glassVignette)
  ctx.fillStyle = vignette
  ctx.fillRect(PLAYFIELD_LEFT, TOP_RAIL_H, PLAYFIELD_W, DANGER_LINE_Y - TOP_RAIL_H)

  // Subtle crimson perimeter vignette when bubbles near the danger line
  if (danger) {
    const leftGlow = ctx.createLinearGradient(PLAYFIELD_LEFT, 0, PLAYFIELD_LEFT + 34, 0)
    leftGlow.addColorStop(0, BUBBLE_COLORS.dangerVignette)
    leftGlow.addColorStop(1, 'rgba(196, 36, 32, 0)')
    ctx.fillStyle = leftGlow
    ctx.fillRect(PLAYFIELD_LEFT, TOP_RAIL_H, 34, DANGER_LINE_Y - TOP_RAIL_H)

    const rightGlow = ctx.createLinearGradient(PLAYFIELD_RIGHT, 0, PLAYFIELD_RIGHT - 34, 0)
    rightGlow.addColorStop(0, BUBBLE_COLORS.dangerVignette)
    rightGlow.addColorStop(1, 'rgba(196, 36, 32, 0)')
    ctx.fillStyle = rightGlow
    ctx.fillRect(PLAYFIELD_RIGHT - 34, TOP_RAIL_H, 34, DANGER_LINE_Y - TOP_RAIL_H)

    const bottomGlow = ctx.createLinearGradient(0, DANGER_LINE_Y, 0, DANGER_LINE_Y - 46)
    bottomGlow.addColorStop(0, BUBBLE_COLORS.dangerVignette)
    bottomGlow.addColorStop(1, 'rgba(196, 36, 32, 0)')
    ctx.fillStyle = bottomGlow
    ctx.fillRect(PLAYFIELD_LEFT, DANGER_LINE_Y - 46, PLAYFIELD_W, 46)
  }

  // Subtle shooter bay terrace backdrop below the danger line
  ctx.fillStyle = 'rgba(8, 20, 18, 0.34)'
  ctx.fillRect(PLAYFIELD_LEFT, DANGER_LINE_Y, PLAYFIELD_W, GARDEN_FIELD_H - DANGER_LINE_Y)

  // 2. Left & Right cedar wood bounce rails with crisp brass inner edges
  const drawWall = (x: number, isLeft: boolean) => {
    const grad = ctx.createLinearGradient(x, 0, x + WALL_INSET, 0)
    if (isLeft) {
      grad.addColorStop(0, BUBBLE_COLORS.wallWoodOuter)
      grad.addColorStop(0.55, BUBBLE_COLORS.wallWoodMid)
      grad.addColorStop(1, BUBBLE_COLORS.wallWoodHighlight)
    } else {
      grad.addColorStop(0, BUBBLE_COLORS.wallWoodHighlight)
      grad.addColorStop(0.45, BUBBLE_COLORS.wallWoodMid)
      grad.addColorStop(1, BUBBLE_COLORS.wallWoodOuter)
    }
    ctx.fillStyle = grad
    ctx.fillRect(x, 0, WALL_INSET, GARDEN_FIELD_H)

    // Inner brass bounce trim (clearly marks exact rebound plane!)
    const trimX = isLeft ? PLAYFIELD_LEFT - 2.5 : PLAYFIELD_RIGHT
    ctx.fillStyle = BUBBLE_COLORS.wallBrassTrim
    ctx.fillRect(trimX, TOP_RAIL_H, 2.5, GARDEN_FIELD_H - TOP_RAIL_H)

    // Rivets along wood rails
    ctx.fillStyle = BUBBLE_COLORS.ceilingRivet
    for (let ry = 46; ry < GARDEN_FIELD_H - 20; ry += 84) {
      ctx.beginPath()
      ctx.arc(x + WALL_INSET / 2, ry, 2.1, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  drawWall(0, true)
  drawWall(PLAYFIELD_RIGHT, false)

  // 3. Top greenhouse trellis ceiling beam (highlights gold/amber when 1 miss left before drop!)
  const warnCeiling = missesLeft <= 1
  ctx.fillStyle = BUBBLE_COLORS.wallWoodOuter
  ctx.fillRect(0, 0, GARDEN_FIELD_W, TOP_RAIL_H)
  ctx.fillStyle = warnCeiling ? BUBBLE_COLORS.ceilingWarnGlow : BUBBLE_COLORS.wallBrassTrim
  ctx.fillRect(PLAYFIELD_LEFT, TOP_RAIL_H - 3, PLAYFIELD_W, 3)

  // Brass ceiling bolts
  ctx.fillStyle = BUBBLE_COLORS.ceilingRivet
  for (let bx = PLAYFIELD_LEFT + 28; bx < PLAYFIELD_RIGHT - 10; bx += 64) {
    ctx.beginPath()
    ctx.arc(bx, TOP_RAIL_H / 2 - 1, 2, 0, Math.PI * 2)
    ctx.fill()
  }

  // Subtle drop notch marks if ceiling has descended
  if (ceilingDrops > 0) {
    ctx.fillStyle = BUBBLE_COLORS.wallBrassDark
    ctx.fillRect(PLAYFIELD_LEFT, 0, PLAYFIELD_W, 3)
  }
}

function drawDangerLine(ctx: CanvasRenderingContext2D, hot: boolean): void {
  ctx.save()
  ctx.strokeStyle = hot ? BUBBLE_COLORS.dangerHotLine : BUBBLE_COLORS.dangerSafeLine
  ctx.lineWidth = hot ? 2.6 : 1.8
  ctx.setLineDash(hot ? [9, 6] : [6, 8])
  ctx.beginPath()
  ctx.moveTo(PLAYFIELD_LEFT + 4, DANGER_LINE_Y)
  ctx.lineTo(PLAYFIELD_RIGHT - 4, DANGER_LINE_Y)
  ctx.stroke()
  ctx.setLineDash([])

  if (hot) {
    // High-contrast DANGER pill badge on right edge of line (contrast > 6.6:1 across N/P/D/T)
    const bw = 66
    const bh = 18
    const bx = PLAYFIELD_RIGHT - bw - 8
    const by = DANGER_LINE_Y - bh / 2
    drawRoundedRectPath(ctx, bx, by, bw, bh, 9)
    ctx.fillStyle = BUBBLE_COLORS.dangerBadgeBg
    ctx.fill()
    ctx.strokeStyle = BUBBLE_COLORS.dangerBadgeBorder
    ctx.lineWidth = 1.4
    ctx.stroke()

    ctx.fillStyle = BUBBLE_COLORS.dangerBadgeInk
    ctx.font = '800 10px ui-sans-serif, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('DANGER', bx + bw / 2, by + bh / 2 + 0.5)
  }
  ctx.restore()
}

function drawAimAndGhost(
  ctx: CanvasRenderingContext2D,
  trace: TraceResult,
  colorIndex: number,
  rowOffsetParity: 0 | 1,
): void {
  const spec = DEWDROP_PALETTE[((colorIndex % NUM_COLORS) + NUM_COLORS) % NUM_COLORS]
  const guidePts = buildAlignedAimGuide(trace, rowOffsetParity)
  if (guidePts.length < 2) return

  ctx.save()

  const ghostRadius = GARDEN_BUBBLE_R - 2.4
  // Compute total polyline length so beads enter cleanly along the exact axis to ghost center (snapX, snapY)
  let totalLen = 0
  const segLens: number[] = []
  for (let i = 1; i < guidePts.length; i++) {
    const len = Math.hypot(guidePts[i].x - guidePts[i - 1].x, guidePts[i].y - guidePts[i - 1].y)
    segLens.push(len)
    totalLen += len
  }

  // 1. Subtle center-aligned hairline guiding the eye straight into (snapX, snapY)
  ctx.save()
  ctx.strokeStyle = BUBBLE_COLORS.aimHalo
  ctx.lineWidth = 3.2
  ctx.globalAlpha = 0.45
  ctx.beginPath()
  ctx.moveTo(guidePts[0].x, guidePts[0].y)
  for (let i = 1; i < guidePts.length; i++) ctx.lineTo(guidePts[i].x, guidePts[i].y)
  ctx.stroke()

  ctx.strokeStyle = spec.guideColor
  ctx.lineWidth = 1.4
  ctx.globalAlpha = 0.48
  ctx.setLineDash([4, 6])
  ctx.beginPath()
  ctx.moveTo(guidePts[0].x, guidePts[0].y)
  for (let i = 1; i < guidePts.length; i++) ctx.lineTo(guidePts[i].x, guidePts[i].y)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()

  // 2. Full-length beaded wall-bounce aim line terminating cleanly at the ghost perimeter aligned to center
  const stepDist = 14
  const startDist = 34
  const stopDist = trace.cell ? Math.max(startDist, totalLen - (ghostRadius + 4)) : totalLen
  let travelled = 0
  let nextBead = startDist
  for (let i = 1; i < guidePts.length; i++) {
    const p0 = guidePts[i - 1]
    const p1 = guidePts[i]
    const segLen = segLens[i - 1]
    if (segLen <= 0.001) continue
    while (nextBead <= travelled + segLen && nextBead <= stopDist) {
      const t = (nextBead - travelled) / segLen
      const bx = p0.x + (p1.x - p0.x) * t
      const by = p0.y + (p1.y - p0.y) * t
      // Dark outer halo guarantees >= 5:1 readability over any backdrop
      ctx.fillStyle = BUBBLE_COLORS.aimHalo
      ctx.beginPath()
      ctx.arc(bx, by, 4.3, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = spec.guideColor
      ctx.beginPath()
      ctx.arc(bx, by, 2.8, 0, Math.PI * 2)
      ctx.fill()
      nextBead += stepDist
    }
    travelled += segLen
  }

  // 3. Brass diamond markers at each wall rebound point
  for (const b of trace.bounces) {
    ctx.save()
    ctx.translate(b.x, b.y)
    ctx.fillStyle = BUBBLE_COLORS.aimHalo
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(7, 0)
    ctx.lineTo(0, 7)
    ctx.lineTo(-7, 0)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = BUBBLE_COLORS.bounceSpark
    ctx.beginPath()
    ctx.moveTo(0, -4.5)
    ctx.lineTo(4.5, 0)
    ctx.lineTo(0, 4.5)
    ctx.lineTo(-4.5, 0)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  // 4. Exact hex-snapped Landing Ghost Preview Ring centered at (snapX, snapY)
  if (trace.cell) {
    const { x, y } = gardenCellCenter(trace.cell.row, trace.cell.col, rowOffsetParity)
    const r = ghostRadius

    ctx.fillStyle = BUBBLE_COLORS.ghostFill
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()

    // Outer dark halo ring
    ctx.strokeStyle = BUBBLE_COLORS.aimHalo
    ctx.lineWidth = 4.2
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()

    // Dashed bright color-matched ghost ring
    ctx.strokeStyle = spec.guideColor
    ctx.lineWidth = 2.2
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])

    // Crisp miniature symbol preview centered inside ghost ring
    ctx.globalAlpha = 0.78
    drawDewdropSymbol(ctx, spec.symbol, x, y + 0.5, r * 0.78, BUBBLE_COLORS.ghostRing)
  }

  ctx.restore()
}

function drawShooterTurret(
  ctx: CanvasRenderingContext2D,
  aimAngle: number,
  recoil: number,
  aimCancelled: boolean,
  guideColor: string,
): void {
  const sx = GARDEN_SHOOTER.x
  const sy = GARDEN_SHOOTER.y
  const recoilPx = recoil * 8.5

  ctx.save()

  // Pedestal base shadow
  ctx.fillStyle = BUBBLE_COLORS.turretShadow
  ctx.beginPath()
  ctx.ellipse(sx, sy + 24, 38, 10, 0, 0, Math.PI * 2)
  ctx.fill()

  // Rotating brass & cedar barrel
  ctx.save()
  ctx.translate(sx, sy)
  ctx.rotate(aimCancelled ? 0 : aimAngle)
  ctx.translate(0, recoilPx)

  // Brief luminous muzzle burst arc on launch
  if (recoil > 0.42) {
    const flash = (recoil - 0.42) / 0.58
    ctx.save()
    ctx.globalAlpha = flash * 0.65
    ctx.strokeStyle = guideColor
    ctx.lineWidth = 2.6 * flash + 1
    ctx.beginPath()
    ctx.arc(0, -48, 9 + (1 - flash) * 11, Math.PI * 1.15, Math.PI * 1.85)
    ctx.stroke()
    ctx.restore()
  }

  // Barrel housing
  drawRoundedRectPath(ctx, -13, -44, 26, 36, 7)
  ctx.fillStyle = BUBBLE_COLORS.turretWood
  ctx.fill()
  ctx.strokeStyle = BUBBLE_COLORS.turretBrass
  ctx.lineWidth = 2.2
  ctx.stroke()

  // Brass muzzle collar & aim chevron
  drawRoundedRectPath(ctx, -15, -47, 30, 8, 4)
  ctx.fillStyle = BUBBLE_COLORS.turretBrass
  ctx.fill()
  ctx.fillStyle = BUBBLE_COLORS.turretBrassHighlight
  ctx.fillRect(-10, -45, 20, 2.2)

  // Pointer tip chevron
  ctx.fillStyle = aimCancelled ? BUBBLE_COLORS.missOrbEmptyStroke : BUBBLE_COLORS.aimNeutral
  ctx.beginPath()
  ctx.moveTo(0, -56)
  ctx.lineTo(6, -48)
  ctx.lineTo(-6, -48)
  ctx.closePath()
  ctx.fill()

  ctx.restore()

  // Turret cradle ring
  ctx.fillStyle = BUBBLE_COLORS.turretBase
  ctx.beginPath()
  ctx.arc(sx, sy, GARDEN_BUBBLE_R + 7, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = BUBBLE_COLORS.turretBrass
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(sx, sy, GARDEN_BUBBLE_R + 5.5, 0, Math.PI * 2)
  ctx.stroke()

  ctx.restore()
}

function drawCancelBanner(ctx: CanvasRenderingContext2D): void {
  const bw = 158
  const bh = 22
  const bx = PLAYFIELD_LEFT + 12
  const by = 466
  ctx.save()
  drawRoundedRectPath(ctx, bx, by, bw, bh, 11)
  ctx.fillStyle = BUBBLE_COLORS.popupBg
  ctx.fill()
  ctx.strokeStyle = BUBBLE_COLORS.popupBorder
  ctx.lineWidth = 1.4
  ctx.stroke()

  ctx.fillStyle = BUBBLE_COLORS.popupText
  ctx.font = '800 10px ui-sans-serif, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('RELEASE TO CANCEL', bx + bw / 2, by + bh / 2 + 0.5)
  ctx.restore()
}

function drawScorePopups(ctx: CanvasRenderingContext2D, popups: readonly CanvasScorePopup[]): void {
  for (const p of popups) {
    const alpha = Math.min(1, p.life * 1.6)
    const popScale = 0.88 + Math.min(1, (1 - p.life) * 5.5) * 0.16
    ctx.save()
    ctx.globalAlpha = alpha
    const text = p.subtext ? `${p.text} · ${p.subtext}` : p.text
    ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif'
    const tw = Math.max(58, ctx.measureText(text).width + 20)
    const th = 25
    const px = Math.max(PLAYFIELD_LEFT + tw / 2 + 6, Math.min(PLAYFIELD_RIGHT - tw / 2 - 6, p.x))
    const py = Math.max(TOP_RAIL_H + th / 2 + 6, Math.min(DANGER_LINE_Y - th / 2 - 4, p.y))

    ctx.translate(px, py)
    ctx.scale(popScale, popScale)

    drawRoundedRectPath(ctx, -tw / 2, -th / 2, tw, th, 12.5)
    ctx.fillStyle = BUBBLE_COLORS.popupBg
    ctx.fill()
    ctx.strokeStyle = p.gold ? BUBBLE_COLORS.popupGold : BUBBLE_COLORS.popupBorder
    ctx.lineWidth = 1.8
    ctx.stroke()

    ctx.fillStyle = p.gold ? BUBBLE_COLORS.popupGold : BUBBLE_COLORS.popupText
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 0, 0.5)
    ctx.restore()
  }
}

/** Master Canvas 2D draw call for the Garden Dewdrop Bubble Shooter board. */
export function drawGardenBubbleBoard(
  ctx: CanvasRenderingContext2D,
  state: GardenBubbleState,
  render: BoardRenderContext,
): void {
  ctx.save()
  if (!render.reducedMotion && (render.shakeX !== 0 || render.shakeY !== 0)) {
    ctx.translate(render.shakeX, render.shakeY)
  }

  const danger = isDangerActive(state)

  // 1. Conservatory backdrop, skylight/vignette, cedar bounce walls, top trellis beam
  drawGreenhouseArchitecture(ctx, state.missesLeft, state.ceilingDrops, danger)

  // 2. Danger line (separated 70px above shooter turret)
  drawDangerLine(ctx, danger)

  const active = !state.over && !state.cleared

  // 3. Full-length center-aligned wall-bounce aim line + landing ghost snap preview
  if (active && !render.paused && !render.activeShot && !render.aimCancelled && render.trace) {
    drawAimAndGhost(ctx, render.trace, state.current, state.rowOffsetParity)
  }

  // 4. Grid bubbles
  for (let r = 0; r < GARDEN_MAX_ROWS; r++) {
    const cols = gardenColsInRow(r, state.rowOffsetParity)
    for (let c = 0; c < cols; c++) {
      const color = state.grid[r][c]
      if (color === null) continue
      drawDewdropBubble(ctx, gardenCellX(r, c, state.rowOffsetParity), gardenCellY(r), color, GARDEN_BUBBLE_R)
    }
  }

  // 5. Avalanche falling bubbles & double-layered pop rings / dewdrop particles
  if (!render.reducedMotion) {
    for (const fb of render.falling) {
      drawDewdropBubble(ctx, fb.x, fb.y, fb.color, GARDEN_BUBBLE_R * 0.94, Math.max(0, fb.life))
    }
    for (const ring of render.popRings) {
      const progress = 1 - ring.life
      const rr = GARDEN_BUBBLE_R * (0.65 + progress * 1.25)
      ctx.save()
      ctx.globalAlpha = Math.max(0, ring.life * 0.92)
      ctx.strokeStyle = ring.color
      ctx.lineWidth = 3.4 * ring.life + 1
      ctx.beginPath()
      ctx.arc(ring.x, ring.y, rr, 0, Math.PI * 2)
      ctx.stroke()

      // Inner luminous splash ring
      ctx.globalAlpha = Math.max(0, ring.life * 0.55)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.6 * ring.life + 0.5
      ctx.beginPath()
      ctx.arc(ring.x, ring.y, rr * 0.76, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
    for (const pt of render.particles) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, pt.life)
      ctx.fillStyle = pt.color
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, pt.size * pt.life + 0.85, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  // 6. Cancel-drag indicator in bottom-left bay only when user drags below shooter cancel line
  if (active && render.aimCancelled) {
    drawCancelBanner(ctx)
  }

  // 7. Rotating brass/cedar shooter turret with snappy recoil + launch flash
  const currentSpec = DEWDROP_PALETTE[((state.current % NUM_COLORS) + NUM_COLORS) % NUM_COLORS]
  drawShooterTurret(
    ctx,
    render.aimAngle,
    render.reducedMotion ? 0 : render.recoil,
    render.aimCancelled,
    currentSpec.guideColor,
  )

  // 8. Projectile in flight (with subtle dewdrop trail) or loaded bubble in cradle
  if (render.activeShot) {
    const shot = render.activeShot
    const spec = DEWDROP_PALETTE[((shot.color % NUM_COLORS) + NUM_COLORS) % NUM_COLORS]
    if (!render.reducedMotion) {
      for (let i = 0; i < shot.trail.length; i++) {
        const tp = shot.trail[i]
        const frac = (i + 1) / (shot.trail.length + 1)
        ctx.save()
        ctx.globalAlpha = frac * 0.42
        ctx.fillStyle = spec.guideColor
        ctx.beginPath()
        ctx.arc(tp.x, tp.y, GARDEN_BUBBLE_R * 0.36 * frac, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
    const pos = shot.path[Math.min(shot.index, shot.path.length - 1)]
    drawDewdropBubble(ctx, pos.x, pos.y, shot.color, GARDEN_BUBBLE_R)
  } else if (active) {
    drawDewdropBubble(
      ctx,
      GARDEN_SHOOTER.x,
      GARDEN_SHOOTER.y,
      state.current,
      GARDEN_BUBBLE_R,
      render.aimCancelled ? 0.72 : 1,
    )
  }

  // 9. Opaque-pill floating score / combo / drop popups
  drawScorePopups(ctx, render.popups)

  ctx.restore()
}
