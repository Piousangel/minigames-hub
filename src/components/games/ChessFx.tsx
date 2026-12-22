/**
 * Garden Walnut & Sage Parlor Board presentation layer for Chess.
 * Pure SVG pieces, WCAG 2.1 + Machado CVD verified color tokens, square markers, flat icons, and CSS motion.
 * Never imports engine move-generation, AI, storage, or randomness (verified by chessFeel.test.ts).
 */
import type { CSSProperties } from 'react'
import { BOARD_MAX_REM, BOARD_MIN_REM, CHESS_FEEL, rgba } from './chessFeel'

/** Game-over accidental-tap shield duration (ms). */
export const OVERLAY_SHIELD_MS = 400

/** Garden Walnut & Sage Parlor Board palette — 84/84 pairs verified PASS under WCAG 2.1 + Machado Protan/Deutan/Tritan. */
export const PARLOR_COLORS = {
  // Walnut frame & inlaid brass coordinates
  frameTop: '#59381c',
  frameBottom: '#3f2610',
  frameEdge: '#2b1808',
  frameBrass: '#e5c17b',
  coordInk: '#fff7e4',

  // Board squares & clean surface highlights
  sqLight: '#f4ead2',
  sqDark: '#597852',
  lastLight: '#e0c56c',
  lastDark: '#74833e',
  selectLight: '#cfe3d8',
  selectDark: '#3b5d56',
  selectFrameLight: '#17423a',
  selectFrameDark: '#fff7e4',

  // Legal move hints (square-aware high contrast >= 3.88:1 across Normal + all CVD)
  hintDotOnLight: '#243b22',
  hintDotOnDark: '#fff8e8',
  hintCapOnLight: '#8f1d18',
  hintCapOnDark: '#fff7df',

  // Restrained crimson double-ring check & sunlit gold mate highlight
  checkRing: '#a61c17',
  checkHalo: '#fff7e6',
  mateGold: '#ffdf78',
  mateEdge: '#241407',

  // Staunton pieces
  whiteBody: '#fffbf0',
  whiteEdge: '#26180d',
  blackBody: '#1c1510',
  blackEdge: '#f3e5c4',

  // Garden parlor HUD, controls, SAN ledger, and overlays
  inkDeep: '#3d2410',
  inkSoft: '#5f3d20',
  pillBg: '#fff7e8',
  pillBorder: '#6d4827',
  statAccentInk: '#8c2b10',
  primaryBtnBg: '#9e3315',
  primaryBtnShadow: '#5c1b08',
  primaryBtnInk: '#fffaf0',
  forestBtnBg: '#1f5139',
  forestBtnShadow: '#123322',
  forestBtnInk: '#fffaf0',
  dangerBtnBg: '#94221b',
  dangerBtnShadow: '#54110d',
  dangerBtnInk: '#fffaf0',
  secondaryBtnBg: '#fff7e8',
  secondaryBtnHoverBg: '#fae9c8',
  secondaryBtnBorder: '#6b4728',
  secondaryBtnInk: '#3d2410',
  disabledBtnBg: '#efe1c6',
  disabledBtnBorder: '#785738',
  disabledBtnInk: '#573c22',
  segmentTrackBg: '#f5e3c2',
  segmentBorder: '#6b4728',
  segmentActiveBg: '#9e3315',
  segmentActiveInk: '#fffaf0',
  segmentInactiveBg: '#fff8ea',
  segmentInactiveInk: '#3d2410',
  focusRing: '#1e4d38',
  boardFocusInner: '#ffe478',
  boardFocusOuter: '#1f1207',
  panelBg: '#fff7e8',
  panelBorder: '#6d4827',
  turnActiveBg: '#f5e3c2',
  turnActiveBorder: '#8c2b10',
  confirmBg: '#fff6e5',
  confirmBorder: '#4a2c14',
  confirmShadow: '#2b1808',
  overlayBackdrop: rgba('#1f1207', 0.56),
  overlayStatBg: '#fff7e8',
  overlayStatBorder: '#6d4827',
  overlayGoalInk: '#7a3507',
  overlayDoneInk: '#1c5434',
  overlayDangerInk: '#7a2210',
  overlayLinkHover: '#8c2b10',
  sanRowAlt: '#f8ecd4',
  sanLastBg: '#f3ddb3',
  promoBg: '#fff6e5',
  promoBorder: '#4a2c14',
} as const

// ── Staunton Vector Pieces (viewBox 45×45) — identical silhouette on every OS/font ──
const BASE =
  'M10.5 37a1.5 1.5 0 0 1 1.5-1.5h21a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5H12a1.5 1.5 0 0 1-1.5-1.5z'

const SHAPES: Record<number, { body: string[]; detail?: string; eye?: [number, number, number] }> = {
  1: {
    body: [
      'M15 37.5C15 31 18.6 27 20 22.5h5c1.4 4.5 5 8.5 5 15z',
      'M17.5 20.75a1.75 1.75 0 0 1 1.75-1.75h6.5a1.75 1.75 0 0 1 0 3.5h-6.5a1.75 1.75 0 0 1-1.75-1.75z',
      'M17.5 13.5a5 5 0 1 0 10 0a5 5 0 1 0-10 0z',
      'M11.5 37.5a1.5 1.5 0 0 1 1.5-1.5h19a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-19a1.5 1.5 0 0 1-1.5-1.5z',
    ],
  },
  2: {
    body: [
      BASE,
      'M13 35.5c-.4-5.4 2-9 5.6-12.4-2.4 1.4-4.8 2.4-6.8 2.1-2.2-.3-3.6-2-3-3.9 1.3-3.8 4-7.2 7.4-9.8 1.6-1.2 3.3-2 4.8-2.4l2-4.6 2.6 4.8c5.6 1.8 8.6 7.2 8.3 13.6-.2 4.6-1.4 8.2-1 12.6z',
    ],
    detail: 'M26.4 12.2c3 3.6 3.9 8.6 2.9 14',
    eye: [17.6, 14.8, 1.5],
  },
  3: {
    body: [
      BASE,
      'M14 35.5c1.6-3.2 4.4-4.3 8.5-4.3s6.9 1.1 8.5 4.3z',
      'M16.5 30.2c0-.9.7-1.6 1.6-1.6h8.8c.9 0 1.6.7 1.6 1.6s-.7 1.6-1.6 1.6h-8.8c-.9 0-1.6-.7-1.6-1.6z',
      'M17.6 28.6c-3.6-4.4-2.8-11 4.9-17.3 7.7 6.3 8.5 12.9 4.9 17.3z',
      'M20 8.6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0z',
    ],
    detail: 'M25 16.5l-4.5 5M19.5 25.2h6',
  },
  4: {
    body: [
      'M10 37a1.5 1.5 0 0 1 1.5-1.5h22a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5h-22a1.5 1.5 0 0 1-1.5-1.5z',
      'M12.5 32.5h20v3h-20z',
      'M15 32.5l1.2-15h12.6l1.2 15z',
      'M12.5 17.5v-3.5h20v3.5z',
      'M12.5 14V7.5h4v3h3.5v-3h5v3h3.5v-3h4V14z',
    ],
    detail: 'M16 20.5h13M15.6 29.5h13.8',
  },
  5: {
    body: [
      BASE,
      'M13.5 35.5L10.8 15.5l5.7 9.6.6-12.6 4.1 11.8 1.3-13.3 1.3 13.3 4.1-11.8.6 12.6 5.7-9.6-2.7 20z',
      'M8.8 14a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M15 11a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M20.4 9.6a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M25.8 11a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M32 14a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
    ],
    detail: 'M14.6 31.2c5-1.4 10.8-1.4 15.8 0',
  },
  6: {
    body: [
      BASE,
      'M22.5 25.5c-1.8-3.4-5.6-6.2-9.4-4.2-4.6 2.4-3.3 8.4-.6 14.2h20c2.7-5.8 4-11.8-.6-14.2-3.8-2-7.6.8-9.4 4.2z',
      'M19.8 24.5c0-4.2 1-7 2.7-8.4 1.7 1.4 2.7 4.2 2.7 8.4z',
      'M21.3 4.5h2.4v3.2h3v2.4h-3v5h-2.4v-5h-3V7.7h3z',
    ],
    detail: 'M13.8 31.2c5.6-1.8 11.8-1.8 17.4 0M22.5 25.5v6',
  },
}

export const PIECE_NAME: Record<number, string> = {
  1: 'pawn',
  2: 'knight',
  3: 'bishop',
  4: 'rook',
  5: 'queen',
  6: 'king',
}

const PIECE_SHADOW = rgba('#1f1207', 0.28)

/** Staunton SVG piece (type 1..6). Uses crisp dark-outlined ivory for White and ivory-rimmed ebony for Black. */
export function ChessPiece({
  type,
  white,
  size = '1em',
  tray = false,
  className,
}: {
  type: number
  white: boolean
  size?: string
  tray?: boolean
  className?: string
}) {
  const s = SHAPES[type]
  if (!s) return null
  const body = white ? PARLOR_COLORS.whiteBody : PARLOR_COLORS.blackBody
  const edge = white ? PARLOR_COLORS.whiteEdge : tray ? PARLOR_COLORS.blackBody : PARLOR_COLORS.blackEdge
  const detailEdge = white ? PARLOR_COLORS.whiteEdge : PARLOR_COLORS.blackEdge
  return (
    <svg
      data-piece={PIECE_NAME[type]}
      data-color={white ? 'white' : 'black'}
      viewBox="0 0 45 45"
      width={size}
      height={size}
      aria-hidden="true"
      fill={body}
      stroke={edge}
      strokeWidth={tray ? (white ? 2.4 : 1.2) : 1.6}
      strokeLinejoin="round"
      className={className}
    >
      {!tray && (
        <g fill={PIECE_SHADOW} stroke="none" transform="translate(0.6 1.5)">
          {s.body.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      )}
      {s.body.map((d, i) => (
        <path key={i} d={d} />
      ))}
      {s.detail && <path d={s.detail} fill="none" stroke={detailEdge} strokeWidth={1.4} strokeLinecap="round" />}
      {s.eye && <circle cx={s.eye[0]} cy={s.eye[1]} r={s.eye[2]} fill={detailEdge} stroke="none" />}
    </svg>
  )
}

// ── Square Highlights & Tactical Markers (all WCAG 2.1 + CVD >= 3.0:1) ──
const POS = 'pointer-events-none absolute'

/** Clean surface fill for the last move (distinct sunlit honey on light, sunlit olive on dark). */
export function LastMoveFill({ light }: { light: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-mark="last"
      className={`${POS} inset-0`}
      style={{ backgroundColor: light ? PARLOR_COLORS.lastLight : PARLOR_COLORS.lastDark }}
    />
  )
}

/** Clean selection fill + crisp corner brackets (high contrast on both light and dark squares). */
export function SelectCorners({ light }: { light: boolean }) {
  const fill = light ? PARLOR_COLORS.selectLight : PARLOR_COLORS.selectDark
  const stroke = light ? PARLOR_COLORS.selectFrameLight : PARLOR_COLORS.selectFrameDark
  return (
    <svg
      aria-hidden="true"
      data-mark="select"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`${POS} inset-0 z-[5] h-full w-full`}
    >
      <rect width="100" height="100" fill={fill} />
      <path
        d="M6 28V6h22M72 6h22v22M94 72v22H72M28 94H6V72"
        fill="none"
        stroke={stroke}
        strokeWidth={7.5}
        strokeLinecap="square"
      />
    </svg>
  )
}

/** High-contrast legal move hint: solid centered dot for quiet moves, crisp dual-ring for captures. */
export function MoveHint({ capture, light }: { capture: boolean; light: boolean }) {
  if (capture) {
    const ring = light ? PARLOR_COLORS.hintCapOnLight : PARLOR_COLORS.hintCapOnDark
    const casing = light ? PARLOR_COLORS.checkHalo : PARLOR_COLORS.mateEdge
    return (
      <svg aria-hidden="true" data-mark="capture" viewBox="0 0 100 100" className={`${POS} inset-0 z-20 h-full w-full`}>
        <circle cx="50" cy="50" r="44" fill="none" stroke={casing} strokeWidth="12" />
        <circle cx="50" cy="50" r="44" fill="none" stroke={ring} strokeWidth="7.5" />
      </svg>
    )
  }
  const dot = light ? PARLOR_COLORS.hintDotOnLight : PARLOR_COLORS.hintDotOnDark
  return (
    <span
      aria-hidden="true"
      data-mark="dest"
      className={`${POS} left-1/2 top-1/2 z-20 h-[28%] w-[28%] -translate-x-1/2 -translate-y-1/2 rounded-full`}
      style={{
        backgroundColor: dot,
        boxShadow: light ? undefined : `0 0 0 1.5px ${PARLOR_COLORS.mateEdge}`,
      }}
    />
  )
}

/**
 * Restrained high-contrast double-ring check highlight (replaces cartoon jagged star).
 * Crisp ivory outer halo + deep refined crimson inner ring achieves >= 3.89:1 on ALL squares in Normal/Protan/Deutan/Tritan.
 */
export function CheckMark({ pulse, mate }: { pulse: boolean; mate: boolean }) {
  return (
    <svg
      aria-hidden="true"
      data-mark={mate ? 'mate' : 'check'}
      viewBox="0 0 100 100"
      className={`${POS} inset-0 z-[6] h-full w-full ${pulse ? 'cfx-check' : ''}`}
      style={
        pulse
          ? ({ '--ms': `${CHESS_FEEL.checkPulseMs}ms`, '--d': `${CHESS_FEEL.slideMs}ms` } as CSSProperties)
          : undefined
      }
    >
      <circle cx="50" cy="50" r="44" fill="none" stroke={PARLOR_COLORS.checkHalo} strokeWidth="12" />
      <circle cx="50" cy="50" r="44" fill="none" stroke={PARLOR_COLORS.checkRing} strokeWidth="6.5" />
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="8"
        fill="none"
        stroke={PARLOR_COLORS.checkHalo}
        strokeWidth="8"
        strokeDasharray={mate ? undefined : '14 8'}
      />
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="8"
        fill="none"
        stroke={PARLOR_COLORS.checkRing}
        strokeWidth="4"
        strokeDasharray={mate ? undefined : '14 8'}
      />
    </svg>
  )
}

/** Mating piece highlight: crisp sunlit gold ring cased in deep walnut ink. */
export function MateGlow() {
  return (
    <span
      aria-hidden="true"
      data-mark="mate-glow"
      className={`${POS} inset-0 z-[7] cfx-glow`}
      style={
        {
          '--d': `${CHESS_FEEL.slideMs}ms`,
          boxShadow: `inset 0 0 0 3px ${PARLOR_COLORS.mateEdge}, inset 0 0 0 6.5px ${PARLOR_COLORS.mateGold}`,
        } as CSSProperties
      }
    />
  )
}

// ── Custom Flat Inline SVG Icons (0 OS emojis) ──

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

export function SlidersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="9" cy="6" r="2.2" fill="currentColor" />
      <circle cx="15" cy="12" r="2.2" fill="currentColor" />
      <circle cx="10" cy="18" r="2.2" fill="currentColor" />
    </svg>
  )
}

export function UndoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M9 14L4 9l5-5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 9h10.5a5.5 5.5 0 1 1 0 11H11" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function FlipIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M7 16V4m0 0L3.5 7.5M7 4l3.5 3.5M17 8v12m0 0l3.5-3.5M17 20l-3.5-3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ResignIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M5 4v16M5 5h11l-2.2 4L16 13H5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" />
    </svg>
  )
}

export function CloseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

export function StepUpIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function TrophyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4Z" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Slide start offset (in square units) applied as CSS custom properties. */
export function slideStyle(dx: number, dy: number): CSSProperties {
  return { '--dx': `${dx * 100}%`, '--dy': `${dy * 100}%`, '--ms': `${CHESS_FEEL.slideMs}ms` } as CSSProperties
}

export const TAKEN_STYLE = { '--ms': `${CHESS_FEEL.takenMs}ms`, '--d': `${CHESS_FEEL.takenDelayMs}ms` } as CSSProperties
export const FALL_STYLE = { '--ms': `${CHESS_FEEL.mateFallMs}ms`, '--d': `${CHESS_FEEL.slideMs + CHESS_FEEL.mateFallDelayMs}ms` } as CSSProperties
export const POP_STYLE = { '--d': `${CHESS_FEEL.slideMs}ms` } as CSSProperties

/** Scoped Garden Walnut & Sage Parlor Board CSS (0 globals.css edits). */
export const CHESS_FX_CSS = `
body:has([data-chess-root]) header {
  background-color: var(--garden-cream) !important;
}
main[data-world="garden"]:has([data-chess-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
main[data-world="garden"]:has([data-chess-root]) [data-testid="objective"] {
  gap: 0.375rem;
}
@media (max-width: 380px) {
  main[data-world="garden"]:has([data-chess-root]) [data-testid="objective"] {
    font-size: 0.72rem;
    line-height: 1.25;
  }
}
@media (max-width: 639px) {
  main[data-world="garden"] [data-garden-board]:has([data-chess-root]) {
    padding-inline: 0.25rem;
    padding-top: 0.375rem;
    padding-bottom: 0.5rem;
  }
}
[data-chess-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-chess-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-chess-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-chess-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-chess-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-chess-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-chess-root] [data-testid="game-shell-header"] button {
  border-color: ${PARLOR_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${PARLOR_COLORS.pillBg};
  color: ${PARLOR_COLORS.inkDeep};
}
[data-chess-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 7px;
  padding-block: 0;
  font-size: 0.75rem;
  line-height: 1.1;
  min-width: 54px;
}
[data-chess-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${PARLOR_COLORS.inkSoft};
}
[data-chess-root] [data-testid="game-shell-stats"] > div > span:last-child {
  color: ${PARLOR_COLORS.statAccentInk};
}
[data-chess-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  min-width: 56px;
  height: 2.75rem;
  padding-inline: 10px;
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
  background-color: ${PARLOR_COLORS.primaryBtnBg};
  border-color: ${PARLOR_COLORS.primaryBtnShadow};
  color: ${PARLOR_COLORS.primaryBtnInk};
}
@media (min-width: 640px) {
  [data-chess-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-chess-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-chess-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-chess-root] [data-testid="game-shell-stats"] > div {
    min-width: 68px;
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-chess-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-chess-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 88px;
    padding-inline: 14px;
    font-size: 0.8125rem;
  }
}
/* Block outside header buttons while a modal is active, EXCEPT keep Sound button solid & active */
[data-chess-root][data-modal-open="true"] [data-testid="game-shell-header"] button:not([data-testid="chess-mute-btn"]) {
  pointer-events: none;
}
[data-chess-root] .ch-focus:focus-visible,
[data-chess-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${PARLOR_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-chess-root] .ch-cell:focus-visible {
  outline: 3px solid ${PARLOR_COLORS.boardFocusOuter};
  outline-offset: -3px;
  z-index: 22;
}
[data-chess-root] .ch-cell:focus-visible::after {
  content: '';
  position: absolute;
  inset: 3px;
  pointer-events: none;
  z-index: 23;
  outline: 2.5px solid ${PARLOR_COLORS.boardFocusInner};
  outline-offset: -1px;
}
[data-chess-root] .ch-primary-btn {
  background-color: ${PARLOR_COLORS.primaryBtnBg};
  color: ${PARLOR_COLORS.primaryBtnInk};
  border: 2px solid ${PARLOR_COLORS.primaryBtnShadow};
  box-shadow: 0 2px 0 ${PARLOR_COLORS.primaryBtnShadow};
}
[data-chess-root] .ch-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-chess-root] .ch-forest-btn {
  background-color: ${PARLOR_COLORS.forestBtnBg};
  color: ${PARLOR_COLORS.forestBtnInk};
  border: 2px solid ${PARLOR_COLORS.forestBtnShadow};
  box-shadow: 0 2px 0 ${PARLOR_COLORS.forestBtnShadow};
}
[data-chess-root] .ch-forest-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-chess-root] .ch-danger-btn {
  background-color: ${PARLOR_COLORS.dangerBtnBg};
  color: ${PARLOR_COLORS.dangerBtnInk};
  border: 2px solid ${PARLOR_COLORS.dangerBtnShadow};
  box-shadow: 0 2px 0 ${PARLOR_COLORS.dangerBtnShadow};
}
[data-chess-root] .ch-danger-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-chess-root] .ch-secondary-btn {
  background-color: ${PARLOR_COLORS.secondaryBtnBg};
  color: ${PARLOR_COLORS.secondaryBtnInk};
  border: 1.5px solid ${PARLOR_COLORS.secondaryBtnBorder};
  box-shadow: 0 2px 0 ${PARLOR_COLORS.secondaryBtnBorder};
}
[data-chess-root] .ch-secondary-btn:hover:not(:disabled) {
  background-color: ${PARLOR_COLORS.secondaryBtnHoverBg};
}
[data-chess-root] .ch-secondary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-chess-root] .ch-tool-btn:disabled,
[data-chess-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${PARLOR_COLORS.disabledBtnBg};
  border-color: ${PARLOR_COLORS.disabledBtnBorder};
  border-width: 1.5px;
  border-style: dashed;
  color: ${PARLOR_COLORS.disabledBtnInk};
  box-shadow: none;
  transform: none !important;
  transition: none;
  cursor: not-allowed;
}
/* 400ms game-over accidental-tap shield: backdrop absorbs clicks, panel controls shielded for 400ms */
[data-chess-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: auto !important;
}
[data-chess-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel],
[data-chess-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel] * {
  pointer-events: none !important;
}
[data-chess-root] [role="alertdialog"] {
  z-index: 35;
  background-color: ${PARLOR_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.5rem;
  overflow: hidden;
}
[data-chess-root] [data-overlay-panel] {
  width: 100%;
  max-width: 320px;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.375rem;
  padding: 0.75rem 0.875rem;
}
[data-chess-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-chess-root] [data-testid="overlay-goal-hint"] {
  color: ${PARLOR_COLORS.overlayGoalInk};
}
[data-chess-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1 !important;
  background-color: ${PARLOR_COLORS.disabledBtnBg} !important;
  border-color: ${PARLOR_COLORS.disabledBtnBorder} !important;
  color: ${PARLOR_COLORS.disabledBtnInk} !important;
  cursor: not-allowed;
}
[data-chess-root] [data-testid="overlay-submit-done"] {
  color: ${PARLOR_COLORS.overlayDoneInk} !important;
}
[data-chess-root] [role="alertdialog"] .text-garden-danger-text,
[data-chess-root] [data-testid="chess-lb-drawer"] .text-garden-danger-text {
  color: ${PARLOR_COLORS.overlayDangerInk} !important;
}
[data-chess-root] [data-testid="overlay-rank"],
[data-chess-root] [data-testid="overlay-leaderboard"]:hover,
[data-chess-root] [data-testid="overlay-support"]:hover,
[data-chess-root] [data-testid="overlay-submit-rename"]:hover {
  color: ${PARLOR_COLORS.overlayLinkHover} !important;
}
[data-chess-root] [data-testid="overlay-next-game"],
[data-chess-root] [data-testid="overlay-leaderboard"],
[data-chess-root] [data-testid="overlay-support"] {
  min-height: 44px;
  padding-inline: 8px;
}
.cfx-piece{transition:transform 120ms ease-out}
.cfx-lift{transform:translateY(-6%) scale(1.08)}
.cfx-slide{z-index:30;will-change:transform;animation:cfx-slide var(--ms) cubic-bezier(.25,.75,.3,1) both}
@keyframes cfx-slide{0%{transform:translate(var(--dx),var(--dy)) scale(1.1)}78%{transform:translate(0px,0px) scale(1.04)}100%{transform:translate(0px,0px) scale(1)}}
.cfx-taken{animation:cfx-taken var(--ms) ease-in var(--d) both}
@keyframes cfx-taken{0%{transform:scale(1) rotate(0deg);opacity:1}100%{transform:scale(.3) rotate(-24deg);opacity:0}}
.cfx-check{transform-origin:50% 50%;animation:cfx-check var(--ms) ease-in-out var(--d) 2}
@keyframes cfx-check{0%,100%{transform:scale(.95);opacity:.85}50%{transform:scale(1.04);opacity:1}}
.cfx-fall{transform-origin:50% 88%;animation:cfx-fall var(--ms) cubic-bezier(.55,.05,.7,1.3) var(--d) both}
@keyframes cfx-fall{0%{transform:rotate(0deg)}62%{transform:rotate(-86deg) translateX(-4%)}80%{transform:rotate(-74deg) translateX(-4%)}100%{transform:rotate(-80deg) translateX(-4%)}}
.cfx-glow{animation:cfx-glow 520ms ease-out var(--d) 2 both}
@keyframes cfx-glow{0%{opacity:0}35%{opacity:1}100%{opacity:.75}}
.cfx-pop{display:inline-block;animation:cfx-pop 280ms cubic-bezier(.3,.7,.4,1.6) var(--d) both}
@keyframes cfx-pop{0%{transform:scale(0);opacity:0}100%{transform:scale(1);opacity:1}}
@media (max-width:23.4375rem){
  .chess-board-col{width:20.75rem;margin-inline:auto}
}
@media (min-width:48rem){
  .chess-board-col{width:min(${BOARD_MAX_REM}rem,max(${BOARD_MIN_REM}rem,28.5rem))}
}
@media (min-width:64rem){
  .chess-board-col{width:28.5rem}
}
@media (prefers-reduced-motion:reduce){
  [data-chess-root] *,
  [data-chess-root] *::before,
  [data-chess-root] *::after {
    animation: none !important;
    transition: none !important;
  }
  [data-chess-root] .btn-press:active,
  [data-chess-root] .ch-primary-btn:active,
  [data-chess-root] .ch-forest-btn:active,
  [data-chess-root] .ch-danger-btn:active,
  [data-chess-root] .ch-secondary-btn:active {
    transform: none !important;
  }
  [data-chess-root] [role="alertdialog"] > canvas {
    display: none !important;
  }
  .cfx-taken{opacity:0}
  .cfx-lift{transform:none}
}
`
