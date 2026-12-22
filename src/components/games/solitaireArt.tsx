/**
 * Solitaire — Botanical Conservatory Klondike Table Theme, WCAG+CVD Tokens,
 * Custom Vector Card/Icon Art & Pure Klondike Tactical Helpers.
 *
 * Pure module (zero DOM side effects, zero timers, zero storage access).
 * Built cleanly on top of `@/lib/games/solitaire/engine`:
 * - Deep botanical forest felt (#1b4332 / #163829) + warm walnut & antique brass frame
 * - CVD-safe conservatory card back (#f5ead4 linen border + #231d42 deep indigo filigree + #e5c16c gold lattice)
 *   passing >= 3.0:1 (9.29:1 Normal / 8.79:1 Protan / 9.63:1 Deutan / 9.29:1 Tritan) against forest felt
 * - Ivory linen card faces + 2-Color / 4-Color deck toggle + suit-color-coded J/Q/K botanical court crests
 *   + desktop bottom-right inverted index (rotate-180, preserved under prefers-reduced-motion)
 * - Draw-1 / Draw-3 stock helper, legal target highlights, smart one-tap move, tactical Hint,
 *   exact Klondike cycle-aware deadlock detection, and transparent score breakdown.
 */
import type { CSSProperties } from 'react'
import {
  RANK_KING,
  SUITS,
  TABLEAU_COLS,
  autoToFoundation,
  canGoFoundation,
  canStackTableau,
  color,
  drawFromStock,
  isValidRun,
  score as engineScore,
  suitIndex,
  tableauToFoundation,
  tableauToTableau,
  wasteToFoundation,
  wasteToTableau,
  type Card,
  type State,
  type Suit,
} from '@/lib/games/solitaire/engine'

// ── Constants & Types ────────────────────────────────────────────────────────

/** Minimum victory / round-ended overlay pointer shield duration (ms). */
export const OVERLAY_SHIELD_MS = 400

/** Double-tap window on the same selected card (ms) for quick smart-move on touch screens. */
export const DOUBLE_TAP_MS = 320

/** Safe-area +100 score delta badge visible duration in normal motion (ms). */
export const SCORE_DELTA_MS = 750

/** Maximum undo snapshots kept per deal. */
export const MAX_UNDO_HISTORY = 250

export type DrawMode = 1 | 3
export type DeckColorMode = '2-color' | '4-color'
export type Sel = { kind: 'waste' } | { kind: 'tableau'; col: number; index: number } | null

export type MoveSource = { kind: 'waste' } | { kind: 'tableau'; col: number; index: number }
type HintSource = MoveSource | { kind: 'stock' }
type HintDest =
  | { kind: 'foundation'; fi: number }
  | { kind: 'tableau'; col: number }
  | { kind: 'waste' }

export interface HintMove {
  from: HintSource
  to: HintDest
  reason: string
  nextState: State
}

interface LegalTargets {
  foundations: Set<number>
  tableauCols: Set<number>
}

interface ScoreBreakdown {
  foundationCards: number
  foundationPoints: number
  clearBonus: number
  total: number
}

// ── Botanical Conservatory Card Table Palette (WCAG 2.1 + Machado CVD Verified) ─

export const SOLITAIRE_COLORS = {
  /** Warm walnut wood + antique brass conservatory table frame */
  frameBg: '#5c3b1e',
  frameBorder: '#3a2410',
  brassTrim: '#d8b970',

  /** Classic deep botanical forest felt playing surface */
  feltTop: '#1b4332',
  feltBottom: '#163829',
  feltDeep: '#122d21',

  /** Recessed info strip & slot framing */
  zoneLabelInk: '#f6ead0',
  slotBg: '#122d21',
  slotBorder: '#c8ba98',
  slotGlyphInk: '#d8cbb0',

  /** Engraved translucent recessed felt for empty foundations (instant foreground-background pop vs ivory cards, >= 3.0:1 across Normal + CVD) */
  homeMatBg: 'rgba(10, 26, 19, 0.52)',
  homeMatBorder: '#b5aa8c',
  homeWatermarkInk: '#8ea896',
  homeMatShadow: 'inset 0 2px 5px rgba(6, 18, 12, 0.52)',
  legalWatermarkInk: '#f6ead0',

  /** Ivory linen playing cards */
  cardBg: '#fffdf7',
  cardBgBottom: '#f7f1e3',
  cardBorder: '#4a3723',
  cardInnerLine: '#ffffff',
  cardSelectedBg: '#fff7db',
  cardShadow: 'rgba(11, 28, 20, 0.45)',
  cardSelectedShadow: 'rgba(11, 28, 20, 0.58)',
  courtGold: '#8c5406',
  courtLeaf: '#266b47',
  courtAccentBg: '#f4ebd4',

  /** CVD-safe botanical card back (9.29:1 Normal / 8.79:1 Protan vs feltTop) */
  backFrame: '#f5ead4',
  backInner: '#231d42',
  backGold: '#e5c16c',
  backCream: '#fff8eb',
  stockBadgeBg: '#fff8eb',
  stockBadgeBorder: '#3a2410',
  stockBadgeInk: '#2b1a0c',

  /** Suit inks (2-Color classic & 4-Color botanical deck — all >= 4.5:1 on cardBg & cardSelectedBg across Normal + CVD) */
  suitSpade: '#1a202c',
  suitHeart: '#a81628',
  suitDiamond2: '#a81628',
  suitClub2: '#1a202c',
  suitDiamond4: '#1452b8',
  suitClub4: '#14633a',

  /** Selection, legal target & hint feedback */
  selectedRing: '#f5c542',
  selectedOuter: '#3a2410',
  legalRing: '#ffd452',
  legalSlotBg: '#245840',
  legalHomeBg: '#245840',
  hintRing: '#7ef5e2',
  hintSlotBg: '#18544c',
  hintBannerBg: '#0f4c45',
  hintBannerBorder: '#7ef5e2',
  hintBannerInk: '#f5fffe',

  /** Floating +100 score badge */
  deltaBg: '#f6ead0',
  deltaBorder: '#4a2e16',
  deltaInk: '#164d33',

  /** Garden ink & 1-row HUD pills */
  inkDeep: '#2b1a0c',
  inkSoft: '#57381d',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',
  statAccentInk: '#8f2f12',

  /** Buttons (opaque solid states — zero opacity < 1 contrast loss) */
  primaryBtnBg: '#9e3818',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  forestBtnBg: '#1b5e3f',
  forestBtnInk: '#fffdf7',
  forestBtnShadow: '#0f3825',
  secondaryBtnBg: '#fffdf7',
  secondaryBtnBorder: '#5b3a1e',
  secondaryBtnInk: '#2b1a0c',
  secondaryBtnHoverBg: '#f8eedc',
  disabledBtnBg: '#ddd6c7',
  disabledBtnBorder: '#736556',
  disabledBtnInk: '#4d4237',
  boardDisabledBtnBg: '#18382a',
  boardDisabledBtnBorder: '#869e8e',
  boardDisabledBtnInk: '#c3d2c7',

  /** Auto deadlock banner */
  deadlockBg: '#fff3db',
  deadlockBorder: '#9e4716',
  deadlockInk: '#4d2108',

  /** Modals & victory/end overlay */
  overlayBackdrop: 'rgba(16, 32, 24, 0.74)',
  modalBg: '#fff8eb',
  modalBorder: '#4a2e16',
  modalShadow: '#2b1a0c',
  modalRule: '#6c4d2b',
  victoryGoldFill: '#e8b339',
  victoryGoldStroke: '#4a2e16',
  victoryLeaf: '#266b47',
  overlayGoalInk: '#8f3f10',

  /** Focus indicators */
  focusRing: '#1256a3',
  boardFocusRing: '#ffe066',
} as const

// ── Labels & Formatting ──────────────────────────────────────────────────────

export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' }

const SUIT_NAMES: Record<Suit, string> = {
  S: 'Spades',
  H: 'Hearts',
  D: 'Diamonds',
  C: 'Clubs',
}

export const RANK_LABEL = (r: number): string =>
  r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r)

function suitName(suit: Suit): string {
  return SUIT_NAMES[suit]
}

function formatCardName(card: Card): string {
  return `${RANK_LABEL(card.rank)} of ${suitName(card.suit)}`
}

export function suitColor(suit: Suit, mode: DeckColorMode): string {
  if (suit === 'S') return SOLITAIRE_COLORS.suitSpade
  if (suit === 'H') return SOLITAIRE_COLORS.suitHeart
  if (suit === 'D') return mode === '4-color' ? SOLITAIRE_COLORS.suitDiamond4 : SOLITAIRE_COLORS.suitDiamond2
  return mode === '4-color' ? SOLITAIRE_COLORS.suitClub4 : SOLITAIRE_COLORS.suitClub2
}

export function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function dealLabel(seed: number): string {
  const n = Math.abs(seed >>> 0) % 100000
  return String(n).padStart(5, '0')
}

// ── Pure Klondike Tactical Engine Helpers (zero DOM, zero side effects) ──────

function topOf<T>(arr: readonly T[]): T | undefined {
  return arr.length > 0 ? arr[arr.length - 1] : undefined
}

export function foundationCount(state: State): number {
  return state.foundations.reduce((n, f) => n + f.length, 0)
}

/**
 * Draw 1 or 3 cards from stock to waste (or recycle waste when stock is empty).
 * Draw-3 delegates directly to `drawFromStock(state)` to guarantee 100% engine parity.
 * Illegal (both empty or won) -> returns SAME state reference.
 */
export function drawStock(state: State, mode: DrawMode): State {
  if (mode === 3) return drawFromStock(state)
  if (state.status !== 'playing') return state
  if (state.stock.length > 0) {
    const stock = state.stock.map((c) => ({ ...c }))
    const waste = state.waste.map((c) => ({ ...c }))
    const c = stock.pop() as Card
    c.faceUp = true
    waste.push(c)
    return { ...state, stock, waste, moves: state.moves + 1 }
  }
  if (state.waste.length === 0) return state
  const stock = state.waste.map((c) => ({ ...c, faceUp: false })).reverse()
  return { ...state, stock, waste: [], moves: state.moves + 1 }
}

/** True when all cards are uncovered and sweeping to foundations clears every remaining card on the table. */
export function isAutoFinishReady(state: State): boolean {
  if (state.status !== 'playing') return false
  if (state.stock.length > 0 || state.waste.length > 1) return false
  if (!state.tableau.every((col) => col.every((c) => c.faceUp))) return false
  const swept = autoToFoundation(state)
  if (swept === state) return false
  return swept.waste.length === 0 && swept.tableau.every((col) => col.length === 0)
}

/** Compute all legal foundation and tableau landing targets for the current selection. */
export function getLegalTargets(state: State, sel: Sel): LegalTargets {
  const foundations = new Set<number>()
  const tableauCols = new Set<number>()
  if (!sel || state.status !== 'playing') return { foundations, tableauCols }

  if (sel.kind === 'waste') {
    const card = topOf(state.waste)
    if (!card) return { foundations, tableauCols }
    const fi = suitIndex(card.suit)
    if (canGoFoundation(card, topOf(state.foundations[fi]))) foundations.add(fi)
    for (let col = 0; col < TABLEAU_COLS; col++) {
      const destTop = topOf(state.tableau[col])
      if (destTop ? canStackTableau(card, destTop) : card.rank === RANK_KING) {
        tableauCols.add(col)
      }
    }
    return { foundations, tableauCols }
  }

  const src = state.tableau[sel.col]
  if (!src || sel.index < 0 || sel.index >= src.length) return { foundations, tableauCols }
  const run = src.slice(sel.index)
  if (!isValidRun(run)) return { foundations, tableauCols }

  const head = run[0]
  if (run.length === 1) {
    const fi = suitIndex(head.suit)
    if (canGoFoundation(head, topOf(state.foundations[fi]))) foundations.add(fi)
  }

  for (let toCol = 0; toCol < TABLEAU_COLS; toCol++) {
    if (toCol === sel.col) continue
    const destTop = topOf(state.tableau[toCol])
    if (destTop ? canStackTableau(head, destTop) : head.rank === RANK_KING) {
      tableauCols.add(toCol)
    }
  }
  return { foundations, tableauCols }
}

/**
 * Smart one-tap / double-tap move for `src`:
 * Priority: 1) Foundation (single card) -> 2) Legal non-empty tableau -> 3) Empty tableau (King).
 */
export function findSmartMove(state: State, src: MoveSource): HintMove | null {
  if (state.status !== 'playing') return null

  if (src.kind === 'waste') {
    const card = topOf(state.waste)
    if (!card) return null
    const toFound = wasteToFoundation(state)
    if (toFound !== state) {
      return {
        from: src,
        to: { kind: 'foundation', fi: suitIndex(card.suit) },
        reason: `Send ${formatCardName(card)} home`,
        nextState: toFound,
      }
    }
    for (let col = 0; col < TABLEAU_COLS; col++) {
      if (state.tableau[col].length === 0) continue
      const next = wasteToTableau(state, col)
      if (next !== state) {
        return {
          from: src,
          to: { kind: 'tableau', col },
          reason: `Move ${formatCardName(card)} to column ${col + 1}`,
          nextState: next,
        }
      }
    }
    for (let col = 0; col < TABLEAU_COLS; col++) {
      if (state.tableau[col].length > 0) continue
      const next = wasteToTableau(state, col)
      if (next !== state) {
        return {
          from: src,
          to: { kind: 'tableau', col },
          reason: `Move ${formatCardName(card)} to empty column ${col + 1}`,
          nextState: next,
        }
      }
    }
    return null
  }

  const col = state.tableau[src.col]
  if (!col || src.index < 0 || src.index >= col.length) return null
  const run = col.slice(src.index)
  if (!isValidRun(run)) return null
  const head = run[0]

  if (run.length === 1) {
    const toFound = tableauToFoundation(state, src.col)
    if (toFound !== state) {
      return {
        from: src,
        to: { kind: 'foundation', fi: suitIndex(head.suit) },
        reason: `Send ${formatCardName(head)} home`,
        nextState: toFound,
      }
    }
  }

  for (let toCol = 0; toCol < TABLEAU_COLS; toCol++) {
    if (toCol === src.col || state.tableau[toCol].length === 0) continue
    const next = tableauToTableau(state, src.col, src.index, toCol)
    if (next !== state) {
      return {
        from: src,
        to: { kind: 'tableau', col: toCol },
        reason: `Move ${formatCardName(head)} to column ${toCol + 1}`,
        nextState: next,
      }
    }
  }

  // Empty column for King (skip pointless base-King shuffle)
  if (src.index > 0) {
    for (let toCol = 0; toCol < TABLEAU_COLS; toCol++) {
      if (toCol === src.col || state.tableau[toCol].length > 0) continue
      const next = tableauToTableau(state, src.col, src.index, toCol)
      if (next !== state) {
        return {
          from: src,
          to: { kind: 'tableau', col: toCol },
          reason: `Move ${formatCardName(head)} to empty column ${toCol + 1}`,
          nextState: next,
        }
      }
    }
  }

  return null
}

function isSafeFoundationCard(state: State, card: Card): boolean {
  const fi = suitIndex(card.suit)
  if (!canGoFoundation(card, topOf(state.foundations[fi]))) return false
  if (card.rank <= 2) return true
  const cardCol = color(card.suit)
  for (const suit of SUITS) {
    if (color(suit) === cardCol) continue
    const oppTop = topOf(state.foundations[suitIndex(suit)])
    if (!oppTop || oppTop.rank < card.rank - 1) return false
  }
  return true
}

/** True iff cycling stock/waste under `drawMode` reaches at least one playable waste card. */
function hasReachableWasteMove(state: State, mode: DrawMode): boolean {
  if (state.stock.length === 0 && state.waste.length === 0) return false
  let cur = state
  const seen = new Set<string>()
  const maxSteps = state.stock.length + state.waste.length + 4
  for (let i = 0; i < maxSteps; i++) {
    const next = drawStock(cur, mode)
    if (next === cur) break
    cur = next
    const w = topOf(cur.waste)
    const sig = `${cur.stock.length}:${cur.waste.length}:${w ? `${w.suit}${w.rank}` : '-'}`
    if (seen.has(sig)) break
    seen.add(sig)
    if (w) {
      if (wasteToFoundation(cur) !== cur) return true
      for (let col = 0; col < TABLEAU_COLS; col++) {
        if (wasteToTableau(cur, col) !== cur) return true
      }
    }
  }
  return false
}

/**
 * Evaluate all productive Klondike moves and return the best tactical Hint, or null when deadlocked.
 */
export function computeHint(state: State, mode: DrawMode): HintMove | null {
  if (state.status !== 'playing') return null

  let best: { score: number; move: HintMove } | null = null
  const consider = (priority: number, move: HintMove) => {
    if (!best || priority > best.score) best = { score: priority, move }
  }

  // 1) Waste -> Foundation
  const wasteTop = topOf(state.waste)
  if (wasteTop) {
    const next = wasteToFoundation(state)
    if (next !== state) {
      const safe = isSafeFoundationCard(state, wasteTop)
      consider((safe ? 1020 : 890) - wasteTop.rank, {
        from: { kind: 'waste' },
        to: { kind: 'foundation', fi: suitIndex(wasteTop.suit) },
        reason: `Send ${formatCardName(wasteTop)} from waste to foundation`,
        nextState: next,
      })
    }
  }

  // 2) Tableau top -> Foundation
  for (let col = 0; col < TABLEAU_COLS; col++) {
    const column = state.tableau[col]
    const card = topOf(column)
    if (!card || !card.faceUp) continue
    const next = tableauToFoundation(state, col)
    if (next !== state) {
      const safe = isSafeFoundationCard(state, card)
      const flipsHidden = column.length >= 2 && !column[column.length - 2].faceUp
      consider((safe ? 1000 : 870) + (flipsHidden ? 40 : 0) - card.rank, {
        from: { kind: 'tableau', col, index: column.length - 1 },
        to: { kind: 'foundation', fi: suitIndex(card.suit) },
        reason: `Send ${formatCardName(card)} to foundation`,
        nextState: next,
      })
    }
  }

  // 3) Tableau -> Tableau (productive moves only: reveals hidden card, frees column, or exposes foundation card)
  for (let fromCol = 0; fromCol < TABLEAU_COLS; fromCol++) {
    const src = state.tableau[fromCol]
    for (let index = 0; index < src.length; index++) {
      if (!src[index].faceUp) continue
      const run = src.slice(index)
      if (!isValidRun(run)) continue
      const head = run[0]
      const revealsDown = index > 0 && !src[index - 1].faceUp
      const exposedUp = index > 0 && src[index - 1].faceUp ? src[index - 1] : undefined
      const exposesFoundation =
        exposedUp !== undefined && canGoFoundation(exposedUp, topOf(state.foundations[suitIndex(exposedUp.suit)]))
      const freesBase = index === 0

      for (let toCol = 0; toCol < TABLEAU_COLS; toCol++) {
        if (toCol === fromCol) continue
        const dest = state.tableau[toCol]
        if (dest.length === 0 && freesBase) continue // skip pointless King empty-to-empty shuffle
        if (!revealsDown && !exposesFoundation && !(freesBase && dest.length > 0)) continue

        const next = tableauToTableau(state, fromCol, index, toCol)
        if (next === state) continue

        let prio = 640
        if (revealsDown) prio += 160 + (src.length - index) * 4
        if (exposesFoundation) prio += 120
        if (freesBase && dest.length > 0) prio += 60
        const destTop = topOf(dest)
        consider(prio, {
          from: { kind: 'tableau', col: fromCol, index },
          to: { kind: 'tableau', col: toCol },
          reason: destTop
            ? `Move ${formatCardName(head)}${run.length > 1 ? ` (${run.length} cards)` : ''} onto ${formatCardName(destTop)}`
            : `Move ${formatCardName(head)} to empty column ${toCol + 1}`,
          nextState: next,
        })
      }
    }
  }

  // 4) Waste -> Tableau
  if (wasteTop) {
    for (let col = 0; col < TABLEAU_COLS; col++) {
      const next = wasteToTableau(state, col)
      if (next !== state) {
        const destTop = topOf(state.tableau[col])
        consider(720 + wasteTop.rank, {
          from: { kind: 'waste' },
          to: { kind: 'tableau', col },
          reason: destTop
            ? `Move ${formatCardName(wasteTop)} onto ${formatCardName(destTop)}`
            : `Move ${formatCardName(wasteTop)} to empty column ${col + 1}`,
          nextState: next,
        })
      }
    }
  }

  if (best) return (best as { score: number; move: HintMove }).move

  // 5) Draw / Recycle stock if any reachable card in stock/waste can play
  if (hasReachableWasteMove(state, mode)) {
    const next = drawStock(state, mode)
    if (next !== state) {
      return {
        from: { kind: 'stock' },
        to: { kind: 'waste' },
        reason:
          state.stock.length > 0
            ? `Draw ${mode === 1 ? 'a card' : 'from stock'} (${state.stock.length} left)`
            : 'Recycle waste back to stock',
        nextState: next,
      }
    }
  }

  return null
}

/** True ONLY when the game is playing and zero productive moves (including stock cycling) exist. */
export function isDeadlocked(state: State, mode: DrawMode): boolean {
  if (state.status !== 'playing') return false
  return computeHint(state, mode) === null
}

/** Transparent score breakdown matching `engine.score(state)` 100% (legacy best:solitaire compatible). */
export function computeScoreBreakdown(state: State): ScoreBreakdown {
  const foundationCards = foundationCount(state)
  const foundationPoints = foundationCards * 100
  const clearBonus = state.status === 'won' ? 2000 : 0
  return {
    foundationCards,
    foundationPoints,
    clearBonus,
    total: engineScore(state),
  }
}

// ── Layout Variables & Dynamic Cascade Compression ───────────────────────────

/**
 * Board CSS custom properties attached to `[data-testid="solitaire-board"]` so both live cards
 * and `solitaireMotion` clones in `fxRef` inherit exact sizing & typography.
 * Dynamic compression handles deep stacks (8–13+ cards) on BOTH mobile (360×740 / 390×844)
 * and desktop (768×1024 / 1440×900) so the 4-button action bar and hint remain above the fold.
 */
export const SOL_VARS =
  '[--sol-gap:3px] sm:[--sol-gap:7px] ' +
  '[--sol-waste-step:20%] sm:[--sol-waste-step:23%] ' +
  '[--sol-h:62px] sm:[--sol-h:104px] md:[--sol-h:112px] ' +
  '[--sol-up:20px] sm:[--sol-up:25px] [--sol-up-min:15px] sm:[--sol-up-min:19px] ' +
  '[--sol-down:8px] sm:[--sol-down:11px] [--sol-down-min:6px] sm:[--sol-down-min:8px] ' +
  '[--sol-rank:12px] sm:[--sol-rank:16px] [--sol-r:6px] sm:[--sol-r:8px] ' +
  '[--sol-row-min:188px] sm:[--sol-row-min:276px] ' +
  '[--sol-col-max:226px] sm:[--sol-col-max:max(250px,calc(100svh_-_460px))]'

export const CARD_W = 'w-full'
export const CARD_H = 'h-[var(--sol-h)]'

/** Dynamic face-up gap: compresses smoothly when column stacks grow deep while keeping top index readable. */
export const upGap = (upAbove: number, downs: number): string =>
  upAbove <= 0
    ? 'var(--sol-up)'
    : `clamp(var(--sol-up-min), calc((var(--sol-col-max) - var(--sol-h) - ${downs} * var(--sol-down)) / ${upAbove}), var(--sol-up))`

/** Dynamic face-down gap: slightly tightens when a column already holds 9+ total cards. */
export const downGap = (totalCards: number): string =>
  totalCards >= 9 ? 'var(--sol-down-min)' : 'var(--sol-down)'

/** Vertical position of a card in a tableau column. */
export const pileOffset = (up: number, down: number, gap = 'var(--sol-up)', dGap = 'var(--sol-down)'): string =>
  `calc(${up} * ${gap} + ${down} * ${dGap})`

// ── Table, Slot & Card Visual Styles ─────────────────────────────────────────

export const TABLE_STYLE: CSSProperties = {
  background: `linear-gradient(180deg, ${SOLITAIRE_COLORS.feltTop}, ${SOLITAIRE_COLORS.feltBottom})`,
  borderColor: SOLITAIRE_COLORS.frameBorder,
  boxShadow: `inset 0 0 0 2px ${SOLITAIRE_COLORS.frameBg}, inset 0 0 0 3px ${SOLITAIRE_COLORS.brassTrim}, 0 4px 0 ${SOLITAIRE_COLORS.frameBorder}`,
}

/** Single-target precision landing glow for drag-and-drop (applied ONLY to landing card or empty slot, never full column). */
export const DROP_HINT =
  'data-[drop-hint]:outline-2 data-[drop-hint]:outline-offset-1 data-[drop-hint]:outline-[#ffd452] data-[drop-hint]:shadow-[0_0_0_2.5px_#ffd452,0_0_0_4px_#3a2410]'

export const SLOT_STYLE: CSSProperties = {
  border: `2px dashed ${SOLITAIRE_COLORS.slotBorder}`,
  backgroundColor: SOLITAIRE_COLORS.slotBg,
  color: SOLITAIRE_COLORS.slotGlyphInk,
  borderRadius: 'var(--sol-r)',
}

export const PICKED_RING = `0 0 0 2.5px ${SOLITAIRE_COLORS.selectedRing}, 0 0 0 4px ${SOLITAIRE_COLORS.selectedOuter}, 0 6px 12px ${SOLITAIRE_COLORS.cardSelectedShadow}`

// ── CVD-Safe Botanical Conservatory Card Back SVG (data URI, 0 external requests) ─

const BACK_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 50 70'>" +
  "<defs><pattern id='g' width='8' height='8' patternUnits='userSpaceOnUse' patternTransform='rotate(45 25 35)'>" +
  `<path d='M0 0H8M0 0V8' stroke='${SOLITAIRE_COLORS.backGold}' stroke-opacity='.42' stroke-width='1.05'/></pattern></defs>` +
  `<rect width='50' height='70' rx='3.5' fill='${SOLITAIRE_COLORS.backFrame}'/>` +
  `<rect x='3.4' y='3.4' width='43.2' height='63.2' rx='2.5' fill='${SOLITAIRE_COLORS.backInner}'/>` +
  `<rect x='4.8' y='4.8' width='40.4' height='60.4' rx='2' fill='url(#g)' stroke='${SOLITAIRE_COLORS.backGold}' stroke-width='1.15'/>` +
  `<circle cx='25' cy='35' r='10.2' fill='${SOLITAIRE_COLORS.backCream}' stroke='${SOLITAIRE_COLORS.backGold}' stroke-width='1.4'/>` +
  `<circle cx='25' cy='35' r='8.1' fill='none' stroke='${SOLITAIRE_COLORS.backInner}' stroke-opacity='.28' stroke-width='.7'/>` +
  `<path d='M25 41.8V30.8' stroke='${SOLITAIRE_COLORS.courtLeaf}' stroke-width='1.8' stroke-linecap='round'/>` +
  `<path d='M25 36c-4.4 0-6.4-2.4-6.4-5.4 3.6 0 6.4 2 6.4 5.4z' fill='${SOLITAIRE_COLORS.courtLeaf}'/>` +
  `<path d='M25 33.4c0-4 2.4-6.2 6.2-6.2 0 3.4-2.3 6.2-6.2 6.2z' fill='${SOLITAIRE_COLORS.forestBtnBg}'/>` +
  `<path d='M25 26.8l2.2 2.4-2.2 2.4-2.2-2.4z' fill='${SOLITAIRE_COLORS.courtGold}'/>` +
  `<path d='M20 42.2h10' stroke='${SOLITAIRE_COLORS.frameBorder}' stroke-width='1.2' stroke-linecap='round'/>` +
  '</svg>'

/** Shared card back style used by both `CardBack` and `solitaireMotion` flip/draw ghosts. */
export const CARD_BACK_STYLE = {
  borderColor: SOLITAIRE_COLORS.frameBorder,
  borderRadius: 'var(--sol-r)',
  backgroundColor: SOLITAIRE_COLORS.backFrame,
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(BACK_SVG)}")`,
  backgroundSize: '100% 100%',
  boxShadow: `0 -1px 0 rgba(11, 28, 20, 0.3), 0 2px 3px ${SOLITAIRE_COLORS.cardShadow}`,
} as const

// ── Custom Flat Inline SVG Suit & UI Icons (0 OS emojis) ─────────────────────

const SUIT_PATH: Record<Suit, string> = {
  H: 'M12 21.2C6.2 16.4 2.5 13 2.5 8.6c0-3 2.3-5.2 5.1-5.2 1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.2 5.1 5.2 0 4.4-3.7 7.8-9.5 12.6z',
  D: 'M12 1.8 20.2 12 12 22.2 3.8 12z',
  S: 'M12 2.2c-3.6 4.1-8.6 7.3-8.6 11.4 0 2.6 2 4.5 4.5 4.5 1.4 0 2.6-.6 3.3-1.5-.3 2-1.2 3.6-2.8 4.8h7.2c-1.6-1.2-2.5-2.8-2.8-4.8.7.9 1.9 1.5 3.3 1.5 2.5 0 4.5-1.9 4.5-4.5 0-4.1-5-7.3-8.6-11.4z',
  C: 'M12 2.6a4.4 4.4 0 0 1 3.9 6.5 4.4 4.4 0 1 1-2.6 6.7c.2 2.2 1.1 3.9 2.8 5.3H7.9c1.7-1.4 2.6-3.1 2.8-5.3a4.4 4.4 0 1 1-2.6-6.7A4.4 4.4 0 0 1 12 2.6z',
}

export function SuitIcon({ suit, className, style }: { suit: Suit; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} style={style}>
      <path d={SUIT_PATH[suit]} fill="currentColor" />
    </svg>
  )
}

/**
 * Suit-color-coded Botanical Conservatory Court Medallion for J / Q / K.
 * Refined portrait-proportioned framed artwork (plumed squire, lily-diadem queen, imperial monarch)
 * anchored in each card's suit ink so black (♠/♣) vs red (♥/♦) and 4-Color (♦ blue / ♣ green)
 * court cards remain instantly distinguishable across Normal + CVD vision.
 */
function BotanicalCourtArt({ rank, suit, ink }: { rank: 11 | 12 | 13; suit: Suit; ink: string }) {
  return (
    <svg
      viewBox="0 0 44 56"
      aria-hidden="true"
      focusable="false"
      data-court-art={rank === 11 ? 'J' : rank === 12 ? 'Q' : 'K'}
      className="h-[30px] w-[24px] shrink-0 sm:h-[52px] sm:w-[40px]"
    >
      {/* Classical double-framed botanical cartouche */}
      <rect
        x="2"
        y="2"
        width="40"
        height="52"
        rx="5.5"
        fill={SOLITAIRE_COLORS.courtAccentBg}
        stroke={ink}
        strokeWidth="1.8"
      />
      <rect
        x="4.8"
        y="4.8"
        width="34.4"
        height="46.4"
        rx="3.4"
        fill="none"
        stroke={SOLITAIRE_COLORS.courtGold}
        strokeWidth="1.05"
      />
      {/* Corner botanical filigree pips */}
      <circle cx="7.4" cy="7.4" r="1.15" fill={SOLITAIRE_COLORS.courtGold} />
      <circle cx="36.6" cy="7.4" r="1.15" fill={SOLITAIRE_COLORS.courtGold} />
      <circle cx="7.4" cy="48.6" r="1.15" fill={SOLITAIRE_COLORS.courtGold} />
      <circle cx="36.6" cy="48.6" r="1.15" fill={SOLITAIRE_COLORS.courtGold} />

      {rank === 11 ? (
        <>
          {/* Jack — Plumed Conservatory Squire */}
          {/* Laurel sprig framing behind bust */}
          <path d="M12.5 42c-2.6-3.8-3.4-8.8-2-13.5" stroke={SOLITAIRE_COLORS.courtLeaf} strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M10.4 33.5c-2.4-1.2-3.3-3.6-2.4-5.7 2.4.6 3.5 2.8 2.4 5.7Z" fill={SOLITAIRE_COLORS.courtLeaf} />
          <path d="M31.5 42c2.6-3.8 3.4-8.8 2-13.5" stroke={SOLITAIRE_COLORS.courtLeaf} strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M33.6 33.5c2.4-1.2 3.3-3.6 2.4-5.7-2.4.6-3.5 2.8-2.4 5.7Z" fill={SOLITAIRE_COLORS.courtLeaf} />
          {/* Plumed velvet beret + feather */}
          <path d="M25.5 14.5c2.8-3.5 6.4-4.7 9-4.1-.8 3.3-3.2 5.9-6.8 6.8" fill={SOLITAIRE_COLORS.courtLeaf} />
          <path d="M12.5 19.5c1.2-5 5.4-7.8 10.6-7.5 3.6.2 6.8 2.4 8 6.2l-18.6 1.3Z" fill={ink} />
          <path d="M11.8 19.8h20.4" stroke={SOLITAIRE_COLORS.courtGold} strokeWidth="2.1" strokeLinecap="round" />
          {/* Noble portrait medallion & heraldic tunic */}
          <circle cx="22" cy="26.2" r="4.6" fill={SOLITAIRE_COLORS.cardBg} stroke={ink} strokeWidth="1.6" />
          <path d="M12.2 46.2c.6-7.4 4.3-11.8 9.8-11.8s9.2 4.4 9.8 11.8H12.2Z" fill={ink} />
          <path d="M17.5 34.8 22 39l4.5-4.2" fill="none" stroke={SOLITAIRE_COLORS.courtGold} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <g transform="translate(17.7 37.8) scale(0.36)">
            <path d={SUIT_PATH[suit]} fill={SOLITAIRE_COLORS.cardBg} />
          </g>
        </>
      ) : rank === 12 ? (
        <>
          {/* Queen — Botanical Lily-Diadem Sovereign */}
          {/* Symmetrical conservatory foliage arc */}
          <path d="M11 43.5c-2.5-4.5-2.6-10.2-.4-14.8" stroke={SOLITAIRE_COLORS.courtLeaf} strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M9.8 36.2c-2.6-1.4-3.3-3.8-2.2-5.8 2.4.8 3.4 3 2.2 5.8Z" fill={SOLITAIRE_COLORS.courtLeaf} />
          <path d="M33 43.5c2.5-4.5 2.6-10.2.4-14.8" stroke={SOLITAIRE_COLORS.courtLeaf} strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M34.2 36.2c2.6-1.4 3.3-3.8 2.2-5.8-2.4.8-3.4 3-2.2 5.8Z" fill={SOLITAIRE_COLORS.courtLeaf} />
          {/* Lily-diadem coronet */}
          <path
            d="M12.5 20.5 11.5 13l5.3 3.4L22 9.4l5.2 7 5.3-3.4-1 7.5h-19Z"
            fill={ink}
            stroke={SOLITAIRE_COLORS.courtGold}
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="8.7" r="1.7" fill={SOLITAIRE_COLORS.courtGold} />
          <circle cx="11.7" cy="12.3" r="1.2" fill={SOLITAIRE_COLORS.courtGold} />
          <circle cx="32.3" cy="12.3" r="1.2" fill={SOLITAIRE_COLORS.courtGold} />
          {/* Regal head, scalloped lace collar & gown */}
          <circle cx="22" cy="26.6" r="4.6" fill={SOLITAIRE_COLORS.cardBg} stroke={ink} strokeWidth="1.6" />
          <path d="M11.6 46.5c.8-7.4 4.4-12 10.4-12s9.6 4.6 10.4 12H11.6Z" fill={ink} />
          <path d="M14.5 36.2c2.2 2.4 4.8 3.4 7.5 3.4s5.3-1 7.5-3.4" fill="none" stroke={SOLITAIRE_COLORS.courtGold} strokeWidth="1.6" strokeLinecap="round" />
          <g transform="translate(17.7 37.9) scale(0.36)">
            <path d={SUIT_PATH[suit]} fill={SOLITAIRE_COLORS.cardBg} />
          </g>
        </>
      ) : (
        <>
          {/* King — Grand Conservatory Monarch */}
          {/* Imperial five-spire crown */}
          <path
            d="M10.5 20.8 9.2 11.8l5.8 4.1L22 8.8l7 7.1 5.8-4.1-1.3 9H10.5Z"
            fill={ink}
            stroke={SOLITAIRE_COLORS.courtGold}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <rect x="10.8" y="19.6" width="22.4" height="2.8" rx="1.1" fill={SOLITAIRE_COLORS.courtGold} />
          <circle cx="22" cy="8" r="1.8" fill={SOLITAIRE_COLORS.courtGold} />
          {/* Monarch medallion & broad royal mantle */}
          <circle cx="22" cy="27.4" r="4.6" fill={SOLITAIRE_COLORS.cardBg} stroke={ink} strokeWidth="1.6" />
          <path d="M9.8 46.6c.8-7.8 4.8-12.2 12.2-12.2s11.4 4.4 12.2 12.2H9.8Z" fill={ink} />
          {/* Royal sash & crossed laurel base */}
          <path d="M14.4 35.6 29.6 45.6" stroke={SOLITAIRE_COLORS.courtGold} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12.5 46.8c3-1.4 6.2-1.9 9.5-1.4 3.3-.5 6.5 0 9.5 1.4" stroke={SOLITAIRE_COLORS.courtLeaf} strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <g transform="translate(17.7 36.8) scale(0.36)">
            <path d={SUIT_PATH[suit]} fill={SOLITAIRE_COLORS.cardBg} />
          </g>
        </>
      )}
    </svg>
  )
}

/**
 * Custom Ivory Linen Card Face:
 * - Crisp top-left rank + suit index (always readable in stacked tableau & fanned Draw-3 waste)
 * - Suit-colored central emblem or botanical court crest (J/Q/K)
 * - Desktop bottom-right inverted index (`rotate-180`, preserved in reduced-motion)
 */
export function CardFace({
  card,
  dim,
  deckMode = '2-color',
}: {
  card: Card
  dim?: boolean
  deckMode?: DeckColorMode
}) {
  const ink = suitColor(card.suit, deckMode)
  const label = RANK_LABEL(card.rank)
  const isTen = card.rank === 10

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[var(--sol-r)] border leading-none"
      style={{
        background: dim
          ? SOLITAIRE_COLORS.cardSelectedBg
          : `linear-gradient(180deg, ${SOLITAIRE_COLORS.cardBg}, ${SOLITAIRE_COLORS.cardBgBottom})`,
        borderColor: dim ? SOLITAIRE_COLORS.selectedOuter : SOLITAIRE_COLORS.cardBorder,
        color: ink,
        boxShadow: `inset 0 1px 0 ${SOLITAIRE_COLORS.cardInnerLine}, 0 -1px 0 rgba(11, 28, 20, 0.2), 0 2px 3px ${SOLITAIRE_COLORS.cardShadow}`,
      }}
      data-face=""
    >
      {/* Top-left rank + suit index (extra left breathing room for mobile '10' rank) */}
      <div
        className={`flex items-center ${
          isTen
            ? 'pl-[5px] pr-[2px] pt-[3px] sm:px-1.5 sm:pt-1'
            : 'pl-[4px] pr-[3px] pt-[3px] sm:px-1.5 sm:pt-1'
        }`}
      >
        <span
          data-card-rank={label}
          className={`inline-flex items-center font-extrabold leading-none ${
            isTen
              ? 'text-[length:calc(var(--sol-rank)_-_1px)] tracking-[-0.06em]'
              : 'text-[length:var(--sol-rank)] tracking-[-0.03em]'
          }`}
        >
          <span>{label}</span>
          <SuitIcon suit={card.suit} className="ml-[1px] h-[0.84em] w-[0.84em] shrink-0" />
        </span>
      </div>

      {/* Center suit emblem or suit-colored botanical court crest */}
      <div className="pointer-events-none flex flex-1 items-center justify-center">
        {card.rank >= 11 ? (
          <BotanicalCourtArt rank={card.rank as 11 | 12 | 13} suit={card.suit} ink={ink} />
        ) : (
          <SuitIcon suit={card.suit} className="h-[22px] w-[22px] sm:h-[34px] sm:w-[34px]" />
        )}
      </div>

      {/* Desktop bottom-right inverted index (aria-hidden so accessible name stays single & clean) */}
      <div aria-hidden="true" className="pointer-events-none hidden items-center justify-end px-1.5 pb-1 sm:flex">
        <span
          data-card-inverted-index=""
          className={`inline-flex rotate-180 items-center font-bold leading-none ${
            isTen ? 'text-[11px] tracking-[-0.07em]' : 'text-[12px]'
          }`}
        >
          <span>{label}</span>
          <SuitIcon suit={card.suit} className="ml-[1px] h-[10px] w-[10px] shrink-0" />
        </span>
      </div>
    </div>
  )
}

export function CardBack() {
  return <div className="h-full w-full border" style={CARD_BACK_STYLE} />
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M11 5L6 9H3v6h3l5 4V5Z" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      {muted ? (
        <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}

export function PauseIcon({ paused }: { paused: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      {paused ? (
        <path d="M7 5.5L19 12L7 18.5V5.5Z" fill="currentColor" />
      ) : (
        <>
          <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
          <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

export function UndoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M9 14L4 9l5-5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 9h10.5a5.5 5.5 0 1 1 0 11H11" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function HintIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 18h6M10 21h4M12 3a6.5 6.5 0 0 0-3.8 11.77c.52.38.8.95.8 1.58V17h6v-.65c0-.63.28-1.2.8-1.58A6.5 6.5 0 0 0 12 3Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function FinishIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M12 3l2.2 5.4L20 9l-4.4 3.8 1.4 5.7L12 15.4 7 18.5l1.4-5.7L4 9l5.8-.6L12 3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

export function ReplayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 4.5v4.2h4.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function DeckModeIcon({ fourColor, disabled = false }: { fourColor: boolean; disabled?: boolean }) {
  if (disabled) {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
        <circle cx="4.5" cy="4.5" r="2.5" fill="currentColor" />
        <circle cx="11.5" cy="4.5" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle
          cx="4.5"
          cy="11.5"
          r="2.2"
          fill={fourColor ? 'none' : 'currentColor'}
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <circle cx="11.5" cy="11.5" r="2.5" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      <circle cx="4.5" cy="4.5" r="2.7" fill={SOLITAIRE_COLORS.suitSpade} />
      <circle cx="11.5" cy="4.5" r="2.7" fill={SOLITAIRE_COLORS.suitHeart} />
      <circle cx="4.5" cy="11.5" r="2.7" fill={fourColor ? SOLITAIRE_COLORS.suitDiamond4 : SOLITAIRE_COLORS.suitDiamond2} />
      <circle cx="11.5" cy="11.5" r="2.7" fill={fourColor ? SOLITAIRE_COLORS.suitClub4 : SOLITAIRE_COLORS.suitClub2} />
    </svg>
  )
}

export function DrawModeIcon({ mode, disabled = false }: { mode: DrawMode; disabled?: boolean }) {
  const cardFill = disabled ? SOLITAIRE_COLORS.boardDisabledBtnBg : SOLITAIRE_COLORS.secondaryBtnBg
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      {mode === 3 ? (
        <>
          <rect x="1.5" y="3" width="6.5" height="10" rx="1.2" fill={cardFill} stroke="currentColor" strokeWidth="1.5" />
          <rect x="4.8" y="3" width="6.5" height="10" rx="1.2" fill={cardFill} stroke="currentColor" strokeWidth="1.5" />
          <rect x="8" y="3" width="6.5" height="10" rx="1.2" fill={cardFill} stroke="currentColor" strokeWidth="1.5" />
        </>
      ) : (
        <rect x="4.2" y="2.5" width="7.6" height="11" rx="1.4" fill={cardFill} stroke="currentColor" strokeWidth="1.6" />
      )}
    </svg>
  )
}

export function RecycleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5 sm:h-7 sm:w-7">
      <path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M4.5 17.5v-4.8h4.8" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function EmptyColGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4 sm:h-6 sm:w-6">
      <path d="M5.5 17L4.5 8.5l4.2 3.2L12 6.5l3.3 5.2 4.2-3.2-1 8.5h-13Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M6.5 19.5h11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

export function EyeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.8" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

export function VictoryCrestSvg() {
  return (
    <svg width="96" height="22" viewBox="0 0 110 26" fill="none" aria-hidden="true" className="h-5 w-24 shrink-0">
      <path d="M36 20c-8-1-14-4.5-18-10" stroke={SOLITAIRE_COLORS.victoryLeaf} strokeWidth="2" strokeLinecap="round" />
      <path d="M30 18c-3-4-2-7.5 1-9.5 3 2 4 5.5 1 9.5Z" fill={SOLITAIRE_COLORS.victoryLeaf} />
      <path d="M74 20c8-1 14-4.5 18-10" stroke={SOLITAIRE_COLORS.victoryLeaf} strokeWidth="2" strokeLinecap="round" />
      <path d="M80 18c3-4 2-7.5-1-9.5-3 2-4 5.5-1 9.5Z" fill={SOLITAIRE_COLORS.victoryLeaf} />
      <path
        d="M44 19.5L42 9l7 4.8L55 5l6 8.8 7-4.8-2 10.5H44Z"
        fill={SOLITAIRE_COLORS.victoryGoldFill}
        stroke={SOLITAIRE_COLORS.victoryGoldStroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect
        x="44.5"
        y="20.5"
        width="21"
        height="3"
        rx="1.3"
        fill={SOLITAIRE_COLORS.victoryGoldFill}
        stroke={SOLITAIRE_COLORS.victoryGoldStroke}
        strokeWidth="1.5"
      />
    </svg>
  )
}
