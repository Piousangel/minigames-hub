import { describe, expect, it } from 'vitest'
import { emptyBoard } from './engine'
import { C4_COLORS, contrast, discCount, dropPitch, matchSummary, nextGoalLine, recordSummary } from './garden'

describe('Four in a Row 정원 판 대비(Ha, 카드 584)', () => {
  it('빈 구멍 ↔ 판 프레임 대비 ≥ 4.5:1 (기본 및 호버)', () => {
    expect(contrast(C4_COLORS.frame, C4_COLORS.hole)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.frame, C4_COLORS.holeHover)).toBeGreaterThanOrEqual(4.5)
  })

  it('빨강 ↔ 노랑 디스크 대비 ≥ 4.5:1 (기존 2.42:1)', () => {
    expect(contrast(C4_COLORS.yellow, C4_COLORS.red)).toBeGreaterThanOrEqual(4.5)
  })

  it('노랑·빨강 디스크 및 비색각 문양 대비 기준 충족', () => {
    expect(contrast(C4_COLORS.yellow, C4_COLORS.hole)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.red, C4_COLORS.hole)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(C4_COLORS.redMark, C4_COLORS.red)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.redMark, C4_COLORS.hole)).toBeGreaterThanOrEqual(10)
    expect(contrast(C4_COLORS.yellowMark, C4_COLORS.yellow)).toBeGreaterThanOrEqual(4.5)
  })

  it('크림 결과 덮개 글자 대비 ≥ 4.5:1', () => {
    expect(contrast(C4_COLORS.cozyInk, '#f3d9aa')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.cozyInkSoft, '#f3d9aa')).toBeGreaterThanOrEqual(4.5)
  })

  it('대비 계산 자체 검증', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#c89658', '#c89658')).toBe(1)
  })
})

describe('Four in a Row 결과 요약·보조 함수(Hb, 카드 584)', () => {
  it('discCount는 판의 비어 있지 않은 칸 수를 센다', () => {
    const b = emptyBoard()
    expect(discCount(b)).toBe(0)
    b[5][3] = 'R'
    b[4][3] = 'Y'
    expect(discCount(b)).toBe(2)
  })

  it('dropPitch는 아래행보다 위행으로 쌓일수록 높아진다', () => {
    expect(dropPitch(5)).toBeLessThan(dropPitch(0))
  })

  it('matchSummary·recordSummary·nextGoalLine 포맷', () => {
    expect(matchSummary(1, 'easy')).toBe('1 move · Easy')
    expect(matchSummary(14, 'hard')).toBe('14 moves · Hard')
    expect(recordSummary({ w: 2, l: 1, d: 3 })).toBe('Record 2W · 1L · 3D')
    expect(nextGoalLine('draw', 'easy', { w: 0, l: 0, d: 1 })).toContain('Board full')
    expect(nextGoalLine('win', 'easy', { w: 1, l: 0, d: 0 })).toContain('Hard')
    expect(nextGoalLine('lose', 'hard', { w: 0, l: 1, d: 0 })).toContain('directly above')
  })
})
