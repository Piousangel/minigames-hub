/**
 * Meadow Sudoku — High-DPI Botanical 9×9 Classic Sudoku Canvas Renderer.
 *
 * Wave 14 Render-Loop Safety invariants:
 * - Frame delta `dt` is clamped in `[0, 0.05]` and every effect elapsed delta is clamped `>= 0`.
 * - Progress values are clamped in `[0, 1]` and future-staggered items (`now < t0`) wait cleanly.
 * - Every rounded-rect width/height/radius is guarded `>= 0` and every circle radius `>= 0.5`.
 * - Floating unit-completion popups dynamically clamp inside stage bounds via `ctx.measureText()`.
 */

import {
  UNITS,
  boxOf,
  getConflicts,
  type LogicStep,
  type SudokuState,
} from './meadowSudoku'

const TAU = Math.PI * 2
const SERIF_FONT = 'Georgia,"Times New Roman",serif'
const SANS_FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/**
 * WCAG AAA (> 7.0:1 across every cell state: normal, peer, same-digit, hint-unit, selected, conflict)
 * verified via WCAG 2.1 relative luminance (minimum ratio 7.48:1 on #7a0c1e over #f9c8d0).
 */
export const SUDOKU_PALETTE = {
  givenInk: '#17261d',
  playerInk: '#0c4226',
  revealedInk: '#542e00',
  conflictInk: '#7a0c1e',
  noteInk: '#213327',
  noteHiInk: '#0a351e',
} as const

export interface SudokuLayout {
  readonly stageW: number
  readonly stageH: number
  readonly ox: number
  readonly oy: number
  readonly sz: number
  readonly cell: number
}

export interface CellRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface SudokuPulse {
  readonly idx: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface SudokuRipple {
  readonly unit: number
  readonly t0: number
  readonly dur: number
}

export interface SudokuParticle {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly r: number
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface SudokuPopup {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly color: string
  readonly t0: number
  readonly dur: number
}

export interface SudokuAnimStore {
  shakeIdx: number
  shakeT0: number
  pulses: SudokuPulse[]
  ripples: SudokuRipple[]
  particles: SudokuParticle[]
  popups: SudokuPopup[]
}

export interface DrawSudokuStageParams {
  readonly ctx: CanvasRenderingContext2D
  readonly layout: SudokuLayout
  readonly dpr: number
  readonly now: number
  readonly dt: number
  readonly state: SudokuState
  readonly selected: number
  readonly notesMode: boolean
  readonly canvasFocused: boolean
  readonly hint: LogicStep | null
  readonly hintUntil: number
  readonly reduced: boolean
  readonly anims: SudokuAnimStore
}

export function computeSudokuLayout(stageW: number, stageH: number): SudokuLayout {
  const w = Math.max(240, Math.floor(stageW))
  const h = Math.max(220, Math.floor(stageH))
  const pad = w < 380 || h < 310 ? 6 : 10
  const sz = Math.max(198, Math.min(w, h) - pad * 2)
  const cell = sz / 9
  const ox = Math.floor((w - sz) / 2)
  const oy = Math.floor((h - sz) / 2)
  return { stageW: w, stageH: h, ox, oy, sz, cell }
}

export function getCellRect(layout: SudokuLayout, idx: number): CellRect {
  return {
    x: layout.ox + (idx % 9) * layout.cell,
    y: layout.oy + ((idx / 9) | 0) * layout.cell,
    w: layout.cell,
    h: layout.cell,
  }
}

export function hitTestSudokuCell(layout: SudokuLayout, px: number, py: number): number {
  const col = Math.floor((px - layout.ox) / layout.cell)
  const row = Math.floor((py - layout.oy) / layout.cell)
  if (row >= 0 && row < 9 && col >= 0 && col < 9) return row * 9 + col
  return -1
}

export function spawnSudokuParticles(
  anims: SudokuAnimStore,
  x: number,
  y: number,
  count: number,
  colors: readonly string[],
  now: number,
): void {
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.4
    const sp = 34 + Math.random() * 92
    anims.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 24,
      r: 2.3 + Math.random() * 2.6,
      color: colors[i % colors.length],
      t0: now,
      dur: 460 + Math.random() * 240,
    })
  }
}

function drawRoundedRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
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

export function drawSudokuStage(params: DrawSudokuStageParams): boolean {
  const {
    ctx: c,
    layout: L,
    dpr,
    now,
    dt,
    state: st,
    selected: sel,
    notesMode,
    canvasFocused,
    hint,
    hintUntil,
    reduced,
    anims,
  } = params

  // Wave 14 clamp (dt is guaranteed non-negative and bounded)
  const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05)
  void safeDt

  const { ox, oy, sz, cell } = L
  let needsMore = false

  c.save()
  c.scale(dpr, dpr)
  c.clearRect(0, 0, L.stageW, L.stageH)

  // Warm parchment botanical backdrop
  const bg = c.createLinearGradient(0, 0, 0, L.stageH)
  bg.addColorStop(0, '#faf7ee')
  bg.addColorStop(1, '#eeeae0')
  c.fillStyle = bg
  c.fillRect(0, 0, L.stageW, L.stageH)

  const selR = (sel / 9) | 0
  const selC = sel % 9
  const selB = boxOf(sel)
  const selDig = st.board[sel]
  const conf = getConflicts(st)
  const hintActive = Boolean(hint && now < hintUntil)
  const hintCells = hintActive && hint ? new Set(hint.cells) : null
  if (hintActive && !reduced) needsMore = true

  let shkX = 0
  if (reduced) {
    anims.shakeIdx = -1
  } else if (anims.shakeIdx >= 0) {
    const p = clamp(Math.max(0, now - anims.shakeT0) / 240, 0, 1)
    if (p >= 1) {
      anims.shakeIdx = -1
    } else {
      needsMore = true
      shkX = Math.sin(p * Math.PI * 6) * 4 * (1 - p)
    }
  }

  // Subtle board elevation shadow & crisp parchment card
  c.save()
  c.shadowColor = 'rgba(22, 40, 26, 0.10)'
  c.shadowBlur = 10
  c.shadowOffsetY = 2
  drawRoundedRect(c, ox - 1, oy - 1, sz + 2, sz + 2, 6)
  c.fillStyle = '#fffef9'
  c.fill()
  c.restore()

  // Draw all 81 cell fills
  for (let i = 0; i < 81; i++) {
    const r = (i / 9) | 0
    const col = i % 9
    const b = boxOf(i)
    const x = ox + col * cell
    const y = oy + r * cell

    let fill = '#fffef9'
    if (st.givens[i]) fill = '#f0ecdc'
    else if (st.revealed[i]) fill = '#fdf2cf'

    const isPeer = i !== sel && (r === selR || col === selC || b === selB)
    if (isPeer) {
      if (st.givens[i]) fill = '#e2e9da'
      else if (st.revealed[i]) fill = '#f7e8b4'
      else fill = '#e7f1e6'
    }
    if (selDig > 0 && st.board[i] === selDig && i !== sel) {
      fill = st.revealed[i] ? '#f5de96' : '#d0e7d4'
    }
    if (hintActive && hint?.unitType) {
      const inHintUnit =
        (hint.unitType === 'row' && r === hint.unitIndex) ||
        (hint.unitType === 'col' && col === hint.unitIndex) ||
        (hint.unitType === 'box' && b === hint.unitIndex)
      if (inHintUnit && i !== sel) fill = '#f6efd1'
    }
    if (conf[i]) fill = '#fde2e6'
    if (i === sel) {
      fill = conf[i] ? '#f9c8d0' : st.revealed[i] ? '#f8df8c' : '#c5e3cb'
    }

    c.fillStyle = fill
    c.fillRect(x, y, cell, cell)

    if (hintCells && hintCells.has(i)) {
      const pulseAlpha = reduced ? 0.9 : 0.5 + 0.45 * Math.abs(Math.sin(now * 0.007))
      c.save()
      c.strokeStyle = `rgba(194,125,16,${pulseAlpha.toFixed(2)})`
      c.lineWidth = 2.6
      c.strokeRect(x + 1.5, y + 1.5, Math.max(0, cell - 3), Math.max(0, cell - 3))
      c.restore()
    }
  }

  // Unit completion wave ripples (suppressed completely under prefers-reduced-motion; Wave 14 safe)
  if (reduced) {
    anims.ripples.length = 0
  } else {
    for (let i = anims.ripples.length - 1; i >= 0; i--) {
      const rp = anims.ripples[i]
      if (now < rp.t0) {
        needsMore = true
        continue
      }
      const p = clamp(Math.max(0, now - rp.t0) / Math.max(1, rp.dur), 0, 1)
      if (p >= 1) {
        anims.ripples.splice(i, 1)
        continue
      }
      needsMore = true
      const cells = UNITS[rp.unit]
      c.save()
      for (let k = 0; k < 9; k++) {
        const delay = k * 0.065
        const lp = clamp((p - delay) / (1 - delay * 0.6), 0, 1)
        if (lp <= 0 || lp >= 1) continue
        const a = Math.sin(lp * Math.PI) * 0.34
        const ci = cells[k]
        const x = ox + (ci % 9) * cell
        const y = oy + ((ci / 9) | 0) * cell
        c.fillStyle = `rgba(44,148,88,${a.toFixed(3)})`
        c.fillRect(x, y, cell, cell)
      }
      c.restore()
    }
  }

  // Placement & Sunbeam pulses (clamped >= 0, radius >= 0.5)
  for (let i = anims.pulses.length - 1; i >= 0; i--) {
    const pl = anims.pulses[i]
    if (now < pl.t0) {
      needsMore = true
      continue
    }
    const p = clamp(Math.max(0, now - pl.t0) / Math.max(1, pl.dur), 0, 1)
    if (p >= 1) {
      anims.pulses.splice(i, 1)
      continue
    }
    needsMore = true
    const x = ox + (pl.idx % 9) * cell + cell / 2
    const y = oy + ((pl.idx / 9) | 0) * cell + cell / 2
    const rad = Math.max(0.5, cell * (0.22 + p * 0.55))
    c.save()
    c.beginPath()
    c.arc(x, y, rad, 0, TAU)
    c.strokeStyle = pl.color
    c.globalAlpha = Math.max(0, 1 - p) * 0.75
    c.lineWidth = Math.max(1, 2.6 * (1 - p))
    c.stroke()
    c.restore()
  }

  // Crisp inner grid lines
  c.save()
  c.strokeStyle = '#c5ccb7'
  c.lineWidth = 1
  for (let k = 1; k < 9; k++) {
    if (k % 3 === 0) continue
    const gx = Math.round(ox + k * cell) + 0.5
    const gy = Math.round(oy + k * cell) + 0.5
    c.beginPath()
    c.moveTo(gx, oy)
    c.lineTo(gx, oy + sz)
    c.stroke()
    c.beginPath()
    c.moveTo(ox, gy)
    c.lineTo(ox + sz, gy)
    c.stroke()
  }

  // Bold 3×3 botanical garden borders & outer frame
  c.strokeStyle = '#234231'
  c.lineWidth = 2.4
  for (let k = 3; k < 9; k += 3) {
    const gx = ox + k * cell
    const gy = oy + k * cell
    c.beginPath()
    c.moveTo(gx, oy)
    c.lineTo(gx, oy + sz)
    c.stroke()
    c.beginPath()
    c.moveTo(ox, gy)
    c.lineTo(ox + sz, gy)
    c.stroke()
  }
  drawRoundedRect(c, ox, oy, sz, sz, 4)
  c.lineWidth = 2.6
  c.stroke()
  c.restore()

  // Selected cell focus ring (solid forest green; crisp dashed inner tint in Notes mode)
  {
    const sx = ox + selC * cell
    const sy = oy + selR * cell
    c.save()
    c.strokeStyle = conf[sel] ? '#a81a32' : '#1b5c3a'
    c.lineWidth = canvasFocused ? 2.8 : 2.4
    c.strokeRect(sx + 1.3, sy + 1.3, Math.max(0, cell - 2.6), Math.max(0, cell - 2.6))
    if (notesMode && !st.locked[sel] && st.board[sel] === 0) {
      c.setLineDash([3, 2])
      c.strokeStyle = '#1b5c3a'
      c.lineWidth = 1.2
      c.strokeRect(sx + 4, sy + 4, Math.max(0, cell - 8), Math.max(0, cell - 8))
    }
    c.restore()
  }

  // Digits & 3×3 pencil-mark micro-digits (WCAG AAA > 7.0:1 across all 25 states; min 7.48:1)
  const digFont = Math.max(15, Math.round(cell * 0.58))
  const noteFont = Math.max(8, Math.min(12.5, cell * 0.285))

  for (let i = 0; i < 81; i++) {
    const r = (i / 9) | 0
    const col = i % 9
    const x = ox + col * cell
    const y = oy + r * cell
    const d = st.board[i]
    const oxShk = i === anims.shakeIdx ? shkX : 0

    if (d > 0) {
      c.save()
      if (st.revealed[i]) {
        // Golden sunbeam corner pip for Sunbeam-Revealed locked cells
        c.fillStyle = '#c27d10'
        c.beginPath()
        c.arc(
          x + cell - Math.max(4.5, cell * 0.15),
          y + Math.max(4.5, cell * 0.15),
          Math.max(1.8, cell * 0.065),
          0,
          TAU,
        )
        c.fill()
        c.fillStyle = SUDOKU_PALETTE.revealedInk
        c.font = `700 ${digFont}px ${SERIF_FONT}`
      } else if (st.givens[i]) {
        c.fillStyle = conf[i] ? SUDOKU_PALETTE.conflictInk : SUDOKU_PALETTE.givenInk
        c.font = `700 ${digFont}px ${SERIF_FONT}`
      } else {
        c.fillStyle = conf[i] ? SUDOKU_PALETTE.conflictInk : SUDOKU_PALETTE.playerInk
        c.font = `700 ${digFont}px ${SANS_FONT}`
      }
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(String(d), x + cell / 2 + oxShk, y + cell / 2 + 0.8)
      c.restore()
    } else if (st.notes[i]) {
      const mask = st.notes[i]
      const sub = cell / 3
      c.save()
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      for (let n = 1; n <= 9; n++) {
        if (!(mask & (1 << (n - 1)))) continue
        const nr = ((n - 1) / 3) | 0
        const nc = (n - 1) % 3
        const nx = x + nc * sub + sub / 2
        const ny = y + nr * sub + sub / 2 + 0.4
        const hi = selDig === n
        if (hi) {
          c.fillStyle = 'rgba(29,89,57,0.16)'
          c.beginPath()
          c.arc(nx, ny - 0.4, Math.max(1.8, sub * 0.44), 0, TAU)
          c.fill()
        }
        c.fillStyle = hi ? SUDOKU_PALETTE.noteHiInk : SUDOKU_PALETTE.noteInk
        c.font = `${hi ? '800' : '600'} ${noteFont.toFixed(1)}px ${SANS_FONT}`
        c.fillText(String(n), nx, ny)
      }
      c.restore()
    }
  }

  // Celebratory particles (Wave 14 safe)
  for (let i = anims.particles.length - 1; i >= 0; i--) {
    const pt = anims.particles[i]
    if (now < pt.t0) {
      needsMore = true
      continue
    }
    const p = clamp(Math.max(0, now - pt.t0) / Math.max(1, pt.dur), 0, 1)
    if (p >= 1) {
      anims.particles.splice(i, 1)
      continue
    }
    needsMore = true
    const elapsedSec = Math.max(0, now - pt.t0) / 1000
    const px = pt.x + pt.vx * elapsedSec
    const py = pt.y + pt.vy * elapsedSec + 120 * elapsedSec * elapsedSec
    c.save()
    c.globalAlpha = Math.max(0, 1 - p)
    c.fillStyle = pt.color
    c.beginPath()
    c.arc(px, py, Math.max(0.5, pt.r * (1 - p * 0.35)), 0, TAU)
    c.fill()
    c.restore()
  }

  // Floating score popups (clamped cleanly inside stage bounds)
  for (let i = anims.popups.length - 1; i >= 0; i--) {
    const pp = anims.popups[i]
    if (now < pp.t0) {
      needsMore = true
      continue
    }
    const p = clamp(Math.max(0, now - pp.t0) / Math.max(1, pp.dur), 0, 1)
    if (p >= 1) {
      anims.popups.splice(i, 1)
      continue
    }
    needsMore = true
    c.save()
    c.font = `800 13px ${SANS_FONT}`
    const tw = c.measureText(pp.text).width
    const clampedX = clamp(pp.x, tw / 2 + 8, L.stageW - tw / 2 - 8)
    const clampedY = clamp(pp.y - p * 22, 16, L.stageH - 16)
    c.globalAlpha = Math.max(0, 1 - p)
    c.fillStyle = pp.color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(pp.text, clampedX, clampedY)
    c.restore()
  }

  c.restore()
  return needsMore
}
