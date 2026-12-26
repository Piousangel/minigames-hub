/**
 * Honeycomb Hexa — Pure deterministic 2.5D Botanical Hexa Stack-Sort & Flip-Cascade Merge engine.
 * Zero browser APIs, zero storage keys, 100% pure TypeScript.
 *
 * Progression:
 *   - 100 Botanical Campaign levels: 19 -> 29 -> 31 -> 37 axial hex cells, 4 -> 7 colorblind-safe emblems, 0 -> 6 frost-locked hexes.
 *   - 1,000+ Daily UTC boards: date-seeded 19-hex honeycombs with zero modulo aliasing.
 */

export type HoneycombGlyph = 'sun' | 'leaf' | 'flower' | 'drop' | 'diamond' | 'moon' | 'berries'

export interface HoneycombPalette {
  readonly name: string
  readonly hex: string
  readonly hi: string
  readonly side: string
  readonly dark: string
  readonly glyph: HoneycombGlyph
}

export const HONEYCOMB_PALETTES: readonly HoneycombPalette[] = [
  { name: 'Honey', hex: '#d98614', hi: '#f6c14c', side: '#a66009', dark: '#734004', glyph: 'sun' },
  { name: 'Fern', hex: '#1e7b49', hi: '#4fbe80', side: '#145833', dark: '#0d3b21', glyph: 'leaf' },
  { name: 'Camellia', hex: '#c83952', hi: '#f27086', side: '#942237', dark: '#651423', glyph: 'flower' },
  { name: 'Bluebell', hex: '#1e6eb0', hi: '#5aa7e6', side: '#144c7d', dark: '#0d3254', glyph: 'drop' },
  { name: 'Lavender', hex: '#7643a8', hi: '#ac7bdb', side: '#542b7c', dark: '#381a54', glyph: 'diamond' },
  { name: 'Lotus', hex: '#0e7f7a', hi: '#48b8b2', side: '#095956', dark: '#053b39', glyph: 'moon' },
  { name: 'Berry', hex: '#c34d1d', hi: '#ed8253', side: '#8f330f', dark: '#5e1f07', glyph: 'berries' },
]

export const APIARY_NAMES: readonly string[] = [
  'Sunlit Hive',
  'Clover Comb',
  'Meadow Nectar',
  'Blossom Cell',
  'Golden Apiary',
  'Orchard Crown',
  'Pollen Terrace',
  'Fern Hollow',
  'Cedar Wax',
  'Dewdrop Crest',
  'Wildflower Ring',
  'Amber Glade',
  'Lotus Lattice',
  'Willow Swarm',
  'Acacia Loft',
  'Heather Nest',
  'Sage Pavilion',
  'Marigold Spire',
  'Solstice Comb',
  'Royal Hive',
]

export const HEX_DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
]

export const SQRT3 = Math.sqrt(3)
export const CLEAR_THRESHOLD = 10
export const MAX_CAMPAIGN_LEVEL = 100
export const MAX_UNDO_HISTORY = 10

export type HexBoardShape = 19 | 29 | 31 | 37
export type HoneycombMode = 'daily' | 'campaign'

export interface HexCellTopo {
  readonly id: number
  readonly q: number
  readonly r: number
  readonly dist: number
  readonly neighbors: readonly number[]
}

export interface HexCellState {
  readonly id: number
  readonly q: number
  readonly r: number
  readonly dist: number
  readonly neighbors: number[]
  locked: number
  stack: number[]
}

export interface HoneycombConfig {
  readonly mode: HoneycombMode
  readonly level: number
  readonly dayNumber: number
  readonly dayKey: string
  readonly name: string
  readonly shape: HexBoardShape
  readonly colorCount: number
  readonly goalTiles: number
  readonly frostCount: number
  readonly seedStacks: number
  readonly maxColorsPerTray: number
  readonly parSec: number
  readonly seed: number
}

export type CascadeEvent =
  | {
      readonly type: 'transfer'
      readonly from: number
      readonly to: number
      readonly color: number
      readonly count: number
      readonly fromH: number
      readonly toH: number
    }
  | {
      readonly type: 'clear'
      readonly cell: number
      readonly color: number
      readonly count: number
      readonly combo: number
      readonly points: number
      readonly unlockedCells: number[]
    }

export interface CascadeResult {
  readonly trace: CascadeEvent[]
  readonly cleared: number
  readonly points: number
  readonly maxCombo: number
  readonly iterations: number
}

export interface UndoSnapshot {
  readonly stacks: number[][]
  readonly locks: number[]
  readonly tray: (number[] | null)[]
  readonly traySeq: number
  readonly score: number
  readonly clearedTiles: number
  readonly moves: number
  readonly combo: number
  readonly bestCombo: number
}

export interface HoneycombState {
  readonly config: HoneycombConfig
  readonly mode: HoneycombMode
  readonly level: number
  readonly dayNumber: number
  readonly dayKey: string
  cells: HexCellState[]
  tray: (number[] | null)[]
  traySeq: number
  score: number
  clearedTiles: number
  readonly goalTiles: number
  moves: number
  combo: number
  bestCombo: number
  won: boolean
  outOfSpace: boolean
  rescueUsed: boolean
  undoStack: UndoSnapshot[]
}

export type PlacementResult =
  | { readonly placed: false; readonly reason: 'ended' | 'empty_slot' | 'oob' | 'locked' | 'occupied' }
  | {
      readonly placed: true
      readonly slotIdx: number
      readonly cellIdx: number
      readonly refilled: boolean
      readonly trace: CascadeEvent[]
      readonly cleared: number
      readonly points: number
      readonly maxCombo: number
      readonly won: boolean
      readonly outOfSpace: boolean
    }

export interface UndoResult {
  readonly undone: true
  readonly rescueUsed: boolean
}

export interface RescueResult {
  readonly rescued: true
  readonly targetId: number
  readonly removedCount: number
  readonly removedColor: number
  readonly rescueUsed: boolean
  readonly outOfSpace: boolean
}

export interface HintSuggestion {
  readonly slotIdx: number
  readonly cellIdx: number
  readonly color: number
  readonly expectedCleared: number
  readonly expectedTransfers: number
  readonly expectedCombo: number
  readonly matchingNeighbors: number
  readonly winsBoard: boolean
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

export function rngInt(rng: () => number, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1))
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
  const parts = String(dayKey ?? getUtcDayKey())
    .split('-')
    .map(Number)
  const utc = Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1)
  const epoch = Date.UTC(2026, 0, 1)
  return Math.max(1, Math.floor((utc - epoch) / 86400000) + 1)
}

/* ==================== AXIAL HEX BOARD TOPOLOGY (19 / 29 / 31 / 37 CELLS) ==================== */

export function hexDist(q: number, r: number): number {
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}

export function buildHexBoardTopology(shape: HexBoardShape): HexCellTopo[] {
  const coords: [number, number][] = []
  if (shape === 19) {
    for (let q = -2; q <= 2; q++) {
      for (let r = -2; r <= 2; r++) {
        if (hexDist(q, r) <= 2) coords.push([q, r])
      }
    }
  } else if (shape === 29) {
    for (let q = -2; q <= 2; q++) {
      for (let r = -3; r <= 3; r++) {
        if (Math.abs(q + r) <= 3) coords.push([q, r])
      }
    }
  } else if (shape === 31) {
    for (let q = -3; q <= 3; q++) {
      for (let r = -3; r <= 3; r++) {
        const d = hexDist(q, r)
        if (d <= 3) {
          const isCorner =
            (Math.abs(q) === 3 && r === 0) ||
            (q === 0 && Math.abs(r) === 3) ||
            (q === 3 && r === -3) ||
            (q === -3 && r === 3)
          if (!isCorner) coords.push([q, r])
        }
      }
    }
  } else {
    for (let q = -3; q <= 3; q++) {
      for (let r = -3; r <= 3; r++) {
        if (hexDist(q, r) <= 3) coords.push([q, r])
      }
    }
  }

  // Sort deterministically back-to-front by flat-top screen Y then X (2.5D painter's order)
  coords.sort((a, b) => {
    const ya = a[1] + a[0] * 0.5
    const yb = b[1] + b[0] * 0.5
    if (Math.abs(ya - yb) > 1e-6) return ya - yb
    return a[0] - b[0]
  })

  const keyToIdx = new Map<string, number>()
  coords.forEach((c, i) => keyToIdx.set(`${c[0]},${c[1]}`, i))

  return coords.map((c, i) => {
    const nbrs: number[] = []
    for (let d = 0; d < 6; d++) {
      const ni = keyToIdx.get(`${c[0] + HEX_DIRS[d][0]},${c[1] + HEX_DIRS[d][1]}`)
      if (ni !== undefined) nbrs.push(ni)
    }
    nbrs.sort((a, b) => a - b)
    return { id: i, q: c[0], r: c[1], dist: hexDist(c[0], c[1]), neighbors: nbrs }
  })
}

/* ==================== LEVEL & DAILY CONFIGURATION (100 CAMPAIGN + 1,000+ DAILY) ==================== */

export function getCampaignConfig(level: number): HoneycombConfig {
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(level) || 1))
  let shape: HexBoardShape = 19
  if (lvl >= 76) shape = 37
  else if (lvl >= 56) shape = 31
  else if (lvl >= 31) shape = 29

  let colorCount = 4
  if (lvl >= 81) colorCount = 7
  else if (lvl >= 51) colorCount = 6
  else if (lvl >= 16) colorCount = 5

  const goalTiles =
    lvl <= 30
      ? 30 + Math.floor((lvl - 1) * 1.2)
      : lvl <= 65
        ? 65 + Math.floor((lvl - 31) * 1.45)
        : 115 + Math.floor((lvl - 66) * 1.9)

  let frostCount = 0
  if (lvl >= 81) frostCount = 6
  else if (lvl >= 66) frostCount = 5
  else if (lvl >= 46) frostCount = 4
  else if (lvl >= 31) frostCount = 2
  else if (lvl >= 21) frostCount = 1

  const seedStacks = shape === 19 ? 3 : shape === 29 ? 4 : shape === 31 ? 5 : 6
  const maxColorsPerTray = lvl <= 45 ? 2 : 3
  const parSec = Math.round(45 + goalTiles * 1.15)

  return {
    mode: 'campaign',
    level: lvl,
    dayNumber: 0,
    dayKey: '',
    name: APIARY_NAMES[(lvl - 1) % APIARY_NAMES.length],
    shape,
    colorCount,
    goalTiles,
    frostCount,
    seedStacks,
    maxColorsPerTray,
    parSec,
    seed: hashStr(`honeycomb-hexa-v1-campaign-L${lvl}`),
  }
}

export function getDailyConfig(dayKey?: string): HoneycombConfig {
  const key = dayKey || getUtcDayKey()
  const dayNumber = getDailyNumber(key)
  const seed = hashStr(`honeycomb-hexa-v1-daily-${key}`)
  const rng = makeRng((seed ^ 0x51f23a9) >>> 0)
  const colorCount = 5 + (dayNumber % 2 === 0 ? 1 : 0)
  const goalTiles = 50 + (dayNumber % 4) * 5
  return {
    mode: 'daily',
    level: 0,
    dayNumber,
    dayKey: key,
    name: APIARY_NAMES[Math.floor(rng() * APIARY_NAMES.length)],
    shape: 19,
    colorCount,
    goalTiles,
    frostCount: 2,
    seedStacks: 4,
    maxColorsPerTray: 2,
    parSec: Math.round(50 + goalTiles * 1.15),
    seed,
  }
}

/* ==================== PURE DETERMINISTIC STACK & CASCADE ENGINE ==================== */

export function topColor(stack: readonly number[]): number {
  return stack.length ? stack[stack.length - 1] : -1
}

export function topRunLen(stack: readonly number[]): number {
  const n = stack.length
  if (!n) return 0
  const c = stack[n - 1]
  let k = 1
  for (let i = n - 2; i >= 0 && stack[i] === c; i--) k++
  return k
}

export function countColorRuns(stack: readonly number[]): number {
  const n = stack.length
  if (!n) return 0
  let runs = 1
  for (let i = 1; i < n; i++) if (stack[i] !== stack[i - 1]) runs++
  return runs
}

export function totalBoardColorRuns(cells: readonly { readonly stack: readonly number[] }[]): number {
  let sum = 0
  for (let i = 0; i < cells.length; i++) sum += countColorRuns(cells[i].stack)
  return sum
}

export function makeStack(
  rng: () => number,
  colorCount: number,
  maxColors: number,
  forcedTopColor?: number,
): number[] {
  const total = rngInt(rng, 3, 6)
  const segCount = Math.min(maxColors, total >= 5 && rng() < 0.35 ? 3 : rng() < 0.72 ? 2 : 1)
  const colors: number[] = []
  const topC =
    forcedTopColor !== undefined && forcedTopColor >= 0
      ? forcedTopColor
      : rngInt(rng, 0, colorCount - 1)

  if (segCount === 1) {
    return Array<number>(total).fill(topC)
  }
  colors.push(topC)
  while (colors.length < segCount) {
    const c = rngInt(rng, 0, colorCount - 1)
    if (c !== colors[colors.length - 1]) colors.push(c)
  }
  // colors[0] is top color; reverse so index 0 is bottom and last index is top
  const ordered = colors.slice().reverse()
  const stack: number[] = []
  let rem = total
  for (let i = 0; i < ordered.length; i++) {
    const leftSegs = ordered.length - 1 - i
    const take = i === ordered.length - 1 ? rem : rngInt(rng, 1, Math.max(1, rem - leftSegs))
    for (let k = 0; k < take; k++) stack.push(ordered[i])
    rem -= take
  }
  return stack
}

export function generateFairTray(st: HoneycombState): (number[] | null)[] {
  st.traySeq++
  const rng = makeRng((st.config.seed ^ Math.imul(st.traySeq, 0x9e3779b1)) >>> 0)
  const cfg = st.config
  const activeTopColors: number[] = []
  for (let i = 0; i < st.cells.length; i++) {
    const cell = st.cells[i]
    if (cell.locked === 0 && cell.stack.length > 0) {
      const tc = topColor(cell.stack)
      if (!activeTopColors.includes(tc)) activeTopColors.push(tc)
    }
  }

  const tray: number[][] = []
  for (let slot = 0; slot < 3; slot++) {
    let forced: number | undefined
    if (slot === 0 && activeTopColors.length > 0) {
      forced = activeTopColors[Math.floor(rng() * activeTopColors.length)]
    } else if (slot === 1 && activeTopColors.length > 0 && rng() < 0.55) {
      forced = activeTopColors[Math.floor(rng() * activeTopColors.length)]
    }
    tray.push(makeStack(rng, cfg.colorCount, cfg.maxColorsPerTray, forced))
  }
  return tray
}

export function createGameState(config: HoneycombConfig): HoneycombState {
  const topo = buildHexBoardTopology(config.shape)
  const cells: HexCellState[] = topo.map((t) => ({
    id: t.id,
    q: t.q,
    r: t.r,
    dist: t.dist,
    neighbors: t.neighbors.slice(),
    locked: 0,
    stack: [],
  }))

  const rng = makeRng((config.seed ^ 0x243f6a88) >>> 0)

  // Place deterministic frost-locked hexes on outer ring (never center, leaving ample open cells)
  if (config.frostCount > 0) {
    const outer = cells.filter((c) => c.dist >= 2).map((c) => c.id)
    for (let i = outer.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const tmp = outer[i]
      outer[i] = outer[j]
      outer[j] = tmp
    }
    const maxFrost = Math.min(config.frostCount, Math.max(0, outer.length - 6))
    for (let i = 0; i < maxFrost; i++) cells[outer[i]].locked = 1
  }

  // Place deterministic starter stacks with ZERO adjacent matching top colors (calm guaranteed opening)
  const openIds = cells.filter((c) => c.locked === 0).map((c) => c.id)
  for (let i = openIds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = openIds[i]
    openIds[i] = openIds[j]
    openIds[j] = tmp
  }
  let placedSeeds = 0
  for (let i = 0; i < openIds.length && placedSeeds < config.seedStacks; i++) {
    const cell = cells[openIds[i]]
    const forbidden = new Set<number>()
    for (let n = 0; n < cell.neighbors.length; n++) {
      const nb = cells[cell.neighbors[n]]
      if (nb.stack.length) forbidden.add(topColor(nb.stack))
    }
    const avail: number[] = []
    for (let c = 0; c < config.colorCount; c++) if (!forbidden.has(c)) avail.push(c)
    if (!avail.length) continue
    const cTop = avail[Math.floor(rng() * avail.length)]
    const h = rngInt(rng, 2, 4)
    cell.stack = Array<number>(h).fill(cTop)
    placedSeeds++
  }

  const st: HoneycombState = {
    config,
    mode: config.mode,
    level: config.level,
    dayNumber: config.dayNumber,
    dayKey: config.dayKey,
    cells,
    tray: [null, null, null],
    traySeq: 0,
    score: 0,
    clearedTiles: 0,
    goalTiles: config.goalTiles,
    moves: 0,
    combo: 1,
    bestCombo: 1,
    won: false,
    outOfSpace: false,
    rescueUsed: false,
    undoStack: [],
  }

  st.tray = generateFairTray(st)
  return st
}

export function countOpenEmptyCells(st: HoneycombState): number {
  let n = 0
  for (let i = 0; i < st.cells.length; i++) {
    if (st.cells[i].locked === 0 && st.cells[i].stack.length === 0) n++
  }
  return n
}

export function snapshotForUndo(st: HoneycombState): UndoSnapshot {
  return {
    stacks: st.cells.map((c) => c.stack.slice()),
    locks: st.cells.map((c) => c.locked),
    tray: st.tray.map((t) => (t ? t.slice() : null)),
    traySeq: st.traySeq,
    score: st.score,
    clearedTiles: st.clearedTiles,
    moves: st.moves,
    combo: st.combo,
    bestCombo: st.bestCombo,
  }
}

function cloneStateForSimulation(st: HoneycombState): HoneycombState {
  return {
    config: st.config,
    mode: st.mode,
    level: st.level,
    dayNumber: st.dayNumber,
    dayKey: st.dayKey,
    cells: st.cells.map((c) => ({
      id: c.id,
      q: c.q,
      r: c.r,
      dist: c.dist,
      neighbors: c.neighbors.slice(),
      locked: c.locked,
      stack: c.stack.slice(),
    })),
    tray: st.tray.map((t) => (t ? t.slice() : null)),
    traySeq: st.traySeq,
    score: st.score,
    clearedTiles: st.clearedTiles,
    goalTiles: st.goalTiles,
    moves: st.moves,
    combo: st.combo,
    bestCombo: st.bestCombo,
    won: st.won,
    outOfSpace: st.outOfSpace,
    rescueUsed: st.rescueUsed,
    undoStack: [],
  }
}

export function resolveCascades(st: HoneycombState, focusCell: number): CascadeResult {
  const trace: CascadeEvent[] = []
  let combo = 0
  let cleared = 0
  let points = 0
  let focus = focusCell
  let iter = 0

  while (iter++ < 256) {
    let didClear = false
    for (let i = 0; i < st.cells.length; i++) {
      const cell = st.cells[i]
      if (cell.locked > 0 || cell.stack.length < CLEAR_THRESHOLD) continue
      const run = topRunLen(cell.stack)
      if (run >= CLEAR_THRESHOLD) {
        const col = topColor(cell.stack)
        cell.stack.splice(cell.stack.length - run, run)
        combo++
        const pts = run * 10 * combo
        st.clearedTiles += run
        st.score += pts
        cleared += run
        points += pts
        if (combo > st.bestCombo) st.bestCombo = combo
        const unlockedCells: number[] = []
        for (let n = 0; n < cell.neighbors.length; n++) {
          const nb = st.cells[cell.neighbors[n]]
          if (nb.locked > 0 && --nb.locked === 0) unlockedCells.push(nb.id)
        }
        trace.push({ type: 'clear', cell: i, color: col, count: run, combo, points: pts, unlockedCells })
        focus = i
        didClear = true
      }
    }
    if (didClear) continue

    let best: {
      src: number
      dst: number
      color: number
      count: number
      hit: number
      m2p: number
      comb: number
      dstRun: number
    } | null = null

    for (let u = 0; u < st.cells.length; u++) {
      const cu = st.cells[u]
      if (cu.locked > 0 || !cu.stack.length) continue
      const colU = topColor(cu.stack)
      const runU = topRunLen(cu.stack)
      const segU = countColorRuns(cu.stack)
      for (let k = 0; k < cu.neighbors.length; k++) {
        const v = cu.neighbors[k]
        if (v <= u) continue
        const cv = st.cells[v]
        if (cv.locked > 0 || !cv.stack.length || topColor(cv.stack) !== colU) continue
        const runV = topRunLen(cv.stack)
        const segV = countColorRuns(cv.stack)
        const comb = runU + runV
        const uDst =
          segU !== segV
            ? segU < segV
            : runU !== runV
              ? runU > runV
              : u === focus
                ? true
                : v === focus
                  ? false
                  : u < v
        const src = uDst ? v : u
        const dst = uDst ? u : v
        const dstRun = uDst ? runU : runV
        const dstSeg = uDst ? segU : segV
        const srcSeg = uDst ? segV : segU
        const cand = {
          src,
          dst,
          color: colU,
          count: uDst ? runV : runU,
          hit: comb >= CLEAR_THRESHOLD ? 1 : 0,
          m2p: srcSeg > 1 && dstSeg === 1 ? 1 : 0,
          comb,
          dstRun,
        }
        if (
          !best ||
          (cand.hit !== best.hit
            ? cand.hit > best.hit
            : cand.m2p !== best.m2p
              ? cand.m2p > best.m2p
              : cand.comb !== best.comb
                ? cand.comb > best.comb
                : cand.dstRun !== best.dstRun
                  ? cand.dstRun > best.dstRun
                  : cand.dst !== best.dst
                    ? cand.dst < best.dst
                    : cand.src < best.src)
        ) {
          best = cand
        }
      }
    }
    if (!best) break

    const sc = st.cells[best.src]
    const dc = st.cells[best.dst]
    const fromH = sc.stack.length
    const toH = dc.stack.length
    const moved = sc.stack.splice(sc.stack.length - best.count, best.count)
    for (let m = 0; m < moved.length; m++) dc.stack.push(moved[m])
    trace.push({
      type: 'transfer',
      from: best.src,
      to: best.dst,
      color: best.color,
      count: best.count,
      fromH,
      toH,
    })
    focus = best.dst
  }

  st.combo = Math.max(1, combo)
  return { trace, cleared, points, maxCombo: combo, iterations: iter }
}

export function statePlaceTrayStack(
  st: HoneycombState,
  slotIdx: number,
  cellIdx: number,
): PlacementResult {
  if (!st || st.won || st.outOfSpace) return { placed: false, reason: 'ended' }
  if (slotIdx < 0 || slotIdx > 2 || !st.tray[slotIdx]) return { placed: false, reason: 'empty_slot' }
  if (cellIdx < 0 || cellIdx >= st.cells.length) return { placed: false, reason: 'oob' }
  const cell = st.cells[cellIdx]
  if (cell.locked > 0) return { placed: false, reason: 'locked' }
  if (cell.stack.length > 0) return { placed: false, reason: 'occupied' }

  st.undoStack.push(snapshotForUndo(st))
  if (st.undoStack.length > MAX_UNDO_HISTORY) st.undoStack.shift()

  const stack = st.tray[slotIdx]!
  cell.stack = stack.slice()
  st.tray[slotIdx] = null
  st.moves++

  const cascade = resolveCascades(st, cellIdx)

  let refilled = false
  if (!st.tray[0] && !st.tray[1] && !st.tray[2]) {
    st.tray = generateFairTray(st)
    refilled = true
  }

  if (st.clearedTiles >= st.goalTiles) {
    st.won = true
    st.outOfSpace = false
  } else if (countOpenEmptyCells(st) === 0) {
    st.outOfSpace = true
  } else {
    st.outOfSpace = false
  }

  return {
    placed: true,
    slotIdx,
    cellIdx,
    refilled,
    trace: cascade.trace,
    cleared: cascade.cleared,
    points: cascade.points,
    maxCombo: cascade.maxCombo,
    won: st.won,
    outOfSpace: st.outOfSpace,
  }
}

export function stateUndo(st: HoneycombState): UndoResult | null {
  if (!st || st.won || st.undoStack.length === 0) return null
  const snap = st.undoStack.pop()!
  for (let i = 0; i < st.cells.length; i++) {
    st.cells[i].stack = snap.stacks[i].slice()
    st.cells[i].locked = snap.locks[i]
  }
  st.tray = snap.tray.map((t) => (t ? t.slice() : null))
  st.traySeq = snap.traySeq
  st.score = snap.score
  st.clearedTiles = snap.clearedTiles
  st.moves = snap.moves
  st.combo = snap.combo
  st.bestCombo = snap.bestCombo
  st.outOfSpace = countOpenEmptyCells(st) === 0
  // st.rescueUsed is strictly monotonic and NEVER reverted
  return { undone: true, rescueUsed: st.rescueUsed }
}

export function findRescueTargetCell(st: HoneycombState, preferredCell?: number): number {
  if (preferredCell !== undefined && preferredCell >= 0 && preferredCell < st.cells.length) {
    const pc = st.cells[preferredCell]
    if (pc.locked === 0 && pc.stack.length > 0) return preferredCell
  }
  let bestId = -1
  let bestH = 0
  let bestRuns = -1
  for (let i = 0; i < st.cells.length; i++) {
    const c = st.cells[i]
    if (c.locked > 0 || c.stack.length === 0) continue
    const h = c.stack.length
    const runs = countColorRuns(c.stack)
    if (h > bestH || (h === bestH && runs > bestRuns)) {
      bestH = h
      bestRuns = runs
      bestId = i
    }
  }
  return bestId
}

export function stateApplyRescue(st: HoneycombState, preferredCell?: number): RescueResult | null {
  if (!st || st.won || st.rescueUsed) return null
  const targetId = findRescueTargetCell(st, preferredCell)
  let removedCount = 0
  let removedColor = 0
  if (targetId >= 0) {
    removedCount = st.cells[targetId].stack.length
    removedColor = topColor(st.cells[targetId].stack)
    st.cells[targetId].stack = []
  }
  st.tray = generateFairTray(st)
  st.rescueUsed = true
  st.outOfSpace = countOpenEmptyCells(st) === 0
  // Wipe pre-rescue undo history so Undo can never restore removed tiles or revert rescueUsed
  st.undoStack = []
  return {
    rescued: true,
    targetId,
    removedCount,
    removedColor,
    rescueUsed: st.rescueUsed,
    outOfSpace: st.outOfSpace,
  }
}

/**
 * Pure, side-effect-free tactical hint evaluator.
 * Simulates every (available tray slot, empty open hex) placement and ranks by:
 * 1) winsBoard, 2) expectedCleared, 3) expectedCombo, 4) expectedTransfers,
 * 5) matchingNeighbors, 6) central proximity, 7) deterministic slot/cell order.
 */
export function findBestPlacementHint(st: HoneycombState): HintSuggestion | null {
  if (!st || st.won || st.outOfSpace) return null

  let best: (HintSuggestion & { readonly dist: number }) | null = null

  for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
    const stack = st.tray[slotIdx]
    if (!stack || stack.length === 0) continue
    const col = topColor(stack)

    for (let cellIdx = 0; cellIdx < st.cells.length; cellIdx++) {
      const cell = st.cells[cellIdx]
      if (cell.locked > 0 || cell.stack.length > 0) continue

      let matchingNeighbors = 0
      for (let k = 0; k < cell.neighbors.length; k++) {
        const nb = st.cells[cell.neighbors[k]]
        if (nb.locked === 0 && nb.stack.length > 0 && topColor(nb.stack) === col) {
          matchingNeighbors++
        }
      }

      const sim = cloneStateForSimulation(st)
      const res = statePlaceTrayStack(sim, slotIdx, cellIdx)
      if (!res.placed) continue

      const expectedTransfers = res.trace.filter((e) => e.type === 'transfer').length
      const cand = {
        slotIdx,
        cellIdx,
        color: col,
        expectedCleared: res.cleared,
        expectedTransfers,
        expectedCombo: res.maxCombo,
        matchingNeighbors,
        winsBoard: res.won,
        dist: cell.dist,
      }

      if (
        !best ||
        (cand.winsBoard !== best.winsBoard
          ? cand.winsBoard
          : cand.expectedCleared !== best.expectedCleared
            ? cand.expectedCleared > best.expectedCleared
            : cand.expectedCombo !== best.expectedCombo
              ? cand.expectedCombo > best.expectedCombo
              : cand.expectedTransfers !== best.expectedTransfers
                ? cand.expectedTransfers > best.expectedTransfers
                : cand.matchingNeighbors !== best.matchingNeighbors
                  ? cand.matchingNeighbors > best.matchingNeighbors
                  : cand.dist !== best.dist
                    ? cand.dist < best.dist
                    : cand.slotIdx !== best.slotIdx
                      ? cand.slotIdx < best.slotIdx
                      : cand.cellIdx < best.cellIdx)
      ) {
        best = cand
      }
    }
  }

  if (!best) return null
  return {
    slotIdx: best.slotIdx,
    cellIdx: best.cellIdx,
    color: best.color,
    expectedCleared: best.expectedCleared,
    expectedTransfers: best.expectedTransfers,
    expectedCombo: best.expectedCombo,
    matchingNeighbors: best.matchingNeighbors,
    winsBoard: best.winsBoard,
  }
}

/* ==================== PAUSE-SAFE ACCUMULATING RUN TIMER ==================== */

export function createRunTimer(nowMs = 0): RunTimer {
  return { elapsedMs: 0, lastMs: nowMs, running: false }
}

export function updateRunTimer(tm: RunTimer, nowMs: number, active: boolean): number {
  if (tm.running && nowMs > tm.lastMs) {
    tm.elapsedMs += Math.min(nowMs - tm.lastMs, 60000)
  }
  tm.running = Boolean(active)
  tm.lastMs = nowMs
  return Math.floor(tm.elapsedMs / 1000)
}

/* ==================== SCORING, STARS & SHARE CARD ==================== */

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function computeRating(st: HoneycombState, elapsedSec: number): RatingInfo {
  const parBonus =
    elapsedSec <= st.config.parSec
      ? 300
      : Math.max(0, 300 - Math.floor((elapsedSec - st.config.parSec) * 2))
  const pureBonus = st.rescueUsed ? 0 : 250
  const finalScore = st.score + parBonus + pureBonus
  let stars: 1 | 2 | 3 = 1
  if (!st.rescueUsed && elapsedSec <= Math.round(st.config.parSec * 1.35)) stars = 3
  else if (elapsedSec <= Math.round(st.config.parSec * 2.1) || st.bestCombo >= 2) stars = 2
  return { stars, score: finalScore }
}

export function buildShareText(
  st: HoneycombState,
  elapsedSec: number,
  rating: RatingInfo,
): string {
  const head =
    st.mode === 'daily'
      ? `HONEYCOMB HEXA · Daily #${st.dayNumber} (19 Hexes)`
      : `HONEYCOMB HEXA · Level ${st.level} "${st.config.name}" (${st.config.shape} Hexes)`
  const starsStr = '★'.repeat(rating.stars) + '☆'.repeat(3 - rating.stars)
  const combs = '🍯'.repeat(Math.min(5, Math.max(1, st.bestCombo))) + (st.rescueUsed ? ' ✨' : ' 🌿')
  const line2 = `${starsStr} · ${st.clearedTiles}/${st.goalTiles} tiles · ${formatTime(elapsedSec)}`
  const line3 = `${combs} ${rating.score.toLocaleString('en-US')} pts (Max ×${st.bestCombo})`
  return [head, line2, line3, 'quickminigames.site/honeycomb-hexa'].join('\n')
}
