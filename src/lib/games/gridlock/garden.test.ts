import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from './engine'
import {
  GL_COLORS,
  LANE_ARROW,
  LANE_TRAVEL_DEG,
  bestDeltaLine,
  coachingTip,
  contrast,
  nextGoalLine,
  waitProgressPercent,
} from './garden'

describe('Gridlock 정원 팔레트 대비 검증(Ha)', () => {
  it('비텍스트 차선·빈 칸 표식·신호등·교차점·차량·대기 게이지 대비 ≥ 3.0:1', () => {
    // 보드 외곽선 및 차선 테두리
    expect(contrast(GL_COLORS.boardBorder, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.roadBorder, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.roadBorder, GL_COLORS.roadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.roadActiveBorder, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.roadActiveBorder, GL_COLORS.roadActiveBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.roadFailBorder, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.roadFailBorder, GL_COLORS.roadFailBg)).toBeGreaterThanOrEqual(3.0)

    // 빈 슬롯 표식 (기존 1.47:1 결함 해소)
    expect(contrast(GL_COLORS.roadSlot, GL_COLORS.roadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.roadActiveSlot, GL_COLORS.roadActiveBg)).toBeGreaterThanOrEqual(3.0)

    // 중앙 교차점(빈 상태 / 점유 위험 / 충돌)
    expect(contrast(GL_COLORS.centerBorder, GL_COLORS.centerBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.centerMark, GL_COLORS.centerBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.centerBusyBorder, GL_COLORS.centerBusyBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.centerBusyBorder, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.centerCrashBorder, GL_COLORS.centerCrashBg)).toBeGreaterThanOrEqual(3.0)

    // 4상태 차량 윤곽/차체 대비
    expect(contrast(GL_COLORS.carApproachInk, GL_COLORS.carApproachBody)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.carApproachInk, GL_COLORS.roadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.carActiveInk, GL_COLORS.carActiveBody)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.carWaitInk, GL_COLORS.carWaitBody)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.carUrgentBody, GL_COLORS.roadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.carUrgentInk, GL_COLORS.carUrgentBody)).toBeGreaterThanOrEqual(4.5)

    // 정지선 신호 및 대기 게이지
    expect(contrast(GL_COLORS.signalGo, GL_COLORS.roadActiveBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.signalStop, GL_COLORS.roadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.gaugeWaitFill, GL_COLORS.gaugeTrack)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.gaugeUrgentFill, GL_COLORS.gaugeTrack)).toBeGreaterThanOrEqual(3.0)

    // 입력 키캡 테두리 대비 ≥ 3.0:1 (키캡 바탕 및 차선 바탕 모두)
    expect(contrast(GL_COLORS.keycapBorder, GL_COLORS.keycapBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.keycapBorder, GL_COLORS.roadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.keycapActiveBorder, GL_COLORS.keycapActiveBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.keycapActiveBorder, GL_COLORS.roadActiveBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.keycapFailBorder, GL_COLORS.keycapFailBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(GL_COLORS.keycapFailBorder, GL_COLORS.roadFailBg)).toBeGreaterThanOrEqual(3.0)

    // +1 득점 팝업 테두리 대비 ≥ 3.0:1
    expect(contrast(GL_COLORS.scoreFloatBorder, GL_COLORS.scoreFloatBg)).toBeGreaterThanOrEqual(3.0)
  })

  it('상태 띠·일시정지·신기록 배지·리셋 확인·키캡·+1 팝업·크림 덮개 텍스트 대비 ≥ 4.5:1', () => {
    expect(contrast(GL_COLORS.inkDeep, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(7.0)
    expect(contrast(GL_COLORS.ink, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(7.0)
    expect(contrast(GL_COLORS.inkSoft, GL_COLORS.boardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.statusReadyInk, GL_COLORS.statusReadyBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.statusBusyInk, GL_COLORS.statusBusyBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.statusPauseInk, GL_COLORS.statusPauseBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.statusFailInk, GL_COLORS.statusFailBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.newBestInk, GL_COLORS.newBestBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.dangerInk, GL_COLORS.dangerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.ink, GL_COLORS.keepBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.keycapInk, GL_COLORS.keycapBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.keycapActiveInk, GL_COLORS.keycapActiveBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.keycapFailInk, GL_COLORS.keycapFailBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.scoreFloatInk, GL_COLORS.scoreFloatBg)).toBeGreaterThanOrEqual(4.5)
    // GameOverlay tone="cozy" 그라데이션 하단(#f3d9aa) 위 텍스트
    expect(contrast(GL_COLORS.inkDeep, '#f3d9aa')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(GL_COLORS.inkSoft, '#f3d9aa')).toBeGreaterThanOrEqual(4.5)
  })

  it('차선별 진행 각도와 방향 화살표가 교차로 진입 방향과 일치한다', () => {
    expect(LANE_TRAVEL_DEG).toEqual({ N: 180, S: 0, W: 90, E: 270 })
    expect(LANE_ARROW).toEqual({ N: '↑', S: '↓', W: '←', E: '→' })
    // W(West)와 WASD의 W(위) 충돌 방지: 화살표만 사용
    expect(Object.values(LANE_ARROW)).not.toContain('W')
  })

  it('대비 계산 자체 검증', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast(GL_COLORS.ink, GL_COLORS.ink)).toBe(1)
  })
})

describe('Gridlock 대기 게이지 및 결과 요약(Ha·Hc)', () => {
  it('waitProgressPercent는 정지선(distance=1) 대기 틱 비율을 0..100%로 고정한다', () => {
    expect(waitProgressPercent({ distance: 3, waitTicks: 10 }, DEFAULT_CONFIG)).toBe(0)
    expect(waitProgressPercent({ distance: 1, waitTicks: 0 }, DEFAULT_CONFIG)).toBe(0)
    expect(waitProgressPercent({ distance: 1, waitTicks: 22 }, DEFAULT_CONFIG)).toBe(49)
    expect(waitProgressPercent({ distance: 1, waitTicks: 45 }, DEFAULT_CONFIG)).toBe(100)
    expect(waitProgressPercent({ distance: 1, waitTicks: 60 }, DEFAULT_CONFIG)).toBe(100)
  })

  it('bestDeltaLine은 첫 기록·신기록·동점·미달 격차를 정확히 표현한다', () => {
    expect(bestDeltaLine(0, 0)).toContain('First run')
    expect(bestDeltaLine(5, 0)).toContain('First record')
    expect(bestDeltaLine(30, 25)).toContain('+5')
    expect(bestDeltaLine(30, 25)).toContain('25')
    expect(bestDeltaLine(25, 25)).toContain('Tied')
    expect(bestDeltaLine(3, 25)).toContain('22 behind best (25)')
  })

  it('coachingTip은 crash와 timeout 패배 원인에 맞는 코칭 문구를 분기한다', () => {
    expect(coachingTip('crash')).toMatch(/crossing to clear/i)
    expect(coachingTip('crash')).not.toMatch(/wait bar/i)
    expect(coachingTip('timeout')).toMatch(/urgent lanes/i)
    expect(coachingTip('timeout')).toMatch(/wait bar/i)
    expect(coachingTip('timeout')).not.toMatch(/crossing to clear/i)
  })

  it('nextGoalLine은 기존 최고점 이하에서는 과거 구간(10+ 등)을 모순 제시하지 않고, 원인별 코칭을 정확히 분기한다', () => {
    // 기존 최고점 미달/동점: 항상 prevBest + 1 목표를 제시하며, 기존 기록보다 낮은 구간을 제시하지 않는다
    expect(nextGoalLine(22, 25, 'crash')).toContain('4 more for a new best (26)')
    expect(nextGoalLine(22, 25, 'crash')).toMatch(/crossing to clear/i)

    const belowTimeout = nextGoalLine(3, 25, 'timeout')
    expect(belowTimeout).toContain('23 more for a new best (26)')
    expect(belowTimeout).not.toContain('10+')
    expect(belowTimeout).toMatch(/urgent lanes/i)
    expect(belowTimeout).not.toMatch(/crossing to clear/i)

    const tiedTimeout = nextGoalLine(25, 25, 'timeout')
    expect(tiedTimeout).toContain('1 more for a new best (26)')
    expect(tiedTimeout).toMatch(/wait bar/i)

    const belowHighBest = nextGoalLine(80, 120, 'crash')
    expect(belowHighBest).toContain('41 more for a new best (121)')
    expect(belowHighBest).not.toContain('100+')

    // 첫 기록 / 신기록 분기: 현재 점수보다 높은 다음 구간 + 원인별 코칭
    const firstTimeout = nextGoalLine(3, 0, 'timeout')
    expect(firstTimeout).toContain('10+')
    expect(firstTimeout).toMatch(/urgent lanes/i)
    expect(firstTimeout).not.toMatch(/crossing to clear/i)

    const firstCrash = nextGoalLine(3, 0, 'crash')
    expect(firstCrash).toContain('10+')
    expect(firstCrash).toMatch(/crossing to clear/i)

    expect(nextGoalLine(12, 0, 'timeout')).toContain('25+')
    expect(nextGoalLine(30, 25, 'crash')).toContain('50+')
    expect(nextGoalLine(60, 0, 'timeout')).toContain('100+')
    expect(nextGoalLine(120, 100, 'timeout')).toContain('120')
    expect(nextGoalLine(120, 100, 'timeout')).toMatch(/wait bar/i)
  })
})
