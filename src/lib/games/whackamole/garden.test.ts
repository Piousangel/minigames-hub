import { describe, expect, it } from 'vitest'
import {
  BONK_FEEDBACK_MS,
  MISS_FEEDBACK_MS,
  WAM_COLORS,
  comboPitch,
  contrast,
  holeAriaLabel,
  keyToHole,
  paceStage,
  phaseBadge,
  resultCoaching,
  statusHintCopy,
} from './garden'

describe('Whack-a-Mole 정원 종이 판 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 텍스트 대비가 ≥4.5:1 (AA)을 충족한다 (비활성 Submit·헤더·배지·키캡 포함)', () => {
    // 정원 잉크 vs 크림 종이·HUD 띠·확인 바·보조 버튼
    expect(contrast(WAM_COLORS.inkDeep, WAM_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkDeep, WAM_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.ink, WAM_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkSoft, WAM_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkSoft, WAM_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkDeep, WAM_COLORS.hudStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkSoft, WAM_COLORS.hudStripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkDeep, WAM_COLORS.confirmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.ink, WAM_COLORS.secondaryBtnBg)).toBeGreaterThanOrEqual(4.5)

    // 시작 CTA·타격/미스 배지·상태/러시/콤보 칩·키캡
    expect(contrast(WAM_COLORS.startBtnInk, WAM_COLORS.startBtnBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.hitBadgeInk, WAM_COLORS.hitBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.missBadgeInk, WAM_COLORS.missBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.keycapInk, WAM_COLORS.keycapBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.badgeReadyInk, WAM_COLORS.badgeReadyBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.badgePlayInk, WAM_COLORS.badgePlayBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.badgeFastInk, WAM_COLORS.badgeFastBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.badgeRushInk, WAM_COLORS.badgeRushBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.badgeComboInk, WAM_COLORS.badgeComboBg)).toBeGreaterThanOrEqual(4.5)

    // GameOverlay cozy 목표 힌트 + 비활성 Submit/Restart 버튼 대비 ≥4.5:1
    expect(contrast(WAM_COLORS.overlayGoalInk, WAM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.overlayGoalInk, WAM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkDeep, WAM_COLORS.submitDisabledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkSoft, WAM_COLORS.submitDisabledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WAM_COLORS.inkSoft, WAM_COLORS.newGameDisabledBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('모든 비텍스트 핵심 UI(화단 테두리·구멍·흙더미·두더지·타이머·헤더 테두리) 대비가 ≥3.0:1을 충족한다', () => {
    // 화단 외곽 림·러시 림·헤더 스탯/버튼·비활성 점선 Restart 테두리 vs 크림 종이
    expect(contrast(WAM_COLORS.boardRim, WAM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.boardRim, WAM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.boardRushRim, WAM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.boardRushRim, WAM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.headerPillBorder, WAM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.headerPillBorder, WAM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.newGameDisabledBorder, WAM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.newGameDisabledBorder, WAM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.newGameDisabledBorder, WAM_COLORS.newGameDisabledBg)).toBeGreaterThanOrEqual(3.0)

    // HUD 띠 경계 & 타이머 트랙/채움
    expect(contrast(WAM_COLORS.hudStripBorder, WAM_COLORS.meadowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.hudStripBorder, WAM_COLORS.hudStripBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.timerTrack, WAM_COLORS.hudStripBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.timerSteady, WAM_COLORS.timerTrack)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.timerFast, WAM_COLORS.timerTrack)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.timerRush, WAM_COLORS.timerTrack)).toBeGreaterThanOrEqual(3.0)

    // 3×3 구멍·흙더미 앞턱·포커스 링·키캡 테두리 vs 잔디/굴
    expect(contrast(WAM_COLORS.burrowBg, WAM_COLORS.meadowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.burrowRim, WAM_COLORS.meadowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.burrowFocusRing, WAM_COLORS.meadowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.moundLip, WAM_COLORS.burrowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.keycapBorder, WAM_COLORS.keycapBg)).toBeGreaterThanOrEqual(3.0)

    // 커스텀 SVG 두더지 본체/주둥이/별/링/먼지 vs 어두운 굴
    expect(contrast(WAM_COLORS.moleFur, WAM_COLORS.burrowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.moleSnout, WAM_COLORS.burrowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.moleSnout, WAM_COLORS.moleFur)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.moleStar, WAM_COLORS.burrowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.moleImpactRing, WAM_COLORS.burrowBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.dustPuff, WAM_COLORS.burrowBg)).toBeGreaterThanOrEqual(3.0)

    // 오버레이 입력/버튼 경계 vs cozy 패널
    expect(contrast(WAM_COLORS.ink, WAM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WAM_COLORS.ink, WAM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
  })
})

describe('키보드 매핑·가속 페이즈·콤보 피치·힌트·코칭', () => {
  it('숫자 1~9 및 Numpad1~Numpad9를 구멍 0~8로 정확히 매핑한다', () => {
    for (let i = 1; i <= 9; i++) {
      expect(keyToHole(String(i))).toBe(i - 1)
      expect(keyToHole('Unidentified', `Numpad${i}`)).toBe(i - 1)
    }
    expect(keyToHole('0')).toBeNull()
    expect(keyToHole('a')).toBeNull()
    expect(keyToHole(' ', 'Space')).toBeNull()
    expect(keyToHole('0', 'Numpad0')).toBeNull()
  })

  it('남은 시간에 따라 steady → fast → rush 페이즈와 배지를 전환한다', () => {
    expect(paceStage(30_000)).toBe('steady')
    expect(paceStage(18_001)).toBe('steady')
    expect(paceStage(18_000)).toBe('fast')
    expect(paceStage(10_001)).toBe('fast')
    expect(paceStage(10_000)).toBe('rush')
    expect(paceStage(1_000)).toBe('rush')

    expect(phaseBadge('idle', 30_000).label).toBe('30s ROUND')
    expect(phaseBadge('running', 25_000).label).toBe('BONK!')
    expect(phaseBadge('running', 15_000).label).toBe('FASTER')
    expect(phaseBadge('running', 8_000).label).toBe('RUSH!')
    expect(phaseBadge('paused', 12_000).label).toBe('PAUSED')
    expect(phaseBadge('over', 0).label).toBe('FINISHED')
  })

  it('콤보 피치가 단조 증가하고 상한으로 제한된다', () => {
    expect(comboPitch(1)).toBe(1)
    expect(comboPitch(5)).toBeGreaterThan(comboPitch(1))
    expect(comboPitch(13)).toBe(comboPitch(50))
    expect(BONK_FEEDBACK_MS).toBeGreaterThan(0)
    expect(MISS_FEEDBACK_MS).toBeGreaterThan(0)
  })

  it('하단 힌트가 모바일(Tap)과 데스크톱(Click/키보드) 카피를 정합 분기하고 over에 stale press Start가 없다', () => {
    for (const phase of ['idle', 'running', 'paused', 'over'] as const) {
      const h = statusHintCopy(phase)
      expect(h.touch).not.toMatch(/1[-–]9|Space|keys?|\bclick\b/i)
      expect(h.touch.length).toBeLessThanOrEqual(42)
      expect(h.desktop).not.toMatch(/\btap\b/i)
      expect(h.desktop).toMatch(/\bclick\b/i)
      expect(h.desktop.length).toBeLessThanOrEqual(45)
    }
    expect(statusHintCopy('running').desktop).toMatch(/Click or press 1–9/)
    expect(statusHintCopy('over').touch).not.toMatch(/press Start/i)
    expect(statusHintCopy('over').desktop).not.toMatch(/press Start/i)
    expect(holeAriaLabel(true)).toBe('Mole up — whack it')
    expect(holeAriaLabel(false)).toBe('Empty hole')
  })

  it('종료 코칭 문구가 신기록·점수 구간(<10, 10~19, 20+, 30+, 40+)·정확도·최고점 근접별로 분화된다', () => {
    const newBest12 = resultCoaching(12, 12, 0.92, true)
    const low7 = resultCoaching(7, 15, 0.9, false)
    const mid14 = resultCoaching(14, 25, 0.9, false)
    const newBest7 = resultCoaching(7, 7, 0.88, true)

    // New best(12)와 저점수(7)가 서로 다른 코칭을 반환해야 한다
    expect(newBest12).not.toBe(low7)
    expect(newBest12).toMatch(/New record.*20\+/)
    expect(newBest7).toMatch(/First record.*10\+/)
    expect(low7).toMatch(/rhythm.*10\+/)
    expect(mid14).toMatch(/Solid pace.*20\+/)

    // 20+/30+/40+ (일반 & 신기록)
    expect(resultCoaching(42, 42, 0.95, false)).toMatch(/Master/i)
    expect(resultCoaching(42, 42, 0.95, true)).toMatch(/New meadow record/i)
    expect(resultCoaching(32, 32, 0.9, false)).toMatch(/40\+/)
    expect(resultCoaching(32, 32, 0.9, true)).toMatch(/New best.*40\+/)
    expect(resultCoaching(24, 30, 0.85, false)).toMatch(/30\+/)
    expect(resultCoaching(24, 24, 0.85, true)).toMatch(/New best.*30\+/)

    // 0점·저정확도·최고점 근접
    expect(resultCoaching(0, 0, null, false)).toMatch(/popping moles/i)
    expect(resultCoaching(10, 20, 0.5, false)).toMatch(/1s/)
    expect(resultCoaching(16, 18, 0.9, false)).toMatch(/2 away/)
  })
})
