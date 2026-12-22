import { describe, expect, it } from 'vitest'
import {
  BLOCK_SIZE,
  REACTION_COLORS,
  SPEED_TIER_CUTOFFS,
  bestImprovementText,
  blockProgress,
  contrast,
  formatStatMs,
  nextTierHint,
  padAriaLabel,
  phaseBadge,
  recentAttemptSlots,
  resultDeltaText,
  speedTier,
  statusHintCopy,
} from './garden'

describe('Reaction Time 정원 종이 판 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 텍스트 대비가 ≥4.5:1 (AA)을 충족한다 (Wait/Early 서브텍스트·비활성 버튼·배지·오버레이 포함)', () => {
    // 정원 잉크 vs 크림 종이·카드·스트립·확인 바·보조 버튼·비활성 버튼
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.ink, REACTION_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkSoft, REACTION_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkSoft, REACTION_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.stripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkSoft, REACTION_COLORS.stripBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.slotBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkSoft, REACTION_COLORS.slotBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.confirmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.secondaryBtnBg)).toBeGreaterThanOrEqual(4.5)
    expect(
      contrast(REACTION_COLORS.newGameDisabledInk, REACTION_COLORS.newGameDisabledBg),
    ).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.slotBestInk, REACTION_COLORS.slotBestBg)).toBeGreaterThanOrEqual(4.5)

    // 5개 패드 상태 주/보조 텍스트 전부 ≥4.5:1 (waiting/early 서브텍스트 포함)
    expect(contrast(REACTION_COLORS.idleInk, REACTION_COLORS.idlePadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.idleSubInk, REACTION_COLORS.idlePadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.waitInk, REACTION_COLORS.waitPadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.waitSubInk, REACTION_COLORS.waitPadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.waitInk, REACTION_COLORS.waitPattern)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.readyInk, REACTION_COLORS.readyPadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.readySubInk, REACTION_COLORS.readyPadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.earlyInk, REACTION_COLORS.earlyPadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.earlySubInk, REACTION_COLORS.earlyPadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.earlyInk, REACTION_COLORS.earlyStripeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.resultInk, REACTION_COLORS.resultPadBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.resultSubInk, REACTION_COLORS.resultPadBg)).toBeGreaterThanOrEqual(4.5)

    // 상태 배지 & 속도 티어 배지 전부 ≥4.5:1
    expect(contrast(REACTION_COLORS.idleBadgeInk, REACTION_COLORS.idleBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.waitBadgeInk, REACTION_COLORS.waitBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.readyBadgeInk, REACTION_COLORS.readyBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.earlyBadgeInk, REACTION_COLORS.earlyBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.tierLightningInk, REACTION_COLORS.tierLightningBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.tierFastInk, REACTION_COLORS.tierFastBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.tierSteadyInk, REACTION_COLORS.tierSteadyBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.tierWarmupInk, REACTION_COLORS.tierWarmupBg)).toBeGreaterThanOrEqual(4.5)

    // GameOverlay cozy 목표 힌트 + Next/Run/Support 링크 + 카드 텍스트 대비 ≥4.5:1
    expect(contrast(REACTION_COLORS.overlayGoalInk, REACTION_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.overlayGoalInk, REACTION_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.ink, REACTION_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.ink, REACTION_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkDeep, REACTION_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkSoft, REACTION_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(REACTION_COLORS.inkSoft, REACTION_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
  })

  it('모든 핵심 비텍스트 UI(카드·헤더·패드 경계·이중 링·포커스 링·진행 핍·색각 휘도 도약)가 ≥3.0:1을 충족한다', () => {
    // 카드 외곽 테두리·헤더 테두리·비활성 점선 테두리·포커스 링 vs 크림 종이/카드
    expect(contrast(REACTION_COLORS.boardRim, REACTION_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.boardRim, REACTION_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.headerPillBorder, REACTION_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.headerPillBorder, REACTION_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(
      contrast(REACTION_COLORS.newGameDisabledBorder, REACTION_COLORS.newGameDisabledBg),
    ).toBeGreaterThanOrEqual(3.0)
    expect(
      contrast(REACTION_COLORS.newGameDisabledBorder, REACTION_COLORS.paperBg),
    ).toBeGreaterThanOrEqual(3.0)
    expect(
      contrast(REACTION_COLORS.newGameDisabledBorder, REACTION_COLORS.paperTop),
    ).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.stripBorder, REACTION_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.stripBorder, REACTION_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.focusRing, REACTION_COLORS.cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.focusRing, REACTION_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)

    // 스트립·진행 핍·최근 5회 슬롯 경계
    expect(contrast(REACTION_COLORS.stripBorder, REACTION_COLORS.cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.stripBorder, REACTION_COLORS.stripBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.pipEmptyBorder, REACTION_COLORS.stripBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.pipFilledBg, REACTION_COLORS.stripBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.slotBorder, REACTION_COLORS.stripBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.slotBorder, REACTION_COLORS.slotBg)).toBeGreaterThanOrEqual(3.0)

    // 5개 패드 상태 외곽 경계 (카드 배경 및 패드 자체 배경 대비 ≥3.0:1)
    expect(contrast(REACTION_COLORS.idlePadBorder, REACTION_COLORS.cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.idlePadBorder, REACTION_COLORS.idlePadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.idleAccent, REACTION_COLORS.idlePadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.waitPadBorder, REACTION_COLORS.cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.readyPadBorder, REACTION_COLORS.cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.readyInnerRing, REACTION_COLORS.readyPadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.earlyPadBorder, REACTION_COLORS.cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.earlyPadBorder, REACTION_COLORS.earlyPadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.resultPadBorder, REACTION_COLORS.cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.resultPadBorder, REACTION_COLORS.resultPadBg)).toBeGreaterThanOrEqual(3.0)

    // 색각이상 대응 핵심: waiting(어두운 크림슨) → ready(밝은 에메랄드) 및 early(황금 앰버) 순수 휘도 대비 ≥3.0:1
    expect(contrast(REACTION_COLORS.readyPadBg, REACTION_COLORS.waitPadBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(REACTION_COLORS.earlyPadBg, REACTION_COLORS.waitPadBg)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('Reaction Time 순수 헬퍼 (포맷·티어·델타·5회 블록·모바일 힌트)', () => {
  it('formatStatMs가 미시도 null을 em-dash로, 숫자를 공백 포함 ms 단위로 포맷한다', () => {
    expect(formatStatMs(null)).toBe('—')
    expect(formatStatMs(Number.NaN)).toBe('—')
    expect(formatStatMs(0)).toBe('0 ms')
    expect(formatStatMs(182)).toBe('182 ms')
    expect(formatStatMs(245.6)).toBe('246 ms')
  })

  it('speedTier·nextTierHint·bestImprovementText가 단일 컷오프 기준으로 정확히 계산한다', () => {
    expect(SPEED_TIER_CUTOFFS).toEqual({ lightning: 150, fast: 200, steady: 250 })
    expect(speedTier(140).id).toBe('lightning')
    expect(speedTier(150).id).toBe('fast')
    expect(speedTier(199).id).toBe('fast')
    expect(speedTier(200).id).toBe('steady')
    expect(speedTier(250).id).toBe('steady')
    expect(speedTier(251).id).toBe('warmup')

    expect(nextTierHint(140)).toBe('Top tier reached')
    expect(nextTierHint(150)).toBe('Next: LIGHTNING < 150 ms')
    expect(nextTierHint(199)).toBe('Next: LIGHTNING < 150 ms')
    expect(nextTierHint(200)).toBe('Next: FAST < 200 ms')
    expect(nextTierHint(250)).toBe('Next: FAST < 200 ms')
    expect(nextTierHint(280)).toBe('Next: STEADY ≤ 250 ms')

    expect(bestImprovementText(180, null)).toBe('First record')
    expect(bestImprovementText(180, 0)).toBe('First record')
    expect(bestImprovementText(180, 196)).toBe('-16 ms vs prev best')
  })

  it('resultDeltaText가 신기록·직전 대비 향상/저하·최고 대비 차이를 요약한다', () => {
    expect(
      resultDeltaText({ lastMs: 180, prevMs: null, bestMs: 180, isNewBest: true, avgMs: 180 }),
    ).toBe('New personal best!')
    expect(
      resultDeltaText({ lastMs: 160, prevMs: 190, bestMs: 160, isNewBest: true, avgMs: 175 }),
    ).toBe('New best! 30 ms faster than last')
    expect(
      resultDeltaText({ lastMs: 210, prevMs: 240, bestMs: 160, isNewBest: false, avgMs: 203 }),
    ).toBe('30 ms faster than last')
    expect(
      resultDeltaText({ lastMs: 240, prevMs: 200, bestMs: 160, isNewBest: false, avgMs: 210 }),
    ).toBe('+40 ms vs last · Best 160 ms')
    expect(
      resultDeltaText({ lastMs: 220, prevMs: null, bestMs: 150, isNewBest: false, avgMs: 220 }),
    ).toBe('+70 ms from best (150 ms)')
  })

  it('blockProgress와 recentAttemptSlots가 항상 5회 블록 구조를 유지한다', () => {
    expect(BLOCK_SIZE).toBe(5)
    expect(blockProgress(0)).toBe(0)
    expect(blockProgress(1)).toBe(1)
    expect(blockProgress(5)).toBe(5)
    expect(blockProgress(6)).toBe(1)
    expect(blockProgress(10)).toBe(5)

    const empty = recentAttemptSlots([])
    expect(empty).toHaveLength(5)
    expect(empty.every((s) => s.ms === null && !s.isFastest)).toBe(true)

    const six = recentAttemptSlots([300, 260, 210, 190, 240, 190])
    expect(six.map((s) => s.ms)).toEqual([260, 210, 190, 240, 190])
    expect(six.filter((s) => s.isFastest)).toHaveLength(1)
    expect(six[2].isFastest).toBe(true)
  })

  it('statusHintCopy가 모바일(Tap)·데스크톱(Click) 카피를 정확히 분리하고 phaseBadge result는 RESULT로 고정된다', () => {
    for (const phase of ['idle', 'waiting', 'ready', 'early', 'result'] as const) {
      const h = statusHintCopy(phase, false, false)
      expect(h.touch).not.toMatch(/click|space|enter/i)
      expect(h.touch.length).toBeLessThanOrEqual(34)
      expect(h.desktop).not.toMatch(/\btap\b/i)
      expect(h.desktop).toMatch(/click/i)
    }
    const nb = statusHintCopy('result', true, false)
    expect(nb.touch).toMatch(/New best/i)
    expect(nb.touch).not.toMatch(/click|space/i)
    expect(nb.desktop).not.toMatch(/\btap\b/i)
    expect(nb.desktop).toMatch(/Click Play again/i)

    const paused = statusHintCopy('idle', false, true)
    expect(paused.touch).toMatch(/paused/i)
    expect(paused.touch).not.toMatch(/click|space/i)
    expect(paused.desktop).not.toMatch(/\btap\b/i)
    expect(paused.desktop).toMatch(/click to start/i)

    expect(phaseBadge('waiting').label).toBe('WAIT')
    expect(phaseBadge('ready').label).toBe('GO!')
    expect(phaseBadge('early').label).toBe('TOO SOON')
    expect(phaseBadge('result').label).toBe('RESULT')
    expect(phaseBadge('idle').label).toBe('READY')
    expect(padAriaLabel('ready')).toBe('Green — tap now')
  })
})
