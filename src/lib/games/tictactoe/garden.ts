/**
 * Tic-Tac-Toe 정원 리마스터 — 노을 정원 나무/돌 3×3 보드 팔레트·WCAG 2.1 대비 검증·
 * 3목 스트라이크 라인 기하·턴/종료 상태 안내·난이도별 다음 목표 코칭 순수 헬퍼.
 * 엔진(`engine.ts`) 255,168 규칙·minimax AI·기본 난이도('hard') 및 기존 기록 형식은 변경하지 않는다.
 */

import type { Difficulty, Mark, Outcome } from './engine'

/** 3목 스트라이크 감상 beat 지속 시간 (ms, prefers-reduced-motion 시 0ms) */
export const RESULT_DELAY_MS = 800

export const TTT_COLORS = {
  /** 종이 정원 바탕 그라데이션 양 끝 (대비 검증 기준) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 정원 잉크 계열 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** GameOverlay cozy 패널 배경 그라데이션 양 끝 + overlay-goal-hint 고대비 보정 잉크 */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',

  /** 정원 삼나무 3×3 보드 트레이 (종이 바탕 및 크림 돌 셀 모두와 ≥4.5:1 대비) */
  boardBg: '#8a5c30',
  boardBorder: '#4f3016',
  boardShadow: '#3a2410',

  /** 3×3 정원 돌 셀 상태별 바탕·테두리 */
  cellEmptyBg: '#fffaf0',
  cellEmptyHoverBg: '#fff0d1',
  cellEmptyBorder: '#5b3a1e',
  cellBevel: '#e8d7bc',
  cellFilledBg: '#fffdf7',
  cellLastBg: '#fef0c7',
  cellLastBorder: '#9e3d14',
  cellLastCpuBg: '#e5f3f5',
  cellLastCpuBorder: '#1e5a68',
  cellWinPlayerBg: '#dff2d2',
  cellWinPlayerBorder: '#1f5e2e',
  cellWinCpuBg: '#fde3d8',
  cellWinCpuBorder: '#8c2d19',
  cellDrawBg: '#f6ebd4',

  /** 손그림 X(테라코타)·O(연못 틸) 기물 색 (모든 셀 바탕 위 ≥5.0:1, 색각 이중 부호화) */
  markX: '#b33818',
  markXShade: '#7d220c',
  markO: '#1e5a68',
  markOShade: '#123b45',

  /** 3목 승리선 스트라이크 & 크림 외곽선 */
  strikePlayer: '#1f5e2e',
  strikeCpu: '#8c2d19',
  strikeHalo: '#fffaf0',

  /** 난이도 세그먼트 토글 ([Easy | Hard]) */
  diffTrackBg: '#efe0c4',
  diffTrackBorder: '#5b3a1e',
  diffActiveBg: '#5b3a1e',
  diffActiveInk: '#fffaf0',
  diffIdleInk: '#3a2410',

  /** 상단 스탯·버튼 경계 보정 및 의미색 숫자 (statBg 위 ≥4.5:1) */
  statBg: '#fffdf7',
  statBorder: '#6b4726',
  statWinsInk: '#1f5e2e',
  statLossesInk: '#a63417',
  statDrawsInk: '#574c42',

  /** 턴 상태 배지 */
  turnPlayerBg: '#fdebe2',
  turnPlayerBorder: '#9e3d14',
  turnPlayerInk: '#7c260c',
  turnCpuBg: '#e1f1f4',
  turnCpuBorder: '#1e5a68',
  turnCpuInk: '#13424d',

  /** 결과 모달 상태 배지 (승·무·패 명확 구분) */
  winBadgeBg: '#dff2d2',
  winBadgeBorder: '#1f5e2e',
  winBadgeInk: '#174823',
  drawBadgeBg: '#efe5c8',
  drawBadgeBorder: '#6b4f1d',
  drawBadgeInk: '#4a3410',
  loseBadgeBg: '#fde3d8',
  loseBadgeBorder: '#8c2d19',
  loseBadgeInk: '#6b1f10',

  /** 진행 중 2탭 리셋/난이도 전환 확인 바 */
  confirmBg: '#fff3dc',
  dangerBg: '#b83227',
  dangerInk: '#fffaf0',
  keepBg: '#fffdf7',
} as const

/** 종이 판 위 공용 네온 변수 보정(이 게임 컨테이너 내부 한정) */
export const NEON_ON_PAPER: Record<string, string> = {
  '--neon-cyan': '#1d6a86',
  '--neon-magenta': '#a2386a',
  '--neon-lime': 'var(--garden-leaf-text)',
  '--neon-amber': '#875300',
  '--neon-purple': '#6a4aa5',
  '--neon-blue': '#3a57b0',
  '--neon-red': 'var(--garden-coral-text)',
  '--neon-green': 'var(--garden-leaf-text)',
}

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

export interface TttRecord {
  wins: number
  losses: number
  draws: number
}

export interface StrikeCoords {
  x1: number
  y1: number
  x2: number
  y2: number
  length: number
}

const CELL_CENTERS = [47.5, 150, 252.5] as const
const STRIKE_OVERHANG = 18

/**
 * 300×300 보드 SVG 좌표계에서 3목 승리선 `[a, b, c]`의 시작·끝 좌표를 계산한다.
 * 양 끝으로 소폭 돌출(overhang)시켜 세 기물을 시원하게 가로지른다.
 */
export function strikeLineCoords(line: readonly number[] | null): StrikeCoords | null {
  if (!line || line.length !== 3) return null
  const start = line[0]
  const end = line[2]
  if (start < 0 || start > 8 || end < 0 || end > 8) return null

  const sx = CELL_CENTERS[start % 3]
  const sy = CELL_CENTERS[Math.floor(start / 3)]
  const ex = CELL_CENTERS[end % 3]
  const ey = CELL_CENTERS[Math.floor(end / 3)]

  const dx = ex - sx
  const dy = ey - sy
  const baseLen = Math.hypot(dx, dy)
  if (baseLen === 0) return null

  const ux = dx / baseLen
  const uy = dy / baseLen
  const x1 = +(sx - ux * STRIKE_OVERHANG).toFixed(1)
  const y1 = +(sy - uy * STRIKE_OVERHANG).toFixed(1)
  const x2 = +(ex + ux * STRIKE_OVERHANG).toFixed(1)
  const y2 = +(ey + uy * STRIKE_OVERHANG).toFixed(1)
  const length = Math.round(Math.hypot(x2 - x1, y2 - y1))

  return { x1, y1, x2, y2, length }
}

/** 스크린리더용 셀 접근성 레이블 (기물·직전 수·승리선 포함) */
export function cellAriaLabel(
  index: number,
  cell: Mark | null,
  { lastMove, winning }: { lastMove: boolean; winning: boolean },
): string {
  const parts = [`Square ${index + 1}`]
  parts.push(cell ? cell : 'empty')
  if (winning) parts.push('winning line')
  else if (lastMove && cell) parts.push('last move')
  return parts.join(', ')
}

/** 결과 모달 상단 시맨틱 배지 문구 (승·무·패 + 난이도 구분) */
export function outcomeBadgeText(winner: Exclude<Outcome, null>, difficulty: Difficulty): string {
  const mode = difficulty === 'hard' ? 'Hard' : 'Easy'
  if (winner === 'X') return `3 in a row · ${mode}`
  if (winner === 'draw') {
    return difficulty === 'hard' ? 'Unbeatable Hard held · Draw' : 'Board full · Easy draw'
  }
  return `O lined up 3 · ${mode}`
}

/** 결과 모달 난이도별 다음 목표 코칭 1줄 (기존 전적·난이도만 참조, 새 저장 키 0) */
export function nextGoalLine(
  winner: Exclude<Outcome, null>,
  difficulty: Difficulty,
  record: TttRecord,
): string {
  if (winner === 'X') {
    if (difficulty === 'easy') {
      return record.wins >= 2
        ? 'Nice win — ready to test your defense on Hard?'
        : 'Three in a row! Play again or challenge unbeatable Hard.'
    }
    return 'Remarkable Hard win — play another round!'
  }

  if (winner === 'draw') {
    if (difficulty === 'hard') {
      return record.draws >= 3
        ? `${record.draws} draws total — spotless defense! Hold Hard again?`
        : 'Hold unbeatable Hard again, or switch to Easy for a win.'
    }
    return 'Close stalemate — grab the center or a corner first to build a fork.'
  }

  if (difficulty === 'hard') {
    return 'Tip: open in the center or a corner and block any two-in-a-row.'
  }
  return 'Watch for two O marks in a row, then set up a double threat.'
}

/** 보드 하단 안내 문구 — 진행 중·AI 사고·감상 beat·모달·복기 상태와 실시간 동기화 */
export function hintText({
  over,
  winner,
  turn,
  difficulty,
  revealShown,
  peekBoard,
}: {
  over: boolean
  winner: Outcome
  turn: Mark
  difficulty: Difficulty
  revealShown: boolean
  peekBoard: boolean
}): string {
  if (over) {
    if (!revealShown) {
      if (winner === 'X') return 'Three in a row! You win.'
      if (winner === 'O') return 'Three in a row — computer takes this round.'
      return difficulty === 'hard'
        ? 'Board full — you held Hard to a draw!'
        : "Board full — it's a draw."
    }
    if (peekBoard) {
      return 'Reviewing final board — select Show result or Play again.'
    }
    return 'Select View board or press Escape to inspect, or Play again.'
  }
  if (turn === 'O') {
    return 'Computer (O) is thinking…'
  }
  return difficulty === 'hard'
    ? 'Your turn (X) — aim to hold unbeatable Hard to a draw.'
    : 'Your turn (X) — select a square to get three in a row.'
}
