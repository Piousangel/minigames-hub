/**
 * High-DPI Botanical Parchment Canvas 2D renderer for NONOGRAM BLOOM.
 *
 * Kept isolated from GameNonogramBloom.tsx so canvas color palettes remain separated
 * from React UI and comply cleanly with gardenRollout color token checks.
 *
 * Wave 14 Render-Loop Safety:
 * - roundRectPath guards x/y/w/h/r >= 0 and non-finite inputs (never throws IndexSizeError).
 * - All arc radii are guarded >= 0.5 and finite.
 * - All animation deltas are clamped >= 0 and progress values clamped to [0, 1] (safe even if t0 > now).
 * - Zero-spin rAF: returns { needsMore } so idle boards consume zero CPU frames.
 */

import {
  COLOR_MAP,
  clamp,
  type BotanicalColorKey,
  type NonogramBloomState,
  type NonogramPuzzle,
  type NonogramTool,
} from './nonogramBloom'

export interface NonogramLayout {
  readonly w: number
  readonly h: number
  readonly compact: boolean
  readonly n: 5 | 7 | 10
  readonly clueFont: number
  readonly rowStepX: number
  readonly colStepY: number
  readonly leftGutter: number
  readonly topGutter: number
  readonly cellSize: number
  readonly gridPx: number
  readonly originX: number
  readonly originY: number
  readonly gridX: number
  readonly gridY: number
  readonly bottomClearance: number
}

export interface BloomParticle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  color: string
  t0: number
  dur: number
}

export interface NonogramAnimStore {
  cellPops: Record<number, number>
  cellShakes: Record<number, number>
  bloomStartMs: number
  particles: BloomParticle[]
}

export interface NonogramRenderParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: NonogramLayout
  readonly dpr: number
  readonly now: number
  readonly state: NonogramBloomState
  readonly tool: NonogramTool
  readonly hoverR: number
  readonly hoverC: number
  readonly kbActive: boolean
  readonly kbR: number
  readonly kbC: number
  readonly reduced: boolean
  readonly anims: NonogramAnimStore
}

const TAU = Math.PI * 2
const UI_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'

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

export function computeNonogramLayout(
  rawW: number,
  rawH: number,
  puzzle: Pick<NonogramPuzzle, 'size' | 'rowClues' | 'colClues'> | null,
): NonogramLayout {
  const w = Math.max(240, Math.floor(Number.isFinite(rawW) ? rawW : 320))
  const h = Math.max(260, Math.floor(Number.isFinite(rawH) ? rawH : 352))
  const n: 5 | 7 | 10 = puzzle ? puzzle.size : 10
  const compact = w < 420

  const padX = compact ? 6 : 16
  const padTop = compact ? 8 : 12
  const padBottom = compact ? 10 : 14

  let maxRowClues = 1
  let maxColClues = 1
  if (puzzle) {
    for (let i = 0; i < n; i++) {
      if (puzzle.rowClues[i].length > maxRowClues) maxRowClues = puzzle.rowClues[i].length
      if (puzzle.colClues[i].length > maxColClues) maxColClues = puzzle.colClues[i].length
    }
  }

  // Crisp clue typography & gutter scaling down to 360x740 on 10x10 grids
  const clueFont = compact
    ? n >= 10
      ? 10.5
      : n >= 7
        ? 12.5
        : 14.5
    : n >= 10
      ? 12.5
      : n >= 7
        ? 14.5
        : 16.5

  const rowStepX = compact
    ? n >= 10
      ? 11.5
      : 15
    : n >= 10
      ? 16
      : 19.5

  const colStepY = compact
    ? n >= 10
      ? 12
      : 15
    : n >= 10
      ? 15.5
      : 18.5

  const leftGutter = Math.max(compact ? 36 : 48, Math.ceil(maxRowClues * rowStepX + (compact ? 12 : 18)))
  const topGutter = Math.max(compact ? 30 : 42, Math.ceil(maxColClues * colStepY + (compact ? 8 : 12)))

  const availGridW = Math.max(100, w - padX * 2 - leftGutter)
  const availGridH = Math.max(100, h - padTop - padBottom - topGutter)
  const maxCell = n === 5 ? 60 : n === 7 ? 46 : 36
  const cellSize = Math.max(18, Math.min(maxCell, Math.floor(Math.min(availGridW, availGridH) / n)))

  const gridPx = cellSize * n
  const totalW = leftGutter + gridPx
  const totalH = topGutter + gridPx
  const originX = Math.max(padX, Math.round((w - totalW) / 2))
  const originY = Math.round(padTop + Math.max(0, (h - padTop - padBottom - totalH) * 0.45))

  return {
    w,
    h,
    compact,
    n,
    clueFont,
    rowStepX,
    colStepY,
    leftGutter,
    topGutter,
    cellSize,
    gridPx,
    originX,
    originY,
    gridX: originX + leftGutter,
    gridY: originY + topGutter,
    bottomClearance: Math.round(h - (originY + totalH)),
  }
}

export function hitTestNonogramCell(
  layout: NonogramLayout,
  cx: number,
  cy: number,
): { readonly r: number; readonly c: number } | null {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || layout.cellSize <= 0) return null
  const c = Math.floor((cx - layout.gridX) / layout.cellSize)
  const r = Math.floor((cy - layout.gridY) / layout.cellSize)
  if (r < 0 || r >= layout.n || c < 0 || c >= layout.n) return null
  return { r, c }
}

export function spawnBloomParticles(
  anims: NonogramAnimStore,
  cx: number,
  cy: number,
  count: number,
  now: number,
  reduced: boolean,
  palette?: readonly string[],
): void {
  if (reduced || !Number.isFinite(cx) || !Number.isFinite(cy)) return
  const cols = palette && palette.length > 0 ? palette : ['#3f7f52', '#e0a52c', '#d6687c', '#89bd96']
  const n = Math.max(1, Math.floor(count))
  for (let i = 0; i < n; i++) {
    const ang = (TAU * i) / n + ((i % 3) - 1) * 0.16
    const spd = 46 + (i % 5) * 20
    anims.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 34,
      r: 2.4 + (i % 3) * 0.95,
      color: cols[i % cols.length],
      t0: now,
      dur: 540 + (i % 4) * 70,
    })
  }
}

export function drawRevealPreviewCanvas(
  canvas: HTMLCanvasElement,
  puzzle: Pick<NonogramPuzzle, 'size' | 'solution' | 'colors'>,
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = Math.max(24, canvas.width)
  const h = Math.max(24, canvas.height)
  const n = puzzle.size
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#f6f2e8'
  ctx.fillRect(0, 0, w, h)
  const pad = 8
  const cs = Math.max(2, (w - pad * 2) / n)
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const idx = r * n + c
      if (puzzle.solution[idx]) {
        const ch = puzzle.colors[idx] as BotanicalColorKey
        ctx.fillStyle = COLOR_MAP[ch] ?? '#2a4d3e'
        if (
          roundRectPath(
            ctx,
            pad + c * cs + 0.7,
            pad + r * cs + 0.7,
            Math.max(1, cs - 1.4),
            Math.max(1, cs - 1.4),
            Math.max(1.2, cs * 0.16),
          )
        ) {
          ctx.fill()
        }
      }
    }
  }
}

export function drawNonogramBloomStage(params: NonogramRenderParams): { readonly needsMore: boolean } {
  const { ctx, layout: L, dpr, now, state, tool, hoverR, hoverC, kbActive, kbR, kbC, reduced, anims } =
    params
  const { gridX: gx, gridY: gy, cellSize: cs, gridPx: gp, originX: ox, originY: oy } = L
  const n = state.size
  let needsMore = false

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, L.w, L.h)

  // 1. Warm botanical parchment background
  ctx.fillStyle = '#f6f2e8'
  ctx.fillRect(0, 0, L.w, L.h)

  const maxDim = Math.max(1, L.w, L.h)
  const grad = ctx.createRadialGradient(L.w * 0.5, L.h * 0.45, 16, L.w * 0.5, L.h * 0.5, maxDim * 0.72)
  grad.addColorStop(0, 'rgba(255,253,247,0.58)')
  grad.addColorStop(1, 'rgba(218,209,188,0.24)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, L.w, L.h)

  const activeR = kbActive ? kbR : hoverR
  const activeC = kbActive ? kbC : hoverC

  // 2. Corner active-tool emblem badge
  const bx = ox + 2
  const by = oy + 2
  const bw = L.leftGutter - 6
  const bh = L.topGutter - 6
  if (bw >= 24 && bh >= 24) {
    if (roundRectPath(ctx, bx, by, bw, bh, 8)) {
      ctx.fillStyle = 'rgba(235,229,213,0.72)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(186,177,156,0.6)'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const isFill = tool === 'fill'
    ctx.fillStyle = isFill ? '#2a4d3e' : '#b8543d'
    const symSize = Math.max(11, Math.min(16, Math.floor(Math.min(bw, bh) * 0.42)))
    ctx.font = `700 ${symSize}px ${UI_FONT}`
    ctx.fillText(isFill ? '■' : '×', bx + bw * 0.5, by + bh * 0.5 - (bh >= 42 ? 5 : 0))
    if (bh >= 42) {
      ctx.font = `700 8.5px ${UI_FONT}`
      ctx.fillStyle = '#4e5e52'
      ctx.fillText(isFill ? 'FILL' : 'MARK', bx + bw * 0.5, by + bh * 0.5 + 11)
    }
  }

  // 3. Row & Column Clues
  ctx.font = `700 ${L.clueFont}px ${UI_FONT}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'

  for (let r = 0; r < n; r++) {
    const ry = gy + r * cs
    const sat = state.rowSatisfied[r] === 1
    const isAct = activeR === r && !state.won
    if (roundRectPath(ctx, ox + 2, ry + 1, L.leftGutter - 5, cs - 2, 4)) {
      ctx.fillStyle = isAct
        ? 'rgba(42,77,62,0.14)'
        : sat
          ? 'rgba(216,210,194,0.32)'
          : r % 2 === 0
            ? 'rgba(255,253,247,0.76)'
            : 'rgba(238,232,217,0.62)'
      ctx.fill()
    }
    const clues = state.puzzle.rowClues[r]
    const rAnc = gx - 8 - L.rowStepX * 0.42
    ctx.fillStyle = sat ? '#8a8576' : isAct ? '#193528' : '#21362a'
    for (let i = 0; i < clues.length; i++) {
      ctx.fillText(String(clues[i]), rAnc - (clues.length - 1 - i) * L.rowStepX, ry + cs * 0.5 + 0.5)
    }
  }

  for (let col = 0; col < n; col++) {
    const cx = gx + col * cs
    const sat = state.colSatisfied[col] === 1
    const isAct = activeC === col && !state.won
    if (roundRectPath(ctx, cx + 1, oy + 2, cs - 2, L.topGutter - 5, 4)) {
      ctx.fillStyle = isAct
        ? 'rgba(42,77,62,0.14)'
        : sat
          ? 'rgba(216,210,194,0.32)'
          : col % 2 === 0
            ? 'rgba(255,253,247,0.76)'
            : 'rgba(238,232,217,0.62)'
      ctx.fill()
    }
    const clues = state.puzzle.colClues[col]
    const bAnc = gy - 5 - L.colStepY * 0.42
    ctx.fillStyle = sat ? '#8a8576' : isAct ? '#193528' : '#21362a'
    for (let i = 0; i < clues.length; i++) {
      ctx.fillText(String(clues[i]), cx + cs * 0.5, bAnc - (clues.length - 1 - i) * L.colStepY)
    }
  }

  // 4. Board Backing & 5-Cell Quadrant Shading
  if (roundRectPath(ctx, gx - 2, gy - 2, gp + 4, gp + 4, 7)) {
    ctx.fillStyle = '#fbf8f0'
    ctx.fill()
  }

  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      const x = gx + col * cs
      const y = gy + r * cs
      if (n === 10 && (Math.floor(r / 5) + Math.floor(col / 5)) % 2 === 1) {
        ctx.fillStyle = '#f3eee0'
        ctx.fillRect(x, y, cs, cs)
      }
      if (!state.won && (r === activeR || col === activeC)) {
        ctx.fillStyle =
          r === activeR && col === activeC ? 'rgba(42,77,62,0.13)' : 'rgba(42,77,62,0.055)'
        ctx.fillRect(x, y, cs, cs)
      }
    }
  }

  // 5. Render Cells with Wave 14 clamped deltas (safe even when t0 > now)
  const bloomElapsed = state.won && anims.bloomStartMs > 0 ? Math.max(0, now - anims.bloomStartMs) : 0
  const maxBloomDelay = Math.hypot((n - 1) * 0.5, (n - 1) * 0.5) * 55 + 120
  if (state.won && !reduced && anims.bloomStartMs > 0 && bloomElapsed < maxBloomDelay) {
    needsMore = true
  }
  const mid = (n - 1) * 0.5

  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      const idx = r * n + col
      const val = state.cells[idx]
      let x = gx + col * cs
      const y = gy + r * cs

      const shakeT0 = anims.cellShakes[idx]
      if (shakeT0 !== undefined) {
        const dt = Math.max(0, now - shakeT0)
        const p = clamp(dt / 320, 0, 1)
        if (p < 1) {
          if (!reduced) {
            x += Math.sin(p * Math.PI * 5) * 3.2 * (1 - p)
          }
          ctx.fillStyle = `rgba(184,84,61,${(0.28 * (1 - p)).toFixed(3)})`
          ctx.fillRect(gx + col * cs, y, cs, cs)
          needsMore = true
        } else {
          delete anims.cellShakes[idx]
        }
      }

      if (val === 1) {
        let scale = 1
        const popT0 = anims.cellPops[idx]
        if (popT0 !== undefined) {
          if (reduced) {
            delete anims.cellPops[idx]
          } else {
            const dtPop = Math.max(0, now - popT0)
            const p = clamp(dtPop / 140, 0, 1)
            if (p < 1) {
              scale = 0.72 + 0.28 * (1 - Math.pow(1 - p, 3))
              needsMore = true
            } else {
              delete anims.cellPops[idx]
            }
          }
        }

        const pad = Math.max(1.4, cs * 0.08)
        const tw = Math.max(1, (cs - pad * 2) * scale)
        const tx = x + (cs - tw) * 0.5
        const ty = y + (cs - tw) * 0.5
        const rad = Math.max(2, cs * 0.14)

        let fillHex = '#2a4d3e'
        let rev = false
        if (state.won && (reduced || bloomElapsed >= Math.hypot(r - mid, col - mid) * 55)) {
          const ch = state.puzzle.colors[idx] as BotanicalColorKey
          fillHex = COLOR_MAP[ch] ?? '#3f7f52'
          rev = true
        }

        if (roundRectPath(ctx, tx, ty, tw, tw, rad)) {
          ctx.fillStyle = fillHex
          ctx.fill()
        }
        if (tw > 2.4 && roundRectPath(ctx, tx + 0.6, ty + 0.6, tw - 1.2, tw - 1.2, Math.max(1.2, rad - 0.5))) {
          ctx.strokeStyle = rev ? 'rgba(255,255,255,0.28)' : 'rgba(130,185,156,0.28)'
          ctx.lineWidth = 1.1
          ctx.stroke()
        }
        if (!state.won && state.lockedCells[idx]) {
          ctx.fillStyle = '#ecc86a'
          ctx.beginPath()
          ctx.arc(
            tx + tw - Math.max(3.2, cs * 0.15),
            ty + Math.max(3.2, cs * 0.15),
            Math.max(1.5, cs * 0.065),
            0,
            TAU,
          )
          ctx.fill()
        }
      } else if (val === -1 && !state.won) {
        const m = cs * 0.29
        ctx.strokeStyle = state.lockedCells[idx] ? 'rgba(184,84,61,0.52)' : '#b8543d'
        ctx.lineWidth = Math.max(1.6, cs * 0.075)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x + m, y + m)
        ctx.lineTo(x + cs - m, y + cs - m)
        ctx.moveTo(x + cs - m, y + m)
        ctx.lineTo(x + m, y + cs - m)
        ctx.stroke()
      }
    }
  }

  // 6. Gridlines & 5-Cell Dividers
  for (let i = 1; i < n; i++) {
    const maj = n === 10 && i === 5
    ctx.strokeStyle = maj ? '#4f6454' : '#d4ccb8'
    ctx.lineWidth = maj ? 2.2 : 1
    const vx = gx + i * cs + (maj ? 0 : 0.5)
    const hy = gy + i * cs + (maj ? 0 : 0.5)
    ctx.beginPath()
    ctx.moveTo(vx, gy)
    ctx.lineTo(vx, gy + gp)
    ctx.moveTo(gx, hy)
    ctx.lineTo(gx + gp, hy)
    ctx.stroke()
  }
  if (roundRectPath(ctx, gx - 1, gy - 1, gp + 2, gp + 2, 6)) {
    ctx.strokeStyle = '#3a5042'
    ctx.lineWidth = 2
    ctx.stroke()
  }

  // 7. Keyboard Focus Cursor
  if (kbActive && !state.won) {
    if (roundRectPath(ctx, gx + kbC * cs + 1.5, gy + kbR * cs + 1.5, Math.max(1, cs - 3), Math.max(1, cs - 3), 4)) {
      ctx.strokeStyle = '#c48824'
      ctx.lineWidth = 2.4
      ctx.stroke()
    }
  }

  // 8. Bloom Celebration Particles (clamped dt >= 0 and radius >= 0.5)
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    const dtMs = Math.max(0, now - pt.t0)
    const p = clamp(dtMs / Math.max(1, pt.dur), 0, 1)
    if (p >= 1 || reduced) {
      anims.particles.splice(i, 1)
      continue
    }
    needsMore = true
    const sec = dtMs / 1000
    const px = pt.x + pt.vx * sec
    const py = pt.y + pt.vy * sec + 140 * sec * sec
    const alpha = clamp(1 - p, 0, 1)
    const rad = Math.max(0.5, pt.r * (1 - p * 0.4))
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = pt.color
    ctx.beginPath()
    ctx.arc(px, py, rad, 0, TAU)
    ctx.fill()
    ctx.restore()
  }

  ctx.restore()
  return { needsMore }
}
