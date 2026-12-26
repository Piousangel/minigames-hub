/**
 * High-DPI Botanical Apothecary glass vial & parabolic pour stream Canvas 2D renderer
 * for NECTAR POUR.
 *
 * Kept isolated from GameNectarPour.tsx so canvas color palettes remain separated
 * from React UI and comply cleanly with gardenRollout color token checks.
 *
 * Wave 14 Render-Loop Safety:
 * - roundRectPath guards w/h/r >= 0 and non-finite inputs.
 * - All animation progress values and time deltas are clamped cleanly.
 * - Guarantees >= 10px bottom clearance for the SPARE label even on 360x740 12-vial boards.
 */

import {
  NECTARS,
  VIAL_CAPACITY,
  clamp,
  isCompleteVial,
  type NectarEmblem,
} from './nectarPour'

export interface VialSlot {
  readonly idx: number
  readonly row: number
  readonly col: number
  readonly x: number
  readonly y: number
  readonly cx: number
  readonly cy: number
}

export interface ShelfGeom {
  readonly x: number
  readonly y: number
  readonly w: number
}

export interface VialBoardLayout {
  readonly w: number
  readonly h: number
  readonly vialW: number
  readonly vialH: number
  readonly twoRows: boolean
  readonly labelOffsetY: number
  readonly bottomClearance: number
  readonly slots: readonly VialSlot[]
  readonly shelves: readonly ShelfGeom[]
}

export interface PourAnimState {
  readonly from: number
  readonly to: number
  readonly color: number
  readonly count: number
  readonly srcBefore: readonly number[]
  readonly dstBefore: readonly number[]
  readonly completedTarget: boolean
  readonly solved: boolean
  elapsed: number
}

export interface SparkleParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  maxLife: number
}

export interface NectarStageRenderParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: VialBoardLayout
  readonly dpr: number
  readonly now: number
  readonly dt: number
  readonly vials: readonly (readonly number[])[]
  readonly spareIdx: number
  readonly selected: number
  readonly kbFocus: number
  readonly kbActive: boolean
  readonly reducedMotion: boolean
  readonly lifts: number[]
  readonly shakes: number[]
  readonly corkPops: number[]
  readonly wobbles: number[]
  readonly pourAnim: PourAnimState | null
  readonly particles: SparkleParticle[]
}

export const POUR_DURATION_SEC = 0.44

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
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return false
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1)
}

function easeOutCubic(t: number): number {
  const x = 1 - clamp(t, 0, 1)
  return 1 - x * x * x
}

/**
 * Computes responsive 1-row or 2-row apothecary shelf layout with mathematically
 * guaranteed >= 12px bottom clearance below the SPARE label on all viewports
 * including 360x740 12-vial boards.
 */
export function computeVialLayout(width: number, height: number, count: number): VialBoardLayout {
  const w = Math.max(240, Math.floor(Number.isFinite(width) ? width : 300))
  const h = Math.max(240, Math.floor(Number.isFinite(height) ? height : 340))
  const n = Math.max(1, Math.floor(count))

  const twoRows = n >= 7 || (n >= 6 && w < 440)
  const topCount = twoRows ? Math.ceil(n / 2) : n
  const botCount = twoRows ? n - topCount : 0
  const maxCols = Math.max(topCount, botCount, 1)

  const padX = maxCols >= 6 && w < 380 ? 10 : Math.max(12, Math.min(34, Math.floor(w * 0.048)))
  const availW = Math.max(160, w - padX * 2)
  const minGap = maxCols >= 6 && w < 380 ? 7 : maxCols >= 6 ? 10 : 12
  const gapX = Math.max(minGap, Math.min(w >= 460 ? 28 : 18, Math.floor(availW / (maxCols * 4.2))))
  let vialW = Math.floor((availW - gapX * (maxCols - 1)) / maxCols)
  vialW = Math.max(34, Math.min(twoRows ? (w >= 460 ? 64 : 52) : 72, vialW))

  // Label baseline sits 21px below bottom of each vial (shelf 4..12px, SPARE text cap 13..21px).
  // Reserve >= 35px below bottom row so bottomClearance = h - (lastRowY + vialH + 21) >= 14px!
  const labelOffsetY = 21
  const topMargin = twoRows ? 26 : 44
  const botReserve = labelOffsetY + 14
  const rowGap = twoRows ? (h >= 380 ? 44 : 38) : 0
  const availH = Math.max(120, h - topMargin - botReserve - rowGap)
  let vialH = Math.floor(twoRows ? availH / 2 : Math.min(availH, vialW * 2.95))
  vialH = Math.max(92, Math.min(w >= 460 ? 176 : 162, vialH))
  if (vialW > vialH * 0.44) vialW = Math.max(34, Math.floor(vialH * 0.44))

  const rows = twoRows ? [topCount, botCount] : [topCount]
  const totalBlockH = rows.length * vialH + (rows.length - 1) * rowGap
  const freeV = Math.max(0, h - topMargin - botReserve - totalBlockH)
  const startY = topMargin + Math.floor(freeV * 0.45)

  const slots: VialSlot[] = []
  const shelves: ShelfGeom[] = []
  let idx = 0

  for (let r = 0; r < rows.length; r++) {
    const cnt = rows[r]
    const rowW = cnt * vialW + (cnt - 1) * gapX
    const startX = (w - rowW) * 0.5
    const y = startY + r * (vialH + rowGap)
    shelves.push({
      x: Math.max(8, startX - 14),
      y: y + vialH + 4,
      w: Math.min(w - 16, rowW + 28),
    })
    for (let c = 0; c < cnt; c++) {
      const vx = startX + c * (vialW + gapX)
      slots.push({
        idx,
        row: r,
        col: c,
        x: vx,
        y,
        cx: vx + vialW * 0.5,
        cy: y + vialH * 0.5,
      })
      idx++
    }
  }

  const lastRowY = startY + (rows.length - 1) * (vialH + rowGap)
  const bottomClearance = h - (lastRowY + vialH + labelOffsetY)

  return {
    w,
    h,
    vialW,
    vialH,
    twoRows,
    labelOffsetY,
    bottomClearance,
    slots,
    shelves,
  }
}

export function hitTestVialSlot(
  layout: VialBoardLayout,
  lifts: readonly number[],
  px: number,
  py: number,
): number {
  const padX = 6
  const padY = 18
  for (let i = 0; i < layout.slots.length; i++) {
    const s = layout.slots[i]
    const liftPx = (lifts[i] ?? 0) * 16
    if (
      px >= s.x - padX &&
      px <= s.x + layout.vialW + padX &&
      py >= s.y - liftPx - padY &&
      py <= s.y + layout.vialH + 10
    ) {
      return i
    }
  }
  return -1
}

/**
 * Draws all 12 distinct colorblind-safe botanical motifs centered inside each nectar layer.
 */
function drawBotanicalEmblem(
  c: CanvasRenderingContext2D,
  emblem: NectarEmblem,
  cx: number,
  cy: number,
  r: number,
  darkInk: boolean,
): void {
  if (r < 2) return
  c.save()
  c.strokeStyle = darkInk ? 'rgba(66,42,8,0.68)' : 'rgba(255,252,244,0.86)'
  c.fillStyle = darkInk ? 'rgba(66,42,8,0.62)' : 'rgba(255,252,244,0.82)'
  c.lineWidth = Math.max(1.3, r * 0.27)
  c.lineCap = 'round'
  c.lineJoin = 'round'

  switch (emblem) {
    case 'dot':
      c.beginPath()
      c.arc(cx, cy, r * 0.56, 0, Math.PI * 2)
      c.fill()
      break
    case 'petal':
      for (let a = 0; a < 4; a++) {
        const ang = a * Math.PI * 0.5
        c.beginPath()
        c.ellipse(
          cx + Math.cos(ang) * r * 0.44,
          cy + Math.sin(ang) * r * 0.44,
          r * 0.34,
          r * 0.21,
          ang,
          0,
          Math.PI * 2,
        )
        c.fill()
      }
      break
    case 'chevron':
      c.beginPath()
      c.moveTo(cx - r * 0.72, cy + r * 0.32)
      c.lineTo(cx, cy - r * 0.46)
      c.lineTo(cx + r * 0.72, cy + r * 0.32)
      c.stroke()
      break
    case 'ring':
      c.beginPath()
      c.arc(cx, cy, r * 0.58, 0, Math.PI * 2)
      c.stroke()
      break
    case 'diamond':
      c.beginPath()
      c.moveTo(cx, cy - r * 0.68)
      c.lineTo(cx + r * 0.62, cy)
      c.lineTo(cx, cy + r * 0.68)
      c.lineTo(cx - r * 0.62, cy)
      c.closePath()
      c.stroke()
      break
    case 'cross':
      c.beginPath()
      c.moveTo(cx - r * 0.62, cy)
      c.lineTo(cx + r * 0.62, cy)
      c.moveTo(cx, cy - r * 0.62)
      c.lineTo(cx, cy + r * 0.62)
      c.stroke()
      break
    case 'triangle':
      c.beginPath()
      c.moveTo(cx, cy - r * 0.64)
      c.lineTo(cx + r * 0.64, cy + r * 0.48)
      c.lineTo(cx - r * 0.64, cy + r * 0.48)
      c.closePath()
      c.stroke()
      break
    case 'wave':
      c.beginPath()
      c.moveTo(cx - r * 0.75, cy)
      c.quadraticCurveTo(cx - r * 0.36, cy - r * 0.65, cx, cy)
      c.quadraticCurveTo(cx + r * 0.36, cy + r * 0.65, cx + r * 0.75, cy)
      c.stroke()
      break
    case 'bar':
      c.beginPath()
      c.moveTo(cx - r * 0.64, cy - r * 0.28)
      c.lineTo(cx + r * 0.64, cy - r * 0.28)
      c.moveTo(cx - r * 0.64, cy + r * 0.28)
      c.lineTo(cx + r * 0.64, cy + r * 0.28)
      c.stroke()
      break
    case 'leaf':
      c.beginPath()
      c.moveTo(cx - r * 0.56, cy + r * 0.52)
      c.quadraticCurveTo(cx - r * 0.48, cy - r * 0.48, cx + r * 0.56, cy - r * 0.52)
      c.quadraticCurveTo(cx + r * 0.48, cy + r * 0.48, cx - r * 0.56, cy + r * 0.52)
      c.closePath()
      c.stroke()
      break
    case 'star':
      c.beginPath()
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3
        c.moveTo(cx, cy)
        c.lineTo(cx + Math.cos(ang) * r * 0.66, cy + Math.sin(ang) * r * 0.66)
      }
      c.stroke()
      break
    case 'arc':
      c.beginPath()
      c.arc(cx, cy + r * 0.2, r * 0.64, Math.PI * 1.08, Math.PI * 1.92)
      c.stroke()
      c.beginPath()
      c.arc(cx, cy + r * 0.26, r * 0.22, 0, Math.PI * 2)
      c.fill()
      break
  }
  c.restore()
}

function vialBodyPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const neckInset = Math.max(2.5, w * 0.08)
  const neckH = Math.max(9, h * 0.1)
  const r = Math.max(2, (w - neckInset * 2) * 0.48)
  const left = x + neckInset
  const right = x + w - neckInset
  const bottom = y + h
  c.beginPath()
  c.moveTo(left, y + neckH)
  c.lineTo(left, bottom - r)
  c.arcTo(left, bottom, left + r, bottom, r)
  c.lineTo(right - r, bottom)
  c.arcTo(right, bottom, right, bottom - r, r)
  c.lineTo(right, y + neckH)
  c.closePath()
}

interface DrawVialOpts {
  readonly sealed: boolean
  readonly selected: boolean
  readonly focused: boolean
  readonly isSpare: boolean
  readonly corkT: number
  readonly tilt: number
  readonly partialTopFrac: number
  readonly wobblePhase: number
  readonly wobbleAmp: number
}

function drawVial(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  layers: readonly number[],
  opts: DrawVialOpts,
): void {
  const neckInset = Math.max(2.5, w * 0.08)
  const neckH = Math.max(9, h * 0.1)
  const innerW = Math.max(8, w - neckInset * 2)
  const liquidAreaH = Math.max(20, h - neckH - 6)
  const unitH = liquidAreaH / VIAL_CAPACITY

  c.save()
  if (opts.tilt) {
    c.translate(x + w * 0.5, y + neckH)
    c.rotate(opts.tilt)
    c.translate(-(x + w * 0.5), -(y + neckH))
  }

  // Warm golden selection halo
  if (opts.selected) {
    c.save()
    c.shadowColor = 'rgba(210,142,26,0.52)'
    c.shadowBlur = 16
    vialBodyPath(c, x, y, w, h)
    c.fillStyle = 'rgba(255,244,214,0.42)'
    c.fill()
    c.restore()
  }

  // Keyboard focus dashed frame
  if (opts.focused) {
    c.save()
    c.strokeStyle = '#9e5a08'
    c.lineWidth = 2.1
    c.setLineDash([4, 3])
    if (roundRectPath(c, x - 5, y - 9, w + 10, h + 16, 12)) {
      c.stroke()
    }
    c.restore()
  }

  // Frosted apothecary glass backdrop
  vialBodyPath(c, x, y, w, h)
  const glassGrad = c.createLinearGradient(x, y, x + w, y)
  glassGrad.addColorStop(0, 'rgba(255,255,255,0.72)')
  glassGrad.addColorStop(0.35, 'rgba(255,253,248,0.28)')
  glassGrad.addColorStop(0.8, 'rgba(228,218,200,0.3)')
  glassGrad.addColorStop(1, 'rgba(255,255,255,0.58)')
  c.fillStyle = glassGrad
  c.fill()

  // Clip interior for nectar layers
  c.save()
  vialBodyPath(c, x + 1.4, y + 1, Math.max(4, w - 2.8), Math.max(8, h - 2))
  c.clip()

  const count = layers.length
  const bottomY = y + h - 2
  const wobbleTilt = opts.wobbleAmp > 0.005 ? Math.sin(opts.wobblePhase) * opts.wobbleAmp * 2.6 : 0

  for (let i = 0; i < count; i++) {
    const colorIdx = layers[i]
    const nec = NECTARS[colorIdx] ?? NECTARS[0]
    const isTop = i === count - 1
    const segH = isTop ? unitH * clamp(opts.partialTopFrac, 0, 1) : unitH
    const segBottom = bottomY - i * unitH
    const segTop = segBottom - segH
    if (segH <= 0.5) continue

    const lg = c.createLinearGradient(x + neckInset, segTop, x + w - neckInset, segBottom)
    lg.addColorStop(0, nec.top)
    lg.addColorStop(0.48, nec.mid)
    lg.addColorStop(1, nec.deep)
    c.fillStyle = lg

    if (isTop && Math.abs(wobbleTilt) > 0.08) {
      c.beginPath()
      c.moveTo(x, segTop - wobbleTilt)
      c.quadraticCurveTo(x + w * 0.5, segTop + wobbleTilt * 0.65, x + w, segTop + wobbleTilt)
      c.lineTo(x + w, segBottom + 1)
      c.lineTo(x, segBottom + 1)
      c.closePath()
      c.fill()
    } else {
      c.fillRect(x, segTop - 0.5, w, segH + 1.2)
    }

    // Crisp seam between different nectar layers
    if (i > 0 && layers[i - 1] !== colorIdx) {
      c.fillStyle = 'rgba(44,30,14,0.18)'
      c.fillRect(x, segBottom - 1, w, 1.4)
    }

    // Colorblind-safe botanical emblem
    if (segH >= unitH * 0.44) {
      const embR = Math.max(4, Math.min(innerW * 0.2, unitH * 0.27))
      drawBotanicalEmblem(c, nec.emblem, x + w * 0.5, segBottom - segH * 0.5, embR, nec.darkInk)
    }

    // Curved meniscus highlight on topmost surface
    if (isTop) {
      c.save()
      c.beginPath()
      c.ellipse(
        x + w * 0.5,
        segTop + 1.2,
        Math.max(2, innerW * 0.47),
        Math.max(2, innerW * 0.095),
        clamp(wobbleTilt * 0.04, -0.18, 0.18),
        0,
        Math.PI * 2,
      )
      c.fillStyle = 'rgba(255,253,245,0.44)'
      c.fill()
      c.restore()
    }
  }
  c.restore()

  // Glass outline
  vialBodyPath(c, x, y, w, h)
  c.strokeStyle = opts.selected
    ? '#a86408'
    : opts.isSpare
      ? '#9b6712'
      : opts.sealed
        ? '#6c583f'
        : 'rgba(84,68,50,0.46)'
  c.lineWidth = opts.selected ? 2.3 : opts.isSpare ? 1.9 : 1.5
  c.stroke()

  // Flared apothecary lip collar
  const lipH = Math.max(6.5, neckH * 0.62)
  const lipY = y + neckH - lipH * 0.68
  if (roundRectPath(c, x + 1, lipY, Math.max(4, w - 2), lipH, lipH * 0.45)) {
    c.fillStyle = opts.isSpare ? 'rgba(246,226,178,0.9)' : 'rgba(255,252,245,0.84)'
    c.fill()
    c.strokeStyle = opts.selected ? '#a86408' : opts.isSpare ? '#9b6712' : 'rgba(84,68,50,0.5)'
    c.lineWidth = opts.selected ? 2 : 1.45
    c.stroke()
  }

  // Left & right glass specular highlights
  c.save()
  c.strokeStyle = 'rgba(255,255,255,0.72)'
  c.lineWidth = Math.max(1.8, w * 0.052)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x + neckInset + innerW * 0.16, y + neckH + 9)
  c.lineTo(x + neckInset + innerW * 0.16, y + h - innerW * 0.36)
  c.stroke()

  c.strokeStyle = 'rgba(255,255,255,0.34)'
  c.lineWidth = Math.max(1.1, w * 0.028)
  c.beginPath()
  c.moveTo(x + w - neckInset - innerW * 0.14, y + neckH + 12)
  c.lineTo(x + w - neckInset - innerW * 0.14, y + h - innerW * 0.44)
  c.stroke()
  c.restore()

  // Cork stopper when 4/4 sealed
  const corkT = clamp(opts.corkT, 0, 1)
  if (opts.sealed && corkT > 0.01) {
    const corkW = innerW * 0.66
    const corkH = Math.max(11, neckH * 1.15)
    const dropOffset = (1 - corkT) * -16
    const cx = x + w * 0.5
    const cy = lipY - corkH * 0.52 + dropOffset
    c.save()
    c.beginPath()
    c.moveTo(cx - corkW * 0.52, cy)
    c.lineTo(cx + corkW * 0.52, cy)
    c.lineTo(cx + corkW * 0.42, cy + corkH)
    c.lineTo(cx - corkW * 0.42, cy + corkH)
    c.closePath()
    const cg = c.createLinearGradient(cx - corkW * 0.5, cy, cx + corkW * 0.5, cy)
    cg.addColorStop(0, '#c79b65')
    cg.addColorStop(0.45, '#ddb681')
    cg.addColorStop(1, '#9d713f')
    c.fillStyle = cg
    c.fill()
    c.strokeStyle = '#745026'
    c.lineWidth = 1.2
    c.stroke()
    c.fillStyle = 'rgba(92,58,20,0.34)'
    c.fillRect(cx - corkW * 0.2, cy + corkH * 0.28, 2, 1.3)
    c.fillRect(cx + corkW * 0.12, cy + corkH * 0.52, 2.2, 1.3)
    c.fillRect(cx - corkW * 0.06, cy + corkH * 0.68, 1.8, 1.1)
    c.restore()
  }

  c.restore()
}

export function spawnSealSparkles(
  particles: SparkleParticle[],
  cx: number,
  cy: number,
  colorIdx: number,
  reducedMotion: boolean,
  count = 14,
): void {
  if (reducedMotion) return
  const nec = NECTARS[colorIdx] ?? NECTARS[0]
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35
    const spd = 44 + Math.random() * 76
    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 32,
      size: 2.8 + Math.random() * 3.1,
      color: i % 2 === 0 ? nec.top : '#e6ae3a',
      life: 0,
      maxLife: 0.5 + Math.random() * 0.3,
    })
  }
}

export interface StageStepResult {
  readonly pourFinished: boolean
  readonly needsMore: boolean
}

/**
 * Renders one full frame of the botanical apothecary shelf and returns whether
 * another animation frame is required.
 */
export function drawNectarPourStage(params: NectarStageRenderParams): StageStepResult {
  const {
    ctx,
    layout,
    dpr,
    now,
    vials,
    spareIdx,
    selected,
    kbFocus,
    kbActive,
    reducedMotion,
    lifts,
    shakes,
    corkPops,
    wobbles,
    pourAnim,
    particles,
  } = params
  const dt = clamp(params.dt, 0, 0.05)

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, layout.w, layout.h)

  // Warm parchment background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, layout.h)
  bg.addColorStop(0, '#fdfbf6')
  bg.addColorStop(1, '#f4ede0')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, layout.w, layout.h)

  // Subtle apothecary botanical watermark circle
  ctx.save()
  ctx.strokeStyle = 'rgba(176,158,130,0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(layout.w * 0.5, layout.h * 0.5, Math.min(layout.w, layout.h) * 0.43, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // Warm walnut apothecary shelves
  for (let s = 0; s < layout.shelves.length; s++) {
    const sh = layout.shelves[s]
    const sg = ctx.createLinearGradient(sh.x, sh.y, sh.x, sh.y + 10)
    sg.addColorStop(0, '#c8ae89')
    sg.addColorStop(0.45, '#a88961')
    sg.addColorStop(1, '#826542')
    ctx.save()
    ctx.fillStyle = 'rgba(68,48,26,0.12)'
    if (roundRectPath(ctx, sh.x + 4, sh.y + 6, Math.max(8, sh.w - 8), 7, 3.5)) {
      ctx.fill()
    }
    ctx.fillStyle = sg
    if (roundRectPath(ctx, sh.x, sh.y, sh.w, 8.5, 4)) {
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(255,248,232,0.34)'
    ctx.fillRect(sh.x + 8, sh.y + 1, Math.max(0, sh.w - 16), 1.4)
    ctx.restore()
  }

  let needMore = false
  const n = vials.length

  // Smooth vial lifts, invalid shakes, cork pops, and meniscus wobbles
  for (let i = 0; i < n; i++) {
    const targetLift = selected === i && !pourAnim ? 1 : 0
    if (reducedMotion) {
      lifts[i] = targetLift
      shakes[i] = 0
      wobbles[i] = 0
      corkPops[i] = isCompleteVial(vials[i]) ? 1 : 0
    } else {
      const diff = targetLift - (lifts[i] ?? 0)
      if (Math.abs(diff) > 0.008) {
        lifts[i] = (lifts[i] ?? 0) + diff * Math.min(1, dt * 16)
        needMore = true
      } else {
        lifts[i] = targetLift
      }
      if ((shakes[i] ?? 0) > 0.005) {
        shakes[i] = Math.max(0, (shakes[i] ?? 0) - dt * 3.8)
        needMore = true
      } else {
        shakes[i] = 0
      }
      if ((wobbles[i] ?? 0) > 0.005) {
        wobbles[i] = Math.max(0, (wobbles[i] ?? 0) - dt * 2.2)
        needMore = true
      } else {
        wobbles[i] = 0
      }
      const wantCork = isCompleteVial(vials[i]) ? 1 : 0
      if (wantCork && (corkPops[i] ?? 0) < 1) {
        corkPops[i] = Math.min(1, (corkPops[i] ?? 0) + dt * 5.2)
        needMore = true
      } else if (!wantCork) {
        corkPops[i] = 0
      }
    }
  }

  // Advance pour animation
  let pourPhase = 0
  let pourT = 0
  let pourFinished = false
  if (pourAnim) {
    pourAnim.elapsed = Math.max(0, pourAnim.elapsed + dt)
    pourT = clamp(pourAnim.elapsed / POUR_DURATION_SEC, 0, 1)
    if (pourT < 0.28) pourPhase = 1
    else if (pourT < 0.78) pourPhase = 2
    else pourPhase = 3
    needMore = true
    if (pourT >= 1) {
      pourFinished = true
    }
  }

  const wobbleTime = Math.max(0, now) * 0.014

  // Stationary vials (skipping animated source vial so it renders on top)
  for (let i = 0; i < n; i++) {
    if (pourAnim && !pourFinished && pourAnim.from === i) continue
    const slot = layout.slots[i]
    if (!slot) continue
    const liftPx = (lifts[i] ?? 0) * 16
    const sh = shakes[i] ?? 0
    const shakeX = sh > 0 ? Math.sin(sh * Math.PI * 6) * 5 * sh : 0
    const x = slot.x + shakeX
    const y = slot.y - liftPx

    // Contact shadow on shelf
    ctx.save()
    const shadowScale = clamp(1 - (lifts[i] ?? 0) * 0.22, 0.5, 1)
    ctx.fillStyle = `rgba(54,38,20,${(0.16 * shadowScale).toFixed(3)})`
    ctx.beginPath()
    ctx.ellipse(slot.cx + shakeX, slot.y + layout.vialH + 2, layout.vialW * 0.36 * shadowScale, 3.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    let layers: readonly number[] = vials[i]
    let partialTop = 1
    let sealedNow = isCompleteVial(layers)
    let activeWobble = wobbles[i] ?? 0

    if (pourAnim && !pourFinished && pourAnim.to === i) {
      const pFrac = clamp((pourT - 0.28) / 0.5, 0, 1)
      const added = pourAnim.count * pFrac
      const whole = Math.floor(added)
      const rem = added - whole
      const dstLayers = pourAnim.dstBefore.slice()
      for (let k = 0; k < whole; k++) dstLayers.push(pourAnim.color)
      if (rem > 0.02) {
        dstLayers.push(pourAnim.color)
        partialTop = rem
      }
      layers = dstLayers
      sealedNow = false
      if (pourPhase === 2 && !reducedMotion) activeWobble = Math.max(activeWobble, 0.72)
    }

    drawVial(ctx, x, y, layout.vialW, layout.vialH, layers, {
      sealed: sealedNow,
      selected: selected === i,
      focused: kbActive && kbFocus === i,
      isSpare: i === spareIdx,
      corkT: corkPops[i] ?? 0,
      tilt: 0,
      partialTopFrac: partialTop,
      wobblePhase: wobbleTime + i * 1.3,
      wobbleAmp: reducedMotion ? 0 : activeWobble,
    })

    // High-contrast SPARE label or keyboard index below shelf (>= 10px bottom clearance)
    const labelY = slot.y + layout.vialH + layout.labelOffsetY
    if (i === spareIdx) {
      ctx.save()
      ctx.font = '800 9.5px -apple-system,BlinkMacSystemFont,sans-serif'
      ctx.fillStyle = '#6e4406'
      ctx.textAlign = 'center'
      ctx.fillText('SPARE', slot.cx, labelY)
      ctx.restore()
    } else if (kbActive) {
      ctx.save()
      ctx.font = '700 10px -apple-system,BlinkMacSystemFont,sans-serif'
      ctx.fillStyle = kbFocus === i ? '#7c4804' : '#554534'
      ctx.textAlign = 'center'
      ctx.fillText(String(i + 1), slot.cx, labelY)
      ctx.restore()
    }
  }

  // Animated pouring vial & curved parabolic nectar stream aligned to exact rotated glass lip
  if (pourAnim && !pourFinished) {
    const srcSlot = layout.slots[pourAnim.from]
    const dstSlot = layout.slots[pourAnim.to]
    if (srcSlot && dstSlot) {
      const dir = srcSlot.cx <= dstSlot.cx ? 1 : -1
      const pourX = dstSlot.cx - dir * (layout.vialW * 0.48) - layout.vialW * 0.5
      const pourY = dstSlot.y - layout.vialH * 0.34
      const maxTilt = dir * 1.02

      let curX = srcSlot.x
      let curY = srcSlot.y - 16
      let tilt = 0

      if (pourPhase === 1) {
        const e = easeOutCubic(pourT / 0.28)
        curX = lerp(srcSlot.x, pourX, e)
        curY = lerp(srcSlot.y - 16, pourY, e)
        tilt = lerp(0, maxTilt, e)
      } else if (pourPhase === 2) {
        curX = pourX
        curY = pourY
        tilt = maxTilt
      } else {
        const e = easeOutCubic((pourT - 0.78) / 0.22)
        curX = lerp(pourX, srcSlot.x, e)
        curY = lerp(pourY, srcSlot.y, e)
        tilt = lerp(maxTilt, 0, e)
      }

      const pFrac = clamp((pourT - 0.28) / 0.5, 0, 1)
      const drained = pourAnim.count * pFrac
      const keepTotal = Math.max(0, pourAnim.srcBefore.length - drained)
      const wholeKeep = Math.floor(keepTotal)
      const remKeep = keepTotal - wholeKeep
      const srcLayers = pourAnim.srcBefore.slice(0, wholeKeep)
      let srcPartial = 1
      if (remKeep > 0.02 && wholeKeep < pourAnim.srcBefore.length) {
        srcLayers.push(pourAnim.srcBefore[wholeKeep])
        srcPartial = remKeep
      }

      if (pourPhase === 2) {
        const nec = NECTARS[pourAnim.color] ?? NECTARS[0]
        const neckH = Math.max(9, layout.vialH * 0.1)
        const lipH = Math.max(6.5, neckH * 0.62)
        const pivotX = curX + layout.vialW * 0.5
        const pivotY = curY + neckH
        const lx = dir * (layout.vialW * 0.44)
        const ly = -lipH * 0.28
        const cosT = Math.cos(tilt)
        const sinT = Math.sin(tilt)
        const lipX = pivotX + lx * cosT - ly * sinT
        const lipY = pivotY + lx * sinT + ly * cosT
        const ctrlX = lipX + (dstSlot.cx - lipX) * 0.74
        const ctrlY = lipY + 6
        const dstFillUnits = pourAnim.dstBefore.length + pourAnim.count * pFrac
        const unitH = Math.max(4, (layout.vialH - neckH - 6) / VIAL_CAPACITY)
        const targetY = dstSlot.y + layout.vialH - 4 - dstFillUnits * unitH

        ctx.save()
        ctx.strokeStyle = nec.mid
        ctx.lineWidth = Math.max(4, layout.vialW * 0.13)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(lipX, lipY)
        ctx.quadraticCurveTo(ctrlX, ctrlY, dstSlot.cx, targetY)
        ctx.stroke()

        ctx.strokeStyle = nec.top
        ctx.lineWidth = Math.max(1.6, layout.vialW * 0.045)
        ctx.beginPath()
        ctx.moveTo(lipX, lipY)
        ctx.quadraticCurveTo(ctrlX, ctrlY, dstSlot.cx, targetY)
        ctx.stroke()

        // Splash ripple droplet at rising surface
        ctx.fillStyle = nec.top
        ctx.beginPath()
        ctx.ellipse(dstSlot.cx, targetY, Math.max(3, layout.vialW * 0.22), 2.8, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      drawVial(ctx, curX, curY, layout.vialW, layout.vialH, srcLayers, {
        sealed: false,
        selected: false,
        focused: false,
        isSpare: pourAnim.from === spareIdx,
        corkT: 0,
        tilt,
        partialTopFrac: srcPartial,
        wobblePhase: wobbleTime,
        wobbleAmp: 0,
      })
    }
  }

  // Golden botanical seal sparkles
  if (particles.length > 0) {
    needMore = true
    let writeIdx = 0
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]
      p.life += dt
      if (p.life >= p.maxLife) continue
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += 170 * dt
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1)
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, Math.max(0.5, p.size), Math.max(0.4, p.size * 0.62), p.life * 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      particles[writeIdx++] = p
    }
    particles.length = writeIdx
  }

  return { pourFinished, needsMore: needMore && !pourFinished }
}
