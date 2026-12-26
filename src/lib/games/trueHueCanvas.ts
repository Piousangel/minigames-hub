/**
 * High-DPI canvas rendering helpers for TRUE HUE (D65 darkroom specimen stage
 * + cached Hue Ring & SV chromatic dial). Kept separate from GameTrueHue.tsx
 * so canvas color palettes stay cleanly isolated from React UI code.
 */

import {
  AFTERIMAGE_PEEK_SEC,
  clamp,
  hsvToRgb,
  rankForScore,
  rgbStr,
  rgbToHsv,
  type Hsv,
  type TrueHueRound,
  type TrueHueRoundResult,
} from './trueHue'

const F_SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'
const F_MONO = 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace'

export interface DialGeom {
  cx: number
  cy: number
  rOut: number
  rIn: number
  sqX: number
  sqY: number
  sqS: number
}

export interface TrueHueParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vr: number
  color: string
  life: number
  maxLife: number
}

export interface DialCache {
  ringCanvas: HTMLCanvasElement | null
  ringSize: number
  ringDpr: number
  ringROut: number
  ringRIn: number
  svCanvas: HTMLCanvasElement | null
  svHue: number
  svSize: number
  svDpr: number
}

export function createDialCache(): DialCache {
  return {
    ringCanvas: null,
    ringSize: 0,
    ringDpr: 0,
    ringROut: 0,
    ringRIn: 0,
    svCanvas: null,
    svHue: -1,
    svSize: 0,
    svDpr: 0,
  }
}

export function computeDialGeom(dialW: number, dialH: number): DialGeom {
  const minSide = Math.min(dialW, dialH)
  const rOut = Math.max(58, Math.floor(minSide * 0.455))
  const ringThick = Math.max(18, Math.floor(rOut * 0.24))
  const rIn = rOut - ringThick
  const sqS = Math.floor(rIn * 1.32)
  const cx = dialW * 0.5
  const cy = dialH * 0.5
  return {
    cx,
    cy,
    rOut,
    rIn,
    sqX: cx - sqS * 0.5,
    sqY: cy - sqS * 0.5,
    sqS,
  }
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function ensureRingCache(cache: DialCache, rOut: number, rIn: number, dpr: number): void {
  const k = Math.min(2, dpr || 1)
  if (cache.ringCanvas && cache.ringDpr === k && cache.ringROut === rOut && cache.ringRIn === rIn) {
    return
  }
  const size = Math.ceil(rOut * 2 + 6)
  const c = document.createElement('canvas')
  c.width = Math.ceil(size * k)
  c.height = Math.ceil(size * k)
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.setTransform(k, 0, 0, k, 0, 0)
  const cx = size * 0.5
  const cy = size * 0.5
  const midR = (rOut + rIn) * 0.5
  const thick = rOut - rIn
  for (let deg = 0; deg < 360; deg += 1.5) {
    const a0 = ((deg - 0.9) * Math.PI) / 180
    const a1 = ((deg + 1.8) * Math.PI) / 180
    ctx.beginPath()
    ctx.arc(cx, cy, midR, a0, a1)
    ctx.strokeStyle = `hsl(${deg},100%,50%)`
    ctx.lineWidth = thick
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(cx, cy, rOut - 0.5, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, rIn + 0.5, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  cache.ringCanvas = c
  cache.ringSize = size
  cache.ringDpr = k
  cache.ringROut = rOut
  cache.ringRIn = rIn
}

function ensureSvCache(cache: DialCache, hue: number, sqS: number, dpr: number): void {
  const k = Math.min(2, dpr || 1)
  const hueKey = Math.round(hue * 2) / 2
  const s = Math.max(40, Math.floor(sqS))
  if (cache.svCanvas && cache.svHue === hueKey && cache.svSize === s && cache.svDpr === k) {
    return
  }
  const c = document.createElement('canvas')
  c.width = Math.ceil(s * k)
  c.height = Math.ceil(s * k)
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.fillStyle = `hsl(${hueKey},100%,50%)`
  ctx.fillRect(0, 0, s, s)
  const gW = ctx.createLinearGradient(0, 0, s, 0)
  gW.addColorStop(0, '#FFFFFF')
  gW.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gW
  ctx.fillRect(0, 0, s, s)
  const gB = ctx.createLinearGradient(0, 0, 0, s)
  gB.addColorStop(0, 'rgba(0,0,0,0)')
  gB.addColorStop(1, '#000000')
  ctx.fillStyle = gB
  ctx.fillRect(0, 0, s, s)

  cache.svCanvas = c
  cache.svHue = hueKey
  cache.svSize = s
  cache.svDpr = k
}

export interface StageRenderParams {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  dpr: number
  round: TrueHueRound | null
  pickHsv: Hsv
  phase: 'mixing' | 'revealed'
  roundElapsed: number
  revealElapsed: number
  lastResult: TrueHueRoundResult | null
  particles: readonly TrueHueParticle[]
  reducedMotion: boolean
  isPeeking: boolean
}

export function drawTrueHueStage(p: StageRenderParams): void {
  const { ctx, w, h, dpr, round, pickHsv, phase, roundElapsed, revealElapsed, lastResult, particles, reducedMotion, isPeeking } = p
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  ctx.fillStyle = '#14171F'
  ctx.fillRect(0, 0, w, h)

  // Subtle neutral calibration grid
  ctx.strokeStyle = 'rgba(255,255,255,0.03)'
  ctx.lineWidth = 1
  const step = 28
  for (let x = step; x < w; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }

  if (!round) return

  const rev = phase === 'revealed'
  const revT = rev ? (reducedMotion ? 1 : Math.min(1, revealElapsed / 0.55)) : 0
  const ease = 1 - Math.pow(1 - revT, 3)

  const compact = h < 190
  const padX = Math.max(12, w * 0.05)
  const topY = compact ? 24 : Math.max(36, h * 0.14)
  const botPad = compact ? 22 : Math.max(34, h * 0.14)
  const cardH = Math.max(76, h - topY - botPad)
  const fullGap = Math.max(10, Math.min(22, w * 0.04))
  const gap = fullGap * (1 - ease)
  const cardW = Math.min((w - padX * 2 - fullGap) * 0.5, compact ? cardH * 1.65 : cardH * 1.16)
  const totalW = cardW * 2 + gap
  const leftX = (w - totalW) * 0.5
  const rightX = leftX + cardW + gap
  const cardR = compact ? 12 : 16

  // Stage top micro captions
  ctx.fillStyle = '#959EB0'
  ctx.font = `700 ${compact ? 10 : 11}px ${F_MONO}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    rev ? `TARGET · ${round.pigmentName.toUpperCase()}` : 'TARGET SPECIMEN',
    leftX + cardW * 0.5,
    topY - (compact ? 11 : 16),
  )
  ctx.fillText('YOUR MIX', rightX + cardW * 0.5, topY - (compact ? 11 : 16))

  // LEFT CARD: TARGET (with twist-specific optical mechanics)
  ctx.save()
  roundRectPath(ctx, leftX, topY, cardW, cardH, cardR)
  ctx.clip()

  if (round.twistId === 'pure') {
    ctx.fillStyle = rgbStr(round.target)
    ctx.fillRect(leftX, topY, cardW, cardH)
  } else if (round.twistId === 'afterimage') {
    const peek = round.meta.peekSec ?? AFTERIMAGE_PEEK_SEC
    const closed = !rev && roundElapsed >= peek
    ctx.fillStyle = rgbStr(round.target)
    ctx.fillRect(leftX, topY, cardW, cardH)

    const shutterAmt = rev
      ? 1 - ease
      : closed
        ? reducedMotion
          ? 1
          : Math.min(1, (roundElapsed - peek) / 0.28)
        : 0

    if (shutterAmt > 0.01) {
      const bladeH = cardH * 0.52 * shutterAmt
      ctx.fillStyle = '#1D222D'
      ctx.fillRect(leftX, topY, cardW, bladeH)
      ctx.fillRect(leftX, topY + cardH - bladeH, cardW, bladeH)
      ctx.strokeStyle = 'rgba(229,190,103,0.45)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(leftX, topY + bladeH)
      ctx.lineTo(leftX + cardW, topY + bladeH)
      ctx.moveTo(leftX, topY + cardH - bladeH)
      ctx.lineTo(leftX + cardW, topY + cardH - bladeH)
      ctx.stroke()
      if (shutterAmt > 0.72) {
        ctx.fillStyle = '#E5BE67'
        ctx.font = `800 ${compact ? 11 : 12}px ${F_MONO}`
        ctx.fillText('SHUTTER CLOSED', leftX + cardW * 0.5, topY + cardH * 0.43)
        ctx.fillStyle = '#959EB0'
        ctx.font = `600 ${compact ? 10 : 11}px ${F_SANS}`
        ctx.fillText('Mix from memory', leftX + cardW * 0.5, topY + cardH * 0.6)
      }
    } else if (!rev) {
      const remain = clamp(1 - roundElapsed / peek, 0, 1)
      const rx = leftX + cardW - 22
      const ry = topY + 22
      ctx.fillStyle = 'rgba(17,19,24,0.68)'
      ctx.beginPath()
      ctx.arc(rx, ry, 14, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#E5BE67'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(rx, ry, 9.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * remain)
      ctx.stroke()
    }
  } else if (round.twistId === 'albers' && round.meta.surround) {
    // Seamless 2-rect simultaneous contrast: full surround rect first, target directly on top
    const frameFrac = (1 - ease) * 0.27
    if (frameFrac > 0.005) {
      const fx = cardW * frameFrac
      const fy = cardH * frameFrac
      ctx.fillStyle = rgbStr(round.meta.surround)
      ctx.fillRect(leftX, topY, cardW, cardH)
      ctx.fillStyle = rgbStr(round.target)
      ctx.fillRect(leftX + fx, topY + fy, cardW - fx * 2, cardH - fy * 2)
      if (ease < 0.25) {
        ctx.fillStyle = 'rgba(17,19,24,0.72)'
        roundRectPath(ctx, leftX + 7, topY + 7, 94, 20, 6)
        ctx.fill()
        ctx.fillStyle = '#F3F5F8'
        ctx.font = `700 9.5px ${F_MONO}`
        ctx.fillText('ALBERS FRAME', leftX + 54, topY + 17)
      }
    } else {
      ctx.fillStyle = rgbStr(round.target)
      ctx.fillRect(leftX, topY, cardW, cardH)
    }
  } else if (round.twistId === 'mix' && round.meta.colA && round.meta.colB && round.meta.ratioA !== undefined) {
    ctx.fillStyle = '#191D27'
    ctx.fillRect(leftX, topY, cardW, cardH)
    if (rev) {
      ctx.globalAlpha = ease
      ctx.fillStyle = rgbStr(round.target)
      ctx.fillRect(leftX, topY, cardW, cardH)
      ctx.globalAlpha = 1
    }
    const cx = leftX + cardW * 0.5
    const cy = topY + cardH * (compact ? 0.39 : 0.44)
    const rad = Math.min(cardW, cardH) * (compact ? 0.22 : 0.21)
    const sep = rad * 1.15 * (1 - ease)
    if (ease < 0.94) {
      ctx.globalAlpha = 1 - ease * 0.85
      ctx.fillStyle = rgbStr(round.meta.colA)
      ctx.beginPath()
      ctx.arc(cx - sep, cy, rad * (0.92 + round.meta.ratioA * 0.24), 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.24)'
      ctx.lineWidth = 2
      ctx.stroke()

      ctx.fillStyle = rgbStr(round.meta.colB)
      ctx.beginPath()
      ctx.arc(cx + sep, cy, rad * (0.92 + (1 - round.meta.ratioA) * 0.24), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      const pctA = Math.round(round.meta.ratioA * 100)
      const pctB = 100 - pctA
      const pillH = compact ? 20 : 24
      ctx.fillStyle = 'rgba(17,19,24,0.78)'
      roundRectPath(ctx, leftX + 10, topY + cardH - pillH - 8, cardW - 20, pillH, 6)
      ctx.fill()
      ctx.fillStyle = '#E5BE67'
      ctx.font = `800 ${compact ? 10 : 11}px ${F_MONO}`
      ctx.fillText(`${pctA}% + ${pctB}% BLEND`, cx, topY + cardH - pillH * 0.5 - 8)
      ctx.globalAlpha = 1
    }
  } else if (round.twistId === 'lamp' && round.meta.litTarget && round.meta.gel && round.meta.gelName) {
    const lit = round.meta.litTarget
    const cur = {
      r: Math.round(lit.r + (round.target.r - lit.r) * ease),
      g: Math.round(lit.g + (round.target.g - lit.g) * ease),
      b: Math.round(lit.b + (round.target.b - lit.b) * ease),
    }
    ctx.fillStyle = rgbStr(cur)
    ctx.fillRect(leftX, topY, cardW, cardH)
    if (ease < 0.95) {
      ctx.save()
      ctx.globalAlpha = (1 - ease) * 0.26
      const grad = ctx.createLinearGradient(leftX + cardW * 0.5, topY, leftX + cardW * 0.5, topY + cardH)
      grad.addColorStop(0, rgbStr(round.meta.gel))
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(leftX + cardW * 0.34, topY)
      ctx.lineTo(leftX + cardW * 0.66, topY)
      ctx.lineTo(leftX + cardW, topY + cardH)
      ctx.lineTo(leftX, topY + cardH)
      ctx.closePath()
      ctx.fill()
      ctx.restore()

      ctx.fillStyle = 'rgba(17,19,24,0.78)'
      roundRectPath(ctx, leftX + 8, topY + 8, 98, 22, 6)
      ctx.fill()
      ctx.fillStyle = rgbStr(round.meta.gel)
      ctx.beginPath()
      ctx.arc(leftX + 19, topY + 19, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#F3F5F8'
      ctx.font = `800 9.5px ${F_MONO}`
      ctx.textAlign = 'left'
      ctx.fillText(round.meta.gelName, leftX + 29, topY + 19)
      ctx.textAlign = 'center'
    }
  } else {
    ctx.fillStyle = rgbStr(round.target)
    ctx.fillRect(leftX, topY, cardW, cardH)
  }
  ctx.restore()

  roundRectPath(ctx, leftX, topY, cardW, cardH, cardR)
  ctx.strokeStyle = rev ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.14)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // RIGHT CARD: PLAYER'S LIVE MIX (veiled during Afterimage 1.8s peek)
  const pick = hsvToRgb(pickHsv.h, pickHsv.s, pickHsv.v)
  ctx.save()
  roundRectPath(ctx, rightX, topY, cardW, cardH, cardR)
  ctx.clip()
  ctx.fillStyle = rgbStr(pick)
  ctx.fillRect(rightX, topY, cardW, cardH)
  if (isPeeking) {
    ctx.fillStyle = 'rgba(24,27,34,0.95)'
    ctx.fillRect(rightX, topY, cardW, cardH)
    ctx.fillStyle = '#E5BE67'
    ctx.font = `800 ${compact ? 10.5 : 12}px ${F_MONO}`
    ctx.textAlign = 'center'
    ctx.fillText('MEMORIZE TARGET...', rightX + cardW * 0.5, topY + cardH * 0.44)
    ctx.fillStyle = '#959EB0'
    ctx.font = `600 ${compact ? 9.5 : 11}px ${F_SANS}`
    ctx.fillText('Dial unlocks at shutter', rightX + cardW * 0.5, topY + cardH * 0.61)
  }
  ctx.restore()

  roundRectPath(ctx, rightX, topY, cardW, cardH, cardR)
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // Reveal Accuracy Pill centered across the touching seam
  if (rev && lastResult) {
    const rk = rankForScore(lastResult.score)
    const pw = compact ? 132 : 148
    const ph = compact ? 44 : 52
    const px = w * 0.5 - pw * 0.5
    const py = topY + cardH * 0.5 - ph * 0.5
    ctx.save()
    ctx.globalAlpha = Math.min(1, ease * 1.2)
    roundRectPath(ctx, px, py, pw, ph, 12)
    ctx.fillStyle = 'rgba(17,19,24,0.94)'
    ctx.fill()
    ctx.strokeStyle = rk.color
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = '#FFFFFF'
    ctx.font = `800 ${compact ? 18 : 21}px ${F_MONO}`
    ctx.textAlign = 'center'
    ctx.fillText(`${lastResult.score.toFixed(1)}%`, w * 0.5 - 17, py + ph * 0.5 + 1)

    const bw = compact ? 28 : 32
    const bh = compact ? 26 : 30
    roundRectPath(ctx, px + pw - bw - 8, py + (ph - bh) * 0.5, bw, bh, 7)
    ctx.fillStyle = rk.color
    ctx.fill()
    ctx.fillStyle = '#111318'
    ctx.font = `900 ${compact ? 12.5 : 14}px ${F_SANS}`
    ctx.fillText(rk.grade, px + pw - bw * 0.5 - 8, py + ph * 0.5 + 1)
    ctx.restore()
  }

  // Bottom status micro-caption on stage
  ctx.fillStyle = '#959EB0'
  ctx.font = `600 ${compact ? 9.5 : 10.5}px ${F_MONO}`
  ctx.textAlign = 'center'
  const footY = topY + cardH + Math.min(16, botPad * 0.54)
  if (rev && lastResult) {
    const note =
      round.twistId === 'albers'
        ? 'OPTICAL FRAME REMOVED'
        : round.twistId === 'lamp'
          ? 'STUDIO GEL OFF — DAYLIGHT TRUTH'
          : round.twistId === 'mix'
            ? 'OKLAB PIGMENT BLEND REVEALED'
            : round.twistId === 'afterimage'
              ? 'SHUTTER OPENED'
              : 'OKLAB PERCEPTUAL MATCH'
    ctx.fillText(note, w * 0.5, footY)
  } else {
    const cue =
      round.twistId === 'albers'
        ? 'DRAG DIAL · IGNORE SURROUND'
        : isPeeking
          ? 'STUDY TARGET · DIAL UNLOCKS SHORTLY'
          : 'RING = HUE · CENTER = CHROMA / LIGHT'
    ctx.fillText(cue, w * 0.5, footY)
  }

  // Celebration particles
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i]
    ctx.save()
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1)
    ctx.translate(pt.x, pt.y)
    ctx.rotate(pt.rot)
    ctx.fillStyle = pt.color
    ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size * 0.72)
    ctx.restore()
  }
}

export interface DialRenderParams {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  dpr: number
  geom: DialGeom
  cache: DialCache
  pickHsv: Hsv
  phase: 'mixing' | 'revealed'
  round: TrueHueRound | null
  isPeeking: boolean
}

export function drawTrueHueDial(p: DialRenderParams): void {
  const { ctx, w, h, dpr, geom, cache, pickHsv, phase, round, isPeeking } = p
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  ctx.fillStyle = '#181B22'
  ctx.fillRect(0, 0, w, h)

  ensureRingCache(cache, geom.rOut, geom.rIn, dpr)
  if (cache.ringCanvas) {
    ctx.drawImage(
      cache.ringCanvas,
      geom.cx - cache.ringSize * 0.5,
      geom.cy - cache.ringSize * 0.5,
      cache.ringSize,
      cache.ringSize,
    )
  }

  ensureSvCache(cache, pickHsv.h, geom.sqS, dpr)
  ctx.save()
  roundRectPath(ctx, geom.sqX, geom.sqY, geom.sqS, geom.sqS, 10)
  ctx.clip()
  if (cache.svCanvas) {
    ctx.drawImage(cache.svCanvas, geom.sqX, geom.sqY, geom.sqS, geom.sqS)
  }
  ctx.restore()
  roundRectPath(ctx, geom.sqX, geom.sqY, geom.sqS, geom.sqS, 10)
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // Hue Ring handle
  const rad = (pickHsv.h * Math.PI) / 180
  const midR = (geom.rOut + geom.rIn) * 0.5
  const hx = geom.cx + Math.cos(rad) * midR
  const hy = geom.cy + Math.sin(rad) * midR
  const handleR = (geom.rOut - geom.rIn) * 0.42
  ctx.beginPath()
  ctx.arc(hx, hy, handleR, 0, Math.PI * 2)
  ctx.fillStyle = `hsl(${pickHsv.h},100%,50%)`
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#FFFFFF'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(hx, hy, handleR + 1.5, 0, Math.PI * 2)
  ctx.lineWidth = 1.2
  ctx.strokeStyle = 'rgba(0,0,0,0.65)'
  ctx.stroke()

  // SV Field reticle
  const sx = geom.sqX + pickHsv.s * geom.sqS
  const sy = geom.sqY + (1 - pickHsv.v) * geom.sqS
  ctx.beginPath()
  ctx.arc(sx, sy, 8.5, 0, Math.PI * 2)
  ctx.fillStyle = rgbStr(hsvToRgb(pickHsv.h, pickHsv.s, pickHsv.v))
  ctx.fill()
  ctx.lineWidth = 2.6
  ctx.strokeStyle = '#FFFFFF'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(sx, sy, 10, 0, Math.PI * 2)
  ctx.lineWidth = 1.2
  ctx.strokeStyle = 'rgba(0,0,0,0.72)'
  ctx.stroke()

  // On reveal, show gold diamond marker where the TRUE TARGET sat on the hue ring
  if (phase === 'revealed' && round) {
    const thsv = rgbToHsv(round.target)
    const tr = (thsv.h * Math.PI) / 180
    const thx = geom.cx + Math.cos(tr) * midR
    const thy = geom.cy + Math.sin(tr) * midR
    ctx.save()
    ctx.translate(thx, thy)
    ctx.rotate(Math.PI * 0.25)
    ctx.fillStyle = '#E5BE67'
    ctx.strokeStyle = '#111318'
    ctx.lineWidth = 2
    ctx.fillRect(-5.5, -5.5, 11, 11)
    ctx.strokeRect(-5.5, -5.5, 11, 11)
    ctx.restore()
  }

  // Dim veil on dial while Afterimage 1.8s peek is active
  if (isPeeking) {
    ctx.fillStyle = 'rgba(17,19,24,0.52)'
    ctx.fillRect(0, 0, w, h)
  }
}
