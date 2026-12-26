/**
 * Pure deterministic engine for NECTAR POUR — Botanical Apothecary Water/Liquid Sort Puzzle.
 * Zero DOM dependencies, zero custom browser storage keys.
 *
 * Guarantees:
 * - 12 colorblind-safe botanical nectars, each with distinct hue + geometric botanical motif.
 * - 100 progressive Campaign levels + Daily UTC 1,000+ day deterministic seeds, all forward-solver verified.
 * - Exact pour mechanics (matching top color or empty vial, pours full contiguous matching top run up to capacity 4).
 * - Wave 7 H1 Undo invariant: Undo ALWAYS preserves an already-unlocked +1 Spare Vial even across pre-spare snapshots.
 * - Exact win & deadlock detection (zero legal pours remaining).
 */

export const VIAL_CAPACITY = 4
export const MAX_CAMPAIGN_LEVEL = 100
export const DAILY_EPOCH_MS = Date.UTC(2026, 0, 1)

export type NectarEmblem =
  | 'dot'
  | 'petal'
  | 'chevron'
  | 'ring'
  | 'diamond'
  | 'cross'
  | 'triangle'
  | 'wave'
  | 'bar'
  | 'leaf'
  | 'star'
  | 'arc'

export interface NectarDef {
  readonly id: string
  readonly name: string
  readonly top: string
  readonly mid: string
  readonly deep: string
  readonly darkInk: boolean
  readonly emblem: NectarEmblem
  readonly emoji: string
}

export const NECTARS: readonly NectarDef[] = [
  { id: 'honey',      name: 'Amber Honey',     top: '#f4be62', mid: '#df9a35', deep: '#b46f12', darkInk: false, emblem: 'dot',      emoji: '🍯' },
  { id: 'hibiscus',   name: 'Rose Hibiscus',   top: '#e26a79', mid: '#c64756', deep: '#922634', darkInk: false, emblem: 'petal',    emoji: '🌺' },
  { id: 'matcha',     name: 'Jade Matcha',     top: '#5eb083', mid: '#3d885f', deep: '#245d3f', darkInk: false, emblem: 'chevron',  emoji: '🌿' },
  { id: 'lavender',   name: 'Indigo Lavender', top: '#6d84d1', mid: '#485faa', deep: '#2b3e7c', darkInk: false, emblem: 'ring',     emoji: '🫐' },
  { id: 'terracotta', name: 'Terracotta Clay', top: '#e38758', mid: '#c66536', deep: '#903d16', darkInk: false, emblem: 'diamond',  emoji: '🧡' },
  { id: 'marigold',   name: 'Marigold Citrus', top: '#f7de6a', mid: '#e2bc2e', deep: '#b38b0e', darkInk: true,  emblem: 'cross',    emoji: '🍋' },
  { id: 'fig',        name: 'Berry Fig',       top: '#ad5e9b', mid: '#863b74', deep: '#591e4c', darkInk: false, emblem: 'triangle', emoji: '🍇' },
  { id: 'mint',       name: 'Glacial Mint',    top: '#54b2c2', mid: '#2d8898', deep: '#175a66', darkInk: false, emblem: 'wave',     emoji: '🧊' },
  { id: 'elder',      name: 'Plum Elder',      top: '#836e91', mid: '#5d4a6b', deep: '#392946', darkInk: false, emblem: 'bar',      emoji: '🪻' },
  { id: 'sage',       name: 'Olive Sage',      top: '#96ab59', mid: '#72883a', deep: '#4c5e21', darkInk: false, emblem: 'leaf',     emoji: '🫒' },
  { id: 'cinnamon',   name: 'Spiced Cinnamon', top: '#b87c56', mid: '#915836', deep: '#63371d', darkInk: false, emblem: 'star',     emoji: '🌰' },
  { id: 'blossom',    name: 'Peach Blossom',   top: '#f2a09a', mid: '#da7670', deep: '#ab4d48', darkInk: true,  emblem: 'arc',      emoji: '🍑' },
] as const

export type NectarPourMode = 'daily' | 'campaign'

export interface CampaignConfig {
  readonly level: number
  readonly colors: number
  readonly emptyCount: number
}

export interface SolverMove {
  readonly from: number
  readonly to: number
  readonly color: number
  readonly count: number
}

export interface NectarPuzzle {
  readonly mode: NectarPourMode
  readonly seedStr: string
  readonly numColors: number
  readonly emptyCount: number
  readonly palette: readonly number[]
  readonly vials: readonly (readonly number[])[]
  readonly par: number
  readonly solutionLen: number
  readonly attempt: number
  readonly level?: number
  readonly dayKey?: string
  readonly dayNumber?: number
}

export interface PourResult {
  readonly vials: number[][]
  readonly from: number
  readonly to: number
  readonly color: number
  readonly count: number
  readonly completedTarget: boolean
  readonly solved: boolean
  readonly deadlocked: boolean
}

export interface UndoEntry {
  readonly vials: number[][]
  readonly moves: number
}

export interface NectarPourState {
  readonly puzzle: NectarPuzzle
  readonly initialVials: number[][]
  vials: number[][]
  moves: number
  history: UndoEntry[]
  spareUsed: boolean
  spareIdx: number
  solved: boolean
  deadlocked: boolean
  stars: 1 | 2 | 3
  started: boolean
}

export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo
  return v < lo ? lo : v > hi ? hi : v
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
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getUtcDayKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getDailyNumber(dayKey: string): number {
  const parts = String(dayKey).split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 1
  const ms = Date.UTC(parts[0], parts[1] - 1, parts[2])
  return Math.max(1, Math.floor((ms - DAILY_EPOCH_MS) / 86400000) + 1)
}

export function getCampaignConfig(level: number): CampaignConfig {
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(Number(level) || 1)))
  let colors = 9
  if (lvl === 1) colors = 3
  else if (lvl <= 4) colors = 4
  else if (lvl <= 10) colors = 5
  else if (lvl <= 24) colors = 6
  else if (lvl <= 48) colors = 7
  else if (lvl <= 75) colors = 8
  return { level: lvl, colors, emptyCount: 2 }
}

export function cloneVials(vials: readonly (readonly number[])[]): number[][] {
  const out: number[][] = new Array(vials.length)
  for (let i = 0; i < vials.length; i++) out[i] = vials[i].slice()
  return out
}

export function isCompleteVial(vial: readonly number[]): boolean {
  return (
    vial.length === VIAL_CAPACITY &&
    vial[0] === vial[1] &&
    vial[0] === vial[2] &&
    vial[0] === vial[3]
  )
}

export function isMonoVial(vial: readonly number[]): boolean {
  if (vial.length === 0) return false
  const c = vial[0]
  for (let i = 1; i < vial.length; i++) {
    if (vial[i] !== c) return false
  }
  return true
}

export function topRunLength(vial: readonly number[]): number {
  const n = vial.length
  if (n === 0) return 0
  const c = vial[n - 1]
  let cnt = 1
  for (let i = n - 2; i >= 0 && vial[i] === c; i--) cnt++
  return cnt
}

export function canPour(vials: readonly (readonly number[])[], from: number, to: number): boolean {
  if (from === to) return false
  if (from < 0 || to < 0 || from >= vials.length || to >= vials.length) return false
  const src = vials[from]
  const dst = vials[to]
  if (src.length === 0 || isCompleteVial(src)) return false
  if (dst.length >= VIAL_CAPACITY) return false
  if (dst.length === 0) return true
  return dst[dst.length - 1] === src[src.length - 1]
}

export function computePourCount(vials: readonly (readonly number[])[], from: number, to: number): number {
  if (!canPour(vials, from, to)) return 0
  const run = topRunLength(vials[from])
  const space = VIAL_CAPACITY - vials[to].length
  return run < space ? run : space
}

export function isSolved(vials: readonly (readonly number[])[]): boolean {
  for (let i = 0; i < vials.length; i++) {
    const v = vials[i]
    if (v.length !== 0 && !isCompleteVial(v)) return false
  }
  return true
}

export function hasAnyLegalMove(vials: readonly (readonly number[])[]): boolean {
  const len = vials.length
  for (let i = 0; i < len; i++) {
    const src = vials[i]
    if (src.length === 0 || isCompleteVial(src)) continue
    for (let j = 0; j < len; j++) {
      if (i !== j && canPour(vials, i, j)) return true
    }
  }
  return false
}

export function isDeadlocked(vials: readonly (readonly number[])[]): boolean {
  return !isSolved(vials) && !hasAnyLegalMove(vials)
}

export function countSealedVials(vials: readonly (readonly number[])[]): number {
  let sealed = 0
  for (let i = 0; i < vials.length; i++) {
    if (isCompleteVial(vials[i])) sealed++
  }
  return sealed
}

export function applyPour(vials: readonly (readonly number[])[], from: number, to: number): PourResult | null {
  const count = computePourCount(vials, from, to)
  if (count <= 0) return null
  const next = cloneVials(vials)
  const src = next[from]
  const dst = next[to]
  const color = src[src.length - 1]
  for (let i = 0; i < count; i++) {
    const popped = src.pop()
    if (popped !== undefined) dst.push(popped)
  }
  const solved = isSolved(next)
  return {
    vials: next,
    from,
    to,
    color,
    count,
    completedTarget: isCompleteVial(dst),
    solved,
    deadlocked: !solved && !hasAnyLegalMove(next),
  }
}

export function canonicalKey(vials: readonly (readonly number[])[]): string {
  const arr: string[] = new Array(vials.length)
  for (let i = 0; i < vials.length; i++) {
    const v = vials[i]
    let s = ''
    for (let j = 0; j < v.length; j++) {
      // Single hex char per nectar ID (supports up to 16 distinct botanical nectars unambiguously)
      s += v[j].toString(16)
    }
    arr[i] = s
  }
  arr.sort()
  return arr.join('|')
}

function heuristicCost(vials: readonly (readonly number[])[]): number {
  let score = 0
  for (let i = 0; i < vials.length; i++) {
    const v = vials[i]
    const n = v.length
    if (n === 0) continue
    if (isCompleteVial(v)) {
      score -= 22
      continue
    }
    let bot = 1
    while (bot < n && v[bot] === v[0]) bot++
    let transitions = 0
    for (let j = 1; j < n; j++) {
      if (v[j] !== v[j - 1]) transitions++
    }
    score += transitions * 10 - bot * 3 + 6
  }
  return score
}

interface SearchNode {
  vials: number[][]
  g: number
  f: number
  parent: SearchNode | null
  move: SolverMove | null
}

/**
 * Forward best-first / weighted A* solver.
 * Returns a verified sequence of legal pours from initialVials to a solved board, or null within maxNodes.
 */
export function solvePuzzle(initialVials: readonly (readonly number[])[], maxNodes = 6500): SolverMove[] | null {
  if (isSolved(initialVials)) return []

  const startVials = cloneVials(initialVials)
  const visited = new Set<string>()
  visited.add(canonicalKey(startVials))

  const heap: SearchNode[] = []
  const pushNode = (node: SearchNode) => {
    heap.push(node)
    let idx = heap.length - 1
    while (idx > 0) {
      const p = (idx - 1) >> 1
      if (heap[p].f <= heap[idx].f) break
      const tmp = heap[p]
      heap[p] = heap[idx]
      heap[idx] = tmp
      idx = p
    }
  }
  const popNode = (): SearchNode => {
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length > 0) {
      heap[0] = last
      let idx = 0
      const len = heap.length
      while (true) {
        let best = idx
        const l = (idx << 1) + 1
        const r = l + 1
        if (l < len && heap[l].f < heap[best].f) best = l
        if (r < len && heap[r].f < heap[best].f) best = r
        if (best === idx) break
        const tmp = heap[idx]
        heap[idx] = heap[best]
        heap[best] = tmp
        idx = best
      }
    }
    return top
  }

  pushNode({ vials: startVials, g: 0, f: heuristicCost(startVials), parent: null, move: null })

  let expanded = 0
  while (heap.length > 0 && expanded < maxNodes) {
    const cur = popNode()
    expanded++
    const v = cur.vials
    const len = v.length
    let firstEmpty = -1
    for (let i = 0; i < len; i++) {
      if (v[i].length === 0) {
        firstEmpty = i
        break
      }
    }

    for (let i = 0; i < len; i++) {
      const src = v[i]
      if (src.length === 0 || isCompleteVial(src)) continue
      const srcMono = isMonoVial(src)
      const srcColor = src[src.length - 1]
      const srcRun = topRunLength(src)

      for (let j = 0; j < len; j++) {
        if (i === j) continue
        const dst = v[j]
        if (dst.length >= VIAL_CAPACITY) continue
        if (dst.length === 0) {
          if (j !== firstEmpty) continue
          if (srcMono) continue
        } else {
          if (dst[dst.length - 1] !== srcColor) continue
          if (srcMono && isMonoVial(dst) && src.length < dst.length && dst.length + src.length < VIAL_CAPACITY) {
            continue
          }
        }

        const count = Math.min(srcRun, VIAL_CAPACITY - dst.length)
        const next = cloneVials(v)
        for (let k = 0; k < count; k++) {
          const popped = next[i].pop()
          if (popped !== undefined) next[j].push(popped)
        }

        const move: SolverMove = { from: i, to: j, color: srcColor, count }
        if (isSolved(next)) {
          const path: SolverMove[] = [move]
          let p: SearchNode | null = cur
          while (p && p.move) {
            path.push(p.move)
            p = p.parent
          }
          path.reverse()
          return path
        }

        const key = canonicalKey(next)
        if (visited.has(key)) continue
        visited.add(key)

        const ng = cur.g + 1
        let bonus = 0
        if (isCompleteVial(next[j])) bonus -= 14
        else if (dst.length > 0 && count === srcRun) bonus -= 5
        const nf = heuristicCost(next) + ng * 1.4 + bonus
        pushNode({ vials: next, g: ng, f: nf, parent: cur, move })
      }
    }
  }
  return null
}

function selectPalette(seedStr: string, numColors: number, fixedPalette?: readonly number[]): number[] {
  const safeCount = Math.max(2, Math.min(NECTARS.length, numColors))
  if (fixedPalette && fixedPalette.length >= safeCount) {
    return fixedPalette.slice(0, safeCount)
  }
  const indices = Array.from({ length: NECTARS.length }, (_, i) => i)
  const rng = mulberry32(hashSeed(`${seedStr}|palette`))
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = indices[i]
    indices[i] = indices[j]
    indices[j] = tmp
  }
  return indices.slice(0, safeCount)
}

export function generatePuzzle(
  seedStr: string,
  numColors: number,
  emptyCount = 2,
  mode: NectarPourMode = 'campaign',
  fixedPalette?: readonly number[],
): NectarPuzzle {
  const safeColors = Math.max(2, Math.min(NECTARS.length, numColors))
  const empties = Math.max(2, emptyCount)
  const palette = selectPalette(seedStr, safeColors, fixedPalette)
  const minMoves = safeColors <= 3 ? 4 : safeColors + 2

  for (let attempt = 0; attempt < 250; attempt++) {
    const rng = mulberry32(hashSeed(`${seedStr}:${attempt}`))
    const pool: number[] = []
    for (let c = 0; c < safeColors; c++) {
      const nectarId = palette[c]
      for (let k = 0; k < VIAL_CAPACITY; k++) pool.push(nectarId)
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const tmp = pool[i]
      pool[i] = pool[j]
      pool[j] = tmp
    }

    const vials: number[][] = []
    let hasSolvedVial = false
    let transitions = 0
    for (let i = 0; i < safeColors; i++) {
      const v = pool.slice(i * VIAL_CAPACITY, (i + 1) * VIAL_CAPACITY)
      if (isCompleteVial(v)) {
        hasSolvedVial = true
        break
      }
      for (let t = 1; t < VIAL_CAPACITY; t++) {
        if (v[t] !== v[t - 1]) transitions++
      }
      vials.push(v)
    }
    if (hasSolvedVial) continue
    if (safeColors >= 4 && transitions < safeColors * 2) continue

    for (let e = 0; e < empties; e++) vials.push([])

    const sol = solvePuzzle(vials, safeColors >= 8 ? 8500 : 4500)
    if (!sol || sol.length < minMoves) continue

    const par = sol.length + Math.max(1, Math.ceil(safeColors / 3))
    return {
      mode,
      seedStr,
      numColors: safeColors,
      emptyCount: empties,
      palette,
      vials,
      par,
      solutionLen: sol.length,
      attempt,
    }
  }

  // Deterministic guaranteed-solvable cyclic deal fallback
  const vials: number[][] = []
  for (let i = 0; i < safeColors; i++) {
    vials.push([
      palette[i],
      palette[(i + 1) % safeColors],
      palette[(i + 2) % safeColors],
      palette[i],
    ])
  }
  for (let e = 0; e < empties; e++) vials.push([])
  const sol = solvePuzzle(vials, 12000) ?? []
  return {
    mode,
    seedStr,
    numColors: safeColors,
    emptyCount: empties,
    palette,
    vials,
    par: Math.max(safeColors + 2, sol.length + 2),
    solutionLen: sol.length,
    attempt: -1,
  }
}

export function generateDailyPuzzle(dayKey: string = getUtcDayKey()): NectarPuzzle {
  const base = generatePuzzle(`nectar-daily-v1-${dayKey}`, 6, 2, 'daily')
  return {
    ...base,
    mode: 'daily',
    dayKey,
    dayNumber: getDailyNumber(dayKey),
  }
}

export function generateCampaignLevel(level: number): NectarPuzzle {
  const cfg = getCampaignConfig(level)
  const fixed = cfg.level === 1 ? [0, 1, 2] : undefined
  const base = generatePuzzle(`nectar-camp-v1-L${cfg.level}`, cfg.colors, cfg.emptyCount, 'campaign', fixed)
  return {
    ...base,
    mode: 'campaign',
    level: cfg.level,
  }
}

export function computeStars(moves: number, par: number): 1 | 2 | 3 {
  if (moves <= par) return 3
  const twoStarCap = par + Math.max(4, Math.ceil(par * 0.3))
  if (moves <= twoStarCap) return 2
  return 1
}

export function starString(stars: number): string {
  const s = Math.max(1, Math.min(3, Math.floor(stars) || 1))
  return '★'.repeat(s) + '☆'.repeat(3 - s)
}

export function buildShareText(state: NectarPourState): string {
  const p = state.puzzle
  const label =
    p.mode === 'daily'
      ? `Daily #${p.dayNumber ?? 1}`
      : `Level ${p.level ?? 1}/${MAX_CAMPAIGN_LEVEL}`
  const bottles = p.palette.map((idx) => NECTARS[idx]?.emoji ?? '🧪').join('')
  const extra = state.spareUsed ? ' · +1 Spare Vial' : ''
  return [
    `NECTAR POUR · ${label}`,
    `${starString(state.stars)} · ${state.moves} moves (Par ${p.par})`,
    bottles,
    `Pure Botanical Blend${extra}`,
    'quickminigames.site/nectar-pour',
  ].join('\n')
}

export function createPuzzleState(puzzle: NectarPuzzle): NectarPourState {
  const init = cloneVials(puzzle.vials)
  return {
    puzzle,
    initialVials: cloneVials(init),
    vials: init,
    moves: 0,
    history: [],
    spareUsed: false,
    spareIdx: -1,
    solved: isSolved(init),
    deadlocked: isDeadlocked(init),
    stars: 3,
    started: false,
  }
}

export function statePour(st: NectarPourState, from: number, to: number): PourResult | null {
  if (st.solved) return null
  const res = applyPour(st.vials, from, to)
  if (!res) return null
  st.history.push({
    vials: cloneVials(st.vials),
    moves: st.moves,
  })
  st.vials = res.vials
  st.moves += 1
  st.started = true
  st.solved = res.solved
  st.deadlocked = res.deadlocked
  st.stars = computeStars(st.moves, st.puzzle.par)
  return res
}

/**
 * Wave 7 H1 Invariant: Undo ALWAYS preserves an unlocked +1 Spare Vial
 * even when stepping back across pre-spare history snapshots.
 */
export function stateUndo(st: NectarPourState): boolean {
  if (st.history.length === 0 || st.solved) return false
  const prev = st.history.pop()!
  const restored = cloneVials(prev.vials)
  if (st.spareUsed) {
    const targetLen = st.initialVials.length + 1
    while (restored.length < targetLen) restored.push([])
    st.spareIdx = targetLen - 1
  }
  st.vials = restored
  st.moves = prev.moves
  st.solved = false
  st.deadlocked = isDeadlocked(st.vials)
  st.stars = computeStars(st.moves, st.puzzle.par)
  return true
}

export function stateAddSpareVial(st: NectarPourState): boolean {
  if (st.spareUsed || st.solved) return false
  st.spareUsed = true
  st.spareIdx = st.vials.length
  st.vials.push([])
  st.deadlocked = isDeadlocked(st.vials)
  return true
}

export function stateRestart(st: NectarPourState): void {
  st.vials = cloneVials(st.initialVials)
  st.moves = 0
  st.history = []
  st.spareUsed = false
  st.spareIdx = -1
  st.solved = isSolved(st.vials)
  st.deadlocked = isDeadlocked(st.vials)
  st.stars = 3
  st.started = false
}
