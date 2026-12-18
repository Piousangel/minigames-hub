/**
 * Sliding Puzzle 끝나는 순간(카드 827): 마지막 타일이 자리에 들어간 뒤 1~15가 차례로 한 번씩 밝아지는 완성 판을 먼저 보이고,
 * 결과 창은 RESULT_DELAY_MS 뒤. 화면 전용 순수 함수(엔진·이동 수·저장 diff 0).
 */

/** 타일 미끄럼(.tile-slide = --dur-fast 120ms) — 물결은 마지막 타일이 도착한 뒤 시작한다 */
export const TILE_SLIDE_MS = 120
/** 물결에서 다음 타일까지(ms) */
export const WAVE_STEP_MS = 40
/** 타일 하나가 밝아졌다 돌아오는 시간(ms) — CSS sl-wave와 같다 */
export const WAVE_MS = 260

/** 끝 → 결과 창(ms). 물결(120 + 14×40 + 260 = 940ms)이 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** 타일 value(1..15)의 물결 시작 지연(ms) */
export function waveDelay(value: number): number {
  return TILE_SLIDE_MS + (value - 1) * WAVE_STEP_MS
}
