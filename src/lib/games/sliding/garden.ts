/**
 * Sliding Puzzle 정원 리마스터 — 팔레트·WCAG 대비·이동 방향 단서·결과 제목·다음 목표 코칭.
 * 4×4 엔진(`engine.ts`)·셔플·이동 수 계산·기존 기록 저장 형식은 변경하지 않으며,
 * 새 브라우저 저장 키를 추가하지 않는다.
 */

import { SIZE, type Direction } from './engine'

export const SL_COLORS = {
  /** 크림 정원 판 보드 테두리·잉크 */
  boardBorder: '#5b3a1e',
  boardShadow: '#3a2410',
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** GameOverlay cozy 패널 배경 그라데이션 양 끝 (대비 검증 기준) */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  /** overlay-goal-hint cozy 글자색 보정 — #f3d9aa 위 ≥ 6.0:1 (기존 #a0561b은 3.99:1) */
  overlayGoalInk: '#7c3b0c',

  /** 빈칸 인접 이동 가능 타일 강조 테두리·방향 단서 배지 */
  movableRing: '#b86812',
  movableCueBg: '#fffaf0',
  movableCueBorder: '#5b3a1e',
  movableCueInk: '#3a2410',

  /** 진행 중 2탭 리셋 확인 바 */
  confirmBg: '#fff3dc',
  dangerBg: '#b83227',
  dangerInk: '#fffaf0',
  keepBg: '#fffdf7',

  /** 신기록 배지·제자리 강조 */
  newBestBg: '#e2f1d6',
  newBestBorder: '#2d6a36',
  newBestInk: '#1e4e26',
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

/**
 * 미클리어 초기 상태에서 'Best 0' 오표기를 막는다.
 * 내부 숫자 상태(0)와 저장 형식은 그대로 두고 표시만 '—'로 변환.
 */
export function formatBestStat(best: number): number | '—' {
  return best > 0 ? best : '—'
}

/**
 * 빈칸(emptyIndex)에 인접한 타일(tileIndex)이 미끄러질 방향을 반환.
 * 인접하지 않으면 null.
 */
export function slideDirectionTowardEmpty(tileIndex: number, emptyIndex: number): Direction | null {
  if (tileIndex < 0 || emptyIndex < 0) return null
  const tr = Math.floor(tileIndex / SIZE)
  const tc = tileIndex % SIZE
  const er = Math.floor(emptyIndex / SIZE)
  const ec = emptyIndex % SIZE
  const dr = er - tr
  const dc = ec - tc
  if (Math.abs(dr) + Math.abs(dc) !== 1) return null
  if (dr === -1) return 'up'
  if (dr === 1) return 'down'
  if (dc === -1) return 'left'
  return 'right'
}

/** 결과 모달 제목: 신기록(첫 클리어 포함)은 완성 축하, 일반 클리어는 Solved! (신기록 배지 'New best!'와 문구 중복 방지) */
export function resultTitle(moves: number, prevBest: number): 'Picture complete!' | 'Solved!' {
  return prevBest <= 0 || moves < prevBest ? 'Picture complete!' : 'Solved!'
}

const MOVE_MILESTONES = [100, 80, 60, 50, 40] as const

/**
 * 현재 이동 수와 기존 최고 기록(낮을수록 우수)을 기준으로 논리적 다음 목표 1줄을 만든다.
 * 이미 달성한 best 이상(더 느린) 과거 목표를 절대 제안하지 않는다.
 */
export function nextGoalLine(moves: number, prevBest: number): string {
  if (prevBest > 0 && moves > prevBest) {
    return `Next goal: under ${prevBest} moves to beat your best.`
  }
  if (prevBest > 0 && moves === prevBest) {
    return `Next goal: under ${prevBest} moves for a new best.`
  }
  for (const target of MOVE_MILESTONES) {
    if (moves > target) {
      return `Next goal: solve in under ${target} moves.`
    }
  }
  return `Next goal: beat ${moves} moves next!`
}
