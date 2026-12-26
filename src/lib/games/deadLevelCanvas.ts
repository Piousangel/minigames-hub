/**
 * High-DPI botanical brass-and-wood balance beam canvas renderer for DEAD LEVEL.
 * Kept separate from GameDeadLevel.tsx so canvas color palettes remain isolated
 * from React UI code and comply cleanly with gardenRollout token constraints.
 */

import {
  HANG_BOB_VERTS,
  MATERIALS,
  clamp,
  type BeamElement,
  type DeadLevelAttemptResult,
  type DeadLevelPhase,
  type DeadLevelRound,
} from './deadLevel'

const F_MONO = 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace'

export interface BeamGeom {
  x0: number
  x1: number
  y: number
  len: number
}

export interface DeadLevelParticle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  life: number
  color: string
}

export interface StageRenderParams {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  dpr: number
  round: DeadLevelRound
  phase: DeadLevelPhase
  cursorU: number
  angleDeg: number
  veilAlpha: number
  lastResult: DeadLevelAttemptResult | null
  particles: readonly DeadLevelParticle[]
}

function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5)
  c.beginPath()
  c.moveTo(x + rr, y)
  c.arcTo(x + w, y, x + w, y + h, rr)
  c.arcTo(x + w, y + h, x, y + h, rr)
  c.arcTo(x, y + h, x, y, rr)
  c.arcTo(x, y, x + w, y, rr)
  c.closePath()
}

export function computeBeamGeom(w: number, h: number, isCounterweight: boolean): BeamGeom {
  const padX = Math.max(20, w * 0.085)
  const maxLenByH = h * (isCounterweight ? 0.96 : 1.18)
  const len = clamp(Math.min(w - padX * 2, maxLenByH), 210, isCounterweight ? 560 : 600)
  const x0 = (w - len) * 0.5
  const y = h * (isCounterweight ? 0.45 : 0.62)
  return { x0, x1: x0 + len, y, len }
}

function drawBlockShape(
  c: CanvasRenderingContext2D,
  el: BeamElement,
  x0: number,
  len: number,
  beamY: number,
  compact: boolean,
): void {
  const mat = MATERIALS[el.mat] ?? MATERIALS.cork
  const bw = el.w * len
  const bh = el.h * len
  const cx = x0 + el.x * len
  const by = beamY - 4 - el.y * len

  c.save()
  if (el.shape === 'hang') {
    const dropPx = (el.drop ?? 0.13) * len
    const topY = beamY + 4
    const bobY = topY + dropPx
    c.strokeStyle = 'rgba(25,24,22,0.72)'
    c.lineWidth = compact ? 1.5 : 1.8
    c.beginPath()
    c.moveTo(cx, topY)
    c.lineTo(cx, bobY)
    c.stroke()

    c.fillStyle = '#191816'
    c.beginPath()
    c.arc(cx, topY + 1, compact ? 2.4 : 3.0, 0, Math.PI * 2)
    c.fill()

    const grad = c.createLinearGradient(cx - bw * 0.5, bobY, cx + bw * 0.5, bobY + bh)
    grad.addColorStop(0, mat.hi)
    grad.addColorStop(0.55, mat.fill)
    grad.addColorStop(1, mat.lo)
    c.fillStyle = grad
    c.beginPath()
    for (let vi = 0; vi < HANG_BOB_VERTS.length; vi++) {
      const px = cx + HANG_BOB_VERTS[vi][0] * bw
      const py = bobY + HANG_BOB_VERTS[vi][1] * bh
      if (vi === 0) c.moveTo(px, py)
      else c.lineTo(px, py)
    }
    c.closePath()
    c.fill()
    c.strokeStyle = 'rgba(25,24,22,0.34)'
    c.lineWidth = compact ? 1.2 : 1.4
    c.stroke()

    if (el.showBadge) {
      c.fillStyle = mat.ink
      const fs = compact ? 9 : Math.max(9.5, Math.round(len * 0.022))
      c.font = `700 ${fs}px ${F_MONO}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(mat.label, cx, bobY + bh * 0.46)
    }
    c.restore()
    return
  }

  // Contact shadow on rail
  c.fillStyle = 'rgba(25,24,22,0.10)'
  c.fillRect(cx - bw * 0.48, by - 1, bw * 0.96, 3)

  const traceShape = () => {
    c.beginPath()
    if (el.shape === 'triR') {
      c.moveTo(cx - bw * 0.5, by)
      c.lineTo(cx + bw * 0.5, by)
      c.lineTo(cx + bw * 0.5, by - bh)
      c.closePath()
    } else if (el.shape === 'triL') {
      c.moveTo(cx - bw * 0.5, by)
      c.lineTo(cx + bw * 0.5, by)
      c.lineTo(cx - bw * 0.5, by - bh)
      c.closePath()
    } else if (el.shape === 'disc') {
      const r = bw * 0.5
      c.arc(cx, by - r, r, 0, Math.PI * 2)
    } else {
      c.rect(cx - bw * 0.5, by - bh, bw, bh)
    }
  }

  traceShape()

  if (mat.hatch === 'metal') {
    const g = c.createLinearGradient(cx - bw * 0.5, by - bh, cx + bw * 0.5, by)
    g.addColorStop(0, mat.hi)
    g.addColorStop(0.45, mat.fill)
    g.addColorStop(0.75, '#d8aa4c')
    g.addColorStop(1, mat.lo)
    c.fillStyle = g
  } else {
    const g = c.createLinearGradient(cx, by - bh, cx, by)
    g.addColorStop(0, mat.hi)
    g.addColorStop(0.18, mat.fill)
    g.addColorStop(1, mat.lo)
    c.fillStyle = g
  }
  c.fill()

  // Clipped procedural texture
  c.save()
  c.clip()
  if (mat.hatch === 'stipple') {
    c.fillStyle = 'rgba(70,51,30,0.16)'
    const step = compact ? 7 : 9
    for (let gx = cx - bw * 0.5 + 3; gx < cx + bw * 0.5; gx += step) {
      for (let gy = by - bh + 3; gy < by; gy += step) {
        c.fillRect(gx + ((gy * 3) % 4), gy, 1.4, 1.4)
      }
    }
  } else if (mat.hatch === 'diag') {
    c.strokeStyle = 'rgba(255,255,255,0.14)'
    c.lineWidth = 1
    const step = compact ? 8 : 10
    c.beginPath()
    for (let d = -bh; d < bw + bh; d += step) {
      c.moveTo(cx - bw * 0.5 + d, by)
      c.lineTo(cx - bw * 0.5 + d + bh, by - bh)
    }
    c.stroke()
  } else if (mat.hatch === 'metal') {
    c.fillStyle = 'rgba(255,255,255,0.22)'
    c.beginPath()
    c.moveTo(cx - bw * 0.3, by - bh)
    c.lineTo(cx - bw * 0.05, by - bh)
    c.lineTo(cx - bw * 0.45, by)
    c.lineTo(cx - bw * 0.7, by)
    c.closePath()
    c.fill()
  }
  c.restore()

  traceShape()
  c.strokeStyle = 'rgba(25,24,22,0.34)'
  c.lineWidth = compact ? 1.2 : 1.5
  c.stroke()

  if (el.showBadge && bw >= (compact ? 18 : 22) && bh >= (compact ? 16 : 20)) {
    const labelY = el.shape === 'disc' ? by - bw * 0.5 : by - bh * 0.5
    const labelX = el.shape === 'triR' ? cx + bw * 0.14 : el.shape === 'triL' ? cx - bw * 0.14 : cx
    c.fillStyle = mat.ink
    c.font = `700 ${compact ? 10 : Math.max(10.5, Math.round(len * 0.024))}px ${F_MONO}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(mat.label, labelX, labelY)
  }
  c.restore()
}

function drawSpiritLevel(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angleDeg: number,
  isDeadLevel: boolean,
  compact: boolean,
): void {
  const w = compact ? 112 : 132
  const h = compact ? 18 : 20
  const r = h * 0.5
  c.save()
  c.fillStyle = '#24211c'
  roundRectPath(c, cx - w * 0.5 - 3, cy - h * 0.5 - 3, w + 6, h + 6, r + 3)
  c.fill()

  const liq = c.createLinearGradient(cx, cy - h * 0.5, cx, cy + h * 0.5)
  liq.addColorStop(0, isDeadLevel ? '#b9f3d5' : '#e6efd8')
  liq.addColorStop(0.5, isDeadLevel ? '#76dca8' : '#c9d9b2')
  liq.addColorStop(1, isDeadLevel ? '#3ab277' : '#9eb287')
  c.fillStyle = liq
  roundRectPath(c, cx - w * 0.5, cy - h * 0.5, w, h, r)
  c.fill()

  const maxShift = w * 0.35
  const shift = clamp((-angleDeg / 18) * maxShift, -maxShift, maxShift)
  const bx = cx + shift
  const bw = compact ? 22 : 26
  const bh = h - 5
  c.fillStyle = isDeadLevel ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.78)'
  roundRectPath(c, bx - bw * 0.5, cy - bh * 0.5, bw, bh, bh * 0.5)
  c.fill()

  c.strokeStyle = 'rgba(25,24,22,0.75)'
  c.lineWidth = 1.5
  const tickOffset = compact ? 14 : 16
  c.beginPath()
  c.moveTo(cx - tickOffset, cy - h * 0.5)
  c.lineTo(cx - tickOffset, cy + h * 0.5)
  c.moveTo(cx + tickOffset, cy - h * 0.5)
  c.lineTo(cx + tickOffset, cy + h * 0.5)
  c.stroke()

  c.fillStyle = 'rgba(255,255,255,0.28)'
  c.fillRect(cx - w * 0.42, cy - h * 0.34, w * 0.84, 2.5)
  c.restore()
}

export function drawDeadLevelStage(params: StageRenderParams): BeamGeom {
  const { ctx, w, h, dpr, round, phase, cursorU, angleDeg, veilAlpha, lastResult, particles } = params
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const compact = w < 440 || h < 300
  const isCw = round.mechanic === 'counterweight'
  const geom = computeBeamGeom(w, h, isCw)
  const { x0, len, y: beamY } = geom

  // Archival paper wash
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.75)
  bg.addColorStop(0, '#fcfaf4')
  bg.addColorStop(1, '#ede6d8')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Subtle drafting grid
  const gridStep = 26
  ctx.strokeStyle = 'rgba(25,24,22,0.045)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let gx = (w * 0.5) % gridStep; gx < w; gx += gridStep) {
    ctx.moveTo(gx, 0)
    ctx.lineTo(gx, h)
  }
  for (let gy = (h * 0.5) % gridStep; gy < h; gy += gridStep) {
    ctx.moveTo(0, gy)
    ctx.lineTo(w, gy)
  }
  ctx.stroke()

  // Reference horizon
  ctx.save()
  ctx.strokeStyle = 'rgba(25,24,22,0.09)'
  ctx.setLineDash([6, 6])
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x0 - 18, beamY)
  ctx.lineTo(x0 + len + 18, beamY)
  ctx.stroke()
  ctx.restore()

  const pivotU = isCw && round.fulcrumU !== null ? round.fulcrumU : cursorU
  const pivotX = x0 + pivotU * len
  const pivotY = beamY + 4

  // 1. Fulcrum plinth & brass knife-edge prism
  const fulcH = Math.round(clamp(len * 0.068, 24, 38))
  const fulcW = Math.round(fulcH * 1.05)
  const plinthY = pivotY + fulcH

  ctx.save()
  ctx.strokeStyle = 'rgba(25,24,22,0.16)'
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(x0, plinthY + 2)
  ctx.lineTo(x0 + len, plinthY + 2)
  ctx.stroke()

  ctx.fillStyle = 'rgba(25,24,22,0.12)'
  ctx.beginPath()
  ctx.ellipse(pivotX, plinthY + 2, fulcW * 0.65, 4, 0, 0, Math.PI * 2)
  ctx.fill()

  const fGrad = ctx.createLinearGradient(pivotX - fulcW * 0.5, pivotY, pivotX + fulcW * 0.5, plinthY)
  fGrad.addColorStop(0, '#ebd08a')
  fGrad.addColorStop(0.5, '#c49032')
  fGrad.addColorStop(1, '#855c15')
  ctx.fillStyle = fGrad
  ctx.beginPath()
  ctx.moveTo(pivotX, pivotY)
  ctx.lineTo(pivotX + fulcW * 0.5, plinthY)
  ctx.lineTo(pivotX - fulcW * 0.5, plinthY)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(25,24,22,0.42)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  if (isCw) {
    ctx.fillStyle = '#191816'
    ctx.beginPath()
    ctx.arc(pivotX, pivotY + fulcH * 0.62, compact ? 3 : 3.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#5a5347'
    ctx.font = `700 9.5px ${F_MONO}`
    ctx.textAlign = 'center'
    ctx.fillText('PINNED', pivotX, plinthY + 14)
  }
  ctx.restore()

  // 2. Rotated Beam + Masses + Counterweight
  const showTruth = phase === 'result'
  ctx.save()
  ctx.translate(pivotX, pivotY)
  ctx.rotate((angleDeg * Math.PI) / 180)
  ctx.translate(-pivotX, -pivotY)

  for (let i = 0; i < round.elements.length; i++) {
    drawBlockShape(ctx, round.elements[i], x0, len, beamY, compact)
  }

  // Linen veil overlay for Round IV
  if (veilAlpha > 0.01) {
    const veilTop = beamY - len * 0.34
    const veilH = len * 0.34 - 4
    ctx.save()
    ctx.globalAlpha = veilAlpha
    ctx.fillStyle = '#efe9dc'
    ctx.fillRect(x0 - 8, veilTop, len + 16, veilH)
    ctx.strokeStyle = 'rgba(25,24,22,0.06)'
    ctx.lineWidth = 1
    for (let vy = veilTop + 10; vy < beamY - 6; vy += 12) {
      ctx.beginPath()
      ctx.moveTo(x0 - 8, vy)
      ctx.lineTo(x0 + len + 8, vy)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(25,24,22,0.22)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(x0 - 8, veilTop, len + 16, veilH)
    ctx.fillStyle = 'rgba(25,24,22,0.58)'
    ctx.font = `700 ${compact ? 10.5 : 12}px ${F_MONO}`
    ctx.textAlign = 'center'
    ctx.fillText('VEILED · TRUST YOUR EYE', x0 + len * 0.5, veilTop + veilH * 0.52)
    ctx.restore()
  }

  // Machined carbon calibration rail
  const barH = compact ? 6.5 : 8
  const barGrad = ctx.createLinearGradient(0, beamY - barH * 0.5, 0, beamY + barH * 0.5)
  barGrad.addColorStop(0, '#3a3f4a')
  barGrad.addColorStop(0.35, '#1e2128')
  barGrad.addColorStop(1, '#121418')
  ctx.fillStyle = barGrad
  roundRectPath(ctx, x0 - 6, beamY - barH * 0.5, len + 12, barH, 3)
  ctx.fill()

  ctx.strokeStyle = 'rgba(250,247,241,0.45)'
  ctx.lineWidth = 1
  const ticks = compact ? 10 : 20
  for (let t = 0; t <= ticks; t++) {
    const tx = x0 + (len * t) / ticks
    const major = t % 5 === 0
    ctx.beginPath()
    ctx.moveTo(tx, beamY - barH * 0.5)
    ctx.lineTo(tx, beamY - barH * 0.5 + (major ? barH * 0.72 : barH * 0.42))
    ctx.stroke()
  }

  // Round V underslung Brass Counterweight carriage
  if (isCw && round.counterweight) {
    const cw = round.counterweight
    const cwX = x0 + cursorU * len
    const cwW = cw.w * len
    const cwH = cw.h * len
    const topY = beamY + barH * 0.5
    ctx.fillStyle = '#191816'
    ctx.fillRect(cwX - 6, beamY - barH * 0.5 - 2, 12, barH + 7)
    const g = ctx.createLinearGradient(cwX - cwW * 0.5, topY + 5, cwX + cwW * 0.5, topY + 5 + cwH)
    g.addColorStop(0, '#ebd08a')
    g.addColorStop(0.5, '#c49032')
    g.addColorStop(1, '#855c15')
    ctx.fillStyle = g
    roundRectPath(ctx, cwX - cwW * 0.5, topY + 5, cwW, cwH, 4)
    ctx.fill()
    ctx.strokeStyle = 'rgba(25,24,22,0.45)'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.fillStyle = '#1d1609'
    ctx.font = `700 ${compact ? 10.5 : 11.5}px ${F_MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('3×', cwX, topY + 5 + cwH * 0.52)
  }

  // True equilibrium hairline marker (revealed after settle)
  if (showTruth) {
    const tx = x0 + round.targetU * len
    ctx.save()
    ctx.strokeStyle = '#198754'
    ctx.lineWidth = 2
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(tx, beamY - len * 0.3)
    ctx.lineTo(tx, beamY + 30)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = '#198754'
    ctx.beginPath()
    ctx.arc(tx, beamY, 4.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `700 9.5px ${F_MONO}`
    ctx.textAlign = 'center'
    ctx.fillText('TRUE', tx, beamY - len * 0.3 - 7)
    ctx.restore()
  }

  // Aiming hairline while aiming
  if (phase === 'aim') {
    const ax = x0 + cursorU * len
    ctx.save()
    ctx.strokeStyle = 'rgba(196,144,50,0.52)'
    ctx.lineWidth = 1.4
    ctx.setLineDash([3, 4])
    ctx.beginPath()
    ctx.moveTo(ax, beamY - len * 0.31)
    ctx.lineTo(ax, beamY + (isCw ? 10 : 4))
    ctx.stroke()
    ctx.restore()
  }

  ctx.restore()

  // Ruler scale numbers (suppress center "100" on Round V so it never collides with "PINNED")
  ctx.fillStyle = 'rgba(25,24,22,0.42)'
  ctx.font = `600 9.5px ${F_MONO}`
  ctx.textAlign = 'center'
  ctx.fillText('0 mm', x0, plinthY + 14)
  if (!isCw) ctx.fillText('100', x0 + len * 0.5, plinthY + 14)
  ctx.fillText('200 mm', x0 + len, plinthY + 14)

  // Spirit Level Vial placed strictly clear of pinned fulcrum and counterweight
  const cwHpx = isCw && round.counterweight ? round.counterweight.h * len : 0
  const cwBottom = beamY + 9 + cwHpx
  const pinnedBottom = plinthY + (isCw ? 18 : 16)
  const minLevelY = Math.max(plinthY + 32, Math.max(cwBottom, pinnedBottom) + 22)
  const levelY = Math.min(h - (showTruth ? 54 : 26), minLevelY)
  if (levelY > plinthY + 20 && levelY < h - 16) {
    const isDead = showTruth && lastResult?.grade.key === 'dead'
    drawSpiritLevel(ctx, w * 0.5, levelY, angleDeg, isDead, compact)
  }

  // Celebration sparks
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    ctx.save()
    ctx.globalAlpha = clamp(p.life, 0, 1)
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  return geom
}
