/**
 * Dots and Boxes — Garden Notebook Paper Board Theme, Pure Rules Helpers & Min-Chain AI.
 *
 * Single source of truth for:
 * - Warm cream notebook parchment palette with dual-encoded P1 (Forest Teal) vs P2 (Terracotta Coral)
 * - WCAG 2.1 luminance/contrast & Machado 2009 CVD (Protanopia/Deuteranopia/Tritanopia) math
 * - 3×3 / 4×4 / 5×5 board presets, 2P Pass & Play / vs CPU modes, and 3-tier AI (Easy/Normal/Hard)
 * - Hard AI with exact min-chain sacrifice + double-cross chain-control endgame strategy
 * - Pure per-edge ownership, box chain tracking, and Undo history stack
 * - Spatial 2D keyboard edge navigation & timing/anti-misclick guard constants
 */

import {
  adjacentBoxes,
  boxEdges,
  boxSides,
  drawEdge,
  edgeKey,
  isDrawn,
  isLegal,
  isOver,
  legalEdges,
  newGame,
  totalBoxes,
  type Edge,
  type GameState,
  type Player,
  type Rng,
} from './engine'

// ── Timing & anti-misclick constants ─────────────────────────────────────────

/** Overlay pointer-events shield duration right after game over (ms). */
export const OVERLAY_SHIELD_MS = 400

/** Compat-click suppression window after pointer interaction (ms). */
export const POINTER_COMPAT_CLICK_MS = 500

/** Delay before CPU plays its first edge after the player passes turn (ms). */
export const CPU_FIRST_DELAY_MS = 380

/** Sequential beat between consecutive CPU captures in a chain (ms, 220–280ms). */
export const CPU_CHAIN_DELAY_MS = 250

/** Reduced-motion CPU beat (ms). */
export const CPU_DELAY_REDUCED_MS = 160

/** Duration for transient combo/capture banner callout (ms). */
export const COMBO_FLASH_MS = 2000

/** Duration for transient on-board "+N" box capture pop (ms). */
export const CAPTURE_POP_MS = 900

/** Reduced-motion duration for static on-board "+N" capture badge (ms). */
export const CAPTURE_POP_REDUCED_MS = 650

/** Concise 1-line core rule shown above the board and in the desktop strategy card. */
export const CORE_RULE_HINT = 'Close a box for an extra turn'

// ── Board sizes, modes & difficulties ────────────────────────────────────────

export type BoardSizeId = '3x3' | '4x4' | '5x5'
export type GameMode = 'cpu' | '2p'
export type GardenDifficulty = 'easy' | 'normal' | 'hard'

export interface BoardSizeConfig {
  id: BoardSizeId
  label: string
  shortLabel: string
  dots: number
  boxes: number
}

export const BOARD_SIZES: readonly BoardSizeConfig[] = [
  { id: '3x3', label: '3×3 Quick', shortLabel: '3×3', dots: 4, boxes: 9 },
  { id: '4x4', label: '4×4 Classic', shortLabel: '4×4', dots: 5, boxes: 16 },
  { id: '5x5', label: '5×5 Marathon', shortLabel: '5×5', dots: 6, boxes: 25 },
]

export const BOARD_SIZE_MAP: Record<BoardSizeId, BoardSizeConfig> = {
  '3x3': BOARD_SIZES[0],
  '4x4': BOARD_SIZES[1],
  '5x5': BOARD_SIZES[2],
}

export const DEFAULT_BOARD_SIZE: BoardSizeId = '4x4'
export const DEFAULT_DIFFICULTY: GardenDifficulty = 'normal'
export const DEFAULT_MODE: GameMode = 'cpu'

export const GARDEN_DIFFICULTIES: readonly GardenDifficulty[] = ['easy', 'normal', 'hard']

export interface DifficultyConfig {
  id: GardenDifficulty
  label: string
  summary: string
  description: string
  nextTier: GardenDifficulty | null
}

export const DIFFICULTY_CONFIGS: Record<GardenDifficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    summary: 'Casual',
    description: 'Easy AI plays loosely and occasionally misses free boxes.',
    nextTier: 'normal',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    summary: 'Tactical',
    description: 'Normal AI captures free boxes and avoids giving away 3-sided boxes.',
    nextTier: 'hard',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    summary: 'Min-Chain',
    description: 'Hard AI uses minimum-chain sacrifice and double-cross endgame control.',
    nextTier: null,
  },
}

// ── Garden Notebook Paper Palette (0 hardcoded hex/rgba in TSX) ──────────────

/**
 * Every text pair is verified >= 4.5:1 (normal + Machado P/D/T CVD) and every non-text
 * UI/guide/edge/box/dot/focus pair — including P1 vs P2 line direct separation — is
 * verified >= 3.0:1 across Normal, Protanopia, Deuteranopia, and Tritanopia in garden.test.ts.
 */
export const DOTS_COLORS = {
  /** Garden paper page & warm notebook card frame */
  gardenPaper: '#fffaf0',
  frameBg: '#f3e5c8',
  frameBorder: '#4a2e16',
  frameShadow: '#3a2410',
  boardBg: '#fffcf5',
  boardRule: '#e6d7b8',
  panelBg: '#fff8eb',
  panelBorder: '#5b3a1e',

  /** Espresso ink & peg dots */
  inkDeep: '#3a2410',
  ink: '#4d3017',
  inkSoft: '#5c3c1e',
  dotPeg: '#3a2410',
  dotRing: '#fffcf5',

  /** Undrawn guide dashed line (>= 3.0:1 normal & all 3 CVDs) & hover preview */
  guideEdge: '#766149',
  guideEdgeHoverP1: '#0a5c5e',
  guideEdgeHoverP2: '#b53a1e',

  /** Player 1 (You / P1): Deep Forest Teal + Soft Mint box fill + Leaf/Diamond emblem */
  p1Line: '#042e33',
  p1BoxBg: '#e2f5f2',
  p1BoxBorder: '#0a5c5e',
  p1BoxInk: '#063d40',

  /** Player 2 (CPU / P2): Vibrant Terracotta Coral + Soft Blush box fill + Star emblem */
  p2Line: '#dd6132',
  p2LineStripe: '#560d02',
  p2BoxBg: '#ffefe6',
  p2BoxBorder: '#b5331a',
  p2BoxInk: '#7a1c0d',

  /** Last-move indicator & dual-contrast focus halo */
  lastMoveRing: '#b46509',
  lastMoveBadgeBg: '#4a2e16',
  lastMoveBadgeInk: '#fffcf5',
  focusOuter: '#241409',
  focusInner: '#c4760a',
  focusRing: '#b3431f',

  /** HUD pills & segmented selectors */
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',
  segmentTrackBg: '#e8d7b3',
  segmentBorder: '#5b3a1e',
  segmentActiveBg: '#0a5c5e',
  segmentActiveInk: '#fffdf7',
  segmentInactiveBg: '#fffdf7',
  segmentInactiveInk: '#3a2410',

  /** Action buttons */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  tealBtnBg: '#0a5c5e',
  tealBtnInk: '#fffdf7',
  tealBtnShadow: '#042e33',
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnDisabledBg: '#efe6d4',
  btnDisabledBorder: '#6e5640',
  btnDisabledInk: '#4d3826',

  /** Turn & combo status banners */
  turnP1Bg: '#d7f0ec',
  turnP1Border: '#0a5c5e',
  turnP1Ink: '#053a3d',
  turnP2Bg: '#fde5da',
  turnP2Border: '#b3431f',
  turnP2Ink: '#731e0b',
  turnNeutralBg: '#f6ebd5',
  turnNeutralBorder: '#5b3a1e',
  turnNeutralInk: '#3a2410',
  comboBg: '#0a5c5e',
  comboInk: '#fffdf7',
  comboCpuBg: '#a32818',
  comboCpuInk: '#fffdf7',

  /** Confirm dialog & end-game overlay stat cards */
  confirmScrim: 'rgba(36, 22, 11, 0.74)',
  confirmBg: '#fff8ea',
  confirmBorder: '#4a2e16',
  confirmInk: '#3a2410',
  overlayBackdrop: 'rgba(36, 22, 11, 0.84)',
  overlayStatBg: '#fffdf7',
  overlayStatBorder: '#5b3a1e',
} as const

// ── WCAG 2.1 & Machado 2009 CVD contrast math ────────────────────────────────

export type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia'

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

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const n = parseInt(clean, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c))
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
}

function rgbLuminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

export function luminance(hex: string): number {
  return rgbLuminance(parseHexRgb(hex))
}

export function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export function simulateCvdRgb(hex: string, cvd: CvdType): [number, number, number] {
  const [r, g, b] = parseHexRgb(hex).map(srgbToLinear) as [number, number, number]
  const m = MACHADO_MATRICES[cvd]
  return [
    linearToSrgb(m[0][0] * r + m[0][1] * g + m[0][2] * b),
    linearToSrgb(m[1][0] * r + m[1][1] * g + m[1][2] * b),
    linearToSrgb(m[2][0] * r + m[2][1] * g + m[2][2] * b),
  ]
}

export function cvdContrast(a: string, b: string, cvd: CvdType): number {
  const la = rgbLuminance(simulateCvdRgb(a, cvd))
  const lb = rgbLuminance(simulateCvdRgb(b, cvd))
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

// ── Session State & Undo History (Pure) ──────────────────────────────────────

export interface GardenSession {
  state: GameState
  /** Owner of each drawn edge, keyed by `edgeKey(e)` (e.g. "h0-1"). */
  edgeOwners: Record<string, Player>
  lastEdge: Edge | null
  lastActor: Player | null
  /** Boxes claimed on the immediately preceding edge draw. */
  lastCapturedBoxes: ReadonlyArray<readonly [number, number]>
  /** Consecutive boxes claimed in the active uninterrupted turn. */
  currentChain: number
  /** Highest single-turn box chain achieved by [P0, P1]. */
  bestChain: readonly [number, number]
  /** Total edges drawn so far. */
  moveCount: number
}

export function createGardenSession(sizeId: BoardSizeId = DEFAULT_BOARD_SIZE): GardenSession {
  const dots = BOARD_SIZE_MAP[sizeId].dots
  return {
    state: newGame(dots),
    edgeOwners: {},
    lastEdge: null,
    lastActor: null,
    lastCapturedBoxes: [],
    currentChain: 0,
    bestChain: [0, 0],
    moveCount: 0,
  }
}

export function applyGardenMove(session: GardenSession, edge: Edge): GardenSession {
  if (!isLegal(session.state, edge)) return session
  const actor = session.state.current
  const nextState = drawEdge(session.state, edge)
  if (nextState === session.state) return session

  const captured: Array<[number, number]> = []
  for (const [br, bc] of adjacentBoxes(nextState, edge)) {
    if (session.state.owner[br][bc] === null && nextState.owner[br][bc] === actor) {
      captured.push([br, bc])
    }
  }

  const sameActorContinuing = session.lastActor === actor && session.currentChain > 0
  const nextChain = captured.length > 0 ? (sameActorContinuing ? session.currentChain + captured.length : captured.length) : 0
  const nextBest: [number, number] = [session.bestChain[0], session.bestChain[1]]
  if (nextChain > nextBest[actor]) nextBest[actor] = nextChain

  return {
    state: nextState,
    edgeOwners: { ...session.edgeOwners, [edgeKey(edge)]: actor },
    lastEdge: edge,
    lastActor: actor,
    lastCapturedBoxes: captured,
    currentChain: nextChain,
    bestChain: nextBest,
    moveCount: session.moveCount + 1,
  }
}

export function pushHistory(stack: readonly GardenSession[], snapshot: GardenSession): GardenSession[] {
  return [...stack, snapshot]
}

/**
 * Pop undo target cleanly:
 * - In `2p` mode: step back 1 move.
 * - In `cpu` mode: rewind back to the most recent snapshot where it was Player 0's turn,
 *   so undoing after a CPU chain restores the human player's previous decision point.
 */
export function popUndoTarget(
  stack: readonly GardenSession[],
  mode: GameMode,
): { target: GardenSession; remaining: GardenSession[] } | null {
  if (stack.length === 0) return null
  if (mode === '2p') {
    const target = stack[stack.length - 1]
    return { target, remaining: stack.slice(0, -1) }
  }
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].state.current === 0) {
      return { target: stack[i], remaining: stack.slice(0, i) }
    }
  }
  return null
}

// ── Chain Analysis & 3-Tier AI (Easy / Normal / Min-Chain Hard) ──────────────

function pick<T>(items: readonly T[], rng: Rng): T {
  const idx = Math.floor(rng() * items.length)
  return items[Math.max(0, Math.min(items.length - 1, idx))]
}

/** Number of boxes (0, 1, or 2) that `edge` immediately completes. */
export function countEdgeClosures(state: GameState, edge: Edge): number {
  let n = 0
  for (const [br, bc] of adjacentBoxes(state, edge)) {
    if (state.owner[br][bc] === null && boxSides(state, br, bc) === 3) n++
  }
  return n
}

/** True if drawing `edge` gives an adjacent unclaimed box its 3rd side (free box for opponent). */
export function edgeGivesAwayBox(state: GameState, edge: Edge): boolean {
  for (const [br, bc] of adjacentBoxes(state, edge)) {
    if (state.owner[br][bc] === null && boxSides(state, br, bc) === 2) return true
  }
  return false
}

/**
 * Greedily capture all currently available 3-sided boxes (and any chain boxes they expose),
 * returning how many boxes were captured and the resulting state.
 */
export function simulateGreedyCaptures(state: GameState): { captured: number; nextState: GameState } {
  let cur = state
  let captured = 0
  let guard = totalBoxes(state.dots) + 4
  while (!isOver(cur) && guard-- > 0) {
    const edges = legalEdges(cur)
    let best: Edge | null = null
    let bestCount = 0
    for (const e of edges) {
      const c = countEdgeClosures(cur, e)
      if (c > bestCount) {
        bestCount = c
        best = e
        if (c === 2) break
      }
    }
    if (!best || bestCount === 0) break
    const before = cur.scores[0] + cur.scores[1]
    cur = drawEdge(cur, best)
    captured += cur.scores[0] + cur.scores[1] - before
  }
  return { captured, nextState: cur }
}

/**
 * Given a non-capturing edge `edge`, compute how many boxes the opponent can immediately
 * sweep in a forced chain if we draw `edge`.
 */
export function sacrificeChainLength(state: GameState, edge: Edge): number {
  const afterSacrifice = drawEdge(state, edge)
  if (afterSacrifice === state) return Infinity
  return simulateGreedyCaptures(afterSacrifice).captured
}

/** Minimum chain length any legal sacrifice opens in a state with no safe moves & no captures. */
function minSacrificeLength(state: GameState): number {
  const edges = legalEdges(state)
  if (edges.length === 0) return 0
  let best = Infinity
  for (const e of edges) {
    const len = sacrificeChainLength(state, e)
    if (len < best) best = len
    if (best <= 1) break
  }
  return best === Infinity ? 0 : best
}

/**
 * Score a safe move: prefer moves that avoid building 2-sided boxes (which form long
 * endgame chains) and keep 0-sided / 1-sided flexibility. Lower penalty = better.
 */
function safeMovePenalty(state: GameState, edge: Edge): number {
  let penalty = 0
  for (const [br, bc] of adjacentBoxes(state, edge)) {
    const sides = boxSides(state, br, bc)
    // Bringing a box from 1 side to 2 sides creates a chain link — penalize mildly.
    if (sides === 1) penalty += 2
    else if (sides === 0) penalty += 0
  }
  return penalty
}

/**
 * Choose the optimal Hard AI move using:
 * 1. When safe moves remain: capture all free boxes greedily, else play the best safe edge.
 * 2. When NO safe moves remain and boxes are open to capture:
 *    evaluate double-cross (hard-hearted handout): if leaving 2 boxes forces the opponent to
 *    open a bigger chain (>= 3 boxes), hand over the 2 boxes to keep endgame chain control!
 * 3. When forced to open a chain (no captures, no safe moves):
 *    choose the edge that surrenders the MINIMUM chain length.
 */
export function hardAiMove(state: GameState, rng: Rng): Edge | null {
  const edges = legalEdges(state)
  if (edges.length === 0) return null

  const capturing = edges.filter((e) => countEdgeClosures(state, e) > 0)
  const safe = edges.filter((e) => countEdgeClosures(state, e) === 0 && !edgeGivesAwayBox(state, e))

  // Phase 1: Safe moves still exist -> capture greedily, then play cleanest safe move.
  if (safe.length > 0) {
    if (capturing.length > 0) {
      const doubles = capturing.filter((e) => countEdgeClosures(state, e) === 2)
      return pick(doubles.length > 0 ? doubles : capturing, rng)
    }
    let bestPenalty = Infinity
    let bestSafe: Edge[] = []
    for (const e of safe) {
      const p = safeMovePenalty(state, e)
      if (p < bestPenalty) {
        bestPenalty = p
        bestSafe = [e]
      } else if (p === bestPenalty) {
        bestSafe.push(e)
      }
    }
    return pick(bestSafe, rng)
  }

  // Phase 2: All remaining edges belong to chains/loops.
  if (capturing.length > 0) {
    const fullSweep = simulateGreedyCaptures(state)
    if (isOver(fullSweep.nextState)) {
      const doubles = capturing.filter((e) => countEdgeClosures(state, e) === 2)
      return pick(doubles.length > 0 ? doubles : capturing, rng)
    }

    const forcedNextGive = minSacrificeLength(fullSweep.nextState)

    // Double-cross check: if 2 boxes remain in the open chain and taking them would force
    // us to surrender a chain of >= 3 boxes, draw a non-capturing edge that hands over
    // exactly 2 boxes so the opponent is forced to open the big chain for us!
    if (fullSweep.captured === 2 && forcedNextGive >= 3) {
      const nonCapturing = edges.filter((e) => countEdgeClosures(state, e) === 0)
      const doubleCrossCandidates: Edge[] = []
      for (const e of nonCapturing) {
        const afterHandout = drawEdge(state, e)
        if (afterHandout === state) continue
        const oppSweep = simulateGreedyCaptures(afterHandout)
        if (oppSweep.captured === 2 && !isOver(oppSweep.nextState)) {
          const oppForced = minSacrificeLength(oppSweep.nextState)
          if (oppForced >= 3) {
            doubleCrossCandidates.push(e)
          }
        }
      }
      if (doubleCrossCandidates.length > 0) {
        return pick(doubleCrossCandidates, rng)
      }
    }

    // If open chain has > 2 boxes and we'll want to double-cross at 2, eat 1 box at a time
    // while keeping >= 2 boxes left in the open chain.
    if (fullSweep.captured > 2 && forcedNextGive >= 3) {
      const singles = capturing.filter((e) => countEdgeClosures(state, e) === 1)
      const safeSteps = singles.filter((e) => {
        const afterOne = drawEdge(state, e)
        return simulateGreedyCaptures(afterOne).captured >= 2
      })
      if (safeSteps.length > 0) return pick(safeSteps, rng)
    }

    const doubles = capturing.filter((e) => countEdgeClosures(state, e) === 2)
    return pick(doubles.length > 0 ? doubles : capturing, rng)
  }

  // Phase 3: No captures, no safe moves -> sacrifice the MINIMUM chain!
  let minLen = Infinity
  let bestSacrifices: Edge[] = []
  for (const e of edges) {
    const len = sacrificeChainLength(state, e)
    if (len < minLen) {
      minLen = len
      bestSacrifices = [e]
    } else if (len === minLen) {
      bestSacrifices.push(e)
    }
  }
  return pick(bestSacrifices, rng)
}

/**
 * Unified 3-tier AI entry point for Garden Dots and Boxes.
 * - `easy`: friendly casual opponent (takes ~60% of free boxes, avoids ~55% of giveaways).
 * - `normal`: solid tactical play (always captures, always prefers safe moves, avoids worst chain).
 * - `hard`: exact min-chain sacrifice + double-cross endgame master.
 */
export function gardenAiMove(state: GameState, difficulty: GardenDifficulty, rng: Rng): Edge | null {
  const edges = legalEdges(state)
  if (edges.length === 0) return null

  if (difficulty === 'hard') return hardAiMove(state, rng)

  const capturing = edges.filter((e) => countEdgeClosures(state, e) > 0)
  const safe = edges.filter((e) => countEdgeClosures(state, e) === 0 && !edgeGivesAwayBox(state, e))

  if (difficulty === 'easy') {
    if (capturing.length > 0 && rng() < 0.6) return pick(capturing, rng)
    if (safe.length > 0 && rng() < 0.55) return pick(safe, rng)
    return pick(edges, rng)
  }

  // Normal: always capture, always play safe if available; when sacrificing, avoid the worst giant chain.
  if (capturing.length > 0) {
    const doubles = capturing.filter((e) => countEdgeClosures(state, e) === 2)
    return pick(doubles.length > 0 ? doubles : capturing, rng)
  }
  if (safe.length > 0) return pick(safe, rng)

  // Score sacrifices and pick from the better half so Normal feels smart yet beatable by Hard strategy.
  const scored = edges.map((e) => ({ edge: e, len: sacrificeChainLength(state, e) }))
  scored.sort((a, b) => a.len - b.len)
  const cutoff = Math.max(1, Math.ceil(scored.length / 2))
  return pick(scored.slice(0, cutoff), rng).edge
}

// ── Spatial 2D Keyboard Navigation across Horizontal & Vertical Edges ────────

export function stepEdge(dots: number, cur: Edge, key: string): Edge | null {
  const maxBox = dots - 2
  const maxDot = dots - 1

  if (cur.type === 'h') {
    switch (key) {
      case 'ArrowLeft':
        if (cur.c > 0) return { type: 'h', r: cur.r, c: cur.c - 1 }
        return { type: 'v', r: Math.min(cur.r, maxBox), c: 0 }
      case 'ArrowRight':
        if (cur.c < maxBox) return { type: 'h', r: cur.r, c: cur.c + 1 }
        return { type: 'v', r: Math.min(cur.r, maxBox), c: maxDot }
      case 'ArrowDown':
        if (cur.r < maxDot) return { type: 'v', r: cur.r, c: cur.c }
        return cur
      case 'ArrowUp':
        if (cur.r > 0) return { type: 'v', r: cur.r - 1, c: cur.c }
        return cur
      case 'Home':
        return { type: 'h', r: cur.r, c: 0 }
      case 'End':
        return { type: 'h', r: cur.r, c: maxBox }
      default:
        return null
    }
  }

  // cur.type === 'v'
  switch (key) {
    case 'ArrowLeft':
      return cur.c > 0 ? { type: 'v', r: cur.r, c: cur.c - 1 } : cur
    case 'ArrowRight':
      return cur.c < maxDot ? { type: 'v', r: cur.r, c: cur.c + 1 } : cur
    case 'ArrowDown':
      return { type: 'h', r: cur.r + 1, c: Math.min(cur.c, maxBox) }
    case 'ArrowUp':
      return { type: 'h', r: cur.r, c: Math.min(cur.c, maxBox) }
    case 'Home':
      return { type: 'v', r: cur.r, c: 0 }
    case 'End':
      return { type: 'v', r: cur.r, c: maxDot }
    default:
      return null
  }
}

/** Accessible edge label describing orientation, 1-indexed position, and current state. */
export function formatEdgeAriaLabel(
  edge: Edge,
  state: GameState,
  edgeOwners: Record<string, Player>,
  mode: GameMode,
): string {
  const dir = edge.type === 'h' ? 'Horizontal' : 'Vertical'
  const base = `${dir} edge row ${edge.r + 1} col ${edge.c + 1}`
  if (!isDrawn(state, edge)) return `${base}, available`
  const owner = edgeOwners[edgeKey(edge)]
  if (owner === 0) return `${base}, drawn by ${mode === '2p' ? 'Player 1' : 'you'}`
  if (owner === 1) return `${base}, drawn by ${mode === '2p' ? 'Player 2' : 'CPU'}`
  return `${base}, drawn`
}

/** Helper to count how many edges remain undrawn. */
export function remainingEdgeCount(state: GameState): number {
  let count = 0
  for (let r = 0; r < state.h.length; r++) {
    for (let c = 0; c < state.h[r].length; c++) {
      if (!state.h[r][c]) count++
    }
  }
  for (let r = 0; r < state.v.length; r++) {
    for (let c = 0; c < state.v[r].length; c++) {
      if (!state.v[r][c]) count++
    }
  }
  return count
}

/** Check whether a box currently has 3 drawn sides (one edge away from capture). */
export function isBoxThreatened(state: GameState, br: number, bc: number): boolean {
  return state.owner[br][bc] === null && boxSides(state, br, bc) === 3
}

/** Format the final top status banner summary once the match ends (never leaves Extra turn! behind). */
export function formatGameOverSummary(
  winPlayer: Player | null,
  scores: readonly [number, number],
  mode: GameMode,
): string {
  const [p1, p2] = scores
  if (winPlayer === 0) {
    return mode === '2p' ? `Player 1 wins! ${p1}–${p2}` : `You win! ${p1}–${p2}`
  }
  if (winPlayer === 1) {
    return mode === '2p' ? `Player 2 wins! ${p1}–${p2}` : `CPU wins · ${p1}–${p2}`
  }
  return `Draw · ${p1}–${p2}`
}

/**
 * Compute normalized (0..100%) center inside the square playfield for 1 or 2 boxes
 * captured on a single move, used to place the on-board "+N" capture feedback badge.
 */
export function computeCaptureCenterPct(
  boxes: ReadonlyArray<readonly [number, number]>,
  boxesPerSide: number,
): { xPct: number; yPct: number } | null {
  if (boxes.length === 0 || boxesPerSide <= 0) return null
  let sumX = 0
  let sumY = 0
  for (const [br, bc] of boxes) {
    sumX += ((bc + 0.5) / boxesPerSide) * 100
    sumY += ((br + 0.5) / boxesPerSide) * 100
  }
  return {
    xPct: sumX / boxes.length,
    yPct: sumY / boxes.length,
  }
}

/** List all edges of a given box (re-exported convenience for UI/tests). */
export { boxEdges, edgeKey }
