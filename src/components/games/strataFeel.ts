/**
 * Strata 끝나는 순간(카드 825): 맞힌 모양·진 판의 정답을 판 위 추측 칸에 먼저 보이고, 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */
import { sliceAt, type Axis } from '@/lib/games/strata/engine'

/** 끝 → 결과 창(ms). 칸 고리가 층 순서대로 켜지는 연출(END_CELL_STEP_MS × 칸 줄 + 고리 0.3초)이 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** 끝 표시에서 칸 고리가 줄마다 켜지는 간격(ms) — 위 줄부터 차례로 */
export const END_CELL_STEP_MS = 90

/** 판 위 끝 도장 글 */
export function endStamp(result: 'playing' | 'won' | 'lost'): string | null {
  if (result === 'won') return 'Shape found!'
  if (result === 'lost') return 'The hidden shape'
  return null
}

/**
 * 지금 보는 층(axis·index)에서 정답이 차 있는 칸 — [row][col]. 끝난 판에서만 쓴다(진 판: 정답을 추측 칸 위에 겹친다).
 * 엔진 sliceAt을 그대로 읽는다.
 */
export function answerLayer(voxels: boolean[], size: number, axis: Axis, index: number): boolean[][] {
  return sliceAt(voxels, size, axis, index)
}
