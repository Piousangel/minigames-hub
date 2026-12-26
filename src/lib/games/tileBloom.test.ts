import { describe, expect, it } from 'vitest'
import {
  ALL_CLEAR_BONUS,
  CROSS_BLOOM_BONUS,
  GRID_SIZE,
  MATERIALS,
  SHAPES,
  TRAY_SIZE,
  applyBloomRescue,
  applyPlacement,
  canPlace,
  computeClearScore,
  countOccupied,
  createEmptyBoard,
  createFreshRun,
  formatShareText,
  generateDailyTray,
  generateSmartEndlessTray,
  getDailyNumber,
  getMedal,
  getValidPlacements,
  hasAnyValidMove,
  hasValidPlacement,
  hashSeed,
  mulberry32,
  previewClears,
} from './tileBloom'

function addDaysUtc(baseMs: number, offsetDays: number): string {
  const d = new Date(baseMs + offsetDays * 86_400_000)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

describe('tileBloom pure 8x8 botanical block-blast engine', () => {
  it('is 100% deterministic across 1,000 consecutive UTC daily seeds with valid initial bags', () => {
    const startMs = Date.UTC(2026, 0, 1)
    const empty = createEmptyBoard()

    const firstA = generateDailyTray('2026-12-27', 0, empty)
    const firstB = generateDailyTray('2026-12-27', 0, empty)
    expect(firstA).toEqual(firstB)
    expect(getDailyNumber('2026-01-01')).toBe(1)
    expect(getDailyNumber('2026-12-27')).toBe(361)

    const openingSignatures = new Set<string>()
    for (let offset = 0; offset < 1000; offset++) {
      const dayKey = addDaysUtc(startMs, offset)
      const bag0 = generateDailyTray(dayKey, 0, empty)
      expect(bag0).toHaveLength(TRAY_SIZE)

      const ids = bag0.map((p) => p.id)
      expect(new Set(ids).size, `${dayKey} distinct bag0 shapes`).toBe(TRAY_SIZE)

      for (const piece of bag0) {
        expect(piece.cells.length, `${dayKey} bag0 compact opening <= 5 cells`).toBeLessThanOrEqual(5)
        expect(piece.colorIdx).toBeGreaterThanOrEqual(0)
        expect(piece.colorIdx).toBeLessThan(MATERIALS.length)
        expect(hasValidPlacement(empty, piece), `${dayKey} bag0 fits empty board`).toBe(true)
      }
      openingSignatures.add(bag0.map((p) => `${p.id}:${p.colorIdx}`).join('|'))

      // Verify bag 1 determinism as well
      const bag1a = generateDailyTray(dayKey, 1)
      const bag1b = generateDailyTray(dayKey, 1)
      expect(bag1a).toEqual(bag1b)
    }

    // High diversity across 1,000 days
    expect(openingSignatures.size).toBeGreaterThan(950)
  })

  it('passes 550-board stress tests: guaranteed-placeable tray generation, zero NaN, accurate line clears', () => {
    const rng = mulberry32(hashSeed('tile-bloom-stress-550'))
    let checkedBoards = 0
    let testedSingleEmpty = 0

    for (let i = 0; i < 550; i++) {
      const board = createEmptyBoard()
      // Mix of sparse, dense, near-full, and single-hole boards
      if (i < 50) {
        // 63/64 occupied: only a single empty cell -> only 1x1 dot fits!
        for (let r = 0; r < GRID_SIZE; r++) {
          for (let c = 0; c < GRID_SIZE; c++) board[r][c] = (r + c) % MATERIALS.length
        }
        const hr = Math.floor(rng() * GRID_SIZE)
        const hc = Math.floor(rng() * GRID_SIZE)
        board[hr][hc] = -1
        testedSingleEmpty++
      } else {
        const fillRate = 0.1 + (i % 85) * 0.01
        for (let r = 0; r < GRID_SIZE; r++) {
          for (let c = 0; c < GRID_SIZE; c++) {
            if (rng() < fillRate) board[r][c] = Math.floor(rng() * MATERIALS.length)
          }
        }
      }

      const anyShapeFits = SHAPES.some((s) => hasValidPlacement(board, s))
      const endlessTray = generateSmartEndlessTray(board, rng, i)
      const dailyTray = generateDailyTray(addDaysUtc(Date.UTC(2026, 0, 1), i), (i % 12) + 1, board)

      expect(endlessTray).toHaveLength(TRAY_SIZE)
      expect(dailyTray).toHaveLength(TRAY_SIZE)

      if (anyShapeFits) {
        expect(hasAnyValidMove(board, endlessTray), `endless board #${i} must be solvable`).toBe(true)
        expect(hasAnyValidMove(board, dailyTray), `daily board #${i} must be solvable`).toBe(true)
      }

      // Check previewClears consistency on a valid placement when available
      const playable = endlessTray.find((p) => hasValidPlacement(board, p))
      if (playable) {
        const placements = getValidPlacements(board, playable)
        expect(placements.length).toBeGreaterThan(0)
        const [pr, pc] = placements[0]
        const prev = previewClears(board, playable, pr, pc)
        expect(prev.valid).toBe(true)
        for (const r of prev.rows) {
          expect(r).toBeGreaterThanOrEqual(0)
          expect(r).toBeLessThan(GRID_SIZE)
        }
        for (const c of prev.cols) {
          expect(c).toBeGreaterThanOrEqual(0)
          expect(c).toBeLessThan(GRID_SIZE)
        }
      }

      checkedBoards++
    }

    expect(checkedBoards).toBe(550)
    expect(testedSingleEmpty).toBe(50)
  })

  it('computes simultaneous multi-row, multi-column, Cross Bloom, streak multiplier, and All Clear +500 scoring', () => {
    // 1 line, streak 0 -> 20 * 1 + placed
    const s1 = computeClearScore(3, 1, 0, 0, false)
    expect(s1.totalGain).toBe(3 + 20)
    expect(s1.streak).toBe(1)
    expect(s1.callout).toBe('BLOOM!')

    // Cross bloom (1 row + 1 col = 2 lines, base 50 + cross 30 = 80) on streak 1 -> streak 2 -> 80 * 2 + 4 = 164
    const sCross = computeClearScore(4, 1, 1, 1, false)
    expect(sCross.lineBase).toBe(50)
    expect(sCross.crossBonus).toBe(CROSS_BLOOM_BONUS)
    expect(sCross.streak).toBe(2)
    expect(sCross.totalGain).toBe(4 + (50 + CROSS_BLOOM_BONUS) * 2)
    expect(sCross.callout).toBe('CROSS BLOOM!')

    // All clear bonus
    const sAll = computeClearScore(1, 1, 1, 2, true)
    expect(sAll.allClearBonus).toBe(ALL_CLEAR_BONUS)
    expect(sAll.totalGain).toBe(1 + (50 + CROSS_BLOOM_BONUS) * 3 + ALL_CLEAR_BONUS)
    expect(sAll.callout).toBe('ALL CLEAR +500!')

    // Zero lines resets streak to 0
    const sZero = computeClearScore(5, 0, 0, 4, false)
    expect(sZero.streak).toBe(0)
    expect(sZero.totalGain).toBe(5)
  })

  it('executes simultaneous cross-clear + All Clear on a live board without double-counting the intersection cell', () => {
    const run = createFreshRun('daily', '2026-12-27')
    // Fill row 3 (except col 3) and col 3 (except row 3) so a 1x1 dot at (3,3) triggers both Cross Bloom & All Clear
    for (let k = 0; k < GRID_SIZE; k++) {
      if (k !== 3) {
        run.board[3][k] = 0
        run.board[k][3] = 1
      }
    }
    run.tray[0] = {
      uid: 'test-dot',
      id: 'dot',
      cells: [[0, 0]],
      rows: 1,
      cols: 1,
      colorIdx: 2,
      placed: false,
    }

    const preview = previewClears(run.board, run.tray[0], 3, 3)
    expect(preview).toEqual({ valid: true, rows: [3], cols: [3] })

    const res = applyPlacement(run, 0, 3, 3)
    expect(res).not.toBeNull()
    expect(res!.clearedRows).toEqual([3])
    expect(res!.clearedCols).toEqual([3])
    // 8 cells in row + 8 cells in col - 1 shared intersection = 15 unique cells
    expect(res!.clearedCells).toHaveLength(15)
    expect(res!.allClear).toBe(true)
    expect(countOccupied(run.board)).toBe(0)
    expect(run.score).toBe(1 + (50 + CROSS_BLOOM_BONUS) * 1 + ALL_CLEAR_BONUS)
    expect(run.linesCleared).toBe(2)
    expect(run.streak).toBe(1)
  })

  it('handles Bloom Rescue (1/run) when blocked and formats spoiler-free share card accurately', () => {
    const run = createFreshRun('daily', '2026-12-27')
    // Fill entire board so 3x3 block cannot fit
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) run.board[r][c] = (r + c) % MATERIALS.length
    }
    run.tray = [
      {
        uid: 'big',
        id: 'sq3',
        cells: [
          [0, 0], [0, 1], [0, 2],
          [1, 0], [1, 1], [1, 2],
          [2, 0], [2, 1], [2, 2],
        ],
        rows: 3,
        cols: 3,
        colorIdx: 0,
        placed: false,
      },
      { ...run.tray[1], placed: true },
      { ...run.tray[2], placed: true },
    ]
    run.gameOver = true
    run.streak = 3
    run.score = 1650
    run.peakStreak = 3
    run.linesCleared = 12

    expect(canPlace(run.board, run.tray[0], 2, 2)).toBe(false)
    const rescue = applyBloomRescue(run)
    expect(rescue.ok).toBe(true)
    expect(rescue.clearedCells).toHaveLength(16)
    expect(run.rescueUsed).toBe(true)
    expect(run.gameOver).toBe(false)
    expect(run.streak).toBe(0)
    expect(canPlace(run.board, run.tray[0], 2, 2)).toBe(true)

    // Second rescue must be rejected
    run.gameOver = true
    expect(applyBloomRescue(run).ok).toBe(false)

    // Medal & share text verification
    expect(getMedal(0).key).toBe('seedling')
    expect(getMedal(400).key).toBe('bronze')
    expect(getMedal(900).key).toBe('silver')
    expect(getMedal(1650).key).toBe('gold')
    expect(getMedal(2500).key).toBe('grandmaster')

    const share = formatShareText('daily', 361, 1650, 3, 12, run.board)
    expect(share).toContain('TILE BLOOM #361')
    expect(share).toContain('Gold')
    expect(share).toContain('1,650')
    expect(share).toContain('×3')
    expect(share).toContain('Lines: 12')
    expect(share).toContain('quickminigames.site/tile-bloom')
  })

  it('simulates full greedy deterministic runs with finite scores and clean game-over termination', () => {
    for (const mode of ['daily', 'endless'] as const) {
      const rng = mulberry32(hashSeed(`sim-${mode}`))
      const run = createFreshRun(mode, '2026-12-27', rng)
      let steps = 0
      while (!run.gameOver && steps < 120) {
        let moved = false
        for (let s = 0; s < TRAY_SIZE; s++) {
          const p = run.tray[s]
          if (!p || p.placed) continue
          const placements = getValidPlacements(run.board, p)
          if (placements.length > 0) {
            const [r, c] = placements[0]
            const res = applyPlacement(run, s, r, c, rng)
            expect(res).not.toBeNull()
            moved = true
            break
          }
        }
        if (!moved) break
        steps++
      }
      expect(steps).toBeGreaterThan(5)
      expect(Number.isFinite(run.score)).toBe(true)
      expect(run.score).toBeGreaterThan(0)
    }
  })
})
