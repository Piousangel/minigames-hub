import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from './engine'
import {
  GL_COLORS,
  LANE_ARROW,
  LANE_TRAVEL_DEG,
  bestDeltaLine,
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
  })

  it('상태 띠·일시정지·신기록 배지·리셋 확인·크림 덮개 텍스트 대비 ≥ 4.5:1', () => {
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

  it('nextGoalLine은 신기록 근접 시 N more for a new best, 그 외 10/25/50/100 구간 목표를 제시한다', () => {
    expect(nextGoalLine(22, 25)).toContain('4 more for a new best')
    expect(nextGoalLine(3, 25)).toContain('10+')
    expect(nextGoalLine(12, 0)).toContain('25+')
    expect(nextGoalLine(30, 0)).toContain('50+')
    expect(nextGoalLine(60, 0)).toContain('100+')
    expect(nextGoalLine(120, 100)).toContain('120')
  })
})
