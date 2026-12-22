/**
 * FreeCell — Botanical Conservatory Card Table Theme, WCAG+CVD Tokens & Pure Tactical Helpers.
 *
 * Pure module (zero DOM, zero side effects, zero timers, zero storage access).
 * Built cleanly on top of `./engine` without altering engine invariants:
 * - Deep botanical forest felt (#1b4332 / #163829) + warm walnut & brass conservatory frame
 * - Ivory linen playing cards (#fffdf7) + 2-Color / 4-Color suit mode (WCAG 2.1 + Machado CVD verified)
 * - Targeted FreeCell placement (`toSpecificFreeCell`) so tapping FreeCell #2 or #3 lands there exactly
 * - Legal destination calculator (`getLegalTargets`) for golden landing highlights
 * - Safe foundation check (`isSafeFoundationCard`, `safeAutoToFoundations`) & exact `isAutoFinishReady`
 * - Smart one-tap / double-tap move (`findSmartMove`) & tactical `computeHint`
 * - Exact deadlock detection (`hasAnyLegalMove`, `isDeadlocked`)
 * - Discriminating efficiency + speed scoring (`computeScoreBreakdown`, `computeGardenScore`)
 * - Deterministic Deal # helpers (`freshDealNumber`)
 */

import {
  CASCADE_COLS,
  FREE_CELLS,
  SUITS,
  autoToFoundations,
  canGoFoundation,
  canStackCascade,
  cascadeToCascade,
  cascadeToFoundation,
  color,
  foundationCardCount,
  freeCellToCascade,
  freeCellToFoundation,
  isSequence,
  maxSupermove,
  suitIndex,
  type Card,
  type State,
  type Suit,
} from './engine'

// ── Timing, History & Deal Constants ─────────────────────────────────────────

/** Victory / end overlay pointer shield duration (ms) to prevent accidental tap-through. */
export const OVERLAY_SHIELD_MS = 400

/** Double-tap window on the same selected card (ms) for quick smart-move on touch screens. */
export const DOUBLE_TAP_MS = 420

/** Safe-area +100 score delta badge visible duration in normal motion (ms). */
export const SCORE_DELTA_MS = 750

/** Maximum undo states kept per deal. */
export const MAX_UNDO_HISTORY = 250

/** Human-friendly deterministic Deal # bounds (passed straight to `createGame(dealNumber)`). */
export const MIN_DEAL_NUMBER = 1000
export const MAX_DEAL_NUMBER = 99999

export type DeckColorMode = '2-color' | '4-color'

export type MoveSource =
  | { kind: 'free'; cell: number }
  | { kind: 'cascade'; col: number; index: number }

export type Selection = MoveSource | null

type MoveDestination =
  | { kind: 'foundation'; fi: number }
  | { kind: 'cascade'; col: number }
  | { kind: 'free'; cell: number }

interface LegalTargets {
  freeCells: Set<number>
  foundations: Set<number>
  cascades: Set<number>
}

export interface HintMove {
  from: MoveSource
  to: MoveDestination
  card: Card
  count: number
  reason: string
  nextState: State
}

interface ScoreBreakdown {
  foundation: number
  clearBonus: number
  moveBonus: number
  timeBonus: number
  total: number
}

// ── Botanical Conservatory Card Table Palette (0 hardcoded hex/rgba in GameFreecell.tsx) ──

export const FREECELL_COLORS = {
  /** Outer paper backdrop (matches Quick MiniGames GARDEN_PAPER_BOARD) */
  paperBg: '#fffaf0',

  /** Warm walnut wood + antique brass conservatory table frame */
  frameBg: '#5c3b1e',
  frameBorder: '#3a2410',
  frameInnerHighlight: '#7c532c',
  brassTrim: '#d8b970',
  brassDivider: '#d8b970',

  /** Classic deep botanical forest felt playing surface */
  feltTop: '#1b4332',
  feltBottom: '#163829',
  feltDeep: '#122d21',

  /** Zone headers (FREE / HOME) & recessed slot framing */
  zoneLabelInk: '#f6ead0',
  slotBg: '#122d21',
  slotBorder: '#c8ba98',
  slotGlyphInk: '#c8ba98',

  /** Empty foundation ivory-parchment mat so real black/red/4-color suits read at >= 4.5:1 across all CVD modes */
  homeMatBg: '#f5ecd8',
  homeMatBorder: '#6c4d2b',

  /** Ivory linen playing cards */
  cardBg: '#fffdf7',
  cardBgBottom: '#f7f1e3',
  cardBorder: '#4a3723',
  cardInnerLine: '#ffffff',
  cardShadow: 'rgba(11, 28, 20, 0.45)',
  cardSelectedShadow: 'rgba(11, 28, 20, 0.58)',
  courtGold: '#d89b28',
  courtLeaf: '#266b47',
  courtAccentBg: '#f4ebd4',

  /** Suit inks (2-Color classic & 4-Color botanical deck — all >= 4.5:1 on cardBg & homeMatBg across Normal + Machado CVD) */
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
  legalHomeBg: '#fff7de',
  hintRing: '#7ef5e2',
  hintSlotBg: '#18544c',
  hintBannerBg: '#0f4c45',
  hintBannerBorder: '#7ef5e2',
  hintBannerInk: '#f5fffe',

  /** Score delta safe-area pill */
  deltaBg: '#f6ead0',
  deltaBorder: '#4a2e16',
  deltaInk: '#164d33',

  /** Garden ink & 1-row HUD pills */
  inkDeep: '#2b1a0c',
  ink: '#3f2612',
  inkSoft: '#57381d',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',
  statAccentInk: '#8f2f12',

  /** Buttons (solid opaque states — zero opacity < 1 contrast loss) */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  forestBtnBg: '#1b5e3f',
  forestBtnInk: '#fffdf7',
  forestBtnShadow: '#0f3825',
  secondaryBtnBg: '#fffdf7',
  secondaryBtnBorder: '#5b3a1e',
  secondaryBtnInk: '#2b1a0c',
  secondaryBtnHoverBg: '#f8eedc',
  disabledBtnBg: '#e6dfd1',
  disabledBtnBorder: '#736556',
  disabledBtnInk: '#52473c',

  /** Auto deadlock banner */
  deadlockBg: '#fff3db',
  deadlockBorder: '#9e4716',
  deadlockInk: '#4d2108',

  /** Modals & victory overlay */
  overlayBackdrop: 'rgba(16, 32, 24, 0.72)',
  modalBg: '#fff8eb',
  modalBorder: '#4a2e16',
  modalShadow: '#2b1a0c',
  modalRule: '#d6c3a1',
  victoryGoldFill: '#e8b339',
  victoryGoldStroke: '#4a2e16',
  victoryLeaf: '#266b47',
  overlayGoalInk: '#8f3f10',

  /** Focus indicators */
  focusRing: '#1256a3',
  boardFocusRing: '#ffe066',
  boardFocusOuter: '#122d21',
} as const

// ── Label, Formatting & Deal Helpers ─────────────────────────────────────────

const SUIT_NAMES: Record<Suit, string> = {
  S: 'Spades',
  H: 'Hearts',
  D: 'Diamonds',
  C: 'Clubs',
}

export function suitName(suit: Suit): string {
  return SUIT_NAMES[suit]
}

export function rankLabel(rank: number): string {
  if (rank === 1) return 'A'
  if (rank === 11) return 'J'
  if (rank === 12) return 'Q'
  if (rank === 13) return 'K'
  return String(rank)
}

export function formatCardName(card: Card): string {
  return `${rankLabel(card.rank)} of ${suitName(card.suit)}`
}

export function suitColor(suit: Suit, mode: DeckColorMode): string {
  if (suit === 'S') return FREECELL_COLORS.suitSpade
  if (suit === 'H') return FREECELL_COLORS.suitHeart
  if (suit === 'D') return mode === '4-color' ? FREECELL_COLORS.suitDiamond4 : FREECELL_COLORS.suitDiamond2
  return mode === '4-color' ? FREECELL_COLORS.suitClub4 : FREECELL_COLORS.suitClub2
}

export function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function freshDealNumber(rand: () => number = Math.random): number {
  const span = MAX_DEAL_NUMBER - MIN_DEAL_NUMBER + 1
  return MIN_DEAL_NUMBER + Math.floor(Math.max(0, Math.min(0.9999999, rand())) * span)
}

// ── WCAG 2.1 + Alpha Src-Over + Machado (2009) CVD Math Helpers ──────────────

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v)) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c))
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
}

/** Alpha src-over composite of `fgHex` at opacity `alpha` over opaque `bgHex`. */
export function compositeOver(fgHex: string, alpha: number, bgHex: string): string {
  const [fr, fg, fb] = hexToRgb(fgHex)
  const [br, bg, bb] = hexToRgb(bgHex)
  const a = Math.max(0, Math.min(1, alpha))
  return rgbToHex(fr * a + br * (1 - a), fg * a + bg * (1 - a), fb * a + bb * (1 - a))
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia'

const MACHADO_MATRICES: Record<CvdType, readonly [number, number, number][]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

function cvdHex(hex: string, type: CvdType): string {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear)
  const m = MACHADO_MATRICES[type]
  const nr = linearToSrgb(m[0][0] * r + m[0][1] * g + m[0][2] * b)
  const ng = linearToSrgb(m[1][0] * r + m[1][1] * g + m[1][2] * b)
  const nb = linearToSrgb(m[2][0] * r + m[2][1] * g + m[2][2] * b)
  return rgbToHex(nr, ng, nb)
}

export function cvdContrast(a: string, b: string, type: CvdType): number {
  return contrast(cvdHex(a, type), cvdHex(b, type))
}

// ── Pure FreeCell Mechanics & Tactical Helpers ───────────────────────────────

function topCard<T>(arr: readonly T[]): T | undefined {
  return arr.length > 0 ? arr[arr.length - 1] : undefined
}

/**
 * Move the top card of `fromCol` into the EXACT empty free cell `cellIndex`.
 * Fixes the classic engine quirk where `toFreeCell` always forced index 0.
 * Returns the SAME `state` reference when illegal.
 */
export function toSpecificFreeCell(state: State, fromCol: number, cellIndex: number): State {
  if (state.status !== 'playing') return state
  if (fromCol < 0 || fromCol >= CASCADE_COLS) return state
  if (cellIndex < 0 || cellIndex >= FREE_CELLS) return state
  if (state.freeCells[cellIndex] !== null) return state
  const col = state.cascades[fromCol]
  if (col.length === 0) return state

  const cascades = state.cascades.map((c, i) =>
    i === fromCol ? c.slice(0, -1).map((card) => ({ ...card })) : c,
  )
  const moved = { ...col[col.length - 1] }
  const freeCells = state.freeCells.slice()
  freeCells[cellIndex] = moved
  return { ...state, cascades, freeCells, moves: state.moves + 1 }
}

/** Length of the valid alternating descending run starting at `cascades[col][index]` to bottom, or 0 if invalid. */
export function movableRunLength(state: State, col: number, index: number): number {
  const column = state.cascades[col]
  if (!column || index < 0 || index >= column.length) return 0
  const run = column.slice(index)
  return isSequence(run) ? run.length : 0
}

/**
 * Compute all legal landing zones for the currently selected card or run.
 * Used to illuminate valid destinations on the felt table.
 */
export function getLegalTargets(state: State, sel: Selection): LegalTargets {
  const freeCells = new Set<number>()
  const foundations = new Set<number>()
  const cascades = new Set<number>()

  if (!sel || state.status !== 'playing') {
    return { freeCells, foundations, cascades }
  }

  if (sel.kind === 'free') {
    const card = state.freeCells[sel.cell]
    if (!card) return { freeCells, foundations, cascades }

    const fi = suitIndex(card.suit)
    if (canGoFoundation(card, topCard(state.foundations[fi]))) {
      foundations.add(fi)
    }
    for (let col = 0; col < CASCADE_COLS; col++) {
      const destTop = topCard(state.cascades[col])
      if (!destTop || canStackCascade(card, destTop)) {
        cascades.add(col)
      }
    }
    return { freeCells, foundations, cascades }
  }

  const column = state.cascades[sel.col]
  if (!column || sel.index < 0 || sel.index >= column.length) {
    return { freeCells, foundations, cascades }
  }
  const run = column.slice(sel.index)
  if (!isSequence(run)) return { freeCells, foundations, cascades }

  const isSingleTop = run.length === 1
  const head = run[0]

  if (isSingleTop) {
    const fi = suitIndex(head.suit)
    if (canGoFoundation(head, topCard(state.foundations[fi]))) {
      foundations.add(fi)
    }
    for (let cell = 0; cell < FREE_CELLS; cell++) {
      if (state.freeCells[cell] === null) freeCells.add(cell)
    }
  }

  for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
    if (toCol === sel.col) continue
    const dest = state.cascades[toCol]
    const destEmpty = dest.length === 0
    const destTop = topCard(dest)
    const maxAllowed = maxSupermove(state, destEmpty)
    if (destEmpty) {
      if (maxAllowed >= 1 && (isSingleTop || run.length <= maxAllowed)) {
        cascades.add(toCol)
      }
    } else if (destTop && canStackCascade(head, destTop) && run.length <= maxAllowed) {
      cascades.add(toCol)
    }
  }

  return { freeCells, foundations, cascades }
}

/**
 * Standard FreeCell "safe auto-foundation" predicate:
 * - Aces and Twos are always safe to send home.
 * - Rank >= 3 is safe once BOTH opposite-color foundations have top rank >= rank - 1
 *   (so no lower opposite-color card will ever need to stack onto `card`).
 */
export function isSafeFoundationCard(state: State, card: Card): boolean {
  const fi = suitIndex(card.suit)
  if (!canGoFoundation(card, topCard(state.foundations[fi]))) return false
  if (card.rank <= 2) return true

  const cardCol = color(card.suit)
  for (const suit of SUITS) {
    if (color(suit) === cardCol) continue
    const oppTop = topCard(state.foundations[suitIndex(suit)])
    if (!oppTop || oppTop.rank < card.rank - 1) return false
  }
  return true
}

/**
 * Sweep ONLY mathematically safe cards to foundations (returns same ref if none safe).
 */
export function safeAutoToFoundations(state: State): State {
  let cur = state
  for (;;) {
    let moved = false
    for (let cell = 0; cell < FREE_CELLS; cell++) {
      const card = cur.freeCells[cell]
      if (card && isSafeFoundationCard(cur, card)) {
        const next = freeCellToFoundation(cur, cell)
        if (next !== cur) {
          cur = next
          moved = true
        }
      }
    }
    for (let col = 0; col < CASCADE_COLS; col++) {
      const card = topCard(cur.cascades[col])
      if (card && isSafeFoundationCard(cur, card)) {
        const next = cascadeToFoundation(cur, col)
        if (next !== cur) {
          cur = next
          moved = true
        }
      }
    }
    if (!moved) break
  }
  return cur
}

/**
 * True ONLY when sweeping straight to foundations finishes the entire deal (52/52 win).
 * Prevents "Auto-finish" from lighting up on move 0 or bouncing on and off mid-game.
 */
export function isAutoFinishReady(state: State): boolean {
  if (state.status !== 'playing') return false
  return autoToFoundations(state).status === 'won'
}

/**
 * Smart quick-move (used by double-tap / double-click):
 * Priority: 1) Foundation -> 2) Best non-empty legal cascade -> 3) Empty cascade -> 4) First empty FreeCell.
 */
export function findSmartMove(state: State, src: MoveSource): HintMove | null {
  if (state.status !== 'playing') return null

  if (src.kind === 'free') {
    const card = state.freeCells[src.cell]
    if (!card) return null
    const fi = suitIndex(card.suit)
    const toFound = freeCellToFoundation(state, src.cell)
    if (toFound !== state) {
      return {
        from: src,
        to: { kind: 'foundation', fi },
        card,
        count: 1,
        reason: `Send ${formatCardName(card)} home`,
        nextState: toFound,
      }
    }
    // Non-empty cascade first
    for (let col = 0; col < CASCADE_COLS; col++) {
      if (state.cascades[col].length === 0) continue
      const next = freeCellToCascade(state, src.cell, col)
      if (next !== state) {
        return {
          from: src,
          to: { kind: 'cascade', col },
          card,
          count: 1,
          reason: `Move ${formatCardName(card)} to column ${col + 1}`,
          nextState: next,
        }
      }
    }
    // Empty cascade fallback
    for (let col = 0; col < CASCADE_COLS; col++) {
      if (state.cascades[col].length > 0) continue
      const next = freeCellToCascade(state, src.cell, col)
      if (next !== state) {
        return {
          from: src,
          to: { kind: 'cascade', col },
          card,
          count: 1,
          reason: `Move ${formatCardName(card)} to empty column ${col + 1}`,
          nextState: next,
        }
      }
    }
    return null
  }

  const col = state.cascades[src.col]
  if (!col || src.index < 0 || src.index >= col.length) return null
  const runLen = movableRunLength(state, src.col, src.index)
  if (runLen === 0) return null
  const card = col[src.index]

  // 1) Foundation (single top card only)
  if (runLen === 1) {
    const fi = suitIndex(card.suit)
    const toFound = cascadeToFoundation(state, src.col)
    if (toFound !== state) {
      return {
        from: src,
        to: { kind: 'foundation', fi },
        card,
        count: 1,
        reason: `Send ${formatCardName(card)} home`,
        nextState: toFound,
      }
    }
  }

  // 2) Non-empty cascade
  for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
    if (toCol === src.col || state.cascades[toCol].length === 0) continue
    const next = cascadeToCascade(state, src.col, runLen, toCol)
    if (next !== state) {
      return {
        from: src,
        to: { kind: 'cascade', col: toCol },
        card,
        count: runLen,
        reason: `Move ${formatCardName(card)} to column ${toCol + 1}`,
        nextState: next,
      }
    }
  }

  // 3) Empty cascade (skip pointless full-column shift into another empty column)
  if (src.index > 0) {
    for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
      if (toCol === src.col || state.cascades[toCol].length > 0) continue
      const next = cascadeToCascade(state, src.col, runLen, toCol)
      if (next !== state) {
        return {
          from: src,
          to: { kind: 'cascade', col: toCol },
          card,
          count: runLen,
          reason: `Move ${formatCardName(card)} to empty column ${toCol + 1}`,
          nextState: next,
        }
      }
    }
  }

  // 4) First empty FreeCell (single top card only)
  if (runLen === 1) {
    const emptyCell = state.freeCells.indexOf(null)
    if (emptyCell !== -1) {
      const next = toSpecificFreeCell(state, src.col, emptyCell)
      if (next !== state) {
        return {
          from: src,
          to: { kind: 'free', cell: emptyCell },
          card,
          count: 1,
          reason: `Park ${formatCardName(card)} in Free ${emptyCell + 1}`,
          nextState: next,
        }
      }
    }
  }

  return null
}

/**
 * Evaluate all legal moves and return the best tactical Hint, or null when no moves remain.
 */
export function computeHint(state: State): HintMove | null {
  if (state.status !== 'playing') return null

  let best: { score: number; move: HintMove } | null = null
  const consider = (priority: number, move: HintMove) => {
    if (!best || priority > best.score) {
      best = { score: priority, move }
    }
  }

  // 1) FreeCell -> Foundation
  for (let cell = 0; cell < FREE_CELLS; cell++) {
    const card = state.freeCells[cell]
    if (!card) continue
    const next = freeCellToFoundation(state, cell)
    if (next !== state) {
      const safe = isSafeFoundationCard(state, card)
      consider(safe ? 1020 - card.rank : 890 - card.rank, {
        from: { kind: 'free', cell },
        to: { kind: 'foundation', fi: suitIndex(card.suit) },
        card,
        count: 1,
        reason: `Send ${formatCardName(card)} from Free ${cell + 1} to Home`,
        nextState: next,
      })
    }
  }

  // 2) Cascade top -> Foundation
  for (let col = 0; col < CASCADE_COLS; col++) {
    const column = state.cascades[col]
    const card = topCard(column)
    if (!card) continue
    const next = cascadeToFoundation(state, col)
    if (next !== state) {
      const safe = isSafeFoundationCard(state, card)
      const emptiesBonus = column.length === 1 ? 25 : 0
      consider((safe ? 1000 : 870) + emptiesBonus - card.rank, {
        from: { kind: 'cascade', col, index: column.length - 1 },
        to: { kind: 'foundation', fi: suitIndex(card.suit) },
        card,
        count: 1,
        reason: `Send ${formatCardName(card)} to Home`,
        nextState: next,
      })
    }
  }

  // 3) FreeCell -> Non-empty Cascade (reclaims precious free cell)
  for (let cell = 0; cell < FREE_CELLS; cell++) {
    const card = state.freeCells[cell]
    if (!card) continue
    for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
      const destTop = topCard(state.cascades[toCol])
      if (!destTop) continue
      const next = freeCellToCascade(state, cell, toCol)
      if (next !== state) {
        consider(710 + card.rank, {
          from: { kind: 'free', cell },
          to: { kind: 'cascade', col: toCol },
          card,
          count: 1,
          reason: `Move ${formatCardName(card)} from Free ${cell + 1} onto ${formatCardName(destTop)}`,
          nextState: next,
        })
      }
    }
  }

  // 4) Cascade -> Non-empty Cascade (prefer exposing foundation cards, freeing columns, not splitting runs)
  for (let fromCol = 0; fromCol < CASCADE_COLS; fromCol++) {
    const src = state.cascades[fromCol]
    if (src.length === 0) continue
    for (let index = src.length - 1; index >= 0; index--) {
      const count = src.length - index
      if (!isSequence(src.slice(index))) break
      const head = src[index]
      const splitsOrderedRun = index > 0 && canStackCascade(head, src[index - 1])
      const exposed = index > 0 ? src[index - 1] : undefined
      const exposesFoundation =
        exposed !== undefined && canGoFoundation(exposed, topCard(state.foundations[suitIndex(exposed.suit)]))

      for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
        if (toCol === fromCol) continue
        const dest = state.cascades[toCol]
        if (dest.length === 0) continue
        const next = cascadeToCascade(state, fromCol, count, toCol)
        if (next === state) continue

        let prio = 640 + count * 12
        if (index === 0) prio += 75 // clears an entire column!
        if (exposesFoundation) prio += 110
        if (splitsOrderedRun) prio -= 190 // avoid pointless run-splitting unless needed
        const destTop = dest[dest.length - 1]
        consider(prio, {
          from: { kind: 'cascade', col: fromCol, index },
          to: { kind: 'cascade', col: toCol },
          card: head,
          count,
          reason: `Move ${formatCardName(head)}${count > 1 ? ` (${count} cards)` : ''} onto ${formatCardName(destTop)}`,
          nextState: next,
        })
      }
    }
  }

  // 5) Cascade -> Empty Cascade (only when leaving cards behind, so we don't ping-pong whole columns)
  for (let fromCol = 0; fromCol < CASCADE_COLS; fromCol++) {
    const src = state.cascades[fromCol]
    if (src.length <= 1) continue
    for (let index = src.length - 1; index >= 1; index--) {
      const count = src.length - index
      if (!isSequence(src.slice(index))) break
      const head = src[index]
      const exposed = src[index - 1]
      const exposesFoundation = canGoFoundation(exposed, topCard(state.foundations[suitIndex(exposed.suit)]))
      for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
        if (toCol === fromCol || state.cascades[toCol].length > 0) continue
        const next = cascadeToCascade(state, fromCol, count, toCol)
        if (next === state) continue
        const prio = 430 + (exposesFoundation ? 120 : 0) + (head.rank === 13 ? 35 : 0) + count * 8
        consider(prio, {
          from: { kind: 'cascade', col: fromCol, index },
          to: { kind: 'cascade', col: toCol },
          card: head,
          count,
          reason: `Move ${formatCardName(head)}${count > 1 ? ` (${count} cards)` : ''} to empty column ${toCol + 1}`,
          nextState: next,
        })
      }
    }
  }

  // 6) FreeCell -> Empty Cascade (frees a free cell)
  for (let cell = 0; cell < FREE_CELLS; cell++) {
    const card = state.freeCells[cell]
    if (!card) continue
    for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
      if (state.cascades[toCol].length > 0) continue
      const next = freeCellToCascade(state, cell, toCol)
      if (next !== state) {
        consider(390 + card.rank, {
          from: { kind: 'free', cell },
          to: { kind: 'cascade', col: toCol },
          card,
          count: 1,
          reason: `Move ${formatCardName(card)} from Free ${cell + 1} to empty column ${toCol + 1}`,
          nextState: next,
        })
      }
    }
  }

  // 7) Cascade top -> Empty FreeCell (prefer uncovering a foundation-ready card or shorter column)
  const emptyCell = state.freeCells.indexOf(null)
  if (emptyCell !== -1) {
    for (let fromCol = 0; fromCol < CASCADE_COLS; fromCol++) {
      const src = state.cascades[fromCol]
      if (src.length === 0) continue
      const card = src[src.length - 1]
      const next = toSpecificFreeCell(state, fromCol, emptyCell)
      if (next === state) continue
      const exposed = src.length >= 2 ? src[src.length - 2] : undefined
      const exposesFoundation =
        exposed !== undefined && canGoFoundation(exposed, topCard(state.foundations[suitIndex(exposed.suit)]))
      const prio = 220 + (exposesFoundation ? 140 : 0) + (src.length === 1 ? 60 : 0) + (14 - card.rank)
      consider(prio, {
        from: { kind: 'cascade', col: fromCol, index: src.length - 1 },
        to: { kind: 'free', cell: emptyCell },
        card,
        count: 1,
        reason: `Park ${formatCardName(card)} in Free ${emptyCell + 1}`,
        nextState: next,
      })
    }
  }

  return best ? (best as { score: number; move: HintMove }).move : null
}

/** True iff at least one legal FreeCell move exists in `state`. */
export function hasAnyLegalMove(state: State): boolean {
  if (state.status !== 'playing') return false
  // Any empty free cell + any non-empty cascade -> legal move exists
  const hasEmptyFree = state.freeCells.some((c) => c === null)
  const hasAnyCascade = state.cascades.some((col) => col.length > 0)
  if (hasEmptyFree && hasAnyCascade) return true

  // Any empty cascade + any card in freeCell or cascade -> legal move exists
  const hasEmptyCascade = state.cascades.some((col) => col.length === 0)
  if (hasEmptyCascade && (hasAnyCascade || state.freeCells.some((c) => c !== null))) return true

  // Foundation moves from freeCells or cascades
  for (let cell = 0; cell < FREE_CELLS; cell++) {
    const card = state.freeCells[cell]
    if (!card) continue
    if (canGoFoundation(card, topCard(state.foundations[suitIndex(card.suit)]))) return true
    for (let col = 0; col < CASCADE_COLS; col++) {
      const destTop = topCard(state.cascades[col])
      if (destTop && canStackCascade(card, destTop)) return true
    }
  }

  for (let fromCol = 0; fromCol < CASCADE_COLS; fromCol++) {
    const src = state.cascades[fromCol]
    const top = topCard(src)
    if (!top) continue
    if (canGoFoundation(top, topCard(state.foundations[suitIndex(top.suit)]))) return true
    // Check cascade-to-cascade (even with 0 empty freeCells and 0 empty cascades, maxSupermove is 1)
    for (let toCol = 0; toCol < CASCADE_COLS; toCol++) {
      if (toCol === fromCol) continue
      const destTop = topCard(state.cascades[toCol])
      if (destTop && canStackCascade(top, destTop)) return true
    }
  }

  return false
}

/** True ONLY when the game is still active (not won) and zero legal moves exist. */
export function isDeadlocked(state: State): boolean {
  return state.status === 'playing' && !hasAnyLegalMove(state)
}

// ── Discriminating Efficiency & Speed Scoring ────────────────────────────────

/**
 * Compute score breakdown:
 * - During play: 100 pts per foundation card (0..5,100), identical to classic FreeCell progression.
 * - On win: 5,200 foundation + 2,000 clear bonus + move efficiency bonus (0..1,470+) + speed bonus (0..900),
 *   so every win scores >= 7,200 (compatible with legacy best:freecell) while rewarding clean, fast solves!
 */
export function computeScoreBreakdown(state: State, elapsedSec: number): ScoreBreakdown {
  const foundation = foundationCardCount(state) * 100
  if (state.status !== 'won') {
    return { foundation, clearBonus: 0, moveBonus: 0, timeBonus: 0, total: foundation }
  }
  const clearBonus = 2000
  const moveBonus = Math.max(0, Math.round((150 - state.moves) * 15))
  const safeElapsed = Math.max(0, Math.floor(elapsedSec))
  const timeBonus = Math.max(0, Math.round((600 - Math.min(600, safeElapsed)) * 1.5))
  return {
    foundation,
    clearBonus,
    moveBonus,
    timeBonus,
    total: foundation + clearBonus + moveBonus + timeBonus,
  }
}

export function computeGardenScore(state: State, elapsedSec: number): number {
  return computeScoreBreakdown(state, elapsedSec).total
}
