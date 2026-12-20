import { describe, expect, it } from 'vitest'
import { MEASURED } from '@/lib/games/measured'
import { median } from './flow'

// 카드 752: 레벨 수가 짝수(26)인데 중앙값을 가운데 두 값 중 위쪽(14번째 24)으로 적었다.
// 짝수면 가운데 두 값(13번째 22, 14번째 24)의 평균 23이 중앙값이다.
// 측정 함수 재실행 = 스냅숏 대조는 measure:check(CI 별도 잡)가 하므로, 여기서는 계산 규칙과 공개 숫자를 고정한다.
describe('flow 측정 중앙값 (카드 752)', () => {
  it('짝수 개면 가운데 두 값의 평균, 홀수 개면 가운데 값', () => {
    expect(median([2, 5, 9])).toBe(5)
    expect(median([1, 2, 3, 4])).toBe(2.5)
    expect(median([2, 3, 4, 4, 4, 6, 7, 8, 10, 10, 12, 20, 22, 24, 24, 26, 33, 46, 46, 64, 89, 165, 168, 212, 232, 352])).toBe(23)
  })

  it('측정 블록 값과 본문이 고친 중앙값을 쓴다', () => {
    const v = MEASURED.flow.values as { levels: number; medianSolutions: number }
    expect(v.levels).toBe(26)
    expect(v.medianSolutions).toBe(23)
    expect(MEASURED.flow.body.join(' ')).toContain('the counts run from 2 to 352 complete solutions, with a median of 23,')
  })
})
