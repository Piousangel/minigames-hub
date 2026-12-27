/**
 * Meadow 2048 — High-DPI Botanical Canvas 2D Renderer.
 *
 * - 13 distinct colorblind-safe vector silhouettes (Seed -> Eternal Canopy)
 *   cached into offscreen DPR-matched tile sprites.
 * - Rounded Mossy Stone renderer for Canopy/Master/Daily 5×5 boards.
 * - Strictly gates ALL animations, particles, score popups, shake, and
 *   hint pulsing behind `!reduced`, returning `false` whenever idle so
 *   `rafCountDuringIdle === 0`.
 */

import {
  LADDER,
  MEADOW_2048_PALETTE,
  tierOf,
  type HintResult,
  type Meadow2048State,
  type MoveDir,
  type TileSlideAnim,
} from './meadow2048'

const TAU = Math.PI * 2
const HALF_PI = Math.PI / 2

export interface Meadow2048Layout {
  readonly w: number
  readonly h: number
  readonly n: number
  readonly ox: number
  readonly oy: number
  readonly sz: number
  readonly gap: number
  readonly cell: number
}

export interface SlideAnimPacket {
  readonly t0: number
  readonly dur: number
  readonly moves: readonly TileSlideAnim[]
  readonly merged: readonly number[]
  readonly spawn: number
}

export interface ShakePacket {
  readonly d: MoveDir
  readonly t0: number
}

export interface PetalParticle {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly r: number
  readonly rot: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface ScorePopup {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly t0: number
  readonly dur: number
}

export interface Meadow2048AnimStore {
  slide: SlideAnimPacket | null
  shake: ShakePacket | null
  particles: PetalParticle[]
  popups: ScorePopup[]
  sprites: Map<number, HTMLCanvasElement>
  spriteKey: string
}

export interface DrawMeadow2048Params {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: Meadow2048Layout
  readonly dpr: number
  readonly now: number
  readonly state: Meadow2048State
  readonly hint: HintResult | null
  readonly hintUntil: number
  readonly reduced: boolean
  readonly anims: Meadow2048AnimStore
}

export function createMeadow2048AnimStore(): Meadow2048AnimStore {
  return {
    slide: null,
    shake: null,
    particles: [],
    popups: [],
    sprites: new Map(),
    spriteKey: '',
  }
}

export function computeMeadow2048Layout(w: number, h: number, n: number): Meadow2048Layout {
  const safeW = Math.max(200, Math.floor(w))
  const safeH = Math.max(200, Math.floor(h))
  const pad = Math.min(safeW, safeH) < 340 ? 6 : 10
  const sz = Math.max(180, Math.min(safeW, safeH) - pad * 2)
  const gap = Math.max(4, sz * (n > 4 ? 0.022 : 0.028))
  const cell = Math.max(10, (sz - gap * (n + 1)) / n)
  const ox = (safeW - sz) / 2
  const oy = (safeH - sz) / 2
  return { w: safeW, h: safeH, n, ox, oy, sz, gap, cell }
}

export function cellXY(layout: Meadow2048Layout, idx: number): { x: number; y: number } {
  return {
    x: layout.ox + layout.gap + (idx % layout.n) * (layout.cell + layout.gap),
    y: layout.oy + layout.gap + ((idx / layout.n) | 0) * (layout.cell + layout.gap),
  }
}

export function swipeDirection(dx: number, dy: number, cellSize: number): MoveDir | -1 {
  const threshold = Math.max(16, (cellSize || 60) * 0.22)
  if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return -1
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3
  return dy > 0 ? 2 : 0
}

export function spawnMeadowParticles(
  anims: Meadow2048AnimStore,
  x: number,
  y: number,
  count: number,
  colors: readonly string[],
  now: number,
  reduced: boolean,
): void {
  if (reduced) return
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / count + (Math.random() - 0.5) * 0.5
    const sp = 40 + Math.random() * 90
    anims.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 30,
      r: 2.4 + Math.random() * 2.6,
      rot: Math.random() * TAU,
      color: colors[i % colors.length],
      t0: now,
      dur: 480 + Math.random() * 260,
    })
  }
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v))
}

function roundRectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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

function fillDot(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath()
  c.arc(x, y, Math.max(0.5, r), 0, TAU)
  c.fill()
}

function fillEllipse(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  angle = 0,
): void {
  c.beginPath()
  c.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), angle, 0, TAU)
  c.fill()
}

function fillLeaf(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  w: number,
  angle: number,
): void {
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const mx = x + dx * len * 0.5
  const my = y + dy * len * 0.5
  const px = -dy * w
  const py = dx * w
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(mx + px, my + py, x + dx * len, y + dy * len)
  c.quadraticCurveTo(mx - px, my - py, x, y)
  c.fill()
}

function strokeStem(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.stroke()
}

/** 13 distinct colorblind-safe botanical silhouettes (shape-coded, never color-only). */
function drawBotanicalIcon(
  c: CanvasRenderingContext2D,
  tierIdx: number,
  x: number,
  y: number,
  s: number,
  col: string,
  ink: string,
): void {
  c.save()
  c.fillStyle = col
  c.strokeStyle = col
  c.lineCap = 'round'
  c.lineWidth = Math.max(1, s * 0.16)

  if (tierIdx === 0) {
    // Seed
    fillEllipse(c, x, y + s * 0.05, s * 0.42, s * 0.62, 0.45)
    c.fillStyle = ink
    c.globalAlpha = 0.35
    fillEllipse(c, x + s * 0.1, y - s * 0.12, s * 0.1, s * 0.3, 0.45)
  } else if (tierIdx === 1) {
    // Sprout
    strokeStem(c, x, y + s * 0.8, x, y - s * 0.05)
    fillLeaf(c, x, y, s * 0.75, s * 0.26, -2.5)
    fillLeaf(c, x, y - s * 0.1, s * 0.8, s * 0.28, -0.6)
  } else if (tierIdx === 2) {
    // Clover
    strokeStem(c, x, y + s * 0.85, x + s * 0.1, y + s * 0.1)
    for (let i = 0; i < 3; i++) {
      const a = -HALF_PI + (TAU * i) / 3
      fillDot(c, x + Math.cos(a) * s * 0.36, y - s * 0.1 + Math.sin(a) * s * 0.36, s * 0.32)
    }
  } else if (tierIdx === 3) {
    // Fern
    strokeStem(c, x, y + s * 0.85, x, y - s * 0.85)
    for (let j = 0; j < 4; j++) {
      const yy = y + s * (0.5 - j * 0.36)
      const len = s * (0.66 - j * 0.1)
      fillLeaf(c, x, yy, len, s * 0.13, -2.6)
      fillLeaf(c, x, yy, len, s * 0.13, -0.54)
    }
  } else if (tierIdx === 4) {
    // Daisy
    for (let i = 0; i < 12; i++) fillLeaf(c, x, y, s * 0.88, s * 0.14, (TAU * i) / 12)
    c.fillStyle = ink
    fillDot(c, x, y, s * 0.24)
  } else if (tierIdx === 5) {
    // Tulip
    strokeStem(c, x, y + s * 0.9, x, y + s * 0.2)
    c.beginPath()
    c.moveTo(x - s * 0.5, y - s * 0.55)
    c.lineTo(x - s * 0.22, y - s * 0.22)
    c.lineTo(x, y - s * 0.62)
    c.lineTo(x + s * 0.22, y - s * 0.22)
    c.lineTo(x + s * 0.5, y - s * 0.55)
    c.quadraticCurveTo(x + s * 0.58, y + s * 0.38, x, y + s * 0.38)
    c.quadraticCurveTo(x - s * 0.58, y + s * 0.38, x - s * 0.5, y - s * 0.55)
    c.fill()
  } else if (tierIdx === 6) {
    // Poppy
    for (let i = 0; i < 4; i++) {
      const a = HALF_PI / 2 + HALF_PI * i
      fillDot(c, x + Math.cos(a) * s * 0.32, y + Math.sin(a) * s * 0.32, s * 0.4)
    }
    c.fillStyle = ink
    fillDot(c, x, y, s * 0.2)
  } else if (tierIdx === 7) {
    // Iris
    fillEllipse(c, x, y - s * 0.35, s * 0.2, s * 0.46)
    fillEllipse(c, x - s * 0.4, y + s * 0.1, s * 0.2, s * 0.46, -1)
    fillEllipse(c, x + s * 0.4, y + s * 0.1, s * 0.2, s * 0.46, 1)
    c.fillRect(x - s * 0.45, y + s * 0.5, s * 0.9, s * 0.16)
  } else if (tierIdx === 8) {
    // Orchid
    for (let i = 0; i < 5; i++) fillLeaf(c, x, y, s * 0.92, s * 0.32, -HALF_PI + (TAU * i) / 5)
    c.fillStyle = ink
    fillEllipse(c, x, y + s * 0.1, s * 0.16, s * 0.24)
  } else if (tierIdx === 9) {
    // Magnolia
    for (let i = 0; i < 6; i++) {
      fillLeaf(c, x, y + s * 0.05, s * 0.92, s * 0.3, -HALF_PI + (TAU * i) / 6 + TAU / 12)
    }
    c.globalAlpha = 0.6
    c.fillStyle = ink
    for (let i = 0; i < 3; i++) fillLeaf(c, x, y, s * 0.5, s * 0.16, -HALF_PI + (TAU * i) / 3)
  } else if (tierIdx === 10) {
    // Golden Lotus
    const by = y + s * 0.55
    ;[-1.25, -0.62, 0, 0.62, 1.25].forEach((o, i) =>
      fillLeaf(c, x, by, s * (i === 2 ? 1.25 : i % 2 ? 1.05 : 0.85), s * 0.3, -HALF_PI + o),
    )
    c.fillStyle = ink
    fillEllipse(c, x, by, s * 0.6, s * 0.14)
  } else if (tierIdx === 11) {
    // Solar Crown
    for (let i = 0; i < 8; i++) {
      const a = (TAU * i) / 8
      c.beginPath()
      c.moveTo(x + Math.cos(a) * s * 0.95, y + Math.sin(a) * s * 0.95)
      c.lineTo(x + Math.cos(a + 0.32) * s * 0.45, y + Math.sin(a + 0.32) * s * 0.45)
      c.lineTo(x + Math.cos(a - 0.32) * s * 0.45, y + Math.sin(a - 0.32) * s * 0.45)
      c.fill()
    }
    fillDot(c, x, y, s * 0.5)
    c.fillStyle = ink
    fillDot(c, x, y, s * 0.2)
  } else {
    // Eternal Canopy
    c.fillRect(x - s * 0.12, y + s * 0.15, s * 0.24, s * 0.75)
    ;[
      [0, -0.38, 0.45],
      [-0.42, -0.02, 0.38],
      [0.42, -0.02, 0.38],
      [0, 0.08, 0.35],
    ].forEach(([dx, dy, rr]) => fillDot(c, x + dx * s, y + dy * s, rr * s))
  }
  c.restore()
}

function getTileSprite(
  anims: Meadow2048AnimStore,
  layout: Meadow2048Layout,
  dpr: number,
  v: number,
): HTMLCanvasElement | null {
  const px = Math.max(8, Math.round(layout.cell * dpr))
  const key = `${px}`
  if (anims.spriteKey !== key) {
    anims.sprites.clear()
    anims.spriteKey = key
  }
  const existing = anims.sprites.get(v)
  if (existing) return existing
  if (typeof document === 'undefined') return null

  const k = Math.max(0, tierOf(v))
  const tile = LADDER[k] ?? LADDER[LADDER.length - 1]
  const sprite = document.createElement('canvas')
  sprite.width = px
  sprite.height = px
  const g = sprite.getContext('2d')
  if (!g) return null

  const r = px * 0.14
  const grad = g.createLinearGradient(0, 0, px, px)
  grad.addColorStop(0, tile.a)
  grad.addColorStop(1, tile.b)
  roundRectPath(g, 0, 0, px, px, r)
  g.fillStyle = grad
  g.fill()

  roundRectPath(g, px * 0.05, px * 0.04, px * 0.9, px * 0.36, r * 0.8)
  g.fillStyle = 'rgba(255,255,255,0.13)'
  g.fill()

  roundRectPath(g, 0.5, 0.5, px - 1, px - 1, r)
  g.strokeStyle = 'rgba(30,30,10,0.18)'
  g.lineWidth = 1
  g.stroke()

  drawBotanicalIcon(g, k, px * 0.5, px * 0.29, px * 0.165, tile.ic, tile.ink)

  const digits = String(v).length
  const fs = Math.max(7, px * (digits <= 2 ? 0.38 : digits === 3 ? 0.32 : digits === 4 ? 0.26 : 0.21))
  g.font = `800 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
  g.fillStyle = tile.ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(v), px * 0.5, px * 0.67)

  anims.sprites.set(v, sprite)
  return sprite
}

function drawTile(
  c: CanvasRenderingContext2D,
  anims: Meadow2048AnimStore,
  layout: Meadow2048Layout,
  dpr: number,
  v: number,
  x: number,
  y: number,
  scale: number,
): void {
  const cs = layout.cell
  const z = Math.max(0, scale)
  const w = cs * z
  if (w <= 0.5) return
  const ox = x + (cs - w) / 2
  const oy = y + (cs - w) / 2
  c.fillStyle = 'rgba(14,34,20,0.28)'
  roundRectPath(c, ox + 1, oy + 2.5, w, w, w * 0.14)
  c.fill()
  const sprite = getTileSprite(anims, layout, dpr, v)
  if (sprite) {
    c.drawImage(sprite, ox, oy, w, w)
  }
}

function drawMossyStone(c: CanvasRenderingContext2D, x: number, y: number, cs: number): void {
  const g = c.createLinearGradient(x, y, x + cs, y + cs)
  g.addColorStop(0, MEADOW_2048_PALETTE.stoneTop)
  g.addColorStop(1, MEADOW_2048_PALETTE.stoneBot)
  roundRectPath(c, x + cs * 0.04, y + cs * 0.06, cs * 0.92, cs * 0.88, cs * 0.3)
  c.fillStyle = g
  c.fill()
  c.strokeStyle = MEADOW_2048_PALETTE.stoneStroke
  c.lineWidth = Math.max(1, cs * 0.03)
  c.stroke()
  c.fillStyle = MEADOW_2048_PALETTE.stoneMoss
  fillEllipse(c, x + cs * 0.32, y + cs * 0.24, cs * 0.2, cs * 0.1, -0.3)
  fillEllipse(c, x + cs * 0.62, y + cs * 0.18, cs * 0.14, cs * 0.08, 0.2)
  c.fillStyle = 'rgba(36,38,32,0.45)'
  ;[
    [0.38, 0.55, 0.05],
    [0.6, 0.5, 0.04],
    [0.5, 0.72, 0.045],
    [0.7, 0.68, 0.035],
    [0.3, 0.74, 0.03],
  ].forEach(([px, py, pr]) => fillDot(c, x + cs * px, y + cs * py, cs * pr))
}

/**
 * Draws a single frame of Meadow 2048.
 * Returns `true` ONLY when an active motion effect requires another rAF tick
 * (always returns `false` when `reduced === true`, guaranteeing 0 idle rAFs).
 */
export function drawMeadow2048Stage(params: DrawMeadow2048Params): boolean {
  const { ctx: c, layout, dpr, now, state, hint, hintUntil, reduced, anims } = params
  const { w, h, ox, oy, sz, gap, cell } = layout
  const board = state.board
  let needsMore = false

  if (reduced) {
    anims.slide = null
    anims.shake = null
    anims.particles.length = 0
    anims.popups.length = 0
  }

  c.save()
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)

  // Deep sunlit greenhouse backdrop
  const bg = c.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, MEADOW_2048_PALETTE.stageTop)
  bg.addColorStop(1, MEADOW_2048_PALETTE.stageBot)
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)

  // Blocked-move micro-shake (strictly gated behind !reduced)
  let sx = 0
  let sy = 0
  if (!reduced && anims.shake) {
    const p = clamp(Math.max(0, now - anims.shake.t0) / 220, 0, 1)
    if (p >= 1) {
      anims.shake = null
    } else {
      needsMore = true
      const m = Math.sin(p * Math.PI * 4) * 3 * (1 - p)
      const d = anims.shake.d
      sx = d === 1 ? m : d === 3 ? -m : 0
      sy = d === 2 ? m : d === 0 ? -m : 0
    }
  }
  c.translate(sx, sy)

  // Board well
  roundRectPath(c, ox, oy, sz, sz, gap * 2.2)
  c.fillStyle = MEADOW_2048_PALETTE.stageWell
  c.fill()
  c.strokeStyle = 'rgba(232,196,112,0.6)'
  c.lineWidth = 1.5
  c.stroke()

  // Empty cell slots & Mossy Stones
  for (let i = 0; i < board.length; i++) {
    const p = cellXY(layout, i)
    if (board[i] < 0) {
      drawMossyStone(c, p.x, p.y, cell)
      continue
    }
    roundRectPath(c, p.x, p.y, cell, cell, cell * 0.14)
    c.fillStyle = 'rgba(240,232,204,0.28)'
    c.fill()
  }

  // Tiles (animated slide + pop when !reduced, crisp static draw when reduced or settled)
  const slide = !reduced ? anims.slide : null
  const ap = slide ? clamp(Math.max(0, now - slide.t0) / Math.max(1, slide.dur), 0, 1) : 1
  if (slide && ap < 1) {
    needsMore = true
    const ease = 1 - Math.pow(1 - ap, 3)
    for (const m of slide.moves) {
      const f = cellXY(layout, m.f)
      const t = cellXY(layout, m.t)
      drawTile(c, anims, layout, dpr, m.v, f.x + (t.x - f.x) * ease, f.y + (t.y - f.y) * ease, 1)
    }
  } else {
    const q = slide ? clamp(Math.max(0, now - slide.t0 - slide.dur) / 160, 0, 1) : 1
    if (slide && q >= 1) {
      anims.slide = null
    } else if (slide && q < 1) {
      needsMore = true
    }
    for (let i = 0; i < board.length; i++) {
      if (board[i] <= 0) continue
      let sc = 1
      if (slide && q < 1) {
        if (slide.spawn === i) sc = 0.15 + 0.85 * (1 - Math.pow(1 - q, 3))
        else if (slide.merged.includes(i)) sc = 1 + 0.15 * Math.sin(Math.PI * q)
      }
      const p = cellXY(layout, i)
      drawTile(c, anims, layout, dpr, board[i], p.x, p.y, sc)
    }
  }

  // Smart Move Hint directional chevron overlay (static alpha under reduced motion)
  if (hint && now < hintUntil) {
    const alpha = reduced ? 0.44 : 0.26 + 0.2 * Math.abs(Math.sin(now * 0.006))
    if (!reduced) needsMore = true
    const angle = [-HALF_PI, 0, HALF_PI, Math.PI][hint.dir]
    const cx0 = ox + sz / 2
    const cy0 = oy + sz / 2
    const len = sz * 0.2
    const lw = Math.max(2, sz * 0.035)
    c.save()
    c.translate(cx0, cy0)
    c.rotate(angle)
    c.globalAlpha = alpha
    c.strokeStyle = MEADOW_2048_PALETTE.hintArrow
    c.fillStyle = MEADOW_2048_PALETTE.hintArrow
    c.lineWidth = lw
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-len, 0)
    c.lineTo(len * 0.55, 0)
    c.stroke()
    c.beginPath()
    c.moveTo(len, 0)
    c.lineTo(len * 0.35, -len * 0.45)
    c.lineTo(len * 0.35, len * 0.45)
    c.closePath()
    c.fill()
    c.restore()
  }

  // Petal burst particles (strictly gated behind !reduced)
  if (!reduced) {
    for (let i = anims.particles.length - 1; i >= 0; i--) {
      const pt = anims.particles[i]
      const p = clamp(Math.max(0, now - pt.t0) / Math.max(1, pt.dur), 0, 1)
      if (p >= 1) {
        anims.particles.splice(i, 1)
        continue
      }
      needsMore = true
      const dt = Math.max(0, now - pt.t0) / 1000
      const px = pt.x + pt.vx * dt
      const py = pt.y + pt.vy * dt + 130 * dt * dt
      c.save()
      c.globalAlpha = Math.max(0, 1 - p)
      c.fillStyle = pt.color
      fillEllipse(
        c,
        px,
        py,
        Math.max(0.5, pt.r * 1.5 * (1 - p * 0.3)),
        Math.max(0.5, pt.r * 0.7),
        pt.rot + p * 4,
      )
      c.restore()
    }

    // Floating score popups (strictly gated behind !reduced)
    for (let i = anims.popups.length - 1; i >= 0; i--) {
      const pp = anims.popups[i]
      const elapsed = now - pp.t0
      if (elapsed < 0) {
        needsMore = true
        continue
      }
      const p = clamp(elapsed / Math.max(1, pp.dur), 0, 1)
      if (p >= 1) {
        anims.popups.splice(i, 1)
        continue
      }
      needsMore = true
      c.save()
      c.globalAlpha = Math.max(0, 1 - p)
      c.fillStyle = MEADOW_2048_PALETTE.popupFill
      c.strokeStyle = 'rgba(20,40,24,0.85)'
      c.lineWidth = 3
      c.font = '800 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.strokeText(pp.text, pp.x, pp.y - p * 26)
      c.fillText(pp.text, pp.x, pp.y - p * 26)
      c.restore()
    }
  }

  c.restore()
  return needsMore
}
