import { describe, expect, it, vi } from 'vitest'
import {
  AIM_CANCEL_Y,
  BUBBLE_COLORS,
  CLEAR_BONUS,
  DANGER_LINE_Y,
  DANGER_WARN_ROW,
  DEWDROP_PALETTE,
  DROP_SCORE,
  GARDEN_BUBBLE_R,
  GARDEN_COLS,
  GARDEN_DEATH_ROW,
  GARDEN_FIELD_H,
  GARDEN_FIELD_W,
  GARDEN_FILL_ROWS,
  GARDEN_MAX_ROWS,
  GARDEN_SHOOTER,
  MAX_AIM_ANGLE,
  MAX_COMBO_MULT,
  MISSES_PER_DROP,
  NUM_COLORS,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
  POP_SCORE,
  aimAngleFromPoint,
  buildAlignedAimGuide,
  clampAimAngle,
  createGardenBubbleGame,
  drawGardenBubbleBoard,
  emptyGardenGrid,
  gardenCellCenter,
  gardenCellX,
  gardenCellY,
  gardenColsInRow,
  gardenNeighbors,
  gardenStateFromGrid,
  isDangerActive,
  lowestOccupiedRow,
  remainingBubbles,
  shootGardenBubble,
  statusHintCopy,
  swapGardenBubbles,
  traceGardenShot,
} from './garden'

describe('Garden Dewdrop Bubble Shooter — Geometry & Danger Separation', () => {
  it('provides 11 rows (0..10) with >= 6 open rows below start stack and danger line >= 60px above shooter', () => {
    expect(GARDEN_MAX_ROWS).toBe(11)
    expect(GARDEN_DEATH_ROW).toBe(10)
    expect(GARDEN_DEATH_ROW - GARDEN_FILL_ROWS).toBeGreaterThanOrEqual(6)

    // Danger line sits cleanly below row 9 bottom and well above shooter turret (zero overlap!)
    const row9Bottom = gardenCellY(9) + GARDEN_BUBBLE_R
    expect(DANGER_LINE_Y).toBeGreaterThanOrEqual(row9Bottom)
    expect(GARDEN_SHOOTER.y - DANGER_LINE_Y).toBeGreaterThanOrEqual(60)
    expect(GARDEN_SHOOTER.y + GARDEN_BUBBLE_R).toBeLessThan(GARDEN_FIELD_H)
  })

  it('defines 5 distinct CVD-encoded dewdrops with unique symbols and palette tokens', () => {
    expect(DEWDROP_PALETTE).toHaveLength(NUM_COLORS)
    const symbols = new Set(DEWDROP_PALETTE.map((d) => d.symbol))
    const fills = new Set(DEWDROP_PALETTE.map((d) => d.fill))
    expect(symbols.size).toBe(NUM_COLORS)
    expect(fills.size).toBe(NUM_COLORS)
    expect(BUBBLE_COLORS.paperBg).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('aimAngleFromPoint clamps upward angles and cancels when dragged below shooter threshold', () => {
    const up = aimAngleFromPoint(GARDEN_SHOOTER.x, 120)
    expect(up.cancelled).toBe(false)
    expect(Math.abs(up.angle)).toBeLessThan(0.01)

    const farRight = aimAngleFromPoint(GARDEN_FIELD_W + 400, GARDEN_SHOOTER.y - 2)
    expect(farRight.cancelled).toBe(false)
    expect(farRight.angle).toBeCloseTo(MAX_AIM_ANGLE, 4)

    const below = aimAngleFromPoint(GARDEN_SHOOTER.x + 120, AIM_CANCEL_Y + 5)
    expect(below.cancelled).toBe(true)

    expect(clampAimAngle(Number.NaN)).toBe(0)
    expect(clampAimAngle(99)).toBe(MAX_AIM_ANGLE)
    expect(clampAimAngle(-99)).toBe(-MAX_AIM_ANGLE)
  })
})

describe('Garden Dewdrop Bubble Shooter — Wall-Bounce Raycast & Ghost Snap', () => {
  it('traces multi-bounce bank shots off left and right greenhouse rails and returns exact landing hex cell', () => {
    const grid = emptyGardenGrid(0)
    grid[0][0] = 2 // anchor out of the path
    const state = gardenStateFromGrid(grid, 0, 1)

    // Steep right bank shot should bounce off right wall (and possibly left wall) before reaching top
    const trace = traceGardenShot(state, (68 * Math.PI) / 180)
    expect(trace.bounces.length).toBeGreaterThanOrEqual(1)
    expect(trace.bounces[0].x).toBeCloseTo(PLAYFIELD_RIGHT - GARDEN_BUBBLE_R, 1)
    expect(trace.cell).not.toBeNull()
    expect(trace.path.length).toBeGreaterThan(20)

    // Steep left bank shot bounces off left wall first
    const leftTrace = traceGardenShot(state, (-68 * Math.PI) / 180)
    expect(leftTrace.bounces.length).toBeGreaterThanOrEqual(1)
    expect(leftTrace.bounces[0].x).toBeCloseTo(PLAYFIELD_LEFT + GARDEN_BUBBLE_R, 1)
    expect(leftTrace.cell).not.toBeNull()
  })

  it('aligns aim guide terminal endpoint to exact landing ghost center (snapX, snapY) for vertical, angled, and bank shots', () => {
    let seed = 7
    const rng = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed / 0x80000000
    }
    const state = createGardenBubbleGame(rng)
    for (const angle of [0, 0.32, -0.45, (64 * Math.PI) / 180, (-64 * Math.PI) / 180]) {
      const trace = traceGardenShot(state, angle)
      expect(trace.cell).not.toBeNull()
      const guide = buildAlignedAimGuide(trace, state.rowOffsetParity)
      expect(guide.length).toBe(2 + trace.bounces.length)
      const snap = gardenCellCenter(trace.cell!.row, trace.cell!.col, state.rowOffsetParity)
      const end = guide[guide.length - 1]
      expect(Math.hypot(end.x - snap.x, end.y - snap.y)).toBeLessThan(1e-6)
    }
  })
})

describe('Garden Dewdrop Bubble Shooter — Swap, Combos, Avalanche Drops, Miss Counter & Ceiling Descent', () => {
  it('createGardenBubbleGame initializes 4 filled rows with distinct current/next colors when possible', () => {
    let seed = 13
    const rng = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed / 0x80000000
    }
    const s = createGardenBubbleGame(rng)
    expect(remainingBubbles(s)).toBe(10 + 9 + 10 + 9)
    expect(s.missesLeft).toBe(MISSES_PER_DROP)
    expect(s.current).not.toBe(s.next)
    expect(s.over).toBe(false)
    expect(s.cleared).toBe(false)
  })

  it('swapGardenBubbles swaps current and next colors without mutating original state', () => {
    const grid = emptyGardenGrid(0)
    grid[0][0] = 0
    const s = gardenStateFromGrid(grid, 2, 4)
    const swapped = swapGardenBubbles(s)
    expect(swapped.current).toBe(4)
    expect(swapped.next).toBe(2)
    expect(s.current).toBe(2)
  })

  it('pops 3+ matches with chain combo multipliers, 2x avalanche drop bonus, and +500 clear bonus', () => {
    // 1. Setup: two color-0 bubbles at top center + color-1 bubble hanging strictly from (0,5) + anchor at (0,0)
    const grid = emptyGardenGrid(0)
    grid[0][0] = 3
    grid[0][4] = 0
    grid[0][5] = 0
    grid[1][5] = 1 // hangs only from (0,5)
    const s1 = gardenStateFromGrid(grid, 0, 3, { combo: 1 }) // already 1-streak -> next match is combo 2 (x2!)

    const res1 = shootGardenBubble(s1, 0, () => 0)
    expect(res1.events.popped.length).toBe(3)
    expect(res1.events.dropped.length).toBe(1)
    expect(res1.combo).toBe(2)
    expect(res1.events.comboMult).toBe(2)
    expect(res1.events.pointsEarned).toBe((3 * POP_SCORE + 1 * DROP_SCORE) * 2)
    expect(res1.missesLeft).toBe(MISSES_PER_DROP) // matching shot does NOT decrement miss counter!

    // 2. Clearing final cluster adds CLEAR_BONUS (+500)
    const grid2 = emptyGardenGrid(0)
    grid2[0][4] = 2
    grid2[0][5] = 2
    const s2 = gardenStateFromGrid(grid2, 2, 0, { combo: 5 }) // capped at MAX_COMBO_MULT (4)
    const res2 = shootGardenBubble(s2, 0, () => 0)
    expect(res2.cleared).toBe(true)
    expect(res2.events.comboMult).toBe(MAX_COMBO_MULT)
    expect(res2.events.clearBonus).toBe(CLEAR_BONUS)
    expect(res2.score).toBe(3 * POP_SCORE * MAX_COMBO_MULT + CLEAR_BONUS)
  })

  it('decrements miss counter on non-matching shots and descends ceiling with parity preservation', () => {
    const grid = emptyGardenGrid(0)
    grid[0][0] = 2
    grid[0][9] = 4 // far right wide row cell
    const startX = gardenCellX(0, 9, 0)
    const s = gardenStateFromGrid(grid, 1, 3, { missesLeft: 1, rowOffsetParity: 0 })

    // Shooting straight up misses a 3-match -> triggers ceiling drop!
    const after = shootGardenBubble(s, 0, () => 0.4)
    expect(after.events.ceilingDropped).toBe(true)
    expect(after.ceilingDrops).toBe(1)
    expect(after.missesLeft).toBe(MISSES_PER_DROP)
    expect(after.rowOffsetParity).toBe(1) // parity flipped!
    // Old row 0 (10 cols) became row 1 (still 10 cols because (1 + 1) % 2 === 0!) with identical X coordinate!
    expect(gardenColsInRow(1, after.rowOffsetParity)).toBe(GARDEN_COLS)
    expect(after.grid[1][9]).toBe(4)
    expect(gardenCellX(1, 9, after.rowOffsetParity)).toBeCloseTo(startX, 5)
    expect(gardenNeighbors(1, 9, after.rowOffsetParity).length).toBeGreaterThan(0)
  })

  it('flags danger warning within 2 rows of death row and triggers game-over at death row', () => {
    const grid = emptyGardenGrid(0)
    grid[0][0] = 0
    grid[DANGER_WARN_ROW][2] = 1
    const near = gardenStateFromGrid(grid, 0, 1)
    expect(lowestOccupiedRow(near)).toBe(DANGER_WARN_ROW)
    expect(isDangerActive(near)).toBe(true)
    expect(near.over).toBe(false)

    grid[GARDEN_DEATH_ROW][2] = 2
    const dead = gardenStateFromGrid(grid, 0, 1)
    expect(dead.over).toBe(true)
    expect(isDangerActive(dead)).toBe(false)
  })

  it('keeps mobile and desktop hint copy cleanly separated by platform', () => {
    const playing = statusHintCopy('playing', false)
    expect(playing.mobile).not.toMatch(/mouse|Space|←|→|click/i)
    expect(playing.desktop).not.toMatch(/finger|lift/i)

    const cancelled = statusHintCopy('playing', true)
    expect(cancelled.mobile).toMatch(/cancel/i)
    expect(cancelled.desktop).toMatch(/cancel/i)

    const won = statusHintCopy('won', false)
    expect(won.mobile).toBe(won.desktop)
    expect(won.desktop.length).toBeLessThanOrEqual(52)

    const over = statusHintCopy('over', false)
    expect(over.mobile).toBe(over.desktop)
    expect(over.desktop.length).toBeLessThanOrEqual(52)
  })

  it('draws the complete greenhouse board without throwing on mock 2D context', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      arcTo: vi.fn(),
      ellipse: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      setLineDash: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn((t: string) => ({ width: t.length * 8 })),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D

    const state = createGardenBubbleGame(() => 0.3)
    const trace = traceGardenShot(state, 0.4)
    expect(() =>
      drawGardenBubbleBoard(ctx, state, {
        aimAngle: 0.4,
        aimCancelled: false,
        trace,
        activeShot: null,
        popRings: [{ x: 120, y: 120, color: '#fff', life: 0.5 }],
        particles: [{ x: 120, y: 120, vx: 1, vy: 1, size: 3, color: '#fff', life: 0.5 }],
        falling: [{ x: 150, y: 200, vx: 1, vy: 2, color: 2, life: 0.8 }],
        popups: [{ x: 200, y: 180, vy: -1, text: '+60', subtext: 'COMBO ×2', gold: true, life: 0.9 }],
        recoil: 0.4,
        shakeX: 1,
        shakeY: 0,
        reducedMotion: false,
        paused: false,
      }),
    ).not.toThrow()
  })
})
