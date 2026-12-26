/**
 * Pure deterministic 8x8 Botanical Block-Blast Combo engine for TILE BLOOM.
 * Zero DOM or browser dependencies so unit tests and static builds run cleanly.
 */

export const GRID_SIZE = 8
export const EPOCH_UTC_MS = Date.UTC(2026, 0, 1)
export const TRAY_SIZE = 3
export const ALL_CLEAR_BONUS = 500
export const CROSS_BLOOM_BONUS = 30

export type TileBloomMode = 'daily' | 'endless'

export type MaterialId = 'terracotta' | 'sage' | 'marigold' | 'plum' | 'indigo'

export interface TileMaterial {
  id: MaterialId
  name: string
  motif: string
  base: string
  hi: string
  lo: string
  emoji: string
}

export const MATERIALS: readonly TileMaterial[] = [
  {
    id: 'terracotta',
    name: 'Terracotta',
    motif: 'seed',
    base: '#c95c3f',
    hi: '#e5886c',
    lo: '#8c341f',
    emoji: '🟧',
  },
  {
    id: 'sage',
    name: 'Sage Jade',
    motif: 'leaves',
    base: '#488966',
    hi: '#73b892',
    lo: '#2b5940',
    emoji: '🟩',
  },
  {
    id: 'marigold',
    name: 'Marigold',
    motif: 'petal',
    base: '#d49428',
    hi: '#efb958',
    lo: '#95610f',
    emoji: '🟨',
  },
  {
    id: 'plum',
    name: 'Berry Plum',
    motif: 'diamond',
    base: '#8b466d',
    hi: '#b66e97',
    lo: '#5a2543',
    emoji: '🟪',
  },
  {
    id: 'indigo',
    name: 'Slate Indigo',
    motif: 'ring',
    base: '#45618e',
    hi: '#6e8cbc',
    lo: '#293e61',
    emoji: '🟦',
  },
] as const

export type MedalKey = 'seedling' | 'bronze' | 'silver' | 'gold' | 'grandmaster'

export interface MedalTier {
  key: MedalKey
  label: string
  icon: string
  threshold: number
}

export const MEDAL_TIERS: readonly MedalTier[] = [
  { key: 'seedling', label: 'Seedling', icon: '🌱', threshold: 0 },
  { key: 'bronze', label: 'Bronze', icon: '🥉', threshold: 400 },
  { key: 'silver', label: 'Silver', icon: '🥈', threshold: 900 },
  { key: 'gold', label: 'Gold', icon: '🥇', threshold: 1600 },
  { key: 'grandmaster', label: 'Grandmaster', icon: '👑', threshold: 2500 },
] as const

export interface MedalStatus extends MedalTier {
  nextLabel: string
  nextThreshold: number
  progressPct: number
}

export interface TileShape {
  id: string
  weight: number
  cells: readonly (readonly [number, number])[]
  rows: number
  cols: number
}

export interface TrayPiece {
  uid: string
  id: string
  cells: readonly (readonly [number, number])[]
  rows: number
  cols: number
  colorIdx: number
  placed: boolean
}

export type TileBoard = number[][]

export interface ClearPreview {
  valid: boolean
  rows: number[]
  cols: number[]
}

export interface ClearedCell {
  r: number
  c: number
  colorIdx: number
}

export interface ClearScoreBreakdown {
  placedPts: number
  lineBase: number
  crossBonus: number
  streak: number
  streakMult: number
  allClearBonus: number
  totalGain: number
  lines: number
  callout: string
}

export interface TileBloomRun {
  mode: TileBloomMode
  dayKey: string
  dayNumber: number
  board: TileBoard
  tray: TrayPiece[]
  bagIndex: number
  score: number
  streak: number
  peakStreak: number
  linesCleared: number
  moves: number
  rescueUsed: boolean
  gameOver: boolean
}

export interface PlacementResult {
  placedCells: [number, number][]
  colorIdx: number
  clearedRows: number[]
  clearedCols: number[]
  clearedCells: ClearedCell[]
  allClear: boolean
  scoreInfo: ClearScoreBreakdown
  dealtNewTray: boolean
  gameOver: boolean
}

export interface RescueResult {
  ok: boolean
  clearedCells: ClearedCell[]
}

const RAW_SHAPES: readonly (readonly [string, number, string])[] = [
  ['dot', 7, '00'],
  ['h2', 9, '00,01'],
  ['v2', 9, '00,10'],
  ['h3', 10, '00,01,02'],
  ['v3', 10, '00,10,20'],
  ['sq2', 11, '00,01,10,11'],
  ['c3a', 7, '00,10,11'],
  ['c3b', 7, '01,10,11'],
  ['c3c', 7, '00,01,10'],
  ['c3d', 7, '00,01,11'],
  ['h4', 6, '00,01,02,03'],
  ['v4', 6, '00,10,20,30'],
  ['t4a', 6, '00,01,02,11'],
  ['t4b', 6, '01,10,11,12'],
  ['l4a', 6, '00,10,20,21'],
  ['l4b', 6, '01,11,21,20'],
  ['s4', 5, '01,02,10,11'],
  ['z4', 5, '00,01,11,12'],
  ['r23', 5, '00,01,02,10,11,12'],
  ['r32', 5, '00,01,10,11,20,21'],
  ['h5', 4, '00,01,02,03,04'],
  ['v5', 4, '00,10,20,30,40'],
  ['sq3', 4, '00,01,02,10,11,12,20,21,22'],
  ['l5a', 4, '00,10,20,21,22'],
  ['l5b', 4, '00,01,02,12,22'],
]

export const SHAPES: readonly TileShape[] = RAW_SHAPES.map(([id, weight, enc]) => {
  const cells = enc.split(',').map((pair) => [Number(pair[0]), Number(pair[1])] as const)
  let rows = 0
  let cols = 0
  for (const [r, c] of cells) {
    if (r + 1 > rows) rows = r + 1
    if (c + 1 > cols) cols = c + 1
  }
  return { id, weight, cells, rows, cols }
})

export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo
  return Math.max(lo, Math.min(hi, v))
}

export function getUtcDayKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getDailyNumber(dayKey: string): number {
  const parts = String(dayKey || '').split('-')
  if (parts.length !== 3) return 1
  const ms = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  return Number.isFinite(ms) ? Math.max(1, Math.floor((ms - EPOCH_UTC_MS) / 86_400_000) + 1) : 1
}

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createEmptyBoard(): TileBoard {
  return Array.from({ length: GRID_SIZE }, () => Array<number>(GRID_SIZE).fill(-1))
}

export function cloneBoard(board: TileBoard): TileBoard {
  return board.map((row) => row.slice())
}

export function countOccupied(board: TileBoard): number {
  let count = 0
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] >= 0) count++
    }
  }
  return count
}

export function canPlace(
  board: TileBoard,
  shape: Pick<TileShape, 'cells'> | null | undefined,
  ar: number,
  ac: number,
): boolean {
  if (!shape || !shape.cells || !Number.isInteger(ar) || !Number.isInteger(ac)) return false
  for (const [dr, dc] of shape.cells) {
    const r = ar + dr
    const c = ac + dc
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE || board[r][c] >= 0) return false
  }
  return true
}

export function getValidPlacements(
  board: TileBoard,
  shape: Pick<TileShape, 'cells' | 'rows' | 'cols'> | null | undefined,
): [number, number][] {
  const out: [number, number][] = []
  if (!shape) return out
  for (let r = 0; r <= GRID_SIZE - shape.rows; r++) {
    for (let c = 0; c <= GRID_SIZE - shape.cols; c++) {
      if (canPlace(board, shape, r, c)) out.push([r, c])
    }
  }
  return out
}

export function hasValidPlacement(
  board: TileBoard,
  shape: Pick<TileShape, 'cells' | 'rows' | 'cols'> | null | undefined,
): boolean {
  if (!shape) return false
  for (let r = 0; r <= GRID_SIZE - shape.rows; r++) {
    for (let c = 0; c <= GRID_SIZE - shape.cols; c++) {
      if (canPlace(board, shape, r, c)) return true
    }
  }
  return false
}

export function hasAnyValidMove(board: TileBoard, tray: readonly TrayPiece[]): boolean {
  return Array.isArray(tray) && tray.some((p) => p && !p.placed && hasValidPlacement(board, p))
}

export function previewClears(
  board: TileBoard,
  shape: Pick<TileShape, 'cells'> | null | undefined,
  ar: number,
  ac: number,
): ClearPreview {
  if (!shape || !canPlace(board, shape, ar, ac)) return { valid: false, rows: [], cols: [] }
  const rowCounts = Array<number>(GRID_SIZE).fill(0)
  const colCounts = Array<number>(GRID_SIZE).fill(0)
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] >= 0) {
        rowCounts[r]++
        colCounts[c]++
      }
    }
  }
  for (const [dr, dc] of shape.cells) {
    rowCounts[ar + dr]++
    colCounts[ac + dc]++
  }
  const rows: number[] = []
  const cols: number[] = []
  for (let k = 0; k < GRID_SIZE; k++) {
    if (rowCounts[k] === GRID_SIZE) rows.push(k)
    if (colCounts[k] === GRID_SIZE) cols.push(k)
  }
  return { valid: true, rows, cols }
}

function pickWeightedShape(list: readonly TileShape[], rng: () => number): TileShape {
  let total = 0
  for (const s of list) total += s.weight
  const roll = rng() * total
  let acc = 0
  for (const s of list) {
    acc += s.weight
    if (roll <= acc) return s
  }
  return list[list.length - 1]
}

function makePiece(shape: TileShape, colorIdx: number, uid: string): TrayPiece {
  const safeColor = ((Math.floor(colorIdx) % MATERIALS.length) + MATERIALS.length) % MATERIALS.length
  return {
    uid,
    id: shape.id,
    cells: shape.cells.map(([r, c]) => [r, c] as const),
    rows: shape.rows,
    cols: shape.cols,
    colorIdx: safeColor,
    placed: false,
  }
}

/**
 * Generates a deterministic 3-piece Daily UTC tray for `(dayKey, bagIndex)`.
 * When `board` is supplied and none of the raw stream pieces can fit even though
 * at least one shape in `SHAPES` fits on `board`, deterministically promotes a
 * fitting shape into slot 0 so a fresh tray is never dead-on-arrival.
 */
export function generateDailyTray(dayKey: string, bagIndex: number, board?: TileBoard): TrayPiece[] {
  const rng = mulberry32(hashSeed(`tile-bloom-daily-v1|${dayKey}|bag|${bagIndex}`))
  const tray: TrayPiece[] = []
  const used = new Set<string>()
  const pool = bagIndex === 0 ? SHAPES.filter((s) => s.cells.length <= 5) : SHAPES

  for (let i = 0; i < TRAY_SIZE; i++) {
    const candidates = pool.filter((s) => !used.has(s.id))
    const chosen = pickWeightedShape(candidates.length ? candidates : pool, rng)
    used.add(chosen.id)
    tray.push(makePiece(chosen, Math.floor(rng() * MATERIALS.length), `d-${bagIndex}-${i}`))
  }

  if (board && !hasAnyValidMove(board, tray)) {
    const fitting = SHAPES.filter((s) => hasValidPlacement(board, s))
    if (fitting.length > 0) {
      const occ = countOccupied(board)
      const preferred = occ > 40 ? fitting.filter((s) => s.cells.length <= 4) : fitting
      const fitPool = preferred.length > 0 ? preferred : fitting
      const rescuedShape = pickWeightedShape(fitPool, rng)
      tray[0] = makePiece(rescuedShape, tray[0].colorIdx, `d-${bagIndex}-0`)
    }
  }

  return tray
}

/**
 * Smart Endless 3-piece tray generator.
 * Guarantees at least one placeable piece whenever any shape fits on the current board,
 * and biases toward compact helper pieces when occupancy exceeds 40/64 cells.
 */
export function generateSmartEndlessTray(
  board: TileBoard,
  rng: () => number,
  bagIndex = 0,
): TrayPiece[] {
  const fitting = SHAPES.filter((s) => hasValidPlacement(board, s))
  const occ = countOccupied(board)
  const tray: TrayPiece[] = []
  const used = new Set<string>()

  if (fitting.length > 0) {
    const preferred = occ > 40 ? fitting.filter((s) => s.cells.length <= 4) : fitting
    const fitPool = preferred.length > 0 ? preferred : fitting
    const guaranteed = pickWeightedShape(fitPool, rng)
    used.add(guaranteed.id)
    tray.push(makePiece(guaranteed, Math.floor(rng() * MATERIALS.length), `e-${bagIndex}-0`))
  }

  while (tray.length < TRAY_SIZE) {
    let pool = SHAPES.filter((s) => !used.has(s.id))
    if (occ > 44 && tray.length === 1 && fitting.length > 1) {
      const helpers = fitting.filter((s) => !used.has(s.id))
      if (helpers.length > 0) pool = helpers
    }
    const picked = pickWeightedShape(pool.length > 0 ? pool : SHAPES, rng)
    used.add(picked.id)
    tray.push(makePiece(picked, Math.floor(rng() * MATERIALS.length), `e-${bagIndex}-${tray.length}`))
  }

  for (let k = tray.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1))
    const tmp = tray[k]
    tray[k] = tray[j]
    tray[j] = tmp
  }

  return tray
}

export function computeClearScore(
  cellsPlaced: number,
  rowsClearedCount: number,
  colsClearedCount: number,
  prevStreak: number,
  allClear: boolean,
): ClearScoreBreakdown {
  const safeCells = Math.max(0, Math.floor(cellsPlaced || 0))
  const rowsN = Math.max(0, Math.floor(rowsClearedCount || 0))
  const colsN = Math.max(0, Math.floor(colsClearedCount || 0))
  const lines = rowsN + colsN
  const placedPts = safeCells

  if (lines === 0) {
    return {
      placedPts,
      lineBase: 0,
      crossBonus: 0,
      streak: 0,
      streakMult: 1,
      allClearBonus: 0,
      totalGain: placedPts,
      lines: 0,
      callout: '',
    }
  }

  const baseTable = [0, 20, 50, 100, 160]
  const lineBase = lines < baseTable.length ? baseTable[lines] : 220 + (lines - 5) * 70
  const isCross = rowsN >= 1 && colsN >= 1
  const crossBonus = isCross ? CROSS_BLOOM_BONUS : 0
  const streak = Math.max(0, Math.floor(prevStreak || 0)) + 1
  const streakMult = streak
  const allClearBonus = allClear ? ALL_CLEAR_BONUS : 0
  const totalGain = placedPts + (lineBase + crossBonus) * streakMult + allClearBonus

  const callout = allClear
    ? 'ALL CLEAR +500!'
    : isCross
      ? lines > 2
        ? `CROSS BLOOM ×${lines}!`
        : 'CROSS BLOOM!'
      : lines === 2
        ? 'DOUBLE BLOOM!'
        : lines === 3
          ? 'TRIPLE BLOOM!'
          : lines >= 4
            ? 'QUAD BLOOM!'
            : streak >= 2
              ? `STREAK ×${streak}!`
              : 'BLOOM!'

  return {
    placedPts,
    lineBase,
    crossBonus,
    streak,
    streakMult,
    allClearBonus,
    totalGain,
    lines,
    callout,
  }
}

export function getMedal(score: number): MedalStatus {
  const s = Number.isFinite(score) && score > 0 ? score : 0
  let cur = MEDAL_TIERS[0]
  let next: MedalTier | null = MEDAL_TIERS[1]
  for (let i = 0; i < MEDAL_TIERS.length; i++) {
    if (s >= MEDAL_TIERS[i].threshold) {
      cur = MEDAL_TIERS[i]
      next = MEDAL_TIERS[i + 1] ?? null
    }
  }
  const progressPct = next
    ? Math.max(0, Math.min(100, Math.round(((s - cur.threshold) / Math.max(1, next.threshold - cur.threshold)) * 100)))
    : 100
  return {
    ...cur,
    nextLabel: next ? next.label : 'Max Tier',
    nextThreshold: next ? next.threshold : cur.threshold,
    progressPct,
  }
}

export function createFreshRun(
  mode: TileBloomMode,
  dayKey: string,
  endlessRng?: () => number,
): TileBloomRun {
  const board = createEmptyBoard()
  const rng = endlessRng ?? mulberry32(hashSeed(`tile-bloom-endless-v1|${dayKey}|init`))
  const tray =
    mode === 'daily'
      ? generateDailyTray(dayKey, 0, board)
      : generateSmartEndlessTray(board, rng, 0)
  return {
    mode,
    dayKey,
    dayNumber: getDailyNumber(dayKey),
    board,
    tray,
    bagIndex: 0,
    score: 0,
    streak: 0,
    peakStreak: 1,
    linesCleared: 0,
    moves: 0,
    rescueUsed: false,
    gameOver: false,
  }
}

export function cloneRun(run: TileBloomRun): TileBloomRun {
  return {
    ...run,
    board: cloneBoard(run.board),
    tray: run.tray.map((p) => ({
      ...p,
      cells: p.cells.map(([r, c]) => [r, c] as const),
    })),
  }
}

export function applyPlacement(
  run: TileBloomRun,
  slotIdx: number,
  ar: number,
  ac: number,
  endlessRng?: () => number,
): PlacementResult | null {
  if (!run || run.gameOver) return null
  const piece = run.tray[slotIdx]
  if (!piece || piece.placed || !canPlace(run.board, piece, ar, ac)) return null

  const placedCells: [number, number][] = []
  for (const [dr, dc] of piece.cells) {
    run.board[ar + dr][ac + dc] = piece.colorIdx
    placedCells.push([ar + dr, ac + dc])
  }
  piece.placed = true
  run.moves += 1

  const clearedRows: number[] = []
  const clearedCols: number[] = []
  for (let r = 0; r < GRID_SIZE; r++) {
    if (run.board[r].every((v) => v >= 0)) clearedRows.push(r)
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    let full = true
    for (let r = 0; r < GRID_SIZE; r++) {
      if (run.board[r][c] < 0) {
        full = false
        break
      }
    }
    if (full) clearedCols.push(c)
  }

  const seen = new Set<string>()
  const clearedCells: ClearedCell[] = []
  const addClear = (r: number, c: number) => {
    const key = `${r},${c}`
    if (!seen.has(key)) {
      seen.add(key)
      clearedCells.push({ r, c, colorIdx: run.board[r][c] })
    }
  }
  for (const r of clearedRows) {
    for (let c = 0; c < GRID_SIZE; c++) addClear(r, c)
  }
  for (const c of clearedCols) {
    for (let r = 0; r < GRID_SIZE; r++) addClear(r, c)
  }
  for (const cl of clearedCells) {
    run.board[cl.r][cl.c] = -1
  }

  const allClear = clearedCells.length > 0 && countOccupied(run.board) === 0
  const scoreInfo = computeClearScore(
    piece.cells.length,
    clearedRows.length,
    clearedCols.length,
    run.streak,
    allClear,
  )
  run.score += scoreInfo.totalGain
  run.streak = scoreInfo.streak
  if (run.streak > run.peakStreak) run.peakStreak = run.streak
  run.linesCleared += scoreInfo.lines

  let dealtNewTray = false
  if (run.tray.every((p) => p.placed)) {
    run.bagIndex += 1
    if (run.mode === 'daily') {
      run.tray = generateDailyTray(run.dayKey, run.bagIndex, run.board)
    } else {
      const fallbackRng =
        endlessRng ?? mulberry32(hashSeed(`tile-bloom-endless-v1|${run.dayKey}|bag|${run.bagIndex}|${run.moves}`))
      run.tray = generateSmartEndlessTray(run.board, fallbackRng, run.bagIndex)
    }
    dealtNewTray = true
  }

  if (!hasAnyValidMove(run.board, run.tray)) {
    run.gameOver = true
  }

  return {
    placedCells,
    colorIdx: piece.colorIdx,
    clearedRows,
    clearedCols,
    clearedCells,
    allClear,
    scoreInfo,
    dealtNewTray,
    gameOver: run.gameOver,
  }
}

/**
 * One-per-run Bloom Rescue: clears the center 4x4 sanctuary (rows 2..5, cols 2..5)
 * plus cardinal breathing cells if needed so at least one remaining tray piece fits.
 */
export function applyBloomRescue(run: TileBloomRun): RescueResult {
  if (!run || run.rescueUsed || !run.gameOver) return { ok: false, clearedCells: [] }
  const clearedCells: ClearedCell[] = []
  const clearCell = (r: number, c: number) => {
    if (run.board[r][c] >= 0) {
      clearedCells.push({ r, c, colorIdx: run.board[r][c] })
      run.board[r][c] = -1
    }
  }
  for (let r = 2; r <= 5; r++) {
    for (let c = 2; c <= 5; c++) clearCell(r, c)
  }
  if (!hasAnyValidMove(run.board, run.tray)) {
    const extra: readonly [number, number][] = [
      [3, 1],
      [3, 6],
      [1, 3],
      [6, 3],
      [4, 1],
      [4, 6],
      [1, 4],
      [6, 4],
    ]
    for (const [r, c] of extra) clearCell(r, c)
  }
  run.rescueUsed = true
  run.gameOver = !hasAnyValidMove(run.board, run.tray)
  run.streak = 0
  return { ok: true, clearedCells }
}

export function formatShareText(
  mode: TileBloomMode,
  dayNumber: number,
  score: number,
  peakStreak: number,
  linesCleared: number,
  board: TileBoard,
): string {
  const medal = getMedal(score)
  const head =
    mode === 'daily'
      ? `🌸 TILE BLOOM #${dayNumber} · ${medal.icon} ${medal.label}`
      : `🌸 TILE BLOOM Endless · ${medal.icon} ${medal.label}`
  const stats = `Score: ${Math.max(0, Math.floor(score || 0)).toLocaleString('en-US')} · Peak Combo: ×${Math.max(1, Math.floor(peakStreak || 1))} · Lines: ${Math.max(0, Math.floor(linesCleared || 0))}`
  const rows: string[] = []
  for (let r = 0; r < GRID_SIZE; r++) {
    let line = ''
    for (let c = 0; c < GRID_SIZE; c++) {
      const v = board[r]?.[c] ?? -1
      line += v >= 0 && MATERIALS[v] ? MATERIALS[v].emoji : '⬜'
    }
    rows.push(line)
  }
  return `${head}\n${stats}\n${rows.join('\n')}\nquickminigames.site/tile-bloom`
}
