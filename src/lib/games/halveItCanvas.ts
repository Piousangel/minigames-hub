/**
 * Tactile botanical studio canvas rendering helpers for HALVE IT.
 * Kept separate from GameHalveIt.tsx so canvas fill/stroke palettes stay cleanly
 * isolated from React UI code.
 */

import {
  linePolySegments,
  polyBounds,
  polyCentroid,
  type HalveRound,
  type SliceBody,
  type ValidSliceResult,
  type Vec2,
} from './halveIt'

const F_MONO = 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace'

export interface HalveParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vrot: number
  life: number
  maxLife: number
  color: string
}

export interface HalveDragState {
  sx: number
  sy: number
  ex: number
  ey: number
  pointerId: number
}

export interface KeyboardAimState {
  active: boolean
  /** Radians for cut line direction */
  angle: number
  /** Perpendicular offset from center in world units (-0.75..0.75) */
  offset: number
}

export interface StageMetrics {
  stageW: number
  stageH: number
  unitPx: number
  centerX: number
  centerY: number
}

export function worldToScreen(p: Vec2, m: StageMetrics): Vec2 {
  return { x: m.centerX + p.x * m.unitPx, y: m.centerY + p.y * m.unitPx }
}

export function screenToWorld(sx: number, sy: number, m: StageMetrics): Vec2 {
  return { x: (sx - m.centerX) / m.unitPx, y: (sy - m.centerY) / m.unitPx }
}

export function keyboardAimEndpoints(aim: KeyboardAimState): { p0: Vec2; p1: Vec2 } {
  const dir = { x: Math.cos(aim.angle), y: Math.sin(aim.angle) }
  const normal = { x: -dir.y, y: dir.x }
  const anchor = { x: normal.x * aim.offset, y: normal.y * aim.offset }
  const span = 1.25
  return {
    p0: { x: anchor.x - dir.x * span, y: anchor.y - dir.y * span },
    p1: { x: anchor.x + dir.x * span, y: anchor.y + dir.y * span },
  }
}

export function roundRectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

export function tracePolyPath(c: CanvasRenderingContext2D, poly: readonly Vec2[]): void {
  if (!poly || poly.length < 2) return
  c.moveTo(poly[0].x, poly[0].y)
  for (let i = 1; i < poly.length; i++) c.lineTo(poly[i].x, poly[i].y)
  c.closePath()
}

export function applyHalfPlaneClip(c: CanvasRenderingContext2D, p0s: Vec2, ns: Vec2, side: 1 | -1): void {
  const B = 5000
  const dx = -ns.y
  const dy = ns.x
  const ox = ns.x * side * B
  const oy = ns.y * side * B
  c.beginPath()
  c.moveTo(p0s.x - dx * B, p0s.y - dy * B)
  c.lineTo(p0s.x + dx * B, p0s.y + dy * B)
  c.lineTo(p0s.x + dx * B + ox, p0s.y + dy * B + oy)
  c.lineTo(p0s.x - dx * B + ox, p0s.y - dy * B + oy)
  c.closePath()
  c.clip()
}

export function drawBodySet(
  c: CanvasRenderingContext2D,
  bodies: readonly SliceBody[],
  unitPx: number,
  cx: number,
  cy: number,
  showBadges: boolean,
): void {
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i]
    const map = (p: Vec2) => ({ x: cx + p.x * unitPx, y: cy + p.y * unitPx })
    const os = b.outer.map(map)
    const hs = b.holes.map((h) => h.map(map))

    // Drop shadow
    c.save()
    c.beginPath()
    tracePolyPath(c, os)
    hs.forEach((h) => tracePolyPath(c, h))
    c.fillStyle = 'rgba(24,25,28,0.12)'
    c.translate(0, Math.max(4, unitPx * 0.036))
    c.fill('evenodd')
    c.restore()

    // Sculpted fill + sheen + gold cores
    c.save()
    c.beginPath()
    tracePolyPath(c, os)
    hs.forEach((h) => tracePolyPath(c, h))
    const bd = polyBounds(os)
    const grad = c.createLinearGradient(bd.minX, bd.minY, bd.maxX, bd.maxY)
    grad.addColorStop(0, b.fill)
    grad.addColorStop(1, b.stroke)
    c.fillStyle = grad
    c.fill('evenodd')

    c.save()
    c.clip('evenodd')
    const sh = c.createLinearGradient(bd.minX, bd.minY, bd.minX, bd.maxY)
    sh.addColorStop(0, 'rgba(255,255,255,0.22)')
    sh.addColorStop(0.45, 'rgba(255,255,255,0.03)')
    sh.addColorStop(1, 'rgba(0,0,0,0.08)')
    c.fillStyle = sh
    c.fillRect(bd.minX - 4, bd.minY - 4, bd.maxX - bd.minX + 8, bd.maxY - bd.minY + 8)

    for (let j = 0; j < b.cores.length; j++) {
      const core = b.cores[j]
      const cs = core.poly.map(map)
      const cbd = polyBounds(cs)
      c.save()
      c.beginPath()
      tracePolyPath(c, cs)
      const gg = c.createLinearGradient(cbd.minX, cbd.minY, cbd.maxX, cbd.maxY)
      gg.addColorStop(0, '#F8D464')
      gg.addColorStop(0.5, '#E4AD2C')
      gg.addColorStop(1, '#B87E14')
      c.fillStyle = gg
      c.fill()
      c.clip()
      c.strokeStyle = 'rgba(255,250,230,0.34)'
      c.lineWidth = Math.max(1.2, unitPx * 0.008)
      const st = Math.max(6, unitPx * 0.045)
      const dh = cbd.maxY - cbd.minY
      for (let d = cbd.minX - dh; d < cbd.maxX + st; d += st) {
        c.beginPath()
        c.moveTo(d, cbd.minY)
        c.lineTo(d + dh, cbd.maxY)
        c.stroke()
      }
      c.restore()

      c.beginPath()
      tracePolyPath(c, cs)
      c.strokeStyle = 'rgba(92,58,4,0.55)'
      c.lineWidth = Math.max(1.5, unitPx * 0.012)
      c.stroke()

      if (showBadges) {
        const cc = polyCentroid(cs)
        c.font = `800 ${Math.max(11, Math.round(unitPx * 0.085))}px ${F_MONO}`
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillStyle = '#3F2702'
        c.fillText(core.label || '2.5×', cc.x, cc.y + 0.5)
      }
    }
    c.restore()

    c.beginPath()
    tracePolyPath(c, os)
    c.strokeStyle = 'rgba(24,25,28,0.28)'
    c.lineWidth = Math.max(1.6, unitPx * 0.012)
    c.lineJoin = 'round'
    c.stroke()
    hs.forEach((h) => {
      c.beginPath()
      tracePolyPath(c, h)
      c.strokeStyle = 'rgba(24,25,28,0.38)'
      c.lineWidth = Math.max(1.6, unitPx * 0.012)
      c.stroke()
    })
    c.restore()
  }
}

function drawSplitLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pct: number,
  dark: boolean,
  alpha: number,
  m: StageMetrics,
): void {
  const txt = `${pct.toFixed(1)}%`
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = `900 17px ${F_MONO}`
  const pw = ctx.measureText(txt).width + 20
  const ph = 32
  const cx = Math.max(pw * 0.5 + 10, Math.min(m.stageW - pw * 0.5 - 10, x))
  const cy = Math.max(58, Math.min(m.stageH - 68, y))
  roundRectPath(ctx, cx - pw * 0.5, cy - ph * 0.5, pw, ph, 9)
  ctx.fillStyle = dark ? '#18191C' : '#FFFDF9'
  ctx.fill()
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(24,25,28,0.22)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = dark ? '#FFFDF9' : '#18191C'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(txt, cx, cy + 0.5)
  ctx.restore()
}

export interface RenderStageParams {
  ctx: CanvasRenderingContext2D
  metrics: StageMetrics
  round: HalveRound | null
  phase: 'aim' | 'sliced'
  bodies: readonly SliceBody[]
  frozenBodies: readonly SliceBody[] | null
  sliceResult: ValidSliceResult | null
  drag: HalveDragState | null
  keyboardAim: KeyboardAimState
  hasInteracted: boolean
  clock: number
  sliceElapsed: number
  flash: number
  shake: number
  particles: readonly HalveParticle[]
  reducedMotion: boolean
}

export function renderHalveItStage(params: RenderStageParams): void {
  const {
    ctx,
    metrics: m,
    round,
    phase,
    bodies,
    frozenBodies,
    sliceResult,
    drag,
    keyboardAim,
    hasInteracted,
    clock,
    sliceElapsed,
    flash,
    shake,
    particles,
    reducedMotion,
  } = params

  ctx.save()
  if (shake > 0.1) {
    ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2)
  }

  // Warm drafting studio paper + subtle grid
  ctx.fillStyle = '#F5F1E8'
  ctx.fillRect(0, 0, m.stageW, m.stageH)
  ctx.strokeStyle = 'rgba(24,25,28,0.05)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = m.centerX % 28; x < m.stageW; x += 28) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, m.stageH)
  }
  for (let y = m.centerY % 28; y < m.stageH; y += 28) {
    ctx.moveTo(0, y)
    ctx.lineTo(m.stageW, y)
  }
  ctx.stroke()

  // Center crosshair
  ctx.strokeStyle = 'rgba(24,25,28,0.1)'
  ctx.beginPath()
  ctx.moveTo(m.centerX - 9, m.centerY)
  ctx.lineTo(m.centerX + 9, m.centerY)
  ctx.moveTo(m.centerX, m.centerY - 9)
  ctx.lineTo(m.centerX, m.centerY + 9)
  ctx.stroke()

  if (round && round.meta.id === 'orbit') {
    ctx.save()
    ctx.strokeStyle = 'rgba(112,56,198,0.16)'
    ctx.lineWidth = 1.5
    ctx.setLineDash([6, 8])
    ctx.beginPath()
    ctx.arc(m.centerX, m.centerY, m.unitPx * 0.9, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  if (round && phase === 'aim') {
    const pulse = reducedMotion ? 1 : 1 + Math.sin(clock * 2.1) * 0.008
    drawBodySet(ctx, bodies, m.unitPx * pulse, m.centerX, m.centerY, true)

    // Gentle onboarding drag preview before first interaction
    if (!hasInteracted && !drag && !keyboardAim.active && !reducedMotion) {
      const t = (clock % 2.8) / 2.8
      const ease = t < 0.7 ? (1 - Math.cos((t / 0.7) * Math.PI)) * 0.5 : 1
      const fade = t < 0.12 ? t / 0.12 : t > 0.78 ? Math.max(0, 1 - (t - 0.78) / 0.22) : 1
      const rad = m.unitPx * 0.92
      const x0 = m.centerX - rad * 0.72
      const y0 = m.centerY + rad * 0.55
      const x1 = m.centerX + rad * 0.72
      const y1 = m.centerY - rad * 0.55
      const gx = x0 + (x1 - x0) * ease
      const gy = y0 + (y1 - y0) * ease
      ctx.save()
      ctx.globalAlpha = 0.42 * fade
      ctx.strokeStyle = '#18191C'
      ctx.lineWidth = 2
      ctx.setLineDash([7, 6])
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(gx, gy)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#18191C'
      ctx.beginPath()
      ctx.arc(gx, gy, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#FFFDF9'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.restore()
    }

    // Active drag guide or active keyboard aim guide
    let guideStart: Vec2 | null = null
    let guideEnd: Vec2 | null = null
    if (drag) {
      guideStart = { x: drag.sx, y: drag.sy }
      guideEnd = { x: drag.ex, y: drag.ey }
    } else if (keyboardAim.active) {
      const { p0, p1 } = keyboardAimEndpoints(keyboardAim)
      guideStart = worldToScreen(p0, m)
      guideEnd = worldToScreen(p1, m)
    }

    if (guideStart && guideEnd) {
      const dx = guideEnd.x - guideStart.x
      const dy = guideEnd.y - guideStart.y
      const len = Math.hypot(dx, dy)
      if (len >= 4) {
        const ux = dx / len
        const uy = dy / len
        ctx.save()
        ctx.strokeStyle = 'rgba(24,25,28,0.22)'
        ctx.lineWidth = 1.5
        ctx.setLineDash([5, 6])
        ctx.beginPath()
        ctx.moveTo(guideStart.x - ux * 600, guideStart.y - uy * 600)
        ctx.lineTo(guideEnd.x + ux * 600, guideEnd.y + uy * 600)
        ctx.stroke()
        ctx.setLineDash([])

        ctx.strokeStyle = '#18191C'
        ctx.lineWidth = 2.6
        ctx.beginPath()
        ctx.moveTo(guideStart.x, guideStart.y)
        ctx.lineTo(guideEnd.x, guideEnd.y)
        ctx.stroke()

        const w0 = screenToWorld(guideStart.x, guideStart.y, m)
        const w1 = screenToWorld(guideEnd.x, guideEnd.y, m)
        const wl = Math.hypot(w1.x - w0.x, w1.y - w0.y)
        if (wl > 1e-4) {
          const wdir = { x: (w1.x - w0.x) / wl, y: (w1.y - w0.y) / wl }
          for (let i = 0; i < bodies.length; i++) {
            linePolySegments(bodies[i].outer, w0, wdir).forEach((seg) => {
              const sa = worldToScreen(seg.a, m)
              const sb = worldToScreen(seg.b, m)
              ctx.strokeStyle = '#FFFDF9'
              ctx.lineWidth = 3.2
              ctx.beginPath()
              ctx.moveTo(sa.x, sa.y)
              ctx.lineTo(sb.x, sb.y)
              ctx.stroke()
              for (const pt of [sa, sb]) {
                ctx.fillStyle = '#D4951E'
                ctx.beginPath()
                ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2)
                ctx.fill()
                ctx.strokeStyle = '#FFFDF9'
                ctx.lineWidth = 1.8
                ctx.stroke()
              }
            })
          }
        }

        ctx.fillStyle = '#18191C'
        ctx.beginPath()
        ctx.arc(guideStart.x, guideStart.y, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#D4951E'
        ctx.beginPath()
        ctx.arc(guideEnd.x, guideEnd.y, 6, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#FFFDF9'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.restore()
      }
    }
  } else if (frozenBodies && sliceResult) {
    const sl = sliceResult
    const t = Math.min(1, sliceElapsed / 0.52)
    const ease = 1 - Math.pow(1 - t, 3)
    const squash = reducedMotion ? 0 : Math.sin(Math.min(1, sliceElapsed / 0.28) * Math.PI) * 0.045
    const baseSep = (reducedMotion ? 16 : 24) * ease
    const tot = (sl.massPos || 1) + (sl.massNeg || 1)
    const sepPos = baseSep * (0.75 + 0.5 * ((sl.massNeg || 0.5) / tot))
    const sepNeg = baseSep * (0.75 + 0.5 * ((sl.massPos || 0.5) / tot))
    const rot = (reducedMotion ? 0.01 : 0.032) * ease
    const p0s = worldToScreen(sl.p0, m)
    const ns = sl.normal
    const cPosS = worldToScreen(sl.centroidPos, m)
    const cNegS = worldToScreen(sl.centroidNeg, m)

    const halves: Array<[1 | -1, number, Vec2, number]> = [
      [1, sepPos, cPosS, rot],
      [-1, -sepNeg, cNegS, -rot],
    ]
    for (const [side, sep, cs, rt] of halves) {
      ctx.save()
      ctx.translate(ns.x * sep, ns.y * sep)
      ctx.translate(cs.x, cs.y)
      ctx.rotate(rt)
      ctx.scale(1 + squash, 1 - squash * 0.6)
      ctx.translate(-cs.x, -cs.y)
      applyHalfPlaneClip(ctx, p0s, ns, side)
      drawBodySet(ctx, frozenBodies, m.unitPx, m.centerX, m.centerY, true)
      ctx.restore()
    }

    // L3 exact 50% gold reference line + dotted cut seam + offset tick+dot
    if (sliceElapsed > 0.32 && Math.abs(sl.idealOffset) > 0.002) {
      const ga = Math.min(0.9, (sliceElapsed - 0.32) / 0.35)
      const span = m.unitPx * 1.04
      const isPos = sl.idealOffset >= 0
      const hSep = isPos ? sepPos : -sepNeg
      const hCs = isPos ? cPosS : cNegS
      const hRot = isPos ? rot : -rot
      const dCut = sl.p0.x * ns.x + sl.p0.y * ns.y
      const dIdeal = dCut + sl.idealOffset
      const sx = m.centerX + ns.x * dCut * m.unitPx
      const sy = m.centerY + ns.y * dCut * m.unitPx
      const gx = m.centerX + ns.x * dIdeal * m.unitPx
      const gy = m.centerY + ns.y * dIdeal * m.unitPx

      ctx.save()
      ctx.translate(ns.x * hSep, ns.y * hSep)
      ctx.translate(hCs.x, hCs.y)
      ctx.rotate(hRot)
      ctx.translate(-hCs.x, -hCs.y)

      // Dotted cut seam
      ctx.globalAlpha = ga * 0.45
      ctx.strokeStyle = '#18191C'
      ctx.lineWidth = 1.4
      ctx.setLineDash([3, 5])
      ctx.beginPath()
      ctx.moveTo(sx - sl.dir.x * span * 0.85, sy - sl.dir.y * span * 0.85)
      ctx.lineTo(sx + sl.dir.x * span * 0.85, sy + sl.dir.y * span * 0.85)
      ctx.stroke()

      // Perpendicular offset tick + gold dot
      ctx.globalAlpha = ga * 0.92
      ctx.setLineDash([])
      ctx.strokeStyle = '#C98A12'
      ctx.lineWidth = 2
      const tickOff = span * 0.56
      const ax = sx + sl.dir.x * tickOff
      const ay = sy + sl.dir.y * tickOff
      const bx = gx + sl.dir.x * tickOff
      const by = gy + sl.dir.y * tickOff
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, by)
      ctx.stroke()
      ctx.fillStyle = '#D4951E'
      ctx.beginPath()
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2)
      ctx.fill()

      // Dashed gold 50% reference line
      ctx.globalAlpha = ga
      ctx.strokeStyle = '#C98A12'
      ctx.lineWidth = 2.2
      ctx.setLineDash([7, 6])
      ctx.beginPath()
      ctx.moveTo(gx - sl.dir.x * span, gy - sl.dir.y * span)
      ctx.lineTo(gx + sl.dir.x * span, gy + sl.dir.y * span)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()

      // 50% badge pill
      const ex = gx + sl.dir.x * span * 0.9 - hCs.x
      const ey = gy + sl.dir.y * span * 0.9 - hCs.y
      const cR = Math.cos(hRot)
      const sR = Math.sin(hRot)
      const rx = hCs.x + ex * cR - ey * sR + ns.x * hSep
      const ry = hCs.y + ex * sR + ey * cR + ns.y * hSep
      const tx = Math.max(30, Math.min(m.stageW - 30, rx))
      const ty = Math.max(54, Math.min(m.stageH - 64, ry))
      ctx.save()
      ctx.globalAlpha = ga
      roundRectPath(ctx, tx - 22, ty - 11, 44, 22, 6)
      ctx.fillStyle = '#B87A0B'
      ctx.fill()
      ctx.fillStyle = '#FFFDF9'
      ctx.font = `800 11px ${F_MONO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('50%', tx, ty + 0.5)
      ctx.restore()
    }

    if (flash > 0.01) {
      ctx.save()
      ctx.globalAlpha = flash
      ctx.strokeStyle = '#FFFFFF'
      ctx.lineWidth = 4 + flash * 8
      ctx.beginPath()
      ctx.moveTo(p0s.x - sl.dir.x * 900, p0s.y - sl.dir.y * 900)
      ctx.lineTo(p0s.x + sl.dir.x * 900, p0s.y + sl.dir.y * 900)
      ctx.stroke()
      ctx.restore()
    }

    const la = Math.min(1, sliceElapsed / 0.25)
    const roll = Math.min(1, sliceElapsed / 0.34)
    let lx1 = cPosS.x + ns.x * (sepPos + 14)
    let ly1 = cPosS.y + ns.y * (sepPos + 14)
    let lx2 = cNegS.x - ns.x * (sepNeg + 14)
    let ly2 = cNegS.y - ns.y * (sepNeg + 14)
    const dl = Math.hypot(lx1 - lx2, ly1 - ly2)
    if (dl < 92) {
      const push = (92 - dl) * 0.52
      lx1 += ns.x * push
      ly1 += ns.y * push
      lx2 -= ns.x * push
      ly2 -= ns.y * push
    }
    const dp = 50 + (sl.pctPos - 50) * roll
    drawSplitLabel(ctx, lx1, ly1, dp, sl.pctPos >= sl.pctNeg, la, m)
    drawSplitLabel(ctx, lx2, ly2, 100 - dp, sl.pctNeg > sl.pctPos, la, m)
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    ctx.save()
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife)
    ctx.translate(p.x, p.y)
    ctx.rotate(p.rot)
    ctx.fillStyle = p.color
    ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 0.72)
    ctx.restore()
  }

  ctx.restore()
}
