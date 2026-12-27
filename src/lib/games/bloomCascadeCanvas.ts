/**
 * Bloom Cascade — High-DPI Botanical Swap Match-3 Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety invariants:
 * - Every animation delta is clamped >= 0 (`Math.max(0, now - t0)`) and progress is clamped in [0, 1].
 * - Future-staggered impact effects (`now < t0`) wait cleanly without throwing.
 * - Every rounded-rect width/height/radius and arc radius is guarded >= 0 / >= 0.5.
 */

import {
  BLOOM_PALETTES,
  GRID_SIZE,
  SPECIAL,
  inBounds,
  type BloomGlyph,
  type BloomState,
  type BloomTile,
  type SwapResult,
  type ValidMove,
} from './bloomCascade'

const TAU = Math.PI * 2
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

export interface BloomLayout {
  readonly stageW: number
  readonly stageH: number
  readonly boardX: number
  readonly boardY: number
  readonly boardPx: number
  readonly cell: number
  readonly topH: number
  readonly bottomClearance: number
}

export interface BloomSwapAnim {
  readonly r1: number
  readonly c1: number
  readonly r2: number
  readonly c2: number
  readonly invalid: boolean
  readonly t0: number
  readonly dur: number
}

export interface BloomDropAnim {
  readonly id: number
  readonly fromR: number
  readonly toR: number
  readonly c: number
  readonly t0: number
  readonly dur: number
}

export interface BloomBeamAnim {
  readonly type: 'beamH' | 'beamV' | 'fullSweep'
  readonly r: number
  readonly c: number
  readonly color: number
  readonly t0: number
  readonly dur: number
}

export interface BloomRingAnim {
  readonly x: number
  readonly y: number
  readonly color: string
  readonly t0: number
  readonly dur: number
  readonly r0: number
  readonly r1: number
}

export interface BloomParticleAnim {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly r: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface BloomPopupAnim {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface BloomAnimStore {
  swapAnim: BloomSwapAnim | null
  dropAnims: BloomDropAnim[]
  beams: BloomBeamAnim[]
  rings: BloomRingAnim[]
  particles: BloomParticleAnim[]
  popups: BloomPopupAnim[]
}

export interface DrawBloomStageInput {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: BloomLayout
  readonly dpr: number
  readonly now: number
  readonly dt: number
  readonly state: BloomState
  readonly selected: { readonly r: number; readonly c: number } | null
  readonly cursor: { readonly r: number; readonly c: number; readonly visible: boolean }
  readonly canvasFocused: boolean
  readonly hintMove: ValidMove | null
  readonly showHint: boolean
  readonly reduced: boolean
  readonly anims: BloomAnimStore
}

export function computeBloomLayout(stageW: number, stageH: number): BloomLayout {
  const w = Math.max(240, Math.floor(stageW))
  const h = Math.max(260, Math.floor(stageH))
  const topH = h < 360 ? 28 : 32
  const botH = h < 360 ? 20 : 24
  const padX = w < 380 ? 8 : 12
  const availW = Math.max(192, w - padX * 2)
  const availH = Math.max(192, h - topH - botH - 6)
  const boardPx = Math.floor(Math.min(availW, availH) / GRID_SIZE) * GRID_SIZE
  const boardX = Math.floor((w - boardPx) / 2)
  const boardY = Math.floor(topH + (h - topH - botH - boardPx) / 2 + 2)
  return {
    stageW: w,
    stageH: h,
    boardX,
    boardY,
    boardPx,
    cell: boardPx / GRID_SIZE,
    topH,
    bottomClearance: Math.max(12, h - boardY - boardPx),
  }
}

export function cellToPx(layout: BloomLayout, r: number, c: number): { x: number; y: number } {
  return {
    x: layout.boardX + (c + 0.5) * layout.cell,
    y: layout.boardY + (r + 0.5) * layout.cell,
  }
}

export function pxToCell(
  layout: BloomLayout,
  x: number,
  y: number,
): { r: number; c: number } | null {
  const c = Math.floor((x - layout.boardX) / Math.max(1, layout.cell))
  const r = Math.floor((y - layout.boardY) / Math.max(1, layout.cell))
  return inBounds(r, c) ? { r, c } : null
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const sw = Math.max(0, w)
  const sh = Math.max(0, h)
  const sr = Math.max(0, Math.min(r || 0, sw / 2, sh / 2))
  ctx.beginPath()
  ctx.moveTo(x + sr, y)
  ctx.arcTo(x + sw, y, x + sw, y + sh, sr)
  ctx.arcTo(x + sw, y + sh, x, y + sh, sr)
  ctx.arcTo(x, y + sh, x, y, sr)
  ctx.arcTo(x, y, x + sw, y, sr)
  ctx.closePath()
}

function circlePath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU)
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  glyph: BloomGlyph,
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = 'rgba(255,254,248,0.94)'
  ctx.strokeStyle = 'rgba(255,254,248,0.94)'
  ctx.lineWidth = Math.max(1.2, s * 0.14)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (glyph === 'rose') {
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 - Math.PI / 2
      circlePath(ctx, Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42, s * 0.34)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(122,21,41,0.55)'
    circlePath(ctx, 0, 0, s * 0.22)
    ctx.fill()
  } else if (glyph === 'sun') {
    circlePath(ctx, 0, 0, s * 0.42)
    ctx.fill()
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * s * 0.56, Math.sin(a) * s * 0.56)
      ctx.lineTo(Math.cos(a) * s * 0.88, Math.sin(a) * s * 0.88)
      ctx.stroke()
    }
  } else if (glyph === 'leaf') {
    ctx.beginPath()
    ctx.moveTo(0, -s * 0.84)
    ctx.quadraticCurveTo(s * 0.78, -s * 0.12, 0, s * 0.82)
    ctx.quadraticCurveTo(-s * 0.78, -s * 0.12, 0, -s * 0.84)
    ctx.fill()
    ctx.strokeStyle = 'rgba(14,72,41,0.52)'
    ctx.beginPath()
    ctx.moveTo(0, -s * 0.55)
    ctx.lineTo(0, s * 0.65)
    ctx.stroke()
  } else if (glyph === 'bell') {
    ctx.beginPath()
    ctx.moveTo(0, -s * 0.8)
    ctx.bezierCurveTo(s * 0.52, -s * 0.55, s * 0.68, s * 0.18, s * 0.82, s * 0.56)
    ctx.quadraticCurveTo(0, s * 0.36, -s * 0.82, s * 0.56)
    ctx.bezierCurveTo(-s * 0.68, s * 0.18, -s * 0.52, -s * 0.55, 0, -s * 0.8)
    ctx.fill()
    circlePath(ctx, 0, s * 0.68, s * 0.22)
    ctx.fill()
  } else if (glyph === 'star') {
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const r = (i & 1) === 1 ? s * 0.34 : s * 0.86
      const a = (i * TAU) / 8 - Math.PI / 2
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.fill()
  } else {
    // acorn
    ctx.beginPath()
    ctx.arc(0, -s * 0.24, Math.max(0.5, s * 0.64), Math.PI, 0)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(0, -s * 0.84)
    ctx.lineTo(0, -s * 0.62)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-s * 0.5, -s * 0.14)
    ctx.quadraticCurveTo(-s * 0.48, s * 0.62, 0, s * 0.86)
    ctx.quadraticCurveTo(s * 0.48, s * 0.62, s * 0.5, -s * 0.14)
    ctx.closePath()
    ctx.fill()
  }

  ctx.restore()
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cell: number,
  tile: BloomTile,
  now: number,
  scale: number,
  reduced: boolean,
): void {
  const pad = Math.max(2.2, cell * 0.08)
  const sz = Math.max(4, (cell - pad * 2) * Math.max(0.1, scale))
  const h = sz / 2
  const r = Math.max(4, sz * 0.26)

  ctx.save()
  ctx.translate(cx, cy)

  if (tile.special === SPECIAL.SUNBURST) {
    const spin = reduced ? 0 : (now * 0.0014) % TAU
    const rad = Math.max(2, h * 0.96)
    circlePath(ctx, 0, 0, rad)
    ctx.fillStyle = '#2d243b'
    ctx.fill()
    for (let i = 0; i < 6; i++) {
      const a0 = spin + (i * TAU) / 6
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, Math.max(1, rad * 0.92), a0, a0 + TAU / 6)
      ctx.closePath()
      ctx.fillStyle = BLOOM_PALETTES[i].hi
      ctx.fill()
      ctx.strokeStyle = '#fffdf7'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
    circlePath(ctx, 0, 0, rad * 0.42)
    ctx.fillStyle = '#fffdf7'
    ctx.fill()
    ctx.strokeStyle = '#d4860f'
    ctx.lineWidth = 1.6
    circlePath(ctx, 0, 0, rad)
    ctx.stroke()
    ctx.fillStyle = '#d4860f'
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const sr = (i & 1) === 1 ? rad * 0.13 : rad * 0.34
      const a = -spin * 1.3 + (i * TAU) / 8
      if (i === 0) ctx.moveTo(Math.cos(a) * sr, Math.sin(a) * sr)
      else ctx.lineTo(Math.cos(a) * sr, Math.sin(a) * sr)
    }
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    return
  }

  const pal = BLOOM_PALETTES[Math.max(0, tile.color) % BLOOM_PALETTES.length]
  const grad = ctx.createLinearGradient(-h, -h, h, h)
  grad.addColorStop(0, pal.hi)
  grad.addColorStop(0.45, pal.hex)
  grad.addColorStop(1, pal.deep)

  roundRectPath(ctx, -h, -h + 1.5, sz, sz, r)
  ctx.fillStyle = 'rgba(20,34,20,0.2)'
  ctx.fill()

  roundRectPath(ctx, -h, -h, sz, sz, r)
  ctx.fillStyle = grad
  ctx.fill()

  roundRectPath(ctx, -h + 2.5, -h + 2.5, Math.max(0, sz - 5), Math.max(0, sz * 0.44), Math.max(2, r - 2))
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fill()

  roundRectPath(ctx, -h + 0.8, -h + 0.8, Math.max(0, sz - 1.6), Math.max(0, sz - 1.6), r)
  const specialAlpha = reduced ? 0.85 : 0.72 + 0.28 * Math.sin(now * 0.007)
  ctx.strokeStyle =
    tile.special !== SPECIAL.NONE ? `rgba(255,244,184,${specialAlpha.toFixed(2)})` : pal.deep
  ctx.lineWidth = tile.special !== SPECIAL.NONE ? 2.5 : 1.2
  ctx.stroke()

  drawGlyph(ctx, 0, 0, sz * 0.32, pal.glyph)

  if (tile.special === SPECIAL.STRIPED_H || tile.special === SPECIAL.STRIPED_V) {
    ctx.strokeStyle = 'rgba(255,252,226,0.92)'
    ctx.fillStyle = '#fff9d6'
    ctx.lineWidth = Math.max(1.8, sz * 0.08)
    ctx.lineCap = 'round'
    const aw = sz * 0.14
    if (tile.special === SPECIAL.STRIPED_V) ctx.rotate(Math.PI / 2)
    ctx.beginPath()
    ctx.moveTo(-h + 4, -h * 0.62)
    ctx.lineTo(h - 4, -h * 0.62)
    ctx.moveTo(-h + 4, h * 0.62)
    ctx.lineTo(h - 4, h * 0.62)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-h + 2, 0)
    ctx.lineTo(-h + 2 + aw, -aw)
    ctx.lineTo(-h + 2 + aw, aw)
    ctx.closePath()
    ctx.moveTo(h - 2, 0)
    ctx.lineTo(h - 2 - aw, -aw)
    ctx.lineTo(h - 2 - aw, aw)
    ctx.closePath()
    ctx.fill()
  } else if (tile.special === SPECIAL.BOMB) {
    ctx.strokeStyle = '#ffe585'
    ctx.lineWidth = 2.2
    ctx.setLineDash([4, 3])
    const bombRad = h * (reduced ? 0.88 : 0.84 + 0.07 * Math.sin(now * 0.009))
    circlePath(ctx, 0, 0, bombRad)
    ctx.stroke()
    ctx.setLineDash([])
    circlePath(ctx, h * 0.62, -h * 0.62, sz * 0.15)
    ctx.fillStyle = '#fff5b8'
    ctx.fill()
    ctx.strokeStyle = '#b56706'
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  ctx.restore()
}

function drawGoalBanner(
  ctx: CanvasRenderingContext2D,
  layout: BloomLayout,
  state: BloomState,
): void {
  const cfg = state.config
  const cy = layout.topH * 0.54
  ctx.save()
  ctx.font = '700 11px ui-sans-serif, system-ui, -apple-system, sans-serif'
  ctx.textBaseline = 'middle'

  if (cfg.goalType === 'petals' && cfg.petalTargets) {
    const pillGap = 10
    const maxPillW = Math.max(96, Math.floor((layout.stageW - 20 - pillGap) / 2))
    const items = cfg.petalTargets.map((pt) => {
      const pal = BLOOM_PALETTES[pt.color % BLOOM_PALETTES.length]
      const rem = Math.max(0, pt.target - (state.collected[pt.color] || 0))
      const text = rem > 0 ? `${pal.name} ${rem}` : 'Done ✓'
      const textW = Math.ceil(ctx.measureText(text).width)
      // 14px left-to-icon-center + 11px icon-to-text + textW + 13px right breathing room
      const neededW = 38 + textW
      return { pal, rem, text, neededW }
    })
    const pw = Math.min(maxPillW, Math.max(114, ...items.map((it) => it.neededW)))
    const stride = pw + pillGap
    items.forEach(({ pal, rem, text }, idx) => {
      const bx = layout.stageW / 2 + (idx - 0.5) * stride
      roundRectPath(ctx, bx - pw / 2, cy - 11, pw, 22, 11)
      ctx.fillStyle = rem > 0 ? '#fffef8' : '#def4e5'
      ctx.fill()
      ctx.strokeStyle = rem > 0 ? '#c6cfb6' : '#3a9b63'
      ctx.lineWidth = 1
      ctx.stroke()

      const gx = bx - pw / 2 + 14
      circlePath(ctx, gx, cy, 7.6)
      ctx.fillStyle = pal.hex
      ctx.fill()
      drawGlyph(ctx, gx, cy, 5.5, pal.glyph)

      ctx.fillStyle = rem > 0 ? '#263324' : '#1b633c'
      ctx.textAlign = 'left'
      ctx.fillText(text, gx + 11, cy + 0.5)
    })
  } else {
    const isFrost = cfg.goalType === 'frost'
    const bw = Math.min(layout.stageW - 24, isFrost ? 196 : 226)
    roundRectPath(ctx, layout.stageW / 2 - bw / 2, cy - 11, bw, 22, 11)
    ctx.fillStyle = isFrost ? '#eaf6fc' : '#fdf4db'
    ctx.fill()
    ctx.strokeStyle = isFrost ? '#8cc2de' : '#d9ae52'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = isFrost ? '#185375' : '#694006'
    ctx.textAlign = 'center'
    const label = isFrost
      ? state.frostLeft > 0
        ? `❄ Clear ${state.frostLeft} Frost`
        : '❄ All Frost Cleared! ✓'
      : state.score < cfg.scoreTarget
        ? `★ Target: ${state.score.toLocaleString('en-US')} / ${cfg.scoreTarget.toLocaleString('en-US')}`
        : '★ Target Reached! ✓'
    ctx.fillText(label, layout.stageW / 2, cy + 0.5)
  }

  ctx.restore()
}

export function spawnBloomParticles(
  anims: BloomAnimStore,
  cx: number,
  cy: number,
  count: number,
  colors: readonly string[],
  now: number,
  reduced: boolean,
): void {
  if (reduced) return
  const cols = colors.length > 0 ? colors : ['#fde078', '#6ae09e', '#fffef8']
  const safeCount = Math.max(1, count)
  for (let i = 0; i < safeCount; i++) {
    const a = (i / safeCount) * TAU + Math.random() * 0.7
    const speed = 45 + Math.random() * 115
    anims.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 45,
      r: 2.2 + Math.random() * 2.2,
      color: cols[i % cols.length],
      t0: now,
      dur: 380 + Math.random() * 220,
    })
  }
}

export function triggerSwapAnimations(
  anims: BloomAnimStore,
  layout: BloomLayout,
  res: SwapResult,
  now: number,
  reduced: boolean,
): void {
  if (!res.swapped || res.r1 === undefined || res.c1 === undefined || res.r2 === undefined || res.c2 === undefined) {
    return
  }
  const cell = layout.cell
  if (!reduced) {
    anims.swapAnim = {
      r1: res.r1,
      c1: res.c1,
      r2: res.r2,
      c2: res.c2,
      invalid: false,
      t0: now,
      dur: 150,
    }
    for (const d of res.drops ?? []) {
      anims.dropAnims.push({
        id: d.id,
        fromR: d.fromR,
        toR: d.r,
        c: d.c,
        t0: now,
        dur: Math.min(340, 150 + Math.abs(d.r - d.fromR) * 32),
      })
    }
    for (const item of (res.cleared ?? []).slice(0, 24)) {
      const px = cellToPx(layout, item.r, item.c)
      const pal = BLOOM_PALETTES[Math.max(0, item.color) % BLOOM_PALETTES.length]
      anims.rings.push({
        x: px.x,
        y: px.y,
        color: pal.hi,
        t0: now,
        dur: 320,
        r0: cell * 0.16,
        r1: cell * 0.65,
      })
      spawnBloomParticles(anims, px.x, px.y, 2, [pal.hi, pal.rim], now, reduced)
    }
    for (const fx of res.fx ?? []) {
      if (fx.type === 'beamH' || fx.type === 'beamV' || fx.type === 'fullSweep') {
        anims.beams.push({
          type: fx.type,
          r: fx.r,
          c: fx.c,
          color: fx.type === 'fullSweep' ? -1 : fx.color,
          t0: now,
          dur: 380,
        })
      } else {
        const px = cellToPx(layout, fx.r, fx.c)
        anims.rings.push({
          x: px.x,
          y: px.y,
          color: '#fde078',
          t0: now,
          dur: 460,
          r0: cell * 0.3,
          r1: cell * (fx.type === 'bomb' && fx.rad === 2 ? 2.8 : 1.9),
        })
      }
    }
  }

  const mid = cellToPx(layout, res.r2, res.c2)
  const pts = res.points ?? 0
  const waves = res.cascadeWaves ?? 1
  const text = res.comboLabel
    ? `${res.comboLabel} +${pts}`
    : waves >= 2
      ? `×${waves} CASCADE! +${pts}`
      : `+${pts}`
  anims.popups.push({
    x: mid.x,
    y: mid.y,
    text,
    color: res.comboLabel || waves >= 2 ? '#9b5704' : '#185c37',
    t0: now,
    dur: 820,
  })
}

export function triggerRescueBurst(
  anims: BloomAnimStore,
  layout: BloomLayout,
  r: number,
  c: number,
  now: number,
  reduced: boolean,
): void {
  const px = cellToPx(layout, r, c)
  if (!reduced) {
    anims.rings.push({
      x: px.x,
      y: px.y,
      color: '#fde078',
      t0: now,
      dur: 520,
      r0: layout.cell * 0.25,
      r1: layout.cell * 1.4,
    })
    spawnBloomParticles(anims, px.x, px.y, 14, ['#fde078', '#fff8d4', '#6ae09e'], now, reduced)
  }
  anims.popups.push({
    x: px.x,
    y: px.y,
    text: '+5 & BOMB!',
    color: '#9b5704',
    t0: now,
    dur: 880,
  })
}

export function drawBloomStage(input: DrawBloomStageInput): { needsMore: boolean } {
  const {
    ctx,
    layout,
    dpr,
    now,
    dt,
    state,
    selected,
    cursor,
    canvasFocused,
    hintMove,
    showHint,
    reduced,
    anims,
  } = input
  // Wave-14 guard: keep dt strictly clamped in [0, 0.05]
  const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0))
  void safeDt

  const cell = layout.cell
  let hasSpecialOnBoard = false

  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, layout.stageW, layout.stageH)

  // Conservatory warm parchment backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, layout.stageH)
  bg.addColorStop(0, '#f9f7ee')
  bg.addColorStop(1, '#edeae0')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, layout.stageW, layout.stageH)

  drawGoalBanner(ctx, layout, state)

  // Board outer frame
  roundRectPath(ctx, layout.boardX - 5, layout.boardY - 5, layout.boardPx + 10, layout.boardPx + 10, 14)
  ctx.fillStyle = '#d8dec7'
  ctx.fill()
  ctx.strokeStyle = '#aeb999'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // Board cells & under-tile frost glaze
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const x = layout.boardX + col * cell
      const y = layout.boardY + r * cell
      const fr = state.frost[r][col]
      roundRectPath(
        ctx,
        x + 1.2,
        y + 1.2,
        Math.max(0, cell - 2.4),
        Math.max(0, cell - 2.4),
        Math.max(4, cell * 0.16),
      )
      ctx.fillStyle =
        fr === 2 ? '#b4e1f7' : fr === 1 ? '#d7eef9' : ((r + col) & 1) === 1 ? '#e9e7d6' : '#f3f1e5'
      ctx.fill()
      if (fr > 0) {
        ctx.strokeStyle = fr === 2 ? '#3889b8' : '#7bbad9'
        ctx.lineWidth = fr === 2 ? 2 : 1.4
        ctx.stroke()
      }
    }
  }

  // Gravity drop animation offsets
  const dropOffsets = new Map<number, number>()
  for (let i = anims.dropAnims.length - 1; i >= 0; i--) {
    const d = anims.dropAnims[i]
    if (now < d.t0) {
      dropOffsets.set(d.id, (d.fromR - d.toR) * cell)
      continue
    }
    const p = clamp(Math.max(0, now - d.t0) / Math.max(1, d.dur), 0, 1)
    if (p >= 1) {
      anims.dropAnims.splice(i, 1)
    } else {
      dropOffsets.set(d.id, (d.fromR - d.toR) * Math.pow(1 - p, 3) * cell)
    }
  }

  // Active swap animation offsets
  let s1: { r: number; c: number; dx: number; dy: number } | null = null
  let s2: { r: number; c: number; dx: number; dy: number } | null = null
  if (anims.swapAnim) {
    const a = anims.swapAnim
    if (now >= a.t0) {
      const p = clamp(Math.max(0, now - a.t0) / Math.max(1, a.dur), 0, 1)
      if (p >= 1) {
        anims.swapAnim = null
      } else {
        const f = a.invalid ? Math.sin(p * Math.PI) * 0.45 : 1 - p
        s1 = { r: a.r1, c: a.c1, dx: (a.c2 - a.c1) * cell * f, dy: (a.r2 - a.r1) * cell * f }
        s2 = { r: a.r2, c: a.c2, dx: (a.c1 - a.c2) * cell * f, dy: (a.r1 - a.r2) * cell * f }
      }
    }
  }

  // Tiles & frost top crystal bevel
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const tile = state.grid[r][col]
      if (!tile) continue
      if (tile.special !== SPECIAL.NONE) hasSpecialOnBoard = true

      let cx = layout.boardX + (col + 0.5) * cell
      let cy = layout.boardY + (r + 0.5) * cell
      const dropDy = dropOffsets.get(tile.id)
      if (dropDy !== undefined) cy += dropDy
      if (s1 && s1.r === r && s1.c === col) {
        cx += s1.dx
        cy += s1.dy
      } else if (s2 && s2.r === r && s2.c === col) {
        cx += s2.dx
        cy += s2.dy
      }

      let sc = 1
      if (selected && selected.r === r && selected.c === col) {
        sc = reduced ? 1.07 : 1.06 + 0.04 * Math.sin(now * 0.01)
      } else if (
        showHint &&
        hintMove &&
        ((hintMove.r1 === r && hintMove.c1 === col) || (hintMove.r2 === r && hintMove.c2 === col))
      ) {
        sc = reduced ? 1.04 : 1 + 0.06 * Math.abs(Math.sin(now * 0.006))
      }

      drawTile(ctx, cx, cy, cell, tile, now, sc, reduced)

      const fr = state.frost[r][col]
      if (fr > 0) {
        const fx = layout.boardX + col * cell + 3
        const fy = layout.boardY + r * cell + 3
        ctx.save()
        ctx.strokeStyle = fr === 2 ? 'rgba(22,102,150,0.85)' : 'rgba(60,145,192,0.72)'
        ctx.lineWidth = fr === 2 ? 2.2 : 1.5
        roundRectPath(
          ctx,
          fx,
          fy,
          Math.max(0, cell - 6),
          Math.max(0, cell - 6),
          Math.max(3, cell * 0.14),
        )
        ctx.stroke()
        if (fr === 2) {
          ctx.fillStyle = 'rgba(255,255,255,0.88)'
          circlePath(ctx, fx + 5, fy + 5, 2.5)
          ctx.fill()
        }
        ctx.restore()
      }
    }
  }

  // Smart hint golden border
  if (showHint && hintMove) {
    ctx.save()
    const alpha = reduced ? 0.85 : 0.45 + 0.5 * Math.abs(Math.sin(now * 0.006))
    ctx.strokeStyle = `rgba(210,136,12,${alpha.toFixed(2)})`
    ctx.lineWidth = 3
    for (const [hr, hc] of [
      [hintMove.r1, hintMove.c1],
      [hintMove.r2, hintMove.c2],
    ]) {
      roundRectPath(
        ctx,
        layout.boardX + hc * cell + 2,
        layout.boardY + hr * cell + 2,
        Math.max(0, cell - 4),
        Math.max(0, cell - 4),
        Math.max(5, cell * 0.2),
      )
      ctx.stroke()
    }
    ctx.restore()
  }

  // Selected tile highlight
  if (selected) {
    ctx.save()
    roundRectPath(
      ctx,
      layout.boardX + selected.c * cell + 2,
      layout.boardY + selected.r * cell + 2,
      Math.max(0, cell - 4),
      Math.max(0, cell - 4),
      Math.max(5, cell * 0.22),
    )
    ctx.strokeStyle = '#fff9d4'
    ctx.lineWidth = 3.2
    ctx.stroke()
    ctx.strokeStyle = '#c68014'
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.restore()
  }

  // Keyboard focus cursor
  if (cursor.visible && canvasFocused) {
    ctx.save()
    ctx.strokeStyle = '#1e5d3d'
    ctx.lineWidth = 2.6
    ctx.setLineDash([5, 3])
    roundRectPath(
      ctx,
      layout.boardX + cursor.c * cell + 1.5,
      layout.boardY + cursor.r * cell + 1.5,
      Math.max(0, cell - 3),
      Math.max(0, cell - 3),
      Math.max(5, cell * 0.2),
    )
    ctx.stroke()
    ctx.restore()
  }

  // Beams
  for (let i = anims.beams.length - 1; i >= 0; i--) {
    const b = anims.beams[i]
    if (now < b.t0) continue
    const p = clamp(Math.max(0, now - b.t0) / Math.max(1, b.dur), 0, 1)
    if (p >= 1) {
      anims.beams.splice(i, 1)
      continue
    }
    ctx.save()
    ctx.globalAlpha = Math.max(0, (1 - p) * 0.72)
    ctx.fillStyle =
      b.type === 'fullSweep'
        ? '#fff2b0'
        : b.color >= 0
          ? BLOOM_PALETTES[b.color % BLOOM_PALETTES.length].hi
          : '#fde078'
    const th = Math.max(2, cell * 0.65 * (1 - p * 0.5))
    if (b.type === 'beamH') {
      ctx.fillRect(layout.boardX, layout.boardY + (b.r + 0.5) * cell - th / 2, layout.boardPx, th)
    } else if (b.type === 'beamV') {
      ctx.fillRect(layout.boardX + (b.c + 0.5) * cell - th / 2, layout.boardY, th, layout.boardPx)
    } else {
      ctx.fillRect(layout.boardX, layout.boardY, layout.boardPx, layout.boardPx)
    }
    ctx.restore()
  }

  // Expanding rings
  for (let i = anims.rings.length - 1; i >= 0; i--) {
    const g = anims.rings[i]
    if (now < g.t0) continue
    const p = clamp(Math.max(0, now - g.t0) / Math.max(1, g.dur), 0, 1)
    if (p >= 1) {
      anims.rings.splice(i, 1)
      continue
    }
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - p) * 0.8
    ctx.strokeStyle = g.color
    ctx.lineWidth = Math.max(1, 3.6 * (1 - p))
    circlePath(ctx, g.x, g.y, Math.max(0.5, g.r0 + (g.r1 - g.r0) * p))
    ctx.stroke()
    ctx.restore()
  }

  // Particles
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    if (now < pt.t0) continue
    const elapsed = Math.max(0, now - pt.t0)
    const p = clamp(elapsed / Math.max(1, pt.dur), 0, 1)
    if (p >= 1) {
      anims.particles.splice(i, 1)
      continue
    }
    const s = elapsed / 1000
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - p)
    ctx.fillStyle = pt.color
    circlePath(
      ctx,
      pt.x + pt.vx * s,
      pt.y + pt.vy * s + 190 * s * s,
      Math.max(0.5, pt.r * (1 - p * 0.5)),
    )
    ctx.fill()
    ctx.restore()
  }

  // Floating score/combo popups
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
    ctx.font = '800 13px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const py = pp.y - p * 28
    ctx.lineWidth = 3.5
    ctx.strokeStyle = 'rgba(255,254,248,0.94)'
    ctx.strokeText(pp.text, pp.x, py)
    ctx.fillStyle = pp.color
    ctx.fillText(pp.text, pp.x, py)
    ctx.restore()
  }

  // Subtle booster legend at bottom
  ctx.fillStyle = '#4e5d4a'
  ctx.font = '600 10px ui-sans-serif, system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    '4 = Striped · L/T = Bomb · 5 = Sunburst · Swap any 2 Boosters',
    layout.stageW / 2,
    Math.min(layout.stageH - 8, layout.boardY + layout.boardPx + Math.max(11, layout.bottomClearance * 0.54)),
  )

  ctx.restore()

  const activeTransient =
    anims.swapAnim !== null ||
    anims.dropAnims.length > 0 ||
    anims.beams.length > 0 ||
    anims.rings.length > 0 ||
    anims.particles.length > 0 ||
    anims.popups.length > 0
  const needsContinuous = !reduced && (activeTransient || showHint || selected !== null || hasSpecialOnBoard)

  return { needsMore: activeTransient || needsContinuous }
}
