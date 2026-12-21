import { describe, expect, it } from 'vitest'
import { MAX_MISSES, WORDS } from './engine'
import {
  HEAD_CIRCUMFERENCE,
  HEAD_RADIUS,
  HEAD_STROKE_LEN,
  HM_COLORS,
  KEYBOARD_ROWS,
  KEY_STATE_CUE,
  buildHangmanSharePayload,
  contrast,
  figureMood,
  keyAriaLabel,
  nextGoalLine,
  statusHint,
  wordSlotSizing,
  wrongLetters,
} from './garden'

describe('Hangman 정원 리마스터 팔레트 대비 (WCAG 2.1)', () => {
  it('모든 텍스트 대비가 ≥4.5:1 (AA)을 충족한다', () => {
    // 키보드 3상태 텍스트
    expect(contrast(HM_COLORS.keyDefaultInk, HM_COLORS.keyDefaultBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.keyHitInk, HM_COLORS.keyHitBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.keyMissInk, HM_COLORS.keyMissBg)).toBeGreaterThanOrEqual(4.5)
    // 단어 슬롯 텍스트
    expect(contrast(HM_COLORS.slotHitInk, HM_COLORS.slotHitBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.slotMissInk, HM_COLORS.slotMissBg)).toBeGreaterThanOrEqual(4.5)
    // 카테고리·위기·오답 트레이·확인 바·오버레이 텍스트
    expect(contrast(HM_COLORS.categoryInk, HM_COLORS.categoryBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.dangerInk, HM_COLORS.dangerBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.dangerInk, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.dangerSolidInk, HM_COLORS.dangerSolidBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.missChipInk, HM_COLORS.missChipBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.ink, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.inkSoft, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.inkSoft, HM_COLORS.paperBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.inkSoft, HM_COLORS.paperTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.ink, HM_COLORS.confirmBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.ink, HM_COLORS.keepBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.answerChipInk, HM_COLORS.answerChipBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.overlayGoalInk, HM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.overlayGoalInk, HM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    // 결과 모달 승(포레스트 그린) · 패(웜 테라코타) 감정 분화 텍스트 대비
    expect(contrast(HM_COLORS.winBadgeInk, HM_COLORS.winBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.winTitleInk, HM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.winTitleInk, HM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.winSurfaceInk, HM_COLORS.winSurfaceBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.loseBadgeInk, HM_COLORS.loseBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.loseTitleInk, HM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.loseTitleInk, HM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HM_COLORS.loseSurfaceInk, HM_COLORS.loseSurfaceBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('모든 비텍스트 경계·면·일러스트 스트로크 대비가 ≥3.0:1을 충족하고 오답 키가 미사용 키와 뚜렷이 구분된다', () => {
    // 보드 외곽선 및 일러스트 프레임
    expect(contrast(HM_COLORS.boardBorder, HM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.boardBorder, HM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.boardBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.sceneBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.sceneBorder, HM_COLORS.sceneBg)).toBeGreaterThanOrEqual(3.0)
    // 교수대·행맨 SVG 스트로크 vs 배경
    expect(contrast(HM_COLORS.gallowsWood, HM_COLORS.sceneBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.gallowsWood, HM_COLORS.sceneSky)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.gallowsRope, HM_COLORS.sceneBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.figureNormal, HM_COLORS.sceneBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.figureNormal, HM_COLORS.sceneSky)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.figureDanger, HM_COLORS.sceneBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.figureWin, HM_COLORS.sceneBg)).toBeGreaterThanOrEqual(3.0)
    // 6칸 목숨 핍 경계/면
    expect(contrast(HM_COLORS.pipSafeBg, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.pipWarnBg, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.pipLostBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.pipLostInk, HM_COLORS.pipLostBg)).toBeGreaterThanOrEqual(3.0)
    // 단어 슬롯 밑줄/경계
    expect(contrast(HM_COLORS.slotEmptyBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.slotEmptyBorder, HM_COLORS.slotEmptyBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.slotHitBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.slotMissBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    // 키보드 기본/정답/오답 키 vs 종이 바탕 + 오답 vs 미사용 키 뚜렷한 명도 대비
    expect(contrast(HM_COLORS.keyDefaultBorder, HM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.keyDefaultBorder, HM_COLORS.paperTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.keyHitBg, HM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.keyMissBg, HM_COLORS.paperBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.keyMissBg, HM_COLORS.keyDefaultBg)).toBeGreaterThanOrEqual(4.5)
    // 오답 트레이·카테고리 칩·승/패 감정 경계
    expect(contrast(HM_COLORS.missTrayBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.missChipBorder, HM_COLORS.missTrayBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.categoryBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.dangerBorder, HM_COLORS.boardBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.winSurfaceBorder, HM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.winSurfaceBorder, HM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.winSurfaceBorder, HM_COLORS.winSurfaceBg)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.loseSurfaceBorder, HM_COLORS.cozyPanelTop)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.loseSurfaceBorder, HM_COLORS.cozyPanelBottom)).toBeGreaterThanOrEqual(3.0)
    expect(contrast(HM_COLORS.loseSurfaceBorder, HM_COLORS.loseSurfaceBg)).toBeGreaterThanOrEqual(3.0)
  })
})

describe('행맨 머리 원주 및 키보드 구조', () => {
  it('머리 스트로크 길이가 실제 원주(2πr ≈ 113.1px) 이상이라 반원 파손이 발생하지 않는다', () => {
    expect(HEAD_CIRCUMFERENCE).toBeCloseTo(2 * Math.PI * HEAD_RADIUS, 4)
    expect(HEAD_STROKE_LEN).toBeGreaterThanOrEqual(HEAD_CIRCUMFERENCE)
    expect(HEAD_STROKE_LEN).toBeGreaterThanOrEqual(113.1)
  })

  it('키보드가 정확히 26개 a-z 글자를 중복 없이 4행 대칭(7-7-7-5)으로 포함한다', () => {
    expect(KEYBOARD_ROWS.map((r) => r.length)).toEqual([7, 7, 7, 5])
    const all = KEYBOARD_ROWS.join('').split('')
    expect(all).toHaveLength(26)
    expect(new Set(all).size).toBe(26)
    expect([...all].sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz')
  })
})

describe('단어 슬롯 동적 폭 및 색각/상태 헬퍼', () => {
  it('사전 최대 길이(9글자)와 확장 길이(12글자)가 360px 1줄 수용 및 데스크톱 넉넉한 폭을 확보한다', () => {
    const maxDictLen = Math.max(...WORDS.map((w) => w.word.length))
    expect(maxDictLen).toBe(9)
    for (const len of [4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const m = wordSlotSizing(len)
      expect(m.gapPx).toBeGreaterThanOrEqual(3)
      // 360px에서 flex-1이 22px 이상 슬롯 폭을 확보할 수 있어야 한다
      const minWidthPerSlot360 = (304 - (len - 1) * m.gapPx) / len
      expect(minWidthPerSlot360, `len=${len}`).toBeGreaterThanOrEqual(22)
    }
    // 데스크톱(md+ 내부 폭 452px)에서 9글자(CHOCOLATE)가 44px 정사각 타일 폭을 활용하고 12글자도 ≥34px 확보
    const desktopInner = 452
    const s9 = wordSlotSizing(9)
    const width9Desktop = Math.min(s9.maxWidthPx, (desktopInner - 8 * s9.gapPx) / 9)
    expect(width9Desktop).toBeGreaterThanOrEqual(44)
    const s12 = wordSlotSizing(12)
    const width12Desktop = Math.min(s12.maxWidthPx, (desktopInner - 11 * s12.gapPx) / 12)
    expect(width12Desktop).toBeGreaterThanOrEqual(34)
  })

  it('색각 비색상 심볼 및 ARIA 레이블이 상태를 명확히 전달한다', () => {
    expect(KEY_STATE_CUE.hit.symbol).toBe('✓')
    expect(KEY_STATE_CUE.miss.symbol).toBe('×')
    expect(keyAriaLabel('e', 'unused')).toBe('Guess E')
    expect(keyAriaLabel('e', 'hit')).toBe('Guess E, in word')
    expect(keyAriaLabel('z', 'miss')).toBe('Guess Z, not in word')
  })

  it('wrongLetters가 오답 글자만 추측 순서대로 대문자 반환한다', () => {
    expect(wrongLetters({ word: 'rainbow', guessed: ['e', 'a', 'z', 'r', 'q'] })).toEqual([
      'E',
      'Z',
      'Q',
    ])
  })

  it('figureMood가 단계별 표정·위기·승리/패배 연출을 정확히 매핑한다', () => {
    expect(figureMood(0, 'playing')).toBe('idle')
    expect(figureMood(1, 'playing')).toBe('calm')
    expect(figureMood(2, 'playing')).toBe('calm')
    expect(figureMood(3, 'playing')).toBe('worried')
    expect(figureMood(4, 'playing')).toBe('worried')
    expect(figureMood(5, 'playing')).toBe('danger')
    expect(figureMood(6, 'lost')).toBe('lost')
    expect(figureMood(2, 'won')).toBe('won')
    expect(figureMood(0, 'won')).toBe('won')
  })

  it('statusHint가 진행·위기·감상 여운·복기 상태를 실시간 반영한다', () => {
    expect(statusHint({ status: 'playing', remaining: 6, resultReady: false, peekBoard: false })).toMatch(/A–Z/)
    expect(statusHint({ status: 'playing', remaining: 2, resultReady: false, peekBoard: false })).toMatch(/2 guesses left/)
    expect(statusHint({ status: 'playing', remaining: 1, resultReady: false, peekBoard: false })).toMatch(/Final guess/)
    expect(statusHint({ status: 'won', remaining: 4, resultReady: false, peekBoard: false })).toMatch(/solved/i)
    expect(statusHint({ status: 'lost', remaining: 0, resultReady: true, peekBoard: true })).toMatch(/Show result/)
  })

  it('nextGoalLine과 buildHangmanSharePayload가 승/패/무실수/연속 기록과 6칸 패배 글리프를 반영한다', () => {
    expect(nextGoalLine({ won: true, misses: 0, streak: 3, category: 'Food' })).toContain('3 wins in a row')
    expect(nextGoalLine({ won: true, misses: 2, streak: 1, category: 'Food' })).toContain('0-miss')
    const loseGoal = nextGoalLine({ won: false, misses: MAX_MISSES, streak: 0, category: 'Animal' })
    expect(loseGoal).toBe('Start with E, A, R, O and use the clue badge on your next word.')
    expect(loseGoal).not.toContain('Animal')

    const winShare = buildHangmanSharePayload({
      won: true,
      misses: 1,
      category: 'Food',
      wordLength: 9,
      streak: 3,
      dateISO: '2026-12-22',
      url: 'https://example.com/hangman',
    })
    expect(winShare.isDaily).toBe(false)
    expect(winShare.grade).toBe('S')
    expect(winShare.streak).toBe(3)
    expect(winShare.glyph?.cells).toEqual([1, 1, 1, 1, 1, 0.15])
    expect(winShare.textSnippet).toContain('1/6 miss')

    const loseShare = buildHangmanSharePayload({
      won: false,
      misses: 6,
      category: 'Food',
      wordLength: 9,
      streak: 0,
      dateISO: '2026-12-22',
      url: 'https://example.com/hangman',
    })
    expect(loseShare.grade).toBe('D')
    expect(loseShare.streak).toBeUndefined()
    // PR #902 [L2]: 패배 공유 카드 glyph는 1셀 축소가 아닌 전체 6칸 오답(0.15 × 6)을 표시한다
    expect(loseShare.glyph?.cells).toHaveLength(MAX_MISSES)
    expect(loseShare.glyph?.cells).toEqual(Array(MAX_MISSES).fill(0.15))
    expect(loseShare.glyph?.caption).toBe('X/6 · FOOD')
    expect(loseShare.textSnippet).toContain('▱▱▱▱▱▱')
    expect(loseShare.textSnippet).toContain('6/6')
  })
})
