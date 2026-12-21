import { describe, expect, it } from 'vitest'
import { createGame } from './engine'
import {
  YZ_COLORS,
  bestDeltaLine,
  contrast,
  nextGoalLine,
  upperBonusProgress,
  upperPace,
} from './garden'

describe('Yacht Dice 정원 팔레트 대비 검증(Ha, #480)', () => {
  it('비텍스트 주사위·트레이·진행 바 대비 ≥ 3.0:1', () => {
    // 크림 주사위 vs 나무 트레이
    expect(contrast(YZ_COLORS.dieCream, YZ_COLORS.trayBg)).toBeGreaterThanOrEqual(4.5)
    // 홀드 주사위(잎사귀) vs 일반 크림 주사위
    expect(contrast(YZ_COLORS.dieHeldBg, YZ_COLORS.dieCream)).toBeGreaterThanOrEqual(4.5)
    // 홀드 주사위 테두리 vs 나무 트레이
    expect(contrast(YZ_COLORS.dieHeldBorder, YZ_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    // 대기 주사위 슬롯 테두리 vs 나무 트레이
    expect(contrast(YZ_COLORS.dieReadyBorder, YZ_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    // 상단 보너스 진행 바 채움 vs 트랙
    expect(contrast(YZ_COLORS.bonusFill, YZ_COLORS.bonusTrack)).toBeGreaterThanOrEqual(3.0)
    // 굴림 잔여 점 vs 보드 바탕
    expect(contrast(YZ_COLORS.rollDotActive, YZ_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
  })

  it('주사위 눈금·HELD 배지·스코어카드·결과 덮개 글자 대비 ≥ 4.5:1', () => {
    // 주사위 눈금
    expect(contrast(YZ_COLORS.pipInk, YZ_COLORS.dieCream)).toBeGreaterThanOrEqual(7.0)
    expect(contrast(YZ_COLORS.dieHeldPip, YZ_COLORS.dieHeldBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(YZ_COLORS.pipInk, YZ_COLORS.dieYachtBg)).toBeGreaterThanOrEqual(7.0)
    // HELD 배지
    expect(contrast(YZ_COLORS.heldBadgeInk, YZ_COLORS.heldBadgeBg)).toBeGreaterThanOrEqual(4.5)
    // 선택 가능 칸(텍스트 + 미리보기 점수 배지)
    expect(contrast(YZ_COLORS.inkDeep, YZ_COLORS.rowOpenBg)).toBeGreaterThanOrEqual(7.0)
    expect(contrast(YZ_COLORS.inkSoft, YZ_COLORS.rowOpenBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(YZ_COLORS.previewPosInk, YZ_COLORS.previewPosBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(YZ_COLORS.previewZeroInk, YZ_COLORS.previewZeroBg)).toBeGreaterThanOrEqual(4.5)
    // 잠긴(완료) 칸
    expect(contrast(YZ_COLORS.rowUsedInk, YZ_COLORS.rowUsedBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(YZ_COLORS.inkDeep, YZ_COLORS.rowUsedBg)).toBeGreaterThanOrEqual(4.5)
    // 대기(미굴림) 칸
    expect(contrast(YZ_COLORS.ink, YZ_COLORS.rowWaitBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(YZ_COLORS.inkSoft, YZ_COLORS.rowWaitBg)).toBeGreaterThanOrEqual(4.5)
    // ROLL 주 CTA · 리셋 확인 버튼 · 크림 덮개
    expect(contrast(YZ_COLORS.inkDeep, YZ_COLORS.rollBtnBg)).toBeGreaterThanOrEqual(7.0)
    expect(contrast(YZ_COLORS.dangerInk, YZ_COLORS.dangerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(YZ_COLORS.ink, '#f3d9aa')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(YZ_COLORS.inkSoft, '#f3d9aa')).toBeGreaterThanOrEqual(4.5)
  })

  it('대비 계산 자체 검증', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#5b3a1e', '#5b3a1e')).toBe(1)
  })
})

describe('Yacht Dice 상단 63 보너스 진행·페이스·결과 요약(Hb, #480)', () => {
  it('upperBonusProgress는 0..100%로 고정된다', () => {
    expect(upperBonusProgress(0)).toBe(0)
    expect(upperBonusProgress(31.5)).toBe(50)
    expect(upperBonusProgress(63)).toBe(100)
    expect(upperBonusProgress(80)).toBe(100)
  })

  it('upperPace는 채운 상단 칸 기준 3개씩(63 페이스) 대비 차이를 반환한다', () => {
    const fresh = createGame(1)
    expect(upperPace(fresh)).toBeNull()

    // 6s에 24점(par 18 → +6)
    const ahead = { ...fresh, scores: { ...fresh.scores, sixes: 24 } }
    expect(upperPace(ahead)).toBe(6)

    // 1s에 3점(par 3) + 6s에 12점(par 18) → 15 - 21 = -6
    const behind = { ...fresh, scores: { ...fresh.scores, ones: 3, sixes: 12 } }
    expect(upperPace(behind)).toBe(-6)
  })

  it('bestDeltaLine은 첫 기록·신기록·동점·미달 격차를 정확히 표현한다', () => {
    expect(bestDeltaLine(180, 0)).toContain('First record')
    expect(bestDeltaLine(260, 245)).toContain('+15')
    expect(bestDeltaLine(260, 245)).toContain('245')
    expect(bestDeltaLine(245, 245)).toContain('Tied')
    expect(bestDeltaLine(106, 245)).toContain('139')
    expect(bestDeltaLine(106, 245)).toContain('245')
  })

  it('nextGoalLine은 상단 보너스 근접 또는 다음 구간(150/200/250) 목표를 제시한다', () => {
    expect(nextGoalLine(140, 55, 0)).toContain('8')
    expect(nextGoalLine(140, 55, 0)).toContain('63')
    expect(nextGoalLine(110, 30, 0)).toContain('150')
    expect(nextGoalLine(175, 40, 0)).toContain('200')
    expect(nextGoalLine(220, 65, 35)).toContain('250')
    expect(nextGoalLine(280, 68, 35)).toContain('280')
  })
})
