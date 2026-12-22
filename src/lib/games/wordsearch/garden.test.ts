import { describe, expect, it } from 'vitest'
import { checkSelection, isComplete, readLetters } from './engine'
import {
  boardViewBoxSize,
  buildShareText,
  CAPSULE_FILL_OPACITY,
  CAPSULE_OUTLINE_OPACITY,
  CAPSULE_OUTLINE_WIDTH,
  CAPSULE_PALETTE,
  capsuleCoordsForCells,
  CELL_UNIT,
  clientPointToCell,
  computeNextHint,
  countIntersections,
  createSeededRng,
  dailySeedFor,
  dailyThemeFor,
  DIFFICULTY_CONFIGS,
  extractCompletedThemeIds,
  formatDailyThreeStatus,
  formatPackProgress,
  formatWordSearchTime,
  GARDEN_DIFFICULTIES,
  GARDEN_THEMES,
  generateGardenPuzzle,
  getCapsuleColorForIndex,
  getNextDifficulty,
  getNextThemeId,
  recordCompletedThemeId,
  snapLineFromClientPoint,
  snapLineFromDelta,
  snapLineToCell,
  wordDirectionFamily,
} from './garden'

describe('GARDEN_THEMES & difficulty configs', () => {
  it('provides at least 6 curated themes with clean 3-8 letter A-Z words', () => {
    expect(GARDEN_THEMES.length).toBeGreaterThanOrEqual(8)
    for (const theme of GARDEN_THEMES) {
      expect(theme.words.length).toBeGreaterThanOrEqual(14)
      expect(new Set(theme.words).size).toBe(theme.words.length)
      for (const word of theme.words) {
        expect(word).toMatch(/^[A-Z]{3,8}$/)
      }
    }
  })

  it('cycles themes and difficulties cleanly', () => {
    expect(getNextThemeId(GARDEN_THEMES[0].id)).toBe(GARDEN_THEMES[1].id)
    expect(getNextThemeId(GARDEN_THEMES[GARDEN_THEMES.length - 1].id)).toBe(GARDEN_THEMES[0].id)
    expect(getNextDifficulty('easy')).toBe('normal')
    expect(getNextDifficulty('normal')).toBe('hard')
    expect(getNextDifficulty('hard')).toBe('easy')
  })

  it('has at least 7 distinct capsule palette entries with matching chip tints and refined intersection stroke', () => {
    expect(CAPSULE_PALETTE.length).toBeGreaterThanOrEqual(7)
    expect(new Set(CAPSULE_PALETTE.map((c) => c.id)).size).toBe(CAPSULE_PALETTE.length)
    for (const c of CAPSULE_PALETTE) {
      expect(c.chipBg).toMatch(/^#[0-9a-f]{6}$/i)
    }
    expect(getCapsuleColorForIndex(0)).toEqual(CAPSULE_PALETTE[0])
    expect(getCapsuleColorForIndex(CAPSULE_PALETTE.length)).toEqual(CAPSULE_PALETTE[0])
    expect(CAPSULE_FILL_OPACITY).toBeLessThan(0.55)
    expect(CAPSULE_OUTLINE_WIDTH).toBeLessThan(2)
    expect(CAPSULE_OUTLINE_OPACITY).toBeLessThan(0.85)
  })

  it('tracks completed theme pack progress and Daily Three copy purely', () => {
    expect(extractCompletedThemeIds(undefined)).toEqual([])
    expect(extractCompletedThemeIds({ ocean: 2, garden: 1, invalid: 3, cosmos: 0 })).toEqual(['garden', 'ocean'])

    const s1 = recordCompletedThemeId([], 'ocean')
    expect(s1).toEqual(['ocean'])
    expect(recordCompletedThemeId(s1, 'ocean')).toEqual(['ocean'])
    expect(recordCompletedThemeId(s1, 'unknown')).toEqual(['ocean'])
    expect(recordCompletedThemeId(s1, 'garden')).toEqual(['garden', 'ocean'])

    expect(formatPackProgress(0)).toBe(`Packs 0/${GARDEN_THEMES.length}`)
    expect(formatPackProgress(3)).toBe(`Packs 3/${GARDEN_THEMES.length}`)
    expect(formatPackProgress(99)).toBe(`Packs ${GARDEN_THEMES.length}/${GARDEN_THEMES.length}`)

    expect(formatDailyThreeStatus(1, 3)).toBe('Daily Three · 1/3 (2 more games)')
    expect(formatDailyThreeStatus(2, 3)).toBe('Daily Three · 2/3 (1 more game)')
    expect(formatDailyThreeStatus(3, 3)).toBe('Daily Three · 3/3 complete')
  })
})

describe('generateGardenPuzzle — balance, intersections, and solvability', () => {
  it('generates balanced H/V/D puzzles for Easy (8x8), Normal (10x10), and Hard (12x12)', () => {
    for (const difficulty of GARDEN_DIFFICULTIES) {
      const cfg = DIFFICULTY_CONFIGS[difficulty]
      let totalIntersections = 0

      for (const seed of [11, 42, 108, 777, 2026]) {
        const puzzle = generateGardenPuzzle({
          difficulty,
          themeId: GARDEN_THEMES[seed % GARDEN_THEMES.length].id,
          rng: createSeededRng(seed),
        })
        const { state } = puzzle
        expect(state.size).toBe(cfg.size)
        expect(state.words.length).toBe(cfg.wordCount)

        // Every cell filled with A-Z
        for (let r = 0; r < state.size; r++) {
          for (let c = 0; c < state.size; c++) {
            expect(state.grid[r][c]).toMatch(/^[A-Z]$/)
          }
        }

        // Every placed word matches grid letters and can be solved via engine checkSelection
        let working = state
        const families = new Set<string>()
        for (const pw of state.words) {
          expect(readLetters(state, pw.cells)).toBe(pw.word)
          families.add(wordDirectionFamily(pw.cells))
          const res = checkSelection(working, pw.cells)
          expect(res.matched?.word).toBe(pw.word)
          working = res.state
        }
        expect(isComplete(working)).toBe(true)

        // Balanced direction families: H, V, and D must ALL be present (fixes legacy 6/7 diagonal bias)
        expect(families.has('H')).toBe(true)
        expect(families.has('V')).toBe(true)
        expect(families.has('D')).toBe(true)

        totalIntersections += countIntersections(state.words)
      }

      // Puzzles actively create crossword-like intersections across seeds
      expect(totalIntersections).toBeGreaterThan(0)
    }
  })

  it('never places backwards words on Easy difficulty', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { state } = generateGardenPuzzle({
        difficulty: 'easy',
        themeId: 'garden',
        rng: createSeededRng(seed),
      })
      for (const pw of state.words) {
        const dr = pw.cells[1].r - pw.cells[0].r
        const dc = pw.cells[1].c - pw.cells[0].c
        expect(dc >= 0).toBe(true)
        if (dc === 0) expect(dr > 0).toBe(true)
      }
    }
  })

  it('generates deterministic Daily puzzles per dateKey and difficulty', () => {
    const a = generateGardenPuzzle({ difficulty: 'normal', mode: 'daily', dateKey: '2026-12-22' })
    const b = generateGardenPuzzle({ difficulty: 'normal', mode: 'daily', dateKey: '2026-12-22' })
    const c = generateGardenPuzzle({ difficulty: 'normal', mode: 'daily', dateKey: '2026-12-23' })

    expect(a.state).toEqual(b.state)
    expect(a.theme.id).toBe(dailyThemeFor('2026-12-22').id)
    expect(dailySeedFor('2026-12-22', 'normal')).not.toBe(dailySeedFor('2026-12-23', 'normal'))
    expect(a.state.grid).not.toEqual(c.state.grid)
  })
})

describe('8-direction angle-snap drag geometry', () => {
  it('snaps slightly off-axis diagonal drag cleanly to 45° diagonal cells', () => {
    // Anchor at (2, 2); pointer shifted by dx=2.1, dy=2.45 (~49.4° -> snaps to 45° down-right)
    const cells = snapLineFromDelta({ r: 2, c: 2 }, 2.1, 2.45, 10)
    expect(cells).toEqual([
      { r: 2, c: 2 },
      { r: 3, c: 3 },
      { r: 4, c: 4 },
    ])
  })

  it('snaps near-horizontal drag cleanly to horizontal line', () => {
    const cells = snapLineFromDelta({ r: 4, c: 1 }, 3.1, 0.45, 10)
    expect(cells).toEqual([
      { r: 4, c: 1 },
      { r: 4, c: 2 },
      { r: 4, c: 3 },
      { r: 4, c: 4 },
    ])
  })

  it('snaps up-left diagonal and clamps to board boundaries', () => {
    const cells = snapLineFromDelta({ r: 2, c: 2 }, -5, -5, 10)
    expect(cells).toEqual([
      { r: 2, c: 2 },
      { r: 1, c: 1 },
      { r: 0, c: 0 },
    ])
  })

  it('returns single anchor cell for tiny pointer jitter', () => {
    expect(snapLineFromDelta({ r: 3, c: 3 }, 0.15, -0.2, 10)).toEqual([{ r: 3, c: 3 }])
  })

  it('maps client coordinates to cell and snapped line accurately', () => {
    const rect = { left: 100, top: 200, width: 400, height: 400 } // 40px per cell on 10x10
    expect(clientPointToCell(120, 220, rect, 10)).toEqual({ r: 0, c: 0 })
    expect(clientPointToCell(485, 585, rect, 10)).toEqual({ r: 9, c: 9 })

    // Drag from (1,1) center (160, 260) toward (3,3) center with slight y wobble (240, 350)
    const line = snapLineFromClientPoint({ r: 1, c: 1 }, 240, 350, rect, 10)
    expect(line).toEqual([
      { r: 1, c: 1 },
      { r: 2, c: 2 },
      { r: 3, c: 3 },
    ])

    // Keyboard snap helper
    expect(snapLineToCell({ r: 0, c: 0 }, { r: 2, c: 3 }, 10)).toEqual([
      { r: 0, c: 0 },
      { r: 1, c: 1 },
      { r: 2, c: 2 },
      { r: 3, c: 3 },
    ])
  })
})

describe('SVG capsule geometry, hints, and share text', () => {
  it('computes centered SVG line coordinates for continuous pill strokes', () => {
    expect(boardViewBoxSize(10)).toBe(10 * CELL_UNIT)
    expect(capsuleCoordsForCells([])).toBeNull()
    expect(
      capsuleCoordsForCells([
        { r: 0, c: 0 },
        { r: 1, c: 1 },
        { r: 2, c: 2 },
      ]),
    ).toEqual({
      x1: 0.5 * CELL_UNIT,
      y1: 0.5 * CELL_UNIT,
      x2: 2.5 * CELL_UNIT,
      y2: 2.5 * CELL_UNIT,
    })
  })

  it('advances hints from stage 1 (first letter) to stage 2 (direction) then next word', () => {
    const { state } = generateGardenPuzzle({
      difficulty: 'easy',
      themeId: 'garden',
      rng: createSeededRng(7),
    })

    const h1 = computeNextHint(state, null)
    expect(h1?.stage).toBe(1)
    expect(h1?.word).toBe(state.words[0].word)
    expect(h1?.firstCell).toEqual(state.words[0].cells[0])
    expect(h1?.secondCell).toBeNull()

    const h2 = computeNextHint(state, h1)
    expect(h2?.stage).toBe(2)
    expect(h2?.word).toBe(state.words[0].word)
    expect(h2?.secondCell).toEqual(state.words[0].cells[1])

    const h3 = computeNextHint(state, h2)
    expect(h3?.stage).toBe(1)
    expect(h3?.word).toBe(state.words[1].word)

    // Solved state returns null
    const allFound = {
      ...state,
      words: state.words.map((w) => ({ ...w, found: true })),
    }
    expect(computeNextHint(allFound, h3)).toBeNull()
  })

  it('formats time and spoiler-free share text without OS emojis', () => {
    expect(formatWordSearchTime(0)).toBe('00:00')
    expect(formatWordSearchTime(75)).toBe('01:15')
    const share = buildShareText({
      themeLabel: 'Botanical Garden',
      difficulty: 'normal',
      mode: 'theme',
      dateKey: '2026-12-22',
      wordCount: 7,
      elapsedSec: 42,
      hintsUsed: 1,
    })
    expect(share).toContain('Botanical Garden')
    expect(share).toContain('10×10')
    expect(share).toContain('7/7')
    expect(share).toContain('00:42')
    expect(share).toContain('1 hint')
    expect(share).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u)
  })
})
