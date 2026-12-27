/**
 * Dewdrop Pop — Pure deterministic Botanical Bubble Shooter engine.
 * Zero browser APIs, zero storage keys, 100% pure TypeScript.
 *
 * Progression:
 *   - 100 Botanical Campaign conservatories: 4 -> 7 colorblind-safe dewdrop emblems,
 *     4 -> 7 starting rows, 6 -> 4 foul-miss pips, 6 distinct conservatory formations.
 *   - 1,000+ Daily UTC boards: date-seeded offset hex-grid boards with zero modulo aliasing.
 */

export type DewdropGlyph = 'sun' | 'leaf' | 'flower' | 'drop' | 'diamond' | 'moon' | 'berries'

export interface DewdropPalette {
  readonly name: string
  readonly hex: string
  readonly hi: string
  readonly deep: string
  readonly rim: string
  readonly glyph: DewdropGlyph
}

export const DEWDROP_PALETTES: readonly DewdropPalette[] = [
  { name: 'Gold', hex: '#d88912', hi: '#fbe07b', deep: '#8a5004', rim: '#fff5cc', glyph: 'sun' },
  { name: 'Fern', hex: '#1e7c4a', hi: '#6ae09e', deep: '#0e4929', rim: '#d9fae6', glyph: 'leaf' },
  { name: 'Camellia', hex: '#c93852', hi: '#ff8da0', deep: '#7a1529', rim: '#ffe0e6', glyph: 'flower' },
  { name: 'Bluebell', hex: '#1c6db2', hi: '#74c4ff', deep: '#0c3e6b', rim: '#dbf0ff', glyph: 'drop' },
  { name: 'Iris', hex: '#7542a8', hi: '#c599f5', deep: '#421d69', rim: '#efe0ff', glyph: 'diamond' },
  { name: 'Lotus', hex: '#0e7f7a', hi: '#63e2db', deep: '#064744', rim: '#d4fbf8', glyph: 'moon' },
  { name: 'Persimmon', hex: '#c34c1c', hi: '#ff9d70', deep: '#752508', rim: '#ffe5d6', glyph: 'berries' },
]

export type DewdropFormationId =
  | 'arch'
  | 'petals'
  | 'honeycomb'
  | 'spiral'
  | 'canopy'
  | 'chandelier'

export interface DewdropFormation {
  readonly id: DewdropFormationId
  readonly label: string
}

export const DEWDROP_FORMATIONS: readonly DewdropFormation[] = [
  { id: 'arch', label: 'Archway' },
  { id: 'petals', label: 'Blossom' },
  { id: 'honeycomb', label: 'Honeycomb' },
  { id: 'spiral', label: 'Vine Spiral' },
  { id: 'canopy', label: 'Dew Canopy' },
  { id: 'chandelier', label: 'Chandelier' },
]

export const EVEN_COLS = 11
export const ODD_COLS = 10
export const DANGER_ROW = 12
export const MAX_ROWS = 13
export const SQRT3 = Math.sqrt(3)
export const BOARD_W_U = EVEN_COLS * 2
export const SHOOTER_X = BOARD_W_U / 2
export const SHOOTER_Y = 1 + (DANGER_ROW + 1.05) * SQRT3
export const MIN_ANGLE = -Math.PI + 0.14
export const MAX_ANGLE = -0.14
export const HIT_DIST = 1.78
export const MAX_CAMPAIGN_LEVEL = 100
export const MAX_UNDO_HISTORY = 10

export type DewdropMode = 'daily' | 'campaign'

export interface DewdropConfig {
  readonly mode: DewdropMode
  readonly level: number
  readonly dayNumber: number
  readonly dayKey: string
  readonly formation: DewdropFormationId
  readonly formationLabel: string
  readonly colorCount: number
  readonly initRows: number
  readonly foulLimit: number
  readonly parShots: number
  readonly seed: number
}

export interface Point2D {
  readonly x: number
  readonly y: number
}

export interface ShotTrace {
  readonly angle: number
  readonly path: Point2D[]
  readonly bounces: number
  readonly snapRow: number
  readonly snapCol: number
  readonly hitCell: [number, number] | null
}

export interface OrbCell {
  readonly r: number
  readonly c: number
  readonly color: number
}

export interface DewdropUndoSnapshot {
  readonly rowParity: number
  readonly grid: number[][]
  readonly orbsLeft: number
  readonly clearedOrbs: number
  readonly shots: number
  readonly score: number
  readonly streak: number
  readonly bestStreak: number
  readonly foulCount: number
  readonly ceilingDrops: number
  readonly queueSeq: number
  readonly currentColor: number
  readonly nextColor: number
}

export interface DewdropState {
  readonly config: DewdropConfig
  readonly mode: DewdropMode
  readonly level: number
  readonly dayNumber: number
  readonly dayKey: string
  rowParity: number
  grid: number[][]
  readonly initOrbs: number
  orbsLeft: number
  clearedOrbs: number
  shots: number
  score: number
  streak: number
  bestStreak: number
  foulCount: number
  readonly foulLimit: number
  ceilingDrops: number
  queueSeq: number
  currentColor: number
  nextColor: number
  won: boolean
  outOfSpace: boolean
  rescueUsed: boolean
  undoStack: DewdropUndoSnapshot[]
}

export type ShotResult =
  | { readonly fired: false; readonly reason: 'ended' | 'no_snap' }
  | {
      readonly fired: true
      readonly color: number
      readonly trace: ShotTrace
      readonly popped: OrbCell[]
      readonly dropped: OrbCell[]
      readonly points: number
      readonly streak: number
      readonly ceilingDropped: boolean
      readonly won: boolean
      readonly outOfSpace: boolean
    }

export interface UndoResult {
  readonly undone: true
  readonly rescueUsed: boolean
}

export interface RescueResult {
  readonly rescued: true
  readonly rowsCleared: number[]
  readonly vaporized: OrbCell[]
  readonly dropped: OrbCell[]
  readonly bonus: number
  readonly rescueUsed: boolean
  readonly won: boolean
  readonly outOfSpace: boolean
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

/* ==================== DETERMINISTIC PRNG & UTC DAILY ==================== */

export function hashStr(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

export function makeRng(seed: number): () => number {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getUtcDayKey(date?: Date): string {
  const d = date ?? new Date()
  return (
    d.getUTCFullYear() +
    '-' +
    String(d.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getUTCDate()).padStart(2, '0')
  )
}

export function getDailyNumber(dayKey?: string): number {
  const p = String(dayKey ?? getUtcDayKey())
    .split('-')
    .map(Number)
  const utc = Date.UTC(p[0] || 2026, (p[1] || 1) - 1, p[2] || 1)
  const epoch = Date.UTC(2026, 0, 1)
  return Math.max(1, Math.floor((utc - epoch) / 86400000) + 1)
}

/* ==================== OFFSET HEX GRID GEOMETRY (11 EVEN / 10 ODD) ==================== */

export function isOddRow(r: number, rowParity: number): boolean {
  return ((r + rowParity) & 1) === 1
}

export function colsInRow(r: number, rowParity: number): number {
  return isOddRow(r, rowParity) ? ODD_COLS : EVEN_COLS
}

export function cellCenter(r: number, c: number, rowParity: number): Point2D {
  return {
    x: (isOddRow(r, rowParity) ? 2 : 1) + c * 2,
    y: 1 + r * SQRT3,
  }
}

export function getNeighbors(r: number, c: number, rowParity: number): [number, number][] {
  const odd = isOddRow(r, rowParity)
  const dc: [number, number] = odd ? [0, 1] : [-1, 0]
  const raw: [number, number][] = [
    [r, c - 1],
    [r, c + 1],
    [r - 1, c + dc[0]],
    [r - 1, c + dc[1]],
    [r + 1, c + dc[0]],
    [r + 1, c + dc[1]],
  ]
  const out: [number, number][] = []
  for (let i = 0; i < raw.length; i++) {
    const nr = raw[i][0]
    const nc = raw[i][1]
    if (nr >= 0 && nr < MAX_ROWS && nc >= 0 && nc < colsInRow(nr, rowParity)) {
      out.push([nr, nc])
    }
  }
  return out
}

export function makeEmptyGrid(rowParity: number): number[][] {
  const g: number[][] = []
  for (let r = 0; r < MAX_ROWS; r++) {
    g.push(Array<number>(colsInRow(r, rowParity)).fill(-1))
  }
  return g
}

export function cloneGrid(grid: readonly (readonly number[])[]): number[][] {
  return grid.map((row) => row.slice())
}

export function countBoardOrbs(grid: readonly (readonly number[])[]): number {
  let n = 0
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r]
    for (let c = 0; c < row.length; c++) if (row[c] >= 0) n++
  }
  return n
}

export function getRemainingColors(grid: readonly (readonly number[])[]): number[] {
  const seen = Array<boolean>(DEWDROP_PALETTES.length).fill(false)
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r]
    for (let c = 0; c < row.length; c++) {
      const v = row[c]
      if (v >= 0 && v < seen.length) seen[v] = true
    }
  }
  const out: number[] = []
  for (let i = 0; i < seen.length; i++) if (seen[i]) out.push(i)
  return out
}

export function hasDangerOrb(grid: readonly (readonly number[])[]): boolean {
  for (let r = DANGER_ROW; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) if (grid[r][c] >= 0) return true
  }
  return false
}

export function isNearDanger(grid: readonly (readonly number[])[]): boolean {
  for (let r = Math.max(0, DANGER_ROW - 2); r < Math.min(grid.length, DANGER_ROW); r++) {
    for (let c = 0; c < grid[r].length; c++) if (grid[r][c] >= 0) return true
  }
  return false
}

/* ==================== BFS MATCH-3+ & CEILING-ANCHORED AVALANCHE ==================== */

export function findColorCluster(
  grid: readonly (readonly number[])[],
  rowParity: number,
  startR: number,
  startC: number,
): [number, number][] {
  const target = grid[startR]?.[startC]
  if (target === undefined || target < 0) return []
  const vis = new Uint8Array(MAX_ROWS * EVEN_COLS)
  const q: [number, number][] = [[startR, startC]]
  vis[startR * EVEN_COLS + startC] = 1
  const out: [number, number][] = []
  let head = 0
  while (head < q.length) {
    const cur = q[head++]
    out.push(cur)
    const nbs = getNeighbors(cur[0], cur[1], rowParity)
    for (let i = 0; i < nbs.length; i++) {
      const nr = nbs[i][0]
      const nc = nbs[i][1]
      const idx = nr * EVEN_COLS + nc
      if (!vis[idx] && grid[nr][nc] === target) {
        vis[idx] = 1
        q.push([nr, nc])
      }
    }
  }
  return out
}

export function findFloatingCells(
  grid: readonly (readonly number[])[],
  rowParity: number,
): [number, number][] {
  const anchored = new Uint8Array(MAX_ROWS * EVEN_COLS)
  const q: [number, number][] = []
  for (let c = 0; c < grid[0].length; c++) {
    if (grid[0][c] >= 0) {
      anchored[c] = 1
      q.push([0, c])
    }
  }
  let head = 0
  while (head < q.length) {
    const cur = q[head++]
    const nbs = getNeighbors(cur[0], cur[1], rowParity)
    for (let i = 0; i < nbs.length; i++) {
      const nr = nbs[i][0]
      const nc = nbs[i][1]
      const idx = nr * EVEN_COLS + nc
      if (!anchored[idx] && grid[nr][nc] >= 0) {
        anchored[idx] = 1
        q.push([nr, nc])
      }
    }
  }
  const floating: [number, number][] = []
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] >= 0 && !anchored[r * EVEN_COLS + c]) {
        floating.push([r, c])
      }
    }
  }
  return floating
}

/* ==================== LEVEL & DAILY CONFIGURATION (100 CAMPAIGN + 1,000+ DAILY) ==================== */

export function getCampaignConfig(level: number): DewdropConfig {
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(level) || 1))
  const colorCount = lvl <= 20 ? 4 : lvl <= 45 ? 5 : lvl <= 75 ? 6 : 7
  const initRows = lvl <= 15 ? 4 : lvl <= 40 ? 5 : lvl <= 70 ? 6 : 7
  const foulLimit = lvl <= 25 ? 6 : lvl <= 65 ? 5 : 4
  const form = DEWDROP_FORMATIONS[(lvl - 1) % DEWDROP_FORMATIONS.length]
  return {
    mode: 'campaign',
    level: lvl,
    dayNumber: 0,
    dayKey: '',
    formation: form.id,
    formationLabel: form.label,
    colorCount,
    initRows,
    foulLimit,
    parShots: Math.round(11 + initRows * 2.2 + colorCount * 1.4),
    seed: hashStr(`dewdrop-pop-v1-campaign-L${lvl}`),
  }
}

export function getDailyConfig(dayKey?: string): DewdropConfig {
  const key = dayKey || getUtcDayKey()
  const dayNumber = getDailyNumber(key)
  const seed = hashStr(`dewdrop-pop-v1-daily-${key}`)
  const rng = makeRng((seed ^ 0x4b71a3d) >>> 0)
  const colorCount = 5 + (dayNumber % 2)
  const initRows = 5 + (dayNumber % 3 === 0 ? 1 : 0)
  const form = DEWDROP_FORMATIONS[Math.floor(rng() * DEWDROP_FORMATIONS.length)]
  return {
    mode: 'daily',
    level: 0,
    dayNumber,
    dayKey: key,
    formation: form.id,
    formationLabel: form.label,
    colorCount,
    initRows,
    foulLimit: 5,
    parShots: Math.round(12 + initRows * 2.3 + colorCount * 1.4),
    seed,
  }
}

function formationMask(
  formId: DewdropFormationId,
  r: number,
  c: number,
  cols: number,
  rows: number,
): boolean {
  const mid = (cols - 1) / 2
  const dx = Math.abs(c - mid)
  if (formId === 'arch') {
    if (r === 0) return true
    if (r >= 2 && dx < (r === rows - 1 ? 2.4 : 1.7)) return false
    return true
  }
  if (formId === 'petals') {
    if (r === 0) return c !== 5
    if (r === rows - 1) return c % 3 !== 1
    return (r + c) % 4 !== 0 || r <= 1
  }
  if (formId === 'honeycomb') {
    if (r === 0) return true
    if (r % 2 === 1 && (c === 3 || c === 6)) return false
    if (r === rows - 1 && dx > 3.2) return false
    return true
  }
  if (formId === 'spiral') {
    if (r === 0) return true
    return (c + r) % 5 !== 2 && !(r === rows - 1 && c < 2)
  }
  if (formId === 'canopy') {
    if (r <= 1) return true
    return dx <= cols * 0.5 - (r - 1) * 0.62
  }
  // chandelier: narrow ceiling anchors + lush hanging cluster
  if (r === 0) return c === 1 || c === 2 || c === 5 || c === 8 || c === 9
  if (r === 1) return c !== 0 && c !== cols - 1
  return dx <= 3.8 - (r >= rows - 1 ? 1.1 : 0)
}

export function buildFormationGrid(cfg: DewdropConfig): number[][] {
  const rowParity = 0
  const grid = makeEmptyGrid(rowParity)
  const rng = makeRng((cfg.seed ^ 0x2f6e2b1) >>> 0)
  const palOrder: number[] = []
  for (let i = 0; i < DEWDROP_PALETTES.length; i++) palOrder.push(i)
  for (let i = palOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = palOrder[i]
    palOrder[i] = palOrder[j]
    palOrder[j] = t
  }
  const activeSet = palOrder.slice(0, cfg.colorCount)

  for (let r = 0; r < cfg.initRows; r++) {
    const cols = colsInRow(r, rowParity)
    for (let c = 0; c < cols; c++) {
      if (!formationMask(cfg.formation, r, c, cols, cfg.initRows)) continue
      const nbs = getNeighbors(r, c, rowParity)
      const nbCols: number[] = []
      for (let k = 0; k < nbs.length; k++) {
        const v = grid[nbs[k][0]][nbs[k][1]]
        if (v >= 0) nbCols.push(v)
      }
      let col: number
      if (nbCols.length && rng() < 0.44) {
        col = nbCols[Math.floor(rng() * nbCols.length)]
      } else {
        col = activeSet[Math.floor(rng() * activeSet.length)]
      }
      grid[r][c] = col
    }
  }

  // Prune any disconnected cells so boards ALWAYS start 100% ceiling-anchored
  const floating = findFloatingCells(grid, rowParity)
  for (let i = 0; i < floating.length; i++) {
    grid[floating[i][0]][floating[i][1]] = -1
  }

  // Safety guarantee: at least 12 orbs & at least 2 distinct colors
  if (countBoardOrbs(grid) < 12) {
    for (let c = 0; c < EVEN_COLS; c++) grid[0][c] = activeSet[c % activeSet.length]
    for (let c = 0; c < ODD_COLS; c++) grid[1][c] = activeSet[(c + 1) % activeSet.length]
  }
  return grid
}

/* ==================== SMART REMAINING-COLOR SHOOTER QUEUE ==================== */

function pickQueueColor(
  st: DewdropState,
  activeColors: readonly number[],
  avoidColor?: number,
): number {
  if (!activeColors.length) return 0
  st.queueSeq++
  const rng = makeRng((st.config.seed ^ Math.imul(st.queueSeq, 0x9e3779b1)) >>> 0)
  if (activeColors.length === 1) return activeColors[0]
  let idx = Math.floor(rng() * activeColors.length)
  if (avoidColor !== undefined && activeColors[idx] === avoidColor && rng() < 0.72) {
    idx = (idx + 1 + Math.floor(rng() * (activeColors.length - 1))) % activeColors.length
  }
  return activeColors[idx]
}

export function syncShooterQueue(st: DewdropState, advance: boolean): void {
  const active = getRemainingColors(st.grid)
  if (!active.length) return
  if (advance) {
    st.currentColor = st.nextColor
    st.nextColor = pickQueueColor(st, active, st.currentColor)
  }
  if (!active.includes(st.currentColor)) {
    st.currentColor = pickQueueColor(st, active)
  }
  if (!active.includes(st.nextColor)) {
    st.nextColor = pickQueueColor(st, active, st.currentColor)
  }
}

export function createGameState(config: DewdropConfig): DewdropState {
  const grid = buildFormationGrid(config)
  const initOrbs = countBoardOrbs(grid)
  const st: DewdropState = {
    config,
    mode: config.mode,
    level: config.level,
    dayNumber: config.dayNumber,
    dayKey: config.dayKey,
    rowParity: 0,
    grid,
    initOrbs,
    orbsLeft: initOrbs,
    clearedOrbs: 0,
    shots: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    foulCount: 0,
    foulLimit: config.foulLimit,
    ceilingDrops: 0,
    queueSeq: 0,
    currentColor: -1,
    nextColor: -1,
    won: false,
    outOfSpace: false,
    rescueUsed: false,
    undoStack: [],
  }
  const active = getRemainingColors(st.grid)
  st.currentColor = pickQueueColor(st, active)
  st.nextColor = pickQueueColor(st, active, st.currentColor)
  return st
}

/* ==================== DETERMINISTIC WALL-BOUNCE RAYCAST & HEX SNAP ==================== */

export function clampAngle(a: number): number {
  if (!Number.isFinite(a)) return -Math.PI / 2
  return Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, a))
}

export function isAnchoredEmpty(
  grid: readonly (readonly number[])[],
  rowParity: number,
  r: number,
  c: number,
): boolean {
  if (r < 0 || r >= MAX_ROWS || c < 0 || c >= colsInRow(r, rowParity)) return false
  if (grid[r][c] >= 0) return false
  if (r === 0) return true
  const nbs = getNeighbors(r, c, rowParity)
  for (let i = 0; i < nbs.length; i++) {
    if (grid[nbs[i][0]][nbs[i][1]] >= 0) return true
  }
  return false
}

export function findBestSnapCell(
  st: Pick<DewdropState, 'grid' | 'rowParity'>,
  prevX: number,
  prevY: number,
  hitCell: [number, number] | null,
): [number, number] | null {
  const grid = st.grid
  const par = st.rowParity
  const cands: [number, number][] = []
  const seen = new Uint8Array(MAX_ROWS * EVEN_COLS)
  const add = (r: number, c: number) => {
    if (!isAnchoredEmpty(grid, par, r, c)) return
    const idx = r * EVEN_COLS + c
    if (seen[idx]) return
    seen[idx] = 1
    cands.push([r, c])
  }

  if (hitCell) {
    const nbs = getNeighbors(hitCell[0], hitCell[1], par)
    for (let i = 0; i < nbs.length; i++) add(nbs[i][0], nbs[i][1])
  } else {
    for (let c = 0; c < colsInRow(0, par); c++) add(0, c)
  }

  if (!cands.length) {
    for (let r = 0; r < MAX_ROWS; r++) {
      const cols = colsInRow(r, par)
      for (let c = 0; c < cols; c++) add(r, c)
    }
  }

  let best: [number, number] | null = null
  let bestD2 = Infinity
  for (let i = 0; i < cands.length; i++) {
    const r = cands[i][0]
    const c = cands[i][1]
    const p = cellCenter(r, c, par)
    const dx = p.x - prevX
    const dy = p.y - prevY
    const d2 = dx * dx + dy * dy
    if (
      d2 < bestD2 - 1e-9 ||
      (Math.abs(d2 - bestD2) <= 1e-9 &&
        (!best || r < best[0] || (r === best[0] && c < best[1])))
    ) {
      bestD2 = d2
      best = [r, c]
    }
  }
  return best
}

export function traceShotPath(
  st: Pick<DewdropState, 'grid' | 'rowParity'>,
  rawAngle: number,
): ShotTrace | null {
  const angle = clampAngle(rawAngle)
  let x = SHOOTER_X
  let y = SHOOTER_Y
  let dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const path: Point2D[] = [{ x, y }]
  let bounces = 0
  let hitCell: [number, number] | null = null
  let prevX = x
  let prevY = y
  const step = 0.08
  const hitD2 = HIT_DIST * HIT_DIST
  const grid = st.grid
  const par = st.rowParity

  for (let iter = 0; iter < 1800; iter++) {
    prevX = x
    prevY = y
    let nx = x + dx * step
    const ny = y + dy * step

    if (nx < 1) {
      const t = (1 - x) / (nx - x || -1e-9)
      const by = y + (ny - y) * Math.max(0, Math.min(1, t))
      path.push({ x: 1, y: by })
      nx = 2 - nx
      dx = Math.abs(dx)
      bounces++
    } else if (nx > BOARD_W_U - 1) {
      const lim = BOARD_W_U - 1
      const t = (lim - x) / (nx - x || 1e-9)
      const by = y + (ny - y) * Math.max(0, Math.min(1, t))
      path.push({ x: lim, y: by })
      nx = lim * 2 - nx
      dx = -Math.abs(dx)
      bounces++
    }
    x = nx
    y = ny

    const estRow = Math.round((y - 1) / SQRT3)
    const rLo = Math.max(0, estRow - 2)
    const rHi = Math.min(MAX_ROWS - 1, estRow + 2)
    let nearest: [number, number] | null = null
    let nearD2 = hitD2
    for (let r = rLo; r <= rHi; r++) {
      const row = grid[r]
      for (let c = 0; c < row.length; c++) {
        if (row[c] < 0) continue
        const p = cellCenter(r, c, par)
        const d2 = (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y)
        if (d2 <= nearD2) {
          nearD2 = d2
          nearest = [r, c]
        }
      }
    }
    if (nearest) {
      hitCell = nearest
      break
    }
    if (y <= 1.0) {
      y = 1.0
      break
    }
  }

  const snap = findBestSnapCell(st, prevX, prevY, hitCell)
  if (!snap) return null
  const endPt = cellCenter(snap[0], snap[1], par)
  path.push({ x: endPt.x, y: endPt.y })
  return {
    angle,
    path,
    bounces,
    snapRow: snap[0],
    snapCol: snap[1],
    hitCell,
  }
}

/* ==================== PURE SHOT RESOLUTION, CEILING DROP, UNDO & SUNBEAM CLEAR ==================== */

export function snapshotForUndo(st: DewdropState): DewdropUndoSnapshot {
  return {
    rowParity: st.rowParity,
    grid: cloneGrid(st.grid),
    orbsLeft: st.orbsLeft,
    clearedOrbs: st.clearedOrbs,
    shots: st.shots,
    score: st.score,
    streak: st.streak,
    bestStreak: st.bestStreak,
    foulCount: st.foulCount,
    ceilingDrops: st.ceilingDrops,
    queueSeq: st.queueSeq,
    currentColor: st.currentColor,
    nextColor: st.nextColor,
  }
}

export function applyCeilingDrop(st: DewdropState): boolean {
  const active = getRemainingColors(st.grid)
  if (!active.length) return false
  const newPar = st.rowParity ^ 1
  const nextGrid = makeEmptyGrid(newPar)

  // Existing rows r -> r + 1 preserve exact X parity because ((r + 1) + (par ^ 1)) & 1 === (r + par) & 1
  for (let r = MAX_ROWS - 2; r >= 0; r--) {
    const src = st.grid[r]
    const dst = nextGrid[r + 1]
    const len = Math.min(src.length, dst.length)
    for (let c = 0; c < len; c++) dst[c] = src[c]
  }

  st.ceilingDrops++
  const rng = makeRng((st.config.seed ^ Math.imul(st.ceilingDrops + 17, 0x85ebca6b)) >>> 0)
  const topCols = nextGrid[0].length
  for (let c = 0; c < topCols; c++) {
    nextGrid[0][c] = active[Math.floor(rng() * active.length)]
  }
  st.rowParity = newPar
  st.grid = nextGrid
  return true
}

export function stateShoot(st: DewdropState, rawAngle: number): ShotResult {
  if (!st || st.won || st.outOfSpace) return { fired: false, reason: 'ended' }
  const trace = traceShotPath(st, rawAngle)
  if (!trace) return { fired: false, reason: 'no_snap' }

  st.undoStack.push(snapshotForUndo(st))
  if (st.undoStack.length > MAX_UNDO_HISTORY) st.undoStack.shift()

  const color = st.currentColor
  st.grid[trace.snapRow][trace.snapCol] = color
  st.shots++

  const cluster = findColorCluster(st.grid, st.rowParity, trace.snapRow, trace.snapCol)
  let popped: OrbCell[] = []
  let dropped: OrbCell[] = []
  let points = 0
  let ceilingDropped = false

  if (cluster.length >= 3) {
    popped = cluster.map((rc) => ({ r: rc[0], c: rc[1], color: st.grid[rc[0]][rc[1]] }))
    for (let i = 0; i < cluster.length; i++) st.grid[cluster[i][0]][cluster[i][1]] = -1

    const floating = findFloatingCells(st.grid, st.rowParity)
    dropped = floating.map((rc) => ({ r: rc[0], c: rc[1], color: st.grid[rc[0]][rc[1]] }))
    for (let i = 0; i < floating.length; i++) st.grid[floating[i][0]][floating[i][1]] = -1

    st.streak++
    if (st.streak > st.bestStreak) st.bestStreak = st.streak
    const mult = Math.min(5, st.streak)
    points = popped.length * 25 * mult + dropped.length * 50 * mult
    st.score += points
    st.clearedOrbs += popped.length + dropped.length
  } else {
    st.streak = 0
    st.foulCount++
    if (st.foulCount >= st.foulLimit && !hasDangerOrb(st.grid) && countBoardOrbs(st.grid) > 0) {
      st.foulCount = 0
      ceilingDropped = applyCeilingDrop(st)
    }
  }

  st.orbsLeft = countBoardOrbs(st.grid)
  if (st.orbsLeft === 0) {
    st.won = true
    st.outOfSpace = false
  } else if (hasDangerOrb(st.grid)) {
    st.outOfSpace = true
  } else {
    st.outOfSpace = false
  }

  syncShooterQueue(st, true)

  return {
    fired: true,
    color,
    trace,
    popped,
    dropped,
    points,
    streak: st.streak,
    ceilingDropped,
    won: st.won,
    outOfSpace: st.outOfSpace,
  }
}

export function stateSwapOrbs(st: DewdropState): boolean {
  if (!st || st.won || st.outOfSpace) return false
  const tmp = st.currentColor
  st.currentColor = st.nextColor
  st.nextColor = tmp
  return true
}

export function stateUndo(st: DewdropState): UndoResult | null {
  if (!st || st.won || st.undoStack.length === 0) return null
  const snap = st.undoStack.pop()!
  st.rowParity = snap.rowParity
  st.grid = cloneGrid(snap.grid)
  st.orbsLeft = snap.orbsLeft
  st.clearedOrbs = snap.clearedOrbs
  st.shots = snap.shots
  st.score = snap.score
  st.streak = snap.streak
  st.bestStreak = snap.bestStreak
  st.foulCount = snap.foulCount
  st.ceilingDrops = snap.ceilingDrops
  st.queueSeq = snap.queueSeq
  st.currentColor = snap.currentColor
  st.nextColor = snap.nextColor
  st.outOfSpace = hasDangerOrb(st.grid)
  // Strict monotonic invariant: st.rescueUsed is NEVER reverted by Undo
  return { undone: true, rescueUsed: st.rescueUsed }
}

export function stateApplyRescue(st: DewdropState): RescueResult | null {
  if (!st || st.won || st.rescueUsed) return null
  const occRows: number[] = []
  for (let r = MAX_ROWS - 1; r >= 0 && occRows.length < 2; r--) {
    let any = false
    for (let c = 0; c < st.grid[r].length; c++) {
      if (st.grid[r][c] >= 0) {
        any = true
        break
      }
    }
    if (any) occRows.push(r)
  }

  const vaporized: OrbCell[] = []
  for (let i = 0; i < occRows.length; i++) {
    const r = occRows[i]
    for (let c = 0; c < st.grid[r].length; c++) {
      if (st.grid[r][c] >= 0) {
        vaporized.push({ r, c, color: st.grid[r][c] })
        st.grid[r][c] = -1
      }
    }
  }

  const floating = findFloatingCells(st.grid, st.rowParity)
  const dropped: OrbCell[] = floating.map((rc) => ({ r: rc[0], c: rc[1], color: st.grid[rc[0]][rc[1]] }))
  for (let i = 0; i < floating.length; i++) st.grid[floating[i][0]][floating[i][1]] = -1

  const bonus = dropped.length * 50
  st.score += bonus
  st.clearedOrbs += vaporized.length + dropped.length
  st.foulCount = 0
  st.rescueUsed = true
  st.undoStack = [] // Pre-rescue Undo stack wiped so Sunbeam Clear cannot be rewound
  st.orbsLeft = countBoardOrbs(st.grid)
  st.won = st.orbsLeft === 0
  st.outOfSpace = !st.won && hasDangerOrb(st.grid)
  syncShooterQueue(st, false)

  return {
    rescued: true,
    rowsCleared: occRows,
    vaporized,
    dropped,
    bonus,
    rescueUsed: st.rescueUsed,
    won: st.won,
    outOfSpace: st.outOfSpace,
  }
}

/* ==================== PAUSE-SAFE RUN TIMER ==================== */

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

/* ==================== SCORING, STARS & SHARE TEXT ==================== */

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function computeRating(st: DewdropState): RatingInfo {
  const shotBonus =
    st.shots <= st.config.parShots
      ? 400
      : Math.max(0, 400 - (st.shots - st.config.parShots) * 18)
  const pureBonus = st.rescueUsed ? 0 : 250
  const finalScore = st.score + shotBonus + pureBonus
  let stars: 1 | 2 | 3 = 1
  if (!st.rescueUsed && st.shots <= Math.round(st.config.parShots * 1.25)) stars = 3
  else if (st.shots <= Math.round(st.config.parShots * 1.85) || st.bestStreak >= 3) stars = 2
  return { stars, score: finalScore }
}

export function buildShareText(st: DewdropState, elapsedSec: number, rating: RatingInfo): string {
  const head =
    st.mode === 'daily'
      ? `Dewdrop Pop · Daily #${st.dayNumber} (${st.config.formationLabel})`
      : `Dewdrop Pop · Level ${st.level} "${st.config.formationLabel}"`
  const starsStr = '★'.repeat(rating.stars) + '☆'.repeat(3 - rating.stars)
  const drops =
    '💧'.repeat(Math.min(5, Math.max(1, st.bestStreak))) + (st.rescueUsed ? ' ☀️' : ' 🌿')
  const line2 = `${starsStr} · ${st.shots} shots (par ${st.config.parShots}) · ${formatTime(elapsedSec)}`
  const line3 = `${drops} ${rating.score.toLocaleString('en-US')} pts (Max ×${Math.max(1, st.bestStreak)})`
  return [head, line2, line3, 'quickminigames.site/dewdrop-pop'].join('\n')
}
