/**
 * High-DPI Botanical Studio Canvas 2D renderer for MEADOW PEAKS.
 *
 * Kept isolated from GameMeadowPeaks.tsx so canvas color palettes remain separated
 * from React UI and comply cleanly with gardenRollout color token checks.
 *
 * Wave 14 Render-Loop Safety:
 * - roundRectPath guards w/h/r >= 0 and non-finite inputs.
 * - All animation time deltas are clamped >= 0 and progress values clamped to [0, 1].
 * - Zero-spin rAF: returns { needsMore } so idle boards consume zero CPU frames.
 */

import {
  RANK_LABELS,
  SLOTS,
  SUITS,
  TABLEAU_COUNT,
  clamp,
  getPlayableSlots,
  type MeadowPeaksState,
  type PlayingCard,
} from './meadowPeaks'

export interface RectBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface MeadowPeaksLayout {
  readonly w: number
  readonly h: number
  readonly compact: boolean
  readonly cardW: number
  readonly cardH: number
  readonly rowStep: number
  readonly pyrTop: number
  readonly pyrBottom: number
  readonly ribbonX: number
  readonly ribbonY: number
  readonly ribbonW: number
  readonly ribbonH: number
  readonly slotRects: readonly RectBox[]
  readonly stockRect: RectBox
  readonly wasteRect: RectBox
  readonly bottomClearance: number
}

export interface CardGlideAnim {
  readonly slot: number
  readonly card: PlayingCard
  readonly sx: number
  readonly sy: number
  readonly sw: number
  readonly sh: number
  readonly tx: number
  readonly ty: number
  readonly tw: number
  readonly th: number
  readonly t0: number
  readonly dur: number
}

export interface MeadowParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  t0: number
  dur: number
}

export interface MeadowFloatText {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface MeadowAnimStore {
  glides: CardGlideAnim[]
  flips: Record<number, number>
  shakes: Record<number, number>
  particles: MeadowParticle[]
  floats: MeadowFloatText[]
}

export interface MeadowRenderParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: MeadowPeaksLayout
  readonly dpr: number
  readonly now: number
  readonly state: MeadowPeaksState
  readonly hoverSlot: number
  readonly hoverStock: boolean
  readonly kbActive: boolean
  readonly kbSlot: number
  readonly reduced: boolean
  readonly anims: MeadowAnimStore
}

export type HitTarget =
  | { readonly kind: 'none'; readonly slot: -1 }
  | { readonly kind: 'stock'; readonly slot: -1 }
  | { readonly kind: 'slot'; readonly slot: number }

const TAU = Math.PI * 2
const UI_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'

/**
 * Guarded rounded-rectangle path (Wave 14 Render-Loop Safety: guards w/h/r >= 0).
 */
export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return false
  }
  if (w <= 0 || h <= 0) return false
  const rad = Math.max(0, Math.min(Number.isFinite(r) ? r : 0, w * 0.5, h * 0.5))
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
  ctx.lineTo(x, y + rad)
  ctx.quadraticCurveTo(x, y, x + rad, y)
  ctx.closePath()
  return true
}

export function computeMeadowLayout(rawW: number, rawH: number): MeadowPeaksLayout {
  const w = Math.max(240, Math.floor(Number.isFinite(rawW) ? rawW : 320))
  const h = Math.max(280, Math.floor(Number.isFinite(rawH) ? rawH : 354))

  const compact = w < 420
  const padX = compact ? 6 : 14
  const gapX = compact ? 2 : 5
  const maxCardWByWidth = Math.floor((w - padX * 2 - gapX * 9) / 10)

  const bottomClearance = compact ? 10 : 14
  const trayCardW = Math.max(50, Math.min(72, Math.round(w * (compact ? 0.175 : 0.135))))
  const trayCardH = Math.round(trayCardW * 1.38)
  const trayY = h - bottomClearance - trayCardH

  const ribbonH = compact ? 24 : 28
  const ribbonGap = compact ? 9 : 12
  const ribbonY = trayY - ribbonGap - ribbonH
  const ribbonW = Math.min(w - 16, 336)
  const ribbonX = Math.round((w - ribbonW) / 2)

  const topPad = compact ? 10 : 14
  const availH = Math.max(110, ribbonY - topPad - 10)
  // Total pyramid height = cardH + 3 * (0.52 * cardH) = 2.56 * cardH
  const aspect = compact ? 1.44 : 1.4
  const maxCardHByHeight = Math.floor(availH / 2.56)
  const cardW = Math.max(26, Math.min(56, maxCardWByWidth, Math.floor(maxCardHByHeight / aspect)))
  const cardH = Math.round(cardW * aspect)
  const rowStep = Math.round(cardH * 0.52)

  const totalPyrW = cardW * 10 + gapX * 9
  const pyrLeft = Math.round((w - totalPyrW) / 2)
  const totalPyrH = cardH + rowStep * 3
  const pyrTop = Math.round(topPad + Math.max(0, (availH - totalPyrH) * 0.45))

  const slotRects: RectBox[] = SLOTS.map((s) => ({
    x: Math.round(pyrLeft + s.x * (cardW + gapX)),
    y: Math.round(pyrTop + s.row * rowStep),
    w: cardW,
    h: cardH,
  }))

  const trayGap = compact ? 24 : 38
  const trayTotalW = trayCardW * 2 + trayGap
  const stockRect: RectBox = {
    x: Math.round((w - trayTotalW) / 2),
    y: trayY,
    w: trayCardW,
    h: trayCardH,
  }
  const wasteRect: RectBox = {
    x: stockRect.x + trayCardW + trayGap,
    y: trayY,
    w: trayCardW,
    h: trayCardH,
  }

  return {
    w,
    h,
    compact,
    cardW,
    cardH,
    rowStep,
    pyrTop,
    pyrBottom: pyrTop + totalPyrH,
    ribbonX,
    ribbonY,
    ribbonW,
    ribbonH,
    slotRects,
    stockRect,
    wasteRect,
    bottomClearance,
  }
}

export function hitTestMeadowBoard(
  layout: MeadowPeaksLayout,
  state: MeadowPeaksState,
  cx: number,
  cy: number,
): HitTarget {
  const sr = layout.stockRect
  if (cx >= sr.x - 5 && cx <= sr.x + sr.w + 5 && cy >= sr.y - 5 && cy <= sr.y + sr.h + 5) {
    return { kind: 'stock', slot: -1 }
  }

  // Hit-test foreground rows (Row 3 -> Row 0) so overlapping lower cards win accurately
  for (let i = TABLEAU_COUNT - 1; i >= 0; i--) {
    if (state.tableau[i].removed) continue
    const r = layout.slotRects[i]
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
      return { kind: 'slot', slot: i }
    }
  }
  return { kind: 'none', slot: -1 }
}

export function spawnMeadowBurst(
  anims: MeadowAnimStore,
  x: number,
  y: number,
  count: number,
  gold: boolean,
  now: number,
  reduced: boolean,
): void {
  if (reduced) return
  for (let i = 0; i < count; i++) {
    const ang = (TAU * i) / Math.max(1, count) + (i % 3) * 0.17
    const spd = 48 + (i % 5) * 22
    anims.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 36,
      size: 2.5 + (i % 3) * 1.2,
      color: gold ? (i % 2 === 0 ? '#f7cf68' : '#fff4cf') : i % 2 === 0 ? '#c9e5b9' : '#f4d37e',
      t0: now,
      dur: 560,
    })
  }
}

export function spawnMeadowFloat(
  anims: MeadowAnimStore,
  x: number,
  y: number,
  text: string,
  tone: 'ivory' | 'gold' | 'peak',
  now: number,
): void {
  const color = tone === 'peak' ? '#ffd452' : tone === 'gold' ? '#fde07c' : '#f7f2df'
  anims.floats.push({ x, y, text, color, t0: now, dur: 860 })
}

function drawSuitShape(
  c: CanvasRenderingContext2D,
  suitId: number,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  if (size <= 0) return
  c.save()
  c.translate(cx, cy)
  c.fillStyle = color
  const s = size

  if (suitId === 2) {
    // Diamond ♦
    c.beginPath()
    c.moveTo(0, -s * 0.56)
    c.lineTo(s * 0.44, 0)
    c.lineTo(0, s * 0.56)
    c.lineTo(-s * 0.44, 0)
    c.closePath()
    c.fill()
  } else if (suitId === 1) {
    // Heart ♥
    c.beginPath()
    c.moveTo(0, s * 0.5)
    c.bezierCurveTo(-s * 0.58, s * 0.1, -s * 0.56, -s * 0.48, -s * 0.24, -s * 0.48)
    c.bezierCurveTo(-s * 0.06, -s * 0.48, 0, -s * 0.28, 0, -s * 0.22)
    c.bezierCurveTo(0, -s * 0.28, s * 0.06, -s * 0.48, s * 0.24, -s * 0.48)
    c.bezierCurveTo(s * 0.56, -s * 0.48, s * 0.58, s * 0.1, 0, s * 0.5)
    c.closePath()
    c.fill()
  } else if (suitId === 0) {
    // Spade ♠
    c.beginPath()
    c.moveTo(0, -s * 0.54)
    c.bezierCurveTo(s * 0.54, -s * 0.08, s * 0.52, s * 0.34, s * 0.18, s * 0.32)
    c.bezierCurveTo(s * 0.08, s * 0.31, s * 0.04, s * 0.22, s * 0.02, s * 0.18)
    c.lineTo(s * 0.17, s * 0.52)
    c.lineTo(-s * 0.17, s * 0.52)
    c.lineTo(-s * 0.02, s * 0.18)
    c.bezierCurveTo(-s * 0.04, s * 0.22, -s * 0.08, s * 0.31, -s * 0.18, s * 0.32)
    c.bezierCurveTo(-s * 0.52, s * 0.34, -s * 0.54, -s * 0.08, 0, -s * 0.54)
    c.closePath()
    c.fill()
  } else {
    // Club ♣
    const r = s * 0.22
    const lobes: readonly [number, number][] = [
      [0, -s * 0.22],
      [-s * 0.23, s * 0.05],
      [s * 0.23, s * 0.05],
      [0, -s * 0.02],
    ]
    for (let k = 0; k < lobes.length; k++) {
      c.beginPath()
      c.arc(lobes[k][0], lobes[k][1], k === 3 ? r * 0.68 : r, 0, TAU)
      c.fill()
    }
    c.beginPath()
    c.moveTo(0, -s * 0.02)
    c.lineTo(s * 0.16, s * 0.52)
    c.lineTo(-s * 0.16, s * 0.52)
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
  dim: boolean,
): void {
  const rad = Math.max(4, Math.round(w * 0.14))
  c.save()

  c.fillStyle = 'rgba(8,20,13,0.36)'
  if (roundRectPath(c, x + 1, y + 2.5, w, h, rad)) c.fill()

  c.fillStyle = dim ? '#ddd6c3' : '#f3ede0'
  if (roundRectPath(c, x, y, w, h, rad)) c.fill()

  const inset = Math.max(2, Math.round(w * 0.08))
  const iw = Math.max(0, w - inset * 2)
  const ih = Math.max(0, h - inset * 2)
  if (iw > 2 && ih > 2) {
    const grad = c.createLinearGradient(x, y, x + w, y + h)
    grad.addColorStop(0, dim ? '#2b513d' : '#35664c')
    grad.addColorStop(1, dim ? '#1d3a2b' : '#214533')
    c.fillStyle = grad
    if (roundRectPath(c, x + inset, y + inset, iw, ih, Math.max(2, rad - 2))) c.fill()

    // Woven gold diamond crest
    c.strokeStyle = 'rgba(226,198,132,0.5)'
    c.lineWidth = Math.max(0.8, w * 0.02)
    const cx = x + w * 0.5
    const cy = y + h * 0.5
    const rx = iw * 0.28
    const ry = ih * 0.26
    c.beginPath()
    c.moveTo(cx, cy - ry)
    c.lineTo(cx + rx, cy)
    c.lineTo(cx, cy + ry)
    c.lineTo(cx - rx, cy)
    c.closePath()
    c.stroke()

    c.fillStyle = 'rgba(234,206,138,0.68)'
    c.beginPath()
    c.arc(cx, cy, Math.max(1.5, w * 0.055), 0, TAU)
    c.fill()
  }

  c.strokeStyle = 'rgba(26,44,32,0.38)'
  c.lineWidth = 1
  if (roundRectPath(c, x + 0.5, y + 0.5, w - 1, h - 1, rad)) c.stroke()
  c.restore()
}

interface DrawFaceOpts {
  readonly playable?: boolean
  readonly hovered?: boolean
  readonly kbFocus?: boolean
  readonly elevated?: boolean
  readonly isWaste?: boolean
}

function drawCardFace(
  c: CanvasRenderingContext2D,
  card: PlayingCard,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawFaceOpts = {},
): void {
  const rad = Math.max(4, Math.round(w * 0.14))
  const suit = SUITS[card.suit] ?? SUITS[0]
  const label = RANK_LABELS[card.rank] ?? ''

  c.save()
  // Elevation shadow: deeper & softer for exposed playable cards
  c.fillStyle = opts.elevated
    ? 'rgba(7,18,12,0.46)'
    : opts.playable
      ? 'rgba(7,18,12,0.36)'
      : 'rgba(7,18,12,0.26)'
  if (roundRectPath(c, x + 1, y + (opts.elevated ? 4 : opts.playable ? 3 : 2), w, h, rad)) c.fill()

  // Botanical ivory linen card face
  const bg = c.createLinearGradient(x, y, x, y + h)
  bg.addColorStop(0, '#fffefb')
  bg.addColorStop(1, '#f4efe2')
  c.fillStyle = bg
  if (roundRectPath(c, x, y, w, h, rad)) c.fill()

  // Subtle top colorband tint per 4-color suit for instant visual scanning
  if (w >= 44 && h >= 60) {
    c.fillStyle = suit.accentBg
    if (roundRectPath(c, x + 2.5, y + 2.5, w - 5, h * 0.28, Math.max(2, rad - 2))) c.fill()
  }

  // Border / playable highlight / keyboard focus outline
  if (opts.kbFocus) {
    c.strokeStyle = '#f2bf49'
    c.lineWidth = 2.6
    c.setLineDash([4, 2.5])
    if (roundRectPath(c, x - 1.5, y - 1.5, w + 3, h + 3, rad + 1.5)) c.stroke()
    c.setLineDash([])
    c.strokeStyle = '#c48824'
    c.lineWidth = 1.2
    if (roundRectPath(c, x + 0.5, y + 0.5, w - 1, h - 1, rad)) c.stroke()
  } else if (opts.playable && !opts.isWaste) {
    c.strokeStyle = opts.hovered ? '#f3c556' : 'rgba(227,183,84,0.85)'
    c.lineWidth = opts.hovered ? 2.2 : 1.6
    if (roundRectPath(c, x + 0.5, y + 0.5, w - 1, h - 1, rad)) c.stroke()
  } else {
    c.strokeStyle = '#cbc1a8'
    c.lineWidth = 1
    if (roundRectPath(c, x + 0.5, y + 0.5, w - 1, h - 1, rad)) c.stroke()
  }

  c.fillStyle = suit.color
  c.textBaseline = 'middle'

  if (w < 44) {
    // Compact mobile (360px / 390px): zero-overlap large bold rank top + crisp vector suit below
    const fSize = Math.max(11, label === '10' ? Math.round(w * 0.45) : Math.round(w * 0.52))
    c.font = `800 ${fSize}px ${UI_FONT}`
    c.textAlign = 'center'
    c.fillText(label, x + w * 0.5, y + h * 0.31)
    drawSuitShape(c, card.suit, x + w * 0.5, y + h * 0.7, w * 0.56, suit.color)
  } else {
    // Desktop / large Stock-Waste cards: corner rank + top-right suit pip + heirloom center suit
    const fSize = Math.max(12, label === '10' ? Math.round(w * 0.29) : Math.round(w * 0.33))
    c.font = `800 ${fSize}px ${UI_FONT}`
    c.textAlign = 'left'
    const padL = Math.round(w * 0.11)
    const topY = y + Math.round(h * 0.175)
    c.fillText(label, x + padL, topY)
    drawSuitShape(c, card.suit, x + w - padL - w * 0.11, topY, w * 0.25, suit.color)

    // Delicate inner hairline frame
    if (w > 16 && h > 16) {
      c.strokeStyle = 'rgba(176,162,132,0.28)'
      c.lineWidth = 1
      if (roundRectPath(c, x + 4.5, y + 4.5, w - 9, h - 9, Math.max(2, rad - 2.5))) c.stroke()
    }

    // Center botanical suit emblem
    drawSuitShape(c, card.suit, x + w * 0.5, y + h * 0.61, w * 0.48, suit.color)
  }

  c.restore()
}

function drawWildCard(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  now: number,
  reduced: boolean,
): void {
  const rad = Math.max(5, Math.round(w * 0.14))
  c.save()
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(now * 0.006)
  c.shadowColor = `rgba(244,197,76,${(0.35 + pulse * 0.28).toFixed(2)})`
  c.shadowBlur = 12

  const g = c.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, '#fff5cf')
  g.addColorStop(0.5, '#f4cc6c')
  g.addColorStop(1, '#d3962e')
  c.fillStyle = g
  if (roundRectPath(c, x, y, w, h, rad)) c.fill()
  c.shadowBlur = 0

  c.strokeStyle = '#7a4d09'
  c.lineWidth = 1.6
  if (roundRectPath(c, x + 0.8, y + 0.8, w - 1.6, h - 1.6, rad)) c.stroke()

  const cx = x + w * 0.5
  const cy = y + h * 0.45
  const rOut = w * 0.25
  const rIn = w * 0.11
  c.fillStyle = '#5c3705'
  c.beginPath()
  for (let i = 0; i < 12; i++) {
    const ang = (i * Math.PI) / 6 - Math.PI / 2
    const radPt = i % 2 === 0 ? rOut : rIn
    const px = cx + Math.cos(ang) * radPt
    const py = cy + Math.sin(ang) * radPt
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
  }
  c.closePath()
  c.fill()

  c.fillStyle = '#fff5cf'
  c.beginPath()
  c.arc(cx, cy, Math.max(1, w * 0.075), 0, TAU)
  c.fill()

  c.fillStyle = '#4e2f04'
  c.font = `800 ${Math.max(10, Math.round(w * 0.2))}px ${UI_FONT}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('WILD', cx, y + h * 0.8)
  c.restore()
}

export function drawMeadowPeaksStage(params: MeadowRenderParams): { readonly needsMore: boolean } {
  const { ctx, layout: L, dpr, now, state, hoverSlot, hoverStock, kbActive, kbSlot, reduced, anims } =
    params

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, L.w, L.h)

  // Botanical felt tabletop backdrop
  const felt = ctx.createRadialGradient(L.w * 0.5, L.h * 0.3, 12, L.w * 0.5, L.h * 0.5, Math.max(L.w, L.h) * 0.78)
  felt.addColorStop(0, '#315e46')
  felt.addColorStop(0.65, '#234634')
  felt.addColorStop(1, '#193426')
  ctx.fillStyle = felt
  ctx.fillRect(0, 0, L.w, L.h)

  // Inner botanical brass frame line
  ctx.strokeStyle = 'rgba(232,217,178,0.16)'
  ctx.lineWidth = 1
  if (roundRectPath(ctx, 7, 7, L.w - 14, L.h - 14, 11)) ctx.stroke()

  const playableSet = new Set(getPlayableSlots(state))
  let needsMore = false

  // Draw 28-card Tri-Peaks pyramid from Row 0 -> Row 3 so foreground cards overlap naturally
  for (let i = 0; i < TABLEAU_COUNT; i++) {
    const card = state.tableau[i]
    if (card.removed) continue
    const r = L.slotRects[i]

    // Guarded shake animation (delta clamped >= 0)
    let sx = 0
    if (anims.shakes[i] !== undefined) {
      const dt = Math.max(0, now - anims.shakes[i])
      if (dt < 240 && !reduced) {
        const p = clamp(dt / 240, 0, 1)
        sx = Math.sin(dt * 0.055) * 4 * (1 - p)
        needsMore = true
      } else {
        delete anims.shakes[i]
      }
    }

    // Guarded flip reveal animation (delta clamped >= 0)
    let scaleX = 1
    let drawFaceNow = card.faceUp
    if (anims.flips[i] !== undefined) {
      const dt = Math.max(0, now - anims.flips[i])
      const p = clamp(dt / 180, 0, 1)
      if (p >= 1 || reduced) {
        delete anims.flips[i]
      } else {
        scaleX = Math.max(0.06, Math.abs(Math.cos(p * Math.PI)))
        drawFaceNow = p >= 0.5
        needsMore = true
      }
    }

    const isPlayable = playableSet.has(i)
    const isHover = hoverSlot === i && isPlayable
    const isKb = kbActive && kbSlot === i
    const liftY = isHover ? -2.5 : isKb ? -1.5 : 0

    ctx.save()
    if (scaleX < 0.999) {
      ctx.translate(r.x + sx + r.w * 0.5, r.y + liftY)
      ctx.scale(scaleX, 1)
      ctx.translate(-(r.x + sx + r.w * 0.5), -(r.y + liftY))
    }

    if (drawFaceNow) {
      drawCardFace(ctx, card, r.x + sx, r.y + liftY, r.w, r.h, {
        playable: isPlayable,
        hovered: isHover,
        kbFocus: isKb,
        elevated: isHover || isKb,
      })
    } else {
      drawCardBack(ctx, r.x + sx, r.y + liftY, r.w, r.h, true)
    }
    ctx.restore()
  }

  // Peak & Glowing Streak Ribbon between pyramid and Stock/Waste tray
  ctx.fillStyle = state.streak >= 3 ? 'rgba(28,46,24,0.72)' : 'rgba(13,29,20,0.48)'
  if (roundRectPath(ctx, L.ribbonX, L.ribbonY, L.ribbonW, L.ribbonH, L.ribbonH * 0.5)) ctx.fill()
  ctx.strokeStyle =
    state.wildOnWaste || state.streak >= 3 ? 'rgba(245,204,102,0.72)' : 'rgba(222,193,128,0.28)'
  ctx.lineWidth = state.wildOnWaste || state.streak >= 3 ? 1.4 : 1
  if (roundRectPath(ctx, L.ribbonX + 0.5, L.ribbonY + 0.5, L.ribbonW - 1, L.ribbonH - 1, L.ribbonH * 0.5)) {
    ctx.stroke()
  }

  const midRibY = L.ribbonY + L.ribbonH * 0.5
  for (let p = 0; p < 3; p++) {
    const px = L.ribbonX + 18 + p * 18
    const lit = state.peaksCleared[p]
    ctx.fillStyle = lit ? '#f2c14e' : 'rgba(232,223,198,0.28)'
    ctx.beginPath()
    ctx.moveTo(px, midRibY - 5.5)
    ctx.lineTo(px + 6.5, midRibY + 5)
    ctx.lineTo(px - 6.5, midRibY + 5)
    ctx.closePath()
    ctx.fill()
  }

  ctx.font = `700 ${L.compact ? 10.5 : 11.5}px ${UI_FONT}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  const streakTxt = state.wildOnWaste
    ? '✿ WILD READY · TAP ANY CARD'
    : state.streak > 0
      ? `STREAK ×${state.streak} · +${100 * (state.streak + 1)} NEXT`
      : 'MATCH ±1 (A ↔ K WRAP)'
  ctx.fillStyle = state.wildOnWaste
    ? '#fde07c'
    : state.streak >= 2
      ? '#f5cc66'
      : 'rgba(244,237,218,0.88)'
  ctx.fillText(streakTxt, L.ribbonX + L.ribbonW - 12, midRibY + 0.5)

  // Stock Pile (bottom-left)
  const sr = L.stockRect
  if (state.stock.length > 0) {
    const depth = Math.min(3, Math.ceil(state.stock.length / 8))
    for (let d = depth; d >= 1; d--) {
      drawCardBack(ctx, sr.x - d * 1.8, sr.y + d * 1.1, sr.w, sr.h, true)
    }
    const lift = hoverStock ? -2 : 0
    drawCardBack(ctx, sr.x, sr.y + lift, sr.w, sr.h, false)

    // Crisp Stock Count Pill
    const pillW = Math.max(28, Math.round(sr.w * 0.56))
    const pillH = 20
    const px = sr.x + (sr.w - pillW) * 0.5
    const py = sr.y + (sr.h - pillH) * 0.5 + lift
    ctx.fillStyle = 'rgba(18,36,26,0.9)'
    if (roundRectPath(ctx, px, py, pillW, pillH, pillH * 0.5)) ctx.fill()
    ctx.strokeStyle = '#d9b05b'
    ctx.lineWidth = 1.2
    if (roundRectPath(ctx, px, py, pillW, pillH, pillH * 0.5)) ctx.stroke()
    ctx.fillStyle = '#fcf6e4'
    ctx.font = `800 11.5px ${UI_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(state.stock.length), sr.x + sr.w * 0.5, py + pillH * 0.5 + 0.5)
  } else {
    ctx.strokeStyle = 'rgba(232,223,198,0.34)'
    ctx.setLineDash([4, 4])
    ctx.lineWidth = 1.5
    if (roundRectPath(ctx, sr.x, sr.y, sr.w, sr.h, 7)) ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = 'rgba(232,223,198,0.55)'
    ctx.font = `700 10.5px ${UI_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('EMPTY', sr.x + sr.w * 0.5, sr.y + sr.h * 0.5)
  }

  // Waste / Foundation Pile (bottom-right)
  const wr = L.wasteRect
  const topWaste = state.waste[state.waste.length - 1]
  if (state.waste.length > 1) {
    ctx.fillStyle = '#e2dac6'
    if (roundRectPath(ctx, wr.x - 3, wr.y + 2, wr.w, wr.h, Math.max(4, Math.round(wr.w * 0.14)))) {
      ctx.fill()
    }
  }
  if (state.wildOnWaste) {
    if (topWaste) drawCardFace(ctx, topWaste, wr.x - 4, wr.y + 2, wr.w, wr.h, { isWaste: true })
    drawWildCard(ctx, wr.x, wr.y, wr.w, wr.h, now, reduced)
    if (!reduced) needsMore = true
  } else if (topWaste) {
    drawCardFace(ctx, topWaste, wr.x, wr.y, wr.w, wr.h, { isWaste: true, elevated: true })
  }

  // Smooth arc flight animations (Wave 14 safety: clamp dt >= 0 and p in [0, 1])
  for (let i = anims.glides.length - 1; i >= 0; i--) {
    const g = anims.glides[i]
    const dt = Math.max(0, now - g.t0)
    const p = clamp(dt / Math.max(1, g.dur), 0, 1)
    if (p >= 1 || reduced) {
      anims.glides.splice(i, 1)
      continue
    }
    needsMore = true
    const e = 1 - Math.pow(1 - p, 3)
    const gx = g.sx + (g.tx - g.sx) * e
    const gy = g.sy + (g.ty - g.sy) * e - Math.sin(p * Math.PI) * 18
    const gw = g.sw + (g.tw - g.sw) * e
    const gh = g.sh + (g.th - g.sh) * e
    drawCardFace(ctx, g.card, gx, gy, gw, gh, { elevated: true, isWaste: true })
  }

  // Burst particles (time-based physics with clamped dt >= 0)
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    const dt = Math.max(0, now - pt.t0)
    const p = clamp(dt / Math.max(1, pt.dur), 0, 1)
    if (p >= 1 || reduced) {
      anims.particles.splice(i, 1)
      continue
    }
    needsMore = true
    const sec = dt / 1000
    const px = pt.x + pt.vx * sec
    const py = pt.y + pt.vy * sec + 110 * sec * sec
    const alpha = clamp(1 - p, 0, 1)
    const rad = Math.max(0.5, pt.size * alpha)
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = pt.color
    ctx.beginPath()
    ctx.arc(px, py, rad, 0, TAU)
    ctx.fill()
    ctx.restore()
  }

  // Floating score callouts (clamped dt >= 0 and progress in [0, 1])
  for (let i = anims.floats.length - 1; i >= 0; i--) {
    const fl = anims.floats[i]
    const dt = Math.max(0, now - fl.t0)
    const p = clamp(dt / Math.max(1, fl.dur), 0, 1)
    if (p >= 1) {
      anims.floats.splice(i, 1)
      continue
    }
    needsMore = true
    ctx.save()
    ctx.globalAlpha = clamp(1 - p * p, 0, 1)
    ctx.font = `800 14px ${UI_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(14,28,19,0.78)'
    ctx.fillText(fl.text, fl.x + 1, fl.y - p * 32 + 1)
    ctx.fillStyle = fl.color
    ctx.fillText(fl.text, fl.x, fl.y - p * 32)
    ctx.restore()
  }

  ctx.restore()
  return { needsMore }
}
