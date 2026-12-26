import { describe, expect, it } from 'vitest'
import {
  HAND_10,
  HAND_5,
  HAND_7,
  MAX_CAMPAIGN_LEVEL,
  MAX_HEARTS,
  buildShareText,
  clamp,
  computeAxisLockedSteps,
  computeLineClues,
  computeStarsAndScore,
  createDragSession,
  createPuzzleState,
  createRunTimer,
  deduceLine,
  deriveClues,
  formatTime,
  generateCampaignPuzzle,
  generateDailyPuzzle,
  getDailyNumber,
  getUtcDayKey,
  solveLineLogic,
  stateApplyCell,
  stateApplyHint,
  stateCommitStroke,
  stateRestart,
  stateUndo,
  updateRunTimer,
  verifyPuzzleLineLogic,
} from './nonogramBloom'
import {
  computeNonogramLayout,
  drawNonogramBloomStage,
  hitTestNonogramCell,
  roundRectPath,
  type NonogramAnimStore,
} from './nonogramBloomCanvas'

describe('Nonogram Bloom — Pure Zero-Guessing Picross Engine', () => {
  it('unpacks all curated botanical motif libraries with exact square lengths', () => {
    expect(HAND_5).toHaveLength(20)
    expect(HAND_7).toHaveLength(15)
    expect(HAND_10).toHaveLength(12)
    for (const [name, flat] of HAND_5) {
      expect(flat.length, `HAND_5 ${name}`).toBe(25)
    }
    for (const [name, flat] of HAND_7) {
      expect(flat.length, `HAND_7 ${name}`).toBe(49)
    }
    for (const [name, flat] of HAND_10) {
      expect(flat.length, `HAND_10 ${name}`).toBe(100)
    }
  })

  it('verifies ALL 100 Campaign Blooms (5x5 -> 7x7 -> 10x10) are 100% uniquely solvable by pure line logic', () => {
    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const puzzle = generateCampaignPuzzle(lvl)
      expect(puzzle.mode).toBe('campaign')
      expect(puzzle.level).toBe(lvl)
      const expectedSize = lvl <= 20 ? 5 : lvl <= 50 ? 7 : 10
      expect(puzzle.size).toBe(expectedSize)

      const res = verifyPuzzleLineLogic(puzzle)
      expect(res.ok, `Campaign Bloom ${lvl} (${puzzle.name}) failed: ${res.reason}`).toBe(true)
      expect(res.passes).toBeGreaterThanOrEqual(1)
    }
  })

  it('verifies ALL 1,000 consecutive Daily UTC puzzles are 100% uniquely solvable by pure line logic', () => {
    const startUtc = Date.UTC(2026, 0, 1)
    for (let d = 0; d < 1000; d++) {
      const dayKey = getUtcDayKey(new Date(startUtc + d * 86400000))
      const puzzle = generateDailyPuzzle(dayKey)
      expect(puzzle.mode).toBe('daily')
      expect(puzzle.dayKey).toBe(dayKey)
      expect(puzzle.dayNumber).toBe(d + 1)
      expect(puzzle.size).toBe(10)

      const res = verifyPuzzleLineLogic(puzzle)
      expect(res.ok, `Daily UTC ${dayKey} (#${d + 1}) failed: ${res.reason}`).toBe(true)
      expect(res.passes).toBeGreaterThanOrEqual(2)
    }
  })

  it('is strictly deterministic across repeated runs for identical seeds', () => {
    const d1 = generateDailyPuzzle('2026-12-27')
    const d2 = generateDailyPuzzle('2026-12-27')
    expect(d1).toEqual(d2)

    const c1 = generateCampaignPuzzle(42)
    const c2 = generateCampaignPuzzle(42)
    expect(c1).toEqual(c2)
    expect(getDailyNumber('2026-01-01')).toBe(1)
  })

  it('deduces line overlaps and detects contradictions cleanly', () => {
    // 5-cell line with clue [4]: center 3 cells (indices 1,2,3 -> bits 0b01110 = 14) must be filled
    const d = deduceLine([4], 5, 0, 0)
    expect(d.valid).toBe(true)
    expect(d.mustFill).toBe(0b01110)
    expect(d.mustEmpty).toBe(0)

    // Zero clue forces all empty; having a filled bit is a contradiction
    expect(deduceLine([0], 5, 0, 0)).toEqual({ valid: true, mustFill: 0, mustEmpty: 0b11111 })
    expect(deduceLine([0], 5, 1, 0).valid).toBe(false)

    // Clue derivation + line solver roundtrip
    const grid = new Uint8Array([1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0])
    const { rowClues, colClues } = deriveClues(grid, 5)
    expect(computeLineClues(0b11011, 5)).toEqual([2, 2])
    const solved = solveLineLogic(rowClues, colClues, 5)
    expect(solved.solved).toBe(true)
    expect(solved.grid).toEqual(grid)
  })

  it('enforces Hint-locked Undo safety: hint-locked cells never create no-op undo entries or break prior valid undo steps', () => {
    const puzzle = generateCampaignPuzzle(1) // 5x5 Sprout
    const st = createPuzzleState(puzzle)

    // Fill two valid solution cells on distinct lines so at least one remains unlocked after Hint
    const trueCells: [number, number][] = []
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        if (puzzle.solution[r * puzzle.size + c] === 1) trueCells.push([r, c])
      }
    }
    expect(trueCells.length).toBeGreaterThan(4)

    // Make two separate valid plays far apart
    const first = trueCells[0]
    const last = trueCells[trueCells.length - 1]
    expect(stateApplyCell(st, first[0], first[1], 'fill').filled).toBe(true)
    expect(stateApplyCell(st, last[0], last[1], 'fill').filled).toBe(true)
    expect(st.undoStack.length).toBe(2)

    // Apply 1x Botanical Hint -> reveals and locks 1 complete line
    const hint = stateApplyHint(st)
    expect(hint).not.toBeNull()
    expect(hint?.applied).toBe(true)
    expect(st.hintUsed).toBe(true)
    expect(stateApplyHint(st)).toBeNull() // 1x per puzzle enforced

    // Every cell on the hinted line is locked and refuses edits without creating undo entries
    const stackBeforeLockedTouch = st.undoStack.length
    for (const cell of hint!.revealed) {
      expect(st.lockedCells[cell.idx]).toBe(1)
      expect(stateApplyCell(st, cell.r, cell.c, 'fill')).toEqual({ changed: false, reason: 'locked' })
      expect(stateApplyCell(st, cell.r, cell.c, 'mark')).toEqual({ changed: false, reason: 'locked' })
      expect(stateApplyCell(st, cell.r, cell.c, 'erase_mark')).toEqual({ changed: false, reason: 'locked' })
    }
    expect(st.undoStack.length).toBe(stackBeforeLockedTouch)

    // Committing a stroke composed solely of locked cells returns false (no no-op entry pushed)
    const lockedIdx = hint!.revealed[0].idx
    expect(stateCommitStroke(st, [{ idx: lockedIdx, prev: 0, next: 1 }])).toBe(false)
    expect(st.undoStack.length).toBe(stackBeforeLockedTouch)

    // Every remaining entry on undoStack must contain ONLY unlocked indices
    for (const entry of st.undoStack) {
      expect(entry.changes.length).toBeGreaterThan(0)
      for (const ch of entry.changes) {
        expect(st.lockedCells[ch.idx]).toBe(0)
      }
    }

    // Undo restores prior valid unlocked move while preserving every hint-locked cell intact
    if (st.undoStack.length > 0) {
      const undoRes = stateUndo(st)
      expect(undoRes).not.toBeNull()
      expect(undoRes?.undone).toBe(true)
      expect(undoRes?.restoredCount).toBeGreaterThan(0)
      expect(undoRes?.hintUsed).toBe(true)
      for (const cell of hint!.revealed) {
        expect(st.cells[cell.idx]).toBe(cell.val)
        expect(st.lockedCells[cell.idx]).toBe(1)
      }
    }
  })

  it('handles mistakes, loss at 0 hearts, Hint +1 heart rescue, victory, share text, and clean restart', () => {
    const puzzle = generateCampaignPuzzle(2) // 5x5 Tulip
    const st = createPuzzleState(puzzle)

    // Find 3 empty (0) cells to trigger 3 mistakes -> loss
    const empties: [number, number][] = []
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        if (puzzle.solution[r * puzzle.size + c] === 0) empties.push([r, c])
      }
    }
    expect(empties.length).toBeGreaterThanOrEqual(3)

    for (let i = 0; i < 3; i++) {
      const res = stateApplyCell(st, empties[i][0], empties[i][1], 'fill')
      expect(res.changed).toBe(true)
      expect(res.mistake).toBe(true)
      expect(st.cells[empties[i][0] * puzzle.size + empties[i][1]]).toBe(-1)
    }
    expect(st.hearts).toBe(0)
    expect(st.mistakes).toBe(3)
    expect(st.lost).toBe(true)
    expect(st.undoStack).toHaveLength(0) // Mistakes are never undoable

    // Hint rescues +1 heart and clears lost state
    const rescue = stateApplyHint(st)
    expect(rescue?.applied).toBe(true)
    expect(rescue?.rescuedHeart).toBe(true)
    expect(st.hearts).toBe(1)
    expect(st.lost).toBe(false)

    // Fill remaining solution cells to win
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        const idx = r * puzzle.size + c
        if (puzzle.solution[idx] === 1 && st.cells[idx] !== 1) {
          stateApplyCell(st, r, c, 'fill')
        }
      }
    }
    expect(st.won).toBe(true)
    expect(st.filledCount).toBe(puzzle.targetFill)

    const rating = computeStarsAndScore(st, 35)
    expect(rating.stars).toBe(1) // 1 heart remaining
    expect(rating.score).toBeGreaterThan(600)

    const share = buildShareText(st, 35, rating)
    expect(share).toContain('NONOGRAM BLOOM')
    expect(share).toContain('Tulip')
    expect(share).toContain('quickminigames.site/nonogram-bloom')

    // Clean restart resets hearts, cells, locks, hint, and status
    stateRestart(st)
    expect(st.won).toBe(false)
    expect(st.lost).toBe(false)
    expect(st.hearts).toBe(MAX_HEARTS)
    expect(st.mistakes).toBe(0)
    expect(st.hintUsed).toBe(false)
    expect(st.filledCount).toBe(0)
    expect(st.undoStack).toHaveLength(0)
  })

  it('implements Pause-safe accumulating run timer (help modal / tab switches never jump wall-clock time)', () => {
    const tm = createRunTimer(10_000)
    // Start active at t=10_000
    expect(updateRunTimer(tm, 10_000, true)).toBe(0)
    // Run for 4.2 seconds -> 4s
    expect(updateRunTimer(tm, 14_200, true)).toBe(4)
    // Open Help modal or switch tabs at t=15_000 -> pauses at 5.0s
    expect(updateRunTimer(tm, 15_000, false)).toBe(5)
    // User leaves tab hidden / modal open for 10 full minutes (600,000 ms!)
    expect(updateRunTimer(tm, 615_000, false)).toBe(5)
    // Close modal / return to tab at t=615_000 -> resumes cleanly from 5.0s with ZERO jump
    expect(updateRunTimer(tm, 615_000, true)).toBe(5)
    // Run 3.5 more seconds -> 8.5s -> 8s
    expect(updateRunTimer(tm, 618_500, true)).toBe(8)
    // Guard against non-finite / backwards timestamps
    expect(updateRunTimer(tm, 610_000, true)).toBe(8)
    expect(updateRunTimer(tm, Number.NaN, true)).toBe(8)
  })

  it('locks single-gesture drag axis cleanly along rows or columns and guards OOB/NaN inputs', () => {
    const rowDrag = createDragSession(2, 1, 'mark')
    expect(computeAxisLockedSteps(rowDrag, 2, 4)).toEqual([
      [2, 2],
      [2, 3],
      [2, 4],
    ])
    expect(rowDrag.axis).toBe('row')
    // Vertical drift stays locked to row 2
    expect(computeAxisLockedSteps(rowDrag, 4, 5)).toEqual([[2, 5]])

    const colDrag = createDragSession(1, 3, 'fill')
    expect(computeAxisLockedSteps(colDrag, 3, 3)).toEqual([
      [2, 3],
      [3, 3],
    ])
    expect(colDrag.axis).toBe('col')
    expect(computeAxisLockedSteps(colDrag, 4, 1)).toEqual([[4, 3]])

    const st = createPuzzleState(generateCampaignPuzzle(1))
    expect(stateApplyCell(st, -1, 0, 'fill')).toEqual({ changed: false, reason: 'oob' })
    expect(stateApplyCell(st, 0, 99, 'fill')).toEqual({ changed: false, reason: 'oob' })
    expect(stateApplyCell(st, Number.NaN, 0, 'fill')).toEqual({ changed: false, reason: 'oob' })
    expect(clamp(Number.NaN, 0, 1)).toBe(0)
    expect(formatTime(-10)).toBe('0:00')
    expect(formatTime(Number.NaN)).toBe('0:00')
    expect(formatTime(125)).toBe('2:05')
  })

  it('satisfies Wave 14 render-loop safety under future t0 > now and degenerate dimensions (0 IndexSizeError)', () => {
    const arcRadii: number[] = []
    const mockCtx = {
      save: () => {},
      restore: () => {},
      setTransform: () => {},
      clearRect: () => {},
      fillRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      fill: () => {},
      stroke: () => {},
      fillText: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      arc: (_x: number, _y: number, r: number) => {
        if (!Number.isFinite(r) || r < 0) {
          throw new Error(`IndexSizeError: negative or non-finite arc radius ${r}`)
        }
        arcRadii.push(r)
      },
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D

    // roundRectPath rejects zero/negative/NaN dimensions safely
    expect(roundRectPath(mockCtx, 0, 0, 0, 10, 4)).toBe(false)
    expect(roundRectPath(mockCtx, 0, 0, -5, 10, 4)).toBe(false)
    expect(roundRectPath(mockCtx, 0, 0, 10, Number.NaN, 4)).toBe(false)
    expect(roundRectPath(mockCtx, 0, 0, 20, 20, -10)).toBe(true)

    const puzzle = generateDailyPuzzle('2026-12-27')
    const st = createPuzzleState(puzzle)
    // Fill a few cells & win state to exercise every render path
    for (let i = 0; i < puzzle.size * puzzle.size; i++) {
      if (puzzle.solution[i]) st.cells[i] = 1
      else st.cells[i] = -1
    }
    st.lockedCells[0] = 1

    const layout = computeNonogramLayout(308, 352, puzzle)
    expect(layout.cellSize).toBeGreaterThanOrEqual(18)
    expect(layout.gridX + layout.gridPx).toBeLessThanOrEqual(layout.w)
    expect(hitTestNonogramCell(layout, layout.gridX + 2, layout.gridY + 2)).toEqual({ r: 0, c: 0 })
    expect(hitTestNonogramCell(layout, -5, -5)).toBeNull()

    // Stress with future t0 > now across pops, shakes, bloom, and particles!
    const now = 1000
    const anims: NonogramAnimStore = {
      cellPops: { 0: now + 5000, 1: now + 200 },
      cellShakes: { 2: now + 9000 },
      bloomStartMs: now + 4000,
      particles: [
        { x: 100, y: 100, vx: 40, vy: -20, r: 3, color: '#3f7f52', t0: now + 3000, dur: 600 },
      ],
    }

    const res = drawNonogramBloomStage({
      ctx: mockCtx,
      layout,
      dpr: 2,
      now,
      state: st,
      tool: 'fill',
      hoverR: 0,
      hoverC: 0,
      kbActive: true,
      kbR: 1,
      kbC: 1,
      reduced: false,
      anims,
    })

    expect(res.needsMore).toBe(true)
    expect(arcRadii.length).toBeGreaterThan(0)
    for (const r of arcRadii) {
      expect(r).toBeGreaterThanOrEqual(0.5)
    }
  })
})
