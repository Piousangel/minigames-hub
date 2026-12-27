/**
 * Spider Bloom — Pure Deterministic 104-Card Botanical Spider Solitaire Engine.
 *
 * Ported faithfully from the verified Spider Bloom core:
 * - Two full 52-card decks (104 cards = 8 suits × 13 ranks A..K) across 1-Suit Emerald,
 *   2-Suit Leaf & Rose, and 4-Suit Royal Bloom modes.
 * - Initial deal: 54 cards across 10 tableau columns (4×6 on cols 0–3, 6×5 on cols 4–9,
 *   top card of each column face-up) plus 50 cards in Stock (5 deals of 10 cards).
 * - Movement: contiguous face-up same-suit descending runs move together onto any
 *   rank + 1 card (any suit) or any empty column.
 * - Automatic K→A collapse: completing a 13-card same-suit King-through-Ace sequence
 *   automatically harvests it into one of the 8 trophy slots and flips any newly exposed card.
 * - Stock dealing: deals 10 face-up cards (1 per column). Whenever 10 or more cards occupy
 *   the tableau, all 10 columns must hold at least 1 card before dealing.
 * - Unlimited Undo accurately restores tableau cards, flips, stock deals, and collapsed
 *   K→A runs while preserving the once-per-board Golden Pocket unlock monotonically.
 * - 100 deterministic Campaign Gardens (1–35 1-Suit, 36–75 2-Suit, 76–100 4-Suit) and
 *   1,000+ consecutive Daily UTC deals generated via reverse-constructive Spider synthesis
 *   with coprime 3 tiers × 7 conservatory titles (0 modulo aliasing).
 * - Pause-safe accumulating timer (0s jump on Help modal / tab hide).
 */

export type SpiderMode = 'daily' | 'campaign' | 'practice'
export type TierId = 'emerald' | 'dual' | 'royal'
export type SuitCount = 1 | 2 | 4
export type SuitIndex = 0 | 1 | 2 | 3

export interface SuitMeta {
  readonly id: SuitIndex
  readonly key: 'spades' | 'hearts' | 'clubs' | 'diamonds'
  readonly sym: '♠' | '♥' | '♣' | '♦'
  readonly name: 'Emerald Leaf' | 'Crimson Rose' | 'Indigo Clover' | 'Amber Sun'
  readonly col: string
  readonly tint: string
}

export interface SpiderCard {
  readonly id: number
  readonly suit: SuitIndex
  readonly rank: number
  up: boolean
}

export interface CompletedRun {
  readonly suit: SuitIndex
  readonly cards: SpiderCard[]
}

export interface TierDef {
  readonly id: TierId
  readonly name: string
  readonly suitCount: SuitCount
  readonly minLvl: number
  readonly maxLvl: number
  readonly parBase: number
}

export interface DealConfig {
  readonly mode: SpiderMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly practiceNum: number | null
  readonly tierId: TierId
  readonly tierName: string
  readonly suitCount: SuitCount
  readonly par: number
  readonly title: string
  readonly seed: number
}

export type MoveSource =
  | { readonly type: 'pocket' }
  | { readonly type: 'tableau'; readonly col: number; readonly cardIndex?: number }

export type MoveDest =
  | { readonly type: 'pocket' }
  | { readonly type: 'tableau'; readonly col: number }

export interface MoveHint {
  readonly type: 'move'
  readonly src: MoveSource
  readonly dst: MoveDest
  readonly score: number
}

export interface DealHint {
  readonly type: 'deal'
  readonly score: number
}

export type HintDescriptor = MoveHint | DealHint

export interface CollapsedEvent {
  readonly col: number
  readonly suit: SuitIndex
  readonly cards: readonly SpiderCard[]
  readonly slotIndex: number
  readonly flipped: boolean
}

export interface UndoSnapshot {
  readonly tableau: SpiderCard[][]
  readonly stock: SpiderCard[][]
  readonly completed: CompletedRun[]
  readonly pocketCard: SpiderCard | null
  readonly moves: number
  readonly score: number
}

export interface SpiderState {
  readonly mode: SpiderMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly practiceNum: number | null
  readonly suitCount: SuitCount
  readonly config: DealConfig
  tableau: SpiderCard[][]
  stock: SpiderCard[][]
  completed: CompletedRun[]
  pocketEnabled: boolean
  pocketCard: SpiderCard | null
  moves: number
  score: number
  hintsUsed: number
  rescueUsed: boolean
  won: boolean
  undoStack: UndoSnapshot[]
}

export interface MoveResult {
  readonly moved: boolean
  readonly cards?: readonly SpiderCard[]
  readonly src?: MoveSource
  readonly dst?: MoveDest
  readonly flipped?: boolean
  readonly collapsed?: readonly CollapsedEvent[]
  readonly won?: boolean
}

export interface StockCheckResult {
  readonly ok: boolean
  readonly reason?: 'ended' | 'no_stock' | 'empty_col'
  readonly emptyCols: readonly number[]
}

export interface DealtCardEvent {
  readonly col: number
  readonly card: SpiderCard
}

export interface DealStockResult {
  readonly dealt: boolean
  readonly reason?: 'ended' | 'no_stock' | 'empty_col'
  readonly emptyCols?: readonly number[]
  readonly dealtCards?: readonly DealtCardEvent[]
  readonly collapsed?: readonly CollapsedEvent[]
  readonly won?: boolean
}

export interface UndoResult {
  readonly undone: true
  readonly rescueUsed: boolean
  readonly pocketEnabled: boolean
}

export interface RescueResult {
  readonly rescued: true
  readonly rescueUsed: true
  readonly pocketEnabled: true
  readonly bestMove: HintDescriptor | null
}

export interface RunTimer {
  elapsedMs: number
  running: boolean
  lastMs: number
}

export interface RatingInfo {
  readonly score: number
  readonly pureBonus: number
  readonly effBonus: number
  readonly speedBonus: number
  readonly stars: 1 | 2 | 3
}

export interface SolutionStep {
  readonly type: 'move' | 'stock'
  readonly from?: number
  readonly to?: number
  readonly count?: number
}

export interface GeneratedDeal {
  readonly tableau: SpiderCard[][]
  readonly stock: SpiderCard[][]
  readonly solutionMoves?: readonly SolutionStep[]
}

export const MAX_CAMPAIGN_LEVEL = 100
export const TOTAL_CARDS = 104
export const TABLEAU_COLS = 10
export const TARGET_RUNS = 8

export const SUITS: readonly SuitMeta[] = [
  { id: 0, key: 'spades', sym: '♠', name: 'Emerald Leaf', col: '#145c38', tint: '#e6f4ec' },
  { id: 1, key: 'hearts', sym: '♥', name: 'Crimson Rose', col: '#b81d38', tint: '#fcecef' },
  { id: 2, key: 'clubs', sym: '♣', name: 'Indigo Clover', col: '#243b8c', tint: '#eaeeff' },
  { id: 3, key: 'diamonds', sym: '♦', name: 'Amber Sun', col: '#b85a08', tint: '#fdf0e0' },
]

export const RANK_LBL: readonly string[] = [
  '',
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
]

/** Initial face-down card count per column (4×5 + 6×4 = 44 face-down + 10 face-up = 54 tableau cards). */
export const TARGET_DOWN: readonly number[] = [5, 5, 5, 5, 4, 4, 4, 4, 4, 4]

export const TIERS: readonly TierDef[] = [
  { id: 'emerald', name: '1-Suit Emerald', suitCount: 1, minLvl: 1, maxLvl: 35, parBase: 105 },
  { id: 'dual', name: '2-Suit Leaf & Rose', suitCount: 2, minLvl: 36, maxLvl: 75, parBase: 125 },
  { id: 'royal', name: '4-Suit Royal Bloom', suitCount: 4, minLvl: 76, maxLvl: 100, parBase: 150 },
]

/** 7 conservatory titles (coprime with 3 tiers -> all 21 Daily combinations rotate with 0 aliasing). */
export const CONSERVATORY_TITLES: readonly string[] = [
  'Orchid Glasshouse',
  'Fern Pavilion',
  'Rosewood Veranda',
  'Camellia Atrium',
  'Sunlit Terrarium',
  'Mossy Pergola',
  'Golden Solarium',
]

const COL_INDICES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

export function createRng(seed: number): () => number {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export function getUtcDayKey(date?: Date): string {
  const d = date ?? new Date()
  return (
    String(d.getUTCFullYear()) +
    '-' +
    String(d.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getUTCDate()).padStart(2, '0')
  )
}

export function getDailyNumber(dayKey?: string): number {
  const key = String(dayKey || getUtcDayKey())
  const parts = key.split('-').map(Number)
  const y = parts[0] || 2026
  const m = parts[1] || 1
  const d = parts[2] || 1
  return Math.max(1, Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 86_400_000) + 1)
}

export function cardLabel(card: Pick<SpiderCard, 'suit' | 'rank'>): string {
  return `${RANK_LBL[card.rank] ?? ''}${SUITS[card.suit]?.sym ?? ''}`
}

export function cloneCard(card: SpiderCard): SpiderCard {
  return { id: card.id, suit: card.suit, rank: card.rank, up: Boolean(card.up) }
}

/** Index of the highest card in the contiguous face-up same-suit descending run ending at column top. */
export function runStartIndex(col: readonly SpiderCard[]): number {
  if (col.length === 0) return 0
  let i = col.length - 1
  while (
    i > 0 &&
    col[i - 1].up &&
    col[i - 1].suit === col[i].suit &&
    col[i - 1].rank === col[i].rank + 1
  ) {
    i--
  }
  return i
}

export function getCampaignConfig(level: number): DealConfig {
  const lvl = clamp(Math.floor(level) || 1, 1, MAX_CAMPAIGN_LEVEL)
  const tier = TIERS.find((t) => lvl >= t.minLvl && lvl <= t.maxLvl) ?? TIERS[0]
  return {
    mode: 'campaign',
    level: lvl,
    dayNumber: null,
    dayKey: null,
    practiceNum: null,
    tierId: tier.id,
    tierName: tier.name,
    suitCount: tier.suitCount,
    par: tier.parBase + ((lvl - tier.minLvl) % 5) * 3,
    title: CONSERVATORY_TITLES[(lvl - 1) % CONSERVATORY_TITLES.length],
    seed: hashString(`spider_bloom_v1:camp:${lvl}:${tier.id}`),
  }
}

export function getDailyConfig(dayKey?: string): DealConfig {
  const dk = dayKey || getUtcDayKey()
  const dn = getDailyNumber(dk)
  const tier = TIERS[(dn - 1) % TIERS.length]
  return {
    mode: 'daily',
    level: null,
    dayNumber: dn,
    dayKey: dk,
    practiceNum: null,
    tierId: tier.id,
    tierName: tier.name,
    suitCount: tier.suitCount,
    par: tier.parBase + (dn % 4) * 4,
    title: CONSERVATORY_TITLES[(dn - 1) % CONSERVATORY_TITLES.length],
    seed: hashString(`spider_bloom_v1:daily:${dk}:${dn}`),
  }
}

export function getPracticeConfig(suitCount: SuitCount, num: number): DealConfig {
  const tier = TIERS.find((t) => t.suitCount === suitCount) ?? TIERS[0]
  const n = Math.max(1, Math.floor(num) || 1)
  return {
    mode: 'practice',
    level: null,
    dayNumber: null,
    dayKey: null,
    practiceNum: n,
    tierId: tier.id,
    tierName: tier.name,
    suitCount: tier.suitCount,
    par: tier.parBase,
    title: CONSERVATORY_TITLES[(n - 1) % CONSERVATORY_TITLES.length],
    seed: hashString(`spider_bloom_v1:practice:${tier.suitCount}:${n}`),
  }
}

interface RawReverseMove {
  readonly type: 'move' | 'uncomplete' | 'stock'
  readonly from?: number
  readonly to?: number
  readonly count?: number
  readonly col?: number
  readonly suit?: SuitIndex
}

/**
 * Reverse-constructive solvable Spider Solitaire generator.
 * Starts from 8 completed K→A runs and executes legal reverse Spider moves + 5 stock pulls
 * until all 10 columns match exact TARGET_DOWN face-down counts + 1 face-up card each.
 */
function buildAttempt(seed: number, suitCount: SuitCount): GeneratedDeal | null {
  const rng = createRng(seed)
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]
  const suitsOrder = shuffleInPlace(
    Array.from({ length: 8 }, (_, i) => (i % suitCount) as SuitIndex),
    rng,
  )

  let cid = 0
  const runs: SpiderCard[][] = suitsOrder.map((suit) =>
    Array.from({ length: 13 }, (_, k) => ({ id: cid++, suit, rank: 13 - k, up: true })),
  )

  const dn: SpiderCard[][] = COL_INDICES.map(() => [])
  const up: SpiderCard[][] = COL_INDICES.map(() => [])
  const stockDeals: SpiderCard[][] = []
  const revMoves: RawReverseMove[] = []

  const validLens = (b: number): number[] => {
    const u = up[b]
    const len = u.length
    const maxLen = len - (dn[b].length > 0 ? 1 : 0)
    if (maxLen <= 0) return []
    let runLen = 1
    while (
      runLen < maxLen &&
      u[len - runLen - 1].suit === u[len - runLen].suit &&
      u[len - runLen - 1].rank === u[len - runLen].rank + 1
    ) {
      runLen++
    }
    const out: number[] = []
    for (let k = 1; k <= runLen; k++) {
      const idx = len - k
      if (idx === 0 ? dn[b].length === 0 : u[idx - 1].rank === u[idx].rank + 1) {
        out.push(k)
      }
    }
    return out
  }

  const makesComplete = (colArr: readonly SpiderCard[], addArr: readonly SpiderCard[]): boolean => {
    const total = colArr.length + addArr.length
    if (total < 13) return false
    const getAt = (i: number) => (i < colArr.length ? colArr[i] : addArr[i - colArr.length])
    const s0 = total - 13
    const su = getAt(s0).suit
    for (let i = 0; i < 13; i++) {
      const c = getAt(s0 + i)
      if (c.suit !== su || c.rank !== 13 - i) return false
    }
    return true
  }

  const revMove = (b: number, k: number, a: number, hideTop: boolean) => {
    const moved = up[b].splice(up[b].length - k, k)
    if (hideTop) {
      const hidden = up[a].pop()
      if (hidden) dn[a].push(hidden)
    }
    up[a].push(...moved)
    revMoves.push({ type: 'move', from: a, to: b, count: k })
  }

  const uncomplete = (col: number, run: readonly SpiderCard[], hideTop: boolean) => {
    if (hideTop) {
      const hidden = up[col].pop()
      if (hidden) dn[col].push(hidden)
    }
    up[col].push(...run)
    revMoves.push({ type: 'uncomplete', col, suit: run[0].suit })
  }

  const cols = shuffleInPlace([...COL_INDICES], rng)
  const splitLens = shuffleInPlace([2, 3, 4, 5, 6], rng)
  for (let i = 0; i < 5; i++) uncomplete(cols[i], runs[i], false)
  for (let i = 0; i < 5; i++) revMove(cols[i], 1, cols[5 + i], false)
  for (let i = 0; i < 5; i++) {
    const k = Math.max(2, Math.min(splitLens[i] + Math.floor(rng() * 2), up[cols[i]].length - 3))
    revMove(cols[i], k, cols[5 + i], true)
  }

  const scramble = (steps: number, hideMargin: number) => {
    for (let s = 0; s < steps; s++) {
      const cands: Array<{ b: number; k: number; a: number; h: boolean; w: number }> = []
      for (let b = 0; b < TABLEAU_COLS; b++) {
        for (const k of validLens(b)) {
          if (up[b].length - k < 2) continue
          const mv = up[b].slice(up[b].length - k)
          for (let a = 0; a < TABLEAU_COLS; a++) {
            if (a === b) continue
            const ua = up[a]
            const len = ua.length
            if (len === 1 && dn[a].length < TARGET_DOWN[a] - hideMargin && k >= 2 && k <= 6) {
              cands.push({ b, k, a, h: true, w: 6 })
            }
            if (
              len > 0 &&
              len + k <= 15 &&
              ua[len - 1].rank === mv[0].rank + 1 &&
              !makesComplete(ua, mv)
            ) {
              cands.push({ b, k, a, h: false, w: ua[len - 1].suit !== mv[0].suit ? 10 : 3 })
            }
          }
        }
      }
      if (cands.length === 0) break
      let totalW = 0
      for (const x of cands) totalW += x.w
      let q = rng() * totalW
      let chosen = cands[cands.length - 1]
      for (const x of cands) {
        q -= x.w
        if (q <= 0) {
          chosen = x
          break
        }
      }
      revMove(chosen.b, chosen.k, chosen.a, chosen.h)
    }
  }

  const prepStockPull = (): boolean => {
    const donors = (a: number, fn: (b: number, k: number) => boolean) =>
      COL_INDICES.filter((b) => b !== a && validLens(b).some((k) => up[b].length - k >= 2 && fn(b, k)))

    for (let g = 0; g < 80; g++) {
      const shortCols = COL_INDICES.filter((c) => up[c].length < 2)
      if (shortCols.length === 0) return true
      let progressed = false
      for (const a of shortCols) {
        if (progressed) break
        if (up[a].length === 0) {
          const ds = donors(a, (_, k) => k >= 2)
          if (ds.length > 0) {
            const b = pick(ds)
            const ks = validLens(b).filter((k) => k >= 2 && up[b].length - k >= 2)
            revMove(b, ks[Math.floor(rng() * Math.min(ks.length, 4))], a, false)
            progressed = true
          }
        } else if (dn[a].length < TARGET_DOWN[a] - 1) {
          const ds = donors(a, (_, k) => k >= 2)
          if (ds.length > 0) {
            revMove(pick(ds), 2, a, true)
            progressed = true
          }
        } else {
          const needRank = up[a][0].rank - 1
          const ds = donors(a, (b, k) => up[b][up[b].length - k].rank === needRank)
          if (ds.length > 0) {
            const b = pick(ds)
            const foundK = validLens(b).find(
              (k) => up[b].length - k >= 2 && up[b][up[b].length - k].rank === needRank,
            )
            if (foundK !== undefined) {
              revMove(b, foundK, a, false)
              progressed = true
            }
          }
        }
      }
      if (!progressed) return false
    }
    return false
  }

  let nextRun = 5
  for (let di = 0; di < 5; di++) {
    scramble(18, 2)
    if (!prepStockPull()) return null
    let hasLen2 = COL_INDICES.some((c) => up[c].length === 2 && dn[c].length < TARGET_DOWN[c] - 1)
    if (!hasLen2) {
      const candidates = COL_INDICES.filter((c) => dn[c].length < TARGET_DOWN[c] - 1).sort(
        (x, y) => up[x].length - up[y].length,
      )
      for (const b of candidates) {
        const wk = up[b].length - 2
        if (wk <= 0 || hasLen2) break
        if (validLens(b).includes(wk)) {
          const mv = up[b].slice(up[b].length - wk)
          for (let a = 0; a < TABLEAU_COLS; a++) {
            if (
              a !== b &&
              up[a].length > 0 &&
              up[a][up[a].length - 1].rank === mv[0].rank + 1 &&
              !makesComplete(up[a], mv)
            ) {
              revMove(b, wk, a, false)
              hasLen2 = true
              break
            }
          }
        }
      }
    }
    const pulledRow: SpiderCard[] = []
    for (let c = 0; c < TABLEAU_COLS; c++) {
      const popped = up[c].pop()
      if (!popped) return null
      pulledRow.push(popped)
    }
    stockDeals.push(pulledRow)
    revMoves.push({ type: 'stock' })

    if (nextRun < 8) {
      const readyIns = COL_INDICES.filter(
        (c) => up[c].length === 1 && dn[c].length < TARGET_DOWN[c] - 1,
      )
      if (readyIns.length === 0) return null
      const tc = pick(readyIns)
      uncomplete(tc, runs[nextRun++], true)
      const others = COL_INDICES.filter(
        (c) => c !== tc && up[c].length === 1 && dn[c].length < TARGET_DOWN[c] - 1,
      )
      if (others.length > 0) {
        revMove(tc, 3 + Math.floor(rng() * 7), pick(others), true)
      }
    }
  }

  const tieOrder = shuffleInPlace([...COL_INDICES], rng)
  let remainingDown = 0
  for (let c = 0; c < TABLEAU_COLS; c++) remainingDown += TARGET_DOWN[c] - dn[c].length

  for (let s = 0; s < remainingDown; s++) {
    const ready: number[] = []
    const needBoth: number[] = []
    const fullBuffer: number[] = []
    for (let c = 0; c < TABLEAU_COLS; c++) {
      if (dn[c].length < TARGET_DOWN[c]) {
        if (up[c].length === 1) ready.push(c)
        else needBoth.push(c)
      } else if (up[c].length >= 2) {
        fullBuffer.push(c)
      }
    }
    if (ready.length === 0) return null
    if (needBoth.length > 0) {
      const finishers = ready.filter((a) => TARGET_DOWN[a] - dn[a].length === 1)
      let dumped = false
      if (finishers.length > 0) {
        let best: { b: number; k: number } | null = null
        for (const b of needBoth) {
          const ls = validLens(b).filter((k) => k >= 2 && up[b].length - k >= 1)
          if (ls.length > 0) {
            const k = ls[ls.length - 1]
            if (!best || k > best.k) best = { b, k }
          }
        }
        if (best) {
          revMove(best.b, best.k, pick(finishers), true)
          dumped = true
        }
      }
      if (dumped) continue
      needBoth.sort((x, y) => up[x].length - up[y].length || tieOrder[x] - tieOrder[y])
      revMove(needBoth[0], 1, pick(ready), true)
    } else {
      if (fullBuffer.length === 0) return null
      revMove(pick(fullBuffer), 1, pick(ready), true)
    }
  }

  if (COL_INDICES.some((c) => dn[c].length !== TARGET_DOWN[c] || up[c].length !== 1)) {
    return null
  }

  const tableau: SpiderCard[][] = dn.map((downCards, c) =>
    downCards
      .map((card) => ({ id: card.id, suit: card.suit, rank: card.rank, up: false }))
      .concat([{ id: up[c][0].id, suit: up[c][0].suit, rank: up[c][0].rank, up: true }]),
  )
  const stock: SpiderCard[][] = stockDeals
    .reverse()
    .map((deal) => deal.map((card) => ({ id: card.id, suit: card.suit, rank: card.rank, up: false })))
  const solutionMoves: SolutionStep[] = revMoves
    .reverse()
    .filter((m): m is RawReverseMove & { type: 'move' | 'stock' } => m.type !== 'uncomplete')
    .map((m) =>
      m.type === 'stock'
        ? { type: 'stock' }
        : { type: 'move', from: m.from, to: m.to, count: m.count },
    )

  return { tableau, stock, solutionMoves }
}

export function generateDeal(config: DealConfig, includeSolution = false): GeneratedDeal {
  for (let attempt = 0; attempt < 64; attempt++) {
    const res = buildAttempt((config.seed + Math.imul(attempt, 2654435761)) >>> 0, config.suitCount)
    if (res) {
      return includeSolution ? res : { tableau: res.tableau, stock: res.stock }
    }
  }
  throw new Error(`Spider Bloom deal generation failed for seed ${config.seed}`)
}

/** True iff cards[idx..end] are all face-up, same suit, and strictly descending by 1 rank. */
export function isMovableRun(col: readonly SpiderCard[] | undefined, idx: number): boolean {
  if (!col || idx < 0 || idx >= col.length) return false
  for (let i = idx; i < col.length; i++) {
    if (!col[i].up) return false
    if (i > idx && (col[i].suit !== col[i - 1].suit || col[i].rank !== col[i - 1].rank - 1)) {
      return false
    }
  }
  return true
}

export function countSameSuitLinks(tableau: readonly (readonly SpiderCard[])[]): number {
  let n = 0
  for (const col of tableau) {
    for (let i = 0; i < col.length - 1; i++) {
      if (
        col[i].up &&
        col[i + 1].up &&
        col[i].suit === col[i + 1].suit &&
        col[i].rank === col[i + 1].rank + 1
      ) {
        n++
      }
    }
  }
  return n
}

export function countFaceUpCards(tableau: readonly (readonly SpiderCard[])[]): number {
  let n = 0
  for (const col of tableau) {
    for (const card of col) {
      if (card.up) n++
    }
  }
  return n
}

export function computeBoardScore(state: Pick<SpiderState, 'completed' | 'tableau'>): number {
  return (
    state.completed.length * 250 +
    countSameSuitLinks(state.tableau) * 15 +
    Math.max(0, countFaceUpCards(state.tableau) - 10) * 5
  )
}

export function countTotalCards(
  state: Pick<SpiderState, 'pocketCard' | 'tableau' | 'stock' | 'completed'>,
): number {
  return (
    (state.pocketCard ? 1 : 0) +
    state.tableau.reduce((acc, col) => acc + col.length, 0) +
    state.stock.reduce((acc, deal) => acc + deal.length, 0) +
    state.completed.reduce((acc, run) => acc + run.cards.length, 0)
  )
}

function takeSnapshot(state: SpiderState): UndoSnapshot {
  return {
    tableau: state.tableau.map((col) => col.map(cloneCard)),
    stock: state.stock.map((deal) => deal.map(cloneCard)),
    completed: state.completed.map((run) => ({ suit: run.suit, cards: run.cards.map(cloneCard) })),
    pocketCard: state.pocketCard ? cloneCard(state.pocketCard) : null,
    moves: state.moves,
    score: state.score,
  }
}

export function createGameState(config: DealConfig): SpiderState {
  const deal = generateDeal(config, false)
  const state: SpiderState = {
    mode: config.mode,
    level: config.level,
    dayNumber: config.dayNumber,
    dayKey: config.dayKey,
    practiceNum: config.practiceNum,
    suitCount: config.suitCount,
    config,
    tableau: deal.tableau,
    stock: deal.stock,
    completed: [],
    pocketEnabled: false,
    pocketCard: null,
    moves: 0,
    score: 0,
    hintsUsed: 0,
    rescueUsed: false,
    won: false,
    undoStack: [],
  }
  state.score = computeBoardScore(state)
  return state
}

export function canExecuteMove(
  state: SpiderState,
  src: MoveSource | null | undefined,
  dst: MoveDest | null | undefined,
): boolean {
  if (!state || state.won || !src || !dst) return false
  let moving: SpiderCard[] | null = null
  if (src.type === 'pocket') {
    if (!state.pocketEnabled || !state.pocketCard) return false
    moving = [state.pocketCard]
  } else if (src.type === 'tableau') {
    if (src.col < 0 || src.col >= TABLEAU_COLS) return false
    const col = state.tableau[src.col]
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    if (!isMovableRun(col, idx)) return false
    moving = col.slice(idx)
  } else {
    return false
  }

  if (dst.type === 'pocket') {
    return Boolean(
      state.pocketEnabled && state.pocketCard === null && src.type === 'tableau' && moving.length === 1,
    )
  }

  if (dst.type === 'tableau') {
    if (dst.col < 0 || dst.col >= TABLEAU_COLS) return false
    if (src.type === 'tableau' && src.col === dst.col) return false
    const dstCol = state.tableau[dst.col]
    if (dstCol.length === 0) return true
    const top = dstCol[dstCol.length - 1]
    return top.up && top.rank === moving[0].rank + 1
  }

  return false
}

function checkColumnCollapse(state: SpiderState, colIndex: number): CollapsedEvent[] {
  const col = state.tableau[colIndex]
  const out: CollapsedEvent[] = []
  while (col.length >= 13) {
    const startIdx = col.length - 13
    const suit = col[startIdx].suit
    let ok = true
    for (let i = 0; i < 13; i++) {
      const card = col[startIdx + i]
      if (!card.up || card.suit !== suit || card.rank !== 13 - i) {
        ok = false
        break
      }
    }
    if (!ok) break
    const cards = col.splice(startIdx, 13)
    state.completed.push({ suit, cards })
    let flipped = false
    if (col.length > 0 && !col[col.length - 1].up) {
      col[col.length - 1].up = true
      flipped = true
    }
    out.push({
      col: colIndex,
      suit,
      cards,
      slotIndex: state.completed.length - 1,
      flipped,
    })
  }
  return out
}

export function stateExecuteMove(
  state: SpiderState,
  src: MoveSource,
  dst: MoveDest,
): MoveResult {
  if (!canExecuteMove(state, src, dst)) return { moved: false }
  const snapshot = takeSnapshot(state)
  let cards: SpiderCard[]
  let flipped = false
  let collapsed: CollapsedEvent[] = []

  if (src.type === 'pocket') {
    cards = [state.pocketCard!]
    state.pocketCard = null
  } else {
    const col = state.tableau[src.col]
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    cards = col.splice(idx)
    if (col.length > 0 && !col[col.length - 1].up) {
      col[col.length - 1].up = true
      flipped = true
    }
  }

  if (dst.type === 'pocket') {
    state.pocketCard = cards[0]
  } else {
    state.tableau[dst.col].push(...cards)
    collapsed = checkColumnCollapse(state, dst.col)
  }

  state.moves++
  state.score = computeBoardScore(state)
  state.won = state.completed.length === TARGET_RUNS
  state.undoStack.push(snapshot)

  return {
    moved: true,
    cards,
    src,
    dst,
    flipped,
    collapsed,
    won: state.won,
  }
}

/**
 * Classic Spider empty-column rule: whenever 10 or more cards sit on the tableau,
 * all 10 columns must hold at least 1 card before dealing a row from Stock.
 * If fewer than 10 cards remain on the tableau (rare 7-run endgame), dealing is allowed
 * so the player is never impossibly deadlocked.
 */
export function canDealStock(state: SpiderState): StockCheckResult {
  if (!state || state.won) return { ok: false, reason: 'ended', emptyCols: [] }
  if (state.stock.length === 0) return { ok: false, reason: 'no_stock', emptyCols: [] }
  const tableauCardCount = state.tableau.reduce((acc, col) => acc + col.length, 0)
  const emptyCols = COL_INDICES.filter((c) => state.tableau[c].length === 0)
  if (tableauCardCount >= TABLEAU_COLS && emptyCols.length > 0) {
    return { ok: false, reason: 'empty_col', emptyCols }
  }
  return { ok: true, emptyCols: [] }
}

export function stateDealStock(state: SpiderState): DealStockResult {
  const check = canDealStock(state)
  if (!check.ok) {
    return { dealt: false, reason: check.reason, emptyCols: check.emptyCols }
  }
  const snapshot = takeSnapshot(state)
  const deal = state.stock.shift()!
  const dealtCards: DealtCardEvent[] = []
  const collapsed: CollapsedEvent[] = []

  for (let c = 0; c < TABLEAU_COLS; c++) {
    const card = cloneCard(deal[c])
    card.up = true
    state.tableau[c].push(card)
    dealtCards.push({ col: c, card })
    collapsed.push(...checkColumnCollapse(state, c))
  }

  state.moves++
  state.score = computeBoardScore(state)
  state.won = state.completed.length === TARGET_RUNS
  state.undoStack.push(snapshot)

  return {
    dealt: true,
    dealtCards,
    collapsed,
    won: state.won,
  }
}

export function stateUndo(state: SpiderState): UndoResult | null {
  if (!state || state.undoStack.length === 0) return null
  const keepRescue = Boolean(state.rescueUsed)
  const keepPocket = Boolean(state.pocketEnabled)
  const snap = state.undoStack.pop()!
  state.tableau = snap.tableau
  state.stock = snap.stock
  state.completed = snap.completed
  state.pocketCard = snap.pocketCard
  state.moves = snap.moves
  state.rescueUsed = keepRescue
  state.pocketEnabled = keepPocket
  state.score = computeBoardScore(state)
  state.won = false
  return { undone: true, rescueUsed: keepRescue, pocketEnabled: keepPocket }
}

export function stateApplyGoldenPocketRescue(state: SpiderState): RescueResult | null {
  if (!state || state.won || state.rescueUsed) return null
  state.rescueUsed = true
  state.pocketEnabled = true
  state.pocketCard = null
  return {
    rescued: true,
    rescueUsed: true,
    pocketEnabled: true,
    bestMove: findBestMove(state),
  }
}

export function findSmartDestination(state: SpiderState, src: MoveSource): MoveDest | null {
  let moving: SpiderCard[]
  if (src.type === 'pocket') {
    if (!state.pocketEnabled || !state.pocketCard) return null
    moving = [state.pocketCard]
  } else {
    const col = state.tableau[src.col]
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    if (!isMovableRun(col, idx)) return null
    moving = col.slice(idx)
  }

  let bestCol = -1
  let bestScore = -1e9
  for (let d = 0; d < TABLEAU_COLS; d++) {
    if (src.type === 'tableau' && src.col === d) continue
    if (!canExecuteMove(state, src, { type: 'tableau', col: d })) continue
    const dstCol = state.tableau[d]
    if (dstCol.length > 0) {
      const top = dstCol[dstCol.length - 1]
      const sameSuit = top.suit === moving[0].suit
      const dstRunLen = dstCol.length - runStartIndex(dstCol)
      const completesRun =
        sameSuit && dstRunLen + moving.length >= 13 && moving[moving.length - 1].rank === 1
      const score =
        (completesRun ? 2000 : 0) +
        (sameSuit ? 600 + dstRunLen * 25 : 200) +
        (top.rank === 13 ? 20 : 0)
      if (score > bestScore) {
        bestScore = score
        bestCol = d
      }
    } else {
      const srcIdx =
        src.type === 'tableau'
          ? typeof src.cardIndex === 'number'
            ? src.cardIndex
            : state.tableau[src.col].length - 1
          : -1
      if (!(src.type === 'tableau' && srcIdx === 0)) {
        const score = 80 + (moving[0].rank === 13 ? 40 : 0)
        if (score > bestScore) {
          bestScore = score
          bestCol = d
        }
      }
    }
  }

  if (bestCol >= 0) return { type: 'tableau', col: bestCol }
  if (src.type === 'tableau' && moving.length === 1 && state.pocketEnabled && state.pocketCard === null) {
    return { type: 'pocket' }
  }
  return null
}

export function findBestMove(state: SpiderState): HintDescriptor | null {
  if (!state || state.won) return null
  let best: MoveHint | null = null
  let bestScore = -1e9

  const consider = (src: MoveSource, dst: MoveDest, score: number) => {
    if (score > bestScore && canExecuteMove(state, src, dst)) {
      bestScore = score
      best = { type: 'move', src, dst, score }
    }
  }

  if (state.pocketEnabled && state.pocketCard) {
    const c = state.pocketCard
    for (let d = 0; d < TABLEAU_COLS; d++) {
      const dstCol = state.tableau[d]
      const score = dstCol.length > 0 ? (dstCol[dstCol.length - 1].suit === c.suit ? 720 : 260) + c.rank * 4 : 140
      consider({ type: 'pocket' }, { type: 'tableau', col: d }, score)
    }
  }

  for (let sc = 0; sc < TABLEAU_COLS; sc++) {
    const col = state.tableau[sc]
    if (col.length === 0) continue
    const rs = runStartIndex(col)
    const head = col[rs]
    const runLen = col.length - rs
    const below = rs > 0 ? col[rs - 1] : null
    const exposesHidden = Boolean(below && !below.up)
    const freesColumn = rs === 0
    const breaksOffSuit = Boolean(below && below.up && below.suit !== head.suit)

    for (let d = 0; d < TABLEAU_COLS; d++) {
      if (d === sc) continue
      const dstCol = state.tableau[d]
      if (dstCol.length > 0) {
        const top = dstCol[dstCol.length - 1]
        const sameSuit = top.suit === head.suit
        if (top.rank !== head.rank + 1) continue
        if (!sameSuit && !exposesHidden && !freesColumn && !breaksOffSuit) continue
        const dstRunLen = dstCol.length - runStartIndex(dstCol)
        const completes = sameSuit && dstRunLen + runLen >= 13 && col[col.length - 1].rank === 1
        const score =
          (completes ? 3000 : 0) +
          (sameSuit ? 650 + dstRunLen * 28 + runLen * 14 : 180) +
          (exposesHidden ? 240 : 0) +
          (freesColumn ? 160 : 0) +
          (breaksOffSuit ? 90 : 0)
        consider({ type: 'tableau', col: sc, cardIndex: rs }, { type: 'tableau', col: d }, score)
      } else if (!freesColumn) {
        const score = 130 + (exposesHidden ? 210 : 0) + (head.rank === 13 ? 85 : 0) + (breaksOffSuit ? 70 : 0)
        consider({ type: 'tableau', col: sc, cardIndex: rs }, { type: 'tableau', col: d }, score)
      }
    }

    if (
      state.pocketEnabled &&
      state.pocketCard === null &&
      col.length > 1 &&
      !col[col.length - 2].up
    ) {
      consider({ type: 'tableau', col: sc, cardIndex: col.length - 1 }, { type: 'pocket' }, 110)
    }
  }

  if (best) return best
  if (canDealStock(state).ok) return { type: 'deal', score: 50 }
  return null
}

export function createRunTimer(nowMs: number): RunTimer {
  return { elapsedMs: 0, running: false, lastMs: nowMs }
}

export function updateRunTimer(timer: RunTimer, nowMs: number, shouldRun: boolean): number {
  if (timer.running) {
    timer.elapsedMs += Math.max(0, nowMs - timer.lastMs)
  }
  timer.lastMs = nowMs
  timer.running = Boolean(shouldRun)
  return Math.floor(timer.elapsedMs / 1000)
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function computeRating(state: SpiderState, elapsedSec: number): RatingInfo {
  const pureBonus = state.rescueUsed ? 0 : 600
  const par = state.config.par || 115
  const effBonus = Math.max(0, (par + 35 - state.moves) * 12)
  const speedBonus = Math.max(0, Math.round((480 - elapsedSec) * 2.5))
  const stars: 1 | 2 | 3 =
    !state.rescueUsed && state.moves <= par + 25
      ? 3
      : !state.rescueUsed || state.moves <= par + 65
        ? 2
        : 1
  return {
    score: state.score + pureBonus + effBonus + speedBonus,
    pureBonus,
    effBonus,
    speedBonus,
    stars,
  }
}

export function buildShareText(state: SpiderState, elapsedSec: number, rating: RatingInfo): string {
  const label =
    state.mode === 'daily'
      ? `Daily #${state.dayNumber}`
      : state.mode === 'practice'
        ? `Practice #${state.practiceNum}`
        : `Level ${state.level}`
  return [
    `SPIDER BLOOM · ${label} (${state.config.tierName})`,
    `${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)} · ${state.moves} moves · ${formatTime(elapsedSec)}`,
    `♠♥♣♦ ${state.rescueUsed ? '★Pocket ' : '🌿Pure '}${rating.score.toLocaleString('en-US')} pts`,
    '104-Card Botanical Spider Solitaire',
  ].join('\n')
}
