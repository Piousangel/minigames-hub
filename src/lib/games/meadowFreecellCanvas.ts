/**
 * Meadow FreeCell — High-DPI Botanical 52-Card Solitaire Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety invariants:
 * - Frame delta `dt` is clamped in `[0, 0.05]` and every effect elapsed delta is clamped `>= 0`.
 * - Progress values are clamped in `[0, 1]` and future-staggered items (`now < t0`) wait cleanly.
 * - Every rounded-rect width/height/radius is guarded `>= 0` and every circle radius `>= 0.5`.
 * - Bottom hint pill & floating score badges dynamically size via `ctx.measureText()` with
 *   generous padding and edge-clamping so text never clips or grazes canvas borders.
 */

import {
  FREECELL_KEYS,
  RANK_LBL,
  SUITS,
  canExecuteMove,
  isValidRun,
  makeCard,
  type FreecellCard,
  type FreecellState,
  type MoveDest,
  type MoveDescriptor,
  type MoveSource,
  type SuitIndex,
} from './meadowFreecell'

const TAU = Math.PI * 2
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

export interface SlotRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface CascadeColRect extends SlotRect {
  readonly step: number
}

export interface FreecellLayout {
  readonly stageW: number
  readonly stageH: number
  readonly narrow: boolean
  readonly cw: number
  readonly ch: number
  readonly cwTop: number
  readonly chTop: number
  readonly ox: number
  readonly topY: number
  readonly cascTopY: number
  readonly maxBottomY: number
  readonly freecellRects: readonly SlotRect[]
  readonly foundationRects: readonly SlotRect[]
  readonly cascadeCols: readonly CascadeColRect[]
  readonly leftGap: number
  readonly rightGap: number
  readonly bottomClearance: number
}

export interface FlightAnim {
  readonly card: FreecellCard
  readonly x0: number
  readonly y0: number
  readonly w0: number
  readonly h0: number
  readonly x1: number
  readonly y1: number
  readonly w1: number
  readonly h1: number
  readonly t0: number
  readonly dur: number
}

export interface RingAnim {
  readonly x: number
  readonly y: number
  readonly color: string
  readonly t0: number
  readonly dur: number
  readonly r0: number
  readonly r1: number
}

export interface ParticleAnim {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly r: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface PopupAnim {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface WinCardAnim {
  readonly card: FreecellCard
  x: number
  y: number
  readonly w: number
  readonly h: number
  readonly vx: number
  vy: number
  readonly t0: number
  lastNow: number
}

export interface FreecellAnimStore {
  shakeCardId: number
  shakeT0: number
  flights: FlightAnim[]
  rings: RingAnim[]
  particles: ParticleAnim[]
  popups: PopupAnim[]
  winCards: WinCardAnim[]
}

export interface DragState {
  readonly pointerId: number
  readonly src: MoveSource
  readonly cards: readonly FreecellCard[]
  readonly startX: number
  readonly startY: number
  curX: number
  curY: number
  readonly offX: number
  readonly offY: number
  active: boolean
  hoverDst: MoveDest | null
}

export interface CursorSlot {
  readonly type: 'freecell' | 'cascade'
  readonly index: number
}

export type HitTarget =
  | { readonly type: 'freecell'; readonly index: number; readonly cards: readonly FreecellCard[]; readonly rect: SlotRect }
  | { readonly type: 'empty_freecell'; readonly index: number; readonly rect: SlotRect }
  | { readonly type: 'foundation'; readonly index: number; readonly rect: SlotRect }
  | { readonly type: 'empty_cascade'; readonly index: number; readonly rect: SlotRect }
  | {
      readonly type: 'cascade'
      readonly index: number
      readonly cardIndex: number
      readonly cards: readonly FreecellCard[]
      readonly validRun: boolean
      readonly rect: SlotRect
    }

export interface DrawFreecellStageInput {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: FreecellLayout
  readonly dpr: number
  readonly now: number
  readonly dt: number
  readonly state: FreecellState
  readonly fourColor: boolean
  readonly selected: MoveSource | null
  readonly cursor: CursorSlot
  readonly cursorVisible: boolean
  readonly canvasFocused: boolean
  readonly hintMove: MoveDescriptor | null
  readonly hintUntil: number
  readonly drag: DragState | null
  readonly reduced: boolean
  readonly anims: FreecellAnimStore
}

export function computeFreecellLayout(
  stageW: number,
  stageH: number,
  state: Pick<FreecellState, 'maxFreecells' | 'cascades'>,
): FreecellLayout {
  const w = Math.max(260, Math.floor(stageW))
  const h = Math.max(260, Math.floor(stageH))
  const narrow = w < 440
  const px = narrow ? 4 : 12
  const gx = narrow ? 3 : 8
  const availW = Math.max(230, w - px * 2)

  const cw = clamp(Math.floor((availW - gx * 7) / 8), 32, 78)
  const aspect = narrow ? 1.4 : 1.34
  const ch = Math.round(cw * aspect)
  const rowW = cw * 8 + gx * 7
  const ox = Math.floor((w - rowW) / 2)

  const fcCount = state.maxFreecells
  const topY = narrow ? 8 : 10
  const topSlots = fcCount + 4
  const topGap = narrow ? (fcCount === 5 ? 2 : 3) : fcCount === 5 ? 6 : 8
  const midGap = narrow ? (fcCount === 5 ? 4 : 5) : fcCount === 5 ? 10 : 14
  const cwTop =
    fcCount === 4 && narrow
      ? cw
      : clamp(Math.floor((availW - topGap * (topSlots - 2) - midGap) / topSlots), 28, cw)
  const chTop = Math.round(cwTop * aspect)
  const topW = cwTop * topSlots + topGap * (topSlots - 2) + midGap
  const tox = Math.floor((w - topW) / 2)

  const freecellRects: SlotRect[] = []
  for (let i = 0; i < fcCount; i++) {
    freecellRects.push({ x: tox + i * (cwTop + topGap), y: topY, w: cwTop, h: chTop })
  }
  const foundStartX = tox + fcCount * cwTop + (fcCount - 1) * topGap + midGap
  const foundationRects: SlotRect[] = []
  for (let i = 0; i < 4; i++) {
    foundationRects.push({ x: foundStartX + i * (cwTop + topGap), y: topY, w: cwTop, h: chTop })
  }

  const cascTopY = topY + chTop + (narrow ? 10 : 12)
  const footerReserve = narrow ? 24 : 26
  const maxBottomY = h - footerReserve
  const normalStep = Math.round(ch * (narrow ? 0.38 : 0.28))
  const minStep = narrow ? 13 : 17
  const cascadeCols: CascadeColRect[] = []

  for (let c = 0; c < 8; c++) {
    const len = state.cascades[c].length
    const x = ox + c * (cw + gx)
    let step = normalStep
    if (len > 1) {
      const availH = Math.max(24, maxBottomY - cascTopY - ch)
      if (availH < (len - 1) * normalStep) {
        step = Math.max(minStep, Math.floor(availH / (len - 1)))
      }
    }
    cascadeCols.push({ x, y: cascTopY, w: cw, h: ch, step })
  }

  return {
    stageW: w,
    stageH: h,
    narrow,
    cw,
    ch,
    cwTop,
    chTop,
    ox,
    topY,
    cascTopY,
    maxBottomY,
    freecellRects,
    foundationRects,
    cascadeCols,
    leftGap: Math.min(ox, tox),
    rightGap: Math.min(w - (ox + rowW), w - (tox + topW)),
    bottomClearance: Math.max(0, h - maxBottomY),
  }
}

export function getSlotRect(
  layout: FreecellLayout,
  loc: MoveSource | MoveDest,
): SlotRect | null {
  if (loc.type === 'freecell') return layout.freecellRects[loc.index] ?? null
  if (loc.type === 'foundation') return layout.foundationRects[loc.index] ?? null
  if (loc.type === 'cascade') {
    const col = layout.cascadeCols[loc.index]
    if (!col) return null
    const ci = 'cardIndex' in loc && typeof loc.cardIndex === 'number' ? loc.cardIndex : 0
    return { x: col.x, y: col.y + Math.max(0, ci) * col.step, w: col.w, h: col.h }
  }
  return null
}

export function hitTestFreecellStage(
  layout: FreecellLayout,
  state: FreecellState,
  px: number,
  py: number,
): HitTarget | null {
  for (let i = 0; i < state.maxFreecells; i++) {
    const r = layout.freecellRects[i]
    if (r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      const card = state.freecells[i]
      return card
        ? { type: 'freecell', index: i, cards: [card], rect: r }
        : { type: 'empty_freecell', index: i, rect: r }
    }
  }
  for (let s = 0; s < 4; s++) {
    const r = layout.foundationRects[s]
    if (r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      return { type: 'foundation', index: s, rect: r }
    }
  }
  for (let ci = 0; ci < 8; ci++) {
    const col = state.cascades[ci]
    const cr = layout.cascadeCols[ci]
    if (!cr || px < cr.x || px > cr.x + cr.w) continue
    if (col.length === 0) {
      if (py >= cr.y && py <= cr.y + cr.h) {
        return { type: 'empty_cascade', index: ci, rect: { x: cr.x, y: cr.y, w: cr.w, h: cr.h } }
      }
      continue
    }
    for (let i = col.length - 1; i >= 0; i--) {
      const cy = cr.y + i * cr.step
      const hitH = i === col.length - 1 ? cr.h : cr.step
      if (py >= cy && py <= cy + hitH) {
        const slice = col.slice(i)
        return {
          type: 'cascade',
          index: ci,
          cardIndex: i,
          cards: slice,
          validRun: isValidRun(slice),
          rect: { x: cr.x, y: cy, w: cr.w, h: cr.h },
        }
      }
    }
  }
  return null
}

export function findDropDestination(
  layout: FreecellLayout,
  state: FreecellState,
  drag: DragState,
): MoveDest | null {
  const cx = drag.curX - drag.offX + layout.cw / 2
  const cy = drag.curY - drag.offY + layout.ch / 2
  let best: MoveDest | null = null
  let bestDist2 = 1e9

  const check = (dst: MoveDest, r: SlotRect | undefined) => {
    if (!r || !canExecuteMove(state, drag.src, dst)) return
    const dx = Math.abs(cx - (r.x + r.w / 2))
    const dy = Math.abs(cy - (r.y + r.h / 2))
    if (dx <= r.w * 0.88 && dy <= r.h * 0.98) {
      const d2 = dx * dx + dy * dy
      if (d2 < bestDist2) {
        bestDist2 = d2
        best = dst
      }
    }
  }

  for (let s = 0; s < 4; s++) check({ type: 'foundation', index: s }, layout.foundationRects[s])
  for (let i = 0; i < state.maxFreecells; i++) check({ type: 'freecell', index: i }, layout.freecellRects[i])
  for (let ci = 0; ci < 8; ci++) {
    const cr = layout.cascadeCols[ci]
    if (!cr) continue
    const topY = cr.y + Math.max(0, state.cascades[ci].length - 1) * cr.step
    check({ type: 'cascade', index: ci }, { x: cr.x, y: topY, w: cr.w, h: cr.h })
  }
  return best
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const sw = Math.max(0, w)
  const sh = Math.max(0, h)
  const sr = Math.max(0, Math.min(r || 0, sw / 2, sh / 2))
  ctx.beginPath()
  ctx.moveTo(x + sr, y)
  ctx.arcTo(x + sw, y, x + sw, y + sh, sr)
  ctx.arcTo(x + sw, y + sh, x, y + sh, sr)
  ctx.arcTo(x, y + sh, x, y, sr)
  ctx.arcTo(x, y, x + sw, y, sr)
  ctx.closePath()
}

function circlePath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU)
}

function suitColor(suit: SuitIndex, fourColor: boolean): string {
  return fourColor ? SUITS[suit].col4 : SUITS[suit].col2
}

/** Crisp colorblind-safe vector suit pips (Spade, Heart, Clover-Club, Diamond). */
function drawSuitPip(
  ctx: CanvasRenderingContext2D,
  suit: SuitIndex,
  cx: number,
  cy: number,
  r: number,
  color: string,
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = color
  const s = Math.max(1.5, r)

  if (suit === 0) {
    // Botanical Spade leaf + stem
    ctx.beginPath()
    ctx.moveTo(0, -s)
    ctx.bezierCurveTo(s * 0.95, -s * 0.12, s * 1.05, s * 0.65, s * 0.36, s * 0.68)
    ctx.bezierCurveTo(s * 0.14, s * 0.68, s * 0.04, s * 0.5, 0, s * 0.36)
    ctx.bezierCurveTo(-s * 0.04, s * 0.5, -s * 0.14, s * 0.68, -s * 0.36, s * 0.68)
    ctx.bezierCurveTo(-s * 1.05, s * 0.65, -s * 0.95, -s * 0.12, 0, -s)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(0, s * 0.22)
    ctx.lineTo(s * 0.36, s)
    ctx.lineTo(-s * 0.36, s)
    ctx.closePath()
    ctx.fill()
  } else if (suit === 1) {
    // Heart
    ctx.beginPath()
    ctx.moveTo(0, s * 0.96)
    ctx.bezierCurveTo(-s * 1.05, s * 0.25, -s * 1.02, -s * 0.72, -s * 0.44, -s * 0.85)
    ctx.bezierCurveTo(-s * 0.15, -s * 0.9, -s * 0.02, -s * 0.64, 0, -s * 0.44)
    ctx.bezierCurveTo(s * 0.02, -s * 0.64, s * 0.15, -s * 0.9, s * 0.44, -s * 0.85)
    ctx.bezierCurveTo(s * 1.02, -s * 0.72, s * 1.05, s * 0.25, 0, s * 0.96)
    ctx.fill()
  } else if (suit === 2) {
    // Three-leaf botanical clover Club + stem
    const lr = s * 0.44
    circlePath(ctx, 0, -s * 0.44, lr)
    ctx.fill()
    circlePath(ctx, -s * 0.46, s * 0.12, lr)
    ctx.fill()
    circlePath(ctx, s * 0.46, s * 0.12, lr)
    ctx.fill()
    circlePath(ctx, 0, -s * 0.04, s * 0.24)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(0, s * 0.14)
    ctx.lineTo(s * 0.34, s)
    ctx.lineTo(-s * 0.34, s)
    ctx.closePath()
    ctx.fill()
  } else {
    // Diamond
    ctx.beginPath()
    ctx.moveTo(0, -s)
    ctx.lineTo(s * 0.78, 0)
    ctx.lineTo(0, s)
    ctx.lineTo(-s * 0.78, 0)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

interface DrawCardOpts {
  readonly fourColor: boolean
  readonly lifted?: boolean
  readonly selected?: boolean
  readonly hint?: boolean
  readonly now: number
  readonly reduced: boolean
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  card: FreecellCard,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawCardOpts,
): void {
  const rad = Math.max(4, Math.min(8, w * 0.13))
  const col = suitColor(card.suit, opts.fourColor)
  const compact = w < 52

  ctx.save()

  // Ground shadow
  roundRectPath(ctx, x + (opts.lifted ? 3 : 1), y + (opts.lifted ? 6 : 2), w, h, rad)
  ctx.fillStyle = opts.lifted ? 'rgba(18,36,22,0.28)' : 'rgba(20,38,24,0.14)'
  ctx.fill()

  // Warm parchment card face
  const grad = ctx.createLinearGradient(x, y, x + w, y + h)
  grad.addColorStop(0, '#fffef9')
  grad.addColorStop(0.7, '#faf5e8')
  grad.addColorStop(1, '#f0e7d1')
  roundRectPath(ctx, x, y, w, h, rad)
  ctx.fillStyle = grad
  ctx.fill()

  // Top suit accent stripe (color-coded & clipped inside rounded top edge)
  ctx.save()
  roundRectPath(ctx, x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1), rad)
  ctx.clip()
  ctx.fillStyle = col
  ctx.globalAlpha = 0.9
  ctx.fillRect(x, y, w, compact ? 2.2 : 3)
  ctx.restore()

  // Card border
  roundRectPath(ctx, x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1), rad)
  ctx.strokeStyle = opts.selected ? '#c9820e' : '#bfb49a'
  ctx.lineWidth = opts.selected ? 2 : 1
  ctx.stroke()

  // Top-left rank & top-right suit pip
  const lbl = RANK_LBL[card.rank]
  const rankFont = compact
    ? lbl === '10'
      ? Math.max(9.5, Math.round(w * 0.27))
      : Math.max(10.5, Math.round(w * 0.31))
    : Math.min(18, Math.round(w * 0.24))
  const topOff = compact ? 3.5 : 4.5
  const sidePad = compact ? 2.6 : 5

  ctx.fillStyle = col
  ctx.font = `800 ${rankFont}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(lbl, x + sidePad, y + topOff)

  const pipR = compact ? Math.max(3.6, w * 0.12) : Math.min(7, w * 0.095)
  drawSuitPip(ctx, card.suit, x + w - sidePad - pipR * 0.85, y + topOff + rankFont * 0.48, pipR, col)

  // Center botanical medallion / suit crest
  const midY = y + h * (compact ? 0.63 : 0.57)
  const centerR = compact ? w * 0.26 : Math.min(19, w * 0.24)
  if (!compact) {
    roundRectPath(
      ctx,
      x + 4.5,
      y + topOff + rankFont + 3,
      Math.max(0, w - 9),
      Math.max(0, h - topOff - rankFont - 8),
      Math.max(2, rad - 3),
    )
    ctx.fillStyle = SUITS[card.suit].tint
    ctx.globalAlpha = 0.54
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.strokeStyle = 'rgba(180,168,140,0.45)'
    ctx.lineWidth = 0.8
    ctx.stroke()
  }

  if (card.rank === 1) {
    circlePath(ctx, x + w / 2, midY, centerR * 1.15)
    ctx.fillStyle = SUITS[card.suit].tint
    ctx.fill()
    ctx.strokeStyle = col
    ctx.globalAlpha = 0.36
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.globalAlpha = 1
    drawSuitPip(ctx, card.suit, x + w / 2, midY, centerR * 0.9, col)
  } else if (card.rank >= 11) {
    const courtR = centerR * 0.8
    drawSuitPip(ctx, card.suit, x + w / 2, midY + (compact ? 2 : 4.5), courtR, col)
    ctx.fillStyle = '#d4931d'
    const crownY = midY - courtR - (compact ? 2.4 : 3.8)
    for (let k = -1; k <= 1; k++) {
      circlePath(ctx, x + w / 2 + k * (compact ? 3.8 : 6.5), crownY + Math.abs(k) * 1.3, compact ? 1.4 : 2.1)
      ctx.fill()
    }
  } else {
    drawSuitPip(ctx, card.suit, x + w / 2, midY, centerR * 0.88, col)
  }

  // Bottom-right corner index on wide desktop cards
  if (!compact && w >= 62) {
    ctx.fillStyle = col
    ctx.globalAlpha = 0.82
    ctx.font = `700 ${Math.round(rankFont * 0.78)}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText(lbl, x + w - 4.5, y + h - 3.5)
    ctx.globalAlpha = 1
  }

  // Selection or Hint halo
  if (opts.selected) {
    roundRectPath(ctx, x - 1, y - 1, w + 2, h + 2, rad + 1)
    ctx.strokeStyle = '#fff3b8'
    ctx.lineWidth = 3.2
    ctx.stroke()
    ctx.strokeStyle = '#d4820a'
    ctx.lineWidth = 2
    ctx.stroke()
  } else if (opts.hint) {
    const pulse = opts.reduced ? 0.92 : 0.5 + 0.45 * Math.abs(Math.sin(opts.now * 0.007))
    roundRectPath(ctx, x - 1, y - 1, w + 2, h + 2, rad + 1)
    ctx.strokeStyle = `rgba(26,144,82,${pulse.toFixed(2)})`
    ctx.lineWidth = 3
    ctx.stroke()
  }

  ctx.restore()
}

function drawWell(
  ctx: CanvasRenderingContext2D,
  r: SlotRect,
  kind: 'freecell' | 'foundation' | 'cascade',
  idx: number,
  fourColor: boolean,
  gold: boolean,
  hint: boolean,
  cursorHere: boolean,
  dropHere: boolean,
  now: number,
  reduced: boolean,
): void {
  const rad = Math.max(4, Math.min(8, r.w * 0.13))
  ctx.save()
  roundRectPath(ctx, r.x, r.y, r.w, r.h, rad)

  if (gold) {
    const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h)
    g.addColorStop(0, '#fdf5dc')
    g.addColorStop(1, '#f4df9e')
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = '#c88714'
    ctx.lineWidth = 2
    ctx.stroke()
    roundRectPath(ctx, r.x + 2.5, r.y + 2.5, Math.max(0, r.w - 5), Math.max(0, r.h - 5), Math.max(2, rad - 2))
    ctx.strokeStyle = 'rgba(200,135,20,0.45)'
    ctx.lineWidth = 1
    ctx.stroke()
  } else {
    ctx.fillStyle = kind === 'foundation' ? 'rgba(255,254,247,0.62)' : 'rgba(42,74,48,0.08)'
    ctx.fill()
    ctx.strokeStyle = kind === 'foundation' ? 'rgba(130,152,118,0.72)' : 'rgba(116,142,110,0.58)'
    ctx.lineWidth = 1.25
    ctx.stroke()
  }

  if (kind === 'foundation') {
    ctx.globalAlpha = 0.28
    drawSuitPip(ctx, idx as SuitIndex, r.x + r.w / 2, r.y + r.h * 0.54, Math.min(r.w * 0.26, 16), suitColor(idx as SuitIndex, fourColor))
    ctx.globalAlpha = 0.62
    ctx.fillStyle = '#4a5f48'
    ctx.font = `700 ${Math.max(9, Math.round(r.w * 0.22))}px Georgia,serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText('A', r.x + r.w / 2, r.y + 3.5)
  } else if (kind === 'freecell') {
    ctx.fillStyle = gold ? '#8c5200' : 'rgba(54,80,54,0.56)'
    ctx.font = `700 ${Math.max(9, Math.round(r.w * (gold ? 0.27 : 0.23)))}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(gold ? '★' : r.w >= 50 ? FREECELL_KEYS[idx] : 'FC', r.x + r.w / 2, r.y + r.h * 0.45)
    if (gold && r.w >= 30) {
      ctx.font = `800 ${Math.max(7.5, Math.round(r.w * 0.18))}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`
      ctx.fillText(r.w >= 48 ? 'GOLD' : '5TH', r.x + r.w / 2, r.y + r.h * 0.74)
    }
  } else {
    ctx.fillStyle = 'rgba(58,86,60,0.42)'
    ctx.font = `700 ${Math.max(9, Math.round(r.w * 0.24))}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(idx + 1), r.x + r.w / 2, r.y + r.h * 0.5)
  }

  if (dropHere) {
    roundRectPath(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, rad + 1)
    ctx.strokeStyle = '#1e8a4c'
    ctx.lineWidth = 2.6
    ctx.stroke()
  } else if (hint) {
    const pulse = reduced ? 0.92 : 0.5 + 0.45 * Math.abs(Math.sin(now * 0.007))
    roundRectPath(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, rad + 1)
    ctx.strokeStyle = `rgba(214,132,12,${pulse.toFixed(2)})`
    ctx.lineWidth = 3
    ctx.stroke()
  }

  if (cursorHere) {
    ctx.setLineDash([4, 2.5])
    roundRectPath(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, rad + 2)
    ctx.strokeStyle = '#185938'
    ctx.lineWidth = 2.2
    ctx.stroke()
    ctx.setLineDash([])
  }

  ctx.restore()
}

export function spawnFreecellParticles(
  anims: FreecellAnimStore,
  x: number,
  y: number,
  count: number,
  colors: readonly string[],
  now: number,
): void {
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.4
    const sp = 42 + Math.random() * 110
    anims.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 42,
      r: 2.2 + Math.random() * 2.2,
      color: colors[i % colors.length],
      t0: now,
      dur: 380 + Math.random() * 220,
    })
  }
}

export function spawnWinWaterfall(
  anims: FreecellAnimStore,
  layout: FreecellLayout,
  now: number,
): void {
  anims.winCards = []
  for (let r = 13; r >= 1; r--) {
    for (let s = 0; s < 4; s++) {
      const fr = layout.foundationRects[s]
      if (!fr) continue
      const idx = (13 - r) * 4 + s
      const dl = idx * 45
      anims.winCards.push({
        card: makeCard(s as SuitIndex, r),
        x: fr.x,
        y: fr.y,
        w: fr.w,
        h: fr.h,
        vx: (s < 2 ? -1 : 1) * (85 + (idx % 5) * 30) - 36,
        vy: -105 - (idx % 4) * 42,
        t0: now + dl,
        lastNow: now + dl,
      })
    }
  }
}

/**
 * Draws the entire Meadow FreeCell stage and returns `true` if another animation frame is needed.
 */
export function drawFreecellStage(input: DrawFreecellStageInput): boolean {
  const {
    ctx,
    layout,
    dpr,
    now,
    state,
    fourColor,
    selected,
    cursor,
    cursorVisible,
    canvasFocused,
    hintMove,
    hintUntil,
    drag,
    reduced,
    anims,
  } = input

  const w = layout.stageW
  const h = layout.stageH

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  // Sunlit botanical parchment-sage table backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.2, 20, w * 0.5, h * 0.55, Math.max(w, h) * 0.85)
  bg.addColorStop(0, '#f3f6ea')
  bg.addColorStop(1, '#dce5cf')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  roundRectPath(ctx, 4, 4, Math.max(0, w - 8), Math.max(0, h - 8), 12)
  ctx.strokeStyle = 'rgba(130,152,118,0.4)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  // Active flying cards
  const flyingIds = new Set<number>()
  for (let i = anims.flights.length - 1; i >= 0; i--) {
    const fl = anims.flights[i]
    const elapsed = Math.max(0, now - fl.t0)
    const p = clamp(elapsed / Math.max(1, fl.dur), 0, 1)
    if (now >= fl.t0 && p >= 1) {
      anims.flights.splice(i, 1)
    } else {
      flyingIds.add(fl.card.id)
    }
  }

  const dragIds = new Set<number>(drag && drag.active ? drag.cards.map((c) => c.id) : [])

  // Invalid-tap shake offset
  let shakeOffset = 0
  if (anims.shakeCardId >= 0) {
    const p = clamp(Math.max(0, now - anims.shakeT0) / 220, 0, 1)
    if (p >= 1) {
      anims.shakeCardId = -1
    } else if (!reduced) {
      shakeOffset = Math.sin(p * Math.PI * 5) * 4 * (1 - p)
    }
  }

  const hintActive = Boolean(hintMove && now < hintUntil)
  const hintSrc = hintActive ? hintMove!.src : null
  const hintDst = hintActive ? hintMove!.dst : null
  const hoverDst = drag && drag.active ? drag.hoverDst : null
  const showReticle = cursorVisible && canvasFocused

  // 1. FreeCell wells & cards (4 standard + optional 5th Gold FreeCell)
  for (let i = 0; i < state.maxFreecells; i++) {
    const r = layout.freecellRects[i]
    if (!r) continue
    const isGold = i === 4
    drawWell(
      ctx,
      r,
      'freecell',
      i,
      fourColor,
      isGold,
      Boolean(hintDst && hintDst.type === 'freecell' && hintDst.index === i),
      Boolean(showReticle && cursor.type === 'freecell' && cursor.index === i),
      Boolean(hoverDst && hoverDst.type === 'freecell' && hoverDst.index === i),
      now,
      reduced,
    )
    const card = state.freecells[i]
    if (card && !flyingIds.has(card.id) && !dragIds.has(card.id)) {
      const isSel = Boolean(selected && selected.type === 'freecell' && selected.index === i)
      drawCard(ctx, card, r.x + (anims.shakeCardId === card.id ? shakeOffset : 0), r.y + (isSel ? -3 : 0), r.w, r.h, {
        fourColor,
        selected: isSel,
        hint: Boolean(hintSrc && hintSrc.type === 'freecell' && hintSrc.index === i),
        now,
        reduced,
      })
      if (isGold) {
        roundRectPath(ctx, r.x - 0.5, r.y - 0.5, r.w + 1, r.h + 1, Math.max(4, Math.min(8, r.w * 0.13)))
        ctx.strokeStyle = '#d4931d'
        ctx.lineWidth = 1.8
        ctx.stroke()
      }
    }
  }

  // 2. Four Suit Foundations (A -> K)
  for (let s = 0; s < 4; s++) {
    const r = layout.foundationRects[s]
    if (!r) continue
    const isHintDst = Boolean(hintDst && hintDst.type === 'foundation' && hintDst.index === s)
    drawWell(
      ctx,
      r,
      'foundation',
      s,
      fourColor,
      false,
      isHintDst,
      false,
      Boolean(hoverDst && hoverDst.type === 'foundation' && hoverDst.index === s),
      now,
      reduced,
    )
    let topRank = state.foundations[s]
    while (topRank > 0 && flyingIds.has(s * 13 + (topRank - 1))) {
      topRank--
    }
    if (topRank > 0) {
      drawCard(ctx, makeCard(s as SuitIndex, topRank), r.x, r.y, r.w, r.h, {
        fourColor,
        hint: isHintDst,
        now,
        reduced,
      })
    }
  }

  // 3. Eight Tableau Cascades
  for (let ci = 0; ci < 8; ci++) {
    const col = state.cascades[ci]
    const cr = layout.cascadeCols[ci]
    if (!cr) continue
    const isCursorCol = Boolean(showReticle && cursor.type === 'cascade' && cursor.index === ci)
    const isHintDst = Boolean(hintDst && hintDst.type === 'cascade' && hintDst.index === ci)
    const isDropCol = Boolean(hoverDst && hoverDst.type === 'cascade' && hoverDst.index === ci)

    drawWell(
      ctx,
      { x: cr.x, y: cr.y, w: cr.w, h: cr.h },
      'cascade',
      ci,
      fourColor,
      false,
      col.length === 0 && isHintDst,
      col.length === 0 && isCursorCol,
      col.length === 0 && isDropCol,
      now,
      reduced,
    )

    for (let i = 0; i < col.length; i++) {
      const card = col[i]
      if (flyingIds.has(card.id) || dragIds.has(card.id)) continue
      const cy = cr.y + i * cr.step
      const isSel = Boolean(
        selected &&
          selected.type === 'cascade' &&
          selected.index === ci &&
          i >= (selected.cardIndex ?? col.length - 1),
      )
      const isHintCard =
        Boolean(
          hintSrc &&
            hintSrc.type === 'cascade' &&
            hintSrc.index === ci &&
            i >= (hintSrc.cardIndex ?? col.length - 1),
        ) ||
        (isHintDst && i === col.length - 1)

      drawCard(ctx, card, cr.x + (anims.shakeCardId === card.id ? shakeOffset : 0), cy + (isSel ? -3 : 0), cr.w, cr.h, {
        fourColor,
        selected: isSel,
        hint: isHintCard,
        now,
        reduced,
      })

      if (i === col.length - 1 && isDropCol) {
        roundRectPath(ctx, cr.x - 1, cy - 1, cr.w + 2, cr.h + 2, Math.max(4, Math.min(8, cr.w * 0.13)) + 1)
        ctx.strokeStyle = '#1e8a4c'
        ctx.lineWidth = 2.6
        ctx.stroke()
      }
      if (i === col.length - 1 && isCursorCol) {
        ctx.save()
        ctx.setLineDash([4, 2.5])
        roundRectPath(ctx, cr.x - 2, cy - 2, cr.w + 4, cr.h + 4, Math.max(4, Math.min(8, cr.w * 0.13)) + 2)
        ctx.strokeStyle = '#185938'
        ctx.lineWidth = 2.2
        ctx.stroke()
        ctx.setLineDash([])
        ctx.restore()
      }
    }
  }

  // 4. Flying card animations
  for (let i = 0; i < anims.flights.length; i++) {
    const fl = anims.flights[i]
    if (now < fl.t0) {
      drawCard(ctx, fl.card, fl.x0, fl.y0, fl.w0, fl.h0, { fourColor, now, reduced })
      continue
    }
    const p = clamp(Math.max(0, now - fl.t0) / Math.max(1, fl.dur), 0, 1)
    const ease = 1 - Math.pow(1 - p, 3)
    const x = fl.x0 + (fl.x1 - fl.x0) * ease
    const y = fl.y0 + (fl.y1 - fl.y0) * ease - Math.sin(p * Math.PI) * 10
    const cwNow = fl.w0 + (fl.w1 - fl.w0) * ease
    const chNow = fl.h0 + (fl.h1 - fl.h0) * ease
    drawCard(ctx, fl.card, x, y, cwNow, chNow, { fourColor, lifted: true, now, reduced })
  }

  // 5. Active dragged stack
  if (drag && drag.active) {
    const dragStep = Math.round(layout.ch * (layout.narrow ? 0.34 : 0.28))
    for (let i = 0; i < drag.cards.length; i++) {
      drawCard(
        ctx,
        drag.cards[i],
        drag.curX - drag.offX,
        drag.curY - drag.offY + i * dragStep,
        layout.cw,
        layout.ch,
        { fourColor, lifted: true, selected: i === 0, now, reduced },
      )
    }
  }

  // 6. Victory bouncing card waterfall
  for (let i = anims.winCards.length - 1; i >= 0; i--) {
    const wc = anims.winCards[i]
    if (now < wc.t0) continue
    if (Math.max(0, now - wc.t0) / 1000 > 4.2) {
      anims.winCards.splice(i, 1)
      continue
    }
    const stepDt = Math.max(0, Math.min(0.05, (now - wc.lastNow) / 1000))
    wc.lastNow = now
    wc.x += wc.vx * stepDt
    wc.y += wc.vy * stepDt
    wc.vy += 680 * stepDt
    if (wc.y + wc.h > h - 14) {
      wc.y = h - 14 - wc.h
      wc.vy = -Math.abs(wc.vy) * 0.74
    }
    if (wc.x < -wc.w || wc.x > w + wc.w) {
      anims.winCards.splice(i, 1)
      continue
    }
    drawCard(ctx, wc.card, wc.x, wc.y, wc.w, wc.h, { fourColor, lifted: true, now, reduced })
  }

  // 7. Foundation glow rings
  for (let i = anims.rings.length - 1; i >= 0; i--) {
    const ring = anims.rings[i]
    if (now < ring.t0) continue
    const p = clamp(Math.max(0, now - ring.t0) / Math.max(1, ring.dur), 0, 1)
    if (p >= 1) {
      anims.rings.splice(i, 1)
      continue
    }
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - p) * 0.78
    ctx.strokeStyle = ring.color
    ctx.lineWidth = Math.max(1, 3 * (1 - p))
    circlePath(ctx, ring.x, ring.y, Math.max(0.5, ring.r0 + (ring.r1 - ring.r0) * p))
    ctx.stroke()
    ctx.restore()
  }

  // 8. Celebration particles
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    if (now < pt.t0) continue
    const dtMs = Math.max(0, now - pt.t0)
    const p = clamp(dtMs / Math.max(1, pt.dur), 0, 1)
    if (p >= 1) {
      anims.particles.splice(i, 1)
      continue
    }
    const sec = dtMs / 1000
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - p)
    ctx.fillStyle = pt.color
    circlePath(ctx, pt.x + pt.vx * sec, pt.y + pt.vy * sec + 170 * sec * sec, Math.max(0.5, pt.r * (1 - p * 0.45)))
    ctx.fill()
    ctx.restore()
  }

  // 9. Edge-clamped floating score popups (dynamic measureText pill width)
  for (let i = anims.popups.length - 1; i >= 0; i--) {
    const pp = anims.popups[i]
    if (now < pp.t0) continue
    const p = clamp(Math.max(0, now - pp.t0) / Math.max(1, pp.dur), 0, 1)
    if (p >= 1) {
      anims.popups.splice(i, 1)
      continue
    }
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8))
    ctx.font = '800 12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
    const textW = ctx.measureText(pp.text).width
    const pillW = Math.min(w - 16, textW + 16)
    const pillH = 20
    const pxClamped = clamp(pp.x, pillW / 2 + 8, w - pillW / 2 - 8)
    const py = clamp(pp.y - p * 24, pillH / 2 + 6, h - pillH / 2 - 6)
    roundRectPath(ctx, pxClamped - pillW / 2, py - pillH / 2, pillW, pillH, 10)
    ctx.fillStyle = 'rgba(255,254,247,0.95)'
    ctx.fill()
    ctx.strokeStyle = pp.color
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = pp.color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(pp.text, pxClamped, py + 0.5)
    ctx.restore()
  }

  // 10. Dynamic measureText bottom legend pill (zero clipping / edge graze)
  const legendText = layout.narrow
    ? 'Tap Smart Move · Drag · Warm ♥♦ on Cool ♠♣'
    : 'Tap card/run for Smart Move · Drag to place · Warm ♥♦ alternate with Cool ♠♣'
  ctx.save()
  ctx.font = `600 ${layout.narrow ? '9.5' : '10.5'}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`
  const legendW = Math.min(w - 16, ctx.measureText(legendText).width + 18)
  const legendH = layout.narrow ? 16 : 18
  const legendX = (w - legendW) / 2
  const legendY = h - legendH - 4
  roundRectPath(ctx, legendX, legendY, legendW, legendH, legendH / 2)
  ctx.fillStyle = 'rgba(255,254,247,0.78)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(130,152,118,0.42)'
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.fillStyle = '#3f523d'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(legendText, w / 2, legendY + legendH / 2 + 0.5, legendW - 10)
  ctx.restore()

  ctx.restore()

  return (
    anims.flights.length > 0 ||
    anims.rings.length > 0 ||
    anims.particles.length > 0 ||
    anims.popups.length > 0 ||
    anims.winCards.length > 0 ||
    anims.shakeCardId >= 0 ||
    (hintActive && !reduced) ||
    Boolean(drag && drag.active)
  )
}
