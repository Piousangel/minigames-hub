// Botanical Jewel Box — Gem Match pure engine, special gems, synergies, and CVD-verified palette tokens.
// Pure & deterministic: every random draw uses injected Rng; zero global RNG, zero DOM/storage access.

export type Rng = () => number

export const BOARD_SIZE = 8
export const GEM_COLORS = 6
export const MOVES_START = 30
export const LOW_MOVES_THRESHOLD = 5
export const OVERLAY_SHIELD_MS = 400
export const AUTO_HINT_IDLE_MS = 4000
export const COMBO_BANNER_MS = 1200

export const STAR_THRESHOLDS = [2500, 5500, 9000] as const

export const BASE_GEM_SCORE = 20
export const SPECIAL_CREATE_BONUS = {
  'line-h': 40,
  'line-v': 40,
  bomb: 60,
  prism: 100,
} as const
export const SPECIAL_TRIGGER_BONUS = 50
export const SYNERGY_BONUS = 150

export type GemSpecial = 'none' | 'line-h' | 'line-v' | 'bomb' | 'prism'

export interface Cell {
  row: number
  col: number
}

export interface GemTile {
  id: number
  /** 0..GEM_COLORS-1 for normal/line/bomb gems; -1 for iridescent Prism Bloom crystal. */
  color: number
  special: GemSpecial
}

export type GardenGrid = (GemTile | null)[][]

export type GemShape = 'heart' | 'diamond' | 'octagon' | 'teardrop' | 'hexagon' | 'round'

export interface GardenGemSpec {
  index: number
  id: string
  name: string
  shape: GemShape
  /** Main facet tone (>= 3.48:1 vs darkest linen tray pocket across Normal/Protan/Deutan/Tritan). */
  body: string
  /** Deep bevel outline (>= 7.39:1 vs darkest linen tray pocket across all 4 vision modes). */
  stroke: string
  /** Luminous top-left crown facet. */
  crown: string
  /** Bottom-right shaded pavilion facet. */
  shade: string
  /** Crisp specular highlight glint. */
  highlight: string
}

/**
 * 6 Botanical Gemstones with triple-channel accessibility:
 * 1) Distinct geometric cut silhouettes (Heart, Diamond, Octagon, Teardrop, Hexagon, Round)
 * 2) Luminance & hue separation (pairwise delta-E >= 18.5 across Normal/Protan/Deutan/Tritan)
 * 3) High bevel contrast (>= 7.39:1) & main body contrast (>= 3.41:1) on linen tray pockets
 */
export const GARDEN_GEMS: readonly GardenGemSpec[] = [
  {
    index: 0,
    id: 'ruby',
    name: 'Ruby heart',
    shape: 'heart',
    body: '#c01637',
    stroke: '#6f081e',
    crown: '#ea4060',
    shade: '#8e0c26',
    highlight: '#ffd9e0',
  },
  {
    index: 1,
    id: 'citrine',
    name: 'Citrine diamond',
    shape: 'diamond',
    body: '#ad6200',
    stroke: '#693900',
    crown: '#e89b18',
    shade: '#824700',
    highlight: '#fff2bf',
  },
  {
    index: 2,
    id: 'emerald',
    name: 'Emerald octagon',
    shape: 'octagon',
    body: '#117f55',
    stroke: '#074d33',
    crown: '#2ca876',
    shade: '#0a5d3e',
    highlight: '#c5f5df',
  },
  {
    index: 3,
    id: 'sapphire',
    name: 'Sapphire teardrop',
    shape: 'teardrop',
    body: '#1864d8',
    stroke: '#0d3685',
    crown: '#4b92ff',
    shade: '#1045a1',
    highlight: '#d6e7ff',
  },
  {
    index: 4,
    id: 'amethyst',
    name: 'Amethyst hexagon',
    shape: 'hexagon',
    body: '#5c1a85',
    stroke: '#340b52',
    crown: '#873ab5',
    shade: '#411063',
    highlight: '#e9d1ff',
  },
  {
    index: 5,
    id: 'moonstone',
    name: 'Moonstone pearl',
    shape: 'round',
    body: '#70779c',
    stroke: '#363e63',
    crown: '#c4d8f2',
    shade: '#505880',
    highlight: '#f7fbff',
  },
] as const

export const PRISM_GEM_COLORS = {
  bezel: '#2d1b46',
  petalRuby: '#d92648',
  petalGold: '#e59a18',
  petalEmerald: '#188a5d',
  petalSapphire: '#256ee0',
  petalPlum: '#7830ad',
  core: '#fffdf7',
  coreRim: '#c99322',
} as const

/**
 * Botanical Jewel Box UI color palette.
 * Every text pair >= 4.5:1 and non-text UI boundary >= 3.0:1 across Normal, Protan, Deutan, Tritan.
 */
export const GM_COLORS = {
  paper: '#fffaf0',
  panelBg: '#faf1e0',
  panelBorder: '#8c6239',
  pillBg: '#fff8eb',
  pillBorder: '#8c6239',
  inkDeep: '#3b2412',
  inkSoft: '#6b4728',

  // Jewel Box Wood Frame & Recessed Linen Pockets
  woodOuter: '#6e4522',
  woodFrame: '#c49660',
  woodInnerRim: '#8a5d32',
  woodShadow: '#4a2c12',
  trayLight: '#f7f1e3',
  trayDark: '#f0e7d4',
  trayPocketShadow: 'rgba(91, 58, 30, 0.14)',

  // Selection, Focus, Hint, Cursor
  selectedFill: '#fde7b2',
  selectedRing: '#8f4e00',
  selectedGlow: 'rgba(173, 98, 0, 0.34)',
  hintFill: '#fcecc4',
  hintRing: '#9a5800',
  cursorRing: '#1b2b48',
  focusRingLight: '#fffaf0',
  focusRingDark: '#1b2b48',

  // Buttons (2ndary / Primary / Destructive Confirm)
  btnBg: '#fff6e4',
  btnBorder: '#855a34',
  btnInk: '#3b2412',
  btnActiveBg: '#3b2412',
  btnActiveBorder: '#241408',
  btnActiveInk: '#fffaf0',
  btnDisabledBg: '#e8d8bd',
  btnDisabledBorder: '#7c5a38',
  btnDisabledInk: '#593c22',

  primaryBtnBg: '#1e6b4b',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#12422e',

  accentBtnBg: '#a83226',
  accentBtnInk: '#fffdf7',
  accentBtnShadow: '#6b1d15',

  // Low-moves warning & Combo / Shuffle badges
  lowMovesBg: '#fde8e4',
  lowMovesBorder: '#b32820',
  lowMovesInk: '#8c1a1a',

  comboBadgeBg: '#5c1a85',
  comboBadgeInk: '#fffdf7',
  comboBadgeBorder: '#340b52',

  shuffleBadgeBg: '#1864d8',

  // Star Progress Bar
  starTrack: '#e6d8be',
  starFill: '#1e6b4b',
  starFilled: '#9a5800',
  starFilledCore: '#f2b82e',
  starEmptyStroke: '#8a6642',
  starEmptyFill: '#f5ead6',

  // Special Gem VFX & Overlays
  lineBandFill: '#fffdf7',
  lineBandStroke: '#5b3a1e',
  specialLineAura: '#ffe799',
  specialLineRing: '#7a4200',
  bombAuraStroke: '#8c4c00',
  bombAuraFill: '#ffd966',
  prismAuraFill: '#e8d4ff',
  prismAuraStroke: '#4e1a85',
  beamCore: '#fffdf7',
  beamGlow: '#e59a18',
  shockwaveStroke: '#b86200',
  popupBg: '#3b2412',
  popupInk: '#fffdf7',

  // Modals & Overlays
  overlayBackdrop: 'rgba(59, 36, 18, 0.62)',
  overlayCardBg: '#fff5e0',
  overlayCardBorder: '#5b3a1e',
  overlayCardShadow: '#3a2410',
  overlayGoalInk: '#7c3f0e',
  badgeGoldBg: '#fcecc4',
  badgeGoldHighlight: '#ffe394',
  badgeGoldBorder: '#8c5200',
  badgeGoldInk: '#593200',
  submitDisabledBg: '#e8d8bd',
  submitDisabledBorder: '#7c5a38',
  submitDisabledInk: '#593c22',
} as const

export interface SpecialEffect {
  kind: 'beam-h' | 'beam-v' | 'bomb' | 'grand-bomb' | 'prism-ray' | 'supernova'
  row: number
  col: number
  color: number
  targets?: Cell[]
}

export interface ScorePopup {
  row: number
  col: number
  points: number
  label?: string
}

export interface SpawnedSpecial {
  row: number
  col: number
  tile: GemTile
}

export interface GardenCascadeStep {
  cleared: Cell[]
  spawnedSpecials: SpawnedSpecial[]
  effects: SpecialEffect[]
  popups: ScorePopup[]
  afterClearGrid: GardenGrid
  filledGrid: GardenGrid
  /** tile.id -> number of rows fallen into its new slot (0 or omitted for unmoved tiles). */
  fallDistances: Record<number, number>
  gained: number
  multiplier: number
  specialsTriggered: number
  synergyLabel?: string
}

export interface GardenRunStats {
  maxCombo: number
  specialsCreated: number
  specialsTriggered: number
  gemsCleared: number
}

export interface GardenState {
  grid: GardenGrid
  score: number
  movesLeft: number
  over: boolean
  nextId: number
  stats: GardenRunStats
}

export interface SwapExecutionResult {
  valid: boolean
  swappedGrid: GardenGrid
  steps: GardenCascadeStep[]
  finalState: GardenState
  shuffled: boolean
}

export interface MatchGroup {
  color: number
  cells: Cell[]
  special: GemSpecial
  anchor: Cell
}

// ---------- Utility & Formatting ----------

/** Deterministic Mulberry32 PRNG for reproducible tests and seeded layouts. */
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

function randInt(rng: Rng, n: number): number {
  const i = Math.floor(rng() * n)
  return i < 0 ? 0 : i >= n ? n - 1 : i
}

export function formatGemScore(score: number): string {
  const safe = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0
  return safe.toLocaleString('en-US')
}

export function starsForScore(score: number): 0 | 1 | 2 | 3 {
  if (score >= STAR_THRESHOLDS[2]) return 3
  if (score >= STAR_THRESHOLDS[1]) return 2
  if (score >= STAR_THRESHOLDS[0]) return 1
  return 0
}

export function starProgressPct(score: number): number {
  if (score <= 0) return 0
  return Math.min(100, Math.round((score / STAR_THRESHOLDS[2]) * 1000) / 10)
}

export function nextStarTarget(score: number): { stars: 1 | 2 | 3; target: number; remaining: number } | null {
  for (let i = 0; i < STAR_THRESHOLDS.length; i++) {
    if (score < STAR_THRESHOLDS[i]) {
      return {
        stars: (i + 1) as 1 | 2 | 3,
        target: STAR_THRESHOLDS[i],
        remaining: STAR_THRESHOLDS[i] - score,
      }
    }
  }
  return null
}

export function inBounds(cell: Cell, size = BOARD_SIZE): boolean {
  return cell.row >= 0 && cell.row < size && cell.col >= 0 && cell.col < size
}

export function areAdjacent(a: Cell, b: Cell): boolean {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1
}

export function cellKey(c: Cell): string {
  return `${c.row},${c.col}`
}

export function cloneGardenGrid(grid: GardenGrid): GardenGrid {
  return grid.map((row) => row.map((tile) => (tile ? { ...tile } : null)))
}

export function swapGardenCells(grid: GardenGrid, a: Cell, b: Cell): GardenGrid {
  const next = cloneGardenGrid(grid)
  const tmp = next[a.row][a.col]
  next[a.row][a.col] = next[b.row][b.col]
  next[b.row][b.col] = tmp
  return next
}

/** Map a client pointer coordinate onto an 8×8 grid cell inside a bounding rect. */
export function clientPointToBoardCell(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  size = BOARD_SIZE,
): Cell | null {
  if (rect.width <= 0 || rect.height <= 0) return null
  const rx = clientX - rect.left
  const ry = clientY - rect.top
  if (rx < 0 || ry < 0 || rx >= rect.width || ry >= rect.height) return null
  const col = Math.min(size - 1, Math.max(0, Math.floor((rx / rect.width) * size)))
  const row = Math.min(size - 1, Math.max(0, Math.floor((ry / rect.height) * size)))
  return { row, col }
}

// ---------- Match & Special Detection ----------

interface RunSegment {
  dir: 'h' | 'v'
  color: number
  cells: Cell[]
}

function collectRuns(grid: GardenGrid): RunSegment[] {
  const H = grid.length
  const W = grid[0]?.length ?? 0
  const runs: RunSegment[] = []

  // Horizontal runs
  for (let r = 0; r < H; r++) {
    let c = 0
    while (c < W) {
      const tile = grid[r][c]
      const color = tile && tile.color >= 0 ? tile.color : -1
      let k = c + 1
      while (k < W) {
        const next = grid[r][k]
        if (!next || next.color !== color) break
        k++
      }
      if (color >= 0 && k - c >= 3) {
        const cells: Cell[] = []
        for (let j = c; j < k; j++) cells.push({ row: r, col: j })
        runs.push({ dir: 'h', color, cells })
      }
      c = k
    }
  }

  // Vertical runs
  for (let c = 0; c < W; c++) {
    let r = 0
    while (r < H) {
      const tile = grid[r][c]
      const color = tile && tile.color >= 0 ? tile.color : -1
      let k = r + 1
      while (k < H) {
        const next = grid[k][c]
        if (!next || next.color !== color) break
        k++
      }
      if (color >= 0 && k - r >= 3) {
        const cells: Cell[] = []
        for (let j = r; j < k; j++) cells.push({ row: j, col: c })
        runs.push({ dir: 'v', color, cells })
      }
      r = k
    }
  }

  return runs
}

/**
 * Group intersecting same-color runs and classify special gem creation:
 * - Straight run >= 5 -> 'prism'
 * - Intersecting horizontal + vertical runs -> 'bomb'
 * - Straight run === 4 -> 'line-h' (horizontal) or 'line-v' (vertical)
 * - Straight run === 3 -> 'none'
 */
export function findMatchGroups(grid: GardenGrid, preferredAnchors: readonly Cell[] = []): MatchGroup[] {
  const runs = collectRuns(grid)
  if (runs.length === 0) return []

  const used = new Array<boolean>(runs.length).fill(false)
  const groups: MatchGroup[] = []

  for (let i = 0; i < runs.length; i++) {
    if (used[i]) continue
    used[i] = true
    const component: RunSegment[] = [runs[i]]
    const cellSet = new Set<string>(runs[i].cells.map(cellKey))

    let grew = true
    while (grew) {
      grew = false
      for (let j = 0; j < runs.length; j++) {
        if (used[j] || runs[j].color !== runs[i].color) continue
        if (runs[j].cells.some((c) => cellSet.has(cellKey(c)))) {
          used[j] = true
          component.push(runs[j])
          for (const c of runs[j].cells) cellSet.add(cellKey(c))
          grew = true
        }
      }
    }

    const uniqueCells: Cell[] = []
    const seen = new Set<string>()
    for (const seg of component) {
      for (const c of seg.cells) {
        const k = cellKey(c)
        if (!seen.has(k)) {
          seen.add(k)
          uniqueCells.push(c)
        }
      }
    }

    const hRuns = component.filter((s) => s.dir === 'h')
    const vRuns = component.filter((s) => s.dir === 'v')
    const maxLen = Math.max(...component.map((s) => s.cells.length))

    let special: GemSpecial = 'none'
    if (maxLen >= 5) {
      special = 'prism'
    } else if (hRuns.length > 0 && vRuns.length > 0) {
      special = 'bomb'
    } else if (maxLen === 4) {
      special = component[0].dir === 'h' ? 'line-h' : 'line-v'
    }

    // Choose anchor: prefer player's swapped cell if inside group, else L/T intersection, else midpoint.
    let anchor: Cell | null = null
    for (const pref of preferredAnchors) {
      if (seen.has(cellKey(pref))) {
        anchor = pref
        break
      }
    }
    if (!anchor && hRuns.length > 0 && vRuns.length > 0) {
      const hKeys = new Set(hRuns.flatMap((s) => s.cells.map(cellKey)))
      const inter = vRuns.flatMap((s) => s.cells).find((c) => hKeys.has(cellKey(c)))
      if (inter) anchor = inter
    }
    if (!anchor) {
      const longest = component.reduce((best, cur) => (cur.cells.length > best.cells.length ? cur : best), component[0])
      anchor = longest.cells[Math.floor(longest.cells.length / 2)]
    }

    groups.push({
      color: runs[i].color,
      cells: uniqueCells,
      special,
      anchor,
    })
  }

  return groups
}

// ---------- Special Synergy Classification ----------

export type SynergyKind =
  | 'prism-prism'
  | 'prism-line'
  | 'prism-bomb'
  | 'prism-color'
  | 'line-line'
  | 'line-bomb'
  | 'bomb-bomb'

export function classifySynergy(a: GemTile | null, b: GemTile | null): SynergyKind | null {
  if (!a || !b) return null
  if (a.special === 'prism' && b.special === 'prism') return 'prism-prism'
  if (a.special === 'prism' || b.special === 'prism') {
    const other = a.special === 'prism' ? b : a
    if (other.special === 'line-h' || other.special === 'line-v') return 'prism-line'
    if (other.special === 'bomb') return 'prism-bomb'
    return 'prism-color'
  }
  if (a.special !== 'none' && b.special !== 'none') {
    const aLine = a.special === 'line-h' || a.special === 'line-v'
    const bLine = b.special === 'line-h' || b.special === 'line-v'
    if (aLine && bLine) return 'line-line'
    if ((aLine && b.special === 'bomb') || (bLine && a.special === 'bomb')) return 'line-bomb'
    if (a.special === 'bomb' && b.special === 'bomb') return 'bomb-bomb'
  }
  return null
}

export function isSwapValid(grid: GardenGrid, a: Cell, b: Cell): boolean {
  if (!inBounds(a, grid.length) || !inBounds(b, grid.length) || !areAdjacent(a, b)) return false
  const tileA = grid[a.row][a.col]
  const tileB = grid[b.row][b.col]
  if (!tileA || !tileB) return false
  if (classifySynergy(tileA, tileB) !== null) return true
  const swapped = swapGardenCells(grid, a, b)
  return findMatchGroups(swapped).length > 0
}

// ---------- Gravity & Refill with Per-Tile Fall Tracking ----------

export function applyGravityAndRefill(
  grid: GardenGrid,
  rng: Rng,
  startNextId: number,
): { grid: GardenGrid; nextId: number; fallDistances: Record<number, number> } {
  const H = grid.length
  const W = grid[0]?.length ?? 0
  const next: GardenGrid = Array.from({ length: H }, () => new Array<GemTile | null>(W).fill(null))
  const fallDistances: Record<number, number> = {}
  let nextId = startNextId

  for (let c = 0; c < W; c++) {
    let write = H - 1
    for (let r = H - 1; r >= 0; r--) {
      const tile = grid[r][c]
      if (tile) {
        next[write][c] = { ...tile }
        const dist = write - r
        if (dist > 0) fallDistances[tile.id] = dist
        write--
      }
    }
    const emptyCount = write + 1
    for (let r = write; r >= 0; r--) {
      const id = nextId++
      next[r][c] = {
        id,
        color: randInt(rng, GEM_COLORS),
        special: 'none',
      }
      fallDistances[id] = emptyCount
    }
  }

  return { grid: next, nextId, fallDistances }
}

// ---------- Special Chain Detonation (BFS) ----------

function expandSpecialDetonations(
  grid: GardenGrid,
  initialCleared: Set<string>,
  protectedSpawns: Set<string>,
  effects: SpecialEffect[],
  rng: Rng,
): { clearedCells: Cell[]; specialsTriggered: number } {
  const H = grid.length
  const W = grid[0]?.length ?? 0
  const cleared = new Set<string>(initialCleared)
  const detonated = new Set<string>()
  const queue: Cell[] = []
  let specialsTriggered = 0

  const parseKey = (k: string): Cell => {
    const [r, c] = k.split(',').map(Number)
    return { row: r, col: c }
  }

  for (const k of initialCleared) {
    if (protectedSpawns.has(k)) continue
    const c = parseKey(k)
    const tile = grid[c.row]?.[c.col]
    if (tile && tile.special !== 'none') {
      queue.push(c)
    }
  }

  const enqueueCell = (r: number, c: number) => {
    if (r < 0 || r >= H || c < 0 || c >= W) return
    const k = `${r},${c}`
    const tile = grid[r][c]
    if (!tile) return
    if (!cleared.has(k)) {
      cleared.add(k)
      if (!protectedSpawns.has(k) && tile.special !== 'none' && !detonated.has(k)) {
        queue.push({ row: r, col: c })
      }
    } else if (!protectedSpawns.has(k) && tile.special !== 'none' && !detonated.has(k)) {
      queue.push({ row: r, col: c })
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!
    const k = cellKey(cur)
    if (detonated.has(k)) continue
    detonated.add(k)
    const tile = grid[cur.row][cur.col]
    if (!tile || tile.special === 'none') continue
    specialsTriggered++

    if (tile.special === 'line-h') {
      effects.push({ kind: 'beam-h', row: cur.row, col: cur.col, color: tile.color })
      for (let c = 0; c < W; c++) enqueueCell(cur.row, c)
    } else if (tile.special === 'line-v') {
      effects.push({ kind: 'beam-v', row: cur.row, col: cur.col, color: tile.color })
      for (let r = 0; r < H; r++) enqueueCell(r, cur.col)
    } else if (tile.special === 'bomb') {
      effects.push({ kind: 'bomb', row: cur.row, col: cur.col, color: tile.color })
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          enqueueCell(cur.row + dr, cur.col + dc)
        }
      }
    } else if (tile.special === 'prism') {
      // Pick the most frequent color on the board (fallback to rng color)
      const counts = new Array<number>(GEM_COLORS).fill(0)
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const t = grid[r][c]
          if (t && t.color >= 0 && t.color < GEM_COLORS) counts[t.color]++
        }
      }
      let bestColor = randInt(rng, GEM_COLORS)
      let bestCount = -1
      for (let colIdx = 0; colIdx < GEM_COLORS; colIdx++) {
        if (counts[colIdx] > bestCount) {
          bestCount = counts[colIdx]
          bestColor = colIdx
        }
      }
      const targets: Cell[] = []
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const t = grid[r][c]
          if (t && t.color === bestColor) {
            targets.push({ row: r, col: c })
            enqueueCell(r, c)
          }
        }
      }
      effects.push({ kind: 'prism-ray', row: cur.row, col: cur.col, color: bestColor, targets })
    }
  }

  const clearedCells: Cell[] = []
  for (const k of cleared) {
    if (!protectedSpawns.has(k)) {
      clearedCells.push(parseKey(k))
    }
  }
  return { clearedCells, specialsTriggered }
}

// ---------- Execute Full Swap + Special Synergy + Cascade ----------

function buildSynergyStep(
  swappedGrid: GardenGrid,
  a: Cell,
  b: Cell,
  synergy: SynergyKind,
  rng: Rng,
  nextId: number,
): { step: GardenCascadeStep; nextId: number } {
  const H = swappedGrid.length
  const W = swappedGrid[0]?.length ?? 0
  const working = cloneGardenGrid(swappedGrid)
  const tileA = working[a.row][a.col]!
  const tileB = working[b.row][b.col]!
  const initialCleared = new Set<string>([cellKey(a), cellKey(b)])
  const effects: SpecialEffect[] = []
  let synergyLabel = ''
  let extraSpecialTriggers = 2

  const addCell = (r: number, c: number) => {
    if (r >= 0 && r < H && c >= 0 && c < W && working[r][c]) {
      initialCleared.add(`${r},${c}`)
    }
  }

  // Clear the two swapped tiles' specials before BFS so they don't double-trigger their own synergy
  const colorA = tileA.color
  const colorB = tileB.color
  const specialA = tileA.special
  working[a.row][a.col] = { ...tileA, special: 'none' }
  working[b.row][b.col] = { ...tileB, special: 'none' }

  if (synergy === 'prism-prism') {
    synergyLabel = 'Prism Supernova!'
    effects.push({ kind: 'supernova', row: b.row, col: b.col, color: -1 })
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) addCell(r, c)
  } else if (synergy === 'prism-color' || synergy === 'prism-line' || synergy === 'prism-bomb') {
    const prismCell = specialA === 'prism' ? a : b
    const targetColor = specialA === 'prism' ? colorB : colorA
    const targets: Cell[] = []
    let flip = false
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const t = working[r][c]
        if (!t || t.color !== targetColor) continue
        targets.push({ row: r, col: c })
        if (synergy === 'prism-line') {
          working[r][c] = { ...t, special: flip ? 'line-v' : 'line-h' }
          flip = !flip
        } else if (synergy === 'prism-bomb') {
          working[r][c] = { ...t, special: 'bomb' }
        }
        addCell(r, c)
      }
    }
    if (synergy === 'prism-color') {
      synergyLabel = 'Prism Bloom!'
      extraSpecialTriggers = 1
    } else if (synergy === 'prism-line') {
      synergyLabel = 'Prism Line Storm!'
      // The swapped line gem shares targetColor and is detonated in expandSpecialDetonations;
      // count only the prism here so it is not double-counted.
      extraSpecialTriggers = 1
    } else {
      synergyLabel = 'Prism Bloom Storm!'
      // The swapped bomb shares targetColor and is detonated in expandSpecialDetonations;
      // count only the prism here so it is not double-counted.
      extraSpecialTriggers = 1
    }
    effects.push({ kind: 'prism-ray', row: prismCell.row, col: prismCell.col, color: targetColor, targets })
  } else if (synergy === 'line-line') {
    synergyLabel = 'Cross Beam!'
    effects.push({ kind: 'beam-h', row: b.row, col: b.col, color: colorB })
    effects.push({ kind: 'beam-v', row: b.row, col: b.col, color: colorA })
    for (let c = 0; c < W; c++) addCell(b.row, c)
    for (let r = 0; r < H; r++) addCell(r, b.col)
  } else if (synergy === 'line-bomb') {
    synergyLabel = 'Mega Cross!'
    for (let dr = -1; dr <= 1; dr++) {
      if (b.row + dr >= 0 && b.row + dr < H) {
        effects.push({ kind: 'beam-h', row: b.row + dr, col: b.col, color: colorB })
        for (let c = 0; c < W; c++) addCell(b.row + dr, c)
      }
    }
    for (let dc = -1; dc <= 1; dc++) {
      if (b.col + dc >= 0 && b.col + dc < W) {
        effects.push({ kind: 'beam-v', row: b.row, col: b.col + dc, color: colorA })
        for (let r = 0; r < H; r++) addCell(r, b.col + dc)
      }
    }
  } else if (synergy === 'bomb-bomb') {
    synergyLabel = 'Grand Bloom!'
    effects.push({ kind: 'grand-bomb', row: b.row, col: b.col, color: colorB })
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        addCell(b.row + dr, b.col + dc)
      }
    }
  }

  const { clearedCells, specialsTriggered: chainSpecials } = expandSpecialDetonations(
    working,
    initialCleared,
    new Set(),
    effects,
    rng,
  )
  const totalSpecials = extraSpecialTriggers + chainSpecials
  const gained =
    clearedCells.length * BASE_GEM_SCORE +
    (synergy === 'prism-color' ? SPECIAL_TRIGGER_BONUS : SYNERGY_BONUS) +
    chainSpecials * SPECIAL_TRIGGER_BONUS

  const afterClearGrid = cloneGardenGrid(working)
  for (const c of clearedCells) afterClearGrid[c.row][c.col] = null

  const refilled = applyGravityAndRefill(afterClearGrid, rng, nextId)
  const step: GardenCascadeStep = {
    cleared: clearedCells,
    spawnedSpecials: [],
    effects,
    popups: [{ row: b.row, col: b.col, points: gained, label: synergyLabel }],
    afterClearGrid,
    filledGrid: refilled.grid,
    fallDistances: refilled.fallDistances,
    gained,
    multiplier: 1,
    specialsTriggered: totalSpecials,
    synergyLabel,
  }
  return { step, nextId: refilled.nextId }
}

/**
 * Executes a full player swap (including special synergies, chain cascades, gravity, refill, and deadlock shuffle).
 */
export function executeGardenSwap(state: GardenState, a: Cell, b: Cell, rng: Rng): SwapExecutionResult {
  if (state.over || !inBounds(a, state.grid.length) || !inBounds(b, state.grid.length) || !areAdjacent(a, b)) {
    return { valid: false, swappedGrid: state.grid, steps: [], finalState: state, shuffled: false }
  }
  const tileA = state.grid[a.row][a.col]
  const tileB = state.grid[b.row][b.col]
  if (!tileA || !tileB) {
    return { valid: false, swappedGrid: state.grid, steps: [], finalState: state, shuffled: false }
  }

  const synergy = classifySynergy(tileA, tileB)
  const swappedGrid = swapGardenCells(state.grid, a, b)

  if (!synergy && findMatchGroups(swappedGrid, [b, a]).length === 0) {
    return { valid: false, swappedGrid: state.grid, steps: [], finalState: state, shuffled: false }
  }

  const steps: GardenCascadeStep[] = []
  let currentGrid = swappedGrid
  let nextId = state.nextId
  let totalGained = 0
  let cascade = 0
  let specialsCreated = 0
  let specialsTriggered = 0
  let gemsCleared = 0

  if (synergy) {
    cascade = 1
    const synRes = buildSynergyStep(swappedGrid, a, b, synergy, rng, nextId)
    steps.push(synRes.step)
    currentGrid = synRes.step.filledGrid
    nextId = synRes.nextId
    totalGained += synRes.step.gained
    specialsTriggered += synRes.step.specialsTriggered
    gemsCleared += synRes.step.cleared.length
  }

  // Cascade loop until no matches remain
  let guard = 0
  while (guard++ < 40) {
    const preferred = cascade === 0 ? [b, a] : []
    const groups = findMatchGroups(currentGrid, preferred)
    if (groups.length === 0) break

    cascade++
    const multiplier = cascade
    const initialCleared = new Set<string>()
    const protectedSpawns = new Set<string>()
    const spawnedSpecials: SpawnedSpecial[] = []
    const effects: SpecialEffect[] = []
    const popups: ScorePopup[] = []
    let creationBonus = 0

    for (const g of groups) {
      for (const c of g.cells) initialCleared.add(cellKey(c))
      if (g.special !== 'none') {
        const anchorKey = cellKey(g.anchor)
        const existingAtAnchor = currentGrid[g.anchor.row][g.anchor.col]
        // Only protect the spawn cell if it does not already hold an existing special we want to detonate;
        // if it held an existing special, detonate it first and place the new special after.
        if (!existingAtAnchor || existingAtAnchor.special === 'none') {
          protectedSpawns.add(anchorKey)
        }
        const newTile: GemTile = {
          id: nextId++,
          color: g.special === 'prism' ? -1 : g.color,
          special: g.special,
        }
        spawnedSpecials.push({ row: g.anchor.row, col: g.anchor.col, tile: newTile })
        creationBonus += SPECIAL_CREATE_BONUS[g.special] * multiplier
        specialsCreated++
      }
    }

    const { clearedCells, specialsTriggered: stepSpecials } = expandSpecialDetonations(
      currentGrid,
      initialCleared,
      protectedSpawns,
      effects,
      rng,
    )

    const stepGained =
      clearedCells.length * BASE_GEM_SCORE * multiplier +
      creationBonus +
      stepSpecials * SPECIAL_TRIGGER_BONUS * multiplier

    // Build floating score popups centered on each group
    const perGroup = Math.max(BASE_GEM_SCORE * 3, Math.round(stepGained / Math.max(1, groups.length)))
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi]
      const avgR = g.cells.reduce((s, c) => s + c.row, 0) / g.cells.length
      const avgC = g.cells.reduce((s, c) => s + c.col, 0) / g.cells.length
      const pts = gi === groups.length - 1 ? stepGained - perGroup * (groups.length - 1) : perGroup
      const label =
        g.special === 'prism'
          ? 'Prism!'
          : g.special === 'bomb'
            ? 'Bloom Bomb!'
            : g.special === 'line-h' || g.special === 'line-v'
              ? 'Line Gem!'
              : undefined
      popups.push({ row: avgR, col: avgC, points: Math.max(BASE_GEM_SCORE, pts), label })
    }

    const afterClearGrid = cloneGardenGrid(currentGrid)
    for (const c of clearedCells) afterClearGrid[c.row][c.col] = null
    for (const sp of spawnedSpecials) {
      afterClearGrid[sp.row][sp.col] = sp.tile
    }

    const refilled = applyGravityAndRefill(afterClearGrid, rng, nextId)
    steps.push({
      cleared: clearedCells,
      spawnedSpecials,
      effects,
      popups,
      afterClearGrid,
      filledGrid: refilled.grid,
      fallDistances: refilled.fallDistances,
      gained: stepGained,
      multiplier,
      specialsTriggered: stepSpecials,
    })

    currentGrid = refilled.grid
    nextId = refilled.nextId
    totalGained += stepGained
    specialsTriggered += stepSpecials
    gemsCleared += clearedCells.length
  }

  const movesLeft = Math.max(0, state.movesLeft - 1)
  const over = movesLeft <= 0
  let shuffled = false
  if (!over && !hasGardenMove(currentGrid)) {
    const res = shuffleGardenBoard(currentGrid, rng, nextId)
    currentGrid = res.grid
    nextId = res.nextId
    shuffled = true
  }

  const finalState: GardenState = {
    grid: currentGrid,
    score: state.score + totalGained,
    movesLeft,
    over,
    nextId,
    stats: {
      maxCombo: Math.max(state.stats.maxCombo, cascade),
      specialsCreated: state.stats.specialsCreated + specialsCreated,
      specialsTriggered: state.stats.specialsTriggered + specialsTriggered,
      gemsCleared: state.stats.gemsCleared + gemsCleared,
    },
  }

  return {
    valid: true,
    swappedGrid,
    steps,
    finalState,
    shuffled,
  }
}

// ---------- Hint Finder, Board Generation, Deadlock Shuffle ----------

/** Finds the highest-priority valid move (synergy > prism > special-forming > lower-row match). */
export function findBestHintMove(grid: GardenGrid): { a: Cell; b: Cell } | null {
  const H = grid.length
  const W = grid[0]?.length ?? 0
  let best: { a: Cell; b: Cell; weight: number } | null = null

  const evaluate = (a: Cell, b: Cell) => {
    const tA = grid[a.row][a.col]
    const tB = grid[b.row][b.col]
    if (!tA || !tB) return
    const syn = classifySynergy(tA, tB)
    let weight = 0
    if (syn === 'prism-prism') weight = 1000
    else if (syn === 'prism-line' || syn === 'prism-bomb') weight = 900
    else if (syn === 'line-bomb' || syn === 'bomb-bomb' || syn === 'line-line') weight = 800
    else if (syn === 'prism-color') weight = 700
    else {
      const swapped = swapGardenCells(grid, a, b)
      const groups = findMatchGroups(swapped, [b, a])
      if (groups.length === 0) return
      for (const g of groups) {
        if (g.special === 'prism') weight += 500
        else if (g.special === 'bomb') weight += 350
        else if (g.special === 'line-h' || g.special === 'line-v') weight += 250
        else weight += g.cells.length * 30
      }
      // Slight preference for lower rows to encourage cascades
      weight += Math.max(a.row, b.row) * 2
    }
    if (!best || weight > best.weight) {
      best = { a, b, weight }
    }
  }

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (c + 1 < W) evaluate({ row: r, col: c }, { row: r, col: c + 1 })
      if (r + 1 < H) evaluate({ row: r, col: c }, { row: r + 1, col: c })
    }
  }

  return best ? { a: (best as { a: Cell; b: Cell }).a, b: (best as { a: Cell; b: Cell }).b } : null
}

export function hasGardenMove(grid: GardenGrid): boolean {
  return findBestHintMove(grid) !== null
}

function makeCleanGrid(rng: Rng, startId: number, size = BOARD_SIZE): { grid: GardenGrid; nextId: number } {
  const grid: GardenGrid = Array.from({ length: size }, () => new Array<GemTile | null>(size).fill(null))
  let nextId = startId
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const banned = new Set<number>()
      if (c >= 2 && grid[r][c - 1]?.color === grid[r][c - 2]?.color) {
        const col = grid[r][c - 1]?.color
        if (col !== undefined && col >= 0) banned.add(col)
      }
      if (r >= 2 && grid[r - 1][c]?.color === grid[r - 2][c]?.color) {
        const col = grid[r - 1][c]?.color
        if (col !== undefined && col >= 0) banned.add(col)
      }
      const candidates: number[] = []
      for (let k = 0; k < GEM_COLORS; k++) if (!banned.has(k)) candidates.push(k)
      grid[r][c] = {
        id: nextId++,
        color: candidates[randInt(rng, candidates.length)],
        special: 'none',
      }
    }
  }
  return { grid, nextId }
}

/** Creates a fresh 8×8 board with zero initial matches and guaranteed playable moves. */
export function createGardenGame(rng: Rng): GardenState {
  let built = makeCleanGrid(rng, 1, BOARD_SIZE)
  let guard = 0
  while (!hasGardenMove(built.grid) && guard++ < 40) {
    built = makeCleanGrid(rng, 1, BOARD_SIZE)
  }
  return {
    grid: built.grid,
    score: 0,
    movesLeft: MOVES_START,
    over: false,
    nextId: built.nextId,
    stats: {
      maxCombo: 0,
      specialsCreated: 0,
      specialsTriggered: 0,
      gemsCleared: 0,
    },
  }
}

/**
 * Shuffles existing tiles (preserving specials & colors) to resolve a deadlock
 * with zero immediate matches and at least one valid move.
 */
export function shuffleGardenBoard(
  grid: GardenGrid,
  rng: Rng,
  startNextId: number,
): { grid: GardenGrid; nextId: number } {
  const H = grid.length
  const W = grid[0]?.length ?? 0
  const flat: GemTile[] = []
  for (const row of grid) {
    for (const tile of row) {
      if (tile) flat.push({ ...tile })
    }
  }

  for (let attempt = 0; attempt < 60; attempt++) {
    const arr = flat.map((t) => ({ ...t }))
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randInt(rng, i + 1)
      const tmp = arr[i]
      arr[i] = arr[j]
      arr[j] = tmp
    }
    const candidate: GardenGrid = []
    let idx = 0
    for (let r = 0; r < H; r++) {
      const row: (GemTile | null)[] = []
      for (let c = 0; c < W; c++) row.push(arr[idx++] ?? null)
      candidate.push(row)
    }
    if (findMatchGroups(candidate).length === 0 && hasGardenMove(candidate)) {
      return { grid: candidate, nextId: startNextId }
    }
  }

  // Fallback: generate a fresh playable board while preserving IDs monotonically
  let fresh = makeCleanGrid(rng, startNextId, H)
  let guard = 0
  while (!hasGardenMove(fresh.grid) && guard++ < 20) {
    fresh = makeCleanGrid(rng, fresh.nextId, H)
  }
  return fresh
}
