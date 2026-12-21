import { describe, expect, it } from 'vitest'
import {
  SL_COLORS,
  contrast,
  formatBestStat,
  nextGoalLine,
  resultTitle,
  slideDirectionTowardEmpty,
} from './garden'
import { CUE_POSITION, TILE_IN, TILE_OUT } from '@/components/games/slidingArt'

describe('Sliding Puzzle 정원 리마스터 팔레트 대비 (WCAG 2.1)', () => {
  it('overlay-goal-hint 보정 색상이 cozy 그라데이션 양 끝 위에서 ≥4.5:1을 충족한다', () => {
    expect(contrast(SL_COLORS.overlayGoalInk, SL_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SL_COLORS.overlayGoalInk, SL_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
  })

  it('리셋 확인 바·신기록 배지·본문 잉크 텍스트 대비 ≥4.5:1', () => {
    expect(contrast(SL_COLORS.inkDeep, SL_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(7)
    expect(contrast(SL_COLORS.ink, SL_COLORS.confirmBg)).toBeGreaterThanOrEqual(7)
    expect(contrast(SL_COLORS.inkSoft, SL_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SL_COLORS.dangerInk, SL_COLORS.dangerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SL_COLORS.ink, SL_COLORS.keepBg)).toBeGreaterThanOrEqual(7)
    expect(contrast(SL_COLORS.newBestInk, SL_COLORS.newBestBg)).toBeGreaterThanOrEqual(7)
  })

  it('이동 가능 타일 방향 단서 및 강조 테두리 비텍스트 대비 ≥3:1', () => {
    expect(contrast(SL_COLORS.movableCueInk, SL_COLORS.movableCueBg)).toBeGreaterThanOrEqual(10)
    expect(contrast(SL_COLORS.movableCueBorder, SL_COLORS.movableCueBg)).toBeGreaterThanOrEqual(7)
    expect(contrast(SL_COLORS.movableRing, TILE_IN)).toBeGreaterThanOrEqual(3)
    expect(contrast(SL_COLORS.movableRing, TILE_OUT)).toBeGreaterThanOrEqual(3)
  })
})

describe('formatBestStat', () => {
  it('미클리어(0 이하)는 대시(—), 기록 보유 시 숫자를 반환한다', () => {
    expect(formatBestStat(0)).toBe('—')
    expect(formatBestStat(-1)).toBe('—')
    expect(formatBestStat(24)).toBe(24)
    expect(formatBestStat(105)).toBe(105)
  })
})

describe('slideDirectionTowardEmpty', () => {
  it('빈칸과 상하좌우 인접한 타일만 이동 방향을 반환한다', () => {
    // empty at index 5 (row 1, col 1)
    expect(slideDirectionTowardEmpty(1, 5)).toBe('down')
    expect(slideDirectionTowardEmpty(9, 5)).toBe('up')
    expect(slideDirectionTowardEmpty(4, 5)).toBe('right')
    expect(slideDirectionTowardEmpty(6, 5)).toBe('left')
    // non-adjacent / diagonal / wrap-around
    expect(slideDirectionTowardEmpty(0, 5)).toBeNull()
    expect(slideDirectionTowardEmpty(15, 5)).toBeNull()
    expect(slideDirectionTowardEmpty(3, 4)).toBeNull()
    expect(slideDirectionTowardEmpty(5, 5)).toBeNull()
  })
})

describe('resultTitle', () => {
  it('첫 클리어·신기록은 Picture complete!, 기존 기록 동률·미달은 Solved!를 반환해 New best! 배지와 문구가 중복되지 않는다', () => {
    expect(resultTitle(80, 0)).toBe('Picture complete!')
    expect(resultTitle(40, 42)).toBe('Picture complete!')
    expect(resultTitle(42, 42)).toBe('Solved!')
    expect(resultTitle(80, 42)).toBe('Solved!')
    expect(resultTitle(80, 0).toLowerCase()).not.toContain('best')
    expect(resultTitle(40, 42).toLowerCase()).not.toContain('best')
  })
})

describe('CUE_POSITION (360px 타일 방향 화살표 안전 좌표)', () => {
  it('위쪽(up)·왼쪽(left) 화살표는 좌상단 숫자 배지(left-1 top-1)와 겹치지 않는 안전 영역에 배치한다', () => {
    expect(CUE_POSITION.up).toContain('right-1')
    expect(CUE_POSITION.up).toContain('top-1')
    expect(CUE_POSITION.up).not.toContain('left-1/2')
    expect(CUE_POSITION.left).toContain('bottom-1')
    expect(CUE_POSITION.left).toContain('left-1')
    expect(CUE_POSITION.left).not.toContain('top-1/2')
    expect(CUE_POSITION.down).toContain('bottom-1')
    expect(CUE_POSITION.right).toContain('right-1')
  })
})

describe('nextGoalLine', () => {
  it('기록 미달·동률 시 항상 기존 best 미만을 목표로 안내하고 과거 마일스톤 모순이 없다', () => {
    expect(nextGoalLine(80, 42)).toBe('Next goal: under 42 moves to beat your best.')
    expect(nextGoalLine(43, 42)).toBe('Next goal: under 42 moves to beat your best.')
    expect(nextGoalLine(42, 42)).toBe('Next goal: under 42 moves for a new best.')
  })

  it('첫 클리어·신기록 시 현재 기록보다 엄격히 낮은 다음 마일스톤을 안내한다', () => {
    expect(nextGoalLine(112, 0)).toBe('Next goal: solve in under 100 moves.')
    expect(nextGoalLine(86, 0)).toBe('Next goal: solve in under 80 moves.')
    expect(nextGoalLine(62, 80)).toBe('Next goal: solve in under 60 moves.')
    expect(nextGoalLine(55, 60)).toBe('Next goal: solve in under 50 moves.')
    expect(nextGoalLine(42, 50)).toBe('Next goal: solve in under 40 moves.')
    expect(nextGoalLine(24, 0)).toBe('Next goal: beat 24 moves next!')
  })

  it('불변식: 어떤 (moves, prevBest) 조합에서도 제안 목표 숫자는 effectiveBest 이하를 초과하지 않는다', () => {
    for (const moves of [20, 39, 40, 41, 50, 60, 79, 80, 99, 100, 125]) {
      for (const prevBest of [0, 24, 40, 42, 60, 80, 110]) {
        const effectiveBest = prevBest > 0 ? Math.min(moves, prevBest) : moves
        const line = nextGoalLine(moves, prevBest)
        const match = line.match(/\b(\d+)\b/)
        expect(match, `expected numeric target in "${line}"`).not.toBeNull()
        const target = Number(match![1])
        expect(target, `target ${target} for moves=${moves}, prevBest=${prevBest}`).toBeLessThanOrEqual(effectiveBest)
      }
    }
  })
})
