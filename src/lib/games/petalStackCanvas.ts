/**
 * High-DPI Botanical Studio Canvas 2D renderer for PETAL STACK.
 *
 * Kept isolated from GamePetalStack.tsx so canvas color palettes remain separated
 * from React UI and comply cleanly with gardenRollout color token checks.
 *
 * Wave 14 Render-Loop Safety:
 * - roundRectPath guards w/h/r >= 0 and non-finite inputs.
 * - All animation time deltas are clamped >= 0 and progress values clamped to [0, 1].
 * - Supports 12 crisp colorblind-safe botanical vector emblems with instant layer depth cues.
 */

import {
  DOCK_CAP,
  SHELF_CAP,
  SYMBOLS,
  clamp,
  isTileFree,
  type PetalStackState,
  type PetalTile,
} from './petalStack'

export interface RectBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface PetalBoardLayout {
  readonly w: number
  readonly h: number
  readonly tileW: number
  readonly tileH: number
  readonly bevelH: number
  readonly liftY: number
  readonly liftX: number
  readonly boardX: number
  readonly boardY: number
  readonly shelfX: number
  readonly shelfY: number
  readonly shelfW: number
  readonly shelfH: number
  readonly shelfSlots: readonly RectBox[]
  readonly dockX: number
  readonly dockY: number
  readonly dockW: number
  readonly dockH: number
  readonly dockSlots: readonly RectBox[]
  readonly bottomClearance: number
}

export interface GlideAnim {
  readonly tileId: number
  readonly sym: number
  readonly sx: number
  readonly sy: number
  readonly sw: number
  readonly sh: number
  readonly tx: number
  readonly ty: number
  readonly tw: number
  readonly th: number
  readonly t0: number
  readonly dur: number
}

export interface FlashAnim {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly sym: number
  readonly t0: number
  readonly dur: number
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

export interface FloatText {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly t0: number
  readonly dur: number
}

export interface PetalAnimStore {
  glides: GlideAnim[]
  flashes: FlashAnim[]
  pops: PetalParticle[]
  floats: FloatText[]
  shakes: Record<number, number>
}

export interface PetalRenderParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: PetalBoardLayout
  readonly dpr: number
  readonly now: number
  readonly state: PetalStackState
  readonly hoverTileId: number
  readonly kbActive: boolean
  readonly kbTileId: number
  readonly anims: PetalAnimStore
}

const TAU = Math.PI * 2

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

export function computePetalLayout(
  rawW: number,
  rawH: number,
  tiles: readonly PetalTile[],
): PetalBoardLayout {
  const w = Math.max(240, Math.floor(Number.isFinite(rawW) ? rawW : 320))
  const h = Math.max(280, Math.floor(Number.isFinite(rawH) ? rawH : 360))

  const bottomClearance = Math.max(8, Math.round(h * 0.024))
  const dockH = Math.max(50, Math.min(68, Math.round(h * 0.165)))
  const dockY = h - bottomClearance - dockH
  const dockGap = Math.max(6, Math.round(h * 0.018))
  const shelfH = Math.max(38, Math.min(48, Math.round(h * 0.115)))
  const shelfY = dockY - dockGap - shelfH

  // 7-slot carved mahogany dock geometry
  const dockW = Math.min(w - 12, Math.max(264, Math.min(480, Math.round(dockH * 7.2))))
  const dockX = Math.round((w - dockW) / 2)
  const dockPadX = Math.max(6, Math.round(dockW * 0.022))
  const dockSlotGap = Math.max(3, Math.round(dockW * 0.011))
  const dSlotW = Math.max(24, Math.floor((dockW - dockPadX * 2 - dockSlotGap * (DOCK_CAP - 1)) / DOCK_CAP))
  const dSlotH = Math.max(26, Math.min(dockH - 10, Math.round(dSlotW * 1.1)))
  const dTotalW = dSlotW * DOCK_CAP + dockSlotGap * (DOCK_CAP - 1)
  const dStartX = Math.round(dockX + (dockW - dTotalW) / 2)
  const dSlotY = Math.round(dockY + (dockH - dSlotH) / 2)
  const dockSlots: RectBox[] = []
  for (let i = 0; i < DOCK_CAP; i++) {
    dockSlots.push({
      x: dStartX + i * (dSlotW + dockSlotGap),
      y: dSlotY,
      w: dSlotW,
      h: dSlotH,
    })
  }

  // 3-slot Rescue Holding Shelf geometry
  const sSlotW = Math.max(24, Math.min(dSlotW, Math.round((shelfH - 8) / 1.06)))
  const sSlotH = Math.max(24, Math.min(shelfH - 6, Math.round(sSlotW * 1.06)))
  const sGap = Math.max(7, dockSlotGap + 3)
  const shelfInnerW = sSlotW * SHELF_CAP + sGap * (SHELF_CAP - 1)
  const shelfW = Math.min(w - 20, Math.max(176, shelfInnerW + 26))
  const shelfX = Math.round((w - shelfW) / 2)
  const sStartX = Math.round(shelfX + (shelfW - shelfInnerW) / 2)
  const sSlotY = Math.round(shelfY + (shelfH - sSlotH) / 2)
  const shelfSlots: RectBox[] = []
  for (let i = 0; i < SHELF_CAP; i++) {
    shelfSlots.push({
      x: sStartX + i * (sSlotW + sGap),
      y: sSlotY,
      w: sSlotW,
      h: sSlotH,
    })
  }

  // Layered Pyramid geometry
  let maxGx = 1
  let maxGy = 1
  let maxZ = 0
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]
    if (t.gx > maxGx) maxGx = t.gx
    if (t.gy > maxGy) maxGy = t.gy
    if (t.z > maxZ) maxZ = t.z
  }
  const spanX = maxGx + 1
  const spanY = maxGy + 1
  const pyrTop = Math.max(10, Math.round(h * 0.028))
  const pyrBot = shelfY - Math.max(8, Math.round(h * 0.022))
  const availW = Math.max(200, w - Math.max(18, w * 0.055))
  const availH = Math.max(120, pyrBot - pyrTop)

  const aspect = 1.1
  const byW = availW / (spanX + maxZ * 0.05 + 0.14)
  const byH = availH / (spanY * aspect + maxZ * 0.12 + 0.16)
  const tileW = Math.max(26, Math.min(62, Math.floor(Math.min(byW, byH))))
  const tileH = Math.round(tileW * aspect)
  const bevelH = Math.max(3, Math.round(tileH * 0.105))
  const liftY = Math.max(3, Math.round(tileH * 0.092))
  const liftX = Math.max(1.5, Math.round(tileW * 0.035))

  const pyrTotalW = spanX * tileW
  const pyrTotalH = spanY * tileH + bevelH
  const boardX = Math.round((w - pyrTotalW) / 2 + maxZ * liftX * 0.35)
  const boardY = Math.round(pyrTop + Math.max(0, (availH - pyrTotalH) / 2) + maxZ * liftY * 0.35)

  return {
    w,
    h,
    tileW,
    tileH,
    bevelH,
    liftY,
    liftX,
    boardX,
    boardY,
    shelfX,
    shelfY,
    shelfW,
    shelfH,
    shelfSlots,
    dockX,
    dockY,
    dockW,
    dockH,
    dockSlots,
    bottomClearance,
  }
}

export function getTileRect(layout: PetalBoardLayout, tile: PetalTile): RectBox {
  if (tile.loc === 'shelf' && tile.shelfSlot >= 0 && tile.shelfSlot < layout.shelfSlots.length) {
    return layout.shelfSlots[tile.shelfSlot]
  }
  return {
    x: layout.boardX + tile.gx * layout.tileW - tile.z * layout.liftX,
    y: layout.boardY + tile.gy * layout.tileH - tile.z * layout.liftY,
    w: layout.tileW,
    h: layout.tileH,
  }
}

export function hitTestPetalTile(
  layout: PetalBoardLayout,
  state: PetalStackState,
  cx: number,
  cy: number,
): number {
  // 1. Holding Shelf tiles first (always free)
  for (let s = 0; s < SHELF_CAP; s++) {
    const tid = state.shelf[s]
    if (tid === null) continue
    const r = layout.shelfSlots[s]
    if (!r) continue
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y - 4 && cy <= r.y + r.h + 4) {
      return tid
    }
  }

  // 2. Board pyramid tiles top-to-bottom (highest z first, then bottom-right first)
  const boardTiles: PetalTile[] = []
  for (let i = 0; i < state.tiles.length; i++) {
    if (state.tiles[i].loc === 'board') boardTiles.push(state.tiles[i])
  }
  boardTiles.sort((a, b) => b.z - a.z || b.gy - a.gy || b.gx - a.gx)
  for (let i = 0; i < boardTiles.length; i++) {
    const t = boardTiles[i]
    const r = getTileRect(layout, t)
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h + layout.bevelH) {
      return t.id
    }
  }
  return -1
}

/* ==================== 12 CRISP BOTANICAL VECTOR EMBLEMS ==================== */

function drawEmblem(
  c: CanvasRenderingContext2D,
  symId: number,
  cx: number,
  cy: number,
  rawR: number,
  dimmed: boolean,
): void {
  const r = Math.max(4, Number.isFinite(rawR) ? rawR : 10)
  const idx = ((symId % SYMBOLS.length) + SYMBOLS.length) % SYMBOLS.length
  const m = SYMBOLS[idx]
  const main = m.color
  const acc = m.accent

  const dot = (x: number, y: number, rad: number, col: string) => {
    if (rad <= 0) return
    c.fillStyle = col
    c.beginPath()
    c.arc(x, y, rad, 0, TAU)
    c.fill()
  }
  const ell = (x: number, y: number, rx: number, ry: number, rot: number, col: string) => {
    if (rx <= 0 || ry <= 0) return
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, rx, ry, rot, 0, TAU)
    c.fill()
  }

  c.save()
  c.translate(cx, cy)
  if (dimmed) c.globalAlpha = 0.56
  c.lineCap = 'round'
  c.lineJoin = 'round'

  if (idx === 0) {
    // Leaf
    c.fillStyle = main
    c.beginPath()
    c.moveTo(0, -r * 0.85)
    c.quadraticCurveTo(r * 0.82, -r * 0.15, 0, r * 0.82)
    c.quadraticCurveTo(-r * 0.82, -r * 0.15, 0, -r * 0.85)
    c.fill()
    c.strokeStyle = '#fbf7ec'
    c.lineWidth = Math.max(1.2, r * 0.12)
    c.beginPath()
    c.moveTo(0, -r * 0.58)
    c.lineTo(0, r * 0.72)
    c.moveTo(0, -r * 0.1)
    c.lineTo(r * 0.28, -r * 0.32)
    c.moveTo(0, r * 0.2)
    c.lineTo(-r * 0.28, -r * 0.02)
    c.stroke()
  } else if (idx === 1) {
    // Blossom
    for (let i = 0; i < 5; i++) {
      c.save()
      c.rotate(-Math.PI / 2 + (i * TAU) / 5)
      ell(0, -r * 0.44, r * 0.28, r * 0.4, 0, main)
      c.restore()
    }
    dot(0, 0, r * 0.24, '#f2bf38')
  } else if (idx === 2) {
    // Acorn
    ell(0, r * 0.18, r * 0.56, r * 0.62, 0, acc)
    c.fillStyle = main
    c.beginPath()
    c.arc(0, -r * 0.12, r * 0.64, Math.PI, 0)
    c.quadraticCurveTo(0, r * 0.06, -r * 0.64, -r * 0.12)
    c.fill()
    c.strokeStyle = main
    c.lineWidth = Math.max(1.8, r * 0.16)
    c.beginPath()
    c.moveTo(0, -r * 0.68)
    c.lineTo(r * 0.14, -r * 0.9)
    c.stroke()
  } else if (idx === 3) {
    // Mushroom
    c.fillStyle = '#e7d5bc'
    if (roundRectPath(c, -r * 0.24, 0, r * 0.48, r * 0.78, r * 0.18)) {
      c.fill()
      c.strokeStyle = '#9c7e5b'
      c.lineWidth = Math.max(1.0, r * 0.08)
      c.stroke()
    }
    c.fillStyle = main
    c.beginPath()
    c.arc(0, r * 0.1, r * 0.78, Math.PI, 0)
    c.closePath()
    c.fill()
    dot(-r * 0.28, -r * 0.25, r * 0.13, '#fff9ee')
    dot(r * 0.25, -r * 0.18, r * 0.11, '#fff9ee')
    dot(0, -r * 0.46, r * 0.1, '#fff9ee')
  } else if (idx === 4) {
    // Sun
    c.fillStyle = main
    for (let i = 0; i < 8; i++) {
      c.save()
      c.rotate((i * Math.PI) / 4)
      c.beginPath()
      c.moveTo(-r * 0.15, -r * 0.5)
      c.lineTo(0, -r * 0.9)
      c.lineTo(r * 0.15, -r * 0.5)
      c.closePath()
      c.fill()
      c.restore()
    }
    dot(0, 0, r * 0.44, main)
    dot(0, 0, r * 0.24, acc)
  } else if (idx === 5) {
    // Crescent
    c.fillStyle = main
    c.beginPath()
    c.arc(-r * 0.06, 0, r * 0.72, 0.35 * Math.PI, 1.65 * Math.PI, false)
    c.arc(r * 0.26, -r * 0.08, r * 0.56, 1.5 * Math.PI, 0.5 * Math.PI, true)
    c.closePath()
    c.fill()
    const sx = r * 0.42
    const sy = -r * 0.3
    const sr = r * 0.22
    c.fillStyle = '#d48715'
    c.beginPath()
    c.moveTo(sx, sy - sr)
    c.lineTo(sx + sr * 0.32, sy - sr * 0.32)
    c.lineTo(sx + sr, sy)
    c.lineTo(sx + sr * 0.32, sy + sr * 0.32)
    c.lineTo(sx, sy + sr)
    c.lineTo(sx - sr * 0.32, sy + sr * 0.32)
    c.lineTo(sx - sr, sy)
    c.lineTo(sx - sr * 0.32, sy - sr * 0.32)
    c.closePath()
    c.fill()
  } else if (idx === 6) {
    // Droplet
    c.fillStyle = main
    c.beginPath()
    c.moveTo(0, -r * 0.85)
    c.bezierCurveTo(r * 0.74, -r * 0.02, r * 0.72, r * 0.82, 0, r * 0.82)
    c.bezierCurveTo(-r * 0.72, r * 0.82, -r * 0.74, -r * 0.02, 0, -r * 0.85)
    c.fill()
    c.strokeStyle = '#e7f8fc'
    c.lineWidth = Math.max(1.4, r * 0.13)
    c.beginPath()
    c.arc(-r * 0.14, r * 0.24, r * 0.28, Math.PI * 0.65, Math.PI * 1.12)
    c.stroke()
  } else if (idx === 7) {
    // Fern
    c.strokeStyle = main
    c.lineWidth = Math.max(1.6, r * 0.14)
    c.beginPath()
    c.moveTo(-r * 0.28, r * 0.82)
    c.quadraticCurveTo(-r * 0.15, 0, r * 0.3, -r * 0.8)
    c.stroke()
    for (let i = 0; i < 4; i++) {
      const t = i / 4
      const px = -r * 0.2 + t * r * 0.42
      const py = r * 0.48 - t * r * 1.02
      const len = r * (0.42 - t * 0.07)
      ell(px - len * 0.55, py - r * 0.06, len * 0.55, r * 0.14, -0.4, main)
      ell(px + len * 0.55, py + r * 0.05, len * 0.55, r * 0.14, 0.35, main)
    }
  } else if (idx === 8) {
    // Berry
    ell(-r * 0.22, -r * 0.54, r * 0.3, r * 0.14, -0.5, '#3c7a49')
    ell(r * 0.22, -r * 0.54, r * 0.3, r * 0.14, 0.5, '#3c7a49')
    const pts: readonly [number, number][] = [
      [-r * 0.3, 0],
      [r * 0.3, 0],
      [0, r * 0.42],
    ]
    for (const [bx, by] of pts) {
      dot(bx, by, r * 0.34, main)
      dot(bx - r * 0.1, by - r * 0.1, r * 0.1, acc)
    }
  } else if (idx === 9) {
    // Shell
    c.fillStyle = main
    c.beginPath()
    c.moveTo(0, r * 0.72)
    c.arc(0, r * 0.08, r * 0.76, Math.PI * 1.12, Math.PI * 1.88)
    c.closePath()
    c.fill()
    c.fillRect(-r * 0.28, r * 0.55, r * 0.56, r * 0.22)
    c.strokeStyle = '#fcf6ea'
    c.lineWidth = Math.max(1.1, r * 0.1)
    for (let i = -2; i <= 2; i++) {
      c.beginPath()
      c.moveTo(0, r * 0.62)
      c.lineTo(i * r * 0.27, -r * 0.52)
      c.stroke()
    }
  } else if (idx === 10) {
    // Feather
    c.save()
    c.rotate(0.58)
    c.fillStyle = main
    c.beginPath()
    c.moveTo(0, -r * 0.88)
    c.quadraticCurveTo(r * 0.48, -r * 0.1, 0, r * 0.56)
    c.quadraticCurveTo(-r * 0.48, -r * 0.1, 0, -r * 0.88)
    c.fill()
    c.strokeStyle = '#fcf7eb'
    c.lineWidth = Math.max(1.2, r * 0.11)
    c.beginPath()
    c.moveTo(0, -r * 0.7)
    c.lineTo(0, r * 0.88)
    c.stroke()
    c.strokeStyle = main
    c.lineWidth = Math.max(1.4, r * 0.12)
    c.beginPath()
    c.moveTo(0, r * 0.52)
    c.lineTo(0, r * 0.88)
    c.stroke()
    c.restore()
  } else {
    // Honey (triple-cell honeycomb)
    const hr = r * 0.37
    const hexes: readonly [number, number][] = [
      [0, -hr * 0.82],
      [-hr * 0.88, hr * 0.68],
      [hr * 0.88, hr * 0.68],
    ]
    for (const [hx, hy] of hexes) {
      c.beginPath()
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3
        const px = hx + Math.cos(a) * hr
        const py = hy + Math.sin(a) * hr
        if (k === 0) c.moveTo(px, py)
        else c.lineTo(px, py)
      }
      c.closePath()
      c.fillStyle = acc
      c.fill()
      c.strokeStyle = main
      c.lineWidth = Math.max(1.4, r * 0.13)
      c.stroke()
    }
  }
  c.restore()
}

/* ==================== 2.5D IVORY & MAHOGANY TILE RENDERING ==================== */

interface DrawTileOpts {
  free?: boolean
  hover?: boolean
  focused?: boolean
  inDock?: boolean
  flash?: number
}

function drawTile(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  symId: number,
  opts: DrawTileOpts,
): void {
  if (w <= 2 || h <= 2) return
  const free = opts.free !== false
  const hover = Boolean(opts.hover)
  const focused = Boolean(opts.focused)
  const flash = opts.flash ?? 0
  const bevel = Math.max(3, Math.round(h * 0.105))
  const rad = Math.max(5, Math.round(w * 0.16))
  const liftHover = free && hover ? -2.2 : 0
  const dy = y + liftHover

  c.save()

  // Soft cast shadow onto lower layers
  if (!opts.inDock) {
    c.fillStyle = free ? 'rgba(48,30,14,0.22)' : 'rgba(48,30,14,0.14)'
    if (roundRectPath(c, x + 2.2, dy + bevel + 2.2, w, h, rad)) c.fill()
  }

  // 2.5D extruded birch/mahogany lower wood bevel
  const woodGrad = c.createLinearGradient(x, dy + h - 4, x, dy + h + bevel)
  woodGrad.addColorStop(0, free ? '#b88e5f' : '#8a6d4d')
  woodGrad.addColorStop(1, free ? '#7c522d' : '#5e442c')
  c.fillStyle = woodGrad
  if (roundRectPath(c, x, dy + bevel, w, h, rad)) c.fill()

  // Warm ivory top face
  const faceGrad = c.createLinearGradient(x, dy, x, dy + h)
  if (flash > 0) {
    faceGrad.addColorStop(0, '#fff9df')
    faceGrad.addColorStop(1, '#f5d682')
  } else if (free) {
    faceGrad.addColorStop(0, '#fffefb')
    faceGrad.addColorStop(1, '#f3e9d6')
  } else {
    faceGrad.addColorStop(0, '#cfc2ac')
    faceGrad.addColorStop(1, '#b6a58c')
  }
  c.fillStyle = faceGrad
  if (roundRectPath(c, x, dy, w, h, rad)) {
    c.fill()
    c.strokeStyle = flash > 0 ? '#c48420' : free ? '#c9b493' : '#968369'
    c.lineWidth = flash > 0 ? 2 : 1.1
    c.stroke()
  }

  // Inner top specular sheen on FREE tiles
  if (free && w > 8 && h > 8) {
    c.strokeStyle = 'rgba(255,255,255,0.78)'
    c.lineWidth = 1
    if (roundRectPath(c, x + 1.5, dy + 1.5, w - 3, h - 3, Math.max(3, rad - 1.5))) {
      c.stroke()
    }
  }

  // Crisp botanical emblem
  drawEmblem(c, symId, x + w / 2, dy + h / 2, Math.min(w, h) * 0.34, !free)

  // Dimmed veil on covered lower tiles
  if (!free) {
    c.fillStyle = 'rgba(54,38,22,0.16)'
    if (roundRectPath(c, x, dy, w, h, rad)) c.fill()
  }

  // Keyboard focus gold dashed ring
  if (focused) {
    c.strokeStyle = '#c48420'
    c.lineWidth = 2.4
    c.setLineDash([4, 3])
    if (roundRectPath(c, x - 3, dy - 3, w + 6, h + bevel + 5, rad + 3)) {
      c.stroke()
    }
    c.setLineDash([])
  }

  c.restore()
}

export function spawnTripleBurst(
  anims: PetalAnimStore,
  layout: PetalBoardLayout,
  slotStart: number,
  symId: number,
  points: number,
  streak: number,
  now: number,
  reducedMotion: boolean,
): void {
  if (reducedMotion) return
  const meta = SYMBOLS[((symId % SYMBOLS.length) + SYMBOLS.length) % SYMBOLS.length]
  let cxSum = 0
  for (let k = 0; k < 3; k++) {
    const sl = layout.dockSlots[Math.min(DOCK_CAP - 1, Math.max(0, slotStart + k))]
    if (!sl) continue
    anims.flashes.push({ x: sl.x, y: sl.y, w: sl.w, h: sl.h, sym: symId, t0: now, dur: 220 })
    cxSum += sl.x + sl.w / 2
    for (let p = 0; p < 7; p++) {
      const ang = (TAU * p) / 7 + ((p * 0.37) % 0.5)
      const spd = 28 + ((p * 17) % 42)
      anims.pops.push({
        x: sl.x + sl.w / 2,
        y: sl.y + sl.h / 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        r: 3.6 + (p % 3) * 1.1,
        rot: p * 0.9,
        color: p % 2 === 0 ? meta.accent : '#e8b648',
        t0: now,
        dur: 480,
      })
    }
  }
  anims.floats.push({
    x: cxSum / 3,
    y: layout.dockY - 8,
    text: `+${points}${streak > 1 ? ` · ×${streak}!` : ''}`,
    t0: now,
    dur: 760,
  })
}

export function drawPetalStackStage(params: PetalRenderParams): { needsMore: boolean } {
  const { ctx: c, layout: L, dpr, now, state, hoverTileId, kbActive, kbTileId, anims } = params
  const { w, h } = L

  c.save()
  c.scale(dpr, dpr)
  c.clearRect(0, 0, w, h)

  // Warm sunlit parchment studio surface
  const bgGrad = c.createLinearGradient(0, 0, 0, h)
  bgGrad.addColorStop(0, '#fdfbf5')
  bgGrad.addColorStop(0.72, '#f5efe2')
  bgGrad.addColorStop(1, '#ede3cf')
  c.fillStyle = bgGrad
  c.fillRect(0, 0, w, h)

  // Subtle botanical table inlay border
  c.strokeStyle = 'rgba(138,112,80,0.12)'
  c.lineWidth = 1
  if (roundRectPath(c, 6, 6, w - 12, h - 12, 12)) c.stroke()

  // 1. Holding Shelf (3-slot brass-inlaid tray above dock)
  const shelfHasTiles = state.shelf.some((id) => id !== null)
  c.save()
  c.fillStyle = shelfHasTiles ? 'rgba(235,213,167,0.48)' : 'rgba(196,177,145,0.18)'
  c.strokeStyle = shelfHasTiles ? '#c49034' : 'rgba(164,142,112,0.44)'
  c.lineWidth = shelfHasTiles ? 1.5 : 1
  if (roundRectPath(c, L.shelfX, L.shelfY, L.shelfW, L.shelfH, 10)) {
    c.fill()
    c.stroke()
  }

  for (let i = 0; i < SHELF_CAP; i++) {
    const sl = L.shelfSlots[i]
    if (!sl) continue
    c.fillStyle = 'rgba(104,76,46,0.08)'
    if (roundRectPath(c, sl.x, sl.y, sl.w, sl.h, 6)) c.fill()
  }

  if (!shelfHasTiles) {
    c.fillStyle = 'rgba(104,84,60,0.62)'
    c.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('RESCUE HOLDING SHELF', L.shelfX + L.shelfW / 2, L.shelfY + L.shelfH / 2)
  }
  c.restore()

  // 2. 7-Slot Carved Mahogany Wooden Dock
  const dockDanger = state.dock.length >= 5
  c.save()
  c.shadowColor = 'rgba(42,24,10,0.22)'
  c.shadowBlur = 12
  c.shadowOffsetY = 3
  const dockGrad = c.createLinearGradient(L.dockX, L.dockY, L.dockX, L.dockY + L.dockH)
  dockGrad.addColorStop(0, '#6e4729')
  dockGrad.addColorStop(0.5, '#57351d')
  dockGrad.addColorStop(1, '#3e2412')
  c.fillStyle = dockGrad
  if (roundRectPath(c, L.dockX, L.dockY, L.dockW, L.dockH, 12)) c.fill()
  c.restore()

  c.save()
  c.strokeStyle = dockDanger ? '#e58e3c' : '#a87d4c'
  c.lineWidth = dockDanger ? 2.2 : 1.3
  if (roundRectPath(c, L.dockX + 1, L.dockY + 1, L.dockW - 2, L.dockH - 2, 11)) c.stroke()

  for (let i = 0; i < DOCK_CAP; i++) {
    const sl = L.dockSlots[i]
    if (!sl) continue
    c.fillStyle = 'rgba(26,14,6,0.34)'
    if (roundRectPath(c, sl.x, sl.y, sl.w, sl.h, 6)) {
      c.fill()
      c.strokeStyle = 'rgba(240,214,170,0.2)'
      c.lineWidth = 1
      c.stroke()
    }
  }
  c.restore()

  // 3. Layered Botanical Pyramid (z asc, gy asc, gx asc)
  const glidingIds = new Set<number>(anims.glides.map((g) => g.tileId))
  const boardTiles: PetalTile[] = []
  for (let i = 0; i < state.tiles.length; i++) {
    if (state.tiles[i].loc === 'board') boardTiles.push(state.tiles[i])
  }
  boardTiles.sort((a, b) => a.z - b.z || a.gy - b.gy || a.gx - b.gx)

  let hasActiveShakes = false
  let focusOverlay: { x: number; y: number; w: number; h: number } | null = null
  for (let i = 0; i < boardTiles.length; i++) {
    const t = boardTiles[i]
    const r = getTileRect(L, t)
    const free = isTileFree(t, state.tiles)
    let shakeX = 0
    const shakeStart = anims.shakes[t.id]
    if (typeof shakeStart === 'number') {
      const dt = Math.max(0, now - shakeStart)
      if (dt < 220) {
        shakeX = Math.sin(dt * 0.065) * 3.8 * (1 - dt / 220)
        hasActiveShakes = true
      } else {
        delete anims.shakes[t.id]
      }
    }
    drawTile(c, r.x + shakeX, r.y, r.w, r.h, t.sym, {
      free,
      hover: hoverTileId === t.id,
      focused: false,
    })
    if (kbActive && kbTileId === t.id) {
      focusOverlay = { x: r.x + shakeX, y: r.y, w: r.w, h: r.h }
    }
  }

  // 4. Holding Shelf Tiles (always FREE)
  for (let s = 0; s < SHELF_CAP; s++) {
    const tid = state.shelf[s]
    if (tid === null || glidingIds.has(tid)) continue
    const t = state.tiles[tid]
    const r = L.shelfSlots[s]
    if (!t || !r) continue
    drawTile(c, r.x, r.y - 2, r.w, r.h, t.sym, {
      free: true,
      hover: hoverTileId === t.id,
      focused: false,
    })
    if (kbActive && kbTileId === t.id) {
      focusOverlay = { x: r.x, y: r.y - 2, w: r.w, h: r.h }
    }
  }

  // Dedicated keyboard focus ring pass so it is never clipped by adjacent tiles
  if (focusOverlay) {
    const { x, y, w: fw, h: fh } = focusOverlay
    const bevel = Math.max(3, Math.round(fh * 0.105))
    const rad = Math.max(5, Math.round(fw * 0.16))
    c.save()
    c.strokeStyle = '#c48420'
    c.lineWidth = 2.4
    c.setLineDash([4, 3])
    if (roundRectPath(c, x - 3, y - 3, fw + 6, fh + bevel + 5, rad + 3)) {
      c.stroke()
    }
    c.setLineDash([])
    c.restore()
  }

  // 5. Dock Tiles
  for (let i = 0; i < state.dock.length; i++) {
    const tid = state.dock[i]
    if (glidingIds.has(tid)) continue
    const t = state.tiles[tid]
    const sl = L.dockSlots[i]
    if (!t || !sl) continue
    drawTile(c, sl.x, sl.y - 2, sl.w, sl.h, t.sym, {
      free: true,
      inDock: true,
    })
  }

  // 6. Active Parabolic Glide Animations (clamped progress [0, 1])
  const aliveGlides: GlideAnim[] = []
  for (let i = 0; i < anims.glides.length; i++) {
    const g = anims.glides[i]
    const dur = Math.max(1, g.dur)
    const p = clamp((now - g.t0) / dur, 0, 1)
    const e = 1 - Math.pow(1 - p, 3)
    const arc = Math.sin(p * Math.PI) * -20
    const gx = g.sx + (g.tx - g.sx) * e
    const gy = g.sy + (g.ty - g.sy) * e + arc
    const gw = g.sw + (g.tw - g.sw) * e
    const gh = g.sh + (g.th - g.sh) * e
    drawTile(c, gx, gy, gw, gh, g.sym, { free: true, inDock: true })
    if (p < 1) aliveGlides.push(g)
  }
  anims.glides = aliveGlides

  // 7. Triple-Clear Golden Flash Tiles
  const aliveFlashes: FlashAnim[] = []
  for (let i = 0; i < anims.flashes.length; i++) {
    const f = anims.flashes[i]
    const dur = Math.max(1, f.dur)
    const p = clamp((now - f.t0) / dur, 0, 1)
    c.save()
    c.globalAlpha = 1 - p
    const sc = 1 + p * 0.16
    c.translate(f.x + f.w / 2, f.y + f.h / 2)
    c.scale(sc, sc)
    drawTile(c, -f.w / 2, -f.h / 2, f.w, f.h, f.sym, { free: true, inDock: true, flash: 1 })
    c.restore()
    if (p < 1) aliveFlashes.push(f)
  }
  anims.flashes = aliveFlashes

  // 8. Botanical Petal Burst Particles
  const alivePops: PetalParticle[] = []
  for (let i = 0; i < anims.pops.length; i++) {
    const pt = anims.pops[i]
    const dur = Math.max(1, pt.dur)
    const p = clamp((now - pt.t0) / dur, 0, 1)
    const px = pt.x + pt.vx * p
    const py = pt.y + pt.vy * p + 42 * p * p
    c.save()
    c.globalAlpha = 1 - p
    c.translate(px, py)
    c.rotate(pt.rot + p * 4)
    c.fillStyle = pt.color
    c.beginPath()
    c.ellipse(0, 0, Math.max(0.5, pt.r), Math.max(0.5, pt.r * 0.56), 0, 0, TAU)
    c.fill()
    c.restore()
    if (p < 1) alivePops.push(pt)
  }
  anims.pops = alivePops

  // 9. Floating Score Popups
  const aliveFloats: FloatText[] = []
  for (let i = 0; i < anims.floats.length; i++) {
    const fl = anims.floats[i]
    const dur = Math.max(1, fl.dur)
    const p = clamp((now - fl.t0) / dur, 0, 1)
    c.save()
    c.globalAlpha = 1 - p * p
    c.font = '700 15px Georgia, "Times New Roman", serif'
    c.textAlign = 'center'
    c.fillStyle = '#8c5504'
    c.fillText(fl.text, fl.x, fl.y - p * 30)
    c.restore()
    if (p < 1) aliveFloats.push(fl)
  }
  anims.floats = aliveFloats

  c.restore()

  const needsMore =
    hasActiveShakes ||
    anims.glides.length > 0 ||
    anims.flashes.length > 0 ||
    anims.pops.length > 0 ||
    anims.floats.length > 0
  return { needsMore }
}
