/**
 * Honeycomb Hexa — High-DPI 2.5D Botanical Isometric Hex Stack Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety invariants:
 * - Every animation delta is clamped >= 0 and progress is clamped in [0, 1].
 * - Future-staggered flyers (now < t0) wait cleanly without throwing.
 * - Every rounded-rect width/height/radius and arc/ellipse radius is guarded >= 0 / >= 0.5.
 */

import {
  HONEYCOMB_PALETTES,
  SQRT3,
  topColor,
  topRunLen,
  type CascadeEvent,
  type HexCellState,
  type HintSuggestion,
  type HoneycombGlyph,
  type HoneycombPalette,
  type HoneycombState,
} from './honeycombHexa'

export interface HoneycombCellPos {
  readonly x: number
  readonly y: number
}

export interface HoneycombTraySlotRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly r: number
}

export interface HoneycombLayout {
  readonly stageW: number
  readonly stageH: number
  readonly hexR: number
  readonly yScale: number
  readonly layerH: number
  readonly cellPos: readonly HoneycombCellPos[]
  readonly trayTop: number
  readonly trayH: number
  readonly trayX: number
  readonly trayW: number
  readonly trayR: number
  readonly traySlots: readonly HoneycombTraySlotRect[]
}

export interface HexFlyerAnim {
  readonly fromX: number
  readonly fromY: number
  readonly toX: number
  readonly toY: number
  readonly color: number
  readonly t0: number
  readonly dur: number
  readonly size: number
}

export interface HexRingAnim {
  readonly x: number
  readonly y: number
  readonly color: string
  readonly t0: number
  readonly dur: number
  readonly r0: number
  readonly r1: number
}

export interface HexParticleAnim {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly r: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface HexPopupAnim {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface HoneycombAnimStore {
  flyers: HexFlyerAnim[]
  rings: HexRingAnim[]
  particles: HexParticleAnim[]
  popups: HexPopupAnim[]
}

export interface HoneycombDragState {
  readonly slotIdx: number
  x: number
  y: number
  readonly startX: number
  readonly startY: number
  moved: boolean
  hoverCell: number
}

export interface DrawHoneycombStageInput {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: HoneycombLayout
  readonly dpr: number
  readonly now: number
  readonly state: HoneycombState
  readonly selectedTray: number
  readonly selectedBoardCell: number
  readonly drag: HoneycombDragState | null
  readonly kbActive: boolean
  readonly kbCell: number
  readonly hint: HintSuggestion | null
  readonly reduced: boolean
  readonly anims: HoneycombAnimStore
}

export function computeHoneycombLayout(
  stageW: number,
  stageH: number,
  cells: readonly HexCellState[],
): HoneycombLayout {
  const w = Math.max(240, Math.floor(stageW))
  const h = Math.max(280, Math.floor(stageH))
  const yScale = 0.78
  const trayH = Math.max(92, Math.min(116, Math.round(h * 0.255)))
  const trayTop = h - trayH
  const boardPadX = w < 380 ? 12 : 20
  const boardPadTop = w < 380 ? 28 : 34
  const boardPadBot = 10
  const boardW = Math.max(160, w - boardPadX * 2)
  const boardH = Math.max(150, trayTop - boardPadTop - boardPadBot)

  let minUx = Infinity
  let maxUx = -Infinity
  let minUy = Infinity
  let maxUy = -Infinity
  for (let i = 0; i < cells.length; i++) {
    const ux = 1.5 * cells[i].q
    const uy = SQRT3 * (cells[i].r + cells[i].q * 0.5) * yScale
    if (ux < minUx) minUx = ux
    if (ux > maxUx) maxUx = ux
    if (uy < minUy) minUy = uy
    if (uy > maxUy) maxUy = uy
  }
  if (!Number.isFinite(minUx)) {
    minUx = -3
    maxUx = 3
    minUy = -3
    maxUy = 3
  }

  const spanX = maxUx - minUx + 2.15
  const spanY = maxUy - minUy + SQRT3 * yScale * 1.45
  const wide = w >= 440
  const maxR =
    cells.length <= 19
      ? wide
        ? 44
        : 36
      : cells.length <= 31
        ? wide
          ? 36
          : 29
        : wide
          ? 32
          : 26
  const hexR = Math.max(
    14,
    Math.min(maxR, Math.floor(Math.min(boardW / spanX, boardH / spanY))),
  )
  const layerH = Math.max(3.5, Math.min(5.5, Math.round(hexR * 0.16 * 2) / 2))

  const cx = w / 2 - (minUx + maxUx) * 0.5 * hexR
  const cy = boardPadTop + boardH / 2 + layerH * 1.35 - (minUy + maxUy) * 0.5 * hexR

  const cellPos: HoneycombCellPos[] = cells.map((c) => ({
    x: cx + 1.5 * c.q * hexR,
    y: cy + SQRT3 * (c.r + c.q * 0.5) * yScale * hexR,
  }))

  const trayW = Math.min(w - 16, 420)
  const trayX = Math.round((w - trayW) / 2)
  const slotW = trayW / 3
  const trayR = Math.max(16, Math.min(26, Math.floor(Math.min(slotW * 0.31, trayH * 0.25))))
  const trayY = trayTop + Math.round(trayH * 0.54)
  const traySlots: HoneycombTraySlotRect[] = [0, 1, 2].map((i) => ({
    x: trayX + slotW * (i + 0.5),
    y: trayY,
    w: slotW,
    h: Math.max(1, trayH - 10),
    r: trayR,
  }))

  return {
    stageW: w,
    stageH: h,
    hexR,
    yScale,
    layerH,
    cellPos,
    trayTop,
    trayH,
    trayX,
    trayW,
    trayR,
    traySlots,
  }
}

export function hitTestTraySlot(
  layout: HoneycombLayout,
  state: HoneycombState,
  x: number,
  y: number,
): number {
  if (y < layout.trayTop - 14) return -1
  for (let i = 0; i < 3; i++) {
    const s = layout.traySlots[i]
    if (
      Math.abs(x - s.x) <= s.w * 0.48 &&
      Math.abs(y - (layout.trayTop + layout.trayH * 0.5)) <= layout.trayH * 0.56
    ) {
      return state.tray[i] ? i : -1
    }
  }
  return -1
}

export function hitTestBoardHex(
  layout: HoneycombLayout,
  state: HoneycombState,
  x: number,
  y: number,
): number {
  let best = -1
  let bestD2 = layout.hexR * 1.06 * (layout.hexR * 1.06)
  for (let i = 0; i < state.cells.length; i++) {
    const p = layout.cellPos[i]
    if (!p) continue
    const dx = x - p.x
    const dy = (y - p.y) / layout.yScale
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      bestD2 = d2
      best = i
    }
  }
  return best
}

export function spawnHoneycombParticles(
  anims: HoneycombAnimStore,
  cx: number,
  cy: number,
  count: number,
  colors: readonly string[],
  now: number,
  reduced: boolean,
): void {
  if (reduced) return
  const cols = colors.length > 0 ? colors : ['#f6c14c', '#d98614', '#4fbe80', '#fffdf7']
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.42
    const spd = 46 + Math.random() * 110
    anims.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 34,
      r: 2.3 + Math.random() * 3,
      color: cols[i % cols.length],
      t0: now,
      dur: 500 + Math.random() * 280,
    })
  }
}

export function triggerCascadeAnimations(
  anims: HoneycombAnimStore,
  layout: HoneycombLayout,
  trace: readonly CascadeEvent[],
  now: number,
  reduced: boolean,
): void {
  let flipStep = 0
  for (let i = 0; i < trace.length; i++) {
    const ev = trace[i]
    if (ev.type === 'transfer') {
      if (!reduced) {
        const pFrom = layout.cellPos[ev.from]
        const pTo = layout.cellPos[ev.to]
        if (pFrom && pTo) {
          const showCount = Math.min(ev.count, 5)
          for (let k = 0; k < showCount; k++) {
            anims.flyers.push({
              fromX: pFrom.x,
              fromY: pFrom.y - Math.min(10, Math.max(0, ev.fromH - k)) * layout.layerH,
              toX: pTo.x,
              toY: pTo.y - Math.min(10, Math.max(1, ev.toH + k + 1)) * layout.layerH,
              color: ev.color,
              t0: now + flipStep * 52 + k * 26,
              dur: 230,
              size: Math.max(6, layout.hexR * 0.86),
            })
          }
        }
      }
      flipStep++
    } else if (ev.type === 'clear') {
      const pos = layout.cellPos[ev.cell]
      if (!pos) continue
      const pal = HONEYCOMB_PALETTES[ev.color % HONEYCOMB_PALETTES.length] ?? HONEYCOMB_PALETTES[0]
      spawnHoneycombParticles(
        anims,
        pos.x,
        pos.y - layout.layerH * 4,
        14,
        [pal.hi, pal.hex, '#ffe89e', '#fffdf7'],
        now,
        reduced,
      )
      if (!reduced) {
        anims.rings.push({
          x: pos.x,
          y: pos.y - layout.layerH * 2,
          color: pal.hi,
          t0: now,
          dur: 460,
          r0: Math.max(4, layout.hexR * 0.4),
          r1: Math.max(12, layout.hexR * 1.62),
        })
      }
      anims.popups.push({
        x: pos.x,
        y: pos.y - layout.hexR * 0.85,
        text: `+${ev.points}${ev.combo > 1 ? ` ×${ev.combo}` : ''}`,
        color: '#6e3d04',
        t0: now,
        dur: 840,
      })
      for (let u = 0; u < ev.unlockedCells.length; u++) {
        const up = layout.cellPos[ev.unlockedCells[u]]
        if (!up) continue
        spawnHoneycombParticles(
          anims,
          up.x,
          up.y,
          10,
          ['#9fd5f2', '#dceef8', '#fffdf7'],
          now,
          reduced,
        )
        if (!reduced) {
          anims.rings.push({
            x: up.x,
            y: up.y,
            color: '#6cb9e3',
            t0: now,
            dur: 480,
            r0: Math.max(4, layout.hexR * 0.3),
            r1: Math.max(10, layout.hexR * 1.35),
          })
        }
      }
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

function hexVerts(cx: number, cy: number, r: number, yScale: number): [number, number][] {
  const safeR = Math.max(1, r)
  const safeYs = Math.max(0.1, yScale)
  const pts: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i
    pts.push([cx + Math.cos(a) * safeR, cy + Math.sin(a) * safeR * safeYs])
  }
  return pts
}

function tracePoly(c: CanvasRenderingContext2D, pts: readonly [number, number][]): void {
  if (!pts.length) return
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1])
  c.closePath()
}

function drawEmblem(
  c: CanvasRenderingContext2D,
  glyph: HoneycombGlyph,
  x: number,
  y: number,
  radius: number,
): void {
  const r = Math.max(3, radius)
  c.save()
  c.translate(x, y)
  c.fillStyle = '#fffdf7'
  c.strokeStyle = '#fffdf7'
  c.lineWidth = Math.max(1.4, r * 0.25)
  c.lineCap = 'round'
  c.lineJoin = 'round'

  if (glyph === 'sun') {
    c.beginPath()
    c.arc(0, 0, Math.max(0.5, r * 0.44), 0, Math.PI * 2)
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
      c.arc(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, Math.max(0.5, r * 0.36), 0, Math.PI * 2)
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
      [0, -r * 0.48],
      [-r * 0.48, r * 0.38],
      [r * 0.48, r * 0.38],
    ]
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.arc(pts[i][0], pts[i][1], Math.max(0.5, r * 0.33), 0, Math.PI * 2)
      c.fill()
    }
  }
  c.restore()
}

function drawFrostEmblem(c: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  const r = Math.max(4, radius)
  c.save()
  c.translate(x, y)
  c.strokeStyle = '#4c6d82'
  c.lineWidth = Math.max(1.5, r * 0.2)
  c.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3
    c.beginPath()
    c.moveTo(-Math.cos(a) * r * 0.85, -Math.sin(a) * r * 0.85)
    c.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85)
    c.stroke()
  }
  c.fillStyle = '#dceef8'
  c.beginPath()
  c.arc(0, 0, Math.max(1, r * 0.28), 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.restore()
}

function drawHexWafer(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  yScale: number,
  thickness: number,
  pal: HoneycombPalette,
  isTop: boolean,
  showDetail: boolean,
  runCount: number,
): void {
  const safeR = Math.max(4, r)
  const safeT = Math.max(1, thickness)
  const topPts = hexVerts(cx, cy - safeT, safeR, yScale)
  const botPts = hexVerts(cx, cy, safeR, yScale)

  const walls = [
    { a: 0, b: 1, col: pal.hex },
    { a: 1, b: 2, col: pal.side },
    { a: 2, b: 3, col: pal.dark },
  ]
  for (let w = 0; w < 3; w++) {
    const { a, b, col } = walls[w]
    c.beginPath()
    c.moveTo(topPts[a][0], topPts[a][1])
    c.lineTo(topPts[b][0], topPts[b][1])
    c.lineTo(botPts[b][0], botPts[b][1])
    c.lineTo(botPts[a][0], botPts[a][1])
    c.closePath()
    c.fillStyle = col
    c.fill()
  }

  c.strokeStyle = 'rgba(255,250,238,0.22)'
  c.lineWidth = 0.85
  c.beginPath()
  c.moveTo(topPts[0][0], topPts[0][1])
  c.lineTo(topPts[1][0], topPts[1][1])
  c.lineTo(topPts[2][0], topPts[2][1])
  c.lineTo(topPts[3][0], topPts[3][1])
  c.stroke()

  if (isTop) {
    tracePoly(c, topPts)
    const g = c.createLinearGradient(
      cx - safeR * 0.6,
      cy - safeT - safeR * yScale,
      cx + safeR * 0.6,
      cy - safeT + safeR * yScale,
    )
    g.addColorStop(0, pal.hi)
    g.addColorStop(1, pal.hex)
    c.fillStyle = g
    c.fill()
    c.strokeStyle = 'rgba(255,253,245,0.68)'
    c.lineWidth = 1.25
    c.stroke()

    if (showDetail) {
      const topCenterY = cy - safeT
      const embR = Math.max(4.5, safeR * 0.34)
      drawEmblem(c, pal.glyph, cx - safeR * 0.16, topCenterY, embR)

      if (runCount > 0) {
        const hot = runCount >= 7
        const bx = cx + safeR * 0.38
        const by = topCenterY + safeR * 0.04
        const bw = runCount >= 10 ? Math.max(18, safeR * 0.66) : Math.max(14, safeR * 0.52)
        const bh = Math.max(13, safeR * 0.48)
        roundRectPath(c, bx - bw / 2, by - bh / 2, bw, bh, bh / 2)
        c.fillStyle = hot ? '#ffe596' : 'rgba(28,20,10,0.82)'
        c.fill()
        c.strokeStyle = hot ? '#7d4805' : 'rgba(255,250,238,0.88)'
        c.lineWidth = 1.1
        c.stroke()
        c.fillStyle = hot ? '#4a2902' : '#fffdf6'
        c.font = `700 ${Math.max(9, Math.round(safeR * 0.35))}px ui-sans-serif,system-ui,-apple-system,sans-serif`
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(String(runCount), bx, by + 0.5)
      }
    }
  }
}

function drawHexStack(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  yScale: number,
  layerH: number,
  stack: readonly number[],
  highlightRing: string | null,
): void {
  if (!stack.length) return
  const maxVis = Math.min(stack.length, 12)
  const startIdx = stack.length - maxVis
  const run = topRunLen(stack)

  const shPts = hexVerts(cx + 1.5, cy + Math.min(6, 2 + maxVis * 0.45), r * 0.96, yScale)
  tracePoly(c, shPts)
  c.fillStyle = 'rgba(42,29,12,0.22)'
  c.fill()

  for (let i = 0; i < maxVis; i++) {
    const colIdx = stack[startIdx + i]
    const pal = HONEYCOMB_PALETTES[colIdx % HONEYCOMB_PALETTES.length] ?? HONEYCOMB_PALETTES[0]
    const isTop = i === maxVis - 1
    const baseY = cy - i * layerH
    drawHexWafer(c, cx, baseY, r * 0.92, yScale, layerH + 1, pal, isTop, true, run)
  }

  if (highlightRing) {
    const topY = cy - (maxVis - 1) * layerH - (layerH + 1)
    const ringPts = hexVerts(cx, topY, r * 0.98, yScale)
    tracePoly(c, ringPts)
    c.strokeStyle = highlightRing
    c.lineWidth = 2.4
    c.stroke()
  }
}

/* ==================== MAIN 2.5D STAGE DRAW ==================== */

export function drawHoneycombStage(input: DrawHoneycombStageInput): { readonly needsMore: boolean } {
  const {
    ctx: c,
    layout: L,
    dpr,
    now,
    state,
    selectedTray,
    selectedBoardCell,
    drag,
    kbActive,
    kbCell,
    hint,
    reduced,
    anims,
  } = input
  const r = L.hexR
  const ys = L.yScale
  const lh = L.layerH

  c.save()
  c.scale(dpr, dpr)

  // 1. Warm botanical honey-parchment backdrop
  c.fillStyle = '#faf5e8'
  c.fillRect(0, 0, L.stageW, L.stageH)
  const bg = c.createRadialGradient(
    L.stageW * 0.5,
    L.trayTop * 0.46,
    18,
    L.stageW * 0.5,
    L.trayTop * 0.5,
    Math.max(L.stageW, L.stageH) * 0.72,
  )
  bg.addColorStop(0, 'rgba(255,252,242,0.84)')
  bg.addColorStop(1, 'rgba(222,208,175,0.34)')
  c.fillStyle = bg
  c.fillRect(0, 0, L.stageW, L.stageH)

  const hoverCell = drag ? drag.hoverCell : kbActive ? kbCell : -1
  const activeSlot = drag ? drag.slotIdx : selectedTray
  const activeStack = activeSlot >= 0 && state.tray[activeSlot] ? state.tray[activeSlot] : null
  const activeTopCol = activeStack ? topColor(activeStack) : -1

  // 2. Honeycomb base sockets (recessed parchment-wax cells + frost-locked hexes)
  for (let i = 0; i < state.cells.length; i++) {
    const cell = state.cells[i]
    const p = L.cellPos[i]
    if (!p) continue
    const isHover = hoverCell === i && cell.locked === 0 && cell.stack.length === 0 && activeStack !== null
    const isHintTarget = hint !== null && hint.cellIdx === i && cell.locked === 0 && cell.stack.length === 0
    const pts = hexVerts(p.x, p.y, r * 0.94, ys)

    const basePts = hexVerts(p.x, p.y + 3, r * 0.94, ys)
    tracePoly(c, basePts)
    c.fillStyle = cell.locked > 0 ? '#a9becb' : '#d2c29d'
    c.fill()

    tracePoly(c, pts)
    if (cell.locked > 0) {
      c.fillStyle = '#d7e6ef'
      c.fill()
      c.strokeStyle = '#7fa1b5'
      c.lineWidth = 1.4
      c.stroke()
      drawFrostEmblem(c, p.x, p.y, r * 0.36)
    } else {
      c.fillStyle = isHover ? '#fff3cf' : isHintTarget ? '#fcebc0' : '#efe6cf'
      c.fill()
      c.strokeStyle = isHover || isHintTarget ? '#c97b12' : '#c6b48c'
      c.lineWidth = isHover || isHintTarget ? 2.3 : 1.25
      c.stroke()
    }

    if (kbActive && kbCell === i) {
      const kPts = hexVerts(p.x, p.y, r * 0.99, ys)
      tracePoly(c, kPts)
      c.strokeStyle = '#8c4c00'
      c.lineWidth = 2.4
      c.stroke()
    }
  }

  // Match preview lines when hovering an empty hex with a matching adjacent top color
  if (hoverCell >= 0 && activeTopCol >= 0) {
    const hc = state.cells[hoverCell]
    const hp = L.cellPos[hoverCell]
    if (hc && hp && hc.locked === 0 && hc.stack.length === 0) {
      const pal = HONEYCOMB_PALETTES[activeTopCol % HONEYCOMB_PALETTES.length] ?? HONEYCOMB_PALETTES[0]
      for (let k = 0; k < hc.neighbors.length; k++) {
        const nbId = hc.neighbors[k]
        const nb = state.cells[nbId]
        const np = L.cellPos[nbId]
        if (nb && np && nb.locked === 0 && nb.stack.length > 0 && topColor(nb.stack) === activeTopCol) {
          c.save()
          c.strokeStyle = pal.hi
          c.lineWidth = 3
          c.setLineDash([5, 4])
          c.beginPath()
          c.moveTo(hp.x, hp.y)
          c.lineTo(np.x, np.y)
          c.stroke()
          c.restore()
        }
      }
    }
  }

  // 3. Painter's-order 2.5D hex stacks (cells already sorted back-to-front by screen Y)
  for (let i = 0; i < state.cells.length; i++) {
    const cell = state.cells[i]
    if (cell.locked > 0 || cell.stack.length === 0) continue
    const p = L.cellPos[i]
    if (!p) continue
    const ring = selectedBoardCell === i ? '#c93852' : null
    drawHexStack(c, p.x, p.y, r, ys, lh, cell.stack, ring)
  }

  // 4. Recessed Botanical 3-Stack Tray Shelf
  roundRectPath(c, L.trayX, L.trayTop + 4, L.trayW, L.trayH - 10, 14)
  c.fillStyle = '#eee4cb'
  c.fill()
  c.strokeStyle = '#cbb992'
  c.lineWidth = 1.4
  c.stroke()

  const tr = L.trayR
  const tLh = Math.max(3.5, Math.min(5.5, Math.round(tr * 0.19 * 2) / 2))
  for (let slot = 0; slot < 3; slot++) {
    const s = L.traySlots[slot]
    const isSel = selectedTray === slot && state.tray[slot] !== null
    const isHintSlot = hint !== null && hint.slotIdx === slot && state.tray[slot] !== null
    const isDragged = drag !== null && drag.slotIdx === slot && drag.moved

    const padPts = hexVerts(s.x, s.y + 4, tr * 0.98, ys)
    tracePoly(c, padPts)
    c.fillStyle = isSel || isHintSlot ? '#fae4ab' : '#e2d4b3'
    c.fill()
    c.strokeStyle = isSel || isHintSlot ? '#c97b12' : '#c4b189'
    c.lineWidth = isSel || isHintSlot ? 2.2 : 1.1
    c.stroke()

    c.fillStyle = isSel || isHintSlot ? '#6b3b03' : '#7a694e'
    c.font = '700 10px ui-sans-serif,system-ui,-apple-system,sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(String(slot + 1), s.x, L.trayTop + L.trayH - 11)

    const stack = state.tray[slot]
    if (stack && !isDragged) {
      drawHexStack(c, s.x, s.y, tr, ys, tLh, stack, isSel || isHintSlot ? '#d98614' : null)
    }
  }

  // Hint guide connector arc (tray slot -> target empty hex)
  if (hint && state.tray[hint.slotIdx] && L.cellPos[hint.cellIdx]) {
    const sPos = L.traySlots[hint.slotIdx]
    const tPos = L.cellPos[hint.cellIdx]
    const pulse = reduced ? 1 : 0.65 + 0.35 * Math.sin(Math.max(0, now) * 0.006)
    c.save()
    c.globalAlpha = pulse
    c.strokeStyle = '#c97b12'
    c.lineWidth = 2.6
    c.setLineDash([6, 5])
    c.beginPath()
    c.moveTo(sPos.x, sPos.y - tr * 0.5)
    c.quadraticCurveTo((sPos.x + tPos.x) * 0.5, Math.min(sPos.y, tPos.y) - 18, tPos.x, tPos.y)
    c.stroke()
    c.restore()
  }

  let hasActiveAnims = false

  // 5. Animated Flip-Arc Wafers (Wave 14 safe: skip future stagger cleanly, clamp dt >= 0)
  for (let i = anims.flyers.length - 1; i >= 0; i--) {
    const f = anims.flyers[i]
    if (now < f.t0) {
      hasActiveAnims = true
      continue
    }
    const dt = Math.max(0, now - f.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, f.dur)))
    if (p >= 1) {
      anims.flyers.splice(i, 1)
      continue
    }
    hasActiveAnims = true
    const ease = 1 - Math.pow(1 - p, 3)
    const arcLift = Math.sin(p * Math.PI) * Math.min(28, Math.max(14, r * 0.85))
    const x = f.fromX + (f.toX - f.fromX) * ease
    const y = f.fromY + (f.toY - f.fromY) * ease - arcLift
    const pal = HONEYCOMB_PALETTES[f.color % HONEYCOMB_PALETTES.length] ?? HONEYCOMB_PALETTES[0]
    const flipScale = 0.65 + 0.35 * Math.abs(Math.cos(p * Math.PI))
    drawHexWafer(c, x, y, f.size, ys * flipScale, lh + 1, pal, true, false, 0)
  }

  // 6. Shockwave Rings (clamped dt >= 0, radius >= 0.5)
  for (let i = anims.rings.length - 1; i >= 0; i--) {
    const rg = anims.rings[i]
    const dt = Math.max(0, now - rg.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, rg.dur)))
    if (p >= 1) {
      anims.rings.splice(i, 1)
      continue
    }
    hasActiveAnims = true
    const rad = Math.max(0.5, rg.r0 + (rg.r1 - rg.r0) * p)
    c.save()
    c.globalAlpha = Math.max(0, 1 - p) * 0.72
    c.strokeStyle = rg.color
    c.lineWidth = Math.max(1, 3.2 * (1 - p))
    c.beginPath()
    c.ellipse(rg.x, rg.y, rad, Math.max(0.5, rad * ys), 0, 0, Math.PI * 2)
    c.stroke()
    c.restore()
  }

  // 7. Honey-Petal Burst Particles (clamped dt >= 0, radius >= 0.4)
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    const dt = Math.max(0, now - pt.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, pt.dur)))
    if (p >= 1) {
      anims.particles.splice(i, 1)
      continue
    }
    hasActiveAnims = true
    const sec = dt / 1000
    const px = pt.x + pt.vx * sec
    const py = pt.y + pt.vy * sec + 170 * sec * sec
    const rad = Math.max(0.4, pt.r * (1 - p * 0.45))
    c.save()
    c.globalAlpha = Math.max(0, 1 - p)
    c.fillStyle = pt.color
    c.beginPath()
    c.arc(px, py, rad, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }

  // 8. Floating Combo / Score Popups (clamped dt >= 0)
  for (let i = anims.popups.length - 1; i >= 0; i--) {
    const pop = anims.popups[i]
    const dt = Math.max(0, now - pop.t0)
    const p = Math.min(1, Math.max(0, dt / Math.max(1, pop.dur)))
    if (p >= 1) {
      anims.popups.splice(i, 1)
      continue
    }
    hasActiveAnims = true
    c.save()
    c.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8))
    c.font = '800 14px ui-sans-serif,system-ui,-apple-system,sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const py = pop.y - p * 28
    c.lineWidth = 3.4
    c.strokeStyle = 'rgba(255,253,245,0.92)'
    c.strokeText(pop.text, pop.x, py)
    c.fillStyle = pop.color
    c.fillText(pop.text, pop.x, py)
    c.restore()
  }

  // 9. Actively Dragged Floating 2.5D Stack
  if (drag && drag.moved && state.tray[drag.slotIdx]) {
    hasActiveAnims = true
    drawHexStack(c, drag.x, drag.y - 16, r * 0.96, ys, lh, state.tray[drag.slotIdx]!, '#f2b53d')
  }

  c.restore()
  const needsMore = hasActiveAnims || (hint !== null && !reduced)
  return { needsMore }
}
