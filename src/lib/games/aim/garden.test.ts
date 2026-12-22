import { describe, expect, it } from 'vitest'
import { DEFAULT_TARGET_COUNT, MARGIN, newGame, type Target } from './engine'
import {
  AIM_COLORS,
  HIT_FEEDBACK_MS,
  MIN_TARGET_SEPARATION_FACTOR,
  MISS_EDGE_PADDING_PX,
  MISS_FEEDBACK_MS,
  OVERLAY_POINTER_GUARD_MS,
  POINTER_COMPAT_CLICK_MS,
  bestDeltaText,
  clampMissPosition,
  comboPitch,
  contrast,
  hitChipOffset,
  minSafeSeparationPx,
  normalizeTargetCoord,
  paceStage,
  pickSeparatedTarget,
  resultCoaching,
  statusBadge,
  statusHintCopy,
  targetAriaLabel,
  targetDistancePx,
  type StageMetrics,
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

    // GameOverlay cozy 목표 힌트·결과 텍스트·시작/일시정지 종이 카드·결과 요약 스트립 대비 ≥4.5:1
    expect(contrast(AIM_COLORS.overlayGoalInk, AIM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.overlayGoalInk, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.startCardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.startCardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.startCardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkDeep, AIM_COLORS.resultStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.resultStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.inkSoft, AIM_COLORS.resultStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.deltaPositiveInk, AIM_COLORS.resultStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(AIM_COLORS.deltaPositiveInk, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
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

    // 오버레이 입력/버튼·시작 카드·결과 스트립 경계 vs 배경
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.ink, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.startCardBorder, AIM_COLORS.arenaBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.startCardBorder, AIM_COLORS.startCardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.resultStripBorder, AIM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.resultStripBorder, AIM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(AIM_COLORS.startBtnBg, AIM_COLORS.startCardBg)).toBeGreaterThanOrEqual(3.0)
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
    expect(HIT_FEEDBACK_MS).toBeGreaterThanOrEqual(320)
    expect(HIT_FEEDBACK_MS).toBeLessThanOrEqual(380)
    expect(MISS_FEEDBACK_MS).toBeGreaterThan(0)
    expect(POINTER_COMPAT_CLICK_MS).toBe(500)
    expect(OVERLAY_POINTER_GUARD_MS).toBeGreaterThanOrEqual(350)
    expect(OVERLAY_POINTER_GUARD_MS).toBeLessThanOrEqual(450)
  })

  it('모바일 터치 힌트는 Click/Space 0건, 데스크톱 힌트는 Tap 0건으로 정확히 분기된다', () => {
    for (const st of ['idle', 'running', 'paused', 'done'] as const) {
      const copy = statusHintCopy(st)
      expect(copy.touch).not.toMatch(/click|space/i)
      expect(copy.touch.length).toBeLessThanOrEqual(40)
      expect(copy.desktop).not.toMatch(/\btap\b/i)
      expect(copy.desktop.length).toBeGreaterThan(0)
    }
    expect(statusHintCopy('idle').touch).toMatch(/Tap Start/i)
    expect(statusHintCopy('idle').desktop).toMatch(/Click Start/i)
    expect(statusHintCopy('running').touch).toMatch(/Tap targets/i)
    expect(statusHintCopy('running').desktop).toMatch(/Click targets/i)
    expect(targetAriaLabel(0, 30)).toBe('Target 1 of 30')
    expect(targetAriaLabel(29, 30)).toBe('Target 30 of 30')
  })

  it('500-seed 연속 타깃 스폰이 360/390/1440 전 뷰포트에서 최소 이격(≥2.2×targetSize)과 0px 에지 클리핑을 보장한다', () => {
    function mulberry32(seed: number) {
      let a = seed >>> 0
      return () => {
        a |= 0
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
    }

    const viewports: StageMetrics[] = [
      { stageWidth: 230, stageHeight: 246, targetSize: 46 }, // 360px
      { stageWidth: 259, stageHeight: 245, targetSize: 46.8 }, // 390px
      { stageWidth: 536, stageHeight: 284, targetSize: 56 }, // 1440px
    ]
    const state = newGame(DEFAULT_TARGET_COUNT)

    for (const metrics of viewports) {
      for (let seed = 1; seed <= 500; seed++) {
        const rng = mulberry32(seed)
        let prev: Target | null = null
        for (let step = 0; step < 5; step++) {
          const cur = pickSeparatedTarget(state, prev, rng, metrics)
          // 0px edge clipping guarantee: stays strictly within [MARGIN, 1 - MARGIN] & [0, 1] normalized
          expect(cur.x).toBeGreaterThanOrEqual(MARGIN)
          expect(cur.x).toBeLessThanOrEqual(1 - MARGIN)
          expect(cur.y).toBeGreaterThanOrEqual(MARGIN)
          expect(cur.y).toBeLessThanOrEqual(1 - MARGIN)
          const u = normalizeTargetCoord(cur.x)
          const v = normalizeTargetCoord(cur.y)
          expect(u).toBeGreaterThanOrEqual(0)
          expect(u).toBeLessThanOrEqual(1)
          expect(v).toBeGreaterThanOrEqual(0)
          expect(v).toBeLessThanOrEqual(1)

          if (prev) {
            const dist = targetDistancePx(prev, cur, metrics)
            const required = minSafeSeparationPx(prev, metrics)
            expect(required).toBeCloseTo(MIN_TARGET_SEPARATION_FACTOR * metrics.targetSize, 5)
            expect(dist).toBeGreaterThanOrEqual(required)
          }
          prev = cur
        }
      }
    }

    // 축소된 아레나에서도 아레나 허용 최대 이격으로 안전 클램프되어 유한 시도 내 종료된다
    const tiny: StageMetrics = { stageWidth: 80, stageHeight: 80, targetSize: 56 }
    const rng = mulberry32(42)
    const first: Target = { x: 0.5, y: 0.5 }
    const second = pickSeparatedTarget(state, first, rng, tiny)
    expect(minSafeSeparationPx(first, tiny)).toBeLessThan(MIN_TARGET_SEPARATION_FACTOR * tiny.targetSize)
    expect(second.x).toBeGreaterThanOrEqual(MARGIN)
    expect(second.x).toBeLessThanOrEqual(1 - MARGIN)
  })

  it('반응속도 ms 칩 오프셋이 신규 타깃 반대 방향 및 경계 안전 영역으로 배치되고, 미스 X가 코너 레티클을 침범하지 않는다', () => {
    // 신규 타깃이 위쪽(nextV < hitV)이면 ms 칩은 아래(+26px)로 이동
    expect(hitChipOffset(0.5, 0.5, 0.5, 0.2).dy).toBeGreaterThan(0)
    // 신규 타깃이 아래쪽(nextV > hitV)이면 ms 칩은 위(-34px)로 이동
    expect(hitChipOffset(0.5, 0.5, 0.5, 0.8).dy).toBeLessThan(0)
    // 상단 가장자리에서는 항상 아래, 하단 가장자리에서는 항상 위
    expect(hitChipOffset(0.5, 0.05, 0.5, 0.9).dy).toBeGreaterThan(0)
    expect(hitChipOffset(0.5, 0.95, 0.5, 0.1).dy).toBeLessThan(0)
    // 신규 타깃이 오른쪽이면 왼쪽으로 살짝 오프셋
    expect(hitChipOffset(0.5, 0.5, 0.8, 0.5).dx).toBeLessThan(0)
    expect(hitChipOffset(0.5, 0.5, 0.2, 0.5).dx).toBeGreaterThan(0)

    // 미스 X가 좌상단 (0, 0) 클릭 시에도 코너 레티클 바깥 안전 여백(34px) 안쪽으로 클램프
    const rect = { left: 0, top: 0, width: 340, height: 324 }
    const topLeft = clampMissPosition(2, 2, rect)
    expect((topLeft.xPct / 100) * rect.width).toBeCloseTo(MISS_EDGE_PADDING_PX, 6)
    expect((topLeft.yPct / 100) * rect.height).toBeCloseTo(MISS_EDGE_PADDING_PX, 6)
    const botRight = clampMissPosition(339, 323, rect)
    expect((botRight.xPct / 100) * rect.width).toBeCloseTo(rect.width - MISS_EDGE_PADDING_PX, 6)
    expect((botRight.yPct / 100) * rect.height).toBeCloseTo(rect.height - MISS_EDGE_PADDING_PX, 6)
    const center = clampMissPosition(170, 162, rect)
    expect(center.xPct).toBeCloseTo(50, 6)
    expect(center.yPct).toBeCloseTo(50, 6)
  })

  it('PB 대비 증감(bestDeltaText)이 첫 기록·신기록·미달·동점을 리더보드 0.1 내림 기준으로 일관 표기한다', () => {
    expect(bestDeltaText(3.2, null)).toBe('First record')
    expect(bestDeltaText(3.2, 0)).toBe('First record')
    expect(bestDeltaText(3.64, 3.21)).toBe('+0.4 t/s vs prev best')
    expect(bestDeltaText(3.28, 3.21)).toBe('+<0.1 t/s vs prev best')
    expect(bestDeltaText(2.94, 3.25)).toBe('-0.3 t/s to PB')
    expect(bestDeltaText(3.21, 3.28)).toBe('-<0.1 t/s to PB')
    expect(bestDeltaText(3.2, 3.2)).toBe('Tied PB')
  })

  it('완주 코칭이 속도·정확도 구간별로 일관된 목표 문구를 반환한다', () => {
    expect(resultCoaching(4.5, 98)).toMatch(/Grandmaster/i)
    expect(resultCoaching(3.4, 90)).toMatch(/4\.0 t\/s/)
    expect(resultCoaching(2.3, 92)).toMatch(/3\.0 t\/s/)
    expect(resultCoaching(1.5, 70)).toMatch(/clean hits/i)
    expect(resultCoaching(1.5, 95)).toMatch(/2\.0\+ t\/s/)
  })
})
