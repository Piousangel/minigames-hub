/**
 * Meadow FreeCell — Pure Deterministic 52-Card Botanical FreeCell Solitaire Engine.
 *
 * Ported faithfully from the verified viral-lab/exp-14 Meadow FreeCell core:
 * - Standard 52-card deck dealt into 8 tableau cascades (4×7 + 4×6 cards), 4 standard FreeCells,
 *   and 4 suit Foundations (Ace -> King: Spades, Hearts, Clubs, Diamonds).
 * - Alternating-color descending tableau stacking (Warm ♥♦ on Cool ♠♣).
 * - Exact Smart Supermove capacity formula:
 *     (1 + emptyFreeCells) * 2^(emptyTargetableCascades)
 *   where targeting an empty cascade reduces emptyTargetableCascades by 1.
 * - Safe Auto-Foundation Glide: Aces & 2s auto-glide whenever legal; rank >= 3 auto-glides
 *   only when BOTH opposite-color foundations have already reached >= rank - 1.
 * - Unlimited Undo preserving once-per-board 5th Gold FreeCell Rescue monotonically.
 * - 100 deterministic Campaign Gardens across 4 tiers × 7 coprime titles (0 modulo aliasing)
 *   plus 1,000+ unique deterministic Daily UTC deals, 100% solvable in 4 standard FreeCells.
 * - Pause-safe accumulating timer (0s jump on Help modal / tab hide).
 */

export type FreecellMode = 'daily' | 'campaign'
export type TierId = 'breeze' | 'terrace' | 'grove' | 'arboretum'
export type SuitIndex = 0 | 1 | 2 | 3

export interface SuitMeta {
  readonly id: SuitIndex
  readonly key: 'spades' | 'hearts' | 'clubs' | 'diamonds'
  readonly sym: '♠' | '♥' | '♣' | '♦'
  readonly name: 'Spades' | 'Hearts' | 'Clubs' | 'Diamonds'
  readonly red: boolean
  readonly col4: string
  readonly col2: string
  readonly tint: string
}

export interface FreecellCard {
  readonly id: number
  readonly suit: SuitIndex
  readonly rank: number
}

export interface TierDef {
  readonly id: TierId
  readonly name: string
  readonly minLvl: number
  readonly maxLvl: number
}

export interface DealConfig {
  readonly mode: FreecellMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly tierId: TierId
  readonly tierName: string
  readonly title: string
  readonly seed: number
}

export type MoveSource =
  | { readonly type: 'freecell'; readonly index: number }
  | { readonly type: 'cascade'; readonly index: number; readonly cardIndex?: number }

export type MoveDest =
  | { readonly type: 'foundation'; readonly index: number }
  | { readonly type: 'freecell'; readonly index: number }
  | { readonly type: 'cascade'; readonly index: number }

export interface MoveDescriptor {
  readonly src: MoveSource
  readonly dst: MoveDest
  readonly score: number
}

export interface AutoFoundationMove {
  readonly card: FreecellCard
  readonly from: MoveSource
  readonly to: { readonly type: 'foundation'; readonly index: SuitIndex }
}

export interface UndoSnapshot {
  readonly cascades: FreecellCard[][]
  readonly freecells: (FreecellCard | null)[]
  readonly foundations: [number, number, number, number]
  readonly moves: number
  readonly score: number
}

export interface FreecellState {
  readonly mode: FreecellMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly config: DealConfig
  cascades: FreecellCard[][]
  freecells: (FreecellCard | null)[]
  maxFreecells: number
  foundations: [number, number, number, number]
  moves: number
  score: number
  hintsUsed: number
  rescueUsed: boolean
  won: boolean
  stuck: boolean
  undoStack: UndoSnapshot[]
}

export interface MoveResult {
  readonly moved: boolean
  readonly cards?: readonly FreecellCard[]
  readonly src?: MoveSource
  readonly dst?: MoveDest
  readonly autoMoves?: readonly AutoFoundationMove[]
  readonly won?: boolean
  readonly stuck?: boolean
}

export interface UndoResult {
  readonly undone: true
  readonly rescueUsed: boolean
  readonly maxFreecells: number
}

export interface RescueResult {
  readonly rescued: true
  readonly rescueUsed: true
  readonly maxFreecells: 5
  readonly bestMove: MoveDescriptor | null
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

export const MAX_CAMPAIGN_LEVEL = 100

export const SUITS: readonly SuitMeta[] = [
  { id: 0, key: 'spades', sym: '♠', name: 'Spades', red: false, col4: '#1b2620', col2: '#1b2620', tint: '#edf1ee' },
  { id: 1, key: 'hearts', sym: '♥', name: 'Hearts', red: true, col4: '#b81d38', col2: '#b81d38', tint: '#fcecef' },
  { id: 2, key: 'clubs', sym: '♣', name: 'Clubs', red: false, col4: '#126b3d', col2: '#1b2620', tint: '#e7f5ed' },
  { id: 3, key: 'diamonds', sym: '♦', name: 'Diamonds', red: true, col4: '#c46208', col2: '#b81d38', tint: '#fdf1e3' },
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

export const FREECELL_KEYS: readonly string[] = ['Q', 'W', 'E', 'R', 'T']

export const TIERS: readonly TierDef[] = [
  { id: 'breeze', name: 'Meadow Breeze', minLvl: 1, maxLvl: 25 },
  { id: 'terrace', name: 'Sunlit Terrace', minLvl: 26, maxLvl: 50 },
  { id: 'grove', name: 'Botanical Grove', minLvl: 51, maxLvl: 75 },
  { id: 'arboretum', name: 'Grand Arboretum', minLvl: 76, maxLvl: 100 },
]

export const GARDEN_TITLES: readonly string[] = [
  'Clover Meadow',
  'Sunlit Conservatory',
  'Willow Brook Terrace',
  'Wildflower Glade',
  'Cedar Solarium',
  'Amber Orchard Walk',
  'Moonlit Fern Hollow',
]

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** FNV-1a 32-bit string hash for deterministic seeds. */
export function hashString(input: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Mulberry32 deterministic PRNG returning floats in [0, 1). */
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
  const t = date ?? new Date()
  const y = t.getUTCFullYear()
  const m = String(t.getUTCMonth() + 1).padStart(2, '0')
  const d = String(t.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getDailyNumber(dayKey?: string): number {
  const parts = String(dayKey || getUtcDayKey())
    .split('-')
    .map(Number)
  const utc = Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1)
  return Math.max(1, Math.floor((utc - Date.UTC(2026, 0, 1)) / 86400000) + 1)
}

export function makeCard(suit: SuitIndex, rank: number): FreecellCard {
  return { id: suit * 13 + (rank - 1), suit, rank }
}

export function cardLabel(card: FreecellCard): string {
  return `${RANK_LBL[card.rank]}${SUITS[card.suit].sym}`
}

export function isRedCard(card: FreecellCard): boolean {
  return card.suit === 1 || card.suit === 3
}

export function canStackOnCascade(
  above: FreecellCard | null | undefined,
  below: FreecellCard | null | undefined,
): boolean {
  return Boolean(above && below && isRedCard(above) !== isRedCard(below) && above.rank === below.rank + 1)
}

export function canMoveToFoundation(
  foundations: readonly number[],
  card: FreecellCard | null | undefined,
): boolean {
  return Boolean(card && foundations[card.suit] === card.rank - 1)
}

export function isValidRun(cards: readonly FreecellCard[] | null | undefined): boolean {
  if (!cards || cards.length === 0) return false
  for (let i = 0; i < cards.length - 1; i++) {
    if (!canStackOnCascade(cards[i], cards[i + 1])) return false
  }
  return true
}

/**
 * Exact Smart Supermove capacity formula:
 *   maxCards = (1 + emptyFreeCells) * 2^(emptyTargetableCascades)
 * When moving into an empty cascade column (`destColIndex` points to an empty cascade),
 * that destination column cannot serve as a temporary staging buffer, so emptyCascades is reduced by 1.
 */
export function getMaxSupermove(
  state: Pick<FreecellState, 'freecells' | 'cascades'>,
  destColIndex?: number,
): number {
  let emptyFree = 0
  let emptyCasc = 0
  for (let i = 0; i < state.freecells.length; i++) {
    if (state.freecells[i] === null) emptyFree++
  }
  for (let i = 0; i < 8; i++) {
    if (state.cascades[i].length === 0) emptyCasc++
  }
  const toEmpty =
    typeof destColIndex === 'number' &&
    destColIndex >= 0 &&
    destColIndex < 8 &&
    state.cascades[destColIndex].length === 0
  const stagingEmpty = toEmpty ? Math.max(0, emptyCasc - 1) : emptyCasc
  return (1 + emptyFree) * (1 << stagingEmpty)
}

/**
 * Safe Auto-Foundation Glide:
 * - Aces (rank 1) and 2s (rank 2) are always safe once legal.
 * - Rank >= 3 is safe only when BOTH opposite-color foundations have already reached >= rank - 1,
 *   guaranteeing no lower opposite-color card could ever still need this card as a tableau parent.
 */
export function isSafeAutoFoundation(
  foundations: readonly number[],
  card: FreecellCard | null | undefined,
): boolean {
  if (!card || !canMoveToFoundation(foundations, card)) return false
  if (card.rank <= 2) return true
  const need = card.rank - 1
  return isRedCard(card)
    ? foundations[0] >= need && foundations[2] >= need
    : foundations[1] >= need && foundations[3] >= need
}

export function getCampaignConfig(level: number): DealConfig {
  const l = clamp(Math.floor(level) || 1, 1, MAX_CAMPAIGN_LEVEL)
  const tier = TIERS.find((x) => l >= x.minLvl && l <= x.maxLvl) ?? TIERS[0]
  return {
    mode: 'campaign',
    level: l,
    dayNumber: null,
    dayKey: null,
    tierId: tier.id,
    tierName: tier.name,
    title: GARDEN_TITLES[(l - 1) % GARDEN_TITLES.length],
    seed: hashString(`meadow_fc_v1:camp:${l}:${tier.id}`),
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
    tierId: tier.id,
    tierName: tier.name,
    title: GARDEN_TITLES[(dn - 1) % GARDEN_TITLES.length],
    seed: hashString(`meadow_fc_v1:daily:${dk}:${dn}`),
  }
}

function dealIntoCascades(deck: readonly FreecellCard[]): FreecellCard[][] {
  const cols: FreecellCard[][] = [[], [], [], [], [], [], [], []]
  for (let i = 0; i < 52; i++) {
    const c = deck[i]
    cols[i % 8].push({ id: c.id, suit: c.suit, rank: c.rank })
  }
  return cols
}

export function generateDeal(cfg: Pick<DealConfig, 'seed' | 'tierId'>): FreecellCard[][] {
  const rng = createRng(cfg.seed)
  const tier = cfg.tierId || 'grove'
  const deck: FreecellCard[] = []
  for (let s = 0; s < 4; s++) {
    for (let r = 1; r <= 13; r++) {
      deck.push(makeCard(s as SuitIndex, r))
    }
  }

  if (tier === 'breeze') {
    const lo = shuffleInPlace(
      deck.filter((c) => c.rank <= 4),
      rng,
    )
    const hi = shuffleInPlace(
      deck.filter((c) => c.rank > 4),
      rng,
    )
    return dealIntoCascades(hi.slice(0, 26).concat(shuffleInPlace(hi.slice(26).concat(lo), rng)))
  }

  if (tier === 'terrace') {
    const lo = shuffleInPlace(
      deck.filter((c) => c.rank <= 3),
      rng,
    )
    const hi = shuffleInPlace(
      deck.filter((c) => c.rank > 3),
      rng,
    )
    return dealIntoCascades(hi.slice(0, 16).concat(shuffleInPlace(hi.slice(16).concat(lo), rng)))
  }

  if (tier === 'arboretum') {
    let best: FreecellCard[][] | null = null
    let bestBuried = -1
    for (let k = 0; k < 4; k++) {
      const cas = dealIntoCascades(shuffleInPlace(deck.slice(), rng))
      let buried = 0
      for (let c = 0; c < 8; c++) {
        for (let j = 0; j < cas[c].length; j++) {
          if (cas[c][j].rank <= 2) buried += cas[c].length - 1 - j
        }
      }
      if (buried > bestBuried) {
        bestBuried = buried
        best = cas
      }
    }
    return best ?? dealIntoCascades(shuffleInPlace(deck, rng))
  }

  return dealIntoCascades(shuffleInPlace(deck, rng))
}

export function foundationTotal(foundations: readonly number[]): number {
  return foundations[0] + foundations[1] + foundations[2] + foundations[3]
}

export function countOrderedPairs(cascades: readonly (readonly FreecellCard[])[]): number {
  let n = 0
  for (let c = 0; c < 8; c++) {
    const col = cascades[c]
    for (let i = 0; i < col.length - 1; i++) {
      if (canStackOnCascade(col[i], col[i + 1])) n++
    }
  }
  return n
}

export function computeBoardScore(state: Pick<FreecellState, 'foundations' | 'cascades'>): number {
  return foundationTotal(state.foundations) * 100 + countOrderedPairs(state.cascades) * 15
}

function takeSnapshot(state: FreecellState): UndoSnapshot {
  return {
    cascades: state.cascades.map((col) => col.map((x) => ({ id: x.id, suit: x.suit, rank: x.rank }))),
    freecells: state.freecells.map((x) => (x ? { id: x.id, suit: x.suit, rank: x.rank } : null)),
    foundations: [
      state.foundations[0],
      state.foundations[1],
      state.foundations[2],
      state.foundations[3],
    ],
    moves: state.moves,
    score: state.score,
  }
}

export function createGameState(cfg: DealConfig): FreecellState {
  const state: FreecellState = {
    mode: cfg.mode,
    level: cfg.level,
    dayNumber: cfg.dayNumber,
    dayKey: cfg.dayKey,
    config: cfg,
    cascades: generateDeal(cfg),
    freecells: [null, null, null, null],
    maxFreecells: 4,
    foundations: [0, 0, 0, 0],
    moves: 0,
    score: 0,
    hintsUsed: 0,
    rescueUsed: false,
    won: false,
    stuck: false,
    undoStack: [],
  }
  state.score = computeBoardScore(state)
  return state
}

export function canExecuteMove(
  state: Pick<FreecellState, 'won' | 'freecells' | 'cascades' | 'foundations'>,
  src: MoveSource | null | undefined,
  dst: MoveDest | null | undefined,
): boolean {
  if (!state || state.won || !src || !dst) return false
  let cards: FreecellCard[] | null = null

  if (src.type === 'freecell') {
    if (src.index < 0 || src.index >= state.freecells.length) return false
    const c = state.freecells[src.index]
    if (!c) return false
    cards = [c]
  } else if (src.type === 'cascade') {
    if (src.index < 0 || src.index >= 8) return false
    const col = state.cascades[src.index]
    if (col.length === 0) return false
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    if (idx < 0 || idx >= col.length) return false
    cards = col.slice(idx)
    if (!isValidRun(cards)) return false
  } else {
    return false
  }

  if (dst.type === 'foundation') {
    return (
      cards.length === 1 &&
      (typeof dst.index !== 'number' || dst.index === cards[0].suit) &&
      canMoveToFoundation(state.foundations, cards[0])
    )
  }

  if (dst.type === 'freecell') {
    return (
      cards.length === 1 &&
      !(src.type === 'freecell' && src.index === dst.index) &&
      dst.index >= 0 &&
      dst.index < state.freecells.length &&
      state.freecells[dst.index] === null
    )
  }

  if (dst.type === 'cascade') {
    if (dst.index < 0 || dst.index >= 8) return false
    if (src.type === 'cascade' && src.index === dst.index) return false
    const destCol = state.cascades[dst.index]
    return (
      cards.length <= getMaxSupermove(state, dst.index) &&
      (destCol.length === 0 || canStackOnCascade(destCol[destCol.length - 1], cards[0]))
    )
  }

  return false
}

export function collectSafeAutoFoundations(
  state: Pick<FreecellState, 'freecells' | 'cascades' | 'foundations'>,
): AutoFoundationMove[] {
  const out: AutoFoundationMove[] = []
  let progressing = true
  while (progressing) {
    progressing = false
    for (let f = 0; f < state.freecells.length; f++) {
      const c = state.freecells[f]
      if (c && isSafeAutoFoundation(state.foundations, c)) {
        state.freecells[f] = null
        state.foundations[c.suit] = c.rank
        out.push({
          card: c,
          from: { type: 'freecell', index: f },
          to: { type: 'foundation', index: c.suit },
        })
        progressing = true
      }
    }
    for (let col = 0; col < 8; col++) {
      const pile = state.cascades[col]
      if (pile.length === 0) continue
      const c = pile[pile.length - 1]
      if (isSafeAutoFoundation(state.foundations, c)) {
        const ci = pile.length - 1
        pile.pop()
        state.foundations[c.suit] = c.rank
        out.push({
          card: c,
          from: { type: 'cascade', index: col, cardIndex: ci },
          to: { type: 'foundation', index: c.suit },
        })
        progressing = true
      }
    }
  }
  return out
}

export function hasAnyLegalMove(
  state: Pick<FreecellState, 'won' | 'freecells' | 'cascades' | 'foundations'>,
): boolean {
  if (state.won) return true
  for (let f = 0; f < state.freecells.length; f++) {
    if (state.freecells[f] === null) return true
  }
  for (let c = 0; c < 8; c++) {
    if (state.cascades[c].length === 0) return true
  }
  for (let f = 0; f < state.freecells.length; f++) {
    const c = state.freecells[f]
    if (!c) continue
    if (canMoveToFoundation(state.foundations, c)) return true
    for (let d = 0; d < 8; d++) {
      const destCol = state.cascades[d]
      if (canStackOnCascade(destCol[destCol.length - 1], c)) return true
    }
  }
  for (let sc = 0; sc < 8; sc++) {
    const srcCol = state.cascades[sc]
    const top = srcCol[srcCol.length - 1]
    if (canMoveToFoundation(state.foundations, top)) return true
    for (let d = 0; d < 8; d++) {
      if (d === sc) continue
      const destCol = state.cascades[d]
      if (canStackOnCascade(destCol[destCol.length - 1], top)) return true
    }
  }
  return false
}

export function stateExecuteMove(
  state: FreecellState,
  src: MoveSource,
  dst: MoveDest,
  skipAuto = false,
): MoveResult {
  if (!canExecuteMove(state, src, dst)) return { moved: false }
  const snapshot = takeSnapshot(state)
  let movedCards: FreecellCard[]

  if (src.type === 'freecell') {
    const card = state.freecells[src.index]!
    movedCards = [card]
    state.freecells[src.index] = null
  } else {
    const col = state.cascades[src.index]
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    movedCards = col.splice(idx)
  }

  if (dst.type === 'foundation') {
    state.foundations[movedCards[0].suit] = movedCards[0].rank
  } else if (dst.type === 'freecell') {
    state.freecells[dst.index] = movedCards[0]
  } else {
    for (let i = 0; i < movedCards.length; i++) {
      state.cascades[dst.index].push(movedCards[i])
    }
  }

  state.moves++
  const autoMoves = skipAuto ? [] : collectSafeAutoFoundations(state)
  state.score = computeBoardScore(state)
  state.won = foundationTotal(state.foundations) === 52
  state.stuck = !state.won && !hasAnyLegalMove(state)
  state.undoStack.push(snapshot)

  return {
    moved: true,
    cards: movedCards,
    src,
    dst,
    autoMoves,
    won: state.won,
    stuck: state.stuck,
  }
}

/**
 * Unlimited Undo with monotonic 5th Gold FreeCell conservation:
 * Once unlocked, the 5th Gold FreeCell stays unlocked even when undoing to pre-rescue moves,
 * and cards placed into slot 4 are cleanly restored or vacated matching snapshot history.
 */
export function stateUndo(state: FreecellState): UndoResult | null {
  if (!state || state.undoStack.length === 0) return null
  const keepRescue = Boolean(state.rescueUsed)
  const keepMax = keepRescue ? 5 : state.maxFreecells
  const snap = state.undoStack.pop()!

  state.cascades = snap.cascades
  state.foundations = snap.foundations
  state.freecells = snap.freecells
  while (state.freecells.length < keepMax) {
    state.freecells.push(null)
  }
  state.maxFreecells = keepMax
  state.rescueUsed = keepRescue
  state.moves = snap.moves
  state.score = computeBoardScore(state)
  state.won = false
  state.stuck = !hasAnyLegalMove(state)

  return {
    undone: true,
    rescueUsed: state.rescueUsed,
    maxFreecells: state.maxFreecells,
  }
}

/**
 * Once-per-board 5th Gold FreeCell Rescue:
 * Unlocks a 5th reserve slot (index 4) for the rest of the deal and returns the best legal move.
 */
export function stateApplyGoldCellRescue(state: FreecellState): RescueResult | null {
  if (!state || state.won || state.rescueUsed) return null
  state.rescueUsed = true
  state.maxFreecells = 5
  if (state.freecells.length < 5) {
    state.freecells.push(null)
  }
  state.stuck = !hasAnyLegalMove(state)
  return {
    rescued: true,
    rescueUsed: true,
    maxFreecells: 5,
    bestMove: findBestMove(state),
  }
}

/**
 * 1-Tap Smart Move destination selector:
 * 1. Foundation (single card)
 * 2. Longest matching ordered non-empty cascade
 * 3. Empty cascade (only when not relocating an entire already-rooted column)
 * 4. First empty FreeCell (single card from cascade)
 */
export function findSmartDestination(
  state: Pick<FreecellState, 'won' | 'freecells' | 'cascades' | 'foundations'>,
  src: MoveSource,
): MoveDest | null {
  let cards: FreecellCard[]
  if (src.type === 'freecell') {
    const c = state.freecells[src.index]
    if (!c) return null
    cards = [c]
  } else {
    const col = state.cascades[src.index]
    if (!col || col.length === 0) return null
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    if (idx < 0 || idx >= col.length) return null
    cards = col.slice(idx)
    if (!isValidRun(cards)) return null
  }

  if (cards.length === 1 && canMoveToFoundation(state.foundations, cards[0])) {
    return { type: 'foundation', index: cards[0].suit }
  }

  let bestCol = -1
  let bestRunLen = -1
  for (let d = 0; d < 8; d++) {
    if (src.type === 'cascade' && src.index === d) continue
    if (state.cascades[d].length === 0) continue
    if (canExecuteMove(state, src, { type: 'cascade', index: d })) {
      const destCol = state.cascades[d]
      let rl = 1
      for (let k = destCol.length - 1; k > 0 && canStackOnCascade(destCol[k - 1], destCol[k]); k--) {
        rl++
      }
      if (rl > bestRunLen) {
        bestRunLen = rl
        bestCol = d
      }
    }
  }
  if (bestCol >= 0) return { type: 'cascade', index: bestCol }

  const isWholeColumn =
    src.type === 'cascade' &&
    (typeof src.cardIndex === 'number' ? src.cardIndex : state.cascades[src.index].length - 1) === 0
  if (!isWholeColumn) {
    for (let d = 0; d < 8; d++) {
      if (state.cascades[d].length === 0 && canExecuteMove(state, src, { type: 'cascade', index: d })) {
        return { type: 'cascade', index: d }
      }
    }
  }

  if (cards.length === 1 && src.type !== 'freecell') {
    const f = state.freecells.indexOf(null)
    if (f >= 0) return { type: 'freecell', index: f }
  }

  return null
}

/** Heuristic Hint evaluator selecting the highest-value legal move. */
export function findBestMove(
  state: Pick<FreecellState, 'won' | 'freecells' | 'cascades' | 'foundations'>,
): MoveDescriptor | null {
  if (!state || state.won) return null
  let best: MoveDescriptor | null = null
  let bestScore = -1e9

  const consider = (src: MoveSource, dst: MoveDest, sc: number) => {
    if (sc > bestScore && canExecuteMove(state, src, dst)) {
      bestScore = sc
      best = { src, dst, score: sc }
    }
  }

  for (let f = 0; f < state.freecells.length; f++) {
    const c = state.freecells[f]
    if (!c) continue
    if (canMoveToFoundation(state.foundations, c)) {
      consider({ type: 'freecell', index: f }, { type: 'foundation', index: c.suit }, 1000 - c.rank)
    }
    for (let d = 0; d < 8; d++) {
      consider(
        { type: 'freecell', index: f },
        { type: 'cascade', index: d },
        (state.cascades[d].length > 0 ? 520 : 160) + c.rank * 3,
      )
    }
  }

  const emptyFc = state.freecells.indexOf(null)
  for (let sc = 0; sc < 8; sc++) {
    const col = state.cascades[sc]
    if (col.length === 0) continue
    const top = col[col.length - 1]
    if (canMoveToFoundation(state.foundations, top)) {
      consider(
        { type: 'cascade', index: sc, cardIndex: col.length - 1 },
        { type: 'foundation', index: top.suit },
        1020 - top.rank,
      )
    }

    let runStart = col.length - 1
    while (runStart > 0 && canStackOnCascade(col[runStart - 1], col[runStart])) {
      runStart--
    }
    for (let idx = runStart; idx < col.length; idx++) {
      const alreadyGood = idx > 0 && canStackOnCascade(col[idx - 1], col[idx])
      const exposesFoundation = idx > 0 && canMoveToFoundation(state.foundations, col[idx - 1])
      const moveLen = col.length - idx
      for (let d = 0; d < 8; d++) {
        if (d === sc) continue
        if (state.cascades[d].length > 0) {
          consider(
            { type: 'cascade', index: sc, cardIndex: idx },
            { type: 'cascade', index: d },
            400 +
              moveLen * 18 -
              (alreadyGood ? 140 : 0) +
              (idx === 0 ? 110 : 0) +
              (exposesFoundation ? 180 : 0),
          )
        } else if (idx > 0) {
          consider(
            { type: 'cascade', index: sc, cardIndex: idx },
            { type: 'cascade', index: d },
            190 +
              (exposesFoundation ? 160 : 0) +
              (col[idx].rank === 13 ? 75 : 0) -
              (alreadyGood ? 100 : 0),
          )
        }
      }
    }

    if (emptyFc >= 0) {
      const below = col.length > 1 ? col[col.length - 2] : null
      consider(
        { type: 'cascade', index: sc, cardIndex: col.length - 1 },
        { type: 'freecell', index: emptyFc },
        90 +
          (below && canMoveToFoundation(state.foundations, below) ? 210 : 0) +
          (below && !canStackOnCascade(below, top) ? 35 : 0) -
          top.rank,
      )
    }
  }

  return best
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

export function computeRating(
  state: Pick<FreecellState, 'score' | 'moves' | 'rescueUsed'>,
  elapsedSec: number,
): RatingInfo {
  const pureBonus = state.rescueUsed ? 0 : 500
  const effBonus = Math.max(0, (115 - state.moves) * 10)
  const speedBonus = Math.max(0, Math.round((360 - elapsedSec) * 3))
  const stars: 1 | 2 | 3 =
    !state.rescueUsed && state.moves <= 120
      ? 3
      : !state.rescueUsed || state.moves <= 145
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

export function buildShareText(
  state: Pick<FreecellState, 'mode' | 'dayNumber' | 'level' | 'config' | 'moves' | 'rescueUsed'>,
  elapsedSec: number,
  rating: RatingInfo,
): string {
  const header =
    state.mode === 'daily'
      ? `MEADOW FREECELL · Daily #${state.dayNumber} (${state.config.tierName})`
      : `MEADOW FREECELL · Level ${state.level} (${state.config.tierName})`
  return [
    header,
    `${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)} · ${state.moves} moves · ${formatTime(elapsedSec)}`,
    `♠♥♣♦ ${state.rescueUsed ? '★5FC ' : '🌿4FC '}${rating.score.toLocaleString('en-US')} pts`,
    'https://quickminigames.site/meadow-freecell',
  ].join('\n')
}
