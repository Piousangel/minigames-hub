/**
 * Hunch 끝나는 순간(카드 798): 규칙을 깬(또는 놓친) 순간 줄 위에 규칙 이름 도장을 찍고, 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */

/** 끝 → 결과 창(ms). 도장(0.35초)이 찍히고 줄을 한 번 읽을 틈 */
export const RESULT_DELAY_MS = 1000

export interface EndStamp {
  tone: 'win' | 'lose'
  /** 도장 윗줄 */
  kicker: string
  /** 도장 큰 글자 = 규칙 이름 */
  name: string
}

/** 이긴·진 판이면 줄 위 도장, 아니면 null. 진 판은 규칙을 공개한다(결과 창도 같은 이름을 보인다). */
export function endStamp(phase: string, ruleName: string, exhausted: boolean): EndStamp | null {
  if (phase === 'won') return { tone: 'win', kicker: 'Rule cracked', name: ruleName }
  if (phase === 'lost') return { tone: 'lose', kicker: exhausted ? 'Deck ran dry · the rule was' : 'The rule was', name: ruleName }
  return null
}
