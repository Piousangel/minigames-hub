/**
 * Four in a Row 정원 리마스터(카드 584) — 크림 종이 판 위 고대비 꿀참나무 보드 팔레트·비색각 구분·결과 요약.
 * 기존 기록(`best:connect-four` = {w,l,d})은 읽기만 하며 점수 체계·엔진 변경은 0이다.
 */

import { COLS, lowestEmptyRow, ROWS, type Board, type Difficulty } from './engine'

export const C4_COLORS = {
  /** 크림 종이 판 상단 노을 틴트·바탕 */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',
  /** 정원 꿀참나무 판 프레임 상·중·하 — 빈 구멍과 대비 5.65~8.02:1(≥4.5:1) */
  frameTop: '#d3a262',
  frame: '#c89658',
  frameBottom: '#b88446',
  /** 판 아래 입체 턱·그림자 */
  frameDark: '#3a2410',
  /** 판 외곽 에스프레소 윤곽 — 크림 종이 바탕(#fffaf0)과 대비 9.76:1 */
  frameBorder: '#5b3a1e',
  /** 판 안쪽 상단 하이라이트 베벨 */
  frameHighlight: '#f3d9aa',
  /** 빈 구멍(따뜻한 딥 에스프레소·월넛 나무 홈) — 프레임과 대비 5.09~7.22:1(≥4.5:1) */
  hole: '#2c1a0f',
  /** 호버·포커스 열 빈 구멍 — 프레임과 대비 4.74~6.72:1(≥4.5:1), 빨강 디스크와 3.07:1(≥3.0:1) */
  holeHover: '#351f12',
  /** 착지 예고 고스트 점선 링(은은한 테라코타 틴트) — 호버 구멍과 대비 7.81:1(≥4.5:1) */
  previewRing: '#f4a58a',
  /** 착지 예고 고스트 내부 은은한 테라코타 틴트 */
  previewTint: 'rgba(226, 114, 78, 0.18)',
  /** 플레이어(빨강·베리) 디스크 — 노랑 디스크와 대비 4.52:1(≥4.5:1), 구멍과 3.30:1 · 호버와 3.07:1(≥3.0:1) */
  red: '#d52638',
  /** 빨강 디스크 아래 그늘 */
  redShade: '#961423',
  /** 빨강 디스크 위 비색각 크림 꽃별 문양 — 빨강과 4.73:1, 구멍과 15.61:1 */
  redMark: '#fff7e6',
  /** 컴퓨터(노랑·해바라기) 디스크 — 빨강과 4.52:1, 구멍과 14.90:1 */
  yellow: '#fff68a',
  /** 노랑 디스크 아래 그늘 */
  yellowShade: '#d9ae1e',
  /** 노랑 디스크 위 비색각 호두색 동심원·씨앗 문양 — 노랑과 13.06:1 */
  yellowMark: '#3a2410',
  /** 열 화살표(대기 에스프레소 6.33:1 / 활성 깊은 베리 배지 4.75:1 + 크림 화살표 10.26:1) */
  arrowIdle: '#3a2410',
  arrowActiveBg: '#7a101d',
  /** 크림 결과 덮개·리셋 확인 바 면 및 잉크 */
  cozySurface: '#fff3dc',
  cozyShade: '#f3d9aa',
  cozyInk: '#5b3a1e',
  cozyInkSoft: '#6b4423',
  /** GameOverlay cozy 패널의 overlay-goal-hint 보정 잉크 — #f3d9aa 위 6.16:1(≥4.5:1) */
  overlayGoalInk: '#7c3b0c',
  /** 상단 컨트롤(난이도 토글·턴 배지) — 크림 종이 판 위 명확한 경계·대비 */
  controlTrack: '#efe0c4',
  controlBorder: '#6b4726',
  badgeActiveBg: '#ffe89e',
  badgeIdleBg: '#fffdf7',
  /** 4목 완성·직전 착수 링(짙은 에스프레소 안쪽 + 크림 바깥쪽 이중 테두리) */
  ringDark: '#3a2410',
  ringLight: '#fff7e6',
  /** 결과 모달 감정 분화 배지·제목 강조색 (전항 WCAG ≥4.5:1) */
  winBadgeBg: '#dff2d2',
  winBadgeBorder: '#1f5e2e',
  winBadgeInk: '#174823',
  winTitleInk: '#174823',
  loseBadgeBg: '#fde3d8',
  loseBadgeBorder: '#9a2b14',
  loseBadgeInk: '#731e0c',
  loseTitleInk: '#8c2410',
  drawBadgeBg: '#ebe0cc',
  drawBadgeBorder: '#574433',
  drawBadgeInk: '#3d2c1e',
  drawTitleInk: '#4b3828',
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

/** 좌/우 화살표 이동 시 만석 열을 건너뛰고 착수 가능한 다음 열 인덱스를 반환한다. */
export function nextAvailableCol(board: Board, base: number | null, delta: 1 | -1): number | null {
  const start = base === null ? Math.floor(COLS / 2) : (base + delta + COLS) % COLS
  for (let step = 0; step < COLS; step++) {
    const col = (start + step * delta + COLS) % COLS
    if (lowestEmptyRow(board, col) !== -1) return col
  }
  return null
}

/** 결과 모달 상태 배지 문구 */
export function outcomeBadgeText(outcome: Outcome): string {
  if (outcome === 'win') return 'Victory · 4 in a row'
  if (outcome === 'lose') return 'Defeat · CPU 4 in a row'
  return 'Draw · Board full'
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
