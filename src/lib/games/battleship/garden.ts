/**
 * Sea Battle (Battleship) — Nautical Paper Chart (Garden) Theme & Pure Helpers.
 *
 * Single source of truth for:
 * - Warm parchment / harbor-slate ocean / espresso ink / terracotta & sage CTA palette
 * - WCAG 2.1 relative luminance & contrast ratio verification helpers
 * - Connected hull geometry (bow / mid / stern) so adjacent ships never visually merge
 * - A-J (columns) / 1-10 (rows) naval coordinates & keyboard navigation
 * - Battle statistics (shots, hits, misses, accuracy %, sunk/alive counts)
 * - Fleet dock & battle roster status trackers
 * - Placement preview & ship relocation helpers
 * - Timing & anti-misclick guard constants
 */

import {
  canPlace,
  cellsOf,
  FLEET,
  inBounds,
  isSunk,
  placementCells,
  SIZE,
  type Board,
  type Coord,
  type Difficulty,
  type Orientation,
  type Ship,
  type ShipDef,
  type ShipId,
} from './engine'

/** Overlay pointer-events shield duration right after game over (ms). */
export const OVERLAY_SHIELD_MS = 400

/** Compat-click suppression window after pointer interaction (ms). */
export const POINTER_COMPAT_CLICK_MS = 500

/** CPU firing delay in normal vs reduced-motion mode (ms). */
export const CPU_DELAY_MS = 620
export const CPU_DELAY_REDUCED_MS = 220

/** Sunk/event status banner highlight duration (ms). */
export const FLASH_DURATION_MS = 2200

/** Naval coordinate labels: Columns A-J (left-to-right), Rows 1-10 (top-to-bottom). */
export const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const
export const ROW_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const

export function coordKey(r: number, c: number): string {
  return `${r},${c}`
}

/** Format grid coordinate (row, col) as naval coordinate (e.g. (0,0) -> "A1", (2,4) -> "E3"). */
export function formatCoord(r: number, c: number): string {
  const col = COL_LABELS[c] ?? '?'
  const row = ROW_LABELS[r] ?? '?'
  return `${col}${row}`
}

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard']

export interface DifficultyConfig {
  id: Difficulty
  label: string
  aiSummary: string
  shortSummary: string
  description: string
  mobileHint: string
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    aiSummary: 'Random',
    shortSummary: 'Random',
    description: 'Easy AI fires at random unfired squares.',
    mobileHint: 'Easy · Random — fires at random unfired squares.',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    aiSummary: 'Hunt & Target',
    shortSummary: 'Hunt',
    description: 'Normal AI hunts in a checkerboard pattern, then follows hits.',
    mobileHint: 'Normal · Hunt & Target — sweeps grid, then tracks hits.',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    aiSummary: 'Probability Grid',
    shortSummary: 'Prob. Grid',
    description: 'Hard AI scores every remaining ship placement to pick the densest square.',
    mobileHint: 'Hard · Probability Grid — targets highest-density squares.',
  },
}

/**
 * Nautical Paper Chart palette.
 * Every text pair is verified >= 4.5:1 (AA) and every non-text UI/grid/hull/marker/focus pair
 * is verified >= 3.0:1 (WCAG 1.4.11) in garden.test.ts.
 * GameBattleship.tsx imports all colors exclusively from this object (0 hardcoded hex/rgba in TSX).
 */
export const BATTLESHIP_COLORS = {
  /** Outer nautical chart card frame & parchment panels */
  chartFrameBg: '#f3e5c8',
  chartFrameBorder: '#4a2e16',
  chartShadow: '#3a2410',
  chartTextureLine: '#e2cea7',
  panelBg: '#fff8eb',
  panelBorder: '#5b3a1e',
  coordInk: '#4a2e16',

  /** Deep harbor-slate ocean & crisp chart grid lines (>= 3.0:1 against every cell state) */
  seaGridLine: '#8cb3c7',
  seaOuterBorder: '#3a2410',
  seaUnfiredBg: '#16384c',
  seaChartAccent: '#214d66',
  seaHoverBg: '#1f4f6b',
  seaMissBg: '#0f2736',
  seaHitBg: '#2b1b1c',
  seaSunkBg: '#2e1414',

  /** Connected ship hulls (warm oak-brass on harbor water, espresso keel & deck detail ink) */
  shipHullFill: '#dbb878',
  shipHullDeck: '#f5e4be',
  shipHullBorder: '#3a2410',
  shipDetailInk: '#3a2410',
  shipDeckAccent: '#4a2e16',
  shipDeckStripe: '#fff5de',

  /** Revealed surviving enemy ships at game over (distinct brass outline) */
  revealHullFill: '#c9a66b',
  revealHullBorder: '#fffaf0',

  /** Colorblind-safe battle markers (double-encoded shape + color) */
  missRingInk: '#f4efe6',
  hitBurstBg: '#e85d2a',
  hitBurstInk: '#fffaf0',
  hitOnShipBg: '#8f1f14',
  hitOnShipInk: '#fffaf0',
  sunkHullFill: '#8f241c',
  sunkHullBorder: '#ffc2a8',
  sunkCrossInk: '#fffaf0',
  miniSunkFill: '#ff7a66',
  lastShotRing: '#7be3f6',
  lastShotOuter: '#142634',

  /** Placement preview (valid sage vs invalid collision coral) */
  previewOkFill: '#7ec472',
  previewOkBorder: '#163d1e',
  previewBadFill: '#ff8a7a',
  previewBadBorder: '#52100a',
  previewBadInk: '#3d0a06',

  /** Garden ink & HUD pills */
  inkDeep: '#3a2410',
  ink: '#4d3017',
  inkSoft: '#5c3c1e',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',

  /** Difficulty & View-toggle segmented controls */
  segmentTrackBg: '#e8d7b3',
  segmentBorder: '#5b3a1e',
  segmentActiveBg: '#b3431f',
  segmentActiveInk: '#fffdf7',
  segmentInactiveBg: '#fffdf7',
  segmentInactiveInk: '#3a2410',

  /** Action buttons (Primary terracotta / Secondary cream / Active sage / Disabled high-contrast) */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  sageBtnBg: '#1f6a3b',
  sageBtnInk: '#fffdf7',
  sageBtnShadow: '#124023',
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnDisabledBg: '#efe6d4',
  btnDisabledBorder: '#6e5640',
  btnDisabledInk: '#4d3826',

  /** Turn indicators & event flash badges (all >= 7.0:1 WCAG AAA text contrast) */
  turnPlayerBg: '#dff0da',
  turnPlayerBorder: '#1f6a3b',
  turnPlayerInk: '#144726',
  turnCpuBg: '#fde8dc',
  turnCpuBorder: '#b3431f',
  turnCpuInk: '#6b220a',
  turnNeutralBg: '#f6ebd5',
  turnNeutralBorder: '#5b3a1e',
  turnNeutralInk: '#3a2410',
  flashGoodBg: '#16572f',
  flashGoodInk: '#fffdf7',
  flashBadBg: '#941b14',
  flashBadInk: '#fffdf7',

  /** Fleet roster pills (afloat / active / sunk) */
  rosterCardBg: '#fffdf7',
  rosterCardBorder: '#5b3a1e',
  rosterActiveBg: '#fde8be',
  rosterActiveBorder: '#b3431f',
  rosterSunkBg: '#f4dfda',
  rosterSunkBorder: '#8f241c',
  rosterSunkInk: '#731811',
  rosterPipPlaced: '#1f6a3b',
  rosterPipEmpty: '#876d4b',
  rosterPipSunk: '#8f241c',

  /** Confirm dialog, GameOverlay scrim, and high-contrast dual focus rings */
  confirmScrim: 'rgba(36, 22, 11, 0.74)',
  confirmBg: '#fff8ea',
  confirmBorder: '#4a2e16',
  confirmInk: '#3a2410',
  overlayBackdrop: 'rgba(36, 22, 11, 0.84)',
  overlayStatBg: '#fffdf7',
  overlayStatBorder: '#5b3a1e',
  overlayGoalInk: '#7c3b0c',
  starBadgeBg: '#fdf2d6',
  starBadgeBorder: '#7c4a14',
  starFilled: '#9a5200',
  starEmptyStroke: '#6e5640',
  focusRing: '#b3431f',
  seaFocusRing: '#ffd966',
  seaFocusOuter: '#241409',
} as const

// ── WCAG 2.1 contrast helpers ────────────────────────────────────────────────

export function luminance(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const n = parseInt(clean, 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// ── Connected hull segment geometry ──────────────────────────────────────────

export type HullPart = 'bow' | 'mid' | 'stern' | 'single'

export interface HullCellInfo {
  ship: Ship
  part: HullPart
  dir: Orientation
  index: number
  sunk: boolean
}

export function hullPartForIndex(index: number, length: number): HullPart {
  if (length <= 1) return 'single'
  if (index === 0) return 'bow'
  if (index === length - 1) return 'stern'
  return 'mid'
}

/**
 * Build a cell-key -> HullCellInfo lookup for all ships on a board.
 * Each cell knows its own ship, orientation, and bow/mid/stern segment so
 * adjacent touching ships keep separate rounded silhouettes and espresso outlines.
 */
export function buildHullMap(ships: readonly Ship[]): Map<string, HullCellInfo> {
  const map = new Map<string, HullCellInfo>()
  for (const ship of ships) {
    const sunk = isSunk(ship)
    const cells = cellsOf(ship)
    cells.forEach(([r, c], index) => {
      map.set(coordKey(r, c), {
        ship,
        part: hullPartForIndex(index, ship.length),
        dir: ship.dir,
        index,
        sunk,
      })
    })
  }
  return map
}

export interface PreviewHullCell {
  part: HullPart
  dir: Orientation
}

export interface PlacementPreview {
  cells: Map<string, PreviewHullCell>
  ok: boolean
}

/**
 * Compute prospective placement footprint & validity.
 * Even when a ship extends off-grid, returns the in-bounds partial cells marked `ok: false`
 * so the player gets immediate visual feedback at the hovered/focused square.
 */
export function computePlacementPreview(
  ships: readonly Ship[],
  anchor: Coord | null,
  dir: Orientation,
  def: ShipDef | undefined,
): PlacementPreview | null {
  if (!anchor || !def) return null
  const [row, col] = anchor
  const exact = placementCells(row, col, dir, def.length)
  const ok = exact !== null && canPlace([...ships], row, col, dir, def.length, def.id)
  const cells = new Map<string, PreviewHullCell>()

  if (exact) {
    exact.forEach(([r, c], index) => {
      cells.set(coordKey(r, c), { part: hullPartForIndex(index, exact.length), dir })
    })
  } else {
    const partial: Coord[] = []
    for (let i = 0; i < def.length; i++) {
      const r = dir === 'H' ? row : row + i
      const c = dir === 'H' ? col + i : col
      if (inBounds(r, c)) partial.push([r, c])
    }
    partial.forEach(([r, c], index) => {
      cells.set(coordKey(r, c), { part: hullPartForIndex(index, partial.length), dir })
    })
  }

  return { cells, ok }
}

/** Remove one ship by id so the player can relocate it individually without clearing the fleet. */
export function removeShip(ships: readonly Ship[], id: ShipId): Ship[] {
  return ships.filter((s) => s.id !== id)
}

// ── Fleet dock & battle roster trackers ──────────────────────────────────────

/** Canonical ship class names unified across placement dock, battle chips, and announcements. */
export const SHIP_SHORT_NAMES: Record<ShipId, string> = {
  carrier: 'Carrier',
  battleship: 'Battleship',
  cruiser: 'Cruiser',
  submarine: 'Submarine',
  destroyer: 'Destroyer',
}

/** Explicit phase-specific HUD label so the ships counter never changes meaning silently. */
export function getShipsHudLabel(phase: 'place' | 'play' | null): 'Placed' | 'Enemy' {
  return phase === 'play' ? 'Enemy' : 'Placed'
}

// ── Victory efficiency 3-star rating (pure calculation, zero persistence) ────

export const VICTORY_THREE_STAR_SHOTS = 45
export const VICTORY_TWO_STAR_SHOTS = 65

export interface VictoryRating {
  stars: 1 | 2 | 3
  label: string
  nextGoalHint: string | null
}

/**
 * Pure firing-efficiency rating shown on the victory overlay.
 * - <= 45 shots: 3 stars (Admiral Precision)
 * - <= 65 shots: 2 stars (Seasoned Captain)
 * - > 65 shots: 1 star (Fleet Victor)
 */
export function computeVictoryRating(shots: number): VictoryRating {
  if (shots <= VICTORY_THREE_STAR_SHOTS) {
    return { stars: 3, label: 'Admiral Precision', nextGoalHint: null }
  }
  if (shots <= VICTORY_TWO_STAR_SHOTS) {
    return {
      stars: 2,
      label: 'Seasoned Captain',
      nextGoalHint: `≤ ${VICTORY_THREE_STAR_SHOTS} shots for 3 stars`,
    }
  }
  return {
    stars: 1,
    label: 'Fleet Victor',
    nextGoalHint: `≤ ${VICTORY_TWO_STAR_SHOTS} shots for 2 stars`,
  }
}

// ── Ship-class top-down deck feature descriptors ─────────────────────────────

export type ShipDeckFeature =
  | 'carrier-bow-catapult'
  | 'carrier-runway'
  | 'carrier-island'
  | 'carrier-stern-deck'
  | 'battleship-twin-bow'
  | 'battleship-bridge'
  | 'battleship-funnel'
  | 'battleship-twin-aft'
  | 'cruiser-turret-bow'
  | 'cruiser-bridge'
  | 'cruiser-aft'
  | 'sub-bow-planes'
  | 'sub-conning-tower'
  | 'sub-stern-fins'
  | 'destroyer-bow-gun'
  | 'destroyer-stern-bridge'

/** Map each cell of each ship class to its distinct top-down naval deck feature. */
export function getShipDeckFeature(shipId: ShipId, index: number, length: number): ShipDeckFeature {
  if (shipId === 'carrier') {
    if (index === 0) return 'carrier-bow-catapult'
    if (index === length - 1) return 'carrier-stern-deck'
    if (index === Math.floor(length / 2)) return 'carrier-island'
    return 'carrier-runway'
  }
  if (shipId === 'battleship') {
    if (index === 0) return 'battleship-twin-bow'
    if (index === 1) return 'battleship-bridge'
    if (index === length - 1) return 'battleship-twin-aft'
    return 'battleship-funnel'
  }
  if (shipId === 'cruiser') {
    if (index === 0) return 'cruiser-turret-bow'
    if (index === length - 1) return 'cruiser-aft'
    return 'cruiser-bridge'
  }
  if (shipId === 'submarine') {
    if (index === 0) return 'sub-bow-planes'
    if (index === length - 1) return 'sub-stern-fins'
    return 'sub-conning-tower'
  }
  return index === 0 ? 'destroyer-bow-gun' : 'destroyer-stern-bridge'
}

export interface FleetShipStatus {
  id: ShipId
  name: string
  shortName: string
  length: number
  placed: boolean
  sunk: boolean
  hits: number
  active: boolean
}

export function getPlacementRoster(
  playerShips: readonly Ship[],
  activeShipId: ShipId | null,
): FleetShipStatus[] {
  return FLEET.map((def) => {
    const found = playerShips.find((s) => s.id === def.id)
    return {
      id: def.id,
      name: def.name,
      shortName: SHIP_SHORT_NAMES[def.id],
      length: def.length,
      placed: Boolean(found),
      sunk: false,
      hits: 0,
      active: activeShipId === def.id,
    }
  })
}

export function getBattleRoster(board: Board): FleetShipStatus[] {
  return FLEET.map((def) => {
    const found = board.ships.find((s) => s.id === def.id)
    const sunk = found ? isSunk(found) : false
    return {
      id: def.id,
      name: def.name,
      shortName: SHIP_SHORT_NAMES[def.id],
      length: def.length,
      placed: Boolean(found),
      sunk,
      hits: found?.hits ?? 0,
      active: false,
    }
  })
}

// ── Battle accuracy & summary statistics ─────────────────────────────────────

export interface BoardBattleStats {
  shots: number
  hits: number
  misses: number
  accuracyPct: number
  shipsSunk: number
  shipsAlive: number
  totalShips: number
}

/**
 * Compute firing stats from a defender board's shot grid.
 * Pass `game.cpuBoard` for the player's offensive stats (shots fired, hits, accuracy, enemy ships sunk).
 */
export function computeBoardStats(board: Board): BoardBattleStats {
  let hits = 0
  let misses = 0
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const s = board.shots[r]?.[c]
      if (s === 'hit') hits += 1
      else if (s === 'miss') misses += 1
    }
  }
  const shots = hits + misses
  const accuracyPct = shots > 0 ? Math.round((hits / shots) * 100) : 0
  const totalShips = board.ships.length
  const shipsSunk = board.ships.filter(isSunk).length
  const shipsAlive = totalShips - shipsSunk
  return { shots, hits, misses, accuracyPct, shipsSunk, shipsAlive, totalShips }
}

// ── Keyboard grid navigation ─────────────────────────────────────────────────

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
 * Connected hull CSS border-radius & inset geometry for a single cell.
 * Leaves a crisp 2px water channel around outer ship edges so adjacent touching ships stay
 * visually distinct, while bridging the 2px sea-grid seam between segments of the SAME ship.
 */
export function hullSegmentInset(
  part: HullPart,
  dir: Orientation,
  shipId?: ShipId,
): {
  top: string
  right: string
  bottom: string
  left: string
  borderRadius: string
  borderTopWidth: string
  borderRightWidth: string
  borderBottomWidth: string
  borderLeftWidth: string
} {
  const bowRadius = shipId === 'carrier' ? '5px' : '999px'
  const sternRadius = shipId === 'submarine' ? '999px' : shipId === 'carrier' ? '4px' : '6px'

  if (part === 'single') {
    return {
      top: '2px',
      right: '2px',
      bottom: '2px',
      left: '2px',
      borderRadius: '999px',
      borderTopWidth: '2px',
      borderRightWidth: '2px',
      borderBottomWidth: '2px',
      borderLeftWidth: '2px',
    }
  }
  if (dir === 'H') {
    if (part === 'bow') {
      return {
        top: '2px',
        right: '-2px',
        bottom: '2px',
        left: '2px',
        borderRadius: `${bowRadius} 0 0 ${bowRadius}`,
        borderTopWidth: '2px',
        borderRightWidth: '0px',
        borderBottomWidth: '2px',
        borderLeftWidth: '2px',
      }
    }
    if (part === 'stern') {
      return {
        top: '2px',
        right: '2px',
        bottom: '2px',
        left: '0px',
        borderRadius: `0 ${sternRadius} ${sternRadius} 0`,
        borderTopWidth: '2px',
        borderRightWidth: '2px',
        borderBottomWidth: '2px',
        borderLeftWidth: '0px',
      }
    }
    return {
      top: '2px',
      right: '-2px',
      bottom: '2px',
      left: '0px',
      borderRadius: '0',
      borderTopWidth: '2px',
      borderRightWidth: '0px',
      borderBottomWidth: '2px',
      borderLeftWidth: '0px',
    }
  }
  // Vertical ('V')
  if (part === 'bow') {
    return {
      top: '2px',
      right: '2px',
      bottom: '-2px',
      left: '2px',
      borderRadius: `${bowRadius} ${bowRadius} 0 0`,
      borderTopWidth: '2px',
      borderRightWidth: '2px',
      borderBottomWidth: '0px',
      borderLeftWidth: '2px',
    }
  }
  if (part === 'stern') {
    return {
      top: '0px',
      right: '2px',
      bottom: '2px',
      left: '2px',
      borderRadius: `0 0 ${sternRadius} ${sternRadius}`,
      borderTopWidth: '0px',
      borderRightWidth: '2px',
      borderBottomWidth: '2px',
      borderLeftWidth: '2px',
    }
  }
  return {
    top: '0px',
    right: '2px',
    bottom: '-2px',
    left: '2px',
    borderRadius: '0',
    borderTopWidth: '0px',
    borderRightWidth: '2px',
    borderBottomWidth: '0px',
    borderLeftWidth: '2px',
  }
}
