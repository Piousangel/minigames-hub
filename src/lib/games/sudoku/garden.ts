/**
 * Sudoku 정원 종이 판 리마스터 — 크림 종이 보드 팔레트·WCAG 2.1 대비 수학 검증·
 * 피어/오답/남은 숫자/동료 메모 자동 소거/힌트 탐색/다음 난이도/전 상태 동기화 힌트 순수 헬퍼.
 * 엔진(`engine.ts`) 퍼즐 생성·검증 API 및 저장 형식은 변경하지 않는다.
 */

import { BOX, EMPTY, SIZE, type Difficulty, type Grid } from './engine'

/** 포인터 입력 직후 및 오버레이 오픈 직후 compat click 이중/오발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** UX #8 진행 중 리셋/난이도 전환 2탭 확인 자동 해제 시간(ms) */
export const CONFIRM_TIMEOUT_MS = 3500

/** 3×3 서브그리드 굵은 경계선 두께(px) — 일반 1×1 셀 선(1px)과 명확히 구분 */
export const BOX_DIVIDER_PX = 3

/** 정원 종이 판 팔레트 (전 텍스트 ≥ 4.5:1, 핵심 비텍스트 ≥ 3.0:1, 3×3 경계 ≥ 8.0:1 수학 검증 대상) */
export const SUDOKU_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 보드 액자 & 3×3 / 1×1 경계선 */
  boardFrameBg: '#f3e5c8',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',
  boxDivider: '#4a2e16',
  cellBorder: '#8a6c4b',

  /** 셀 배경 7상태 (기본·고정·피어·동일숫자·선택·오답/충돌·충돌고정) */
  cellDefaultBg: '#fffdf7',
  cellGivenBg: '#f4ebd7',
  cellPeerBg: '#ecddb9',
  cellSameNumBg: '#d6e8d0',
  cellSelectedBg: '#fbd98b',
  cellSelectedRing: '#9e3816',
  cellErrorBg: '#fae0db',
  cellGivenConflictBg: '#f5cfc7',

  /** 셀 숫자·메모 잉크 */
  givenInk: '#2f1c0c',
  userInk: '#174e70',
  errorInk: '#931b14',
  givenConflictInk: '#72120d',
  noteInk: '#4a2e16',
  noteMatchInk: '#134b28',

  /** 정원 잉크 & 상단 헤더 칩 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',
  pillBg: '#fffdf7',
  pillBorder: '#6b4423',

  /** 난이도 1행 세그먼트 컨트롤 */
  segmentTrackBg: '#ecdcb9',
  segmentBorder: '#6b4423',
  segmentActiveBg: '#b3431f',
  segmentActiveInk: '#fffdf7',
  segmentInactiveBg: '#fffdf7',
  segmentInactiveInk: '#3a2410',

  /** 도구 버튼 & 비활성 상태 (전 비활성 버튼 통일 저채도·고대비 ≥ 4.5:1) */
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnDisabledBg: '#efe6d4',
  btnDisabledBorder: '#735c46',
  btnDisabledInk: '#523e2c',
  btnDisabledBadgeBg: '#e2d6be',
  btnDisabledBadgeInk: '#4a3726',

  /** Notes ON/OFF 상태 & 배지 */
  notesOnBg: '#1f6a3b',
  notesOnInk: '#fffdf7',
  notesOnBadgeBg: '#d8f3dc',
  notesOnBadgeInk: '#144726',
  notesOffBadgeBg: '#e8d6b3',
  notesOffBadgeInk: '#3a2410',

  /** 1~9 숫자 키패드 (활성·선택일치·완료 딤) */
  numpadActiveBg: '#fffdf7',
  numpadActiveInk: '#2f1c0c',
  numpadCountInk: '#5b3a1e',
  numpadSelectedBg: '#d6e8d0',
  numpadDoneBg: '#eae0cc',
  numpadDoneInk: '#4d3927',
  numpadDoneBorder: '#705943',

  /** UX #8 인라인 확인 바 */
  confirmBg: '#fff3dc',
  confirmBorder: '#931b14',
  confirmInk: '#72120d',
  confirmActionBg: '#931b14',
  confirmActionInk: '#fffdf7',

  /** 주요 CTA & 일시정지 막 & Solved 배지 */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  pauseCurtainBg: '#fff8ea',
  pauseCurtainBorder: '#5b3a1e',
  badgeFlawlessBg: '#1f6a3b',
  badgeFlawlessInk: '#fffdf7',
  badgeBestBg: '#7c3b0c',
  badgeBestInk: '#fffdf7',

  /** GameOverlay cozy 패널 양 끝 + 포커스 링 */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',
  overlayBackdrop: 'rgba(36, 22, 11, 0.88)',
  focusRing: '#b3431f',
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

/** 선택 셀과 같은 행·열·3×3 박스 피어인지(자기 자신 제외) */
export function isPeerCell(sel: { r: number; c: number } | null, r: number, c: number): boolean {
  if (!sel) return false
  if (sel.r === r && sel.c === c) return false
  if (sel.r === r || sel.c === c) return true
  return Math.floor(sel.r / BOX) === Math.floor(r / BOX) && Math.floor(sel.c / BOX) === Math.floor(c / BOX)
}

/**
 * 사용자 입력 셀이 풀이(solution)와 다른 오답인지 즉시 판정.
 * 행/열/박스 중복이 없는 비중복 오답도 파란색으로 방치하지 않고 즉시 오류로 잡는다.
 */
export function isWrongEntry(
  grid: Grid,
  solution: Grid,
  givens: boolean[][],
  r: number,
  c: number,
): boolean {
  if (givens[r][c]) return false
  const v = grid[r][c]
  return v !== EMPTY && v !== solution[r][c]
}

/**
 * (row, col)에 숫자 `digit`를 확정 입력할 때 본인 셀의 메모를 비우고,
 * 같은 행·열·3×3 박스 동료 셀들의 메모에서 `digit`를 자동 소거한 새 배열을 반환한다.
 */
export function clearPeerNotes(
  notes: readonly (readonly number[])[],
  row: number,
  col: number,
  digit: number,
): number[][] {
  const targetIdx = row * SIZE + col
  return notes.map((arr, idx) => {
    if (idx === targetIdx) return []
    if (!arr.includes(digit)) return [...arr]
    const r = Math.floor(idx / SIZE)
    const c = idx % SIZE
    if (isPeerCell({ r: row, c: col }, r, c)) {
      return arr.filter((n) => n !== digit)
    }
    return [...arr]
  })
}

/**
 * 1..9 각 숫자의 보드 상 남은 개수(`9 - 정확히 배치된 개수`)를 반환한다.
 * 오답 배치는 완료 카운트에서 제외해 실제 남은 숫자가 잘못 비활성화되지 않게 한다.
 */
export function remainingDigitCounts(grid: Grid, solution: Grid): number[] {
  const placedCorrect = new Array<number>(SIZE + 1).fill(0)
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = grid[r][c]
      if (v >= 1 && v <= SIZE && v === solution[r][c]) {
        placedCorrect[v]++
      }
    }
  }
  return placedCorrect.map((count, d) => (d === 0 ? 0 : Math.max(0, SIZE - count)))
}

/**
 * 힌트 대상 셀 탐색: 현재 선택된 셀이 비어 있거나 오답이면 그 셀을 우선 선택하고,
 * 아니면 보드에서 첫 번째 빈 칸(없으면 첫 번째 오답 칸)의 정답을 반환한다.
 */
export function findHintTarget(
  grid: Grid,
  solution: Grid,
  givens: boolean[][],
  sel: { r: number; c: number } | null,
): { r: number; c: number; digit: number } | null {
  if (sel && !givens[sel.r][sel.c] && grid[sel.r][sel.c] !== solution[sel.r][sel.c]) {
    return { r: sel.r, c: sel.c, digit: solution[sel.r][sel.c] }
  }
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === EMPTY) {
        return { r, c, digit: solution[r][c] }
      }
    }
  }
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (!givens[r][c] && grid[r][c] !== solution[r][c]) {
        return { r, c, digit: solution[r][c] }
      }
    }
  }
  return null
}

/** 다음 난이도 승격 매핑 */
export const NEXT_DIFFICULTY: Record<Difficulty, Difficulty | null> = {
  easy: 'medium',
  medium: 'hard',
  hard: null,
}

/** Solved 모달 주 CTA 문구 */
export function nextDifficultyCta(difficulty: Difficulty): string {
  if (difficulty === 'easy') return 'Try Medium'
  if (difficulty === 'medium') return 'Try Hard'
  return 'Play Hard again'
}

export type SudokuHintMode = 'playing' | 'notes' | 'paused' | 'solved'

export interface SudokuHintCopy {
  /** 모바일(< sm) 전용 1줄 안내 — Click/Space 단어 0건 */
  mobile: string
  /** 데스크톱(>= sm) 전용 1줄 안내 — Tap 단어 0건 */
  desktop: string
}

/** 전 상태 동기화 하단 힌트 — 모바일 Click/Space 0건, 데스크톱 Tap 0건 */
export function statusHintCopy(mode: SudokuHintMode): SudokuHintCopy {
  switch (mode) {
    case 'notes':
      return {
        mobile: 'Notes ON — tap a cell & digit to mark candidates.',
        desktop: 'Notes ON — click a cell & press 1–9 to mark candidates · N exits notes.',
      }
    case 'paused':
      return {
        mobile: 'Paused — tap Resume to continue.',
        desktop: 'Paused — click Resume or press P to continue.',
      }
    case 'solved':
      return {
        mobile: 'Puzzle solved — choose your next challenge above.',
        desktop: 'Puzzle solved — pick your next challenge in the card above.',
      }
    case 'playing':
    default:
      return {
        mobile: 'Tap a cell, then choose 1–9 or toggle Notes.',
        desktop: 'Click a cell or use arrows + 1–9 · N notes · Z undo · H hint · P pause.',
      }
  }
}
