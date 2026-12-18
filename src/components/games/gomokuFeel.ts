/**
 * Gomoku 끝나는 순간(카드 828): 다섯 돌이 한 개씩 차례로 빛나고 그 줄 위로 선이 그어지는 장면을 먼저 보이고,
 * 결과 창은 RESULT_DELAY_MS 뒤. 화면 전용 순수 함수 — 엔진 winLine을 읽기만 한다(엔진·CPU·승수 저장 diff 0).
 */

/** 다섯 돌이 하나씩 켜지는 간격(ms) */
export const STONE_STEP_MS = 110
/** 선 긋기 시작(ms) — 마지막 돌이 켜질 무렵 */
export const LINE_DELAY_MS = 440
/** 선 긋기 길이(ms) — CSS gm-line과 같다 */
export const LINE_MS = 380

/** 끝 → 결과 창(ms). 선 긋기(440 + 380 = 820ms)가 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** winLine(오름차순 칸 번호)의 k번째 돌이 켜지는 지연(ms) */
export function stoneDelay(k: number): number {
  return k * STONE_STEP_MS
}

/** 줄 양 끝 칸의 격자 좌표(열 x, 행 y — 0부터). winLine은 엔진이 오름차순으로 준다 = 줄의 한쪽 끝에서 다른 끝. */
export function lineEnds(winLine: readonly number[], size: number): { x1: number; y1: number; x2: number; y2: number } | null {
  if (winLine.length < 2) return null
  const a = winLine[0]
  const b = winLine[winLine.length - 1]
  return { x1: a % size, y1: Math.floor(a / size), x2: b % size, y2: Math.floor(b / size) }
}
