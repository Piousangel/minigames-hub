/**
 * Minesweeper 정원 리마스터(#479 · #544 종이 판 전환) — 크림 종이 판 팔레트·대비 상수 + 결과 화면 '다음 목표' 한 줄.
 * 기존 `best:minesweeper:time`(클리어 초, 낮을수록 좋음)을 **읽기만** 한다. 새 저장 키·점수 체계 변경 0.
 */

/**
 * 크림 종이 판(#544, GARDEN_PAPER_BOARD) 칸·틀·모드 스위치 바탕 색.
 * GameMinesweeper.tsx·MinesweeperGardenArt.tsx·garden.test.ts가 같은 상수를 import해 단일 출처를 유지한다.
 */
export const MS_BOARD_COLORS = {
  /** 9×9 판 나무 틀 외곽선(--garden-ink) */
  frameBorder: '#5b3a1e',
  /** 9×9 판 칸 사이 따뜻한 흙·나무 홈 */
  boardGroove: '#bfa074',
  /** 닫힌 칸 — 볼록한 정원 이끼 잔디(짝수/홀수 미세 바둑판 2톤). 열린 칸(#fff3dc) 대비 5.39 / 6.22:1 */
  closedTile: '#446e3f',
  closedTileAlt: '#3c6438',
  /** 닫힌 칸 hover(열린 칸 대비 4.56:1, 깃발 크림 대비 4.82:1) */
  closedTileHover: '#4d7a47',
  /** 열린 칸 — 햇살 크림 종이(짝수/홀수 미세 바둑판 2톤) */
  openTile: '#fff3dc',
  openTileAlt: '#f8e8ca',
  /** 터진 지뢰 칸(--garden-danger). 터진 밤송이 잉크(#3a2410)와 4.73:1 */
  explodedTile: '#ff5a4a',
  /** 판 아래 Dig/Flag 모드 스위치 홈 바탕 — 정원 잉크(#5b3a1e)와 7.80:1 */
  switchTrack: '#efe0c4',
  /** 선택된 모드 버튼 바탕(--garden-sunflower) — 짙은 잉크(#3a2410)와 10.67:1 */
  switchActive: '#ffd966',
  /** 결과 카드(cozy 그라데이션 하단 #f3d9aa 포함) 강조 글자: 새 기록(6.12:1) · 다음 목표(5.33:1) */
  winBadgeInk: '#23573d',
  goalInk: '#993515',
  /** cozy 결과 패널 하단 그라데이션 색(대비 최악 기준 확인용) */
  cozyPanelBottom: '#f3d9aa',
} as const

/**
 * 크림 종이 열린 칸(#fff3dc / #f8e8ca) 기준 숫자 1~8 색(전부 ≥4.5:1, 실제 4.93~13.27:1).
 * 색맹·흑백 구분을 위해 GameMinesweeper에서 굵기·모양 단서(밑줄 바·사각/원 테두리)를 함께 적용한다.
 */
export const MS_NUMBER_COLORS: Record<number, string> = {
  1: '#1d5ea8', // 수레국화 파랑 (5.94 / 5.40:1)
  2: '#246939', // 정원 잎사귀 초록 (6.06 / 5.51:1)
  3: '#b83227', // 양귀비 빨강 (5.42 / 4.93:1)
  4: '#5c3b9c', // 붓꽃 보라 (7.46 / 6.79:1)
  5: '#8a4212', // 군밤 갈색 (6.66 / 6.06:1)
  6: '#0f6b6e', // 정원 연못 청록 (5.71 / 5.19:1)
  7: '#8f2459', // 오디 자주 (7.45 / 6.78:1)
  8: '#3a2410', // 짙은 정원 잉크 (13.27 / 12.08:1)
}

/** 칸·틀 입체 그림자(컴포넌트 안 하드코딩 rgba 0 유지) */
export const MS_TILE_SHADOWS = {
  boardFrame: '0 4px 0 #3a2410',
  closedTile: 'inset 0 2px 0 rgba(255, 250, 240, 0.28), inset 0 -3px 0 rgba(24, 46, 22, 0.45)',
  openTile: 'inset 0 1px 2px rgba(91, 58, 30, 0.16), inset 0 0 0 1px rgba(91, 58, 30, 0.1)',
  explodedTile: 'inset 0 0 0 2px #3a2410',
} as const

/** 손그림(MinesweeperGardenArt) 주된 색 — 대비 테스트가 MS_BOARD_COLORS 칸 바탕과 다시 잰다. */
export const MS_ART_COLORS = {
  ink: '#5b3a1e',
  inkDeep: '#3a2410',
  cream: '#fffaf0',
  flagBand: '#c82e24',
  burrSpike: '#704620',
  burrBody: '#5b3a1e',
} as const

/** 기록 경신 뒤 노릴 다음 '둥근 시간'(초). 판 크기 선택이 없는 게임이라 '다음 난이도' 대신 다음 시간 고개를 권한다. */
export const TIME_MILESTONES = [600, 300, 240, 180, 150, 120, 90, 75, 60, 50, 40, 30, 25, 20, 15, 10, 5] as const

export function fmtClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** `t`초보다 빠른 다음 시간 고개. 5초 아래면 null. */
export function nextMilestone(t: number): number | null {
  return TIME_MILESTONES.find((m) => m < t) ?? null
}

export interface NextGoalInput {
  won: boolean
  /** 이번 판 시간(초) */
  elapsed: number
  /** 이번 판 전 최고 기록(초) — 없으면 null */
  prevBest: number | null
}

/**
 * - 이겼고 기록 경신(첫 클리어 포함): 다음 시간 고개('Next goal: clear under 01:30'), 고개가 없으면 1초 줄이기.
 * - 이겼지만 기록 미달: 기록 시간 '아래'로 깨라(같은 시간은 경신 아님). 혹평 리뷰: 'Ns faster'는 결과 줄 '(+Ms)'와 1초 어긋나 헷갈렸다.
 * - 졌고 기록 있음: 'Next goal: a clear under {best}'. 기록 없음: 첫 클리어.
 */
export function nextGoal({ won, elapsed, prevBest }: NextGoalInput): string {
  if (won) {
    if (prevBest === null || elapsed < prevBest) {
      const m = nextMilestone(elapsed)
      if (m === null) return elapsed > 1 ? `Next goal: shave 1s off ${fmtClock(elapsed)}` : `Next goal: match ${fmtClock(elapsed)} again`
      return `Next goal: clear under ${fmtClock(m)}`
    }
    return `Next goal: under ${fmtClock(prevBest)} for a new best`
  }
  if (prevBest === null) return 'Next goal: your first clear'
  return `Next goal: a clear under ${fmtClock(prevBest)}`
}
