/**
 * Word Guess 정원 리마스터 — 크림/샌드 정원 팔레트·WCAG 대비 검증·색각 비색상 단서·
 * 무효 단어 안내·결과 요약·다음 목표 코칭 순수 헬퍼.
 * 엔진(`engine.ts`) 2-패스 판정·단어 풀·일일 시드 및 기존 기록 저장 형식은 변경하지 않는다.
 */

import { MAX_GUESSES, WORD_LENGTH, type Guess, type LetterState } from './engine'

export const WG_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 보드 쟁반(따뜻한 샌드/린넨 정원 트레이) */
  trayBg: '#f3e3c6',
  trayBorder: '#5b3a1e',
  trayShadow: '#3a2410',

  /** 정원 잉크 계열 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** GameOverlay cozy 패널 배경 그라데이션 양 끝 + overlay-goal-hint 보정 잉크 */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',

  /** 빈 타일 / 입력 중 타일 / 현재 커서 대기 타일 */
  tileEmptyBg: '#fffdf7',
  tileEmptyBorder: '#85603d',
  tileTypingBg: '#fffaf0',
  tileTypingBorder: '#5b3a1e',
  tileTypingInk: '#3a2410',
  tileCursorBg: '#fff4dc',
  tileCursorBorder: '#b3431f',

  /** 평가 상태 3종 (텍스트 ≥ 4.5:1, 비텍스트 경계/면 ≥ 3.0:1) */
  /** 1) correct: 짙은 정원 초록 + 크림 화이트 글자 */
  correctBg: '#245e36',
  correctBorder: '#194527',
  correctInk: '#fffdf7',

  /** 2) present: 따뜻한 해바라기 황토/호박 + 짙은 에스프레소 잉크 */
  presentBg: '#e9b23b',
  presentBorder: '#8a5a06',
  presentInk: '#2d1a08',

  /** 3) absent: 차분한 정원 스톤/회갈색 + 크림 글자 (미사용 크림 키와 즉각 구분) */
  absentBg: '#6d6259',
  absentBorder: '#4e453e',
  absentInk: '#fffdf7',

  /** 가상 키보드 기본 키 & 액션 키(Enter/Backspace) */
  keyDefaultBg: '#fffdf7',
  keyDefaultBorder: '#7a5430',
  keyDefaultInk: '#3a2410',
  keyActionBg: '#f3dfc1',
  keyActionBorder: '#6b4726',
  keyActionInk: '#3a2410',
  keyEnterReadyBg: '#b3431f',
  keyEnterReadyBorder: '#7a2b12',
  keyEnterReadyInk: '#fffdf7',

  /** 모드 세그먼트 토글 ([Daily | Practice]) */
  modeTrackBg: '#efe0c4',
  modeTrackBorder: '#6b4726',
  modeActiveBg: '#5b3a1e',
  modeActiveInk: '#fffaf0',
  modeIdleInk: '#3a2410',

  /** 무효 단어/글자 수 부족 인라인 토스트 */
  toastBg: '#3a2410',
  toastBorder: '#b3431f',
  toastInk: '#fffaf0',

  /** Practice 진행 중 2탭 리셋 확인 바 */
  confirmBg: '#fff3dc',
  dangerBg: '#b83227',
  dangerInk: '#fffaf0',
  keepBg: '#fffdf7',

  /** 결과 모달 정답 단어 칩 */
  answerChipBg: '#fffdf7',
  answerChipBorder: '#5b3a1e',
  answerChipInk: '#3a2410',
} as const

/** WCAG 2.1 상대 휘도 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

/** WCAG 2.1 대비비 */
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export type CueShape = 'check' | 'ring' | 'slash'

export const LETTER_STATE_CUE: Record<LetterState, { label: string; shape: CueShape }> = {
  correct: { label: 'correct spot', shape: 'check' },
  present: { label: 'wrong spot', shape: 'ring' },
  absent: { label: 'not in word', shape: 'slash' },
}

export type TileVisualState = LetterState | 'typing' | 'cursor' | 'empty'

/** 스크린리더용 타일 aria-label (예: "A, correct spot", "R, wrong spot", "E, not in word") */
export function tileAriaLabel(letter: string, state: TileVisualState): string {
  const ch = letter.toUpperCase()
  if (state === 'correct' || state === 'present' || state === 'absent') {
    return `${ch}, ${LETTER_STATE_CUE[state].label}`
  }
  if (state === 'typing') return `${ch}, entered`
  if (state === 'cursor') return 'Next letter'
  return 'Empty'
}

/** 스크린리더용 가상 키보드 키 aria-label (상태 확정 시 단서 병기) */
export function keyAriaLabel(letter: string, state?: LetterState): string {
  const ch = letter.toUpperCase()
  if (!state) return ch
  return `${ch}, ${LETTER_STATE_CUE[state].label}`
}

/** 무효 제출 시 인라인 토스트 사유 문구 (유효하면 null) */
export function invalidGuessMessage(word: string, valid: boolean): string | null {
  if (word.length < WORD_LENGTH) return `Need ${WORD_LENGTH} letters`
  if (!valid) return 'Not in word list'
  return null
}

/** 결과 모달 1~6행 미니 그리드 요약 행렬 */
export function summarizeGuessGrid(guesses: readonly Guess[]): LetterState[][] {
  return guesses.map((g) => [...g.result])
}

/** 결과 모달 다음 목표·연속 기록 코칭 1줄 */
export function nextGoalLine({
  won,
  guessesUsed,
  mode,
  dayStreak,
  practiceStreak,
  par = 4,
}: {
  won: boolean
  guessesUsed: number
  mode: 'daily' | 'practice'
  dayStreak: number
  practiceStreak: number
  par?: number
}): string {
  if (!won) {
    return mode === 'daily'
      ? `Warm up in Practice, then come back tomorrow for a new daily word.`
      : `Try opening with common vowels and consonants to beat par (${par}).`
  }

  if (guessesUsed <= 2) {
    if (mode === 'daily') {
      return dayStreak > 1
        ? `Brilliant ${guessesUsed}-guess solve · Day Streak ${dayStreak} — keep it rolling tomorrow.`
        : `Brilliant ${guessesUsed}-guess solve — return tomorrow to build a Day Streak.`
    }
    return practiceStreak > 1
      ? `Brilliant ${guessesUsed}-guess solve · ${practiceStreak} wins in a row — keep the streak alive.`
      : `Brilliant ${guessesUsed}-guess solve — play another to start a winning streak.`
  }

  if (guessesUsed <= par) {
    const target = Math.max(2, guessesUsed - 1)
    return mode === 'daily'
      ? `Par (${par}) beaten · Next goal: solve in ${target} or extend your Day Streak (${dayStreak}).`
      : `Par (${par}) beaten · Next goal: solve in ${target} guesses or fewer.`
  }

  return mode === 'daily'
    ? `Solved in ${guessesUsed}/${MAX_GUESSES} · Next goal: finish in ${par} guesses or fewer tomorrow.`
    : `Solved in ${guessesUsed}/${MAX_GUESSES} · Next goal: finish within par (${par} guesses).`
}
