/**
 * Spider Bloom — High-DPI Botanical 104-Card Spider Solitaire Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety invariants:
 * - Frame delta `dt` is clamped in `[0, 0.05]` and every effect elapsed delta is clamped `>= 0`.
 * - Progress values are clamped in `[0, 1]` and future-staggered items (`now < t0`) wait cleanly.
 * - Every rounded-rect width/height/radius is guarded `>= 0` and every circle radius `>= 0.5`.
 * - Stock pills, floating score popups, and bottom legend pill dynamically size via
 *   `ctx.measureText()` with generous padding and edge-clamping so text never clips.
 */

import {
  RANK_LBL,
  SUITS,
  TABLEAU_COLS,
  canExecuteMove,
  isMovableRun,
  runStartIndex,
  type HintDescriptor,
  type MoveDest,
  type MoveSource,
  type SpiderCard,
  type SpiderState,
  type SuitIndex,
} from './spiderBloom'

const TAU = Math.PI * 2
const FONT_FAMILY = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

export interface SlotRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface TableauColLayout extends SlotRect {
  readonly ys: readonly number[]
}

export interface SpiderLayout {
  readonly stageW: number
  readonly stageH: number
  readonly narrow: boolean
  readonly cw: number
  readonly ch: number
  readonly ox: number
  readonly topY: number
  readonly dockH: number
  readonly tabTopY: number
  readonly maxBottomY: number
  readonly stockRect: SlotRect
  readonly pocketRect: SlotRect
  readonly trophyRects: readonly SlotRect[]
  readonly cols: readonly TableauColLayout[]
  readonly leftGap: number
  readonly rightGap: number
  readonly bottomClearance: number
}

export interface FlightAnim {
  readonly card: SpiderCard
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
  readonly card: SpiderCard
  x: number
  y: number
  readonly w: number
  readonly h: number
  readonly vx: number
  vy: number
  readonly t0: number
  lastNow: number
}

export interface SpiderAnimStore {
  shakeCardId: number
  shakeT0: number
  emptyWarnCols: number[]
  emptyWarnUntil: number
  flights: FlightAnim[]
  rings: RingAnim[]
  particles: ParticleAnim[]
  popups: PopupAnim[]
  winCards: WinCardAnim[]
}

export interface DragState {
  readonly pointerId: number
  readonly src: MoveSource
  readonly cards: readonly SpiderCard[]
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
  readonly type: 'stock' | 'pocket' | 'tableau'
  readonly col: number
}

export type HitTarget =
  | { readonly type: 'stock'; readonly rect: SlotRect }
  | { readonly type: 'pocket'; readonly cards: readonly SpiderCard[]; readonly rect: SlotRect }
  | { readonly type: 'empty_pocket'; readonly rect: SlotRect }
  | { readonly type: 'empty_tableau'; readonly col: number; readonly rect: SlotRect }
  | {
      readonly type: 'tableau'
      readonly col: number
      readonly cardIndex: number
      readonly cards: readonly SpiderCard[]
      readonly validRun: boolean
      readonly rect: SlotRect
    }
  | { readonly type: 'facedown' }

export type SlotLookup =
  | { readonly type: 'stock' }
  | { readonly type: 'pocket' }
  | { readonly type: 'trophy'; readonly index: number }
  | { readonly type: 'tableau'; readonly col: number; readonly cardIndex?: number }

export function computeSpiderLayout(stageW: number, stageH: number, state: SpiderState): SpiderLayout {
  const w = Math.max(260, Math.floor(stageW))
  const h = Math.max(240, Math.floor(stageH))
  const narrow = w < 460
  const px = narrow ? 3 : 12
  const gx = narrow ? 2 : 6
  const availW = Math.max(250, w - px * 2)
  const cw = clamp(Math.floor((availW - gx * (TABLEAU_COLS - 1)) / TABLEAU_COLS), 26, 66)
  const ch = Math.round(cw * (narrow ? 1.44 : 1.38))
  const rowW = cw * TABLEAU_COLS + gx * (TABLEAU_COLS - 1)
  const ox = Math.floor((w - rowW) / 2)
  const topY = narrow ? 7 : 10

  const dockH = narrow ? Math.max(44, ch) : Math.min(76, Math.round(ch * 0.88))
  const sW = narrow ? Math.max(42, cw + 14) : Math.max(64, cw + 22)
  const stockRect: SlotRect = { x: ox, y: topY, w: sW, h: dockH }

  const pGap = narrow ? 5 : 12
  const pW = narrow ? Math.max(34, cw + 4) : Math.max(54, cw)
  const pocketRect: SlotRect = { x: ox + sW + pGap, y: topY, w: pW, h: dockH }

  const trophyStartMin = pocketRect.x + pW + (narrow ? 6 : 14)
  const trophyAvail = Math.max(120, ox + rowW - trophyStartMin)
  const tGap = narrow ? 2 : 4
  const tW = clamp(Math.floor((trophyAvail - tGap * 7) / 8), 18, Math.min(58, cw))
  const tStep = Math.min(tW + tGap, Math.floor((trophyAvail - tW) / 7))
  const tStart = ox + rowW - (tW + 7 * tStep)
  const trophyRects: SlotRect[] = Array.from({ length: 8 }, (_, i) => ({
    x: tStart + i * tStep,
    y: topY,
    w: tW,
    h: dockH,
  }))

  const tabTopY = topY + dockH + (narrow ? 9 : 13)
  // Reserve bottom 24px for legend strip / non-overlapping toast
  const maxBottomY = h - (narrow ? 24 : 26)
  const baseDownStep = narrow ? 5 : 8
  const baseUpStep = narrow ? Math.max(15, Math.round(ch * 0.36)) : Math.max(20, Math.round(ch * 0.29))

  const cols: TableauColLayout[] = state.tableau.map((col, ci) => {
    let downCount = 0
    let upCount = 0
    for (let i = 0; i < col.length - 1; i++) {
      if (col[i].up) upCount++
      else downCount++
    }
    let ds = baseDownStep
    let us = baseUpStep
    const availH = Math.max(36, maxBottomY - tabTopY - ch)
    if (downCount * ds + upCount * us > availH && downCount + upCount > 0) {
      const ratio = availH / (downCount * ds + upCount * us)
      ds = Math.max(narrow ? 3 : 5, Math.floor(ds * ratio))
      us =
        upCount > 0
          ? Math.max(narrow ? 11 : 14, Math.floor((availH - downCount * ds) / upCount))
          : baseUpStep
    }
    const ys: number[] = []
    let y = tabTopY
    for (let i = 0; i < col.length; i++) {
      ys.push(y)
      y += col[i].up ? us : ds
    }
    return {
      x: ox + ci * (cw + gx),
      y: tabTopY,
      w: cw,
      h: ch,
      ys,
    }
  })

  return {
    stageW: w,
    stageH: h,
    narrow,
    cw,
    ch,
    ox,
    topY,
    dockH,
    tabTopY,
    maxBottomY,
    stockRect,
    pocketRect,
    trophyRects,
    cols,
    leftGap: ox,
    rightGap: Math.max(0, w - (ox + rowW)),
    bottomClearance: Math.max(0, h - maxBottomY),
  }
}

export function getSlotRect(layout: SpiderLayout, loc: SlotLookup): SlotRect | null {
  if (loc.type === 'stock') return layout.stockRect
  if (loc.type === 'pocket') return layout.pocketRect
  if (loc.type === 'trophy') return layout.trophyRects[clamp(loc.index, 0, 7)] ?? null
  if (loc.type === 'tableau') {
    const cr = layout.cols[loc.col]
    if (!cr) return null
    const y =
      cr.ys.length > 0 ? cr.ys[clamp(loc.cardIndex ?? cr.ys.length - 1, 0, cr.ys.length - 1)] : cr.y
    return { x: cr.x, y, w: cr.w, h: cr.h }
  }
  return null
}

export function hitTestSpiderStage(
  layout: SpiderLayout,
  state: SpiderState,
  px: number,
  py: number,
): HitTarget | null {
  const inRect = (r: SlotRect) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
  if (inRect(layout.stockRect)) return { type: 'stock', rect: layout.stockRect }
  if (inRect(layout.pocketRect)) {
    return state.pocketCard
      ? { type: 'pocket', cards: [state.pocketCard], rect: layout.pocketRect }
      : { type: 'empty_pocket', rect: layout.pocketRect }
  }
  for (let ci = 0; ci < TABLEAU_COLS; ci++) {
    const col = state.tableau[ci]
    const cr = layout.cols[ci]
    if (!cr || px < cr.x || px > cr.x + cr.w) continue
    if (col.length === 0) {
      if (py >= cr.y && py <= cr.y + cr.h) {
        return { type: 'empty_tableau', col: ci, rect: { x: cr.x, y: cr.y, w: cr.w, h: cr.h } }
      }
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
  layout: SpiderLayout,
  state: SpiderState,
  drag: DragState,
): MoveDest | null {
  const cx = drag.curX - drag.offX + layout.cw / 2
  const cy = drag.curY - drag.offY + layout.ch / 2
  let best: MoveDest | null = null
  let bestDistSq = 1e9

  const check = (dst: MoveDest, rect: SlotRect) => {
    if (!canExecuteMove(state, drag.src, dst)) return
    const dx = Math.abs(cx - (rect.x + rect.w / 2))
    const dy = Math.abs(cy - (rect.y + rect.h / 2))
    if (dx <= rect.w * 0.98 && dy <= rect.h * 1.1) {
      const d2 = dx * dx + dy * dy
      if (d2 < bestDistSq) {
        bestDistSq = d2
        best = dst
      }
    }
  }

  check({ type: 'pocket' }, layout.pocketRect)
  for (let ci = 0; ci < TABLEAU_COLS; ci++) {
    const cr = layout.cols[ci]
    if (!cr) continue
    const y = cr.ys.length > 0 ? cr.ys[cr.ys.length - 1] : cr.y
    check({ type: 'tableau', col: ci }, { x: cr.x, y, w: cr.w, h: cr.h })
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
) {
  const sw = Math.max(0, w)
  const sh = Math.max(0, h)
  const sr = Math.max(0, Math.min(r, sw / 2, sh / 2))
  ctx.beginPath()
  ctx.moveTo(x + sr, y)
  ctx.arcTo(x + sw, y, x + sw, y + sh, sr)
  ctx.arcTo(x + sw, y + sh, x, y + sh, sr)
  ctx.arcTo(x, y + sh, x, y, sr)
  ctx.arcTo(x, y, x + sw, y, sr)
  ctx.closePath()
}

function circlePath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU)
}

function strokeBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
  lineWidth: number,
) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.stroke()
}

function fillBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  strokeColor?: string,
  lineWidth = 1,
) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (strokeColor) strokeBox(ctx, x, y, w, h, r, strokeColor, lineWidth)
}

function drawDashedCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.save()
  ctx.setLineDash([4, 2.5])
  strokeBox(ctx, x - 2, y - 2, w + 4, h + 4, r + 2, '#fde078', 2.2)
  ctx.setLineDash([])
  ctx.restore()
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  font: string,
  align: CanvasTextAlign = 'center',
  baseline: CanvasTextBaseline = 'middle',
  maxWidth?: number,
) {
  ctx.fillStyle = color
  ctx.font = font
  ctx.textAlign = align
  ctx.textBaseline = baseline
  if (maxWidth !== undefined && maxWidth > 0) ctx.fillText(text, x, y, maxWidth)
  else ctx.fillText(text, x, y)
}

function pulseGold(now: number, reduced: boolean): string {
  const alpha = reduced ? 0.92 : 0.52 + 0.44 * Math.abs(Math.sin(Math.max(0, now) * 0.0068))
  return `rgba(247,204,78,${alpha.toFixed(2)})`
}

function drawSuitPip(
  ctx: CanvasRenderingContext2D,
  suit: SuitIndex,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = color
  const s = Math.max(1.5, r)
  if (suit === 0) {
    // Emerald Leaf Spade
    ctx.beginPath()
    ctx.moveTo(0, -s)
    ctx.bezierCurveTo(s * 0.95, -s * 0.12, s * 1.04, s * 0.64, s * 0.35, s * 0.68)
    ctx.bezierCurveTo(s * 0.14, s * 0.68, s * 0.04, s * 0.5, 0, s * 0.36)
    ctx.bezierCurveTo(-s * 0.04, s * 0.5, -s * 0.14, s * 0.68, -s * 0.35, s * 0.68)
    ctx.bezierCurveTo(-s * 1.04, s * 0.64, -s * 0.95, -s * 0.12, 0, -s)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(0, s * 0.22)
    ctx.lineTo(s * 0.36, s)
    ctx.lineTo(-s * 0.36, s)
    ctx.closePath()
    ctx.fill()
  } else if (suit === 1) {
    // Crimson Rose Heart
    ctx.beginPath()
    ctx.moveTo(0, s * 0.96)
    ctx.bezierCurveTo(-s * 1.04, s * 0.24, -s * 1.02, -s * 0.72, -s * 0.44, -s * 0.85)
    ctx.bezierCurveTo(-s * 0.15, -s * 0.9, -s * 0.02, -s * 0.64, 0, -s * 0.44)
    ctx.bezierCurveTo(s * 0.02, -s * 0.64, s * 0.15, -s * 0.9, s * 0.44, -s * 0.85)
    ctx.bezierCurveTo(s * 1.02, -s * 0.72, s * 1.04, s * 0.24, 0, s * 0.96)
    ctx.fill()
  } else if (suit === 2) {
    // Indigo Clover Club
    const lobe = s * 0.44
    circlePath(ctx, 0, -s * 0.44, lobe)
    ctx.fill()
    circlePath(ctx, -s * 0.46, s * 0.12, lobe)
    ctx.fill()
    circlePath(ctx, s * 0.46, s * 0.12, lobe)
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
    // Amber Sun Diamond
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

function drawCardBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  thin: boolean,
) {
  const rad = Math.max(3.2, Math.min(8, w * 0.13))
  ctx.save()
  fillBox(ctx, x + 1, y + 1.5, w, h, rad, 'rgba(8,22,12,0.3)')
  const grad = ctx.createLinearGradient(x, y, x + w, y + h)
  grad.addColorStop(0, '#6c313e')
  grad.addColorStop(1, '#471d27')
  fillBox(ctx, x, y, w, h, rad, grad, '#d9b25f', 1)
  if (!thin && w >= 24 && h >= 30) {
    strokeBox(ctx, x + 2.5, y + 2.5, w - 5, h - 5, Math.max(2, rad - 2), 'rgba(235,204,132,0.48)', 0.8)
    const cx = x + w / 2
    const cy = y + h / 2
    const dr = Math.min(w, h) * 0.18
    ctx.beginPath()
    ctx.moveTo(cx, cy - dr)
    ctx.lineTo(cx + dr * 0.75, cy)
    ctx.lineTo(cx, cy + dr)
    ctx.lineTo(cx - dr * 0.75, cy)
    ctx.closePath()
    ctx.fillStyle = 'rgba(235,204,132,0.38)'
    ctx.fill()
  }
  ctx.restore()
}

interface DrawCardOptions {
  selected?: boolean
  hint?: boolean
  lifted?: boolean
  covered?: boolean
  dim?: boolean
  now?: number
  reduced?: boolean
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  card: SpiderCard,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawCardOptions = {},
) {
  const rad = Math.max(3.2, Math.min(8.5, w * 0.13))
  const suitMeta = SUITS[card.suit]
  const col = suitMeta.col
  const compact = w < 46

  ctx.save()
  fillBox(
    ctx,
    x + (opts.lifted ? 3 : 1),
    y + (opts.lifted ? 6 : 2),
    w,
    h,
    rad,
    opts.lifted ? 'rgba(6,20,10,0.42)' : 'rgba(6,20,10,0.22)',
  )

  const grad = ctx.createLinearGradient(x, y, x + w, y + h)
  grad.addColorStop(0, '#fffef9')
  grad.addColorStop(0.72, '#faf5e8')
  grad.addColorStop(1, '#efe5ce')
  fillBox(ctx, x, y, w, h, rad, grad)

  // Suit-colored top accent bar
  ctx.save()
  roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, rad)
  ctx.clip()
  ctx.fillStyle = col
  ctx.globalAlpha = 0.92
  ctx.fillRect(x, y, w, compact ? 2.4 : 3.2)
  ctx.restore()

  strokeBox(
    ctx,
    x + 0.5,
    y + 0.5,
    w - 1,
    h - 1,
    rad,
    opts.selected ? '#e09a1e' : opts.dim ? '#c5b89e' : '#b6aa90',
    opts.selected ? 2 : 1,
  )
  if (opts.dim) {
    fillBox(ctx, x + 0.5, y + 0.5, w - 1, h - 1, rad, 'rgba(26,46,32,0.08)')
  }

  const lbl = RANK_LBL[card.rank] ?? ''
  const rankFont = compact
    ? lbl === '10'
      ? Math.max(9, Math.round(w * 0.3))
      : Math.max(10.5, Math.round(w * 0.35))
    : Math.min(17, Math.round(w * 0.27))
  const topOff = compact ? 3.2 : 4.5
  const sidePad = compact ? 2.2 : 4.2
  const pipR = compact ? Math.max(3.4, w * 0.125) : Math.min(6.5, w * 0.105)

  drawText(ctx, lbl, x + sidePad, y + topOff, col, `800 ${rankFont}px ${FONT_FAMILY}`, 'left', 'top')
  drawSuitPip(ctx, card.suit, x + w - sidePad - pipR * 0.9, y + topOff + rankFont * 0.48, pipR, col)

  if (!opts.covered) {
    const midY = y + h * (compact ? 0.64 : 0.59)
    const centerR = compact ? w * 0.26 : Math.min(18, w * 0.24)
    if (!compact) {
      ctx.globalAlpha = 0.56
      fillBox(
        ctx,
        x + 4,
        y + topOff + rankFont + 2.5,
        w - 8,
        h - topOff - rankFont - 7.5,
        Math.max(2, rad - 2.5),
        suitMeta.tint,
      )
      ctx.globalAlpha = 1
      strokeBox(
        ctx,
        x + 4,
        y + topOff + rankFont + 2.5,
        w - 8,
        h - topOff - rankFont - 7.5,
        Math.max(2, rad - 2.5),
        'rgba(170,158,130,0.42)',
        0.8,
      )
    }

    if (card.rank === 1) {
      circlePath(ctx, x + w / 2, midY, centerR * 1.1)
      ctx.fillStyle = suitMeta.tint
      ctx.fill()
      ctx.strokeStyle = col
      ctx.globalAlpha = 0.35
      ctx.lineWidth = 1.1
      ctx.stroke()
      ctx.globalAlpha = 1
      drawSuitPip(ctx, card.suit, x + w / 2, midY, centerR * 0.88, col)
    } else if (card.rank >= 11) {
      const kr = centerR * 0.82
      drawSuitPip(ctx, card.suit, x + w / 2, midY + (compact ? 2 : 3.5), kr, col)
      ctx.fillStyle = '#d4931d'
      const crownY = midY - kr - (compact ? 2.2 : 3.5)
      for (let k = -1; k <= 1; k++) {
        circlePath(ctx, x + w / 2 + k * (compact ? 3.2 : 5.8), crownY + Math.abs(k) * 1.1, compact ? 1.3 : 1.9)
        ctx.fill()
      }
    } else {
      drawSuitPip(ctx, card.suit, x + w / 2, midY, centerR * 0.86, col)
    }
  }

  if (opts.selected) {
    strokeBox(ctx, x - 1, y - 1, w + 2, h + 2, rad + 1, '#fff4bc', 3)
    strokeBox(ctx, x - 1, y - 1, w + 2, h + 2, rad + 1, '#df8e10', 1.8)
  } else if (opts.hint) {
    strokeBox(ctx, x - 1, y - 1, w + 2, h + 2, rad + 1, pulseGold(opts.now ?? 0, Boolean(opts.reduced)), 2.8)
  }

  ctx.restore()
}

export function spawnSpiderParticles(
  anims: SpiderAnimStore,
  x: number,
  y: number,
  count: number,
  colors: readonly string[],
  now: number,
) {
  for (let i = 0; i < count; i++) {
    const angle = ((i + 0.5) / count) * TAU + (i % 3) * 0.2
    const speed = 48 + ((i * 37) % 115)
    anims.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 44,
      r: 2.2 + (i % 3) * 0.9,
      color: colors[i % colors.length],
      t0: now,
      dur: 420 + (i % 4) * 65,
    })
  }
}

export function spawnSpiderWinWaterfall(
  anims: SpiderAnimStore,
  layout: SpiderLayout,
  state: SpiderState,
  now: number,
) {
  anims.winCards = []
  for (let i = 0; i < 8; i++) {
    const tr = layout.trophyRects[i]
    if (!tr) continue
    const suit = state.completed[i]?.suit ?? (0 as SuitIndex)
    for (let k = 0; k < 4; k++) {
      const delay = (i * 4 + k) * 55
      anims.winCards.push({
        card: { id: -(i * 4 + k + 1), suit, rank: Math.max(1, 13 - k * 3), up: true },
        x: tr.x,
        y: tr.y,
        w: layout.cw,
        h: layout.ch,
        vx: (i < 4 ? -1 : 1) * (72 + (k % 3) * 32) - 24,
        vy: -115 - (k % 3) * 38,
        t0: now + delay,
        lastNow: now + delay,
      })
    }
  }
}

export interface DrawStageParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: SpiderLayout
  readonly dpr: number
  readonly now: number
  readonly dt: number
  readonly state: SpiderState
  readonly selected: MoveSource | null
  readonly cursor: CursorSlot
  readonly cursorVisible: boolean
  readonly canvasFocused: boolean
  readonly hintMove: HintDescriptor | null
  readonly hintUntil: number
  readonly drag: DragState | null
  readonly reduced: boolean
  readonly anims: SpiderAnimStore
}

export function drawSpiderStage(params: DrawStageParams): boolean {
  const {
    ctx,
    layout,
    dpr,
    now,
    state,
    selected,
    cursor,
    cursorVisible,
    canvasFocused,
    hintMove,
    hintUntil,
    drag,
    reduced,
    anims,
  } = params
  const w = layout.stageW
  const h = layout.stageH
  const showReticle = cursorVisible && canvasFocused

  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, w, h)

  // Botanical greenhouse felt backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.16, 20, w * 0.5, h * 0.58, Math.max(w, h) * 0.85)
  bg.addColorStop(0, '#2b6747')
  bg.addColorStop(0.56, '#1d4e35')
  bg.addColorStop(1, '#133524')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  strokeBox(ctx, 4.5, 4.5, w - 9, h - 9, 13, 'rgba(220,185,104,0.34)', 1.2)

  // Prune finished flights
  const flyingIds = new Set<number>()
  for (let i = anims.flights.length - 1; i >= 0; i--) {
    const fl = anims.flights[i]
    const p = clamp(Math.max(0, now - fl.t0) / Math.max(1, fl.dur), 0, 1)
    if (p >= 1) anims.flights.splice(i, 1)
    else flyingIds.add(fl.card.id)
  }

  const dragIds = new Set<number>(drag && drag.active ? drag.cards.map((c) => c.id) : [])

  let shakeOffset = 0
  if (anims.shakeCardId >= 0) {
    const p = clamp(Math.max(0, now - anims.shakeT0) / 220, 0, 1)
    if (p >= 1) anims.shakeCardId = -1
    else if (!reduced) shakeOffset = Math.sin(p * Math.PI * 5) * 4 * (1 - p)
  }

  const activeHint = hintMove && now < hintUntil ? hintMove : null
  const hoverDst = drag && drag.active ? drag.hoverDst : null
  const warnActive = now < anims.emptyWarnUntil && anims.emptyWarnCols.length > 0
  const warnSet = new Set<number>(warnActive ? anims.emptyWarnCols : [])

  // 1. Stock Pile (top-left)
  const sr = layout.stockRect
  const dealsLeft = state.stock.length
  const sRad = Math.max(4, Math.min(8, sr.w * 0.12))
  fillBox(ctx, sr.x, sr.y, sr.w, sr.h, sRad, 'rgba(10,30,18,0.36)', 'rgba(218,188,118,0.42)', 1.1)
  const fanStep = layout.narrow ? 2.6 : 3.6
  const cwStock = Math.min(layout.cw, sr.w - Math.max(0, dealsLeft - 1) * fanStep - 2)
  for (let i = 0; i < dealsLeft; i++) {
    drawCardBack(
      ctx,
      sr.x + 1 + i * fanStep,
      sr.y + 1,
      Math.max(18, cwStock),
      Math.max(22, sr.h - 2),
      i < dealsLeft - 1,
    )
  }
  // Dynamic measureText badge pill on Stock
  const stockBadgeText = dealsLeft > 0 ? `${dealsLeft}×10` : 'EMPTY'
  ctx.save()
  ctx.font = `800 ${layout.narrow ? '9.5' : '10.5'}px ${FONT_FAMILY}`
  const sbTextW = ctx.measureText(stockBadgeText).width
  const sbW = Math.min(sr.w - 4, sbTextW + 10)
  const sbH = layout.narrow ? 14 : 16
  const sbX = sr.x + (sr.w - sbW) / 2
  const sbY = sr.y + sr.h - sbH - 2
  fillBox(
    ctx,
    sbX,
    sbY,
    sbW,
    sbH,
    sbH / 2,
    dealsLeft > 0 ? 'rgba(16,38,24,0.88)' : 'rgba(16,38,24,0.52)',
    dealsLeft > 0 ? 'rgba(235,204,132,0.55)' : undefined,
    0.8,
  )
  drawText(
    ctx,
    stockBadgeText,
    sr.x + sr.w / 2,
    sbY + sbH / 2 + 0.5,
    dealsLeft > 0 ? '#fcebc4' : 'rgba(226,238,220,0.52)',
    `800 ${layout.narrow ? '9.5' : '10.5'}px ${FONT_FAMILY}`,
    'center',
    'middle',
    sbW - 4,
  )
  ctx.restore()

  if (activeHint?.type === 'deal') {
    strokeBox(ctx, sr.x - 1.5, sr.y - 1.5, sr.w + 3, sr.h + 3, sRad + 1, pulseGold(now, reduced), 2.8)
  }
  if (showReticle && cursor.type === 'stock') {
    drawDashedCursor(ctx, sr.x, sr.y, sr.w, sr.h, sRad)
  }

  // 2. Golden Pocket Reserve Slot
  const pr = layout.pocketRect
  const pocketOn = state.pocketEnabled
  const pRad = Math.max(4, Math.min(8, pr.w * 0.13))
  ctx.save()
  if (pocketOn) {
    const pg = ctx.createLinearGradient(pr.x, pr.y, pr.x, pr.y + pr.h)
    pg.addColorStop(0, '#fef4d4')
    pg.addColorStop(1, '#ecd286')
    fillBox(ctx, pr.x, pr.y, pr.w, pr.h, pRad, pg, '#d4931d', 2)
  } else {
    fillBox(ctx, pr.x, pr.y, pr.w, pr.h, pRad, 'rgba(12,32,20,0.28)')
    ctx.setLineDash([3, 3])
    strokeBox(ctx, pr.x, pr.y, pr.w, pr.h, pRad, 'rgba(224,186,98,0.54)', 1.2)
    ctx.setLineDash([])
  }
  if (hoverDst?.type === 'pocket') {
    strokeBox(ctx, pr.x - 1, pr.y - 1, pr.w + 2, pr.h + 2, pRad + 1, '#6be09d', 2.6)
  } else if (activeHint?.type === 'move' && activeHint.dst.type === 'pocket') {
    strokeBox(ctx, pr.x - 1, pr.y - 1, pr.w + 2, pr.h + 2, pRad + 1, pulseGold(now, reduced), 2.6)
  }

  if (state.pocketCard && !flyingIds.has(state.pocketCard.id) && !dragIds.has(state.pocketCard.id)) {
    const isSel = selected?.type === 'pocket'
    drawCard(
      ctx,
      state.pocketCard,
      pr.x + (anims.shakeCardId === state.pocketCard.id ? shakeOffset : 0),
      pr.y + (isSel ? -2 : 0),
      pr.w,
      pr.h,
      {
        selected: isSel,
        hint: activeHint?.type === 'move' && activeHint.src.type === 'pocket',
        now,
        reduced,
      },
    )
    strokeBox(ctx, pr.x - 0.5, pr.y - 0.5, pr.w + 1, pr.h + 1, pRad, '#d4931d', 1.8)
  } else {
    const inkColor = pocketOn ? '#734403' : 'rgba(244,218,148,0.82)'
    drawText(
      ctx,
      '★',
      pr.x + pr.w / 2,
      pr.y + pr.h * 0.36,
      inkColor,
      `800 ${layout.narrow ? '11' : '13'}px ${FONT_FAMILY}`,
    )
    drawText(
      ctx,
      pocketOn ? 'POCKET' : '1× GOLD',
      pr.x + pr.w / 2,
      pr.y + pr.h * 0.72,
      inkColor,
      `700 ${layout.narrow ? '7.5' : '9'}px ${FONT_FAMILY}`,
      'center',
      'middle',
      pr.w - 4,
    )
  }
  if (showReticle && cursor.type === 'pocket') {
    drawDashedCursor(ctx, pr.x, pr.y, pr.w, pr.h, pRad)
  }
  ctx.restore()

  // 3. Eight Trophy Foundation Slots
  for (let i = 0; i < 8; i++) {
    const tr = layout.trophyRects[i]
    if (!tr) continue
    const rad = Math.max(3, Math.min(7, tr.w * 0.14))
    const comp = state.completed[i]
    if (comp) {
      drawCard(ctx, { id: -1, suit: comp.suit, rank: 13, up: true }, tr.x, tr.y, tr.w, tr.h, {
        now,
        reduced,
      })
      strokeBox(ctx, tr.x, tr.y, tr.w, tr.h, rad, '#e0a630', 1.6)
    } else {
      fillBox(ctx, tr.x, tr.y, tr.w, tr.h, rad, 'rgba(10,30,18,0.28)', 'rgba(202,224,200,0.26)', 1)
      drawText(
        ctx,
        'K',
        tr.x + tr.w / 2,
        tr.y + tr.h * 0.5,
        'rgba(218,234,214,0.34)',
        `700 ${layout.narrow ? '8.5' : '10'}px Georgia,serif`,
      )
    }
  }

  // 4. Ten Tableau Columns
  for (let ci = 0; ci < TABLEAU_COLS; ci++) {
    const col = state.tableau[ci]
    const cr = layout.cols[ci]
    if (!cr) continue
    const rad = Math.max(3.2, Math.min(8.5, cr.w * 0.13))
    const isCursorCol = showReticle && cursor.type === 'tableau' && cursor.col === ci
    const isDropCol = Boolean(hoverDst && hoverDst.type === 'tableau' && hoverDst.col === ci)
    const isHintDst = Boolean(
      activeHint?.type === 'move' && activeHint.dst.type === 'tableau' && activeHint.dst.col === ci,
    )
    const isWarn = warnSet.has(ci)

    fillBox(
      ctx,
      cr.x,
      cr.y,
      cr.w,
      cr.h,
      rad,
      isWarn ? 'rgba(246,184,56,0.26)' : 'rgba(10,30,18,0.24)',
      isWarn ? '#f7c548' : isDropCol ? '#6be09d' : 'rgba(204,226,204,0.26)',
      isWarn || isDropCol ? 2.2 : 1,
    )

    if (col.length === 0) {
      drawText(
        ctx,
        isWarn ? 'FILL' : String((ci + 1) % 10),
        cr.x + cr.w / 2,
        cr.y + cr.h * 0.5,
        isWarn ? '#fde078' : 'rgba(218,236,218,0.36)',
        `700 ${layout.narrow ? '8.5' : '11'}px ${FONT_FAMILY}`,
      )
      if (isHintDst) {
        strokeBox(ctx, cr.x - 1, cr.y - 1, cr.w + 2, cr.h + 2, rad + 1, pulseGold(now, reduced), 2.6)
      }
      if (isCursorCol) drawDashedCursor(ctx, cr.x, cr.y, cr.w, cr.h, rad)
      continue
    }

    const movableStart = runStartIndex(col)
    for (let i = 0; i < col.length; i++) {
      const card = col[i]
      if (flyingIds.has(card.id) || dragIds.has(card.id)) continue
      const cy = cr.ys[i]
      if (!card.up) {
        drawCardBack(ctx, cr.x, cy, cr.w, cr.h, i < col.length - 1)
        continue
      }
      const isSel = Boolean(
        selected?.type === 'tableau' &&
          selected.col === ci &&
          i >= (selected.cardIndex ?? col.length - 1),
      )
      const isHintSrc = Boolean(
        activeHint?.type === 'move' &&
          activeHint.src.type === 'tableau' &&
          activeHint.src.col === ci &&
          i >= (activeHint.src.cardIndex ?? col.length - 1),
      )
      drawCard(
        ctx,
        card,
        cr.x + (anims.shakeCardId === card.id ? shakeOffset : 0),
        cy + (isSel ? -2.5 : 0),
        cr.w,
        cr.h,
        {
          selected: isSel,
          hint: isHintSrc || (isHintDst && i === col.length - 1),
          covered: i < col.length - 1,
          dim: i < movableStart,
          now,
          reduced,
        },
      )
      if (i === col.length - 1 && isDropCol) {
        strokeBox(ctx, cr.x - 1, cy - 1, cr.w + 2, cr.h + 2, rad + 1, '#6be09d', 2.5)
      }
      if (i === col.length - 1 && isCursorCol) {
        drawDashedCursor(ctx, cr.x, cy, cr.w, cr.h, rad)
      }
    }
  }

  // 5. Flying card animations
  for (let i = 0; i < anims.flights.length; i++) {
    const fl = anims.flights[i]
    if (now < fl.t0) {
      drawCard(ctx, fl.card, fl.x0, fl.y0, fl.w0, fl.h0, { now, reduced })
      continue
    }
    const p = clamp(Math.max(0, now - fl.t0) / Math.max(1, fl.dur), 0, 1)
    const ease = 1 - Math.pow(1 - p, 3)
    drawCard(
      ctx,
      fl.card,
      fl.x0 + (fl.x1 - fl.x0) * ease,
      fl.y0 + (fl.y1 - fl.y0) * ease - Math.sin(p * Math.PI) * 11,
      Math.max(1, fl.w0 + (fl.w1 - fl.w0) * ease),
      Math.max(1, fl.h0 + (fl.h1 - fl.h0) * ease),
      { lifted: true, now, reduced },
    )
  }

  // 6. Active dragged run
  if (drag && drag.active) {
    const dx = drag.curX - drag.offX
    const dy = drag.curY - drag.offY
    const step = layout.narrow ? 15 : 21
    for (let i = 0; i < drag.cards.length; i++) {
      drawCard(ctx, drag.cards[i], dx, dy + i * step, layout.cw, layout.ch, {
        lifted: true,
        selected: i === 0,
        covered: i < drag.cards.length - 1,
        now,
        reduced,
      })
    }
  }

  // 7. Victory card cascade waterfall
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
    wc.vy += 560 * stepDt
    if (wc.y + wc.h > h - 16) {
      wc.y = h - 16 - wc.h
      wc.vy = -Math.abs(wc.vy) * 0.72
    }
    if (wc.x < -wc.w - 20 || wc.x > w + 20) {
      anims.winCards.splice(i, 1)
      continue
    }
    drawCard(ctx, wc.card, wc.x, wc.y, wc.w, wc.h, { lifted: true, now, reduced })
  }

  // 8. Celebration rings
  for (let i = anims.rings.length - 1; i >= 0; i--) {
    const ring = anims.rings[i]
    if (now < ring.t0) continue
    const p = clamp(Math.max(0, now - ring.t0) / Math.max(1, ring.dur), 0, 1)
    if (p >= 1) {
      anims.rings.splice(i, 1)
      continue
    }
    ctx.save()
    ctx.globalAlpha = Math.max(0, (1 - p) * 0.8)
    ctx.strokeStyle = ring.color
    ctx.lineWidth = Math.max(1, 2.6 * (1 - p))
    circlePath(ctx, ring.x, ring.y, Math.max(0.5, ring.r0 + (ring.r1 - ring.r0) * p))
    ctx.stroke()
    ctx.restore()
  }

  // 9. Celebration particles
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

  // 10. Dynamic measureText edge-clamped floating popups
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
    ctx.font = `800 12px ${FONT_FAMILY}`
    const pillW = Math.min(w - 16, ctx.measureText(pp.text).width + 16)
    const pillH = 20
    const pxClamped = clamp(pp.x, pillW / 2 + 8, w - pillW / 2 - 8)
    const py = clamp(pp.y - p * 24, pillH / 2 + 6, h - pillH / 2 - 6)
    fillBox(ctx, pxClamped - pillW / 2, py - pillH / 2, pillW, pillH, 10, 'rgba(16,38,24,0.92)', pp.color, 1.2)
    drawText(ctx, pp.text, pxClamped, py + 0.5, pp.color, `800 12px ${FONT_FAMILY}`)
    ctx.restore()
  }

  // 11. Dynamic measureText bottom legend pill (clears tableau & never clips)
  const legendText = layout.narrow
    ? 'Tap Smart Move · Drag same-suit runs · Build K→A'
    : 'Tap card/run for Smart Move · Drag same-suit runs · Complete 8 K→A trophy runs'
  ctx.save()
  ctx.font = `600 ${layout.narrow ? '9' : '10'}px ${FONT_FAMILY}`
  const legendW = Math.min(w - 14, ctx.measureText(legendText).width + 16)
  const legendH = layout.narrow ? 15 : 17
  const legendX = (w - legendW) / 2
  const legendY = h - legendH - 4
  fillBox(
    ctx,
    legendX,
    legendY,
    legendW,
    legendH,
    legendH / 2,
    'rgba(12,32,20,0.68)',
    'rgba(220,185,104,0.32)',
    0.9,
  )
  drawText(
    ctx,
    legendText,
    w / 2,
    legendY + legendH / 2 + 0.5,
    'rgba(242,246,236,0.88)',
    `600 ${layout.narrow ? '9' : '10'}px ${FONT_FAMILY}`,
    'center',
    'middle',
    legendW - 10,
  )
  ctx.restore()

  ctx.restore()

  return (
    anims.flights.length > 0 ||
    anims.rings.length > 0 ||
    anims.particles.length > 0 ||
    anims.popups.length > 0 ||
    anims.winCards.length > 0 ||
    anims.shakeCardId >= 0 ||
    warnActive ||
    Boolean(activeHint && !reduced)
  )
}
