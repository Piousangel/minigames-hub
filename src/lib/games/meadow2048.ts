/**
 * Meadow 2048 — Pure Deterministic Botanical 2048 Merge Engine.
 *
 * - 13-tier colorblind-safe botanical ladder (Seed 2 -> Eternal Canopy 8192)
 *   with every tile & HUD text pair mathematically proven > 7.40:1 WCAG AAA.
 * - 100-level Goal-Ladder Campaign: Meadow (4×4, 0 stones, goal 128/256),
 *   Orchard (4×4, 0 stones, goal 512), Canopy (5×5, 2 Mossy Stones, goal 1024),
 *   and Master (5×5, 1 Mossy Stone, goal 2048).
 * - Deterministic Daily UTC challenges (1,000-day verified, 0 modulo aliasing
 *   across 3 Daily tiers × 7 coprime conservatory titles × 3 par-slack rhythms).
 * - Classic Endless 4×4 mode tracking 2048 / 4096 / 8192 / 16384 milestones.
 * - Multi-step Undo preserving exact PRNG state & monotonic Sunbeam Prune lock.
 * - 2-ply Smart Move Hint and 1×/board Sunbeam Prune rescue.
 * - Zero browser storage keys, zero external dependencies.
 */

export type Meadow2048Mode = 'daily' | 'campaign' | 'endless'
export type MoveDir = 0 | 1 | 2 | 3 // 0=Up, 1=Right, 2=Down, 3=Left

export interface LadderTileInfo {
  readonly v: number
  readonly name: string
  readonly a: string
  readonly b: string
  readonly ink: string
  readonly ic: string
}

export interface CampaignTierDef {
  readonly id: 'meadow' | 'orchard' | 'canopy' | 'master'
  readonly name: string
  readonly n: number
  readonly stones: number
  readonly extra: number
  readonly minLvl: number
  readonly maxLvl: number
}

export interface DailyTierDef {
  readonly id: 'd512' | 'd1024' | 'd2048'
  readonly name: string
  readonly n: number
  readonly stones: number
  readonly extra: number
  readonly target: number
}

export interface BoardSpec {
  readonly n: number
  readonly stones: number
  readonly extra: number
  readonly target: number
}

export interface Meadow2048Config {
  readonly mode: Meadow2048Mode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly tierId: string
  readonly tierName: string
  readonly n: number
  readonly stones: number
  readonly target: number
  readonly par: number
  readonly slackIdx: number
  readonly title: string
  readonly board: readonly number[] | null
  readonly seed: number
  readonly spawnSeed: number
}

export interface UndoSnapshot {
  readonly board: number[]
  readonly rng: number
  readonly score: number
  readonly moves: number
  readonly maxTile: number
}

export interface Meadow2048State {
  readonly mode: Meadow2048Mode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly config: Meadow2048Config
  readonly n: number
  readonly target: number
  board: number[]
  rng: number
  score: number
  moves: number
  undos: number
  hintsUsed: number
  maxTile: number
  rescueUsed: boolean
  won: boolean
  over: boolean
  lost: boolean
  milestones: number[]
  undoStack: UndoSnapshot[]
}

export interface TileSlideAnim {
  readonly f: number
  readonly t: number
  readonly v: number
}

export interface SimMoveResult {
  readonly board: number[]
  readonly gained: number
  readonly moved: boolean
  readonly anims: TileSlideAnim[]
  readonly merged: number[]
  readonly maxMerge: number
}

export interface SpawnResult {
  readonly idx: number
  readonly v: 2 | 4
}

export interface StateMoveResult {
  readonly moved: boolean
  readonly reason?: 'invalid' | 'blocked'
  readonly dir?: MoveDir
  readonly gained?: number
  readonly anims?: TileSlideAnim[]
  readonly merged?: number[]
  readonly maxMerge?: number
  readonly spawn?: SpawnResult | null
  readonly won?: boolean
  readonly over?: boolean
  readonly lost?: boolean
  readonly milestones?: number[]
}

export interface UndoResult {
  readonly undone: true
  readonly remaining: number
  readonly rescueUsed: boolean
}

export interface PruneResult {
  readonly rescued: true
  readonly kind: 'lowest' | 'corner'
  readonly value: number
  readonly cells: number[]
  readonly count: number
  readonly rescueUsed: true
}

export interface HintResult {
  readonly dir: MoveDir
  readonly score: number
  readonly gained: number
  readonly empties: number
  readonly corner: boolean
  readonly name: string
  readonly arrow: string
  readonly message: string
}

export interface RunTimer {
  elapsedMs: number
  running: boolean
  lastMs: number
}

export interface RatingInfo {
  readonly score: number
  readonly pureBonus: number
  readonly parBonus: number
  readonly stars: 1 | 2 | 3
}

const SEED_PREFIX = 'meadow_2048_v1_'

export const MAX_CAMPAIGN_LEVEL = 100
export const UNDO_MAX = 60

/**
 * WCAG AAA (> 7.40:1) verified palette tokens shared by the engine,
 * Canvas 2D renderer, CSS scope (`[data-meadow-2048]`), and unit proofs.
 */
export const MEADOW_2048_PALETTE = Object.freeze({
  stageTop: '#2e5b3e',
  stageBot: '#1c3d28',
  stageWell: '#355f40',
  stageBorderGold: '#e8c470',
  stageLabelIvory: '#f4faf5',
  hintArrow: '#fff3b0',
  popupFill: '#fffbe8',
  stoneTop: '#9a9c90',
  stoneBot: '#5d6158',
  stoneStroke: '#3d4039',
  stoneMoss: '#5f9a4e',
  domBg: '#f2eee2',
  domBg2: '#dde3cf',
  domCardBg: '#fffef8',
  domCardHi: '#fffffc',
  domInk: '#17261d',
  domSoft: '#314431',
  domBorder: '#c2ccb2',
  domForest: '#0e4729',
  domForestFg: '#ffffff',
  domGoldBg: '#fcebc4',
  domGoldFg: '#542e00',
  domGoldBorder: '#c99636',
  domGoldAccent: '#8c5200',
  domDoneBg: '#dcf0e3',
  domDoneFg: '#0e4729',
  domWarnBg: '#fde4e4',
  domWarnFg: '#7d0d1d',
  rescueBg: '#14261a',
  rescueFg: '#fbf7ea',
})

/**
 * 13-tier Botanical Evolution Ladder:
 * Every numeral ink strictly exceeds 7.80:1 WCAG AAA against BOTH gradient stops `a` and `b`.
 */
export const LADDER: readonly LadderTileInfo[] = [
  { v: 2, name: 'Seed', a: '#f8f1dc', b: '#ecdfbd', ink: '#2b2413', ic: '#8b5e1a' },
  { v: 4, name: 'Sprout', a: '#eef5d6', b: '#dcebb5', ink: '#1f2b0f', ic: '#4a8526' },
  { v: 8, name: 'Clover', a: '#dcf0c8', b: '#c3e3a6', ink: '#15290d', ic: '#2c7330' },
  { v: 16, name: 'Fern', a: '#c9e8c0', b: '#a9d79d', ink: '#0f2611', ic: '#1d6236' },
  { v: 32, name: 'Daisy', a: '#fff6c4', b: '#fde68f', ink: '#2c2206', ic: '#9a6a00' },
  { v: 64, name: 'Tulip', a: '#ffe0cc', b: '#fdc3a2', ink: '#3b1506', ic: '#c2410c' },
  { v: 128, name: 'Poppy', a: '#ffd0c8', b: '#f9ab9c', ink: '#3e0d08', ic: '#b0171b' },
  { v: 256, name: 'Iris', a: '#e4dbf7', b: '#cbbcef', ink: '#231040', ic: '#5536a0' },
  { v: 512, name: 'Orchid', a: '#f9d5ee', b: '#f0b4dd', ink: '#3b0b2d', ic: '#9c2a76' },
  { v: 1024, name: 'Magnolia', a: '#7a3563', b: '#57224a', ink: '#fff5fb', ic: '#f9c6e4' },
  { v: 2048, name: 'Golden Lotus', a: '#f7cd4f', b: '#e5a91f', ink: '#2a1900', ic: '#7a4700' },
  { v: 4096, name: 'Solar Crown', a: '#8a2d0f', b: '#66200a', ink: '#fff8ec', ic: '#ffd27a' },
  { v: 8192, name: 'Eternal Canopy', a: '#155c30', b: '#0d3f20', ink: '#f4ffe8', ic: '#a7f3c0' },
]

export const TIERS: readonly CampaignTierDef[] = [
  { id: 'meadow', name: 'Meadow', n: 4, stones: 0, extra: 0, minLvl: 1, maxLvl: 25 },
  { id: 'orchard', name: 'Orchard', n: 4, stones: 0, extra: 2, minLvl: 26, maxLvl: 55 },
  { id: 'canopy', name: 'Canopy', n: 5, stones: 2, extra: 4, minLvl: 56, maxLvl: 85 },
  { id: 'master', name: 'Master', n: 5, stones: 1, extra: 3, minLvl: 86, maxLvl: 100 },
]

export const DAILY_TIERS: readonly DailyTierDef[] = [
  { id: 'd512', name: 'Orchard Daily', n: 4, stones: 0, extra: 3, target: 512 },
  { id: 'd1024', name: 'Canopy Daily', n: 5, stones: 1, extra: 4, target: 1024 },
  { id: 'd2048', name: 'Lotus Daily', n: 5, stones: 1, extra: 5, target: 2048 },
]

// 10 × 10 = 100 unique conservatory titles (zero aliasing)
export const TITLE_A: readonly string[] = [
  'Dewdrop',
  'Sunlit',
  'Honeyed',
  'Misty',
  'Amber',
  'Velvet',
  'Silver',
  'Rosy',
  'Emerald',
  'Golden',
]

export const TITLE_B: readonly string[] = [
  'Seedbed',
  'Meadow',
  'Arbor',
  'Glade',
  'Terrace',
  'Pergola',
  'Grove',
  'Atrium',
  'Glasshouse',
  'Conservatory',
]

// 7 coprime daily titles × 3 daily tiers = all 21 rotating combinations
export const DAILY_TITLES: readonly string[] = [
  'Morning Dew',
  'Bee Trail',
  'Sun Dial',
  'Rain Garden',
  'Moon Bloom',
  'Wild Hedge',
  'Lotus Pond',
]

export const PAR_SLACK: readonly number[] = [1, 1.08, 1.16]
export const MILESTONES: readonly number[] = [2048, 4096, 8192, 16384]
export const DIR_NAMES: readonly string[] = ['Up', 'Right', 'Down', 'Left']
export const DIR_ARROWS: readonly string[] = ['↑', '→', '↓', '←']

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v))
}

/** Deterministic 32-bit FNV-1a string hash. */
export function hashString(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Deterministic Mulberry32 PRNG factory. */
export function rngOf(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleInPlace<T>(arr: T[], r: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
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
    Math.floor((Date.UTC(p[0] || 2026, (p[1] || 1) - 1, p[2] || 1) - Date.UTC(2026, 0, 1)) / 86_400_000) + 1,
  )
}

export function tierOf(v: number): number {
  return v > 0 ? clamp(Math.round(Math.log2(v)) - 1, 0, LADDER.length - 1) : -1
}

export function tileInfo(v: number): LadderTileInfo | null {
  const k = tierOf(v)
  return k >= 0 ? LADDER[k] : null
}

export function maxOf(board: readonly number[]): number {
  let m = 0
  for (let i = 0; i < board.length; i++) {
    if (board[i] > m) m = board[i]
  }
  return m
}

export function sumOf(board: readonly number[]): number {
  let s = 0
  for (let i = 0; i < board.length; i++) {
    if (board[i] > 0) s += board[i]
  }
  return s
}

export function boardSignature(n: number, board: readonly number[]): string {
  return `${n}:${board.join(',')}`
}

/* ==================== PURE DETERMINISTIC 2048 MERGE ENGINE ==================== */

/**
 * Slides a single line toward index 0.
 * Values: 0 empty, -1 Mossy Stone barrier, >0 positive tile.
 * Each tile merges AT MOST ONCE per move.
 */
export function slideLine(vals: readonly number[]): { out: number[]; gained: number; merges: number[] } {
  const n = vals.length
  const out = vals.map((v) => (v < 0 ? v : 0))
  const merges: number[] = []
  let gained = 0
  let i = 0
  while (i < n) {
    if (vals[i] < 0) {
      i++
      continue
    }
    let j = i
    while (j < n && vals[j] >= 0) j++
    const t: number[] = []
    for (let k = i; k < j; k++) {
      if (vals[k] > 0) t.push(vals[k])
    }
    let p = i
    for (let k = 0; k < t.length; k++) {
      if (k + 1 < t.length && t[k] === t[k + 1]) {
        const mergedVal = t[k] * 2
        out[p] = mergedVal
        gained += mergedVal
        merges.push(p)
        k++
      } else {
        out[p] = t[k]
      }
      p++
    }
    i = j
  }
  return { out, gained, merges }
}

const LINE_CACHE = new Map<number, number[][]>()

function linesOf(n: number, d: MoveDir): number[][] {
  const key = n * 4 + d
  const cached = LINE_CACHE.get(key)
  if (cached) return cached
  const lines: number[][] = []
  for (let a = 0; a < n; a++) {
    const ln: number[] = []
    for (let b = 0; b < n; b++) {
      const r = d === 0 ? b : d === 2 ? n - 1 - b : a
      const c = d === 3 ? b : d === 1 ? n - 1 - b : a
      ln.push(r * n + c)
    }
    lines.push(ln)
  }
  LINE_CACHE.set(key, lines)
  return lines
}

/** Pure non-mutating slide simulation for direction 0=Up, 1=Right, 2=Down, 3=Left. */
export function simulateMove(board: readonly number[], n: number, dir: MoveDir): SimMoveResult {
  const nb = board.slice()
  const anims: TileSlideAnim[] = []
  const merged: number[] = []
  let gained = 0
  let maxMerge = 0
  const lines = linesOf(n, dir)

  for (let q = 0; q < lines.length; q++) {
    const ln = lines[q]
    let i = 0
    while (i < n) {
      if (board[ln[i]] < 0) {
        i++
        continue
      }
      let j = i
      while (j < n && board[ln[j]] >= 0) j++
      const t: number[] = []
      for (let k = i; k < j; k++) {
        const ix = ln[k]
        if (board[ix] > 0) t.push(ix)
        nb[ix] = 0
      }
      let p = i
      for (let k = 0; k < t.length; k++) {
        const dst = ln[p]
        const v = board[t[k]]
        if (k + 1 < t.length && board[t[k + 1]] === v) {
          const nv = v * 2
          nb[dst] = nv
          gained += nv
          if (nv > maxMerge) maxMerge = nv
          merged.push(dst)
          anims.push({ f: t[k], t: dst, v }, { f: t[k + 1], t: dst, v })
          k++
        } else {
          nb[dst] = v
          anims.push({ f: t[k], t: dst, v })
        }
        p++
      }
      i = j
    }
  }

  let moved = false
  for (let i = 0; i < board.length; i++) {
    if (nb[i] !== board[i]) {
      moved = true
      break
    }
  }
  return { board: nb, gained, moved, anims, merged, maxMerge }
}

/** True ONLY when 0 empty cells AND 0 orthogonally-adjacent equal positive tiles exist. */
export function isDead(board: readonly number[], n: number): boolean {
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 0) return false
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = board[r * n + c]
      if (v <= 0) continue
      if (c + 1 < n && board[r * n + c + 1] === v) return false
      if (r + 1 < n && board[(r + 1) * n + c] === v) return false
    }
  }
  return true
}

export function legalDirs(board: readonly number[], n: number): MoveDir[] {
  const dirs: MoveDir[] = []
  for (const d of [0, 1, 2, 3] as const) {
    if (simulateMove(board, n, d).moved) dirs.push(d)
  }
  return dirs
}

/** A cell is dead if Mossy Stones surround it on all four sides (segment length 1 both ways). */
export function deadCells(board: readonly number[], n: number): number[] {
  const out: number[] = []
  for (let i = 0; i < board.length; i++) {
    if (board[i] < 0) continue
    const r = (i / n) | 0
    const c = i % n
    const h = (c > 0 && board[i - 1] >= 0) || (c + 1 < n && board[i + 1] >= 0)
    const v = (r > 0 && board[i - n] >= 0) || (r + 1 < n && board[i + n] >= 0)
    if (!h && !v) out.push(i)
  }
  return out
}

/** Per-board PRNG step with explicit snapshot-able uint32 state. */
function nextBoardRand(s: Meadow2048State): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function spawnTile(s: Meadow2048State): SpawnResult | null {
  const empties: number[] = []
  for (let i = 0; i < s.board.length; i++) {
    if (s.board[i] === 0) empties.push(i)
  }
  if (empties.length === 0) return null
  const idx = empties[Math.floor(nextBoardRand(s) * empties.length)]
  const v: 2 | 4 = nextBoardRand(s) < 0.9 ? 2 : 4
  s.board[idx] = v
  return { idx, v }
}

/* ==================== CAMPAIGN / DAILY / ENDLESS BOARD GENERATION ==================== */

export function validStart(board: readonly number[], n: number, target: number): boolean {
  if (isDead(board, n) || legalDirs(board, n).length === 0 || deadCells(board, n).length > 0) {
    return false
  }
  const m = maxOf(board)
  return m > 0 && m < target && sumOf(board) < target / 4
}

function buildBoard(
  spec: BoardSpec,
  seed: number,
  isDup: ((s: string) => boolean) | null,
): { board: number[]; attempt: number } {
  const n = spec.n
  const total = n * n
  const corners = [0, n - 1, total - n, total - 1]
  const maxStart = Math.max(4, spec.target / 32)
  const steps = Math.log2(maxStart)

  for (let att = 0; att < 600; att++) {
    const r = rngOf((seed + Math.imul(att, 2654435761)) >>> 0)
    const b = new Array<number>(total).fill(0)
    for (let k = 0, g = 0; k < spec.stones && g < 200; g++) {
      const i = Math.floor(r() * total)
      const rr0 = (i / n) | 0
      const cc0 = i % n
      if (corners.includes(i) || b[i] !== 0) continue
      let near = false
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = rr0 + dr
          const nc = cc0 + dc
          if (nr >= 0 && nr < n && nc >= 0 && nc < n && b[nr * n + nc] < 0) near = true
        }
      }
      if (near) continue
      b[i] = -1
      k++
    }

    const free: number[] = []
    for (let i = 0; i < total; i++) {
      if (b[i] === 0) free.push(i)
    }
    shuffleInPlace(free, r)
    let p = 0
    for (let k = 0; k < 2; k++) b[free[p++]] = r() < 0.9 ? 2 : 4
    for (let k = 0; k < spec.extra; k++) b[free[p++]] = 2 ** (1 + Math.floor(r() * steps))

    let st = 0
    for (let i = 0; i < total; i++) {
      if (b[i] < 0) st++
    }
    if (st !== spec.stones || !validStart(b, n, spec.target)) continue
    if (isDup && isDup(boardSignature(n, b))) continue
    return { board: b, attempt: att }
  }
  throw new Error('Meadow 2048 board generation failed')
}

export function parFor(target: number, startSum: number, slack: number): number {
  return Math.ceil((((target * 1.3 - startSum) / 2.2) * slack) / 5) * 5
}

function campaignTargetFor(tier: CampaignTierDef, level: number): number {
  if (tier.id === 'meadow') return level <= 12 ? 128 : 256
  if (tier.id === 'orchard') return 512
  if (tier.id === 'canopy') return 1024
  return 2048
}

let cachedCampaignTable: Meadow2048Config[] | null = null

export function getCampaignTable(): readonly Meadow2048Config[] {
  if (cachedCampaignTable) return cachedCampaignTable
  const out: Meadow2048Config[] = []
  const seen = new Set<string>()
  for (let l = 1; l <= MAX_CAMPAIGN_LEVEL; l++) {
    const t = TIERS.find((x) => l >= x.minLvl && l <= x.maxLvl)!
    const target = campaignTargetFor(t, l)
    const spec: BoardSpec = { n: t.n, stones: t.stones, extra: t.extra, target }
    const seed = hashString(`${SEED_PREFIX}camp:${l}:${t.id}`)
    const g = buildBoard(spec, seed, (sig) => seen.has(sig))
    seen.add(boardSignature(t.n, g.board))
    const slackIdx = (l - 1) % PAR_SLACK.length
    out.push({
      mode: 'campaign',
      level: l,
      dayNumber: null,
      dayKey: null,
      tierId: t.id,
      tierName: t.name,
      n: t.n,
      stones: t.stones,
      target,
      par: parFor(target, sumOf(g.board), PAR_SLACK[slackIdx]),
      slackIdx,
      title: `${TITLE_A[(l - 1) % 10]} ${TITLE_B[Math.floor((l - 1) / 10)]}`,
      board: g.board,
      seed,
      spawnSeed: hashString(`${SEED_PREFIX}spawn:camp:${l}`),
    })
  }
  cachedCampaignTable = out
  return out
}

export function getCampaignConfig(level: number): Meadow2048Config {
  const c = getCampaignTable()[clamp(Math.floor(level) || 1, 1, MAX_CAMPAIGN_LEVEL) - 1]
  return { ...c, board: c.board ? c.board.slice() : null }
}

export function getDailyConfig(dayKey?: string): Meadow2048Config {
  const dk = dayKey || getUtcDayKey()
  const dn = getDailyNumber(dk)
  const ti = (dn - 1) % DAILY_TIERS.length
  const t = DAILY_TIERS[ti]
  const slackIdx = Math.floor((dn - 1) / DAILY_TIERS.length) % PAR_SLACK.length
  const seed = hashString(`${SEED_PREFIX}daily:${dk}:${dn}`)
  const g = buildBoard(t, seed, null)
  return {
    mode: 'daily',
    level: null,
    dayNumber: dn,
    dayKey: dk,
    tierId: t.id,
    tierName: t.name,
    n: t.n,
    stones: t.stones,
    target: t.target,
    par: parFor(t.target, sumOf(g.board), PAR_SLACK[slackIdx]),
    slackIdx,
    title: DAILY_TITLES[(dn - 1) % DAILY_TITLES.length],
    board: g.board,
    seed,
    spawnSeed: hashString(`${SEED_PREFIX}spawn:daily:${dk}`),
  }
}

export function getEndlessConfig(seed?: number): Meadow2048Config {
  const sd = (seed ?? hashString(`${SEED_PREFIX}endless:default`)) >>> 0 || 1
  return {
    mode: 'endless',
    level: null,
    dayNumber: null,
    dayKey: null,
    tierId: 'endless',
    tierName: 'Classic Endless',
    n: 4,
    stones: 0,
    target: 0,
    par: 0,
    slackIdx: 0,
    title: 'Classic Endless',
    board: null,
    seed: sd,
    spawnSeed: sd,
  }
}

/* ==================== GAME STATE, UNDO, SUNBEAM PRUNE, HINT ==================== */

export function createGameState(cfg: Meadow2048Config): Meadow2048State {
  const s: Meadow2048State = {
    mode: cfg.mode,
    level: cfg.level,
    dayNumber: cfg.dayNumber,
    dayKey: cfg.dayKey,
    config: cfg,
    n: cfg.n,
    target: cfg.target,
    board: cfg.board ? cfg.board.slice() : new Array<number>(cfg.n * cfg.n).fill(0),
    rng: cfg.spawnSeed >>> 0 || 1,
    score: 0,
    moves: 0,
    undos: 0,
    hintsUsed: 0,
    maxTile: 0,
    rescueUsed: false,
    won: false,
    over: false,
    lost: false,
    milestones: [],
    undoStack: [],
  }
  if (!cfg.board) {
    spawnTile(s)
    spawnTile(s)
  }
  s.maxTile = maxOf(s.board)
  return s
}

function takeSnapshot(s: Meadow2048State): UndoSnapshot {
  return {
    board: s.board.slice(),
    rng: s.rng,
    score: s.score,
    moves: s.moves,
    maxTile: s.maxTile,
  }
}

export function refreshEndFlags(s: Meadow2048State): void {
  s.over = !s.won && isDead(s.board, s.n)
  s.lost = s.over && s.rescueUsed
}

export function stateMove(s: Meadow2048State, dir: MoveDir): StateMoveResult {
  if (!s || s.won || s.lost || dir < 0 || dir > 3) {
    return { moved: false, reason: 'invalid' }
  }
  const r = simulateMove(s.board, s.n, dir)
  if (!r.moved) return { moved: false, reason: 'blocked' }

  s.undoStack.push(takeSnapshot(s))
  if (s.undoStack.length > UNDO_MAX) s.undoStack.shift()

  s.board = r.board
  s.score += r.gained
  s.moves++

  const sp = spawnTile(s)
  const prevMax = s.maxTile
  const newlyReached: number[] = []
  s.maxTile = maxOf(s.board)

  if (s.mode === 'endless') {
    for (const m of MILESTONES) {
      if (s.maxTile >= m && prevMax < m && !s.milestones.includes(m)) {
        s.milestones.push(m)
        newlyReached.push(m)
      }
    }
  } else if (s.target > 0 && s.maxTile >= s.target) {
    s.won = true
  }

  refreshEndFlags(s)
  return {
    moved: true,
    dir,
    gained: r.gained,
    anims: r.anims,
    merged: r.merged,
    maxMerge: r.maxMerge,
    spawn: sp,
    won: s.won,
    over: s.over,
    lost: s.lost,
    milestones: newlyReached,
  }
}

export function canUndo(s: Meadow2048State | null): boolean {
  return Boolean(s && !s.won && !s.lost && s.undoStack.length > 0)
}

export function stateUndo(s: Meadow2048State): UndoResult | null {
  if (!canUndo(s)) return null
  const p = s.undoStack.pop()!
  s.board = p.board.slice()
  s.rng = p.rng
  s.score = p.score
  s.moves = p.moves
  s.maxTile = p.maxTile
  s.undos++
  // rescueUsed stays monotonically true once Sunbeam Prune has been triggered.
  refreshEndFlags(s)
  return { undone: true, remaining: s.undoStack.length, rescueUsed: s.rescueUsed }
}

/**
 * 1×/board Sunbeam Prune rescue:
 * Clears ALL tiles of the lowest active value. If every active tile shares that
 * lowest value, clears only the single lowest tile nearest a corner so the garden
 * is never emptied. Acts as a strict Undo barrier (`undoStack.length = 0`) and
 * permanently latches `rescueUsed = true` across any future post-prune Undo steps.
 */
export function stateApplySunbeamPrune(s: Meadow2048State): PruneResult | null {
  if (!s || s.won || s.lost || s.rescueUsed) return null
  const n = s.n
  const tiles: number[] = []
  for (let i = 0; i < s.board.length; i++) {
    if (s.board[i] > 0) tiles.push(i)
  }
  if (tiles.length < 2) return null

  let lo = Infinity
  for (const i of tiles) {
    if (s.board[i] < lo) lo = s.board[i]
  }
  let cells = tiles.filter((i) => s.board[i] === lo)
  let kind: 'lowest' | 'corner' = 'lowest'
  if (cells.length === tiles.length) {
    const cornerDist = (i: number) => {
      const r = (i / n) | 0
      const c = i % n
      return Math.min(r, n - 1 - r) + Math.min(c, n - 1 - c)
    }
    cells = [cells.reduce((a, i) => (cornerDist(i) < cornerDist(a) ? i : a))]
    kind = 'corner'
  }

  for (const i of cells) s.board[i] = 0
  s.rescueUsed = true
  s.undoStack.length = 0
  s.maxTile = maxOf(s.board)
  refreshEndFlags(s)
  return {
    rescued: true,
    kind,
    value: lo,
    cells,
    count: cells.length,
    rescueUsed: true,
  }
}

export function evaluateBoardHeuristic(board: readonly number[], n: number): number {
  let empties = 0
  let mono = 0
  let smooth = 0
  let maxVal = 0
  let maxIdx = -1
  const lg = (v: number) => (v > 0 ? Math.log2(v) : 0)

  for (let i = 0; i < board.length; i++) {
    const v = board[i]
    if (v === 0) empties++
    else if (v > maxVal) {
      maxVal = v
      maxIdx = i
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < n; a++) {
      let inc = 0
      let dec = 0
      for (let k = 0; k + 1 < n; k++) {
        const i0 = pass ? k * n + a : a * n + k
        const i1 = pass ? (k + 1) * n + a : a * n + k + 1
        const x = lg(board[i0])
        const y = lg(board[i1])
        if (x > y) dec += x - y
        else inc += y - x
        if (board[i0] > 0 && board[i1] > 0) smooth -= Math.abs(x - y)
      }
      mono -= Math.min(inc, dec)
    }
  }

  const corner = [0, n - 1, n * (n - 1), n * n - 1].includes(maxIdx)
  return empties * 28 + mono * 14 + smooth * 3 + (corner ? lg(maxVal) * 12 : 0)
}

export function findHint(s: Meadow2048State): HintResult | null {
  if (!s || s.won || s.lost) return null
  let best: { dir: MoveDir; score: number; gained: number; empties: number; corner: boolean } | null = null

  for (const d of [0, 1, 2, 3] as const) {
    const r = simulateMove(s.board, s.n, d)
    if (!r.moved) continue
    let follow = -Infinity
    for (const d2 of [0, 1, 2, 3] as const) {
      const r2 = simulateMove(r.board, s.n, d2)
      if (r2.moved) {
        follow = Math.max(follow, evaluateBoardHeuristic(r2.board, s.n) + r2.gained)
      }
    }
    const sc = evaluateBoardHeuristic(r.board, s.n) + r.gained * 2 + (follow > -Infinity ? follow * 0.5 : -400)
    if (!best || sc > best.score) {
      let empties = 0
      let mx = 0
      let mi = -1
      for (let i = 0; i < r.board.length; i++) {
        const v = r.board[i]
        if (v === 0) empties++
        else if (v > mx) {
          mx = v
          mi = i
        }
      }
      const n = s.n
      const corner = [0, n - 1, n * (n - 1), n * n - 1].includes(mi)
      best = { dir: d, score: sc, gained: r.gained, empties, corner }
    }
  }

  if (!best) return null
  const name = DIR_NAMES[best.dir]
  const arrow = DIR_ARROWS[best.dir]
  const message = `Hint: ${arrow} ${name} — ${best.gained ? `+${best.gained} merge, ` : ''}${
    best.corner ? 'keeps top tile cornered' : `${best.empties} free cells`
  }`
  return { ...best, name, arrow, message }
}

export function ladderGoalFor(s: Meadow2048State): number {
  if (s.mode !== 'endless') return s.target
  for (const m of MILESTONES) {
    if (s.maxTile < m) return m
  }
  return 32768
}

/* ==================== TIMER, RATING & SHARE SUMMARY ==================== */

export function createRunTimer(nowMs: number): RunTimer {
  return { elapsedMs: 0, running: false, lastMs: nowMs }
}

export function updateRunTimer(tm: RunTimer, nowMs: number, shouldRun: boolean): number {
  if (tm.running) {
    tm.elapsedMs += Math.max(0, nowMs - tm.lastMs)
  }
  tm.lastMs = nowMs
  tm.running = Boolean(shouldRun)
  return Math.floor(tm.elapsedMs / 1000)
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function computeRating(s: Meadow2048State): RatingInfo {
  const par = s.config.par || 0
  const clean = !s.rescueUsed && s.undos === 0
  const stars: 1 | 2 | 3 =
    clean && s.moves <= par ? 3 : clean || s.moves <= Math.ceil(par * 1.35) ? 2 : 1
  const pureBonus = s.rescueUsed ? 0 : 500
  const parBonus = Math.max(0, (par - s.moves) * 10)
  return {
    score: s.score + pureBonus + parBonus,
    pureBonus,
    parBonus,
    stars,
  }
}

export function buildShareText(s: Meadow2048State, elapsedSec: number, rating: RatingInfo): string {
  const goalTile = tileInfo(s.target) ?? LADDER[0]
  const header =
    s.mode === 'daily'
      ? `Meadow 2048 · Daily #${s.dayNumber} (${s.target} ${goalTile.name})`
      : `Meadow 2048 · Level ${s.level} (${s.target} ${goalTile.name})`
  const starsLine = `${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)} · ${s.moves}/${s.config.par} moves · ${formatTime(elapsedSec)}`
  const bloomLine = `${s.rescueUsed ? '☀ Sunbeam' : 'Pure bloom'} · ${rating.score.toLocaleString('en-US')} pts`
  return [header, starsLine, bloomLine, 'quickminigames.site/meadow-2048'].join('\n')
}
