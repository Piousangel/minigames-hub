/**
 * Dewdrop Pop — High-DPI Botanical Bubble Shooter Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety invariants:
 * - Every animation delta is clamped >= 0 and progress is clamped in [0, 1].
 * - Future-staggered impact effects (now < t0) wait cleanly without throwing.
 * - Every rounded-rect width/height/radius and arc/ellipse radius is guarded >= 0 / >= 0.5.
 */

import {
  BOARD_W_U,
  DANGER_ROW,
  DEWDROP_PALETTES,
  MAX_ROWS,
  SHOOTER_X,
  SHOOTER_Y,
  SQRT3,
  cellCenter,
  isNearDanger,
  traceShotPath,
  type DewdropGlyph,
  type DewdropState,
  type Point2D,
  type RescueResult,
  type ShotResult,
  type ShotTrace,
} from './dewdropPop'

const TAU = Math.PI * 2

export interface DewdropLayout {
  readonly stageW: number
  readonly stageH: number
  readonly R: number
  readonly boardX: number
  readonly boardY: number
  readonly boardW: number
  readonly boardBot: number
  readonly dangerY: number
  readonly shooterX: number
  readonly shooterY: number
  readonly nextX: number
  readonly nextY: number
  readonly nextR: number
  readonly pipsX: number
  readonly pipsY: number
}

export interface DewdropShotAnim {
  readonly path: Point2D[]
  readonly segLens: number[]
  readonly totalLen: number
  readonly color: number
  readonly t0: number
  readonly dur: number
  readonly hideRow: number
  readonly hideCol: number
}

export interface DewdropFallingOrb {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly color: number
  readonly r: number
  readonly t0: number
  readonly dur: number
}

export interface DewdropRingAnim {
  readonly x: number
  readonly y: number
  readonly color: string
  readonly t0: number
  readonly dur: number
  readonly r0: number
  readonly r1: number
}

export interface DewdropParticleAnim {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly r: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface DewdropPopupAnim {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface DewdropSunbeamAnim {
  readonly y0: number
  readonly y1: number
  readonly t0: number
  readonly dur: number
}

export interface DewdropAimCache {
  key: string
  trace: ShotTrace | null
}

export interface DewdropAnimStore {
  shotAnim: DewdropShotAnim | null
  falling: DewdropFallingOrb[]
  rings: DewdropRingAnim[]
  particles: DewdropParticleAnim[]
  popups: DewdropPopupAnim[]
  sunbeam: DewdropSunbeamAnim | null
  aimCache: DewdropAimCache | null
}

export interface DrawDewdropStageInput {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: DewdropLayout
  readonly dpr: number
  readonly now: number
  readonly state: DewdropState
  readonly runToken: number
  readonly aimAngle: number
  readonly aiming: boolean
  readonly aimCanceled: boolean
  readonly anims: DewdropAnimStore
}

export function computeDewdropLayout(stageW: number, stageH: number): DewdropLayout {
  const w = Math.max(240, Math.floor(stageW))
  const h = Math.max(280, Math.floor(stageH))
  const padX = w < 380 ? 8 : 14
  const padTop = 6
  const padBot = 6
  const totalUHeight = SHOOTER_Y + 2.35
  const maxRByW = (w - padX * 2) / BOARD_W_U
  const maxRByH = (h - padTop - padBot) / totalUHeight
  const R = Math.max(10.5, Math.min(22, Math.min(maxRByW, maxRByH)))

  const boardW = BOARD_W_U * R
  const boardX = Math.round((w - boardW) / 2)
  const boardY = Math.round((h - totalUHeight * R) / 2)
  const dangerY = boardY + (1 + (DANGER_ROW - 0.45) * SQRT3) * R
  const shooterX = boardX + SHOOTER_X * R
  const shooterY = boardY + SHOOTER_Y * R
  const nextX = shooterX - R * 4.2
  const nextY = shooterY + R * 0.16
  const pipsX = shooterX + R * 2.75
  const pipsY = shooterY + R * 0.12
  const boardBot = boardY + totalUHeight * R

  return {
    stageW: w,
    stageH: h,
    R,
    boardX,
    boardY,
    boardW,
    boardBot,
    dangerY,
    shooterX,
    shooterY,
    nextX,
    nextY,
    nextR: Math.max(8, R * 0.84),
    pipsX,
    pipsY,
  }
}

export function boardToPx(layout: DewdropLayout, ux: number, uy: number): Point2D {
  return {
    x: layout.boardX + ux * layout.R,
    y: layout.boardY + uy * layout.R,
  }
}

export function hitTestNextOrb(layout: DewdropLayout, x: number, y: number): boolean {
  return Math.hypot(x - layout.nextX, y - layout.nextY) <= Math.max(22, layout.nextR * 1.65)
}

export function spawnDewdropParticles(
  anims: DewdropAnimStore,
  cx: number,
  cy: number,
  count: number,
  colors: readonly string[],
  now: number,
  reduced: boolean,
): void {
  if (reduced) return
  const cols = colors.length > 0 ? colors : ['#6ae09e', '#fbe07b', '#fffef9']
  const safeCount = Math.max(1, count)
  for (let i = 0; i < safeCount; i++) {
    const ang = (TAU * i) / safeCount + (Math.random() - 0.5) * 0.45
    const spd = 44 + Math.random() * 108
    anims.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 28,
      r: 2.2 + Math.random() * 2.6,
      color: cols[i % cols.length],
      t0: now,
      dur: 460 + Math.random() * 240,
    })
  }
}

export function triggerShotAnimations(
  anims: DewdropAnimStore,
  layout: DewdropLayout,
  rowParity: number,
  res: Extract<ShotResult, { fired: true }>,
  now: number,
  reduced: boolean,
): void {
  const pts = res.trace.path.map((p) => boardToPx(layout, p.x, p.y))
  const segLens: number[] = []
  let totalLen = 0
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    segLens.push(d)
    totalLen += d
  }

  const travelDur = reduced ? 0 : Math.min(180, Math.max(65, Math.round(totalLen / 3.1)))
  if (travelDur > 0 && pts.length >= 2) {
    anims.shotAnim = {
      path: pts,
      segLens,
      totalLen: Math.max(1, totalLen),
      color: res.color,
      t0: now,
      dur: travelDur,
      hideRow: res.popped.length > 0 || res.ceilingDropped ? -1 : res.trace.snapRow,
      hideCol: res.popped.length > 0 || res.ceilingDropped ? -1 : res.trace.snapCol,
    }
  } else {
    anims.shotAnim = null
  }

  const impactT0 = now + travelDur

  if (res.popped.length > 0) {
    let sx = 0
    let sy = 0
    for (let i = 0; i < res.popped.length; i++) {
      const item = res.popped[i]
      const ctr = cellCenter(item.r, item.c, rowParity)
      const px = boardToPx(layout, ctr.x, ctr.y)
      sx += px.x
      sy += px.y
      const pal = DEWDROP_PALETTES[item.color % DEWDROP_PALETTES.length] ?? DEWDROP_PALETTES[0]
      if (!reduced) {
        anims.rings.push({
          x: px.x,
          y: px.y,
          color: pal.hi,
          t0: impactT0,
          dur: 400,
          r0: Math.max(2, layout.R * 0.45),
          r1: Math.max(8, layout.R * 1.65),
        })
        for (let k = 0; k < 4; k++) {
          const ang = (TAU * k) / 4 + Math.random() * 0.8
          anims.particles.push({
            x: px.x,
            y: px.y,
            vx: Math.cos(ang) * (50 + Math.random() * 65),
            vy: Math.sin(ang) * (50 + Math.random() * 65) - 24,
            r: 2.4 + Math.random() * 1.8,
            color: k % 2 ? pal.hi : '#fff',
            t0: impactT0,
            dur: 460,
          })
        }
      }
    }
    const cx = sx / res.popped.length
    const cy = sy / res.popped.length
    anims.popups.push({
      x: cx,
      y: cy - layout.R * 0.4,
      text:
        '+' +
        res.points +
        (res.dropped.length > 0
          ? ' AVALANCHE!'
          : res.streak > 1
            ? ` ×${Math.min(5, res.streak)}`
            : ''),
      color: res.dropped.length > 0 ? '#175937' : '#6b3f04',
      t0: impactT0,
      dur: 860,
    })
  }

  if (res.dropped.length > 0 && !reduced) {
    for (let i = 0; i < res.dropped.length; i++) {
      const item = res.dropped[i]
      const ctr = cellCenter(item.r, item.c, rowParity)
      const px = boardToPx(layout, ctr.x, ctr.y)
      anims.falling.push({
        x: px.x,
        y: px.y,
        vx: (Math.random() - 0.5) * 90,
        vy: -55 - Math.random() * 45,
        color: item.color,
        r: layout.R,
        t0: impactT0,
        dur: 760,
      })
    }
  }
}

export function triggerRescueAnimations(
  anims: DewdropAnimStore,
  layout: DewdropLayout,
  rowParity: number,
  res: RescueResult,
  now: number,
  reduced: boolean,
): void {
  anims.shotAnim = null
  if (res.rowsCleared.length === 0) return

  const minRow = Math.min(...res.rowsCleared)
  const maxRow = Math.max(...res.rowsCleared)
  if (!reduced) {
    anims.sunbeam = {
      y0: boardToPx(layout, 0, 1 + minRow * SQRT3 - 1).y,
      y1: boardToPx(layout, 0, 1 + maxRow * SQRT3 + 1).y,
      t0: now,
      dur: 560,
    }
    for (let i = 0; i < res.vaporized.length; i++) {
      const it = res.vaporized[i]
      const ctr = cellCenter(it.r, it.c, rowParity)
      const px = boardToPx(layout, ctr.x, ctr.y)
      anims.rings.push({
        x: px.x,
        y: px.y,
        color: '#fbe07b',
        t0: now,
        dur: 460,
        r0: Math.max(2, layout.R * 0.35),
        r1: Math.max(8, layout.R * 1.5),
      })
    }
    for (let i = 0; i < res.dropped.length; i++) {
      const it = res.dropped[i]
      const ctr = cellCenter(it.r, it.c, rowParity)
      const px = boardToPx(layout, ctr.x, ctr.y)
      anims.falling.push({
        x: px.x,
        y: px.y,
        vx: (Math.random() - 0.5) * 90,
        vy: -50,
        color: it.color,
        r: layout.R,
        t0: now,
        dur: 760,
      })
    }
  }
}

/* ==================== WAVE 14 SAFE GEOMETRY HELPERS ==================== */

function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const safeW = Math.max(0, w)
  const safeH = Math.max(0, h)
  if (safeW <= 0 || safeH <= 0) {
    c.beginPath()
    return
  }
  const rad = Math.max(0, Math.min(r, safeW / 2, safeH / 2))
  c.beginPath()
  c.moveTo(x + rad, y)
  c.arcTo(x + safeW, y, x + safeW, y + safeH, rad)
  c.arcTo(x + safeW, y + safeH, x, y + safeH, rad)
  c.arcTo(x, y + safeH, x, y, rad)
  c.arcTo(x, y, x + safeW, y, rad)
  c.closePath()
}

function drawEmblem(
  c: CanvasRenderingContext2D,
  glyph: DewdropGlyph,
  x: number,
  y: number,
  radius: number,
): void {
  const r = Math.max(3, radius)
  c.save()
  c.translate(x, y)
  c.fillStyle = '#fff'
  c.strokeStyle = '#fff'
  c.lineWidth = Math.max(1.3, r * 0.24)
  c.lineCap = 'round'
  c.lineJoin = 'round'

  if (glyph === 'sun') {
    c.beginPath()
    c.arc(0, 0, Math.max(0.5, r * 0.44), 0, TAU)
    c.fill()
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      c.beginPath()
      c.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62)
      c.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96)
      c.stroke()
    }
  } else if (glyph === 'leaf') {
    c.beginPath()
    c.moveTo(0, -r * 0.92)
    c.quadraticCurveTo(r * 0.85, -r * 0.14, 0, r * 0.92)
    c.quadraticCurveTo(-r * 0.85, -r * 0.14, 0, -r * 0.92)
    c.fill()
  } else if (glyph === 'flower') {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4
      c.beginPath()
      c.arc(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, Math.max(0.5, r * 0.36), 0, TAU)
      c.fill()
    }
  } else if (glyph === 'drop') {
    c.beginPath()
    c.moveTo(0, -r * 0.9)
    c.bezierCurveTo(r * 0.78, 0, r * 0.75, r * 0.88, 0, r * 0.88)
    c.bezierCurveTo(-r * 0.75, r * 0.88, -r * 0.78, 0, 0, -r * 0.9)
    c.fill()
  } else if (glyph === 'diamond') {
    c.beginPath()
    c.moveTo(0, -r * 0.9)
    c.lineTo(r * 0.78, 0)
    c.lineTo(0, r * 0.9)
    c.lineTo(-r * 0.78, 0)
    c.closePath()
    c.fill()
  } else if (glyph === 'moon') {
    c.beginPath()
    c.arc(r * 0.08, 0, Math.max(0.5, r * 0.72), 0.38 * Math.PI, 1.62 * Math.PI, false)
    c.arc(r * 0.44, 0, Math.max(0.5, r * 0.55), 1.48 * Math.PI, 0.52 * Math.PI, true)
    c.closePath()
    c.fill()
  } else {
    const pts: [number, number][] = [
      [0, -0.48],
      [-0.48, 0.38],
      [0.48, 0.38],
    ]
    for (let i = 0; i < pts.length; i++) {
      c.beginPath()
      c.arc(pts[i][0] * r, pts[i][1] * r, Math.max(0.5, r * 0.33), 0, TAU)
      c.fill()
    }
  }
  c.restore()
}

function drawDewdropOrb(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorIdx: number,
  alpha = 1,
): void {
  const r = Math.max(3, radius)
  const pal = DEWDROP_PALETTES[((colorIdx % DEWDROP_PALETTES.length) + DEWDROP_PALETTES.length) % DEWDROP_PALETTES.length]
  const a = Math.max(0, Math.min(1, alpha))
  c.save()
  if (a < 1) c.globalAlpha = a

  // Soft sunlit contact shadow
  c.fillStyle = 'rgba(20,38,22,0.16)'
  c.beginPath()
  c.arc(x + 1, y + 2, Math.max(0.5, r * 0.94), 0, TAU)
  c.fill()

  // Luminous botanical glass gradient
  const g = c.createRadialGradient(x - r * 0.32, y - r * 0.34, Math.max(0.5, r * 0.12), x, y, r)
  g.addColorStop(0, pal.hi)
  g.addColorStop(0.52, pal.hex)
  g.addColorStop(1, pal.deep)
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, Math.max(0.5, r * 0.94), 0, TAU)
  c.fill()

  // Lower translucent rim bounce
  c.strokeStyle = pal.rim
  c.globalAlpha = a * 0.45
  c.lineWidth = Math.max(1, r * 0.08)
  c.beginPath()
  c.arc(x, y, Math.max(0.5, r * 0.84), 0.2 * Math.PI, 0.8 * Math.PI)
  c.stroke()

  // Crisp dewdrop outline
  c.globalAlpha = a
  c.strokeStyle = 'rgba(255,255,250,0.58)'
  c.lineWidth = 1.1
  c.beginPath()
  c.arc(x, y, Math.max(0.5, r * 0.93), 0, TAU)
  c.stroke()

  // Distinct colorblind-safe white vector emblem
  drawEmblem(c, pal.glyph, x, y + r * 0.05, r * 0.44)

  // Specular highlight droplet
  c.fillStyle = 'rgba(255,255,255,0.72)'
  c.beginPath()
  c.ellipse(
    x - r * 0.34,
    y - r * 0.36,
    Math.max(0.8, r * 0.24),
    Math.max(0.5, r * 0.13),
    -0.65,
    0,
    TAU,
  )
  c.fill()
  c.restore()
}

/* ==================== MAIN CONSERVATORY RENDERER (WAVE 14 SAFE) ==================== */

export function drawDewdropStage(input: DrawDewdropStageInput): { readonly needsMore: boolean } {
  const { ctx: c, layout: L, dpr, now, state, runToken, aimAngle, aiming, aimCanceled, anims } =
    input
  const R = L.R
  const dot = (x: number, y: number, rad: number) => {
    c.beginPath()
    c.arc(x, y, Math.max(0.5, rad), 0, TAU)
  }

  c.save()
  c.scale(dpr, dpr)

  // 1. Warm greenhouse parchment backdrop & glass conservatory frame
  c.fillStyle = '#f8f7ee'
  c.fillRect(0, 0, L.stageW, L.stageH)

  roundRectPath(c, L.boardX - 4, L.boardY - 4, L.boardW + 8, L.boardBot - L.boardY + 8, 14)
  const bg = c.createLinearGradient(0, L.boardY, 0, L.boardBot)
  bg.addColorStop(0, '#eef4e7')
  bg.addColorStop(0.75, '#f5f5ea')
  bg.addColorStop(1, '#ebe9da')
  c.fillStyle = bg
  c.fill()
  c.strokeStyle = '#b9c6a8'
  c.lineWidth = 1.6
  c.stroke()

  // Top conservatory beam
  roundRectPath(c, L.boardX - 3, L.boardY - 3, L.boardW + 6, 6, 3)
  c.fillStyle = '#8fa47d'
  c.fill()

  // Subtle glass arch motif
  c.save()
  c.strokeStyle = 'rgba(130,156,118,0.16)'
  c.lineWidth = 1.2
  c.beginPath()
  c.arc(L.boardX + L.boardW / 2, L.dangerY, Math.max(1, L.boardW * 0.44), Math.PI, 0)
  c.stroke()
  c.restore()

  // 2. Danger Line at Row 12
  c.save()
  const near = isNearDanger(state.grid)
  c.strokeStyle = near ? 'rgba(201,56,82,0.72)' : 'rgba(182,135,44,0.48)'
  c.lineWidth = near ? 2 : 1.4
  c.setLineDash([6, 5])
  c.beginPath()
  c.moveTo(L.boardX + 4, L.dangerY)
  c.lineTo(L.boardX + L.boardW - 4, L.dangerY)
  c.stroke()
  c.setLineDash([])
  c.fillStyle = near ? '#b02d44' : '#7a6c49'
  c.font = '700 8.5px ui-sans-serif,system-ui,-apple-system,sans-serif'
  c.textAlign = 'right'
  c.textBaseline = 'bottom'
  c.fillText('DANGER LINE', L.boardX + L.boardW - 6, L.dangerY - 2)
  c.restore()

  let hideR = -1
  let hideC = -1
  if (anims.shotAnim) {
    if (Math.max(0, now - anims.shotAnim.t0) >= Math.max(1, anims.shotAnim.dur)) {
      anims.shotAnim = null
    } else {
      hideR = anims.shotAnim.hideRow
      hideC = anims.shotAnim.hideCol
    }
  }

  // 3. Draw Dewdrop Orbs on Offset Hex Grid
  for (let r = 0; r < MAX_ROWS; r++) {
    const row = state.grid[r]
    for (let col = 0; col < row.length; col++) {
      const v = row[col]
      if (v < 0 || (r === hideR && col === hideC)) continue
      const ctr = cellCenter(r, col, state.rowParity)
      const px = boardToPx(L, ctr.x, ctr.y)
      drawDewdropOrb(c, px.x, px.y, R, v, 1)
    }
  }

  // 4. Predictive Wall-Bounce Aim Line & Target Ghost Ring
  if (!state.won && !state.outOfSpace && !aimCanceled) {
    const aKey = `${runToken}:${state.shots}:${state.orbsLeft}:${state.rowParity}:${aimAngle.toFixed(4)}`
    if (!anims.aimCache || anims.aimCache.key !== aKey) {
      anims.aimCache = { key: aKey, trace: traceShotPath(state, aimAngle) }
    }
    const preview = anims.aimCache.trace
    if (preview && preview.path.length >= 2) {
      const pal =
        DEWDROP_PALETTES[
          ((state.currentColor % DEWDROP_PALETTES.length) + DEWDROP_PALETTES.length) %
            DEWDROP_PALETTES.length
        ]
      c.save()
      c.strokeStyle = pal.hex
      c.globalAlpha = aiming ? 0.84 : 0.48
      c.lineWidth = aiming ? 2.6 : 2.0
      c.lineCap = 'round'
      c.setLineDash([4, 6])
      c.beginPath()
      const p0 = boardToPx(L, preview.path[0].x, preview.path[0].y)
      c.moveTo(p0.x, p0.y)
      for (let i = 1; i < preview.path.length; i++) {
        const pi = boardToPx(L, preview.path[i].x, preview.path[i].y)
        c.lineTo(pi.x, pi.y)
      }
      c.stroke()
      c.setLineDash([])
      const lastPt = preview.path[preview.path.length - 1]
      const endPx = boardToPx(L, lastPt.x, lastPt.y)
      c.globalAlpha = aiming ? 0.86 : 0.44
      c.fillStyle = pal.hi
      dot(endPx.x, endPx.y, R * 0.28)
      c.fill()
      c.strokeStyle = pal.hex
      c.lineWidth = 2
      dot(endPx.x, endPx.y, R * 0.86)
      c.stroke()
      c.restore()
    }
  }

  // 5. Launcher Pedestal, Aim Pointer, Current Orb, Next Orb & Foul-Miss Pips
  c.save()
  c.fillStyle = '#dde5cf'
  c.strokeStyle = '#9db08c'
  c.lineWidth = 1.5
  dot(L.shooterX, L.shooterY, R * 1.44)
  c.fill()
  c.stroke()

  c.fillStyle = '#2d5c3f'
  dot(
    L.shooterX + Math.cos(aimAngle) * R * 1.58,
    L.shooterY + Math.sin(aimAngle) * R * 1.58,
    R * 0.24,
  )
  c.fill()
  if (!state.won && state.currentColor >= 0) {
    drawDewdropOrb(c, L.shooterX, L.shooterY, R * 1.0, state.currentColor, 1)
  }

  // Clickable NEXT orb dock
  c.fillStyle = '#e7ecdc'
  c.strokeStyle = '#aebfa0'
  c.lineWidth = 1.25
  dot(L.nextX, L.nextY, L.nextR * 1.22)
  c.fill()
  c.stroke()
  if (!state.won && state.nextColor >= 0) {
    drawDewdropOrb(c, L.nextX, L.nextY, L.nextR, state.nextColor, 1)
  }
  c.fillStyle = '#4a5a45'
  c.font = '700 8.5px ui-sans-serif,system-ui,-apple-system,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'top'
  c.fillText('NEXT ⇄', L.nextX, L.nextY + L.nextR * 1.26)

  // Drop-row Foul Pips
  const remPips = Math.max(0, state.foulLimit - state.foulCount)
  const pipSp = Math.max(8.5, Math.min(12.5, R * 0.62))
  const pipR = Math.max(3, Math.min(4.4, R * 0.22))
  for (let i = 0; i < state.foulLimit; i++) {
    const filled = i < remPips
    dot(L.pipsX + i * pipSp, L.pipsY, pipR)
    c.fillStyle = filled ? (remPips === 1 ? '#c93852' : '#267d4f') : '#d5dbc7'
    c.fill()
    c.strokeStyle = filled ? '#16452b' : '#aeb99e'
    c.lineWidth = 1
    c.stroke()
  }
  c.fillStyle = remPips === 1 ? '#b02d44' : '#4a5a45'
  c.textAlign = 'left'
  c.fillText(remPips === 1 ? 'DROP NEXT!' : 'DROP PIPS', L.pipsX - pipR, L.pipsY + pipR + 4)
  c.restore()

  // 6. Sunbeam Clear Golden Sweep
  if (anims.sunbeam) {
    const dt = Math.max(0, now - anims.sunbeam.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, anims.sunbeam.dur)))
    if (p >= 1) {
      anims.sunbeam = null
    } else {
      c.save()
      c.globalAlpha = Math.max(0, (1 - p) * 0.54)
      const sg = c.createLinearGradient(L.boardX, anims.sunbeam.y0, L.boardX + L.boardW, anims.sunbeam.y1)
      sg.addColorStop(0, '#fff3b8')
      sg.addColorStop(0.5, '#f6c244')
      sg.addColorStop(1, '#fff3b8')
      c.fillStyle = sg
      c.fillRect(
        L.boardX,
        anims.sunbeam.y0,
        Math.max(0, L.boardW),
        Math.max(4, anims.sunbeam.y1 - anims.sunbeam.y0),
      )
      c.restore()
    }
  }

  // 7. In-flight Shot Orb
  if (anims.shotAnim) {
    const sa = anims.shotAnim
    const dt = Math.max(0, now - sa.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, sa.dur)))
    let dist = p * sa.totalLen
    let sx = sa.path[sa.path.length - 1].x
    let sy = sa.path[sa.path.length - 1].y
    for (let i = 0; i < sa.segLens.length; i++) {
      const sl = sa.segLens[i]
      if (dist <= sl || i === sa.segLens.length - 1) {
        const f = sl > 0 ? Math.min(1, Math.max(0, dist / sl)) : 1
        sx = sa.path[i].x + (sa.path[i + 1].x - sa.path[i].x) * f
        sy = sa.path[i].y + (sa.path[i + 1].y - sa.path[i].y) * f
        break
      }
      dist -= sl
    }
    drawDewdropOrb(c, sx, sy, R, sa.color, 1)
  }

  // 8. Gravity Avalanche Falling Orbs
  for (let i = anims.falling.length - 1; i >= 0; i--) {
    const fl = anims.falling[i]
    if (now < fl.t0) {
      drawDewdropOrb(c, fl.x, fl.y, fl.r, fl.color, 1)
      continue
    }
    const dt = Math.max(0, now - fl.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, fl.dur)))
    if (p >= 1) {
      anims.falling.splice(i, 1)
      continue
    }
    const sec = dt / 1000
    drawDewdropOrb(
      c,
      fl.x + fl.vx * sec,
      fl.y + fl.vy * sec + 860 * sec * sec,
      Math.max(3, fl.r * (1 - p * 0.2)),
      fl.color,
      Math.max(0, 1 - p * 0.85),
    )
  }

  // 9. Expanding Dewdrop Pop Rings
  for (let i = anims.rings.length - 1; i >= 0; i--) {
    const rg = anims.rings[i]
    if (now < rg.t0) continue
    const dt = Math.max(0, now - rg.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, rg.dur)))
    if (p >= 1) {
      anims.rings.splice(i, 1)
      continue
    }
    c.save()
    c.globalAlpha = Math.max(0, 1 - p) * 0.78
    c.strokeStyle = rg.color
    c.lineWidth = Math.max(1, 3.2 * (1 - p))
    dot(rg.x, rg.y, Math.max(0.5, rg.r0 + (rg.r1 - rg.r0) * p))
    c.stroke()
    c.restore()
  }

  // 10. Dewdrop Sparkle Particles
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    if (now < pt.t0) continue
    const dt = Math.max(0, now - pt.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, pt.dur)))
    if (p >= 1) {
      anims.particles.splice(i, 1)
      continue
    }
    const sec = dt / 1000
    c.save()
    c.globalAlpha = Math.max(0, 1 - p)
    c.fillStyle = pt.color
    dot(pt.x + pt.vx * sec, pt.y + pt.vy * sec + 220 * sec * sec, Math.max(0.5, pt.r * (1 - p * 0.5)))
    c.fill()
    c.restore()
  }

  // 11. Floating Combo / Avalanche Score Popups
  for (let i = anims.popups.length - 1; i >= 0; i--) {
    const pop = anims.popups[i]
    if (now < pop.t0) continue
    const dt = Math.max(0, now - pop.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, pop.dur)))
    if (p >= 1) {
      anims.popups.splice(i, 1)
      continue
    }
    c.save()
    c.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8))
    c.font = '800 13px ui-sans-serif,system-ui,-apple-system,sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const py = pop.y - p * 30
    c.lineWidth = 3.2
    c.strokeStyle = 'rgba(255,254,248,0.92)'
    c.strokeText(pop.text, pop.x, py)
    c.fillStyle = pop.color
    c.fillText(pop.text, pop.x, py)
    c.restore()
  }

  c.restore()

  const needsMore =
    anims.shotAnim !== null ||
    anims.sunbeam !== null ||
    anims.falling.length > 0 ||
    anims.rings.length > 0 ||
    anims.particles.length > 0 ||
    anims.popups.length > 0

  return { needsMore }
}
