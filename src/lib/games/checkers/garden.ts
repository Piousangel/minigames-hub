/**
 * Checkers — Garden Wood & Parchment Board Theme & Pure Tactical Helpers.
 *
 * Single source of truth for:
 * - High-contrast warm parchment / walnut wood checkerboard & terracotta/espresso pieces
 * - WCAG 2.1 luminance/contrast + Machado CVD (Protanopia/Deuteranopia/Tritanopia) helpers
 * - 3-tier AI (`easy` | `normal` | `hard`, default `normal` with 2-ply tactical minimax)
 * - Pure Hint evaluator & 1-line guidance formatter (mandatory captures first)
 * - Immutable Undo history snapshot helpers (full round rollback)
 * - Algebraic A–H / 1–8 coordinates, keyboard navigation, forced-jump & ARIA label helpers
 * - Timing & anti-misclick guard constants
 */

import {
  aiMove,
  applyMove,
  countPieces,
  hasCapture,
  isDark,
  legalMoves,
  SIZE,
  type Board,
  type Color,
  type Coord,
  type GameState,
  type Move,
  type Rng,
} from './engine'

/** Overlay pointer-events shield duration right after game over (ms). */
export const OVERLAY_SHIELD_MS = 400

/** Compat-click suppression window after pointer interaction (ms). */
export const POINTER_COMPAT_CLICK_MS = 500

/** CPU move delay in normal vs reduced-motion mode (ms). */
export const CPU_DELAY_MS = 560
export const CPU_DELAY_REDUCED_MS = 220

/** King promotion celebration banner duration (ms). */
export const KING_FLASH_MS = 2400

/** Maximum undo snapshots retained per game. */
export const MAX_UNDO_HISTORY = 60

/** Standard checkers coordinates: columns A–H left-to-right, rows 8–1 top-to-bottom (a1 = bottom-left dark). */
export const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const
export const ROW_LABELS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const

export function coordKey(r: number, c: number): string {
  return `${r},${c}`
}

export function coordEq(a: Coord, b: Coord): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

/** Format board coord (row, col) as algebraic notation (e.g. (7,0) -> "A1", (5,0) -> "A3", (0,7) -> "H8"). */
export function formatCoord(r: number, c: number): string {
  const col = COL_LABELS[c] ?? '?'
  const row = ROW_LABELS[r] ?? '?'
  return `${col}${row}`
}

// ── 3-Tier Difficulty Configuration ──────────────────────────────────────────

export type CheckersDifficulty = 'easy' | 'normal' | 'hard'

export const DEFAULT_DIFFICULTY: CheckersDifficulty = 'normal'
export const DIFFICULTIES: readonly CheckersDifficulty[] = ['easy', 'normal', 'hard']

export interface DifficultyConfig {
  id: CheckersDifficulty
  label: string
  shortSummary: string
  aiSummary: string
  description: string
}

export const DIFFICULTY_CONFIGS: Record<CheckersDifficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    shortSummary: 'Casual',
    aiSummary: 'Casual play',
    description: 'Easy AI picks random legal moves — ideal for learning forced jumps and kings.',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    shortSummary: 'Tactical',
    aiSummary: '2-ply tactical',
    description: 'Normal AI reads two moves ahead, balancing captures, kings, and center control.',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortSummary: 'Master',
    aiSummary: '4-ply minimax',
    description: 'Hard AI searches four plies deep to punish blunders and set up multi-jumps.',
  },
}

/** Return the next higher difficulty tier for the post-win progression CTA, or null at Hard. */
export function nextDifficultyTier(difficulty: CheckersDifficulty): CheckersDifficulty | null {
  if (difficulty === 'easy') return 'normal'
  if (difficulty === 'normal') return 'hard'
  return null
}

// ── Garden Wood & Parchment Palette (0 hardcoded hex/rgba in GameCheckers.tsx) ──

export const CHECKERS_COLORS = {
  /** Outer wooden board tray & parchment panels */
  boardFrameBg: '#f3e5c8',
  boardFrameBorder: '#4a2e16',
  boardShadow: '#3a2410',
  panelBg: '#fff8eb',
  panelBorder: '#5b3a1e',
  coordInk: '#4a2e16',

  /** High-contrast parchment light vs walnut dark squares (>= 10:1) */
  squareLight: '#faf2e1',
  squareDark: '#453527',
  squareDarkHover: '#574332',
  gridBorder: '#2b1e14',

  /** Tactical square highlights (last move origin warm slate / destination parchment / simple sage / capture gold / hint teal) */
  squareLastFromBg: '#524943',
  squareLastFromBorder: '#c9c0b6',
  squareLastFromMark: '#d9d0c5',
  squareLastMove: '#5e4722',
  squareLastMoveBorder: '#e8d5b0',
  squareDestSimple: '#264a32',
  squareDestSimpleDot: '#9cf0a6',
  squareDestCapture: '#5c3618',
  squareDestCaptureDot: '#ffd966',
  squareHintBg: '#224c48',
  squareHintBorder: '#86f2e4',

  /** Red (Player) turned terracotta-crimson wood chip + cream rim + diamond emblem */
  redPieceTop: '#eb5e3a',
  redPieceBody: '#e35533',
  redPieceDeep: '#ad3318',
  redPieceRim: '#fff7e8',
  redPieceGroove: '#7a1f0c',
  redPieceEmblem: '#fff9eb',
  redKingCrown: '#fff9eb',
  redKingStroke: '#38130a',

  /** Black (CPU) turned deep espresso-slate chip + crisp cream rim + hollow ring emblem */
  blackPieceTop: '#332e2c',
  blackPieceBody: '#1b1817',
  blackPieceDeep: '#0e0c0b',
  blackPieceRim: '#fff6e0',
  blackPieceGroove: '#524944',
  blackPieceEmblem: '#f5e4c3',
  blackKingCrown: '#ffd966',
  blackKingStroke: '#1b1817',
  pieceShadow: 'rgba(20, 12, 6, 0.55)',

  /** Piece state rings (selected / forced jump / jump target / hint / subtle movable) */
  selectedRing: '#ffffff',
  forcedJumpRing: '#ffd452',
  captureTargetRing: '#ff9478',
  hintRing: '#86f2e4',
  movableRing: '#e6d6b5',

  /** Garden ink & 1-row HUD pills */
  inkDeep: '#3a2410',
  ink: '#4d3017',
  inkSoft: '#5c3c1e',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',
  redStatInk: '#9c2810',
  blackStatInk: '#231d19',

  /** Difficulty segmented control */
  segmentTrackBg: '#e8d7b3',
  segmentBorder: '#5b3a1e',
  segmentActiveBg: '#b3431f',
  segmentActiveInk: '#fffdf7',
  segmentInactiveBg: '#fffdf7',
  segmentInactiveInk: '#3a2410',

  /** Action buttons */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  sageBtnBg: '#1f6a3b',
  sageBtnInk: '#fffdf7',
  sageBtnShadow: '#124023',
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnDisabledBg: '#e3dcd0',
  btnDisabledBorder: '#75685c',
  btnDisabledInk: '#61564c',

  /** Fixed-height status banner themes (0px CLS) */
  bannerPlayerBg: '#dff0da',
  bannerPlayerBorder: '#1f6a3b',
  bannerPlayerInk: '#144726',
  bannerJumpBg: '#fff0c7',
  bannerJumpBorder: '#995400',
  bannerJumpInk: '#5c3000',
  bannerCpuBg: '#fde8dc',
  bannerCpuBorder: '#b3431f',
  bannerCpuInk: '#6b220a',
  bannerKingBg: '#fef3cc',
  bannerKingBorder: '#8c5a00',
  bannerKingInk: '#4f3200',
  bannerHintBg: '#dbf2ee',
  bannerHintBorder: '#16635b',
  bannerHintInk: '#0e423d',

  /** Confirm dialog, GameOverlay scrim, and high-contrast dual focus rings */
  confirmScrim: 'rgba(36, 22, 11, 0.74)',
  confirmBg: '#fff8ea',
  confirmBorder: '#4a2e16',
  confirmInk: '#3a2410',
  overlayBackdrop: 'rgba(36, 22, 11, 0.84)',
  overlayStatBg: '#fffdf7',
  overlayStatBorder: '#5b3a1e',
  overlayGoalInk: '#7c3b0c',
  victoryGoldFill: '#e8aa24',
  victoryGoldStroke: '#4a2e16',
  victoryLeaf: '#1f6a3b',
  victorySparkle: '#b3431f',
  victoryHalo: '#fffaf0',
  focusRing: '#b3431f',
  boardFocusRing: '#ffd966',
  boardFocusOuter: '#1e130b',
} as const

// ── WCAG 2.1 & Machado CVD Contrast Helpers ──────────────────────────────────

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const n = parseInt(clean, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function channelToLinear(v: number): number {
  const s = v / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(channelToLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia'

/** Machado (2009) severity 1.0 linear-RGB simulation matrices. */
const MACHADO_MATRICES: Record<CvdType, readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]> = {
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

export function cvdLuminance(hex: string, type: CvdType): number {
  const [r, g, b] = hexToRgb(hex).map(channelToLinear)
  const m = MACHADO_MATRICES[type]
  const clamp = (v: number) => Math.max(0, Math.min(1, v))
  const sr = clamp(m[0][0] * r + m[0][1] * g + m[0][2] * b)
  const sg = clamp(m[1][0] * r + m[1][1] * g + m[1][2] * b)
  const sb = clamp(m[2][0] * r + m[2][1] * g + m[2][2] * b)
  return 0.2126 * sr + 0.7152 * sg + 0.0722 * sb
}

export function cvdContrast(a: string, b: string, type: CvdType): number {
  const x = cvdLuminance(a, type)
  const y = cvdLuminance(b, type)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// ── Normal 2-Ply Tactical AI & Pure Hint Evaluator ───────────────────────────

const MAN_VALUE = 100
const KING_VALUE = 185
const WIN_SCORE = 1_000_000
const NORMAL_DEPTH = 2
const HINT_DEPTH = 3

/**
 * Evaluate board from `me`'s perspective:
 * material + kings + advancement + center control + back-row defense.
 */
export function evaluatePosition(board: Board, me: Color): number {
  let score = 0
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = board[r][c]
      if (!cell) continue
      let v = cell.king ? KING_VALUE : MAN_VALUE
      if (!cell.king) {
        const advance = cell.color === 'r' ? SIZE - 1 - r : r
        v += advance * 3
        // Home back-row guard bonus deters early enemy king promotions.
        const homeRow = cell.color === 'r' ? SIZE - 1 : 0
        if (r === homeRow) v += 8
      }
      // Central columns control the board; edges restrict diagonal mobility.
      if (c >= 2 && c <= 5 && r >= 2 && r <= 5) v += 8
      else if (c >= 1 && c <= 6) v += 3
      score += cell.color === me ? v : -v
    }
  }
  return score
}

function searchTactical(state: GameState, depth: number, alpha: number, beta: number, me: Color): number {
  const r = countPieces(state.board, 'r')
  const b = countPieces(state.board, 'b')
  if (r === 0) return me === 'b' ? WIN_SCORE + depth : -(WIN_SCORE + depth)
  if (b === 0) return me === 'r' ? WIN_SCORE + depth : -(WIN_SCORE + depth)
  const moves = legalMoves(state)
  if (moves.length === 0) {
    return state.turn === me ? -(WIN_SCORE + depth) : WIN_SCORE + depth
  }
  if (depth === 0) return evaluatePosition(state.board, me)

  if (state.turn === me) {
    let value = -Infinity
    for (const m of moves) {
      value = Math.max(value, searchTactical(applyMove(state, m), depth - 1, alpha, beta, me))
      alpha = Math.max(alpha, value)
      if (alpha >= beta) break
    }
    return value
  }
  let value = Infinity
  for (const m of moves) {
    value = Math.min(value, searchTactical(applyMove(state, m), depth - 1, alpha, beta, me))
    beta = Math.min(beta, value)
    if (beta <= alpha) break
  }
  return value
}

function pickBestWithDepth(state: GameState, depth: number, rng: Rng): Move | null {
  const me = state.turn
  const moves = legalMoves(state)
  if (moves.length === 0) return null
  if (moves.length === 1) return moves[0]

  let bestScore = -Infinity
  let best: Move[] = []
  for (const m of moves) {
    // Immediate capture-chain length bonus acts as a gentle tactical tie-breaker.
    const next = applyMove(state, m)
    const v = searchTactical(next, depth - 1, -Infinity, Infinity, me) + m.captures.length * 4
    if (v > bestScore) {
      bestScore = v
      best = [m]
    } else if (v === bestScore) {
      best.push(m)
    }
  }
  const idx = Math.min(best.length - 1, Math.max(0, Math.floor(rng() * best.length)))
  return best[idx]
}

/**
 * Pure 2-ply tactical move selector for `normal` difficulty.
 * Deterministic when given a deterministic `rng`.
 */
export function normalAiMove(state: GameState, rng: Rng): Move | null {
  return pickBestWithDepth(state, NORMAL_DEPTH, rng)
}

/**
 * Unified 3-tier AI dispatcher:
 * - `easy` -> engine.ts `easy`
 * - `normal` -> garden.ts 2-ply tactical minimax
 * - `hard` -> engine.ts `hard` (4-ply minimax)
 */
export function chooseAiMove(state: GameState, difficulty: CheckersDifficulty, rng: Rng): Move | null {
  if (difficulty === 'normal') return normalAiMove(state, rng)
  return aiMove(state, difficulty, rng)
}

export interface HintSuggestion {
  from: Coord
  nextHop: Coord
  finalDest: Coord
  captures: Coord[]
  isPromotion: boolean
  message: string
}

/**
 * Compute the best legal hint move for the side to move (mandatory captures respected automatically).
 * Deterministic default rng (`() => 0`) ensures repeatable suggestions.
 */
export function computeHint(state: GameState, rng: Rng = () => 0): HintSuggestion | null {
  const best = pickBestWithDepth(state, HINT_DEPTH, rng)
  if (!best || best.path.length === 0) return null
  const piece = state.board[best.from[0]]?.[best.from[1]]
  const finalDest = best.path[best.path.length - 1]
  const promoRow = state.turn === 'r' ? 0 : SIZE - 1
  const isPromotion = Boolean(piece && !piece.king && finalDest[0] === promoRow)
  return formatHintSuggestion(best.from, best.path[0], finalDest, best.captures, isPromotion)
}

/** Compute the best continuation hop when the player is locked into a multi-jump chain. */
export function computeChainHint(
  from: Coord,
  remaining: readonly Move[],
  step: number,
  state: GameState,
): HintSuggestion | null {
  const valid = remaining.filter((m) => m.path.length > step)
  if (valid.length === 0) return null
  // Prefer the longest chain (most captures).
  let best = valid[0]
  for (const m of valid) {
    if (m.captures.length > best.captures.length) best = m
  }
  const nextHop = best.path[step]
  const finalDest = best.path[best.path.length - 1]
  const piece = state.board[from[0]]?.[from[1]]
  const promoRow = state.turn === 'r' ? 0 : SIZE - 1
  const isPromotion = Boolean(piece && !piece.king && finalDest[0] === promoRow)
  return formatHintSuggestion(from, nextHop, finalDest, best.captures.slice(step), isPromotion)
}

function formatHintSuggestion(
  from: Coord,
  nextHop: Coord,
  finalDest: Coord,
  captures: Coord[],
  isPromotion: boolean,
): HintSuggestion {
  const fromLabel = formatCoord(from[0], from[1])
  const hopLabel = formatCoord(nextHop[0], nextHop[1])
  let message: string
  if (captures.length > 1) {
    message = `Hint: Jump ${fromLabel} → ${hopLabel} (${captures.length}× chain!)`
  } else if (captures.length === 1) {
    message = isPromotion
      ? `Hint: Jump ${fromLabel} → ${hopLabel} to crown a King!`
      : `Hint: Jump ${fromLabel} → ${hopLabel} (capture!)`
  } else if (isPromotion) {
    message = `Hint: Advance ${fromLabel} → ${hopLabel} to crown a King!`
  } else {
    message = `Hint: Move ${fromLabel} → ${hopLabel}`
  }
  return { from, nextHop, finalDest, captures, isPromotion, message }
}

// ── Undo History Snapshot Helpers ────────────────────────────────────────────

export interface LastMoveInfo {
  from: Coord
  to: Coord
  by: Color
  captures: Coord[]
  promoted: boolean
}

export interface TurnSnapshot {
  state: GameState
  lastMove: LastMoveInfo | null
  playerMoves: number
  playerKingsCrowned: number
}

export function cloneGameState(state: GameState): GameState {
  return {
    turn: state.turn,
    board: state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
  }
}

export function cloneLastMove(lastMove: LastMoveInfo | null): LastMoveInfo | null {
  if (!lastMove) return null
  return {
    from: [lastMove.from[0], lastMove.from[1]],
    to: [lastMove.to[0], lastMove.to[1]],
    by: lastMove.by,
    captures: lastMove.captures.map(([r, c]) => [r, c]),
    promoted: lastMove.promoted,
  }
}

export function pushUndoSnapshot(
  history: readonly TurnSnapshot[],
  snapshot: TurnSnapshot,
  limit: number = MAX_UNDO_HISTORY,
): TurnSnapshot[] {
  const cloned: TurnSnapshot = {
    state: cloneGameState(snapshot.state),
    lastMove: cloneLastMove(snapshot.lastMove),
    playerMoves: snapshot.playerMoves,
    playerKingsCrowned: snapshot.playerKingsCrowned,
  }
  const next = [...history, cloned]
  return next.length > limit ? next.slice(next.length - limit) : next
}

export function popUndoSnapshot(
  history: readonly TurnSnapshot[],
): { snapshot: TurnSnapshot; rest: TurnSnapshot[] } | null {
  if (history.length === 0) return null
  const snapshot = history[history.length - 1]
  return {
    snapshot: {
      state: cloneGameState(snapshot.state),
      lastMove: cloneLastMove(snapshot.lastMove),
      playerMoves: snapshot.playerMoves,
      playerKingsCrowned: snapshot.playerKingsCrowned,
    },
    rest: history.slice(0, -1),
  }
}

// ── Tactical Board Inspection & ARIA Helpers ─────────────────────────────────

/** Keys (`"r,c"`) of all pieces that have a mandatory capture on the current turn. */
export function getForcedCapturePieceKeys(state: GameState): Set<string> {
  const set = new Set<string>()
  if (!hasCapture(state)) return set
  for (const m of legalMoves(state)) {
    if (m.captures.length > 0) set.add(coordKey(m.from[0], m.from[1]))
  }
  return set
}

/** Keys (`"r,c"`) of opponent pieces that will be jumped on `step` for the active candidate moves. */
export function getJumpTargetKeys(candidates: readonly Move[], step: number): Set<string> {
  const set = new Set<string>()
  for (const m of candidates) {
    const cap = m.captures[step]
    if (cap) set.add(coordKey(cap[0], cap[1]))
  }
  return set
}

/** Captured piece counts derived from the standard 12-per-side opening. */
export function getCapturedCounts(board: Board): { capturedByPlayer: number; capturedByCpu: number } {
  return {
    capturedByPlayer: Math.max(0, 12 - countPieces(board, 'b')),
    capturedByCpu: Math.max(0, 12 - countPieces(board, 'r')),
  }
}

/**
 * Concise end-of-game reason distinguishing elimination from blocked/trapped wins & losses.
 */
export function formatEndReason(params: {
  won: boolean
  enemyPiecesLeft: number
  playerPiecesLeft: number
}): string {
  const { won, enemyPiecesLeft, playerPiecesLeft } = params
  if (won) {
    return enemyPiecesLeft > 0
      ? 'Opponent blocked — no legal moves left'
      : 'All enemy pieces defeated'
  }
  return playerPiecesLeft > 0
    ? 'No legal moves left'
    : 'All your pieces were captured'
}

/**
 * Accurate end-of-game status banner copy:
 * Only says "All enemy pieces defeated" when `enemyPiecesLeft === 0`;
 * reports "Opponent blocked — no legal moves left" for trapped-piece victories.
 */
export function formatEndBannerText(params: {
  won: boolean
  viewingBoard: boolean
  enemyPiecesLeft: number
  playerPiecesLeft: number
}): string {
  const { won, viewingBoard, enemyPiecesLeft, playerPiecesLeft } = params
  if (viewingBoard) {
    return won ? 'Victory! Reviewing final board' : 'Computer wins · Reviewing final board'
  }
  if (won) {
    return enemyPiecesLeft > 0
      ? 'You win! Opponent blocked — no legal moves left'
      : 'You win! All enemy pieces defeated'
  }
  return playerPiecesLeft > 0
    ? 'Computer wins — no legal moves left'
    : 'Computer wins — try another round'
}

/** Keyboard grid navigation within 0..7 bounds. */
export function stepCoord(pos: Coord, key: string): Coord | null {
  const [r, c] = pos
  if (key === 'ArrowUp') return [Math.max(0, r - 1), c]
  if (key === 'ArrowDown') return [Math.min(SIZE - 1, r + 1), c]
  if (key === 'ArrowLeft') return [r, Math.max(0, c - 1)]
  if (key === 'ArrowRight') return [r, Math.min(SIZE - 1, c + 1)]
  if (key === 'Home') return [r, 0]
  if (key === 'End') return [r, SIZE - 1]
  return null
}

/**
 * Accurate WAI-ARIA gridcell label:
 * Never says "move here" on a friendly piece!
 * Examples: "A3, your piece", "B4, valid move", "C5, capture move", "D6, computer king, jump target".
 */
export function buildSquareAriaLabel(params: {
  r: number
  c: number
  cell: Board[number][number]
  isSelected: boolean
  isDest: boolean
  isCaptureDest: boolean
  isForcedPiece: boolean
  isJumpTarget: boolean
}): string {
  const { r, c, cell, isSelected, isDest, isCaptureDest, isForcedPiece, isJumpTarget } = params
  const coord = formatCoord(r, c)
  if (!isDark(r, c)) return `${coord}, light square`
  if (cell) {
    const owner = cell.color === 'r' ? 'your' : 'computer'
    const kind = cell.king ? 'king' : 'piece'
    const tags: string[] = []
    if (isSelected) tags.push('selected')
    if (isForcedPiece) tags.push('jump required')
    if (isJumpTarget) tags.push('jump target')
    return tags.length > 0 ? `${coord}, ${owner} ${kind}, ${tags.join(', ')}` : `${coord}, ${owner} ${kind}`
  }
  if (isDest) return `${coord}, ${isCaptureDest ? 'capture move' : 'valid move'}`
  return `${coord}, empty square`
}
