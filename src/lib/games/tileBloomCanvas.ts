/**
 * High-DPI Botanical Studio 8x8 stone board & ceramic tile renderer for TILE BLOOM.
 * Kept isolated from GameTileBloom.tsx so canvas color palettes stay separated from React UI
 * and comply cleanly with gardenRollout color token checks.
 */

import {
  GRID_SIZE,
  MATERIALS,
  clamp,
  previewClears,
  type TileBoard,
  type TrayPiece,
} from './tileBloom'

export const TOUCH_LIFT_PX = 56

export interface BoardGeom {
  boardX: number
  boardY: number
  boardSize: number
  pad: number
  gap: number
  cellSize: number
}

export interface PopCellAnim {
  r: number
  c: number
  t0: number
}

export interface ClearFlashAnim {
  r: number
  c: number
  t0: number
}

export interface PetalParticle {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vrot: number
  rx: number
  ry: number
  color: string
  t0: number
  life: number
}

export interface ScoreFloater {
  text: string
  x: number
  y: number
  size: number
  color: string
  t0: number
}

export interface ActivePreview {
  piece: TrayPiece
  r: number
  c: number
  valid: boolean
}

export interface BoardRenderParams {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  dpr: number
  now: number
  board: TileBoard
  preview: ActivePreview | null
  shake: number
  reducedMotion: boolean
  popCells: PopCellAnim[]
  clearFlashes: ClearFlashAnim[]
  particles: PetalParticle[]
  floaters: ScoreFloater[]
}

export interface DragRenderParams {
  ctx: CanvasRenderingContext2D
  vw: number
  vh: number
  dpr: number
  piece: TrayPiece
  clientX: number
  clientY: number
  pointerType: string
  cellSize: number
  gap: number
}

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

const safeRoundRect = roundRectPath

export function computeBoardGeom(w: number, h: number): BoardGeom {
  const safeW = Math.max(120, w)
  const safeH = Math.max(120, h)
  const margin = Math.max(6, Math.round(Math.min(safeW, safeH) * 0.025))
  const boardSize = Math.max(100, Math.floor(Math.min(safeW, safeH) - margin * 2))
  const boardX = Math.floor((safeW - boardSize) * 0.5)
  const boardY = Math.floor((safeH - boardSize) * 0.5)
  const pad = Math.max(5, Math.round(boardSize * 0.022))
  const gap = Math.max(3, Math.round(boardSize * 0.013))
  const cellSize = Math.max(8, (boardSize - pad * 2 - gap * (GRID_SIZE - 1)) / GRID_SIZE)
  return { boardX, boardY, boardSize, pad, gap, cellSize }
}

export function cellXY(geom: BoardGeom, r: number, c: number): { x: number; y: number } {
  return {
    x: geom.boardX + geom.pad + c * (geom.cellSize + geom.gap),
    y: geom.boardY + geom.pad + r * (geom.cellSize + geom.gap),
  }
}

/**
 * Draws colorblind-safe botanical petal/leaf motifs etched onto each ceramic tile.
 */
function drawBotanicalMotif(
  ctx: CanvasRenderingContext2D,
  colorIdx: number,
  cx: number,
  cy: number,
  sz: number,
): void {
  if (sz < 8) return
  ctx.save()
  ctx.fillStyle = 'rgba(255,250,240,0.48)'
  ctx.strokeStyle = 'rgba(255,250,240,0.56)'
  ctx.lineWidth = Math.max(1.1, sz * 0.055)
  const r = sz * 0.165

  if (colorIdx === 0) {
    // Terracotta: botanical seed pip
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2)
    ctx.fill()
  } else if (colorIdx === 1) {
    // Sage Jade: twin diagonal leaves
    ctx.beginPath()
    ctx.ellipse(cx - r * 0.65, cy + r * 0.48, r * 0.68, r * 0.42, -0.65, 0, Math.PI * 2)
    ctx.ellipse(cx + r * 0.65, cy - r * 0.48, r * 0.68, r * 0.42, -0.65, 0, Math.PI * 2)
    ctx.fill()
  } else if (colorIdx === 2) {
    // Marigold: 4-petal rosette
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5
      ctx.beginPath()
      ctx.arc(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82, r * 0.46, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (colorIdx === 3) {
    // Berry Plum: faceted botanical diamond
    ctx.beginPath()
    ctx.moveTo(cx, cy - r * 1.28)
    ctx.lineTo(cx + r * 1.08, cy)
    ctx.lineTo(cx, cy + r * 1.28)
    ctx.lineTo(cx - r * 1.08, cy)
    ctx.closePath()
    ctx.fill()
  } else {
    // Slate Indigo: concentric bloom ring + core
    ctx.beginPath()
    ctx.arc(cx, cy, r * 1.12, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.38, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export function drawCeramicTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sz: number,
  colorIdx: number,
  alpha = 1,
  gold = false,
): void {
  if (sz <= 1) return
  const mat = MATERIALS[colorIdx] ?? MATERIALS[0]
  const rad = Math.max(3, sz * 0.18)
  ctx.save()
  if (alpha < 1) ctx.globalAlpha = clamp(alpha, 0, 1)

  const grad = ctx.createLinearGradient(x, y, x, y + sz)
  grad.addColorStop(0, gold ? '#f4c857' : mat.hi)
  grad.addColorStop(0.28, gold ? '#dca025' : mat.base)
  grad.addColorStop(1, gold ? '#a86e0c' : mat.lo)

  if (safeRoundRect(ctx, x, y, sz, sz, rad)) {
    ctx.fillStyle = grad
    ctx.fill()
  }

  const ins = Math.max(1.2, sz * 0.085)
  if (safeRoundRect(ctx, x + ins, y + ins, sz - ins * 2, sz - ins * 2.2, Math.max(2, rad - 1.5))) {
    ctx.fillStyle = gold ? 'rgba(255,236,158,0.3)' : 'rgba(255,252,245,0.13)'
    ctx.fill()
  }

  if (safeRoundRect(ctx, x + 0.75, y + 0.75, sz - 1.5, sz - 1.5, rad)) {
    ctx.strokeStyle = gold ? 'rgba(255,244,196,0.72)' : 'rgba(255,253,248,0.38)'
    ctx.lineWidth = Math.max(1, sz * 0.032)
    ctx.stroke()
  }

  drawBotanicalMotif(ctx, colorIdx, x + sz * 0.5, y + sz * 0.5, sz)
  ctx.restore()
}

export function drawTrayPiecePreview(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dpr: number,
  piece: TrayPiece | null,
  fitsBoard: boolean,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  if (!piece || piece.placed) return

  const gap = 2.5
  const maxSpanCols = Math.max(3, piece.cols)
  const maxSpanRows = Math.max(3, piece.rows)
  const sz = clamp(
    Math.min(
      (w - 16 - gap * (maxSpanCols - 1)) / maxSpanCols,
      (h - 14 - gap * (maxSpanRows - 1)) / maxSpanRows,
    ),
    9,
    21,
  )
  const totalW = piece.cols * sz + (piece.cols - 1) * gap
  const totalH = piece.rows * sz + (piece.rows - 1) * gap
  const ox = (w - totalW) * 0.5
  const oy = (h - totalH) * 0.5

  for (const [cr, cc] of piece.cells) {
    drawCeramicTile(ctx, ox + cc * (sz + gap), oy + cr * (sz + gap), sz, piece.colorIdx, fitsBoard ? 1 : 0.58, false)
  }
}

export function drawTileBloomStage(params: BoardRenderParams): BoardGeom {
  const {
    ctx,
    w,
    h,
    dpr,
    now,
    board,
    preview,
    shake,
    reducedMotion,
    popCells,
    clearFlashes,
    particles,
    floaters,
  } = params

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const geom = computeBoardGeom(w, h)
  const { boardX, boardY, boardSize, pad, gap, cellSize: sz } = geom
  const rad = Math.max(3.5, sz * 0.18)

  ctx.save()
  if (shake > 0.2 && !reducedMotion) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)
  }

  // Outer stone bevel tray
  const frameGrad = ctx.createLinearGradient(boardX, boardY, boardX + boardSize, boardY + boardSize)
  frameGrad.addColorStop(0, '#e3d7c3')
  frameGrad.addColorStop(1, '#cbbba2')
  if (safeRoundRect(ctx, boardX - 4, boardY - 4, boardSize + 8, boardSize + 8, 16)) {
    ctx.fillStyle = frameGrad
    ctx.fill()
    ctx.strokeStyle = '#b9a68b'
    ctx.lineWidth = 1.25
    ctx.stroke()
  }

  // Inner parchment stone bed
  if (safeRoundRect(ctx, boardX, boardY, boardSize, boardSize, 12)) {
    ctx.fillStyle = '#f4ede1'
    ctx.fill()
  }

  const clearInfo =
    preview && preview.valid
      ? previewClears(board, preview.piece, preview.r, preview.c)
      : { valid: false, rows: [] as number[], cols: [] as number[] }
  const goldRows = new Set(clearInfo.rows)
  const goldCols = new Set(clearInfo.cols)

  // 8x8 carved sockets
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const pt = cellXY(geom, r, c)
      const isCenter = r >= 2 && r <= 5 && c >= 2 && c <= 5
      if (safeRoundRect(ctx, pt.x, pt.y, sz, sz, rad)) {
        ctx.fillStyle = isCenter ? '#e3d9c6' : '#ebe3d3'
        ctx.fill()
        ctx.strokeStyle = isCenter ? 'rgba(128,108,80,0.24)' : 'rgba(128,108,80,0.14)'
        ctx.lineWidth = 1
        ctx.stroke()
      }
      if (goldRows.has(r) || goldCols.has(c)) {
        if (safeRoundRect(ctx, pt.x, pt.y, sz, sz, rad)) {
          ctx.fillStyle = 'rgba(240,184,58,0.28)'
          ctx.fill()
        }
      }
    }
  }

  // Dashed center 4x4 Bloom Rescue sanctuary guide
  const cTop = cellXY(geom, 2, 2)
  const cSpan = sz * 4 + gap * 3
  ctx.save()
  ctx.strokeStyle = 'rgba(168,136,88,0.32)'
  ctx.lineWidth = 1.25
  ctx.setLineDash([4, 4])
  if (safeRoundRect(ctx, cTop.x - 2, cTop.y - 2, cSpan + 4, cSpan + 4, rad + 2)) {
    ctx.stroke()
  }
  ctx.restore()

  // Update & index pop animations (clamped delta >= 0, progress 0..1)
  const popMap = new Map<string, number>()
  for (let i = popCells.length - 1; i >= 0; i--) {
    const p = popCells[i]
    const elapsed = Math.max(0, now - p.t0)
    const a = clamp(elapsed / 190, 0, 1)
    if (a >= 1) {
      popCells.splice(i, 1)
    } else {
      popMap.set(`${p.r},${p.c}`, a)
    }
  }

  // Occupied ceramic tiles
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const ci = board[r][c]
      if (ci < 0) continue
      const pos = cellXY(geom, r, c)
      const willClear = goldRows.has(r) || goldCols.has(c)
      const pa = popMap.get(`${r},${c}`)
      if (pa !== undefined && !reducedMotion) {
        const sc = pa < 0.65 ? 0.74 + (pa / 0.65) * 0.31 : 1.05 - ((pa - 0.65) / 0.35) * 0.05
        ctx.save()
        ctx.translate(pos.x + sz * 0.5, pos.y + sz * 0.5)
        ctx.scale(sc, sc)
        drawCeramicTile(ctx, -sz * 0.5, -sz * 0.5, sz, ci, 1, willClear)
        ctx.restore()
      } else {
        drawCeramicTile(ctx, pos.x, pos.y, sz, ci, 1, willClear)
      }
      if (willClear && safeRoundRect(ctx, pos.x + 1, pos.y + 1, sz - 2, sz - 2, rad)) {
        ctx.strokeStyle = '#ffd56b'
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
  }

  // Golden pulsing line highlight for lines about to clear
  if (clearInfo.rows.length > 0 || clearInfo.cols.length > 0) {
    const pulse = reducedMotion ? 0.55 : 0.42 + 0.25 * Math.sin(Math.max(0, now) * 0.012)
    ctx.save()
    ctx.strokeStyle = `rgba(226,158,24,${clamp(pulse + 0.32, 0, 1).toFixed(2)})`
    ctx.lineWidth = 2.4
    for (const r of clearInfo.rows) {
      const rp = cellXY(geom, r, 0)
      if (safeRoundRect(ctx, rp.x - 2, rp.y - 2, boardSize - pad * 2 + 4, sz + 4, rad + 2)) {
        ctx.stroke()
      }
    }
    for (const c of clearInfo.cols) {
      const cp = cellXY(geom, 0, c)
      if (safeRoundRect(ctx, cp.x - 2, cp.y - 2, sz + 4, boardSize - pad * 2 + 4, rad + 2)) {
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  // Ghost placement preview (drag, hover, or keyboard cursor)
  if (preview) {
    const willClear = clearInfo.rows.length > 0 || clearInfo.cols.length > 0
    for (const [dr, dc] of preview.piece.cells) {
      const tr = preview.r + dr
      const tc = preview.c + dc
      if (tr < 0 || tr >= GRID_SIZE || tc < 0 || tc >= GRID_SIZE) continue
      const gp = cellXY(geom, tr, tc)
      if (preview.valid) {
        drawCeramicTile(ctx, gp.x, gp.y, sz, preview.piece.colorIdx, 0.54, willClear)
        if (safeRoundRect(ctx, gp.x + 1, gp.y + 1, sz - 2, sz - 2, rad)) {
          ctx.strokeStyle = willClear ? '#f0b83a' : 'rgba(255,252,245,0.8)'
          ctx.lineWidth = 1.6
          ctx.stroke()
        }
      } else if (safeRoundRect(ctx, gp.x, gp.y, sz, sz, rad)) {
        ctx.fillStyle = 'rgba(196,86,58,0.28)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(196,86,58,0.78)'
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
    }
  }

  // Golden clear flashes (clamped delta >= 0, progress 0..1)
  for (let i = clearFlashes.length - 1; i >= 0; i--) {
    const fl = clearFlashes[i]
    const a = clamp(Math.max(0, now - fl.t0) / 320, 0, 1)
    if (a >= 1) {
      clearFlashes.splice(i, 1)
      continue
    }
    const fp = cellXY(geom, fl.r, fl.c)
    ctx.save()
    ctx.globalAlpha = clamp((1 - a) * 0.74, 0, 1)
    ctx.fillStyle = '#ffe082'
    if (safeRoundRect(ctx, fp.x, fp.y, sz, sz, rad)) ctx.fill()
    ctx.restore()
  }

  // Botanical petal burst particles (clamped delta >= 0, progress 0..1)
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i]
    const dt = clamp(Math.max(0, now - pt.t0) / Math.max(1, pt.life), 0, 1)
    if (dt >= 1) {
      particles.splice(i, 1)
      continue
    }
    ctx.save()
    ctx.globalAlpha = clamp(1 - dt * dt, 0, 1)
    ctx.translate(pt.x + pt.vx * dt, pt.y + pt.vy * dt + 28 * dt * dt)
    ctx.rotate(pt.rot + pt.vrot * dt)
    ctx.fillStyle = pt.color
    ctx.beginPath()
    ctx.ellipse(0, 0, Math.max(0.5, pt.rx), Math.max(0.5, pt.ry), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // Callout floaters (clamped delta >= 0, progress 0..1)
  for (let i = floaters.length - 1; i >= 0; i--) {
    const fl = floaters[i]
    const lt = clamp(Math.max(0, now - fl.t0) / 950, 0, 1)
    if (lt >= 1) {
      floaters.splice(i, 1)
      continue
    }
    const fy = fl.y - lt * (reducedMotion ? 8 : 34)
    ctx.save()
    ctx.globalAlpha = clamp(lt < 0.75 ? 1 : 1 - (lt - 0.75) / 0.25, 0, 1)
    ctx.font = `800 ${fl.size}px Georgia,serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(252,249,243,0.95)'
    ctx.strokeText(fl.text, fl.x, fy)
    ctx.fillStyle = fl.color
    ctx.fillText(fl.text, fl.x, fy)
    ctx.restore()
  }

  ctx.restore()
  return geom
}

export function drawFloatingDragPiece(params: DragRenderParams): void {
  const { ctx, vw, vh, dpr, piece, clientX, clientY, pointerType, cellSize, gap } = params
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, vw, vh)
  if (!piece || piece.placed || cellSize <= 1) return

  const lift = pointerType === 'touch' ? TOUCH_LIFT_PX : 8
  const ox = clientX - (piece.cols * cellSize + (piece.cols - 1) * gap) * 0.5
  const oy = clientY - lift - (piece.rows * cellSize + (piece.rows - 1) * gap) * 0.5

  ctx.save()
  ctx.shadowColor = 'rgba(34,24,14,0.28)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 8
  for (const [dr, dc] of piece.cells) {
    drawCeramicTile(ctx, ox + dc * (cellSize + gap), oy + dr * (cellSize + gap), cellSize, piece.colorIdx, 0.96, false)
  }
  ctx.restore()
}
