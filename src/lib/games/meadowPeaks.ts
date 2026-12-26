/**
 * Pure deterministic 52-card Botanical Tri-Peaks Solitaire engine for MEADOW PEAKS.
 *
 * Zero DOM dependencies, zero browser storage dependencies.
 * Guarantees 100% no-Wild solvability across all 100 progressive Campaign Peaks
 * and 1,000+ consecutive Daily UTC seeds via constructive rank-walk synthesis
 * verified by deterministic forward replay.
 */

export type MeadowPeaksMode = 'daily' | 'campaign'

export const MAX_CAMPAIGN_LEVEL = 100
export const TABLEAU_COUNT = 28
export const INITIAL_STOCK_COUNT = 23
export const DECK_SIZE = 52

export const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const

export interface SuitDef {
  readonly id: 0 | 1 | 2 | 3
  readonly code: 'S' | 'H' | 'D' | 'C'
  readonly name: string
  readonly sym: '♠' | '♥' | '♦' | '♣'
  readonly color: string
  readonly accentBg: string
}

/**
 * 4-color colorblind-safe botanical ink palette (all >= 6.0:1 contrast on ivory #fffefb):
 * - Spades: Deep Forest Charcoal
 * - Hearts: Botanical Crimson
 * - Diamonds: Deep Cobalt Sapphire
 * - Clubs: Deep Botanical Emerald
 */
export const SUITS: readonly SuitDef[] = [
  { id: 0, code: 'S', name: 'Spades', sym: '♠', color: '#1a2d22', accentBg: '#e4ebe6' },
  { id: 1, code: 'H', name: 'Hearts', sym: '♥', color: '#b82924', accentBg: '#fae7e6' },
  { id: 2, code: 'D', name: 'Diamonds', sym: '♦', color: '#1a558c', accentBg: '#e5eff8' },
  { id: 3, code: 'C', name: 'Clubs', sym: '♣', color: '#1d663e', accentBg: '#e4f2ea' },
] as const

export const MEADOW_NAMES = [
  'Sunlit Clover',
  'Dewdrop Glen',
  'Fern Terrace',
  'Wildflower Crest',
  'Amber Grove',
  'Cedar Vista',
  'Mossy Hollow',
  'Highland Spire',
  'Sage Conservatory',
  'Botanical Crown',
] as const

export type MeadowName = (typeof MEADOW_NAMES)[number]

export interface PyramidSlotDef {
  readonly id: number
  readonly row: 0 | 1 | 2 | 3
  readonly x: number
  readonly peak: 0 | 1 | 2
  readonly children: readonly number[]
}

/**
 * Classic 28-card 3-Peak pyramid topology:
 * Row 0 (3 peak tips: 0..2) + Row 1 (6 cards: 3..8) + Row 2 (9 cards: 9..17) + Row 3 (10 base cards: 18..27).
 */
export const SLOTS: readonly PyramidSlotDef[] = (() => {
  const list: PyramidSlotDef[] = []
  const r0x = [1.5, 4.5, 7.5]
  for (let i = 0; i < 3; i++) {
    list.push({
      id: i,
      row: 0,
      x: r0x[i],
      peak: i as 0 | 1 | 2,
      children: [3 + i * 2, 4 + i * 2],
    })
  }
  const r1x = [1, 2, 4, 5, 7, 8]
  const r1c: readonly (readonly [number, number])[] = [
    [9, 10],
    [10, 11],
    [12, 13],
    [13, 14],
    [15, 16],
    [16, 17],
  ]
  for (let i = 0; i < 6; i++) {
    list.push({
      id: 3 + i,
      row: 1,
      x: r1x[i],
      peak: Math.floor(i / 2) as 0 | 1 | 2,
      children: r1c[i],
    })
  }
  for (let i = 0; i < 9; i++) {
    list.push({
      id: 9 + i,
      row: 2,
      x: 0.5 + i,
      peak: Math.floor(i / 3) as 0 | 1 | 2,
      children: [18 + i, 19 + i],
    })
  }
  for (let i = 0; i < 10; i++) {
    list.push({
      id: 18 + i,
      row: 3,
      x: i,
      peak: (i < 4 ? 0 : i < 7 ? 1 : 2) as 0 | 1 | 2,
      children: [],
    })
  }
  return list
})()

export const PARENTS: readonly (readonly number[])[] = (() => {
  const p: number[][] = Array.from({ length: TABLEAU_COUNT }, () => [])
  for (let i = 0; i < TABLEAU_COUNT; i++) {
    const ch = SLOTS[i].children
    for (let j = 0; j < ch.length; j++) {
      p[ch[j]].push(i)
    }
  }
  return p
})()

export interface PlayingCard {
  readonly rank: number // 1..13 (A..K)
  readonly suit: 0 | 1 | 2 | 3
  readonly code: string // e.g. 'AS', '10H', 'KD'
}

export interface TableauCard extends PlayingCard {
  readonly slot: number
  faceUp: boolean
  removed: boolean
}

export type SolutionStep = { readonly type: 'play'; readonly slot: number } | { readonly type: 'draw' }

export interface MeadowPeaksDeal {
  readonly mode: MeadowPeaksMode
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  readonly meadowName: MeadowName
  readonly seedStr: string
  readonly tableau: readonly PlayingCard[]
  readonly stock: readonly PlayingCard[]
  readonly initialWaste: PlayingCard
  readonly solution: readonly SolutionStep[]
  readonly parScore: number
}

export interface PlayUndoSnap {
  readonly type: 'play'
  readonly slot: number
  readonly card: PlayingCard
  readonly prevStreak: number
  readonly prevScore: number
  readonly prevMaxStreak: number
  readonly prevPeaksCleared: readonly [boolean, boolean, boolean]
  readonly flippedParents: readonly number[]
  readonly usedWild: boolean
}

export interface DrawUndoSnap {
  readonly type: 'draw'
  readonly card: PlayingCard
  readonly prevStreak: number
  readonly prevScore: number
  readonly prevMaxStreak: number
}

export type UndoSnap = PlayUndoSnap | DrawUndoSnap

export interface MeadowPeaksState {
  readonly deal: MeadowPeaksDeal
  readonly mode: MeadowPeaksMode
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  tableau: TableauCard[]
  stock: PlayingCard[]
  waste: PlayingCard[]
  score: number
  streak: number
  maxStreak: number
  moves: number
  peaksCleared: [boolean, boolean, boolean]
  wildUnlocked: boolean
  wildOnWaste: boolean
  wildConsumed: boolean
  undoStack: UndoSnap[]
  won: boolean
  lost: boolean
}

export type PlayCardResult =
  | { readonly blocked: true; readonly reason: 'covered' | 'rank_mismatch'; readonly slot: number }
  | {
      readonly blocked: false
      readonly slot: number
      readonly card: PlayingCard
      readonly streak: number
      readonly points: number
      readonly peakCleared: number
      readonly peakBonus: number
      readonly flippedParents: readonly number[]
      readonly usedWild: boolean
      readonly fullClearBonus: number
      readonly stockBonus: number
      readonly remaining: number
      readonly won: boolean
      readonly lost: boolean
    }

export type DrawStockResult =
  | { readonly blocked: true; readonly reason: 'wild_active' | 'empty_stock' }
  | {
      readonly blocked: false
      readonly card: PlayingCard
      readonly stockLeft: number
      readonly lost: boolean
    }

export interface WildActivateResult {
  readonly activated: true
}

export interface UndoResult {
  readonly undone: true
  readonly type: 'play' | 'draw'
  readonly slot: number
  readonly flippedParents: readonly number[]
  readonly wildUnlocked: boolean
  readonly wildOnWaste: boolean
}

export interface VerifyDealResult {
  readonly ok: boolean
  readonly reason?: string
  readonly score?: number
  readonly maxStreak?: number
  readonly stockLeft?: number
}

export interface MedalInfo {
  readonly tier: 'Grandmaster' | 'Gold' | 'Silver' | 'Bronze'
  readonly icon: '👑' | '🥇' | '🥈' | '🥉'
  readonly stars: 1 | 2 | 3 | 4
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return value < min ? min : value > max ? max : value
}

export function hashStr(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export function getUtcDayKey(d?: Date): string {
  const dt = d ?? new Date()
  return (
    dt.getUTCFullYear() +
    '-' +
    String(dt.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(dt.getUTCDate()).padStart(2, '0')
  )
}

export function getDailyNumber(dayKey: string): number {
  const parts = String(dayKey).split('-').map(Number)
  const y = parts[0] || 2026
  const m = parts[1] || 1
  const d = parts[2] || 1
  const utc = Date.UTC(y, m - 1, d)
  const epoch = Date.UTC(2026, 0, 1)
  return Math.max(1, Math.floor((utc - epoch) / 86400000) + 1)
}

/**
 * Classic Tri-Peaks wrap-around adjacency: ±1 rank including full Ace (1) <-> King (13) wrap.
 */
export function isRankAdjacent(r1: number, r2: number): boolean {
  if (!Number.isInteger(r1) || !Number.isInteger(r2)) return false
  if (r1 < 1 || r1 > 13 || r2 < 1 || r2 > 13) return false
  const diff = Math.abs(r1 - r2)
  return diff === 1 || diff === 12
}

export function isSlotExposed(slotIdx: number, tableau: readonly TableauCard[]): boolean {
  if (slotIdx < 0 || slotIdx >= TABLEAU_COUNT) return false
  const card = tableau[slotIdx]
  if (!card || card.removed) return false
  const ch = SLOTS[slotIdx].children
  for (let i = 0; i < ch.length; i++) {
    if (!tableau[ch[i]].removed) return false
  }
  return true
}

export function getExposedSlots(tableau: readonly TableauCard[]): number[] {
  const out: number[] = []
  for (let i = 0; i < TABLEAU_COUNT; i++) {
    if (isSlotExposed(i, tableau)) out.push(i)
  }
  return out
}

export function getPlayableSlots(st: MeadowPeaksState): number[] {
  const topRank = st.waste.length > 0 ? st.waste[st.waste.length - 1].rank : 0
  const out: number[] = []
  for (let i = 0; i < TABLEAU_COUNT; i++) {
    const c = st.tableau[i]
    if (!c.removed && c.faceUp && isSlotExposed(i, st.tableau)) {
      if (st.wildOnWaste || isRankAdjacent(c.rank, topRank)) {
        out.push(i)
      }
    }
  }
  return out
}

export function countTableauRemaining(st: MeadowPeaksState): number {
  let n = 0
  for (let i = 0; i < TABLEAU_COUNT; i++) {
    if (!st.tableau[i].removed) n++
  }
  return n
}

interface DealParams {
  readonly minRuns: number
  readonly maxRuns: number
  readonly maxFillers: number
  readonly meadowName: MeadowName
  readonly easyBias: number
}

function getDealParams(mode: MeadowPeaksMode, level: number, dayNumber: number): DealParams {
  if (mode === 'daily') {
    const name = MEADOW_NAMES[(Math.max(1, dayNumber) - 1) % MEADOW_NAMES.length]
    return { minRuns: 9, maxRuns: 12, maxFillers: 3, meadowName: name, easyBias: 0.25 }
  }
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(level || 1)))
  const name = MEADOW_NAMES[Math.min(MEADOW_NAMES.length - 1, Math.floor((lvl - 1) / 10))]
  if (lvl <= 15) {
    return { minRuns: 6, maxRuns: 8, maxFillers: 0, meadowName: name, easyBias: 0.65 }
  }
  if (lvl <= 40) {
    return { minRuns: 8, maxRuns: 11, maxFillers: 2, meadowName: name, easyBias: 0.35 }
  }
  if (lvl <= 75) {
    return { minRuns: 10, maxRuns: 13, maxFillers: 4, meadowName: name, easyBias: 0.15 }
  }
  return { minRuns: 12, maxRuns: 15, maxFillers: 5, meadowName: name, easyBias: 0.0 }
}

function constructSolvableDeal(
  mode: MeadowPeaksMode,
  level: number,
  dayKey: string,
  dayNumber: number,
  seedStr: string,
): MeadowPeaksDeal {
  const params = getDealParams(mode, level, dayNumber)
  const baseSeed = hashStr(seedStr)

  for (let attempt = 0; attempt < 96; attempt++) {
    const rng = mulberry32((baseSeed + Math.imul(attempt, 2654435761)) >>> 0)

    // 1. Build valid clearing order of all 28 tableau slots
    const removed = new Uint8Array(TABLEAU_COUNT)
    const order: number[] = []
    for (let step = 0; step < TABLEAU_COUNT; step++) {
      const avail: number[] = []
      for (let i = 0; i < TABLEAU_COUNT; i++) {
        if (removed[i]) continue
        const ch = SLOTS[i].children
        if (ch.length === 0 || (removed[ch[0]] && removed[ch[1]])) {
          avail.push(i)
        }
      }
      let pickIdx = Math.floor(rng() * avail.length)
      if (params.easyBias > 0 && rng() < params.easyBias) {
        let best = avail[0]
        for (let k = 1; k < avail.length; k++) {
          if (SLOTS[avail[k]].row < SLOTS[best].row) best = avail[k]
        }
        pickIdx = avail.indexOf(best)
      }
      const chosen = avail[pickIdx]
      removed[chosen] = 1
      order.push(chosen)
    }

    // 2. Partition 28 clears into C runs (1 <= C <= 24)
    const numRuns = params.minRuns + Math.floor(rng() * (params.maxRuns - params.minRuns + 1))
    const runLens = new Array<number>(numRuns).fill(1)
    let extraSlots = TABLEAU_COUNT - numRuns
    while (extraSlots > 0) {
      const rIdx = Math.floor(rng() * numRuns)
      runLens[rIdx]++
      extraSlots--
    }

    // 3. Assign ranks along each ±1 wrap-around run from exact 52-card rank multiset (4 of each 1..13)
    const remRank = new Int8Array(14)
    for (let r = 1; r <= 13; r++) remRank[r] = 4

    const anchors = new Int8Array(numRuns)
    const tableauRanks = new Int8Array(TABLEAU_COUNT)
    let pos = 0
    let failed = false

    for (let r = 0; r < numRuns; r++) {
      let maxRem = 0
      for (let k = 1; k <= 13; k++) if (remRank[k] > maxRem) maxRem = remRank[k]
      if (maxRem === 0) {
        failed = true
        break
      }
      const pool: number[] = []
      for (let k = 1; k <= 13; k++) {
        if (remRank[k] >= Math.max(1, maxRem - 1)) pool.push(k)
      }
      let cur = pool[Math.floor(rng() * pool.length)]
      remRank[cur]--
      anchors[r] = cur

      for (let j = 0; j < runLens[r]; j++) {
        const dn = cur === 1 ? 13 : cur - 1
        const up = cur === 13 ? 1 : cur + 1
        const cands: number[] = []
        if (remRank[dn] > 0) cands.push(dn)
        if (remRank[up] > 0) cands.push(up)
        if (cands.length === 0) {
          failed = true
          break
        }
        let nxt: number
        if (cands.length === 1) {
          nxt = cands[0]
        } else {
          const rDn = remRank[dn]
          const rUp = remRank[up]
          if (rDn > rUp) nxt = rng() < 0.78 ? dn : up
          else if (rUp > rDn) nxt = rng() < 0.78 ? up : dn
          else nxt = rng() < 0.5 ? dn : up
        }
        remRank[nxt]--
        tableauRanks[order[pos++]] = nxt
        cur = nxt
      }
      if (failed) break
    }
    if (failed) continue

    // 4. Collect remaining 24 - numRuns unused rank copies
    const leftoverRanks: number[] = []
    for (let k = 1; k <= 13; k++) {
      while (remRank[k] > 0) {
        leftoverRanks.push(k)
        remRank[k]--
      }
    }
    if (leftoverRanks.length !== 24 - numRuns) continue
    shuffleWithRng(leftoverRanks, rng)

    // 5. Assign exact unique suits (0..3) per rank -> guarantees 52 unique cards
    const suitPools: (0 | 1 | 2 | 3)[][] = []
    for (let k = 0; k <= 13; k++) {
      suitPools.push(shuffleWithRng<0 | 1 | 2 | 3>([0, 1, 2, 3], rng))
    }
    const takeCard = (rank: number): PlayingCard => {
      const suit = suitPools[rank].pop() as 0 | 1 | 2 | 3
      return { rank, suit, code: RANK_LABELS[rank] + SUITS[suit].code }
    }

    const tableauCards: PlayingCard[] = new Array(TABLEAU_COUNT)
    for (let i = 0; i < TABLEAU_COUNT; i++) {
      tableauCards[i] = takeCard(tableauRanks[i])
    }
    const initialWaste = takeCard(anchors[0])

    // 6. Interleave optional filler stock draws between runs (keeping total stock == 23)
    const fillerCount = Math.min(params.maxFillers, leftoverRanks.length)
    const fillersBeforeRun = new Array<number>(numRuns).fill(0)
    for (let f = 0; f < fillerCount; f++) {
      if (numRuns > 1) {
        const targetRun = 1 + Math.floor(rng() * (numRuns - 1))
        fillersBeforeRun[targetRun]++
      }
    }

    const drawSeq: PlayingCard[] = []
    const solution: SolutionStep[] = []
    let orderIdx = 0
    let leftIdx = 0

    for (let j = 0; j < runLens[0]; j++) {
      solution.push({ type: 'play', slot: order[orderIdx++] })
    }
    for (let r = 1; r < numRuns; r++) {
      for (let f = 0; f < fillersBeforeRun[r]; f++) {
        drawSeq.push(takeCard(leftoverRanks[leftIdx++]))
        solution.push({ type: 'draw' })
      }
      drawSeq.push(takeCard(anchors[r]))
      solution.push({ type: 'draw' })
      for (let j = 0; j < runLens[r]; j++) {
        solution.push({ type: 'play', slot: order[orderIdx++] })
      }
    }
    while (leftIdx < leftoverRanks.length) {
      drawSeq.push(takeCard(leftoverRanks[leftIdx++]))
    }
    if (drawSeq.length !== INITIAL_STOCK_COUNT) continue

    // Reverse drawSeq so stock.pop() draws drawSeq[0], drawSeq[1], ...
    const stockCards = drawSeq.slice().reverse()

    const draft: MeadowPeaksDeal = {
      mode,
      level: mode === 'campaign' ? level : 0,
      dayKey: mode === 'daily' ? dayKey : '',
      dayNumber: mode === 'daily' ? dayNumber : 0,
      meadowName: params.meadowName,
      seedStr,
      tableau: tableauCards,
      stock: stockCards,
      initialWaste,
      solution,
      parScore: 4000,
    }

    const check = verifyDealSolvable(draft)
    if (check.ok && typeof check.score === 'number') {
      const parScore = Math.max(3200, Math.round((check.score * 0.85) / 100) * 100)
      return { ...draft, parScore }
    }
  }

  throw new Error(`Failed to generate solvable Meadow Peaks deal for ${seedStr}`)
}

export function generateCampaignDeal(level: number): MeadowPeaksDeal {
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(level || 1)))
  return constructSolvableDeal('campaign', lvl, '', 0, `meadow_peaks_campaign_v1_${lvl}`)
}

export function generateDailyDeal(dayKey?: string): MeadowPeaksDeal {
  const key = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : getUtcDayKey()
  const num = getDailyNumber(key)
  return constructSolvableDeal('daily', 0, key, num, `meadow_peaks_daily_v1_${key}`)
}

export function createDealState(deal: MeadowPeaksDeal): MeadowPeaksState {
  const tableau: TableauCard[] = deal.tableau.map((c, idx) => ({
    slot: idx,
    rank: c.rank,
    suit: c.suit,
    code: c.code,
    faceUp: SLOTS[idx].row === 3,
    removed: false,
  }))
  const stock: PlayingCard[] = deal.stock.map((c) => ({ rank: c.rank, suit: c.suit, code: c.code }))
  const waste: PlayingCard[] = [
    { rank: deal.initialWaste.rank, suit: deal.initialWaste.suit, code: deal.initialWaste.code },
  ]
  return {
    deal,
    mode: deal.mode,
    level: deal.level,
    dayKey: deal.dayKey,
    dayNumber: deal.dayNumber,
    tableau,
    stock,
    waste,
    score: 0,
    streak: 0,
    maxStreak: 0,
    moves: 0,
    peaksCleared: [false, false, false],
    wildUnlocked: false,
    wildOnWaste: false,
    wildConsumed: false,
    undoStack: [],
    won: false,
    lost: false,
  }
}

export function stateRestart(st: MeadowPeaksState): void {
  const fresh = createDealState(st.deal)
  st.tableau = fresh.tableau
  st.stock = fresh.stock
  st.waste = fresh.waste
  st.score = 0
  st.streak = 0
  st.maxStreak = 0
  st.moves = 0
  st.peaksCleared = [false, false, false]
  st.wildUnlocked = false
  st.wildOnWaste = false
  st.wildConsumed = false
  st.undoStack = []
  st.won = false
  st.lost = false
}

export function statePlayCard(st: MeadowPeaksState, slotIdx: number): PlayCardResult | null {
  if (!st || st.won || st.lost) return null
  if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= TABLEAU_COUNT) return null
  const card = st.tableau[slotIdx]
  if (!card || card.removed) return null

  if (!card.faceUp || !isSlotExposed(slotIdx, st.tableau)) {
    return { blocked: true, reason: 'covered', slot: slotIdx }
  }

  const topWaste = st.waste[st.waste.length - 1]
  const matches = st.wildOnWaste || (topWaste !== undefined && isRankAdjacent(card.rank, topWaste.rank))
  if (!matches) {
    return { blocked: true, reason: 'rank_mismatch', slot: slotIdx }
  }

  const flippedParents: number[] = []
  const usedWild = st.wildOnWaste
  const snap: PlayUndoSnap = {
    type: 'play',
    slot: slotIdx,
    card: { rank: card.rank, suit: card.suit, code: card.code },
    prevStreak: st.streak,
    prevScore: st.score,
    prevMaxStreak: st.maxStreak,
    prevPeaksCleared: [st.peaksCleared[0], st.peaksCleared[1], st.peaksCleared[2]],
    flippedParents,
    usedWild,
  }

  card.removed = true
  st.waste.push({ rank: card.rank, suit: card.suit, code: card.code })
  if (st.wildOnWaste) {
    st.wildOnWaste = false
    st.wildConsumed = true
  }

  st.streak += 1
  if (st.streak > st.maxStreak) st.maxStreak = st.streak
  const points = 100 * st.streak

  let peakBonus = 0
  let peakCleared = -1
  if (slotIdx <= 2 && !st.peaksCleared[slotIdx]) {
    st.peaksCleared[slotIdx] = true
    peakBonus = 500
    peakCleared = slotIdx
  }

  const parents = PARENTS[slotIdx]
  for (let i = 0; i < parents.length; i++) {
    const pIdx = parents[i]
    if (!st.tableau[pIdx].removed && !st.tableau[pIdx].faceUp && isSlotExposed(pIdx, st.tableau)) {
      st.tableau[pIdx].faceUp = true
      flippedParents.push(pIdx)
    }
  }

  st.score += points + peakBonus
  st.moves += 1
  st.undoStack.push(snap)

  let fullClearBonus = 0
  let stockBonus = 0
  const remaining = countTableauRemaining(st)
  if (remaining === 0) {
    fullClearBonus = 1000
    stockBonus = st.stock.length * 150
    st.score += fullClearBonus + stockBonus
    st.won = true
    st.lost = false
  } else if (st.stock.length === 0 && !st.wildOnWaste && getPlayableSlots(st).length === 0) {
    st.lost = true
  }

  return {
    blocked: false,
    slot: slotIdx,
    card: { rank: card.rank, suit: card.suit, code: card.code },
    streak: st.streak,
    points,
    peakCleared,
    peakBonus,
    flippedParents: flippedParents.slice(),
    usedWild,
    fullClearBonus,
    stockBonus,
    remaining,
    won: st.won,
    lost: st.lost,
  }
}

export function stateDrawStock(st: MeadowPeaksState): DrawStockResult | null {
  if (!st || st.won || st.lost) return null
  if (st.wildOnWaste) return { blocked: true, reason: 'wild_active' }
  if (st.stock.length === 0) return { blocked: true, reason: 'empty_stock' }

  const drawn = st.stock.pop()!
  st.undoStack.push({
    type: 'draw',
    card: drawn,
    prevStreak: st.streak,
    prevScore: st.score,
    prevMaxStreak: st.maxStreak,
  })
  st.waste.push(drawn)
  st.streak = 0
  st.moves += 1

  if (st.stock.length === 0 && getPlayableSlots(st).length === 0) {
    st.lost = true
  }

  return {
    blocked: false,
    card: drawn,
    stockLeft: st.stock.length,
    lost: st.lost,
  }
}

export function stateActivateWild(st: MeadowPeaksState): WildActivateResult | null {
  if (!st || st.won || st.wildUnlocked) return null
  st.wildUnlocked = true
  st.wildOnWaste = true
  st.wildConsumed = false
  st.lost = false
  return { activated: true }
}

/**
 * Steps back the last tableau play or stock draw while STRICTLY preserving
 * the player's 1× Wild Blossom entitlement (never destroying or duplicating Wild).
 */
export function stateUndo(st: MeadowPeaksState): UndoResult | null {
  if (!st || st.won || st.undoStack.length === 0) return null
  const snap = st.undoStack.pop()!

  if (snap.type === 'play') {
    st.waste.pop()
    const t = st.tableau[snap.slot]
    t.removed = false
    t.faceUp = true
    for (let i = 0; i < snap.flippedParents.length; i++) {
      st.tableau[snap.flippedParents[i]].faceUp = false
    }
    st.score = snap.prevScore
    st.streak = snap.prevStreak
    st.maxStreak = snap.prevMaxStreak
    st.peaksCleared = [snap.prevPeaksCleared[0], snap.prevPeaksCleared[1], snap.prevPeaksCleared[2]]
    if (snap.usedWild) {
      st.wildOnWaste = true
      st.wildConsumed = false
    }
    st.lost = false
    st.moves = Math.max(0, st.moves - 1)
    return {
      undone: true,
      type: 'play',
      slot: snap.slot,
      flippedParents: snap.flippedParents.slice(),
      wildUnlocked: st.wildUnlocked,
      wildOnWaste: st.wildOnWaste,
    }
  }

  const drawn = st.waste.pop()!
  st.stock.push(drawn)
  st.score = snap.prevScore
  st.streak = snap.prevStreak
  st.maxStreak = snap.prevMaxStreak
  st.lost = false
  st.moves = Math.max(0, st.moves - 1)
  return {
    undone: true,
    type: 'draw',
    slot: -1,
    flippedParents: [],
    wildUnlocked: st.wildUnlocked,
    wildOnWaste: st.wildOnWaste,
  }
}

export function verifyDealSolvable(deal: MeadowPeaksDeal): VerifyDealResult {
  if (!deal || deal.tableau.length !== TABLEAU_COUNT || deal.stock.length !== INITIAL_STOCK_COUNT || !deal.initialWaste) {
    return { ok: false, reason: 'invalid_split' }
  }
  const seen = new Set<string>()
  const all = [...deal.tableau, ...deal.stock, deal.initialWaste]
  if (all.length !== DECK_SIZE) return { ok: false, reason: 'invalid_deck_size' }

  for (let i = 0; i < all.length; i++) {
    const c = all[i]
    if (!Number.isInteger(c.rank) || c.rank < 1 || c.rank > 13) return { ok: false, reason: 'invalid_rank' }
    if (!Number.isInteger(c.suit) || c.suit < 0 || c.suit > 3) return { ok: false, reason: 'invalid_suit' }
    seen.add(`${c.rank}_${c.suit}`)
  }
  if (seen.size !== DECK_SIZE) return { ok: false, reason: 'duplicate_or_missing_card' }

  const st = createDealState(deal)
  for (let i = 0; i < deal.solution.length; i++) {
    const step = deal.solution[i]
    if (step.type === 'play') {
      const r = statePlayCard(st, step.slot)
      if (!r || r.blocked) return { ok: false, reason: `illegal_play_step_${i}` }
    } else if (step.type === 'draw') {
      const r = stateDrawStock(st)
      if (!r || r.blocked) return { ok: false, reason: `illegal_draw_step_${i}` }
    } else {
      return { ok: false, reason: 'unknown_step' }
    }
  }

  if (!st.won || countTableauRemaining(st) !== 0 || st.wildUnlocked) {
    return { ok: false, reason: 'not_won_after_replay' }
  }

  return {
    ok: true,
    score: st.score,
    maxStreak: st.maxStreak,
    stockLeft: st.stock.length,
  }
}

export function computeMedal(
  score: number,
  parScore: number,
  wildUnlocked: boolean,
  maxStreak: number,
): MedalInfo {
  if (!wildUnlocked && (score >= Math.round(parScore * 1.15) || (score >= parScore && maxStreak >= 6))) {
    return { tier: 'Grandmaster', icon: '👑', stars: 4 }
  }
  if (score >= parScore && (!wildUnlocked || score >= Math.round(parScore * 1.1))) {
    return { tier: 'Gold', icon: '🥇', stars: 3 }
  }
  if (score >= Math.round(parScore * 0.75)) {
    return { tier: 'Silver', icon: '🥈', stars: 2 }
  }
  return { tier: 'Bronze', icon: '🥉', stars: 1 }
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function buildShareText(st: MeadowPeaksState, elapsedSec: number, medal: MedalInfo): string {
  const header =
    st.mode === 'daily'
      ? `MEADOW PEAKS · Daily #${st.dayNumber} (${st.deal.meadowName})`
      : `MEADOW PEAKS · Peak ${st.level} (${st.deal.meadowName})`
  const line2 = `${medal.icon} ${medal.tier} · ${st.score.toLocaleString('en-US')} pts (Par ${st.deal.parScore.toLocaleString('en-US')})`
  const pureNote = st.wildUnlocked ? 'Wild Blossom' : 'Pure Clear'
  const line3 = `⛰️⛰️⛰️ Streak ×${Math.max(1, st.maxStreak)} · Stock +${st.stock.length} · ${formatTime(elapsedSec)} · ${pureNote}`
  return [header, line2, line3, 'https://quickminigames.site/meadow-peaks'].join('\n')
}
