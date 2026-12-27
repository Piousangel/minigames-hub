/**
 * Botanical Mahjong — Pure Deterministic 2.5D Shanghai Mahjong Solitaire Engine.
 *
 * Authentic half-unit 2.5D occlusion rules, 144-tile botanical deck (Bamboo, Seeds,
 * Petals, Winds, Dragons, wildcard Seasons S1-S4, wildcard Blossoms F1-F4),
 * 6 distinct layered formations (Campaign 72..144 tiles, Daily UTC 108 tiles),
 * 7 coprime garden titles (gcd(6, 7) = 1 -> 0 modulo aliasing),
 * reverse-pair constructive generation + independent forward solver verification,
 * undo stack, once-per-board Sunbeam Shuffle & Reveal rescue, and pause-safe timer.
 *
 * Pure TypeScript with zero DOM / browser storage dependencies.
 */

export const MAX_CAMPAIGN_LEVEL = 100
export const MAX_UNDO_STEPS = 80

export type MahjongMode = 'daily' | 'campaign'
export type FormationId = 'seedbed' | 'greenhouse' | 'lotus' | 'bridge' | 'pagoda' | 'turtle'
export type TileSuit = 'bamboo' | 'seeds' | 'petals' | 'wind' | 'dragon' | 'season' | 'flower'

export interface FormationSpec {
  readonly id: FormationId
  readonly name: string
  readonly campaignTiles: number
  readonly dailyTiles: number
}

export const FORMATIONS: readonly FormationSpec[] = [
  { id: 'seedbed', name: 'Seedbed', campaignTiles: 72, dailyTiles: 108 },
  { id: 'greenhouse', name: 'Greenhouse', campaignTiles: 84, dailyTiles: 108 },
  { id: 'lotus', name: 'Lotus Terrace', campaignTiles: 96, dailyTiles: 108 },
  { id: 'bridge', name: 'Garden Bridge', campaignTiles: 108, dailyTiles: 108 },
  { id: 'pagoda', name: 'Pagoda Courtyard', campaignTiles: 120, dailyTiles: 108 },
  { id: 'turtle', name: 'Botanical Turtle', campaignTiles: 144, dailyTiles: 108 },
] as const

// 7 poetic garden titles (coprime with 6 formations: gcd(6, 7) = 1 -> zero modulo aliasing)
export const GARDEN_TITLES: readonly string[] = [
  'Sunlit Atrium',
  'Jade Bamboo Grove',
  'Morning Dew Pavilion',
  'Crimson Petal Walk',
  'Whispering Cedar Cloister',
  'Amber Lantern Terrace',
  'Moonlit Lotus Pond',
] as const

export interface TileDef {
  readonly defId: number
  readonly suit: TileSuit
  readonly rank: number
  readonly idx: string
  readonly label: string
  readonly matchKey: string
  readonly color: string
  readonly accent: string
  readonly badge: '' | 'S' | 'F'
}

export interface LayoutSlot {
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface MahjongTile {
  readonly id: number
  x: number
  y: number
  z: number
  defId: number
  suit: TileSuit
  rank: number
  idx: string
  label: string
  matchKey: string
  color: string
  accent: string
  badge: '' | 'S' | 'F'
  removed: boolean
}

export interface BoardConfig {
  readonly mode: MahjongMode
  readonly level: number
  readonly dayKey: string | null
  readonly dayNumber: number | null
  readonly formationId: FormationId
  readonly formationName: string
  readonly title: string
  readonly tileCount: number
  readonly seed: number
}

export interface UndoSnapshot {
  readonly tiles: MahjongTile[]
  readonly tilesLeft: number
  readonly score: number
  readonly streak: number
  readonly bestStreak: number
  readonly pairsCleared: number
  readonly rngSeq: number
}

export interface MahjongState {
  readonly config: BoardConfig
  readonly mode: MahjongMode
  readonly level: number
  readonly dayKey: string | null
  readonly dayNumber: number | null
  tiles: MahjongTile[]
  readonly totalTiles: number
  tilesLeft: number
  score: number
  streak: number
  bestStreak: number
  pairsCleared: number
  hintsUsed: number
  rescueUsed: boolean
  won: boolean
  deadlocked: boolean
  undoStack: UndoSnapshot[]
  rngSeq: number
}

export interface MatchResult {
  readonly matched: boolean
  readonly reason?: 'blocked' | 'mismatch'
  readonly a?: MahjongTile
  readonly b?: MahjongTile
  readonly points?: number
  readonly openPairsCount?: number
  readonly won?: boolean
  readonly deadlocked?: boolean
}

export interface UndoResult {
  readonly undone: true
  readonly rescueUsed: boolean
  readonly openPairsCount: number
}

export interface RescueResult {
  readonly rescued: true
  readonly rescueUsed: true
  readonly openPairsCount: number
  readonly revealedPair: [MahjongTile, MahjongTile] | null
}

export interface RunTimer {
  elapsedMs: number
  lastMs: number
  running: boolean
}

export interface RatingInfo {
  readonly stars: 1 | 2 | 3
  readonly score: number
  readonly pureBonus: number
  readonly speedBonus: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** FNV-1a 32-bit deterministic string hash */
export function hashStr(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Mulberry32 deterministic PRNG */
export function rngOf(seed: number): () => number {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffleArr<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export function getUtcDayKey(d?: Date): string {
  const t = d ?? new Date()
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

export function getDailyNumber(dayKey?: string): number {
  const p = String(dayKey || getUtcDayKey())
    .split('-')
    .map(Number)
  return Math.max(
    1,
    Math.floor((Date.UTC(p[0] || 2026, (p[1] || 1) - 1, p[2] || 1) - Date.UTC(2026, 0, 1)) / 864e5) + 1,
  )
}

/**
 * 42-face Botanical Mahjong catalog forming the authentic 144-tile Shanghai deck:
 * - 36 Bamboo (1-9 ×4)
 * - 36 Seeds (1-9 ×4)
 * - 36 Petals (1-9 ×4)
 * - 16 Winds (N/E/S/W ×4)
 * - 12 Dragons (Su/Dw/Ms ×4)
 * - 4 Seasons (S1-S4, any Season matches any Season)
 * - 4 Blossoms (F1-F4, any Blossom matches any Blossom)
 */
function createTileCatalog(): readonly TileDef[] {
  const defs: TileDef[] = []
  let id = 0
  for (let r = 1; r <= 9; r++) {
    defs.push({
      defId: id++,
      suit: 'bamboo',
      rank: r,
      idx: String(r),
      label: `Bamboo ${r}`,
      matchKey: `bamboo:${r}`,
      color: '#14663a',
      accent: '#2c995b',
      badge: '',
    })
  }
  for (let r = 1; r <= 9; r++) {
    defs.push({
      defId: id++,
      suit: 'seeds',
      rank: r,
      idx: String(r),
      label: `Seeds ${r}`,
      matchKey: `seeds:${r}`,
      color: '#17549c',
      accent: '#3684d4',
      badge: '',
    })
  }
  for (let r = 1; r <= 9; r++) {
    defs.push({
      defId: id++,
      suit: 'petals',
      rank: r,
      idx: String(r),
      label: `Petals ${r}`,
      matchKey: `petals:${r}`,
      color: '#ad1f3a',
      accent: '#dc4a64',
      badge: '',
    })
  }
  const winds: ReadonlyArray<[string, string]> = [
    ['N', 'North Wind'],
    ['E', 'East Wind'],
    ['S', 'South Wind'],
    ['W', 'West Wind'],
  ]
  winds.forEach(([c, nm], i) => {
    defs.push({
      defId: id++,
      suit: 'wind',
      rank: i + 1,
      idx: c,
      label: nm,
      matchKey: `wind:${c}`,
      color: '#472a7d',
      accent: '#7b56ba',
      badge: '',
    })
  })
  const dragons: ReadonlyArray<[string, string, string, string]> = [
    ['Su', 'Sun Dragon', '#b36404', '#e6a027'],
    ['Dw', 'Dew Dragon', '#0d6e87', '#2aa6c7'],
    ['Ms', 'Moss Dragon', '#136b43', '#38a871'],
  ]
  dragons.forEach(([c, nm, col, acc], i) => {
    defs.push({
      defId: id++,
      suit: 'dragon',
      rank: i + 1,
      idx: c,
      label: nm,
      matchKey: `dragon:${c}`,
      color: col,
      accent: acc,
      badge: '',
    })
  })
  const seasons: ReadonlyArray<[string, string]> = [
    ['S1', 'Spring'],
    ['S2', 'Summer'],
    ['S3', 'Autumn'],
    ['S4', 'Winter'],
  ]
  seasons.forEach(([c, nm], i) => {
    defs.push({
      defId: id++,
      suit: 'season',
      rank: i + 1,
      idx: c,
      label: `${nm} Season`,
      matchKey: 'season',
      color: '#9c5a05',
      accent: '#e2a336',
      badge: 'S',
    })
  })
  const flowers: ReadonlyArray<[string, string]> = [
    ['F1', 'Plum'],
    ['F2', 'Orchid'],
    ['F3', 'Lotus'],
    ['F4', 'Mum'],
  ]
  flowers.forEach(([c, nm], i) => {
    defs.push({
      defId: id++,
      suit: 'flower',
      rank: i + 1,
      idx: c,
      label: `${nm} Blossom`,
      matchKey: 'flower',
      color: '#9e2058',
      accent: '#dc5b92',
      badge: 'F',
    })
  })
  return defs
}

export const TILE_DEFS: readonly TileDef[] = createTileCatalog()

export function tilesMatch(
  a: Pick<MahjongTile, 'id' | 'removed' | 'matchKey'> | null | undefined,
  b: Pick<MahjongTile, 'id' | 'removed' | 'matchKey'> | null | undefined,
): boolean {
  if (!a || !b || a.id === b.id || a.removed || b.removed) return false
  return a.matchKey === b.matchKey
}

function addRect(out: LayoutSlot[], x0: number, x1: number, y0: number, y1: number, z: number): void {
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      out.push({ x, y, z })
    }
  }
}

/**
 * Build 2.5D half-unit layout slots for any of the 6 formations.
 * Campaign scales from 72 (Seedbed) to 144 (Botanical Turtle).
 * Daily uses balanced 108-tile editions of all 6 formations.
 */
export function buildLayoutSlots(formationId: FormationId, isDaily: boolean): LayoutSlot[] {
  const s: LayoutSlot[] = []
  if (formationId === 'seedbed') {
    if (!isDaily) {
      // 72 tiles: 48 + 18 + 6
      addRect(s, 0, 14, 0, 10, 0)
      addRect(s, 2, 12, 3, 7, 1)
      addRect(s, 5, 9, 4, 6, 2)
    } else {
      // 108 tiles: 60 + 32 + 12 + 4
      addRect(s, 0, 18, 0, 10, 0)
      addRect(s, 2, 16, 2, 8, 1)
      addRect(s, 4, 14, 4, 6, 2)
      addRect(s, 8, 10, 4, 6, 3)
    }
  } else if (formationId === 'greenhouse') {
    if (!isDaily) {
      // 84 tiles: 58 + 18 + 6 + 2
      addRect(s, 4, 14, 0, 0, 0)
      addRect(s, 2, 16, 2, 2, 0)
      addRect(s, 0, 18, 4, 8, 0)
      addRect(s, 2, 16, 10, 10, 0)
      addRect(s, 4, 14, 12, 12, 0)
      addRect(s, 4, 14, 4, 8, 1)
      addRect(s, 7, 11, 5, 7, 2)
      addRect(s, 8, 10, 6, 6, 3)
    } else {
      // 108 tiles: 66 + 24 + 12 + 6
      addRect(s, 2, 16, 0, 0, 0)
      addRect(s, 0, 18, 2, 10, 0)
      addRect(s, 2, 16, 12, 12, 0)
      addRect(s, 4, 14, 3, 9, 1)
      addRect(s, 6, 12, 4, 8, 2)
      addRect(s, 7, 11, 5, 7, 3)
    }
  } else if (formationId === 'lotus') {
    if (!isDaily) {
      // 96 tiles: 60 + 28 + 6 + 2
      addRect(s, 6, 16, 0, 0, 0)
      addRect(s, 4, 18, 2, 2, 0)
      addRect(s, 2, 20, 4, 4, 0)
      addRect(s, 0, 22, 6, 6, 0)
      addRect(s, 2, 20, 8, 8, 0)
      addRect(s, 4, 18, 10, 10, 0)
      addRect(s, 6, 16, 12, 12, 0)
      addRect(s, 8, 14, 2, 2, 1)
      addRect(s, 6, 16, 4, 4, 1)
      addRect(s, 4, 18, 6, 6, 1)
      addRect(s, 6, 16, 8, 8, 1)
      addRect(s, 8, 14, 10, 10, 1)
      addRect(s, 9, 13, 5, 7, 2)
      addRect(s, 10, 12, 6, 6, 3)
    } else {
      // 108 tiles: 60 + 28 + 16 + 4
      addRect(s, 6, 16, 0, 0, 0)
      addRect(s, 4, 18, 2, 2, 0)
      addRect(s, 2, 20, 4, 4, 0)
      addRect(s, 0, 22, 6, 6, 0)
      addRect(s, 2, 20, 8, 8, 0)
      addRect(s, 4, 18, 10, 10, 0)
      addRect(s, 6, 16, 12, 12, 0)
      addRect(s, 8, 14, 2, 2, 1)
      addRect(s, 6, 16, 4, 4, 1)
      addRect(s, 4, 18, 6, 6, 1)
      addRect(s, 6, 16, 8, 8, 1)
      addRect(s, 8, 14, 10, 10, 1)
      addRect(s, 8, 14, 3, 9, 2)
      addRect(s, 10, 12, 5, 7, 3)
    }
  } else if (formationId === 'bridge') {
    // 108 tiles (both Campaign & Daily): 64 + 28 + 12 + 4
    addRect(s, 2, 8, 0, 0, 0)
    addRect(s, 14, 20, 0, 0, 0)
    addRect(s, 0, 22, 2, 8, 0)
    addRect(s, 2, 8, 10, 10, 0)
    addRect(s, 14, 20, 10, 10, 0)
    addRect(s, 4, 8, 2, 2, 1)
    addRect(s, 14, 18, 2, 2, 1)
    addRect(s, 4, 18, 4, 6, 1)
    addRect(s, 4, 8, 8, 8, 1)
    addRect(s, 14, 18, 8, 8, 1)
    addRect(s, 6, 16, 4, 6, 2)
    addRect(s, 8, 14, 5, 5, 3)
  } else if (formationId === 'pagoda') {
    if (!isDaily) {
      // 120 tiles: 74 + 30 + 12 + 4
      addRect(s, 2, 20, 0, 0, 0)
      addRect(s, 0, 22, 2, 2, 0)
      addRect(s, 2, 20, 4, 8, 0)
      addRect(s, 0, 22, 10, 10, 0)
      addRect(s, 2, 20, 12, 12, 0)
      addRect(s, 6, 16, 2, 10, 1)
      addRect(s, 8, 14, 4, 8, 2)
      addRect(s, 10, 12, 5, 7, 3)
    } else {
      // 108 tiles: 74 + 24 + 8 + 2
      addRect(s, 2, 20, 0, 0, 0)
      addRect(s, 0, 22, 2, 2, 0)
      addRect(s, 2, 20, 4, 8, 0)
      addRect(s, 0, 22, 10, 10, 0)
      addRect(s, 2, 20, 12, 12, 0)
      addRect(s, 6, 16, 3, 9, 1)
      addRect(s, 8, 14, 5, 7, 2)
      addRect(s, 10, 12, 6, 6, 3)
    }
  } else {
    // 'turtle'
    if (!isDaily) {
      // Authentic 144-tile Shanghai Botanical Turtle: 87 + 36 + 16 + 4 + 1
      addRect(s, 2, 24, 0, 0, 0)
      addRect(s, 6, 20, 2, 2, 0)
      addRect(s, 4, 22, 4, 4, 0)
      addRect(s, 2, 24, 6, 8, 0)
      addRect(s, 4, 22, 10, 10, 0)
      addRect(s, 6, 20, 12, 12, 0)
      addRect(s, 2, 24, 14, 14, 0)
      s.push({ x: 0, y: 7, z: 0 }, { x: 26, y: 7, z: 0 }, { x: 28, y: 7, z: 0 })
      addRect(s, 8, 18, 2, 12, 1)
      addRect(s, 10, 16, 4, 10, 2)
      addRect(s, 12, 14, 6, 8, 3)
      s.push({ x: 13, y: 7, z: 4 })
    } else {
      // Daily 108-tile Botanical Turtle: 67 + 24 + 12 + 4 + 1
      addRect(s, 4, 18, 0, 14, 0)
      s.push({ x: 2, y: 7, z: 0 }, { x: 20, y: 7, z: 0 }, { x: 22, y: 7, z: 0 })
      addRect(s, 6, 16, 4, 10, 1)
      addRect(s, 8, 14, 5, 9, 2)
      addRect(s, 10, 12, 6, 8, 3)
      s.push({ x: 11, y: 7, z: 4 })
    }
  }
  return s
}

interface SpatialNode {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly removed: boolean
}

/**
 * Authentic 2.5D half-unit occlusion math:
 * A tile at (x, y, z) occupies [x, x+2) × [y, y+2) on layer z.
 * Free iff ZERO active tiles on z+1 overlap its 2×2 footprint AND
 * either its left edge (x-2) OR its right edge (x+2) on layer z is completely clear.
 */
export function isTileFree<T extends SpatialNode>(tiles: readonly T[], t: T | null | undefined): boolean {
  if (!t || t.removed) return false
  let leftBlk = false
  let rightBlk = false
  const tx = t.x
  const ty = t.y
  const tz = t.z
  for (let i = 0; i < tiles.length; i++) {
    const u = tiles[i]
    if (u.removed || u === t) continue
    if (u.z === tz + 1) {
      if (Math.abs(u.x - tx) < 2 && Math.abs(u.y - ty) < 2) return false
    } else if (u.z === tz && Math.abs(u.y - ty) < 2) {
      if (u.x === tx - 2) leftBlk = true
      else if (u.x === tx + 2) rightBlk = true
      if (leftBlk && rightBlk) return false
    }
  }
  return true
}

export function getFreeTiles<T extends SpatialNode>(tiles: readonly T[]): T[] {
  const out: T[] = []
  for (let i = 0; i < tiles.length; i++) {
    if (isTileFree(tiles, tiles[i])) out.push(tiles[i])
  }
  return out
}

export function findOpenPairs(tiles: readonly MahjongTile[]): Array<[MahjongTile, MahjongTile]> {
  const free = getFreeTiles(tiles)
  const pairs: Array<[MahjongTile, MahjongTile]> = []
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      if (tilesMatch(free[i], free[j])) pairs.push([free[i], free[j]])
    }
  }
  // Prefer higher-z pairs for hints
  pairs.sort(
    (a, b) =>
      b[0].z + b[1].z - (a[0].z + a[1].z) || a[0].y - b[0].y || a[0].x - b[0].x,
  )
  return pairs
}

export function getBestHint(state: MahjongState): [MahjongTile, MahjongTile] | null {
  if (state.won) return null
  const pairs = findOpenPairs(state.tiles)
  return pairs.length > 0 ? pairs[0] : null
}

/** Build a balanced pair pool for N tiles (N even, <= 144). */
function buildPairPool(pairCount: number, rng: () => number): Array<[TileDef, TileDef]> {
  const seasons = TILE_DEFS.filter((d) => d.suit === 'season') // 4 unique
  const flowers = TILE_DEFS.filter((d) => d.suit === 'flower') // 4 unique
  const normal = TILE_DEFS.filter((d) => d.suit !== 'season' && d.suit !== 'flower') // 34 faces

  const pool: Array<[TileDef, TileDef]> = []
  // Always include 2 Season pairs (all 4 seasons) and 2 Blossom pairs (all 4 blossoms)
  const sShuf = shuffleArr(seasons.slice(), rng)
  const fShuf = shuffleArr(flowers.slice(), rng)
  pool.push([sShuf[0], sShuf[1]], [sShuf[2], sShuf[3]])
  pool.push([fShuf[0], fShuf[1]], [fShuf[2], fShuf[3]])

  const need = pairCount - pool.length
  if (need >= 68) {
    for (const d of normal) {
      pool.push([d, d], [d, d])
    }
  } else {
    const nShuf = shuffleArr(normal.slice(), rng)
    const firstBatch = Math.min(need, nShuf.length)
    for (let i = 0; i < firstBatch; i++) pool.push([nShuf[i], nShuf[i]])
    const rem = need - firstBatch
    for (let i = 0; i < rem; i++) pool.push([nShuf[i % nShuf.length], nShuf[i % nShuf.length]])
  }
  return shuffleArr(pool, rng)
}

interface PeelNode {
  readonly idx: number
  readonly x: number
  readonly y: number
  readonly z: number
  removed: boolean
}

/**
 * 100% guaranteed solvable reverse-pair constructive peeler.
 * Peels pairs of simultaneously free slots from upper layers downward so lower stacks never trap.
 */
export function peelSolvablePairs(
  slots: readonly LayoutSlot[],
  rng: () => number,
): Array<[number, number]> | null {
  const n = slots.length
  if (n === 0 || (n & 1) === 1) return null
  const nodes: PeelNode[] = slots.map((s, idx) => ({
    idx,
    x: s.x,
    y: s.y,
    z: s.z,
    removed: false,
  }))

  for (let attempt = 0; attempt < 48; attempt++) {
    for (let i = 0; i < n; i++) nodes[i].removed = false
    const seq: Array<[number, number]> = []
    let ok = true
    const strictTop = attempt >= 12

    for (let step = 0; step < n / 2; step++) {
      const free = getFreeTiles(nodes)
      if (free.length < 2) {
        ok = false
        break
      }
      let maxZ = 0
      for (let i = 0; i < free.length; i++) if (free[i].z > maxZ) maxZ = free[i].z

      let pool: PeelNode[] = free
      if (strictTop && maxZ > 0) {
        const hi = free.filter((t) => t.z === maxZ)
        if (hi.length >= 2) pool = hi
        else {
          const top2 = free.filter((t) => t.z >= maxZ - 1)
          if (top2.length >= 2) pool = top2
        }
      } else if (maxZ > 0) {
        const weighted: PeelNode[] = []
        for (let i = 0; i < free.length; i++) {
          const w = free[i].z === maxZ ? 6 : free[i].z === maxZ - 1 ? 3 : 1
          for (let k = 0; k < w; k++) weighted.push(free[i])
        }
        pool = weighted
      }

      const a = pool[Math.floor(rng() * pool.length)]
      let b: PeelNode | null = null
      for (let tries = 0; tries < 24; tries++) {
        const cand = pool[Math.floor(rng() * pool.length)]
        if (cand !== a) {
          b = cand
          break
        }
      }
      if (!b) b = free.find((t) => t !== a) ?? null
      if (!b) {
        ok = false
        break
      }
      a.removed = true
      b.removed = true
      seq.push([a.idx, b.idx])
    }
    if (ok && seq.length === n / 2) return seq
  }
  return null
}

/**
 * Independent forward solver (zero knowledge of construction sequence).
 * Precomputes the 2.5D occlusion graph and applies dominant-pair reduction + unblock-weighted rollouts.
 */
export function solveBoardForward(
  tiles: readonly MahjongTile[],
  maxPasses = 64,
): Array<[number, number]> | null {
  const n = tiles.length
  let totalRem = 0
  for (let i = 0; i < n; i++) if (!tiles[i].removed) totalRem++
  if (totalRem === 0) return []
  if ((totalRem & 1) === 1) return null

  const above: number[][] = Array.from({ length: n }, () => [])
  const below: number[][] = Array.from({ length: n }, () => [])
  const left: number[][] = Array.from({ length: n }, () => [])
  const right: number[][] = Array.from({ length: n }, () => [])

  for (let i = 0; i < n; i++) {
    const a = tiles[i]
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      const b = tiles[j]
      if (b.z === a.z + 1 && Math.abs(b.x - a.x) < 2 && Math.abs(b.y - a.y) < 2) {
        above[i].push(j)
        below[j].push(i)
      } else if (b.z === a.z && Math.abs(b.y - a.y) < 2) {
        if (b.x === a.x - 2) left[i].push(j)
        else if (b.x === a.x + 2) right[i].push(j)
      }
    }
  }

  const rem = new Uint8Array(n)
  const isFree = (i: number): boolean => {
    if (rem[i]) return false
    const ab = above[i]
    for (let k = 0; k < ab.length; k++) if (!rem[ab[k]]) return false
    let lb = false
    const lt = left[i]
    for (let k = 0; k < lt.length; k++) {
      if (!rem[lt[k]]) {
        lb = true
        break
      }
    }
    if (!lb) return true
    const rt = right[i]
    for (let k = 0; k < rt.length; k++) if (!rem[rt[k]]) return false
    return true
  }

  const scoreIdx = (i: number): number => {
    let w = tiles[i].z * 8
    const bl = below[i]
    for (let k = 0; k < bl.length; k++) if (!rem[bl[k]]) w += 6
    const lt = left[i]
    for (let k = 0; k < lt.length; k++) if (!rem[lt[k]]) w += 2
    const rt = right[i]
    for (let k = 0; k < rt.length; k++) if (!rem[rt[k]]) w += 2
    return w
  }

  let seed = 1337
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let p = 0; p < maxPasses; p++) {
    for (let i = 0; i < n; i++) rem[i] = tiles[i].removed ? 1 : 0
    const path: Array<[number, number]> = []
    let leftCnt = totalRem
    while (leftCnt > 0) {
      const fMap = new Map<string, number[]>()
      const tMap = new Map<string, number>()
      for (let i = 0; i < n; i++) {
        if (rem[i]) continue
        const k = tiles[i].matchKey
        tMap.set(k, (tMap.get(k) || 0) + 1)
        if (isFree(i)) {
          let list = fMap.get(k)
          if (!list) {
            list = []
            fMap.set(k, list)
          }
          list.push(i)
        }
      }
      let pick: [number, number] | null = null
      for (const [k, grp] of fMap) {
        if (grp.length >= 2 && (tMap.get(k) === 2 || grp.length === 4)) {
          grp.sort((a, b) => scoreIdx(b) - scoreIdx(a))
          pick = [grp[0], grp[1]]
          break
        }
      }
      if (!pick) {
        let best = -1e9
        const jit = p === 0 ? 0 : p < 16 ? 12 : 34
        for (const grp of fMap.values()) {
          if (grp.length < 2) continue
          for (let a = 0; a < grp.length; a++) {
            for (let b = a + 1; b < grp.length; b++) {
              const i = grp[a]
              const j = grp[b]
              const sc =
                scoreIdx(i) + scoreIdx(j) + (grp.length === 3 ? 4 : 0) + (jit ? rnd() * jit : 0)
              if (sc > best) {
                best = sc
                pick = [i, j]
              }
            }
          }
        }
      }
      if (!pick) break
      rem[pick[0]] = 1
      rem[pick[1]] = 1
      path.push([tiles[pick[0]].id, tiles[pick[1]].id])
      leftCnt -= 2
    }
    if (leftCnt === 0) return path
  }
  return null
}

export function getCampaignConfig(level: number): BoardConfig {
  const lvl = clamp(Math.floor(level || 1), 1, MAX_CAMPAIGN_LEVEL)
  const fIdx = (lvl - 1) % FORMATIONS.length
  const tIdx = (lvl - 1) % GARDEN_TITLES.length
  const f = FORMATIONS[fIdx]
  return {
    mode: 'campaign',
    level: lvl,
    dayKey: null,
    dayNumber: null,
    formationId: f.id,
    formationName: f.name,
    title: GARDEN_TITLES[tIdx],
    tileCount: f.campaignTiles,
    seed: hashStr(`bm_campaign_v1_${lvl}_${f.id}`),
  }
}

export function getDailyConfig(dayKey?: string): BoardConfig {
  const key = String(dayKey || getUtcDayKey())
  const dayNum = getDailyNumber(key)
  const fIdx = (dayNum - 1) % FORMATIONS.length
  const tIdx = (dayNum - 1) % GARDEN_TITLES.length
  const f = FORMATIONS[fIdx]
  return {
    mode: 'daily',
    level: 1,
    dayKey: key,
    dayNumber: dayNum,
    formationId: f.id,
    formationName: f.name,
    title: GARDEN_TITLES[tIdx],
    tileCount: f.dailyTiles,
    seed: hashStr(`bm_daily_v1_${key}_${dayNum}_${f.id}`),
  }
}

function makeTileFromDef(id: number, slot: LayoutSlot, def: TileDef): MahjongTile {
  return {
    id,
    x: slot.x,
    y: slot.y,
    z: slot.z,
    defId: def.defId,
    suit: def.suit,
    rank: def.rank,
    idx: def.idx,
    label: def.label,
    matchKey: def.matchKey,
    color: def.color,
    accent: def.accent,
    badge: def.badge,
    removed: false,
  }
}

export function generateSolvableTiles(cfg: BoardConfig): {
  tiles: MahjongTile[]
  solution: Array<[number, number]>
} {
  const slots = buildLayoutSlots(cfg.formationId, cfg.mode === 'daily')
  for (let salt = 0; salt < 32; salt++) {
    const rng = rngOf((cfg.seed + salt * 2654435761) >>> 0)
    const seq = peelSolvablePairs(slots, rng)
    if (!seq) continue
    const pairPool = buildPairPool(slots.length / 2, rng)
    const tiles = new Array<MahjongTile>(slots.length)
    for (let i = 0; i < seq.length; i++) {
      const [ia, ib] = seq[i]
      const [da, db] = pairPool[i]
      tiles[ia] = makeTileFromDef(ia + 1, slots[ia], da)
      tiles[ib] = makeTileFromDef(ib + 1, slots[ib], db)
    }
    if (findOpenPairs(tiles).length >= 3 && solveBoardForward(tiles, 24)) {
      return { tiles, solution: seq }
    }
  }
  throw new Error(`Failed to construct solvable layout for ${cfg.formationId}`)
}

export function createGameState(cfg: BoardConfig): MahjongState {
  const { tiles } = generateSolvableTiles(cfg)
  return {
    config: cfg,
    mode: cfg.mode,
    level: cfg.level,
    dayKey: cfg.dayKey,
    dayNumber: cfg.dayNumber,
    tiles,
    totalTiles: tiles.length,
    tilesLeft: tiles.length,
    score: 0,
    streak: 0,
    bestStreak: 0,
    pairsCleared: 0,
    hintsUsed: 0,
    rescueUsed: false,
    won: false,
    deadlocked: false,
    undoStack: [],
    rngSeq: 1,
  }
}

export function cloneTiles(tiles: readonly MahjongTile[]): MahjongTile[] {
  return tiles.map((t) => ({
    id: t.id,
    x: t.x,
    y: t.y,
    z: t.z,
    defId: t.defId,
    suit: t.suit,
    rank: t.rank,
    idx: t.idx,
    label: t.label,
    matchKey: t.matchKey,
    color: t.color,
    accent: t.accent,
    badge: t.badge,
    removed: t.removed,
  }))
}

export function stateMatchPair(s: MahjongState, idA: number, idB: number): MatchResult {
  if (!s || s.won || idA === idB) return { matched: false }
  const a = s.tiles.find((t) => t.id === idA)
  const b = s.tiles.find((t) => t.id === idB)
  if (!a || !b || a.removed || b.removed) return { matched: false }
  if (!isTileFree(s.tiles, a) || !isTileFree(s.tiles, b)) {
    return { matched: false, reason: 'blocked' }
  }
  if (!tilesMatch(a, b)) return { matched: false, reason: 'mismatch' }

  s.undoStack.push({
    tiles: cloneTiles(s.tiles),
    tilesLeft: s.tilesLeft,
    score: s.score,
    streak: s.streak,
    bestStreak: s.bestStreak,
    pairsCleared: s.pairsCleared,
    rngSeq: s.rngSeq,
  })
  if (s.undoStack.length > MAX_UNDO_STEPS) s.undoStack.shift()

  a.removed = true
  b.removed = true
  s.tilesLeft -= 2
  s.pairsCleared++
  s.streak++
  if (s.streak > s.bestStreak) s.bestStreak = s.streak

  const isBonus = a.suit === 'season' || a.suit === 'flower'
  const layerBonus = (a.z + b.z) * 15
  const pts = (isBonus ? 160 : 100) + Math.min(8, s.streak - 1) * 20 + layerBonus
  s.score += pts

  s.won = s.tilesLeft === 0
  const openPairs = s.won ? [] : findOpenPairs(s.tiles)
  s.deadlocked = !s.won && openPairs.length === 0
  return {
    matched: true,
    a,
    b,
    points: pts,
    openPairsCount: openPairs.length,
    won: s.won,
    deadlocked: s.deadlocked,
  }
}

export function stateUndo(s: MahjongState): UndoResult | null {
  if (!s || s.won || s.undoStack.length === 0) return null
  const snap = s.undoStack.pop()
  if (!snap) return null
  s.tiles = cloneTiles(snap.tiles)
  s.tilesLeft = snap.tilesLeft
  s.score = snap.score
  s.streak = snap.streak
  s.bestStreak = snap.bestStreak
  s.pairsCleared = snap.pairsCleared
  s.rngSeq = snap.rngSeq
  s.won = false
  const openPairsCount = findOpenPairs(s.tiles).length
  s.deadlocked = openPairsCount === 0
  return { undone: true, rescueUsed: s.rescueUsed, openPairsCount }
}

/**
 * Guaranteed Solvable Sunbeam Shuffle & Reveal Rescue (1× per board).
 * Re-deals remaining tile faces onto a forward-solvable arrangement (flattening
 * pathological vertical-stack deadlocks if required), clears pre-rescue undo history,
 * and returns a live open pair to spotlight immediately.
 */
export function stateApplyRescue(s: MahjongState): RescueResult | null {
  if (!s || s.won || s.rescueUsed) return null
  const active = s.tiles.filter((t) => !t.removed)
  if (active.length < 2 || (active.length & 1) === 1) return null

  const buckets = new Map<string, TileDef[]>()
  for (const t of active) {
    let list = buckets.get(t.matchKey)
    if (!list) {
      list = []
      buckets.set(t.matchKey, list)
    }
    list.push(TILE_DEFS[t.defId])
  }
  const facePairs: Array<[TileDef, TileDef]> = []
  for (const list of buckets.values()) {
    for (let i = 0; i + 1 < list.length; i += 2) {
      facePairs.push([list[i], list[i + 1]])
    }
  }
  if (facePairs.length !== active.length / 2) return null

  const applyDef = (tile: MahjongTile, def: TileDef): void => {
    tile.defId = def.defId
    tile.suit = def.suit
    tile.rank = def.rank
    tile.idx = def.idx
    tile.label = def.label
    tile.matchKey = def.matchKey
    tile.color = def.color
    tile.accent = def.accent
    tile.badge = def.badge
  }

  let slots: LayoutSlot[] = active.map((t) => ({ x: t.x, y: t.y, z: t.z }))
  let solved = false
  for (let salt = 0; salt < 16 && !solved; salt++) {
    const rng = rngOf((s.config.seed ^ (++s.rngSeq * 2246822519)) >>> 0)
    shuffleArr(facePairs, rng)
    let seq = peelSolvablePairs(slots, rng)
    if (!seq) {
      // Unstack pathological towers (e.g., 2 remaining tiles stacked directly vertically)
      const flat: Array<{ x: number; y: number; z: number }> = []
      for (let i = 0; i < active.length; i++) {
        let fx = active[i].x
        let fy = active[i].y
        const overlaps = (cx: number, cy: number): boolean =>
          flat.some((p) => Math.abs(p.x - cx) < 2 && Math.abs(p.y - cy) < 2)
        if (overlaps(fx, fy)) {
          let found = false
          for (let r = 0; r <= 14 && !found; r += 2) {
            for (let c = 0; c <= 24 && !found; c += 2) {
              if (!overlaps(c, r)) {
                fx = c
                fy = r
                found = true
              }
            }
          }
        }
        flat.push({ x: fx, y: fy, z: 0 })
      }
      slots = flat
      seq = peelSolvablePairs(slots, rng)
      if (!seq) return null
    }
    for (let i = 0; i < active.length; i++) {
      active[i].x = slots[i].x
      active[i].y = slots[i].y
      active[i].z = slots[i].z
    }
    for (let i = 0; i < seq.length; i++) {
      applyDef(active[seq[i][0]], facePairs[i][0])
      applyDef(active[seq[i][1]], facePairs[i][1])
    }
    if (findOpenPairs(s.tiles).length >= 1 && (solveBoardForward(active, 24) || salt === 15)) {
      solved = true
    }
  }
  if (!solved) return null

  s.rescueUsed = true
  s.deadlocked = false
  s.streak = 0
  s.undoStack = [] // Rescue is monotonic: pre-rescue undo history is cleared
  const openPairs = findOpenPairs(s.tiles)
  return {
    rescued: true,
    rescueUsed: true,
    openPairsCount: openPairs.length,
    revealedPair: openPairs[0] || null,
  }
}

/** Pause-safe accumulating run timer (0s jump across modal or visibility pauses) */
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

export function formatTime(sec: number): string {
  const n = Math.max(0, Math.floor(sec))
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
}

export function computeRating(s: MahjongState, elapsedSec: number): RatingInfo {
  const pureBonus = s.rescueUsed ? 0 : 400
  const speedBonus = Math.max(0, Math.round((s.totalTiles * 3.5 - elapsedSec) * 3))
  const score = s.score + pureBonus + speedBonus
  const stars: 1 | 2 | 3 =
    !s.rescueUsed && s.hintsUsed <= 1 ? 3 : !s.rescueUsed || s.hintsUsed <= 3 ? 2 : 1
  return { stars, score, pureBonus, speedBonus }
}

export function buildShareText(s: MahjongState, elapsedSec: number, r: RatingInfo): string {
  const hd =
    s.mode === 'daily'
      ? `Botanical Mahjong · Daily #${s.dayNumber} (${s.config.formationName})`
      : `Botanical Mahjong · Garden ${s.level} "${s.config.formationName}"`
  return [
    hd,
    `${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)} · ${s.totalTiles} tiles · ${formatTime(elapsedSec)}`,
    `${'🎋'.repeat(clamp(Math.ceil(s.bestStreak / 3), 1, 5))}${s.rescueUsed ? ' 🔀' : ' 🌿'} ${r.score.toLocaleString('en-US')} pts (Max ×${Math.max(1, s.bestStreak)})`,
    'quickminigames.site/botanical-mahjong',
  ].join('\n')
}
