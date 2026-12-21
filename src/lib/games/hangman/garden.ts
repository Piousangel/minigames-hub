/**
 * Hangman 정원 리마스터 — 크림 종이 정원 팔레트·WCAG 2.1 대비 검증·행맨 SVG 치수·
 * 반응형 단일 행 단어 슬롯 계산·색각 비색상 단서·오답 트레이·결과 공유/코칭 순수 헬퍼.
 * 엔진(`engine.ts`) 단어 목록·6오답 규칙 및 기존 기록 형식은 변경하지 않는다.
 */

import { MAX_MISSES, type GameState } from './engine'
import { gradeFewer, resultSnippet, type DailySharePayload } from '../../dailyShare'

/** 정원 종이 판 팔레트 (모든 텍스트 ≥ 4.5:1, 비텍스트 경계/면 ≥ 3.0:1 검증 대상) */
export const HM_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 보드 카드(따뜻한 스케치북/린넨 정원 트레이) */
  boardBg: '#f5e7ce',
  boardBorder: '#5b3a1e',
  boardShadow: '#3a2410',

  /** 정원 일러스트 프레임(크림 스케치 종이 + 잔디 언덕) */
  sceneBg: '#fffdf7',
  sceneBorder: '#7a5430',
  sceneSky: '#fbf3e2',
  sceneHill: '#d9e6c3',
  sceneLeaf: '#3f7342',
  sceneVine: '#5b3a1e',

  /** 교수대 목재 & 행맨 스트로크 (배경 대비 ≥ 3.0:1) */
  gallowsWood: '#5b3a1e',
  gallowsRope: '#7a5430',
  figureNormal: '#b3431f',
  figureDanger: '#9e1f1c',
  figureWin: '#1f5e34',
  sparkleGold: '#a66508',

  /** 정원 잉크 계열 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** GameOverlay cozy 패널 그라데이션 양 끝 + overlay-goal-hint 보정 잉크 */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',

  /** 카테고리 칩 */
  categoryBg: '#fffdf7',
  categoryBorder: '#6b4423',
  categoryInk: '#3a2410',

  /** 남은 기회 6칸 시각 핍 */
  pipSafeBg: '#245e36',
  pipSafeBorder: '#194527',
  pipWarnBg: '#b3431f',
  pipWarnBorder: '#7a2b12',
  pipLostBg: '#eadbc2',
  pipLostBorder: '#7a5430',
  pipLostInk: '#7a2b12',

  /** 위기 강조 배지 (1~2회 남음) */
  dangerBg: '#fde8e4',
  dangerBorder: '#a6221b',
  dangerInk: '#8f1b15',
  dangerSolidBg: '#a6221b',
  dangerSolidInk: '#fffdf7',

  /** 단어 슬롯 (빈 칸 / 정답 공개 / 패배 시 미적중 공개) */
  slotEmptyBg: '#fffdf7',
  slotEmptyBorder: '#6b4423',
  slotHitBg: '#edf6ee',
  slotHitBorder: '#245e36',
  slotHitInk: '#194527',
  slotMissBg: '#fdeae6',
  slotMissBorder: '#a6221b',
  slotMissInk: '#8f1b15',

  /** 오답 트레이 칩 */
  missTrayBg: '#fff8eb',
  missTrayBorder: '#7a5430',
  missChipBg: '#6d5a52',
  missChipBorder: '#4a3c36',
  missChipInk: '#fffdf7',

  /** A–Z 키보드 상태 3종 (미사용 / 정답 포레스트 그린+✓ / 오답 스톤 침강+우상단 ×) */
  keyDefaultBg: '#fffdf7',
  keyDefaultBorder: '#7a5430',
  keyDefaultInk: '#3a2410',
  keyHitBg: '#245e36',
  keyHitBorder: '#194527',
  keyHitInk: '#fffdf7',
  keyMissBg: '#6d5a52',
  keyMissBorder: '#4a3c36',
  keyMissInk: '#fffdf7',

  /** 2탭 리셋 확인 바 & 복기 버튼 */
  confirmBg: '#fff3dc',
  keepBg: '#fffdf7',

  /** 결과 모달 정답 칩 */
  answerChipBg: '#fffdf7',
  answerChipBorder: '#5b3a1e',
  answerChipInk: '#3a2410',

  /** 결과 모달 승리(포레스트 그린) · 패배(웜 테라코타) 감정 분화 팔레트 */
  winBadgeBg: '#1f5e34',
  winBadgeBorder: '#164526',
  winBadgeInk: '#fffdf7',
  winTitleInk: '#174727',
  winSurfaceBg: '#e8f4ea',
  winSurfaceBorder: '#245e36',
  winSurfaceInk: '#174727',

  loseBadgeBg: '#a6341b',
  loseBadgeBorder: '#7a2310',
  loseBadgeInk: '#fffdf7',
  loseTitleInk: '#7d2010',
  loseSurfaceBg: '#fbece8',
  loseSurfaceBorder: '#a6341b',
  loseSurfaceInk: '#7d2010',
} as const

/** 행맨 머리 원 반지름 및 스트로크 길이 (원주 2π × 18 ≈ 113.10px 이상으로 완전한 원형 보장) */
export const HEAD_RADIUS = 18
export const HEAD_CIRCUMFERENCE = 2 * Math.PI * HEAD_RADIUS
export const HEAD_STROKE_LEN = 120

/** 승/패 확정 후 결과 오버레이 전 감상 여운 시간(ms). reduced-motion에서는 0ms. */
export const RESULT_BEAT_MS = 680

/** 대칭 정돈 4행 A–Z 키보드 (7-7-7-5, 전 키 동일 폭·높이 ≥44px, 390 ux-audit small []) */
export const KEYBOARD_ROWS = ['abcdefg', 'hijklmn', 'opqrstu', 'vwxyz'] as const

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

export type KeyVisualState = 'unused' | 'hit' | 'miss'

export const KEY_STATE_CUE: Record<
  Exclude<KeyVisualState, 'unused'>,
  { label: string; symbol: string }
> = {
  hit: { label: 'in word', symbol: '✓' },
  miss: { label: 'not in word', symbol: '×' },
}

/** 스크린리더용 키보드 키 aria-label (상태 확정 시 비색상 단서 병기) */
export function keyAriaLabel(letter: string, state: KeyVisualState): string {
  const ch = letter.toUpperCase()
  if (state === 'unused') return `Guess ${ch}`
  return `Guess ${ch}, ${KEY_STATE_CUE[state].label}`
}

export interface WordSlotSizing {
  /** 슬롯 최대 폭(px). flex-1 min-w-0과 함께 써서 좁은 화면에서도 1줄 유지 */
  maxWidthPx: number
  /** 슬롯 간격(px) */
  gapPx: number
  /** 글자 크기 클래스 */
  textClass: string
}

/**
 * 단어 길이별 단일 행 슬롯 치수(4~12+ 글자).
 * 모바일(360px 내부 304px · 390px 내부 334px)과 데스크톱(md+ 내부 452px)에서
 * 9~12+ 글자도 절대 줄바꿈되지 않으며, 데스크톱에서는 넓은 카드 폭을 넉넉히 활용한다.
 */
export function wordSlotSizing(length: number): WordSlotSizing {
  if (length <= 6) {
    return { maxWidthPx: 48, gapPx: 8, textClass: 'text-xl sm:text-2xl' }
  }
  if (length === 7) {
    return { maxWidthPx: 46, gapPx: 6, textClass: 'text-xl sm:text-2xl' }
  }
  if (length === 8) {
    return { maxWidthPx: 44, gapPx: 5, textClass: 'text-lg sm:text-xl' }
  }
  if (length === 9) {
    return { maxWidthPx: 44, gapPx: 4, textClass: 'text-lg sm:text-xl' }
  }
  return { maxWidthPx: 38, gapPx: 3, textClass: 'text-base sm:text-lg' }
}

/** 오답으로 추측한 글자 목록(추측 순서 유지, 대문자) */
export function wrongLetters(state: Pick<GameState, 'word' | 'guessed'>): string[] {
  return state.guessed.filter((ch) => !state.word.includes(ch)).map((ch) => ch.toUpperCase())
}

/** 행맨 일러스트 표정/연출 상태 */
export type FigureMood = 'idle' | 'calm' | 'worried' | 'danger' | 'lost' | 'won'

export function figureMood(misses: number, status: GameState['status']): FigureMood {
  if (status === 'won') return 'won'
  if (status === 'lost' || misses >= MAX_MISSES) return 'lost'
  if (misses === 0) return 'idle'
  if (misses <= 2) return 'calm'
  if (misses <= 4) return 'worried'
  return 'danger'
}

/** 진행·위기·여운·복기 상태와 실시간 동기화된 하단 안내 문구 */
export function statusHint({
  status,
  remaining,
  resultReady,
  peekBoard,
}: {
  status: GameState['status']
  remaining: number
  resultReady: boolean
  peekBoard: boolean
}): string {
  if (status !== 'playing') {
    if (!resultReady) {
      return status === 'won'
        ? 'Word solved — celebrating the finish.'
        : 'Word revealed — check the missed letters above.'
    }
    if (peekBoard) {
      return 'Reviewing finished board — tap Show result to return.'
    }
    return 'Start another round anytime with New Game.'
  }
  if (remaining === 1) {
    return 'Final guess left — pick carefully!'
  }
  if (remaining === 2) {
    return '2 guesses left — use the category clue.'
  }
  return 'Tap a letter or type A–Z · 6 misses ends the round.'
}

/** 결과 모달 다음 목표·연속 기록 코칭 1줄 */
export function nextGoalLine({
  won,
  misses,
  streak,
}: {
  won: boolean
  misses: number
  streak: number
  category?: string
}): string {
  if (won) {
    if (misses === 0) {
      return streak > 1
        ? `Flawless solve · ${streak} wins in a row — keep the streak rolling!`
        : 'Flawless solve with zero misses — play another to start a streak.'
    }
    if (misses <= 2) {
      return streak > 1
        ? `Sharp ${misses}-miss solve · Streak ${streak} — aim for a zero-miss round next.`
        : `Sharp ${misses}-miss solve — try for a flawless 0-miss round next.`
    }
    return `Solved with ${MAX_MISSES - misses} ${MAX_MISSES - misses === 1 ? 'guess' : 'guesses'} to spare — aim for 2 misses or fewer next.`
  }
  return 'Start with E, A, R, O and use the clue badge on your next word.'
}

/** 결과 공유 페이로드(기존 dailyShare 헬퍼 재사용, 일일 모드 아닌 일반 라운드 형식) */
export function buildHangmanSharePayload({
  won,
  misses,
  category,
  wordLength,
  streak,
  dateISO,
  url,
}: {
  won: boolean
  misses: number
  category: string
  wordLength: number
  streak: number
  dateISO: string
  url: string
}): DailySharePayload {
  const clamped = Math.max(0, Math.min(MAX_MISSES, misses))
  const livesLeft = won ? MAX_MISSES - clamped : 0
  const par = 2
  const grade = won ? gradeFewer(clamped, par) : 'D'
  const cells = Array.from({ length: MAX_MISSES }, (_, i) => (i < livesLeft ? 1 : 0.15))
  const glyph = {
    cells,
    caption: won
      ? `${clamped}/${MAX_MISSES} MISSES · ${category.toUpperCase()}`
      : `X/${MAX_MISSES} · ${category.toUpperCase()}`,
  }
  const resultLine = won
    ? `solved a ${wordLength}-letter ${category} word with ${clamped}/${MAX_MISSES} ${clamped === 1 ? 'miss' : 'misses'}`
    : `missed a ${wordLength}-letter ${category} word (${MAX_MISSES}/${MAX_MISSES})`

  return {
    gameName: 'Hangman',
    dateISO,
    accent: won ? HM_COLORS.keyHitBg : HM_COLORS.dangerSolidBg,
    lines: [],
    streak: won && streak > 1 ? streak : undefined,
    url,
    isDaily: false,
    subtitle: `${category.toUpperCase()} · ${wordLength} LETTERS`,
    grade,
    glyph,
    textSnippet: resultSnippet('Hangman', dateISO, false, grade, cells, undefined, resultLine),
  }
}
