/**
 * FizzBeat 끝나는 순간(카드 799): 마지막 판정(✗ 9 wanted L)과 끝 이름표를 숫자 무대에 먼저 보이고 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·박자·점수·저장 diff 0).
 */

/** 끝 → 결과 창(ms). 틀림 테두리(0.3초)와 판정 글(0.5초)이 보인 뒤 */
export const RESULT_DELAY_MS = 700

export interface EndBanner {
  tone: 'win' | 'lose'
  label: string
}

/** 끝난 판이면 숫자 무대 위 이름표, 아니면 null. 목숨이 남은 채 끝 = 마지막 단계까지 다 센 판. */
export function endBanner(status: string, lives: number): EndBanner | null {
  if (status !== 'over') return null
  return lives > 0 ? { tone: 'win', label: 'Counted to the end!' } : { tone: 'lose', label: 'Out of lives' }
}
