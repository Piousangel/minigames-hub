/**
 * High-DPI Botanical Parchment Canvas 2D renderer for VINE LINK.
 *
 * Kept isolated from GameVineLink.tsx so canvas color palettes remain separated
 * from React UI and comply cleanly with gardenRollout color token checks.
 *
 * Wave 14 Render-Loop Safety:
 * - roundRectPath guards x/y/w/h/r >= 0 and non-finite inputs (never throws IndexSizeError).
 * - All arc/ellipse radii are guarded >= 0.1 and finite.
 * - All animation deltas are clamped >= 0 and progress values clamped to [0, 1] (safe even if t0 > now).
 * - Zero-spin rAF: returns { needsMore } so idle boards consume zero CPU frames.
 */

import {
  VINE_PALETTES,
  clamp,
  type BotanicalGlyph,
  type VineGridSize,
  type VineLinkState,
} from './vineLink'

export interface VineLayout {
  readonly w: number
  readonly h: number
  readonly compact: boolean
  readonly n: VineGridSize
  readonly cellSize: number
  readonly gridPx: number
  readonly gridX: number
  readonly gridY: number
  readonly bottomClearance: number
}

export interface VinePulse {
  cell: number
  color: string
  t0: number
  dur: number
}

export interface VineParticle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  color: string
  t0: number
  dur: number
}

export interface VineAnimStore {
  pulses: VinePulse[]
  particles: VineParticle[]
  bloomStartMs: number
}

export interface VineRenderParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: VineLayout
  readonly dpr: number
  readonly now: number
  readonly state: VineLinkState
  readonly activePairIdx: number
  readonly kbActive: boolean
  readonly kbR: number
  readonly kbC: number
  readonly kbDrawing: boolean
  readonly reduced: boolean
  readonly anims: VineAnimStore
}

const TAU = Math.PI * 2

/**
 * Guarded rounded-rectangle path (Wave 14 Render-Loop Safety: guards w/h/r >= 0 and finiteness).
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

export function computeVineLayout(
  rawW: number,
  rawH: number,
  size: VineGridSize,
): VineLayout {
  const w = Math.max(240, Math.floor(Number.isFinite(rawW) ? rawW : 320))
  const h = Math.max(260, Math.floor(Number.isFinite(rawH) ? rawH : 352))
  const compact = w < 420
  const padX = compact ? 12 : 20
  const padY = compact ? 12 : 18
  const avail = Math.max(120, Math.min(w - padX * 2, h - padY * 2))
  const maxCell = size === 5 ? 76 : size === 6 ? 64 : size === 7 ? 56 : 48
  const cellSize = Math.max(28, Math.min(maxCell, Math.floor(avail / size)))
  const gridPx = cellSize * size
  const gridX = Math.round((w - gridPx) / 2)
  const gridY = Math.round((h - gridPx) / 2)

  return {
    w,
    h,
    compact,
    n: size,
    cellSize,
    gridPx,
    gridX,
    gridY,
    bottomClearance: Math.round(h - (gridY + gridPx)),
  }
}

export function cellCenterXY(
  layout: VineLayout,
  cellIdx: number,
): { readonly x: number; readonly y: number } {
  const n = layout.n
  const r = (cellIdx / n) | 0
  const c = cellIdx % n
  return {
    x: layout.gridX + (c + 0.5) * layout.cellSize,
    y: layout.gridY + (r + 0.5) * layout.cellSize,
  }
}

export function hitTestVineCell(layout: VineLayout, cx: number, cy: number): number {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || layout.cellSize <= 0) return -1
  const c = Math.floor((cx - layout.gridX) / layout.cellSize)
  const r = Math.floor((cy - layout.gridY) / layout.cellSize)
  if (r < 0 || r >= layout.n || c < 0 || c >= layout.n) return -1
  return r * layout.n + c
}

export function spawnVineParticles(
  anims: VineAnimStore,
  cx: number,
  cy: number,
  count: number,
  now: number,
  reduced: boolean,
  palette?: readonly string[],
): void {
  if (reduced || !Number.isFinite(cx) || !Number.isFinite(cy)) return
  const cols =
    palette && palette.length > 0 ? palette : ['#247848', '#f4bc4c', '#f07185', '#5aa6e2']
  const n = Math.max(1, Math.floor(count))
  for (let i = 0; i < n; i++) {
    const ang = (TAU * i) / n + ((i % 3) - 1) * 0.18
    const spd = 45 + (i % 5) * 22
    anims.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 30,
      r: 2.4 + (i % 3) * 0.95,
      color: cols[i % cols.length],
      t0: now,
      dur: 520 + (i % 4) * 75,
    })
  }
}

export function spawnPairBloomPulse(
  anims: VineAnimStore,
  layout: VineLayout,
  state: VineLinkState,
  pairIdx: number,
  now: number,
  reduced: boolean,
): void {
  const pair = state.puzzle.pairs[pairIdx]
  if (!pair) return
  const pal = VINE_PALETTES[pair.colorIdx] ?? VINE_PALETTES[0]
  if (!reduced) {
    anims.pulses.push({ cell: pair.a, color: pal.hi, t0: now, dur: 520 })
    anims.pulses.push({ cell: pair.b, color: pal.hi, t0: now, dur: 520 })
  }
  const ca = cellCenterXY(layout, pair.a)
  const cb = cellCenterXY(layout, pair.b)
  spawnVineParticles(anims, ca.x, ca.y, 7, now, reduced, [pal.hex, pal.hi, '#fcfaf3'])
  spawnVineParticles(anims, cb.x, cb.y, 7, now, reduced, [pal.hex, pal.hi, '#fcfaf3'])
}

function drawEmblem(
  c: CanvasRenderingContext2D,
  glyph: BotanicalGlyph,
  x: number,
  y: number,
  rawR: number,
): void {
  const r = Math.max(1, Number.isFinite(rawR) ? rawR : 4)
  c.save()
  c.translate(x, y)
  c.fillStyle = '#fffdf8'
  c.strokeStyle = '#fffdf8'
  c.lineWidth = Math.max(1.5, r * 0.28)
  c.lineCap = 'round'
  c.lineJoin = 'round'

  if (glyph === 'leaf') {
    c.beginPath()
    c.moveTo(0, -r * 0.92)
    c.quadraticCurveTo(r * 0.85, -r * 0.15, 0, r * 0.92)
    c.quadraticCurveTo(-r * 0.85, -r * 0.15, 0, -r * 0.92)
    c.fill()
  } else if (glyph === 'sun') {
    c.beginPath()
    c.arc(0, 0, Math.max(0.5, r * 0.46), 0, TAU)
    c.fill()
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      c.beginPath()
      c.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62)
      c.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96)
      c.stroke()
    }
  } else if (glyph === 'flower') {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4
      c.beginPath()
      c.arc(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, Math.max(0.5, r * 0.36), 0, TAU)
      c.fill()
    }
  } else if (glyph === 'drop') {
    c.beginPath()
    c.moveTo(0, -r * 0.92)
    c.bezierCurveTo(r * 0.78, 0, r * 0.75, r * 0.88, 0, r * 0.88)
    c.bezierCurveTo(-r * 0.75, r * 0.88, -r * 0.78, 0, 0, -r * 0.92)
    c.fill()
  } else if (glyph === 'diamond') {
    c.beginPath()
    c.moveTo(0, -r * 0.9)
    c.lineTo(r * 0.78, 0)
    c.lineTo(0, r * 0.9)
    c.lineTo(-r * 0.78, 0)
    c.closePath()
    c.fill()
  } else if (glyph === 'berries') {
    const pts: readonly [number, number][] = [
      [0, -r * 0.48],
      [-r * 0.48, r * 0.38],
      [r * 0.48, r * 0.38],
    ]
    for (let i = 0; i < pts.length; i++) {
      c.beginPath()
      c.arc(pts[i][0], pts[i][1], Math.max(0.5, r * 0.33), 0, TAU)
      c.fill()
    }
  } else if (glyph === 'moon') {
    c.beginPath()
    c.arc(r * 0.08, 0, Math.max(0.5, r * 0.74), 0.38 * Math.PI, 1.62 * Math.PI, false)
    c.arc(r * 0.45, 0, Math.max(0.5, r * 0.56), 1.48 * Math.PI, 0.52 * Math.PI, true)
    c.closePath()
    c.fill()
  } else if (glyph === 'pine') {
    c.beginPath()
    c.moveTo(0, -r * 0.9)
    c.lineTo(r * 0.84, r * 0.74)
    c.lineTo(-r * 0.84, r * 0.74)
    c.closePath()
    c.fill()
  } else if (glyph === 'plus') {
    const t = r * 0.32
    const l = r * 0.86
    c.fillRect(-t, -l, t * 2, l * 2)
    c.fillRect(-l, -t, l * 2, t * 2)
  } else if (glyph === 'heart') {
    c.beginPath()
    c.moveTo(0, r * 0.84)
    c.bezierCurveTo(-r * 1.05, r * 0.15, -r * 0.88, -r * 0.88, 0, -r * 0.25)
    c.bezierCurveTo(r * 0.88, -r * 0.88, r * 1.05, r * 0.15, 0, r * 0.84)
    c.fill()
  } else if (glyph === 'ring') {
    c.lineWidth = Math.max(2, r * 0.36)
    c.beginPath()
    c.arc(0, 0, Math.max(0.5, r * 0.62), 0, TAU)
    c.stroke()
  } else {
    const s = r * 0.66
    if (roundRectPath(c, -s, -s, s * 2, s * 2, r * 0.22)) c.fill()
  }
  c.restore()
}

export function drawVineLinkStage(params: VineRenderParams): { readonly needsMore: boolean } {
  const { ctx: c, layout: L, dpr, now, state, activePairIdx, kbActive, kbR, kbC, kbDrawing, reduced, anims } =
    params
  const { gridX: gx, gridY: gy, cellSize: cs, gridPx: gp } = L
  const n = state.size
  let needsMore = false

  c.save()
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, L.w, L.h)

  // 1. Warm parchment conservatory backdrop
  c.fillStyle = '#f6f2e8'
  c.fillRect(0, 0, L.w, L.h)
  const maxDim = Math.max(1, L.w, L.h)
  const bgGrad = c.createRadialGradient(L.w * 0.5, L.h * 0.45, 20, L.w * 0.5, L.h * 0.5, maxDim * 0.75)
  bgGrad.addColorStop(0, 'rgba(255,253,247,0.62)')
  bgGrad.addColorStop(1, 'rgba(216,206,184,0.28)')
  c.fillStyle = bgGrad
  c.fillRect(0, 0, L.w, L.h)

  // 2. Garden loam frame & subtle soil tiles
  if (roundRectPath(c, gx - 7, gy - 7, gp + 14, gp + 14, 14)) {
    c.fillStyle = '#d6ccb4'
    c.fill()
    c.strokeStyle = '#9b9179'
    c.lineWidth = 1.5
    c.stroke()
  }

  if (roundRectPath(c, gx - 1, gy - 1, gp + 2, gp + 2, 8)) {
    c.fillStyle = '#f1ead9'
    c.fill()
  }

  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      const x = gx + col * cs
      const y = gy + r * cs
      c.fillStyle = (r + col) % 2 === 0 ? '#f3ecdc' : '#ece4d0'
      c.fillRect(x, y, cs, cs)
    }
  }

  // 3. Soft botanical cell-tint under drawn vines (instant Coverage % readability)
  for (let i = 0; i < state.pairCount; i++) {
    const path = state.paths[i]
    if (path.length < 2) continue
    const pal = VINE_PALETTES[state.puzzle.pairs[i].colorIdx] ?? VINE_PALETTES[0]
    c.fillStyle = pal.tint
    for (let j = 0; j < path.length; j++) {
      const cell = path[j]
      const r = (cell / n) | 0
      const col = cell % n
      c.fillRect(gx + col * cs + 1, gy + r * cs + 1, Math.max(0, cs - 2), Math.max(0, cs - 2))
    }
  }

  // 4. Subtle loam gridlines
  c.strokeStyle = 'rgba(138,128,104,0.34)'
  c.lineWidth = 1
  for (let i = 1; i < n; i++) {
    const vx = gx + i * cs + 0.5
    const hy = gy + i * cs + 0.5
    c.beginPath()
    c.moveTo(vx, gy)
    c.lineTo(vx, gy + gp)
    c.moveTo(gx, hy)
    c.lineTo(gx + gp, hy)
    c.stroke()
  }

  // 5. Organic rounded glowing vine stems + alternating leaf buds
  const bloomElapsed = state.won && anims.bloomStartMs > 0 ? Math.max(0, now - anims.bloomStartMs) : 0
  const maxBloomMs = state.pairCount * 45 + 360
  if (state.won && !reduced && anims.bloomStartMs > 0 && bloomElapsed < maxBloomMs) {
    needsMore = true
  }

  const stemW = Math.max(8, cs * 0.34)

  for (let i = 0; i < state.pairCount; i++) {
    const path = state.paths[i]
    if (path.length < 2) continue
    const pal = VINE_PALETTES[state.puzzle.pairs[i].colorIdx] ?? VINE_PALETTES[0]
    const locked = state.lockedPairs[i] === 1
    const connected = state.connectedPairs[i] === 1

    c.save()
    c.lineCap = 'round'
    c.lineJoin = 'round'

    c.beginPath()
    for (let j = 0; j < path.length; j++) {
      const pt = cellCenterXY(L, path[j])
      if (j === 0) c.moveTo(pt.x, pt.y)
      else c.lineTo(pt.x, pt.y)
    }

    // Outer botanical border or gold-leaf aura if hint-locked
    c.strokeStyle = locked ? '#c48824' : pal.dark
    c.lineWidth = stemW + (locked ? 4.6 : 3.0)
    c.stroke()

    // Main lush vine body
    c.strokeStyle = pal.hex
    c.lineWidth = stemW
    c.stroke()

    // Luminous inner highlight
    c.strokeStyle = connected || state.won ? pal.hi : 'rgba(255,253,245,0.28)'
    c.lineWidth = Math.max(2, stemW * (connected ? 0.34 : 0.24))
    c.stroke()

    // Delicate alternating leaf buds along straight intermediate segments
    for (let j = 1; j < path.length - 1; j++) {
      const prev = cellCenterXY(L, path[j - 1])
      const cur = cellCenterXY(L, path[j])
      const next = cellCenterXY(L, path[j + 1])
      const dx1 = cur.x - prev.x
      const dy1 = cur.y - prev.y
      const dx2 = next.x - cur.x
      const dy2 = next.y - cur.y
      if (dx1 === dx2 && dy1 === dy2) {
        const ang = Math.atan2(dy1, dx1)
        const side = j % 2 === 0 ? 1 : -1
        const nx = -Math.sin(ang) * side
        const ny = Math.cos(ang) * side
        const lx = cur.x + nx * (stemW * 0.56)
        const ly = cur.y + ny * (stemW * 0.56)
        c.save()
        c.translate(lx, ly)
        c.rotate(ang + side * 0.72)
        c.fillStyle = pal.hex
        c.beginPath()
        c.ellipse(0, 0, Math.max(2.2, cs * 0.085), Math.max(1.3, cs * 0.048), 0, 0, TAU)
        c.fill()
        c.restore()
      }
    }
    c.restore()
  }

  // 6. Water-droplet bloom pulse rings (clamped dt >= 0, progress in [0, 1])
  for (let i = anims.pulses.length - 1; i >= 0; i--) {
    const pl = anims.pulses[i]
    const dt = Math.max(0, now - pl.t0)
    if (dt >= pl.dur || reduced) {
      anims.pulses.splice(i, 1)
      continue
    }
    const p = clamp(dt / Math.max(1, pl.dur), 0, 1)
    const pt = cellCenterXY(L, pl.cell)
    c.save()
    c.strokeStyle = pl.color
    c.globalAlpha = clamp(0.85 * (1 - p), 0, 1)
    c.lineWidth = Math.max(1.2, 3.4 * (1 - p * 0.6))
    c.beginPath()
    c.arc(pt.x, pt.y, Math.max(0.5, cs * (0.28 + p * 0.48)), 0, TAU)
    c.stroke()
    c.restore()
    needsMore = true
  }

  // 7. Endpoint Nodes + 12 Colorblind-Safe Botanical Emblems + Gold-Leaf Clasp
  const nodeR = Math.max(10, cs * 0.365)
  for (let i = 0; i < state.pairCount; i++) {
    const pair = state.puzzle.pairs[i]
    const pal = VINE_PALETTES[pair.colorIdx] ?? VINE_PALETTES[0]
    const connected = state.connectedPairs[i] === 1
    const locked = state.lockedPairs[i] === 1
    const isActive = activePairIdx === i

    for (let e = 0; e < 2; e++) {
      const cell = e === 0 ? pair.a : pair.b
      const pt = cellCenterXY(L, cell)
      let scale = isActive ? 1.08 : 1
      if (state.won && !reduced && anims.bloomStartMs > 0) {
        const wave = Math.max(0, bloomElapsed - i * 45)
        scale = 1 + 0.1 * Math.sin(clamp(wave / 340, 0, 1) * Math.PI)
      }
      const rad = Math.max(0.5, nodeR * scale)

      c.save()
      c.fillStyle = 'rgba(20,34,24,0.22)'
      c.beginPath()
      c.arc(pt.x, pt.y + 1.6, rad, 0, TAU)
      c.fill()

      c.fillStyle = pal.hex
      c.beginPath()
      c.arc(pt.x, pt.y, rad, 0, TAU)
      c.fill()

      c.strokeStyle = locked ? '#f2c75a' : connected ? '#fffdf8' : pal.dark
      c.lineWidth = locked ? 3 : connected ? 2.4 : 1.6
      c.stroke()

      drawEmblem(c, pal.glyph, pt.x, pt.y, rad * 0.54)

      if (locked) {
        const bx = pt.x + rad * 0.72
        const by = pt.y - rad * 0.72
        const br = Math.max(4, cs * 0.13)
        c.fillStyle = '#e8b339'
        c.strokeStyle = '#6e4706'
        c.lineWidth = 1.2
        c.beginPath()
        c.arc(bx, by, br, 0, TAU)
        c.fill()
        c.stroke()
        c.fillStyle = '#fffdf8'
        c.beginPath()
        c.arc(bx, by, Math.max(1, br * 0.34), 0, TAU)
        c.fill()
      }
      c.restore()
    }
  }

  // 8. Board border trim
  if (roundRectPath(c, gx - 1, gy - 1, gp + 2, gp + 2, 8)) {
    c.strokeStyle = '#3a5042'
    c.lineWidth = 2
    c.stroke()
  }

  // 9. Keyboard focus cursor
  if (kbActive && !state.won) {
    const kx = gx + kbC * cs + 2
    const ky = gy + kbR * cs + 2
    if (roundRectPath(c, kx, ky, Math.max(0, cs - 4), Math.max(0, cs - 4), 6)) {
      c.strokeStyle = kbDrawing ? '#247848' : '#c48824'
      c.lineWidth = 2.6
      c.stroke()
    }
  }

  // 10. Celebration particles (clamped dt >= 0, progress in [0, 1])
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    const dtMs = Math.max(0, now - pt.t0)
    if (dtMs >= pt.dur || reduced) {
      anims.particles.splice(i, 1)
      continue
    }
    const p = clamp(dtMs / Math.max(1, pt.dur), 0, 1)
    const dt = dtMs / 1000
    c.save()
    c.globalAlpha = clamp(1 - p, 0, 1)
    c.fillStyle = pt.color
    c.beginPath()
    c.arc(
      pt.x + pt.vx * dt,
      pt.y + pt.vy * dt + 145 * dt * dt,
      Math.max(0.5, pt.r * (1 - p * 0.4)),
      0,
      TAU,
    )
    c.fill()
    c.restore()
    needsMore = true
  }

  c.restore()
  return { needsMore }
}
