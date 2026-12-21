import { describe, expect, it } from 'vitest'
import {
  LETTER_STATE_CUE,
  WG_COLORS,
  buildWordGuessSharePayload,
  contrast,
  invalidGuessMessage,
  keyAriaLabel,
  lossCoachingTip,
  nextGoalLine,
  summarizeGuessGrid,
  tileAriaLabel,
} from './garden'
import { scoreGuess, submitGuess, type GameState, type Guess } from './engine'

describe('Word Guess 정원 리마스터 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 타일·키보드 상태의 텍스트 대비가 ≥4.5:1 (AA)을 충족한다', () => {
    expect(contrast(WG_COLORS.correctInk, WG_COLORS.correctBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.presentInk, WG_COLORS.presentBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.absentInk, WG_COLORS.absentBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.tileTypingInk, WG_COLORS.tileTypingBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.keyDefaultInk, WG_COLORS.keyDefaultBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.keyActionInk, WG_COLORS.keyActionBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.keyEnterReadyInk, WG_COLORS.keyEnterReadyBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('모든 비텍스트 경계·면 대비가 ≥3.0:1을 충족하고 absent 키가 미사용 키와 즉각 구분된다', () => {
    // 보드 트레이 경계
    expect(contrast(WG_COLORS.trayBorder, WG_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.trayBorder, WG_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    // 빈 타일·입력 중 타일·커서 타일 경계 vs 트레이/타일 바탕
    expect(contrast(WG_COLORS.tileEmptyBorder, WG_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.tileEmptyBorder, WG_COLORS.tileEmptyBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.tileTypingBorder, WG_COLORS.tileTypingBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.tileCursorBorder, WG_COLORS.tileCursorBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.tileCursorBorder, WG_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    // 평가 상태 타일/키 vs 트레이/종이 바탕
    expect(contrast(WG_COLORS.correctBg, WG_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.correctBg, WG_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.presentBorder, WG_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.presentBorder, WG_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.presentBorder, WG_COLORS.presentBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.absentBg, WG_COLORS.trayBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.absentBg, WG_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    // absent 키 vs 미사용 크림 키 즉각 구분
    expect(contrast(WG_COLORS.absentBg, WG_COLORS.keyDefaultBg)).toBeGreaterThanOrEqual(4.5)
    // 기본/액션 키 테두리 vs 종이 바탕
    expect(contrast(WG_COLORS.keyDefaultBorder, WG_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.keyDefaultBorder, WG_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(WG_COLORS.keyActionBorder, WG_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
  })

  it('모드 토글·토스트·리셋 확인·오버레이 cozy 텍스트 대비가 ≥4.5:1을 충족한다', () => {
    expect(contrast(WG_COLORS.modeActiveInk, WG_COLORS.modeActiveBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.modeIdleInk, WG_COLORS.modeTrackBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.toastInk, WG_COLORS.toastBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.ink, WG_COLORS.confirmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.dangerInk, WG_COLORS.dangerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.ink, WG_COLORS.keepBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.overlayGoalInk, WG_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.overlayGoalInk, WG_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.answerChipInk, WG_COLORS.answerChipBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.inkSoft, WG_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WG_COLORS.inkSoft, WG_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('색각 비색상 심볼 및 ARIA 레이블', () => {
  it('3개 상태가 서로 다른 비색상 심볼 형태와 하단 범례 기호·문구를 가진다', () => {
    const shapes = new Set([
      LETTER_STATE_CUE.correct.shape,
      LETTER_STATE_CUE.present.shape,
      LETTER_STATE_CUE.absent.shape,
    ])
    expect(shapes.size).toBe(3)
    expect(LETTER_STATE_CUE.correct).toMatchObject({ symbol: '✓', legendLabel: 'Spot on' })
    expect(LETTER_STATE_CUE.present).toMatchObject({ symbol: '○', legendLabel: 'Wrong spot' })
    expect(LETTER_STATE_CUE.absent).toMatchObject({ symbol: '×', legendLabel: 'Not in word' })
  })

  it('tileAriaLabel이 모든 타일 상태에 대해 명확한 안내를 반환한다', () => {
    expect(tileAriaLabel('a', 'correct')).toBe('A, correct spot')
    expect(tileAriaLabel('r', 'present')).toBe('R, wrong spot')
    expect(tileAriaLabel('e', 'absent')).toBe('E, not in word')
    expect(tileAriaLabel('s', 'typing')).toBe('S, entered')
    expect(tileAriaLabel('', 'cursor')).toBe('Next letter')
    expect(tileAriaLabel('', 'empty')).toBe('Empty')
  })

  it('keyAriaLabel이 키보드 키의 상태에 따라 적절한 레이블을 반환한다', () => {
    expect(keyAriaLabel('q')).toBe('Q')
    expect(keyAriaLabel('a', 'correct')).toBe('A, correct spot')
    expect(keyAriaLabel('r', 'present')).toBe('R, wrong spot')
    expect(keyAriaLabel('z', 'absent')).toBe('Z, not in word')
  })
})

describe('invalidGuessMessage', () => {
  it('5글자 미만이면 Need 5 letters, 사전 미등록 5글자면 Not in word list, 유효하면 null', () => {
    expect(invalidGuessMessage('', false)).toBe('Need 5 letters')
    expect(invalidGuessMessage('abc', false)).toBe('Need 5 letters')
    expect(invalidGuessMessage('zzzzz', false)).toBe('Not in word list')
    expect(invalidGuessMessage('crane', true)).toBeNull()
  })
})

describe('summarizeGuessGrid', () => {
  it('제출된 추측 순서대로 2-pass 결과 행렬을 반환한다', () => {
    let s: GameState = { answer: 'pilot', guesses: [], status: 'playing' }
    s = submitGuess(s, 'spoon')
    s = submitGuess(s, 'pilot')
    expect(summarizeGuessGrid(s.guesses)).toEqual([
      ['absent', 'present', 'absent', 'correct', 'absent'],
      ['correct', 'correct', 'correct', 'correct', 'correct'],
    ])
  })
})

describe('nextGoalLine', () => {
  it('승/패·모드·시도 수별로 명확한 다음 목표/연속 기록 코칭을 제공한다', () => {
    expect(
      nextGoalLine({ won: true, guessesUsed: 2, mode: 'daily', dayStreak: 3, practiceStreak: 1 }),
    ).toContain('Day Streak 3')
    expect(
      nextGoalLine({ won: true, guessesUsed: 3, mode: 'practice', dayStreak: 0, practiceStreak: 2 }),
    ).toContain('2 guesses')
    expect(
      nextGoalLine({ won: true, guessesUsed: 5, mode: 'practice', dayStreak: 0, practiceStreak: 1 }),
    ).toContain('par (4')
    expect(
      nextGoalLine({ won: false, guessesUsed: 6, mode: 'daily', dayStreak: 0, practiceStreak: 0 }),
    ).toContain('Practice')
    expect(
      nextGoalLine({ won: false, guessesUsed: 6, mode: 'practice', dayStreak: 0, practiceStreak: 0 }),
    ).toContain('par (4)')
  })
})

function makeGuesses(answer: string, words: string[]): Guess[] {
  return words.map((word) => ({ word, result: scoreGuess(word, answer) }))
}

describe('lossCoachingTip (패배 맥락형 코칭)', () => {
  it('초반부터 다수 단서(≥3)를 찾았으면 모음·자음 오프너 대신 남은 자리·중복 글자 점검을 안내한다', () => {
    const guesses = makeGuesses('alert', ['plate', 'audio', 'mummy', 'fuzzy', 'civic', 'kayak'])
    const tip = lossCoachingTip(guesses, 'practice')
    expect(tip).not.toMatch(/opening with common vowels/i)
    expect(tip).toMatch(/remaining slots|repeated letters/i)

    const dailyTip = nextGoalLine({
      won: false,
      guessesUsed: 6,
      mode: 'daily',
      dayStreak: 0,
      practiceStreak: 0,
      guesses,
    })
    expect(dailyTip).toMatch(/remaining slots|repeated letters/i)
    expect(dailyTip).toContain('Practice')
  })

  it('초록 자리를 2칸 이상 잠갔지만 노랑 탐색이 부족하면 새 자음 탐색을 안내한다', () => {
    const guesses = makeGuesses('fight', ['light', 'might', 'night', 'sight', 'tight', 'right'])
    const tip = lossCoachingTip(guesses, 'practice')
    expect(tip).not.toMatch(/opening with common vowels/i)
    expect(tip).toMatch(/fresh consonants/i)

    const dailyTip = lossCoachingTip(guesses, 'daily')
    expect(dailyTip).toMatch(/fresh consonants/i)
    expect(dailyTip).toContain('Practice')
  })

  it('균형 잡힌 오프너였으나 적중이 낮으면 오프너 비판 대신 2수 신규 글자 탐색을 안내한다', () => {
    const guesses = makeGuesses('fuzzy', ['crane', 'pilot', 'ghost', 'brick', 'bland', 'scamp'])
    const tip = lossCoachingTip(guesses, 'practice')
    expect(tip).not.toMatch(/opening with common vowels/i)
    expect(tip).toMatch(/guess 2|fresh letters/i)
  })

  it('오프너 다양성이 낮고 적중도 낮을 때만 모음·자음 오프너를 권고한다', () => {
    const guesses = makeGuesses('plant', ['mummy', 'fuzzy', 'civic', 'kayak', 'bobby', 'vivid'])
    const tip = lossCoachingTip(guesses, 'practice')
    expect(tip).toMatch(/opening with common vowels and consonants/i)
    expect(tip).toContain('par (4)')
  })
})

describe('buildWordGuessSharePayload (승/패·X/6 공유 포맷)', () => {
  it('데일리 승리 시 N/6 포맷·등급·스트릭을 생성한다', () => {
    const p = buildWordGuessSharePayload({
      won: true,
      guessesUsed: 3,
      mode: 'daily',
      dateISO: '2026-12-22',
      streak: 4,
      url: 'https://example.com/word-guess',
    })
    expect(p.isDaily).toBe(true)
    expect(p.grade).toBe('S')
    expect(p.streak).toBe(4)
    expect(p.glyph?.caption).toBe('3/6 GUESSES')
    expect(p.textSnippet).toContain('solved in 3/6 guesses')
  })

  it('데일리 패배 시 X/6 포맷과 RANK D를 생성한다', () => {
    const p = buildWordGuessSharePayload({
      won: false,
      guessesUsed: 6,
      mode: 'daily',
      dateISO: '2026-12-22',
      streak: 0,
      url: 'https://example.com/word-guess',
    })
    expect(p.isDaily).toBe(true)
    expect(p.grade).toBe('D')
    expect(p.streak).toBeUndefined()
    expect(p.glyph?.caption).toBe('X/6')
    expect(p.textSnippet).toContain('X/6')
    expect(p.textSnippet).toContain('RANK D')
  })

  it('연습 모드 패배 시 PRACTICE 부제와 X/6 포맷을 생성한다', () => {
    const p = buildWordGuessSharePayload({
      won: false,
      guessesUsed: 6,
      mode: 'practice',
      dateISO: '2026-12-22',
      streak: 2,
      url: 'https://example.com/word-guess',
    })
    expect(p.isDaily).toBe(false)
    expect(p.subtitle).toBe('PRACTICE')
    expect(p.streak).toBeUndefined()
    expect(p.textSnippet).toContain('X/6')
    expect(p.textSnippet).not.toContain('#')
  })
})
