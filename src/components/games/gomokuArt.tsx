/**
 * Garden Kaya Tea-House Board art, stones, coordinate geometry, and WCAG 2.1 + Machado CVD
 * verified color tokens for Gomoku. Pure presentation & geometry — zero engine/storage logic.
 *
 * - Board: mitered dark walnut tea-house tray framing a warm golden Kaya (비자나무) wood playing
 *   surface with fine natural woodgrain, crisp sumi-espresso 15×15 lines, 5 hoshi star points,
 *   and optional A–O / 1–15 coordinate inlays on the frame rail (0px outer stone frame clipping).
 * - Stones: Nachi slate black stones and Hamaguri clamshell white stones with 3D spherical
 *   shading, specular sheen, and crisp outer contours (≥3.0:1 across Normal/Protan/Deutan/Tritan).
 * - Win line: CVD double-encoded — solid sunlit gold + star accents for Player/2P win vs dashed
 *   rose-ivory + deep burgundy casing for CPU win.
 */
import { memo, type CSSProperties } from 'react'
import type { Difficulty } from '@/lib/games/gomoku/engine'
import { petalBits } from './gomokuFeel'

/** Sunlit Kaya wood surface center & edge (also exported as SOIL_HI/SOIL_LO for feel contrast tests). */
export const SOIL_HI = '#ac7b38'
export const SOIL_LO = '#a37332'

/** Crisp sumi-espresso grid lines & hoshi star points. */
export const FURROW = '#241407'

/** Stone specular highlight, body, and rim — every surface passes ≥3.0:1 against Kaya wood in all CVD modes. */
export const STONE = {
  black: { hi: '#3a332d', body: '#1c1815', rim: '#0f0d0b' },
  white: { hi: '#ffffff', body: '#fffef9', rim: '#f8f3e6' },
} as const

/** Winning 5-in-a-row line palette (solid sunlit gold vs dashed rose-ivory over deep ink casing). */
export const WIN_LINE = {
  mine: '#fff3b0',
  cpu: '#fff2ec',
  under: '#1f1207',
  cpuUnder: '#331018',
} as const

/** Complete Garden Kaya Tea-House palette — verified 66/66 PASS under WCAG 2.1 + Machado Protan/Deutan/Tritan. */
export const KAYA_COLORS = {
  pagePaper: '#fffaf0',
  creamCard: '#fff6e5',
  creamDeep: '#f3d9aa',
  kayaCenter: SOIL_HI,
  kayaEdge: SOIL_LO,
  kayaGrain: '#8d5f24',
  frameTop: '#573619',
  frameBottom: '#3f2610',
  frameEdge: '#2b1808',
  frameInlay: '#d4aa60',
  frameBrass: '#e5c17b',
  coordInk: '#fff7e4',
  furrow: FURROW,
  whiteOutline: '#352110',
  lastOnBlack: '#ffe494',
  lastOnWhite: '#962912',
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
  overlayBackdrop: 'rgba(31, 18, 7, 0.56)',
  overlayStatBg: '#fff7e8',
  overlayStatBorder: '#6d4827',
  overlayGoalInk: '#7a3507',
  overlayDoneInk: '#1c5434',
  overlayRankInk: '#8c2b10',
  overlayLinkHover: '#8c2b10',
  panelBg: '#fff7e8',
  panelBorder: '#6d4827',
  confirmBg: '#fff6e5',
  confirmBorder: '#4a2c14',
  confirmShadow: '#2b1808',
  hoverBlack: 'rgba(24, 20, 17, 0.88)',
  hoverWhite: 'rgba(255, 254, 249, 0.92)',
  aimCrossDark: '#241407',
  aimCrossLight: '#fff9eb',
  nopeRing: '#fff2ec',
  nopeUnder: '#331018',
  stoneRingLight: '#fffef9',
  stoneRingDark: '#352110',
  specularBlack: 'rgba(255, 248, 236, 0.22)',
  specularWhite: 'rgba(255, 255, 255, 0.92)',
  lastInnerShadow: 'rgba(31, 18, 7, 0.3)',
  turnActiveBg: '#f5e3c2',
  turnActiveBorder: '#8c2b10',
} as const

/** Game-over accidental-tap shield duration (≥400ms). */
export const OVERLAY_SHIELD_MS = 400

/** Outer walnut frame thickness in grid-cell units (holds A–O / 1–15 coordinate inlays cleanly). */
export const KAYA_FRAME = 0.56

/**
 * Distance from board outer edge (0) to outer grid line (index 0 / size-1) in grid-cell units.
 * With stone radius 0.43 (86% of cell pitch), outer stone edges stop at 1.18 - 0.43 = 0.75,
 * leaving 0.19 full cells of Kaya wood clearance inside KAYA_FRAME (0.56) -> 0px frame clipping.
 */
export const KAYA_EDGE_UNITS = 1.18

/** Stone diameter as a percentage of one grid cell pitch. */
export const KAYA_STONE_PCT = 86

/** Column labels A–O for 15×15 board. */
const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'] as const

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard']

export const DIFFICULTY_CONFIGS: Record<
  Difficulty,
  { label: string; shortLabel: string; summary: string }
> = {
  easy: { label: 'Easy', shortLabel: 'Easy', summary: 'Relaxed openings · forgiving defense' },
  medium: { label: 'Medium', shortLabel: 'Med', summary: 'Balanced tactics · blocks open fours' },
  hard: { label: 'Hard', shortLabel: 'Hard', summary: '2-ply attack · forks & forced four-chains' },
}

export function nextDifficultyTier(d: Difficulty): Difficulty | null {
  if (d === 'easy') return 'medium'
  if (d === 'medium') return 'hard'
  return null
}

/** Total board span in grid-cell units. */
export function kayaBoardUnits(size: number): number {
  return size - 1 + 2 * KAYA_EDGE_UNITS
}

/** Grid line `k` (0..size-1) position as percentage of board width/height. */
export function kayaPointPct(k: number, size: number): number {
  return ((KAYA_EDGE_UNITS + k) / kayaBoardUnits(size)) * 100
}

/** Button grid inset percentage so cell `(r, c)` is centered directly on grid intersection `(c, r)`. */
export function kayaGridInsetPct(size: number): number {
  return ((KAYA_EDGE_UNITS - 0.5) / kayaBoardUnits(size)) * 100
}

/** Nearest intersection index from board-relative pixel coordinates (x, y) on a (w × h) board. */
export function nearestKayaPoint(x: number, y: number, w: number, h: number, size: number): number | null {
  if (!(w > 0) || !(h > 0) || !(x >= 0) || !(y >= 0) || x > w || y > h) return null
  const n = kayaBoardUnits(size)
  const clamp = (v: number) => Math.max(0, Math.min(size - 1, Math.round(v)))
  const c = clamp((x / w) * n - KAYA_EDGE_UNITS)
  const r = clamp((y / h) * n - KAYA_EDGE_UNITS)
  return r * size + c
}

/** Format flat index as algebraic board coordinate (e.g. center 112 -> "H8", 0 -> "A1"). */
export function formatCoord(index: number, size: number): string {
  const r = Math.floor(index / size)
  const c = index % size
  const col = COL_LABELS[c] ?? String(c + 1)
  return `${col}${r + 1}`
}

/** Clamp Arrow-key movement across the 15×15 intersection grid. */
export function stepGridIndex(index: number, dr: number, dc: number, size: number): number {
  const r = Math.max(0, Math.min(size - 1, Math.floor(index / size) + dr))
  const c = Math.max(0, Math.min(size - 1, (index % size) + dc))
  return r * size + c
}

/** Spherical 3D stone gradient (Nachi slate black / Hamaguri clamshell white). */
export function stoneBackground(color: 1 | 2): string {
  const c = color === 1 ? STONE.black : STONE.white
  return `radial-gradient(circle at 33% 27%, ${c.hi} 0%, ${c.body} 32%, ${c.body} 78%, ${c.rim} 100%)`
}

/** Stone grounded drop shadow + crisp contour rim for instant legibility on Kaya wood. */
export function stoneShadow(color: 1 | 2): string {
  return color === 1
    ? '0 2px 1px rgba(24,14,6,0.52), 0 3px 6px rgba(24,14,6,0.34), inset 0 -2px 3px rgba(255,244,224,0.14)'
    : '0 2px 1px rgba(24,14,6,0.44), 0 3px 6px rgba(24,14,6,0.28), inset 0 0 0 1.25px rgba(53,33,16,0.72), inset 0 -2px 3px rgba(172,123,56,0.26)'
}

/** Traditional 5 hoshi star points on 15×15 board: (3,3), (11,3), (7,7), (3,11), (11,11). */
function starPoints(size: number): [number, number][] {
  const q = Math.round((size - 1) / 4) - 1
  const m = (size - 1) / 2
  return [
    [q, q],
    [size - 1 - q, q],
    [m, m],
    [q, size - 1 - q],
    [size - 1 - q, size - 1 - q],
  ]
}

/** Subtle vertical Kaya woodgrain paths (deterministic, zero randomness, zero muddy speckles). */
const KAYA_GRAINS = Array.from({ length: 18 }, (_, i) => {
  const frac = (i + 0.5) / 18
  const sway = ((i * 7) % 5 - 2) * 0.045
  return { frac, sway, w: i % 3 === 0 ? 0.032 : 0.02 }
})

/** Garden Kaya Tea-House Board SVG: mitered walnut tray, sunlit Kaya grain, crisp grid, 5 hoshi, optional A–O/1–15 coords. */
export const BoardArt = memo(function BoardArt({
  size,
  showCoords = true,
}: {
  size: number
  showCoords?: boolean
}) {
  const n = kayaBoardUnits(size)
  const inner = n - 2 * KAYA_FRAME
  const start = KAYA_EDGE_UNITS
  const end = KAYA_EDGE_UNITS + size - 1

  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
      data-testid="gomoku-board-art"
    >
      <defs>
        <linearGradient id="gm-walnut" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={KAYA_COLORS.frameTop} />
          <stop offset="1" stopColor={KAYA_COLORS.frameBottom} />
        </linearGradient>
        <radialGradient id="gm-kaya" cx="0.48" cy="0.44" r="0.72">
          <stop offset="0" stopColor={KAYA_COLORS.kayaCenter} />
          <stop offset="1" stopColor={KAYA_COLORS.kayaEdge} />
        </radialGradient>
        <clipPath id="gm-kaya-clip">
          <rect x={KAYA_FRAME} y={KAYA_FRAME} width={inner} height={inner} rx="0.16" />
        </clipPath>
      </defs>

      {/* Outer mitered walnut tea-house frame */}
      <rect x="0" y="0" width={n} height={n} rx="0.38" fill="url(#gm-walnut)" />
      {/* Subtle miter joints at the 4 frame corners */}
      <g stroke={KAYA_COLORS.frameEdge} strokeWidth="0.03" opacity="0.55">
        <line x1="0.12" y1="0.12" x2={KAYA_FRAME} y2={KAYA_FRAME} />
        <line x1={n - 0.12} y1="0.12" x2={n - KAYA_FRAME} y2={KAYA_FRAME} />
        <line x1="0.12" y1={n - 0.12} x2={KAYA_FRAME} y2={n - KAYA_FRAME} />
        <line x1={n - 0.12} y1={n - 0.12} x2={n - KAYA_FRAME} y2={n - KAYA_FRAME} />
      </g>
      {/* Warm brass corner rivets */}
      {[
        [0.24, 0.24],
        [n - 0.24, 0.24],
        [0.24, n - 0.24],
        [n - 0.24, n - 0.24],
      ].map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="0.068"
          fill={KAYA_COLORS.frameBrass}
          stroke={KAYA_COLORS.frameEdge}
          strokeWidth="0.025"
          opacity="0.82"
        />
      ))}

      {/* Sunlit Kaya playing field + golden inlay trim + recessed bevel */}
      <rect
        x={KAYA_FRAME}
        y={KAYA_FRAME}
        width={inner}
        height={inner}
        rx="0.16"
        fill="url(#gm-kaya)"
        stroke={KAYA_COLORS.frameEdge}
        strokeWidth="0.06"
      />
      {/* Delicate straight-grain Kaya wood lines (clipped inside playing bed) */}
      <g clipPath="url(#gm-kaya-clip)" fill="none" stroke={KAYA_COLORS.kayaGrain} opacity="0.22">
        {KAYA_GRAINS.map((g, idx) => {
          const x = KAYA_FRAME + g.frac * inner
          return (
            <path
              key={idx}
              d={`M${x.toFixed(3)} ${KAYA_FRAME} Q${(x + g.sway).toFixed(3)} ${(n * 0.35).toFixed(2)} ${(x - g.sway * 0.6).toFixed(3)} ${(n * 0.7).toFixed(2)} T${x.toFixed(3)} ${(n - KAYA_FRAME).toFixed(3)}`}
              strokeWidth={g.w}
            />
          )
        })}
      </g>
      {/* Subtle golden inner inlay border around Kaya field */}
      <rect
        x={KAYA_FRAME + 0.04}
        y={KAYA_FRAME + 0.04}
        width={inner - 0.08}
        height={inner - 0.08}
        rx="0.12"
        fill="none"
        stroke={KAYA_COLORS.frameInlay}
        strokeWidth="0.032"
        opacity="0.6"
      />

      {/* Crisp 15×15 sumi-espresso grid lines (heavier outer boundary) */}
      <g fill="none" stroke={FURROW} strokeLinecap="square" data-testid="gomoku-grid">
        {Array.from({ length: size }, (_, k) => {
          const p = start + k
          const w = k === 0 || k === size - 1 ? 0.075 : 0.044
          return (
            <g key={k}>
              <line x1={start} y1={p} x2={end} y2={p} strokeWidth={w} />
              <line x1={p} y1={start} x2={p} y2={end} strokeWidth={w} />
            </g>
          )
        })}
      </g>

      {/* Five hoshi star points */}
      <g fill={FURROW} data-testid="gomoku-hoshi">
        {starPoints(size).map(([c, r]) => (
          <circle key={`${c}-${r}`} cx={start + c} cy={start + r} r="0.118" />
        ))}
      </g>

      {/* Optional crisp A–O / 1–15 coordinate inlays along the walnut frame rails */}
      {showCoords && (
        <g
          data-testid="gomoku-coords"
          fill={KAYA_COLORS.coordInk}
          fontSize="0.33"
          fontWeight="700"
          textAnchor="middle"
          dominantBaseline="central"
          style={{ fontFamily: 'var(--font-ui), system-ui, sans-serif' }}
        >
          {Array.from({ length: size }, (_, k) => {
            const p = start + k
            const col = COL_LABELS[k] ?? String(k + 1)
            const row = String(k + 1)
            return (
              <g key={`coord-${k}`}>
                <text x={p} y={KAYA_FRAME * 0.5}>{col}</text>
                <text x={p} y={n - KAYA_FRAME * 0.49}>{col}</text>
                <text x={KAYA_FRAME * 0.5} y={p}>{row}</text>
                <text x={n - KAYA_FRAME * 0.49} y={p}>{row}</text>
              </g>
            )
          })}
        </g>
      )}
    </svg>
  )
})

/** 4-point star sparkle path (centered at 0,0, radius 1). */
export const SPARKLE_PATH =
  'M0 -1C0.12 -0.25 0.25 -0.12 1 0C0.25 0.12 0.12 0.25 0 1C-0.12 0.25 -0.25 0.12 -1 0C-0.25 -0.12 -0.12 -0.25 0 -1Z'

const PETAL_PATH = 'M0 -0.3C0.2 -0.2 0.2 0.17 0 0.3C-0.2 0.17 -0.2 -0.2 0 -0.3Z'
const PETAL_FILL = ['#ff9ecb', '#fff3b0', '#c9b6f2', '#fff7e4']

/** Celebratory garden petals bursting around the winning 5-in-a-row line (omitted under reduced-motion). */
export function PetalBurst({
  cx,
  cy,
  delayMs,
  durMs,
}: {
  cx: number
  cy: number
  delayMs: number
  durMs: number
}) {
  return (
    <g data-fx="petals">
      {petalBits().map((p, k) => {
        const rad = (p.angle * Math.PI) / 180
        const x1 = cx + Math.cos(rad) * p.dist
        const y1 = cy + Math.sin(rad) * p.dist
        return (
          <path
            key={k}
            d={PETAL_PATH}
            fill={PETAL_FILL[k % PETAL_FILL.length]}
            stroke={KAYA_COLORS.frameEdge}
            strokeWidth="0.03"
            style={
              {
                '--x0': `${cx}px`,
                '--y0': `${cy}px`,
                '--x1': `${x1.toFixed(3)}px`,
                '--y1': `${y1.toFixed(3)}px`,
                '--rot': `${p.angle + 160}deg`,
                opacity: 0,
                animation: `gm-petal ${durMs}ms cubic-bezier(0.2,0.7,0.3,1) ${delayMs + p.delay}ms both`,
              } as CSSProperties
            }
          />
        )
      })}
    </g>
  )
}
