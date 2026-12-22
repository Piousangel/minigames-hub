import { describe, expect, it } from 'vitest'
import { emptyGrid, SIZE } from './engine'
import {
  BOX_DIVIDER_PX,
  CONFIRM_TIMEOUT_MS,
  NEXT_DIFFICULTY,
  POINTER_COMPAT_CLICK_MS,
  SUDOKU_COLORS,
  clearPeerNotes,
  contrast,
  findHintTarget,
  isPeerCell,
  isWrongEntry,
  nextDifficultyCta,
  remainingDigitCounts,
  statusHintCopy,
} from './garden'

describe('Sudoku 정원 종이 판 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 셀 상태·메모·버튼·비활성·배지·모달 텍스트 대비가 ≥4.5:1을 충족한다', () => {
    const textPairs: Array<[string, string, string]> = [
      ['givenInk / cellDefaultBg', SUDOKU_COLORS.givenInk, SUDOKU_COLORS.cellDefaultBg],
      ['givenInk / cellGivenBg', SUDOKU_COLORS.givenInk, SUDOKU_COLORS.cellGivenBg],
      ['givenInk / cellPeerBg', SUDOKU_COLORS.givenInk, SUDOKU_COLORS.cellPeerBg],
      ['givenInk / cellSameNumBg', SUDOKU_COLORS.givenInk, SUDOKU_COLORS.cellSameNumBg],
      ['givenInk / cellSelectedBg', SUDOKU_COLORS.givenInk, SUDOKU_COLORS.cellSelectedBg],
      ['userInk / cellDefaultBg', SUDOKU_COLORS.userInk, SUDOKU_COLORS.cellDefaultBg],
      ['userInk / cellPeerBg', SUDOKU_COLORS.userInk, SUDOKU_COLORS.cellPeerBg],
      ['userInk / cellSameNumBg', SUDOKU_COLORS.userInk, SUDOKU_COLORS.cellSameNumBg],
      ['userInk / cellSelectedBg', SUDOKU_COLORS.userInk, SUDOKU_COLORS.cellSelectedBg],
      ['errorInk / cellErrorBg', SUDOKU_COLORS.errorInk, SUDOKU_COLORS.cellErrorBg],
      ['errorInk / cellSelectedBg', SUDOKU_COLORS.errorInk, SUDOKU_COLORS.cellSelectedBg],
      ['givenConflictInk / cellGivenConflictBg', SUDOKU_COLORS.givenConflictInk, SUDOKU_COLORS.cellGivenConflictBg],
      ['givenConflictInk / cellSelectedBg', SUDOKU_COLORS.givenConflictInk, SUDOKU_COLORS.cellSelectedBg],
      ['noteInk / cellDefaultBg', SUDOKU_COLORS.noteInk, SUDOKU_COLORS.cellDefaultBg],
      ['noteInk / cellPeerBg', SUDOKU_COLORS.noteInk, SUDOKU_COLORS.cellPeerBg],
      ['noteInk / cellSelectedBg', SUDOKU_COLORS.noteInk, SUDOKU_COLORS.cellSelectedBg],
      ['noteMatchInk / cellDefaultBg', SUDOKU_COLORS.noteMatchInk, SUDOKU_COLORS.cellDefaultBg],
      ['noteMatchInk / cellPeerBg', SUDOKU_COLORS.noteMatchInk, SUDOKU_COLORS.cellPeerBg],
      ['noteMatchInk / cellSelectedBg', SUDOKU_COLORS.noteMatchInk, SUDOKU_COLORS.cellSelectedBg],
      ['segmentActiveInk / segmentActiveBg', SUDOKU_COLORS.segmentActiveInk, SUDOKU_COLORS.segmentActiveBg],
      ['segmentInactiveInk / segmentInactiveBg', SUDOKU_COLORS.segmentInactiveInk, SUDOKU_COLORS.segmentInactiveBg],
      ['btnInk / btnBg', SUDOKU_COLORS.btnInk, SUDOKU_COLORS.btnBg],
      ['btnDisabledInk / btnDisabledBg', SUDOKU_COLORS.btnDisabledInk, SUDOKU_COLORS.btnDisabledBg],
      ['btnDisabledBadgeInk / btnDisabledBadgeBg', SUDOKU_COLORS.btnDisabledBadgeInk, SUDOKU_COLORS.btnDisabledBadgeBg],
      ['notesOnInk / notesOnBg', SUDOKU_COLORS.notesOnInk, SUDOKU_COLORS.notesOnBg],
      ['notesOnBadgeInk / notesOnBadgeBg', SUDOKU_COLORS.notesOnBadgeInk, SUDOKU_COLORS.notesOnBadgeBg],
      ['notesOffBadgeInk / notesOffBadgeBg', SUDOKU_COLORS.notesOffBadgeInk, SUDOKU_COLORS.notesOffBadgeBg],
      ['numpadDoneInk / numpadDoneBg', SUDOKU_COLORS.numpadDoneInk, SUDOKU_COLORS.numpadDoneBg],
      ['numpadActiveInk / numpadActiveBg', SUDOKU_COLORS.numpadActiveInk, SUDOKU_COLORS.numpadActiveBg],
      ['numpadCountInk / numpadActiveBg', SUDOKU_COLORS.numpadCountInk, SUDOKU_COLORS.numpadActiveBg],
      ['numpadActiveInk / numpadSelectedBg', SUDOKU_COLORS.numpadActiveInk, SUDOKU_COLORS.numpadSelectedBg],
      ['numpadCountInk / numpadSelectedBg', SUDOKU_COLORS.numpadCountInk, SUDOKU_COLORS.numpadSelectedBg],
      ['confirmInk / confirmBg', SUDOKU_COLORS.confirmInk, SUDOKU_COLORS.confirmBg],
      ['confirmActionInk / confirmActionBg', SUDOKU_COLORS.confirmActionInk, SUDOKU_COLORS.confirmActionBg],
      ['primaryBtnInk / primaryBtnBg', SUDOKU_COLORS.primaryBtnInk, SUDOKU_COLORS.primaryBtnBg],
      ['inkDeep / pauseCurtainBg', SUDOKU_COLORS.inkDeep, SUDOKU_COLORS.pauseCurtainBg],
      ['badgeFlawlessInk / badgeFlawlessBg', SUDOKU_COLORS.badgeFlawlessInk, SUDOKU_COLORS.badgeFlawlessBg],
      ['badgeBestInk / badgeBestBg', SUDOKU_COLORS.badgeBestInk, SUDOKU_COLORS.badgeBestBg],
      ['overlayGoalInk / cozyPanelTop', SUDOKU_COLORS.overlayGoalInk, SUDOKU_COLORS.cozyPanelTop],
      ['overlayGoalInk / cozyPanelBottom', SUDOKU_COLORS.overlayGoalInk, SUDOKU_COLORS.cozyPanelBottom],
      ['inkDeep / cozyPanelBottom', SUDOKU_COLORS.inkDeep, SUDOKU_COLORS.cozyPanelBottom],
      ['inkSoft / cozyPanelBottom', SUDOKU_COLORS.inkSoft, SUDOKU_COLORS.cozyPanelBottom],
      ['inkSoft / paperBg', SUDOKU_COLORS.inkSoft, SUDOKU_COLORS.paperBg],
      ['inkSoft / paperTop', SUDOKU_COLORS.inkSoft, SUDOKU_COLORS.paperTop],
    ]

    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('3×3 굵은 경계선(≥8.0:1, ≥2.5px) 및 모든 비텍스트 UI 경계(≥3.0:1)가 WCAG 2.1을 충족한다', () => {
    expect(BOX_DIVIDER_PX).toBeGreaterThanOrEqual(2.5)
    expect(contrast(SUDOKU_COLORS.boxDivider, SUDOKU_COLORS.cellDefaultBg)).toBeGreaterThanOrEqual(8.0)
    expect(contrast(SUDOKU_COLORS.boxDivider, SUDOKU_COLORS.cellGivenBg)).toBeGreaterThanOrEqual(8.0)
    expect(contrast(SUDOKU_COLORS.boxDivider, SUDOKU_COLORS.cellPeerBg)).toBeGreaterThanOrEqual(8.0)
    expect(contrast(SUDOKU_COLORS.boxDivider, SUDOKU_COLORS.cellSelectedBg)).toBeGreaterThanOrEqual(8.0)

    const uiPairs: Array<[string, string, string]> = [
      ['boardOuterBorder / paperBg', SUDOKU_COLORS.boardOuterBorder, SUDOKU_COLORS.paperBg],
      ['boardOuterBorder / paperTop', SUDOKU_COLORS.boardOuterBorder, SUDOKU_COLORS.paperTop],
      ['boardOuterBorder / boardFrameBg', SUDOKU_COLORS.boardOuterBorder, SUDOKU_COLORS.boardFrameBg],
      ['cellBorder / cellDefaultBg', SUDOKU_COLORS.cellBorder, SUDOKU_COLORS.cellDefaultBg],
      ['cellBorder / cellGivenBg', SUDOKU_COLORS.cellBorder, SUDOKU_COLORS.cellGivenBg],
      ['cellBorder / cellPeerBg', SUDOKU_COLORS.cellBorder, SUDOKU_COLORS.cellPeerBg],
      ['cellBorder / cellSameNumBg', SUDOKU_COLORS.cellBorder, SUDOKU_COLORS.cellSameNumBg],
      ['cellBorder / cellSelectedBg', SUDOKU_COLORS.cellBorder, SUDOKU_COLORS.cellSelectedBg],
      ['cellBorder / cellErrorBg', SUDOKU_COLORS.cellBorder, SUDOKU_COLORS.cellErrorBg],
      ['cellSelectedRing / cellSelectedBg', SUDOKU_COLORS.cellSelectedRing, SUDOKU_COLORS.cellSelectedBg],
      ['cellSelectedRing / cellErrorBg', SUDOKU_COLORS.cellSelectedRing, SUDOKU_COLORS.cellErrorBg],
      ['pillBorder / paperBg', SUDOKU_COLORS.pillBorder, SUDOKU_COLORS.paperBg],
      ['pillBorder / paperTop', SUDOKU_COLORS.pillBorder, SUDOKU_COLORS.paperTop],
      ['btnBorder / paperBg', SUDOKU_COLORS.btnBorder, SUDOKU_COLORS.paperBg],
      ['btnDisabledBorder / btnDisabledBg', SUDOKU_COLORS.btnDisabledBorder, SUDOKU_COLORS.btnDisabledBg],
      ['btnDisabledBorder / paperBg', SUDOKU_COLORS.btnDisabledBorder, SUDOKU_COLORS.paperBg],
      ['btnDisabledBorder / paperTop', SUDOKU_COLORS.btnDisabledBorder, SUDOKU_COLORS.paperTop],
      ['numpadDoneBorder / numpadDoneBg', SUDOKU_COLORS.numpadDoneBorder, SUDOKU_COLORS.numpadDoneBg],
      ['confirmBorder / confirmBg', SUDOKU_COLORS.confirmBorder, SUDOKU_COLORS.confirmBg],
      ['focusRing / paperBg', SUDOKU_COLORS.focusRing, SUDOKU_COLORS.paperBg],
    ]

    for (const [label, a, b] of uiPairs) {
      expect(contrast(a, b), label).toBeGreaterThanOrEqual(3.0)
    }
  })
})

describe('Sudoku 정원 순수 헬퍼 (피어·오답·동료 메모 소거·남은 개수·힌트·카피)', () => {
  it('isPeerCell이 같은 행·열·3×3 박스만 true를 반환하고 자기 자신은 false를 반환한다', () => {
    expect(isPeerCell(null, 0, 0)).toBe(false)
    expect(isPeerCell({ r: 4, c: 4 }, 4, 4)).toBe(false) // self
    expect(isPeerCell({ r: 4, c: 4 }, 4, 0)).toBe(true) // same row
    expect(isPeerCell({ r: 4, c: 4 }, 8, 4)).toBe(true) // same col
    expect(isPeerCell({ r: 4, c: 4 }, 3, 5)).toBe(true) // same 3x3 box
    expect(isPeerCell({ r: 4, c: 4 }, 0, 0)).toBe(false) // unrelated
  })

  it('clearPeerNotes가 본인 셀 메모를 비우고 행·열·3×3 박스 동료 셀에서만 해당 숫자를 제거한다', () => {
    const notes: number[][] = Array.from({ length: SIZE * SIZE }, () => [])
    notes[0 * SIZE + 0] = [5, 7] // target (0,0)
    notes[0 * SIZE + 5] = [5, 8] // same row
    notes[6 * SIZE + 0] = [2, 5] // same col
    notes[2 * SIZE + 2] = [5, 9] // same 3x3 box
    notes[8 * SIZE + 8] = [5, 3] // unrelated cell — must remain intact

    const next = clearPeerNotes(notes, 0, 0, 5)
    expect(next[0 * SIZE + 0]).toEqual([])
    expect(next[0 * SIZE + 5]).toEqual([8])
    expect(next[6 * SIZE + 0]).toEqual([2])
    expect(next[2 * SIZE + 2]).toEqual([9])
    expect(next[8 * SIZE + 8]).toEqual([5, 3])
    // original notes not mutated
    expect(notes[0 * SIZE + 5]).toEqual([5, 8])
  })

  it('isWrongEntry와 remainingDigitCounts가 비중복 오답을 감지하고 오답을 완료 카운트에서 제외한다', () => {
    const solution = emptyGrid()
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        solution[r][c] = ((r * 3 + Math.floor(r / 3) + c) % 9) + 1
      }
    }
    const grid = solution.map((row) => [...row])
    const givens = solution.map((row) => row.map(() => true))
    // Clear (0,0) and (0,1) to be editable
    givens[0][0] = false
    givens[0][1] = false
    const sol00 = solution[0][0]
    const sol01 = solution[0][1]
    grid[0][0] = sol01 // wrong digit (placed into (0,0))
    grid[0][1] = 0

    expect(isWrongEntry(grid, solution, givens, 0, 0)).toBe(true)
    expect(isWrongEntry(grid, solution, givens, 0, 1)).toBe(false)
    expect(isWrongEntry(grid, solution, givens, 0, 2)).toBe(false)

    const rem = remainingDigitCounts(grid, solution)
    // sol00 is missing at (0,0) → remaining 1
    expect(rem[sol00]).toBe(1)
    // sol01 was wrongly placed at (0,0), missing at (0,1) → still remaining 1 (NOT 0!)
    expect(rem[sol01]).toBe(1)
  })

  it('findHintTarget이 선택된 빈/오답 셀을 우선하고, 아니면 첫 빈 셀을 반환한다', () => {
    const solution = emptyGrid()
    solution[0][0] = 3
    solution[0][1] = 7
    const grid = solution.map((row) => [...row])
    const givens = solution.map((row) => row.map(() => true))
    grid[0][0] = 0
    grid[0][1] = 0
    givens[0][0] = false
    givens[0][1] = false

    expect(findHintTarget(grid, solution, givens, { r: 0, c: 1 })).toEqual({ r: 0, c: 1, digit: 7 })
    expect(findHintTarget(grid, solution, givens, null)).toEqual({ r: 0, c: 0, digit: 3 })
  })

  it('다음 난이도 승격, 타이밍 상수, 모바일/데스크톱 카피 분기(Click/Space vs Tap 0건)가 정확하다', () => {
    expect(NEXT_DIFFICULTY).toEqual({ easy: 'medium', medium: 'hard', hard: null })
    expect(nextDifficultyCta('easy')).toBe('Try Medium')
    expect(nextDifficultyCta('medium')).toBe('Try Hard')
    expect(nextDifficultyCta('hard')).toBe('Play Hard again')
    expect(POINTER_COMPAT_CLICK_MS).toBe(500)
    expect(CONFIRM_TIMEOUT_MS).toBeGreaterThanOrEqual(3000)

    for (const mode of ['playing', 'notes', 'paused', 'solved'] as const) {
      const copy = statusHintCopy(mode)
      expect(copy.mobile, `mobile:${mode}`).not.toMatch(/click|space/i)
      expect(copy.desktop, `desktop:${mode}`).not.toMatch(/\btap\b/i)
    }
  })
})
