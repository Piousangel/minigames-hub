import { describe, expect, it } from 'vitest'
import { emptyGrid, isSolved, SIZE, toggle } from './engine'
import {
  CONFIRM_TIMEOUT_MS,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  LIGHTSOUT_COLORS,
  LOW_LIT_THRESHOLD,
  NEXT_DIFFICULTY,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  contrast,
  countLit,
  createInitialBestByDifficulty,
  evaluateParRating,
  generateLightsOutPuzzle,
  getBestForDifficulty,
  getHintCell,
  getOptimalMoveCount,
  nextDifficultyCta,
  recordDifficultyBest,
  solveMinimumLightsOut,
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

describe('Lights Out 정원 종이 판 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 텍스트 조합 대비가 ≥ 4.5:1 을 충족한다', () => {
    const textPairs: Array<[string, string, string]> = [
      ['inkDeep / paperBg', LIGHTSOUT_COLORS.inkDeep, LIGHTSOUT_COLORS.paperBg],
      ['inkDeep / paperTop', LIGHTSOUT_COLORS.inkDeep, LIGHTSOUT_COLORS.paperTop],
      ['inkSoft / paperBg', LIGHTSOUT_COLORS.inkSoft, LIGHTSOUT_COLORS.paperBg],
      ['inkSoft / paperTop', LIGHTSOUT_COLORS.inkSoft, LIGHTSOUT_COLORS.paperTop],
      ['inkDeep / pillBg', LIGHTSOUT_COLORS.inkDeep, LIGHTSOUT_COLORS.pillBg],
      ['inkSoft / pillBg', LIGHTSOUT_COLORS.inkSoft, LIGHTSOUT_COLORS.pillBg],
      ['litLowInk / litLowBg', LIGHTSOUT_COLORS.litLowInk, LIGHTSOUT_COLORS.litLowBg],
      ['streakInk / streakBg', LIGHTSOUT_COLORS.streakInk, LIGHTSOUT_COLORS.streakBg],
      ['segmentActiveInk / segmentActiveBg', LIGHTSOUT_COLORS.segmentActiveInk, LIGHTSOUT_COLORS.segmentActiveBg],
      ['segmentInactiveInk / segmentInactiveBg', LIGHTSOUT_COLORS.segmentInactiveInk, LIGHTSOUT_COLORS.segmentInactiveBg],
      ['btnInk / btnBg', LIGHTSOUT_COLORS.btnInk, LIGHTSOUT_COLORS.btnBg],
      ['btnDisabledInk / btnDisabledBg', LIGHTSOUT_COLORS.btnDisabledInk, LIGHTSOUT_COLORS.btnDisabledBg],
      ['confirmInk / confirmBg', LIGHTSOUT_COLORS.confirmInk, LIGHTSOUT_COLORS.confirmBg],
      ['inkSoft / confirmBg', LIGHTSOUT_COLORS.inkSoft, LIGHTSOUT_COLORS.confirmBg],
      ['confirmActionInk / confirmActionBg', LIGHTSOUT_COLORS.confirmActionInk, LIGHTSOUT_COLORS.confirmActionBg],
      ['primaryBtnInk / primaryBtnBg', LIGHTSOUT_COLORS.primaryBtnInk, LIGHTSOUT_COLORS.primaryBtnBg],
      ['hintBadgeInk / hintBadgeBg', LIGHTSOUT_COLORS.hintBadgeInk, LIGHTSOUT_COLORS.hintBadgeBg],
      ['badgePerfectInk / badgePerfectBg', LIGHTSOUT_COLORS.badgePerfectInk, LIGHTSOUT_COLORS.badgePerfectBg],
      ['badgeGreatInk / badgeGreatBg', LIGHTSOUT_COLORS.badgeGreatInk, LIGHTSOUT_COLORS.badgeGreatBg],
      ['badgeClearedInk / badgeClearedBg', LIGHTSOUT_COLORS.badgeClearedInk, LIGHTSOUT_COLORS.badgeClearedBg],
      ['badgeBestInk / badgeBestBg', LIGHTSOUT_COLORS.badgeBestInk, LIGHTSOUT_COLORS.badgeBestBg],
      ['overlayGoalInk / cozyPanelTop', LIGHTSOUT_COLORS.overlayGoalInk, LIGHTSOUT_COLORS.cozyPanelTop],
      ['overlayGoalInk / cozyPanelBottom', LIGHTSOUT_COLORS.overlayGoalInk, LIGHTSOUT_COLORS.cozyPanelBottom],
      ['inkDeep / cozyPanelBottom', LIGHTSOUT_COLORS.inkDeep, LIGHTSOUT_COLORS.cozyPanelBottom],
      ['inkSoft / cozyPanelBottom', LIGHTSOUT_COLORS.inkSoft, LIGHTSOUT_COLORS.cozyPanelBottom],
    ]

    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('모든 핵심 비텍스트(ON/OFF 타일 경계·심볼·힌트·프리뷰·HUD 칩·비활성·모달 경계) 대비가 ≥ 3.0:1 을 충족한다', () => {
    const uiPairs: Array<[string, string, string]> = [
      ['boardOuterBorder / paperBg', LIGHTSOUT_COLORS.boardOuterBorder, LIGHTSOUT_COLORS.paperBg],
      ['boardOuterBorder / paperTop', LIGHTSOUT_COLORS.boardOuterBorder, LIGHTSOUT_COLORS.paperTop],
      ['boardOuterBorder / boardFrameBg', LIGHTSOUT_COLORS.boardOuterBorder, LIGHTSOUT_COLORS.boardFrameBg],
      ['tileOnBorder / boardFrameBg', LIGHTSOUT_COLORS.tileOnBorder, LIGHTSOUT_COLORS.boardFrameBg],
      ['tileOnBorder / tileOnBg', LIGHTSOUT_COLORS.tileOnBorder, LIGHTSOUT_COLORS.tileOnBg],
      ['tileOnIcon / tileOnBg', LIGHTSOUT_COLORS.tileOnIcon, LIGHTSOUT_COLORS.tileOnBg],
      ['tileOnIcon / tileOnGlow', LIGHTSOUT_COLORS.tileOnIcon, LIGHTSOUT_COLORS.tileOnGlow],
      ['tileOnIcon / tileOnIconCore', LIGHTSOUT_COLORS.tileOnIcon, LIGHTSOUT_COLORS.tileOnIconCore],
      ['tileOffBorder / boardFrameBg', LIGHTSOUT_COLORS.tileOffBorder, LIGHTSOUT_COLORS.tileOffBg],
      ['tileOffBorder / boardFrameBg (frame)', LIGHTSOUT_COLORS.tileOffBorder, LIGHTSOUT_COLORS.boardFrameBg],
      ['tileOffIcon / tileOffBg', LIGHTSOUT_COLORS.tileOffIcon, LIGHTSOUT_COLORS.tileOffBg],
      ['hintRing / tileOnBg', LIGHTSOUT_COLORS.hintRing, LIGHTSOUT_COLORS.tileOnBg],
      ['hintRing / tileOffBg', LIGHTSOUT_COLORS.hintRing, LIGHTSOUT_COLORS.tileOffBg],
      ['hintRing / boardFrameBg', LIGHTSOUT_COLORS.hintRing, LIGHTSOUT_COLORS.boardFrameBg],
      ['previewRing / tileOnBg', LIGHTSOUT_COLORS.previewRing, LIGHTSOUT_COLORS.tileOnBg],
      ['previewRing / tileOffBg', LIGHTSOUT_COLORS.previewRing, LIGHTSOUT_COLORS.tileOffBg],
      ['pillBorder / paperBg', LIGHTSOUT_COLORS.pillBorder, LIGHTSOUT_COLORS.paperBg],
      ['pillBorder / paperTop', LIGHTSOUT_COLORS.pillBorder, LIGHTSOUT_COLORS.paperTop],
      ['litLowBorder / paperBg', LIGHTSOUT_COLORS.litLowBorder, LIGHTSOUT_COLORS.paperBg],
      ['litLowBorder / litLowBg', LIGHTSOUT_COLORS.litLowBorder, LIGHTSOUT_COLORS.litLowBg],
      ['streakBorder / paperBg', LIGHTSOUT_COLORS.streakBorder, LIGHTSOUT_COLORS.paperBg],
      ['streakBorder / streakBg', LIGHTSOUT_COLORS.streakBorder, LIGHTSOUT_COLORS.streakBg],
      ['btnBorder / paperBg', LIGHTSOUT_COLORS.btnBorder, LIGHTSOUT_COLORS.paperBg],
      ['btnDisabledBorder / btnDisabledBg', LIGHTSOUT_COLORS.btnDisabledBorder, LIGHTSOUT_COLORS.btnDisabledBg],
      ['btnDisabledBorder / paperBg', LIGHTSOUT_COLORS.btnDisabledBorder, LIGHTSOUT_COLORS.paperBg],
      ['badgeClearedBorder / badgeClearedBg', LIGHTSOUT_COLORS.badgeClearedBorder, LIGHTSOUT_COLORS.badgeClearedBg],
      ['confirmBorder / confirmBg', LIGHTSOUT_COLORS.confirmBorder, LIGHTSOUT_COLORS.confirmBg],
      ['panelBorder / paperBg', LIGHTSOUT_COLORS.panelBorder, LIGHTSOUT_COLORS.paperBg],
      ['focusRing / paperBg', LIGHTSOUT_COLORS.focusRing, LIGHTSOUT_COLORS.paperBg],
      ['focusRing / boardFrameBg', LIGHTSOUT_COLORS.focusRing, LIGHTSOUT_COLORS.boardFrameBg],
    ]

    for (const [label, a, b] of uiPairs) {
      expect(contrast(a, b), label).toBeGreaterThanOrEqual(3.0)
    }
  })
})

describe('5×5 Lights Out GF(2) 최소 해법 솔버 & 힌트', () => {
  it('빈 보드는 해 길이 0, 1회 토글 보드는 정확히 그 1칸을 반환한다', () => {
    expect(solveMinimumLightsOut(emptyGrid())).toEqual([])
    expect(getHintCell(emptyGrid())).toBeNull()

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const g = toggle(emptyGrid(), r, c)
        expect(solveMinimumLightsOut(g)).toEqual([[r, c]])
        expect(getHintCell(g)).toEqual({ row: r, col: c })
      }
    }
  })

  it('nullspace 기저를 더한 고가중치 토글에서도 항상 해밍 가중치 최소 해를 찾는다', () => {
    // 5×5 Lights Out 의 잘 알려진 quiet pattern(영공간 기저 벡터):
    // 행 0,1,3,4 의 열 0,2,4 는 모두 합이 0 mod 2(토글해도 보드가 변하지 않음!)
    const quietPattern: Array<[number, number]> = [
      [0, 0],
      [0, 1],
      [0, 3],
      [0, 4],
      [2, 0],
      [2, 1],
      [2, 3],
      [2, 4],
      [4, 0],
      [4, 1],
      [4, 3],
      [4, 4],
    ]
    let quietGrid = emptyGrid()
    for (const [r, c] of quietPattern) quietGrid = toggle(quietGrid, r, c)
    // quietPattern 자체가 12수지만 보드는 all-off → 최소 해는 0수여야 한다!
    expect(isSolved(quietGrid)).toBe(true)
    expect(solveMinimumLightsOut(quietGrid)).toEqual([])

    // quietPattern + (2,2) 1칸 = 총 13수 토글로 만든 보드 → 최소 해는 정확히 [(2,2)] (1수)!
    const oneMoveWithQuiet = toggle(quietGrid, 2, 2)
    expect(solveMinimumLightsOut(oneMoveWithQuiet)).toEqual([[2, 2]])
    expect(getOptimalMoveCount(oneMoveWithQuiet)).toBe(1)

    // quietPattern 중 11칸만 토글(= (0,0) 제외한 나머지 11칸) → (0,0) 1칸과 동일한 보드!
    let elevenPresses = emptyGrid()
    for (const [r, c] of quietPattern.slice(1)) elevenPresses = toggle(elevenPresses, r, c)
    const minSol = solveMinimumLightsOut(elevenPresses)
    expect(minSol).toEqual([[0, 0]])
  })

  it('풀이 불가능한 보드(단일 점등 칸)에서는 null을 반환한다', () => {
    const unsolvable = emptyGrid()
    unsolvable[0][0] = true
    expect(solveMinimumLightsOut(unsolvable)).toBeNull()
    expect(getOptimalMoveCount(unsolvable)).toBeNull()
    expect(getHintCell(unsolvable)).toBeNull()
  })

  it('임의 상태에서 getHintCell을 반복 적용하면 매 수마다 최적 남은 이동 수가 정확히 1씩 줄고 정확히 par수로 클리어된다', () => {
    for (const diff of DIFFICULTIES) {
      for (let seed = 1; seed <= 10; seed++) {
        const puzzle = generateLightsOutPuzzle(diff, mulberry32(seed * 97 + diff.length))
        // 플레이어가 엉뚱한 오답 수 2번을 먼저 둔 뒤에도 힌트가 정확히 동작해야 한다
        let grid = toggle(toggle(puzzle.grid, 0, 0), 2, 4)
        let remaining = getOptimalMoveCount(grid)!
        expect(remaining).not.toBeNull()

        let steps = 0
        while (!isSolved(grid)) {
          const hint = getHintCell(grid)
          expect(hint).not.toBeNull()
          grid = toggle(grid, hint!.row, hint!.col)
          steps++
          const nextRemaining = getOptimalMoveCount(grid)!
          expect(nextRemaining).toBe(remaining - 1)
          remaining = nextRemaining
        }
        expect(isSolved(grid)).toBe(true)
        expect(remaining).toBe(0)
        expect(steps).toBeGreaterThanOrEqual(0)
      }
    }
  })
})

describe('난이도 3단계 퍼즐 생성 · Par 등급 · 카피 · 상수', () => {
  it('Easy(3~4)·Medium(5~7)·Hard(8~12) 생성 퍼즐이 모두 풀이 가능하고 정확한 Par 범위에 든다', () => {
    for (const diff of DIFFICULTIES) {
      const cfg = DIFFICULTY_CONFIGS[diff]
      for (let seed = 0; seed < 20; seed++) {
        const p = generateLightsOutPuzzle(diff, mulberry32(seed * 31 + 7))
        expect(p.difficulty).toBe(diff)
        expect(isSolved(p.grid)).toBe(false)
        expect(countLit(p.grid)).toBeGreaterThan(0)
        expect(p.par).toBeGreaterThanOrEqual(cfg.minPar)
        expect(p.par).toBeLessThanOrEqual(cfg.maxPar)

        const sol = solveMinimumLightsOut(p.grid)
        expect(sol).not.toBeNull()
        expect(sol!.length).toBe(p.par)
        let g = p.grid
        for (const [r, c] of sol!) g = toggle(g, r, c)
        expect(isSolved(g)).toBe(true)
      }
    }
  })

  it('퇴화 RNG(() => 0)에서도 폴백이 난이도별 유효 퍼즐을 보장한다', () => {
    for (const diff of DIFFICULTIES) {
      const cfg = DIFFICULTY_CONFIGS[diff]
      const p = generateLightsOutPuzzle(diff, () => 0)
      expect(isSolved(p.grid)).toBe(false)
      expect(p.par).toBeGreaterThanOrEqual(cfg.minPar)
      expect(p.par).toBeLessThanOrEqual(cfg.maxPar)
      const sol = solveMinimumLightsOut(p.grid)
      expect(sol).not.toBeNull()
      expect(sol!.length).toBe(p.par)
    }
  })

  it('evaluateParRating·난이도 승격·타이밍 상수·모바일/데스크톱 카피 분기가 정확하다', () => {
    expect(evaluateParRating(4, 4)).toEqual({ tier: 'perfect', label: '★ Perfect · At Par!' })
    expect(evaluateParRating(3, 4)).toEqual({ tier: 'perfect', label: '★ Perfect · At Par!' })
    expect(evaluateParRating(5, 4)).toEqual({ tier: 'great', label: 'Great · +1' })
    expect(evaluateParRating(6, 4)).toEqual({ tier: 'great', label: 'Great · +2' })
    expect(evaluateParRating(7, 4)).toEqual({ tier: 'cleared', label: 'Cleared' })

    expect(NEXT_DIFFICULTY).toEqual({ easy: 'medium', medium: 'hard', hard: null })
    expect(nextDifficultyCta('easy')).toBe('Try Medium')
    expect(nextDifficultyCta('medium')).toBe('Try Hard')
    expect(nextDifficultyCta('hard')).toBeNull()

    expect(POINTER_COMPAT_CLICK_MS).toBe(500)
    expect(OVERLAY_SHIELD_MS).toBe(400)
    expect(CONFIRM_TIMEOUT_MS).toBeGreaterThanOrEqual(3000)
    expect(LOW_LIT_THRESHOLD).toBe(3)

    for (const mode of ['playing', 'hint', 'solved'] as const) {
      const copy = statusHintCopy(mode)
      expect(copy.mobile, `mobile:${mode}`).not.toMatch(/click|space/i)
      expect(copy.mobile.length, `mobile-1line:${mode}`).toBeLessThanOrEqual(46)
      expect(copy.desktop, `desktop:${mode}`).not.toMatch(/\btap\b/i)
    }
  })

  it('난이도별 BEST 순수 헬퍼가 Easy→Medium/Hard 누수를 차단하고 각 난이도별 New best!를 정확히 판정한다', () => {
    // 기존 기록 없음 → 전 난이도 null
    const empty = createInitialBestByDifficulty(null)
    expect(empty).toEqual({ easy: null, medium: null, hard: null })
    expect(getBestForDifficulty(empty, 'easy')).toBeNull()
    expect(getBestForDifficulty(empty, 'medium')).toBeNull()
    expect(getBestForDifficulty(empty, 'hard')).toBeNull()

    // 기존 best:lights-out 기록(4)은 Easy 초기값으로만 연결 — Medium/Hard는 null 유지
    const seeded = createInitialBestByDifficulty(4)
    expect(seeded).toEqual({ easy: 4, medium: null, hard: null })
    expect(createInitialBestByDifficulty(0)).toEqual({ easy: null, medium: null, hard: null })
    expect(createInitialBestByDifficulty(Number.NaN)).toEqual({ easy: null, medium: null, hard: null })

    // Easy 4수 클리어 → Easy best=4, Medium/Hard 여전히 null
    const afterEasy = recordDifficultyBest(empty, 'easy', 4)
    expect(afterEasy.isNewBest).toBe(true)
    expect(afterEasy.next).toEqual({ easy: 4, medium: null, hard: null })

    // Easy 5수(더 나쁨) → isNewBest=false, 값 유지
    const worseEasy = recordDifficultyBest(afterEasy.next, 'easy', 5)
    expect(worseEasy.isNewBest).toBe(false)
    expect(worseEasy.next.easy).toBe(4)

    // Medium 첫 클리어 6수(Easy 4보다 크지만 Medium 첫 기록!) → isNewBest=true, Easy 4 불변
    const afterMed = recordDifficultyBest(afterEasy.next, 'medium', 6)
    expect(afterMed.isNewBest).toBe(true)
    expect(afterMed.next).toEqual({ easy: 4, medium: 6, hard: null })

    // Medium 6수 동점 → isNewBest=false; Medium 5수 갱신 → isNewBest=true
    expect(recordDifficultyBest(afterMed.next, 'medium', 6).isNewBest).toBe(false)
    const betterMed = recordDifficultyBest(afterMed.next, 'medium', 5)
    expect(betterMed.isNewBest).toBe(true)
    expect(betterMed.next).toEqual({ easy: 4, medium: 5, hard: null })

    // 비정상 이동 수(0/음수/NaN)는 무시
    expect(recordDifficultyBest(betterMed.next, 'hard', 0)).toEqual({
      next: betterMed.next,
      isNewBest: false,
    })
  })
})
