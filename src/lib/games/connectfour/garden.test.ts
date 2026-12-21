import { describe, expect, it } from 'vitest'
import { GARDEN_PAPER_BOARD } from '../gardenRollout'
import { emptyBoard } from './engine'
import {
  C4_COLORS,
  contrast,
  discCount,
  dropPitch,
  matchSummary,
  nextAvailableCol,
  nextGoalLine,
  outcomeBadgeText,
  recordSummary,
} from './garden'

describe('Four in a Row 정원 판 대비(Ha, 카드 584)', () => {
  it('connect-four가 크림 종이 판(GARDEN_PAPER_BOARD)에 등록되어 있다', () => {
    expect(GARDEN_PAPER_BOARD.has('connect-four')).toBe(true)
  })

  it('빈 구멍 ↔ 판 프레임 그라데이션 전 구간 대비 ≥ 4.5:1 (기본 및 호버)', () => {
    for (const stop of [C4_COLORS.frameTop, C4_COLORS.frame, C4_COLORS.frameBottom]) {
      expect(contrast(stop, C4_COLORS.hole)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(stop, C4_COLORS.holeHover)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('크림 종이 바탕 ↔ 보드 윤곽·컨트롤·배지 대비 기준 충족', () => {
    expect(contrast(C4_COLORS.frameBorder, C4_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.frameBorder, C4_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.controlBorder, C4_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(C4_COLORS.controlBorder, C4_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(C4_COLORS.paperBg, C4_COLORS.cozyInk)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.frameDark, C4_COLORS.controlTrack)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.frameDark, C4_COLORS.badgeActiveBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.cozyInk, C4_COLORS.badgeIdleBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('열 상단 화살표(대기·활성) 및 강조 링 대비 기준 충족', () => {
    expect(contrast(C4_COLORS.arrowIdle, C4_COLORS.frameTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.arrowActiveBg, C4_COLORS.frameTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(C4_COLORS.redMark, C4_COLORS.arrowActiveBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.ringLight, C4_COLORS.ringDark)).toBeGreaterThanOrEqual(10)
  })

  it('빨강 ↔ 노랑 디스크 대비 ≥ 4.5:1 (기존 2.42:1)', () => {
    expect(contrast(C4_COLORS.yellow, C4_COLORS.red)).toBeGreaterThanOrEqual(4.5)
  })

  it('노랑·빨강 디스크(기본·호버 구멍), 고스트 링 및 비색각 문양 대비 기준 충족', () => {
    expect(contrast(C4_COLORS.yellow, C4_COLORS.hole)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.yellow, C4_COLORS.holeHover)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.red, C4_COLORS.hole)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(C4_COLORS.red, C4_COLORS.holeHover)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(C4_COLORS.previewRing, C4_COLORS.holeHover)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.redMark, C4_COLORS.red)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.redMark, C4_COLORS.hole)).toBeGreaterThanOrEqual(10)
    expect(contrast(C4_COLORS.yellowMark, C4_COLORS.yellow)).toBeGreaterThanOrEqual(4.5)
  })

  it('크림 결과 덮개 글자·목표 힌트·승/패/무 감정 분화 배지 및 제목 대비 ≥ 4.5:1', () => {
    expect(contrast(C4_COLORS.cozyInk, C4_COLORS.cozyShade)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.cozyInkSoft, C4_COLORS.cozyShade)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.overlayGoalInk, C4_COLORS.cozyShade)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.winBadgeInk, C4_COLORS.winBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.winTitleInk, C4_COLORS.cozyShade)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.winTitleInk, C4_COLORS.cozySurface)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.loseBadgeInk, C4_COLORS.loseBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.loseTitleInk, C4_COLORS.cozyShade)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.loseTitleInk, C4_COLORS.cozySurface)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.drawBadgeInk, C4_COLORS.drawBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.drawTitleInk, C4_COLORS.cozyShade)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.drawTitleInk, C4_COLORS.cozySurface)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C4_COLORS.paperBg, C4_COLORS.cozyInk)).toBeGreaterThanOrEqual(4.5)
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

  it('matchSummary·recordSummary·nextGoalLine·outcomeBadgeText 포맷', () => {
    expect(matchSummary(1, 'easy')).toBe('1 move · Easy')
    expect(matchSummary(14, 'hard')).toBe('14 moves · Hard')
    expect(recordSummary({ w: 2, l: 1, d: 3 })).toBe('Record 2W · 1L · 3D')
    expect(outcomeBadgeText('win')).toContain('Victory')
    expect(outcomeBadgeText('lose')).toContain('Defeat')
    expect(outcomeBadgeText('draw')).toContain('Draw')
    expect(nextGoalLine('draw', 'easy', { w: 0, l: 0, d: 1 })).toContain('Board full')
    expect(nextGoalLine('win', 'easy', { w: 1, l: 0, d: 0 })).toContain('Hard')
    expect(nextGoalLine('lose', 'hard', { w: 0, l: 1, d: 0 })).toContain('directly above')
  })

  it('nextAvailableCol은 만석 열을 좌·우·순환 이동 시 자동으로 건너뛴다', () => {
    const b = emptyBoard()
    expect(nextAvailableCol(b, null, 1)).toBe(3)
    // 4번 인덱스 열(5열)과 6번 인덱스 열(7열)을 만석으로 채움
    for (let r = 0; r < 6; r++) {
      b[r][4] = r % 2 === 0 ? 'R' : 'Y'
      b[r][6] = r % 2 === 0 ? 'Y' : 'R'
    }
    expect(nextAvailableCol(b, 3, 1)).toBe(5)
    expect(nextAvailableCol(b, 5, -1)).toBe(3)
    expect(nextAvailableCol(b, 5, 1)).toBe(0)
    // 중앙(3열)이 만석일 때 초기 포커스도 다음 가용 열을 선택
    for (let r = 0; r < 6; r++) b[r][3] = 'R'
    expect(nextAvailableCol(b, null, 1)).toBe(5)
    expect(nextAvailableCol(b, null, -1)).toBe(2)
    // 전 열 만석 시 null
    for (let c = 0; c < 7; c++) {
      for (let r = 0; r < 6; r++) b[r][c] = 'R'
    }
    expect(nextAvailableCol(b, 0, 1)).toBeNull()
  })
})
