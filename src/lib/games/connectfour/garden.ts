/**
 * Four in a Row 정원 리마스터(카드 584) — 고대비 정원 나무 판 팔레트·비색각 구분·결과 요약.
 * 기록(`best:connect-four` = {w,l,d})은 읽기만 하며 새 저장 키·점수 체계·엔진 변경은 0이다.
 */

import { ROWS, type Board, type Difficulty } from './engine'

export const C4_COLORS = {
  /** 정원 꿀참나무 판 프레임 — 빈 구멍과 대비 7.18:1(≥4.5:1) */
  frame: '#c89658',
  /** 판 아래 입체 턱 */
  frameDark: '#8f6230',
  /** 판 외곽 크림 나무 테두리 */
  frameBorder: '#f3d9aa',
  /** 빈 구멍(밤 정원 깊은 보라) */
  hole: '#140d21',
  /** 호버·포커스 열 빈 구멍 — 프레임과 대비 6.38:1(≥4.5:1) */
  holeHover: '#221738',
  /** 플레이어(빨강·베리) 디스크 — 노랑 디스크와 대비 4.68:1(≥4.5:1), 구멍과 3.32:1 */
  red: '#c81e32',
  /** 빨강 디스크 아래 그늘 */
  redShade: '#8f1322',
  /** 빨강 디스크 위 비색각 크림 꽃별 문양 — 빨강과 5.34:1, 구멍과 17.76:1 */
  redMark: '#fff7e6',
  /** 컴퓨터(노랑·해바라기) 디스크 — 빨강과 4.68:1, 구멍과 15.56:1 */
  yellow: '#ffea70',
  /** 노랑 디스크 아래 그늘 */
  yellowShade: '#d9ae1e',
  /** 노랑 디스크 위 비색각 호두색 동심원·씨앗 문양 — 노랑과 11.98:1 */
  yellowMark: '#3a2410',
  /** 크림 결과 덮개 본문 잉크 — #f3d9aa 위 7.8:1 */
  cozyInk: '#5b3a1e',
  /** 크림 결과 덮개 보조 잉크 — #f3d9aa 위 5.8:1 */
  cozyInkSoft: '#6b4423',
} as const

/** WCAG 상대 휘도 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

/** WCAG 대비비 */
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export interface WinRecord {
  w: number
  l: number
  d: number
}

export type Outcome = 'win' | 'lose' | 'draw'

/** 판에 놓인 전체 디스크 수 */
export function discCount(board: Board): number {
  let n = 0
  for (const row of board) {
    for (const cell of row) {
      if (cell !== null) n++
    }
  }
  return n
}

/** 행 위치에 따른 착수 음높이(아래행 0.88 → 위행 1.28) */
export function dropPitch(row: number): number {
  const clamped = Math.max(0, Math.min(ROWS - 1, row))
  return +(0.88 + (ROWS - 1 - clamped) * 0.08).toFixed(2)
}

const capDiff = (d: Difficulty): string => (d === 'hard' ? 'Hard' : 'Easy')

/** 결과 요약 1줄: '14 moves · Hard' */
export function matchSummary(moves: number, difficulty: Difficulty): string {
  const unit = moves === 1 ? 'move' : 'moves'
  return `${moves} ${unit} · ${capDiff(difficulty)}`
}

/** 누적 전적 요약(읽기 전용): 'Record 2W · 1L · 0D' */
export function recordSummary(r: WinRecord): string {
  return `Record ${r.w}W · ${r.l}L · ${r.d}D`
}

/** 다음 목표 한 줄(새 저장 키 0, 기존 전적·난이도만 참조) */
export function nextGoalLine(outcome: Outcome, difficulty: Difficulty, record: WinRecord): string {
  if (outcome === 'draw') return 'Board full — dead even. Go for the win!'
  if (outcome === 'win') {
    if (difficulty === 'easy') return 'Nice win — ready to test Hard?'
    return record.w >= 3 ? 'Hard mode mastered — keep the streak alive.' : 'Hard victory! Try for another.'
  }
  if (difficulty === 'hard') return 'Tip: check the cell directly above your drop.'
  return 'Aim for the centre column to open double threats.'
}
