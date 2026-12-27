/**
 * Botanical Mahjong — High-DPI 2.5D Shanghai Tile Board Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety invariants:
 * - Frame delta `dt` is clamped in `[0, 0.05]` and every effect elapsed delta is clamped `>= 0`.
 * - Progress values are clamped in `[0, 1]` and future-staggered items (`now < t0`) wait cleanly.
 * - Every rounded-rect width/height/radius is guarded `>= 0` and every circle radius `>= 0.5`.
 * - Pill/badge widths are dynamically computed from `ctx.measureText()` with generous padding.
 */

import { getFreeTiles, type MahjongState, type MahjongTile } from './botanicalMahjong'

const TAU = Math.PI * 2
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

export interface BoardBounds {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  readonly spanX: number
  readonly spanY: number
  readonly maxZ: number
}

export interface MahjongLayout {
  readonly stageW: number
  readonly stageH: number
  readonly b: BoardBounds
  readonly tw: number
  readonly th: number
  readonly dx: number
  readonly dy: number
  readonly ox: number
  readonly oy: number
  readonly boardW: number
  readonly boardH: number
  readonly leftGap: number
  readonly rightGap: number
  readonly bottomClearance: number
}

export interface MahjongRingAnim {
  readonly x: number
  readonly y: number
  readonly color: string
  readonly t0: number
  readonly dur: number
  readonly r0: number
  readonly r1: number
}

export interface MahjongParticleAnim {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly r: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface MahjongPopupAnim {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface MahjongAnimStore {
  shakeIds: number[]
  shakeT0: number
  rings: MahjongRingAnim[]
  particles: MahjongParticleAnim[]
  popups: MahjongPopupAnim[]
}

export interface DrawMahjongStageInput {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: MahjongLayout
  readonly dpr: number
  readonly now: number
  readonly dt: number
  readonly state: MahjongState
  readonly selectedId: number | null
  readonly cursorId: number | null
  readonly cursorVisible: boolean
  readonly canvasFocused: boolean
  readonly hintPair: readonly [number, number] | null
  readonly hintUntil: number
  readonly showFree: boolean
  readonly reduced: boolean
  readonly anims: MahjongAnimStore
}

export function computeBounds(tiles: readonly MahjongTile[]): BoardBounds {
  let minX = 999
  let maxX = -999
  let minY = 999
  let maxY = -999
  let maxZ = 0
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]
    if (t.x < minX) minX = t.x
    if (t.x + 2 > maxX) maxX = t.x + 2
    if (t.y < minY) minY = t.y
    if (t.y + 2 > maxY) maxY = t.y + 2
    if (t.z > maxZ) maxZ = t.z
  }
  if (minX > maxX) {
    return { minX: 0, maxX: 16, minY: 0, maxY: 12, spanX: 16, spanY: 12, maxZ: 0 }
  }
  return { minX, maxX, minY, maxY, spanX: maxX - minX, spanY: maxY - minY, maxZ }
}

export function computeMahjongLayout(
  stageW: number,
  stageH: number,
  tiles: readonly MahjongTile[],
): MahjongLayout {
  const w = Math.max(240, Math.floor(stageW))
  const h = Math.max(240, Math.floor(stageH))
  const b = computeBounds(tiles)
  const cols = Math.max(1, b.spanX / 2)
  const rows = Math.max(1, b.spanY / 2)

  const padX = w < 420 ? 6 : 14
  const topPad = 10
  const botPad = 24
  const availW = Math.max(180, w - padX * 2)
  const availH = Math.max(180, h - topPad - botPad)

  // Tile aspect ratio ~1 : 1.30; include 3D layer lift + bevel margin
  const aspect = w < 420 && cols >= 13 ? 1.34 : 1.28
  const zFactorX = (b.maxZ + 1) * 0.12
  const zFactorY = (b.maxZ + 1) * 0.105
  const maxTwByW = availW / (cols + zFactorX)
  const maxTwByH = availH / (rows * aspect + zFactorY)
  const tw = clamp(Math.floor(Math.min(maxTwByW, maxTwByH) * 2) / 2, 17, 56)
  const th = Math.round(tw * aspect * 2) / 2
  const dx = Math.max(2, Math.round(tw * (tw >= 34 ? 0.115 : 0.1) * 2) / 2)
  const dy = Math.max(2.5, Math.round(th * (tw >= 34 ? 0.095 : 0.085) * 2) / 2)

  const boardW = cols * tw + (b.maxZ + 1) * dx
  const boardH = rows * th + (b.maxZ + 1) * dy
  const ox = Math.floor((w - boardW) / 2 + b.maxZ * dx)
  const oy = Math.floor(topPad + (availH - boardH) / 2 + b.maxZ * dy)

  return {
    stageW: w,
    stageH: h,
    b,
    tw,
    th,
    dx,
    dy,
    ox,
    oy,
    boardW,
    boardH,
    leftGap: Math.max(0, ox - b.maxZ * dx),
    rightGap: Math.max(0, w - (ox + cols * tw + dx)),
    bottomClearance: Math.max(0, h - (oy + rows * th + dy)),
  }
}

export function tileScreenRect(
  layout: MahjongLayout,
  t: Pick<MahjongTile, 'x' | 'y' | 'z'>,
): { x: number; y: number; w: number; h: number } {
  const x = layout.ox + ((t.x - layout.b.minX) / 2) * layout.tw - t.z * layout.dx
  const y = layout.oy + ((t.y - layout.b.minY) / 2) * layout.th - t.z * layout.dy
  return { x, y, w: layout.tw, h: layout.th }
}

export function painterSort(tiles: readonly MahjongTile[]): MahjongTile[] {
  return tiles
    .filter((t) => !t.removed)
    .sort((a, b) => a.z - b.z || a.x + a.y - (b.x + b.y) || a.y - b.y || a.x - b.x)
}

export function hitTestMahjongTile(
  layout: MahjongLayout,
  tiles: readonly MahjongTile[],
  selectedId: number | null,
  px: number,
  py: number,
): MahjongTile | null {
  const ordered = painterSort(tiles)
  for (let i = ordered.length - 1; i >= 0; i--) {
    const t = ordered[i]
    const r = tileScreenRect(layout, t)
    const ly = selectedId === t.id ? -3 : 0
    if (px >= r.x && px <= r.x + r.w && py >= r.y + ly && py <= r.y + ly + r.h) {
      return t
    }
  }
  return null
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

/** Crisp colorblind-safe botanical artwork for all 42 faces (legible at 17px..56px) */
function drawTileArt(
  c: CanvasRenderingContext2D,
  t: MahjongTile,
  cx: number,
  cy: number,
  aw: number,
  ah: number,
): void {
  c.save()
  c.translate(cx, cy)
  const s = Math.max(6, Math.min(aw, ah))
  c.fillStyle = t.color
  c.strokeStyle = t.color
  c.lineCap = 'round'
  c.lineJoin = 'round'

  if (t.suit === 'bamboo') {
    if (t.rank === 1) {
      // Jade Bamboo Blossom Crest
      circlePath(c, 0, 0, s * 0.42)
      c.fillStyle = '#e3f4e8'
      c.fill()
      c.lineWidth = Math.max(1.2, s * 0.08)
      c.stroke()
      c.fillStyle = '#14663a'
      c.beginPath()
      c.moveTo(0, -s * 0.34)
      c.quadraticCurveTo(s * 0.28, -s * 0.04, 0, s * 0.34)
      c.quadraticCurveTo(-s * 0.28, -s * 0.04, 0, -s * 0.34)
      c.fill()
      c.fillStyle = '#d98a10'
      circlePath(c, 0, 0, s * 0.11)
      c.fill()
    } else {
      const layouts: Record<number, ReadonlyArray<readonly [number, number]>> = {
        2: [
          [0, -0.28],
          [0, 0.28],
        ],
        3: [
          [0, -0.3],
          [-0.24, 0.24],
          [0.24, 0.24],
        ],
        4: [
          [-0.22, -0.26],
          [0.22, -0.26],
          [-0.22, 0.26],
          [0.22, 0.26],
        ],
        5: [
          [-0.28, -0.26],
          [0.28, -0.26],
          [0, 0],
          [-0.28, 0.26],
          [0.28, 0.26],
        ],
        6: [
          [-0.28, -0.26],
          [0, -0.26],
          [0.28, -0.26],
          [-0.28, 0.26],
          [0, 0.26],
          [0.28, 0.26],
        ],
        7: [
          [0, -0.36],
          [-0.28, 0],
          [0, 0],
          [0.28, 0],
          [-0.28, 0.34],
          [0, 0.34],
          [0.28, 0.34],
        ],
        8: [
          [-0.32, -0.26],
          [-0.11, -0.26],
          [0.11, -0.26],
          [0.32, -0.26],
          [-0.32, 0.26],
          [-0.11, 0.26],
          [0.11, 0.26],
          [0.32, 0.26],
        ],
        9: [
          [-0.3, -0.34],
          [0, -0.34],
          [0.3, -0.34],
          [-0.3, 0],
          [0, 0],
          [0.3, 0],
          [-0.3, 0.34],
          [0, 0.34],
          [0.3, 0.34],
        ],
      }
      const pts = layouts[t.rank] || layouts[2]
      const sh = t.rank >= 7 ? s * 0.24 : s * 0.34
      const sw = Math.max(1.8, s * (t.rank >= 7 ? 0.11 : 0.14))
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i][0] * aw * 0.85
        const py = pts[i][1] * ah * 0.85
        c.fillStyle = i % 3 === 1 && t.rank >= 5 ? '#1f8a50' : '#14663a'
        roundRectPath(c, px - sw / 2, py - sh / 2, sw, sh, sw * 0.45)
        c.fill()
        c.fillStyle = '#fffdf6'
        c.fillRect(px - sw * 0.35, py - 0.5, sw * 0.7, 1)
      }
    }
  } else if (t.suit === 'seeds') {
    if (t.rank === 1) {
      circlePath(c, 0, 0, s * 0.44)
      c.fillStyle = '#dbeafa'
      c.fill()
      c.lineWidth = Math.max(1.3, s * 0.08)
      c.stroke()
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6
        circlePath(c, Math.cos(a) * s * 0.22, Math.sin(a) * s * 0.22, s * 0.09)
        c.fillStyle = '#17549c'
        c.fill()
      }
      circlePath(c, 0, 0, s * 0.11)
      c.fillStyle = '#c27d10'
      c.fill()
    } else {
      const layouts: Record<number, ReadonlyArray<readonly [number, number]>> = {
        2: [
          [0, -0.26],
          [0, 0.26],
        ],
        3: [
          [-0.26, -0.28],
          [0, 0],
          [0.26, 0.28],
        ],
        4: [
          [-0.24, -0.24],
          [0.24, -0.24],
          [-0.24, 0.24],
          [0.24, 0.24],
        ],
        5: [
          [-0.28, -0.26],
          [0.28, -0.26],
          [0, 0],
          [-0.28, 0.26],
          [0.28, 0.26],
        ],
        6: [
          [-0.22, -0.32],
          [0.22, -0.32],
          [-0.22, 0],
          [0.22, 0],
          [-0.22, 0.32],
          [0.22, 0.32],
        ],
        7: [
          [-0.28, -0.34],
          [0, -0.28],
          [0.28, -0.22],
          [-0.22, 0.12],
          [0.22, 0.12],
          [-0.22, 0.36],
          [0.22, 0.36],
        ],
        8: [
          [-0.22, -0.36],
          [0.22, -0.36],
          [-0.22, -0.12],
          [0.22, -0.12],
          [-0.22, 0.12],
          [0.22, 0.12],
          [-0.22, 0.36],
          [0.22, 0.36],
        ],
        9: [
          [-0.3, -0.3],
          [0, -0.3],
          [0.3, -0.3],
          [-0.3, 0],
          [0, 0],
          [0.3, 0],
          [-0.3, 0.3],
          [0, 0.3],
          [0.3, 0.3],
        ],
      }
      const pts = layouts[t.rank] || layouts[2]
      const rad = Math.max(1.8, s * (t.rank >= 7 ? 0.12 : t.rank >= 4 ? 0.15 : 0.19))
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i][0] * aw * 0.88
        const py = pts[i][1] * ah * 0.88
        circlePath(c, px, py, rad)
        c.fillStyle = i === 2 && t.rank === 5 ? '#b0213c' : '#17549c'
        c.fill()
        circlePath(c, px, py, rad * 0.36)
        c.fillStyle = '#fffdf6'
        c.fill()
      }
    }
  } else if (t.suit === 'petals') {
    // Crimson blossom numeral seal + 3 petals beneath
    c.fillStyle = '#fdebed'
    circlePath(c, 0, -s * 0.04, s * 0.42)
    c.fill()
    c.strokeStyle = '#d98897'
    c.lineWidth = Math.max(1, s * 0.055)
    c.stroke()
    c.fillStyle = '#ad1f3a'
    c.font = `800 ${Math.max(8, Math.round(s * 0.56))}px Georgia,serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(String(t.rank), 0, -s * 0.02)
    for (let i = -1; i <= 1; i++) {
      circlePath(c, i * s * 0.22, s * 0.38 - Math.abs(i) * s * 0.05, Math.max(1.4, s * 0.09))
      c.fillStyle = i === 0 ? '#ad1f3a' : '#dc4a64'
      c.fill()
    }
  } else if (t.suit === 'wind') {
    // Compass rosette + crisp cardinal letter
    c.strokeStyle = '#9b82cc'
    c.lineWidth = Math.max(1, s * 0.06)
    c.beginPath()
    c.moveTo(0, -s * 0.46)
    c.lineTo(0, s * 0.46)
    c.moveTo(-s * 0.46, 0)
    c.lineTo(s * 0.46, 0)
    c.stroke()
    circlePath(c, 0, 0, s * 0.34)
    c.fillStyle = '#f2ecfc'
    c.fill()
    c.strokeStyle = '#472a7d'
    c.lineWidth = Math.max(1.2, s * 0.07)
    c.stroke()
    c.fillStyle = '#472a7d'
    c.font = `800 ${Math.max(8, Math.round(s * 0.48))}px Georgia,serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(t.idx, 0, s * 0.02)
  } else if (t.suit === 'dragon') {
    if (t.rank === 1) {
      // Sun Dragon (8 rays + warm solar disk)
      c.strokeStyle = '#d4860f'
      c.lineWidth = Math.max(1.3, s * 0.09)
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8
        c.beginPath()
        c.moveTo(Math.cos(a) * s * 0.28, Math.sin(a) * s * 0.28)
        c.lineTo(Math.cos(a) * s * 0.46, Math.sin(a) * s * 0.46)
        c.stroke()
      }
      circlePath(c, 0, 0, s * 0.24)
      c.fillStyle = '#e6a027'
      c.fill()
      c.strokeStyle = '#945102'
      c.lineWidth = 1.1
      c.stroke()
    } else if (t.rank === 2) {
      // Dew Dragon (teardrop + specular glint)
      c.fillStyle = '#1a8eb0'
      c.beginPath()
      c.moveTo(0, -s * 0.44)
      c.bezierCurveTo(s * 0.36, -s * 0.04, s * 0.38, s * 0.42, 0, s * 0.44)
      c.bezierCurveTo(-s * 0.38, s * 0.42, -s * 0.36, -s * 0.04, 0, -s * 0.44)
      c.fill()
      circlePath(c, -s * 0.09, s * 0.08, s * 0.09)
      c.fillStyle = 'rgba(255,255,255,0.78)'
      c.fill()
    } else {
      // Moss Dragon (trefoil fern fronds)
      c.fillStyle = '#187a4c'
      for (let i = -1; i <= 1; i++) {
        c.save()
        c.rotate(i * 0.52)
        c.beginPath()
        c.ellipse(0, -s * 0.14, Math.max(0.5, s * 0.16), Math.max(0.5, s * 0.32), 0, 0, TAU)
        c.fill()
        c.restore()
      }
      c.strokeStyle = '#0f4d30'
      c.lineWidth = Math.max(1.2, s * 0.07)
      c.beginPath()
      c.moveTo(0, -s * 0.1)
      c.lineTo(0, s * 0.42)
      c.stroke()
    }
  } else if (t.suit === 'season') {
    // Warm gold ring signifying ANY Season matches ANY Season
    circlePath(c, 0, 0, s * 0.42)
    c.fillStyle = '#fef4d6'
    c.fill()
    c.strokeStyle = '#d99324'
    c.lineWidth = Math.max(1.3, s * 0.08)
    c.stroke()
    if (t.rank === 1) {
      // Spring sprout
      c.fillStyle = '#258a4c'
      c.beginPath()
      c.ellipse(-s * 0.12, -s * 0.06, Math.max(0.5, s * 0.13), Math.max(0.5, s * 0.22), -0.5, 0, TAU)
      c.fill()
      c.beginPath()
      c.ellipse(s * 0.12, -s * 0.06, Math.max(0.5, s * 0.13), Math.max(0.5, s * 0.22), 0.5, 0, TAU)
      c.fill()
    } else if (t.rank === 2) {
      // Summer sun
      c.fillStyle = '#d4820a'
      circlePath(c, 0, 0, s * 0.22)
      c.fill()
    } else if (t.rank === 3) {
      // Autumn leaf diamond
      c.fillStyle = '#c24d18'
      c.beginPath()
      c.moveTo(0, -s * 0.28)
      c.lineTo(s * 0.26, s * 0.04)
      c.lineTo(0, s * 0.28)
      c.lineTo(-s * 0.26, s * 0.04)
      c.closePath()
      c.fill()
    } else {
      // Winter 6-spoke crystal
      c.strokeStyle = '#2475a8'
      c.lineWidth = Math.max(1.3, s * 0.08)
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3
        c.beginPath()
        c.moveTo(-Math.cos(a) * s * 0.26, -Math.sin(a) * s * 0.26)
        c.lineTo(Math.cos(a) * s * 0.26, Math.sin(a) * s * 0.26)
        c.stroke()
      }
    }
  } else {
    // Blossoms F1..F4 (rose ring signifying ANY Blossom matches ANY Blossom)
    circlePath(c, 0, 0, s * 0.42)
    c.fillStyle = '#fdebf3'
    c.fill()
    c.strokeStyle = '#cf4d86'
    c.lineWidth = Math.max(1.3, s * 0.08)
    c.stroke()
    const petals = t.rank === 1 ? 5 : t.rank === 2 ? 4 : t.rank === 3 ? 6 : 8
    c.fillStyle =
      t.rank === 1 ? '#c9386b' : t.rank === 2 ? '#8f3ca8' : t.rank === 3 ? '#d4487e' : '#c97816'
    for (let i = 0; i < petals; i++) {
      const a = (i * TAU) / petals
      circlePath(c, Math.cos(a) * s * 0.19, Math.sin(a) * s * 0.19, s * 0.11)
      c.fill()
    }
    circlePath(c, 0, 0, s * 0.1)
    c.fillStyle = '#fde078'
    c.fill()
  }
  c.restore()
}

function drawTile25D(
  c: CanvasRenderingContext2D,
  layout: MahjongLayout,
  t: MahjongTile,
  isFree: boolean,
  isSel: boolean,
  isHint: boolean,
  isCur: boolean,
  showFree: boolean,
  reduced: boolean,
  shakeX: number,
  now: number,
): void {
  const r = tileScreenRect(layout, t)
  const liftY = isSel ? -3 : 0
  const x = r.x + shakeX
  const y = r.y + liftY
  const w = r.w
  const h = r.h
  const dx = layout.dx
  const dy = layout.dy
  const rad = Math.max(3, Math.min(7, w * 0.16))

  c.save()

  // Elevation drop shadow
  roundRectPath(c, x + dx + 1.5, y + dy + 2, w, h, rad)
  c.fillStyle = `rgba(20,38,24,${(0.14 + Math.min(0.14, t.z * 0.032)).toFixed(2)})`
  c.fill()

  // 3D Botanical Sage-Jade Backing Slab
  roundRectPath(c, x + dx, y + dy, w, h, rad)
  c.fillStyle = '#3f6c4f'
  c.fill()

  // Warm Ivory Mid-Bevel Slab
  roundRectPath(c, x + dx * 0.5, y + dy * 0.5, w, h, rad)
  c.fillStyle = '#dfd3b5'
  c.fill()

  // Ivory-Linen Front Face
  const fg = c.createLinearGradient(x, y, x + w, y + h)
  fg.addColorStop(0, '#fffef9')
  fg.addColorStop(0.65, '#f9f3e3')
  fg.addColorStop(1, '#ede3cb')
  roundRectPath(c, x, y, w, h, rad)
  c.fillStyle = fg
  c.fill()

  // Colored top suit accent strip clipped cleanly inside tile face
  const barH = Math.max(2, Math.min(3.5, h * 0.075))
  c.save()
  roundRectPath(c, x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1), rad)
  c.clip()
  c.fillStyle = t.accent
  c.fillRect(x, y, w, barH)
  c.restore()

  // Crisp tile border
  roundRectPath(c, x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1), rad)
  c.strokeStyle = isSel ? '#c27d10' : isFree && showFree ? '#628a6b' : '#b7ab8e'
  c.lineWidth = isSel ? 2.2 : 1
  c.stroke()

  // High-contrast top-left corner index (dynamic measureText width on Season/Blossom pills!)
  const idxFont = Math.max(8, Math.min(13.5, Math.round(w * 0.33)))
  if (t.badge) {
    const fontSz = Math.max(7.5, idxFont - 1)
    c.font = `800 ${fontSz}px ui-sans-serif,system-ui,-apple-system,sans-serif`
    const textW = c.measureText(t.idx).width
    const padX = Math.max(3, fontSz * 0.32)
    const pillW = Math.min(Math.max(12, w - 4), Math.ceil(textW + padX * 2))
    const pillH = Math.max(10, Math.ceil(fontSz * 1.18))
    roundRectPath(c, x + 2, y + barH + 1.5, pillW, pillH, 3.5)
    c.fillStyle = t.suit === 'season' ? '#f9e3ad' : '#fad7e7'
    c.fill()
    c.fillStyle = t.color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(t.idx, x + 2 + pillW / 2, y + barH + 1.5 + pillH / 2 + 0.3)
  } else {
    c.fillStyle = t.color
    c.font = `800 ${idxFont}px ui-sans-serif,system-ui,-apple-system,sans-serif`
    c.textAlign = 'left'
    c.textBaseline = 'top'
    c.fillText(t.idx, x + Math.max(2.5, w * 0.09), y + barH + 1.5)
  }

  // Distinct botanical center artwork
  const artTop = y + barH + idxFont * 0.92
  const artH = Math.max(8, y + h - 2 - artTop)
  drawTileArt(c, t, x + w * 0.52, artTop + artH * 0.52, w * 0.78, artH * 0.92)

  // Free vs blocked visual contrast:
  // Gentle shading always helps players read blocked tiles; stronger veil when "Free" highlight is ON
  if (!isFree) {
    roundRectPath(c, x, y, w, h, rad)
    c.fillStyle = showFree ? 'rgba(36,52,38,0.34)' : 'rgba(42,58,44,0.08)'
    c.fill()
  }

  // Glowing gold selection frame or pulsing emerald hint frame
  if (isSel) {
    roundRectPath(c, x - 1, y - 1, w + 2, h + 2, rad + 1)
    c.strokeStyle = '#fff5be'
    c.lineWidth = 3.5
    c.stroke()
    c.strokeStyle = '#d4820a'
    c.lineWidth = 2
    c.stroke()
  } else if (isHint) {
    const pulse = reduced ? 0.9 : 0.52 + 0.45 * Math.abs(Math.sin(now * 0.007))
    roundRectPath(c, x - 1, y - 1, w + 2, h + 2, rad + 1)
    c.strokeStyle = `rgba(30,138,76,${pulse.toFixed(2)})`
    c.lineWidth = 3
    c.stroke()
  }

  // Dashed emerald keyboard focus cursor (only when canvas has focus)
  if (isCur) {
    c.setLineDash([4, 2.5])
    roundRectPath(c, x - 2, y - 2, w + 4, h + 4, rad + 2)
    c.strokeStyle = '#185938'
    c.lineWidth = 2.4
    c.stroke()
    c.setLineDash([])
  }

  c.restore()
}

export function spawnMatchFx(
  anims: MahjongAnimStore,
  layout: MahjongLayout,
  a: MahjongTile,
  b: MahjongTile,
  points: number,
  streak: number,
  now: number,
  reduced: boolean,
): void {
  const rA = tileScreenRect(layout, a)
  const rB = tileScreenRect(layout, b)
  const cxA = rA.x + rA.w / 2
  const cyA = rA.y + rA.h / 2
  const cxB = rB.x + rB.w / 2
  const cyB = rB.y + rB.h / 2

  if (!reduced) {
    anims.rings.push(
      { x: cxA, y: cyA, color: a.accent, t0: now, dur: 340, r0: rA.w * 0.2, r1: rA.w * 0.78 },
      { x: cxB, y: cyB, color: b.accent, t0: now, dur: 340, r0: rB.w * 0.2, r1: rB.w * 0.78 },
    )
    spawnMahjongParticles(anims, cxA, cyA, 6, [a.accent, '#fde078', '#fffef7'], now)
    spawnMahjongParticles(anims, cxB, cyB, 6, [b.accent, '#fde078', '#fffef7'], now)
  }

  anims.popups.push({
    x: (cxA + cxB) / 2,
    y: (cyA + cyB) / 2,
    text: `+${points}${streak >= 3 ? ` ×${streak}` : ''}`,
    color: streak >= 3 ? '#9b5704' : '#155935',
    t0: now,
    dur: 760,
  })
}

export function spawnMahjongParticles(
  anims: MahjongAnimStore,
  x: number,
  y: number,
  count: number,
  colors: readonly string[],
  now: number,
): void {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU
    const sp = 42 + Math.random() * 115
    anims.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 42,
      r: 2.2 + Math.random() * 2.2,
      color: colors[i % colors.length],
      t0: now,
      dur: 380 + Math.random() * 220,
    })
  }
}

export function drawMahjongStage(input: DrawMahjongStageInput): boolean {
  const {
    ctx: c,
    layout,
    dpr,
    now,
    state,
    selectedId,
    cursorId,
    cursorVisible,
    canvasFocused,
    hintPair,
    hintUntil,
    showFree,
    reduced,
    anims,
  } = input
  // Clamp dt safely into [0, 0.05] for Wave-14 rAF stability
  const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(input.dt) ? input.dt : 0))
  void safeDt

  const w = layout.stageW
  const h = layout.stageH

  c.save()
  c.scale(dpr, dpr)
  c.clearRect(0, 0, w, h)

  // Warm sunlit linen-sage tabletop background
  const bg = c.createRadialGradient(w * 0.5, h * 0.25, 18, w * 0.5, h * 0.5, Math.max(w, h) * 0.78)
  bg.addColorStop(0, '#f3f6ea')
  bg.addColorStop(1, '#dce4d0')
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)

  // Subtle decorative greenhouse table border
  roundRectPath(c, 5, 5, Math.max(0, w - 10), Math.max(0, h - 10), 14)
  c.strokeStyle = 'rgba(130,152,118,0.38)'
  c.lineWidth = 1.2
  c.stroke()

  const freeSet = new Set(getFreeTiles(state.tiles).map((t) => t.id))
  const hintActive = Boolean(hintPair && now < hintUntil)
  const hintSet = hintActive && hintPair ? new Set<number>(hintPair) : null

  let shakeOff = 0
  let keepAnimating = hintActive
  if (anims.shakeIds.length > 0) {
    const elapsed = Math.max(0, now - anims.shakeT0)
    const p = clamp(elapsed / 220, 0, 1)
    if (p >= 1) {
      anims.shakeIds = []
    } else {
      keepAnimating = true
      if (!reduced) shakeOff = Math.sin(p * Math.PI * 5) * 4 * (1 - p)
    }
  }

  const ordered = painterSort(state.tiles)
  for (let i = 0; i < ordered.length; i++) {
    const t = ordered[i]
    const sh = anims.shakeIds.includes(t.id) ? shakeOff : 0
    const isCur = cursorVisible && canvasFocused && cursorId === t.id
    drawTile25D(
      c,
      layout,
      t,
      freeSet.has(t.id),
      selectedId === t.id,
      Boolean(hintSet && hintSet.has(t.id)),
      isCur,
      showFree,
      reduced,
      sh,
      now,
    )
  }

  // Pair-bloom rings, particles, and floating score popups (Wave 14 clamped >= 0)
  for (let i = anims.rings.length - 1; i >= 0; i--) {
    const g = anims.rings[i]
    if (now < g.t0) {
      keepAnimating = true
      continue
    }
    const p = clamp(Math.max(0, now - g.t0) / Math.max(1, g.dur), 0, 1)
    if (p >= 1) {
      anims.rings.splice(i, 1)
      continue
    }
    keepAnimating = true
    c.save()
    c.globalAlpha = Math.max(0, 1 - p) * 0.8
    c.strokeStyle = g.color
    c.lineWidth = Math.max(1, 3.2 * (1 - p))
    circlePath(c, g.x, g.y, Math.max(0.5, g.r0 + (g.r1 - g.r0) * p))
    c.stroke()
    c.restore()
  }

  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    if (now < pt.t0) {
      keepAnimating = true
      continue
    }
    const elapsed = Math.max(0, now - pt.t0)
    const p = clamp(elapsed / Math.max(1, pt.dur), 0, 1)
    if (p >= 1) {
      anims.particles.splice(i, 1)
      continue
    }
    keepAnimating = true
    const sec = elapsed / 1000
    c.save()
    c.globalAlpha = Math.max(0, 1 - p)
    c.fillStyle = pt.color
    circlePath(
      c,
      pt.x + pt.vx * sec,
      pt.y + pt.vy * sec + 170 * sec * sec,
      Math.max(0.5, pt.r * (1 - p * 0.45)),
    )
    c.fill()
    c.restore()
  }

  for (let i = anims.popups.length - 1; i >= 0; i--) {
    const pp = anims.popups[i]
    if (now < pp.t0) {
      keepAnimating = true
      continue
    }
    const p = clamp(Math.max(0, now - pp.t0) / Math.max(1, pp.dur), 0, 1)
    if (p >= 1) {
      anims.popups.splice(i, 1)
      continue
    }
    keepAnimating = true
    c.save()
    c.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.8))
    c.font = '800 13px ui-sans-serif,system-ui,-apple-system,sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const py = pp.y - p * 28
    c.lineWidth = 3.2
    c.strokeStyle = 'rgba(255,254,248,0.94)'
    c.strokeText(pp.text, pp.x, py)
    c.fillStyle = pp.color
    c.fillText(pp.text, pp.x, py)
    c.restore()
  }

  // Dynamic measureText-sized bottom legend pill (generous padding, zero tight text)
  const legendText =
    w < 380
      ? 'Free tiles · S1–S4 Seasons · F1–F4 Blossoms'
      : 'Match free tiles · S1–S4 match Seasons · F1–F4 match Blossoms'
  const legFont = w < 380 ? 9.5 : 10.5
  c.font = `700 ${legFont}px ui-sans-serif,system-ui,-apple-system,sans-serif`
  const measuredW = c.measureText(legendText).width
  const pillPadX = 14
  const pillW = Math.min(w - 16, Math.ceil(measuredW + pillPadX * 2))
  const pillH = 18
  const pillX = Math.round((w - pillW) / 2)
  const pillY = Math.round(h - pillH - 4)
  roundRectPath(c, pillX, pillY, pillW, pillH, pillH / 2)
  c.fillStyle = 'rgba(252,251,245,0.82)'
  c.fill()
  c.strokeStyle = 'rgba(184,197,165,0.65)'
  c.lineWidth = 1
  c.stroke()
  c.fillStyle = '#3d513a'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(legendText, w / 2, pillY + pillH / 2 + 0.3)

  c.restore()
  return keepAnimating
}
