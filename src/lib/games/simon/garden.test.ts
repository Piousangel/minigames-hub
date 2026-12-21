import { describe, expect, it } from 'vitest'
import {
  PAD_FREQS,
  PLAYER_TAP_LIGHT_MS,
  PLAYER_TAP_TONE_SEC,
  SIMON_COLORS,
  SIMON_PADS,
  TONE_STOP_TAIL_SEC,
  contrast,
  formatMistakeSummary,
  gapMs,
  hubStatus,
  keyToPad,
  lightMs,
  mistakeSummaryParts,
  padAriaLabel,
  statusHint,
  statusHintParts,
  toneDurationSec,
} from './garden'

describe('Color Sequence 정원 리마스터 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 텍스트 대비가 ≥4.5:1 (AA)을 충족한다 (비활성 Submit·목표 힌트·4패드 포함)', () => {
    // 중앙 허브·안내·확인 바·보조 버튼·시작 버튼·오답 칩
    expect(contrast(SIMON_COLORS.inkDeep, SIMON_COLORS.hubBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.ink, SIMON_COLORS.hubBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.inkSoft, SIMON_COLORS.hubBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.inkSoft, SIMON_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.inkSoft, SIMON_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.hubBadgeWatchInk, SIMON_COLORS.hubBadgeWatchBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.hubBadgeGoInk, SIMON_COLORS.hubBadgeGoBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.hubBadgeNiceInk, SIMON_COLORS.hubBadgeNiceBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.hubBadgeOverInk, SIMON_COLORS.hubBadgeOverBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.startBtnInk, SIMON_COLORS.startBtnBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.mistakeInk, SIMON_COLORS.mistakeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.inkDeep, SIMON_COLORS.confirmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.ink, SIMON_COLORS.secondaryBtnBg)).toBeGreaterThanOrEqual(4.5)
    // GameOverlay cozy 목표 힌트 + 비활성 Submit/New Game 버튼 + 라운드 요약 대비 ≥4.5:1
    expect(contrast(SIMON_COLORS.overlayGoalInk, SIMON_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.overlayGoalInk, SIMON_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.inkDeep, SIMON_COLORS.submitDisabledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.inkSoft, SIMON_COLORS.submitDisabledBg)).toBeGreaterThanOrEqual(4.5)
    // Round 0 비활성 New Game 버튼: 기존 6.25:1 이상(실측 7.25:1) 유지 + 종이 바탕과 시각 분리
    expect(contrast(SIMON_COLORS.inkSoft, SIMON_COLORS.newGameDisabledBg)).toBeGreaterThanOrEqual(6.25)
    expect(contrast(SIMON_COLORS.inkSoft, SIMON_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.inkSoft, SIMON_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)

    // 4패드 비점등/점등 전 상태 위 기호·키 힌트 텍스트 ≥4.5:1
    for (const p of SIMON_PADS) {
      expect(contrast(p.baseInk, p.base), `${p.label} baseInk`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(p.litInk, p.lit), `${p.label} litInk`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('모든 비텍스트 경계·면·4패드 비점등/점등 대비가 ≥3.0:1을 충족한다', () => {
    // 원형 보드·외곽 림·중앙 허브·헤더 스탯 테두리
    expect(contrast(SIMON_COLORS.boardWell, SIMON_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.boardWell, SIMON_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.boardRim, SIMON_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.boardRim, SIMON_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.boardActiveRim, SIMON_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.boardActiveRim, SIMON_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.hubBg, SIMON_COLORS.boardWell)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.hubBorder, SIMON_COLORS.hubBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.headerPillBorder, SIMON_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.headerPillBorder, SIMON_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.newGameDisabledBorder, SIMON_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.newGameDisabledBorder, SIMON_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.newGameDisabledBorder, SIMON_COLORS.newGameDisabledBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.mistakeBorder, SIMON_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.mistakeBorder, SIMON_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
    // 진행 도트: 활성(중립 에스프레소)은 hubBg 대비 ≥4.5:1(실측 13.8:1) + 미완료 대비 ≥3.0:1 + 4패드 색과 완전 분리
    expect(contrast(SIMON_COLORS.progressDotDone, SIMON_COLORS.hubBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(SIMON_COLORS.progressDotDone, SIMON_COLORS.progressDotPending)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(SIMON_COLORS.progressDotPending, SIMON_COLORS.hubBg)).toBeGreaterThanOrEqual(3.0)
    const padColorSet = new Set(SIMON_PADS.flatMap((p) => [p.base, p.lit, p.glow]))
    expect(padColorSet.has(SIMON_COLORS.progressDotDone)).toBe(false)
    expect(padColorSet.has(SIMON_COLORS.progressDotPending)).toBe(false)

    // 4패드: 비점등 vs 보드 홈 ≥3.0, 점등 vs 보드 홈 ≥3.0, 점등 vs 비점등 ≥3.0
    for (const p of SIMON_PADS) {
      expect(contrast(p.base, SIMON_COLORS.boardWell), `${p.label} base/well`).toBeGreaterThanOrEqual(3.0)
      expect(contrast(p.lit, SIMON_COLORS.boardWell), `${p.label} lit/well`).toBeGreaterThanOrEqual(3.0)
      expect(contrast(p.lit, p.base), `${p.label} lit/base`).toBeGreaterThanOrEqual(3.0)
    }
  })
})

describe('오디오 톤 길이 동기화 (Round 1~30+)', () => {
  it('모든 라운드에서 (toneDurationSec + stop tail) <= lightMs(round) 이며 음간 무음이 유지된다', () => {
    expect(PAD_FREQS).toEqual([415.3, 310.0, 252.0, 209.0])
    expect(lightMs(0)).toBe(560)
    expect(gapMs(0)).toBe(260)
    expect(lightMs(11)).toBe(240)
    expect(gapMs(10)).toBe(120)

    for (let r = 0; r <= 30; r++) {
      const totalToneMs = (toneDurationSec(r) + TONE_STOP_TAIL_SEC) * 1000
      expect(totalToneMs, `round=${r}`).toBeLessThanOrEqual(lightMs(r))
      // 연속 음 사이 무음 간격이 항상 gapMs(r) 이상(최소 120ms) 유지된다
      const stepMs = lightMs(r) + gapMs(r)
      expect(stepMs - totalToneMs, `silent gap round=${r}`).toBeGreaterThanOrEqual(gapMs(r))
    }

    expect((PLAYER_TAP_TONE_SEC + TONE_STOP_TAIL_SEC) * 1000).toBeLessThanOrEqual(PLAYER_TAP_LIGHT_MS)
  })
})

describe('색각 이중 부호화·키 매핑·허브 상태·힌트 동기화', () => {
  it('4패드가 고유한 모티프·기하 심볼·키 힌트(1~4)를 가진다', () => {
    expect(SIMON_PADS).toHaveLength(4)
    expect(new Set(SIMON_PADS.map((p) => p.motif)).size).toBe(4)
    expect(new Set(SIMON_PADS.map((p) => p.shapeSymbol)).size).toBe(4)
    expect(SIMON_PADS.map((p) => p.keyHint)).toEqual(['1', '2', '3', '4'])
    expect(padAriaLabel(SIMON_PADS[0])).toBe('green pad (leaf, key 1)')
  })

  it('전역 키보드 매핑이 숫자 1~4, 방향키, QWAS를 정확히 패드 0~3으로 변환한다', () => {
    expect(keyToPad('1')).toBe(0)
    expect(keyToPad('2')).toBe(1)
    expect(keyToPad('3')).toBe(2)
    expect(keyToPad('4')).toBe(3)
    expect(keyToPad('ArrowUp')).toBe(0)
    expect(keyToPad('ArrowRight')).toBe(1)
    expect(keyToPad('ArrowLeft')).toBe(2)
    expect(keyToPad('ArrowDown')).toBe(3)
    expect(keyToPad('q')).toBe(0)
    expect(keyToPad('S')).toBe(3)
    expect(keyToPad('5')).toBeNull()
    expect(keyToPad('Enter')).toBeNull()
  })

  it('중앙 허브가 정적 문구 대신 페이즈별 실시간 상태와 k/N 진행도를 반환한다', () => {
    expect(hubStatus({ phase: 'idle', round: 0, step: 0, total: 0, showingStep: 0, mistake: null }).badge).toBe('READY')
    expect(hubStatus({ phase: 'showing', round: 3, step: 0, total: 3, showingStep: 2, mistake: null })).toMatchObject({
      badge: 'WATCH',
      main: '2/3',
      sub: 'Round 3',
    })
    expect(hubStatus({ phase: 'input', round: 3, step: 1, total: 3, showingStep: 3, mistake: null })).toMatchObject({
      badge: 'GO!',
      main: '1/3',
      sub: 'Round 3',
    })
    expect(hubStatus({ phase: 'roundwait', round: 3, step: 3, total: 3, showingStep: 3, mistake: null }).badge).toBe('NICE!')
    const over = hubStatus({
      phase: 'over',
      round: 4,
      step: 1,
      total: 4,
      showingStep: 4,
      mistake: { step: 2, total: 4, pressed: 1, expected: 3 },
    })
    expect(over).toMatchObject({ badge: 'OVER', main: '2/4', sub: 'Exp ◆' })
  })

  it('오답 요약과 하단 힌트가 전 상태에서 동기화되며 모바일 키보드 혼입·stale Press Start·UK colour 표기가 없다', () => {
    const mistake = { step: 2, total: 5, pressed: 1 as const, expected: 3 as const }
    expect(mistakeSummaryParts(mistake)).toEqual({
      step: 'Step 2/5:',
      pressed: 'pressed ● Red,',
      expected: 'expected ◆ Blue',
    })
    expect(formatMistakeSummary(mistake)).toBe('Step 2/5: pressed ● Red, expected ◆ Blue')

    const inputs = [
      { phase: 'idle' as const, round: 0, step: 0, total: 0, mistake: null, peekBoard: false, resultReady: false },
      { phase: 'showing' as const, round: 2, step: 0, total: 2, mistake: null, peekBoard: false, resultReady: false },
      { phase: 'input' as const, round: 2, step: 1, total: 2, mistake: null, peekBoard: false, resultReady: false },
      { phase: 'roundwait' as const, round: 2, step: 2, total: 2, mistake: null, peekBoard: false, resultReady: false },
      { phase: 'over' as const, round: 2, step: 1, total: 2, mistake, peekBoard: false, resultReady: false },
      { phase: 'over' as const, round: 2, step: 1, total: 2, mistake, peekBoard: true, resultReady: true },
      { phase: 'over' as const, round: 2, step: 1, total: 2, mistake, peekBoard: false, resultReady: true },
    ]
    const partsList = inputs.map((inp) => statusHintParts(inp))
    const hints = inputs.map((inp) => statusHint(inp))

    // 모바일 기본 문구(base)에는 Space / 1-4 / press 등 키보드 문구가 절대 섞이지 않는다
    for (const p of partsList) {
      expect(p.base).not.toMatch(/Space|1[–-]4|\bpress\b/i)
      expect(p.base.length).toBeLessThanOrEqual(36)
    }
    // 데스크톱 전용 키보드 힌트는 idle·input·over(결과)에만 존재한다
    expect(partsList[0].desktopSuffix).toContain('Space')
    expect(partsList[2].desktopSuffix).toContain('1–4')
    expect(partsList[6].desktopSuffix).toContain('Space')
    expect(partsList[1].desktopSuffix).toBeUndefined()
    expect(partsList[3].desktopSuffix).toBeUndefined()

    // roundwait & over must never contain stale "Press Start"
    for (const h of hints.slice(3)) {
      expect(h).not.toMatch(/Press Start/i)
    }
    // Consistent US spelling ("color", never "colour")
    for (const h of hints) {
      expect(h).not.toMatch(/colour/i)
    }
    expect(hints[5]).toMatch(/Show result/i)
  })
})
