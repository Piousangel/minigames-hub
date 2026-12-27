/**
 * Clover Klondike — High-DPI Botanical 52-Card Klondike Solitaire Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety & WCAG AAA Invariants:
 * - Frame delta `dt` is clamped in `[0, 0.05]` and every effect elapsed delta is clamped `>= 0`.
 * - Progress values are clamped in `[0, 1]` and future-staggered items (`now < t0`) wait cleanly.
 * - Every rounded-rect width/height/radius is guarded `>= 0` and every circle radius `>= 0.5`.
 * - `prefers-reduced-motion: reduce` suppresses all flights, rings, particles, popups, win waterfalls,
 *   error shakes, and hint pulsing so idle `requestAnimationFrame` count drops strictly to `0`.
 * - Every suit ink, felt label, stock badge, and pocket label in `KLONDIKE_PALETTE` strictly exceeds
 *   `7.0:1` WCAG AAA contrast (proven mathematically in `cloverKlondike.test.ts`).
 */

import {
  RANK_LBL,
  SUITS,
  TABLEAU_COLS,
  canExecuteMove,
  isMovableRun,
  makeCard,
  type HintDescriptor,
  type KlondikeCard,
  type KlondikeState,
  type MoveDest,
  type MoveSource,
  type SuitIndex,
} from './cloverKlondike'

const TAU = Math.PI * 2
const FONT_FAMILY = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
const SERIF_FONT = 'Georgia,"Times New Roman",serif'
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/**
 * WCAG AAA (> 7.0:1 across every card face stop, center medallion tint, dimmed waste overlay,
 * felt backdrop stop, stock count pill, and unlocked Golden Pocket) verified via WCAG 2.1 luminance.
 */
export const KLONDIKE_PALETTE = {
  // Botanical linen card face gradient stops
  cardTop: '#fffef9',
  cardMid: '#faf5e8',
  cardBot: '#f2ead6',
  cardDimOverlayHex: '#16281c',
  cardDimOverlayAlpha: 0.07,
  // 4-Color Botanical suit inks (all > 7.49:1 even over dimmed cardBot)
  spades4: SUITS[0].col4, // #0e4729
  hearts4: SUITS[1].col4, // #820d23
  clubs4: SUITS[2].col4, // #1c2d42
  diamonds4: SUITS[3].col4, // #6e2e00
  // Classic 2-Color suit inks (all > 7.57:1 even over dimmed cardBot)
  black2: SUITS[0].col2, // #17241c
  red2: SUITS[1].col2, // #820d23
  // Botanical center medallion tints
  spadesTint: SUITS[0].tint, // #eaf5ee
  heartsTint: SUITS[1].tint, // #fceef1
  clubsTint: SUITS[2].tint, // #edf1f7
  diamondsTint: SUITS[3].tint, // #fcf3e4
  // Emerald greenhouse felt stops
  feltCenter: '#21543a',
  feltMid: '#18422c',
  feltEdge: '#113423',
  // High-contrast felt & slot labels (> 7.21:1 even over feltCenter)
  feltLabelIvory: '#f4faf5',
  feltLabelGold: '#fae8b4',
  // Stock count badge (#fcebc4 on #102418 = 13.84:1)
  stockBadgeBg: '#102418',
  stockBadgeFg: '#fcebc4',
  // Unlocked Golden Pocket (#4d2800 on #ecd286 = 8.73:1, on #fef4d4 = 11.80:1)
  pocketOpenTop: '#fef4d4',
  pocketOpenBot: '#ecd286',
  pocketOpenFg: '#4d2800',
  // DOM / Status Strip tokens mirrored in globals.css (> 9.0:1)
  domCardBg: '#fffef8',
  domInk: '#17261d',
  domSoft: '#314431',
  domDraw1Bg: '#dcf0e3',
  domDraw1Fg: '#0e4729',
  domDraw3Bg: '#fcebc4',
  domDraw3Fg: '#542e00',
} as const

export interface SlotRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface TableauColLayout extends SlotRect {
  readonly ys: readonly number[]
}

export interface KlondikeLayout {
  readonly stageW: number
  readonly stageH: number
  readonly narrow: boolean
  readonly cw: number
  readonly ch: number
  readonly cwT: number
  readonly chT: number
  readonly fanStep: number
  readonly ox: number
  readonly topY: number
  readonly tabTopY: number
  readonly maxBottomY: number
  readonly stockRect: SlotRect
  readonly wasteBase: SlotRect
  readonly pocketRect: SlotRect
  readonly foundationRects: readonly [SlotRect, SlotRect, SlotRect, SlotRect]
  readonly cols: readonly TableauColLayout[]
}

export interface FlightAnim {
  readonly card: KlondikeCard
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
  readonly card: KlondikeCard
  x: number
  y: number
  readonly w: number
  readonly h: number
  readonly vx: number
  vy: number
  readonly t0: number
  lastNow: number
}

export interface KlondikeAnimStore {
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
  readonly cards: readonly KlondikeCard[]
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
  readonly zone: 'top' | 'tab'
  readonly index: number
}

export type HitTarget =
  | { readonly type: 'stock'; readonly rect: SlotRect }
  | { readonly type: 'waste'; readonly cards: readonly KlondikeCard[]; readonly rect: SlotRect }
  | { readonly type: 'pocket'; readonly cards: readonly KlondikeCard[]; readonly rect: SlotRect }
  | { readonly type: 'empty_pocket'; readonly rect: SlotRect }
  | { readonly type: 'foundation'; readonly index: SuitIndex; readonly rect: SlotRect }
  | { readonly type: 'empty_tableau'; readonly col: number; readonly rect: SlotRect }
  | {
      readonly type: 'tableau'
      readonly col: number
      readonly cardIndex: number
      readonly cards: readonly KlondikeCard[]
      readonly validRun: boolean
      readonly rect: SlotRect
    }
  | { readonly type: 'facedown' }

export type SlotLookup =
  | { readonly type: 'stock' }
  | { readonly type: 'waste' }
  | { readonly type: 'pocket' }
  | { readonly type: 'foundation'; readonly index: SuitIndex }
  | { readonly type: 'tableau'; readonly col: number; readonly cardIndex?: number }

export interface DrawKlondikeStageParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: KlondikeLayout
  readonly dpr: number
  readonly now: number
  readonly dt: number
  readonly state: KlondikeState
  readonly fourColor: boolean
  readonly selected: MoveSource | null
  readonly cursor: CursorSlot
  readonly cursorVisible: boolean
  readonly canvasFocused: boolean
  readonly hint: HintDescriptor | null
  readonly hintUntil: number
  readonly drag: DragState | null
  readonly reduced: boolean
  readonly anims: KlondikeAnimStore
}

export function computeKlondikeLayout(
  stageW: number,
  stageH: number,
  state: KlondikeState,
): KlondikeLayout {
  const w = Math.max(260, Math.floor(stageW))
  const h = Math.max(260, Math.floor(stageH))
  const narrow = w < 460
  const d3 = state.drawCount === 3
  const px = narrow ? 5 : 14
  const gx = narrow ? 4 : d3 ? 14 : 10
  const aw = Math.max(250, w - px * 2)
  const cw = clamp(Math.floor((aw - gx * 6) / 7), 36, 86)
  const ch = Math.round(cw * (narrow ? 1.38 : 1.34))
  const rw = cw * 7 + gx * 6
  const ox = Math.floor((w - rw) / 2)
  const topY = narrow ? 8 : 12

  const tg = narrow ? 4 : 9
  const fanRatio = d3 ? (narrow ? 0.25 : 0.26) : 0
  const cwT = clamp(Math.floor((aw - tg * 6 - 2) / (7 + 2 * fanRatio)), 33, cw)
  const chT = Math.round(cwT * (narrow ? 1.38 : 1.34))
  const fanStep = d3 ? Math.max(9, Math.floor(cwT * fanRatio)) : 0
  const wasteW = cwT + 2 * fanStep
  const topRowW = cwT * 6 + wasteW + tg * 6
  const tox = Math.floor((w - topRowW) / 2)

  const stockRect: SlotRect = { x: tox, y: topY, w: cwT, h: chT }
  const wasteBase: SlotRect = { x: tox + cwT + tg, y: topY, w: cwT, h: chT }
  const pocketRect: SlotRect = { x: tox + cwT + wasteW + tg * 2, y: topY, w: cwT, h: chT }
  const fStart = pocketRect.x + cwT + tg
  const foundationRects: [SlotRect, SlotRect, SlotRect, SlotRect] = [
    { x: fStart, y: topY, w: cwT, h: chT },
    { x: fStart + (cwT + tg), y: topY, w: cwT, h: chT },
    { x: fStart + 2 * (cwT + tg), y: topY, w: cwT, h: chT },
    { x: fStart + 3 * (cwT + tg), y: topY, w: cwT, h: chT },
  ]

  const tabTopY = topY + chT + (narrow ? 10 : 14)
  // Dedicated status/hint strip sits strictly below canvas -> full canvas height available!
  const maxBottomY = h - (narrow ? 8 : 10)
  const baseDown = narrow ? 6 : 10
  const baseUp = narrow ? Math.max(17, Math.round(ch * 0.34)) : Math.max(22, Math.round(ch * 0.28))

  const cols: TableauColLayout[] = state.tableau.map((col, ci) => {
    let dnN = 0
    let upN = 0
    for (let i = 0; i < col.length - 1; i++) {
      if (col[i].up) upN++
      else dnN++
    }
    let ds = baseDown
    let us = baseUp
    const availH = Math.max(36, maxBottomY - tabTopY - ch)
    if (dnN * ds + upN * us > availH && dnN + upN > 0) {
      const ratio = availH / (dnN * ds + upN * us)
      ds = Math.max(narrow ? 4 : 5, Math.floor(ds * ratio))
      us = upN > 0 ? Math.max(narrow ? 12 : 16, Math.floor((availH - dnN * ds) / upN)) : baseUp
    }
    const ys: number[] = []
    let y = tabTopY
    for (let i = 0; i < col.length; i++) {
      ys.push(y)
      y += col[i].up ? us : ds
    }
    return { x: ox + ci * (cw + gx), y: tabTopY, w: cw, h: ch, ys }
  })

  return {
    stageW: w,
    stageH: h,
    narrow,
    cw,
    ch,
    cwT,
    chT,
    fanStep,
    ox,
    topY,
    tabTopY,
    maxBottomY,
    stockRect,
    wasteBase,
    pocketRect,
    foundationRects,
    cols,
  }
}

export function getWasteTopRect(layout: KlondikeLayout, state: KlondikeState): SlotRect {
  const vis = state.drawCount === 3 ? Math.min(3, state.waste.length) : Math.min(1, state.waste.length)
  return {
    x: layout.wasteBase.x + (vis > 1 ? (vis - 1) * layout.fanStep : 0),
    y: layout.wasteBase.y,
    w: layout.cwT,
    h: layout.chT,
  }
}

export function getSlotRect(layout: KlondikeLayout, state: KlondikeState, loc: SlotLookup): SlotRect | null {
  if (loc.type === 'stock') return layout.stockRect
  if (loc.type === 'waste') return getWasteTopRect(layout, state)
  if (loc.type === 'pocket') return layout.pocketRect
  if (loc.type === 'foundation') return layout.foundationRects[clamp(loc.index, 0, 3)]
  const cr = layout.cols[loc.col]
  if (!cr) return null
  if (cr.ys.length === 0) return { x: cr.x, y: cr.y, w: cr.w, h: cr.h }
  const idx = clamp(typeof loc.cardIndex === 'number' ? loc.cardIndex : cr.ys.length - 1, 0, cr.ys.length - 1)
  return { x: cr.x, y: cr.ys[idx], w: cr.w, h: cr.h }
}

export function hitTestKlondikeStage(
  layout: KlondikeLayout,
  state: KlondikeState,
  px: number,
  py: number,
): HitTarget | null {
  const inRect = (r: SlotRect) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
  if (inRect(layout.stockRect)) return { type: 'stock', rect: layout.stockRect }
  if (state.waste.length > 0) {
    const wr = getWasteTopRect(layout, state)
    if (inRect(wr)) return { type: 'waste', cards: [state.waste[state.waste.length - 1]], rect: wr }
  }
  if (inRect(layout.pocketRect)) {
    return state.pocketCard
      ? { type: 'pocket', cards: [state.pocketCard], rect: layout.pocketRect }
      : { type: 'empty_pocket', rect: layout.pocketRect }
  }
  for (let s = 0; s < 4; s++) {
    const fr = layout.foundationRects[s]
    if (inRect(fr)) return { type: 'foundation', index: s as SuitIndex, rect: fr }
  }
  for (let ci = 0; ci < TABLEAU_COLS; ci++) {
    const col = state.tableau[ci]
    const cr = layout.cols[ci]
    if (px < cr.x || px > cr.x + cr.w) continue
    if (col.length === 0) {
      if (py >= cr.y && py <= cr.y + cr.h) return { type: 'empty_tableau', col: ci, rect: cr }
      continue
    }
    for (let i = col.length - 1; i >= 0; i--) {
      const cy = cr.ys[i]
      const ny = i < col.length - 1 ? cr.ys[i + 1] : cy + cr.h
      if (py >= cy && py <= ny) {
        if (!col[i].up) return { type: 'facedown' }
        return {
          type: 'tableau',
          col: ci,
          cardIndex: i,
          cards: col.slice(i),
          validRun: isMovableRun(col, i),
          rect: { x: cr.x, y: cy, w: cr.w, h: cr.h },
        }
      }
    }
  }
  return null
}

export function findDropDestination(
  layout: KlondikeLayout,
  state: KlondikeState,
  drag: DragState,
): MoveDest | null {
  const cx = drag.curX - drag.offX + layout.cw / 2
  const cy = drag.curY - drag.offY + layout.ch / 2
  let best: MoveDest | null = null
  let bestDist = 1e9

  const check = (dst: MoveDest, r: SlotRect) => {
    if (!canExecuteMove(state, drag.src, dst)) return
    const dx = Math.abs(cx - r.x - r.w / 2)
    const dy = Math.abs(cy - r.y - r.h / 2)
    if (dx <= r.w * 0.95 && dy <= r.h * 1.05 && dx * dx + dy * dy < bestDist) {
      bestDist = dx * dx + dy * dy
      best = dst
    }
  }

  for (let s = 0; s < 4; s++) {
    check({ type: 'foundation', index: s as SuitIndex }, layout.foundationRects[s])
  }
  check({ type: 'pocket' }, layout.pocketRect)
  layout.cols.forEach((cr, ci) => {
    const y = cr.ys.length > 0 ? cr.ys[cr.ys.length - 1] : cr.y
    check({ type: 'tableau', col: ci }, { x: cr.x, y, w: cr.w, h: cr.h })
  })
  return best
}

export function spawnKlondikeParticles(
  anims: KlondikeAnimStore,
  x: number,
  y: number,
  count: number,
  colors: readonly string[],
  now: number,
  reduced: boolean,
): void {
  if (reduced) return
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.45
    const sp = 42 + Math.random() * 110
    anims.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 42,
      r: 2.2 + Math.random() * 2.2,
      color: colors[i % colors.length],
      t0: now,
      dur: 420 + Math.random() * 240,
    })
  }
}

export function spawnKlondikeWinWaterfall(
  anims: KlondikeAnimStore,
  layout: KlondikeLayout,
  now: number,
  reduced: boolean,
): void {
  if (reduced) return
  anims.winCards = []
  for (let s = 0; s < 4; s++) {
    const fr = layout.foundationRects[s]
    for (let k = 0; k < 6; k++) {
      const dl = (s * 6 + k) * 55
      anims.winCards.push({
        card: makeCard(s as SuitIndex, 13 - k, true),
        x: fr.x,
        y: fr.y,
        w: layout.cwT,
        h: layout.chT,
        vx: (s < 2 ? -1 : 1) * (66 + (k % 3) * 28) - 16,
        vy: -120 - (k % 3) * 34,
        t0: now + dl,
        lastNow: now + dl,
      })
    }
  }
}

function drawRoundedRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const sw = Math.max(0, w)
  const sh = Math.max(0, h)
  const sr = Math.max(0, Math.min(r || 0, sw / 2, sh / 2))
  c.beginPath()
  c.moveTo(x + sr, y)
  c.arcTo(x + sw, y, x + sw, y + sh, sr)
  c.arcTo(x + sw, y + sh, x, y + sh, sr)
  c.arcTo(x, y + sh, x, y, sr)
  c.arcTo(x, y, x + sw, y, sr)
  c.closePath()
}

function drawDot(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath()
  c.arc(x, y, Math.max(0.5, r), 0, TAU)
}

function strokeBox(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  col: string,
  lw: number,
): void {
  drawRoundedRect(c, x, y, w, h, r)
  c.strokeStyle = col
  c.lineWidth = lw
  c.stroke()
}

function fillBox(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lw = 1,
): void {
  drawRoundedRect(c, x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
  if (stroke) strokeBox(c, x, y, w, h, r, stroke, lw)
}

function drawCursorBox(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  c.save()
  c.setLineDash([4, 2.5])
  strokeBox(c, x - 2, y - 2, w + 4, h + 4, r + 2, '#fde078', 2.2)
  c.restore()
}

function drawText(
  c: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  col: string,
  font: string,
  align: CanvasTextAlign = 'center',
  baseline: CanvasTextBaseline = 'middle',
): void {
  c.fillStyle = col
  c.font = font
  c.textAlign = align
  c.textBaseline = baseline
  c.fillText(str, x, y)
}

function drawSuitPip(
  c: CanvasRenderingContext2D,
  si: SuitIndex,
  cx: number,
  cy: number,
  r: number,
  col: string,
): void {
  c.save()
  c.translate(cx, cy)
  c.fillStyle = col
  const s = Math.max(1.5, r)
  if (si === 0) {
    c.beginPath()
    c.moveTo(0, -s)
    c.bezierCurveTo(s * 0.95, -s * 0.12, s * 1.04, s * 0.64, s * 0.35, s * 0.68)
    c.bezierCurveTo(s * 0.14, s * 0.68, s * 0.04, s * 0.5, 0, s * 0.36)
    c.bezierCurveTo(-s * 0.04, s * 0.5, -s * 0.14, s * 0.68, -s * 0.35, s * 0.68)
    c.bezierCurveTo(-s * 1.04, s * 0.64, -s * 0.95, -s * 0.12, 0, -s)
    c.fill()
    c.beginPath()
    c.moveTo(0, s * 0.22)
    c.lineTo(s * 0.36, s)
    c.lineTo(-s * 0.36, s)
    c.closePath()
    c.fill()
  } else if (si === 1) {
    c.beginPath()
    c.moveTo(0, s * 0.96)
    c.bezierCurveTo(-s * 1.04, s * 0.24, -s * 1.02, -s * 0.72, -s * 0.44, -s * 0.85)
    c.bezierCurveTo(-s * 0.15, -s * 0.9, -s * 0.02, -s * 0.64, 0, -s * 0.44)
    c.bezierCurveTo(s * 0.02, -s * 0.64, s * 0.15, -s * 0.9, s * 0.44, -s * 0.85)
    c.bezierCurveTo(s * 1.02, -s * 0.72, s * 1.04, s * 0.24, 0, s * 0.96)
    c.fill()
  } else if (si === 2) {
    const lr = s * 0.44
    drawDot(c, 0, -s * 0.44, lr)
    c.fill()
    drawDot(c, -s * 0.46, s * 0.12, lr)
    c.fill()
    drawDot(c, s * 0.46, s * 0.12, lr)
    c.fill()
    drawDot(c, 0, -s * 0.04, s * 0.24)
    c.fill()
    c.beginPath()
    c.moveTo(0, s * 0.14)
    c.lineTo(s * 0.34, s)
    c.lineTo(-s * 0.34, s)
    c.closePath()
    c.fill()
  } else {
    c.beginPath()
    c.moveTo(0, -s)
    c.lineTo(s * 0.78, 0)
    c.lineTo(0, s)
    c.lineTo(-s * 0.78, 0)
    c.closePath()
    c.fill()
  }
  c.restore()
}

function drawCardBack(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  thin: boolean,
): void {
  const rad = clamp(w * 0.13, 4, 8)
  c.save()
  fillBox(c, x + 1, y + 1.5, w, h, rad, 'rgba(8,22,12,0.28)')
  const grad = c.createLinearGradient(x, y, x + w, y + h)
  grad.addColorStop(0, '#6a2d3c')
  grad.addColorStop(1, '#411823')
  fillBox(c, x, y, w, h, rad, grad, '#ddb660', 1)
  if (!thin && w >= 28 && h >= 34) {
    strokeBox(c, x + 3.5, y + 3.5, w - 7, h - 7, Math.max(2, rad - 2.5), 'rgba(235,204,132,0.48)', 0.9)
    const cx = x + w / 2
    const cy = y + h / 2
    const dr = Math.min(w, h) * 0.18
    c.beginPath()
    c.moveTo(cx, cy - dr)
    c.lineTo(cx + dr * 0.75, cy)
    c.lineTo(cx, cy + dr)
    c.lineTo(cx - dr * 0.75, cy)
    c.closePath()
    c.fillStyle = 'rgba(235,204,132,0.42)'
    c.fill()
  }
  c.restore()
}

interface DrawCardOpts {
  readonly fourColor: boolean
  readonly sel?: boolean
  readonly hint?: boolean
  readonly dim?: boolean
  readonly lifted?: boolean
  readonly covered?: boolean
  readonly fanStrip?: number
  readonly hintColor?: string
}

function drawCardFace(
  c: CanvasRenderingContext2D,
  card: KlondikeCard,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawCardOpts,
): void {
  const rad = clamp(w * 0.13, 4, 8)
  const su = SUITS[card.suit]
  const col = opts.fourColor ? su.col4 : su.col2
  const compact = w < 52

  c.save()
  fillBox(
    c,
    x + (opts.lifted ? 3 : 1),
    y + (opts.lifted ? 5 : 2),
    w,
    h,
    rad,
    opts.lifted ? 'rgba(6,20,10,0.38)' : 'rgba(6,20,10,0.22)',
  )

  const g = c.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, KLONDIKE_PALETTE.cardTop)
  g.addColorStop(0.7, KLONDIKE_PALETTE.cardMid)
  g.addColorStop(1, KLONDIKE_PALETTE.cardBot)
  fillBox(c, x, y, w, h, rad, g)

  // Color-coded botanical top accent bar
  c.save()
  drawRoundedRect(c, x + 0.5, y + 0.5, w - 1, h - 1, rad)
  c.clip()
  c.fillStyle = col
  c.globalAlpha = 0.92
  c.fillRect(x, y, w, compact ? 2.4 : 3.2)
  c.restore()

  strokeBox(c, x + 0.5, y + 0.5, w - 1, h - 1, rad, opts.sel ? '#d48d14' : '#b4a88e', opts.sel ? 2 : 1)

  // Subtle dim overlay on partially covered Draw-3 waste cards (keeps > 7.49:1 WCAG AAA!)
  if (opts.dim) {
    fillBox(c, x + 0.5, y + 0.5, w - 1, h - 1, rad, 'rgba(22,40,28,0.07)')
  }

  const lbl = RANK_LBL[card.rank] ?? ''
  const rf = compact ? (lbl === '10' ? Math.max(9.5, Math.round(w * 0.25)) : Math.max(10.5, Math.round(w * 0.29))) : Math.min(18, Math.round(w * 0.24))
  const to = compact ? 3.5 : 5
  const sp = compact ? 2.6 : 5
  const pr = compact ? Math.max(3.6, w * 0.11) : Math.min(7.4, w * 0.095)
  const hx = x + w / 2

  if (opts.fanStrip && opts.fanStrip > 0) {
    const fx = x + opts.fanStrip * 0.5
    const fr =
      lbl === '10'
        ? Math.min(rf, Math.max(8, Math.floor(opts.fanStrip * 0.72)))
        : Math.min(rf, Math.max(9, Math.floor(opts.fanStrip * 0.88)))
    const fp = clamp(opts.fanStrip * 0.27, 3, 6.2)
    drawText(c, lbl, fx, y + to, col, `800 ${fr}px ${FONT_FAMILY}`, 'center', 'top')
    drawSuitPip(c, card.suit, fx, y + to + fr + fp + 2, fp, col)
  } else {
    drawText(c, lbl, x + sp, y + to, col, `800 ${rf}px ${FONT_FAMILY}`, 'left', 'top')
    drawSuitPip(c, card.suit, x + w - sp - pr * 0.9, y + to + rf * 0.48, pr, col)
  }

  if (!opts.covered) {
    const my = y + h * (compact ? 0.62 : 0.56)
    const cr = compact ? w * 0.26 : Math.min(21, w * 0.23)
    if (!compact) {
      fillBox(
        c,
        x + 5,
        y + to + rf + 3,
        w - 10,
        h - to - rf - 9,
        Math.max(2, rad - 3),
        su.tint,
        'rgba(164,152,126,0.44)',
        0.8,
      )
    }
    if (card.rank === 1) {
      drawDot(c, hx, my, cr * 1.14)
      c.fillStyle = su.tint
      c.fill()
      c.strokeStyle = col
      c.globalAlpha = 0.35
      c.lineWidth = 1.2
      c.stroke()
      c.globalAlpha = 1
      drawSuitPip(c, card.suit, hx, my, cr * 0.9, col)
    } else if (card.rank >= 11) {
      const kr = cr * 0.82
      drawSuitPip(c, card.suit, hx, my + (compact ? 2 : 5), kr, col)
      c.fillStyle = '#c48312'
      const cy = my - kr - (compact ? 2.5 : 4)
      for (let k = -1; k <= 1; k++) {
        drawDot(c, hx + k * (compact ? 3.8 : 6.4), cy + Math.abs(k) * 1.4, compact ? 1.4 : 2.1)
        c.fill()
      }
    } else {
      drawSuitPip(c, card.suit, hx, my, cr * 0.88, col)
    }
    if (!compact && w >= 64) {
      drawText(c, lbl, x + w - 5, y + h - 4, col, `700 ${Math.round(rf * 0.76)}px ${FONT_FAMILY}`, 'right', 'bottom')
    }
  }

  if (opts.sel) {
    strokeBox(c, x - 1, y - 1, w + 2, h + 2, rad + 1, '#fff4bc', 3)
    strokeBox(c, x - 1, y - 1, w + 2, h + 2, rad + 1, '#df8e10', 1.8)
  } else if (opts.hint && opts.hintColor) {
    strokeBox(c, x - 1, y - 1, w + 2, h + 2, rad + 1, opts.hintColor, 2.8)
  }
  c.restore()
}

export function drawKlondikeStage(params: DrawKlondikeStageParams): boolean {
  const {
    ctx: c,
    layout: L,
    dpr,
    now,
    dt,
    state: S,
    fourColor,
    selected,
    cursor,
    cursorVisible,
    canvasFocused,
    hint,
    hintUntil,
    drag,
    reduced,
    anims,
  } = params

  const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05)
  void safeDt

  // Strict reduced-motion cleanup: zero lingering motion queues -> idle rAF = 0
  if (reduced) {
    anims.flights.length = 0
    anims.rings.length = 0
    anims.particles.length = 0
    anims.popups.length = 0
    anims.winCards.length = 0
    anims.shakeCardId = -1
  }

  let needsMore = false
  const foc = cursorVisible && canvasFocused
  const aP = (t0: number, dur: number) => clamp(Math.max(0, now - t0) / Math.max(1, dur), 0, 1)
  const cardRad = (w: number) => clamp(w * 0.13, 4, 8)

  c.save()
  c.scale(dpr, dpr)
  c.clearRect(0, 0, L.stageW, L.stageH)

  // Deep botanical greenhouse felt backdrop (WCAG AAA calibrated)
  const bg = c.createRadialGradient(
    L.stageW * 0.5,
    L.stageH * 0.16,
    20,
    L.stageW * 0.5,
    L.stageH * 0.56,
    Math.max(L.stageW, L.stageH) * 0.85,
  )
  bg.addColorStop(0, KLONDIKE_PALETTE.feltCenter)
  bg.addColorStop(0.55, KLONDIKE_PALETTE.feltMid)
  bg.addColorStop(1, KLONDIKE_PALETTE.feltEdge)
  c.fillStyle = bg
  c.fillRect(0, 0, L.stageW, L.stageH)
  strokeBox(c, 4, 4, L.stageW - 8, L.stageH - 8, 13, 'rgba(222,188,108,0.34)', 1.2)
  strokeBox(c, 8, 8, L.stageW - 16, L.stageH - 16, 10, 'rgba(222,188,108,0.14)', 0.8)

  const flyingIds = new Set<number>()
  for (let i = anims.flights.length - 1; i >= 0; i--) {
    const f = anims.flights[i]
    if (aP(f.t0, f.dur) >= 1) {
      anims.flights.splice(i, 1)
    } else {
      flyingIds.add(f.card.id)
      needsMore = true
    }
  }

  const draggedIds = new Set<number>(drag?.active ? drag.cards.map((x) => x.id) : [])

  let shakeX = 0
  if (!reduced && anims.shakeCardId >= 0) {
    const p = aP(anims.shakeT0, 220)
    if (p >= 1) {
      anims.shakeCardId = -1
    } else {
      shakeX = Math.sin(p * Math.PI * 5) * 4 * (1 - p)
      needsMore = true
    }
  }
  const sX = (id: number) => (anims.shakeCardId === id ? shakeX : 0)

  const activeHint = hint && now < hintUntil ? hint : null
  if (activeHint && !reduced) needsMore = true
  const hintCol = reduced
    ? 'rgba(247,204,78,0.94)'
    : `rgba(247,204,78,${(0.5 + 0.45 * Math.abs(Math.sin(now * 0.007))).toFixed(2)})`
  const hoverDst = drag?.active ? drag.hoverDst : null

  // 1. Stock Pile
  const sr = L.stockRect
  const sR = cardRad(sr.w)
  const sN = S.stock.length
  fillBox(c, sr.x, sr.y, sr.w, sr.h, sR, 'rgba(10,28,17,0.44)', 'rgba(218,188,118,0.44)', 1.2)
  if (sN > 0) {
    const layers = Math.min(3, Math.ceil(sN / 8))
    for (let i = 0; i < layers; i++) {
      drawCardBack(c, sr.x + i * 1.4, sr.y - i * 1.1, Math.max(18, sr.w - 3), Math.max(24, sr.h - 2), i < layers - 1)
    }
    const pillW = 26
    const pillH = 14
    fillBox(
      c,
      sr.x + sr.w / 2 - pillW / 2,
      sr.y + sr.h - 17,
      pillW,
      pillH,
      7,
      KLONDIKE_PALETTE.stockBadgeBg,
      'rgba(235,204,132,0.68)',
      0.8,
    )
    drawText(
      c,
      String(sN),
      sr.x + sr.w / 2,
      sr.y + sr.h - 10,
      KLONDIKE_PALETTE.stockBadgeFg,
      `800 10px ${FONT_FAMILY}`,
    )
  } else {
    drawText(
      c,
      S.waste.length > 0 ? '↻' : '—',
      sr.x + sr.w / 2,
      sr.y + sr.h * 0.42,
      S.waste.length > 0 ? KLONDIKE_PALETTE.feltLabelGold : KLONDIKE_PALETTE.feltLabelIvory,
      `800 ${L.narrow ? 16 : 22}px ${FONT_FAMILY}`,
    )
    if (S.waste.length > 0) {
      drawText(
        c,
        'RESET',
        sr.x + sr.w / 2,
        sr.y + sr.h * 0.74,
        KLONDIKE_PALETTE.feltLabelGold,
        `700 ${L.narrow ? 7.5 : 9}px ${FONT_FAMILY}`,
      )
    }
  }
  if (activeHint && (activeHint.type === 'draw' || activeHint.type === 'recycle')) {
    strokeBox(c, sr.x - 1.5, sr.y - 1.5, sr.w + 3, sr.h + 3, sR + 1, hintCol, 2.8)
  }
  if (foc && cursor.zone === 'top' && cursor.index === 0) {
    drawCursorBox(c, sr.x, sr.y, sr.w, sr.h, sR)
  }

  // 2. Waste Pile (Draw-1 single or Draw-3 fanned)
  const wb = L.wasteBase
  const wR = cardRad(wb.w)
  const vis = S.drawCount === 3 ? Math.min(3, S.waste.length) : Math.min(1, S.waste.length)
  const startIdx = S.waste.length - vis
  fillBox(c, wb.x, wb.y, wb.w, wb.h, wR, 'rgba(10,28,17,0.34)', 'rgba(202,224,200,0.30)', 1)
  if (S.waste.length === 0) {
    drawText(
      c,
      `D${S.drawCount}`,
      wb.x + wb.w / 2,
      wb.y + wb.h * 0.5,
      KLONDIKE_PALETTE.feltLabelIvory,
      `700 ${L.narrow ? 9.5 : 11}px ${FONT_FAMILY}`,
    )
  }
  for (let i = 0; i < vis; i++) {
    const cd = S.waste[startIdx + i]
    const isTop = i === vis - 1
    if (flyingIds.has(cd.id) || draggedIds.has(cd.id)) continue
    const isSel = isTop && selected?.type === 'waste'
    drawCardFace(c, cd, wb.x + i * L.fanStep + sX(cd.id), wb.y + (isSel ? -2.5 : 0), wb.w, wb.h, {
      fourColor,
      sel: isSel,
      hint: isTop && activeHint?.type === 'move' && activeHint.src.type === 'waste',
      hintColor: hintCol,
      dim: !isTop,
      fanStrip: isTop ? 0 : L.fanStep,
      covered: !isTop,
    })
  }
  if (foc && cursor.zone === 'top' && cursor.index === 1) {
    const wr = getWasteTopRect(L, S)
    drawCursorBox(c, wr.x, wr.y, wr.w, wr.h, wR)
  }

  // 3. Golden Reserve Pocket (1×/board)
  const pr = L.pocketRect
  const pR = cardRad(pr.w)
  c.save()
  if (S.pocketEnabled) {
    const pg = c.createLinearGradient(pr.x, pr.y, pr.x, pr.y + pr.h)
    pg.addColorStop(0, KLONDIKE_PALETTE.pocketOpenTop)
    pg.addColorStop(1, KLONDIKE_PALETTE.pocketOpenBot)
    fillBox(c, pr.x, pr.y, pr.w, pr.h, pR, pg, '#c48312', 2)
  } else {
    fillBox(c, pr.x, pr.y, pr.w, pr.h, pR, 'rgba(10,28,17,0.40)')
    c.setLineDash([3, 3])
    strokeBox(c, pr.x, pr.y, pr.w, pr.h, pR, 'rgba(232,196,112,0.62)', 1.2)
    c.setLineDash([])
  }
  if (hoverDst?.type === 'pocket') {
    strokeBox(c, pr.x - 1, pr.y - 1, pr.w + 2, pr.h + 2, pR + 1, '#6be09d', 2.6)
  } else if (activeHint?.type === 'move' && activeHint.dst.type === 'pocket') {
    strokeBox(c, pr.x - 1, pr.y - 1, pr.w + 2, pr.h + 2, pR + 1, hintCol, 2.6)
  }
  if (S.pocketCard && !flyingIds.has(S.pocketCard.id) && !draggedIds.has(S.pocketCard.id)) {
    const isSel = selected?.type === 'pocket'
    drawCardFace(c, S.pocketCard, pr.x + sX(S.pocketCard.id), pr.y + (isSel ? -2.5 : 0), pr.w, pr.h, {
      fourColor,
      sel: isSel,
      hint: activeHint?.type === 'move' && activeHint.src.type === 'pocket',
      hintColor: hintCol,
    })
    strokeBox(c, pr.x - 0.5, pr.y - 0.5, pr.w + 1, pr.h + 1, pR, '#c48312', 1.8)
  } else {
    const fg = S.pocketEnabled ? KLONDIKE_PALETTE.pocketOpenFg : KLONDIKE_PALETTE.feltLabelGold
    drawText(c, '★', pr.x + pr.w / 2, pr.y + pr.h * 0.36, fg, `800 ${L.narrow ? 11 : 14}px ${FONT_FAMILY}`)
    drawText(
      c,
      S.pocketEnabled ? 'POCKET' : '1× GOLD',
      pr.x + pr.w / 2,
      pr.y + pr.h * 0.72,
      fg,
      `700 ${L.narrow ? 7 : 8.5}px ${FONT_FAMILY}`,
    )
  }
  if (foc && cursor.zone === 'top' && cursor.index === 2) {
    drawCursorBox(c, pr.x, pr.y, pr.w, pr.h, pR)
  }
  c.restore()

  // 4. Four Suit Foundations (A -> K)
  for (let s = 0; s < 4; s++) {
    const fr = L.foundationRects[s]
    const rad = cardRad(fr.w)
    const isHintDst = activeHint?.type === 'move' && activeHint.dst.type === 'foundation' && activeHint.dst.index === s
    const isDrop = hoverDst?.type === 'foundation' && hoverDst.index === s
    fillBox(
      c,
      fr.x,
      fr.y,
      fr.w,
      fr.h,
      rad,
      'rgba(10,28,17,0.34)',
      isDrop ? '#6be09d' : 'rgba(214,232,212,0.38)',
      isDrop ? 2.4 : 1.2,
    )
    c.save()
    c.globalAlpha = 0.42
    drawSuitPip(c, s as SuitIndex, fr.x + fr.w / 2, fr.y + fr.h * 0.56, Math.min(fr.w * 0.24, 15), KLONDIKE_PALETTE.feltLabelIvory)
    c.restore()
    drawText(
      c,
      'A',
      fr.x + fr.w / 2,
      fr.y + (L.narrow ? 8 : 10),
      KLONDIKE_PALETTE.feltLabelIvory,
      `700 ${L.narrow ? 9 : 11}px ${SERIF_FONT}`,
    )
    let rk = S.foundations[s]
    while (rk > 0 && flyingIds.has(s * 13 + rk - 1)) rk--
    if (rk > 0) {
      drawCardFace(c, makeCard(s as SuitIndex, rk, true), fr.x, fr.y, fr.w, fr.h, {
        fourColor,
        hint: isHintDst,
        hintColor: hintCol,
      })
    } else if (isHintDst) {
      strokeBox(c, fr.x - 1, fr.y - 1, fr.w + 2, fr.h + 2, rad + 1, hintCol, 2.6)
    }
    if (foc && cursor.zone === 'top' && cursor.index === 3 + s) {
      drawCursorBox(c, fr.x, fr.y, fr.w, fr.h, rad)
    }
  }

  // 5. Seven Tableau Columns
  for (let ci = 0; ci < TABLEAU_COLS; ci++) {
    const col = S.tableau[ci]
    const cr = L.cols[ci]
    const rad = cardRad(cr.w)
    const isCur = foc && cursor.zone === 'tab' && cursor.index === ci
    const isDrop = hoverDst?.type === 'tableau' && hoverDst.col === ci
    const isHintDst = activeHint?.type === 'move' && activeHint.dst.type === 'tableau' && activeHint.dst.col === ci

    fillBox(
      c,
      cr.x,
      cr.y,
      cr.w,
      cr.h,
      rad,
      'rgba(10,28,17,0.34)',
      isDrop ? '#6be09d' : 'rgba(204,226,204,0.30)',
      isDrop ? 2.2 : 1,
    )

    if (col.length === 0) {
      drawText(
        c,
        'K',
        cr.x + cr.w / 2,
        cr.y + cr.h * 0.5,
        KLONDIKE_PALETTE.feltLabelIvory,
        `700 ${L.narrow ? 11 : 14}px ${SERIF_FONT}`,
      )
      if (isHintDst) strokeBox(c, cr.x - 1, cr.y - 1, cr.w + 2, cr.h + 2, rad + 1, hintCol, 2.6)
      if (isCur) drawCursorBox(c, cr.x, cr.y, cr.w, cr.h, rad)
      continue
    }

    for (let i = 0; i < col.length; i++) {
      const cd = col[i]
      if (flyingIds.has(cd.id) || draggedIds.has(cd.id)) continue
      const cy = cr.ys[i]
      if (!cd.up) {
        drawCardBack(c, cr.x, cy, cr.w, cr.h, i < col.length - 1)
        continue
      }
      const isSel =
        selected?.type === 'tableau' &&
        selected.col === ci &&
        i >= (typeof selected.cardIndex === 'number' ? selected.cardIndex : col.length - 1)
      const isHintSrc =
        activeHint?.type === 'move' &&
        activeHint.src.type === 'tableau' &&
        activeHint.src.col === ci &&
        i >= (typeof activeHint.src.cardIndex === 'number' ? activeHint.src.cardIndex : col.length - 1)
      drawCardFace(c, cd, cr.x + sX(cd.id), cy + (isSel ? -2.5 : 0), cr.w, cr.h, {
        fourColor,
        sel: isSel,
        hint: isHintSrc || (isHintDst && i === col.length - 1),
        hintColor: hintCol,
        covered: i < col.length - 1,
      })
      if (i === col.length - 1 && isDrop) {
        strokeBox(c, cr.x - 1, cy - 1, cr.w + 2, cr.h + 2, rad + 1, '#6be09d', 2.5)
      }
      if (i === col.length - 1 && isCur) {
        drawCursorBox(c, cr.x, cy, cr.w, cr.h, rad)
      }
    }
  }

  // 6. Card Flights
  for (const f of anims.flights) {
    if (now < f.t0) {
      drawCardFace(c, f.card, f.x0, f.y0, Math.max(1, f.w0), Math.max(1, f.h0), { fourColor })
      continue
    }
    const p = aP(f.t0, f.dur)
    const ease = 1 - Math.pow(1 - p, 3)
    drawCardFace(
      c,
      f.card,
      f.x0 + (f.x1 - f.x0) * ease,
      f.y0 + (f.y1 - f.y0) * ease - Math.sin(p * Math.PI) * 11,
      Math.max(1, f.w0 + (f.w1 - f.w0) * ease),
      Math.max(1, f.h0 + (f.h1 - f.h0) * ease),
      { fourColor, lifted: true },
    )
  }

  // 7. Active Drag Stack
  if (drag?.active) {
    const dx = drag.curX - drag.offX
    const dy = drag.curY - drag.offY
    const step = L.narrow ? 18 : 24
    drag.cards.forEach((cd, i) => {
      drawCardFace(c, cd, dx, dy + i * step, L.cw, L.ch, {
        fourColor,
        lifted: true,
        sel: i === 0,
        covered: i < drag.cards.length - 1,
      })
    })
  }

  // 8. Celebratory Win Waterfall (strictly gated behind !reduced)
  if (!reduced) {
    for (let i = anims.winCards.length - 1; i >= 0; i--) {
      const w = anims.winCards[i]
      if (now < w.t0) {
        needsMore = true
        continue
      }
      const wDt = clamp(Math.max(0, now - w.lastNow) / 1000, 0, 0.05)
      w.lastNow = now
      w.x += w.vx * wDt
      w.y += w.vy * wDt
      w.vy += 520 * wDt
      if (w.y + w.h > L.stageH) {
        w.y = L.stageH - w.h
        w.vy = -Math.abs(w.vy) * 0.72
      }
      if (w.x < -w.w - 20 || w.x > L.stageW + 20) {
        anims.winCards.splice(i, 1)
        continue
      }
      drawCardFace(c, w.card, w.x, w.y, Math.max(1, w.w), Math.max(1, w.h), { fourColor, lifted: true })
      needsMore = true
    }

    // 9. Foundation Rings
    for (let i = anims.rings.length - 1; i >= 0; i--) {
      const r = anims.rings[i]
      if (now < r.t0) {
        needsMore = true
        continue
      }
      const p = aP(r.t0, r.dur)
      if (p >= 1) {
        anims.rings.splice(i, 1)
        continue
      }
      c.save()
      c.globalAlpha = Math.max(0, (1 - p) * 0.8)
      c.strokeStyle = r.color
      c.lineWidth = 2.4
      drawDot(c, r.x, r.y, Math.max(0.5, r.r0 + (r.r1 - r.r0) * p))
      c.stroke()
      c.restore()
      needsMore = true
    }

    // 10. Celebration Particles
    for (let i = anims.particles.length - 1; i >= 0; i--) {
      const q = anims.particles[i]
      if (now < q.t0) {
        needsMore = true
        continue
      }
      const p = aP(q.t0, q.dur)
      if (p >= 1) {
        anims.particles.splice(i, 1)
        continue
      }
      const t = Math.max(0, now - q.t0) / 1000
      c.save()
      c.globalAlpha = Math.max(0, 1 - p)
      c.fillStyle = q.color
      drawDot(c, q.x + q.vx * t, q.y + q.vy * t + 165 * t * t, Math.max(0.5, q.r * (1 - p * 0.4)))
      c.fill()
      c.restore()
      needsMore = true
    }

    // 11. Floating Score Popups (edge-clamped via measureText)
    for (let i = anims.popups.length - 1; i >= 0; i--) {
      const q = anims.popups[i]
      if (now < q.t0) {
        needsMore = true
        continue
      }
      const p = aP(q.t0, q.dur)
      if (p >= 1) {
        anims.popups.splice(i, 1)
        continue
      }
      c.save()
      c.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8))
      c.font = `800 13px ${FONT_FAMILY}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const halfW = c.measureText(q.text).width * 0.5 + 8
      const px = clamp(q.x, halfW, Math.max(halfW, L.stageW - halfW))
      const py = Math.max(14, q.y - p * 24)
      c.lineWidth = 3.2
      c.strokeStyle = 'rgba(12,30,18,0.88)'
      c.strokeText(q.text, px, py)
      c.fillStyle = q.color
      c.fillText(q.text, px, py)
      c.restore()
      needsMore = true
    }
  }

  c.restore()
  return needsMore
}
