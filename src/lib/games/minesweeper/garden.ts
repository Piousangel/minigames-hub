/**
 * Minesweeper 정원 리마스터(#479) — 결과 화면 '다음 목표' 한 줄.
 * 기존 `best:minesweeper:time`(클리어 초, 낮을수록 좋음)을 **읽기만** 한다. 새 저장 키·점수 체계 변경 0.
 */

/** 손그림(MinesweeperGardenArt) 주된 색 — 대비 테스트가 칸 바탕과 다시 잰다. */
export const MS_ART_COLORS = {
  ink: '#5b3a1e',
  inkDeep: '#3a2410',
  cream: '#fff3dc',
  burrSpike: '#e8b860',
  burrBody: '#c98a4a',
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
