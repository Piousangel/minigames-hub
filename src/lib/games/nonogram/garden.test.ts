import { describe, expect, it } from 'vitest'
import {
  deriveClues,
  EMPTY,
  FILLED,
  isLineSolvable,
  MARKED,
  setCell,
  SIZES,
} from './engine'
import {
  applyAutoX,
  BEGINNER_RULE_COPY,
  contrast,
  countProgress,
  createCuratedGame,
  CURATED_PUZZLES,
  DIFFICULTIES,
  dragSpanLength,
  findHintCell,
  matchLineClues,
  nextDifficultyCta,
  NONOGRAM_COLORS,
  puzzleRevealColor,
  puzzlesForDifficulty,
  puzzleToSolution,
  REVEAL_PALETTE,
  statusHintCopy,
} from './garden'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('curated garden pixel-art puzzles', () => {
  it('provides at least 8 curated puzzles per difficulty (5x5, 7x7, 10x10) with unique ids', () => {
    const ids = new Set<string>()
    for (const d of DIFFICULTIES) {
      const list = puzzlesForDifficulty(d)
      expect(list.length, `${d} puzzle count`).toBeGreaterThanOrEqual(8)
      for (const p of list) {
        expect(ids.has(p.id), `duplicate id ${p.id}`).toBe(false)
        ids.add(p.id)
        expect(p.title.trim().length).toBeGreaterThan(0)
        expect(p.art.length, `${p.id} rows`).toBe(SIZES[d])
        for (const row of p.art) {
          expect(row.length, `${p.id} row width`).toBe(SIZES[d])
          for (const ch of row) {
            if (ch !== '.') {
              expect(ch in REVEAL_PALETTE, `${p.id} color key ${ch}`).toBe(true)
            }
          }
        }
      }
    }
  })

  it('every curated puzzle has zero empty rows/cols and is uniquely line-solvable', () => {
    for (const p of CURATED_PUZZLES) {
      const sol = puzzleToSolution(p)
      const { rows, cols } = deriveClues(sol)
      for (let r = 0; r < rows.length; r++) {
        expect(rows[r], `${p.id} row ${r} empty`).not.toEqual([0])
      }
      for (let c = 0; c < cols.length; c++) {
        expect(cols[c], `${p.id} col ${c} empty`).not.toEqual([0])
      }
      expect(isLineSolvable(sol), `${p.id} (${p.title}) must be uniquely line-solvable`).toBe(true)
    }
  })

  it('createCuratedGame avoids immediately repeating excludeId and derives exact clues', () => {
    for (const d of DIFFICULTIES) {
      const first = createCuratedGame(d, mulberry32(11))
      expect(first.state.size).toBe(SIZES[d])
      expect(first.state.difficulty).toBe(d)
      expect(first.state.grid.flat().every((v) => v === EMPTY)).toBe(true)
      const second = createCuratedGame(d, mulberry32(11), first.puzzle.id)
      expect(second.puzzle.id).not.toBe(first.puzzle.id)
      // Every filled solution cell has a reveal color; every blank cell returns null.
      for (let r = 0; r < first.state.size; r++) {
        for (let c = 0; c < first.state.size; c++) {
          const color = puzzleRevealColor(first.puzzle, r, c)
          if (first.state.solution[r][c]) expect(color).toMatch(/^#[0-9a-f]{6}$/i)
          else expect(color).toBeNull()
        }
      }
    }
  })
})

describe('matchLineClues (individual clue strikethrough)', () => {
  it('marks all clues done when the full line matches', () => {
    expect(matchLineClues([2, 1], [FILLED, FILLED, EMPTY, FILLED, EMPTY])).toEqual([true, true])
    expect(matchLineClues([1, 1], [FILLED, MARKED, FILLED])).toEqual([true, true])
    expect(matchLineClues([2, 1, 2], [FILLED, FILLED, MARKED, FILLED, MARKED, FILLED, FILLED])).toEqual([
      true,
      true,
      true,
    ])
  })

  it('strikes through an anchored left prefix run without marking remaining clues', () => {
    expect(matchLineClues([2, 3], [FILLED, FILLED, EMPTY, EMPTY, EMPTY, EMPTY])).toEqual([
      true,
      false,
    ])
    expect(matchLineClues([2, 3], [MARKED, FILLED, FILLED, MARKED, EMPTY, EMPTY, EMPTY])).toEqual([
      true,
      false,
    ])
  })

  it('strikes through an anchored right suffix run independently', () => {
    expect(matchLineClues([2, 3], [EMPTY, EMPTY, EMPTY, FILLED, FILLED, FILLED])).toEqual([
      false,
      true,
    ])
  })

  it('never double-matches a single run from both left and right scans', () => {
    expect(matchLineClues([1, 1], [MARKED, FILLED, MARKED, MARKED, MARKED])).toEqual([true, false])
    expect(matchLineClues([1, 1], [MARKED, MARKED, FILLED, MARKED, MARKED])).toEqual([true, false])
    expect(matchLineClues([1, 1, 1], [MARKED, FILLED, MARKED, MARKED, MARKED])).toEqual([
      true,
      false,
      false,
    ])
  })

  it('matches disjoint prefix and suffix clues cleanly on multi-clue lines like [2,1,2]', () => {
    expect(
      matchLineClues([2, 1, 2], [FILLED, FILLED, MARKED, EMPTY, EMPTY, MARKED, FILLED, FILLED]),
    ).toEqual([true, false, true])
    expect(
      matchLineClues([2, 1, 2], [FILLED, FILLED, EMPTY, EMPTY, EMPTY, EMPTY, FILLED, FILLED]),
    ).toEqual([true, false, true])
    expect(
      matchLineClues([2, 1, 2], [FILLED, FILLED, MARKED, FILLED, EMPTY, EMPTY, EMPTY, EMPTY]),
    ).toEqual([true, true, false])
    expect(matchLineClues([1, 1, 1], [FILLED, MARKED, EMPTY, MARKED, FILLED])).toEqual([
      true,
      false,
      true,
    ])
  })

  it('blocks false strikethroughs on overfilled, excess-run, or contradictory lines', () => {
    expect(matchLineClues([1, 1], [FILLED, EMPTY, FILLED, EMPTY, FILLED])).toEqual([false, false])
    expect(matchLineClues([2], [FILLED, FILLED, EMPTY, FILLED, EMPTY])).toEqual([false])
    expect(matchLineClues([2, 3], [FILLED, FILLED, FILLED, EMPTY, EMPTY, EMPTY])).toEqual([
      false,
      false,
    ])
    expect(matchLineClues([2, 2], [EMPTY, FILLED, FILLED, EMPTY, EMPTY, EMPTY])).toEqual([
      false,
      false,
    ])
    // Remaining unconsumed run (len 2) exceeds max remaining unmatched clue (1)
    expect(
      matchLineClues([3, 1, 1], [FILLED, FILLED, FILLED, MARKED, FILLED, FILLED, EMPTY]),
    ).toEqual([false, false, false])
  })
})

describe('applyAutoX', () => {
  it('fills remaining EMPTY cells with MARKED on satisfied rows and columns only', () => {
    const { state } = createCuratedGame('easy', () => 0) // Tulip: row 0 = [1,1,1] -> R.R.R
    let s = setCell(state, 0, 0, FILLED)
    s = setCell(s, 0, 2, FILLED)
    s = setCell(s, 0, 4, FILLED)
    const auto = applyAutoX(s)
    expect(auto.grid[0]).toEqual([FILLED, MARKED, FILLED, MARKED, FILLED])
    // Unfinished row 1 remains empty
    expect(auto.grid[1].every((v) => v === EMPTY)).toBe(true)
    // Re-applying is a no-op returning the same state reference
    expect(applyAutoX(auto)).toBe(auto)
  })
})

describe('findHintCell', () => {
  it('prioritizes fixing a wrong fill before filling new cells', () => {
    const { state } = createCuratedGame('easy', () => 0) // Tulip: (0,1) is blank
    const wrongState = setCell(state, 0, 1, FILLED)
    const hint = findHintCell(wrongState, { r: 0, c: 0 })
    expect(hint).toEqual({ r: 0, c: 1, value: MARKED, kind: 'fix-wrong' })
  })

  it('uses focused cell when it is an unfilled solution cell, else picks a helpful cell', () => {
    const { state } = createCuratedGame('easy', () => 0) // Tulip: (0,0) is filled
    expect(findHintCell(state, { r: 0, c: 0 })).toEqual({
      r: 0,
      c: 0,
      value: FILLED,
      kind: 'fill',
    })
    const autoPick = findHintCell(state, { r: 0, c: 1 })
    expect(autoPick?.kind).toBe('fill')
    expect(state.solution[autoPick!.r][autoPick!.c]).toBe(true)
  })
})

describe('countProgress / dragSpanLength / copy helpers', () => {
  it('counts pure clue-based progress without leaking solution correctness', () => {
    const { state } = createCuratedGame('easy', () => 0)
    const p0 = countProgress(state)
    expect(p0.filledCount).toBe(0)
    expect(p0.targetTotal).toBeGreaterThan(0)
    expect(p0.totalLines).toBe(10)
    // Filling a wrong cell increments filledCount identically to a right cell (no oracle leak)
    const wrong = setCell(state, 0, 1, FILLED)
    expect(countProgress(wrong).filledCount).toBe(1)
  })

  it('computes straight-line drag span and falls back to painted count', () => {
    expect(dragSpanLength({ r: 2, c: 1 }, { r: 2, c: 5 }, 5)).toBe(5)
    expect(dragSpanLength({ r: 4, c: 3 }, { r: 1, c: 3 }, 4)).toBe(4)
    expect(dragSpanLength({ r: 0, c: 0 }, { r: 2, c: 2 }, 3)).toBe(3)
  })

  it('returns next difficulty CTA and platform-appropriate copy', () => {
    expect(nextDifficultyCta('easy')).toBe('Try Medium')
    expect(nextDifficultyCta('medium')).toBe('Try Hard')
    expect(nextDifficultyCta('hard')).toBeNull()
    for (const mode of ['fill', 'mark', 'paused', 'solved', 'picture'] as const) {
      const copy = statusHintCopy(mode)
      expect(copy.mobile).not.toMatch(/click|space/i)
      expect(copy.desktop).not.toMatch(/\btap\b/i)
    }
    expect(BEGINNER_RULE_COPY).toMatch(/consecutive filled runs/i)
    expect(BEGINNER_RULE_COPY).toMatch(/gap/i)
    expect(statusHintCopy('fill').mobile).toMatch(/consecutive/i)
  })
})

describe('WCAG 2.1 contrast math', () => {
  const textPairs: Array<[string, string, string]> = [
    ['inkDeep on paperBg', NONOGRAM_COLORS.inkDeep, NONOGRAM_COLORS.paperBg],
    ['ink on paperBg', NONOGRAM_COLORS.ink, NONOGRAM_COLORS.paperBg],
    ['inkSoft on paperBg', NONOGRAM_COLORS.inkSoft, NONOGRAM_COLORS.paperBg],
    ['inkSoft on panelBg', NONOGRAM_COLORS.inkSoft, NONOGRAM_COLORS.panelBg],
    ['inkSoft on boardFrameBg', NONOGRAM_COLORS.inkSoft, NONOGRAM_COLORS.boardFrameBg],
    ['inkDeep on pillBg', NONOGRAM_COLORS.inkDeep, NONOGRAM_COLORS.pillBg],
    ['inkSoft on pillBg', NONOGRAM_COLORS.inkSoft, NONOGRAM_COLORS.pillBg],
    ['clueActiveInk on clueGutterBg', NONOGRAM_COLORS.clueActiveInk, NONOGRAM_COLORS.clueGutterBg],
    ['clueActiveInk on clueGutterHotBg', NONOGRAM_COLORS.clueActiveInk, NONOGRAM_COLORS.clueGutterHotBg],
    ['clueDoneInk on clueGutterBg', NONOGRAM_COLORS.clueDoneInk, NONOGRAM_COLORS.clueGutterBg],
    ['clueDoneInk on clueGutterHotBg', NONOGRAM_COLORS.clueDoneInk, NONOGRAM_COLORS.clueGutterHotBg],
    ['clueDoneInk on clueGutterDoneBg', NONOGRAM_COLORS.clueDoneInk, NONOGRAM_COLORS.clueGutterDoneBg],
    ['clueCheckInk on clueGutterDoneBg', NONOGRAM_COLORS.clueCheckInk, NONOGRAM_COLORS.clueGutterDoneBg],
    ['dragBadgeInk on dragBadgeBg', NONOGRAM_COLORS.dragBadgeInk, NONOGRAM_COLORS.dragBadgeBg],
    ['segmentActiveInk on segmentActiveBg', NONOGRAM_COLORS.segmentActiveInk, NONOGRAM_COLORS.segmentActiveBg],
    ['segmentInactiveInk on segmentInactiveBg', NONOGRAM_COLORS.segmentInactiveInk, NONOGRAM_COLORS.segmentInactiveBg],
    ['modeFillActiveInk on modeFillActiveBg', NONOGRAM_COLORS.modeFillActiveInk, NONOGRAM_COLORS.modeFillActiveBg],
    ['modeMarkActiveInk on modeMarkActiveBg', NONOGRAM_COLORS.modeMarkActiveInk, NONOGRAM_COLORS.modeMarkActiveBg],
    ['autoXOnInk on autoXOnBg', NONOGRAM_COLORS.autoXOnInk, NONOGRAM_COLORS.autoXOnBg],
    ['autoXOnBadgeInk on autoXOnBadgeBg', NONOGRAM_COLORS.autoXOnBadgeInk, NONOGRAM_COLORS.autoXOnBadgeBg],
    ['autoXOffBadgeInk on autoXOffBadgeBg', NONOGRAM_COLORS.autoXOffBadgeInk, NONOGRAM_COLORS.autoXOffBadgeBg],
    ['btnInk on btnBg', NONOGRAM_COLORS.btnInk, NONOGRAM_COLORS.btnBg],
    ['btnDisabledInk on btnDisabledBg', NONOGRAM_COLORS.btnDisabledInk, NONOGRAM_COLORS.btnDisabledBg],
    ['btnDisabledInk on btnDisabledBadgeBg', NONOGRAM_COLORS.btnDisabledInk, NONOGRAM_COLORS.btnDisabledBadgeBg],
    ['primaryBtnInk on primaryBtnBg', NONOGRAM_COLORS.primaryBtnInk, NONOGRAM_COLORS.primaryBtnBg],
    ['cellWrongInk on cellWrongBg', NONOGRAM_COLORS.cellWrongInk, NONOGRAM_COLORS.cellWrongBg],
    ['toastOkInk on toastOkBg', NONOGRAM_COLORS.toastOkInk, NONOGRAM_COLORS.toastOkBg],
    ['toastWarnInk on toastWarnBg', NONOGRAM_COLORS.toastWarnInk, NONOGRAM_COLORS.toastWarnBg],
    ['toastInfoInk on toastInfoBg', NONOGRAM_COLORS.toastInfoInk, NONOGRAM_COLORS.toastInfoBg],
    ['confirmInk on confirmBg', NONOGRAM_COLORS.confirmInk, NONOGRAM_COLORS.confirmBg],
    ['badgeBestInk on badgeBestBg', NONOGRAM_COLORS.badgeBestInk, NONOGRAM_COLORS.badgeBestBg],
    ['badgeCleanInk on badgeCleanBg', NONOGRAM_COLORS.badgeCleanInk, NONOGRAM_COLORS.badgeCleanBg],
    ['overlayGoalInk on confirmBg', NONOGRAM_COLORS.overlayGoalInk, NONOGRAM_COLORS.confirmBg],
  ]

  it('all text pairs meet WCAG AA (>= 4.5:1)', () => {
    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), `${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5)
    }
  })

  const uiPairs: Array<[string, string, string]> = [
    ['cellFilledBg on cellEmptyBg', NONOGRAM_COLORS.cellFilledBg, NONOGRAM_COLORS.cellEmptyBg],
    ['cellFilledBg on cellHoverLineBg', NONOGRAM_COLORS.cellFilledBg, NONOGRAM_COLORS.cellHoverLineBg],
    ['cellMarkedInk on cellEmptyBg', NONOGRAM_COLORS.cellMarkedInk, NONOGRAM_COLORS.cellEmptyBg],
    ['cellMarkedInk on cellHoverLineBg', NONOGRAM_COLORS.cellMarkedInk, NONOGRAM_COLORS.cellHoverLineBg],
    ['cellWrongBg on cellEmptyBg', NONOGRAM_COLORS.cellWrongBg, NONOGRAM_COLORS.cellEmptyBg],
    ['cellBorder on cellEmptyBg', NONOGRAM_COLORS.cellBorder, NONOGRAM_COLORS.cellEmptyBg],
    ['majorDivider on cellEmptyBg', NONOGRAM_COLORS.majorDivider, NONOGRAM_COLORS.cellEmptyBg],
    ['majorDivider on clueGutterBg', NONOGRAM_COLORS.majorDivider, NONOGRAM_COLORS.clueGutterBg],
    ['focusRing on paperBg', NONOGRAM_COLORS.focusRing, NONOGRAM_COLORS.paperBg],
    ['focusRing on cellEmptyBg', NONOGRAM_COLORS.focusRing, NONOGRAM_COLORS.cellEmptyBg],
    ['focusRing on boardFrameBg', NONOGRAM_COLORS.focusRing, NONOGRAM_COLORS.boardFrameBg],
    ['cellHintRing on cellHintGlowBg', NONOGRAM_COLORS.cellHintRing, NONOGRAM_COLORS.cellHintGlowBg],
    ['boardOuterBorder on paperBg', NONOGRAM_COLORS.boardOuterBorder, NONOGRAM_COLORS.paperBg],
    ['btnDisabledBorder on paperBg', NONOGRAM_COLORS.btnDisabledBorder, NONOGRAM_COLORS.paperBg],
  ]

  it('all non-text UI elements (fills, X-marks, wrong fills, grid/5x5 lines, focus ring) meet WCAG >= 3.0:1', () => {
    for (const [label, fg, bg] of uiPairs) {
      expect(contrast(fg, bg), `${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(3.0)
    }
  })
})
