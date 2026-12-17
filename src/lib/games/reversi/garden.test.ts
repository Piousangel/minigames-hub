import { describe, expect, it } from 'vitest'
import { compareLine, contrast, marginLine, marginOf, outcomeOf, recordLine, RV_COLORS } from './garden'

describe('정원 판 대비(#672 Hb) — 칸 바탕 ↔ 디스크·합법 점 ≥3:1', () => {
  it('어두운 디스크 ↔ 칸 ≥3:1 (채점 때 1.55:1)', () => {
    expect(contrast(RV_COLORS.dark, RV_COLORS.cell)).toBeGreaterThanOrEqual(3)
    expect(contrast(RV_COLORS.dark, RV_COLORS.cellHover)).toBeGreaterThanOrEqual(3)
  })
  it('합법 수 점 ↔ 칸 ≥3:1 (hover 칸 포함)', () => {
    expect(contrast(RV_COLORS.dot, RV_COLORS.cell)).toBeGreaterThanOrEqual(3)
    expect(contrast(RV_COLORS.dot, RV_COLORS.cellHover)).toBeGreaterThanOrEqual(3)
  })
  it('밝은 디스크 ↔ 칸도 ≥3:1, 디스크끼리 ≥10:1', () => {
    expect(contrast(RV_COLORS.light, RV_COLORS.cell)).toBeGreaterThanOrEqual(3)
    expect(contrast(RV_COLORS.light, RV_COLORS.dark)).toBeGreaterThanOrEqual(10)
  })
  it('대비 계산 자체 검사: 흑백 21:1, 같은 색 1:1', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#558f41', '#558f41')).toBe(1)
  })
})

describe('결과 덮개 문구(#672 Ha)', () => {
  it('디스크 차·결과', () => {
    expect(marginOf(36, 28)).toBe(8)
    expect(marginOf(25, 39)).toBe(-14)
    expect(outcomeOf(8)).toBe('w')
    expect(outcomeOf(-14)).toBe('l')
    expect(outcomeOf(0)).toBe('d')
    expect(marginLine(8)).toBe('Won by 8 discs')
    expect(marginLine(-1)).toBe('Lost by 1 disc')
    expect(marginLine(0)).toBe('Dead even')
  })

  it('지난 판 없음 → null', () => {
    expect(compareLine(null, -14)).toBeNull()
  })

  it('연패: 좁아짐·벌어짐·같음', () => {
    expect(compareLine(-20, -14)).toBe('6 closer than last game (lost by 20)')
    expect(compareLine(-10, -14)).toBe('4 wider than last game (lost by 10)')
    expect(compareLine(-14, -14)).toBe('Same gap as last game (lost by 14)')
  })

  it('연승: 커짐·작아짐', () => {
    expect(compareLine(4, 8)).toBe('4 bigger than last game (won by 4)')
    expect(compareLine(8, 4)).toBe('4 smaller than last game (won by 8)')
  })

  it('결과가 바뀌면 지난 판을 적는다', () => {
    expect(compareLine(-14, 8)).toBe('Last game: lost by 14')
    expect(compareLine(8, 0)).toBe('Last game: won by 8')
    expect(compareLine(0, -2)).toBe('Last game: a draw')
    expect(compareLine(0, 0)).toBe('Another draw — like last game')
  })

  it('전적 줄', () => {
    expect(recordLine({ w: 3, l: 2, d: 1 })).toBe('Record 3W · 2L · 1D')
  })
})
