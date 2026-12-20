/**
 * Morse Relay 끝나는 순간(카드 824): 마지막 목숨을 잃게 한 글자와 꺼진 키를 판 위에 먼저 보이고, 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */
import type { MorseRelayState } from '@/lib/games/morse-relay/engine'

/**
 * 끝 → 결과 창(ms). 390 터치에서 마지막 목숨을 '틀린 누름'으로 잃으면 손을 떼는 순간 결과 창이 떴고, 같은 탭의 click이
 * 막 뜬 'Try again'에 떨어져 결과가 한 프레임도 안 보이고 새 판이 시작됐다(진단 3회 중 1회). 그 click보다 한참 뒤에 띄운다.
 */
export const RESULT_DELAY_MS = 900

/**
 * 마지막 목숨을 잃게 한 글자 자리, 끝나지 않았으면 null.
 * - 틀린 누름: 엔진은 그 글자에 머문다(failed, letterIndex 그대로) → 지금 글자
 * - 시간 초과·글자 끝에서 틀림: 엔진이 그 글자를 결과에 넣고 다음으로 넘어간다 → 결과의 마지막 글자
 */
export function deadLetterIndex(
  s: Pick<MorseRelayState, 'lost' | 'failed' | 'letterIndex' | 'target' | 'results'>,
): number | null {
  if (!s.lost) return null
  if (s.failed && s.letterIndex < s.target.length) return s.letterIndex
  return s.results.length > 0 ? s.results.length - 1 : null
}
