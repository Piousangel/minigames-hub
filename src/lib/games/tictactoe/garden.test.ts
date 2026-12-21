import { describe, expect, it } from 'vitest'
import { LINES } from './engine'
import {
  TTT_COLORS,
  cellAriaLabel,
  contrast,
  hintText,
  nextGoalLine,
  outcomeBadgeText,
  strikeLineCoords,
} from './garden'

describe('Tic-Tac-Toe 정원 리마스터 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 기물(X·O)·스트라이크·텍스트 대비가 ≥4.5:1 (AA)을 충족한다', () => {
    // X 기물 vs 모든 셀 바탕
    expect(contrast(TTT_COLORS.markX, TTT_COLORS.cellFilledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.markX, TTT_COLORS.cellLastBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.markX, TTT_COLORS.cellWinPlayerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.markX, TTT_COLORS.cellDrawBg)).toBeGreaterThanOrEqual(4.5)

    // O 기물 vs 모든 셀 바탕
    expect(contrast(TTT_COLORS.markO, TTT_COLORS.cellFilledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.markO, TTT_COLORS.cellLastBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.markO, TTT_COLORS.cellLastCpuBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.markO, TTT_COLORS.cellWinCpuBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.markO, TTT_COLORS.cellDrawBg)).toBeGreaterThanOrEqual(4.5)

    // 상단 스탯 의미색 숫자(Wins=포레스트 그린, Losses=테라코타, Draws=에스프레소/스톤) vs statBg
    expect(contrast(TTT_COLORS.statWinsInk, TTT_COLORS.statBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.statLossesInk, TTT_COLORS.statBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.statDrawsInk, TTT_COLORS.statBg)).toBeGreaterThanOrEqual(4.5)
    expect(new Set([TTT_COLORS.statWinsInk, TTT_COLORS.statLossesInk, TTT_COLORS.statDrawsInk]).size).toBe(3)

    // 3목 스트라이크 라인 vs 승리 셀 바탕
    expect(contrast(TTT_COLORS.strikePlayer, TTT_COLORS.cellWinPlayerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.strikeCpu, TTT_COLORS.cellWinCpuBg)).toBeGreaterThanOrEqual(4.5)

    // 난이도 세그먼트·턴 배지·결과 배지·확인 바·오버레이 cozy 텍스트
    expect(contrast(TTT_COLORS.diffActiveInk, TTT_COLORS.diffActiveBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.diffIdleInk, TTT_COLORS.diffTrackBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.turnPlayerInk, TTT_COLORS.turnPlayerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.turnCpuInk, TTT_COLORS.turnCpuBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.winBadgeInk, TTT_COLORS.winBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.drawBadgeInk, TTT_COLORS.drawBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.loseBadgeInk, TTT_COLORS.loseBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.overlayGoalInk, TTT_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.overlayGoalInk, TTT_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.ink, TTT_COLORS.confirmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.dangerInk, TTT_COLORS.dangerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(TTT_COLORS.ink, TTT_COLORS.keepBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('모든 비텍스트 보드·빈 셀·승리 셀·난이도·스탯 경계 대비가 ≥3.0:1을 충족한다', () => {
    // 나무 보드 트레이 vs 종이 정원 바탕
    expect(contrast(TTT_COLORS.boardBg, TTT_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.boardBg, TTT_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.boardBorder, TTT_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)

    // 빈 셀·호버 셀·착수 셀·직전 수 셀·승리 셀·무승부 셀 vs 나무 보드 트레이
    expect(contrast(TTT_COLORS.cellEmptyBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellEmptyHoverBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellFilledBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellLastBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellLastBorder, TTT_COLORS.cellLastBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellLastCpuBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellLastCpuBorder, TTT_COLORS.cellLastCpuBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellWinPlayerBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellWinPlayerBorder, TTT_COLORS.cellWinPlayerBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellWinCpuBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellWinCpuBorder, TTT_COLORS.cellWinCpuBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.cellDrawBg, TTT_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)

    // 난이도 그룹·스탯 필·턴 배지 테두리 vs 종이 바탕
    expect(contrast(TTT_COLORS.diffTrackBorder, TTT_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.diffTrackBorder, TTT_COLORS.diffTrackBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.statBorder, TTT_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.statBorder, TTT_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.statBorder, TTT_COLORS.statBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.turnPlayerBorder, TTT_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.turnCpuBorder, TTT_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(TTT_COLORS.drawBadgeBorder, TTT_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
  })
})

describe('strikeLineCoords', () => {
  it('8개 승리선 모두에 대해 유효한 SVG 시작·끝 좌표와 길이를 반환한다', () => {
    for (const line of LINES) {
      const coords = strikeLineCoords(line)
      expect(coords).not.toBeNull()
      expect(coords!.length).toBeGreaterThan(200)
      expect(coords!.x1).toBeGreaterThanOrEqual(0)
      expect(coords!.x1).toBeLessThanOrEqual(300)
      expect(coords!.y1).toBeGreaterThanOrEqual(0)
      expect(coords!.y1).toBeLessThanOrEqual(300)
      expect(coords!.x2).toBeGreaterThanOrEqual(0)
      expect(coords!.x2).toBeLessThanOrEqual(300)
      expect(coords!.y2).toBeGreaterThanOrEqual(0)
      expect(coords!.y2).toBeLessThanOrEqual(300)
    }
    // 수평 첫 행은 y1 === y2, 수직 첫 열은 x1 === x2, 대각선은 길이가 더 길다
    const row0 = strikeLineCoords([0, 1, 2])!
    const col0 = strikeLineCoords([0, 3, 6])!
    const diag = strikeLineCoords([0, 4, 8])!
    expect(row0.y1).toBe(row0.y2)
    expect(col0.x1).toBe(col0.x2)
    expect(diag.length).toBeGreaterThan(row0.length)
  })

  it('null이나 잘못된 길이는 null을 반환한다', () => {
    expect(strikeLineCoords(null)).toBeNull()
    expect(strikeLineCoords([0, 1])).toBeNull()
  })
})

describe('cellAriaLabel', () => {
  it('빈 칸·기물·직전 수·승리선 상태를 정확히 기술한다', () => {
    expect(cellAriaLabel(0, null, { lastMove: false, winning: false })).toBe('Square 1, empty')
    expect(cellAriaLabel(4, 'X', { lastMove: false, winning: false })).toBe('Square 5, X')
    expect(cellAriaLabel(4, 'O', { lastMove: true, winning: false })).toBe('Square 5, O, last move')
    expect(cellAriaLabel(8, 'X', { lastMove: true, winning: true })).toBe('Square 9, X, winning line')
  })
})

describe('outcomeBadgeText & nextGoalLine', () => {
  it('승·무·패 및 난이도별 배지와 다음 목표 코칭이 분기된다', () => {
    expect(outcomeBadgeText('X', 'easy')).toContain('Easy')
    expect(outcomeBadgeText('draw', 'hard')).toContain('Unbeatable Hard')
    expect(outcomeBadgeText('draw', 'easy')).toContain('Easy draw')
    expect(outcomeBadgeText('O', 'hard')).toContain('Hard')

    expect(nextGoalLine('X', 'easy', { wins: 1, losses: 0, draws: 0 })).toContain('Hard')
    expect(nextGoalLine('X', 'easy', { wins: 3, losses: 0, draws: 0 })).toContain('Hard')
    const hardDraw = nextGoalLine('draw', 'hard', { wins: 0, losses: 0, draws: 1 })
    expect(hardDraw).toContain('unbeatable Hard')
    expect(hardDraw).not.toMatch(/streak/i)
    expect(nextGoalLine('draw', 'hard', { wins: 0, losses: 0, draws: 4 })).toContain('4 draws')
    expect(nextGoalLine('draw', 'easy', { wins: 0, losses: 0, draws: 1 })).toContain('center or a corner')
    expect(nextGoalLine('draw', 'easy', { wins: 0, losses: 0, draws: 1 })).not.toContain('centre')
    expect(nextGoalLine('O', 'hard', { wins: 0, losses: 1, draws: 0 })).toContain('center or a corner')
    expect(nextGoalLine('O', 'hard', { wins: 0, losses: 1, draws: 0 })).not.toContain('centre')
    expect(nextGoalLine('O', 'easy', { wins: 0, losses: 1, draws: 0 })).toContain('double threat')
  })
})

describe('hintText 상태 동기화', () => {
  it('진행 중·AI 사고·감상 beat·종료 모달·복기 5상태에 맞는 기기 중립 안내 문구를 반환한다', () => {
    expect(
      hintText({ over: false, winner: null, turn: 'X', difficulty: 'hard', revealShown: false, peekBoard: false }),
    ).toContain('Your turn (X)')
    const easyTurn = hintText({ over: false, winner: null, turn: 'X', difficulty: 'easy', revealShown: false, peekBoard: false })
    expect(easyTurn).toContain('Your turn (X)')
    expect(easyTurn).not.toMatch(/\btap\b/i)
    expect(
      hintText({ over: false, winner: null, turn: 'O', difficulty: 'hard', revealShown: false, peekBoard: false }),
    ).toContain('Computer (O) is thinking')

    // 감상 beat 구간: 아직 없는 버튼(Play again/View board) 안내 금지
    const beat = hintText({ over: true, winner: 'X', turn: 'X', difficulty: 'easy', revealShown: false, peekBoard: false })
    expect(beat).toContain('Three in a row')
    expect(beat).not.toMatch(/Play again|View board|Tap a square/i)

    // 모달 표시 구간: 기기 중립("Select View board or press Escape...") & "tap" 미사용
    const modal = hintText({ over: true, winner: 'O', turn: 'O', difficulty: 'hard', revealShown: true, peekBoard: false })
    expect(modal).toContain('Select View board or press Escape')
    expect(modal).toContain('Play again')
    expect(modal).not.toMatch(/\btap\b/i)

    // 복기 구간: 기기 중립 & "tap" 미사용
    const review = hintText({ over: true, winner: 'draw', turn: 'X', difficulty: 'hard', revealShown: true, peekBoard: true })
    expect(review).toContain('Show result')
    expect(review).not.toMatch(/\btap\b/i)
  })
})
