import { describe, expect, it } from 'vitest'
import { MARGIN } from './engine'
import {
  AIM_COLORS,
  HIT_FEEDBACK_MS,
  MISS_FEEDBACK_MS,
  POINTER_COMPAT_CLICK_MS,
  comboPitch,
  contrast,
  normalizeTargetCoord,
  paceStage,
  resultCoaching,
  statusBadge,
  statusHintCopy,
  targetAriaLabel,
} from './garden'

describe('Aim Trainer 정원 양궁장 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 텍스트 대비가 ≥4.5:1 (AA)을 충족한다 (비활성 Submit·비활성 Restart·배지·코칭 포함)', () => {
    // 정원 잉크 vs 크림 종이·양궁장 보드·아레나·HUD 띠·확인 바·보조 버튼
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.boardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.hudStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.hudStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.confirmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.secondaryBtnBg)).toBeGreaterThanOrEqual(4.5)

    // 비활성 Restart(점선 비활성 톤) & 비활성 Submit 대비 ≥4.5:1
    expect(contrast(AIM_COLORS.restartDisabledInk, AIM_COLORS.restartDisabledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.submitDisabledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.submitDisabledBg)).toBeGreaterThanOrEqual(4.5)

    // CTA·적중 배지·상태/구간/콤보 배지
    expect(contrast(AIM_COLORS.startBtnInk, AIM_COLORS.startBtnBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.hitBadgeInk, AIM_COLORS.hitBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.badgeIdleInk, AIM_COLORS.badgeIdleBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.badgeWarmInk, AIM_COLORS.badgeWarmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.badgeSteadyInk, AIM_COLORS.badgeSteadyBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.badgeFinalInk, AIM_COLORS.badgeFinalBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.badgeComboInk, AIM_COLORS.badgeComboBg)).toBeGreaterThanOrEqual(4.5)

    // GameOverlay cozy 목표 힌트·결과 텍스트 대비 ≥4.5:1
    expect(contrast(AIM_COLORS.overlayGoalInk, AIM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.overlayGoalInk, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
  })

  it('모든 비텍스트 핵심 UI(보드·아레나 경계·헤더 칩·진행 바·불스아이 동심원·적중/미스) 대비가 ≥3.0:1을 충족한다', () => {
    // 보드 외곽·미스 림·헤더 칩 테두리·비활성 Restart 점선 테두리 vs 크림 종이
    expect(contrast(AIM_COLORS.boardRim, AIM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.boardRim, AIM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.boardMissRim, AIM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.headerPillBorder, AIM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.headerPillBorder, AIM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.restartDisabledBorder, AIM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.restartDisabledBorder, AIM_COLORS.restartDisabledBg)).toBeGreaterThanOrEqual(3.0)

    // 아레나 경계 & HUD 띠 경계 & 30타깃 진행 바 트랙/채움
    expect(contrast(AIM_COLORS.arenaBorder, AIM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.arenaBorder, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.hudStripBorder, AIM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.progressTrack, AIM_COLORS.hudStripBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.progressWarm, AIM_COLORS.progressTrack)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.progressSteady, AIM_COLORS.progressTrack)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.progressFinal, AIM_COLORS.progressTrack)).toBeGreaterThanOrEqual(3.0)

    // 동심원 불스아이 과녁 링 경계 & 포커스 링 & 적중/미스 표시 vs 아레나 바탕
    expect(contrast(AIM_COLORS.targetOuterRim, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.targetRingRed, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.targetRingRed, AIM_COLORS.targetRingCream)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.targetBullGold, AIM_COLORS.targetBullCenter)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.targetBullCenter, AIM_COLORS.targetRingCream)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.targetFocusRing, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.hitRing, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.hitSpark, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.missCross, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.missCross, AIM_COLORS.missHalo)).toBeGreaterThanOrEqual(3.0)

    // 오버레이 입력/버튼 경계 vs cozy 패널
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
  })
})

describe('좌표 안전 매핑·페이스 단계·콤보 피치·힌트·코칭', () => {
  it('엔진 MARGIN 좌표를 안전 스테이지 [0, 1]로 정규화하고 범위 밖 입력을 클램프한다', () => {
    expect(normalizeTargetCoord(MARGIN)).toBeCloseTo(0, 6)
    expect(normalizeTargetCoord(0.5)).toBeCloseTo(0.5, 6)
    expect(normalizeTargetCoord(1 - MARGIN)).toBeCloseTo(1, 6)
    expect(normalizeTargetCoord(0)).toBe(0)
    expect(normalizeTargetCoord(1)).toBe(1)
  })

  it('적중 수에 따라 warm → steady → final 페이즈와 배지를 전환한다', () => {
    expect(paceStage(0, 30)).toBe('warm')
    expect(paceStage(9, 30)).toBe('warm')
    expect(paceStage(10, 30)).toBe('steady')
    expect(paceStage(19, 30)).toBe('steady')
    expect(paceStage(20, 30)).toBe('final')
    expect(paceStage(29, 30)).toBe('final')

    expect(statusBadge('idle', 0).label).toBe('30 TARGETS')
    expect(statusBadge('running', 3).label).toBe('WARM-UP')
    expect(statusBadge('running', 15).label).toBe('MID PACE')
    expect(statusBadge('running', 25).label).toBe('FINAL 10!')
    expect(statusBadge('paused', 12).label).toBe('PAUSED')
    expect(statusBadge('done', 30).label).toBe('CLEARED!')
  })

  it('콤보 피치·타이밍 상수가 안전 범위 안에 있다', () => {
    expect(comboPitch(1)).toBe(1)
    expect(comboPitch(6)).toBeGreaterThan(comboPitch(1))
    expect(comboPitch(11)).toBe(comboPitch(30))
    expect(HIT_FEEDBACK_MS).toBeGreaterThan(0)
    expect(MISS_FEEDBACK_MS).toBeGreaterThan(0)
    expect(POINTER_COMPAT_CLICK_MS).toBe(500)
  })

  it('모바일 터치 힌트에는 Click 및 Space 데스크톱 카피가 0건이고 1줄 길이로 유지된다', () => {
    for (const st of ['idle', 'running', 'paused', 'done'] as const) {
      const copy = statusHintCopy(st)
      expect(copy.touch).not.toMatch(/click|space/i)
      expect(copy.touch.length).toBeLessThanOrEqual(40)
      expect(copy.desktopExtra.length).toBeGreaterThan(0)
    }
    expect(targetAriaLabel(0, 30)).toBe('Target 1 of 30')
    expect(targetAriaLabel(29, 30)).toBe('Target 30 of 30')
  })

  it('완주 코칭이 속도·정확도 구간별로 일관된 목표 문구를 반환한다', () => {
    expect(resultCoaching(4.5, 98)).toMatch(/Grandmaster/i)
    expect(resultCoaching(3.4, 90)).toMatch(/4\.0 t\/s/)
    expect(resultCoaching(2.3, 92)).toMatch(/3\.0 t\/s/)
    expect(resultCoaching(1.5, 70)).toMatch(/clean hits/i)
    expect(resultCoaching(1.5, 95)).toMatch(/2\.0\+ t\/s/)
  })
})
